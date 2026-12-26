#!/usr/bin/env python3
# The cruise ship (q247) from "Celebrity Cruise" by Gman The Cruise Dude (CC BY 4.0, Sketchfab): a SketchUp export, 1.24 M triangles,
# plain colours, no textures, inches.
#   1. bakes the node transforms, inches to metres, into the map's frame (core/maps/cruise.js): game x = model x - SX (bow to -x),
#      y = model y - SY (so the decks are the game's 3.5 m floors), z = model z - SZ (the ship's centre line at z 0);
#   2. made generic: the line's name and X on the stern taken off, the X and the white stripes on the funnel taken off, the navy livery
#      repainted (LIVERY) - the game paints its own invented line's name on;
#   3. the inside of the playable block goes (the game builds the rooms there: anything the model has there fought them), and the
#      pool deck under the two stair houses;
#   4. simplified by clustering points on a CELL grid (as tools/rtg_kit.py) and merged by colour; writes assets-src/cruise.glb.
#   python3 -I tools/cruise_kit.py celebrity_cruise.glb assets-src/cruise.glb
#   python3 tools/obf_glb.py assets-src/cruise.glb public/models/cruise/cruise.blx
import sys, json, struct
import numpy as np
SRC, DST = sys.argv[1:3]
IN = 0.0254
SX, SY, SZ = 110.0, 3.5, 69.7
CELL = 0.14                         # m: the clustering grid near the playable block (x NEAR); FAR elsewhere
FAR, NEAR = 0.7, (-12.0, 92.0)
# q324: finer still where you stand: the pool deck and what is seen from it (game box). Points went to the grid's corners, which bent
# big faces out of line with their neighbours and opened slits; now a cell's points go to the one its biggest face uses
FINE = (-36.0, 100.0, 27.9, 42.0); FCELL = float(__import__('os').environ.get('FCELL', 0.07))
# q324: the pool deck itself is the game's (cruise-gfx.js, one flat face): the model's, in slivers and in two colours at one height, goes
DECKY, DECK = 28.047, (-25.0, 90.0)
SEA = 1.0                           # game y: hull under it (below the sea) is left out
LIVERY = [0.035, 0.29, 0.31]          # deep teal, for the navy (linear)
H = 3.5; FE, FP = 5, 8
BLOCK_CUT = (-0.5, 80.5, FE * H - 0.45, FP * H - 0.06, -16.4, 16.4)    # game box: the playable block's inside
DECK_CUT = [(21.8, 25.0, -15.4, -6.6), (64.0, 67.2, 3.2, 11.8)]         # game x0, x1, z0, z1: the stair houses on the pool deck
# q248: what is cut out is clipped exactly (a face crossing a cut's edge is split along it): cutting whole faces by their middles left
# big faces poking into the rooms (through the ceilings) and holes in the deck round the stair houses
CUTS = [BLOCK_CUT] + [(a, b, FP * H - 0.35, FP * H + 3.6, c, e) for a, b, c, e in DECK_CUT]
def clip(poly, ax, v, keep_hi):
    out = []; n = len(poly)
    for k in range(n):
        a, b = poly[k], poly[(k + 1) % n]; ia, ib = (a[ax] >= v) == keep_hi, (b[ax] >= v) == keep_hi
        if ia: out.append(a)
        if ia != ib: t = (v - a[ax]) / (b[ax] - a[ax]); out.append(a + (b - a) * t)
    return out
def outside(tri, box):   # the parts of a triangle outside a box, as triangles: the box's outside is six convex pieces
    x0, x1, y0, y1, z0, z1 = box; res = []
    for planes in ([(0, x0, False)], [(0, x1, True)], [(0, x0, True), (0, x1, False), (1, y0, False)], [(0, x0, True), (0, x1, False), (1, y1, True)],
                   [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z0, False)], [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z1, True)]):
        poly = list(tri)
        for ax, v, hi in planes:
            poly = clip(poly, ax, v, hi)
            if len(poly) < 3: break
        if len(poly) >= 3: res += [np.array([poly[0], poly[k], poly[k + 1]]) for k in range(1, len(poly) - 1)]
    return res
def cut_tris(T):   # T: (n, 3, 3) -> the same with every CUTS box taken out
    for bx in CUTS:
        lo, hi = T.min(1), T.max(1); x0, x1, y0, y1, z0, z1 = bx
        hit = (hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > y0) & (lo[:, 1] < y1) & (hi[:, 2] > z0) & (lo[:, 2] < z1)
        if not hit.any(): continue
        inside = (lo[:, 0] >= x0) & (hi[:, 0] <= x1) & (lo[:, 1] >= y0) & (hi[:, 1] <= y1) & (lo[:, 2] >= z0) & (hi[:, 2] <= z1)
        part = [t for i in np.nonzero(hit & ~inside)[0] for t in outside(T[i], bx)]
        part = [t for t in part if np.linalg.norm(np.cross(t[1] - t[0], t[2] - t[0])) > 1e-6]
        T = np.concatenate([T[~hit]] + ([np.array(part)] if part else []))
    return T
FUNNEL = (72.0, 112.0, 36.0, 57.0, -12.0, 12.0)                          # game box: the funnel (its X and white stripes painted over)
d = open(SRC, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]; st = bv.get('byteStride', 0); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); isz = np.dtype(dt).itemsize * n
    if st and st != isz: return np.frombuffer(np.frombuffer(B, np.uint8, a['count'] * st, o).reshape(a['count'], st)[:, :isz].tobytes(), dt).reshape(a['count'], n).copy()
    return np.frombuffer(B, dt, a['count'] * n, o).reshape(a['count'], n).copy()
def qm(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def loc(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    M = np.eye(4); M[:3, :3] = qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
groups = {}   # (r, g, b, a) -> [P list, I list]
def add(col, P, I):
    if not len(I): return
    T = cut_tris(P[I]);
    if not len(T): return
    P = T.reshape(-1, 3); I = np.arange(len(P)).reshape(-1, 3)
    g = groups.setdefault(col, [[], [], 0]); g[0].append(P); g[1].append(I + g[2]); g[2] += len(P)
def colour(m):
    f = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1]); return tuple(round(v, 3) for v in f)
NAVY = colour(next(m for m in j['materials'] if m['name'] == 'Color_I18'))
kept = cut = 0
def walk(i, W):
    global kept, cut
    n = j['nodes'][i]; W = W @ loc(n)
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            if p.get('mode', 4) != 4: continue
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3] * IN
            P = P - np.array([SX, SY, SZ])
            P[np.abs(P[:, 1] - DECKY) < 0.02, 1] = FP * H - 0.01   # (what stands on the deck reaches down to the game's)
            I = (acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            C = P[I].mean(1); col = colour(j['materials'][p.get('material', 0)])
            if P[:, 2].max() < -15: cut += len(I); continue     # (a stray piece far off the ship's side)
            drop = np.zeros(len(I), bool)
            # the stern's "Celebrity X Cruises": navy letters on the white hull under the navy band, the aft 40 m
            letters = (col == NAVY) & (C[:, 0] > 140) & (C[:, 1] > 1.0) & (C[:, 1] < 6.2)
            drop |= P[I][:, :, 1].max(1) < SEA
            flat = np.abs(P[I][:, :, 1] - (FP * H - 0.01)).max(1) < 0.001
            xs = P[I][:, :, 0]; over = flat & (xs.max(1) > DECK[0]) & (xs.min(1) < DECK[1]); drop |= over
            if over.any():   # a deck face that runs on past the ends keeps the part outside
                T = [t for f in P[I[over]] for t in outside(f, (DECK[0], DECK[1], 27, 29, -30, 30))]
                T = [t for t in T if np.linalg.norm(np.cross(t[1] - t[0], t[2] - t[0])) > 1e-6]
                if T: T = np.array(T); add(col, T.reshape(-1, 3), np.arange(len(T) * 3).reshape(-1, 3))
            cut += int(drop.sum()); I = I[~drop]; C = C[~drop]; letters = letters[~drop]
            f0, f1, fy0, fy1, fz0, fz1 = FUNNEL
            fun = (C[:, 0] > f0) & (C[:, 0] < f1) & (C[:, 1] > fy0) & (C[:, 1] < fy1) & (C[:, 2] > fz0) & (C[:, 2] < fz1) & (col[0] > 0.6) & (col[1] > 0.6)
            livery = tuple(LIVERY) + (1.0,)
            if col == NAVY: add(livery, P, I[~letters]); add((1.0, 1.0, 1.0, 1.0), P, I[letters])
            else: add(col, P, I[~fun])   # (the X stands proud of the funnel: taken off, not just repainted)
            kept += len(I)
    for c in n.get('children', []): walk(c, W)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
print('kept', kept, 'cut', cut)
# SketchUp's faces come with their back face as a second, reversed copy in the back colour (white): drawn two-sided, the two fought
# (the navy band came out white). Of each such pair the coloured one stays (the plain white one goes, unless both are white).
WHITES = {(1.0, 1.0, 1.0, 1.0)}
allk = []
for ci, (col, (Ps, Is, _)) in enumerate(groups.items()):
    P = np.concatenate(Ps); I = np.concatenate(Is); key = np.round(P[I] * 200).astype(np.int64).reshape(len(I), 9)
    tri = key.reshape(len(I), 3, 3); order = np.lexsort((tri[:, :, 2], tri[:, :, 1], tri[:, :, 0]), axis=1) if False else None
    s3 = np.sort(tri.view([('a', np.int64), ('b', np.int64), ('c', np.int64)]).reshape(len(I), 3), axis=1).view(np.int64).reshape(len(I), 9)
    allk.append((ci, s3))
own = {}
for ci, s3 in allk:
    col = list(groups.keys())[ci]; pri = 0 if col in WHITES else 1
    for t, k in enumerate(map(bytes, s3)):
        o = own.get(k)
        if o is None or pri > o[2]: own[k] = (ci, t, pri)
keepmask = {ci: np.zeros(len(s3), bool) for ci, s3 in allk}
for ci, t, _ in own.values(): keepmask[ci][t] = True
dups = 0
for ci, (col, g) in enumerate(list(groups.items())):
    P = np.concatenate(g[0]); I = np.concatenate(g[1]); m = keepmask[ci]; dups += int((~m).sum()); groups[col] = [[P], [I[m]], len(P)]
print('back-face copies dropped', dups)
# coarser away from the playable block: what is far from where you stand needs less (a cell size per point, from where it is). All the
# colours together, so that faces of two colours that met still meet
cols = list(groups); Ps = [np.concatenate(groups[c][0]) for c in cols]; Is = [np.concatenate(groups[c][1]) for c in cols]
off = np.cumsum([0] + [len(p) for p in Ps]); AP = np.concatenate(Ps); AI = np.concatenate([i + o for i, o in zip(Is, off)]); AC = np.concatenate([np.full(len(i), k) for k, i in enumerate(Is)])
far = (AP[:, 0] < NEAR[0]) | (AP[:, 0] > NEAR[1]); fine = (AP[:, 0] > FINE[0]) & (AP[:, 0] < FINE[1]) & (AP[:, 1] > FINE[2]) & (AP[:, 1] < FINE[3])
zone = np.where(fine, 2, np.where(far, 1, 0)); cs = np.array([CELL, FAR, FCELL])[zone]
area = np.linalg.norm(np.cross(AP[AI[:, 1]] - AP[AI[:, 0]], AP[AI[:, 2]] - AP[AI[:, 0]]), axis=1) / 2
wt = np.zeros(len(AP)); np.maximum.at(wt, AI.reshape(-1), np.repeat(area, 3))
key = np.c_[np.round(AP / cs[:, None]).astype(np.int64), zone]; ordr = np.lexsort((np.round(AP[:, 2], 4), np.round(AP[:, 1], 4), np.round(AP[:, 0], 4), -np.round(wt, 5)))
_, first, inv = np.unique(key[ordr], axis=0, return_index=True, return_inverse=True); rep = np.empty(len(AP), np.int64); rep[ordr] = inv.reshape(-1); V = AP[ordr][first]
out_groups = []
for k, col in enumerate(cols):
    I = rep[AI[AC == k]]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    if not len(I): continue
    I = I[np.sort(np.unique(np.sort(I, axis=1), axis=0, return_index=True)[1])]
    I = I[np.linalg.norm(np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]), axis=1) > 1e-7]
    if len(I): out_groups.append((col, V, I))
print('after clustering:', sum(len(g[2]) for g in out_groups), 'triangles in', len(out_groups), 'colours')
out = bytearray(); views = []; accs = []; meshes = []; mats = []; nodes = []
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v); out.extend(arr.tobytes()); return len(views) - 1
def add_acc(arr, ct, typ, target=34962, mm=False):
    a = {'bufferView': put(arr, target), 'componentType': ct, 'count': len(arr), 'type': typ}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
for k, (col, P, I) in enumerate(sorted(out_groups)):
    Q = P[I]; N = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    Pv = Q.reshape(-1, 3); Nv = np.repeat(N, 3, axis=0); key = np.round(np.c_[Pv * 1000, Nv * 100]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); Pv, Nv, Iv = Pv[first], Nv[first], inv.reshape(-1, 3)
    m = {'name': 'c%d' % k, 'pbrMetallicRoughness': {'baseColorFactor': list(col), 'metallicFactor': 0.0, 'roughnessFactor': 0.6}, 'doubleSided': True}   # (two-sided again: the back-face copies are gone)  single-sided: SketchUp's back faces come as a second, reversed copy in the back colour
    if col[3] < 0.99: m['alphaMode'] = 'BLEND'
    mats.append(m)
    prim = {'attributes': {'POSITION': add_acc(Pv.astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': add_acc(Nv.astype(np.float32), 5126, 'VEC3')},
            'indices': add_acc(Iv.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': len(mats) - 1}
    meshes.append({'name': 'c%d' % k, 'primitives': [prim]}); nodes.append({'name': 'c%d' % k, 'mesh': len(meshes) - 1})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/cruise_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0,
     'scenes': [{'nodes': [len(nodes)]}], 'nodes': nodes + [{'name': 'cruise', 'children': list(range(len(nodes)))}], 'meshes': meshes,
     'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB')

#!/usr/bin/env python3
# The terminal's container ship (q243, 2.5x since q245) from "Container Ship" by RM02 (CC BY 4.0, Sketchfab).
#   1. bakes the node transforms and places it on the quay side: 2.5x, bow to +x, its side on the quay at z -2;
#   2. the hull scales evenly with its deck (the hatch tops) at DECK; the side walkways are lifted flush with the hatches so the
#      deck is one floor, and the lashing bridges across the bays are cut out (the game puts its own containers there);
#   3. the deckhouse is stretched in height floor by floor so its three storeys and the bridge are the game's 3.2 m floors
#      (DECK, DECK + H, DECK + 2H, roof DECK + 3H), and the bridge storey's walls are cut out (the game draws the bridge with glass);
#   4. the model's deck containers are dropped; the hull's painted line name is painted out;
#   5. simplified (tools/qem.c, keep + seams locked), written to assets-src/ship.glb; tools/obf_glb.py packs it.
#   gcc -O2 -o /tmp/qem tools/qem.c -lm
#   python3 -I tools/ship_kit.py container_ship.glb assets-src/ship.glb
#   python3 tools/obf_glb.py assets-src/ship.glb public/models/terminal/ship.blx
# Keep the numbers here in step with public/js/core/maps/terminal.js (SHIP).
import sys, json, struct, io, os, tempfile, subprocess
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1:3]
QEM = os.environ.get('QEM', '/tmp/qem')
S, OX, OZ = 2.5, 36.0, -18.08           # game x = OX + S x, z = OZ + S z (model units); q245: 2.5x (was 1.25x, half size)
H = 3.2; DECK = 2 * H
HATCH = 7.45                             # model: the hatch tops (the deck)
# deckhouse heights, model y -> game y (q250: from the model's own levels): the deck storey with the overhang over the side
# walkways (model 8.69) at 2.5 m, its roof at DECK + H; the main block (no floors of its own: the game puts two in) to the bridge
# deck at DECK + 3H; the bridge storey DECK + 3H .. DECK + 4H
# (the model's walkways beside the deckhouse stand on a 0.5 m plinth, model 7.71: flattened to 2 cm over the deck, so the deck is one floor)
BY = ([HATCH, 7.71, 8.69, 9.65, 12.45, 13.32], [DECK, DECK + 0.02, DECK + 2.5, DECK + H, DECK + 3 * H, DECK + 4 * H])
# q250: the model is kept whole except what the game needs open. Everything here is cut exactly (a face crossing a cut is split
# along it, as tools/cruise_kit.py), by game boxes (x0, x1, y0, y1, z0, z1), measured from the model (terminal.js R2 .. RC are the
# rooms, 20 cm inside these walls):
#  - the deckhouse's insides (its own stairs and floors; the game builds the rooms there), 6 cm inside its walls: the deck storey
#    x 47.9..58.79 z -29.67..-6.49 up to under its roof (the low casing aft of x 47.9 stays closed), the main block x 50.53..58.79
#    z -26.78..-9.38 and the funnel casing x 45.73..50.53 z -20.75..-15.41 from there to under the bridge deck, the bridge
#    x 52.76..58.95 z -23.65..-12.51 and the chart room x 50.53..52.76 z -21.11..-15.04 (its floor too, the game draws its own);
#  - its outside doors and the bridge's windows (terminal.js OPENINGS / GLASS);
#  - walkway doorways through the low walls fore of the deckhouse and through each lashing bridge, both sides.
G = 0.06
GUT = [(47.9 + G, 58.79 - G, DECK - 0.1, DECK + H - 0.05, -29.67 + G, -6.49 - G),
       (50.53 + G, 58.79 - G, DECK + H - 0.1, DECK + 3 * H - 0.05, -26.78 + G, -9.38 - G), (45.73 + G, 50.53 + G, DECK + H - 0.1, DECK + 3 * H - 0.05, -20.75 + G, -15.41 - G),
       (52.76 + G, 58.95 - G, DECK + 3 * H - 0.1, DECK + 4 * H - 0.08, -23.65 + G, -12.51 - G), (50.53 + G, 52.76 + G, DECK + 3 * H - 0.1, DECK + 4 * H - 0.08, -21.11 + G, -15.04 - G)]
DOOR_H = 2.15
WIN = (DECK + 3 * H + 0.95, DECK + 3 * H + 2.75)
LASHX = [-33.92, -21.5, -9.1, 3.31, 15.72, 28.13, 60.08, 72.15, 84.55, 96.96, 109.37, 121.78, 134.2, 146.61]   # game x of the lashing bridges
OPEN = [(58.3, 59.1, DECK + 0.03, DECK + DOOR_H, -18.6, -17.4),                                                     # the deck storey, fore
        (49.4, 50.6, DECK + 0.03, DECK + DOOR_H, -29.98, -29.38), (49.4, 50.6, DECK + 0.03, DECK + DOOR_H, -6.79, -6.19),     # and its sides
        (58.6, 59.3, *WIN, -22.9, -13.3), (53.6, 58.2, *WIN, -23.95, -23.35), (53.6, 58.2, *WIN, -12.81, -12.21),   # the bridge's windows
        (39.9, 42.2, DECK + 0.03, DECK + 2.6, -33.6, -30.2), (39.9, 42.2, DECK + 0.03, DECK + 2.6, -6.2, -2.6)]   # the walkways' doorways (q252: not the deck under them)
OPEN += [(x0, x1, DECK + 0.03, DECK + 1.3, z0, z1) for x0, x1 in ((42.7, 43.2), (58.3, 59.2)) for z0, z1 in ((-33.3, -29.75), (-6.41, -2.85))]   # the curb and rail across the walkway ends by the deckhouse
# q252: the lashing bridges (the red frames across the deck every bay) gone altogether, from just over the deck up, between the
# ship's sides (he asked for them out; the deck under them stays)
OPEN += [(x - 0.5, x + 0.5, DECK + 0.03, DECK + 5.0, -34.05, -2.1) for x in LASHX]
CUTS = [] if os.environ.get('NOCUT') else GUT + OPEN
SOLID_SRC = 'public/js/core/maps/terminal-solids.js'      # what is left standing on the deck, as collision boxes (written below)
def clip(poly, ax, v, keep_hi):
    out = []; n = len(poly)
    for k in range(n):
        a, b = poly[k], poly[(k + 1) % n]; ia, ib = (a[ax] >= v) == keep_hi, (b[ax] >= v) == keep_hi
        if ia: out.append(a)
        if ia != ib: t = (v - a[ax]) / (b[ax] - a[ax]); out.append(a + (b - a) * t)
    return out
def outside(tri, box):   # the parts of a triangle (rows: position, normal, uv) outside a box, as triangles
    x0, x1, y0, y1, z0, z1 = box; res = []
    for planes in ([(0, x0, False)], [(0, x1, True)], [(0, x0, True), (0, x1, False), (1, y0, False)], [(0, x0, True), (0, x1, False), (1, y1, True)],
                   [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z0, False)], [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z1, True)]):
        poly = list(tri)
        for ax, v, hi in planes:
            poly = clip(poly, ax, v, hi)
            if len(poly) < 3: break
        if len(poly) >= 3: res += [np.array([poly[0], poly[k], poly[k + 1]]) for k in range(1, len(poly) - 1)]
    return res
def cut_tris(T):   # T: (n, 3, 8) rows x y z nx ny nz u v
    for bx in CUTS:
        P = T[:, :, :3]; lo, hi = P.min(1), P.max(1); x0, x1, y0, y1, z0, z1 = bx
        hit = (hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > y0) & (lo[:, 1] < y1) & (hi[:, 2] > z0) & (lo[:, 2] < z1)
        if not hit.any(): continue
        inside = (lo[:, 0] >= x0) & (hi[:, 0] <= x1) & (lo[:, 1] >= y0) & (hi[:, 1] <= y1) & (lo[:, 2] >= z0) & (hi[:, 2] <= z1)
        part = [t for i in np.nonzero(hit & ~inside)[0] for t in outside(T[i], bx)]
        part = [t for t in part if np.linalg.norm(np.cross(t[1, :3] - t[0, :3], t[2, :3] - t[0, :3])) > 1e-7]
        T = np.concatenate([T[~hit]] + ([np.array(part)] if part else []))
    return T
KEEP = 1.0                               # share of the triangles kept (edge collapse tore the hatch covers; left whole, ~100k)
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
got = {}
def walk(i, W):
    n = j['nodes'][i]; W = W @ loc(n)
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            mi = p.get('material', 0)
            if p.get('mode', 4) != 4 or j['materials'][mi]['name'] == 'Containers': continue
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
            N = acc(p['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(W[:3, :3]).T
            N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
            UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64)
            I = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            got.setdefault(mi, []).append([P, N, UV, I])
    for c in n.get('children', []): walk(c, W)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))

def ymap(y, bridge):
    if not bridge: return DECK + S * (y - HATCH), np.full(len(y), S)
    X, Y = BY; n = len(X) - 1; out = np.interp(y, X, Y)
    lo, hi = y < X[0], y > X[-1]; out[lo] = Y[0] + S * (y[lo] - X[0]); out[hi] = Y[-1] + S * (y[hi] - X[-1])
    seg = np.searchsorted(X, y).clip(1, n) - 1; k = np.array([(Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) for i in range(n)])[seg]; k[lo | hi] = S
    return out, k
for mi, parts in got.items():
    bridge = j['materials'][mi]['name'] == 'Bridge'
    for part in parts:
        P, N, UV, I = part
        # the deckhouse's fore and aft walls across the side galleries are opened, so the deck runs past it on both sides
        if not bridge:
            lift = (P[:, 1] > 6.55) & (P[:, 1] < 6.95) & (P[:, 0] > -32.4) & (P[:, 0] < 48.6); P[lift, 1] = HATCH
        y, k = ymap(P[:, 1], bridge)
        G = np.c_[OX + S * P[:, 0], y, OZ + S * P[:, 2]]
        N = np.c_[N[:, 0] / S, N[:, 1] / k, N[:, 2] / S]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        T = cut_tris(np.concatenate([G, N, UV], axis=1)[I]); G, N, UV = T[:, :, :3].reshape(-1, 3), T[:, :, 3:6].reshape(-1, 3), T[:, :, 6:8].reshape(-1, 2)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        _, first, inv = np.unique(np.round(np.c_[G * 1e4, N * 1e3, UV * 1e5]).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        G, N, UV, I = G[first], N[first], UV[first], inv.reshape(-1, 3)   # (shared points again after the cutting)
        part[:] = [G, N, UV, I]

# ---- simplify: each primitive ----
def qem(V, T, lock, target):
    dd = tempfile.mkdtemp(); a, b = os.path.join(dd, 'in.bin'), os.path.join(dd, 'out.bin')
    with open(a, 'wb') as f: f.write(struct.pack('<ii', len(V), len(T))); f.write(V.astype(np.float64).tobytes()); f.write(T.astype(np.int32).tobytes()); f.write(lock.astype(np.uint8).tobytes())
    subprocess.run([QEM, a, b, str(target), 'keep', 'lock'], check=True, stdout=subprocess.DEVNULL)
    r = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', r[:8]); o = 8 + nv * 24; T2 = np.frombuffer(r, np.int32, nt * 3, o).reshape(nt, 3); src = np.frombuffer(r, np.int32, nv, o + nt * 12)
    return T2, src
before = after = 0
for mi, parts in got.items():
    for part in parts:
        G, N, UV, I = part
        used = np.unique(I); remap = np.full(len(G), -1); remap[used] = np.arange(len(used)); G, N, UV, I = G[used], N[used], UV[used], remap[I]
        # the points as they are (a texture seam is two points, an open edge the simplifier holds in place), so every point left
        # keeps its own texture coordinates and normal
        n = len(I); before += n
        if n > 400 and KEEP < 1: T2, src = qem(G, I, np.zeros(len(G), bool), max(120, int(n * KEEP))); G, N, UV, I = G[src], N[src], UV[src], T2.astype(np.int64)
        part[:] = [G, N, UV, I]; after += len(I)
print('triangles', before, '->', after)

# ---- collision: what the model has standing on the deck (lashing bridges, the low walls, davits, stairs, posts), sampled on a 0.25 m
# grid between ankle and head height and merged into boxes. Not inside the deckhouse (the game's rooms) or over the hatches where the
# game stacks containers (a post between two stacks blocks nothing).
CELLS = 0.25
occ = set()
for mi, parts in got.items():
    for G, N, UV, I in parts:
        T = G[I]; lo, hi = T[:, :, 1].min(1), T[:, :, 1].max(1); keep = (hi > DECK + 0.2) & (lo < DECK + 1.9)
        for t in T[keep]:
            e = max(np.linalg.norm(t[1] - t[0]), np.linalg.norm(t[2] - t[0]), np.linalg.norm(t[2] - t[1])); n = int(e / 0.08) + 1
            for a_ in range(n + 1):
                for b_ in range(n + 1 - a_):
                    p_ = t[0] + (t[1] - t[0]) * a_ / n + (t[2] - t[0]) * b_ / n
                    if DECK + 0.2 < p_[1] < DECK + 1.9: occ.add((int(np.floor(p_[0] / CELLS)), int(np.floor(p_[2] / CELLS))))
def skip(cx, cz):
    x, z = (cx + 0.5) * CELLS, (cz + 0.5) * CELLS
    if 42.7 < x < 59.0 and -29.9 < z < -6.3: return True                       # the deckhouse (and the casing aft: terminal.js ANNEX)
    if -29.06 < z < -7.1 and -46 < x < 159: return True                         # the hatches (the game's stacks)
    return not (-47 < x < 160 and -34.3 < z < -1.9)
occ = {c for c in occ if not skip(*c)}
boxes = []
for cz in sorted({c[1] for c in occ}):
    xs = sorted(c[0] for c in occ if c[1] == cz); s0 = prev = xs[0]
    for x in xs[1:] + [None]:
        if x is not None and x == prev + 1: prev = x; continue
        boxes.append([s0, prev + 1, cz, cz + 1]); 
        if x is not None: s0 = prev = x
merged = {}
for b in boxes: merged.setdefault((b[0], b[1]), []).append(b[2])
out_b = []
for (a_, b_), zs in merged.items():
    zs.sort(); s0 = prev = zs[0]
    for z in zs[1:] + [None]:
        if z is not None and z == prev + 1: prev = z; continue
        out_b.append([round(a_ * CELLS, 2), round(b_ * CELLS, 2), round(s0 * CELLS, 2), round((prev + 1) * CELLS, 2)])
        if z is not None: s0 = prev = z
open(SOLID_SRC, 'w').write('// Written by tools/ship_kit.py: the terminal ship model\'s own things standing on its deck, as collision boxes [x0, x1, z0, z1]\n'
    '// (from the deck to head height). Do not edit by hand.\nexport default ' + json.dumps(out_b, separators=(',', ':')) + ';\n')
print('deck solids', len(out_b))

# ---- textures: the hull's line name painted out (the black band under it) ----
def img_bytes(i):
    bv = j['bufferViews'][j['images'][i]['bufferView']]; return B[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
def tex_of(m, k): t = m.get(k) or m.get('pbrMetallicRoughness', {}).get(k); return j['textures'][t['index']]['source'] if t else None
newimg = {}
hm = next(m for m in j['materials'] if m['name'] == 'Hull'); hi = tex_of(hm, 'baseColorTexture')
im = Image.open(io.BytesIO(img_bytes(hi))).convert('RGB'); A = np.array(im); band = A[905:1016, 420:606]
band[:] = np.median(A[1010:1024, 300:420].reshape(-1, 3), axis=0).astype(np.uint8); buf = io.BytesIO(); Image.fromarray(A).save(buf, 'JPEG', quality=88); newimg[hi] = (buf.getvalue(), 'image/jpeg')

out = bytearray(); views = []; accs = []; meshes = []; mats = []; nodes = []; images = []; textures = []; imgmap = {}
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    raw = arr if isinstance(arr, (bytes, bytearray)) else arr.tobytes()
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw)}
    if target: v['target'] = target
    views.append(v); out.extend(raw); return len(views) - 1
def add_acc(arr, ct, typ, target=34962, mm=False):
    a = {'bufferView': put(arr, target), 'componentType': ct, 'count': len(arr), 'type': typ}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
def texref(src):
    if src not in imgmap:
        data, mime = newimg.get(src, (img_bytes(src), j['images'][src].get('mimeType', 'image/png')))
        images.append({'bufferView': put(data), 'mimeType': mime}); textures.append({'source': len(images) - 1, 'sampler': 0}); imgmap[src] = len(textures) - 1
    return {'index': imgmap[src]}
for mi, parts in got.items():
    m = j['materials'][mi]; nm = {'name': m['name'], 'doubleSided': True, 'pbrMetallicRoughness': {}}
    for k in ('baseColorTexture', 'metallicRoughnessTexture'):
        s = tex_of(m, k)
        if s is not None: nm['pbrMetallicRoughness'][k] = texref(s)
    if tex_of(m, 'normalTexture') is not None: nm['normalTexture'] = texref(tex_of(m, 'normalTexture'))
    if tex_of(m, 'emissiveTexture') is not None: nm['emissiveTexture'] = texref(tex_of(m, 'emissiveTexture')); nm['emissiveFactor'] = [1, 1, 1]
    if m.get('alphaMode'): nm['alphaMode'] = m['alphaMode']
    mats.append(nm)
    G = np.concatenate([p[0] for p in parts]); N = np.concatenate([p[1] for p in parts]); UV = np.concatenate([p[2] for p in parts])
    off = np.cumsum([0] + [len(p[0]) for p in parts])[:-1]; I = np.concatenate([p[3] + o for p, o in zip(parts, off)])
    used = np.unique(I); remap = np.full(len(G), -1); remap[used] = np.arange(len(used)); G, N, UV, I = G[used], N[used], UV[used], remap[I]
    prim = {'attributes': {'POSITION': add_acc(G.astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': add_acc(N.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': add_acc(UV.astype(np.float32), 5126, 'VEC2')},
            'indices': add_acc(I.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': len(mats) - 1}
    meshes.append({'name': m['name'], 'primitives': [prim]}); nodes.append({'name': 'ship' + m['name'], 'mesh': len(meshes) - 1})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/ship_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0,
     'scenes': [{'nodes': [len(nodes)]}], 'nodes': nodes + [{'name': 'ship', 'children': list(range(len(nodes)))}], 'meshes': meshes, 'materials': mats,
     'textures': textures, 'images': images, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB')

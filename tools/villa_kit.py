#!/usr/bin/env python3
# The villa from "Modern Coastal Hillside Villa" by Visthetique (Sketchfab), CC BY 4.0.
#   1. scales the model to game metres (S = 0.154, a door 2.1 m, storeys 3.2 m) and moves it so the living floor lands on y = 0
#      (game = S * (model + (60, -39.65, 92))), then stretches it K = 1.4 times along x and z, not up (q215: the house as modelled
#      had a third of the mansion's floor space): rooms, halls, doors (0.66 -> 0.92 m) and the stair's lanes widen, every height
#      stays; the loose furniture, fittings, planting and rocks keep their real size and only move with the stretch. The house
#      lies within about x 0..22.5, z 6..21; the street and garage at y -3.2 on the south (+z), the pool terrace on the north;
#   2. drops the car (a real make), the trees and the bonsai (the game plants its own), the door leaves and the glass of the doors
#      the squad uses and the front door's leaf (the game hangs its own doors), the kitchen's spice rack and
#      colander (tens of thousands of triangles for a few jars) and the garage door (left open: the street-level way in), and
#      empties the model's basement under the house and terrace (the game builds its own rooms there), and opens the living floor's
#      slab over the stair's lower flight;
#   3. keeps the building's own geometry; the furniture, fittings and planting (parts under BIG m across, over 200 triangles) are
#      vertex-clustered at CS m; textures shrink to 512 px (JPEG where opaque); transmission glass becomes plain see-through glass;
#   4. writes the walkable heights (floors, terraces, the stair, the garden) on a 0.25 m grid and the collision (walls, steps,
#      counters, rocks, planters) as boxes from a 5 cm grid, the glass panes as their own boxes, and where the model's trees stood.
#   python3 -I tools/villa_kit.py <model .glb> assets-src/villa-kit.glb public/js/core/maps/villa-scene.js
#   python3 tools/obf_glb.py assets-src/villa-kit.glb public/models/villa/house.blx
import sys, json, struct, math, os, io, re
import numpy as np
from PIL import Image
SRC, DST, SCENEJS = sys.argv[1:4]
S, OFF = 0.154, np.array([60.0, -39.65, 92.0])
K = 1.4   # the stretch along x and z
# keep their real size (each moved as a whole to where the stretch puts its middle)
REAL = re.compile(r'^(DiningTable|Cylinder|Sphere|Faucet|OutdoorDining|sunbed|Plane(\.\d+)?_(BBQ|Black|Glass)|plants|rock|ferns|trop_leav|Cube(\.\d+)?_TilesTravertine|Cube\.028_|Plane\.002_)')
# (but the kitchen island's sink basin stretches with the island it is set in: q227, real size it left a gap round it)
NOTREAL = re.compile(r'^Faucet2_(Sink2|Sink2Metal|Hole)_')
# pieces that move together, by their common middle (q227: moved one by one, the barbecue counter's parts no longer met)
GROUPS = [('bbq', re.compile(r'^(Cube\.028_|Faucet1_|Plane\.005_)')), ('coffee', re.compile(r'^(Plane_Black|Plane\.002_)')), ('dining', re.compile(r'^DiningTable'))]
def groupof(name): return next((g for g, rx in GROUPS if rx.match(name)), None)
def stretch(G, NR, real):
    G = G.copy()
    if real is not None: G[:, [0, 2]] += real[[0, 2]] * (K - 1); return G, NR
    G[:, 0] *= K; G[:, 2] *= K
    if NR is not None: NR = NR.copy(); NR[:, 0] /= K; NR[:, 2] /= K; NR /= np.maximum(np.linalg.norm(NR, axis=1, keepdims=True), 1e-12)
    return G, NR
CS, BIG, TILE = float(os.environ.get('CS', 0.035)), float(os.environ.get('BIG', 4.0)), 20.0
# what goes: the car, the model's trees (positions kept for the game's own), the door leaves, the jars, the garage door
DROP = re.compile(r'^(Porsche|Oak\+Tree|DogwoodTree|Bonsai|Door)(\.\d+)?_|Faucet1(\.\d+)?_(Spice|SpicyRack|Salt|Oregano|Cayenne|BlackPepper|Sink3Colander|Sink3Gird|Cable)|^Plane(\.\d+)?_synthetic_wood|^Cube\.(018_Chrome|021_Glass|023_Glass|023_Chrome|024_Chrome|024_Glass|018_Wood049)_|^Stair_WindowFrame_')
# (q262: and the stair's handrails, his call: the bar on its glass, the lit wooden rails on its wall, both flights)
# q264: the lit wooden rails on the stairwell's wall (both flights) are pressed flat into the wall as plaster: the wall has no faces
# behind them (taken off, they left black slots the length of the flights)
RAILFLAT = re.compile(r'^Cube\.01[47]_(Wood049|Light)_')
TREES = re.compile(r'^(Oak\+Tree|DogwoodTree|Bonsai)')
# the model's basement under the house and the terrace: emptied (the game's rooms; the same footprint as BASE in
# js/core/maps/villa.js, in the stretched frame, 10 cm in from its edges so the facades on them stay); the stair down stays.
# Out of it, the garden and the ground stay (q226: a box round it all took the front garden's ground beside the garage).
BASE = [(1.0, 24.5, -3.0, 16.5), (1.0, 17.5, 16.5, 19.5), (1.0, 9.0, 19.5, 21.42)]   # (q251: out to the pool's wall)
def inbase(c, e=0.1):
    # (within e of the footprint's outer edge is out; not where two of its rectangles meet)
    def isin(x, z): return np.any([(x > r[0]) & (x < r[1]) & (z > r[2]) & (z < r[3]) for r in BASE], axis=0)
    x, z = c[:, 0] * K, c[:, 2] * K
    return isin(x, z) & isin(x + e, z) & isin(x - e, z) & isin(x, z + e) & isin(x, z - e)
# bigger than modelled: the dining set and the living room's sofa (q226: small beside a person), across and a little up
SCALE = re.compile(r'^(DiningTable|Cylinder_Couch)')
# (q227: another 10%)
SCXZ, SCY = 1.375, 1.15
# the living floor's slab over the stair's lower flight and half landing (the model closes it over them: 1.4 m of headroom)
# q251: the whole stairwell (both lanes, the half landing), through the living floor's slab and the bedroom floor's: the flights
# themselves are the floor there (he walked through slab left over the stair)
# (all but the strip where the east lane's flight arrives, x 14.08.. z ..14.8 in the game: that strip is each floor's top step)
# q253: from where each flight's first tread is off the floor (from the ends of the treads the floor led onto them), and cut
# exactly (the floors' big faces ran through the stairwell, their middles outside it, so they stayed: the shard of floor)
SLABCUT = (9.15, 10.06, 9.643, 13.3, -0.45, 0.05)
SLABCUT2 = (9.15, 10.06, 9.643, 13.3, 3.0, 3.3)   # (from 3.0: the top treads, 2.94, are floor)
SLABCUT3 = (10.06, 11.05, 10.84, 13.3, -0.45, 0.05)
SLABCUT4 = (10.06, 11.05, 10.0, 13.3, 3.0, 3.3)
# game frame: x0 x1 y0 y1 z0 z1
EXACT = [(b[0] * K, b[1] * K, b[4], b[5], b[2] * K, b[3] * K) for b in (SLABCUT, SLABCUT2, SLABCUT3, SLABCUT4)]
# q268: the tall window beside the kitchen island (west wall, x 1.6, z 14.5..15.65) is a glass door now (villa.js OPENINGS): its pane
# and sill below the door's head (2.14 m) cut out, the glass over it kept. Game frame; the walls' edge rule does not apply to it.
EXACT.append((1.45, 1.8, -0.05, 2.14, 14.5, 15.65, 'all'))
# q262: walls standing on a stairwell cut's edges are kept whole (cut, they left holes the height of the slab, the stone of the
# wall's outer face showing through): a face that stands up (normal within ~17 degrees of level) with its middle within 20 cm
# of one of the box's sides, in that box's frame
def onedge(T, boxes, e):
    P = T[:, :, :3] if T.shape[-1] > 3 else T; c = P.mean(1)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ny = np.abs(n[:, 1]) / np.maximum(np.linalg.norm(n, axis=1), 1e-12)
    keep = np.zeros(len(P), bool)
    for b in boxes:
        x0, x1, z0, z1 = b
        near = (((np.abs(c[:, 0] - x0) < e) | (np.abs(c[:, 0] - x1) < e)) & (c[:, 2] > z0 - e) & (c[:, 2] < z1 + e)) | (((np.abs(c[:, 2] - z0) < e) | (np.abs(c[:, 2] - z1) < e)) & (c[:, 0] > x0 - e) & (c[:, 0] < x1 + e))
        keep |= near
    return keep & (ny < 0.3)
SLABXZ = [(b[0], b[1], b[2], b[3]) for b in (SLABCUT, SLABCUT2, SLABCUT3, SLABCUT4)]
def clip(poly, ax, v, keep_hi):
    out = []; n = len(poly)
    for k in range(n):
        a, b = poly[k], poly[(k + 1) % n]; ia, ib = (a[ax] >= v) == keep_hi, (b[ax] >= v) == keep_hi
        if ia: out.append(a)
        if ia != ib: t = (v - a[ax]) / (b[ax] - a[ax]); out.append(a + (b - a) * t)
    return out
def outside(tri, box):   # the parts of a triangle (rows: position, normal, uv) outside a box
    x0, x1, y0, y1, z0, z1 = box; res = []
    for planes in ([(0, x0, False)], [(0, x1, True)], [(0, x0, True), (0, x1, False), (1, y0, False)], [(0, x0, True), (0, x1, False), (1, y1, True)],
                   [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z0, False)], [(0, x0, True), (0, x1, False), (1, y0, True), (1, y1, False), (2, z1, True)]):
        poly = list(tri)
        for ax, v, hi in planes:
            poly = clip(poly, ax, v, hi)
            if len(poly) < 3: break
        if len(poly) >= 3: res += [np.array([poly[0], poly[k], poly[k + 1]]) for k in range(1, len(poly) - 1)]
    return res
def cut_exact(G, UV, I, NR):
    T = np.concatenate([G, NR, UV], axis=1)[I]; touched = False
    for bx in EXACT:
        P = T[:, :, :3]; lo, hi = P.min(1), P.max(1); x0, x1, y0, y1, z0, z1 = bx[:6]
        hit = (hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > y0) & (lo[:, 1] < y1) & (hi[:, 2] > z0) & (lo[:, 2] < z1)
        if len(bx) < 7: hit &= ~onedge(P, [(x0, x1, z0, z1)], 0.2)
        if not hit.any(): continue
        touched = True; part = [t for i in np.nonzero(hit)[0] for t in outside(T[i], bx[:6])]
        part = [t for t in part if np.linalg.norm(np.cross(t[1, :3] - t[0, :3], t[2, :3] - t[0, :3])) > 1e-8]
        T = np.concatenate([T[~hit]] + ([np.array(part)] if part else []))
    if not touched: return G, UV, I, NR
    return T[:, :, :3].reshape(-1, 3), T[:, :, 6:8].reshape(-1, 2), np.arange(len(T) * 3).reshape(-1, 3), T[:, :, 3:6].reshape(-1, 3)
# and the garage's doorway (the model hangs plaster in it, behind its door)
CUTS = [SLABCUT, SLABCUT2, SLABCUT3, SLABCUT4, (0.7, 5.66, 14.8, 15.3, -3.3, -0.3)]
# q251: the pool's concrete basin, under its coping (the game draws a deep one: the basement's windows look into it)
POOLCUT = (9.0 / K, 24.0 / K, -8.2 / K, -2.8 / K, -1.6, -0.05)
# and the strip of the living floor's concrete left over the upper half of the basement flight (q227: it stuck out over the
# stairwell); only that piece's faces (the stair's own top treads are at the same height)
STRIP = ('Plane_Concrete048', (10.05, 11.05, 9.76, 12.05, -0.15, 0.05))
def incut(c): return np.any([(c[:, 0] > b[0]) & (c[:, 0] < b[1]) & (c[:, 2] > b[2]) & (c[:, 2] < b[3]) & (c[:, 1] > b[4]) & (c[:, 1] < b[5]) for b in CUTS], axis=0)
# not floors: furniture, fittings, planting, water, glass, rugs
NOTFLOOR = re.compile(r'^(Faucet|Sink|DiningTable|OutdoorDining|sunbed|Cylinder|Sphere|Plane(\.\d+)?_(BBQ|Black|Glass)|plants|Bonsai|ferns|trop_leav|Water|rock|Cube(\.\d+)?_(Glass|Glassend|TilesTravertine))')
# not solid: planting, water, rugs (flat on the floor), the glass (its own boxes)
NOSOLID = re.compile(r'^(Bonsai|ferns|trop_leav|Water|Plane(\.\d+)?__0|DiningTable(\.\d+)?_DiningRug)')
GLASSM = {'Glass', 'Glassend'}
# q264: the building's walls (their faces that stand up) also get boxes of their own, from the faces alone: see WALLS below
WALLM = {'Plaster', 'rock_wall_11_disp_2k', 'Concrete048'}
FOLIAGE = re.compile(r'^(Bonsai|ferns|trop_leav|plants)')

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

WFRAME = next(i for i, m in enumerate(j['materials']) if m.get('name') == 'WindowFrame')
# the groups' middles (and their lowest points), in the unstretched frame
gsum = {}
def gwalk(i, W):
    n = j['nodes'][i]; W = W @ loc(n); g = groupof(n.get('name', ''))
    if 'mesh' in n and g:
        for p in j['meshes'][n['mesh']]['primitives']:
            if p.get('mode', 4) != 4: continue
            G = S * ((np.c_[acc(p['attributes']['POSITION']).astype(np.float64), np.ones(j['accessors'][p['attributes']['POSITION']]['count'])] @ W.T)[:, :3] + OFF)
            a = gsum.setdefault(g, [np.zeros(3), 0, 1e9]); a[0] += G.sum(0); a[1] += len(G); a[2] = min(a[2], G[:, 1].min())
    for c in n.get('children', []): gwalk(c, W)
for r in j['scenes'][0]['nodes']: gwalk(r, np.eye(4))
GMID = {g: (a[0] / a[1], a[2]) for g, a in gsum.items()}
parts = {}; solids = []; floorsT = []; glassT = []; trees = []; waterT = []; wallT = []
def walk(i, W):
    n = j['nodes'][i]; W = W @ loc(n); name = n.get('name', '')
    if 'mesh' in n:
        prims = [p for p in j['meshes'][n['mesh']]['primitives'] if p.get('mode', 4) == 4]
        Gs = [S * ((np.c_[acc(p['attributes']['POSITION']).astype(np.float64), np.ones(j['accessors'][p['attributes']['POSITION']]['count'])] @ W.T)[:, :3] + OFF) for p in prims]
        # a real-size piece moves by its middle (all its parts together)
        real = np.concatenate(Gs).mean(0) if REAL.match(name) and not NOTREAL.match(name) and Gs else None
        foot = np.concatenate(Gs)[:, 1].min() if Gs else 0.0
        if real is not None and groupof(name): real, foot = GMID[groupof(name)][0].copy(), GMID[groupof(name)][1]
        for p, G in zip(prims, Gs):
            I = (acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(G))).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            if TREES.match(name): trees.append(stretch(G[I].reshape(-1, 3), None, None)[0]); continue
            if DROP.search(name): continue
            mi = p.get('material', 0); mname = j['materials'][mi].get('name', '')
            # (the cuts are in the unstretched frame)
            if not name.startswith('Stair'):
                # in the basement: a face whose middle is under the living floor, or one that hangs below it without reaching
                # 30 cm over it (the slivers of the model's own basement walls that crossed the game's hall)
                T0 = G[I]; c = T0.mean(1); low = (c[:, 1] < -0.3) | ((T0[:, :, 1].min(1) < -0.5) & (T0[:, :, 1].max(1) < 0.3))
                gone = inbase(c) & low
                gone |= incut(c) & ~onedge(T0, SLABXZ, 0.2 / K)
                # q262: the stub of the model's plaster wall left standing in the library's back room (x 17.2..17.5, z 17.0..17.3):
                # the footprint's edge rule kept it, but the game's own wall stands behind it
                gone |= (c[:, 0] > 16.9 / K) & (c[:, 0] < 17.7 / K) & (c[:, 2] > 16.5 / K) & (c[:, 2] < 19.5 / K) & (c[:, 1] < -0.25) & (c[:, 1] > -3.4)
                # q267: and every face with a corner inside that back room (x 15.5..17.5, z 16.5..19.5, under the living floor): the
                # middle rule left shards of big faces standing in it, and their walls blocked the way to the hostage
                inr = (T0[:, :, 0] > 15.55 / K) & (T0[:, :, 0] < 17.45 / K) & (T0[:, :, 2] > 16.55 / K) & (T0[:, :, 2] < 19.45 / K) & (T0[:, :, 1] < -0.25) & (T0[:, :, 1] > -3.4)
                gone |= inr.any(axis=1)
                if j['materials'][p.get('material', 0)].get('name', '') == 'Concrete048': b = POOLCUT; gone |= (c[:, 0] > b[0]) & (c[:, 0] < b[1]) & (c[:, 2] > b[2]) & (c[:, 2] < b[3]) & (c[:, 1] > b[4]) & (c[:, 1] < b[5])
                if name.startswith(STRIP[0]): b = STRIP[1]; gone |= (c[:, 0] > b[0]) & (c[:, 0] < b[1]) & (c[:, 2] > b[2]) & (c[:, 2] < b[3]) & (c[:, 1] > b[4]) & (c[:, 1] < b[5])
                I = I[~gone]
            if not len(I): continue
            NR = acc(p['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(W[:3, :3]).T if 'NORMAL' in p['attributes'] else np.zeros((len(G), 3)); NR /= np.maximum(np.linalg.norm(NR, axis=1, keepdims=True), 1e-12)
            G, NR = stretch(G, NR, real)
            if real is not None and SCALE.match(name):
                mid = real.copy(); mid[[0, 2]] *= K; sc = np.array([SCXZ, SCY, SCXZ])
                G = G - [mid[0], foot, mid[2]]; G = G * sc + [mid[0], foot, mid[2]]
                NR = NR / sc; NR /= np.maximum(np.linalg.norm(NR, axis=1, keepdims=True), 1e-12)
            UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(G), 2))
            if RAILFLAT.match(name):
                G = G.copy(); G[:, 0] = 15.276; NR = np.tile([-1.0, 0.0, 0.0], (len(G), 1)); UV = G[:, [2, 1]] * 0.5
                mi = next(q for q, m in enumerate(j['materials']) if m.get('name') == 'Plaster'); mname = 'Plaster'
            if not name.startswith('Stair'):
                G, UV, I, NR = cut_exact(G, UV, I, NR)
                if not len(I): continue
            parts.setdefault(mi, []).append((G, UV, I, NR, name))
            T = G[I]
            if mname == 'Water': waterT.append(T)
            if mname in GLASSM: glassT.append(T); continue
            if not NOSOLID.search(name): solids.append(T)
            if mname in WALLM: wallT.append(T)
            if not NOTFLOOR.search(name): floorsT.append(T)
    for c in n.get('children', []): walk(c, W)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
# q267: the pool's pair of sunbeds copied up onto the bedroom floor's big terrace (its west end, x 5.2..8.0, z 1.9..3.9, floor 3.2)
SUNMOVE = np.array([6.6 - 20.26, 3.2, 2.9 + 0.9])
# the middles (x, z) of the pair's two beds, from all their parts (split at the pair's middle, x 20.26)
_bt = [np.concatenate([G[I] for G, UV, I, NR, name in lst if name.startswith('sunbed')]) for lst in parts.values() if any(e[4].startswith('sunbed') for e in lst)]
_bt = np.concatenate(_bt); _bc = _bt.mean(1)
BEDMID = [((lambda P: ((P[:, 0].min() + P[:, 0].max()) / 2, (P[:, 2].min() + P[:, 2].max()) / 2))(_bt[m].reshape(-1, 3))) for m in (_bc[:, 0] < 20.26, _bc[:, 0] >= 20.26)]
print('sunbeds', BEDMID)
for mi, lst in list(parts.items()):
    for G, UV, I, NR, name in list(lst):
        if not name.startswith('sunbed'): continue
        G2 = G + SUNMOVE; parts[mi].append((G2, UV, I, NR, name + '_up')); T = G2[I]
        if not NOSOLID.search(name): solids.append(T)
        if not NOTFLOOR.search(name): floorsT.append(T)
        # q270: and each bed of the pair on its own, twice more, along the east terrace's railing (where an armchair and a cabinet
        # stood, his call): the pair's west bed to (21.8, 8.4), its east one to (21.8, 10.8)
        cx = G[I].mean(1)[:, 0]
        for half, to in ((cx < 20.26, (21.8, 8.4)), (cx >= 20.26, (21.8, 10.8))):
            Ih = I[half]
            if not len(Ih): continue
            c0 = BEDMID[0 if to[1] < 9 else 1]
            G3 = G + np.array([to[0] - c0[0], 3.2, to[1] - c0[1]]); parts[mi].append((G3, UV, Ih, NR, name + '_east')); T = G3[Ih]
            if not NOSOLID.search(name): solids.append(T)
            if not NOTFLOOR.search(name): floorsT.append(T)
# q266: the stairwell lined: plaster walls straight down from the living floor to the basement floor on the opening's three closed
# sides (west, south, east; the north side is the way in, above and below). They hide the cut slab's edges
# and the gaps round the basement's own stair room (holes he could see looking down). Game frame; they are walls (shots, walking).
def liner(a0, a1, along, at, y0, y1, nrm):
    if along == 'z': G = np.array([[at, y0, a0], [at, y0, a1], [at, y1, a1], [at, y1, a0]], float)
    else: G = np.array([[a0, y0, at], [a1, y0, at], [a1, y1, at], [a0, y1, at]], float)
    I = np.array([[0, 1, 2], [0, 2, 3]]) if np.dot(np.cross(G[1] - G[0], G[2] - G[0]), nrm) > 0 else np.array([[0, 2, 1], [0, 3, 2]])
    NR = np.tile(np.array(nrm, float), (4, 1)); UV = np.c_[G[:, 0] + G[:, 2], G[:, 1]] * 0.5
    mi = next(q for q, m in enumerate(j['materials']) if m.get('name') == 'Plaster')
    parts.setdefault(mi, []).append((G, UV, I, NR, 'StairLiner')); T = G[I]; solids.append(T); wallT.append(T)
# The south and east ones run on up to the bedroom floor's ceiling, 1.5 cm in front of the walls there (plain plaster, no windows),
# so they also cover the gaps the cuts left at the bedroom floor's slab and at the foot of those walls.
liner(13.5, 18.045, 'z', 12.82, -3.2, -0.005, (1, 0, 0))
liner(12.82, 15.265, 'x', 18.045, -3.2, 6.25, (0, 0, -1))
liner(13.6, 18.045, 'z', 15.265, -3.2, 6.25, (-1, 0, 0))
# q296: in the basement the east one now starts at the stair room's north wall (z 13.5), not 10 cm short of it: the slot between them
# showed into the space behind it (between it and the room's east wall at x 15.5). And the strip between the west one and the room's
# west wall (x 12.5..12.82) is capped where it meets the way in
liner(13.5, 13.6, 'z', 15.265, -3.2, -0.005, (-1, 0, 0))
liner(12.5, 12.82, 'x', 13.5, -3.2, -0.005, (0, 0, -1))
# q276: the upstand under the landing's glass rail (x 9.81..14.08, z 13.64..13.82, y 3.09..3.42): the cut at x 12.81 left wedge-shaped
# slots in both its faces (light showed through beside the top of the stair); each face covered again, 3 mm proud
liner(9.81, 14.08, 'x', 13.823, 3.09, 3.42, (0, 0, 1))
liner(11.25, 14.08, 'x', 13.637, 3.2, 3.42, (0, 0, -1))
# and the 14 cm slot left open between the landing's floor (to z 13.5) and the upstand, over the top of the stair (seen from the hall
# below, the feet of anyone on the landing showed through): floored with the stair's stone (a threshold strip at the foot of the
# upstand), its underside plastered
def flat(x0, x1, z0, z1, y, up, mat):
    G = np.array([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], float); n = (0, 1 if up else -1, 0)
    I = np.array([[0, 1, 2], [0, 2, 3]]) if np.dot(np.cross(G[1] - G[0], G[2] - G[0]), n) > 0 else np.array([[0, 2, 1], [0, 3, 2]])
    NR = np.tile(np.array(n, float), (4, 1)); UV = np.c_[G[:, 0], G[:, 2]] * 0.5
    mi = next(q for q, m in enumerate(j['materials']) if m.get('name') == mat)
    # the texture laid as on the floor beside it: its UVs fitted (as a plane) to that floor's corners within a metre and a half
    V = [(g, u) for g2, uv2, _i, _n, _m in parts.get(mi, []) for g, u in zip(g2, uv2) if abs(g[1] - y) < 0.02 and x0 - 1.5 < g[0] < x1 + 1.5 and z0 - 1.5 < g[2] < z1 + 1.5]
    if len(V) >= 3: A = np.array([[g[0], g[2], 1] for g, _u in V]); Bm = np.array([u for _g, u in V]); C = np.linalg.lstsq(A, Bm, rcond=None)[0]; UV = np.c_[G[:, 0], G[:, 2], np.ones(4)] @ C
    parts.setdefault(mi, []).append((G, UV, I, NR, 'StairLiner'))
flat(12.8, 14.08, 13.49, 13.65, 3.2, True, 'TilesTravertine')
flat(12.8, 14.08, 13.49, 13.65, 3.09, False, 'Plaster')
# q279: and the upstand's whole underside, 2 mm under the model's own ceiling (the cut left it open in slivers along its length: from
# the hall below the ceiling showed a slot into the upstand)
flat(9.81, 14.08, 13.49, 13.823, 3.088, False, 'Plaster')
print(len(parts), 'materials,', sum(len(I) for v in parts.values() for _, _, I, _n, _m in v), 'triangles kept')

# ---- simplify: furniture, fittings and planting clustered; the building keeps its own geometry ----
def weld(P, UV, I, NR):
    key = np.round(np.c_[P * 2000, UV * 4000, NR * 100]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], UV[first], inv.reshape(-1)[I], NR[first]
merged = {}
for key, lst in parts.items():
    out = []
    for G, UV, I, NR, name in lst:
        used, I = np.unique(I.reshape(-1), return_inverse=True); I = I.reshape(-1, 3); G, UV, NR = G[used], UV[used], NR[used]
        G, UV, I, NR = weld(G, UV, I, NR); n = len(I); ext = (G.max(0) - G.min(0)).max()
        # (the dining chairs and the sofa finer: at CS their curved shells tore)
        cs = CS * (2.0 if FOLIAGE.match(name) else 0.4 if SCALE.match(name) else 1.0)
        # (not the planting: its leaves are cut out of their texture, and moving their corners showed the texture's blue ground)
        # (q251: not the dining chairs: he wants them as modelled, to check them for holes)
        if n > 200 and not FOLIAGE.match(name) and not name.startswith(('DiningTable', 'Stair')) and (ext < BIG or name.startswith('rock')):
            ck = np.c_[np.floor(G / cs), np.floor(UV * 6)].astype(np.int64); _, first, inv = np.unique(ck, axis=0, return_index=True, return_inverse=True)
            I2 = inv.reshape(-1)[I]; ok = (I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2]); I2 = I2[ok]
            cnt = np.bincount(inv.reshape(-1))[:, None]
            Gm = np.zeros((len(first), 3)); np.add.at(Gm, inv.reshape(-1), G); Gm /= cnt
            Nm = np.zeros((len(first), 3)); np.add.at(Nm, inv.reshape(-1), NR); Nm /= np.maximum(np.linalg.norm(Nm, axis=1, keepdims=True), 1e-12)
            G, UV, I, NR = Gm, UV[first], I2, Nm
        out.append((G, UV, I, NR))
    off = np.cumsum([0] + [len(g) for g, _, _, _ in out])[:-1]
    merged[key] = (np.concatenate([g for g, _, _, _ in out]), np.concatenate([u for _, u, _, _ in out]), np.concatenate([i + o for (_, _, i, _), o in zip(out, off)]), np.concatenate([nr for _, _, _, nr in out]))
print('after simplifying:', sum(len(v[2]) for v in merged.values()), 'triangles'); print(sorted([(len(v[2]), j['materials'][k]['name']) for k, v in merged.items()])[-14:])

# ---- walkable heights and collision ----
GX0, GX1, GZ0, GZ1 = -17.0, 42.0, -25.0, 45.0
F = 0.05; FNX, FNZ = int(round((GX1 - GX0) / F)), int(round((GZ1 - GZ0) / F))
Y0S, SL = -4.0, 0.1; NS = int(12.4 / SL)
def tri_samples(T, step):
    # points spread over each triangle about `step` apart (vectorized by triangle batches of similar size)
    out = []
    e1 = T[:, 1] - T[:, 0]; e2 = T[:, 2] - T[:, 0]; L = np.maximum(np.linalg.norm(e1, axis=1), np.linalg.norm(e2, axis=1)); k = np.maximum(1, np.ceil(L / step)).astype(int)
    for kk in np.unique(k):
        sel = k == kk; a, b, c = T[sel, 0], e1[sel], e2[sel]; u, v = np.meshgrid(np.arange(kk + 1), np.arange(kk + 1)); m = u + v <= kk; u = u[m] / kk; v = v[m] / kk
        out.append((a[:, None, :] + b[:, None, :] * u[None, :, None] + c[:, None, :] * v[None, :, None]).reshape(-1, 3))
    return np.concatenate(out) if out else np.zeros((0, 3))
def outcut(P):   # samples not in the cut over the stair (the slab's big floor faces run into it: they stay in the look, not in the floors or collision)
    Q = P.copy(); Q[:, 0] /= K; Q[:, 2] /= K; return ~incut(Q)   # (the cuts are in the unstretched frame)
def cells(P):
    i = np.floor((P[:, 0] - GX0) / F).astype(np.int64); k = np.floor((P[:, 2] - GZ0) / F).astype(np.int64); ok = (i >= 0) & (k >= 0) & (i < FNX) & (k < FNZ); return i, k, ok
# occupancy: 5 cm cells, 10 cm slices
occ = np.zeros((FNZ, FNX, NS), bool)
for T in solids:
    P = tri_samples(T, F * 0.5); P = P[outcut(P)]; i, k, ok = cells(P); s = np.clip(((P[:, 1] - Y0S) / SL).astype(int), 0, NS - 1); occ[k[ok], i[ok], s[ok]] = True
gl = np.zeros((FNZ, FNX, NS), bool)
for T in glassT:
    P = tri_samples(T, F * 0.5); i, k, ok = cells(P); s = np.clip(((P[:, 1] - Y0S) / SL).astype(int), 0, NS - 1); gl[k[ok], i[ok], s[ok]] = True
print('occupancy done')
# floors: up-facing faces of the building, terraces and ground
fl_k, fl_i, fl_h = [], [], []
for T in floorsT:
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(n, axis=1); up = n[:, 1] / np.maximum(ln, 1e-12) > 0.85
    if not up.any(): continue
    P = tri_samples(T[up], F * 0.5); P = P[outcut(P)]; i, k, ok = cells(P); fl_k.append(k[ok]); fl_i.append(i[ok]); fl_h.append(P[ok, 1])
fk, fi, fh = np.concatenate(fl_k), np.concatenate(fl_i), np.concatenate(fl_h)
# per cell: distinct heights (within 25 cm: the higher), at most 8 (the stair's cells have five under the roofs)
# under the pool's water: no floor (the pool gets a fence round it)
wet = np.full((FNZ, FNX), np.nan)
for T in waterT:
    P = tri_samples(T, F * 0.5); i, k, ok = cells(P); wet[k[ok], i[ok]] = P[ok, 1]
dry = ~(fh < np.nan_to_num(wet[fk, fi], nan=-99) + 0.05); fk, fi, fh = fk[dry], fi[dry], fh[dry]
cid = fk * FNX + fi; order = np.lexsort((-fh, cid)); cid, fh = cid[order], fh[order]
HFf = {}
for c, h in zip(cid, fh):
    lst = HFf.setdefault(int(c), [])
    if not lst or all(abs(h - q) > 0.25 for q in lst):
        if len(lst) < 8: lst.append(float(h))
# a 5 cm row with no floor between two that join (a stair's nosing, a joint in a floor): filled, so the steps join up (q226:
# the stairs' flights fell apart at such rows, and a riser's row became a wall halfway up)
add = []
for c, fls in HFf.items():
    k, i = divmod(c, FNX)
    for dk, di in ((2, 0), (0, 2)):
        o = HFf.get((k + dk) * FNX + i + di)
        if not o: continue
        mid = (k + dk // 2) * FNX + i + di // 2; m = HFf.get(mid, [])
        for h in fls:
            for q in o:
                t = max(h, q)
                if abs(h - q) <= 0.35 and not any(abs(t - x) <= 0.2 for x in m): add.append((mid, t))
for mid, t in add:
    lst = HFf.setdefault(mid, [])
    if all(abs(t - x) > 0.2 for x in lst) and len(lst) < 8: lst.append(t)
print(len(add), 'floor gaps filled')
# the pool is no floor (a fence round it); the game's basement: its floor (-3.2) under the house and the terrace
# (the same footprint as BASE in js/core/maps/villa.js; not under the stair's lower flight and landing, which are their own floor)
BASE = [(1.0, 24.5, -3.0, 16.5), (1.0, 17.5, 16.5, 19.5), (1.0, 9.0, 19.5, 21.42)]   # (q251: out to the pool's wall)
for k in range(FNZ):
    z = GZ0 + (k + 0.5) * F
    for (x0, x1, z0, z1) in BASE:
        if not (z0 < z < z1): continue
        for i in range(int(round((x0 - GX0) / F)), int(round((x1 - GX0) / F))):
            lst = HFf.setdefault(k * FNX + i, [])
            if not any(-3.3 < q < -1.3 for q in lst): lst.append(-3.2)
# a floor is somewhere you can get to: faces joined to their neighbours (a step of up to 35 cm) into areas; an area under 6 m^2
# (a counter top, a wall top, a bench) is no floor (its piece then gets a box like any other)
par = {}
def find(a):
    while par.get(a, a) != a: par[a] = par.get(par[a], par[a]); a = par[a]
    return a
for c, fls in HFf.items():
    k, i = divmod(c, FNX)
    for nb in ((k, i + 1), (k + 1, i)):
        if nb[0] >= FNZ or nb[1] >= FNX: continue
        o = HFf.get(nb[0] * FNX + nb[1])
        if not o: continue
        for a, h in enumerate(fls):
            for b, q in enumerate(o):
                if abs(h - q) <= 0.35: ra, rb = find((c, a)), find((nb[0] * FNX + nb[1], b))
                if abs(h - q) <= 0.35 and ra != rb: par[ra] = rb
from collections import Counter
size = Counter(find((c, a)) for c, fls in HFf.items() for a in range(len(fls)))
small = 6.0 / (F * F); dropped = 0
for c in list(HFf):
    keep = [h for a, h in enumerate(HFf[c]) if size[find((c, a))] >= small]; dropped += len(HFf[c]) - len(keep)
    if keep: HFf[c] = keep
    else: del HFf[c]
print('floors on', len(HFf), 'cells;', dropped, 'small patches dropped (counter and wall tops)')
# a floor with another less than a metre over it is no floor (the slab under a stair's first steps, a floor inside a
# step; after the patches above, so a counter top is gone before it can hide the floor under it)
for c in list(HFf):
    hs = sorted(HFf[c]); HFf[c] = [h for a, h in enumerate(hs) if not (a + 1 < len(hs) and hs[a + 1] - h < 1.0)]
# q273: the front steps up from the street (x 9..17.5, z 19.6..27.2): cells of a tread with no floor found (its foot row, round the
# planting) fenced the steps off. Each takes the floor of the nearest cell with one along the slope (z), within a metre.
_fill = 0
for k in range(int((19.6 - GZ0) / F), int((27.2 - GZ0) / F)):
    for i in range(int((9.0 - GX0) / F), int((17.5 - GX0) / F)):
        c = k * FNX + i
        if c in HFf: continue
        for d in range(1, 21):
            got = [HFf[(k + s) * FNX + i] for s in (d, -d) if 0 <= k + s < FNZ and (k + s) * FNX + i in HFf]
            if got: HFf[c] = [min(min(g) for g in got)]; _fill += 1; break
print(_fill, 'front-step cells given a floor')
# collision per 5 cm cell: above each floor, whatever stands 0.3..1.75 m up blocks; up to its top (never through the floor above)
boxes = {}; low = {}
for c, fls in HFf.items():
    k, i = divmod(c, FNX); fls = sorted(fls)
    for h in fls:
        a0, a1 = int((h + 0.3 - Y0S) / SL), int((h + 1.75 - Y0S) / SL)
        if not occ[k, i, a0:a1].any(): continue
        up = [f for f in fls if f > h + 0.5]; cap = int((min(up) - 0.05 - Y0S) / SL) if up else NS - 1
        top = a1
        while top < cap and occ[k, i, top] and (top - a1) * SL < 6: top += 1
        boxes[(k, i, round(h, 1))] = round(Y0S + top * SL, 2)
# glass panes: cells with glass 0.5..1.6 m over a floor
gboxes = {}
for c, fls in HFf.items():
    k, i = divmod(c, FNX)
    for h in fls:
        a0, a1 = int((h + 0.5 - Y0S) / SL), int((h + 1.6 - Y0S) / SL)
        if gl[k, i, a0:a1].any() and (k, i, round(h, 1)) not in boxes:
            top = a1
            while top < NS - 1 and gl[k, i, top]: top += 1
            gboxes[(k, i, round(h, 1))] = round(Y0S + top * SL, 2)
# drop-offs with nothing to stand on (the pool, the yard's edge): a fence (stops people, not shots or sight)
has = np.zeros((FNZ, FNX), bool)
for c in HFf: has[divmod(c, FNX)] = True
fence = {}
nb = np.zeros_like(has)
nb[1:] |= has[:-1]; nb[:-1] |= has[1:]; nb[:, 1:] |= has[:, :-1]; nb[:, :-1] |= has[:, 1:]
for k, i in zip(*np.nonzero(~has & nb)): fence[(k, i, -4.0)] = 8.0
print(len(boxes), 'solid cells,', len(gboxes), 'glass cells,', len(fence), 'fence cells')
def merge(dct):
    from collections import defaultdict
    byrow = defaultdict(dict)
    for (k, i, h), top in dct.items(): byrow[(k, h)][i] = top
    rr = []
    for (k, h), dd in byrow.items():
        ii = sorted(dd); s = 0
        while s < len(ii):
            e = s
            while e + 1 < len(ii) and ii[e + 1] == ii[e] + 1 and abs(dd[ii[e + 1]] - dd[ii[s]]) < 0.25: e += 1
            rr.append([GX0 + ii[s] * F, GX0 + (ii[e] + 1) * F, h, max(dd[q] for q in ii[s:e + 1]), GZ0 + k * F, GZ0 + (k + 1) * F]); s = e + 1
    rr.sort(key=lambda b: (round(b[0], 3), round(b[1], 3), b[2], b[4])); M = []
    for b in rr:
        if M and abs(M[-1][0] - b[0]) < 1e-6 and abs(M[-1][1] - b[1]) < 1e-6 and M[-1][2] == b[2] and abs(M[-1][3] - b[3]) < 0.25 and abs(M[-1][5] - b[4]) < 1e-6: M[-1][5] = b[5]; M[-1][3] = max(M[-1][3], b[3])
        else: M.append(b)
    return [[round(v, 2) for v in b] for b in M]
BOX, GLB, FEN = merge(boxes), merge(gboxes), merge(fence)
# q264: the walls' own boxes. The boxes above stand on floors, and a wall's cells often have none (the slab stops at the wall; over a
# void, the stairwell's, there is none at all), and what is under 2.4 m lets shots through: shots and sight went through most of
# the house's walls. Here every face of a wall that stands up fills its 5 cm cells, 10 cm slices; each cell's runs (40 cm or
# more) are boxes that always stop shots and sight (the doorways and windows have no faces, so no boxes)
occW = np.zeros((FNZ, FNX, NS), bool)
for T in wallT:
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(n, axis=1); up = np.abs(n[:, 1]) / np.maximum(ln, 1e-12) < 0.3
    if not up.any(): continue
    P = tri_samples(T[up], F * 0.5); i, k, ok = cells(P); s = np.clip(((P[:, 1] - Y0S) / SL).astype(int), 0, NS - 1); occW[k[ok], i[ok], s[ok]] = True
wboxes = {}
for k, i in zip(*np.nonzero(occW.any(axis=2))):
    col = occW[k, i]; s = 0
    while s < NS:
        if not col[s]: s += 1; continue
        e = s
        while e + 1 < NS and (col[e + 1] or (e + 2 < NS and col[e + 2])): e += 1
        if (e - s + 1) * SL >= 0.4: wboxes[(int(k), int(i), round(Y0S + s * SL, 1))] = round(Y0S + (e + 1) * SL, 2)
        s = e + 1
WAL = merge(wboxes)
print(len(WAL), 'wall boxes')
print(len(BOX), 'solid boxes,', len(GLB), 'glass boxes,', len(FEN), 'fence boxes')
# walkable heights on a 0.25 m grid (the 5 cm cell at its middle), palette + run-length rows
C = 0.25; NX, NZ = int((GX1 - GX0) / C), int((GZ1 - GZ0) / C); r = int(round(C / F))
pal = {(): 0}; rows = []
for k in range(NZ):
    row = []; prev = None; cnt = 0
    for i in range(NX):
        key = tuple(round(h, 2) for h in sorted(HFf.get((k * r + r // 2) * FNX + i * r + r // 2, [])))
        pi = pal.setdefault(key, len(pal))
        if pi == prev: cnt += 1
        else:
            if prev is not None: row += [prev, cnt]
            prev, cnt = pi, 1
    row += [prev, cnt]; rows.append(row)
PAL = [list(kk) for kk, _ in sorted(pal.items(), key=lambda t: t[1])]
# the model's trees: where each stood (its lowest point), and how tall
TR = []
for P in trees:
    from collections import defaultdict
    key = np.floor(P[:, [0, 2]] / 3.0).astype(int); seen = defaultdict(list)
    lowp = P[P[:, 1] < P[:, 1].min() + 0.6]
    # split into separate trees by trunk bases 3 m apart
    bases = []
    for q in lowp:
        if not any(math.hypot(q[0] - b[0], q[2] - b[2]) < 3 for b in bases): bases.append(q)
    for b in bases:
        near = P[np.hypot(P[:, 0] - b[0], P[:, 2] - b[2]) < 4]; base = near[near[:, 1] < near[:, 1].min() + 0.4]
        t = [round(float(base[:, 0].mean()), 2), round(float(base[:, 2].mean()), 2), round(float(near[:, 1].max() - near[:, 1].min()), 1)]
        old = next((q for q in TR if math.hypot(q[0] - t[0], q[1] - t[1]) < 0.8), None)
        if old: old[2] = max(old[2], t[2])
        else: TR.append(t)
print('trees', TR)
open(SCENEJS, 'w').write('// Generated by tools/villa_kit.py from "Modern Coastal Hillside Villa" (Visthetique, CC BY 4.0): the walkable heights and collision.\n'
    f'// HF: a {C} m grid from x {GX0}, z {GZ0}, {NX} x {NZ} cells; each row run-length coded as [palette index, count, ...]; PAL[i] = the walkable\n'
    '// heights on such a cell. BOXES: solid [x0, x1, y0, y1, z0, z1] (walls, steps, fittings, rocks). GLASS: the panes. FENCE: drop-offs and the\n'
    '// edge of the ground (stop people, not shots). TREES: where the model\'s trees stood [x, z, height].\n'
    f'export const HG = {{ x0: {GX0}, z0: {GZ0}, c: {C}, nx: {NX}, nz: {NZ} }};\n'
    'export const PAL = ' + json.dumps(PAL, separators=(',', ':')) + ';\n'
    'export const HF = ' + json.dumps(rows, separators=(',', ':')) + ';\n'
    'export const BOXES = ' + json.dumps(BOX, separators=(',', ':')) + ';\n'
    + 'export const WALLS = ' + json.dumps(WAL, separators=(',', ':')) + ';\n'
    'export const GLASS = ' + json.dumps(GLB, separators=(',', ':')) + ';\n'
    'export const FENCE = ' + json.dumps(FEN, separators=(',', ':')) + ';\n'
    'export const TREES = ' + json.dumps(TR, separators=(',', ':')) + ';\n')
print(SCENEJS, os.path.getsize(SCENEJS) // 1000, 'kB')

# ---- write the glb ----
out = bytearray(); views = []; accs = []; meshes = []; mats = []; imgs = []; texs = []; nodes = []; imgmap = {}
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v); out.extend(arr.tobytes()); return len(views) - 1
def add_acc(arr, ct, typ, target=34962):
    a = {'bufferView': put(arr, target), 'componentType': ct, 'count': len(arr), 'type': typ}; accs.append(a); return len(accs) - 1
LEAFM = re.compile(r'^(trop_leav|ferns|PDM_)')
def leafcut(im):
    # the planting's leaves are photographs on a plain ground (black, blue, white, pink) with no alpha in the model: the leaf is
    # kept (green, or the red-brown of its veins and stem), the ground cut away, small gaps in the leaf closed
    from PIL import ImageFilter
    a = np.asarray(im.convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = ((g > b + 6) & (g >= r * 0.8) & (g > 30)) | ((r > g) & (r > b + 45) & (g > 40))
    M = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    out = im.convert('RGBA'); out.putalpha(M); return out
def add_img(ii, ntri, leaf=False):
    if ii in imgmap: return imgmap[ii]
    bv = j['bufferViews'][j['images'][ii]['bufferView']]; o = bv.get('byteOffset', 0); im = Image.open(io.BytesIO(B[o:o + bv['byteLength']]))
    if leaf: im = leafcut(im)
    alpha = im.mode in ('RGBA', 'LA', 'P') and np.array(im.convert('RGBA'))[:, :, 3].min() < 250
    lim = 512 if ntri > 2000 else 256 if ntri > 300 else 128; w, h = im.size; k = min(1.0, lim / max(w, h)); im = im.resize((max(8, int(w * k)), max(8, int(h * k))), Image.LANCZOS)
    buf = io.BytesIO()
    if alpha:
        # the cut-away texels take the leaves' own colour (they showed as the texture's blue ground along every edge)
        a = np.array(im.convert('RGBA')); cut = a[:, :, 3] < 128
        if (~cut).any(): a[cut, :3] = a[~cut, :3].mean(0).astype(np.uint8)
        Image.fromarray(a, 'RGBA').quantize(256, method=Image.FASTOCTREE).save(buf, 'PNG', optimize=True); mime = 'image/png'
    else: im.convert('RGB').save(buf, 'JPEG', quality=82); mime = 'image/jpeg'
    imgs.append({'bufferView': put(np.frombuffer(buf.getvalue(), np.uint8)), 'mimeType': mime}); texs.append({'source': len(imgs) - 1, 'sampler': 0})
    imgmap[ii] = (len(texs) - 1, alpha); return imgmap[ii]
for key, (G, UV, I, NR) in sorted(merged.items()):
    if not len(I): continue
    m = j['materials'][key]; nm = m.get('name', 'm'); pb = m.get('pbrMetallicRoughness', {}); col = list(pb.get('baseColorFactor', [1, 1, 1, 1]))
    # every face from both sides: much of the model is wound inside out (the kitchen island's top, the dining chairs, the sofa)
    o = {'name': nm, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': col, 'metallicFactor': 0.0, 'roughnessFactor': 0.75}}
    if nm in GLASSM: o['pbrMetallicRoughness']['baseColorFactor'] = [0.62, 0.72, 0.74, 0.28]; o['alphaMode'] = 'BLEND'; o['pbrMetallicRoughness']['roughnessFactor'] = 0.1; o['extras'] = {'kind': 'glass'}
    elif nm == 'Water': o['pbrMetallicRoughness']['baseColorFactor'] = [0.45, 0.75, 0.85, 0.75]; o['alphaMode'] = 'BLEND'; o['pbrMetallicRoughness']['roughnessFactor'] = 0.05; o['extras'] = {'kind': 'water'}
    elif nm in ('Chrome', 'Gold', 'Sink3Metal', 'Sink3OutMetal', 'Sink2Metal', 'Faucet2Brass', 'BlackMettal'): o['pbrMetallicRoughness']['metallicFactor'] = 0.6; o['pbrMetallicRoughness']['roughnessFactor'] = 0.3
    if 'baseColorTexture' in pb and nm not in GLASSM:
        t, alpha = add_img(j['textures'][pb['baseColorTexture']['index']]['source'], len(I), bool(LEAFM.match(nm))); o['pbrMetallicRoughness']['baseColorTexture'] = {'index': t}
        if alpha and nm != 'Water': o['alphaMode'] = 'MASK'; o['alphaCutoff'] = 0.5; o['doubleSided'] = True
    if m.get('alphaMode') == 'BLEND' and nm not in GLASSM and nm != 'Water' and nm != 'Carpet_Plush_Charcoal': o['alphaMode'] = 'BLEND'
    if m.get('emissiveFactor'): o['emissiveFactor'] = m['emissiveFactor']
    mats.append(o)
    cen = G[I].mean(1); tile = np.floor(cen[:, 0] / TILE).astype(int) * 1000 + np.floor(cen[:, 2] / TILE).astype(int); order = np.argsort(tile, kind='stable'); I = I[order]; tile = tile[order]
    pieces = []
    for t in np.unique(tile):
        It = I[tile == t]; s0 = 0
        while s0 < len(It): s1 = min(len(It), s0 + 20000); pieces.append(It[s0:s1]); s0 = s1
    def uvacc(Uv):
        Uv = Uv - np.floor(Uv.min(0))
        if Uv.max() <= 1.0:
            Q16 = np.round(Uv * 65535).clip(0, 65535).astype(np.uint16); a_ = add_acc(Q16, 5123, 'VEC2'); accs[a_]['normalized'] = True; return a_
        return add_acc(Uv.astype(np.float32), 5126, 'VEC2')
    for Ip in pieces:
        used, Iv = np.unique(Ip.reshape(-1), return_inverse=True); Iv = Iv.reshape(-1, 3)
        Pv, Uv, Nv = G[used], UV[used], NR[used]
        lo, hi = Pv.min(0), Pv.max(0); sc = np.maximum(hi - lo, 1e-4) / 2; ct = (hi + lo) / 2
        Pq = np.zeros((len(Pv), 4), np.int16); Pq[:, :3] = np.round((Pv - ct) / sc * 32767).clip(-32767, 32767)
        Nq = np.zeros((len(Nv), 4), np.int8); Nq[:, :3] = np.round(Nv * 127).clip(-127, 127)
        def qacc(arr, ct_, kind, norm):
            while len(out) % 4: out.append(0)
            views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes, 'byteStride': arr.shape[1] * arr.itemsize, 'target': 34962}); out.extend(arr.tobytes())
            a_ = {'bufferView': len(views) - 1, 'componentType': ct_, 'count': len(arr), 'type': 'VEC3', 'normalized': norm}
            if kind == 'pos': a_['min'] = arr[:, :3].min(0).astype(int).tolist(); a_['max'] = arr[:, :3].max(0).astype(int).tolist()
            accs.append(a_); return len(accs) - 1
        prim = {'attributes': {'POSITION': qacc(Pq, 5122, 'pos', False), 'NORMAL': qacc(Nq, 5120, 'nrm', True), 'TEXCOORD_0': uvacc(Uv)},
                'indices': add_acc(Iv.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963), 'material': len(mats) - 1}
        meshes.append({'name': o['name'], 'primitives': [prim]}); nodes.append({'name': o['name'], 'mesh': len(meshes) - 1, 'translation': ct.tolist(), 'scale': (sc / 32767).tolist()})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/villa_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
     'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}],
     'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB,', len(meshes), 'meshes,', len(imgs), 'images')

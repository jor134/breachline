# The bank's banking hall from "The Bank Hall" by Veterock (Sketchfab), CC BY 4.0.
#   1. scales the model to 85% and moves it so the hall floor lands on y = 0, its entrance front along z ~ 0 and the hall within
#      x 0..40, z 0..78 (game = 0.85 * (model + (26, -6, 47)));
#   2. drops the model's invisible helper geometry and the leaves of its doors (the teller island's glass slides and swing gates,
#      the side doors): the game opens those doorways or hangs its own doors in them;
#   3. dresses the parts that lost their materials in the model's conversion (glass, metal, stone, benches...) with flat ones;
#   4. keeps the building's own geometry and normals (parts over BIG m across); only the furniture and fittings (smaller parts over
#      200 triangles) are vertex-clustered at CS m; shrinks the textures (512 px, opaque ones to JPEG), merges by material, groups by
#      TILE m tiles in pieces under 65k vertices; above head height (HIGH, 5.5 m) the building's points merge on a CH grid
#      (CH2 higher than HIGH2), by position only, so texture seams stay closed;
#   5. writes the hall's walkable heights (the floor, the grand stairs and the entrance landing) and its collision (walls, pillars,
#      counters, benches) as js data from a 0.25 m grid.
#   python3 -I tools/bank_kit.py <model .glb> assets-src/bank-kit.glb public/js/core/maps/bank-scene.js
#   python3 tools/glb_split.py assets-src/bank-kit.glb /tmp/hall 2   (each half under the Worker's 25 MiB asset limit)
#   python3 tools/obf_glb.py /tmp/hall0.glb public/models/bank/hall0.blx; python3 tools/obf_glb.py /tmp/hall1.glb public/models/bank/hall1.blx
import sys, json, struct, math, os, io, tempfile, subprocess
import numpy as np
from PIL import Image
SRC, DST, SCENEJS = sys.argv[1:4]
S, OX, OY, OZ = 0.85, 26.0, -6.0, 47.0
DBG = [int(v) for v in os.environ['DBG'].split(',')] if os.environ.get('DBG') else None
CLUSTER_SMALL, BIGPART = float(os.environ.get('CS', 0.045)), float(os.environ.get('BIG', 4.0))
TILE = float(os.environ.get('TILE', 40))   # the hall is one big open room, seen nearly whole from anywhere in it: big tiles, fewer draws
HIGH, CH, HIGH2, CH2 = float(os.environ.get('HIGH', 999)), float(os.environ.get('CH', 0.15)), 10.0, float(os.environ.get('CH2', 0.3))   # off by default: simplifying the building above head height (q122) opened cracks where its separate parts meet
DROP = ('Invisible_M', 'TheHall_488_MAT', 'doubleDoor1', 'doubleDoor2', 'doubleDoorB', 'BronzeDoor', 'SlideDoor', 'WoodenDoor_8_')
# RAW=1: the model as it comes (for the look; run once more without it for the collision): only its invisible helpers left out, no
# cuts, nothing simplified
NOGLASS = [float(v) for v in os.environ['NOGLASS'].split(',')] if os.environ.get('NOGLASS') else None   # x0,x1,y0,y1,z0,z1 (game frame)
RAW = os.environ.get('RAW') == '1'   # (FRONTWALL=1 keeps the low wall under the landing in the collision run too)
if RAW: DROP, BIGPART = ('Invisible_M',), 0.0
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

# ---- the parts lost their materials in the model's conversion ('Merged_materials', untextured): the node name keeps what it was ----
FLAT = {   # node-name ending -> (name, colour, kind)
    'ClearGlass_m_0': ('glass', [0.55, 0.65, 0.68], 'glass'), 'EmissiveGlass_m_0': ('lampglass', [1.0, 0.86, 0.62], 'glow'), 'Lights_m_0': ('lights', [1.0, 0.92, 0.75], 'glow'),
    'metal2_m_0': ('steel', [0.55, 0.56, 0.58], 'metal'), 'chrome_met_m_0': ('chrome', [0.75, 0.76, 0.78], 'metal'), 'met_m_0': ('steel', [0.55, 0.56, 0.58], 'metal'),
    'plastic_m_0': ('plastic', [0.08, 0.08, 0.09], 'flat'), 'golden_m_0': ('gold', [0.72, 0.55, 0.24], 'metal'), 'bolts_mat_0': ('steel', [0.55, 0.56, 0.58], 'metal'),
    '293_MAT_0': ('stone', [0.80, 0.74, 0.64], 'flat'), '243_MAT_0': ('plaster', [0.86, 0.80, 0.70], 'flat'), '322_MAT_0': ('darkwood', [0.24, 0.15, 0.09], 'flat'),
    '456_MAT_0': ('leaves', [0.36, 0.14, 0.10], 'flat'), '461_MAT_0': ('marble', [0.82, 0.81, 0.78], 'flat'), '462_MAT_0': ('leather', [0.16, 0.10, 0.08], 'flat'),
    '499_MAT_0': ('marble', [0.82, 0.81, 0.78], 'flat'), '488_MAT_0': ('bronze', [0.45, 0.31, 0.16], 'metal'),
}
parts = {}
def walk(i, W):
    n = j['nodes'][i]; W = W @ loc(n); name = n.get('name', '')
    if 'mesh' in n and not any(k in name for k in DROP):
        for p in j['meshes'][n['mesh']]['primitives']:
            mi = p.get('material', 0); key = mi
            if j['materials'][mi].get('name') == 'Merged_materials': key = next((v[0] for k, v in FLAT.items() if name.endswith(k)), 'grey')
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
            NR = acc(p['attributes']['NORMAL']).astype(np.float64) @ W[:3, :3].T if 'NORMAL' in p['attributes'] else np.zeros((len(P), 3)); NR /= np.maximum(np.linalg.norm(NR, axis=1, keepdims=True), 1e-12)   # the model's own normals
            UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P), 2))
            I = (acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            G = np.c_[S * (P[:, 0] + OX), S * (P[:, 1] + OY), S * (P[:, 2] + OZ)]
            if not RAW: I = I[G[I][:, :, 1].min(1) > -0.3]
            Tq = G[I]; cut = (Tq[:, :, 0].min(1) > 4.4) & (Tq[:, :, 0].max(1) < 35.6) & (Tq[:, :, 2].min(1) > 1.3) & (Tq[:, :, 2].max(1) < 2.5) & (Tq[:, :, 1].max(1) < 3.45)
            if not RAW and os.environ.get('FRONTWALL') != '1': I = I[~cut]   # the low front wall under the landing (its windows, 1.7 m at this scale, would be the only way in): gone, the porch opens onto the street   # nothing belongs below the floor: a stray vertex (y -1.5) pulls a fan of the landing's underside down through the porch
            parts.setdefault(key, []).append((G, UV, I, NR))
    for c in n.get('children', []): walk(c, W)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
print(len(parts), 'materials,', sum(len(I) for v in parts.values() for _, _, I, _n in v), 'triangles kept')

# ---- simplify ----
def weld(P, UV, I, NR):   # same position, texture coordinate and normal -> one vertex
    key = np.round(np.c_[P * 2000, UV * 4000, NR * 100]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], UV[first], inv.reshape(-1)[I], NR[first]
# The model lays its floor patterns and table insets as flat layers a fraction of a millimetre over each other: the headset's
# depth buffer cannot tell them apart and they flicker. Every level face sits on a height; heights closer than 3 mm (other than
# copies within 0.15 mm, the same layer) are spread to 3 mm apart, in order, and their points lifted with them.
def faces_up(G, I, NR):
    T = G[I]; N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); L = np.linalg.norm(N, axis=1)
    return (N[:, 1] / np.maximum(L, 1e-12) > 0.98) & (T[:, :, 1].max(1) - T[:, :, 1].min(1) < 0.0005) & (L > 1e-10)
hs = []
for key, lst in parts.items():
    for G, UV, I, NR in lst:
        if len(I): m = faces_up(G, I, NR); hs.append(G[I[m]][:, :, 1].mean(1))
hs = np.unique(np.round(np.concatenate(hs), 4)); new_h = {}; prev_o = prev_n = -1e9
for h in hs:
    n = prev_n if h - prev_o < 0.00015 else max(h, prev_n + 0.003)
    if n - h > 0.012: n = h   # a dense run of heights (not stacked layers): leave it, and start counting again from here
    if h - prev_o >= 0.00015: prev_o = h
    new_h[h] = n; prev_n = n
moved = 0
for key, lst in parts.items():
    for G, UV, I, NR in lst:
        if not len(I): continue
        m = faces_up(G, I, NR); fy = np.round(G[I[m]][:, :, 1].mean(1), 4); d = np.array([new_h[v] - v for v in fy])
        if not len(d) or not (d > 1e-5).any(): continue
        lift = np.zeros(len(G)); np.maximum.at(lift, I[m].reshape(-1), np.repeat(d, 3)); G[:, 1] += lift; moved += int((d > 1e-5).sum())
print(moved, 'level faces lifted off the layer under them; largest lift', round(max(new_h[h] - h for h in hs) * 1000, 1), 'mm')
merged = {}
for key, lst in parts.items():
    out = []
    for G, UV, I, NR in lst:
        G, UV, I, NR = weld(G, UV, I, NR); n = len(I)
        ext = (G.max(0) - G.min(0)).max()
        if n > 200 and ext < BIGPART:   # furniture and fittings only: vertex clustering (points within a few cm, same texture spot, merge); the building itself keeps its own geometry
            ck = np.c_[np.floor(G / CLUSTER_SMALL), np.floor(UV * 6)].astype(np.int64); _, first, inv = np.unique(ck, axis=0, return_index=True, return_inverse=True)
            I2 = inv.reshape(-1)[I]; ok = (I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2]); I2 = I2[ok]
            cnt = np.bincount(inv.reshape(-1))[:, None]
            Gm = np.zeros((len(first), 3)); np.add.at(Gm, inv.reshape(-1), G); Gm /= cnt
            Nm = np.zeros((len(first), 3)); np.add.at(Nm, inv.reshape(-1), NR); Nm /= np.maximum(np.linalg.norm(Nm, axis=1, keepdims=True), 1e-12)
            G, UV, I, NR = Gm, UV[first], I2, Nm
        elif ext >= BIGPART and (G[:, 1] > HIGH).any():   # the building above head height (vaults, mouldings, upper walls): points merge by
            # position only (so the copies of a point along a texture seam move together and no crack opens), each keeps its texture
            # coordinate and normal; below HIGH the geometry is untouched
            cs = np.where(G[:, 1] > HIGH2, CH2, CH)[:, None]
            pk = np.c_[np.floor(G / cs), (G[:, 1] > HIGH2)].astype(np.int64); pk[G[:, 1] <= HIGH] = np.c_[np.arange((G[:, 1] <= HIGH).sum()) + 10**12, np.zeros(((G[:, 1] <= HIGH).sum(), 3), np.int64)]
            _, pinv = np.unique(pk, axis=0, return_inverse=True); pinv = pinv.reshape(-1)
            Pm = np.zeros((pinv.max() + 1, 3)); np.add.at(Pm, pinv, G); Pm /= np.bincount(pinv)[:, None]
            Ic = pinv[I]; ok = (Ic[:, 0] != Ic[:, 1]) & (Ic[:, 1] != Ic[:, 2]) & (Ic[:, 0] != Ic[:, 2])
            G = Pm[pinv]; I = I[ok]
            used, I = np.unique(I.reshape(-1), return_inverse=True); I = I.reshape(-1, 3); G, UV, NR = G[used], UV[used], NR[used]
        out.append((G, UV, I, NR))
    off = np.cumsum([0] + [len(g) for g, _, _, _ in out])[:-1]
    merged[key] = (np.concatenate([g for g, _, _, _ in out]), np.concatenate([u for _, u, _, _ in out]), np.concatenate([i + o for (_, _, i, _), o in zip(out, off)]), np.concatenate([nr for _, _, _, nr in out]))
print('after simplifying:', sum(len(v[2]) for v in merged.values()), 'triangles'); print(sorted([(len(v[2]), str(k)) for k, v in merged.items()])[-12:])

# ---- the hall's walkable heights and collision, from a 0.25 m grid over it ----
GX0, GX1, GZ0, GZ1, C = -1.0, 47.0, -1.0, 80.0, 0.25
NX, NZ = int((GX1 - GX0) / C), int((GZ1 - GZ0) / C)
SL = 0.1; Y0S = -0.5; NS = int(12 / SL)           # occupancy slices, 10 cm from y -0.5 to 11.5
occ = np.zeros((NZ, NX, NS), bool); floors = [[[] for _ in range(NX)] for _ in range(NZ)]
STAIRS = (10.0, 30.0, 4.5, 13.0)                  # x0, x1, z0, z1 of the two flights down from the entrance landing
def walkable(h, x, z):
    if abs(h) < 0.15: return 0.0
    if STAIRS[0] < x < STAIRS[1] and STAIRS[2] < z < STAIRS[3] and 0.1 < h < 3.6: return h
    if z < 6.2 and 3.2 < h < 3.6: return h      # the landing
    return None
for key, (G, UV, I, _n) in merged.items():
    T = G[I]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(n, axis=1); ny = np.where(ln > 1e-12, n[:, 1] / np.maximum(ln, 1e-12), 0)
    for t, nyv in zip(T, ny):
        x0, x1, z0, z1 = t[:, 0].min(), t[:, 0].max(), t[:, 2].min(), t[:, 2].max(); ylo, yhi = t[:, 1].min(), t[:, 1].max()
        if x1 < GX0 or x0 > GX1 or z1 < GZ0 or z0 > GZ1 or ylo > 11 or yhi < -0.4: continue
        i0, i1 = max(0, int((x0 - GX0) / C)), min(NX - 1, int((x1 - GX0) / C)); k0, k1 = max(0, int((z0 - GZ0) / C)), min(NZ - 1, int((z1 - GZ0) / C))
        cx = GX0 + (np.arange(i0, i1 + 1) + 0.5) * C; cz = GZ0 + (np.arange(k0, k1 + 1) + 0.5) * C; X, Z = np.meshgrid(cx, cz)
        a, b, c = t[0, [0, 2]], t[1, [0, 2]], t[2, [0, 2]]; v0, v1 = b - a, c - a; den = v0[0] * v1[1] - v0[1] * v1[0]
        thin = abs(den) < 1e-4 * max(1e-6, (x1 - x0 + z1 - z0)) or abs(nyv) < 0.15
        if thin:   # a wall: the cells along it, each with the triangle's height over that cell's stretch of the wall (an arch's lintel is not a wall down to the floor)
            ex, ez = x1 - x0, z1 - z0; dvec = np.array([ex, ez]) if ex >= ez else np.array([ex, ez]); horiz = t[:, [0, 2]]
            dmain = horiz[np.argmax(np.linalg.norm(horiz - horiz[0], axis=1))] - horiz[0]; L_ = np.linalg.norm(dmain)
            if L_ < 1e-6: m = np.ones_like(X, bool); Ylo = np.full_like(X, ylo); Yhi = np.full_like(X, yhi)
            else:
                dirv = dmain / L_; uv_ = (horiz - horiz[0]) @ dirv; poly = list(zip(uv_, t[:, 1]))
                uc = (np.stack([X - horiz[0][0], Z - horiz[0][1]], -1) @ dirv)
                Ylo = np.full_like(X, 1e9); Yhi = np.full_like(X, -1e9)
                for kk in range(X.shape[0]):
                    for ii in range(X.shape[1]):
                        ua, ub = uc[kk, ii] - 0.6 * C, uc[kk, ii] + 0.6 * C; pg = poly
                        for (val, keep_lo) in ((ua, False), (ub, True)):
                            o2 = []
                            for a2, b2 in zip(pg, pg[1:] + pg[:1]):
                                ia, ib = (a2[0] <= val) == keep_lo, (b2[0] <= val) == keep_lo
                                if ia: o2.append(a2)
                                if ia != ib and b2[0] != a2[0]: tt = (val - a2[0]) / (b2[0] - a2[0]); o2.append((val, a2[1] + (b2[1] - a2[1]) * tt))
                            pg = o2
                            if not pg: break
                        if pg: Ylo[kk, ii] = min(q[1] for q in pg); Yhi[kk, ii] = max(q[1] for q in pg)
                m = Ylo < 1e8
        else:
            wx, wz = X - a[0], Z - a[1]; l1 = (wx * v1[1] - wz * v1[0]) / den; l2 = (v0[0] * wz - v0[1] * wx) / den; e = 0.6 * C / max(1e-6, math.sqrt(abs(den)))
            m = (l1 >= -e) & (l2 >= -e) & (l1 + l2 <= 1 + e)
            yc = t[0, 1] + np.clip(l1, 0, 1) * (t[1, 1] - t[0, 1]) + np.clip(l2, 0, 1) * (t[2, 1] - t[0, 1])
            Ylo = np.clip(yc - 0.15, ylo, yhi); Yhi = np.clip(yc + 0.15, ylo, yhi)
            if nyv > 0.9 and key not in ('glass',):   # a floor-like face: walkable if it is the floor, a stair step or the landing
                for kk, ii in zip(*np.nonzero(m)):
                    h = walkable(float(yc[kk, ii]), float(X[kk, ii]), float(Z[kk, ii]))
                    if h is not None: floors[k0 + kk][i0 + ii].append(h)
        if key == 'glass' and yhi - ylo < 0.3: continue
        if key == 'glass' and NOGLASS and NOGLASS[0] < t[:, 0].mean() < NOGLASS[1] and NOGLASS[2] < t[:, 1].mean() < NOGLASS[3] and NOGLASS[4] < t[:, 2].mean() < NOGLASS[5]: continue   # the model's glass taken out here (tools/glb_drop.py does the same to the look): its openings stand open
        for kk, ii in zip(*np.nonzero(m)):
            s0 = max(0, int((Ylo[kk, ii] - Y0S) / SL)); s1 = min(NS - 1, int((Yhi[kk, ii] - Y0S) / SL)); occ[k0 + kk, i0 + ii, s0:s1 + 1] = True
            if DBG and k0 + kk == DBG[1] and i0 + ii == DBG[0] and Ylo[kk, ii] < 1.8 and Yhi[kk, ii] > 0.35: print('DBG', key, t.round(2).tolist(), thin, nyv)
# walkable heights per cell, distinct (within 4 cm)
HF = []
for k in range(NZ):
    row = []
    for i in range(NX):
        hs = sorted(floors[k][i]); u = []
        for h in hs:
            if not u or h - u[-1] > 0.04: u.append(round(h, 2))
        row.append(u)
    HF.append(row)
VEST = (4.25, 35.7, -0.6, 6.3)   # the porch under the entrance landing: the model has no floor there, the game lays one (y 0)
WELL = (16.2, 23.8, 6.0, 12.0)   # and on between the two flights into the hall
inr = lambda x, z, r: r[0] <= x <= r[1] and r[2] <= z <= r[3]
for k in range(NZ):
    for i in range(NX):
        x, z = GX0 + (i + 0.5) * C, GZ0 + (k + 0.5) * C
        if (inr(x, z, VEST) or inr(x, z, WELL)) and not any(h < 0.15 for h in HF[k][i]): HF[k][i] = [0.0] + HF[k][i]
# collision: on each cell, above each of its floors, whatever stands 0.35..1.8 m up blocks; the box runs from the floor to the top of it
boxes = {}
for k in range(NZ):
    for i in range(NX):
        fl = HF[k][i] or ([0.0] if not occ[k, i, :int((0.2 - Y0S) / SL)].any() else [])
        for h in fl:
            a0, a1 = int((h + 0.3 - Y0S) / SL), int((h + 1.75 - Y0S) / SL)   # what stands in the way of someone walking: shin to head
            if not occ[k, i, a0:a1].any(): continue
            top = a1
            up = [f for f in fl if f > h + 0.5]; cap = int((min(up) - Y0S) / SL) if up else NS - 1   # never through the floor above (the landing over the porch)
            while top < min(NS - 1, cap) and occ[k, i, top] and (top - a1) * SL < 6: top += 1
            boxes[(k, i, round(h, 1))] = round(Y0S + top * SL, 1)
# the hall's edge: a cell without a floor beside one with a floor is wall (the model's walls are open in places: arches onto
# nothing, the gaps its doors leave), except in the doorways the game uses and the porch under the landing (the game lays its floor)
EXC = [(39.4, 40.8, 57.2, 59.5), (-0.4, 0.9, 62.9, 65.3), (17.4, 22.9, 75.0, 80.5), (1.0, 2.7, 54.3, 55.8), (VEST[0], VEST[1], -2.0, VEST[3])]
has = np.array([[bool(HF[k][i]) for i in range(NX)] for k in range(NZ)])
for k in range(NZ):
    for i in range(NX):
        if has[k, i]: continue
        x, z = GX0 + (i + 0.5) * C, GZ0 + (k + 0.5) * C
        if any(inr(x, z, r) for r in EXC): continue
        if has[max(0, k - 1):k + 2, max(0, i - 1):i + 2].any(): boxes[(k, i, 0.0)] = 12.0
# under the grand stairs: solid up to just below each step (you cannot walk in under them from the hall floor)
for k in range(NZ):
    for i in range(NX):
        x, z = GX0 + (i + 0.5) * C, GZ0 + (k + 0.5) * C
        if STAIRS[0] < x < STAIRS[1] and STAIRS[2] < z < STAIRS[3] and HF[k][i] and min(HF[k][i]) > 0.5 and not inr(x, z, VEST): boxes[(k, i, -1.0)] = round(min(HF[k][i]) - 0.3, 1)
# merge: runs along x with the same floor and top, then rows with the same run
cells = sorted(boxes.items())
from collections import defaultdict
byrow = defaultdict(dict)
for (k, i, h), top in cells: byrow[(k, h)][i] = top
rr = []
for (k, h), dct in byrow.items():
    ii = sorted(dct); s = 0
    while s < len(ii):
        e = s
        while e + 1 < len(ii) and ii[e + 1] == ii[e] + 1 and abs(dct[ii[e + 1]] - dct[ii[s]]) < 0.35: e += 1
        rr.append([GX0 + ii[s] * C, GX0 + (ii[e] + 1) * C, max(0.0, h), max(dct[q] for q in ii[s:e + 1]), GZ0 + k * C, GZ0 + (k + 1) * C]); s = e + 1
rr.sort(key=lambda b: (b[0], b[1], b[2], b[4])); M = []
for b in rr:
    if M and M[-1][0] == b[0] and M[-1][1] == b[1] and M[-1][2] == b[2] and abs(M[-1][3] - b[3]) < 0.35 and abs(M[-1][5] - b[4]) < 1e-6: M[-1][5] = b[5]; M[-1][3] = max(M[-1][3], b[3])
    else: M.append(b)
M = [[round(v, 2) for v in b] for b in M]
print(len(M), 'collision boxes in the hall')
# heights as a palette of distinct stacks and run-length rows
pal = {(): 0}; rows = []
for k in range(NZ):
    r = []; prev = None; cnt = 0
    for i in range(NX):
        key = tuple(HF[k][i]); pi = pal.setdefault(key, len(pal))
        if pi == prev: cnt += 1
        else:
            if prev is not None: r += [prev, cnt]
            prev, cnt = pi, 1
    r += [prev, cnt]; rows.append(r)
PAL = [list(kk) for kk, _ in sorted(pal.items(), key=lambda t: t[1])]
open(SCENEJS, 'w').write('// Generated by tools/bank_kit.py from "The Bank Hall" (Veterock, CC BY 4.0): the banking hall\'s walkable heights and collision.\n'
    f'// HF: a {C} m grid from x {GX0}, z {GZ0}, {NX} x {NZ} cells; each row run-length coded as [palette index, count, ...]; PAL[i] = the walkable\n'
    '// heights on such a cell (the floor, a stair step, the entrance landing). BOXES: solid boxes [x0, x1, y0, y1, z0, z1] (walls, pillars, counters, benches).\n'
    f'export const HG = {{ x0: {GX0}, z0: {GZ0}, c: {C}, nx: {NX}, nz: {NZ} }};\n'
    'export const PAL = ' + json.dumps(PAL, separators=(',', ':')) + ';\n'
    'export const HF = ' + json.dumps(rows, separators=(',', ':')) + ';\n'
    'export const BOXES = ' + json.dumps([[b[0], b[1], b[2], b[3], b[4], b[5]] for b in M], separators=(',', ':')) + ';\n')

# ---- write the glb ----
out = bytearray(); views = []; accs = []; meshes = []; mats = []; imgs = []; texs = []; nodes = []; imgmap = {}
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v); out.extend(arr.tobytes()); return len(views) - 1
def add_acc(arr, ct, typ, target=34962, mm=False):
    a = {'bufferView': put(arr, target), 'componentType': ct, 'count': len(arr), 'type': typ}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
def add_img(ii, ntri):
    if ii in imgmap: return imgmap[ii]
    bv = j['bufferViews'][j['images'][ii]['bufferView']]; o = bv.get('byteOffset', 0); im = Image.open(io.BytesIO(B[o:o + bv['byteLength']]))
    alpha = im.mode in ('RGBA', 'LA', 'P') and np.array(im.convert('RGBA'))[:, :, 3].min() < 250
    lim = 512 if ntri > 3000 else 256 if ntri > 300 else 128; w, h = im.size; k = min(1.0, lim / max(w, h)); im = im.resize((max(8, int(w * k)), max(8, int(h * k))), Image.LANCZOS)
    buf = io.BytesIO()
    if alpha: im.convert('RGBA').quantize(256, method=Image.FASTOCTREE).save(buf, 'PNG', optimize=True); mime = 'image/png'
    else: im.convert('RGB').save(buf, 'JPEG', quality=82); mime = 'image/jpeg'
    imgs.append({'bufferView': put(np.frombuffer(buf.getvalue(), np.uint8)), 'mimeType': mime}); texs.append({'source': len(imgs) - 1, 'sampler': 0})
    imgmap[ii] = (len(texs) - 1, alpha); return imgmap[ii]
flat_by_name = {v[0]: v for v in FLAT.values()}; flat_by_name['grey'] = ('grey', [0.62, 0.62, 0.62], 'flat')
for key, (G, UV, I, NR) in sorted(merged.items(), key=lambda t: str(t[0])):
    if not len(I): continue
    if isinstance(key, str):
        nm, col, kd = flat_by_name[key]
        o = {'name': nm, 'doubleSided': kd == 'glass', 'pbrMetallicRoughness': {'baseColorFactor': col + [0.3 if kd == 'glass' else 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.35 if kd in ('metal', 'glass') else 0.8}, 'extras': {'kind': kd}}
        if kd == 'glass': o['alphaMode'] = 'BLEND'
        if kd == 'glow': o['emissiveFactor'] = col
    else:
        m = j['materials'][key]; pb = m.get('pbrMetallicRoughness', {}); o = {'name': 'm' + str(key), 'doubleSided': bool(m.get('doubleSided')), 'pbrMetallicRoughness': {'baseColorFactor': pb.get('baseColorFactor', [1, 1, 1, 1]), 'metallicFactor': 0.0, 'roughnessFactor': 0.8}}
        if 'baseColorTexture' in pb:
            t, alpha = add_img(j['textures'][pb['baseColorTexture']['index']]['source'], len(I)); o['pbrMetallicRoughness']['baseColorTexture'] = {'index': t}
            if alpha: o['alphaMode'] = 'MASK'; o['alphaCutoff'] = 0.5; o['doubleSided'] = True
        if m.get('alphaMode') == 'BLEND': o['alphaMode'] = 'BLEND'
    mats.append(o)
    # the model's own normals; triangles grouped into TILE m tiles (so the renderer can skip what's off-screen), each piece under 65k vertices (16-bit indices)
    cen = G[I].mean(1); tile = np.floor(cen[:, 0] / TILE).astype(int) * 1000 + np.floor(cen[:, 2] / TILE).astype(int); order = np.argsort(tile, kind='stable'); I = I[order]; tile = tile[order]
    pieces = []
    for t in np.unique(tile):
        It = I[tile == t]; s0 = 0
        while s0 < len(It):
            s1 = min(len(It), s0 + 20000)   # 20k triangles is at most 60k vertices
            pieces.append(It[s0:s1]); s0 = s1
    def uvacc(Uv):   # texture coordinates as 16-bit fractions when the piece's span fits in one tile (shifted by whole tiles: the textures repeat)
        Uv = Uv - np.floor(Uv.min(0))
        if Uv.max() <= 1.0:
            Q16 = np.zeros((len(Uv), 2), np.uint16); Q16[:] = np.round(Uv * 65535).clip(0, 65535)
            a_ = add_acc(Q16, 5123, 'VEC2'); accs[a_]['normalized'] = True; return a_
        return add_acc(Uv.astype(np.float32), 5126, 'VEC2')
    for Ip in pieces:
        used, Iv = np.unique(Ip.reshape(-1), return_inverse=True); Iv = Iv.reshape(-1, 3)
        Pv, Uv, Nv = G[used], UV[used], NR[used]
        # quantized (KHR_mesh_quantization): positions as int16 across the piece's box (the node scales them back), normals as int8
        lo, hi = Pv.min(0), Pv.max(0); sc = np.maximum(hi - lo, 1e-4) / 2; ct = (hi + lo) / 2
        Pq = np.zeros((len(Pv), 4), np.int16); Pq[:, :3] = np.round((Pv - ct) / sc * 32767).clip(-32767, 32767)
        Nq = np.zeros((len(Nv), 4), np.int8); Nq[:, :3] = np.round(Nv * 127).clip(-127, 127)
        def qacc(arr, ct_, n_, norm):
            while len(out) % 4: out.append(0)
            views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes, 'byteStride': arr.shape[1] * arr.itemsize, 'target': 34962}); out.extend(arr.tobytes())
            a_ = {'bufferView': len(views) - 1, 'componentType': ct_, 'count': len(arr), 'type': 'VEC3', 'normalized': norm}
            if n_ == 'pos': a_['min'] = (arr[:, :3].min(0)).astype(int).tolist(); a_['max'] = (arr[:, :3].max(0)).astype(int).tolist()
            accs.append(a_); return len(accs) - 1
        prim = {'attributes': {'POSITION': qacc(Pq, 5122, 'pos', False), 'NORMAL': qacc(Nq, 5120, 'nrm', True), 'TEXCOORD_0': uvacc(Uv)},
                'indices': add_acc(Iv.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963), 'material': len(mats) - 1}
        meshes.append({'name': o['name'], 'primitives': [prim]}); nodes.append({'name': o['name'], 'mesh': len(meshes) - 1, 'translation': ct.tolist(), 'scale': (sc / 32767).tolist()})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/bank_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
     'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}],
     'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB,', len(meshes), 'meshes,', len(imgs), 'images')

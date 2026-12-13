#!/usr/bin/env python3
# The terminal ship's two deck gantry cranes (q244), from "Ship 37 With Crane" by gogiart (CC BY 4.0, Sketchfab).
# Only the crane is taken: one of the model's two (identical) gantries, its trolley and hook. Its textures are worn paint,
# so each part gets its texture's average colour instead (no textures to download).
#   1. turns it so its span runs across the ship (game z) and its length along it (game x), feet at y 0, centred;
#   2. scales it by S (its own size: the two ships are as wide), its legs on the outer edge of the side walkways;
#   3. clusters points on a CELL grid (as tools/rtg_kit.py) and merges by colour; writes assets-src/deckcrane.glb.
#   python3 -I tools/deckcrane_kit.py ship_37_with_crane.glb assets-src/deckcrane.glb
#   python3 tools/obf_glb.py assets-src/deckcrane.glb public/models/terminal/deckcrane.blx
import sys, json, struct, io
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1:3]
S = 1.0             # game metres per model metre (q245: its own size, now the ship is)
CELL = 0.05         # m: the clustering grid (in game metres)
PARTS = ['acmat_4.009', 'acmat_10.009', 'acmat_2.009', 'acmat_3.009', 'acmat_7.009', 'acmat_8.009', 'acmat_9.009', 'acmat_5.009']
FOOT, MID = 18.4, 10.0   # model: the deck the feet stand on (y), and the first crane's middle along the ship (z after the turn below)
d = open(SRC, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); n = NC[a['type']]
    return np.frombuffer(B, CT[a['componentType']], a['count'] * n, o).reshape(a['count'], n).copy()
def avg(mat):
    pbr = mat.get('pbrMetallicRoughness', {}); f = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1])[:3])
    t = pbr.get('baseColorTexture')
    if t is None: return f
    im = j['images'][j['textures'][t['index']]['source']]; bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
    a = np.asarray(Image.open(io.BytesIO(B[o:o + bv['byteLength']])).convert('RGB').resize((64, 64)), np.float64) / 255
    return f * (a ** 2.2).mean((0, 1))   # the linear average (glTF colours are linear)
groups = {}
for m in j['meshes']:
    for p in m['primitives']:
        mat = j['materials'][p['material']]
        if mat['name'] not in PARTS: continue
        P = acc(p['attributes']['POSITION']).astype(np.float64); I = acc(p['indices']).reshape(-1, 3).astype(np.int64)
        W = np.c_[P[:, 0], P[:, 2], -P[:, 1]]   # the scene's z-up turned y-up: x across the ship, y up, z along it
        I = I[W[I].mean(1)[:, 2] < 26]          # the first crane only
        if not len(I): continue
        G = np.c_[(W[:, 2] - MID) * S, (W[:, 1] - FOOT) * S, -W[:, 0] * S]   # game: x along, y up, z across (a quarter turn)
        col = tuple(np.round(avg(mat) * 40) / 40); g = groups.setdefault(col, [[], []]); g[0].append(G); g[1].append(I + sum(len(x) for x in g[0][:-1]))
def cluster(P, I, cell):
    key = np.round(P / cell).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    I2 = inv.reshape(-1)[I]; ok = (I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2]); I2 = I2[ok]
    if len(I2): I2 = I2[np.sort(np.unique(np.sort(I2, axis=1), axis=0, return_index=True)[1])]
    return np.round(P[first] / cell) * cell, I2
out_groups = []; allP = []
for col, (Ps, Is) in groups.items():
    P, I = cluster(np.concatenate(Ps), np.concatenate(Is), CELL); out_groups.append((col, P, I)); allP.append(P[np.unique(I)])
A = np.concatenate(allP); print('size', A.min(0).round(2), A.max(0).round(2), sum(len(g[2]) for g in out_groups), 'triangles in', len(out_groups), 'colours')
low = A[A[:, 1] < 1.0]; print('feet x', low[:, 0].min().round(2), low[:, 0].max().round(2), 'feet |z|', np.abs(low[:, 2]).min().round(2), np.abs(low[:, 2]).max().round(2))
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
    mats.append({'name': 'dc%d' % k, 'pbrMetallicRoughness': {'baseColorFactor': [float(c) for c in col] + [1], 'metallicFactor': 0.2, 'roughnessFactor': 0.7}, 'doubleSided': True})
    prim = {'attributes': {'POSITION': add_acc(Pv.astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': add_acc(Nv.astype(np.float32), 5126, 'VEC3')},
            'indices': add_acc(Iv.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963) if len(Pv) < 65536 else add_acc(Iv.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': len(mats) - 1}
    meshes.append({'name': 'dc%d' % k, 'primitives': [prim]}); nodes.append({'name': 'dc%d' % k, 'mesh': len(meshes) - 1})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/deckcrane_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0,
     'scenes': [{'nodes': [len(nodes)]}], 'nodes': nodes + [{'name': 'deckcrane', 'children': list(range(len(nodes)))}], 'meshes': meshes,
     'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB')

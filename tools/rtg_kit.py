#!/usr/bin/env python3
# The terminal's rubber-tyred gantry cranes (RTG) from "Gantry Crane" by alanUscanga (CC BY 4.0, Sketchfab), q242.
# The model is a CAD export: about a million triangles in 871 parts and 92 plain colours, no textures, millimetres.
#   1. bakes every node's transform, millimetres to metres, turns it so its span (model x) runs along the game's z;
#   2. drops the parts too small to see from the ground (bolts, cable clips, lettering) and merges the rest by colour;
#   3. simplifies each colour with tools/qem.c, scales it so its two leg rows stand ROW metres apart, feet at y 0;
#   4. writes assets-src/rtg.glb (one mesh per colour, origin between the four feet), then tools/obf_glb.py packs it.
#   gcc -O2 -o /tmp/qem tools/qem.c -lm
#   python3 -I tools/rtg_kit.py gantry_crane.glb assets-src/rtg.glb
#   python3 tools/obf_glb.py assets-src/rtg.glb public/models/terminal/rtg.blx
import sys, json, struct, os, tempfile, subprocess
import numpy as np
SRC, DST = sys.argv[1:3]
QEM = os.environ.get('QEM', '/tmp/qem')
ROW = 18.0          # game: metres between the two leg rows (the yard block's rows lie between them)
MIN_PART = 0.6     # m: parts whose box is smaller than this across are dropped
CELL = 0.12         # m: the clustering grid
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

parts = []
def walk(i, W):
    n = j['nodes'][i]; W = W @ loc(n)
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            if p.get('mode', 4) != 4: continue
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3] / 1000.0
            I = (acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            col = j['materials'][p.get('material', 0)].get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])
            parts.append({'col': col, 'P': P, 'I': I})
    for c in n.get('children', []): walk(c, W)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
print(len(parts), 'parts,', sum(len(p['I']) for p in parts), 'triangles')

# model x (span) -> game z, model z -> game -x (a quarter turn about y, keeps the handedness)
for p in parts: P = p['P']; p['P'] = np.c_[-P[:, 2], P[:, 1], P[:, 0]]
keep = [p for p in parts if np.linalg.norm(p['P'].max(0) - p['P'].min(0)) >= MIN_PART]
print(len(keep), 'parts kept,', sum(len(p['I']) for p in keep), 'triangles')
A = np.concatenate([p['P'] for p in keep]); lo, hi = A.min(0), A.max(0)
# the leg rows: where the geometry stands in the lowest 2 m, along z (the span); their centres
low = A[A[:, 1] < lo[1] + 2.0]; zs = low[:, 2]; mid = (zs.min() + zs.max()) / 2
za, zb = zs[zs < mid].mean(), zs[zs > mid].mean(); xs = low[:, 0]; xc = (xs.min() + xs.max()) / 2
S = ROW / (zb - za); print('model leg rows', round(za, 2), round(zb, 2), 'scale', round(S, 3), 'size', ((hi - lo) * S).round(2))
for p in keep: P = p['P']; p['P'] = np.c_[(P[:, 0] - xc) * S, (P[:, 1] - lo[1]) * S, (P[:, 2] - (za + zb) / 2) * S]

def qem(V, T, target):
    dd = tempfile.mkdtemp(); a, b = os.path.join(dd, 'in.bin'), os.path.join(dd, 'out.bin')
    with open(a, 'wb') as f: f.write(struct.pack('<ii', len(V), len(T))); f.write(V.astype(np.float64).tobytes()); f.write(T.astype(np.int32).tobytes()); f.write(np.zeros(len(V), np.uint8).tobytes())
    subprocess.run([QEM, a, b, str(target), 'keep', 'lock'], check=True, stdout=subprocess.DEVNULL)
    r = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', r[:8]); o = 8 + nv * 24; T2 = np.frombuffer(r, np.int32, nt * 3, o).reshape(nt, 3); src = np.frombuffer(r, np.int32, nv, o + nt * 12)
    return T2, src
def weld(P, I):
    key = np.round(P * 1000).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], inv.reshape(-1)[I]

# vertex clustering, not edge collapse: a CAD mesh's detail is dense curves and fillets, and collapsing edges on it pulled long
# sheets across the frame; snapping every point to a CELL grid and dropping the triangles that fold flat keeps boxes and beams exact
def cluster(P, I, cell):
    key = np.round(P / cell).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    I2 = inv.reshape(-1)[I]; ok = (I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2])
    I2 = I2[ok]
    if len(I2): I2 = I2[np.sort(np.unique(np.sort(I2, axis=1), axis=0, return_index=True)[1])]   # one of each (winding kept)
    return np.round(P[first] / cell) * cell, I2
for p in keep: p['P'], p['I'] = cluster(p['P'], p['I'], CELL)
print('after clustering:', sum(len(p['I']) for p in keep), 'triangles')
groups = {}
for p in keep: groups.setdefault(tuple(round(c * 20) / 20 for c in p['col'][:3]), []).append(p)
out_groups = []
for col, ps in groups.items():
    P = np.concatenate([p['P'] for p in ps]); off = np.cumsum([0] + [len(p['P']) for p in ps])[:-1]; I = np.concatenate([p['I'] + o for p, o in zip(ps, off)])
    if len(I): out_groups.append((col, P, I))
print('after simplifying:', sum(len(g[2]) for g in out_groups), 'triangles in', len(out_groups), 'colours')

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
    mats.append({'name': 'rtg%d' % k, 'pbrMetallicRoughness': {'baseColorFactor': list(col) + [1], 'metallicFactor': 0.2, 'roughnessFactor': 0.7}, 'doubleSided': True})
    prim = {'attributes': {'POSITION': add_acc(Pv.astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': add_acc(Nv.astype(np.float32), 5126, 'VEC3')},
            'indices': add_acc(Iv.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963) if len(Pv) < 65536 else add_acc(Iv.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': len(mats) - 1}
    meshes.append({'name': 'rtg%d' % k, 'primitives': [prim]}); nodes.append({'name': 'rtg%d' % k, 'mesh': len(meshes) - 1})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/rtg_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0,
     'scenes': [{'nodes': [len(nodes)]}], 'nodes': nodes + [{'name': 'rtg', 'children': list(range(len(nodes)))}], 'meshes': meshes,
     'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB')

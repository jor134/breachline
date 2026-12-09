#!/usr/bin/env python3
# The villa's loose furniture from "Modern Furniture Pack" by Udon-San (Sketchfab), CC BY 4.0: each piece its own node, turned so
# its front faces +z (the game's furniture convention), centred on x and z, standing on y = 0, sizes as modelled (metres).
#   armchair (low seat), framechair (skeleton frame), sofa3 (three-seater), corner (corner sofa with its legs and cushions),
#   desk (reception counter), table1 (console), table2 (low coffee table), table3 (high table)
#   python3 -I tools/villa_furn.py <pack .glb> assets-src/villa-furn.glb
#   python3 tools/obf_glb.py assets-src/villa-furn.glb public/models/villa/furn.blx
import sys, json, struct, io
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1:3]
PIECES = {'seat_low': 'armchair', 'podushka1_low': 'framechair', 'sofa_main_low': 'sofa3', 'csofa_base_low': 'corner', 'csofa_nogi_low': 'corner',
          'pillow1_low': 'corner', 'pillow2_low': 'corner', 'pillow3_low': 'corner', 'pillow4_low': 'corner', 'rec_top_low': 'desk',
          'table1_top_low': 'table1', 'table2_top_low': 'table2', 'table3_top_low': 'table3'}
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
# the front of every piece faces +x in the pack: a quarter turn brings it to +z (x -> z, z -> -x)
R = np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float)
got = {}   # piece -> material -> [(P, N, UV, I)]
def walk(i, W, piece):
    n = j['nodes'][i]; W = W @ loc(n); piece = PIECES.get(n.get('name', ''), piece)
    if 'mesh' in n and piece:
        for p in j['meshes'][n['mesh']]['primitives']:
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3] @ R.T
            N = acc(p['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(W[:3, :3]).T @ R.T; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
            UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64); I = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            got.setdefault(piece, {}).setdefault(p['material'], []).append((P, N, UV, I))
    for c in n.get('children', []): walk(c, W, piece)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4), None)
out = bytearray(); views = []; accs = []; meshes = []; mats = []; imgs = []; texs = []; nodes = []; matmap = {}
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v); out.extend(arr.tobytes()); return len(views) - 1
def add_acc(arr, ct, typ, target=34962, mm=False):
    a = {'bufferView': put(arr, target), 'componentType': ct, 'count': len(arr), 'type': typ}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
def material(mi):
    if mi in matmap: return matmap[mi]
    m = j['materials'][mi]; pb = m.get('pbrMetallicRoughness', {}); o = {'name': m.get('name', 'm'), 'pbrMetallicRoughness': {'baseColorFactor': pb.get('baseColorFactor', [1, 1, 1, 1]), 'metallicFactor': 0.0, 'roughnessFactor': 0.8}}
    if 'baseColorTexture' in pb:
        im = j['images'][j['textures'][pb['baseColorTexture']['index']]['source']]; bv = j['bufferViews'][im['bufferView']]; o_ = bv.get('byteOffset', 0)
        img = Image.open(io.BytesIO(B[o_:o_ + bv['byteLength']])).convert('RGB'); w, h = img.size; k = min(1.0, 512 / max(w, h)); img = img.resize((max(8, int(w * k)), max(8, int(h * k))), Image.LANCZOS)
        buf = io.BytesIO(); img.save(buf, 'JPEG', quality=85); imgs.append({'bufferView': put(np.frombuffer(buf.getvalue(), np.uint8)), 'mimeType': 'image/jpeg'}); texs.append({'source': len(imgs) - 1, 'sampler': 0})
        o['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(texs) - 1}
    mats.append(o); matmap[mi] = len(mats) - 1; return matmap[mi]
root = []
for piece, byM in got.items():
    allP = np.concatenate([P for lst in byM.values() for P, _, _, _ in lst]); lo, hi = allP.min(0), allP.max(0); off = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    prims = []
    for mi, lst in byM.items():
        o = np.cumsum([0] + [len(P) for P, _, _, _ in lst])[:-1]
        P = np.concatenate([P for P, _, _, _ in lst]) + off; N = np.concatenate([N for _, N, _, _ in lst]); UV = np.concatenate([U for _, _, U, _ in lst]); I = np.concatenate([I + k for (_, _, _, I), k in zip(lst, o)])
        prims.append({'attributes': {'POSITION': add_acc(P.astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': add_acc(N.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': add_acc(UV.astype(np.float32), 5126, 'VEC2')},
                      'indices': add_acc(I.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': material(mi)})
    meshes.append({'name': piece, 'primitives': prims}); nodes.append({'name': piece, 'mesh': len(meshes) - 1}); root.append(len(nodes) - 1)
    print(piece, 'size', (hi - lo).round(2).tolist(), sum(accs[p['indices']]['count'] // 3 for p in prims), 'triangles')
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/villa_furn.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0, 'scenes': [{'nodes': root}], 'nodes': nodes, 'meshes': meshes,
     'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB')

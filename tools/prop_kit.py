#!/usr/bin/env python3
"""Bake a Sketchfab glb into the game's frame as one flat, quantized glb: the model's own geometry, normals and texture
coordinates; small parts (under BIG m across, over 200 triangles) vertex-clustered at CS m; base colour and emissive textures
shrunk (512 px for big materials, JPEG unless they cut out); triangles grouped by 16 m tiles and pieces under 65k vertices.

  python3 -I tools/prop_kit.py SRC.glb DST.glb '{"s": 0.4, "ry": 90, "t": [x, y, z], "o": [ox, oy, oz], "keep": [x0, x1, z0, z1], "cs": 0.04,
                                                  "drop": ["node name part", ...], "double": ["material name", ...]}'
game = t + R_y(ry) * (s * (model - o)); keep (optional) drops triangles whose centre (model frame) lies outside x0..x1, z0..z1.
"""
import sys, json, struct, io
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SRC, DST = sys.argv[1:3]; A = json.loads(sys.argv[3])
S = A.get('s', 1.0); RY = np.radians(A.get('ry', 0)); T = np.array(A.get('t', [0, 0, 0]), float); O = np.array(A.get('o', [0, 0, 0]), float)
CS, BIG, TILE = A.get('cs', 0.04), A.get('big', 4.0), A.get('tile', 16)
KEEP = A.get('keep'); DROPN = A.get('drop', []); DOUBLE = A.get('double', []); LIM = A.get('tex', 512)
UVQ = A.get('uvq', 6)   # texture-coordinate cells per unit that clustering keeps apart (0: position only, for distant scenery)
c, s_ = np.cos(RY), np.sin(RY); R = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]])
d = open(SRC, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8, 5122: np.int16, 5120: np.int8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]; st = bv.get('byteStride', 0); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); isz = np.dtype(dt).itemsize * n
    if st and st != isz: r = np.frombuffer(np.frombuffer(B, np.uint8, a['count'] * st, o).reshape(a['count'], st)[:, :isz].tobytes(), dt).reshape(a['count'], n).copy()
    else: r = np.frombuffer(B, dt, a['count'] * n, o).reshape(a['count'], n).copy()
    if a.get('normalized'): r = r.astype(np.float64) / {np.int8: 127, np.uint8: 255, np.int16: 32767, np.uint16: 65535}[dt]
    return r
def qm(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def loc(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    M = np.eye(4); M[:3, :3] = qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M

parts = {}
def walk(i, W):
    n = j['nodes'][i]; W = W @ loc(n); name = n.get('name', '')
    if 'mesh' in n and not any(k in name for k in DROPN):
        for p in j['meshes'][n['mesh']]['primitives']:
            if p.get('mode', 4) != 4: continue
            P = acc(p['attributes']['POSITION']).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
            NR = acc(p['attributes']['NORMAL']).astype(np.float64) @ np.linalg.inv(W[:3, :3]) if 'NORMAL' in p['attributes'] else None
            UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P), 2))
            I = (acc(p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(W[:3, :3]) < 0: I = I[:, ::-1]
            if KEEP:
                cc = P[I].mean(1); I = I[(cc[:, 0] > KEEP[0]) & (cc[:, 0] < KEEP[1]) & (cc[:, 2] > KEEP[2]) & (cc[:, 2] < KEEP[3])]
            if not len(I): continue
            if NR is None:   # no normals: per-face, averaged
                F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); NR = np.zeros_like(P); np.add.at(NR, I.reshape(-1), np.repeat(F, 3, 0))
            G = (S * (P - O)) @ R.T + T; NR = NR @ R.T
            if A.get('ground') and G[:, 1].min() > T[1] + 0.05: G[:, 1] -= G[:, 1].min() - T[1]   # a part left hanging above the ground (the kit's towers): set down on it; NR /= np.maximum(np.linalg.norm(NR, axis=1, keepdims=True), 1e-12)
            parts.setdefault(p.get('material', 0), []).append((G, UV, I, NR))
    for ch in n.get('children', []): walk(ch, W)
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))

def weld(G, UV, I, NR):
    k = np.round(np.c_[G * 2000, UV * 4000, NR * 100]).astype(np.int64); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); return G[first], UV[first], inv.reshape(-1)[I], NR[first]
merged = {}; t0 = t1 = 0
for key, lst in parts.items():
    out = []
    for G, UV, I, NR in lst:
        G, UV, I, NR = weld(G, UV, I, NR); t0 += len(I); smallset = (G.max(0) - G.min(0)).max() < BIG
        if (G.max(0) - G.min(0)).max() >= BIG and len(I) > 200:   # a big merged part: its small pieces (connected by position) still count as small
            _, pinv = np.unique(np.round(G * 1000).astype(np.int64), axis=0, return_inverse=True); pinv = pinv.reshape(-1); nv = pinv.max() + 1
            e = np.r_[pinv[I[:, 0]], pinv[I[:, 1]]], np.r_[pinv[I[:, 1]], pinv[I[:, 2]]]
            ncomp, lab = connected_components(coo_matrix((np.ones(len(e[0])), e), shape=(nv, nv)), directed=False)
            lo = np.full((ncomp, 3), np.inf); hi = np.full((ncomp, 3), -np.inf); np.minimum.at(lo, lab[pinv], G); np.maximum.at(hi, lab[pinv], G)
            small = (hi - lo).max(1) < BIG; tsm = small[lab[pinv[I[:, 0]]]]
            if tsm.sum() > 200:
                out.append((G, UV, I[~tsm], NR)); t1 += int((~tsm).sum()); I = I[tsm]; smallset = True
        if len(I) > 200 and smallset:
            ck = np.c_[np.floor(G / CS), np.floor(UV * UVQ)].astype(np.int64); _, first, inv = np.unique(ck, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
            I2 = inv[I]; I2 = I2[(I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2])]
            cnt = np.bincount(inv)[:, None]; Gm = np.zeros((len(first), 3)); np.add.at(Gm, inv, G); Gm /= cnt
            Nm = np.zeros((len(first), 3)); np.add.at(Nm, inv, NR); Nm /= np.maximum(np.linalg.norm(Nm, axis=1, keepdims=True), 1e-12)
            G, UV, I, NR = Gm, UV[first], I2, Nm
        t1 += len(I); out.append((G, UV, I, NR))
    off = np.cumsum([0] + [len(o[0]) for o in out])[:-1]
    merged[key] = tuple(np.concatenate([o[k] + (off_ if k == 2 else 0) for o, off_ in zip(out, off)]) if k == 2 else np.concatenate([o[k] for o in out]) for k in range(4))
print(SRC, t0, 'triangles ->', t1)

out = bytearray(); views, accs, meshes, mats, imgs, texs, nodes, imgmap = [], [], [], [], [], [], [], {}
def put(arr, target=None, stride=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes}
    if target: v['target'] = target
    if stride: v['byteStride'] = stride
    views.append(v); out.extend(arr.tobytes()); return len(views) - 1
def add_acc(arr, ct, typ, target=34962, norm=False, mm=False, stride=None):
    a = {'bufferView': put(arr, target, stride), 'componentType': ct, 'count': len(arr), 'type': typ}
    if norm: a['normalized'] = True
    if mm: a['min'] = arr[:, :3].min(0).astype(int).tolist(); a['max'] = arr[:, :3].max(0).astype(int).tolist()
    accs.append(a); return len(accs) - 1
def add_img(ii, big):
    if (ii, big) in imgmap: return imgmap[(ii, big)]
    bv = j['bufferViews'][j['images'][ii]['bufferView']]; o = bv.get('byteOffset', 0); im = Image.open(io.BytesIO(B[o:o + bv['byteLength']]))
    alpha = im.mode in ('RGBA', 'LA', 'P') and np.array(im.convert('RGBA'))[:, :, 3].min() < 250
    lim = LIM if big else LIM // 2; w, h = im.size; k = min(1.0, lim / max(w, h)); im = im.resize((max(8, int(w * k)), max(8, int(h * k))), Image.LANCZOS)
    buf = io.BytesIO()
    if alpha: im.convert('RGBA').quantize(256, method=Image.FASTOCTREE).save(buf, 'PNG', optimize=True); mime = 'image/png'
    else: im.convert('RGB').save(buf, 'JPEG', quality=82); mime = 'image/jpeg'
    imgs.append({'bufferView': put(np.frombuffer(buf.getvalue(), np.uint8)), 'mimeType': mime}); texs.append({'source': len(imgs) - 1, 'sampler': 0})
    imgmap[(ii, big)] = (len(texs) - 1, alpha); return imgmap[(ii, big)]
for key, (G, UV, I, NR) in sorted(merged.items()):
    if not len(I): continue
    m = j['materials'][key]; pb = m.get('pbrMetallicRoughness', {}); big = len(I) > 3000
    o = {'name': m.get('name', 'm%d' % key), 'doubleSided': bool(m.get('doubleSided')) or m.get('name') in DOUBLE, 'pbrMetallicRoughness': {'baseColorFactor': pb.get('baseColorFactor', [1, 1, 1, 1]), 'metallicFactor': 0.0, 'roughnessFactor': 0.8}}
    if 'baseColorTexture' in pb:
        t, alpha = add_img(j['textures'][pb['baseColorTexture']['index']]['source'], big); o['pbrMetallicRoughness']['baseColorTexture'] = {'index': t}
        if alpha: o['alphaMode'] = 'MASK'; o['alphaCutoff'] = 0.5; o['doubleSided'] = True
    if 'emissiveTexture' in m: o['emissiveTexture'] = {'index': add_img(j['textures'][m['emissiveTexture']['index']]['source'], False)[0]}; o['emissiveFactor'] = m.get('emissiveFactor', [1, 1, 1])
    elif m.get('emissiveFactor') and max(m['emissiveFactor']) > 0: o['emissiveFactor'] = m['emissiveFactor']
    if m.get('alphaMode') == 'BLEND': o['alphaMode'] = 'BLEND'
    mats.append(o)
    cen = G[I].mean(1); tile = np.floor(cen[:, 0] / TILE).astype(int) * 1000 + np.floor(cen[:, 2] / TILE).astype(int); order = np.argsort(tile, kind='stable'); I = I[order]; tile = tile[order]
    for tt in np.unique(tile):
        It = I[tile == tt]
        for s0 in range(0, len(It), 20000):
            Ip = It[s0:s0 + 20000]; used, Iv = np.unique(Ip.reshape(-1), return_inverse=True)
            Pv, Uv, Nv = G[used], UV[used], NR[used]; lo, hi = Pv.min(0), Pv.max(0); sc = np.maximum(hi - lo, 1e-4) / 2; ct = (hi + lo) / 2
            Pq = np.zeros((len(Pv), 4), np.int16); Pq[:, :3] = np.round((Pv - ct) / sc * 32767).clip(-32767, 32767)
            Nq = np.zeros((len(Nv), 4), np.int8); Nq[:, :3] = np.round(Nv * 127).clip(-127, 127)
            Uv = Uv - np.floor(Uv.min(0))
            if Uv.max() <= 1.0: ua = add_acc(np.round(Uv * 65535).clip(0, 65535).astype(np.uint16), 5123, 'VEC2', norm=True)
            else: ua = add_acc(Uv.astype(np.float32), 5126, 'VEC2')
            prim = {'attributes': {'POSITION': add_acc(Pq, 5122, 'VEC3', mm=True, stride=8), 'NORMAL': add_acc(Nq, 5120, 'VEC3', norm=True, stride=4), 'TEXCOORD_0': ua},
                    'indices': add_acc(Iv.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963), 'material': len(mats) - 1}
            meshes.append({'name': o['name'], 'primitives': [prim]}); nodes.append({'name': o['name'], 'mesh': len(meshes) - 1, 'translation': ct.tolist(), 'scale': (sc / 32767).tolist()})
while len(out) % 4: out.append(0)
g = {'asset': {'version': '2.0', 'generator': 'breachline tools/prop_kit.py', 'extras': {'credits': [j['asset'].get('extras', {})]}}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
     'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}],
     'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
open(DST, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(DST, round((28 + len(js) + len(out)) / 1e6, 2), 'MB,', len(meshes), 'meshes,', len(imgs), 'images')

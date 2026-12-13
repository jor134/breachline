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
BY = ([HATCH, 9.6, 11.25, 12.8], [DECK, DECK + H, DECK + 2 * H, DECK + 3 * H])   # deckhouse storeys: model y -> game y
LASH = [-28.2, -23.2, -18.2, -13.1, -8.1, -3.1, 1.95, 9.5, 14.5, 19.5, 24.6, 29.6, 34.6, 39.6, 44.6]   # model x of the lashing bridges (and the low walls fore and aft of the deckhouse)
BRIDGE_CUT = (OX + S * 5.48, OX + S * 9.68, DECK + 2 * H + 0.05, DECK + 3 * H - 0.05, OZ - S * 3.61, OZ + S * 3.59)          # game box: the bridge storey's walls
DH2, DH3, DH4 = (43.0, 58.8, -29.4, -6.75), (48.2, 58.8, -29.4, -6.75), (49.95, 59.8, -26.63, -9.53)   # game: the rooms (terminal.js DH)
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
    X, Y = BY; out = np.interp(y, X, Y); k = np.interp(y, [(X[i] + X[i + 1]) / 2 for i in range(3)], [(Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) for i in range(3)])
    lo, hi = y < X[0], y > X[-1]; out[lo] = Y[0] + S * (y[lo] - X[0]); out[hi] = Y[-1] + S * (y[hi] - X[-1])
    seg = np.searchsorted(X, y).clip(1, 3) - 1; k = np.array([(Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) for i in range(3)])[seg]; k[lo | hi] = S
    return out, k
for mi, parts in got.items():
    bridge = j['materials'][mi]['name'] == 'Bridge'
    for part in parts:
        P, N, UV, I = part
        # the deckhouse's fore and aft walls across the side galleries are opened, so the deck runs past it on both sides
        C = P[I].mean(1); gate = (((C[:, 0] > 1.3) & (C[:, 0] < 3.2)) | ((C[:, 0] > 8.8) & (C[:, 0] < 10.0))) & (np.abs(C[:, 2]) > 4.75) & (np.abs(C[:, 2]) < 6.3) & (C[:, 1] > 6.9) & (C[:, 1] < 9.5)
        I = I[~gate]
        if not bridge:
            lift = (P[:, 1] > 6.55) & (P[:, 1] < 6.95) & (P[:, 0] > -32.4) & (P[:, 0] < 48.6); P[lift, 1] = HATCH
            C = P[I].mean(1); cut = (C[:, 1] > HATCH + 0.1) & (np.abs(C[:, 2]) < 6.5) & np.any(np.abs(C[:, 0:1] - np.array(LASH)[None]) < 0.7, axis=1)
            I = I[~cut]
        y, k = ymap(P[:, 1], bridge)
        G = np.c_[OX + S * P[:, 0], y, OZ + S * P[:, 2]]
        N = np.c_[N[:, 0] / S, N[:, 1] / k, N[:, 2] / S]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        # q245: the deckhouse's insides go (its floors, ceilings and inner walls): the game builds the rooms there, and the model's
        # floors lying on the game's floors fought them (red patches, the stair hole). Roofs outside, over the open decks, stay.
        C = G[I].mean(1); inn = lambda R: (C[:, 0] > R[0]) & (C[:, 0] < R[1]) & (C[:, 2] > R[2]) & (C[:, 2] < R[3])
        top = np.where(inn(DH4), DECK + 2 * H + 0.1, np.where(inn(DH3), DECK + 2 * H - 0.05, DECK + H - 0.05))
        I = I[~(inn(DH2) & (C[:, 1] > DECK - 0.1) & (C[:, 1] < top))]
        if bridge:
            C = G[I].mean(1); x0, x1, y0, y1, z0, z1 = BRIDGE_CUT
            I = I[~((C[:, 0] > x0) & (C[:, 0] < x1) & (C[:, 1] > y0) & (C[:, 1] < y1) & (C[:, 2] > z0) & (C[:, 2] < z1))]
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

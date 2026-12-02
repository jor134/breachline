#!/usr/bin/env python3
# The Technician's drone from the "Drone" Sketchfab model (alexandre.ltrgn, CC BY 4.0): a three-rotor drone with a camera pod.
# The model is one skinned mesh; its bind pose is used as is. Triangles go to a part by their first corner's main joint: the body
# (frame, landing struts, camera pod) and the three propellers, each propeller its own mesh centred on its hub (the game spins
# them). Each part is simplified with tools/qem.c (keep + lock), the whole scaled to SPAN across the rotor tips, textures 512 px.
# usage: gcc -O2 -o /tmp/qem tools/qem.c -lm; python3 -I tools/drone_glb.py in.glb assets-src/drone.glb
#        (then tools/obf_glb.py to public/models/drone/drone.blx)
import sys, io, json, struct, os, subprocess, tempfile
import numpy as np
from PIL import Image
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
src, dst = sys.argv[1], sys.argv[2]
SPAN = 0.62
# part per joint name prefix, and its triangle budget
PARTS = {'body': 'body', 'landing': 'body', 'weapon': 'body', 'shaft': 'body', 'propeller_left': 'propL', 'propeller_right': 'propR', 'propeller_back': 'propB'}
BUDGET = {'body': 2600, 'propL': 260, 'propR': 260, 'propB': 260}
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); b0 = 20 + L + 8
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]
    off = b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', 0); isz = np.dtype(dt).itemsize * n
    if stride and stride != isz: return np.frombuffer(d, np.uint8, a['count'] * stride, off).reshape(a['count'], stride)[:, :isz].copy().view(dt).reshape(a['count'], n)
    return np.frombuffer(d, dt, a['count'] * n, off).reshape(a['count'], n)
pr = j['meshes'][0]['primitives'][0]; A = pr['attributes']
P = acc(A['POSITION']).astype(np.float64); N = acc(A['NORMAL']).astype(np.float32); UV = acc(A['TEXCOORD_0']).astype(np.float32)
J = acc(A['JOINTS_0']); W = acc(A['WEIGHTS_0']).astype(np.float32); I = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
joints = j['skins'][0]['joints']; dom = J[np.arange(len(J)), W.argmax(1)]
def part_of(k):
    name = j['nodes'][joints[k]]['name']
    for pre, p in PARTS.items():
        if name.startswith(pre): return p
    return None
vpart = np.array([part_of(k) for k in dom], dtype=object)
lo, hi = P.min(0), P.max(0); k = SPAN / max(hi[0] - lo[0], hi[2] - lo[2]); c = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
def simplify(Pp, Ii, target):
    key = np.round(Pp * 1e4).astype(np.int64); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); lock = (cnt[inv.reshape(-1)] > 1).astype(np.uint8)
    with tempfile.TemporaryDirectory() as t:
        a, b = os.path.join(t, 'in.bin'), os.path.join(t, 'out.bin')
        open(a, 'wb').write(struct.pack('<ii', len(Pp), len(Ii)) + Pp.astype(np.float64).tobytes() + Ii.astype(np.int32).tobytes() + lock.tobytes())
        subprocess.run(['/tmp/qem', a, b, str(int(target)), 'keep', 'lock'], check=True, capture_output=True)
        o = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', o[:8]); off = 8 + nv * 24
        T = np.frombuffer(o, np.int32, nt * 3, off).reshape(-1, 3); srcv = np.frombuffer(o, np.int32, nv, off + nt * 12)
        return srcv[T]
out_bin = bytearray(); views = []; accs = []; imgs = []; texs = []
def view(data, target=None):
    while len(out_bin) % 4: out_bin.append(0)
    views.append({'buffer': 0, 'byteOffset': len(out_bin), 'byteLength': len(data), **({'target': target} if target else {})}); out_bin.extend(data); return len(views) - 1
def image(idx):
    im = j['images'][idx]; bv = j['bufferViews'][im['bufferView']]; raw = d[b0 + bv.get('byteOffset', 0): b0 + bv.get('byteOffset', 0) + bv['byteLength']]
    pic = Image.open(io.BytesIO(raw)); pic.thumbnail((512, 512), Image.LANCZOS); buf = io.BytesIO(); pic.convert('RGB').save(buf, 'JPEG', quality=85, optimize=True)
    imgs.append({'bufferView': view(buf.getvalue()), 'mimeType': 'image/jpeg'}); texs.append({'source': len(imgs) - 1, 'sampler': 0}); return len(texs) - 1
# the model's material is the old specular-glossiness kind: its diffuse map becomes the base colour (metal-rough, a satin finish);
# the normal and occlusion maps are left out (small on screen, and they cost a texture each)
sg = j['materials'][0].get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {})
m = {'name': 'drone', 'pbrMetallicRoughness': {'baseColorTexture': {'index': sg['diffuseTexture']['index']}, 'metallicFactor': 0.1, 'roughnessFactor': 0.6}}
def fix(t):
    if t and 'index' in t: t['index'] = image(j['textures'][t['index']]['source']); t.pop('texCoord', None)
fix(m['pbrMetallicRoughness']['baseColorTexture'])
nodes = []; meshes = []
for p in ['body', 'propL', 'propR', 'propB']:
    tri = I[vpart[I[:, 0]] == p]; used = np.unique(tri); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used)); T = remap[tri]
    Pp = (P[used] - c) * k; Nn = N[used]; Uv = UV[used]
    if len(T) > BUDGET[p]: T = simplify(Pp, T, BUDGET[p])
    keep = np.unique(T); rm = -np.ones(len(Pp), np.int64); rm[keep] = np.arange(len(keep)); T = rm[T]; Pp = Pp[keep]; Nn = Nn[keep]; Uv = Uv[keep]
    # a propeller turns about its own hub: centre it there, the node carries the offset
    off = np.zeros(3)
    if p != 'body': off = np.array([(Pp[:, 0].min() + Pp[:, 0].max()) / 2, (Pp[:, 1].min() + Pp[:, 1].max()) / 2, (Pp[:, 2].min() + Pp[:, 2].max()) / 2]); Pp = Pp - off
    Pf = Pp.astype(np.float32); Iu = T.reshape(-1).astype(np.uint32)
    a0 = len(accs); accs.append({'bufferView': view(Pf.tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC3', 'min': Pf.min(0).tolist(), 'max': Pf.max(0).tolist()})
    accs.append({'bufferView': view(Nn.astype(np.float32).tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC3'})
    accs.append({'bufferView': view(Uv.astype(np.float32).tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC2'})
    accs.append({'bufferView': view(Iu.tobytes(), 34963), 'componentType': 5125, 'count': len(Iu), 'type': 'SCALAR'})
    meshes.append({'name': p, 'primitives': [{'attributes': {'POSITION': a0, 'NORMAL': a0 + 1, 'TEXCOORD_0': a0 + 2}, 'indices': a0 + 3, 'material': 0}]})
    nodes.append({'name': p, 'mesh': len(meshes) - 1, **({'translation': off.tolist()} if p != 'body' else {})}); print(p, len(Pf), 'verts', len(T), 'tris', 'hub', np.round(off, 3))
out = {'asset': {'version': '2.0', 'generator': 'tools/drone_glb.py', 'extras': j['asset'].get('extras', {})}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
       'materials': [m], 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out_bin)}]}
while len(out_bin) % 4: out_bin.append(0)
out['buffers'][0]['byteLength'] = len(out_bin)
js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(out_bin)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out_bin)) + b'BIN\0' + bytes(out_bin))
print('size', (P.max(0) - P.min(0)) * k, 'bytes', os.path.getsize(dst))

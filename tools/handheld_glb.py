#!/usr/bin/env python3
# Hand-held props for the SWAT roles (the Assault's shotgun, the Medic's riot shield, the Breacher's sledgehammer): a model's
# meshes flattened into its own space, turned so the prop points down the hand's -z with +y up, scaled to its real size, its
# origin moved to where the hand holds it, each material's triangles simplified with tools/qem.c (keep + lock), textures capped.
# usage: python3 -I tools/handheld_glb.py in.glb out.glb MAP LENGTH ORIGIN [TRIS] [CAP]
#   MAP     where the model's axes go, e.g. 'x>-z,y>y,z>x' (the model's +x becomes the prop's -z)
#   LENGTH  metres along the prop's z (front to back)
#   ORIGIN  the grip as fractions of the turned bounding box, 'fx,fy,fz' (0 = min, 1 = max on that axis)
#   TRIS    triangle budget for the whole prop (default: no simplification)   CAP  texture size (default 512)
# needs /tmp/qem: gcc -O2 -o /tmp/qem tools/qem.c -lm
import sys, io, json, struct, os, subprocess, tempfile
import numpy as np
from PIL import Image
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
src, dst, MAP, LENGTH, ORIGIN = sys.argv[1:6]; TRIS = int(sys.argv[6]) if len(sys.argv) > 6 else 0; CAP = int(sys.argv[7]) if len(sys.argv) > 7 else 512
LENGTH = float(LENGTH); ORIGIN = np.array([float(v) for v in ORIGIN.split(',')])
R = np.zeros((3, 3))
for part in MAP.split(','):
    a, b = part.split('>'); sg = -1 if b.startswith('-') else 1; R['xyz'.index(b[-1]), 'xyz'.index(a)] = sg
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); b0 = 20 + L + 8
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]
    off = b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', 0); isz = np.dtype(dt).itemsize * n
    if stride and stride != isz: return np.frombuffer(d, np.uint8, a['count'] * stride, off).reshape(a['count'], stride)[:, :isz].copy().view(dt).reshape(a['count'], n)
    return np.frombuffer(d, dt, a['count'] * n, off).reshape(a['count'], n)
def mat(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    t = n.get('translation', [0, 0, 0]); x, y, z, w = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
    Q = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
    M = np.eye(4); M[:3, :3] = Q * s; M[:3, 3] = t; return M
par = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
def world(i): return world(par[i]) @ mat(j['nodes'][i]) if i in par else mat(j['nodes'][i])
groups = {}
for i, n in enumerate(j['nodes']):
    if 'mesh' not in n: continue
    M = world(i); Nm = np.linalg.inv(M[:3, :3]).T
    for pr in j['meshes'][n['mesh']]['primitives']:
        P = acc(pr['attributes']['POSITION']).astype(np.float64); Nn = acc(pr['attributes']['NORMAL']).astype(np.float64) if 'NORMAL' in pr['attributes'] else np.zeros_like(P)
        UV = acc(pr['attributes']['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in pr['attributes'] else np.zeros((len(P), 2), np.float32)
        I = acc(pr['indices']).reshape(-1).astype(np.int64) if 'indices' in pr else np.arange(len(P))
        Pw = (np.c_[P, np.ones(len(P))] @ M.T)[:, :3] @ R.T; Nw = (Nn @ Nm.T) @ R.T; Nw /= np.maximum(1e-9, np.linalg.norm(Nw, axis=1, keepdims=True))
        g = groups.setdefault(pr.get('material', 0), [[], [], [], [], 0]); g[0].append(Pw); g[1].append(Nw); g[2].append(UV); g[3].append(I + g[4]); g[4] += len(P)
allP = np.vstack([np.vstack(g[0]) for g in groups.values()]); lo, hi = allP.min(0), allP.max(0); k = LENGTH / (hi[2] - lo[2]); org = lo + (hi - lo) * ORIGIN
total = sum(sum(len(i) for i in g[3]) // 3 for g in groups.values())
def simplify(Pp, T, target):
    key = np.round(Pp * 1e5).astype(np.int64); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); lock = (cnt[inv.reshape(-1)] > 1).astype(np.uint8)
    with tempfile.TemporaryDirectory() as t:
        a, b = os.path.join(t, 'in.bin'), os.path.join(t, 'out.bin')
        open(a, 'wb').write(struct.pack('<ii', len(Pp), len(T)) + Pp.astype(np.float64).tobytes() + T.astype(np.int32).tobytes() + lock.tobytes())
        subprocess.run(['/tmp/qem', a, b, str(int(target)), 'keep', 'lock'], check=True, capture_output=True)
        o = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', o[:8]); off = 8 + nv * 24
        return np.frombuffer(o, np.int32, nv, off + nt * 12)[np.frombuffer(o, np.int32, nt * 3, off).reshape(-1, 3)]
out_bin = bytearray(); views = []; accs = []; imgs = []; texs = []; mats = []; imgmap = {}
def view(data, target=None):
    while len(out_bin) % 4: out_bin.append(0)
    views.append({'buffer': 0, 'byteOffset': len(out_bin), 'byteLength': len(data), **({'target': target} if target else {})}); out_bin.extend(data); return len(views) - 1
def image(ti, alpha):
    idx = j['textures'][ti]['source']
    if (idx, alpha) in imgmap: return imgmap[(idx, alpha)]
    im = j['images'][idx]; bv = j['bufferViews'][im['bufferView']]; raw = d[b0 + bv.get('byteOffset', 0): b0 + bv.get('byteOffset', 0) + bv['byteLength']]
    pic = Image.open(io.BytesIO(raw)); pic.thumbnail((CAP, CAP), Image.LANCZOS); buf = io.BytesIO()
    if alpha: pic.convert('RGBA').save(buf, 'PNG', optimize=True); mime = 'image/png'
    else: pic.convert('RGB').save(buf, 'JPEG', quality=85, optimize=True); mime = 'image/jpeg'
    imgs.append({'bufferView': view(buf.getvalue()), 'mimeType': mime}); texs.append({'source': len(imgs) - 1, 'sampler': 0}); imgmap[(idx, alpha)] = len(texs) - 1; return imgmap[(idx, alpha)]
meshes = []; nodes = []
for mi, g in sorted(groups.items()):
    Pp = (np.vstack(g[0]) - org) * k; Nn = np.vstack(g[1]).astype(np.float32); UV = np.vstack(g[2]); T = np.concatenate(g[3]).reshape(-1, 3)
    if TRIS and total > TRIS: T = simplify(Pp, T, max(60, TRIS * len(T) / total))
    keep = np.unique(T); rm = -np.ones(len(Pp), np.int64); rm[keep] = np.arange(len(keep)); T = rm[T]; Pp = Pp[keep]; Nn = Nn[keep]; UV = UV[keep]
    m = json.loads(json.dumps(j['materials'][mi])) if j.get('materials') else {}; blend = m.get('alphaMode') == 'BLEND'
    pb = m.get('pbrMetallicRoughness', {})
    for key, t in [('b', pb.get('baseColorTexture')), ('mr', pb.get('metallicRoughnessTexture')), ('n', m.get('normalTexture')), ('e', m.get('emissiveTexture'))]:
        if t and 'index' in t: t['index'] = image(t['index'], blend and key == 'b'); t.pop('texCoord', None)
    m.pop('occlusionTexture', None); m.pop('extensions', None); mats.append(m)
    Pf = Pp.astype(np.float32); Iu = T.reshape(-1).astype(np.uint32)
    a0 = len(accs); accs.append({'bufferView': view(Pf.tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC3', 'min': Pf.min(0).tolist(), 'max': Pf.max(0).tolist()})
    accs.append({'bufferView': view(Nn.tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC3'})
    accs.append({'bufferView': view(UV.astype(np.float32).tobytes(), 34962), 'componentType': 5126, 'count': len(Pf), 'type': 'VEC2'})
    accs.append({'bufferView': view(Iu.tobytes(), 34963), 'componentType': 5125, 'count': len(Iu), 'type': 'SCALAR'})
    meshes.append({'primitives': [{'attributes': {'POSITION': a0, 'NORMAL': a0 + 1, 'TEXCOORD_0': a0 + 2}, 'indices': a0 + 3, 'material': len(mats) - 1}]}); nodes.append({'mesh': len(meshes) - 1})
    print('material', mi, len(Pf), 'verts', len(T), 'tris')
out = {'asset': {'version': '2.0', 'generator': 'tools/handheld_glb.py', 'extras': j['asset'].get('extras', {})}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
       'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out_bin)}]}
while len(out_bin) % 4: out_bin.append(0)
out['buffers'][0]['byteLength'] = len(out_bin)
js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(out_bin)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out_bin)) + b'BIN\0' + bytes(out_bin))
print('size', np.round((hi - lo) * k, 3), 'from grip', np.round((lo - org) * k, 3), np.round((hi - org) * k, 3), 'bytes', os.path.getsize(dst))

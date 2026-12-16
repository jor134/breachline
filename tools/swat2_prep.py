# q299: the new squad model ("Realistic Swat police officer 3d model" by BlenderMaster, CC BY 4.0, rigged on Mixamo by Jordan) made
# ready for tools/rig_glb.py. From tools/fbx_char.py's glb:
#  - its camouflage, olive and tan turned black: the body texture whole (uniform, vest, gloves, boots), the head-gear texture except
#    the face, eyes and beard (its bottom-right corner), keeping each pixel's light and dark so the cloth still shows;
#  - the night-vision goggles split from the head gear into their own primitive and material ('night_vis_goggles'), so js/actors.js
#    can hinge them up onto the helmet when they are not in use (the tubes and their bridge: every piece of the head gear in front
#    of the face, z >= 0.115, that stays below the mount, top <= 1.735);
#  - materials named for rig_glb.py's detail table: body, headgear, night_vis_goggles, eyes.
#   usage: python3 tools/swat2_prep.py in.glb out.glb
#   then: KEEP='{"body": 0.8, "headgear": 1.0, "night_vis_goggles": 0.35, "eyes": 1.0}' python3 tools/rig_glb.py out.glb public/models/chars/swat.glb 0.5 1024
#   (the head gear kept whole: simplified, the balaclava's eye opening went jagged), then tools/lod_glb.py on it
import sys, io, json, struct
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); b0 = 20 + L + 8
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
views = [bytearray(d[b0 + v.get('byteOffset', 0): b0 + v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]
def acc(i):
    a = j['accessors'][i]; c = NC[a['type']]; arr = np.frombuffer(bytes(views[a['bufferView']]), dtype=CT[a['componentType']], count=a['count'] * c, offset=a.get('byteOffset', 0))
    return arr.reshape(-1, c) if c > 1 else arr

# ---- textures: black ----
def blacken(im, keep=None):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
    v = 0.035 + 0.42 * np.power(lum, 1.15); out = np.stack([v * 0.97, v * 0.98, v * 1.03], -1)
    if keep is not None: out[keep] = a[keep]
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
mat_img = {}
for mi, m in enumerate(j['materials']):
    t = (m.get('pbrMetallicRoughness') or {}).get('baseColorTexture')
    if t is not None: mat_img[mi] = j['textures'][t['index']]['source']
names = {}
for mi, m in enumerate(j['materials']):
    n = m.get('name', '').lower(); names[mi] = 'body' if 'body' in n else 'headgear' if 'headgear' in n else 'eyes'; m['name'] = names[mi]
for mi, ii in mat_img.items():
    img = j['images'][ii]; im = Image.open(io.BytesIO(bytes(views[img['bufferView']])))
    if names[mi] == 'headgear':
        H, W = im.size[1], im.size[0]; yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W]).reshape(2, 1, 1)
        keep = ((xx >= 0.535) & (yy >= 0.5)) | ((xx >= 0.39) & (yy >= 0.76))   # the face, the eyes, the beard
        out = blacken(im, keep)
    else: out = blacken(im)
    b = io.BytesIO(); out.save(b, 'JPEG', quality=90); views[img['bufferView']] = bytearray(b.getvalue()); img['mimeType'] = 'image/jpeg'

# ---- the goggles: their own primitive ----
for mesh in j['meshes']:
    for p in list(mesh['primitives']):
        if names.get(p.get('material')) != 'headgear': continue
        P = acc(p['attributes']['POSITION']); I = acc(p['indices']).reshape(-1, 3).astype(np.int64)
        par = np.arange(len(P))
        def f(a):
            r = a
            while par[r] != r: r = par[r]
            while par[a] != r: par[a], a = r, par[a]
            return r
        seen = {}
        for i, v in enumerate(map(tuple, np.round(P, 5))):
            if v in seen: par[f(i)] = f(seen[v])
            else: seen[v] = i
        for a, b, c in I: ra = f(a); par[f(b)] = ra; par[f(c)] = ra
        root = np.array([f(i) for i in range(len(P))]); tri_root = root[I[:, 0]]
        gog = np.zeros(len(I), bool)
        for r in np.unique(tri_root):
            sel = tri_root == r; vs = np.unique(I[sel]); Q = P[vs]
            if Q[:, 2].min() >= 0.115 and Q[:, 1].max() <= 1.735: gog |= sel
        print('goggle triangles', int(gog.sum()), 'of', len(I))
        def idx_acc(T):
            arr = T.astype(np.uint32).reshape(-1); views.append(bytearray(arr.tobytes())); j['bufferViews'].append({ 'buffer': 0, 'byteLength': len(arr) * 4, 'target': 34963 })
            j['accessors'].append({ 'bufferView': len(j['bufferViews']) - 1, 'componentType': 5125, 'count': int(len(arr)), 'type': 'SCALAR' }); return len(j['accessors']) - 1
        gm = dict(j['materials'][p['material']]); gm['name'] = 'night_vis_goggles'; j['materials'].append(gm)
        q = { 'attributes': dict(p['attributes']), 'indices': idx_acc(I[gog]), 'material': len(j['materials']) - 1 }
        p['indices'] = idx_acc(I[~gog]); mesh['primitives'].append(q)

# ---- write ----
blob = bytearray()
for i, v in enumerate(views):
    while len(blob) % 4: blob.append(0)
    j['bufferViews'][i]['byteOffset'] = len(blob); j['bufferViews'][i]['byteLength'] = len(v); blob += v
while len(blob) % 4: blob.append(0)
j['buffers'] = [{ 'byteLength': len(blob) }]
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(dst, 'wb').write(out); print(dst, len(out) // 1024, 'KB')

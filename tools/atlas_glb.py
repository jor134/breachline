#!/usr/bin/env python3
"""One material per character: bake a rigged glb's textured materials into one texture atlas (colour, and normals when any
material has them), point every primitive at one shared material and move its UVs into its patch of the atlas. Each material
costs a draw call per eye per frame; the squad's officer had ten. Materials named in KEEP stay as they are (the game finds the
goggles by name). UVs that run past 0..1 (a texture repeated across a piece) get that many copies of the image in their patch.
  python3 -I tools/atlas_glb.py in.glb out.glb [keep,names]
The colour factor is baked into the colour; a normal map's scale into the normals; roughness becomes the average."""
import sys, json, struct, io, math
import numpy as np
from PIL import Image

SRC, DST = sys.argv[1:3]; KEEP = set(sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] else set()
d = open(SRC, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[20 + n + 8:]
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5122: np.int16, 5120: np.int8, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def bvbytes(i):
    v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return B[o:o + v['byteLength']]
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; nc = NC[a['type']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0); isz = np.dtype(dt).itemsize * nc
    if st and st != isz: x = np.frombuffer(np.frombuffer(B, np.uint8, a['count'] * st, o).reshape(a['count'], st)[:, :isz].tobytes(), dt).reshape(a['count'], nc)
    else: x = np.frombuffer(B, dt, a['count'] * nc, o).reshape(a['count'], nc)
    x = x.astype(np.float64)
    if a.get('normalized'): x = x / {np.uint16: 65535, np.uint8: 255, np.int16: 32767, np.int8: 127}[dt]
    return x
def image(ti):
    im = j['images'][j['textures'][ti]['source']]; return Image.open(io.BytesIO(bvbytes(im['bufferView']))).convert('RGBA')

# which materials go in, and the UV cells each one's pieces use
prims = [p for me in j['meshes'] for p in me['primitives']]
mats = {}
for p in prims:
    mi = p.get('material'); m = j['materials'][mi] if mi is not None else None
    if m is None or m.get('name') in KEEP or 'baseColorTexture' not in m.get('pbrMetallicRoughness', {}) or 'TEXCOORD_0' not in p['attributes']: continue
    uv = acc(p['attributes']['TEXCOORD_0']); lo = np.floor(uv.min(0) + 1e-4).astype(int); hi = np.ceil(uv.max(0) - 1e-4).astype(int); hi = np.maximum(hi, lo + 1)
    e = mats.setdefault(mi, {'lo': lo, 'hi': hi}); e['lo'] = np.minimum(e['lo'], lo); e['hi'] = np.maximum(e['hi'], hi)
if len(mats) < 2: print('nothing to merge'); open(DST, 'wb').write(d); sys.exit()
anyN = any('normalTexture' in j['materials'][mi] for mi in mats)
# each material's patch: its image, repeated over its UV cells, with a gutter of edge pixels round it
G = 6; tiles = []
for mi, e in mats.items():
    m = j['materials'][mi]; pb = m['pbrMetallicRoughness']; col = image(pb['baseColorTexture']['index'])
    f = pb.get('baseColorFactor', [1, 1, 1, 1])
    if f != [1, 1, 1, 1]: a = np.asarray(col, np.float64) * np.array(f); col = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    nor = None
    if anyN:
        if 'normalTexture' in m:
            nor = image(m['normalTexture']['index']).convert('RGB').resize(col.size); s = m['normalTexture'].get('scale', 1)
            if abs(s - 1) > 1e-3: v = np.asarray(nor, np.float64) / 127.5 - 1; v[..., :2] *= s; v /= np.linalg.norm(v, axis=2, keepdims=True); nor = Image.fromarray(np.clip((v + 1) * 127.5, 0, 255).astype(np.uint8))
        else: nor = Image.new('RGB', col.size, (128, 128, 255))
    cx, cy = e['hi'] - e['lo']; w, h = col.size
    tiles.append({'mi': mi, 'col': col, 'nor': nor, 'cx': int(cx), 'cy': int(cy), 'w': w, 'h': h, 'W': w * int(cx) + 2 * G, 'H': h * int(cy) + 2 * G})
# shelf packing into the smallest power-of-two square that holds them
def pack(A):
    x = y = sh = 0
    for t in sorted(tiles, key=lambda t: -t['H']):
        if t['W'] > A: return False
        if x + t['W'] > A: x, y, sh = 0, y + sh, 0
        if y + t['H'] > A: return False
        t['x'], t['y'] = x, y; x += t['W']; sh = max(sh, t['H'])
    return True
A, MAXA = 256, 2048
while A < MAXA and not pack(A): A *= 2
# still too big at 2048 (memory on the headset): halve the biggest patches until it fits
while not pack(A):
    t = max(tiles, key=lambda t: t['w'] * t['h'] * t['cx'] * t['cy'])
    if t['w'] <= 64: A *= 2; continue
    t['w'] //= 2; t['h'] //= 2; t['col'] = t['col'].resize((t['w'], t['h']), Image.LANCZOS)
    if t['nor'] is not None: t['nor'] = t['nor'].resize((t['w'], t['h']), Image.LANCZOS)
    t['W'], t['H'] = t['w'] * t['cx'] + 2 * G, t['h'] * t['cy'] + 2 * G
def build(key, mode, fill):
    at = Image.new(mode, (A, A), fill)
    for t in tiles:
        src = t[key].convert(mode).resize((t['w'], t['h'])); w, h = t['w'], t['h']; big = Image.new(mode, (w * t['cx'], h * t['cy']))
        for a in range(t['cx']):
            for b in range(t['cy']): big.paste(src, (a * w, b * h))
        pad = Image.fromarray(np.pad(np.asarray(big), ((G, G), (G, G)) + (((0, 0),) if np.asarray(big).ndim == 3 else ()), mode='edge'), mode)
        at.paste(pad, (t['x'], t['y']))
    return at
colA = build('col', 'RGBA', (0, 0, 0, 255)); alpha = np.asarray(colA)[..., 3].min() < 250
norA = build('nor', 'RGB', (128, 128, 255)) if anyN else None

# a fresh buffer: every view still used, the new UVs, the atlases
out = bytearray(); views = []; vmap = {}
def put(data, tmpl=None):
    while len(out) % 4: out.append(0)
    v = {k: x for k, x in (tmpl or {}).items() if k not in ('byteOffset', 'buffer', 'byteLength')}; v.update(buffer=0, byteOffset=len(out), byteLength=len(data)); out.extend(data); views.append(v); return len(views) - 1
for p in prims:
    mi = p.get('material')
    if mi not in mats: continue
    t = next(t for t in tiles if t['mi'] == mi); e = mats[mi]; uv = acc(p['attributes']['TEXCOORD_0'])
    u = (t['x'] + G + (uv[:, 0] - e['lo'][0]) * t['w']) / A; v = (t['y'] + G + (uv[:, 1] - e['lo'][1]) * t['h']) / A
    nv = np.stack([u, v], 1).astype(np.float32); a = dict(j['accessors'][p['attributes']['TEXCOORD_0']])
    a.update(componentType=5126, normalized=False, min=nv.min(0).tolist(), max=nv.max(0).tolist(), byteOffset=0); a.pop('sparse', None); a['bufferView'] = ('new', nv.tobytes())
    j['accessors'].append(a); p['attributes']['TEXCOORD_0'] = len(j['accessors']) - 1
# keep only accessors still referenced
used = set()
for p in prims:
    used.update(p['attributes'].values())
    if 'indices' in p: used.add(p['indices'])
    for tg in p.get('targets', []): used.update(tg.values())
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: used.add(s['inverseBindMatrices'])
for an in j.get('animations', []):
    for sm in an['samplers']: used.update([sm['input'], sm['output']])
amap = {}; accs = []
for i, a in enumerate(j['accessors']):
    if i not in used: continue
    a = dict(a); bv = a['bufferView']
    if isinstance(bv, tuple): a['bufferView'] = put(bv[1])
    else:
        if bv not in vmap: vmap[bv] = put(bvbytes(bv), j['bufferViews'][bv])
        a['bufferView'] = vmap[bv]
    amap[i] = len(accs); accs.append(a)
def remap(dct):
    for k in list(dct): dct[k] = amap[dct[k]]
for p in prims:
    remap(p['attributes'])
    if 'indices' in p: p['indices'] = amap[p['indices']]
    for tg in p.get('targets', []): remap(tg)
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
for an in j.get('animations', []):
    for sm in an['samplers']: sm['input'], sm['output'] = amap[sm['input']], amap[sm['output']]
j['accessors'] = accs
# images: those of kept materials, plus the atlases
keepm = [mi for mi in range(len(j['materials'])) if mi not in mats]
def texrefs(m):
    r = []
    for k in ('normalTexture', 'emissiveTexture', 'occlusionTexture'):
        if k in m: r.append(m[k])
    pb = m.get('pbrMetallicRoughness', {})
    for k in ('baseColorTexture', 'metallicRoughnessTexture'):
        if k in pb: r.append(pb[k])
    return r
imgs, texs, imap, tmap = [], [], {}, {}
def tex_of(ti):
    if ti in tmap: return tmap[ti]
    t = dict(j['textures'][ti]); si = t['source']
    if si not in imap: im = dict(j['images'][si]); im['bufferView'] = put(bvbytes(im['bufferView'])); imap[si] = len(imgs); imgs.append(im)
    t['source'] = imap[si]; tmap[ti] = len(texs); texs.append(t); return tmap[ti]
for mi in keepm:
    for r in texrefs(j['materials'][mi]): r['index'] = tex_of(r['index'])
def add_img(im, fmt):
    bio = io.BytesIO(); im.save(bio, fmt, **({'quality': 92} if fmt == 'JPEG' else {'optimize': True})); imgs.append({'bufferView': put(bio.getvalue()), 'mimeType': 'image/' + fmt.lower()})
    texs.append({'source': len(imgs) - 1, 'sampler': 0}); return len(texs) - 1
ci = add_img(colA if alpha else colA.convert('RGB'), 'PNG' if alpha else 'JPEG'); ni = add_img(norA, 'JPEG') if anyN else None
j.setdefault('samplers', [{}]); j['samplers'][0] = {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071} if len(j['samplers']) == 1 else j['samplers'][0]
for t in texs: t.setdefault('sampler', 0)
rough = float(np.mean([j['materials'][mi]['pbrMetallicRoughness'].get('roughnessFactor', 1) for mi in mats]))
atlas = {'name': 'atlas', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': ci}, 'metallicFactor': 0.0, 'roughnessFactor': round(rough, 3)}}
if anyN: atlas['normalTexture'] = {'index': ni}
if alpha: atlas['alphaMode'] = 'MASK'; atlas['alphaCutoff'] = 0.5
newm = [j['materials'][mi] for mi in keepm] + [atlas]; mmap = {mi: k for k, mi in enumerate(keepm)}; AI = len(newm) - 1
for p in prims:
    if 'material' in p: p['material'] = AI if p['material'] in mats else mmap[p['material']]
j['materials'] = newm; j['images'] = imgs; j['textures'] = texs; j['bufferViews'] = views
j['buffers'] = [{'byteLength': len(out)}]
while len(out) % 4: out.append(0)
js = json.dumps(j, separators=(',', ':')).encode();
while len(js) % 4: js += b' '
glb = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\x00' + bytes(out)
open(DST, 'wb').write(glb)
print(f'{len(mats)} materials into one {A}x{A} atlas ({"with" if anyN else "no"} normals, {"cut-out" if alpha else "opaque"}); kept {len(keepm)}; {len(d)//1024} KB -> {len(glb)//1024} KB')

#!/usr/bin/env python3
# Copy one named root node (and everything it uses: meshes, materials, textures, images) out of a .glb into a .glb of its own.
# Used for the security laptop, taken from the club's furniture kit ("Night Club" by MBRODERI2, CC BY 4.0, see models/club/LICENSE.md).
#   python3 -I tools/glb_pick.py assets-src/club-kit.glb laptop assets-src/laptop.glb   (then tools/obf_glb.py to public/models/props/laptop.blx)
import sys, json, struct

src, name, dst = sys.argv[1:4]
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
root = next(i for i in j['scenes'][0]['nodes'] if j['nodes'][i].get('name') == name)

out = {'asset': j['asset'], 'scenes': [{'nodes': [0]}], 'scene': 0, 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'textures': [], 'images': [], 'samplers': j.get('samplers', [])}
blob = bytearray(); maps = {k: {} for k in ('mesh', 'acc', 'bv', 'mat', 'tex', 'img')}

def bv(i):
    if i in maps['bv']: return maps['bv'][i]
    v = dict(j['bufferViews'][i]); o = v.get('byteOffset', 0); data = B[o:o + v['byteLength']]
    while len(blob) % 4: blob.append(0)
    v['byteOffset'] = len(blob); v['buffer'] = 0; blob.extend(data); out['bufferViews'].append(v); maps['bv'][i] = len(out['bufferViews']) - 1; return maps['bv'][i]
def acc(i):
    if i in maps['acc']: return maps['acc'][i]
    a = dict(j['accessors'][i]); a['bufferView'] = bv(a['bufferView']); out['accessors'].append(a); maps['acc'][i] = len(out['accessors']) - 1; return maps['acc'][i]
def img(i):
    if i in maps['img']: return maps['img'][i]
    m = dict(j['images'][i]); m['bufferView'] = bv(m['bufferView']); out['images'].append(m); maps['img'][i] = len(out['images']) - 1; return maps['img'][i]
def tex(i):
    if i in maps['tex']: return maps['tex'][i]
    t = dict(j['textures'][i]); t['source'] = img(t['source']); out['textures'].append(t); maps['tex'][i] = len(out['textures']) - 1; return maps['tex'][i]
def fixtex(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v: v['index'] = tex(v['index'])
            else: fixtex(v)
def mat(i):
    if i in maps['mat']: return maps['mat'][i]
    m = json.loads(json.dumps(j['materials'][i])); fixtex(m); out['materials'].append(m); maps['mat'][i] = len(out['materials']) - 1; return maps['mat'][i]
def mesh(i):
    if i in maps['mesh']: return maps['mesh'][i]
    m = json.loads(json.dumps(j['meshes'][i]))
    for p in m['primitives']:
        p['attributes'] = {k: acc(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = acc(p['indices'])
        if 'material' in p: p['material'] = mat(p['material'])
    out['meshes'].append(m); maps['mesh'][i] = len(out['meshes']) - 1; return maps['mesh'][i]
def node(i):
    n = json.loads(json.dumps(j['nodes'][i])); k = len(out['nodes']); out['nodes'].append(n)
    if 'mesh' in n: n['mesh'] = mesh(n['mesh'])
    if 'children' in n: n['children'] = [node(c) for c in n['children']]
    return k
node(root); out['nodes'][0].pop('translation', None)
while len(blob) % 4: blob.append(0)
out['buffers'] = [{'byteLength': len(blob)}]
for k in [k for k, v in out.items() if v == []]: del out[k]
js = json.dumps(out, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(dst, 'wb').write(glb); print(dst, len(glb))

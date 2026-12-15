# q271: the flames of "Fireplace Animated" by tamminen (Sketchfab, CC BY 4.0) for the villa's fireplace: only the flame cards (the
# 'fire' material: the twelve animated cards and the glowing bed) with their animation, nothing else of the model.
# python3 -I tools/fire_extract.py <fireplace_animated.glb> assets-src/fire/flames.glb   (then tools/obf_glb.py to public/models/villa/fire.blx)
import json, struct, sys
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); off = 20 + L
BL = struct.unpack('<I', d[off:off + 4])[0]; BIN = d[off + 8:off + 8 + BL]
FIRE = next(i for i, m in enumerate(j['materials']) if m.get('name') == 'fire')
keep_mesh = {i for i, m in enumerate(j['meshes']) if all(p.get('material') == FIRE for p in m['primitives'])}
# the nodes to keep: every node holding a flame mesh, and every ancestor of one
parent = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
keep = set()
for i, n in enumerate(j['nodes']):
    if n.get('mesh') in keep_mesh:
        k = i
        while k is not None and k not in keep: keep.add(k); k = parent.get(k)
order = sorted(keep); nmap = {o: i for i, o in enumerate(order)}
out = {'asset': {'version': '2.0', 'generator': 'breachline fire_extract', 'extras': j['asset'].get('extras', {})}, 'scene': 0,
       'buffers': [], 'bufferViews': [], 'accessors': [], 'meshes': [], 'materials': [j['materials'][FIRE]], 'nodes': [], 'animations': []}
blob = bytearray(); amap = {}
def acc(i):
    if i in amap: return amap[i]
    a = dict(j['accessors'][i]); bv = j['bufferViews'][a['bufferView']]
    # only the accessor's own bytes (the model's views hold many accessors each)
    comp = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}[a['componentType']] * {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    stride = bv.get('byteStride', comp); start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    raw = b''.join(BIN[start + k * stride:start + k * stride + comp] for k in range(a['count'])); a['byteOffset'] = 0
    while len(blob) % 4: blob.append(0)
    v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw)}
    blob.extend(raw); out['bufferViews'].append(v); a['bufferView'] = len(out['bufferViews']) - 1
    out['accessors'].append(a); amap[i] = len(out['accessors']) - 1; return amap[i]
mmap = {}
for o in order:
    n = dict(j['nodes'][o]); n['children'] = [nmap[c] for c in n.get('children', []) if c in keep]
    if not n['children']: del n['children']
    if 'mesh' in n:
        if n['mesh'] in keep_mesh:
            if n['mesh'] not in mmap:
                m = j['meshes'][n['mesh']]; prims = []
                for p in m['primitives']:
                    q = {'attributes': {k: acc(v) for k, v in p['attributes'].items() if k in ('POSITION', 'NORMAL')}, 'material': 0}
                    if 'indices' in p: q['indices'] = acc(p['indices'])
                    prims.append(q)
                out['meshes'].append({'name': m.get('name', ''), 'primitives': prims}); mmap[n['mesh']] = len(out['meshes']) - 1
            n['mesh'] = mmap[n['mesh']]
        else: del n['mesh']
    out['nodes'].append(n)
out['scenes'] = [{'nodes': [nmap[r] for r in j['scenes'][0]['nodes'] if r in keep]}]
for an in j.get('animations', []):
    ch, sm, smap = [], [], {}
    for c in an['channels']:
        if c['target']['node'] not in keep: continue
        s = c['sampler']
        if s not in smap:
            S = an['samplers'][s]; sm.append({'input': acc(S['input']), 'output': acc(S['output']), 'interpolation': S.get('interpolation', 'LINEAR')}); smap[s] = len(sm) - 1
        ch.append({'sampler': smap[s], 'target': {'node': nmap[c['target']['node']], 'path': c['target']['path']}})
    if ch: out['animations'].append({'name': 'flames', 'channels': ch, 'samplers': sm})
while len(blob) % 4: blob.append(0)
out['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(out, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(dst, 'wb').write(glb)
print(dst, len(glb), 'bytes,', len(out['meshes']), 'meshes,', sum(len(a['channels']) for a in out['animations']), 'channels')

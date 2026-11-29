#!/usr/bin/env python3
"""Split a flat glb (scene of root nodes, one mesh each) into N files of about equal size, by node x position.
usage: glb_split.py in.glb out_prefix N   ->  out_prefix0.glb ... out_prefix{N-1}.glb"""
import json, struct, sys

src, pre, N = sys.argv[1], sys.argv[2], int(sys.argv[3])
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); BIN = b[20 + n + 8:]

def bv_bytes(i):
    v = j['bufferViews'][i]; return BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]

def node_size(nd):
    p = j['meshes'][nd['mesh']]['primitives'][0]
    return sum(j['bufferViews'][j['accessors'][a]['bufferView']]['byteLength'] for a in list(p['attributes'].values()) + [p['indices']])

nodes = sorted(j['nodes'], key=lambda nd: nd.get('translation', [0, 0, 0])[0])
total = sum(node_size(nd) for nd in nodes); groups = [[] for _ in range(N)]; acc = 0
for nd in nodes:
    k = min(N - 1, int(acc / total * N)); groups[k].append(nd); acc += node_size(nd)

for k, grp in enumerate(groups):
    out = bytearray(); views, accs, meshes, mats, texs, imgs, nodes2 = [], [], [], [], [], [], []
    vmap, amap, mmap, tmap, imap = {}, {}, {}, {}, {}
    def put(data, tmpl):
        while len(out) % 4: out.append(0)
        v = {k_: v_ for k_, v_ in tmpl.items() if k_ not in ('byteOffset', 'buffer')}; v['buffer'] = 0; v['byteOffset'] = len(out); out.extend(data); views.append(v); return len(views) - 1
    def A(i):
        if i not in amap:
            a = dict(j['accessors'][i]); bvi = a['bufferView']
            if bvi not in vmap: vmap[bvi] = put(bv_bytes(bvi), j['bufferViews'][bvi])
            a['bufferView'] = vmap[bvi]; accs.append(a); amap[i] = len(accs) - 1
        return amap[i]
    def I(i):
        if i not in imap:
            im = dict(j['images'][i]); im['bufferView'] = put(bv_bytes(im['bufferView']), j['bufferViews'][im['bufferView']]); imgs.append(im); imap[i] = len(imgs) - 1
        return imap[i]
    def T(i):
        if i not in tmap:
            t = dict(j['textures'][i]); t['source'] = I(t['source']); texs.append(t); tmap[i] = len(texs) - 1
        return tmap[i]
    def M(i):
        if i not in mmap:
            m = json.loads(json.dumps(j['materials'][i])); pb = m.get('pbrMetallicRoughness', {})
            if 'baseColorTexture' in pb: pb['baseColorTexture']['index'] = T(pb['baseColorTexture']['index'])
            mats.append(m); mmap[i] = len(mats) - 1
        return mmap[i]
    for nd in grp:
        me = json.loads(json.dumps(j['meshes'][nd['mesh']]))
        for p in me['primitives']:
            p['attributes'] = {kk: A(vv) for kk, vv in p['attributes'].items()}; p['indices'] = A(p['indices']); p['material'] = M(p['material'])
        meshes.append(me); n2 = dict(nd); n2['mesh'] = len(meshes) - 1; nodes2.append(n2)
    while len(out) % 4: out.append(0)
    g = {kk: vv for kk, vv in j.items() if kk in ('asset', 'samplers', 'extensionsUsed', 'extensionsRequired')}
    g.update({'scene': 0, 'scenes': [{'nodes': list(range(len(nodes2)))}], 'nodes': nodes2, 'meshes': meshes, 'materials': mats, 'textures': texs, 'images': imgs, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]})
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    dst = f'{pre}{k}.glb'
    open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out))
    print(dst, round((28 + len(js) + len(out)) / 1e6, 2), 'MB,', len(nodes2), 'nodes')

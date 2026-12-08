# A Mixamo-rigged civilian (Collada, exported "with skin") to a skinned .glb for the game: the mesh, Mixamo's skeleton in its
# bind pose (the T-pose it was rigged in) and Mixamo's skin weights (up to four per vertex). The bundled animation is left out
# (tools/mocap_bake.py bakes clips separately). The texture is taken from the game's existing glb of the same person, so it
# keeps the size and encoding the game already ships.
#   usage: python3 tools/dae_to_glb.py <rigged.dae> <old.glb for the texture> <out.glb>
import sys, json, struct
import xml.etree.ElementTree as ET
import numpy as np

NS = {'c': 'http://www.collada.org/2005/11/COLLADASchema'}
C = '{%s}' % NS['c']


def floats(e):
    return np.array(e.text.split(), dtype=np.float64)


def mat(text):
    return np.array(text.split(), dtype=np.float64).reshape(4, 4)


def old_texture(path):
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    b = d[28 + jl:]
    m = j['materials'][0]
    t = m['pbrMetallicRoughness']['baseColorTexture']['index']
    im = j['images'][j['textures'][t]['source']]
    v = j['bufferViews'][im['bufferView']]
    o = v.get('byteOffset', 0)
    return b[o:o + v['byteLength']], im.get('mimeType', 'image/png'), m


def convert(dae, oldglb, out):
    r = ET.parse(dae).getroot()
    # ---- skeleton: every joint in the scene, parent first
    order, parent, local, name = [], {}, {}, {}
    def walk(n, p):
        if n.get('type') == 'JOINT':
            i = n.get('id')
            order.append(i)
            parent[i] = p
            m = n.find('c:matrix', NS)
            local[i] = mat(m.text) if m is not None else np.eye(4)
            name[i] = n.get('name').replace('mixamorig_', 'mixamorig').replace('mixamorig:', 'mixamorig')
            p = i
        for c in n.findall('c:node', NS):
            walk(c, p)
    for vs in r.findall('.//c:visual_scene', NS):
        for n in vs.findall('c:node', NS):
            walk(n, None)
    sid = {}
    for i in order:
        sid[r.find('.//c:node[@id="%s"]' % i, NS).get('sid') or i] = i
    # ---- skins: the bind pose from each controller's inverse bind matrices
    ibm, skins = {}, {}
    for ctl in r.findall('.//c:controller', NS):
        sk = ctl.find('c:skin', NS)
        srcs = {s.get('id'): s for s in sk.findall('c:source', NS)}
        ji = {i.get('semantic'): i.get('source')[1:] for i in sk.find('c:joints', NS).findall('c:input', NS)}
        jn = srcs[ji['JOINT']].find('c:Name_array', NS).text.split()
        jn = [sid.get(x, x) for x in jn]
        im = floats(srcs[ji['INV_BIND_MATRIX']].find('c:float_array', NS)).reshape(-1, 4, 4)
        bsm = mat(sk.find('c:bind_shape_matrix', NS).text)
        for k, x in enumerate(jn):
            ibm.setdefault(x, im[k] @ bsm)
        vw = sk.find('c:vertex_weights', NS)
        wi = {i.get('semantic'): (i.get('source')[1:], int(i.get('offset'))) for i in vw.findall('c:input', NS)}
        W = floats(srcs[wi['WEIGHT'][0]].find('c:float_array', NS))
        vc = np.array(vw.find('c:vcount', NS).text.split(), dtype=int)
        v = np.array(vw.find('c:v', NS).text.split(), dtype=int)
        skins[sk.get('source')[1:]] = (jn, W, vc, v, wi)
    world = {}
    for i in order:
        if i in ibm:
            world[i] = np.linalg.inv(ibm[i])
        else:
            world[i] = (world[parent[i]] if parent[i] else np.eye(4)) @ local[i]
    bind_local = {i: (np.linalg.inv(world[parent[i]]) @ world[i]) if parent[i] else world[i] for i in order}
    jidx = {i: k for k, i in enumerate(order)}
    # ---- meshes
    blob = bytearray()
    views, accs, meshes = [], [], []
    def add(arr, ctype, typ, target=None, minmax=False):
        arr = np.ascontiguousarray(arr)
        while len(blob) % 4:
            blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes}
        if target:
            v['target'] = target
        blob.extend(arr.tobytes())
        views.append(v)
        a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': typ}
        if minmax:
            a['min'] = arr.min(0).tolist()
            a['max'] = arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1
    for gid, (jn, Wt, vc, v, wi) in skins.items():
        g = r.find('.//c:geometry[@id="%s"]' % gid, NS)
        m = g.find('c:mesh', NS)
        srcs = {s.get('id'): floats(s.find('c:float_array', NS)) for s in m.findall('c:source', NS)}
        vin = m.find('c:vertices', NS).find('c:input[@semantic="POSITION"]', NS).get('source')[1:]
        P = srcs[vin].reshape(-1, 3)
        # per-position skin: the four heaviest, renormalised, as indices into the whole skeleton
        sj = np.zeros((len(P), 4), np.uint16)
        sw = np.zeros((len(P), 4), np.float32)
        st = len(wi)
        at = 0
        for p, n in enumerate(vc):
            pairs = v[at:at + n * st].reshape(n, st)
            at += n * st
            js = [(Wt[q[wi['WEIGHT'][1]]], jidx[jn[q[wi['JOINT'][1]]]]) for q in pairs if q[wi['JOINT'][1]] >= 0]
            js.sort(reverse=True)
            js = js[:4]
            tot = sum(w for w, _ in js) or 1
            for k, (w, j) in enumerate(js):
                sj[p, k] = j
                sw[p, k] = w / tot
        prims = []
        for pl in list(m):
            tag = pl.tag.replace(C, '')
            if tag not in ('triangles', 'polylist'):
                continue
            ins = pl.findall('c:input', NS)
            stride = max(int(i.get('offset')) for i in ins) + 1
            idx = np.array(pl.find('c:p', NS).text.split(), dtype=np.int64).reshape(-1, stride)
            off = {i.get('semantic'): (int(i.get('offset')), i.get('source')[1:]) for i in ins}
            key = np.stack([idx[:, off[k][0]] if k in off else np.zeros(len(idx), np.int64) for k in ('VERTEX', 'NORMAL', 'TEXCOORD')], 1)
            uniq, inv = np.unique(key, axis=0, return_inverse=True)
            inv = inv.reshape(-1)
            pi = uniq[:, 0]
            pos = P[pi].astype(np.float32)
            attrs = {'POSITION': add(pos, 5126, 'VEC3', 34962, True)}
            if 'NORMAL' in off:
                N = srcs[off['NORMAL'][1]].reshape(-1, 3)[uniq[:, 1]]
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
                attrs['NORMAL'] = add(N.astype(np.float32), 5126, 'VEC3', 34962)
            if 'TEXCOORD' in off:
                T = srcs[off['TEXCOORD'][1]].reshape(-1, 2)[uniq[:, 2]].copy()
                T[:, 1] = 1 - T[:, 1]
                attrs['TEXCOORD_0'] = add(T.astype(np.float32), 5126, 'VEC2', 34962)
            attrs['JOINTS_0'] = add(sj[pi], 5123, 'VEC4', 34962)
            attrs['WEIGHTS_0'] = add(sw[pi], 5126, 'VEC4', 34962)
            I = inv.astype(np.uint32 if len(uniq) > 65535 else np.uint16)
            prims.append({'attributes': attrs, 'indices': add(I, 5125 if I.dtype == np.uint32 else 5123, 'SCALAR', 34963), 'material': 0})
        meshes.append({'name': gid.replace('-lib', ''), 'primitives': prims})
    ib = np.stack([np.linalg.inv(world[i]).T for i in order]).astype(np.float32).reshape(-1, 16)
    ibm_acc = add(ib, 5126, 'MAT4')
    tex, mime, oldmat = old_texture(oldglb)
    while len(blob) % 4:
        blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(tex)})
    blob.extend(tex)
    nodes = []
    for i in order:
        n = {'name': name[i], 'matrix': bind_local[i].T.reshape(-1).tolist()}
        kids = [jidx[c] for c in order if parent[c] == i]
        if kids:
            n['children'] = kids
        nodes.append(n)
    root_joints = [jidx[i] for i in order if parent[i] is None]
    mesh_nodes = []
    for k in range(len(meshes)):
        nodes.append({'name': meshes[k]['name'], 'mesh': k, 'skin': 0})
        mesh_nodes.append(len(nodes) - 1)
    nodes.append({'name': 'Armature', 'children': root_joints + mesh_nodes})
    mat_ = {'name': 'm0', 'doubleSided': True, 'alphaMode': oldmat.get('alphaMode', 'OPAQUE'),
            'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': oldmat.get('pbrMetallicRoughness', {}).get('roughnessFactor', 0.75)}}
    j = {'asset': {'version': '2.0', 'generator': 'tools/dae_to_glb.py'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes,
         'meshes': meshes, 'skins': [{'joints': list(range(len(order))), 'inverseBindMatrices': ibm_acc, 'skeleton': root_joints[0]}],
         'materials': [mat_], 'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
         'images': [{'bufferView': len(views) - 1, 'mimeType': mime}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    hips = world[order[0]][:3, 3]
    return len(order), sum(len(m['primitives']) for m in meshes), hips.round(1).tolist()


if __name__ == '__main__':
    print(convert(sys.argv[1], sys.argv[2], sys.argv[3]))

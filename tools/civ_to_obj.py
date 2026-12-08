# Civilian figures (public/models/civ/*.glb) to OBJ + MTL + texture, zipped one per person, for Mixamo's auto-rigger
# (Mixamo takes .obj in a .zip, not .glb). Usage: python3 tools/civ_to_obj.py <out folder>
import json, struct, sys, os, zipfile, io
import numpy as np
SRC = os.path.join(os.path.dirname(__file__), '..', 'public', 'models', 'civ')
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(path):
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    bl = struct.unpack('<I', d[20 + jl:24 + jl])[0]
    return j, d[28 + jl:28 + jl + bl]

def acc(j, b, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    n = NC[a['type']]
    dt = np.dtype(CT[a['componentType']])
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    st = v.get('byteStride', 0) or dt.itemsize * n
    raw = np.frombuffer(b, dtype=np.uint8, count=st * (a['count'] - 1) + dt.itemsize * n, offset=off)
    out = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(st, 1)).copy()
    return out.view(dt).reshape(a['count'], n)

def local(n):
    if 'matrix' in n:
        return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T
    m = np.eye(4)
    t = n.get('translation', [0, 0, 0])
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    s = n.get('scale', [1, 1, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m[:3, :3] = r * np.array(s)
    m[:3, 3] = t
    return m

def convert(name, out):
    j, b = read(os.path.join(SRC, name + '.glb'))
    world = {}
    def walk(i, pm):
        m = pm @ local(j['nodes'][i])
        world[i] = m
        for c in j['nodes'][i].get('children', []):
            walk(c, m)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    obj = ['mtllib %s.mtl' % name]
    mats = {}
    vo = 0
    for ni, n in enumerate(j['nodes']):
        if 'mesh' not in n:
            continue
        m = world[ni]
        nm = np.linalg.inv(m[:3, :3]).T
        for pi, p in enumerate(j['meshes'][n['mesh']]['primitives']):
            at = p['attributes']
            P = acc(j, b, at['POSITION']).astype(np.float64)
            P = (m[:3, :3] @ P.T).T + m[:3, 3]
            N = acc(j, b, at['NORMAL']).astype(np.float64) if 'NORMAL' in at else None
            if N is not None:
                N = (nm @ N.T).T
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
            T = acc(j, b, at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None
            I = acc(j, b, p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))
            mi = p.get('material', 0)
            mats[mi] = True
            obj.append('o %s_%d_%d' % (name, ni, pi))
            obj.append('usemtl m%d' % mi)
            obj += ['v %.6f %.6f %.6f' % tuple(v) for v in P]
            if T is not None:
                obj += ['vt %.6f %.6f' % (u, 1 - v) for u, v in T]
            if N is not None:
                obj += ['vn %.6f %.6f %.6f' % tuple(v) for v in N]
            for f in I.reshape(-1, 3) + vo + 1:
                if T is not None and N is not None:
                    obj.append('f ' + ' '.join('%d/%d/%d' % (k, k, k) for k in f))
                else:
                    obj.append('f ' + ' '.join(str(k) for k in f))
            vo += len(P)
    mtl = []
    files = {}
    for mi in mats:
        mtl += ['newmtl m%d' % mi, 'Kd 1 1 1', 'Ka 0 0 0', 'Ks 0 0 0', 'd 1', 'illum 1']
        bc = j['materials'][mi].get('pbrMetallicRoughness', {}).get('baseColorTexture') if j.get('materials') else None
        if bc is not None:
            im = j['images'][j['textures'][bc['index']]['source']]
            v = j['bufferViews'][im['bufferView']]
            ext = 'png' if im.get('mimeType') == 'image/png' else 'jpg'
            fn = '%s_m%d.%s' % (name, mi, ext)
            files[fn] = b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
            mtl.append('map_Kd ' + fn)
    files[name + '.obj'] = ('\n'.join(obj) + '\n').encode()
    files[name + '.mtl'] = ('\n'.join(mtl) + '\n').encode()
    zp = os.path.join(out, name + '.zip')
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        for fn, data in files.items():
            z.writestr(fn, data)
    P = np.array([[float(x) for x in l.split()[1:]] for l in obj if l.startswith('v ')])
    return zp, P.min(0).round(2).tolist(), P.max(0).round(2).tolist(), len(P)

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    names = ['male_civ_v1', 'female_civ_v1', 'male_civ_v2', 'female_civ_v4', 'male_civ_v5', 'male_pol_v1', 'female_pol_v2']
    for nme in names:
        print(convert(nme, out))

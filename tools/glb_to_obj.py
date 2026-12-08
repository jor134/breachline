# Skinned people in a downloaded .glb to OBJ + MTL + textures, zipped one per person, for Mixamo's auto-rigger (it takes .obj in a
# .zip, not .glb). Each skin in the file is one person; the mesh is written in its bind pose (the pose it was rigged in, not the
# animation's), in the file's own units, y up. Meshes with no skin (a floor, a caption) are left out.
# Options after the names: up=zup|zdown (the file stands on z; the person is turned to stand on y), apose (re-pose the arms out
# and down at 45 degrees and the legs straight, by the file's own skeleton and weights: Mixamo's rigger wants the arms clear of
# the body, and people posed with arms raised or at their sides rig badly). The output is centred, feet on y = 0, and a figure
# under half a metre tall is scaled to 1.75 m.
#   usage: python3 tools/glb_to_obj.py in.glb out_folder name[,name2,...] [up=zup|zdown] [apose]   ('-' skips a skin)
import sys, os, json, struct, zipfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from civ_to_obj import acc, local


def read(path):
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    bl = struct.unpack('<I', d[20 + jl:24 + jl])[0]
    return j, d[28 + jl:28 + jl + bl]


def rotq(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if c < -0.9999:
        ax = np.cross(a, [1, 0, 0]) if abs(a[0]) < 0.9 else np.cross(a, [0, 1, 0])
        ax /= np.linalg.norm(ax)
        return 2 * np.outer(ax, ax) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


# Arms out and down at 45 degrees, forearms and hands in line, legs straight down (joint names: Character Creator or Mixamo)
CHAINS = [('Upperarm', 'Forearm', 'arm'), ('Forearm', 'Hand', 'arm'), ('Hand', 'Mid1', 'arm'), ('Thigh', 'Calf', 'leg'), ('Calf', 'Foot', 'leg'),
          ('Arm', 'ForeArm', 'arm'), ('ForeArm', 'Hand', 'arm'), ('UpLeg', 'Leg', 'leg'), ('Leg', 'Foot', 'leg')]


def repose(jnames, jpos, jpar, order):
    # jpos: bind positions in the output frame; returns a 3x4 transform per joint (bind -> new pose)
    G = {}
    def find(side, key):
        for i, nm in enumerate(jnames):
            base = nm.split('_')
            if any(t == side + '_' + key or t == key for t in ['_'.join(base[k:k + 2]) for k in range(len(base))] + base) and ('_' + side + '_' in '_' + nm + '_' or ('Left' if side == 'L' else 'Right') + key in nm):
                return i
        return None
    want = {}
    for side in 'LR':
        sx = None
        for a, b, kind in CHAINS:
            ia, ib = find(side, a), find(side, b)
            if ia is None or ib is None:
                continue
            if sx is None:
                sx = np.sign(jpos[ia][0] - np.mean([p[0] for p in jpos])) or (1 if side == 'L' else -1)
            want[ia] = (ib, np.array([sx * 0.7071, -0.7071, 0.0]) if kind == 'arm' else np.array([sx * 0.04, -1.0, 0.0]))
    for j in order:
        p = jpar.get(j)
        M = G[p].copy() if p is not None else np.eye(4)
        if j in want:
            c, t = want[j]
            pj = M[:3, :3] @ jpos[j] + M[:3, 3]
            pc = M[:3, :3] @ jpos[c] + M[:3, 3]
            R = np.eye(4)
            R[:3, :3] = rotq(pc - pj, t)
            T1, T2 = np.eye(4), np.eye(4)
            T1[:3, 3] = pj
            T2[:3, 3] = -pj
            M = T1 @ R @ T2 @ M
        G[j] = M
    return G


def convert(path, out, names, up=None, apose=False):
    j, b = read(path)
    parent, world = {}, {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []):
            parent[c] = i
    def W(i):
        if i not in world:
            world[i] = (W(parent[i]) if i in parent else np.eye(4)) @ local(j['nodes'][i])
        return world[i]
    made = []
    for si, sk in enumerate(j.get('skins', [])):
        if si >= len(names) or names[si] == '-':
            continue
        name = names[si]
        joints = set(sk['joints'])
        top = [x for x in sk['joints'] if parent.get(x) not in joints]
        M = W(parent[top[0]]) if top[0] in parent else np.eye(4)
        obj, mtl, files, vo, mats = ['mtllib %s.mtl' % name], [], {}, 0, {}
        Rn = np.eye(3) if up is None else np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]) if up == 'zdown' else np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
        IB = acc(j, b, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
        jl = sk['joints']
        jpos = [Rn @ ((M @ np.linalg.inv(IB[k]))[:3, 3]) for k in range(len(jl))]
        jpar = {k: jl.index(parent[x]) for k, x in enumerate(jl) if parent.get(x) in joints}
        G = repose([j['nodes'][x].get('name', '') for x in jl], jpos, jpar, range(len(jl))) if apose else None
        prims = []
        for ni, n in enumerate(j['nodes']):
            if n.get('skin') != si or 'mesh' not in n:
                continue
            for pi, p in enumerate(j['meshes'][n['mesh']]['primitives']):
                at = p['attributes']
                P = acc(j, b, at['POSITION']).astype(np.float64)
                P = ((M[:3, :3] @ P.T).T + M[:3, 3]) @ Rn.T
                N = acc(j, b, at['NORMAL']).astype(np.float64) if 'NORMAL' in at else None
                if N is not None:
                    N = (np.linalg.inv(M[:3, :3]).T @ N.T).T @ Rn.T
                if G is not None:
                    Jn = acc(j, b, at['JOINTS_0']).astype(int)
                    Wt = acc(j, b, at['WEIGHTS_0'])
                    Ph = np.c_[P, np.ones(len(P))]
                    P2 = np.zeros_like(P)
                    N2 = np.zeros_like(N) if N is not None else None
                    for k in range(4):
                        Gk = np.stack([G[q] for q in Jn[:, k]])
                        P2 += Wt[:, k:k + 1] * np.einsum('nij,nj->ni', Gk, Ph)[:, :3]
                        if N is not None:
                            N2 += Wt[:, k:k + 1] * np.einsum('nij,nj->ni', Gk[:, :3, :3], N)
                    P, N = P2, N2
                if N is not None:
                    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
                T = acc(j, b, at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else None
                I = acc(j, b, p['indices']).reshape(-1) if 'indices' in p else np.arange(len(P))
                mi = p.get('material', 0)
                mats[mi] = True
                obj.append('o %s_%d_%d' % (name, ni, pi))
                obj.append('usemtl m%d' % mi)
                obj += ['v %.5f %.5f %.5f' % tuple(v) for v in P]
                if T is not None:
                    obj += ['vt %.5f %.5f' % (u, 1 - v) for u, v in T]
                if N is not None:
                    obj += ['vn %.4f %.4f %.4f' % tuple(v) for v in N]
                for f in I.reshape(-1, 3) + vo + 1:
                    if T is not None and N is not None:
                        obj.append('f ' + ' '.join('%d/%d/%d' % (k, k, k) for k in f))
                    elif T is not None:
                        obj.append('f ' + ' '.join('%d/%d' % (k, k) for k in f))
                    else:
                        obj.append('f ' + ' '.join(str(k) for k in f))
                vo += len(P)
        for mi in mats:
            m = j['materials'][mi] if j.get('materials') else {}
            pbr = m.get('pbrMetallicRoughness', {})
            bc = pbr.get('baseColorTexture') or (m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {}).get('diffuseTexture'))
            col = pbr.get('baseColorFactor', [1, 1, 1, 1])
            mtl += ['newmtl m%d' % mi, 'Kd %.3f %.3f %.3f' % tuple(col[:3]), 'Ka 0 0 0', 'Ks 0 0 0', 'd 1', 'illum 1']
            if bc is not None:
                im = j['images'][j['textures'][bc['index']]['source']]
                v = j['bufferViews'][im['bufferView']]
                ext = 'png' if im.get('mimeType') == 'image/png' else 'jpg'
                fn = '%s_m%d.%s' % (name, mi, ext)
                files[fn] = b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
                mtl.append('map_Kd ' + fn)
        # centred, feet on the floor, a tiny figure scaled to 1.75 m
        vi = [k for k, l in enumerate(obj) if l.startswith('v ')]
        V = np.array([[float(x) for x in obj[k].split()[1:]] for k in vi])
        h = np.ptp(V[:, 1])
        V *= 1.75 / h if h < 0.5 else 1.0
        V[:, 0] -= (V[:, 0].min() + V[:, 0].max()) / 2
        V[:, 2] -= (V[:, 2].min() + V[:, 2].max()) / 2
        V[:, 1] -= V[:, 1].min()
        for k, i in enumerate(vi):
            obj[i] = 'v %.5f %.5f %.5f' % tuple(V[k])
        files[name + '.obj'] = ('\n'.join(obj) + '\n').encode()
        files[name + '.mtl'] = ('\n'.join(mtl) + '\n').encode()
        zp = os.path.join(out, name + '.zip')
        with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
            for fn, data in files.items():
                z.writestr(fn, data)
        V = np.array([[float(x) for x in l.split()[1:]] for l in obj if l.startswith('v ')])
        made.append((name, V.min(0).round(2).tolist(), V.max(0).round(2).tolist(), len(V), round(os.path.getsize(zp) / 1e6, 1)))
    return made


if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    opt = sys.argv[4:]
    up = next((o.split('=')[1] for o in opt if o.startswith('up=')), None)
    for m in convert(sys.argv[1], sys.argv[2], sys.argv[3].split(','), up, 'apose' in opt):
        print(m)

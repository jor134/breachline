# Mixamo characters in binary FBX (downloaded "with skin") without any 3D package (tools/fbx_read.py does the parsing):
#  - the character as a skinned .glb for the game: every skinned mesh in its bind pose, the skeleton in its bind pose (bone names
#    as "mixamorig<Name>", whatever prefix Mixamo gave them), up to four weights per vertex, the colour texture of each material
#    shrunk to <= tex px (other maps are left out);
#  - its animation, as each bone's global matrix per frame (frames()), for tools/dance_bake.py.
#   usage: python3 tools/fbx_char.py in.fbx out.glb [tex_px=1024]
import sys, os, io, json, struct, math
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fbx_read as F

TICKS = 46186158000.0


def nm(s):
    return s.split('\x00')[0]


def bone_name(s):
    s = nm(s)
    return 'mixamorig' + s.split(':')[-1] if ':' in s else s


def m16(a):
    return np.array(a, dtype=np.float64).reshape(4, 4).T


def euler(deg):
    x, y, z = [math.radians(v) for v in deg]
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def local_matrix(T, R, S, pre, post):
    M = np.eye(4)
    rot = euler(pre) @ euler(R) @ np.linalg.inv(euler(post))
    M[:3, :3] = rot * np.array(S)
    M[:3, 3] = T
    return M


class Char:
    def __init__(self, path):
        r = F.read(path)
        O = r.find('Objects')
        self.obj = {o.props[0]: o for o in O.kids if o.props}
        self.par, self.kids, self.pp = {}, {}, {}
        for c in r.find('Connections').kids:
            k, a, b = c.props[0], c.props[1], c.props[2]
            if k == 'OO':
                self.par.setdefault(a, []).append(b)
                self.kids.setdefault(b, []).append(a)
            elif k == 'OP':
                self.pp.setdefault(b, []).append((a, c.props[3]))
                self.kids.setdefault(b, []).append(a)
        models = {i: o for i, o in self.obj.items() if o.name == 'Model'}
        self.bones = {i: o for i, o in models.items() if o.props[2] in ('LimbNode', 'Root', 'Null') and bone_name(o.props[1]).startswith('mixamorig')}
        self.bpar = {}
        for i in self.bones:
            p = [x for x in self.par.get(i, []) if x in self.bones]
            self.bpar[i] = p[0] if p else None
        self.order = []
        def walk(i):
            self.order.append(i)
            for k in self.kids.get(i, []):
                if k in self.bones and self.bpar.get(k) == i:
                    walk(k)
        for i in self.bones:
            if self.bpar[i] is None:
                walk(i)
        self.name = {i: bone_name(self.bones[i].props[1]) for i in self.bones}
        P = {i: F.p70(o) for i, o in self.bones.items()}
        self.rest = {}
        for i, p in P.items():
            self.rest[i] = (p.get('Lcl Translation', [0, 0, 0]), p.get('Lcl Rotation', [0, 0, 0]), p.get('Lcl Scaling', [1, 1, 1]), p.get('PreRotation', [0, 0, 0]), p.get('PostRotation', [0, 0, 0]))
        # skins: bind globals from the clusters
        self.bind = {}
        self.meshes = []
        for gi, g in self.obj.items():
            if g.name != 'Geometry' or not g.find('Vertices'):
                continue
            skin = [x for x in self.kids.get(gi, []) if self.obj.get(x) is not None and self.obj[x].name == 'Deformer' and self.obj[x].props[2] == 'Skin']
            if not skin:
                continue
            clusters = [self.obj[x] for x in self.kids.get(skin[0], []) if self.obj[x].props[2] == 'Cluster']
            V = g.find('Vertices').props[0].reshape(-1, 3)
            wl = [[] for _ in range(len(V))]
            xf = None
            for c in clusters:
                cid = c.props[0]
                bone = [x for x in self.kids.get(cid, []) if x in self.bones]
                if not bone:
                    continue
                b = bone[0]
                TL = m16(c.find('TransformLink').props[0])
                self.bind.setdefault(b, TL)
                xf = TL @ m16(c.find('Transform').props[0])   # Transform is the mesh relative to the bone: the mesh's own place at bind is TransformLink @ Transform
                if c.find('Indexes') is None:
                    continue
                for vi, w in zip(c.find('Indexes').props[0], c.find('Weights').props[0]):
                    wl[vi].append((w, b))
            model = [x for x in self.par.get(gi, []) if x in models]
            mats = [x for x in self.kids.get(model[0], []) if self.obj.get(x) is not None and self.obj[x].name == 'Material'] if model else []
            self.meshes.append({'geo': g, 'V': V, 'w': wl, 'xf': xf if xf is not None else np.eye(4), 'mats': mats, 'name': nm(self.obj[model[0]].props[1]) if model else 'mesh'})
        # bones without a cluster: from their parent's bind global and their own rest
        for i in self.order:
            if i not in self.bind:
                p = self.bpar[i]
                self.bind[i] = (self.bind[p] if p in self.bind else np.eye(4)) @ local_matrix(*self.rest[i])

    def texture(self, mat, px):
        for x, prop in self.pp.get(mat, []):
            if prop != 'DiffuseColor' or self.obj.get(x) is None or self.obj[x].name != 'Texture':
                continue
            for v in self.kids.get(x, []):
                vo = self.obj.get(v)
                if vo is not None and vo.name == 'Video' and vo.find('Content') is not None and vo.find('Content').props and len(vo.find('Content').props[0]) > 0:
                    im = Image.open(io.BytesIO(vo.find('Content').props[0]))
                    alpha = im.mode in ('RGBA', 'LA') and np.asarray(im.convert('RGBA'))[:, :, 3].min() < 250
                    im = im.convert('RGBA' if alpha else 'RGB')
                    if max(im.size) > px:
                        im.thumbnail((px, px), Image.LANCZOS)
                    b = io.BytesIO()
                    if alpha:
                        im.save(b, 'PNG', optimize=True)
                        return b.getvalue(), 'image/png', True
                    im.save(b, 'JPEG', quality=85)
                    return b.getvalue(), 'image/jpeg', False
        return None, None, False

    def frames(self, fps=30):
        # the animation stack's curves: each bone's local T, R per frame (the rest where a channel has no curve)
        chan = {}
        for cn_id, cn in self.obj.items():
            if cn.name != 'AnimationCurveNode':
                continue
            tgt = [(x, p) for (x, p) in [(b, prop) for b, lst in self.pp.items() for (a, prop) in lst if a == cn_id]]
            if not tgt:
                continue
            b, prop = tgt[0]
            if b not in self.bones or prop not in ('Lcl Translation', 'Lcl Rotation', 'Lcl Scaling'):
                continue
            curves = {}
            for cv, cp in self.pp.get(cn_id, []):
                c = self.obj[cv]
                curves[cp] = (c.find('KeyTime').props[0] / TICKS, c.find('KeyValueFloat').props[0].astype(np.float64))
            chan[(b, prop)] = curves
        dur = max([c[0][-1] for cs in chan.values() for c in cs.values() if len(c[0])] or [0])
        n = max(1, int(round(dur * fps)) + 1)
        out = []
        for f in range(n):
            t = f / fps
            G = {}
            for i in self.order:
                T, R, S, pre, post = self.rest[i]
                vals = []
                for prop, base in (('Lcl Translation', T), ('Lcl Rotation', R), ('Lcl Scaling', S)):
                    cs = chan.get((i, prop))
                    if not cs:
                        vals.append(base)
                        continue
                    v = list(base)
                    for k, ax in enumerate('XYZ'):
                        c = cs.get('d|' + ax)
                        if c is not None and len(c[0]):
                            v[k] = float(np.interp(t, c[0], c[1]))
                    vals.append(v)
                L = local_matrix(vals[0], vals[1], vals[2], pre, post)
                p = self.bpar[i]
                G[self.name[i]] = (G[self.name[p]] @ L) if p is not None else L
            out.append(G)
        return out, dur

    def bind_globals(self):
        return {self.name[i]: self.bind[i] for i in self.order}

    def write_glb(self, out, px=1024):
        order = self.order
        jidx = {b: k for k, b in enumerate(order)}
        blob = bytearray()
        views, accs, meshes, mats, imgs, texs = [], [], [], [], [], []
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
        matmap = {}
        def material(mid):
            if mid in matmap:
                return matmap[mid]
            data, mime, alpha = self.texture(mid, px)
            m = {'name': nm(self.obj[mid].props[1]), 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': 0.8}}
            if data:
                while len(blob) % 4:
                    blob.append(0)
                views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
                blob.extend(data)
                imgs.append({'bufferView': len(views) - 1, 'mimeType': mime})
                texs.append({'source': len(imgs) - 1, 'sampler': 0})
                m['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(texs) - 1}
                if alpha:
                    m['alphaMode'] = 'MASK'
                    m['alphaCutoff'] = 0.5
            else:
                dc = F.p70(self.obj[mid]).get('DiffuseColor', [0.7, 0.7, 0.7])
                m['pbrMetallicRoughness']['baseColorFactor'] = [float(dc[0]), float(dc[1]), float(dc[2]), 1.0]
            mats.append(m)
            matmap[mid] = len(mats) - 1
            return matmap[mid]
        for me in self.meshes:
            g = me['geo']
            pvi = g.find('PolygonVertexIndex').props[0].astype(np.int64)
            # polygons -> triangles (fans), per polygon-vertex corners
            ends = np.nonzero(pvi < 0)[0]
            vidx = np.where(pvi < 0, ~pvi, pvi)
            starts = np.r_[0, ends[:-1] + 1]
            tri = []
            for s0, e0 in zip(starts, ends):
                for k in range(s0 + 1, e0):
                    tri.append((s0, k, k + 1))
            tri = np.array(tri, dtype=np.int64)
            def layer(name, key, idxkey):
                e = g.find(name)
                if e is None:
                    return None
                data = e.find(key).props[0].astype(np.float64)
                mp = e.find('MappingInformationType').props[0]
                ref = e.find('ReferenceInformationType').props[0]
                n = 2 if name == 'LayerElementUV' else 3
                data = data.reshape(-1, n)
                if ref == 'IndexToDirect':
                    data = data[e.find(idxkey).props[0]]
                if mp == 'ByPolygonVertex':
                    return data
                if mp in ('ByVertice', 'ByVertex'):
                    return data[vidx]
                return None
            N = layer('LayerElementNormal', 'Normals', 'NormalsIndex')
            UV = layer('LayerElementUV', 'UV', 'UVIndex')
            pmat = np.zeros(len(starts), dtype=np.int64)
            lm = g.find('LayerElementMaterial')
            if lm is not None and lm.find('MappingInformationType').props[0] == 'ByPolygon':
                pmat = lm.find('Materials').props[0].astype(np.int64)
            poly_of_corner = np.repeat(np.arange(len(starts)), ends - starts + 1)
            xf = me['xf']
            Pw = (xf[:3, :3] @ me['V'].T).T + xf[:3, 3]
            Nw = (np.linalg.inv(xf[:3, :3]).T @ N.T).T if N is not None else None
            sj = np.zeros((len(me['V']), 4), np.uint16)
            sw = np.zeros((len(me['V']), 4), np.float32)
            for vi, lst in enumerate(me['w']):
                lst = sorted(lst, reverse=True)[:4]
                tot = sum(w for w, _ in lst) or 1
                for k, (w, b) in enumerate(lst):
                    sj[vi, k] = jidx[b]
                    sw[vi, k] = w / tot
            prims = []
            for ml in sorted(set(pmat[poly_of_corner[tri[:, 0]]].tolist())):
                T = tri[pmat[poly_of_corner[tri[:, 0]]] == ml]
                corners = T.reshape(-1)
                key = np.stack([vidx[corners], np.round((UV[corners] if UV is not None else np.zeros((len(corners), 2))) * 65536).astype(np.int64),
                                ], axis=1) if False else None
                # unique corners by (vertex, uv, normal)
                kv = np.c_[vidx[corners], np.round(UV[corners] * 1e5).astype(np.int64) if UV is not None else np.zeros((len(corners), 2), np.int64),
                           np.round(Nw[corners] * 1e3).astype(np.int64) if Nw is not None else np.zeros((len(corners), 3), np.int64)]
                uniq, first, inv = np.unique(kv, axis=0, return_index=True, return_inverse=True)
                c0 = corners[first]
                vi = vidx[c0]
                attrs = {'POSITION': add(Pw[vi].astype(np.float32), 5126, 'VEC3', 34962, True)}
                if Nw is not None:
                    nn = Nw[c0] / np.maximum(np.linalg.norm(Nw[c0], axis=1, keepdims=True), 1e-9)
                    attrs['NORMAL'] = add(nn.astype(np.float32), 5126, 'VEC3', 34962)
                if UV is not None:
                    uv = UV[c0].copy()
                    uv[:, 1] = 1 - uv[:, 1]
                    attrs['TEXCOORD_0'] = add(uv.astype(np.float32), 5126, 'VEC2', 34962)
                attrs['JOINTS_0'] = add(sj[vi], 5123, 'VEC4', 34962)
                attrs['WEIGHTS_0'] = add(sw[vi], 5126, 'VEC4', 34962)
                I = inv.reshape(-1).astype(np.uint32 if len(uniq) > 65535 else np.uint16)
                prim = {'attributes': attrs, 'indices': add(I, 5125 if I.dtype == np.uint32 else 5123, 'SCALAR', 34963)}
                if me['mats']:
                    prim['material'] = material(me['mats'][min(ml, len(me['mats']) - 1)])
                prims.append(prim)
            meshes.append({'name': me['name'], 'primitives': prims})
        W = {i: self.bind[i] for i in order}
        ib = np.stack([np.linalg.inv(W[i]).T for i in order]).astype(np.float32).reshape(-1, 16)
        ibm_acc = add(ib, 5126, 'MAT4')
        nodes = []
        for i in order:
            p = self.bpar[i]
            L = (np.linalg.inv(W[p]) @ W[i]) if p is not None else W[i]
            n = {'name': self.name[i], 'matrix': L.T.reshape(-1).tolist()}
            kids = [jidx[c] for c in order if self.bpar[c] == i]
            if kids:
                n['children'] = kids
            nodes.append(n)
        roots = [jidx[i] for i in order if self.bpar[i] is None]
        mesh_nodes = []
        for k in range(len(meshes)):
            nodes.append({'name': meshes[k]['name'], 'mesh': k, 'skin': 0})
            mesh_nodes.append(len(nodes) - 1)
        nodes.append({'name': 'Armature', 'children': roots + mesh_nodes})
        j = {'asset': {'version': '2.0', 'generator': 'tools/fbx_char.py'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes,
             'skins': [{'joints': list(range(len(order))), 'inverseBindMatrices': ibm_acc, 'skeleton': roots[0]}], 'materials': mats,
             'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
        if imgs:
            j['images'] = imgs
            j['textures'] = texs
            j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987}]
        while len(blob) % 4:
            blob.append(0)
        j['buffers'][0]['byteLength'] = len(blob)
        js = json.dumps(j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(out, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
        tris = sum(accs[p['indices']]['count'] for m in meshes for p in m['primitives']) // 3
        return len(order), len(meshes), tris, len(imgs), os.path.getsize(out)


if __name__ == '__main__':
    c = Char(sys.argv[1])
    print(c.write_glb(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1024))

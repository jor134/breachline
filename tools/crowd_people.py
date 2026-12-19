# A person for the club and winery crowds (js/maps/club-crowd.js): a rigged .glb (tools/dae_to_glb.py, tools/fbx_char.py) cut down
# for a hundred copies on the headset: every skinned primitive simplified (tools/qem.c in "keep" mode, so each point left keeps
# its own texture coordinates and skin weights) to a near and a far version, all materials' colour maps packed into one atlas so
# each version is a single draw, the skeleton and its bind pose kept as they were. Written as an obfuscated .blx (tools/obf_glb.py).
#   usage: python3 tools/crowd_people.py in.glb out.blx [near_tris=7000] [far_tris=2200] [atlas_px=512]
#   (q303) built with near 5500, far 1200; the samba dancer from her Mixamo FBX (tools/fbx_char.py), the rest from public/models/civ
#   (q306) the DJ (only one of her, drawn close): python3 tools/crowd_people.py dj.glb dj.blx 30000 1200 1024, from her FBX
#   (build the simplifier first: gcc -O2 -o /tmp/qem tools/qem.c -lm)
import sys, os, io, json, struct, subprocess, tempfile, math
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from civ_to_obj import acc
from obf_glb import pack
QEM = os.environ.get('QEM', '/tmp/qem')
# a mesh with more open edges than this per triangle is cards (q303)
CARDS = float(os.environ.get('CARDS', '0.15'))


def simplify(P, I, target, cards=False, locked=True):
    if target >= len(I):
        return I, np.arange(len(P))
    with tempfile.TemporaryDirectory() as t:
        fi, fo = os.path.join(t, 'i.bin'), os.path.join(t, 'o.bin')
        # (q303) locked, as tools/lod_glb.py and rig_glb.py do: seam points (one point split in two for two texture islands) and,
        # on meshes of loose pieces (cards), the points on an open edge. Unlocked, the seams opened into holes, the shirt sank
        # behind the jacket and curly hair broke into shards
        key = np.round(P * 1e5).astype(np.int64); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
        lock = (cnt[inv.reshape(-1)] > 1).astype(np.uint8)
        wi = inv.reshape(-1)[I]; e = np.sort(np.concatenate([wi[:, [0, 1]], wi[:, [1, 2]], wi[:, [2, 0]]]), axis=1)
        ue, ec = np.unique(e, axis=0, return_counts=True); op = np.zeros(cnt.shape[0], bool); op[ue[ec == 1].ravel()] = True
        # open edges only on card meshes: on the clothes (hems, collars) it kept far too many triangles
        if cards: lock |= op[inv.reshape(-1)].astype(np.uint8)
        if not locked: lock[:] = 0
        with open(fi, 'wb') as f:
            f.write(struct.pack('<ii', len(P), len(I)))
            f.write(P.astype(np.float64).tobytes())
            f.write(I.astype(np.int32).tobytes())
            f.write(lock.tobytes())
        subprocess.run([QEM, fi, fo, str(target), 'keep', 'lock'], check=True, stderr=subprocess.DEVNULL)
        o = open(fo, 'rb').read()
        mv, mt = struct.unpack('<ii', o[:8])
        q = 8 + mv * 24
        NI = np.frombuffer(o, np.int32, mt * 3, q).reshape(mt, 3)
        q += mt * 12
        orig = np.frombuffer(o, np.int32, mv, q)
        return NI, orig


def main(src, dst, near=7000, far=2200, px=512):
    d = open(src, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    b = d[28 + jl:]
    skin = j['skins'][0]
    # every skinned primitive, its texture
    prims = []
    for n in j['nodes']:
        if 'mesh' not in n or 'skin' not in n:
            continue
        for p in j['meshes'][n['mesh']]['primitives']:
            at = p['attributes']
            P = acc(j, b, at['POSITION']).astype(np.float64)
            I = acc(j, b, p['indices']).reshape(-1, 3).astype(np.int64)
            N = acc(j, b, at['NORMAL']).astype(np.float32) if 'NORMAL' in at else np.zeros_like(P, np.float32)
            T = acc(j, b, at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else np.zeros((len(P), 2))
            J = acc(j, b, at['JOINTS_0']).astype(np.uint16)
            W = acc(j, b, at['WEIGHTS_0']).astype(np.float32)
            m = j['materials'][p.get('material', 0)] if j.get('materials') else {}
            pbr = m.get('pbrMetallicRoughness', {})
            img, tk = None, None
            if 'baseColorTexture' in pbr:
                tk = ('tex', pbr['baseColorTexture']['index'], m.get('alphaMode'))
                im = j['images'][j['textures'][pbr['baseColorTexture']['index']]['source']]
                v = j['bufferViews'][im['bufferView']]
                img = Image.open(io.BytesIO(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGBA')
            col = pbr.get('baseColorFactor', [1, 1, 1, 1])
            mask = m.get('alphaMode') in ('MASK', 'BLEND')
            if img is not None and not mask:
                img.putalpha(255)
            # cards: a mesh made of many small loose pieces (curly hair, beards, lashes), told by how many of its edges are open
            key = np.round(P * 1e5).astype(np.int64); _, wv = np.unique(key, axis=0, return_inverse=True); wi = wv.reshape(-1)[I]
            e = np.sort(np.concatenate([wi[:, [0, 1]], wi[:, [1, 2]], wi[:, [2, 0]]]), axis=1); _, ec = np.unique(e, axis=0, return_counts=True)
            fr = float((ec == 1).sum()) / max(1, len(I)); cards = fr > CARDS
            print('  open edges per triangle', len(I), round(fr, 2), 'cards' if cards else '', file=sys.stderr)
            prims.append(dict(P=P, I=I, N=N, T=T, J=J, W=W, img=img, col=col, tk=tk, cards=cards))
    # hidden layers out first (tools/cull_hidden.c): body under clothes, scalp under solid hair, the mouth's inside. Pieces are
    # connected shells (points at the same place count as joined); a covering triangle counts if its texture is opaque there.
    allP = np.concatenate([p['P'] for p in prims])
    h = float(np.ptp(allP[:, 1])); unit = h / 1.75
    tris, comps, occl, base = [], [], [], 0
    for p in prims:
        key = np.round(p['P'] / (unit * 1e-4)).astype(np.int64)
        _, wid = np.unique(key, axis=0, return_inverse=True)
        wid = wid.reshape(-1)
        par = np.arange(wid.max() + 1)
        def find(x):
            while par[x] != x:
                par[x] = par[par[x]]
                x = par[x]
            return x
        for a_, b_, c_ in wid[p['I']]:
            ra, rb, rc = find(a_), find(b_), find(c_)
            par[rb] = ra
            par[find(rc)] = ra
        comp = np.array([find(x) for x in wid[p['I'][:, 0]]]) + base
        base += len(par)
        tris.append(p['P'][p['I']].reshape(-1, 9))
        comps.append(comp)
        if p['img'] is not None:
            A = np.asarray(p['img'])[:, :, 3]
            # (q306) opaque at its centre and at all three corners: a triangle half over a see-through cut-out (the DJ's bare
            # shoulders) used to count as covering and took the skin under it away
            ok = np.ones(len(p['I']), bool)
            for uv in [p['T'][p['I']].mean(1)] + [p['T'][p['I'][:, k]] for k in range(3)]:
                uv = np.mod(uv, 1.0)
                ix = np.clip((uv[:, 0] * A.shape[1]).astype(int), 0, A.shape[1] - 1)
                iy = np.clip((uv[:, 1] * A.shape[0]).astype(int), 0, A.shape[0] - 1)
                ok &= A[iy, ix] >= 200
            # (q306) hair made of loose pieces (cards) has gaps: it never counts as covering, so the scalp under it stays
            occl.append(ok & (not p.get('cards')))
        else:
            occl.append(np.ones(len(p['I']), bool))
    T9 = np.concatenate(tris).astype(np.float32)
    with tempfile.TemporaryDirectory() as t:
        fi, fo = os.path.join(t, 'c.bin'), os.path.join(t, 'h.bin')
        with open(fi, 'wb') as f:
            f.write(struct.pack('<i', len(T9)))
            f.write(T9.tobytes())
            f.write(np.concatenate(comps).astype(np.int32).tobytes())
            f.write(np.concatenate(occl).astype(np.uint8).tobytes())
            f.write(struct.pack('<f', float(os.environ.get('CULL_GAP', '0.025')) * unit))
        subprocess.run([os.environ.get('CULL', '/tmp/cull'), fi, fo], check=True, stderr=subprocess.DEVNULL)
        hidden = np.frombuffer(open(fo, 'rb').read(), np.uint8).astype(bool)
    at = 0
    for p in prims:
        n = len(p['I'])
        p['I'] = p['I'][~hidden[at:at + n]]
        at += n
    prims = [p for p in prims if len(p['I'])]
    culled = int(hidden.sum())
    # atlas: one cell per textured material (the same picture shares a cell), a cell of flat colour for the rest
    cells, key = [], {}
    for p in prims:
        k = p['tk'] if p['img'] is not None else tuple(round(c, 3) for c in p['col'])
        if k not in key:
            key[k] = len(cells)
            cells.append(p['img'] if p['img'] is not None else Image.new('RGBA', (8, 8), tuple(int(255 * c) for c in p['col'][:3]) + (255,)))
        p['cell'] = key[k]
    g = math.ceil(math.sqrt(len(cells)))
    cpx = px // g
    atlas = Image.new('RGBA', (px, px), (0, 0, 0, 255))
    from PIL import ImageDraw, ImageFilter
    for i, c in enumerate(cells):
        c = c.resize((cpx, cpx), Image.LANCZOS)
        # texels no triangle uses (the padding round the islands) made opaque, so filtering at a distance never thins clothes into holes
        cov = Image.new('L', (cpx, cpx), 0)
        dr = ImageDraw.Draw(cov)
        for p in prims:
            if p['cell'] != i:
                continue
            for tri in np.mod(p['T'][p['I']], 1.0) * cpx:
                dr.polygon([tuple(v) for v in tri], fill=255)
        cov = np.asarray(cov.filter(ImageFilter.MaxFilter(3))) > 0
        a_ = np.asarray(c).astype(np.float32)
        # the padding filled with the colours of the islands next to it (spread outwards a little at a time) and made opaque
        rgb, m = a_[:, :, :3].copy(), cov.astype(np.float32)
        for r in (1, 2, 4, 8, 16, 32):
            if m.min() > 0:
                break
            S = np.zeros_like(rgb)
            W_ = np.zeros_like(m)
            for dx in (-r, 0, r):
                for dy in (-r, 0, r):
                    S += np.roll(np.roll(rgb * m[:, :, None], dy, 0), dx, 1)
                    W_ += np.roll(np.roll(m, dy, 0), dx, 1)
            fill = (W_ > 0) & (m == 0)
            rgb[fill] = S[fill] / W_[fill][:, None]
            m = np.where(fill, 1.0, m)
        a_[:, :, :3] = np.where(cov[:, :, None], a_[:, :, :3], rgb)
        a_[~cov, 3] = 255
        a_ = np.clip(a_, 0, 255).astype(np.uint8)
        atlas.paste(Image.fromarray(a_), ((i % g) * cpx, (i // g) * cpx))
    alpha = np.asarray(atlas)[:, :, 3].min() < 250
    # two versions: each primitive's share of the triangle budget by its size (at least 40 triangles)
    tot = sum(len(p['I']) for p in prims)
    out_meshes = []
    blob = bytearray()
    views, accs = [], []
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
    stats = []
    for name, budget in (('near', near), ('far', far)):
        PP, NN, TT, JJ, WW, II = [], [], [], [], [], []
        base = 0
        for p in prims:
            want = max(40, int(budget * len(p['I']) / tot))
            # (q303) only the near version is locked: locked, the far one kept two to three times its triangles, and a hundred of
            # them past 6 m would cost the frame rate more than the cracks they fix
            NI, orig = simplify(p['P'], p['I'], want, p.get('cards', False), name == 'near')
            ci = p['cell']
            ox, oy = (ci % g) * cpx / px, (ci // g) * cpx / px
            uv = p['T'][orig]
            uv = np.c_[ox + np.clip(uv[:, 0] - np.floor(np.clip(uv[:, 0], -50, 50)) if False else np.mod(uv[:, 0], 1.0), 0, 1) * cpx / px,
                       oy + np.clip(np.mod(uv[:, 1], 1.0), 0, 1) * cpx / px]
            # a texel in from the cell's edges, so filtering never reads the neighbour
            e = 1.0 / px
            uv[:, 0] = np.clip(uv[:, 0], ox + e, ox + cpx / px - e)
            uv[:, 1] = np.clip(uv[:, 1], oy + e, oy + cpx / px - e)
            PP.append(p['P'][orig])
            NN.append(p['N'][orig])
            TT.append(uv)
            JJ.append(p['J'][orig])
            Wk = p['W'][orig].copy()
            if name == 'far':
                # far away two bones per point are plenty, and a zero weight costs the shader nothing
                Wk[:, 2:] = 0
                Wk /= np.maximum(Wk.sum(1, keepdims=True), 1e-6)
            WW.append(Wk)
            II.append(NI + base)
            base += len(orig)
        P = np.concatenate(PP).astype(np.float32)
        I = np.concatenate(II).reshape(-1)
        attrs = {'POSITION': add(P, 5126, 'VEC3', 34962, True), 'NORMAL': add(np.concatenate(NN).astype(np.float32), 5126, 'VEC3', 34962),
                 'TEXCOORD_0': add(np.concatenate(TT).astype(np.float32), 5126, 'VEC2', 34962),
                 'JOINTS_0': add(np.concatenate(JJ).astype(np.uint16), 5123, 'VEC4', 34962), 'WEIGHTS_0': add(np.concatenate(WW).astype(np.float32), 5126, 'VEC4', 34962)}
        It = I.astype(np.uint16 if len(P) < 65536 else np.uint32)
        out_meshes.append({'name': name, 'primitives': [{'attributes': attrs, 'indices': add(It, 5123 if It.dtype == np.uint16 else 5125, 'SCALAR', 34963), 'material': 0}]})
        stats.append(len(I) // 3)
    ab = io.BytesIO()
    if alpha:
        atlas.save(ab, 'PNG', optimize=True)
        mime = 'image/png'
    else:
        atlas.convert('RGB').save(ab, 'JPEG', quality=88)
        mime = 'image/jpeg'
    while len(blob) % 4:
        blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(ab.getvalue())})
    img_view = len(views) - 1
    blob.extend(ab.getvalue())
    # skeleton: the joints as they were (same order), the two meshes on the skin, all under one root
    jn = skin['joints']
    remap = {x: k for k, x in enumerate(jn)}
    nodes = []
    for x in jn:
        src_n = j['nodes'][x]
        n = {k: v for k, v in src_n.items() if k in ('name', 'matrix', 'translation', 'rotation', 'scale')}
        kids = [remap[c] for c in src_n.get('children', []) if c in remap]
        if kids:
            n['children'] = kids
        nodes.append(n)
    child = set(c for n in nodes for c in n.get('children', []))
    roots = [k for k in range(len(jn)) if k not in child]
    ib = acc(j, b, skin['inverseBindMatrices']).astype(np.float32)
    ibm = add(ib, 5126, 'MAT4')
    nodes.append({'name': 'near', 'mesh': 0, 'skin': 0})
    nodes.append({'name': 'far', 'mesh': 1, 'skin': 0})
    nodes.append({'name': 'Armature', 'children': roots + [len(nodes) - 2, len(nodes) - 1]})
    mat = {'name': 'atlas', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.8}}
    if alpha:
        mat['alphaMode'] = 'MASK'
        mat['alphaCutoff'] = 0.5
    out = {'asset': {'version': '2.0', 'generator': 'tools/crowd_people.py'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': out_meshes,
           'skins': [{'joints': list(range(len(jn))), 'inverseBindMatrices': ibm}], 'materials': [mat], 'textures': [{'source': 0, 'sampler': 0}],
           'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'images': [{'bufferView': img_view, 'mimeType': mime}],
           'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(out, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    tmp = dst + '.glb'
    with open(tmp, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    pack(tmp, dst)
    os.remove(tmp)
    return stats, 'culled', culled, len(cells), mime, os.path.getsize(dst)


if __name__ == '__main__':
    a = sys.argv
    print(main(a[1], a[2], *(int(x) for x in a[3:6])))

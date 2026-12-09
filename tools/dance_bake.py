# Bakes dances (and other Mixamo clips) into the game's clip form (tools/mocap_bake.py describes it): per frame, each of the
# game's 18 joints as a rotation in the character's frame relative to its limbs-down rest, the hips' offset and the feet, in leg
# lengths, so any person can play any of them (js/maps/club-crowd.js, js/mocap.js). Sources: a Mixamo FBX "with skin"
# (tools/fbx_char.py reads it) or a glTF with a Mixamo-named skeleton and an animation (Sketchfab downloads).
# Each clip is measured against the bind pose of the character it came on. Horizontal drift of the hips over the clip is taken out.
#   usage: python3 tools/dance_bake.py out.json fps name=file[@loop] ...
import sys, os, json, struct, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SRC = open(os.path.join(HERE, 'mocap_bake.py')).read()
exec(SRC[:SRC.index('rig = ET.parse')])
exec(SRC[SRC.index('def i16'):SRC.index("out = {'fps'")])
pos = lambda G, k: G[BONE[k]][:3, 3]


def strip(name):
    n = name.split(':')[-1]
    n = n[len('mixamorig'):] if n.startswith('mixamorig') else n
    return n.rsplit('_', 1)[0] if '_' in n and n.rsplit('_', 1)[1].isdigit() else n


def from_fbx(path, fps):
    import fbx_char as FC
    c = FC.Char(path)
    fr, dur = c.frames(fps)
    B = {strip(k): v for k, v in c.bind_globals().items()}
    return B, [{strip(k): v for k, v in G.items()} for G in fr], dur


def from_glb(path, fps):
    sys.path.insert(0, HERE)
    from civ_to_obj import acc, local
    d = open(path, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    b = d[28 + jl:]
    sk = j['skins'][0]
    parent = {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []):
            parent[c] = i
    IB = acc(j, b, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = {i: j['nodes'][i].get('name', '') for i in range(len(j['nodes']))}
    # bind globals in the skeleton's frame (the parent of the topmost joint)
    def W0(i):
        return (W0(parent[i]) if i in parent else np.eye(4)) @ local(j['nodes'][i])
    mesh = [i for i, n in enumerate(j['nodes']) if n.get('skin') == 0][0]
    # the measure is the skeleton's rest pose (its nodes as stored), not the inverse bind matrices: in one download (Tifa) the bind
    # pose has the hips turned a quarter and each limb twisted, and measured against it her knees bent backwards on anyone else
    B = {strip(names[x]): W0(x) for x in sk['joints']}
    an = j['animations'][0]
    tracks = {}
    dur = 0
    for ch in an['channels']:
        s = an['samplers'][ch['sampler']]
        t = acc(j, b, s['input']).reshape(-1)
        v = acc(j, b, s['output'])
        tracks[(ch['target']['node'], ch['target']['path'])] = (t, v)
        dur = max(dur, float(t[-1]))
    def static(i):
        return (static(parent[i]) if i in parent else np.eye(4)) @ local(j['nodes'][i])
    joints = sk['joints']
    jset = set(joints)
    top = [x for x in joints if parent.get(x) not in jset]
    n = max(1, int(round(dur * fps)) + 1)
    frames = []
    for f in range(n):
        tm = f / fps
        G = {}
        def L(i):
            nd = j['nodes'][i]
            T = list(nd.get('translation', [0, 0, 0]))
            R = list(nd.get('rotation', [0, 0, 0, 1]))
            S = list(nd.get('scale', [1, 1, 1]))
            for path, arr in (('translation', T), ('rotation', R), ('scale', S)):
                tr = tracks.get((i, path))
                if tr is None:
                    continue
                t, v = tr
                if path == 'rotation':
                    k = int(np.clip(np.searchsorted(t, tm) - 1, 0, len(t) - 1))
                    k2 = min(k + 1, len(t) - 1)
                    a = 0 if k2 == k or t[k2] == t[k] else float(np.clip((tm - t[k]) / (t[k2] - t[k]), 0, 1))
                    q = slerp(v[k].astype(np.float64), v[k2].astype(np.float64), a)
                    arr[:] = list(q)
                else:
                    arr[:] = [float(np.interp(tm, t, v[:, c])) for c in range(3)]
            if 'matrix' in nd:
                return np.array(nd['matrix']).reshape(4, 4).T
            return local({'translation': T, 'rotation': R, 'scale': S})
        def g(i):
            if i in G:
                return G[i]
            G[i] = (g(parent[i]) @ L(i)) if (i in parent and i not in top) else (static(parent[i]) @ L(i) if i in parent else L(i))
            return G[i]
        fr = {}
        for x in joints:
            fr[strip(names[x])] = g(x)
        frames.append(fr)
    # glTF skinning: a joint's world matrix times its inverse bind matrix; at bind that is the identity, so the bind globals are the
    # inverse bind matrices' inverses in world space, and the frames above are world matrices too (the nodes above the skeleton included)
    return B, frames, dur


def bake(B, frames, dur, fps, loop):
    # some downloads keep the bind pose about the hips rather than standing on the floor: line its ankles up with the first frame's
    lo = lambda G: min(G[BONE['footL']][1, 3], G[BONE['footR']][1, 3])
    dy = lo(frames[0]) - lo(B)
    if abs(dy) > 0.2 * (B[BONE['hips']][1, 3] - lo(B)):
        B = {k: v.copy() for k, v in B.items()}
        for v in B.values():
            v[1, 3] += dy
    R0 = {k: quat(B[BONE[k]]) for k in ROLES}
    legLen = np.linalg.norm(pos(B, 'thighL') - pos(B, 'shinL')) + np.linalg.norm(pos(B, 'shinL') - pos(B, 'footL'))
    DOWN = np.array([0, -1.0, 0])
    AL = {k: np.array([0, 0, 0, 1.0]) for k in ROLES}
    for s in 'LR':
        AL['up' + s] = qfrom(pos(B, 'fore' + s) - pos(B, 'up' + s), DOWN)
        AL['fore' + s] = AL['hand' + s] = qfrom(pos(B, 'hand' + s) - pos(B, 'fore' + s), DOWN)
        AL['thigh' + s] = qfrom(pos(B, 'shin' + s) - pos(B, 'thigh' + s), DOWN)
        AL['shin' + s] = qfrom(pos(B, 'foot' + s) - pos(B, 'shin' + s), DOWN)
    restHips = pos(B, 'hips').copy()
    restFeet = {s: pos(B, 'foot' + s).copy() for s in 'LR'}
    n = len(frames)
    hp = np.array([pos(G, 'hips') for G in frames])
    ts = np.arange(n) / fps
    # drift taken out: a straight line through the hips' ground positions
    A = np.c_[ts, np.ones(n)]
    trend = np.zeros((n, 3))
    for c in (0, 2):
        k, b0 = np.linalg.lstsq(A, hp[:, c], rcond=None)[0]
        trend[:, c] = k * ts + b0
    D, hips, feet = [], [], []
    for f, G in enumerate(frames):
        D.append([qmul(qmul(quat(G[BONE[k]]), qinv(R0[k])), qinv(AL[k])) for k in ROLES])
        hips.append((pos(G, 'hips') - trend[f] - restHips * np.array([0, 1, 0])) / legLen)
        feet.append(np.concatenate([(pos(G, 'foot' + s) - trend[f] - restFeet[s]) / legLen for s in 'LR']))
    D = np.array(D)
    for k in range(len(ROLES)):
        for f in range(1, n):
            if np.dot(D[f, k], D[f - 1, k]) < 0:
                D[f, k] *= -1
    return {'loop': loop, 'dur': round(dur, 4), 'n': n, 'fps': fps, 'speed': 0, 'dir': [0, 1], 'k0': 0,
            'q': i16(D.reshape(-1), 32767), 'h': i16(np.array(hips).reshape(-1), 8000), 'f': i16(np.array(feet).reshape(-1), 8000)}


if __name__ == '__main__':
    out, fps = sys.argv[1], int(sys.argv[2])
    J = json.load(open(out)) if os.path.exists(out) and '--append' in sys.argv else {'fps': fps, 'roles': ROLES, 'qk': 32767, 'pk': 8000, 'clips': {}}
    for a in sys.argv[3:]:
        if a.startswith('--'):
            continue
        name, f = a.split('=', 1)
        loop = f.endswith('@loop')
        f = f.replace('@loop', '')
        B, fr, dur = (from_fbx if f.lower().endswith('.fbx') else from_glb)(f, fps)
        c = bake(B, fr, dur, fps, loop)
        J['clips'][name] = c
        print(f'{name:14s} {c["n"]:4d} frames {dur:5.1f}s')
    json.dump(J, open(out, 'w'), separators=(',', ':'))
    print('wrote', out, os.path.getsize(out), 'bytes')

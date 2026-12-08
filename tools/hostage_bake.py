# Bakes the hostages' Mixamo clips (each downloaded on one of the Mixamo-rigged civilians, "with skin") into the game's form,
# the same as tools/mocap_bake.py does for the rifle pack (see there for the format). Each clip is measured against the bind
# pose (T-pose) of the character it came on, read from the file's own inverse bind matrices, so any of the seven can carry one.
# Extra field per clip: k0, the first time (s) the hips are down at kneeling height, where a clip that starts standing can be
# joined by someone already on their knees.
#   usage: python3 tools/hostage_bake.py <folder of character folders, each with one .dae> public/models/anim/hostage.json
import sys, os, json
import numpy as np
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, 'mocap_bake.py')).read()
exec(SRC[:SRC.index('rig = ET.parse')])
exec(SRC[SRC.index('def load_clip'):SRC.index("out = {'fps'")])
pos = lambda G, k: G[BONE[k]][:3, 3]

CLIPS = {'Taken Hostage - Victim': ('h_taken', False), 'Brutal Assassination': ('h_die_exec', False), 'Kick To The Groin': ('h_die_kick', False),
         'Defeat': ('h_defeat', True), 'Getting Hit': ('h_hit', False), 'Injured Wave Idle': ('h_wave_hurt', True), 'Waving': ('h_wave', True)}


def bind_globals(root):
    J = joints(root)
    byid = {v['id']: k for k, v in J.items()}
    ibm = {}
    for sk in root.findall('.//c:skin', NS):
        srcs = {s.get('id'): s for s in sk.findall('c:source', NS)}
        ji = {i.get('semantic'): i.get('source')[1:] for i in sk.find('c:joints', NS).findall('c:input', NS)}
        names = srcs[ji['JOINT']].find('c:Name_array', NS).text.split()
        M = np.array(srcs[ji['INV_BIND_MATRIX']].find('c:float_array', NS).text.split(), dtype=np.float64).reshape(-1, 4, 4)
        bsm = mat(sk.find('c:bind_shape_matrix', NS).text)
        for k, nm in enumerate(names):
            ibm.setdefault(byid.get(nm, nm.replace('mixamorig_', '')), M[k] @ bsm)
    G = {}
    def g(name):
        if name in G:
            return G[name]
        if name in ibm:
            G[name] = np.linalg.inv(ibm[name])
        else:
            p = J[name]['parent']
            G[name] = (g(p) @ J[name]['local']) if p else J[name]['local']
        return G[name]
    for k in J:
        g(k)
    return G


out = {'fps': FPS, 'roles': ROLES, 'qk': 32767, 'pk': 8000, 'clips': {}}
folder = sys.argv[1]
for d in sorted(os.listdir(folder)):
    for f in os.listdir(os.path.join(folder, d)):
        if not f.endswith('.dae'):
            continue
        key = f[:-4]
        if key not in CLIPS:
            print('skipped', f)
            continue
        name, loop = CLIPS[key]
        path = os.path.join(folder, d, f)
        RG = bind_globals(ET.parse(path).getroot())
        R0 = {k: quat(RG[BONE[k]]) for k in ROLES}
        legLen = np.linalg.norm(pos(RG, 'thighL') - pos(RG, 'shinL')) + np.linalg.norm(pos(RG, 'shinL') - pos(RG, 'footL'))
        DOWN = np.array([0, -1.0, 0])
        ALIGN = {k: np.array([0, 0, 0, 1.0]) for k in ROLES}
        for s in 'LR':
            ALIGN['up' + s] = qfrom(pos(RG, 'fore' + s) - pos(RG, 'up' + s), DOWN)
            ALIGN['fore' + s] = ALIGN['hand' + s] = qfrom(pos(RG, 'hand' + s) - pos(RG, 'fore' + s), DOWN)
            ALIGN['thigh' + s] = qfrom(pos(RG, 'shin' + s) - pos(RG, 'thigh' + s), DOWN)
            ALIGN['shin' + s] = qfrom(pos(RG, 'foot' + s) - pos(RG, 'shin' + s), DOWN)
        restHips = pos(RG, 'hips').copy()
        restFeet = {s: pos(RG, 'foot' + s).copy() for s in 'LR'}
        J, tracks, times = load_clip(path)
        dur = float(times[-1])
        n = max(2, int(round(dur * FPS)) + (0 if loop else 1))
        frames = []
        for fr in range(n):
            at = fr / FPS if loop else min(dur, fr / FPS)
            local = {k: (sample_track(*tracks[k], at) if k in tracks else v['local']) for k, v in J.items()}
            frames.append(globals_(J, local))
        # in place: the hips' ground position at the start is the origin (a fall keeps its travel)
        base = pos(frames[0], 'hips') * np.array([1, 0, 1])
        D, hips, feet = [], [], []
        for G in frames:
            D.append([qmul(qmul(quat(G[BONE[k]]), qinv(R0[k])), qinv(ALIGN[k])) for k in ROLES])
            hips.append((pos(G, 'hips') - base - restHips * np.array([0, 1, 0])) / legLen)
            feet.append(np.concatenate([(pos(G, 'foot' + s) - base - restFeet[s]) / legLen for s in 'LR']))
        D = np.array(D)
        for k in range(len(ROLES)):
            for fr in range(1, len(D)):
                if np.dot(D[fr, k], D[fr - 1, k]) < 0:
                    D[fr, k] *= -1
        hy = np.array(hips)[:, 1]
        down = np.nonzero(hy < -0.32)[0]
        k0 = round(float(down[0]) / FPS, 3) if len(down) else 0.0
        out['clips'][name] = {'loop': loop, 'dur': round(dur, 4), 'n': n, 'speed': 0, 'dir': [0, 1], 'k0': k0,
                              'q': i16(D.reshape(-1), 32767), 'h': i16(np.array(hips).reshape(-1), 8000), 'f': i16(np.array(feet).reshape(-1), 8000)}
        print(f'{name:12s} from {d:14s} {n:4d} frames {dur:5.2f}s loop {loop} kneel at {k0}s, lowest hips {hy.min():.2f}')
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print('wrote', sys.argv[2], os.path.getsize(sys.argv[2]), 'bytes')

# Bakes Mixamo animation clips (Collada, "Pro Rifle Pack" retargeted to a Mixamo-rigged character) into the game's own form:
# for each frame, every joint the game drives (hips, spine, neck, head, legs, feet, arms) as a rotation in the character's frame,
# relative to its rest pose with the limbs hanging straight down (the same "D" the game's characters are posed with, js/chars.js
# Skin.rig), plus the hips' offset and each foot's position on the ground, in leg lengths, with the walk's forward travel taken out.
# Any character with the game's bone map can then play them (js/mocap.js), whatever its proportions or bone names.
#   usage: python3 tools/mocap_bake.py <rig.dae> <folder of clip folders, each holding one .dae> public/models/anim/rifle.json
import sys, os, json, base64, math
import xml.etree.ElementTree as ET
import numpy as np
NS = {'c': 'http://www.collada.org/2005/11/COLLADASchema'}
FPS = 30
ROLES = ['hips', 'spine0', 'spine1', 'spine2', 'neck', 'head', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upL', 'foreL', 'handL', 'upR', 'foreR', 'handR']
BONE = {'hips': 'Hips', 'spine0': 'Spine', 'spine1': 'Spine1', 'spine2': 'Spine2', 'neck': 'Neck', 'head': 'Head', 'thighL': 'LeftUpLeg', 'shinL': 'LeftLeg', 'footL': 'LeftFoot', 'toeL': 'LeftToeBase',
        'thighR': 'RightUpLeg', 'shinR': 'RightLeg', 'footR': 'RightFoot', 'toeR': 'RightToeBase', 'upL': 'LeftArm', 'foreL': 'LeftForeArm', 'handL': 'LeftHand', 'upR': 'RightArm', 'foreR': 'RightForeArm', 'handR': 'RightHand'}
# which clips, under which names, looping or not
LOOPS = {'idle': 'idle', 'idle aiming': 'aim', 'idle crouching': 'crouch', 'idle crouching aiming': 'crouchaim'}
for g, n in [('walk', 'walk'), ('run', 'run'), ('sprint', 'sprint'), ('walk crouching', 'cwalk')]:
    for d, k in [('forward', 'f'), ('forward right', 'fr'), ('right', 'r'), ('backward right', 'br'), ('backward', 'b'), ('backward left', 'bl'), ('left', 'l'), ('forward left', 'fl')]:
        LOOPS[g + ' ' + d] = n + '_' + k
ONCE = {'death from the front': 'die_front', 'death from the back': 'die_back', 'death from right': 'die_right', 'death from front headshot': 'die_head_front',
        'death from back headshot': 'die_head_back', 'death crouching headshot front': 'die_crouch', 'turn 90 left': 'turn_l', 'turn 90 right': 'turn_r'}

def mat(text): return np.array(list(map(float, text.split())), dtype=np.float64).reshape(4, 4)
def joints(root):
    out = {}
    def walk(n, parent):
        if n.get('type') == 'JOINT':
            name = n.get('name').replace('mixamorig_', '').replace('mixamorig:', ''); m = n.find('c:matrix', NS)
            out[name] = {'parent': parent, 'local': mat(m.text) if m is not None else np.eye(4), 'id': n.get('id')}; parent = name
        for c in n.findall('c:node', NS): walk(c, parent)
    for vs in root.findall('.//c:visual_scene', NS):
        for n in vs.findall('c:node', NS): walk(n, None)
    return out
def globals_(J, local):
    G = {}
    def g(name):
        if name in G: return G[name]
        p = J[name]['parent']; G[name] = (g(p) @ local[name]) if p else local[name]; return G[name]
    for k in J: g(k)
    return G
def quat(m):
    r = m[:3, :3].copy(); r /= np.linalg.norm(r, axis=0)
    t = np.trace(r)
    if t > 0: s = math.sqrt(t + 1) * 2; return np.array([(r[2, 1] - r[1, 2]) / s, (r[0, 2] - r[2, 0]) / s, (r[1, 0] - r[0, 1]) / s, s / 4])
    i = int(np.argmax([r[0, 0], r[1, 1], r[2, 2]]))
    if i == 0: s = math.sqrt(1 + r[0, 0] - r[1, 1] - r[2, 2]) * 2; return np.array([s / 4, (r[0, 1] + r[1, 0]) / s, (r[0, 2] + r[2, 0]) / s, (r[2, 1] - r[1, 2]) / s])
    if i == 1: s = math.sqrt(1 + r[1, 1] - r[0, 0] - r[2, 2]) * 2; return np.array([(r[0, 1] + r[1, 0]) / s, s / 4, (r[1, 2] + r[2, 1]) / s, (r[0, 2] - r[2, 0]) / s])
    s = math.sqrt(1 + r[2, 2] - r[0, 0] - r[1, 1]) * 2; return np.array([(r[0, 2] + r[2, 0]) / s, (r[1, 2] + r[2, 1]) / s, s / 4, (r[1, 0] - r[0, 1]) / s])
def qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]])
def qfrom(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); d = float(np.dot(u, v))
    if d < -0.999999: ax = np.cross([1, 0, 0], u); ax = ax if np.linalg.norm(ax) > 1e-6 else np.cross([0, 1, 0], u); ax /= np.linalg.norm(ax); return np.array([*ax, 0.0])
    c = np.cross(u, v); q = np.array([c[0], c[1], c[2], 1 + d]); return q / np.linalg.norm(q)
def slerp(a, b, t):
    d = float(np.dot(a, b))
    if d < 0: b = -b; d = -d
    if d > 0.9995: q = a + (b - a) * t; return q / np.linalg.norm(q)
    th = math.acos(d); return (a * math.sin((1 - t) * th) + b * math.sin(t * th)) / math.sin(th)

rig = ET.parse(sys.argv[1]).getroot(); RJ = joints(rig)
RG = globals_(RJ, {k: v['local'] for k, v in RJ.items()})
pos = lambda G, k: G[BONE[k]][:3, 3]
R0 = {k: quat(RG[BONE[k]]) for k in ROLES}
legLen = np.linalg.norm(pos(RG, 'thighL') - pos(RG, 'shinL')) + np.linalg.norm(pos(RG, 'shinL') - pos(RG, 'footL'))
DOWN = np.array([0, -1.0, 0])
# the game turns T- and A-pose limbs to hang straight down before applying a pose (chars.js Skin: align), so the clips do the same
ALIGN = {k: np.array([0, 0, 0, 1.0]) for k in ROLES}
for s in 'LR':
    ALIGN['up' + s] = qfrom(pos(RG, 'fore' + s) - pos(RG, 'up' + s), DOWN); ALIGN['fore' + s] = ALIGN['hand' + s] = qfrom(pos(RG, 'hand' + s) - pos(RG, 'fore' + s), DOWN)
    ALIGN['thigh' + s] = qfrom(pos(RG, 'shin' + s) - pos(RG, 'thigh' + s), DOWN); ALIGN['shin' + s] = qfrom(pos(RG, 'foot' + s) - pos(RG, 'shin' + s), DOWN)
restHips = pos(RG, 'hips').copy(); restFeet = {s: pos(RG, 'foot' + s).copy() for s in 'LR'}
print('rig leg length (file units):', round(legLen, 1))

def load_clip(path):
    root = ET.parse(path).getroot(); J = joints(root); tracks = {}; times = None
    byid = {v['id']: k for k, v in J.items()}
    for an in root.findall('.//c:animation', NS):
        ch = an.find('.//c:channel', NS)
        if ch is None: continue
        tid = ch.get('target').split('/')[0]; name = byid.get(tid) or tid.replace('mixamorig_', '')
        src = {s.get('id'): s for s in an.findall('c:source', NS)}; smp = an.find('.//c:sampler', NS); inp = {i.get('semantic'): i.get('source')[1:] for i in smp.findall('c:input', NS)}
        t = np.array(list(map(float, src[inp['INPUT']].find('c:float_array', NS).text.split()))); o = np.array(list(map(float, src[inp['OUTPUT']].find('c:float_array', NS).text.split()))).reshape(-1, 4, 4)
        tracks[name] = (t, o); times = t if times is None or len(t) > len(times) else times
    return J, tracks, times

def sample_track(t, o, at):
    if at <= t[0]: return o[0]
    if at >= t[-1]: return o[-1]
    i = int(np.searchsorted(t, at)) - 1; f = (at - t[i]) / (t[i + 1] - t[i]); a, b = o[i], o[i + 1]
    m = np.eye(4); qa, qb = quat(a), quat(b); q = slerp(qa, qb, f); x, y, z, w = q
    m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    sc = np.linalg.norm(a[:3, :3], axis=0); m[:3, :3] *= sc; m[:3, 3] = a[:3, 3] * (1 - f) + b[:3, 3] * f; return m

def i16(arr, k): return base64.b64encode(np.clip(np.round(np.asarray(arr, dtype=np.float64) * k), -32767, 32767).astype('<i2').tobytes()).decode()

out = {'fps': FPS, 'roles': ROLES, 'qk': 32767, 'pk': 8000, 'clips': {}}
folder = sys.argv[2]
for src_name, (name, loop) in {**{k: (v, True) for k, v in LOOPS.items()}, **{k: (v, False) for k, v in ONCE.items()}}.items():
    d = os.path.join(folder, src_name); files = [f for f in os.listdir(d) if f.endswith('.dae')] if os.path.isdir(d) else []
    if not files: print('missing', src_name); continue
    J, tracks, times = load_clip(os.path.join(d, files[0])); dur = float(times[-1])
    n = max(2, int(round(dur * FPS)) + (0 if loop else 1)); frames = []
    for f in range(n):
        at = f / FPS if loop else min(dur, f / FPS)
        local = {k: (sample_track(*tracks[k], at) if k in tracks else v['local']) for k, v in J.items()}
        frames.append(globals_(J, local))
    hp = np.array([pos(G, 'hips') for G in frames]); ts = np.arange(n) / FPS
    # forward travel (root motion): a straight line through the hips over one loop; a one-shot keeps its travel as hips offset
    if loop:
        v = (hp[-1] - hp[0] + (hp[1] - hp[0])) / (dur + 1 / FPS) if n > 2 else np.zeros(3); v[1] = 0
        trend = hp[0] * 0 + np.outer(ts, v); trend += (hp - trend).mean(axis=0) * np.array([1, 0, 1])
    else: v = np.zeros(3); trend = np.tile(hp[0] * np.array([1, 0, 1]), (n, 1))
    D = []; hips = []; feet = []
    for f, G in enumerate(frames):
        row = []
        for k in ROLES:
            q = qmul(qmul(quat(G[BONE[k]]), qinv(R0[k])), qinv(ALIGN[k])); row.append(q)
        D.append(row)
        hips.append((pos(G, 'hips') - trend[f] - restHips * np.array([0, 1, 0])) / legLen)
        feet.append(np.concatenate([(pos(G, 'foot' + s) - trend[f] - restFeet[s]) / legLen for s in 'LR']))
    D = np.array(D)
    for k in range(len(ROLES)):
        for f in range(1, len(D)):
            if np.dot(D[f, k], D[f - 1, k]) < 0: D[f, k] *= -1
    # loops start with the left foot at its lowest (planted), so clips blended together step in time
    shift = int(np.argmin([fr[1] for fr in feet])) if loop else 0
    if shift: D = np.roll(D, -shift, axis=0); hips = np.roll(np.array(hips), -shift, axis=0); feet = np.roll(np.array(feet), -shift, axis=0)
    sp = float(np.linalg.norm(v)) / 10000.0
    out['clips'][name] = {'loop': loop, 'dur': round(dur, 4), 'n': n, 'speed': round(sp, 3), 'dir': [round(float(v[0]) / (np.linalg.norm(v) or 1), 3), round(float(v[2]) / (np.linalg.norm(v) or 1), 3)],
                          'q': i16(D.reshape(-1), 32767), 'h': i16(np.array(hips).reshape(-1), 8000), 'f': i16(np.array(feet).reshape(-1), 8000)}
    print(f'{name:16s} {n:4d} frames {dur:5.2f}s speed {sp:5.2f} m/s dir {out["clips"][name]["dir"]}')
out['legLen'] = round(float(legLen) / 10000.0, 4)
json.dump(out, open(sys.argv[3], 'w'), separators=(',', ':'))
print('wrote', sys.argv[3], os.path.getsize(sys.argv[3]), 'bytes')

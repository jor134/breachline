#!/usr/bin/env python3
"""Find the bank hall's openings onto the outside (windows without glass, arches onto nothing, gaps the model leaves) and glaze them.
  python3 -I tools/bank_glass.py assets-src/bank-kit.glb public/js/core/maps/bank-glass.js
From the middle of the hall, rays go out through each outer wall on a 0.4 m grid; where one gets through without touching the model, that
spot is open. Open spots join up; each patch gets one pane [x0, x1, y0, y1, z0, z1], set just inside the wall's outer face.
Left alone: the revolving door (the way in), the arch at the top of the grand stairs (the way into the back wing, glazed only above
its roof), and the back wall's lower part, where the back wing's own walls stand."""
import sys, json, struct
import numpy as np
from scipy.ndimage import label

SRC, DST = sys.argv[1:3]
d = open(SRC, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
CT = {5126: np.float32, 5123: np.uint16, 5122: np.int16, 5120: np.int8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]; st = bv.get('byteStride', 0); o = bv.get('byteOffset', 0); isz = np.dtype(dt).itemsize * n
    if st and st != isz: return np.frombuffer(np.frombuffer(B, np.uint8, a['count'] * st, o).reshape(a['count'], st)[:, :isz].tobytes(), dt).reshape(a['count'], n).astype(np.float64)
    return np.frombuffer(B, dt, a['count'] * n, o).reshape(a['count'], n).astype(np.float64)
T = []
for nd in j['nodes']:
    p = j['meshes'][nd['mesh']]['primitives'][0]
    P = acc(p['attributes']['POSITION']) * np.array(nd['scale']) + np.array(nd['translation']); I = acc(p['indices']).astype(np.int64).reshape(-1, 3); T.append(P[I])
T = np.concatenate(T)
H, C, M = 3.6, 0.4, 0.15

def scan(axis, sign, inside, reach, u0, u1, y0, y1, skip):
    """axis 0: a wall across x (looking along x), 2: across z. A spot on the wall is open when nothing of the model lies between
    the middle of the hall and the outside along that line: every triangle there is laid flat onto the wall's grid (sampled every
    few cm), and what is left uncovered is open. Returns panes for that wall."""
    ua = 2 - axis   # the coordinate along the wall
    lo, hi = min(inside, reach), max(inside, reach)
    Tw = T[(T[:, :, axis].max(1) > lo) & (T[:, :, axis].min(1) < hi) & (T[:, :, ua].max(1) > u0 - 1) & (T[:, :, ua].min(1) < u1 + 1) & (T[:, :, 1].max(1) > y0 - 1)]
    nu, ny = int(np.ceil((u1 - u0) / C)), int(np.ceil((y1 - y0) / C))
    cover = np.zeros((ny, nu), bool); far = np.full((ny, nu), np.nan)
    ext = np.maximum(Tw[:, :, ua].max(1) - Tw[:, :, ua].min(1), Tw[:, :, 1].max(1) - Tw[:, :, 1].min(1))
    for k in range(1, 60):
        sel = np.ceil(ext / 0.1).clip(1, 59).astype(int) == k
        if not sel.any(): continue
        uu, vv = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); m = (uu + vv) <= k; uu, vv = uu[m] / k, vv[m] / k
        Ts = Tw[sel]; Pp = Ts[:, None, 0] + uu[None, :, None] * (Ts[:, None, 1] - Ts[:, None, 0]) + vv[None, :, None] * (Ts[:, None, 2] - Ts[:, None, 0]); Pp = Pp.reshape(-1, 3)
        Pp = Pp[(Pp[:, axis] > lo) & (Pp[:, axis] < hi)]
        bi = np.floor((Pp[:, ua] - u0) / C).astype(int); ai = np.floor((Pp[:, 1] - y0) / C).astype(int); ok = (bi >= 0) & (bi < nu) & (ai >= 0) & (ai < ny)
        bi, ai, dep = bi[ok], ai[ok], Pp[ok, axis]; cover[ai, bi] = True
        # the wall's face: the farthest-out surface on each spot
        far_flat = far.reshape(-1); idx = ai * nu + bi
        if sign < 0: np.fmin.at(far_flat, idx, dep)
        else: np.fmax.at(far_flat, idx, dep)
    open_ = ~cover
    for a in range(ny):
        for b in range(nu):
            if skip(u0 + (b + 0.5) * C, y0 + (a + 0.5) * C): open_[a, b] = False
    lab, n = label(open_); panes = []
    for k in range(1, n + 1):
        ya, ub = np.nonzero(lab == k)
        if len(ya) * C * C < 0.6: continue   # a crack between the model's pieces, not an opening
        ua0, ua1, ya0, ya1 = u0 + ub.min() * C, u0 + (ub.max() + 1) * C, y0 + ya.min() * C, y0 + (ya.max() + 1) * C
        # the wall's outer face round the patch: the farthest-out surfaces just beside it
        ring = far[max(0, ya.min() - 2):ya.max() + 3, max(0, ub.min() - 2):ub.max() + 3]; ring = ring[~np.isnan(ring)]
        f = (np.percentile(ring, 30) if sign > 0 else np.percentile(ring, 70)) if len(ring) else reach
        if not (lo < f < hi): continue   # no wall round it within this scan's reach: not an opening of this wall
        w = f + sign * 0.06   # on the outside of the wall's outer face, a little bigger than the opening, so it covers the frame's edges
        a0, a1 = sorted((w - 0.03, w + 0.03))
        ua0, ua1, ya0, ya1 = ua0 - M, ua1 + M, max(0.0, ya0 - M), ya1 + M
        panes.append([a0, a1, ya0, ya1, ua0, ua1] if axis == 0 else [ua0, ua1, ya0, ya1, a0, a1])
    return panes

panes = []
aisle = lambda u, y: (u < 5 or u > 35) and y > 4.4   # beside the nave, above the side aisles' roofs, is already outside
panes += scan(0, -1, 20.0, -1.5, 1.4, 73.4, 0.0, 18.0, lambda u, y: False)                          # west wall (south of z 1.4: the back wing's)
panes += scan(0, +1, 20.0, 41.8, 1.4, 73.4, 0.0, 18.0, lambda u, y: False)                          # east wall
panes += scan(2, +1, 40.0, 79.5, 0.2, 40.2, 0.0, 22.0, lambda u, y: (16.5 < u < 23.5 and y < 3.4) or aisle(u, y))   # the front, round the revolving door
panes += scan(2, -1, 40.0, -1.5, 0.2, 40.2, 0.0, 22.0, lambda u, y: (4 < u < 36 and y < 2 * H) or aisle(u, y))      # the back, over the back wing (and its corners)
# The two big side openings halfway down the hall (z 35..40): open from the floor to the windows above them, with nothing of the
# model in them for the scan to see past the furniture. One pane each, on the outside of the wall's outer face, overlapping the jambs;
# it takes the place of whatever the scan put there.
SIDE = [[3.12, 3.18, 0.0, 10.95, 34.85, 40.35], [37.37, 37.43, 0.0, 7.75, 34.85, 40.35]]
panes = [p for p in panes if not (p[5] > 34.5 and p[4] < 40.7 and (p[1] < 4.8 or p[0] > 35.2)) and not (p[5] < 1.5 and p[0] > 18 and p[1] < 23)] + SIDE   # (the arch over the grand stairs has its own pane: ARCH in bank.js)
out = [[round(float(v), 2) for v in [x0, x1, y0, y1, z0, z1]] for x0, x1, y0, y1, z0, z1 in panes]
open(DST, 'w').write('// Generated by tools/bank_glass.py: panes over the bank hall\'s openings onto the outside, [x0, x1, y0, y1, z0, z1].\n'
                     'export const GLAZE = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(len(out), 'panes'); [print(p) for p in out]

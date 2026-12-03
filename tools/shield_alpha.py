#!/usr/bin/env python3
# The riot shield's texture made opaque except its viewing window. In the model the outer face (SWAT print) is painted solid with
# the window cut out, but the inner face (the side you hold) has alpha 0 everywhere inside its outline, so from behind the whole
# shield looked like tinted glass. This finds the window from the outer face (its alpha-0 texels, in model x/y), then paints the
# inner face solid dark grey except that same window, and switches the material from blended to cut-out (alphaMode MASK).
#   python3 -I tools/shield_alpha.py assets-src/shield.glb assets-src/shield.glb   (then tools/obf_glb.py to public/models/props/shield.blx)
import sys, io, json, struct
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = bytearray(d[20 + L + 8:])
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bytes(B), CT[a['componentType']], a['count'] * NC[a['type']], o).reshape(a['count'], NC[a['type']])
pr = j['meshes'][0]['primitives'][0]
P = acc(pr['attributes']['POSITION']); UV = acc(pr['attributes']['TEXCOORD_0']); I = acc(pr['indices']).reshape(-1, 3)
iv = j['bufferViews'][j['images'][0]['bufferView']]; io0 = iv.get('byteOffset', 0)
img = np.array(Image.open(io.BytesIO(bytes(B[io0:io0 + iv['byteLength']]))).convert('RGBA')); H, W = img.shape[:2]
A = img[:, :, 3]

def texels(t):
    # every texel centre inside triangle t's UV footprint, with its model-space position
    uv = UV[t] * [W, H]; x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, W)), np.arange(max(y0, 0), min(y1, H)))
    q = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], 1); a, b, c = uv
    m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
    if abs(np.linalg.det(m)) < 1e-9: return None
    l = np.linalg.solve(m, (q - a).T).T; w = np.stack([1 - l[:, 0] - l[:, 1], l[:, 0], l[:, 1]], 1); ok = (w >= -1e-6).all(1)
    return xs.ravel()[ok], ys.ravel()[ok], w[ok] @ P[t]

# window texels: clear texels walled in by solid paint on all four sides (the painted faces' window holes). The inner face's clear
# inside is only ringed by a thin outline, so it fails the 'plenty of solid paint nearby' test.
op = A > 128; hole = np.zeros_like(op)
for yy in range(H):
    for xx in np.nonzero(~op[yy])[0]:
        rays = (op[yy, max(0, xx - 50):xx], op[yy, xx + 1:xx + 51], op[max(0, yy - 50):yy, xx], op[yy + 1:yy + 51, xx])
        hole[yy, xx] = all(r.sum() >= 12 for r in rays)
win = []; inner = []
for f in I:
    r = texels(f)
    if r is None or not len(r[0]): continue
    xs, ys, pos = r
    win.extend(pos[hole[ys, xs]][:, :2].tolist())
    if op[ys, xs].mean() < 0.5 and not hole[ys, xs].any(): inner.append((xs, ys, pos))
win = np.array(win); (wx0, wy0), (wx1, wy1) = win.min(0), win.max(0)
print('window x %.3f..%.3f  y %.3f..%.3f  (%d texels)' % (wx0, wx1, wy0, wy1, len(win)))
for xs, ys, pos in inner:
    inside = (pos[:, 0] > wx0) & (pos[:, 0] < wx1) & (pos[:, 1] > wy0) & (pos[:, 1] < wy1)
    img[ys[~inside], xs[~inside]] = [38, 40, 44, 255]
    img[ys[inside], xs[inside], 3] = 0
buf = io.BytesIO(); Image.fromarray(img).save(buf, 'PNG', optimize=True); png = buf.getvalue()
# the new image goes at the end of the binary chunk, its buffer view repointed there
while len(B) % 4: B.append(0)
iv['byteOffset'] = len(B); iv['byteLength'] = len(png); B += png
while len(B) % 4: B.append(0)
j['buffers'][0]['byteLength'] = len(B)
m = j['materials'][0]; m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.5
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(B)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(B), 0x004E4942) + bytes(B)
open(dst, 'wb').write(out); print(dst, len(out))

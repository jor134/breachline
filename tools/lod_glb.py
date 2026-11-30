#!/usr/bin/env python3
"""Level-of-detail triangle lists for the people (models/chars, models/civ): for each glb, a .lod file beside it.
  gcc -O2 -o /tmp/qem tools/qem.c -lm
  python3 -I tools/lod_glb.py public/models/chars/swat.glb ...
Each primitive is simplified twice with tools/qem.c in 'keep' mode (a collapse lands on one of an edge's two ends, so every point
left is one of the model's own and keeps its texture coordinates, normals and skin weights) with its seams locked (a point split
in two for two textures keeps both halves, so no crack opens). Only new triangle lists are written: the game draws them over the
model's own vertices (js/chars.js). Levels: 1 about 30% of the triangles, 2 about 16% (at least 1500 per piece, so hair and faces hold their shape).
File: uint32 header length, the JSON header {"prims": [[mesh, primitive, n1, n2, bytes per index], ...]}, padded to 4 bytes,
then for each primitive its level 1 and level 2 indices."""
import sys, json, struct, subprocess, os, tempfile
import numpy as np

QEM = '/tmp/qem'; LEVELS = (0.3, 0.16)
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}

def simplify(P, I, target):
    # lock the seams: points that sit where another vertex of this primitive also sits
    key = np.round(P * 1e5).astype(np.int64); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); lock = (cnt[inv.reshape(-1)] > 1).astype(np.uint8)
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, 'in.bin'), os.path.join(d, 'out.bin')
        open(a, 'wb').write(struct.pack('<ii', len(P), len(I)) + P.astype(np.float64).tobytes() + I.astype(np.int32).tobytes() + lock.tobytes())
        subprocess.run([QEM, a, b, str(int(target)), 'keep', 'lock'], check=True, capture_output=True)
        o = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', o[:8]); off = 8 + nv * 24
        T = np.frombuffer(o, np.int32, nt * 3, off).reshape(-1, 3); src = np.frombuffer(o, np.int32, nv, off + nt * 12)
        return src[T]   # back to the model's own vertex numbers

for path in sys.argv[1:]:
    d = open(path, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); B = d[20 + L + 8:]
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        st = bv.get('byteStride', 0); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); isz = np.dtype(dt).itemsize * n
        if st and st != isz: return np.frombuffer(np.frombuffer(B, np.uint8, a['count'] * st, o).reshape(a['count'], st)[:, :isz].tobytes(), dt).reshape(a['count'], n)
        return np.frombuffer(B, dt, a['count'] * n, o).reshape(a['count'], n)
    head, blobs, t0, t1, t2 = [], [], 0, 0, 0
    for mi, me in enumerate(j['meshes']):
        for pi, pr in enumerate(me['primitives']):
            if 'indices' not in pr or pr.get('mode', 4) != 4: continue
            P = acc(pr['attributes']['POSITION']).astype(np.float64); I = acc(pr['indices']).reshape(-1, 3).astype(np.int64); n = len(I)
            if n < 300: continue   # small pieces stay as they are at every distance
            l1 = simplify(P, I, n * LEVELS[0]); l2 = simplify(P, I, max(n * LEVELS[1], min(n * LEVELS[0], 1500)))
            w = 2 if len(P) < 65536 else 4; dt = np.uint16 if w == 2 else np.uint32
            head.append([mi, pi, int(l1.size), int(l2.size), w]); blobs += [l1.astype(dt).tobytes(), l2.astype(dt).tobytes()]
            t0 += n; t1 += len(l1); t2 += len(l2)
    hj = json.dumps({'prims': head}, separators=(',', ':')).encode(); hj += b' ' * ((4 - (len(hj) + 4) % 4) % 4)
    body = b''
    for bl in blobs: body += bl + b'\0' * ((4 - len(bl) % 4) % 4)
    out = path[:-4] + '.lod'; open(out, 'wb').write(struct.pack('<I', len(hj)) + hj + body)
    print(out, t0, '->', t1, '->', t2, 'triangles,', round((4 + len(hj) + len(body)) / 1e3), 'kB')

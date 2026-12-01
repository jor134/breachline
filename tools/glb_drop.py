#!/usr/bin/env python3
"""Take triangles out of a baked glb: those of one material whose middles lie inside a box (their indices collapsed to one
vertex, so nothing is drawn and the file keeps its layout).
  python3 -I tools/glb_drop.py in.glb out.glb glass x0 x1 y0 y1 z0 z1
The bank: the model's own glass inside the hall (the patterned panes of the booths and counters), so their openings stand open."""
import sys, json, struct
import numpy as np
src, dst, MAT = sys.argv[1:4]; x0, x1, y0, y1, z0, z1 = map(float, sys.argv[4:10])
b = bytearray(open(src, 'rb').read()); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); base = 20 + n + 8
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5122: np.int16, 5120: np.int8, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def view(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; nc = NC[a['type']]; o = base + bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0); isz = np.dtype(dt).itemsize * nc
    return a, dt, nc, o, st, isz
mats = {i for i, m in enumerate(j['materials']) if m.get('name') == MAT}; gone = 0
for nd in j['nodes']:
    if 'mesh' not in nd: continue
    S = np.array(nd.get('scale', [1, 1, 1])); T = np.array(nd.get('translation', [0, 0, 0]))
    for p in j['meshes'][nd['mesh']]['primitives']:
        if p.get('material') not in mats: continue
        a, dt, nc, o, st, isz = view(p['attributes']['POSITION'])
        P = (np.frombuffer(bytes(b[o:o + a['count'] * (st or isz)]), np.uint8).reshape(a['count'], st or isz)[:, :isz].copy().view(dt).reshape(a['count'], nc).astype(np.float64) if st and st != isz else np.frombuffer(bytes(b[o:o + a['count'] * isz]), dt).reshape(a['count'], nc).astype(np.float64))
        if a.get('normalized'): P = P / {np.int16: 32767, np.int8: 127, np.uint16: 65535, np.uint8: 255}[dt]
        P = P * S + T
        ia, idt, _, io, _, iisz = view(p['indices'])
        I = np.frombuffer(bytes(b[io:io + ia['count'] * iisz]), idt).reshape(-1, 3).copy(); c = P[I].mean(1)
        hit = (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1) & (c[:, 2] > z0) & (c[:, 2] < z1)
        if hit.any(): I[hit] = I[hit][:, :1]; gone += int(hit.sum()); b[io:io + ia['count'] * iisz] = I.astype(idt).tobytes()
open(dst, 'wb').write(b); print(gone, 'triangles taken out')

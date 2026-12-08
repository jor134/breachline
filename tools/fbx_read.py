# Minimal reader for binary FBX (Mixamo's exports): the node tree, with arrays decoded. Enough to pull out meshes, the skeleton,
# skin clusters, animation curves and embedded textures without any 3D package.
import struct, zlib
import numpy as np

class Node:
    __slots__ = ('name', 'props', 'kids')
    def __init__(self, name, props, kids): self.name, self.props, self.kids = name, props, kids
    def find(self, name): return next((k for k in self.kids if k.name == name), None)
    def all(self, name): return [k for k in self.kids if k.name == name]
    def __repr__(self): return 'Node(%s, %d props, %d kids)' % (self.name, len(self.props), len(self.kids))

AT = {b'f': ('<f4', 4), b'd': ('<f8', 8), b'l': ('<i8', 8), b'i': ('<i4', 4), b'b': ('?', 1)}

def read(path):
    d = open(path, 'rb').read()
    assert d[:20] == b'Kaydara FBX Binary  '
    ver = struct.unpack_from('<I', d, 23)[0]
    big = ver >= 7500
    hdr, fmt = (25, '<QQQ') if big else (13, '<III')
    def prop(o):
        t = d[o:o + 1]; o += 1
        if t == b'Y': return struct.unpack_from('<h', d, o)[0], o + 2
        if t == b'C': return d[o] != 0, o + 1
        if t == b'I': return struct.unpack_from('<i', d, o)[0], o + 4
        if t == b'F': return struct.unpack_from('<f', d, o)[0], o + 4
        if t == b'D': return struct.unpack_from('<d', d, o)[0], o + 8
        if t == b'L': return struct.unpack_from('<q', d, o)[0], o + 8
        if t in (b'S', b'R'):
            n = struct.unpack_from('<I', d, o)[0]; raw = d[o + 4:o + 4 + n]
            return (raw.decode('utf-8', 'replace') if t == b'S' else raw), o + 4 + n
        if t.lower() in AT and t.islower():
            n, enc, clen = struct.unpack_from('<III', d, o); o += 12; raw = d[o:o + clen]
            if enc == 1: raw = zlib.decompress(raw)
            dt, sz = AT[t]
            return np.frombuffer(raw, dtype=dt, count=n), o + clen
        raise ValueError('prop type %r at %d' % (t, o))
    def node(o):
        end, n, plen = struct.unpack_from(fmt, d, o)
        if end == 0: return None, o + hdr
        nl = d[o + hdr - 1 if False else o + (24 if big else 12)]
        name = d[o + (25 if big else 13):o + (25 if big else 13) + nl].decode()
        p = o + (25 if big else 13) + nl; props = []
        for _ in range(n): v, p = prop(p); props.append(v)
        p0 = p; kids = []
        while p < end:
            k, p = node(p)
            if k is None: break
            kids.append(k)
        return Node(name, props, kids), end
    top = []; o = 27
    while o < len(d) - 13:
        k, o = node(o)
        if k is None: break
        top.append(k)
    return Node('root', [], top)

def p70(n):
    out = {}
    pp = n.find('Properties70')
    if pp:
        for p in pp.all('P'): out[p.props[0]] = p.props[4:]
    return out

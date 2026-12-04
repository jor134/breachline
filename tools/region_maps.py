# The mission selector's maps (js/game.js): the world and one zoomed map per region, drawn as a grid of green dots on land,
# equirectangular, 944 x 357 (the board's map box). Land comes from Natural Earth's 1:50m land outline (public domain).
#   usage: python3 tools/region_maps.py ne_50m_land.geojson public/img
# Keep REGIONS in step with REGIONS in js/game.js: id: (west lon, east lon, top lat, bottom lat).
import sys, json
from PIL import Image, ImageDraw
W, H = 944, 357
REGIONS = {
    'world': (-180, 180, 78, -58),
    'na': (-128, -62, 50.5, 25.5),
    'sa': (-90, -30, -16.7, -39.3),
    'eu': (-8, 20, 56.3, 45.7),
    'as': (95, 135, 33.6, 18.4),
}
# dot spacing in pixels and dot radius: the world keeps its old look, the zoomed maps are finer
DOT = {'world': (6.55, 2.3)}
feats = json.load(open(sys.argv[1]))['features']
rings = []
for f in feats:
    g = f['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for p in polys: rings.append(p)
for rid, (w, e, n, s) in REGIONS.items():
    k = 4
    mask = Image.new('L', (W * k, H * k), 0); md = ImageDraw.Draw(mask)
    to = lambda lon, lat: ((lon - w) / (e - w) * W * k, (n - lat) / (n - s) * H * k)
    for p in rings:
        xs = [c[0] for c in p[0]]; ys = [c[1] for c in p[0]]
        if max(xs) < w - 1 or min(xs) > e + 1 or max(ys) < s - 1 or min(ys) > n + 1: continue
        md.polygon([to(*c) for c in p[0]], fill=255)
        for hole in p[1:]: md.polygon([to(*c) for c in hole], fill=0)
    step, rad = DOT.get(rid, (7.0, 2.2))
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img); px = mask.load()
    y = step / 2
    while y < H:
        x = step / 2
        while x < W:
            if px[int(x * k), int(y * k)]: d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=(110, 255, 150, 255))
            x += step
        y += step
    name = 'worldmap.png' if rid == 'world' else 'map-' + rid + '.png'
    img.save(sys.argv[2] + '/' + name, optimize=True); print(name, img.size)

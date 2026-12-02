# Container skins for the terminal, cut from the photo atlas in "Apocalypse Scene. Shipping container port" by vork0n (CC BY 4.0).
# One 2048x2048 JPEG, eight rows of 256 px, one per container colour. Each row: the long side (0..1280), the door end (1280..1536),
# then the side again squeezed for the roof (1536..2048). The source photos are mirrored, so every crop is flipped back.
# Shipping-line names and a web address are painted out by copying plain corrugation over them.
# Also writes fence.png (the chain-link) and grime.png (a yard oil/dirt patch) next to it.
#   python3 -I tools/container_tex.py port.glb public/models/props/containers.jpg
import sys, json, struct, io
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[20 + n + 8:]
def image_of(name):
    mat = next(m for m in j['materials'] if m.get('name') == name)
    img = j['images'][j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    v = j['bufferViews'][img['bufferView']]; o = v.get('byteOffset', 0)
    return Image.open(io.BytesIO(B[o:o + v['byteLength']]))
A = image_of('container').convert('RGB')

def patch(im, box, src_x):
    # copy a plain stretch of the same panel (same rows) over box, so ribs line up
    x0, y0, x1, y1 = box; im.paste(im.crop((src_x, y0, src_x + x1 - x0, y1)), (x0, y0))
    return im

# long sides (x0, y0, x1, y1 in the source atlas)
maroon = patch(A.crop((14, 14, 478, 212)).copy(), (360, 10, 462, 190), 120)
pale = A.crop((502, 14, 990, 212))
red = patch(A.crop((14, 240, 740, 386)).copy(), (650, 70, 722, 140), 420)
light = patch(A.crop((168, 402, 740, 543)).copy(), (440, 40, 540, 140), 200)
light = patch(light, (440, 100, 572, 141), 200)
light = patch(light, (380, 118, 445, 141), 100)
orange = A.crop((6, 568, 494, 686))
navy = patch(A.crop((560, 562, 1012, 718)).copy(), (380, 20, 452, 150), 150)
r_, g_, b_ = light.split()
green = ImageEnhance.Brightness(Image.merge('RGB', (r_, b_, g_))).enhance(0.5)
grey = ImageEnhance.Color(light).enhance(0.15)
grey = ImageEnhance.Brightness(grey).enhance(0.7)
SIDES = [maroon, pale, red, light, orange, navy, green, grey]

# door ends
DOORS = [A.crop((488, 802, 588, 905)), A.crop((24, 396, 154, 545)), A.crop((385, 695, 483, 798)), A.crop((697, 728, 772, 815)),
         A.crop((18, 722, 135, 858)), A.crop((940, 728, 1015, 815)), A.crop((617, 822, 695, 912)), ImageEnhance.Color(A.crop((940, 728, 1015, 815))).enhance(0.2)]

out = Image.new('RGB', (2048, 2048))
for i, (s, dr) in enumerate(zip(SIDES, DOORS)):
    y = i * 256
    s = ImageOps.mirror(s)
    out.paste(s.resize((1280, 248), Image.LANCZOS), (0, y + 4))
    out.paste(ImageOps.mirror(dr).resize((256, 248), Image.LANCZOS), (1280, y + 4))
    out.paste(s.resize((512, 248), Image.LANCZOS), (1536, y + 4))
    # 4 px of each row's own edge above and below, so mipmaps don't pull in the next colour
    for x0, x1 in ((0, 1280), (1280, 1536), (1536, 2048)):
        out.paste(out.crop((x0, y + 4, x1, y + 5)).resize((x1 - x0, 4)), (x0, y))
        out.paste(out.crop((x0, y + 251, x1, y + 252)).resize((x1 - x0, 4)), (x0, y + 252))
out.save(dst, quality=82, optimize=True)
print(dst, len(open(dst, 'rb').read()))

import os
here = os.path.dirname(dst)
def unmagenta(im, fill):
    # the clear parts are magenta underneath; filtering would bleed it into the edges, so give them a neutral colour
    bg = Image.new('RGBA', im.size, fill + (0,)); a = im.getchannel('A'); bg.paste(im, mask=a.point(lambda x: 255 if x > 8 else 0)); bg.putalpha(a); return bg
unmagenta(image_of('grid').convert('RGBA'), (150, 152, 150)).resize((512, 512), Image.LANCZOS).save(os.path.join(here, 'fence.png'), optimize=True)
g = unmagenta(image_of('decal').convert('RGBA'), (45, 40, 34)).resize((512, 256), Image.LANCZOS)
g.putalpha(g.getchannel('A').point(lambda a: int(a * 0.67)))
g.save(os.path.join(here, 'grime.png'), optimize=True)
for f in ('fence.png', 'grime.png'): print(f, os.path.getsize(os.path.join(here, f)))

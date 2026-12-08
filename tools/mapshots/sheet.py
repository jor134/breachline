import sys, glob, re
from PIL import Image, ImageDraw
mid = sys.argv[1]; fs = sorted([f for f in glob.glob('/tmp/shot-%s_*.png' % mid) if '_c_' not in f], key=lambda f: int(re.search(r'_(\d+)_', f).group(1)))
w, h = 400, 225; cols = 4; rows = (len(fs) + cols - 1) // cols
sh = Image.new('RGB', (cols * w, rows * h))
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGB').resize((w, h)); d = ImageDraw.Draw(im); d.rectangle([0, 0, w, 16], fill=(0, 0, 0)); d.text((4, 2), f.split('shot-')[1][:-4], fill=(255, 255, 0)); sh.paste(im, ((i % cols) * w, (i // cols) * h))
sh.save('/tmp/shots/sheet_%s.jpg' % mid, quality=85); print(len(fs))

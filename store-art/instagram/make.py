from PIL import Image, ImageDraw, ImageFont, ImageFilter
S = '/home/claude/store-update/shots/'; O = '/home/claude/store-update/insta/'
FB = lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-Black.otf', s)
FS = lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf', s)
def crop45(name, cx, W=1080, H=1350):
    im = Image.open(S + 'screenshot-' + name + '.png').convert('RGB'); h = im.height; w = int(h * W / H)
    x = max(0, min(im.width - w, int(cx - w / 2))); return im.crop((x, 0, x + w, h)).resize((W, H), Image.LANCZOS)
def grad(im, top=0.0, bottom=0.55):
    W, H = im.size; m = Image.new('L', (1, H))
    for y in range(H):
        t = y / H; a = 0
        if t > 1 - bottom: a = int(235 * ((t - (1 - bottom)) / bottom) ** 1.4)
        if t < top: a = max(a, int(245 * (1 - t / top) ** 1.4))
        m.putpixel((0, y), a)
    m = m.resize((W, H)); return Image.composite(Image.new('RGB', (W, H), (6, 7, 9)), im, m)
def text(im, lines, y, size, fill=(245, 245, 240), font=FB, track=0):
    d = ImageDraw.Draw(im)
    for ln in lines:
        d.text((im.width / 2, y), ln, font=font(size), fill=fill, anchor='mm'); y += size * 1.0
    return y
def brand(im):
    d = ImageDraw.Draw(im); d.text((im.width / 2, im.height - 60), "YOU CAN'T HIDE  ·  META QUEST", font=FS(30), fill=(200, 200, 195), anchor='mm')
# cover
c = grad(crop45('club-dance', 1180), bottom=0.62)
y = text(c, ['NEW', 'MISSIONS'], 830, 150)
text(c, ['FOR THE HOLIDAYS'], y + 10, 64, fill=(255, 92, 72))
brand(c); c.save(O + '01_cover.jpg', quality=93)
for i, (n, cx, title, sub) in enumerate([
    ('club-vip', 1300, 'THE NIGHTCLUB', 'A packed dance floor. Nobody knows.'),
    ('stadium-pitch', 1520, 'THE STADIUM', 'Hostages in the VIP suites mid-match.'),
    ('winery-ferment', 1080, 'THE WINERY', 'A sunset party taken over.'),
    ('bank-vault', 1150, 'THE BANK', 'Down two floors to the vault.')], 2):
    im = grad(crop45(n, cx), bottom=0.42)
    y = text(im, [title], 1110, 96)
    text(im, [sub], y + 6, 38, font=FS, fill=(225, 225, 220))
    brand(im); im.save(O + f'0{i}_{n}.jpg', quality=93)
# story 1080x1920: club-vip full height crop + headline
st = Image.open(S + 'screenshot-club-vip.png').convert('RGB'); w = int(1440 * 1080 / 1920); x = 1300 - w // 2
st = grad(st.crop((x, 0, x + w, 1440)).resize((1080, 1920), Image.LANCZOS), top=0.36, bottom=0.45)
text(st, ['NEW MISSIONS'], 250, 120); text(st, ['NIGHTCLUB · STADIUM · WINERY · BANK'], 360, 42, font=FS, fill=(225, 225, 220))
text(st, ['Play them over the holidays'], 1560, 56, font=FS); text(st, ["YOU CAN'T HIDE"], 1680, 96); text(st, ['ON META QUEST'], 1780, 42, font=FS, fill=(255, 92, 72))
st.save(O + 'story_1080x1920.jpg', quality=93)

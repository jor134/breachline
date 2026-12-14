import cv2, numpy as np, sys
def grade(src, dst, lift=1.0):
    im = cv2.imread(src)
    h, w = im.shape[:2]
    lut = np.clip(np.clip((np.arange(256) / 255 - 0.02) * 1.12 * lift, 0, 1) ** 0.92 * 255, 0, 255).astype(np.uint8)
    im = cv2.LUT(im, lut)
    small = cv2.resize(im, (w // 4, h // 4))
    hi = cv2.subtract(small, (150, 150, 150, 0))
    hi = cv2.GaussianBlur(hi, (0, 0), w / 250)
    hi = cv2.resize(hi, (w, h))
    im = cv2.addWeighted(im, 1, hi, 0.6, 0)
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    v = (1 - 0.35 * np.clip(d - 0.6, 0, 1) ** 1.5).astype(np.float32)
    im = (im.astype(np.float32) * v[..., None]).astype(np.uint8)
    cv2.imwrite(dst, im)
for a in sys.argv[1:]:
    n, l = (a.split(':') + ['1'])[:2]
    grade(f'raw-{n}.png', f'screenshot-{n}.png', float(l))
    print(n)

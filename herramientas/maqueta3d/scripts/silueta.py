import sys, json, numpy as np
from PIL import Image, ImageDraw
src = sys.argv[1]; out = sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
xs_s = np.r_[150:820, 1870:2420]
X = np.arange(W).astype(np.float32)
sky = np.zeros_like(im)
for y in range(0, 1000):
    for c in range(3):
        p = np.polyfit(xs_s, im[y, xs_s, c], 2); sky[y, :, c] = np.polyval(p, X)
d = np.linalg.norm(im[:1000] - sky[:1000], axis=2)
L = im[:1000] @ np.array([.299,.587,.114]); gx = np.abs(np.diff(L, axis=1, prepend=L[:, :1])); gy = np.abs(np.diff(L, axis=0, prepend=L[:1]))
tex = gx + gy
cand = (d > 16) | (tex > 22)
def rango(x0, x1):
    xl = np.full(1000, -1); xr = np.full(1000, -1)
    for y in range(40, 1000):
        row = cand[y, x0:x1].astype(int)
        run = np.convolve(row, np.ones(3, int), 'valid')
        idx = np.nonzero(run == 3)[0]
        if len(idx): xl[y], xr[y] = x0 + idx[0], x0 + idx[-1] + 2
    return xl, xr
res = {}
for name, (x0, x1) in {'t1': (860, 1468), 't2': (1470, 1850)}.items():
    xl, xr = rango(x0, x1)
    res[name] = {'xl': xl.tolist(), 'xr': xr.tolist()}
json.dump(res, open(out + '.json', 'w'))
base = Image.open(src).convert('RGB'); dr = ImageDraw.Draw(base)
for name, c in [('t1', (255, 60, 140)), ('t2', (60, 255, 200))]:
    xl, xr = np.array(res[name]['xl']), np.array(res[name]['xr'])
    pts_l = [(int(xl[y]), y) for y in range(40, 1000) if xl[y] >= 0]
    pts_r = [(int(xr[y]), y) for y in range(40, 1000) if xr[y] >= 0]
    dr.line(pts_l, fill=c, width=2); dr.line(pts_r, fill=c, width=2)
base.save(out + '.jpg', quality=88)

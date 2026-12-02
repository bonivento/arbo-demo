import sys, json, numpy as np
from PIL import Image, ImageDraw
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
L = im @ np.array([.299,.587,.114], np.float32)
# Sobel
P = np.pad(L, 1, mode='edge')
gx = (P[:-2,2:] + 2*P[1:-1,2:] + P[2:,2:]) - (P[:-2,:-2] + 2*P[1:-1,:-2] + P[2:,:-2])
gy = (P[2:,:-2] + 2*P[2:,1:-1] + P[2:,2:]) - (P[:-2,:-2] + 2*P[:-2,1:-1] + P[:-2,2:])
mag = np.hypot(gx, gy)
cfg = json.loads(sys.argv[2])
m = Image.new('L', (L.shape[1], L.shape[0]), 0); ImageDraw.Draw(m).polygon([tuple(p) for p in cfg['poly']], fill=1)
ys, xs = np.nonzero(np.asarray(m)); w = mag[ys, xs]; k = w > np.percentile(w, 60)
xs, ys, w = xs[k].astype(float), ys[k].astype(float), w[k]
ex, ey = -gy[ys.astype(int), xs.astype(int)], gx[ys.astype(int), xs.astype(int)]   # dirección del borde
en = np.hypot(ex, ey) + 1e-6; ex, ey = ex/en, ey/en
xc = cfg['xc']; P8 = cfg.get('pot', 16)
def score(xv, yv, ret=False):
    dx, dy = xv - xs, yv - ys; dn = np.hypot(dx, dy) + 1e-6
    c = np.abs((ex*dx + ey*dy) / dn) ** P8
    yc = yv + (ys - yv) * (xc - xv) / (xs - xv)
    b = np.round(yc).astype(int); ok = (b > 0) & (b < 3000)
    h = np.bincount(b[ok], weights=(w*c)[ok], minlength=3000)
    h = np.convolve(h, [.25,.5,.25], mode='same')
    s = (h**2).sum() / (h.sum()**2 + 1e-9)
    return (s, h) if ret else s
best = max((score(xv, yv), xv, yv) for xv in np.linspace(*cfg['xv'], cfg.get('nx',50)) for yv in np.linspace(*cfg['yv'], cfg.get('ny',40)) if abs(xv-xc) > 60)
s, xv, yv = best
for it in range(4):
    dx = (cfg['xv'][1]-cfg['xv'][0]) / cfg.get('nx',50) / 3**it; dy = (cfg['yv'][1]-cfg['yv'][0]) / cfg.get('ny',40) / 3**it
    s, xv, yv = max((score(xv+i*dx, yv+j*dy), xv+i*dx, yv+j*dy) for i in range(-3,4) for j in range(-3,4) if abs(xv+i*dx-xc) > 60)
s, h = score(xv, yv, True)
pk = [i for i in range(12, len(h)-12) if h[i] == h[i-10:i+11].max() and h[i] > h.max()*0.15]
print(json.dumps({'vp': [round(xv,1), round(yv,1)], 'score': round(s*1e3,4), 'picos': pk, 'fuerza': [round(float(h[i]/h.max()),2) for i in pk]}))

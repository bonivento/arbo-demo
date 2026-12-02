import sys, json, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
L = im @ np.array([.299,.587,.114], np.float32)
gy = np.zeros_like(L); gy[1:-1] = (L[2:] - L[:-2]) / 2          # gradiente vertical
def region_pts(poly):
    from PIL import ImageDraw
    m = Image.new('L', (L.shape[1], L.shape[0]), 0); ImageDraw.Draw(m).polygon(poly, fill=1)
    m = np.asarray(m).astype(bool)
    ys, xs = np.nonzero(m)
    w = np.abs(gy[ys, xs]); thr = np.percentile(w, 70)
    k = w > thr
    return xs[k].astype(np.float64), ys[k].astype(np.float64), w[k].astype(np.float64)
def score(xs, ys, w, xv, yv, xc):
    yc = yv + (ys - yv) * (xc - xv) / (xs - xv)
    b = np.round(yc).astype(int); ok = (b > 0) & (b < 3000)
    h = np.bincount(b[ok], weights=w[ok], minlength=3000)
    hs = np.convolve(h, [.25,.5,.25], mode='same')
    return (hs**2).sum() / (hs.sum()**2 + 1e-9), hs
cfg = json.loads(sys.argv[2])
xs, ys, w = region_pts([tuple(p) for p in cfg['poly']])
xc = cfg['xc']
best = None
for xv in np.concatenate([np.linspace(cfg['xv'][0], cfg['xv'][1], cfg.get('nx', 60))]):
    for yv in np.linspace(cfg['yv'][0], cfg['yv'][1], cfg.get('ny', 50)):
        if abs(xv - xc) < 50: continue
        s, _ = score(xs, ys, w, xv, yv, xc)
        if best is None or s > best[0]: best = (s, xv, yv)
# refinamiento local
s0, xv, yv = best
for it in range(3):
    dx = (cfg['xv'][1]-cfg['xv'][0]) / cfg.get('nx',60) / (3**it); dy = (cfg['yv'][1]-cfg['yv'][0]) / cfg.get('ny',50) / (3**it)
    cand = [(score(xs, ys, w, xv+i*dx, yv+j*dy, xc)[0], xv+i*dx, yv+j*dy) for i in range(-3,4) for j in range(-3,4) if abs(xv+i*dx-xc)>50]
    s0, xv, yv = max(cand)
s, hs = score(xs, ys, w, xv, yv, xc)
# picos
pk = [i for i in range(8, len(hs)-8) if hs[i] == hs[i-6:i+7].max() and hs[i] > hs.max()*0.12]
print(json.dumps({'vp': [round(xv,1), round(yv,1)], 'score': s, 'picos': pk, 'fuerza': [round(float(hs[i]/hs.max()),2) for i in pk]}))

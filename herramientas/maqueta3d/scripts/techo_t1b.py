import sys, json, numpy as np
from PIL import Image, ImageDraw
src = sys.argv[1]; out = sys.argv[2]
img = Image.open(src).convert('RGB'); im = np.asarray(img).astype(np.float32)
L = im @ np.array([.299,.587,.114])
skyL = np.median(L[:, 1458:1476], axis=1)
s = np.full(1470, np.nan)
for x in range(1094, 1466):
    col = np.abs(L[40:1000, x] - skyL[40:1000]) > 28
    run = np.convolve(col.astype(int), np.ones(5, int), 'valid')
    idx = np.nonzero(run >= 5)[0]
    if len(idx): s[x] = 40 + idx[0]
# limpieza: mediana 7 y luego mínimo 3 (envolvente superior)
m = s.copy()
for x in range(1097, 1463):
    w = s[x-3:x+4]; w = w[~np.isnan(w)]
    if len(w): m[x] = np.median(w)
e = m.copy()
for x in range(1096, 1464):
    w = m[x-1:x+2]; w = w[~np.isnan(w)]
    if len(w): e[x] = w.min()
json.dump({int(x): (None if np.isnan(e[x]) else float(e[x])) for x in range(1094, 1466)}, open(out + '.json', 'w'))
dr = ImageDraw.Draw(img); pts = [(x, e[x]) for x in range(1094, 1466) if not np.isnan(e[x])]
dr.line(pts, fill=(255, 40, 140), width=2)
img.crop((1060, 60, 1480, 700)).resize((630, 960)).save(out + '.jpg', quality=88)
print('corner', e[1094:1102])

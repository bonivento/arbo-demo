import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = sys.argv[1]; out = sys.argv[2]
img = Image.open(src).convert('RGB')
im = np.asarray(img).astype(np.float32)
L = im @ np.array([.299,.587,.114])
Lb = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)
gx = np.abs(np.diff(Lb, axis=1, prepend=Lb[:, :1])); gy = np.abs(np.diff(Lb, axis=0, prepend=Lb[:1]))
tex = gx + gy
s = {}
for x in range(1080, 1466):
    col = (tex[40:1000, x-1:x+2].max(1) > 7)
    run = np.convolve(col.astype(int), np.ones(6, int), 'valid')
    idx = np.nonzero(run >= 5)[0]
    s[x] = int(40 + idx[0]) if len(idx) else None
json.dump(s, open(out + '.json', 'w'))
dr = ImageDraw.Draw(img); pts = [(x, y) for x, y in s.items() if y is not None]
dr.line(pts, fill=(255, 40, 140), width=2)
img.crop((1060, 60, 1480, 700)).resize((630, 960)).save(out + '.jpg', quality=88)

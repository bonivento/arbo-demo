import sys, json, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
mx, mn = im.max(2), im.min(2); lum = im @ np.array([.299,.587,.114]); sat = (mx - mn)
W = lum - 2.2*sat
x0, x1, y0, y1 = map(int, sys.argv[2:6])
p = W[y0:y1, x0:x1].mean(1)
p = p - np.convolve(p, np.ones(41)/41, mode='same')
pk = [y0+i for i in range(15, len(p)-15) if p[i] == p[i-14:i+15].max() and p[i] > 4]
print(json.dumps(pk)); print(json.dumps(np.diff(pk).tolist()))

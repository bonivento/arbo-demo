import sys, json
from PIL import Image, ImageDraw
cfg = json.loads(open(sys.argv[2]).read())
im = Image.open(sys.argv[1]).convert('RGB'); d = ImageDraw.Draw(im)
for t in cfg['torres']:
    for k in range(t['n'] + 1):
        y = t['y0'] + t['h'] * k
        # cara cercana: horizontal desde xl hasta la esquina
        d.line([(t['xl'], y + t.get('sl', 0) * (t['xl'] - t['xc'])), (t['xc'], y)], fill=(255, 40, 120), width=2)
        if 'vp' in t:
            xv, yv = t['vp']; xr = t['xr']
            yr = yv + (y - yv) * (xr - xv) / (t['xc'] - xv)
            d.line([(t['xc'], y), (xr, yr)], fill=(40, 255, 200), width=2)
im.save(sys.argv[3], quality=90)

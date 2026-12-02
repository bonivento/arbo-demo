import sys, json, numpy as np
from PIL import Image, ImageDraw
src, outdir = sys.argv[1], sys.argv[2]
img = Image.open(src).convert('RGB'); im = np.asarray(img).astype(np.float32); H, W, _ = im.shape
HOR = 1150.0; VPX = 2010.0
r, g, b = im[..., 0], im[..., 1], im[..., 2]
foll = (g > r * 1.02) & (g > b * 0.95) & (r < 175)
foll |= (r + g + b) < 120
foll[:930] = False
from PIL import ImageFilter
fm = Image.fromarray((foll * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(5))
foll = np.asarray(fm) > 150          # quita manchas pequeñas (matas de balcón), deja palmeras sólidas
fm2 = Image.fromarray((foll * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))
foll = np.asarray(fm2) > 90          # cierra huecos dentro de las palmeras
ids = np.zeros((H, W), np.uint8); tor = np.zeros((H, W), np.uint8)
yy = np.arange(H, dtype=np.float32)
# ---------------- TORRE 1 ----------------
t = json.load(open(sys.argv[3]))           # contorno del techo (techo1b.json)
s = np.full(W, np.nan)
for k, v in t.items():
    if v is not None: s[int(k)] = v
# rellenar el pico del núcleo gris por interpolación
orig = s.copy()
for x in range(1100, 1462):
    if np.isnan(orig[x]): continue
    izq = np.nanmin(orig[x-14:x-1]); der = np.nanmin(orig[x+2:x+15])
    if orig[x] > max(izq, der) + 30:      # columna mucho más baja que ambos lados: pico falso
        s[x] = np.nan
xs = np.arange(W); ok = ~np.isnan(s); rng = (xs >= 1094) & (xs <= 1465)
s[rng & ~ok] = np.interp(xs[rng & ~ok], xs[ok], s[ok])
CX, BL1, Y0, FH1, TOP1 = 1092, 975, 149.0, 48.7, 21
s[CX:1094] = s[1094]
s_c = float(np.median(s[1094:1100]))
XR1 = 1452
def piso_t1(k): return TOP1 - k          # k=0 franja superior
for x in range(BL1, XR1 + 1):
    if x < CX:
        top = 95.0; f = lambda yc: yc
    else:
        top = s[x]; f = lambda yc, x=x: HOR - (HOR - s[x]) * (HOR - yc) / (HOR - s_c)
    lines = [f(Y0 + FH1 * k) for k in range(21)]
    for k in range(20):
        a, b2 = int(np.ceil(max(lines[k], top))), int(np.ceil(lines[k + 1]))
        ids[a:b2, x] = piso_t1(k); tor[a:b2, x] = 1
    a = int(np.ceil(lines[20])); ids[a:1250, x] = 1; tor[a:1250, x] = 1   # lobby doble altura
# ---------------- TORRE 2 ----------------
sil = json.load(open(sys.argv[4]))['t2']
xl, xr = np.array(sil['xl']), np.array(sil['xr'])
Y2, FH2, XC2, TOP2 = 441.0 - 47.92 * 6, 47.92, 1712, 23
VPX2 = 3260.0   # 153.5 = base de la corona
lineas2 = [Y2 + FH2 * j for j in range(22)]               # 153.5 … 1159.8
def nivel_t2(j):                                          # j: franja desde arriba
    if j <= 1: return TOP2                                # corona de vidrio (doble)
    return TOP2 - (j - 1)
for y in range(110, 1250):
    yl = xl[min(y, 999)] if y < 1000 else xl[999]; yr = xr[min(y, 999)] if y < 1000 else xr[999]
    if yl < 0: continue
    for x in range(int(yl), int(yr) + 1):
        if x < XC2: yc = y
        else: yc = HOR - (HOR - y) * (VPX2 - XC2) / (VPX2 - x)   # llevar el punto a la esquina
        if yc < Y2 - 40: j = 0
        else:
            j = int(np.floor((yc - Y2) / FH2))
        if j < 0: j = 0
        if j >= 20: lev = 1
        else: lev = nivel_t2(j)
        ids[y, x] = lev; tor[y, x] = 2
# oclusión por palmeras
ids[foll] = 0; tor[foll] = 0
# ---------------- salidas ----------------
rgb = np.zeros((H, W, 3), np.uint8); rgb[..., 0] = ids; rgb[..., 1] = tor
Image.fromarray(rgb).save(f'{outdir}/pisos-2560.png', optimize=True)
Image.fromarray(rgb).resize((1280, 720), Image.NEAREST).save(f'{outdir}/pisos-1280.png', optimize=True)
meta = {'res': [W, H], 'horizonte': HOR, 'torres': {}}
for tt in (1, 2):
    pis = {}
    for lev in sorted(set(ids[tor == tt].tolist())):
        if lev == 0: continue
        ys_, xs_ = np.nonzero((ids == lev) & (tor == tt))
        if len(xs_) < 50: continue
        pis[int(lev)] = {'caja': [int(xs_.min()), int(ys_.min()), int(xs_.max()), int(ys_.max())], 'centro': [round(float(xs_.mean()), 1), round(float(ys_.mean()), 1)], 'px': int(len(xs_))}
    meta['torres'][tt] = pis
json.dump(meta, open(f'{outdir}/pisos.json', 'w'), indent=1)
# verificación visual: contornos
vis = img.copy(); px = vis.load()
for y in range(1, H - 1):
    for x in range(880, 1840):
        v = ids[y, x]
        if v and (ids[y - 1, x] != v or ids[y + 1, x] != v or ids[y, x - 1] != v or ids[y, x + 1] != v):
            px[x, y] = (255, 50, 150) if tor[y, x] == 1 else (50, 255, 210)
vis.save(sys.argv[5], quality=90)
print(json.dumps({t_: sorted(map(int, v.keys())) for t_, v in meta['torres'].items()}))

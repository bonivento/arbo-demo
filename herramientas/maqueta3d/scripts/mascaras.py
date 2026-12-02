import sys, json, numpy as np
from PIL import Image, ImageFilter
src = sys.argv[1]; out = sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
HOR = 1150.0
# --- cielo: color por fila desde márgenes ---
sky = np.zeros((H, 3), np.float32)
for y in range(H):
    cols = np.concatenate([im[y, 250:700], im[y, 1950:2350]])
    sky[y] = np.median(cols, 0)
dist = np.linalg.norm(im - sky[:, None, :], axis=2)
torre = dist > 14
# follaje (palmeras): verde dominante u oscuro saturado
r, g, b = im[..., 0], im[..., 1], im[..., 2]
follaje = ((g > r * 1.03) & (g > b * 0.98) & (r < 170)) | ((r + g + b) < 150)
torre &= ~follaje
torre[1000:] &= True
# limpieza morfológica simple
tm = Image.fromarray((torre * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
torre = np.asarray(tm) > 127
# --- Torre 1 ---
CX = 1092; BL0, BL1 = 885, 975   # lámina "COSTA SERRANA"
Y0, FHp, NB = 149.0, 48.7, 20    # losa superior en la esquina, alto de piso, franjas
def silueta(x0, x1, ymin=60, ymax=900):
    s = np.full(W, np.nan)
    for x in range(x0, x1):
        col = torre[ymin:ymax, x]
        # primer tramo de 4 px seguidos
        run = np.convolve(col.astype(int), np.ones(4, int), 'valid')
        idx = np.nonzero(run == 4)[0]
        if len(idx): s[x] = ymin + idx[0]
    return s
s = silueta(1080, 1470)
# suavizado robusto (mediana 9) y envolvente superior
sv = s.copy()
for x in range(1084, 1466):
    w = s[x-4:x+5]; w = w[~np.isnan(w)]
    if len(w): sv[x] = np.median(w)
s_c = np.nanmedian(sv[CX+2:CX+8])
print('silueta junto a la esquina:', s_c)
ids = np.zeros((H, W), np.uint8); tid = np.zeros((H, W), np.uint8)
yy = np.arange(H)[:, None].astype(np.float32)
# franjas en la cara corta (horizontales) x in [BL1, CX)
for k in range(NB):
    ya, yb = Y0 + FHp * k, Y0 + FHp * (k + 1)
    piso = 21 - k
    sl = slice(BL1, CX)
    m = (yy >= ya) & (yy < yb)
    ids[:, sl][m[:, :1].repeat(CX - BL1, 1) & torre[:, sl]] = piso
# franjas en la fachada larga: contorno del techo escalado hacia el horizonte
xs = np.arange(CX, 1466)
for k in range(NB + 1):
    pass
lines = []
for k in range(NB + 1):
    yc = Y0 + FHp * k
    rho = (HOR - yc) / (HOR - s_c)
    yk = HOR - (HOR - sv[xs]) * rho
    lines.append(yk)
lines = np.array(lines)   # (NB+1, nx)
for i, x in enumerate(xs):
    if np.isnan(sv[x]): continue
    col = torre[:, x]
    for k in range(NB):
        ya, yb = lines[k, i], lines[k + 1, i]
        a, b2 = int(np.ceil(ya)), int(np.ceil(yb))
        seg = col[a:b2]
        ids[a:b2, x][seg] = 21 - k
# podio / lobby (piso 1) bajo la última losa
for x in range(BL1, 1466):
    yb = Y0 + FHp * NB if x < CX else (lines[NB, x - CX] if x - CX < len(xs) else None)
    if yb is None or np.isnan(yb): continue
    a = int(np.ceil(yb)); ids[a:1250, x][torre[a:1250, x]] = 1
tid[ids > 0] = 1
np.save(out + '-ids.npy', ids)
# visualización
base = Image.open(src).convert('RGB')
col = np.zeros((H, W, 3), np.uint8)
pal = np.array([[0,0,0]] + [[(i*67)%255, (i*131+60)%255, (i*199+30)%255] for i in range(1, 40)], np.uint8)
col[...] = pal[ids]
ov = Image.blend(base, Image.fromarray(col), .45)
ov.save(out + '-ov.jpg', quality=88)
json.dump({'s_c': float(s_c)}, open(out + '-meta.json', 'w'))

import sys, os, json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
res = {}
for f in sorted(os.listdir(src)):
    if not f.endswith('.webp'):
        continue
    rgba = Image.open(os.path.join(src, f)).convert('RGBA')
    fondo = Image.new('RGBA', rgba.size, (255, 255, 255, 255))
    im = Image.alpha_composite(fondo, rgba).convert('RGB')          # transparencia → blanco
    a = np.asarray(im).astype(np.int16)
    H, W, _ = a.shape
    # marcador rosado de "Entrada" → blanco
    r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]
    rosa = (r_ > 180) & (r_ - g_ > 55) & (r_ - b_ > 35)
    a[rosa] = 255
    im = Image.fromarray(a.astype(np.uint8))
    x0 = int(W * .40); y0m, y1m, x1m = 26, H - 26, W - 44          # solo el interior de la tarjeta
    reg = a[y0m:y1m, x0:x1m]
    obj = ~((reg.min(2) > 238) & ((reg.max(2) - reg.min(2)) < 12))   # todo lo que no es blanco de la lámina
    # apertura: quita líneas finas (borde/sombra de la tarjeta) para que no se conecten al apartamento
    om = Image.fromarray((obj * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    obj = np.asarray(om) > 127
    h, w = obj.shape
    # componente conectada más grande (4-vecindad) = el apartamento con su sombra
    etiqueta = np.zeros((h, w), np.int32); n = 0; tam = {}
    for y in range(h):
        for x in range(w):
            if obj[y, x] and not etiqueta[y, x]:
                n += 1; c = 0; q = deque([(y, x)]); etiqueta[y, x] = n
                while q:
                    yy, xx = q.popleft(); c += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = yy + dy, xx + dx
                        if 0 <= ny < h and 0 <= nx < w and obj[ny, nx] and not etiqueta[ny, nx]:
                            etiqueta[ny, nx] = n; q.append((ny, nx))
                tam[n] = c
    mayor = max(tam, key=tam.get)
    ys, xs = np.nonzero(etiqueta == mayor)
    ys = ys + y0m
    pad = 4
    box = (int(max(0, x0 + xs.min() - pad)), int(max(0, ys.min() - pad)), int(min(W, x0 + xs.max() + 1 + pad)), int(min(H, ys.max() + 1 + pad)))
    rec = im.crop(box)
    # todo lo que no es la pieza principal se blanquea (restos de texto dentro de la caja)
    full = np.zeros((H, W), bool); full[y0m:y1m, x0:x1m] = (etiqueta == mayor)
    m = full[box[1]:box[3], box[0]:box[2]]
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    arr = np.asarray(rec).copy(); arr[~m] = 255
    rec = Image.fromarray(arr)
    t = np.asarray(rec).astype(np.int16); cont = t.min(2) < 214
    yy, xx = np.nonzero(cont)
    caja2 = (max(0, xx.min() - 3), max(0, yy.min() - 3), min(rec.width, xx.max() + 4), min(rec.height, yy.max() + 4))
    rec = rec.crop(caja2)
    # alfa: forma del apartamento (sin el blanco de la lámina), con borde suave
    tt = np.asarray(rec).astype(np.int16)
    blanco = (tt.min(2) > 240) & ((tt.max(2) - tt.min(2)) < 10)
    mm = Image.fromarray((~blanco * 255).astype(np.uint8))
    # rellenar huecos interiores (paredes blancas): lo que no esté conectado al borde exterior es parte del apartamento
    from PIL import ImageDraw
    rel = Image.new('L', (mm.width + 2, mm.height + 2), 0); rel.paste(mm, (1, 1))
    ImageDraw.floodfill(rel, (0, 0), 128)
    exterior = np.asarray(rel)[1:-1, 1:-1] == 128
    alfa = Image.fromarray((~exterior * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    rec2 = rec.resize((rec.width * 2, rec.height * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=55, threshold=2))
    alfa2 = alfa.resize(rec2.size, Image.LANCZOS)
    rgba2 = rec2.convert('RGBA'); rgba2.putalpha(alfa2)
    nombre = f.replace('.webp', '')
    rgba2.save(os.path.join(out, nombre + '-a.webp'), 'WEBP', quality=90, method=6)
    res[nombre] = {'caja': list(box), 'tam': [rec2.width, rec2.height]}
json.dump(res, open(os.path.join(out, 'recortes-alfa.json'), 'w'), indent=1)
print(json.dumps(res))

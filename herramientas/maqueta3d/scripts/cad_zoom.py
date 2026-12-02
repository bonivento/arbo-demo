# Zoom de una zona del plano con todas las capas en colores + rejilla en METROS (origen 740,540 pt).
# Uso: cad_zoom.py salida.png x0m y0m x1m y1m px_por_metro [textos]
import sys, pymupdf
from PIL import Image, ImageDraw
PDF = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf"
out = sys.argv[1]; x0m, y0m, x1m, y1m, ppm = map(float, sys.argv[2:7]); con_texto = len(sys.argv) > 7
PT = 28.3465; OX, OY = 740, 540
COL = {'A-MURO': (255, 255, 255), 'A-MURO-PATR': (255, 90, 120), 'A-PILA': (255, 170, 50), 'A-PUER': (255, 225, 100), 'A-VENT-PARC': (90, 220, 255),
       'A-MUEB': (130, 255, 130), 'A-PISO-ESCA': (255, 130, 255), 'A-DUCTOS': (255, 120, 90), 'A-PISO': (120, 110, 70), '.': (170, 90, 220), '0': (255, 60, 60), 'A-PROYECCIONES': (60, 160, 90), 'BORDILLO': (255, 255, 255), 'A-COTA-INTE - 100': (70, 140, 255), 'A-PROYECCIONES': (60, 200, 90), 'A-ANOT-TEX1 - 500': (40, 120, 255), 'A-ANOT-TEX1 - 100': (40, 120, 255)}
doc = pymupdf.open(PDF); pg = doc[0]
W, H = int((x1m - x0m) * ppm), int((y1m - y0m) * ppm)
im = Image.new('RGB', (W, H), (16, 22, 32)); d = ImageDraw.Draw(im)
def T(p): return (((p.x - OX) / PT - x0m) * ppm, ((p.y - OY) / PT - y0m) * ppm)
def bez(p0, p1, p2, p3, n=14):
    r = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        x = u**3*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t**3*p3.x; y = u**3*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t**3*p3.y
        r.append((((x - OX) / PT - x0m) * ppm, ((y - OY) / PT - y0m) * ppm))
    return r
clip = pymupdf.Rect(OX + x0m * PT, OY + y0m * PT, OX + x1m * PT, OY + y1m * PT)
for dr in pg.get_drawings():
    r_ = dr['rect']
    if r_.x1 < clip.x0 or r_.x0 > clip.x1 or r_.y1 < clip.y0 or r_.y0 > clip.y1: continue
    col = COL.get(dr.get('layer'))
    if col is None: continue
    for it in dr['items']:
        if it[0] == 'l': d.line([T(it[1]), T(it[2])], fill=col, width=1)
        elif it[0] == 'c': d.line(bez(*it[1:5]), fill=col, width=1)
        elif it[0] == 'qu': q = it[1]; d.polygon([T(q.ul), T(q.ur), T(q.lr), T(q.ll)], outline=col)
        elif it[0] == 're': r = it[1]; d.rectangle([T(r.tl), T(r.br)], outline=col)
if con_texto:
    for b in pg.get_text('words', clip=clip):
        x, y = ((b[0] - OX) / PT - x0m) * ppm, ((b[1] - OY) / PT - y0m) * ppm
        d.text((x, y), b[4], fill=(120, 170, 255))
# rejilla en metros
import math
for xm in range(math.ceil(x0m), int(x1m) + 1):
    X = (xm - x0m) * ppm; d.line([(X, 0), (X, H)], fill=(60, 70, 90) if xm % 5 else (110, 90, 130), width=1); d.text((X + 2, 2), str(xm), fill=(255, 255, 0))
for ym in range(math.ceil(y0m), int(y1m) + 1):
    Y = (ym - y0m) * ppm; d.line([(0, Y), (W, Y)], fill=(60, 70, 90) if ym % 5 else (110, 90, 130), width=1); d.text((2, Y + 2), str(ym), fill=(255, 255, 0))
im.save(out); print(out, im.size)

# Dibuja plan.json sobre fondo oscuro para verificar. Uso: cad_ver.py plan.json salida.png ppm [x0 y0 x1 y1] [capas_crudas]
import sys, json, pymupdf
from PIL import Image, ImageDraw
P = json.load(open(sys.argv[1])); out = sys.argv[2]; ppm = float(sys.argv[3])
x0, y0, x1, y1 = (map(float, sys.argv[4:8]) if len(sys.argv) > 7 else (-1, 0, 40, 23))
crudas = sys.argv[8].split(',') if len(sys.argv) > 8 else []
W, H = int((x1 - x0) * ppm), int((y1 - y0) * ppm)
im = Image.new('RGB', (W, H), (16, 22, 32)); d = ImageDraw.Draw(im, 'RGBA')
T = lambda p: ((p[0] - x0) * ppm, (p[1] - y0) * ppm)
def poli(a, fill=None, outline=None):
    d.polygon([T(p) for p in a['ext']], fill=fill, outline=outline)
    for h in a['huecos']: d.polygon([T(p) for p in h], fill=(16, 22, 32, 255), outline=outline)
if crudas:
    PT = 28.3465; doc = pymupdf.open("/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf")
    for dr in doc[0].get_drawings():
        if dr.get('layer') in crudas:
            for it in dr['items']:
                if it[0] == 'l': d.line([T(((it[1].x - 740) / PT, (it[1].y - 540) / PT)), T(((it[2].x - 740) / PT, (it[2].y - 540) / PT))], fill=(120, 130, 160, 255), width=1)
                elif it[0] == 'qu':
                    q = it[1]; d.polygon([T(((p.x - 740) / PT, (p.y - 540) / PT)) for p in (q.ul, q.ur, q.lr, q.ll)], outline=(160, 120, 220, 255))
for a in P['huella']: poli(a, fill=(60, 70, 60, 90), outline=(90, 200, 120, 255))
for a in P.get('tramas', []): poli(a, fill=(90, 90, 140, 120))
for a in P['escaleras']: poli(a, fill=(160, 80, 160, 120))
for a in P['muros']: poli(a, fill=(245, 245, 245, 255))
for a in P['recintos_cerrados']: poli(a, fill=(120, 120, 120, 255))
for a in P['columnas']: poli(a, fill=(255, 160, 40, 255))
for a in P['antepechos']: poli(a, fill=(255, 80, 110, 255))
for a in P['ductos']: poli(a, fill=(200, 90, 60, 200))
for v in P['vidrios']: d.line([T(v['a']), T(v['b'])], fill=(60, 220, 255, 255), width=max(2, int(ppm * .08)))
for v in P['puertas']: d.line([T(v['a']), T(v['b'])], fill=(255, 230, 80, 255), width=2)
for a in P['aparatos']:
    c = a['caja']; d.rectangle([T(c[:2]), T(c[2:])], outline=(110, 255, 110, 255))
import math
for xm in range(math.ceil(x0), int(x1) + 1):
    X = (xm - x0) * ppm; d.line([(X, 0), (X, 8)], fill=(255, 255, 0, 255)); d.text((X + 2, 8), str(xm), fill=(255, 255, 0, 255)) if xm % (1 if ppm > 50 else 5) == 0 else None
for ym in range(math.ceil(y0), int(y1) + 1):
    Y = (ym - y0) * ppm; d.line([(0, Y), (8, Y)], fill=(255, 255, 0, 255)); d.text((10, Y - 5), str(ym), fill=(255, 255, 0, 255)) if ym % (1 if ppm > 50 else 5) == 0 else None
im.save(out); print(out, im.size)

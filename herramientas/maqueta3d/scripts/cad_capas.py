# Rasteriza capas del PDF para inspección. Uso: cad_capas.py salida.png escala "CAPA1,CAPA2:color" ...
import sys, pymupdf
from PIL import Image, ImageDraw
PDF = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf"
out, esc = sys.argv[1], float(sys.argv[2])
grupos = []
for a in sys.argv[3:]:
    capas, col = a.rsplit(':', 1); grupos.append((set(capas.split(',')), col))
X0, Y0, X1, Y1 = 740, 540, 1870, 1175            # zona del edificio en pt
doc = pymupdf.open(PDF); pg = doc[0]
W, H = int((X1 - X0) * esc), int((Y1 - Y0) * esc)
im = Image.new('RGB', (W, H), (16, 22, 32)); d = ImageDraw.Draw(im)
T = lambda p: ((p.x - X0) * esc, (p.y - Y0) * esc)
def bez(p0, p1, p2, p3, n=12):
    pts = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        pts.append((u**3*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t**3*p3.x, u**3*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t**3*p3.y))
    return [((x - X0) * esc, (y - Y0) * esc) for x, y in pts]
n = 0
for dr in pg.get_drawings():
    for capas, col in grupos:
        if dr.get('layer') in capas or '*' in capas:
            for it in dr['items']:
                if it[0] == 'l': d.line([T(it[1]), T(it[2])], fill=col, width=1)
                elif it[0] == 'c': d.line(bez(*it[1:5]), fill=col, width=1)
                elif it[0] == 'qu':
                    q = it[1]; d.polygon([T(q.ul), T(q.ur), T(q.lr), T(q.ll)], outline=col)
                elif it[0] == 're':
                    r = it[1]; d.rectangle([T(r.tl), T(r.br)], outline=col)
            n += 1; break
im.save(out); print(out, im.size, 'trazos', n)

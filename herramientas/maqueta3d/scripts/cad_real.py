# Render REAL del PDF (como se ve) de una zona en metros, con rejilla. Uso: cad_real.py out.png x0 y0 x1 y1 ppm
import sys, math, pymupdf
from PIL import Image, ImageDraw
out = sys.argv[1]; x0, y0, x1, y1, ppm = map(float, sys.argv[2:7]); PT = 28.3465
doc = pymupdf.open("/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf"); pg = doc[0]
clip = pymupdf.Rect(740 + x0 * PT, 540 + y0 * PT, 740 + x1 * PT, 540 + y1 * PT)
pm = pg.get_pixmap(matrix=pymupdf.Matrix(ppm / PT, ppm / PT), clip=clip, alpha=False)
im = Image.frombytes('RGB', (pm.width, pm.height), pm.samples); d = ImageDraw.Draw(im)
for xm in range(math.ceil(x0), int(x1) + 1):
    X = (xm - x0) * ppm; d.line([(X, 0), (X, im.height)], fill=(255, 210, 210), width=1); d.text((X + 2, 2), str(xm), fill=(200, 0, 0))
for ym in range(math.ceil(y0), int(y1) + 1):
    Y = (ym - y0) * ppm; d.line([(0, Y), (im.width, Y)], fill=(255, 210, 210), width=1); d.text((2, Y + 2), str(ym), fill=(200, 0, 0))
im.save(out); print(out, im.size)

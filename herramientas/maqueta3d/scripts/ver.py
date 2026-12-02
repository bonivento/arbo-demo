# Compone un PNG con alfa sobre el fondo oscuro de la web. Uso: ver.py in.png out.jpg [ancho] [x0 y0 x1 y1 (fracciones)]
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA'); out = sys.argv[2]; ancho = int(sys.argv[3]) if len(sys.argv) > 3 else 1500
if len(sys.argv) > 7:
    x0, y0, x1, y1 = map(float, sys.argv[4:8]); im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
bg = Image.new('RGBA', im.size, (17, 24, 28, 255)); bg.alpha_composite(im)
r = bg.convert('RGB'); r = r.resize((ancho, int(r.height * ancho / r.width)), Image.LANCZOS); r.save(out, quality=90); print(out, r.size)

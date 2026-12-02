"""Capas de la portada viva: deriva del render oficial + mapa de pisos una máscara RGB.
   R = cielo (alfa suave), G = vegetación que se mece (más fuerte arriba, 0 en la base de los troncos),
   B = calzadas de la avenida (por donde pasan los carros).
   Uso: python herramientas/portada_capas.py [--debug salida.jpg]
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OF = os.path.join(RAIZ, 'assets', 'render', 'oficial')

foto = np.asarray(Image.open(os.path.join(OF, 'torres-noche-2560.webp')).convert('RGB')).astype(np.float32)
ids = np.asarray(Image.open(os.path.join(OF, 'pisos-2560.png')).convert('RGB'))
H, W, _ = foto.shape
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
torre = ids[..., 1] > 0


def suave(m, r):
    return np.asarray(Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def minimo(m, r):   # erosión (filtro de mínimo)
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(r))).astype(np.float32) / 255


def maximo(m, r):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r))).astype(np.float32) / 255


# ---------- CIELO: cada columna baja desde arriba mientras el color cambie poco (degradado suave) ----------
bl = np.asarray(Image.fromarray(foto.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)
paso = np.abs(np.diff(bl, axis=0, prepend=bl[:1])).max(-1)
ok = (paso < 3.2) & (yy < 1130)
cont = np.cumprod(ok, axis=0).astype(np.float32)          # cielo continuo desde el borde superior
# color del cielo donde se interrumpe cada columna: los huecos entre hojas con ese color también son cielo
fin = cont.sum(0).astype(int).clip(1, H - 1)
ref = bl[fin - 1, np.arange(W)]                           # (W,3)
cerca = np.abs(bl - ref[None]).max(-1) < 10
hueco = cerca & (yy > 900) & (yy > fin[None]) & (yy < np.minimum(fin[None] + 260, 1130)) & (torre == 0)
cielo = np.maximum(cont, hueco.astype(np.float32))
cielo = maximo(cielo, 3)                       # avanzar 1 px sobre el borde de las torres: el filo antialias de la foto (cielo claro) no deja halo sobre el vídeo
cielo = suave(cielo, 1.4)                      # borde suave ~2-3 px

# ---------- VEGETACIÓN: verdes/amarillos de hojas y siluetas oscuras bajo la línea de árboles ----------
r, g, b = foto[..., 0], foto[..., 1], foto[..., 2]
mx = foto.max(-1); mn = foto.min(-1); sat = (mx - mn) / (mx + 1)
verdoso = (g >= r * .92) & (g > b * 1.05) & (sat > .12)          # hoja iluminada o en sombra
oscuro = (mx < 70) & (yy > 960) & (yy < 1300)                      # copas en sombra / setos
calzada_y = ((yy > 1256) & (yy < 1280)) | ((yy > 1300) & (yy < 1346)) | (yy > 1364)
veg = ((verdoso | oscuro) & (yy > 955) & (yy < 1395)).astype(np.float32)
veg *= 1 - cielo
# fuera: muros/fachada (cálidos o blancos) y la vía
veg[(r > g * 1.08) & (mx > 120)] = 0
veg = minimo(maximo(veg, 3), 3)              # cerrar huequitos
denso = suave(veg, 14)                       # copas grandes = densidad alta; maticas de balcón = baja
veg = np.where(maximo(torre.astype(np.float32), 9) > 0, veg * np.clip((denso - .42) / .15, 0, 1), veg)
veg = suave(veg, 2.0)
# altura sobre el suelo: 0 en la base, 1 en las copas (las puntas de las palmas se mueven más)
suelo = np.where(yy < 1250, 1240.0, 1380.0)
alto = np.clip((suelo - yy) / 220.0, 0, 1) ** .8
setos = ((yy > 1255) & (yy < 1395)).astype(np.float32) * .45      # setos bajos de la avenida: poco
veg = veg * np.maximum(alto, setos)
veg[yy > 1395] = 0

# ---------- CALZADAS: franjas de la avenida (asfalto azulado), menos los setos que quedan delante ----------
calz = (calzada_y & ((b >= g * .97) | (mx > 150))).astype(np.float32)
calz = minimo(maximo(calz, 5), 5)
calz = suave(calz, 1.2) * (1 - np.clip(veg * 2.5, 0, 1))

capas = np.stack([cielo, veg, calz], -1)
im = Image.fromarray(np.clip(capas * 255 + .5, 0, 255).astype(np.uint8))
im.save(os.path.join(OF, 'capas-2560.png'), optimize=True)
im.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(OF, 'capas-1280.png'), optimize=True)
print('capas listas', W, H, 'cielo %.1f%%  veg %.1f%%  calzada %.1f%%' % (cielo.mean() * 100, (veg > .05).mean() * 100, (calz > .5).mean() * 100))

if '--debug' in sys.argv:
    sal = sys.argv[sys.argv.index('--debug') + 1]
    ov = foto * .45 + np.stack([cielo * 255, veg * 255, calz * 255], -1) * .55
    Image.fromarray(np.clip(ov, 0, 255).astype(np.uint8)).resize((1280, 720), Image.LANCZOS).save(sal, quality=88)

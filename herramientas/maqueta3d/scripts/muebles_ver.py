# Verifica y dibuja el amoblado de un apartamento sobre el plano real.
# Uso: muebles_ver.py m3d/muebles/02.json salida.png [ppm]
import sys, json, math, os
import pymupdf
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
from shapely import affinity
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN = json.load(open(os.path.join(BASE, 'm3d', 'plan.json')))
CAT = json.load(open(os.path.join(BASE, 'm3d', 'catalogo.json')))
PDF = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf"
PT = 28.3465

ruta, out = sys.argv[1], sys.argv[2]; ppm = float(sys.argv[3]) if len(sys.argv) > 3 else 110
U = json.load(open(ruta)); pos = str(U['unidad'])[-2:]
unidad = PLAN['unidades'][pos]
def poli(a): return Polygon(a['ext'], a['huecos'])
region = poli(unidad['region'])
obst = unary_union([poli(a) for a in PLAN['muros']] + [poli(a) for a in PLAN['columnas']] + [poli(a) for a in PLAN['antepechos']])
MIRA = {'abajo': 0, 'izquierda': 90, 'arriba': 180, 'derecha': 270}
REDONDOS = {'jacuzzi', 'puff', 'mesa_auxiliar', 'mesa_exterior', 'planta', 'lampara_pie', 'lampara_colgante'}
SIN_CHOQUE = {'alfombra', 'lampara_colgante'}

def rot_de(m):
    if 'rot' in m: return float(m['rot'])
    return MIRA[m.get('mira', 'abajo')]
def frente(m):
    r = math.radians(rot_de(m)); return (-math.sin(r), math.cos(r))
def huella(m):
    c = CAT[m['tipo']]; w = float(m.get('w', c['w'])); d = float(m.get('d', c['d']))
    redondo = m['tipo'] in REDONDOS or m.get('forma') == 'redonda'
    if redondo: return Point(m['x'], m['y']).buffer(w / 2, 24), w, d
    p = Polygon([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)])     # local: frente = +y
    p = affinity.rotate(p, rot_de(m), origin=(0, 0))                                      # shapely: + = antihorario con y hacia arriba = horario en imagen
    return affinity.translate(p, m['x'], m['y']), w, d

avisos = []; items = []
for i, m in enumerate(U.get('muebles', [])):
    if m['tipo'] not in CAT: avisos.append(f"#{i} tipo desconocido: {m['tipo']}"); continue
    h, w, d = huella(m); items.append((i, m, h))
    if m['tipo'] in SIN_CHOQUE: continue
    fuera = h.difference(region.buffer(0.06)).area
    if fuera > 0.05 * h.area + 0.01: avisos.append(f"#{i} {m['tipo']} ({m['x']},{m['y']}): {fuera:.2f} m² FUERA del apartamento")
    ch = h.buffer(-0.025).intersection(obst).area
    if ch > 0.02: avisos.append(f"#{i} {m['tipo']} ({m['x']},{m['y']}): se mete {ch:.2f} m² en un MURO/columna")
for a in range(len(items)):
    for b in range(a + 1, len(items)):
        ia, ma, ha = items[a]; ib, mb, hb = items[b]
        if ma['tipo'] in SIN_CHOQUE or mb['tipo'] in SIN_CHOQUE: continue
        s = ha.buffer(-0.02).intersection(hb.buffer(-0.02)).area
        if s > 0.03: avisos.append(f"#{ia} {ma['tipo']} y #{ib} {mb['tipo']} se SUPERPONEN {s:.2f} m²")
for c in U.get('cuartos', []):
    p = Point(c['x'], c['y'])
    if not region.buffer(0.05).contains(p): avisos.append(f"cuarto '{c['grupo']}' ({c['x']},{c['y']}) está FUERA del apartamento")
    if obst.buffer(0.05).contains(p): avisos.append(f"cuarto '{c['grupo']}' cae sobre un muro")
    for i, m, h in items:
        if m['tipo'] not in SIN_CHOQUE and m['tipo'] != 'planta' and h.buffer(-0.05).contains(p) and m['tipo'] not in ('jacuzzi',):
            avisos.append(f"cuarto '{c['grupo']}' cae encima de #{i} {m['tipo']} (muévelo a piso libre)")

# ---------- dibujo ----------
x0, y0, x1, y1 = unidad['bbox']; x0 -= 0.6; y0 -= 0.6; x1 += 0.6; y1 += 0.6
doc = pymupdf.open(PDF); pg = doc[0]
pm = pg.get_pixmap(matrix=pymupdf.Matrix(ppm / PT, ppm / PT), clip=pymupdf.Rect(740 + x0 * PT, 540 + y0 * PT, 740 + x1 * PT, 540 + y1 * PT), alpha=False)
im = Image.frombytes('RGB', (pm.width, pm.height), pm.samples).convert('RGBA')
ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
T = lambda p: ((p[0] - x0) * ppm, (p[1] - y0) * ppm)
d.polygon([T(p) for p in region.exterior.coords], outline=(0, 120, 255, 255))
for g in (obst.geoms if hasattr(obst, 'geoms') else [obst]):
    if g.intersects(region.buffer(0.5)): d.polygon([T(p) for p in g.exterior.coords], fill=(60, 60, 60, 110))
COL = {'cama': (90, 140, 255), 'sofa': (255, 150, 60), 'cocina': (200, 120, 60), 'closet': (150, 100, 60), 'inodoro': (60, 190, 190), 'lavamanos': (60, 190, 190), 'ducha': (120, 200, 230),
       'jacuzzi': (40, 170, 255), 'alfombra': (200, 180, 120), 'planta': (60, 170, 80), 'comedor': (230, 110, 110), 'barra': (200, 120, 60)}
try: font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 11)
except Exception: font = ImageFont.load_default()
for i, m, h in items:
    c = COL.get(m['tipo'], (190, 110, 200))
    d.polygon([T(p) for p in h.exterior.coords], fill=c + (70 if m['tipo'] == 'alfombra' else 130,), outline=c + (255,))
    fx, fy = frente(m); cx, cy = m['x'], m['y']; L = min(0.45, float(m.get('d', CAT[m['tipo']]['d'])) / 2)
    if m['tipo'] not in REDONDOS and m['tipo'] != 'alfombra':
        d.line([T((cx, cy)), T((cx + fx * L, cy + fy * L))], fill=(255, 0, 0, 255), width=2)
        ax, ay = T((cx + fx * L, cy + fy * L)); d.ellipse([ax - 3, ay - 3, ax + 3, ay + 3], fill=(255, 0, 0, 255))
    tx, ty = T((cx, cy)); d.text((tx - 14, ty - 14), f"{i} {m['tipo'][:10]}", fill=(0, 0, 0, 255), font=font)
    for k in ('estufa', 'lavaplatos'):
        if isinstance(m.get(k), list): px, py = T(m[k]); d.rectangle([px - 5, py - 5, px + 5, py + 5], outline=(255, 0, 255, 255), width=2)
for c in U.get('cuartos', []):
    px, py = T((c['x'], c['y'])); d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(255, 255, 255, 255), outline=(220, 0, 0, 255), width=2)
    d.text((px + 8, py - 6), c['grupo'], fill=(200, 0, 0, 255), font=font)
for xm in range(math.ceil(x0), int(x1) + 1):
    X = (xm - x0) * ppm; d.line([(X, 0), (X, im.height)], fill=(255, 0, 0, 40)); d.text((X + 2, 2), str(xm), fill=(200, 0, 0, 255), font=font)
for ym in range(math.ceil(y0), int(y1) + 1):
    Y = (ym - y0) * ppm; d.line([(0, Y), (im.width, Y)], fill=(255, 0, 0, 40)); d.text((2, Y + 2), str(ym), fill=(200, 0, 0, 255), font=font)
Image.alpha_composite(im, ov).convert('RGB').save(out)
print(f"{os.path.basename(ruta)}: {len(items)} muebles, {len(U.get('cuartos', []))} cuartos → {out} {im.size}")
print("AVISOS:" if avisos else "sin avisos ✔")
for a in avisos: print("  -", a)

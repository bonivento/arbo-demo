# Extrae la geometría del piso tipo desde las capas CAD del PDF → plan.json (metros, y hacia abajo)
# Origen: (740, 540) pt de la lámina. Escala 1:100 → 28.3465 pt = 1 m.
import sys, json, math, collections
import pymupdf
from shapely.geometry import LineString, MultiLineString, Polygon, MultiPolygon, Point, box
from shapely.ops import polygonize, unary_union

PDF = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA/2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf"
OUT = sys.argv[1]
PT = 28.3465; OX, OY = 740.0, 540.0
M = lambda p: ((p.x - OX) / PT, (p.y - OY) / PT)

doc = pymupdf.open(PDF); pg = doc[0]
ZONA = pymupdf.Rect(740, 540, 1870, 1175)
capas = collections.defaultdict(list)          # capa -> [(segmentos, color, tipo_items)]

def bez(p0, p1, p2, p3, n=10):
    r = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        r.append(((u**3*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t**3*p3.x - OX) / PT, (u**3*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t**3*p3.y - OY) / PT))
    return r

for d in pg.get_drawings():
    r_ = d['rect']
    if r_.x1 < ZONA.x0 or r_.x0 > ZONA.x1 or r_.y1 < ZONA.y0 or r_.y0 > ZONA.y1: continue   # (las líneas sueltas tienen caja de ancho 0)
    segs = []; curvas = 0
    for it in d['items']:
        if it[0] == 'l': segs.append((M(it[1]), M(it[2])))
        elif it[0] == 'qu':
            q = it[1]; ps = [M(q.ul), M(q.ur), M(q.lr), M(q.ll)]
            segs += [(ps[i], ps[(i + 1) % 4]) for i in range(4)]
        elif it[0] == 're':
            r = it[1]; ps = [M(r.tl), M(r.tr), M(r.br), M(r.bl)]
            segs += [(ps[i], ps[(i + 1) % 4]) for i in range(4)]
        elif it[0] == 'c':
            pts = bez(*it[1:5]); segs += list(zip(pts[:-1], pts[1:])); curvas += 1
    col = tuple(round(c, 2) for c in d['color']) if d.get('color') else None
    capas[d.get('layer')].append({'segs': segs, 'col': col, 'curvas': curvas, 'w': round(d.get('width') or 0, 2)})

def lineas(capa, filtro=None, minlen=0.002):
    ls = []
    for p in capas.get(capa, []):
        if filtro and not filtro(p): continue
        for a, b in p['segs']:
            if math.dist(a, b) >= minlen: ls.append(LineString([a, b]))
    return ls

def polis(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]

def anillos(p, nd=4):
    return {'ext': [[round(x, nd), round(y, nd)] for x, y in p.exterior.coords[:-1]], 'huecos': [[[round(x, nd), round(y, nd)] for x, y in h.coords[:-1]] for h in p.interiors]}

# ---------------- MUROS ----------------
lm = lineas('A-MURO')
caras = list(polygonize(unary_union(MultiLineString(lm))))
muros, recintos = [], []
for c in caras:
    if c.area < 0.0015: continue
    (muros if c.buffer(-0.19).is_empty else recintos).append(c)
# muros divisorios livianos: una sola línea azul gruesa (eje) → 10 cm de espesor
ll = []
for capa in list(capas):
    if capa and capa.startswith('A-ANOT-TEX1'):
        for q in capas[capa]:
            if q['col'] == (0.0, 0.5, 1.0) and q['w'] >= 0.7 and q['curvas'] == 0:
                for a_, b_ in q['segs']:
                    if math.dist(a_, b_) > 0.25: ll.append(LineString([a_, b_]))
livianos = unary_union([l.buffer(0.05, cap_style='square') for l in ll]) if ll else Polygon()
print('muros livianos (líneas azules):', len(ll), 'largo', round(sum(l.length for l in ll), 1), 'm')
muros_u = unary_union(muros + polis(livianos))
print('A-MURO: segmentos', len(lm), 'caras', len(caras), '→ muros', len(muros), 'recintos cerrados', len(recintos), [round(r.area, 2) for r in recintos][:12])

# ---------------- COLUMNAS ----------------
lc = lineas('A-PILA', lambda p: p['col'] == (0.87, 0.0, 0.0))
cols = [c for c in polygonize(unary_union(MultiLineString(lc))) if c.area > 0.01]
cols_u = unary_union(cols)
print('columnas:', len(cols), 'área total', round(cols_u.area, 2))

# ---------------- ANTEPECHOS DE BALCÓN ----------------
lp = lineas('A-MURO-PATR')
ante = unary_union([l.buffer(0.065, cap_style='flat') for l in lp]).buffer(0.03).buffer(-0.035)
ante_p = [p for p in polis(ante) if p.area > 0.02]
print('antepechos: piezas', len(ante_p), 'long aprox', round(sum(p.length for p in ante_p) / 2, 1), 'm')

# ---------------- VIDRIOS (ventanas y puertas corredizas) ----------------
lv = [l for l in lineas('A-VENT-PARC', lambda p: p['curvas'] == 0) if l.length > 0.25]
vid = unary_union([l.buffer(0.05, cap_style='flat') for l in lv]).buffer(0.02).buffer(-0.02)
vidrios = []
for p in polis(vid):
    r = p.minimum_rotated_rectangle; c = list(r.exterior.coords)[:4]
    e = sorted([(math.dist(c[i], c[(i + 1) % 4]), i) for i in range(4)], reverse=True)
    L, i = e[0]; Wd = e[2][0]
    if L < 0.45 or Wd > 0.35: continue
    a = ((c[i][0] + c[(i + 3) % 4][0]) / 2, (c[i][1] + c[(i + 3) % 4][1]) / 2)
    b = ((c[(i + 1) % 4][0] + c[(i + 2) % 4][0]) / 2, (c[(i + 1) % 4][1] + c[(i + 2) % 4][1]) / 2)
    vidrios.append({'a': [round(a[0], 3), round(a[1], 3)], 'b': [round(b[0], 3), round(b[1], 3)], 'largo': round(L, 3), 'ancho': round(Wd, 3)})
print('vidrios:', len(vidrios), 'largo total', round(sum(v['largo'] for v in vidrios), 1))

# ---------------- PISOS CON TRAMA (balcones) ----------------
lpi = lineas('A-PISO', None, 0.05)
tr = unary_union([l.buffer(0.09) for l in lpi]).buffer(0.12).buffer(-0.2)
tramas = [p for p in polis(tr) if p.area > 1.0]
print('zonas con trama de piso:', len(tramas), [round(p.area, 1) for p in tramas])

# ---------------- ESCALERAS / DUCTOS ----------------
esc = unary_union([l.buffer(0.05) for l in lineas('A-PISO-ESCA')]).buffer(0.4).buffer(-0.4)
escaleras = [p for p in polis(esc) if p.area > 2]
duct = unary_union([l.buffer(0.03) for l in lineas('A-DUCTOS')]).buffer(0.08).buffer(-0.08)
ductos = [p for p in polis(duct) if 0.02 < p.area < 3]
print('escaleras:', len(escaleras), [round(p.area, 1) for p in escaleras], '| ductos:', len(ductos))

# ---------------- HUELLA DEL PISO ----------------
todo = unary_union([l.buffer(0.06) for l in lm + lp + lv + lc])
huella = unary_union([Polygon(p.exterior) for p in polis(todo) if p.area > 1]).buffer(-0.05)
hp = sorted(polis(huella), key=lambda p: -p.area)
print('huella: piezas', len(hp), 'áreas', [round(p.area, 1) for p in hp][:6], 'bbox', [round(v, 2) for v in huella.bounds])

# ---------------- APARATOS (grupos de la capa de muebles) ----------------
lmu = lineas('A-MUEB')
gm = unary_union([l.buffer(0.04) for l in lmu])
aparatos = []
for p in polis(gm):
    x0, y0, x1, y1 = p.bounds
    aparatos.append({'caja': [round(x0 + .04, 2), round(y0 + .04, 2), round(x1 - .04, 2), round(y1 - .04, 2)], 'centro': [round((x0 + x1) / 2, 2), round((y0 + y1) / 2, 2)], 'curvas': sum(1 for q in capas['A-MUEB'] if q['curvas'] and q['segs'] and p.contains(Point(q['segs'][0][0])))})
print('grupos de aparatos:', len(aparatos))

# ---------------- PUERTAS (hojas: segmentos amarillos) ----------------
lh = lineas('A-PUER', lambda p: p['col'] == (1.0, 1.0, 0.0), 0.02)
gh = unary_union([l.buffer(0.03) for l in lh])
puertas = []
for p in polis(gh):
    r = p.minimum_rotated_rectangle; c = list(r.exterior.coords)[:4]
    e = sorted([(math.dist(c[i], c[(i + 1) % 4]), i) for i in range(4)], reverse=True)
    L, i = e[0]; Wd = e[2][0]
    a = ((c[i][0] + c[(i + 3) % 4][0]) / 2, (c[i][1] + c[(i + 3) % 4][1]) / 2); b = ((c[(i + 1) % 4][0] + c[(i + 2) % 4][0]) / 2, (c[(i + 1) % 4][1] + c[(i + 2) % 4][1]) / 2)
    puertas.append({'a': [round(a[0], 3), round(a[1], 3)], 'b': [round(b[0], 3), round(b[1], 3)], 'largo': round(L - .06, 3), 'ancho': round(Wd - .06, 3)})
print('grupos de hojas de puerta:', len(puertas), sorted(round(p['largo'], 2) for p in puertas)[:40])

# ---------------- TEXTOS ----------------
textos = []
for b in pg.get_text('dict', clip=ZONA)['blocks']:
    for ln in b.get('lines', []):
        t = ' '.join(s['text'].strip() for s in ln['spans']).strip()
        if not t: continue
        x0, y0, x1, y1 = ln['bbox']
        textos.append({'t': t, 'x': round(((x0 + x1) / 2 - OX) / PT, 2), 'y': round(((y0 + y1) / 2 - OY) / PT, 2), 'h': round((y1 - y0) / PT, 2)})
print('textos:', len(textos))

json.dump({
    'unidades_m': 'metros; x a la derecha, y hacia abajo; origen (740,540) pt de la lámina a 1:100',
    'bbox': [round(v, 3) for v in huella.bounds],
    'huella': [anillos(p) for p in hp],
    'muros': [anillos(p) for p in polis(muros_u)],
    'recintos_cerrados': [anillos(p) for p in recintos],
    'columnas': [anillos(p) for p in polis(cols_u)],
    'antepechos': [anillos(p) for p in ante_p],
    'vidrios': vidrios,
    'tramas': [anillos(p.simplify(0.03)) for p in tramas],
    'escaleras': [anillos(p.simplify(0.05)) for p in escaleras],
    'ductos': [anillos(p.simplify(0.02)) for p in ductos],
    'aparatos': aparatos, 'puertas': puertas, 'textos': textos,
}, open(OUT, 'w'))
print('→', OUT)

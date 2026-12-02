# plan.json (CAD) → escena.json (lista de piezas listas para extruir en Blender, etiquetadas por apartamento)
# Uso: m3d_prep.py m3d/plan.json m3d/escena.json
import sys, json, math
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union

P = json.load(open(sys.argv[1])); OUT = sys.argv[2]
def poli(a): return Polygon(a['ext'], a['huecos'])
def polis(g):
    if g.is_empty: return []
    return [g] if isinstance(g, Polygon) else [p for p in g.geoms if isinstance(p, Polygon)]
def anillos(p, nd=3):
    p = p.simplify(0.004)
    return {'ext': [[round(x, nd), round(y, nd)] for x, y in p.exterior.coords[:-1]], 'huecos': [[[round(x, nd), round(y, nd)] for x, y in h.coords[:-1]] for h in p.interiors]}

huella = unary_union([poli(a) for a in P['huella']])
muros = unary_union([poli(a) for a in P['muros']]); cols = unary_union([poli(a) for a in P['columnas']])
ante = [poli(a) for a in P['antepechos']]
ductos = unary_union([poli(a) for a in P['ductos']])
U = P['unidades']; regiones = {k: poli(u['region']) for k, u in U.items()}
todas = unary_union(list(regiones.values()))

def duenos(g, margen=0.3):
    """apartamentos que tocan la pieza (a menos de 'margen')"""
    return sorted(k for k, r in regiones.items() if r.buffer(margen).intersects(g) and r.buffer(margen).intersection(g).area > 0.004)

E = {'bbox': P['bbox'], 'unidades': {k: {'tipo': u['tipo'], 'region': u['region'], 'bbox': u['bbox'], 'centro': u['centro'], 'punto': u['punto']} for k, u in U.items()},
     'losa': [anillos(p) for p in polis(huella)], 'pisos': [], 'muros': [], 'antepechos': [], 'vidrios': [], 'puertas': [], 'bloques': [], 'escaleras': []}

# ---- losa propia de cada apartamento (para el render aislado) ----
for k, r in regiones.items():
    lu = huella.intersection(r.buffer(0.3, join_style='mitre'))
    E['unidades'][k]['losa'] = [anillos(p) for p in polis(lu) if p.area > 0.5]

# ---- pisos ----
for k, u in U.items():
    for a in u['interior']: E['pisos'].append({'poli': a, 'mat': 'interior', 'u': k})
    for a in u['balcon']: E['pisos'].append({'poli': a, 'mat': 'balcon', 'u': k})
for a in P['comunes']: E['pisos'].append({'poli': a, 'mat': 'comun', 'u': None})

# ---- muros + columnas + ductos: propios de cada apartamento / medianeros y comunes ----
solido = unary_union([muros, cols, ductos])
resto = solido
for k, r in regiones.items():
    propio = solido.intersection(r.buffer(0.012))
    propio = propio.buffer(-0.025, join_style='mitre').buffer(0.025, join_style='mitre').intersection(solido)     # sin astillas pegadas a los muros medianeros (caras coincidentes = manchas negras)
    for p in polis(propio):
        if p.area > 0.004: E['muros'].append({'poli': anillos(p), 'u': k, 'vecinos': [k]}); resto = resto.difference(p.buffer(0.0005))
for p in polis(resto):
    if p.area < 0.002: continue
    E['muros'].append({'poli': anillos(p), 'u': None, 'vecinos': duenos(p, 0.35)})

# ---- antepechos de balcón: base maciza baja + vidrio + pasamanos ----
_fuera = unary_union([huella] + ante)                                    # borde exterior real (con antepechos); el vidrio va 6 cm hacia adentro
FILO = unary_union([Polygon(p.exterior).buffer(-0.06, join_style='mitre').exterior for p in polis(_fuera)])                 # el vidrio y el pasamanos van sobre el borde exterior de la losa
def fino(q, medio):
    return [anillos(x) for x in polis(FILO.buffer(medio, cap_style='flat', join_style='mitre').intersection(q)) if x.area > 0.0015]
for p in ante:
    for q in polis(p):
        E['antepechos'].append({'base': anillos(q), 'vidrio': fino(q, 0.011), 'pasamanos': fino(q, 0.03), 'vecinos': duenos(q, 0.45)})

# ---- vidrios (corredizas y ventanas) ----
for v in P['vidrios']:
    g = LineString([v['a'], v['b']])
    E['vidrios'].append({'a': v['a'], 'b': v['b'], 'vecinos': duenos(g.buffer(0.05), 0.4)})

# ---- hojas de puerta (se dibujan abiertas, como en el plano) ----
for d in P['puertas']:
    if 0.55 <= d['largo'] <= 1.1 and d['ancho'] <= 0.09:
        g = LineString([d['a'], d['b']])
        E['puertas'].append({'a': d['a'], 'b': d['b'], 'vecinos': duenos(g.buffer(0.03), 0.3)})

# ---- tarimas elevadas (deck del jacuzzi del 301) ----
E['plataformas'] = P.get('plataformas', [])
for k in E['unidades']: E['unidades'][k]['plataformas'] = [t for t in E['plataformas'] if t.get('u') == k]

# ---- fosos de ascensor (bloques macizos) ----
fosos = box(28.86, 3.9, 31.62, 10.28).difference(solido.buffer(0.01))
for p in polis(fosos):
    if p.area > 0.5: E['bloques'].append({'poli': anillos(p), 'tipo': 'foso'})

# ---- escaleras ----
for a in P['escaleras']:
    p = poli(a); r = p.minimum_rotated_rectangle
    E['escaleras'].append({'poli': anillos(p), 'caja': [[round(x, 3), round(y, 3)] for x, y in list(r.exterior.coords)[:4]]})

# ---- versión recortada al contorno de cada apartamento (vista individual) ----
from shapely.geometry import MultiPolygon
for k, r in regiones.items():
    borde = r.buffer(0.3, join_style='mitre')
    mu = solido.intersection(borde)
    E['unidades'][k]['muros'] = [anillos(p) for p in polis(mu) if p.area > 0.004]
    au = []
    for p in ante:
        for q in polis(p.intersection(r.buffer(0.22, join_style='mitre'))):
            if q.area < 0.01: continue
            au.append({'base': anillos(q), 'vidrio': fino(q, 0.011), 'pasamanos': fino(q, 0.03)})
    E['unidades'][k]['antepechos'] = au
    E['unidades'][k]['fosos'] = []
# vidrios y puertas: a qué apartamento pertenecen (más de la mitad de su largo dentro de la región ampliada)
for lista in (E['vidrios'], E['puertas']):
    for v in lista:
        g = LineString([v['a'], v['b']]); v['vecinos'] = sorted(k for k, r in regiones.items() if g.intersection(r.buffer(0.2)).length > 0.5 * g.length)

import os
json.dump(E, open(OUT + '.tmp', 'w')); os.replace(OUT + '.tmp', OUT)
print('pisos', len(E['pisos']), '· muros', len(E['muros']), '(propios', sum(1 for m in E['muros'] if m['u']), ') · antepechos', len(E['antepechos']), '· vidrios', len(E['vidrios']), '· puertas', len(E['puertas']), '· fosos', len(E['bloques']), '· escaleras', len(E['escaleras']))
print('vidrio de barandas: largo ≈', round(sum(Polygon(v['ext']).area for a in E['antepechos'] for v in a['vidrio']) / 0.022, 1), 'm · antepechos ≈', round(sum(q.length / 2 for p in ante for q in polis(p)), 1), 'm')
print('→', OUT)

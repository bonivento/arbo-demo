# Deriva el amoblado de un apartamento a OTRO del mismo tipo (traslación / espejo / giro 180°) alineando el contorno interior real.
# Uso: muebles_transformar.py m3d/muebles/02.json 03 m3d/muebles/03.json
# El resultado es un PUNTO DE PARTIDA: hay que pasarlo por muebles_ver.py y corregirlo contra el plano de ESE apartamento.
import sys, json, os
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely import affinity
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN = json.load(open(os.path.join(BASE, 'm3d', 'plan.json')))
src = json.load(open(sys.argv[1])); a = str(src['unidad'])[-2:]; b = str(sys.argv[2])[-2:]; out = sys.argv[3]
def poli(p): return Polygon(p['ext'], p['huecos'])
def interior(k): return unary_union([poli(p) for p in PLAN['unidades'][k]['interior']]).buffer(0)
A, B = interior(a), interior(b)
mejor = None
for nombre, sx, sy in (('traslación', 1, 1), ('espejo izquierda-derecha', -1, 1), ('espejo arriba-abajo', 1, -1), ('giro 180°', -1, -1)):
    At = affinity.scale(A, sx, sy, origin=(0, 0)); tx = B.centroid.x - At.centroid.x; ty = B.centroid.y - At.centroid.y
    best = (-1, tx, ty)
    for paso in (0.08, 0.02, 0.005):
        bx, by = best[1], best[2]
        for i in range(-6, 7):
            for j in range(-6, 7):
                g = affinity.translate(At, bx + i * paso, by + j * paso); iou = g.intersection(B).area / g.union(B).area
                if iou > best[0]: best = (iou, bx + i * paso, by + j * paso)
    if mejor is None or best[0] > mejor[1]: mejor = (nombre, best[0], sx, sy, best[1], best[2])
nombre, iou, sx, sy, tx, ty = mejor
print(f'{a} → {b}: {nombre}  (coincidencia del contorno interior {iou * 100:.1f} %)   x\' = {sx:+d}·x {tx:+.3f}   y\' = {sy:+d}·y {ty:+.3f}')
MIRA = {'abajo': 0, 'izquierda': 90, 'arriba': 180, 'derecha': 270}; NOM = {v: k for k, v in MIRA.items()}
def pt(x, y): return round(sx * x + tx, 3), round(sy * y + ty, 3)
def rot(r):
    if sx < 0 and sy < 0: r = r + 180
    elif sx < 0: r = -r
    elif sy < 0: r = 180 - r
    return round(r % 360, 2)
def lado(l):
    if sx < 0: l = {'izquierda': 'derecha', 'derecha': 'izquierda'}.get(l, l)
    if sy < 0: l = {'arriba': 'abajo', 'abajo': 'arriba'}.get(l, l)
    return l
res = dict(src); res['unidad'] = f"3{b}"; res['muebles'] = []; res['cuartos'] = []
for m in src.get('muebles', []):
    n = dict(m); n['x'], n['y'] = pt(m['x'], m['y'])
    r = rot(float(m['rot']) if 'rot' in m else MIRA[m.get('mira', 'abajo')])
    n.pop('rot', None); n.pop('mira', None)
    if r in NOM: n['mira'] = NOM[r]
    else: n['rot'] = r
    for k in ('estufa', 'lavaplatos'):
        if isinstance(m.get(k), list): n[k] = list(pt(*m[k]))
    if isinstance(m.get('vidrio'), list): n['vidrio'] = [lado(l) for l in m['vidrio']]
    res['muebles'].append(n)
for c in src.get('cuartos', []):
    n = dict(c); n['x'], n['y'] = pt(c['x'], c['y']); res['cuartos'].append(n)
res['notas'] = f"Derivado de {src['unidad']} por {nombre}. " + str(src.get('notas', ''))
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1); print('→', out, len(res['muebles']), 'muebles')

# Las líneas guía de "REJILLA VENTIL." del plano se habían extraído como muros livianos: se quitan de plan.json.
# Uso: quitar_rejillas.py m3d/plan.json
import sys, json, os
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
ruta = sys.argv[1]; P = json.load(open(ruta))
def poli(a): return Polygon(a['ext'], a['huecos'])
def polis(g):
    if g.is_empty: return []
    return [g] if isinstance(g, Polygon) else [p for p in g.geoms if isinstance(p, Polygon)]
def anillos(p, nd=3): return {'ext': [[round(x, nd), round(y, nd)] for x, y in p.exterior.coords[:-1]], 'huecos': [[[round(x, nd), round(y, nd)] for x, y in h.coords[:-1]] for h in p.interiors]}
M = unary_union([poli(a) for a in P['muros']]); a0 = M.area
T = P['textos']; rej = [t for t in T if t['t'].upper().startswith('REJILLA')]
quitar = []
for r in rej:
    v = min((t for t in T if t['t'].upper().startswith('VENTIL')), key=lambda t: (t['x'] - r['x']) ** 2 + (t['y'] - r['y']) ** 2)
    horizontal = abs(v['y'] - r['y']) >= abs(v['x'] - r['x'])
    cx, cy = (r['x'] + v['x']) / 2, (r['y'] + v['y']) / 2
    # recorre el eje de la guía: donde el muro mide ≤ 12,5 cm de grosor a lo ancho, es la guía (los muros que la cruzan son más largos en ese sentido)
    tramo = []
    for i in range(-70, 71):
        d = i / 100.0
        seg = LineString([(cx + d, cy - 0.3), (cx + d, cy + 0.3)]) if horizontal else LineString([(cx - 0.3, cy + d), (cx + 0.3, cy + d)])
        g = seg.intersection(M)
        if g.is_empty: continue
        partes = [q for q in (g.geoms if hasattr(g, 'geoms') else [g]) if q.length > 0]
        if not partes: continue
        q = min(partes, key=lambda q: abs((q.centroid.y - cy) if horizontal else (q.centroid.x - cx)))      # el tramo de muro más cercano al rótulo
        L = q.length; c = q.centroid; desv = abs(c.y - cy) if horizontal else abs(c.x - cx)
        if 0.04 < L <= 0.125 and desv < 0.12: tramo.append((d, c.y if horizontal else c.x))
    if len(tramo) < 12: print('sin guía clara en', r['x'], r['y']); continue
    ds = [t[0] for t in tramo]; eje = sorted(t[1] for t in tramo)[len(tramo) // 2]
    # tramo contiguo más largo
    mejor = (0, 0, 0); ini = ds[0]; prev = ds[0]
    for d in ds[1:] + [9]:
        if d - prev > 0.025:
            if prev - ini > mejor[0]: mejor = (prev - ini, ini, prev)
            ini = d
        prev = d
    _, d0, d1 = mejor
    b = box(cx + d0 - 0.005, eje - 0.07, cx + d1 + 0.005, eje + 0.07) if horizontal else box(eje - 0.07, cy + d0 - 0.005, eje + 0.07, cy + d1 + 0.005)
    quitar.append(b); print(f"rejilla en ({r['x']}, {r['y']}): {'horizontal' if horizontal else 'vertical'}, largo {d1 - d0:.2f} m, caja", [round(c, 2) for c in b.bounds])
N = M.difference(unary_union(quitar)).buffer(-0.012, join_style='mitre').buffer(0.012, join_style='mitre')
P['muros'] = [anillos(p) for p in polis(N) if p.area > 0.003]
json.dump(P, open(ruta + '.tmp', 'w')); os.replace(ruta + '.tmp', ruta)
print(f'muros: {a0:.2f} m² → {N.area:.2f} m² · piezas {len(P["muros"])}')

# Región exacta de cada apartamento (interior + balcón) por propagación desde semillas, a partir de plan.json.
# Uso: cad_unidades.py plan.json salida_debug.png
import sys, json
import numpy as np
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
from PIL import Image, ImageDraw

ruta, dbg = sys.argv[1], sys.argv[2]
P = json.load(open(ruta))
def poli(a): return Polygon(a['ext'], a['huecos'])
def polis(g):
    if g.is_empty: return []
    return [g] if isinstance(g, Polygon) else [p for p in g.geoms if isinstance(p, Polygon)]
def anillos(p, nd=3): return {'ext': [[round(x, nd), round(y, nd)] for x, y in p.exterior.coords[:-1]], 'huecos': [[[round(x, nd), round(y, nd)] for x, y in h.coords[:-1]] for h in p.interiors]}

RES = 0.025; X0, Y0 = -1.0, 0.0; W, H = int(41 / RES), int(23 / RES)
def raster(geoms, valor=1, ancho=0):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for g in geoms:
        for p in polis(g):
            d.polygon([((x - X0) / RES, (y - Y0) / RES) for x, y in p.exterior.coords], fill=valor)
            for h in p.interiors: d.polygon([((x - X0) / RES, (y - Y0) / RES) for x, y in h.coords], fill=0)
    return np.asarray(im) > 0

huella = unary_union([poli(a) for a in P['huella']])
muros = unary_union([poli(a) for a in P['muros']]); cols = unary_union([poli(a) for a in P['columnas']])
ante = unary_union([poli(a) for a in P['antepechos']]); duct = unary_union([poli(a) for a in P['ductos']])
tramas = [poli(a) for a in P['tramas']]
balcones = unary_union([t for t in tramas if t.area >= 2.5]).buffer(0.12).difference(box(35.0, 12.0, 36.9, 15.5))     # incluye el balcón del 310; excluye las duchas del 306

def aM(x, y): return (((x / 0.678571 + 1880) / 2.516779 - 740) / 28.3465, ((y / 0.678571 + 1375) / 2.516779 - 540) / 28.3465)
R = lambda x1, y1, x2, y2: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]
APROX = {
    '01': (R(140, 115, 540, 495), [[262, 115], [140, 115], [140, 480], [45, 490], [5, 115], [240, 40]], 'A'),
    '02': (R(690, 180, 865, 495), [[865, 180], [690, 180], [690, 95], [780, 40], [865, 90]], 'B'),
    '03': (R(865, 180, 1075, 495), [[1075, 180], [865, 180], [865, 90], [970, 40], [1075, 95]], 'B'),
    '04': (R(1075, 180, 1260, 495), [[1260, 180], [1075, 180], [1075, 95], [1165, 40], [1260, 110]], 'B'),
    '05': ([[1490, 175], [1830, 175], [1860, 470], [1830, 495], [1490, 495]], [[1735, 175], [1490, 175], [1490, 95], [1570, 40], [1735, 100]], 'C1'),
    '06': (R(1490, 575, 1860, 885), [[1490, 885], [1740, 885], [1740, 990], [1620, 1040], [1490, 985]], 'C'),
    '07': (R(1075, 575, 1260, 885), [[1075, 885], [1260, 885], [1260, 975], [1170, 1035], [1075, 985]], 'B'),
    '08': (R(870, 575, 1075, 885), [[870, 885], [1075, 885], [1075, 985], [975, 1035], [870, 980]], 'B'),
    '09': (R(685, 575, 870, 885), [[685, 885], [870, 885], [870, 980], [780, 1035], [685, 985]], 'B'),
    '10': (R(400, 575, 685, 885), [[400, 885], [685, 885], [685, 940], [400, 940]], 'D1'),
    '11': (R(110, 575, 400, 945), [[400, 945], [110, 945], [110, 620], [20, 640], [0, 900], [130, 975], [300, 1005], [400, 975]], 'D2'),
}
claves = sorted(APROX)
aprox = {k: (Polygon([aM(*p) for p in v[0]]).buffer(0), Polygon([aM(*p) for p in v[1]]).buffer(0)) for k, v in APROX.items()}

libre = raster([huella]) & ~raster([muros, cols, ante, duct])
etq = np.zeros((H, W), np.int16)
todo_aprox = unary_union([unary_union(v) for v in aprox.values()])
# semillas: apartamentos (interior y balcón aproximados, encogidos) y zonas comunes (lo que queda lejos de todo apartamento)
for i, k in enumerate(claves, start=1):
    s = raster([aprox[k][0].buffer(-0.9), aprox[k][1].buffer(-0.7)]) & libre
    etq[s & (etq == 0)] = i
etq[raster([box(0.72, 12.6, 1.7, 17.9)]) & libre & (etq == 0)] = claves.index('11') + 1      # balcón lateral del 311
COM = 99
balcon_311 = unary_union([t for t in tramas if t.area >= 4.0 and t.intersects(box(-0.6, 12.3, 6.6, 21.6))]).buffer(0.25)       # todo el balcón envolvente es del 311
zonas_com = unary_union([box(-1.0, 10.55, 40.0, 12.05), box(26.7, 0.5, 31.0, 22.0), box(11.4, 0.5, 14.4, 10.6)])       # corredor, núcleo de ascensores y escalera, escalera 1 y cubierta plana
etq[raster([huella.difference(todo_aprox.buffer(0.45)).difference(balcon_311).intersection(zonas_com)]) & libre & (etq == 0)] = COM
etq[raster([box(4.6, 10.85, 36.9, 11.8)]) & libre] = COM                       # corredor
# propagación por frente de onda (4 vecinos)
for it in range(2000):
    vac = libre & (etq == 0)
    if not vac.any(): break
    cambio = False
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        v = np.roll(etq, (dy, dx), axis=(0, 1)); m = vac & (v != 0) & (etq == 0)
        if m.any(): etq[m] = v[m]; cambio = True
    if not cambio: break
print('iteraciones', it, '· sin asignar', int((libre & (etq == 0)).sum()))

def vectorizar(mask):
    cajas = []
    for y in range(H):
        fila = mask[y]
        if not fila.any(): continue
        d = np.diff(np.concatenate(([0], fila.view(np.int8), [0]))); ini = np.nonzero(d == 1)[0]; fin = np.nonzero(d == -1)[0]
        for a, b in zip(ini, fin): cajas.append(box(X0 + a * RES, Y0 + y * RES, X0 + b * RES, Y0 + (y + 1) * RES))
    return unary_union(cajas) if cajas else Polygon()

bal_m = raster([balcones])
salida = {}
for i, k in enumerate(claves, start=1):
    m = etq == i
    reg = vectorizar(m).buffer(0.22).buffer(-0.22)                 # incluye muros internos y cierra rendijas
    reg = max(polis(reg), key=lambda p: p.area); reg = Polygon(reg.exterior).simplify(0.03)
    gi = vectorizar(m & ~bal_m).buffer(0.03).buffer(-0.03).simplify(0.03)
    gb = vectorizar(m & bal_m).buffer(0.03).buffer(-0.03).simplify(0.03)
    gi_p = [p for p in polis(gi) if p.area > 0.3]; gb_p = [p for p in polis(gb) if p.area > 0.3]
    cen = max(gi_p, key=lambda p: p.area).representative_point() if gi_p else reg.representative_point()
    salida[k] = {'tipo': APROX[k][2], 'region': anillos(reg), 'interior': [anillos(p) for p in gi_p], 'balcon': [anillos(p) for p in gb_p],
                 'area_interior': round(sum(p.area for p in gi_p), 2), 'area_balcon': round(sum(p.area for p in gb_p), 2),
                 'centro': [round(reg.centroid.x, 2), round(reg.centroid.y, 2)], 'punto': [round(cen.x, 2), round(cen.y, 2)], 'bbox': [round(v, 2) for v in reg.bounds]}
    print(k, APROX[k][2], 'interior', salida[k]['area_interior'], 'm² · balcón', salida[k]['area_balcon'], 'm² · bbox', salida[k]['bbox'])
com = vectorizar(etq == COM).buffer(0.05).buffer(-0.05).simplify(0.03)
P['unidades'] = salida
P['comunes'] = [anillos(p) for p in polis(com) if p.area > 0.3]
import os
json.dump(P, open(ruta + '.tmp', 'w')); os.replace(ruta + '.tmp', ruta)

# verificación
ppm = 48
im = Image.new('RGB', (int(41 * ppm), int(23 * ppm)), (16, 22, 32)); d = ImageDraw.Draw(im, 'RGBA')
T = lambda p: ((p[0] - X0) * ppm, (p[1] - Y0) * ppm)
pal = [(240, 120, 120), (120, 200, 240), (160, 230, 140), (240, 200, 110), (200, 150, 240), (120, 230, 210), (240, 160, 200), (180, 190, 250), (230, 230, 130), (150, 220, 170), (250, 170, 130)]
for a in P['comunes']: d.polygon([T(p) for p in a['ext']], fill=(70, 70, 80, 255))
for i, k in enumerate(claves):
    u = salida[k]; c = pal[i]
    for a in u['interior']: d.polygon([T(p) for p in a['ext']], fill=c + (235,))
    for a in u['balcon']: d.polygon([T(p) for p in a['ext']], fill=c + (130,))
    d.line([T(p) for p in u['region']['ext']] + [T(u['region']['ext'][0])], fill=(255, 255, 255, 255), width=2)
    d.text(T(u['punto']), f"3{k} {u['tipo']}  {u['area_interior']}+{u['area_balcon']}", fill=(0, 0, 0, 255))
for a in P['muros']: d.polygon([T(p) for p in a['ext']], fill=(255, 255, 255, 255))
for a in P['columnas']: d.polygon([T(p) for p in a['ext']], fill=(255, 160, 40, 255))
for a in P['antepechos']: d.polygon([T(p) for p in a['ext']], fill=(255, 80, 110, 255))
im.save(dbg); print(dbg)

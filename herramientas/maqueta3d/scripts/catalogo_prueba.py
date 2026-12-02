# Hoja de catálogo: todos los muebles en una rejilla, para revisarlos visualmente. Uso: Blender -b -P catalogo_prueba.py -- salida=x.png [res=2000] [az=200] [el=48] [fila=0|1|2 para acercar]
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import maqueta_lib as L
from mathutils import Vector, Euler
A = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
col = bpy.data.collections.new('cat'); sc.collection.children.link(col); L.COL = col; M = L.crear_materiales()
ITEMS = [
 {'tipo': 'cama', 'w': 1.6}, {'tipo': 'cama', 'w': 2.0}, {'tipo': 'mesa_noche'}, {'tipo': 'sofa', 'w': 2.2}, {'tipo': 'sofa', 'w': 1.6}, {'tipo': 'sillon'}, {'tipo': 'puff'}, {'tipo': 'mesa_centro'}, {'tipo': 'mesa_centro', 'forma': 'rect', 'w': 1.1, 'd': 0.6}, {'tipo': 'mesa_auxiliar'},
 {'tipo': 'mueble_tv', 'w': 1.8}, {'tipo': 'comedor', 'w': 1.6, 'd': 1.8, 'sillas': 4}, {'tipo': 'comedor', 'forma': 'redonda', 'w': 2.0, 'd': 2.0, 'sillas': 4}, {'tipo': 'comedor', 'w': 2.0, 'd': 1.9, 'sillas': 6}, {'tipo': 'barra', 'w': 2.0, 'bancos': 3}, {'tipo': 'cocina', 'w': 2.6}, {'tipo': 'nevera'}, {'tipo': 'lavadora', 'torre': True}, {'tipo': 'closet', 'w': 1.8}, {'tipo': 'inodoro'},
 {'tipo': 'lavamanos', 'w': 0.7}, {'tipo': 'lavamanos', 'w': 1.2}, {'tipo': 'ducha', 'vidrio': ['abajo', 'derecha']}, {'tipo': 'jacuzzi'}, {'tipo': 'sofa_exterior', 'w': 1.8}, {'tipo': 'sillon_exterior'}, {'tipo': 'mesa_exterior'}, {'tipo': 'comedor_exterior', 'sillas': 4}, {'tipo': 'asoleadora'}, {'tipo': 'planta', 'especie': 'palma', 'alto': 1.6},
 {'tipo': 'planta', 'especie': 'ficus', 'alto': 1.5}, {'tipo': 'planta', 'especie': 'monstera', 'alto': 1.0}, {'tipo': 'planta', 'especie': 'arbusto', 'alto': 0.7}, {'tipo': 'alfombra', 'w': 2.0, 'd': 1.4}, {'tipo': 'lampara_pie'}, {'tipo': 'lampara_colgante'}, {'tipo': 'escritorio'}, {'tipo': 'estante', 'w': 1.6}, {'tipo': 'consola'}, {'tipo': 'alfombra', 'forma': 'redonda', 'w': 1.8},
]
NC = 10; PASO = 3.0; HC = float(A.get('hc', 1.7)); filas = (len(ITEMS) + NC - 1) // NC
solo = int(A['fila']) if 'fila' in A else None
for i, m in enumerate(ITEMS):
    f, c = divmod(i, NC)
    if solo is not None and f != solo: continue
    m = dict(m); m['x'] = c * PASO; m['y'] = f * PASO * 1.15; m['mira'] = 'arriba' if float(A.get('az', 200)) > 90 and float(A.get('az', 200)) < 270 else 'abajo'
    L.construir_mueble(M, m, 1, HC)
fs = [solo] if solo is not None else range(filas)
x0, x1 = -1.6, (NC - 1) * PASO + 1.6; y0, y1 = min(fs) * PASO * 1.15 - 1.7, max(fs) * PASO * 1.15 + 1.7
L.plano_poli('piso', [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [], 0.0, [M['piso']])
w = bpy.data.worlds.new('m'); sc.world = w
try: w.use_nodes = True
except Exception: pass
nt = w.node_tree; nt.nodes.clear(); bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], wo.inputs['Surface'])
bg.inputs['Color'].default_value = (*L.lin('#ffe9d2'), 1); bg.inputs['Strength'].default_value = 0.45
az = float(A.get('az', 200)); el = float(A.get('el', 48))
sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 1.35; sd.angle = math.radians(26); sd.color = L.lin('#fff0dc'); so = bpy.data.objects.new('s', sd); sc.collection.objects.link(so)
so.rotation_euler = Euler((math.radians(40), 0, math.radians(az - 48)), 'XYZ')
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.rotation_euler = Euler((math.radians(90 - el), 0, math.radians(az)), 'XYZ'); R = cam.rotation_euler.to_matrix(); ex, ey, ez = R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0)), R @ Vector((0, 0, 1))
pts = [Vector((x, -y, z)) for x in (x0, x1) for y in (y0, y1) for z in (0, 2.0)]
xs = [p.dot(ex) for p in pts]; ys = [p.dot(ey) for p in pts]; wm, hm = max(xs) - min(xs), max(ys) - min(ys); res = int(A.get('res', 2000))
sc.render.resolution_x = res; sc.render.resolution_y = int(res * hm / wm / 2) * 2; cd.ortho_scale = wm; cam.location = ex * (max(xs) + min(xs)) / 2 + ey * (max(ys) + min(ys)) / 2 + ez * 80
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception: pass
sc.cycles.samples = int(A.get('muestras', 48)); sc.cycles.use_denoising = True; sc.render.film_transparent = True
for vt in ('AgX', 'Filmic'):
    try: sc.view_settings.view_transform = vt; break
    except Exception: pass
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.filepath = A.get('salida', 'cat.png'); bpy.ops.render.render(write_still=True)

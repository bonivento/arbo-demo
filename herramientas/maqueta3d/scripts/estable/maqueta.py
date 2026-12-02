# MAQUETA 3D AMUEBLADA · Costa Serrana (piso tipo, Torre 1)
# Uso:  Blender -b -P maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=m3d/out modo=piso|unidades|todo
#       [res=1600] [muestras=64] [hc=2.45] [az=24] [el=52] [solo=02,03] [exp=0.0] [luz=1.0] [guardar=escena.blend] [ejemplo=1]
import bpy, bmesh, sys, os, json, math, time, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import maqueta_lib as L
from mathutils import Vector, Euler, Matrix

A = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
ESC = A.get('escena', 'm3d/escena.json'); DIRM = A.get('muebles', 'm3d/muebles'); OUT = A.get('salida', 'm3d/out'); MODO = A.get('modo', 'piso')
RES = int(A.get('res', 1600)); MUESTRAS = int(A.get('muestras', 64)); HC = float(A.get('hc', 2.45)); AZ = float(A.get('az', 24)); EL = float(A.get('el', 52))
SOLO = [s for s in A.get('solo', '').split(',') if s]; EXPO = float(A.get('exp', 0.0)); L.ESCALA_LUZ = float(A.get('luz', 1.0))
RES_U = int(A.get('resu', RES)); MARGEN = float(A.get('margen', 0.04))
os.makedirs(OUT, exist_ok=True)
E = json.load(open(ESC))
t0 = time.time()
def log(*a): print('[maqueta]', *a, f'({time.time() - t0:.1f}s)'); sys.stdout.flush()

# ------------------------------------------------------------------ escena vacía
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = bpy.data.collections.new('maqueta'); sc.collection.children.link(col); L.COL = col
M = L.crear_materiales()

def etiqueta(ob, uid=0, vec=None, tipo=''):
    ob['uid'] = int(uid or 0); ob['vec'] = ',' + ','.join(str(int(v)) for v in (vec or ([uid] if uid else []))) + ','; ob['tipo'] = tipo
    return ob
def hijos(ob):
    r = [ob]
    for c in ob.children: r += hijos(c)
    return r

# ------------------------------------------------------------------ arquitectura
for a in E['losa']: etiqueta(L.extruir('losa', a['ext'], a['huecos'], -0.30, -0.004, [M['losa']]), 0, None, 'losa')
for k, u in E['unidades'].items():
    for a in u.get('losa', []): etiqueta(L.extruir(f'losa_u{k}', a['ext'], a['huecos'], -0.30, -0.004, [M['losa']]), int(k), [int(k)], 'losa_u')
MATP = {'interior': 'piso', 'balcon': 'piso_balcon', 'comun': 'piso_comun'}
for p in E['pisos']:
    etiqueta(L.plano_poli('piso_' + p['mat'], p['poli']['ext'], p['poli']['huecos'], 0.0, [M[MATP[p['mat']]]]), p['u'], [p['u']] if p['u'] else None, 'piso')
for m in E['muros']:
    etiqueta(L.extruir('muro', m['poli']['ext'], m['poli']['huecos'], -0.004, HC, [M['muro'], M['muro_corte']], 1), m['u'], m['vecinos'], 'muro')
for b in E['bloques']:
    etiqueta(L.extruir('foso', b['poli']['ext'], b['poli']['huecos'], 0.0, HC - 0.02, [M['losa'], M['muro_corte']], 1), 0, None, 'foso')
for a in E['antepechos']:
    u = a['vecinos'][0] if len(a['vecinos']) == 1 else 0
    etiqueta(L.extruir('antepecho', a['base']['ext'], a['base']['huecos'], -0.004, 0.14, [M['muro']]), u, a['vecinos'], 'antepecho')
    for v in a['vidrio']: o = etiqueta(L.extruir('baranda', v['ext'], v['huecos'], 0.14, 1.04, [M['vidrio']]), u, a['vecinos'], 'vidrio'); o['vidrio'] = 1
    etiqueta(L.extruir('pasamanos', a['base']['ext'], a['base']['huecos'], 1.04, 1.07, [M['laton']]), u, a['vecinos'], 'antepecho')

def tramo(a, b):
    ax, ay, bx, by = a[0], -a[1], b[0], -b[1]; Lg = math.hypot(bx - ax, by - ay)
    e = bpy.data.objects.new('tramo', None); col.objects.link(e); e.location = ((ax + bx) / 2, (ay + by) / 2, 0); e.rotation_euler = (0, 0, math.atan2(by - ay, bx - ax))
    return e, Lg
HG = min(2.3, HC - 0.06)
for v in E['vidrios']:
    e, Lg = tramo(v['a'], v['b']); u = v['vecinos'][0] if len(v['vecinos']) == 1 else 0
    g = L.caja(e, Lg, 0.012, HG - 0.06, 0, 0, 0.04, M['vidrio'], 0.0); g['vidrio'] = 1
    L.caja(e, Lg, 0.06, 0.04, 0, 0, 0.0, M['metal_oscuro'], 0.004); L.caja(e, Lg, 0.05, 0.04, 0, 0, HG - 0.04, M['metal_oscuro'], 0.004)
    n = max(1, round(Lg / 1.15))
    for i in range(n + 1): L.caja(e, 0.035, 0.05, HG, -Lg / 2 + i * Lg / n, 0, 0, M['metal_oscuro'], 0.004)
    for o in hijos(e): etiqueta(o, u, v['vecinos'], 'ventana');
    g['vidrio'] = 1
for d in E['puertas']:
    e, Lg = tramo(d['a'], d['b']); u = d['vecinos'][0] if len(d['vecinos']) == 1 else 0
    L.caja(e, Lg, 0.04, min(2.08, HC - 0.1), 0, 0, 0.01, M['roble'], 0.004); L.caja(e, 0.12, 0.07, 0.02, Lg / 2 - 0.1, 0, 1.0, M['metal_oscuro'], 0.004)
    for o in hijos(e): etiqueta(o, u, d['vecinos'], 'puerta')
for s in E['escaleras']:
    c = s['caja']; p0, p1, p3 = Vector((c[0][0], -c[0][1])), Vector((c[1][0], -c[1][1])), Vector((c[3][0], -c[3][1]))
    eu, ev = (p1 - p0), (p3 - p0)
    if eu.length < ev.length: eu, ev = ev, eu
    Lr, Wr = eu.length, ev.length; cen = p0 + (p1 - p0) / 2 + (p3 - p0) / 2
    e = bpy.data.objects.new('escalera', None); col.objects.link(e); e.location = (cen.x, cen.y, 0); e.rotation_euler = (0, 0, math.atan2(eu.y, eu.x))
    n = 9; huella = min(0.29, (Lr - 1.3) / n); x0 = -Lr / 2 + 1.1
    for i in range(n): L.caja(e, huella, Wr / 2 - 0.12, (i + 1) * 0.175, x0 + (i + 0.5) * huella, Wr / 4, 0, M['losa'], 0.004)
    for i in range(n):
        h = (n - i) * 0.175
        if h < HC - 0.4: L.caja(e, huella, Wr / 2 - 0.12, 0.05, x0 + (i + 0.5) * huella, -Wr / 4, -0.05 - i * 0.02, M['losa'], 0.0)
    L.caja(e, 0.04, 0.04, 1.0, x0 + n * huella / 2, 0, 0.9, M['metal_oscuro'], 0.004, ry=0)
    for o in hijos(e): etiqueta(o, 0, None, 'escalera')
log('arquitectura lista:', len(col.objects), 'objetos')

# ------------------------------------------------------------------ muebles y luces de cada apartamento
CUARTOS = {}
archivos = sorted(f for f in os.listdir(DIRM) if re.fullmatch(r'\d\d\.json', f))
if A.get('ejemplo'): archivos = [f for f in os.listdir(DIRM) if f.startswith('ejemplo')] + archivos
vistos = set()
for f in archivos:
    U = json.load(open(os.path.join(DIRM, f))); k = str(U['unidad'])[-2:]
    if k in vistos: continue
    vistos.add(k); uid = int(k); n = 0
    for m in U.get('muebles', []):
        e = L.construir_mueble(M, m, uid, HC)
        if e:
            n += 1
            for o in hijos(e): etiqueta(o, uid, [uid], 'mueble' if o.type != 'LIGHT' else 'luz')
            for o in hijos(e):
                if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'vidrio': o['vidrio'] = 1
    CUARTOS[k] = U.get('cuartos', [])
    for c in CUARTOS[k]:                                         # luz general cálida de cada ambiente (simula los balas del cielo raso)
        ext = 'alc' in c['grupo'].lower() or 'sala' in c['grupo'].lower()
        bal = 'balc' in c['grupo'].lower() or 'jacuz' in c['grupo'].lower() or 'terraza' in c['grupo'].lower()
        e0 = bpy.data.objects.new('amb', None); col.objects.link(e0); e0.location = (c['x'], -c['y'], 0)
        lz = L.luz_punto(e0, 0, 0, HC - 0.2, (26 if bal else 60 if ext else 44), 0.22, '#ffcf99' if not bal else '#ffd9b0')
        etiqueta(e0, uid, [uid], 'amb'); etiqueta(lz, uid, [uid], 'luz')
    log(f'apto {k}: {n} muebles, {len(CUARTOS[k])} ambientes')
# luces del corredor y halls
for x in range(6, 37, 4):
    e0 = bpy.data.objects.new('amb_c', None); col.objects.link(e0); e0.location = (x, -11.3, 0)
    etiqueta(L.luz_punto(e0, 0, 0, HC - 0.2, 30, 0.2, '#ffd6a8'), 0, None, 'luz')
log('muebles listos:', len(col.objects), 'objetos,', len(L.LUCES), 'luces')

# ------------------------------------------------------------------ mundo, luz clave
w = bpy.data.worlds.new('mundo'); sc.world = w
try: w.use_nodes = True
except Exception: pass
nt = w.node_tree; nt.nodes.clear(); bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld')
bg.inputs['Color'].default_value = (*L.lin(A.get('cielo', '#8fa6d6')), 1); bg.inputs['Strength'].default_value = float(A.get('amb', 0.16)); nt.links.new(bg.outputs[0], wo.inputs['Surface'])
sol = bpy.data.lights.new('clave', 'SUN'); sol.energy = float(A.get('sol', 0.55)); sol.angle = math.radians(22); sol.color = L.lin('#dfe8ff')
so = bpy.data.objects.new('clave', sol); col.objects.link(so); so.rotation_euler = Euler((math.radians(38), 0, math.radians(AZ - 55)), 'XYZ'); so['tipo'] = 'clave'

# ------------------------------------------------------------------ cámara ortográfica
cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam = bpy.data.objects.new('cam', cam_d); col.objects.link(cam); sc.camera = cam
cam.rotation_euler = Euler((math.radians(90 - EL), 0, math.radians(AZ)), 'XYZ')
bpy.context.view_layer.update()
Rm = cam.rotation_euler.to_matrix(); EX, EY, EZ = Rm @ Vector((1, 0, 0)), Rm @ Vector((0, 1, 0)), Rm @ Vector((0, 0, 1))      # derecha, arriba, atrás (la cámara mira a -EZ)

def encuadrar(bx0, by0, bx1, by1, z0, z1, res, margen=MARGEN):
    """bbox en metros del plano → coloca la cámara y fija la resolución. Devuelve la proyección."""
    pts = [Vector((x, -y, z)) for x in (bx0, bx1) for y in (by0, by1) for z in (z0, z1)]
    xs = [p.dot(EX) for p in pts]; ys = [p.dot(EY) for p in pts]; zs = [p.dot(EZ) for p in pts]
    wm, hm = max(xs) - min(xs), max(ys) - min(ys); wm *= 1 + 2 * margen; hm *= 1 + 2 * margen
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    if wm >= hm: W = res; H = int(round(res * hm / wm / 2)) * 2
    else: H = res; W = int(round(res * wm / hm / 2)) * 2
    sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
    cam_d.ortho_scale = max(wm, hm); cam_d.clip_start = 0.5; cam_d.clip_end = 400
    cam.location = EX * cx + EY * cy + EZ * (max(zs) + 60)
    bpy.context.view_layer.update()
    ppm = W / wm
    xmin, ymax = cx - wm / 2, cy + hm / 2
    def px(x, y, z=0.0):
        p = Vector((x, -y, z)); return [round((p.dot(EX) - xmin) * ppm, 2), round((ymax - p.dot(EY)) * ppm, 2)]
    return {'W': W, 'H': H, 'ppm': round(ppm, 4), 'px': px}

# ------------------------------------------------------------------ render
def cfg_cycles(muestras):
    sc.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as ex: log('sin GPU:', ex)
    c = sc.cycles; c.samples = muestras; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.015
    c.use_denoising = True
    try: c.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    c.max_bounces = 8; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 10; c.transparent_max_bounces = 24
    c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6.0; c.filter_width = 1.5
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
    for vt in (A.get('vista', 'AgX'), 'Filmic', 'Standard'):
        try: sc.view_settings.view_transform = vt; break
        except Exception: continue
    for lk in (A.get('look', 'AgX - Medium High Contrast'), 'Medium High Contrast', 'None'):
        try: sc.view_settings.look = lk; break
        except Exception: continue
    sc.view_settings.exposure = EXPO; sc.view_settings.gamma = 1.0
    bg.inputs['Strength'].default_value = float(A.get('amb', 0.16))

IDMATS = {}
def idmat(uid):
    if uid not in IDMATS: IDMATS[uid] = L.mat_emision(f'id_{uid}', (uid * 20 / 255.0, (1.0 if uid else 0.5), 0.0), 1.0)
    return IDMATS[uid]
def render_ids(ruta):
    guard = []
    for o in col.objects:
        if o.type != 'MESH': continue
        if o.get('vidrio'): guard.append((o, None, o.hide_render)); o.hide_render = True; continue
        guard.append((o, [s.material for s in o.material_slots], None))
        if not o.material_slots: o.data.materials.append(idmat(int(o.get('uid', 0))))
        else:
            for s in o.material_slots: s.material = idmat(int(o.get('uid', 0)))
    c = sc.cycles; prev = (c.samples, c.use_denoising, c.filter_width, c.use_adaptive_sampling, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure, bg.inputs['Strength'].default_value, c.max_bounces)
    c.samples = 1; c.use_denoising = False; c.filter_width = 0.01; c.use_adaptive_sampling = False; c.max_bounces = 0
    try: sc.view_settings.look = 'None'
    except Exception: pass
    vt = 'Standard'
    for cand in ('Raw', 'Standard'):
        try: sc.view_settings.view_transform = cand; vt = cand; break
        except Exception: continue
    sc.view_settings.exposure = 0.0; bg.inputs['Strength'].default_value = 0.0
    sc.render.filepath = ruta; bpy.ops.render.render(write_still=True)
    for o, mats, hr in guard:
        if mats is None: o.hide_render = hr
        else:
            for s, m in zip(o.material_slots, mats): s.material = m
    c.samples, c.use_denoising, c.filter_width, c.use_adaptive_sampling = prev[0], prev[1], prev[2], prev[3]; c.max_bounces = prev[8]
    sc.view_settings.view_transform = prev[4]
    try: sc.view_settings.look = prev[5]
    except Exception: pass
    sc.view_settings.exposure = prev[6]; bg.inputs['Strength'].default_value = prev[7]
    return vt

def visibles(unidad=None):
    """unidad None = piso completo; si no, solo lo que pertenece a ese apartamento."""
    for o in col.objects:
        t = o.get('tipo', '')
        if unidad is None: o.hide_render = (t == 'losa_u')
        else:
            if t in ('clave',) or o.type == 'CAMERA': o.hide_render = False; continue
            v = o.get('vec', ',')
            o.hide_render = not (f',{int(unidad)},' in v) or t == 'losa' or (t == 'piso' and int(o.get('uid', 0)) != int(unidad))

cfg_cycles(MUESTRAS)
meta = {'hc': HC, 'az': AZ, 'el': EL, 'vistas': {}}
bb = E['bbox']
def exportar_proy(nombre, pr, unidades, extra=None):
    d = {'W': pr['W'], 'H': pr['H'], 'ppm': pr['ppm'], 'o': pr['px'](0, 0, 0), 'ex': [round(a - b, 4) for a, b in zip(pr['px'](1, 0, 0), pr['px'](0, 0, 0))],
         'ey': [round(a - b, 4) for a, b in zip(pr['px'](0, 1, 0), pr['px'](0, 0, 0))], 'ez': [round(a - b, 4) for a, b in zip(pr['px'](0, 0, 1), pr['px'](0, 0, 0))], 'unidades': {}}
    for k in unidades:
        u = E['unidades'][k]
        d['unidades'][k] = {'tipo': u['tipo'], 'centro': pr['px'](*u['centro'], 0), 'punto': pr['px'](*u['punto'], 0), 'arriba': pr['px'](*u['punto'], HC),
                            'region': [pr['px'](x, y, 0) for x, y in u['region']['ext']], 'cuartos': [{'grupo': c['grupo'], 'p': pr['px'](c['x'], c['y'], 0.0)} for c in CUARTOS.get(k, [])]}
    if extra: d.update(extra)
    meta['vistas'][nombre] = d

if MODO in ('piso', 'todo'):
    visibles(None)
    pr = encuadrar(bb[0], bb[1], bb[2], bb[3], -0.3, HC + 0.1, RES)
    log('render piso', pr['W'], 'x', pr['H'], 'muestras', MUESTRAS)
    sc.render.filepath = os.path.join(OUT, 'piso.png'); bpy.ops.render.render(write_still=True)
    log('render piso OK')
    if not A.get('sin_ids'):
        vt = render_ids(os.path.join(OUT, 'piso_ids.png')); log('ids OK', vt)
        exportar_proy('piso', pr, sorted(E['unidades']), {'ids_vista': vt})
    else: exportar_proy('piso', pr, sorted(E['unidades']))
if MODO in ('unidades', 'todo'):
    for k in sorted(E['unidades']):
        if SOLO and k not in SOLO: continue
        u = E['unidades'][k]; visibles(k)
        x0, y0, x1, y1 = u['bbox']
        pr = encuadrar(x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3, -0.3, HC + 0.1, RES_U, 0.03)
        log('render apto', k, pr['W'], 'x', pr['H'])
        sc.render.filepath = os.path.join(OUT, f'apto_{k}.png'); bpy.ops.render.render(write_still=True)
        exportar_proy(f'apto_{k}', pr, [k])
    visibles(None)
json.dump(meta, open(os.path.join(OUT, f'meta_{MODO}.json'), 'w'))
if A.get('guardar'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A['guardar']))
log('FIN')

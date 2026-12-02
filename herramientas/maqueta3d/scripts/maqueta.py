# MAQUETA 3D AMUEBLADA · Costa Serrana (piso tipo, Torre 1) — v2: cámara en perspectiva, corte de muros, pases de luz
# Uso:  Blender -b -P maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=m3d/out modo=piso|unidades
#       [res=2400] [muestras=128] [hc=1.4] [camaras=m3d/camaras.json] [az=] [el=] [fov=] [solo=02,03] [exp=0]
#       [pases=on,off,ids] [practicas=1] [cenit=1] [sol=1] [guardar=x.blend] [ejemplo=1]
#       [giro=N] [cuadros=0,5] [ztope=2.2] [persistente=1]   giro: N cuadros alrededor del eje vertical (cámara en órbita fija, reanudable)
import bpy, bmesh, sys, os, json, math, time, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import maqueta_lib as L
from mathutils import Vector, Euler, Matrix
from bpy_extras.object_utils import world_to_camera_view

A = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
ESC = A.get('escena', 'm3d/escena.json'); DIRM = A.get('muebles', 'm3d/muebles'); OUT = A.get('salida', 'm3d/out'); MODO = A.get('modo', 'piso')
RES = int(A.get('res', 2400)); MUESTRAS = int(A.get('muestras', 128)); HC = float(A.get('hc', 1.4 if MODO == 'piso' else 1.6))
SOLO = [s for s in A.get('solo', '').split(',') if s]; EXPO = float(A.get('exp', 0.0))
PASES = [p for p in A.get('pases', 'on').split(',') if p]
F_PRAC = float(A.get('practicas', 1.0)); F_CENIT = float(A.get('cenit', 1.0)); F_SOL = float(A.get('sol', 1.0))
GIRO = int(A.get('giro', 0)); ZTOPE = float(A.get('ztope', 2.2))
CAMS = json.load(open(A['camaras'])) if A.get('camaras') and os.path.exists(A['camaras']) else {}
os.makedirs(OUT, exist_ok=True)
E = json.load(open(ESC))
t0 = time.time()
def log(*a): print('[maqueta]', *a, f'({time.time() - t0:.1f}s)'); sys.stdout.flush()

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = bpy.data.collections.new('maqueta'); sc.collection.children.link(col); L.COL = col
M = L.crear_materiales()
M['losa_canto'] = L.mat('losa_canto', '#cfc5b5', 0.8)
M['nucleo'] = L.mat('nucleo', '#a59f95', 0.85); M['nucleo_corte'] = L.mat('nucleo_corte', '#b9b3a8', 0.8)

def etiqueta(ob, uid=0, tipo=''):
    ob['uid'] = int(uid or 0); ob['tipo'] = tipo; return ob
def hijos(ob):
    r = [ob]
    for c in ob.children: r += hijos(c)
    return r
def vaciar():
    for o in list(col.objects): bpy.data.objects.remove(o, do_unlink=True)
    for blk in (bpy.data.meshes, bpy.data.lights):
        for d in list(blk):
            if d.users == 0: blk.remove(d)
    L.LUCES.clear()

# ------------------------------------------------------------------ arquitectura
def tramo(a, b):
    ax, ay, bx, by = a[0], -a[1], b[0], -b[1]; Lg = math.hypot(bx - ax, by - ay)
    e = bpy.data.objects.new('tramo', None); col.objects.link(e); e.location = ((ax + bx) / 2, (ay + by) / 2, 0); e.rotation_euler = (0, 0, math.atan2(by - ay, bx - ax))
    return e, Lg
def a_losa(polis, uid=0):
    for a in polis: etiqueta(L.extruir('losa', a['ext'], a['huecos'], -0.36, -0.004, [M['losa_canto']]), uid, 'losa')
MATP = {'interior': 'piso', 'balcon': 'piso_balcon', 'comun': 'piso_comun'}
def a_piso(p): etiqueta(L.plano_poli('piso_' + p['mat'], p['poli']['ext'], p['poli']['huecos'], 0.0, [M[MATP[p['mat']]]]), p['u'], 'piso')
def a_muro(a, uid=0): etiqueta(L.extruir('muro', a['ext'], a['huecos'], -0.004, HC, [M['muro'], M['muro_corte']], 1), uid, 'muro')
def a_antepecho(a, uid=0):
    etiqueta(L.extruir('antepecho', a['base']['ext'], a['base']['huecos'], -0.004, 0.14, [M['muro'], M['muro_corte']], 1), uid, 'antepecho')
    for v in a['vidrio']: o = etiqueta(L.extruir('baranda', v['ext'], v['huecos'], 0.14, 1.05, [M['vidrio']]), uid, 'vidrio'); o['vidrio'] = 1
    for v in a.get('pasamanos', [a['base']]): etiqueta(L.extruir('pasamanos', v['ext'], v['huecos'], 1.05, 1.085, [M['pasamanos']]), uid, 'antepecho')
def a_ventana(v, uid=0):
    HG = min(2.3, HC - 0.05)
    e, Lg = tramo(v['a'], v['b'])
    g = L.caja(e, Lg, 0.012, HG - 0.06, 0, 0, 0.04, M['vidrio'], 0.0)
    L.caja(e, Lg, 0.07, 0.04, 0, 0, 0.0, M['metal_oscuro'], 0.004); L.caja(e, Lg, 0.05, 0.035, 0, 0, HG - 0.035, M['metal_oscuro'], 0.004)
    n = max(1, round(Lg / 1.15))
    for i in range(n + 1): L.caja(e, 0.035, 0.055, HG, -Lg / 2 + i * Lg / n, 0, 0, M['metal_oscuro'], 0.004)
    for o in hijos(e): etiqueta(o, uid, 'ventana')
    g['vidrio'] = 1
def a_puerta(d, uid=0):
    e, Lg = tramo(d['a'], d['b']); h = min(2.08, HC - 0.06)
    L.caja(e, Lg, 0.04, h, 0, 0, 0.01, M['roble'], 0.004); L.caja(e, 0.12, 0.07, 0.02, Lg / 2 - 0.1, 0, min(1.0, h - 0.2), M['metal_oscuro'], 0.004)
    for o in hijos(e): etiqueta(o, uid, 'puerta')
def a_plataforma(t, uid=0): etiqueta(L.extruir('tarima', t['poli']['ext'], t['poli']['huecos'], -0.002, t['h'], [M['teca']]), uid, 'tarima')
def dentro(pt, ext):
    x, y = pt; c = False; n = len(ext)
    for i in range(n):
        x1, y1 = ext[i]; x2, y2 = ext[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def a_escalera(s):
    c = s['caja']; p0, p1, p3 = Vector((c[0][0], -c[0][1])), Vector((c[1][0], -c[1][1])), Vector((c[3][0], -c[3][1]))
    eu, ev = (p1 - p0), (p3 - p0)
    if eu.length < ev.length: eu, ev = ev, eu
    Lr, Wr = eu.length, ev.length; cen = p0 + (p1 - p0) / 2 + (p3 - p0) / 2
    e = bpy.data.objects.new('escalera', None); col.objects.link(e); e.location = (cen.x, cen.y, 0); e.rotation_euler = (0, 0, math.atan2(eu.y, eu.x))
    n = 9; huella = min(0.29, (Lr - 1.3) / n); x0 = -Lr / 2 + 1.1
    for i in range(n):
        h = (i + 1) * 0.175
        if h <= HC: L.caja(e, huella, Wr / 2 - 0.12, h, x0 + (i + 0.5) * huella, Wr / 4, 0, M['nucleo_corte'], 0.004)
    for o in hijos(e): etiqueta(o, 0, 'escalera')

# ------------------------------------------------------------------ muebles y luces prácticas
AMOB = {}
def cargar_amoblado():
    archivos = sorted(f for f in os.listdir(DIRM) if re.fullmatch(r'\d\d\.json', f))
    if A.get('ejemplo'): archivos += [f for f in os.listdir(DIRM) if f.startswith('ejemplo')]
    for f in archivos:
        try: U = json.load(open(os.path.join(DIRM, f)))
        except Exception as ex: log('  no se pudo leer', f, ex); continue
        k = str(U['unidad'])[-2:]
        if k not in AMOB: AMOB[k] = U
cargar_amoblado()

def amoblar(k):
    U = AMOB.get(k)
    if not U: return 0
    uid = int(k); n = 0
    for m in U.get('muebles', []):
        for t in E.get('plataformas', []):                      # piezas sobre la tarima: suben; el jacuzzi queda empotrado
            if t.get('u') == k and t.get('tipo') == 'deck' and dentro((m['x'], m['y']), t['poli']['ext']):
                m = dict(m); m['z'] = t['h'] - (0.47 if m['tipo'] == 'jacuzzi' else 0.0); m['empotrado'] = True
        e = L.construir_mueble(M, m, uid, HC)
        if e:
            n += 1
            for o in hijos(e):
                etiqueta(o, uid, 'luz' if o.type == 'LIGHT' else 'mueble')
                if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'vidrio': o['vidrio'] = 1
    for c in U.get('cuartos', []):                              # luz general de cada ambiente (simula las balas del cielo raso)
        g = c['grupo'].lower(); ext = any(s in g for s in ('balc', 'jacuz', 'terraza'))
        e0 = bpy.data.objects.new('amb', None); col.objects.link(e0); e0.location = (c['x'], -c['y'], 0)
        lz = L.luz_punto(e0, 0, 0, 2.25, (16 if ext else 34), 0.3, '#ffd9ae' if ext else '#ffcf9c')
        etiqueta(e0, uid, 'amb'); etiqueta(lz, uid, 'luz')
    return n

# ------------------------------------------------------------------ mundo y luz clave
w = bpy.data.worlds.new('mundo'); sc.world = w
try: w.use_nodes = True
except Exception: pass
nt = w.node_tree; nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange')
b_h = nt.nodes.new('ShaderNodeBackground'); b_c = nt.nodes.new('ShaderNodeBackground'); mxw = nt.nodes.new('ShaderNodeMixShader'); wo = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs['Z'], mr.inputs['Value'])
mr.inputs['From Min'].default_value = 0.05; mr.inputs['From Max'].default_value = 0.75; mr.inputs['To Min'].default_value = 0.0; mr.inputs['To Max'].default_value = 1.0
nt.links.new(mr.outputs[0], mxw.inputs[0]); nt.links.new(b_h.outputs[0], mxw.inputs[1]); nt.links.new(b_c.outputs[0], mxw.inputs[2]); nt.links.new(mxw.outputs[0], wo.inputs['Surface'])
sol_d = bpy.data.lights.new('clave', 'SUN'); sol_o = bpy.data.objects.new('clave', sol_d); sc.collection.objects.link(sol_o)

AMBIENTES = {
    # cenit (color, fuerza) · horizonte (color, fuerza) · sol (color, fuerza, ángulo de suavidad) · factor de luces prácticas
    'on':  {'cenit': ('#ffe9d2', 0.54), 'hor': ('#22304d', 0.10), 'sol': ('#fff0dc', 1.5, 20), 'prac': 1.1, 'exp': 0.0},
    'off': {'cenit': ('#7f9bd2', 0.22), 'hor': ('#101a30', 0.06), 'sol': ('#a9c2ff', 0.42, 30), 'prac': 0.0, 'exp': 0.0},
}
def ambiente(nombre, az):
    a = AMBIENTES[nombre]
    b_c.inputs['Color'].default_value = (*L.lin(a['cenit'][0]), 1); b_c.inputs['Strength'].default_value = a['cenit'][1] * F_CENIT
    b_h.inputs['Color'].default_value = (*L.lin(a['hor'][0]), 1); b_h.inputs['Strength'].default_value = a['hor'][1] * F_CENIT
    sol_d.color = L.lin(a['sol'][0]); sol_d.energy = a['sol'][1] * F_SOL; sol_d.angle = math.radians(a['sol'][2])
    sol_o.rotation_euler = Euler((math.radians(float(A.get('sol_inc', 40))), 0, math.radians(az + float(A.get('sol_az', -48)))), 'XYZ')
    f = a['prac'] * F_PRAC
    for lz in L.LUCES:
        if '_e0' not in lz.data: lz.data['_e0'] = lz.data.energy
        lz.data.energy = lz.data['_e0'] * f
    for n_, m_ in L.MATS.items():
        if n_ in ('luz', 'luz_suave', 'led'):
            e = m_.node_tree.nodes.get('Emission') or next((x for x in m_.node_tree.nodes if x.type == 'EMISSION'), None)
            if e is None: continue
            if '_s0' not in m_: m_['_s0'] = e.inputs['Strength'].default_value
            e.inputs['Strength'].default_value = m_['_s0'] * max(f, 0.03)
    sc.view_settings.exposure = EXPO + a['exp']

# ------------------------------------------------------------------ cámara en perspectiva
cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'PERSP'; cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
def encuadrar(pts, az, el, fov, res, margen=0.035):
    """pts: puntos (Vector) que deben caber. Devuelve la función de proyección a píxeles."""
    cam.rotation_euler = Euler((math.radians(90 - el), 0, math.radians(az)), 'XYZ')
    R = cam.rotation_euler.to_matrix(); ex, ey, ez = R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0)), R @ Vector((0, 0, 1))
    T = sum(pts, Vector((0, 0, 0))) / len(pts); d = 60.0; t_des = math.tan(math.radians(fov) / 2)
    for _ in range(40):
        C = T + ez * d
        xs = []; ys = []
        for p in pts:
            v = p - C; z = -v.dot(ez); xs.append(v.dot(ex) / z); ys.append(v.dot(ey) / z)
        mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2; tx, ty = (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2
        T = T + ex * (mx * d) + ey * (my * d); d = d * max(tx, ty) * (1 + margen) / t_des
    tx *= 1 + margen; ty *= 1 + margen
    if tx >= ty: W = res; H = int(round(res * ty / tx / 2)) * 2
    else: H = res; W = int(round(res * tx / ty / 2)) * 2
    cam.location = T + ez * d; cam_d.sensor_fit = 'HORIZONTAL'; cam_d.sensor_width = 36.0; cam_d.lens = 18.0 / tx
    cam_d.clip_start = 0.5; cam_d.clip_end = 900
    sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
    bpy.context.view_layer.update()
    def px(x, y, z=0.0):
        c = world_to_camera_view(sc, cam, Vector((x, -y, z))); return [round(c.x * W, 1), round((1 - c.y) * H, 1)]
    return {'W': W, 'H': H, 'px': px, 'dist': round(d, 2)}
def cam_de(clave, defecto):
    c = dict(defecto); c.update(CAMS.get('defecto_' + ('piso' if clave == 'piso' else 'unidad'), {})); c.update(CAMS.get(clave, {}))
    for k in ('az', 'el', 'fov'):
        if k in A: c[k] = float(A[k])
    return c

# ------------------------------------------------------------------ render
def cfg_cycles():
    sc.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as ex: log('sin GPU:', ex)
    c = sc.cycles; c.samples = MUESTRAS; c.use_adaptive_sampling = True; c.adaptive_threshold = float(A.get('umbral', 0.012))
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
cfg_cycles()

IDMATS = {}
def idmat(uid):
    if uid not in IDMATS: IDMATS[uid] = L.mat_emision(f'id_{uid}', (uid * 20 / 255.0, (1.0 if uid else 0.5), 0.0), 1.0)
    return IDMATS[uid]
def render_ids(ruta):
    guard = []; anadidos = []
    for o in col.objects:
        if o.type != 'MESH': continue
        if o.get('vidrio'): guard.append((o, None, o.hide_render)); o.hide_render = True; continue
        guard.append((o, [s.material for s in o.material_slots], None))
        if not o.material_slots: o.data.materials.append(idmat(int(o.get('uid', 0)))); anadidos.append(o.data)
        else:
            for s in o.material_slots: s.material = idmat(int(o.get('uid', 0)))
    c = sc.cycles; prev = (c.samples, c.use_denoising, c.filter_width, c.use_adaptive_sampling, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure, c.max_bounces)
    fz = (b_c.inputs['Strength'].default_value, b_h.inputs['Strength'].default_value, sol_d.energy)
    c.samples = 1; c.use_denoising = False; c.filter_width = 0.01; c.use_adaptive_sampling = False; c.max_bounces = 0
    try: sc.view_settings.look = 'None'
    except Exception: pass
    vt = 'Standard'
    for cand in ('Raw', 'Standard'):
        try: sc.view_settings.view_transform = cand; vt = cand; break
        except Exception: continue
    sc.view_settings.exposure = 0.0; b_c.inputs['Strength'].default_value = 0.0; b_h.inputs['Strength'].default_value = 0.0; sol_d.energy = 0.0
    sc.render.filepath = ruta; bpy.ops.render.render(write_still=True)
    for o, mats, hr in guard:
        if mats is None: o.hide_render = hr
        else:
            for s, m in zip(o.material_slots, mats): s.material = m
    for me in anadidos: me.materials.pop()
    c.samples, c.use_denoising, c.filter_width, c.use_adaptive_sampling = prev[0], prev[1], prev[2], prev[3]; c.max_bounces = prev[7]
    sc.view_settings.view_transform = prev[4]
    try: sc.view_settings.look = prev[5]
    except Exception: pass
    sc.view_settings.exposure = prev[6]; b_c.inputs['Strength'].default_value, b_h.inputs['Strength'].default_value, sol_d.energy = fz
    return vt

def puntos_caja(x0, y0, x1, y1, z0, z1): return [Vector((x, -y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
def puntos_poli(ext, z0, z1): return [Vector((x, -y, z)) for x, y in ext for z in (z0, z1)]
def caja_px(pr, ext, z0, z1):
    q = [pr['px'](x, y, z) for x, y in ext for z in (z0, z1)]
    return [min(p[0] for p in q), min(p[1] for p in q), max(p[0] for p in q), max(p[1] for p in q)]
def datos_unidad(pr, k):
    u = E['unidades'][k]; cu = AMOB.get(k, {}).get('cuartos', [])
    return {'tipo': u['tipo'], 'centro': pr['px'](*u['centro'], 0), 'punto': pr['px'](*u['punto'], 0), 'etiqueta': pr['px'](*u['punto'], HC + 0.25),
            'caja': caja_px(pr, u['region']['ext'], 0, HC), 'contorno': [pr['px'](x, y, 0) for x, y in u['region']['ext']],
            'cuartos': [{'grupo': c['grupo'], 'p': pr['px'](c['x'], c['y'], 0.0), 'alto': pr['px'](c['x'], c['y'], 1.2)} for c in cu]}


# ------------------------------------------------------------------ giro (turntable): órbita con blanco, distancia, lente y tamaño fijos
def ejes_cam(az, el):
    R = Euler((math.radians(90 - el), 0, math.radians(az)), 'XYZ').to_matrix()
    return R @ Vector((1, 0, 0)), R @ Vector((0, 1, 0)), R @ Vector((0, 0, 1))
def orbita(pts, az0, el, fov, res, n, margen=0.04):
    """Como encuadrar, pero evalúa las n orientaciones y toma el peor caso: un solo blanco T, distancia d, lente y W×H."""
    azs = [az0 + k * 360.0 / n for k in range(n)]; EJ = [ejes_cam(a, el) for a in azs]
    T = Vector(((min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2,
                (min(p.z for p in pts) + max(p.z for p in pts)) / 2)); d = 60.0; t_des = math.tan(math.radians(fov) / 2)
    for _ in range(80):
        X = Y = 0.0; corr = Vector((0, 0, 0))
        for ex, ey, ez in EJ:
            C = T + ez * d; xs = []; ys = []
            for p in pts:
                v = p - C; z = -v.dot(ez); xs.append(v.dot(ex) / z); ys.append(v.dot(ey) / z)
            corr += ex * ((max(xs) + min(xs)) / 2 * d) + ey * ((max(ys) + min(ys)) / 2 * d)
            X = max(X, max(abs(x) for x in xs)); Y = max(Y, max(abs(y) for y in ys))
        T = T + corr / len(EJ); d = d * max(X, Y) * (1 + margen) / t_des
    tx, ty = X * (1 + margen), Y * (1 + margen)
    if tx >= ty: W = res; H = int(round(res * ty / tx / 2)) * 2
    else: H = res; W = int(round(res * tx / ty / 2)) * 2
    cam_d.sensor_fit = 'HORIZONTAL'; cam_d.sensor_width = 36.0; cam_d.lens = 18.0 / tx; cam_d.clip_start = 0.5; cam_d.clip_end = 900
    sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
    def poner(k):
        ex, ey, ez = EJ[k]
        cam.rotation_euler = Euler((math.radians(90 - el), 0, math.radians(azs[k])), 'XYZ'); cam.location = T + ez * d
        bpy.context.view_layer.update()
        def px(x, y, z=0.0):
            c = world_to_camera_view(sc, cam, Vector((x, -y, z))); return [round(c.x * W, 1), round((1 - c.y) * H, 1)]
        return {'W': W, 'H': H, 'px': px, 'dist': round(d, 2)}
    return {'W': W, 'H': H, 'azs': azs, 'poner': poner, 'dist': round(d, 2), 'lente': round(cam_d.lens, 3), 'blanco': [round(T.x, 3), round(-T.y, 3), round(T.z, 3)]}
def girar(clave, prefijo, ext_caja, c, pases, datos, guardar_meta):
    """Calcula los metadatos de los GIRO cuadros (siempre) y renderiza los que falten (reanudable)."""
    pts = [Vector((x, -y, z)) for x, y in ext_caja for z in (-0.36, ZTOPE)]
    ob = orbita(pts, c['az'], c['el'], c['fov'], RES, GIRO)
    v = {'W': ob['W'], 'H': ob['H'], 'n': GIRO, 'az0': c['az'], 'el': c['el'], 'fov': c['fov'], 'dist': ob['dist'], 'lente': ob['lente'], 'blanco': ob['blanco'], 'cuadros': []}
    for k in range(GIRO):
        pr = ob['poner'](k); cu = {'az': round(ob['azs'][k] % 360, 3), 'caja': caja_px(pr, ext_caja, -0.36, ZTOPE)}; cu.update(datos(pr)); v['cuadros'].append(cu)
    guardar_meta(clave, v)
    ruta = lambda k, pase: os.path.join(OUT, prefijo(k, pase))
    solo_c = {int(x) for x in A.get('cuadros', '').split(',') if x}                   # cuadros=0,16 → sólo esos (pruebas)
    falta = [(k, p) for k in range(GIRO) for p in pases if not os.path.exists(ruta(k, p)) and (not solo_c or k in solo_c)]
    log(f'giro {clave}: {ob["W"]}x{ob["H"]} d={ob["dist"]} lente={ob["lente"]} · faltan {len(falta)} de {GIRO * len(pases)} imágenes')
    return ob, falta, ruta
def render_giro(clave, ob, falta, ruta):
    if not falta: return
    if A.get('persistente', '1') == '1': sc.render.use_persistent_data = True
    hechos = 0; t1 = time.time()
    for k in sorted({k for k, _ in falta}):
        ob['poner'](k); az = ob['azs'][k]
        for pase in [p for kk, p in falta if kk == k]:
            if pase == 'ids': render_ids(ruta(k, 'ids'))
            else:
                ambiente(pase, az); sc.render.filepath = ruta(k, pase); bpy.ops.render.render(write_still=True)
            hechos += 1
        log(f'giro {clave} cuadro {k:02d} (az {az % 360:.1f}) OK · {hechos}/{len(falta)} · {(time.time() - t1) / hechos:.1f} s/imagen')

meta = {'hc': HC, 'modo': MODO, 'vistas': {}}

if MODO == 'piso':
    a_losa(E['losa'])
    for p in E['pisos']: a_piso(p)
    for m in E['muros']: a_muro(m['poli'], m['u'])
    for b in E['bloques']: etiqueta(L.extruir('foso', b['poli']['ext'], b['poli']['huecos'], 0.0, HC - 0.02, [M['nucleo'], M['nucleo_corte']], 1), 0, 'foso')
    for a in E['antepechos']: a_antepecho(a, a['vecinos'][0] if len(a['vecinos']) == 1 else 0)
    for v in E['vidrios']: a_ventana(v, v['vecinos'][0] if len(v['vecinos']) == 1 else 0)
    for d in E['puertas']: a_puerta(d, d['vecinos'][0] if len(d['vecinos']) == 1 else 0)
    for s in E['escaleras']: a_escalera(s)
    for t in E.get('plataformas', []): a_plataforma(t, int(t['u']))
    log('arquitectura lista:', len(col.objects), 'objetos')
    for k in sorted(E['unidades']):
        n = amoblar(k); log(f'apto {k}: {n} muebles')
    for x in range(6, 37, 4):                                                    # luces del corredor
        e0 = bpy.data.objects.new('amb_c', None); col.objects.link(e0); e0.location = (x, -11.3, 0)
        etiqueta(L.luz_punto(e0, 0, 0, 2.25, 18, 0.3, '#ffd9b0'), 0, 'luz')
    NOM = A.get('nombre', 'piso')                                               # 'piso' (apaisado) o 'piso_v' (vertical, para celular)
    c = cam_de(NOM if NOM in CAMS else 'piso', {'az': 20, 'el': 52, 'fov': 22}); bb = E['bbox']
    pts = [Vector((x, -y, z)) for a in E['losa'] for x, y in a['ext'] for z in (-0.36, HC)]
    if GIRO:
        meta['modo'] = 'giro_piso'; extp = [p for a in E['losa'] for p in a['ext']]
        def dpiso(pr):
            r = {}
            for k in sorted(E['unidades']):
                du = datos_unidad(pr, k); r[k] = {'etiqueta': du['etiqueta'], 'centro': du['centro'], 'caja': du['caja']}
            return {'unidades': r}
        def gm(clave, v):
            meta['vistas'][clave] = v; json.dump(meta, open(os.path.join(OUT, f'meta_giro_{NOM}.json'), 'w'))
        ob, falta, ruta = girar(NOM, lambda k, p: f'{NOM}_{p}_{k:02d}.png', extp, c, PASES, dpiso, gm)
        render_giro(NOM, ob, falta, ruta); log('FIN'); sys.exit(0)
    pr = encuadrar(pts, c['az'], c['el'], c['fov'], RES)
    v = {'W': pr['W'], 'H': pr['H'], 'cam': c, 'unidades': {k: datos_unidad(pr, k) for k in sorted(E['unidades'])}}
    for pase in PASES:
        if pase == 'ids':
            v['ids_vista'] = render_ids(os.path.join(OUT, f'{NOM}_ids.png')); log('ids OK'); continue
        ambiente(pase, c['az']); log('render piso', pase, pr['W'], 'x', pr['H'], 'muestras', MUESTRAS)
        sc.render.filepath = os.path.join(OUT, f'{NOM}_{pase}.png'); bpy.ops.render.render(write_still=True); log('render piso', pase, 'OK')
    meta['vistas'][NOM] = v
else:
    for k in sorted(E['unidades']):
        if SOLO and k not in SOLO: continue
        u = E['unidades'][k]; uid = int(k)
        if GIRO:
            c = cam_de(k, {'az': 200 if u['centro'][1] < 11.3 else 20, 'el': 50, 'fov': 24})
            extu = [p for a in u.get('losa', []) for p in a['ext']]
            if not extu: x0, y0, x1, y1 = u['bbox']; extu = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            def dapto(pr, k=k): return {'cuartos': datos_unidad(pr, k)['cuartos']}
            def gm(clave, v):
                meta['modo'] = 'giro_unidades'; meta['vistas'][clave] = v
                json.dump(meta, open(os.path.join(OUT, 'meta_giro_unidades' + ('_' + '_'.join(SOLO) if SOLO else '') + '.json'), 'w'))
            ob, falta, ruta = girar(f'apto_{k}', lambda kk, p, k=k: f'apto_{k}_{kk:02d}.png', extu, c, ['on'], dapto, gm)
            if not falta: continue
        vaciar()
        a_losa(u.get('losa', []), uid)
        for p in E['pisos']:
            if p['u'] == k: a_piso(p)
        for m in u.get('muros', []): a_muro(m, uid)
        for a in u.get('antepechos', []): a_antepecho(a, uid)
        for t in u.get('plataformas', []): a_plataforma(t, uid)
        for vv in E['vidrios']:
            if k in vv['vecinos']: a_ventana(vv, uid)
        for d in E['puertas']:
            if k in d['vecinos']: a_puerta(d, uid)
        n = amoblar(k)
        if GIRO:
            ob['poner'](0); render_giro(f'apto_{k}', ob, falta, ruta); continue
        c = cam_de(k, {'az': 200 if u['centro'][1] < 11.3 else 20, 'el': 50, 'fov': 24})
        pts = [Vector((x, -y, z)) for a in u.get('losa', []) for x, y in a['ext'] for z in (-0.36, HC)] or puntos_caja(*u['bbox'], -0.36, HC)
        pr = encuadrar(pts, c['az'], c['el'], c['fov'], RES)
        for pase in PASES:
            if pase == 'ids': continue
            ambiente(pase, c['az']); log(f'render apto {k} ({n} muebles)', pase, pr['W'], 'x', pr['H'])
            sc.render.filepath = os.path.join(OUT, f'apto_{k}_{pase}.png' if len(PASES) > 1 else f'apto_{k}.png'); bpy.ops.render.render(write_still=True)
        d = datos_unidad(pr, k); d.update({'W': pr['W'], 'H': pr['H'], 'cam': c}); meta['vistas'][f'apto_{k}'] = d
        if A.get('guardar'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A['guardar']).replace('.blend', f'_{k}.blend'))

if GIRO: log('FIN'); sys.exit(0)
sufijo = ('' if not SOLO else '_' + '_'.join(SOLO)) if MODO != 'piso' else ('' if A.get('nombre', 'piso') == 'piso' else '_v')
json.dump(meta, open(os.path.join(OUT, f'meta_{MODO}{sufijo}.json'), 'w'))
if A.get('guardar') and MODO == 'piso': bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A['guardar']))
log('FIN')

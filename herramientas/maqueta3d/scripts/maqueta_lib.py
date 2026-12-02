# Biblioteca de la maqueta: materiales procedurales, primitivas y muebles (Blender 5.x, Cycles)
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon

COL = None          # colección activa (la fija maqueta.py)
LUCES = []          # (objeto luz, vecinos/unidad) para poder apagarlas por apartamento
ESCALA_LUZ = 1.0

def lin(h):
    h = h.lstrip('#'); r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b))

# ------------------------------------------------------------------ materiales
MATS = {}
def _nuevo(nombre):
    m = bpy.data.materials.new(nombre)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    return m, nt, b, out
def _set(b, **kw):
    for k, v in kw.items():
        if k in b.inputs: b.inputs[k].default_value = v
def mat(nombre, color, rough=0.5, metal=0.0, **kw):
    if nombre in MATS: return MATS[nombre]
    m, nt, b, out = _nuevo(nombre)
    c = lin(color) if isinstance(color, str) else color
    _set(b, **{'Base Color': (*c, 1), 'Roughness': rough, 'Metallic': metal})
    _set(b, **kw)
    MATS[nombre] = m; return m
def mat_emision(nombre, color, fuerza):
    if nombre in MATS: return MATS[nombre]
    m = bpy.data.materials.new(nombre)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*(lin(color) if isinstance(color, str) else color), 1); e.inputs['Strength'].default_value = fuerza
    nt.links.new(e.outputs[0], out.inputs['Surface']); MATS[nombre] = m; return m
def mat_vidrio(nombre='vidrio', tinte='#eef6f4', rough=0.02, reflejo=0.45, velo_f=0.07):
    if nombre in MATS: return MATS[nombre]
    m = bpy.data.materials.new(nombre)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); g = nt.nodes.new('ShaderNodeBsdfGlass'); t = nt.nodes.new('ShaderNodeBsdfTransparent')
    lp = nt.nodes.new('ShaderNodeLightPath'); mx = nt.nodes.new('ShaderNodeMixShader'); mx2 = nt.nodes.new('ShaderNodeMixShader')
    gl = nt.nodes.new('ShaderNodeBsdfGlossy'); fr = nt.nodes.new('ShaderNodeFresnel')
    g.inputs['Color'].default_value = (*lin(tinte), 1); g.inputs['Roughness'].default_value = rough; g.inputs['IOR'].default_value = 1.45
    t.inputs['Color'].default_value = (*lin(tinte), 1)
    gl.inputs['Roughness'].default_value = 0.03; fr.inputs['IOR'].default_value = 1.45
    # vidrio fino: transparente + reflejo de Fresnel; las sombras lo atraviesan
    # el reflejo solo en caras de frente (por detrás el Fresnel da reflexión interna total y el vidrio se vuelve negro)
    geo = nt.nodes.new('ShaderNodeNewGeometry'); inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    nt.links.new(geo.outputs['Backfacing'], inv.inputs[1]); nt.links.new(fr.outputs[0], mul.inputs[0]); nt.links.new(inv.outputs[0], mul.inputs[1])
    ate = nt.nodes.new('ShaderNodeMath'); ate.operation = 'MULTIPLY'; ate.inputs[1].default_value = reflejo            # reflejo atenuado: en maqueta el vidrio debe leerse claro
    nt.links.new(mul.outputs[0], ate.inputs[0])
    velo = nt.nodes.new('ShaderNodeBsdfDiffuse'); velo.inputs['Color'].default_value = (*lin('#dfeeee'), 1); mxv = nt.nodes.new('ShaderNodeMixShader'); mxv.inputs[0].default_value = velo_f
    nt.links.new(t.outputs[0], mxv.inputs[1]); nt.links.new(velo.outputs[0], mxv.inputs[2])                              # velo lechoso muy leve para que el vidrio se vea
    nt.links.new(ate.outputs[0], mx.inputs[0]); nt.links.new(mxv.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2])
    sm = nt.nodes.new('ShaderNodeMath'); sm.operation = 'MAXIMUM'
    nt.links.new(lp.outputs['Is Shadow Ray'], sm.inputs[0]); nt.links.new(lp.outputs['Is Diffuse Ray'], sm.inputs[1])
    nt.links.new(sm.outputs[0], mx2.inputs[0]); nt.links.new(mx.outputs[0], mx2.inputs[1]); nt.links.new(t.outputs[0], mx2.inputs[2])
    nt.links.new(mx2.outputs[0], out.inputs['Surface']); MATS[nombre] = m; return m

def mat_baldosa(nombre, c1, c2, junta, lado=0.6, rough=0.32, relieve=0.08):
    if nombre in MATS: return MATS[nombre]
    m, nt, b, out = _nuevo(nombre)
    tc = nt.nodes.new('ShaderNodeTexCoord'); br = nt.nodes.new('ShaderNodeTexBrick')
    br.offset = 0.0; br.squash = 1.0
    br.inputs['Color1'].default_value = (*lin(c1), 1); br.inputs['Color2'].default_value = (*lin(c2), 1); br.inputs['Mortar'].default_value = (*lin(junta), 1)
    br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.004; br.inputs['Mortar Smooth'].default_value = 0.2
    br.inputs['Bias'].default_value = 0.0; br.inputs['Brick Width'].default_value = lado; br.inputs['Row Height'].default_value = lado
    nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    # veteado muy suave
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1.7; no.inputs['Detail'].default_value = 6.0
    nt.links.new(tc.outputs['Object'], no.inputs['Vector'])
    mx = nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs['Fac'].default_value = 0.12
    nt.links.new(br.outputs['Color'], mx.inputs['Color1']); nt.links.new(no.outputs['Fac'], mx.inputs['Color2'])
    nt.links.new(mx.outputs[0], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = relieve; bp.inputs['Distance'].default_value = 0.002; bp.invert = True
    nt.links.new(br.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    _set(b, Roughness=rough); MATS[nombre] = m; return m

def mat_madera(nombre, c1, c2, rough=0.42, escala=1.0, eje='X'):
    if nombre in MATS: return MATS[nombre]
    m, nt, b, out = _nuevo(nombre)
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0 * escala, 9.0 * escala, 9.0 * escala) if eje == 'X' else (9.0 * escala, 1.0 * escala, 9.0 * escala)
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 3.2; no.inputs['Detail'].default_value = 5.0; no.inputs['Roughness'].default_value = 0.62
    if 'Distortion' in no.inputs: no.inputs['Distortion'].default_value = 0.6
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.28; cr.color_ramp.elements[1].position = 0.74
    cr.color_ramp.elements[0].color = (*lin(c2), 1); cr.color_ramp.elements[1].color = (*lin(c1), 1)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs[0], no.inputs['Vector']); nt.links.new(no.outputs['Fac'], cr.inputs['Fac'])
    nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.05; bp.inputs['Distance'].default_value = 0.001
    nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    _set(b, Roughness=rough); MATS[nombre] = m; return m

def mat_tela(nombre, color, rough=0.92, trama=260.0, fuerza=0.12):
    if nombre in MATS: return MATS[nombre]
    m, nt, b, out = _nuevo(nombre)
    tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = trama; no.inputs['Detail'].default_value = 2.0
    nt.links.new(tc.outputs['Object'], no.inputs['Vector'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = fuerza; bp.inputs['Distance'].default_value = 0.002
    nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    _set(b, **{'Base Color': (*lin(color), 1), 'Roughness': rough, 'Sheen Weight': 0.35})
    MATS[nombre] = m; return m

def mat_hojas(nombre, c1, c2):
    if nombre in MATS: return MATS[nombre]
    m, nt, b, out = _nuevo(nombre)
    oi = nt.nodes.new('ShaderNodeObjectInfo'); geo = nt.nodes.new('ShaderNodeNewGeometry')
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*lin(c2), 1); cr.color_ramp.elements[1].color = (*lin(c1), 1)
    nt.links.new(geo.outputs['Random Per Island'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])
    _set(b, Roughness=0.45, **{'Subsurface Weight': 0.0, 'Sheen Weight': 0.2})
    MATS[nombre] = m; return m

def crear_materiales():
    M = {}
    M['muro'] = mat('muro', '#efe8dc', 0.88)
    M['muro_corte'] = mat('muro_corte', '#f6f1e7', 0.8)
    M['losa'] = mat('losa', '#d6cec1', 0.85)
    M['piso'] = mat_baldosa('piso', '#dccfbb', '#d5c7b2', '#b9ac98', 0.6, 0.3)
    M['piso_balcon'] = mat_baldosa('piso_balcon', '#b3aa9b', '#aaa192', '#8b8377', 0.6, 0.5)
    M['piso_comun'] = mat_baldosa('piso_comun', '#8d8880', '#878279', '#6f6a63', 0.8, 0.5)
    M['piso_ducha'] = mat_baldosa('piso_ducha', '#8f8a82', '#878279', '#6f6a62', 0.15, 0.5)
    M['roble'] = mat_madera('roble', '#cfae84', '#b08d63')
    M['roble_y'] = mat_madera('roble_y', '#cfae84', '#b08d63', eje='Y')
    M['nogal'] = mat_madera('nogal', '#7a5639', '#553a26')
    M['teca'] = mat_madera('teca', '#b58a5e', '#93693f', 0.6)
    M['tela_crema'] = mat_tela('tela_crema', '#e9e0cf')
    M['tela_blanca'] = mat_tela('tela_blanca', '#f3efe6', 0.9, 320, 0.08)
    M['tela_arena'] = mat_tela('tela_arena', '#cdbb9d')
    M['tela_salvia'] = mat_tela('tela_salvia', '#8c9c79')
    M['tela_verde'] = mat_tela('tela_verde', '#4e6b55')
    M['tela_terracota'] = mat_tela('tela_terracota', '#c47f61')
    M['tela_gris'] = mat_tela('tela_gris', '#a9a59c')
    M['alfombra'] = mat_tela('alfombra', '#d9cdb7', 1.0, 90, 0.35)
    M['alfombra2'] = mat_tela('alfombra2', '#c5b79d', 1.0, 90, 0.35)
    M['ratan'] = mat_tela('ratan', '#b98f5e', 0.8, 120, 0.5)
    M['ceramica'] = mat('ceramica', '#f7f6f2', 0.12)
    M['cuarzo'] = mat('cuarzo', '#f1eeea', 0.22)
    M['piedra'] = mat('piedra', '#d8d0c3', 0.4)
    M['negro'] = mat('negro', '#141414', 0.35)
    M['negro_brillo'] = mat('negro_brillo', '#0b0b0c', 0.06)
    M['acero'] = mat('acero', '#b9bbbd', 0.32, 1.0)
    M['cromo'] = mat('cromo', '#d9dadb', 0.12, 1.0)
    M['laton'] = mat('laton', '#c9a468', 0.3, 1.0)
    M['metal_oscuro'] = mat('metal_oscuro', '#2b2a28', 0.45, 0.9)
    M['pasamanos'] = mat('pasamanos', '#c2ab84', 0.34, 1.0)
    M['blanco'] = mat('blanco', '#f4f2ee', 0.45)
    M['matera_crema'] = mat('matera_crema', '#e6dfd2', 0.6)
    M['matera_terracota'] = mat('matera_terracota', '#b46a4c', 0.75)
    M['matera_gris'] = mat('matera_gris', '#4a4b4c', 0.6)
    M['tierra'] = mat('tierra', '#3a2c22', 1.0)
    M['hojas'] = mat_hojas('hojas', '#5a8a45', '#2f5c2e')
    M['hojas_oliva'] = mat_hojas('hojas_oliva', '#8a9a6a', '#55683f')
    M['tronco'] = mat('tronco', '#6a5544', 0.9)
    M['vidrio'] = mat_vidrio()
    M['espejo'] = mat('espejo', '#e8edee', 0.03, 1.0)
    M['agua'] = mat('agua', '#5fd0dc', 0.03, **{'Emission Color': (*lin('#3ec6d6'), 1), 'Emission Strength': 1.1, 'IOR': 1.33})
    M['luz'] = mat_emision('luz', '#ffcf94', 26.0)
    M['luz_suave'] = mat_emision('luz_suave', '#ffd6a2', 9.0)
    M['led'] = mat_emision('led', '#ffc47e', 34.0)
    M['pantalla'] = mat('pantalla', '#0a0b0d', 0.08, **{'Emission Color': (*lin('#5f7fa8'), 1), 'Emission Strength': 0.15})
    M['libro1'] = mat('libro1', '#c9b99b', 0.8); M['libro2'] = mat('libro2', '#7f8f73', 0.8); M['libro3'] = mat('libro3', '#b9785c', 0.8); M['libro4'] = mat('libro4', '#e9e3d6', 0.8)
    return M

# ------------------------------------------------------------------ mallas de arquitectura
def _obj(nombre, me, mats=None, padre=None):
    ob = bpy.data.objects.new(nombre, me); COL.objects.link(ob)
    for m in (mats or []): me.materials.append(m)
    if padre is not None: ob.parent = padre
    return ob
def _normales(me):
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()

def extruir(nombre, ext, huecos, z0, z1, mats, tapa_mat=None):
    """Polígono del plano (x, y hacia abajo) → sólido entre z0 y z1. mats[0] lados y base; tapa_mat índice de la cara superior."""
    lazos = [ext] + list(huecos or [])
    V2 = []; idl = []
    for lz in lazos:
        ids = []
        for x, y in lz: ids.append(len(V2)); V2.append((x, -y))
        idl.append(ids)
    tris = tessellate_polygon([[Vector((V2[i][0], V2[i][1], 0.0)) for i in ids] for ids in idl])
    n = len(V2)
    V = [(x, y, z0) for x, y in V2] + [(x, y, z1) for x, y in V2]
    F = []; nt = 0
    for a, b, c in tris: F.append((a + n, b + n, c + n)); nt += 1
    for a, b, c in tris: F.append((c, b, a))
    for ids in idl:
        m = len(ids)
        for i in range(m):
            a, b = ids[i], ids[(i + 1) % m]; F.append((a, b, b + n, a + n))
    me = bpy.data.meshes.new(nombre); me.from_pydata(V, [], F); me.update(); _normales(me)
    ob = _obj(nombre, me, mats)
    if tapa_mat is not None and len(mats) > tapa_mat:
        for i in range(nt): me.polygons[i].material_index = tapa_mat
    return ob

def plano_poli(nombre, ext, huecos, z, mats):
    lazos = [ext] + list(huecos or []); V = []; idl = []
    for lz in lazos:
        ids = []
        for x, y in lz: ids.append(len(V)); V.append((x, -y, z))
        idl.append(ids)
    tris = tessellate_polygon([[Vector(V[i]) for i in ids] for ids in idl])
    me = bpy.data.meshes.new(nombre); me.from_pydata(V, [], [tuple(t) for t in tris]); me.update(); _normales(me)
    # normal hacia arriba
    if me.polygons and me.polygons[0].normal.z < 0:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.reverse_faces(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    return _obj(nombre, me, mats)

# ------------------------------------------------------------------ primitivas de mobiliario (coordenadas locales del mueble)
def _suave(me):
    for f in me.polygons: f.use_smooth = True
def caja(p, sx, sy, sz, x=0.0, y=0.0, z=0.0, m=None, bisel=0.008, seg=2, rz=0.0, rx=0.0, ry=0.0, sub=0, nombre='caja'):
    """Caja de tamaño (sx, sy, sz) centrada en (x, y) con su BASE en z."""
    me = bpy.data.meshes.new(nombre); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts[:]); bm.to_mesh(me); bm.free()
    ob = _obj(nombre, me, [m] if m else None, p)
    ob.location = (x, y, z + sz / 2.0); ob.rotation_euler = (rx, ry, rz)
    if bisel and bisel > 0:
        b = ob.modifiers.new('bisel', 'BEVEL'); b.width = min(bisel, min(sx, sy, sz) * 0.48); b.segments = seg; b.limit_method = 'ANGLE'
        try: b.harden_normals = True
        except Exception: pass
        _suave(me)
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = sub; s.render_levels = sub; _suave(me)
    return ob
def cojin(p, sx, sy, sz, x=0.0, y=0.0, z=0.0, m=None, rz=0.0, rx=0.0, ry=0.0, nombre='cojin'):
    return caja(p, sx, sy, sz, x, y, z, m, bisel=min(sz * 0.46, 0.07), seg=5, rz=rz, rx=rx, ry=ry, sub=1, nombre=nombre)
def cilindro(p, r, h, x=0.0, y=0.0, z=0.0, m=None, r2=None, n=40, bisel=0.0, rx=0.0, ry=0.0, rz=0.0, nombre='cil'):
    me = bpy.data.meshes.new(nombre); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=(r if r2 is None else r2), depth=h)
    bm.to_mesh(me); bm.free(); ob = _obj(nombre, me, [m] if m else None, p)
    ob.location = (x, y, z + h / 2.0); ob.rotation_euler = (rx, ry, rz); _suave(me)
    if bisel > 0:
        b = ob.modifiers.new('bisel', 'BEVEL'); b.width = bisel; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50)
        try: b.harden_normals = True
        except Exception: pass
    else:
        e = ob.modifiers.new('borde', 'EDGE_SPLIT'); e.split_angle = math.radians(50)
    return ob
def esfera(p, r, x=0.0, y=0.0, z=0.0, m=None, esc=(1, 1, 1), n=24, nombre='esf'):
    me = bpy.data.meshes.new(nombre); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(8, n // 2), radius=r)
    bm.to_mesh(me); bm.free(); ob = _obj(nombre, me, [m] if m else None, p); ob.location = (x, y, z); ob.scale = esc; _suave(me); return ob
def toro(p, R, r, x=0.0, y=0.0, z=0.0, m=None, n=48, k=14, nombre='toro'):
    V = []; F = []
    for i in range(n):
        a = 2 * math.pi * i / n
        for j in range(k):
            b = 2 * math.pi * j / k
            V.append(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
    for i in range(n):
        for j in range(k):
            F.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k))
    me = bpy.data.meshes.new(nombre); me.from_pydata(V, [], F); me.update(); _normales(me); _suave(me)
    ob = _obj(nombre, me, [m] if m else None, p); ob.location = (x, y, z); return ob
def arco_pared(p, r, h, grosor, a0, a1, x=0.0, y=0.0, z=0.0, m=None, n=18, nombre='arco'):
    """Pared curva (sector de cilindro hueco) entre los ángulos a0..a1 (grados, 0 = +X local)."""
    V = []; F = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); c, s = math.cos(a), math.sin(a)
        V += [((r - grosor) * c, (r - grosor) * s, 0), (r * c, r * s, 0), (r * c, r * s, h), ((r - grosor) * c, (r - grosor) * s, h)]
    for i in range(n):
        a = i * 4; b = a + 4
        F += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)]
    F += [(0, 1, 2, 3), (n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)]
    me = bpy.data.meshes.new(nombre); me.from_pydata(V, [], F); me.update(); _normales(me); _suave(me)
    ob = _obj(nombre, me, [m] if m else None, p); ob.location = (x, y, z)
    e = ob.modifiers.new('borde', 'EDGE_SPLIT'); e.split_angle = math.radians(40); return ob
def luz_punto(p, x, y, z, watts, radio=0.08, color='#ffd4a6', nombre='luz'):
    l = bpy.data.lights.new(nombre, 'POINT'); l.energy = watts * ESCALA_LUZ; l.shadow_soft_size = radio; l.color = lin(color)
    ob = bpy.data.objects.new(nombre, l); COL.objects.link(ob); ob.parent = p; ob.location = (x, y, z)
    LUCES.append(ob); return ob
def vacio(nombre, x, y, rot_grados):
    e = bpy.data.objects.new(nombre, None); COL.objects.link(e); e.location = (x, -y, 0.0); e.rotation_euler = (0, 0, -math.radians(rot_grados)); e.empty_display_size = 0.2
    return e

# ------------------------------------------------------------------ MUEBLES
# Marco local: X = ancho, FRENTE = -Y, atrás = +Y, Z arriba. Origen: centro de la huella, en el piso.
def _rnd(m): return random.Random(int((m.get('x', 0) * 1000 + m.get('y', 0) * 7919)) & 0xffffff)

def m_cama(p, M, m, R, HC=2.45):
    w = float(m.get('w', 1.6)); d = float(m.get('d', 2.1)); acento = R.choice(['tela_salvia', 'tela_terracota', 'tela_arena'])
    caja(p, w + 0.04, d - 0.1, 0.07, 0, -0.03, 0.0, M['metal_oscuro'], 0.0)                       # zócalo retranqueado
    caja(p, w + 0.08, d - 0.06, 0.24, 0, -0.03, 0.07, M['roble'], 0.012)                            # base
    cojin(p, w, d - 0.14, 0.24, 0, -0.03, 0.31, M['tela_blanca'])                                  # colchón
    cojin(p, w + 0.06, (d - 0.14) * 0.6, 0.075, 0, -0.03 - (d - 0.14) * 0.2, 0.52, M['tela_crema'])  # edredón
    cojin(p, w + 0.08, 0.5, 0.05, 0, -d / 2 + 0.42, 0.585, M[acento])                              # pie de cama
    n = 2 if w >= 1.3 else 1
    for i in range(n):
        px = (i - (n - 1) / 2) * (w / n)
        cojin(p, w / n - 0.12, 0.42, 0.15, px, d / 2 - 0.36, 0.55, M['tela_blanca'], rx=math.radians(-12))
        cojin(p, w / n - 0.2, 0.34, 0.13, px, d / 2 - 0.62, 0.57, M['tela_crema'], rx=math.radians(-20))
    cojin(p, 0.42, 0.26, 0.12, 0, d / 2 - 0.82, 0.6, M[acento], rx=math.radians(-25))
    caja(p, w + 0.3, 0.07, 1.12, 0, d / 2 - 0.045, 0.0, M['tela_arena'], 0.03, 4)                   # cabecero tapizado
    hp = HC - 0.02; pw = w + 1.0; k = max(8, int(pw / 0.06))                                       # panel de listones tras la cama
    caja(p, pw, 0.008, hp, 0, d / 2 - 0.004, 0.0, M['nogal'], 0.0)
    for i in range(k): caja(p, 0.03, 0.016, hp, -pw / 2 + (i + 0.5) * pw / k, d / 2 - 0.014, 0.0, M['roble_y'], 0.002)
    caja(p, w + 0.26, 0.014, 0.025, 0, d / 2 - 0.085, 1.125, M['led'], 0)                           # línea de luz sobre el cabecero
def m_mesa_noche(p, M, m, R):
    caja(p, 0.45, 0.40, 0.4, 0, 0, 0.06, M['roble'], 0.01); caja(p, 0.39, 0.01, 0.14, 0, -0.203, 0.27, M['roble_y'], 0.003)
    caja(p, 0.41, 0.36, 0.06, 0, 0, 0.0, M['metal_oscuro'], 0)
    if m.get('lampara', True):
        cilindro(p, 0.055, 0.02, 0, 0.03, 0.46, M['laton']); cilindro(p, 0.008, 0.2, 0, 0.03, 0.48, M['laton'])
        cilindro(p, 0.085, 0.15, 0, 0.03, 0.66, M['luz_suave'], r2=0.06)
        luz_punto(p, 0, 0.03, 0.74, 14, 0.07)
def m_sofa(p, M, m, R, tela='tela_crema', bajo=False):
    w = float(m.get('w', 2.0)); d = float(m.get('d', 0.92)); T = M[tela]; n = max(2, round(w / 0.78)); acento = R.choice(['tela_salvia', 'tela_terracota', 'tela_verde'])
    for sx in (-1, 1):
        for sy in (-1, 1): cilindro(p, 0.025, 0.1, sx * (w / 2 - 0.1), sy * (d / 2 - 0.1), 0, M['nogal'], n=12)
    caja(p, w, d, 0.2, 0, 0, 0.1, T, 0.04, 4)
    for sx in (-1, 1): cojin(p, 0.17, d, 0.34, sx * (w / 2 - 0.085), 0, 0.26, T)
    aw = (w - 0.34) / n
    for i in range(n):
        px = -w / 2 + 0.17 + aw * (i + 0.5)
        cojin(p, aw - 0.015, d - 0.3, 0.17, px, -0.1, 0.3, T)
        cojin(p, aw - 0.03, 0.2, 0.42, px, d / 2 - 0.2, 0.42, T, rx=math.radians(12))
    caja(p, w, 0.16, 0.5, 0, d / 2 - 0.08, 0.26, T, 0.05, 4)
    cojin(p, 0.4, 0.14, 0.36, -w / 2 + 0.42, 0.02, 0.5, M[acento], rx=math.radians(18), rz=0.25)
    cojin(p, 0.36, 0.13, 0.32, w / 2 - 0.4, 0.04, 0.5, M['tela_arena'], rx=math.radians(16), rz=-0.2)
def m_sillon(p, M, m, R):
    T = M[m.get('tela') if m.get('tela') in M else R.choice(['tela_salvia', 'tela_verde', 'tela_terracota', 'tela_crema'])]
    for sx in (-1, 1):
        for sy in (-1, 1): cilindro(p, 0.02, 0.2, sx * 0.27, sy * 0.27, 0, M['nogal'], r2=0.028, n=10)
    cojin(p, 0.66, 0.64, 0.2, 0, -0.02, 0.2, T)
    arco_pared(p, 0.4, 0.42, 0.13, 20, 160, 0, -0.02, 0.26, T, 20)
    cojin(p, 0.5, 0.5, 0.1, 0, -0.06, 0.38, T)
def m_puff(p, M, m, R):
    cilindro(p, 0.25, 0.38, 0, 0, 0, M[R.choice(['tela_terracota', 'tela_salvia', 'tela_arena'])], bisel=0.06)
def m_mesa_centro(p, M, m, R):
    w = float(m.get('w', 0.85)); d = float(m.get('d', 0.85))
    if m.get('forma', 'redonda') == 'redonda':
        cilindro(p, w / 2, 0.04, 0, 0, 0.34, M['piedra'], bisel=0.012, n=56); cilindro(p, w * 0.24, 0.34, 0, 0, 0, M['roble'], r2=w * 0.17, n=40)
    else:
        caja(p, w, d, 0.04, 0, 0, 0.34, M['roble'], 0.01)
        for sx in (-1, 1): caja(p, 0.04, d - 0.1, 0.34, sx * (w / 2 - 0.08), 0, 0, M['roble'], 0.008)
    cilindro(p, 0.06, 0.16, w * 0.14, 0.05, 0.38, M['ceramica'], r2=0.035, n=20)               # florero
    caja(p, 0.24, 0.17, 0.03, -w * 0.16, -0.04, 0.38, M['libro1'], 0.003, rz=0.3); caja(p, 0.2, 0.15, 0.025, -w * 0.16, -0.04, 0.41, M['libro3'], 0.003, rz=0.5)
def m_mesa_auxiliar(p, M, m, R):
    cilindro(p, 0.22, 0.02, 0, 0, 0.48, M['laton'], n=36); cilindro(p, 0.012, 0.48, 0, 0, 0, M['laton'], n=10); cilindro(p, 0.14, 0.015, 0, 0, 0, M['laton'], n=30)
    cilindro(p, 0.04, 0.1, 0.05, 0, 0.5, M['ceramica'], r2=0.025, n=16)
def m_mueble_tv(p, M, m, R, HC=2.45):
    w = float(m.get('w', 1.6)); d = 0.40
    hp = HC - 0.02; pw = w + 0.36; k = max(6, int(pw / 0.055))                                     # panel de listones de madera tras el TV
    caja(p, pw, 0.012, hp, 0, d / 2 - 0.006, 0.0, M['nogal'], 0.0)
    for i in range(k): caja(p, 0.028, 0.02, hp, -pw / 2 + (i + 0.5) * pw / k, d / 2 - 0.02, 0.0, M['roble_y'], 0.003)
    caja(p, w, d - 0.05, 0.4, 0, -0.025, 0.1, M['roble'], 0.008); caja(p, w - 0.1, d - 0.1, 0.1, 0, -0.025, 0, M['metal_oscuro'], 0)
    n = max(2, round(w / 0.55))
    for i in range(n): caja(p, w / n - 0.012, 0.012, 0.36, -w / 2 + (i + 0.5) * w / n, -d / 2 - 0.004, 0.12, M['roble_y'], 0.003)
    top = min(1.86, HC - 0.06); tw = min(1.45, w * 0.82); th = min(tw * 0.56, top - 0.62); tw = th / 0.56
    caja(p, tw, 0.03, th, 0, d / 2 - 0.06, top - th, M['negro'], 0.004); caja(p, tw - 0.03, 0.004, th - 0.03, 0, d / 2 - 0.078, top - th + 0.015, M['pantalla'], 0)
    cilindro(p, 0.07, 0.2, -w / 2 + 0.18, -0.03, 0.5, M['ceramica'], r2=0.04, n=20); caja(p, 0.22, 0.16, 0.035, w / 2 - 0.25, -0.04, 0.5, M['libro4'], 0.003, rz=0.15)
    caja(p, 0.18, 0.14, 0.03, w / 2 - 0.25, -0.04, 0.535, M['libro2'], 0.003, rz=-0.1)
def _silla(p, M, x, y, rz, T):
    e = bpy.data.objects.new('silla', None); COL.objects.link(e); e.parent = p; e.location = (x, y, 0); e.rotation_euler = (0, 0, rz)
    for sx in (-1, 1):
        for sy in (-1, 1): cilindro(e, 0.016, 0.44, sx * 0.19, sy * 0.19, 0, M['roble'], r2=0.02, n=8)
    cojin(e, 0.46, 0.46, 0.07, 0, 0, 0.42, T)
    arco_pared(e, 0.25, 0.36, 0.045, 25, 155, 0, 0.0, 0.47, T, 14)
    return e
def m_comedor(p, M, m, R):
    w = float(m.get('w', 1.2)); d = float(m.get('d', 1.8)); n = int(m.get('sillas', 4)); T = M[R.choice(['tela_crema', 'tela_salvia', 'tela_arena'])]
    if m.get('forma', 'rect') == 'redonda':
        r = max(0.4, min(w, d) / 2 - 0.5)
        cilindro(p, r, 0.04, 0, 0, 0.72, M['roble'], bisel=0.012, n=64); cilindro(p, 0.09, 0.7, 0, 0, 0.02, M['roble'], r2=0.07); cilindro(p, r * 0.55, 0.03, 0, 0, 0, M['roble'], n=48, bisel=0.01)
        for i in range(n):
            a = 2 * math.pi * i / n + math.pi / n
            _silla(p, M, (r + 0.2) * math.cos(a), (r + 0.2) * math.sin(a), a - math.pi / 2, T)
        tw = r * 2
    else:
        tw = w; td = max(0.7, d - 1.0)
        caja(p, tw, td, 0.045, 0, 0, 0.71, M['roble'], 0.012)
        for sx in (-1, 1): caja(p, 0.06, td - 0.16, 0.71, sx * (tw / 2 - 0.16), 0, 0, M['roble'], 0.01)
        k = max(1, n // 2)
        for i in range(k):
            px = -tw / 2 + (i + 0.5) * tw / k
            _silla(p, M, px, -(td / 2 + 0.22), math.pi, T); _silla(p, M, px, td / 2 + 0.22, 0, T)
    cilindro(p, 0.09, 0.2, 0, 0, 0.76, M['ceramica'], r2=0.05, n=24)
    _follaje(p, M, 0, 0, 0.96, 0.22, 26, R, 'hojas_oliva')
    for i in range(min(n, 4)):
        a = 2 * math.pi * i / min(n, 4) + 0.6; cilindro(p, 0.11, 0.012, tw * 0.3 * math.cos(a), 0.22 * math.sin(a), 0.758, M['ceramica'], n=24)
def m_barra(p, M, m, R):
    w = float(m.get('w', 1.8)); d = float(m.get('d', 0.55)); n = int(m.get('bancos', 2))
    caja(p, w, d, 0.9, 0, 0, 0, M['roble'], 0.006); caja(p, w + 0.04, d + 0.28, 0.04, 0, -0.12, 0.9, M['cuarzo'], 0.008)
    k = max(3, round(w / 0.12))
    for i in range(k): caja(p, 0.03, 0.012, 0.84, -w / 2 + (i + 0.5) * w / k, -d / 2 - 0.005, 0.03, M['roble_y'], 0.003)   # listones
    for i in range(n):
        px = -w / 2 + (i + 0.5) * w / max(n, 1); py = -d / 2 - 0.36
        cilindro(p, 0.18, 0.06, px, py, 0.66, M[R.choice(['tela_salvia', 'tela_crema'])], bisel=0.025, n=28)
        for a in range(4):
            an = math.pi / 4 + a * math.pi / 2; cilindro(p, 0.011, 0.66, px + 0.14 * math.cos(an), py + 0.14 * math.sin(an), 0, M['metal_oscuro'], n=8)
        toro(p, 0.15, 0.008, px, py, 0.24, M['metal_oscuro'], 28, 8)
def m_cocina(p, M, m, R, HC=2.45):
    w = float(m.get('w', 2.4)); d = 0.62; inv = p.matrix_world.inverted() if False else None
    caja(p, w, 0.56, 0.1, 0, 0.02, 0, M['metal_oscuro'], 0)
    caja(p, w, d - 0.02, 0.76, 0, 0.01, 0.1, M['roble'], 0.004)
    n = max(2, round(w / 0.5))
    for i in range(n):
        caja(p, w / n - 0.008, 0.016, 0.72, -w / 2 + (i + 0.5) * w / n, -d / 2 + 0.006, 0.12, M['roble_y'], 0.003)
        caja(p, 0.012, 0.012, 0.14, -w / 2 + (i + 0.5) * w / n + (w / n) * 0.36, -d / 2 - 0.008, 0.66, M['metal_oscuro'], 0.002)
    caja(p, w + 0.01, d + 0.01, 0.04, 0, 0, 0.86, M['cuarzo'], 0.006)
    caja(p, w, 0.02, 0.5, 0, d / 2 - 0.01, 0.9, M['piedra'], 0.0)                                  # salpicadero
    def local(pt):
        if not isinstance(pt, (list, tuple)): return None
        v = Vector((pt[0], -pt[1], 0.0)) - p.location; a = -p.rotation_euler.z; c, s = math.cos(a), math.sin(a)
        return max(-w / 2 + 0.3, min(w / 2 - 0.3, v.x * c - v.y * s))
    xe = local(m.get('estufa')); xl = local(m.get('lavaplatos'))
    # cocina en L partida en dos tramos: si solo se da uno de los dos aparatos, ese tramo lleva solo ese
    con_e = xe is not None or (xl is None and m.get('estufa', True) is not False)
    con_l = xl is not None or (xe is None and m.get('lavaplatos', True) is not False)
    if xe is None: xe = -w * 0.22
    if xl is None: xl = w * 0.22
    if con_e and con_l and abs(xe - xl) < 0.55: xl = xe + (0.62 if xe < 0 else -0.62)
    if con_e:
        caja(p, 0.56, 0.48, 0.008, xe, -0.01, 0.9, M['negro_brillo'], 0.002)
        for sx in (-1, 1):
            for sy in (-1, 1): toro(p, 0.075, 0.007, xe + sx * 0.13, -0.01 + sy * 0.11, 0.91, M['metal_oscuro'], 24, 6)
    if con_l:
        caja(p, 0.5, 0.4, 0.006, xl, -0.02, 0.9, M['acero'], 0.002); caja(p, 0.42, 0.32, 0.004, xl, -0.02, 0.905, M['metal_oscuro'], 0.0)
        cilindro(p, 0.012, 0.26, xl, 0.2, 0.9, M['cromo'], n=10); cilindro(p, 0.01, 0.16, xl, 0.13, 1.15, M['cromo'], n=10, rx=math.radians(90))
    if m.get('altos', True) and HC >= 2.1:
        caja(p, w, 0.34, 0.6, 0, d / 2 - 0.17, 1.45, M['roble'], 0.004)
        for i in range(n): caja(p, w / n - 0.008, 0.014, 0.57, -w / 2 + (i + 0.5) * w / n, d / 2 - 0.345, 1.465, M['roble_y'], 0.003)
        caja(p, w - 0.1, 0.02, 0.012, 0, d / 2 - 0.3, 1.436, M['led'], 0)                          # LED bajo alacena
    else:
        caja(p, w - 0.2, 0.22, 0.03, 0, d / 2 - 0.12, 1.45, M['roble'], 0.004); caja(p, w - 0.3, 0.02, 0.01, 0, d / 2 - 0.2, 1.438, M['led'], 0)
        cilindro(p, 0.05, 0.16, -w * 0.25, d / 2 - 0.12, 1.48, M['ceramica'], r2=0.035, n=18); cilindro(p, 0.06, 0.1, w * 0.2, d / 2 - 0.12, 1.48, M['matera_terracota'], n=18)
    luz_punto(p, 0, -0.1, 1.38, 16, 0.06)
def m_nevera(p, M, m, R, HC=2.45):
    h = min(1.84, HC - 0.04); hs = h - 0.72
    caja(p, 0.7, 0.66, h, 0, 0.02, 0.02, M['acero'], 0.012, 3); caja(p, 0.66, 0.01, hs - 0.02, 0, -0.316, 0.72, M['acero'], 0.004); caja(p, 0.66, 0.01, 0.62, 0, -0.316, 0.06, M['acero'], 0.004)
    caja(p, 0.02, 0.03, min(0.6, hs - 0.15), -0.26, -0.34, 0.8, M['metal_oscuro'], 0.004); caja(p, 0.02, 0.03, 0.3, -0.26, -0.34, 0.3, M['metal_oscuro'], 0.004)
def m_lavadora(p, M, m, R, HC=2.45):
    for k in range(2 if (m.get('torre') and HC >= 1.78) else 1):
        z = k * 0.87
        caja(p, 0.6, 0.6, 0.85, 0, 0, z, M['blanco'], 0.015, 3)
        cilindro(p, 0.19, 0.03, 0, -0.305, z + 0.24, M['negro_brillo'], n=32, rx=math.radians(90)); toro(p, 0.2, 0.018, 0, -0.31, z + 0.41 + 0.0, M['cromo'], 32, 8).rotation_euler = (math.radians(90), 0, 0)
        caja(p, 0.5, 0.01, 0.08, 0, -0.303, z + 0.72, M['negro'], 0.002)
    if m.get('torre') and HC < 1.78: caja(p, 0.64, 0.62, 0.03, 0, 0, 0.87, M['roble'], 0.005); cilindro(p, 0.06, 0.16, 0.12, 0.05, 0.9, M['ceramica'], r2=0.04, n=16); caja(p, 0.3, 0.22, 0.07, -0.12, 0, 0.9, M['tela_blanca'], 0.02, 3)
def m_closet(p, M, m, R, HC=2.45):
    w = float(m.get('w', 1.6)); d = float(m.get('d', 0.6)); h = min(2.3, HC - 0.03)
    caja(p, w, d, h, 0, 0, 0, M['roble'], 0.005); n = max(2, round(w / 0.5))
    for i in range(n):
        px = -w / 2 + (i + 0.5) * w / n
        caja(p, w / n - 0.008, 0.018, h - 0.1, px, -d / 2 - 0.004, 0.06, M['roble_y'], 0.003)
        for k in range(int((h - 0.3) / 0.075)): caja(p, w / n - 0.07, 0.008, 0.02, px, -d / 2 - 0.016, 0.16 + k * 0.075, M['roble'], 0.0, rx=math.radians(-25))   # persiana
        caja(p, 0.012, 0.02, 0.2, px + (w / n) * 0.4 * (1 if i % 2 == 0 else -1), -d / 2 - 0.02, 1.0, M['metal_oscuro'], 0.002)
def m_inodoro(p, M, m, R):
    cojin(p, 0.38, 0.5, 0.36, 0, -0.08, 0.0, M['ceramica']); cojin(p, 0.4, 0.46, 0.04, 0, -0.1, 0.37, M['ceramica'])
    caja(p, 0.4, 0.18, 0.78, 0, 0.26, 0.0, M['ceramica'], 0.03, 4); caja(p, 0.1, 0.02, 0.05, 0, 0.165, 0.7, M['cromo'], 0.006)
def m_lavamanos(p, M, m, R, HC=2.45):
    w = float(m.get('w', 0.7)); d = 0.48
    caja(p, w, d - 0.04, 0.42, 0, 0.02, 0.42, M['roble'], 0.006); caja(p, w - 0.02, 0.012, 0.38, 0, -d / 2 + 0.04, 0.44, M['roble_y'], 0.003)
    caja(p, w + 0.01, d, 0.03, 0, 0, 0.84, M['cuarzo'], 0.006)
    cilindro(p, 0.19, 0.12, 0, -0.02, 0.87, M['ceramica'], r2=0.16, n=36, bisel=0.012); cilindro(p, 0.165, 0.01, 0, -0.02, 0.975, M['piedra'], n=32)
    cilindro(p, 0.011, 0.22, 0, 0.17, 0.87, M['cromo'], n=10); cilindro(p, 0.009, 0.13, 0, 0.11, 1.08, M['cromo'], n=10, rx=math.radians(90))
    hm = min(0.85, HC - 1.25)
    if hm > 0.3:
        cilindro(p, min(w * 0.46, 0.34), 0.02, 0, d / 2 - 0.015, 1.18 + hm / 2 - 0.01, M['espejo'], n=48, rx=math.radians(90)) if w < 0.9 else caja(p, w * 0.9, 0.02, hm, 0, d / 2 - 0.012, 1.15, M['espejo'], 0.004)
        caja(p, w * 0.8, 0.012, 0.02, 0, d / 2 - 0.03, 1.1, M['led'], 0)
        luz_punto(p, 0, -0.05, 1.5, 9, 0.05)
def m_ducha(p, M, m, R, HC=2.45):
    w = float(m.get('w', 0.9)); d = float(m.get('d', 1.2)); rot = (math.degrees(-p.rotation_euler.z)) % 360
    caja(p, w - 0.02, d - 0.02, 0.025, 0, 0, 0.0, M['piso_ducha'], 0.004)
    hv = min(2.05, HC - 0.1); lados = m.get('vidrio') or []
    # direcciones del plano → lados locales
    orden = ['abajo', 'izquierda', 'arriba', 'derecha']; k = int(round(rot / 90.0)) % 4
    for lado in lados:
        if lado not in orden: continue
        li = (orden.index(lado) - k) % 4          # 0 = frente(-Y), 1 = -X, 2 = atrás(+Y), 3 = +X
        if li == 0: caja(p, w * 0.62, 0.012, hv, -w * 0.19, -d / 2 + 0.006, 0.03, M['vidrio'], 0.0)
        elif li == 2: caja(p, w * 0.62, 0.012, hv, -w * 0.19, d / 2 - 0.006, 0.03, M['vidrio'], 0.0)
        elif li == 1: caja(p, 0.012, d * 0.62, hv, -w / 2 + 0.006, d * 0.19, 0.03, M['vidrio'], 0.0)
        else: caja(p, 0.012, d * 0.62, hv, w / 2 - 0.006, d * 0.19, 0.03, M['vidrio'], 0.0)
    hz = min(2.0, HC - 0.2)
    cilindro(p, 0.012, 0.32, 0, d / 2 - 0.2, hz, M['cromo'], n=10, rx=math.radians(90)); cilindro(p, 0.12, 0.015, 0, d / 2 - 0.36, hz - 0.03, M['cromo'], n=28)
    caja(p, 0.28, 0.05, 0.012, 0, -d * 0.1, 0.027, M['acero'], 0.0)
def m_jacuzzi(p, M, m, R):
    r = float(m.get('w', 1.6)) / 2
    emp = bool(m.get('empotrado'))
    if not emp:
        arco_pared(p, r, 0.6, 0.07, 0, 360, 0, 0, 0, M['teca'], 72)                               # casco de madera (hueco)
        k = 40
        for i in range(k):
            a = 2 * math.pi * i / k; caja(p, 0.014, 0.014, 0.58, (r + 0.005) * math.cos(a), (r + 0.005) * math.sin(a), 0.01, M['nogal'], 0.0, rz=a)
    arco_pared(p, r - 0.065, 0.56, 0.05, 0, 360, 0, 0, 0.02, M['ceramica'], 72)                   # vaso interior
    cilindro(p, r - 0.1, 0.03, 0, 0, 0.1, M['ceramica'], n=64)                                    # fondo
    toro(p, r - 0.065, 0.075, 0, 0, 0.6, M['ceramica'], 72, 16)                                   # borde redondeado
    cilindro(p, r - 0.115, 0.012, 0, 0, 0.5, M['agua'], n=64)                                     # agua
    for i in range(6):
        a = math.pi / 6 + i * math.pi / 3; cilindro(p, 0.022, 0.02, (r - 0.2) * math.cos(a), (r - 0.2) * math.sin(a), 0.505, M['cromo'], n=12)
    if not emp: caja(p, 0.7, 0.3, 0.18, 0, -r - 0.17, 0, M['teca'], 0.008)                         # escalón
    luz_punto(p, 0, 0, 0.9, 7, 0.3, '#9fe9f2')
def m_sofa_exterior(p, M, m, R):
    w = float(m.get('w', 1.6)); d = 0.8
    caja(p, w, d, 0.24, 0, 0, 0.04, M['ratan'], 0.03, 3); caja(p, w, 0.1, 0.42, 0, d / 2 - 0.05, 0.28, M['ratan'], 0.03, 3)
    for sx in (-1, 1): caja(p, 0.1, d, 0.3, sx * (w / 2 - 0.05), 0, 0.28, M['ratan'], 0.03, 3)
    n = max(2, round(w / 0.75))
    for i in range(n):
        px = -w / 2 + 0.1 + (w - 0.2) / n * (i + 0.5)
        cojin(p, (w - 0.2) / n - 0.02, d - 0.2, 0.14, px, -0.04, 0.28, M['tela_crema']); cojin(p, (w - 0.2) / n - 0.04, 0.16, 0.34, px, d / 2 - 0.2, 0.42, M['tela_crema'], rx=math.radians(12))
    cojin(p, 0.36, 0.12, 0.3, w / 2 - 0.34, 0, 0.45, M['tela_salvia'], rx=math.radians(16))
def m_sillon_exterior(p, M, m, R):
    arco_pared(p, 0.38, 0.62, 0.05, 15, 165, 0, 0, 0.08, M['ratan'], 22); cilindro(p, 0.36, 0.2, 0, 0, 0.08, M['ratan'], n=40, bisel=0.02)
    for a in (45, 135, 225, 315): cilindro(p, 0.016, 0.1, 0.27 * math.cos(math.radians(a)), 0.27 * math.sin(math.radians(a)), 0, M['metal_oscuro'], n=8)
    cilindro(p, 0.31, 0.1, 0, -0.01, 0.28, M['tela_crema'], n=40, bisel=0.04); cojin(p, 0.4, 0.12, 0.3, 0, 0.2, 0.36, M[R.choice(['tela_salvia', 'tela_terracota'])], rx=math.radians(15))
def m_mesa_exterior(p, M, m, R):
    cilindro(p, 0.3, 0.03, 0, 0, 0.4, M['teca'], n=40, bisel=0.008); cilindro(p, 0.2, 0.4, 0, 0, 0, M['ratan'], r2=0.26, n=32)
    cilindro(p, 0.05, 0.1, 0.06, 0.02, 0.43, M['ceramica'], n=16)
def m_comedor_exterior(p, M, m, R):
    n = int(m.get('sillas', 2)); w = float(m.get('w', 1.7)); r = max(0.36, min(0.5, w / 2 - 0.45))
    cilindro(p, r, 0.035, 0, 0, 0.71, M['teca'], n=48, bisel=0.01); cilindro(p, 0.05, 0.7, 0, 0, 0.01, M['metal_oscuro'], n=14); cilindro(p, r * 0.6, 0.02, 0, 0, 0, M['metal_oscuro'], n=36)
    for i in range(n):
        a = 2 * math.pi * i / n + (math.pi / 2 if n == 2 else math.pi / 4)
        _silla(p, M, (r + 0.2) * math.cos(a), (r + 0.2) * math.sin(a), a - math.pi / 2, M['ratan'])
    cilindro(p, 0.06, 0.12, 0, 0, 0.745, M['matera_terracota'], n=18)
def m_asoleadora(p, M, m, R):
    caja(p, 0.7, 1.9, 0.07, 0, 0, 0.2, M['teca'], 0.012)
    for sx in (-1, 1):
        for sy in (-0.8, 0.8): caja(p, 0.05, 0.05, 0.2, sx * 0.3, sy, 0, M['teca'], 0.006)
    cojin(p, 0.64, 1.22, 0.09, 0, -0.32, 0.27, M['tela_crema'])
    cojin(p, 0.64, 0.66, 0.09, 0, 0.58, 0.36, M['tela_crema'], rx=math.radians(28))
    cojin(p, 0.36, 0.2, 0.09, 0, 0.72, 0.52, M['tela_salvia'], rx=math.radians(28))
def _follaje(p, M, x, y, z, radio, n, R, mat_h='hojas', tam=0.11):
    V = []; F = []
    for i in range(n):
        u = R.random(); v = R.random(); th = 2 * math.pi * u; ph = math.acos(1 - 1.25 * v) if v < 0.8 else math.acos(2 * v - 1)
        rr = radio * (0.55 + 0.45 * R.random()); c = Vector((rr * math.sin(ph) * math.cos(th), rr * math.sin(ph) * math.sin(th), rr * math.cos(ph) * 1.15))
        nrm = c.normalized() if c.length > 1e-4 else Vector((0, 0, 1)); nrm = (nrm + Vector((R.uniform(-.5, .5), R.uniform(-.5, .5), R.uniform(0, .6)))).normalized()
        t = nrm.cross(Vector((0, 0, 1))); t = t.normalized() if t.length > 1e-3 else Vector((1, 0, 0)); b = nrm.cross(t)
        s = tam * (0.7 + 0.6 * R.random()); base = len(V)
        for k in range(6):
            a = math.pi * 2 * k / 6; q = c + t * (math.cos(a) * s) + b * (math.sin(a) * s * 0.55); V.append((q.x, q.y, q.z))
        F.append(tuple(range(base, base + 6)))
    me = bpy.data.meshes.new('follaje'); me.from_pydata(V, [], F); me.update(); _suave(me)
    ob = _obj('follaje', me, [M[mat_h]], p); ob.location = (x, y, z); return ob
def m_planta(p, M, m, R):
    alto = float(m.get('alto', 1.2)); esp = m.get('especie', 'ficus'); pm = M[R.choice(['matera_crema', 'matera_terracota', 'matera_gris'])]
    hp = 0.3 if alto < 1.0 else 0.4; rp = 0.17 if alto < 1.0 else 0.21
    cilindro(p, rp * 0.78, hp, 0, 0, 0, pm, r2=rp, n=32, bisel=0.01); cilindro(p, rp - 0.02, 0.01, 0, 0, hp - 0.02, M['tierra'], n=24)
    if esp == 'palma':
        V = []; F = []; nf = 9
        for i in range(nf):
            az = 2 * math.pi * i / nf + R.uniform(-.25, .25); L = alto * R.uniform(0.62, 0.8); sube = R.uniform(0.55, 0.85); seg = 9
            prev = None
            for k in range(seg + 1):
                t = k / seg; rad = L * t * 0.72; z = hp + alto * sube * math.sin(t * math.pi * 0.62) * 0.9 - 0.25 * alto * t * t
                c = Vector((rad * math.cos(az), rad * math.sin(az), z)); lat = Vector((-math.sin(az), math.cos(az), 0)); anc = 0.16 * math.sin(math.pi * min(1, t * 1.05) ** 0.8) + 0.012
                a = c - lat * anc + Vector((0, 0, -anc * 0.35)); b2 = c + lat * anc + Vector((0, 0, -anc * 0.35)); base = len(V)
                V += [tuple(a), tuple(c), tuple(b2)]
                if prev is not None: F += [(prev, base, base + 1, prev + 1), (prev + 1, base + 1, base + 2, prev + 2)]
                prev = base
        me = bpy.data.meshes.new('palma'); me.from_pydata(V, [], F); me.update(); _suave(me); _obj('palma', me, [M['hojas']], p)
        cilindro(p, 0.03, hp + alto * 0.25, 0, 0, 0.05, M['tronco'], r2=0.022, n=10)
    elif esp == 'monstera':
        for i in range(9):
            az = 2 * math.pi * i / 9 + R.uniform(-.3, .3); L = R.uniform(0.25, 0.42) * min(1.3, alto); hz = hp + alto * R.uniform(0.35, 0.8)
            cilindro(p, 0.008, hz - hp, L * 0.5 * math.cos(az), L * 0.5 * math.sin(az), hp - 0.02, M['tronco'], n=6, ry=math.atan2(L, hz) * math.cos(az) * 0.9, rx=-math.atan2(L, hz) * math.sin(az) * 0.9)
            _follaje(p, M, L * math.cos(az), L * math.sin(az), hz, 0.05, 1, R, 'hojas', tam=0.2)
    else:
        ht = alto * (0.5 if esp == 'ficus' else 0.2)
        cilindro(p, 0.018, ht, 0, 0, hp - 0.03, M['tronco'], r2=0.012, n=8)
        rc = alto * (0.3 if esp == 'ficus' else 0.34)
        _follaje(p, M, 0, 0, hp + ht + rc * 0.55, rc, int(70 + alto * 60), R, 'hojas_oliva' if esp == 'ficus' and R.random() < 0.5 else 'hojas', tam=0.075 if esp == 'ficus' else 0.09)
def m_alfombra(p, M, m, R):
    w = float(m.get('w', 2.0)); d = float(m.get('d', 1.4)); mm = M[R.choice(['alfombra', 'alfombra2'])]
    if m.get('forma') == 'redonda': cilindro(p, w / 2, 0.014, 0, 0, 0.001, mm, n=64, bisel=0.005)
    else:
        caja(p, w, d, 0.014, 0, 0, 0.001, mm, 0.006, 2); caja(p, w - 0.16, d - 0.16, 0.003, 0, 0, 0.0135, M['alfombra2' if mm is M['alfombra'] else 'alfombra'], 0.0)
def m_lampara_pie(p, M, m, R):
    cilindro(p, 0.15, 0.02, 0, 0, 0, M['laton'], n=32); cilindro(p, 0.011, 1.45, 0, 0, 0.02, M['laton'], n=10)
    cilindro(p, 0.17, 0.24, 0, 0, 1.4, M['luz_suave'], r2=0.12, n=32); luz_punto(p, 0, 0, 1.5, 34, 0.12)
def m_lampara_colgante(p, M, m, R, HC=2.45):
    z = 1.62
    cilindro(p, 0.003, 0.75, 0, 0, z + 0.1, M['metal_oscuro'], n=6)
    esfera(p, 0.085, 0, 0, z, M['luz'], (1, 1, 1.25), 20); cilindro(p, 0.03, 0.05, 0, 0, z + 0.09, M['laton'], n=14)
    luz_punto(p, 0, 0, z - 0.12, 22, 0.09)
def m_escritorio(p, M, m, R):
    w = float(m.get('w', 1.2)); d = 0.55
    caja(p, w, d, 0.035, 0, 0, 0.72, M['roble'], 0.008)
    for sx in (-1, 1): caja(p, 0.035, d - 0.08, 0.72, sx * (w / 2 - 0.05), 0, 0, M['metal_oscuro'], 0.004)
    caja(p, 0.34, 0.24, 0.015, -0.12, 0.02, 0.755, M['acero'], 0.004); caja(p, 0.34, 0.012, 0.22, -0.12, 0.14, 0.77, M['negro'], 0.004, rx=math.radians(-12))
    cilindro(p, 0.05, 0.02, w / 2 - 0.2, 0.12, 0.755, M['laton'], n=18); cilindro(p, 0.008, 0.32, w / 2 - 0.2, 0.12, 0.77, M['laton'], n=8); cilindro(p, 0.07, 0.1, w / 2 - 0.2, 0.12, 1.07, M['luz_suave'], r2=0.05, n=20)
    luz_punto(p, w / 2 - 0.2, 0.05, 1.0, 8, 0.05)
    _silla(p, M, 0, -d / 2 - 0.22, math.pi, M['tela_salvia'])
def m_estante(p, M, m, R, HC=2.45):
    w = float(m.get('w', 1.6)); d = 0.35; h = min(2.0, HC - 0.1); niv = max(3, int(h / 0.42))
    caja(p, w, 0.02, h, 0, d / 2 - 0.01, 0, M['nogal'], 0.0)
    for sx in (-1, 0, 1):
        if sx == 0 and w < 1.3: continue
        caja(p, 0.03, d, h, sx * (w / 2 - 0.015), 0, 0, M['nogal'], 0.003)
    for k in range(niv + 1):
        z = k * (h - 0.03) / niv
        caja(p, w, d, 0.03, 0, 0, z, M['nogal'], 0.003)
        if 0 < k: caja(p, w - 0.1, 0.012, 0.008, 0, d / 2 - 0.05, z - 0.01, M['led'], 0)
        if k < niv:
            x = -w / 2 + 0.1
            while x < w / 2 - 0.2:
                t = R.random()
                if t < 0.45:
                    nb = R.randint(3, 6)
                    for b in range(nb):
                        hb = R.uniform(0.18, 0.27); caja(p, 0.032, 0.2, hb, x + b * 0.036, 0.02, z + 0.03, M[R.choice(['libro1', 'libro2', 'libro3', 'libro4'])], 0.002)
                    x += nb * 0.036 + R.uniform(0.08, 0.2)
                elif t < 0.75:
                    cilindro(p, R.uniform(0.045, 0.07), R.uniform(0.12, 0.24), x + 0.08, 0.0, z + 0.03, M[R.choice(['ceramica', 'matera_terracota', 'tela_salvia', 'piedra'])], r2=R.uniform(0.025, 0.05), n=18); x += R.uniform(0.25, 0.4)
                else:
                    esfera(p, 0.07, x + 0.08, 0, z + 0.1, M[R.choice(['ceramica', 'piedra', 'laton'])], (1, 1, 0.9), 16); x += R.uniform(0.25, 0.4)
    luz_punto(p, 0, -0.15, h * 0.6, 10, 0.2)
def m_consola(p, M, m, R):
    w = float(m.get('w', 1.2)); d = 0.35
    caja(p, w, d, 0.04, 0, 0, 0.78, M['roble'], 0.008)
    for sx in (-1, 1): caja(p, 0.04, d - 0.04, 0.78, sx * (w / 2 - 0.05), 0, 0, M['roble'], 0.006)
    caja(p, w - 0.14, d - 0.06, 0.03, 0, 0, 0.2, M['roble'], 0.006)
    cilindro(p, 0.08, 0.26, -w / 2 + 0.22, 0, 0.82, M['ceramica'], r2=0.045, n=22); _follaje(p, M, -w / 2 + 0.22, 0, 1.2, 0.2, 22, R, 'hojas_oliva')
    cilindro(p, 0.05, 0.02, w / 2 - 0.22, 0, 0.82, M['laton'], n=18); cilindro(p, 0.008, 0.22, w / 2 - 0.22, 0, 0.84, M['laton'], n=8); cilindro(p, 0.09, 0.14, w / 2 - 0.22, 0, 1.04, M['luz_suave'], r2=0.065, n=24)
    luz_punto(p, w / 2 - 0.22, -0.02, 1.0, 10, 0.06)
    caja(p, 0.24, 0.17, 0.03, 0, 0, 0.82, M['libro1'], 0.003, rz=0.2)

MUEBLES = {
    'cama': m_cama, 'mesa_noche': m_mesa_noche, 'sofa': m_sofa, 'sillon': m_sillon, 'puff': m_puff, 'mesa_centro': m_mesa_centro, 'mesa_auxiliar': m_mesa_auxiliar,
    'mueble_tv': m_mueble_tv, 'comedor': m_comedor, 'barra': m_barra, 'cocina': m_cocina, 'nevera': m_nevera, 'lavadora': m_lavadora, 'closet': m_closet,
    'inodoro': m_inodoro, 'lavamanos': m_lavamanos, 'ducha': m_ducha, 'jacuzzi': m_jacuzzi, 'sofa_exterior': m_sofa_exterior, 'sillon_exterior': m_sillon_exterior,
    'mesa_exterior': m_mesa_exterior, 'comedor_exterior': m_comedor_exterior, 'asoleadora': m_asoleadora, 'planta': m_planta, 'alfombra': m_alfombra,
    'lampara_pie': m_lampara_pie, 'lampara_colgante': m_lampara_colgante, 'escritorio': m_escritorio, 'estante': m_estante, 'consola': m_consola,
}
CON_HC = {'cocina', 'closet', 'lavamanos', 'ducha', 'lampara_colgante', 'estante', 'mueble_tv', 'cama', 'nevera', 'lavadora'}
MIRA = {'abajo': 0, 'izquierda': 90, 'arriba': 180, 'derecha': 270}

def construir_mueble(M, m, unidad, HC):
    tipo = m.get('tipo')
    if tipo not in MUEBLES: print('  (mueble desconocido:', tipo, ')'); return None
    rot = float(m['rot']) if 'rot' in m else MIRA.get(m.get('mira', 'abajo'), 0)
    e = vacio(f"{tipo}_{unidad}", float(m['x']), float(m['y']), rot); e['uid'] = unidad
    if m.get('z'): e.location.z = float(m['z'])
    R = _rnd(m)
    try:
        if tipo in CON_HC: MUEBLES[tipo](e, M, m, R, HC)
        else: MUEBLES[tipo](e, M, m, R)
    except Exception as ex:
        import traceback; print('  ERROR en mueble', tipo, m.get('x'), m.get('y'), ex); traceback.print_exc()
    return e

# Piezas comunes de los scripts de Blender (hero.py, clipe.py, modelos.py, exporta_glb.py). No corras este archivo.
#
# CONVENCIÓN DE LA ESCENA (el archivo .blend del edificio; cena_exemplo.py arma una que sigue todo esto):
#   Cam_Hero                    cámara de la fachada (el hero de 2560×1440, la primera pantalla del sitio)
#   colección Acesas            luces y ventanas que encienden TODOS los pisos (queda fuera del pase "base")
#   colección Mascaras          un objeto por piso con la propiedad personalizada "andar" (2 a 21): el volumen de la
#                               unidad visto desde Cam_Hero; solo aparece en el pase "ids" (el mapa del hover y del clic)
#   colecciones Tipo y Cobertura   la maqueta cortada de cada tipología, sin techo, con el origen en medio de la losa.
#                               Cada objeto puede tener la propiedad "grupo": casco (muros, piso, losa), itens
#                               (muebles; es el valor por defecto), vidro, cortinas, folhas (plantas) o agua (piscina)
#   Ancora_tipo, Ancora_cobertura   vacíos (empty) en la torre, donde encaja la maqueta del piso 14 y del penthouse
#   Cam_tipo_corte, Cam_cobertura_corte   la vista del corte (la planta del sitio)
#   Cam_<tipologia>_<comodo>    la mirada de cada foto (living, cozinha, suite_master, ...), a la altura de los ojos
#   Ponto_<tipologia>_<comodo>  vacío en medio de cada espacio (el punto en el que se hace clic en la planta)
#   Cam_Clipe                   (opcional) la cámara animada del vuelo hasta el penthouse; sin ella, clipe.py crea el vuelo
# Las cámaras de Tipo y Cobertura pueden apuntar con una restricción Track To (el objetivo se vuelve el "alvo" del sitio).
import os
import sys

import bpy
from mathutils import Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
RENDER = os.path.join(AQUI, 'render')
PUBLIC = os.path.join(os.path.dirname(AQUI), 'public')
TIPOLOGIAS = {'tipo': 'Tipo', 'cobertura': 'Cobertura'}


def args(padrao):
    """--clave valor después del `--` de la línea de comandos, con los tipos del diccionario por defecto"""
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = dict(padrao)
    i = 0
    while i < len(argv):
        a = argv[i]
        if a.startswith('--'):
            k = a[2:].replace('-', '_')
            v = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
            if v is not True:
                i += 1
            if k in padrao and isinstance(padrao[k], bool):
                v = v is True or str(v).lower() in ('1', 'sim', 'true')
            elif k in padrao and isinstance(padrao[k], int) and v is not True:
                v = int(v)
            o[k] = v
        i += 1
    return o


def obj(nome, obrigatorio=True):
    o = bpy.data.objects.get(nome)
    if o is None and obrigatorio:
        sys.exit(f'ERROR: la escena no tiene el objeto "{nome}" (ver la convención al inicio de fonte/_blender.py)')
    return o


def colecao(nome, obrigatorio=True):
    c = bpy.data.collections.get(nome)
    if c is None and obrigatorio:
        sys.exit(f'ERROR: la escena no tiene la colección "{nome}" (ver la convención al inicio de fonte/_blender.py)')
    return c


def camada(nome):
    """la LayerCollection de la colección en la capa de visualización actual"""
    def acha(lc):
        if lc.collection.name == nome:
            return lc
        for f in lc.children:
            r = acha(f)
            if r:
                return r
    return acha(bpy.context.view_layer.layer_collection)


def exclui(nome, sim=True):
    lc = camada(nome)
    if lc:
        lc.exclude = sim


def cycles(amostras, ruido=True):
    """Cycles en la GPU cuando la haya (OptiX, CUDA, HIP, Metal o oneAPI); si no, CPU. AgX, como en el sitio."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = amostras
    sc.cycles.use_denoising = ruido
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'None'
    sc.display_settings.display_device = 'sRGB'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = tipo
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == tipo]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == tipo
                sc.cycles.device = 'GPU'
                print(f'Cycles en la GPU ({tipo}: {", ".join(d.name for d in gpus)})')
                return
        except TypeError:
            continue
    sc.cycles.device = 'CPU'
    print('Cycles en la CPU (ninguna GPU compatible): va a tardar mucho más')


def png(caminho, rgba=False, bits='8'):
    sc = bpy.context.scene
    f = sc.render.image_settings
    f.file_format = 'PNG'
    f.color_mode = 'RGBA' if rgba else 'RGB'
    f.color_depth = bits
    f.compression = 15
    sc.render.filepath = caminho
    os.makedirs(os.path.dirname(caminho), exist_ok=True)


def resolucao(w, h, pct=100):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, pct
    r.pixel_aspect_x = r.pixel_aspect_y = 1


def renderiza(caminho):
    bpy.context.scene.render.filepath = caminho
    bpy.ops.render.render(write_still=True)
    print('ok', caminho)


# ---------- cámara → pose del sitio (ejes de glTF: x, z, -y de Blender) ----------
def gltf(v):
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


def alvo_de(cam):
    for c in cam.constraints:
        if c.type in ('TRACK_TO', 'DAMPED_TRACK', 'LOCKED_TRACK') and c.target:
            return c.target.matrix_world.translation.copy()
    return None


def pose(cam, ref=Matrix.Identity(4), dist=10.0):
    """{loc, alvo, lente, sx, sy} de la cámara, en el espacio de `ref` (el ancla de la maqueta; identidad = el mundo)"""
    d = cam.data
    if d.sensor_fit not in ('AUTO', 'HORIZONTAL') or abs(d.sensor_width - 36) > 1e-3:
        print(f'aviso: {cam.name} debería tener sensor de 36 mm a lo ancho (Sensor Fit: Auto)')
    inv = ref.inverted()
    mw = cam.matrix_world
    loc = mw.translation
    alvo = alvo_de(cam)
    if alvo is None:
        alvo = loc + (mw.to_quaternion() @ Vector((0, 0, -1))) * dist
    return {
        'loc': gltf(inv @ loc),
        'alvo': gltf(inv @ alvo),
        'lente': round(d.lens, 4),
        'sx': round(d.shift_x, 4),
        'sy': round(d.shift_y, 4),
    }


def avalia_restricoes():
    bpy.context.view_layer.update()

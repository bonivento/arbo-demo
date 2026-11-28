# El vuelo del penthouse: 78 cuadros a 60 fps (1.3 s), de la fachada (Cam_Hero) hasta el penthouse visto desde arriba, en la
# misma cámara del corte (Ancora_cobertura + Cam_cobertura_corte), con el techo. El sitio reproduce ese clip cuando el
# visitante hace clic en el piso 21 y disuelve el último cuadro en la maqueta 3D sin techo.
# Cámara quieta del cuadro 1 al 8, moviéndose del 8 al 74 y quieta hasta el 78 (CLIPE_T0/T1 en src/motion/explorador/index.js).
# Si la escena tiene una cámara animada Cam_Clipe, se usa tal como está; si no, este script crea el vuelo.
# Uso (desde la carpeta del sitio):
#   npm run blender -- clipe.py                     los 78 cuadros, 1920×1080, 256 muestras
#   opciones: --amostras 256  --de 1 --ate 78  --cena otra.blend
# Los cuadros que ya existen se saltan: si el render se detiene a la mitad, córrelo de nuevo y sigue desde donde se quedó.
# Salida en fonte/render/clipe/0001.png …; después: npm run clipe && npm run otimiza.
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _blender as B

o = B.args({'amostras': 256, 'de': 1, 'ate': 78})
sc = bpy.context.scene
B.avalia_restricoes()
cam = B.obj('Cam_Clipe', obrigatorio=False)
if cam is None:
    hero = B.obj('Cam_Hero')
    fim_cam = B.obj('Cam_cobertura_corte')
    ancora = B.obj('Ancora_cobertura')
    # la pose final en el mundo: la cámara del corte (en el espacio de la maqueta) llevada al ancla en la torre
    m_fim = ancora.matrix_world @ fim_cam.matrix_world
    m_ini = hero.matrix_world.copy()
    dados = hero.data.copy()
    cam = bpy.data.objects.new('Cam_Clipe', dados)
    sc.collection.objects.link(cam)
    l0, r0, _ = m_ini.decompose()
    l1, r1, _ = m_fim.decompose()
    suave = lambda u: u * u * u * (u * (6 * u - 15) + 10)  # sin tirón al principio ni al final
    for f in range(1, 79):
        u = suave(min(max((f - 8) / (74 - 8), 0), 1))
        loc = l0.lerp(l1, u)
        loc.z += math.sin(u * math.pi) * 0.12 * (l1 - l0).length  # arco: sube por encima, no corta en línea recta
        cam.matrix_world = Matrix.LocRotScale(loc, r0.slerp(r1, u), None)
        cam.data.lens = hero.data.lens + (fim_cam.data.lens - hero.data.lens) * u
        cam.data.shift_x = hero.data.shift_x + (fim_cam.data.shift_x - hero.data.shift_x) * u
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_euler', frame=f)
        cam.data.keyframe_insert('lens', frame=f)
        cam.data.keyframe_insert('shift_x', frame=f)
    print('Cam_Clipe creada (vuelo automático de la fachada hasta el penthouse)')

sc.camera = cam
B.exclui('Acesas', True)  # el clip parte del cuadro del hero (pase base)
B.exclui('Mascaras', True)  # las máscaras de los pisos solo sirven para el pase ids
for nome in B.TIPOLOGIAS.values():  # las maquetas cortadas no aparecen en la torre
    B.exclui(nome, True)
B.cycles(o['amostras'])
B.resolucao(1920, 1080)
sc.render.fps = 60
sc.frame_start, sc.frame_end = o['de'], o['ate']
pasta = os.path.join(B.RENDER, 'clipe')
os.makedirs(pasta, exist_ok=True)
B.png(os.path.join(pasta, '####'))
sc.render.use_overwrite = False  # sigue desde donde se quedó
sc.render.use_placeholder = True
bpy.ops.render.render(animation=True)
print('ok', pasta)

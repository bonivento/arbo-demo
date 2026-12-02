# Recibe los videos nuevos de Gemini: los identifica (por la carpeta donde están o, si están sueltos, por su primer cuadro),
# los mueve a herramientas/video-originales/ con su nombre, marca la carpeta como (LISTO) y saca una hoja de control.
# Uso: video_recibir.py
import os, re, glob, subprocess, shutil, json
import numpy as np
from PIL import Image
import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
P = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA"; KIT = P + "/herramientas/video-gemini"; ORI = P + "/herramientas/video-originales"
TMP = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/tmp_main/video"; os.makedirs(TMP, exist_ok=True); os.makedirs(ORI, exist_ok=True)
limpio = lambda c: re.sub(r'\s*\(LISTO\)\s*$', '', c)
def mini(im): return np.asarray(im.convert('RGB').resize((96, 54), Image.BILINEAR)).astype(np.float32)
carpetas = {limpio(os.path.basename(d)): d for d in sorted(glob.glob(KIT + '/*')) if os.path.isdir(d)}
kit = {n: mini(Image.open(d + '/imagen.jpg')) for n, d in carpetas.items() if os.path.exists(d + '/imagen.jpg')}
hechos = {re.sub(r'__.*$', '', os.path.basename(f)) for f in glob.glob(ORI + '/*.mp4')}
def cuadro(v, out, ss=None, fin=False):
    c = [FF, '-hide_banner', '-loglevel', 'error', '-y'] + (['-sseof', '-0.12'] if fin else (['-ss', str(ss)] if ss is not None else [])) + ['-i', v, '-frames:v', '1', '-update', '1', out]
    subprocess.run(c, check=True); return Image.open(out)
def info(v):
    r = subprocess.run([FF, '-hide_banner', '-i', v], capture_output=True, text=True).stderr
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', r); wh = re.search(r', (\d{3,4})x(\d{3,4})', r)
    return (int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])) if m else 0, (wh[1] + 'x' + wh[2]) if wh else '?'
sueltos = [(v, None) for pat in ('/*.mp4', '/*.mov', '/herramientas/video-gemini/*.mp4', '/assets/video/gemini*.mp4') for v in glob.glob(P + pat)]
encarpetados = [(v, n) for n, d in carpetas.items() for v in glob.glob(d + '/*.mp4') + glob.glob(d + '/*.mov')]
res = []
for v, carpeta in sorted(sueltos + encarpetados, key=lambda x: os.path.getmtime(x[0])):
    b = os.path.splitext(os.path.basename(v))[0]; f0 = cuadro(v, f'{TMP}/{b}_0.png'); m0 = mini(f0)
    d = sorted((float(np.abs(m0 - k).mean()), n) for n, k in kit.items())
    empatados = [n for x, n in d if x - d[0][0] < 0.8]                        # el vuelo y la subida al penthouse parten de la misma imagen
    por_cuadro = next((n for n in empatados if n not in hechos), d[0][1])
    nombre = carpeta or por_cuadro
    aviso = '' if (carpeta is None or carpeta in empatados) else f'  ¡OJO! está en la carpeta {carpeta} pero su primer cuadro se parece a {d[0][1]}'
    T, wh = info(v); fm = cuadro(v, f'{TMP}/{b}_m.png', ss=T / 2); ff = cuadro(v, f'{TMP}/{b}_f.png', fin=True)
    destino = f'{ORI}/{nombre}__{b[-8:]}.mp4'; shutil.move(v, destino); hechos.add(nombre)
    dc = carpetas.get(nombre)
    if dc and not dc.endswith('(LISTO)'): os.rename(dc, dc + ' (LISTO)'); carpetas[nombre] = dc + ' (LISTO)'
    hoja = Image.new('RGB', (1440, 270)); [hoja.paste(im.convert('RGB').resize((480, 270)), (i * 480, 0)) for i, im in enumerate((f0, fm, ff))]
    hoja.save(f'{TMP}/hoja_{nombre}.jpg', quality=86)
    res.append({'video': destino, 'es': nombre, 'dif': round(d[0][0], 1), 'dur': round(T, 2), 'tam': wh, 'hoja': f'{TMP}/hoja_{nombre}.jpg'})
    print(f"{b} → {nombre} (parecido del primer cuadro: {d[0][0]:.1f}) · {T:.1f} s · {wh}{aviso}")
if not res: print('no hay videos nuevos')
print('listos hasta ahora:', sorted(hechos)); print('faltan:', [n for n in carpetas if n not in hechos])
json.dump(res, open(f'{TMP}/recibidos.json', 'w'), indent=1)

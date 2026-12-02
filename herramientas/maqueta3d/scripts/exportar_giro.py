# Exporta el GIRO (turntable) de la maqueta a la web: DST/giro/ con WebP por cuadro (+ mitad "-m"), máscaras de
# apartamentos limpias (rojo = apartamento × 20, sin antialias) y un solo giro.json con coordenadas normalizadas 0…1.
# Uso: exportar_giro.py m3d/giro "/ruta/al/proyecto/assets/maqueta/t1"      (re-ejecutable; tolera cuadros faltantes)
import sys, os, json, glob
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1], os.path.join(sys.argv[2], 'giro'); os.makedirs(DST, exist_ok=True)
Q = int(os.environ.get('Q', 84))
def al_dia(src, *dst): return all(os.path.exists(d) and os.path.getmtime(d) >= os.path.getmtime(src) for d in dst)
def webp(im, ruta, q=Q):
    im.save(ruta, 'WEBP', quality=q, method=6, alpha_quality=90); return os.path.getsize(ruta) // 1024
def mitad(im): return im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
def n2(p, W, H): return [round(p[0] / W, 5), round(p[1] / H, 5)]
def n4(c, W, H): return n2(c[:2], W, H) + n2(c[2:], W, H)
LIN = np.arange(12) * 20 / 255.0; SRGB = np.where(LIN <= 0.0031308, LIN * 12.92, 1.055 * np.power(LIN, 1 / 2.4) - 0.055)
def mascara(f, a_png, a_png_m):
    """Igual que exportar_web.py: el rojo codifica uid·20/255 (lineal o sRGB, se decide por cercanía)."""
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32); R, Al = a[..., 0], a[..., 3]
    vals = np.unique(np.round(R[Al > 200]).astype(int))
    e_lin = sum(min(abs(x / 255 - LIN).min(), 1) for x in vals); e_s = sum(min(abs(x / 255 - SRGB).min(), 1) for x in vals)
    tabla = SRGB if e_s < e_lin else LIN
    uid = np.abs(R[..., None] / 255.0 - tabla[None, None, :]).argmin(-1).astype(np.uint8); uid[Al < 128] = 0
    out = np.zeros(a.shape[:2] + (3,), np.uint8); out[..., 0] = uid * 20; out[..., 1] = np.where(Al >= 128, 255, 0)
    im = Image.fromarray(out, 'RGB'); im.save(a_png, optimize=True)
    im.resize((im.width // 2, im.height // 2), Image.NEAREST).save(a_png_m, optimize=True)
    return sorted(int(x) for x in set(np.unique(uid)) - {0})

res = {'n': 0}; faltan = []; tam = {}
def anota(clave, kb): tam.setdefault(clave, []).append(kb)

# ---------------------------------------------------------------- piso
mf = os.path.join(SRC, 'meta_giro_piso.json')
if os.path.exists(mf):
    v = json.load(open(mf))['vistas']['piso']; W, H = v['W'], v['H']; res['n'] = v['n']
    cuadros = []
    for k, c in enumerate(v['cuadros']):
        cuadros.append({'az': c['az'], 'caja': n4(c['caja'], W, H),
                        'unidades': {u: {'etiqueta': n2(d['etiqueta'], W, H), 'centro': n2(d['centro'], W, H), 'caja': n4(d['caja'], W, H)} for u, d in c['unidades'].items()}})
        for pase in ('on', 'off'):
            f = os.path.join(SRC, f'piso_{pase}_{k:02d}.png'); g = os.path.join(DST, f'piso-{pase}-{k:02d}.webp'); gm = g.replace('.webp', '-m.webp')
            if not os.path.exists(f): faltan.append(os.path.basename(f)); continue
            if not al_dia(f, g, gm):
                im = Image.open(f).convert('RGBA'); webp(im, g); webp(mitad(im), gm)
            anota(f'piso-{pase}', os.path.getsize(g) // 1024); anota(f'piso-{pase}-m', os.path.getsize(gm) // 1024)
        f = os.path.join(SRC, f'piso_ids_{k:02d}.png'); g = os.path.join(DST, f'piso-ids-{k:02d}.png'); gm = g.replace('.png', '-m.png')
        if not os.path.exists(f): faltan.append(os.path.basename(f))
        else:
            if not al_dia(f, g, gm):
                ids = mascara(f, g, gm)
                if ids != list(range(1, 12)): print(f'AVISO piso-ids-{k:02d}: apartamentos visibles {ids}')
            anota('piso-ids', os.path.getsize(g) // 1024)
    res['piso'] = {'W': W, 'H': H, 'az0': v['az0'], 'el': v['el'], 'fov': v['fov'], 'cuadros': cuadros}
else: print('sin meta_giro_piso.json: no se exporta el piso')

# ---------------------------------------------------------------- apartamentos (los meta más recientes mandan)
vistas = {}
for mf in sorted(glob.glob(os.path.join(SRC, 'meta_giro_unidades*.json')), key=os.path.getmtime):
    vistas.update(json.load(open(mf))['vistas'])
aptos = {}
for clave in sorted(vistas):
    v = vistas[clave]; k = clave.split('_')[1]; W, H = v['W'], v['H']; res['n'] = res['n'] or v['n']
    if v['n'] != res['n']: print(f'AVISO apto {k}: n={v["n"]} distinto de n={res["n"]}')
    cuadros = []
    for i, c in enumerate(v['cuadros']):
        cuadros.append({'az': c['az'], 'caja': n4(c['caja'], W, H),
                        'cuartos': [{'grupo': q['grupo'], 'p': n2(q['p'], W, H), 'alto': n2(q['alto'], W, H)} for q in c['cuartos']]})
        f = os.path.join(SRC, f'apto_{k}_{i:02d}.png'); g = os.path.join(DST, f'apto-{k}-{i:02d}.webp'); gm = g.replace('.webp', '-m.webp')
        if not os.path.exists(f): faltan.append(os.path.basename(f)); continue
        if not al_dia(f, g, gm):
            im = Image.open(f).convert('RGBA'); webp(im, g); webp(mitad(im), gm)
        anota('apto', os.path.getsize(g) // 1024); anota('apto-m', os.path.getsize(gm) // 1024)
    aptos[k] = {'W': W, 'H': H, 'az0': v['az0'], 'el': v['el'], 'fov': v['fov'], 'cuadros': cuadros}
res['aptos'] = aptos
json.dump(res, open(os.path.join(DST, 'giro.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
for c, l in tam.items(): print(f'{c:10s} {len(l):4d} archivos · {min(l)}–{max(l)} KB (media {sum(l) // len(l)} KB)')
print('faltan', len(faltan), 'imágenes' + (': ' + ', '.join(faltan[:12]) + (' …' if len(faltan) > 12 else '') if faltan else ''))
print('→', os.path.join(DST, 'giro.json'), f'n={res["n"]}', 'piso' if 'piso' in res else 'SIN piso', len(aptos), 'apartamentos')

# Exporta los renders de la maqueta a la web: WebP (+ mitad de tamaño), máscara de apartamentos limpia y metadatos normalizados.
# Uso: exportar_web.py m3d/final "/ruta/al/proyecto/assets/maqueta/t1"
import sys, os, json, glob
import numpy as np
from PIL import Image
SRC, DST = sys.argv[1], sys.argv[2]; os.makedirs(DST, exist_ok=True)
def webp(im, ruta, q=88, alfa=True):
    im.save(ruta, 'WEBP', quality=q, method=6, alpha_quality=92 if alfa else 100)
    return os.path.getsize(ruta) // 1024
def mitad(im): return im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
res = {}
for nom in ('piso', 'piso_v'):
    mf = os.path.join(SRC, 'meta_piso.json' if nom == 'piso' else 'meta_piso_v.json')
    if not os.path.exists(mf): continue
    v = json.load(open(mf))['vistas'][nom]; W, H = v['W'], v['H']
    for pase in ('on', 'off'):
        f = os.path.join(SRC, f'{nom}_{pase}.png')
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGBA'); k1 = webp(im, os.path.join(DST, f'{nom}-{pase}.webp')); k2 = webp(mitad(im), os.path.join(DST, f'{nom}-{pase}-m.webp'), 84)
        print(f'{nom}-{pase}.webp', im.size, k1, 'KB · móvil', k2, 'KB')
    f = os.path.join(SRC, f'{nom}_ids.png')
    if os.path.exists(f):
        a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32); R, G, Al = a[..., 0], a[..., 1], a[..., 3]
        # el rojo codifica el apartamento (uid·20/255, lineal o con curva sRGB según la vista de color): se decide por cercanía
        lin = np.arange(12) * 20 / 255.0; srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
        vals = np.unique(np.round(R[Al > 200]).astype(int)); e_lin = sum(min(abs(x / 255 - lin).min(), 1) for x in vals); e_s = sum(min(abs(x / 255 - srgb).min(), 1) for x in vals)
        tabla = srgb if e_s < e_lin else lin
        uid = np.abs(R[..., None] / 255.0 - tabla[None, None, :]).argmin(-1).astype(np.uint8)
        uid[Al < 128] = 0
        out = np.zeros(a.shape[:2] + (4,), np.uint8); out[..., 0] = uid * 20; out[..., 1] = np.where(Al >= 128, 255, 0); out[..., 3] = 255
        Image.fromarray(out, 'RGBA').convert('RGB').save(os.path.join(DST, f'{nom}-ids.png'), optimize=True)
        m = Image.fromarray(out, 'RGBA').convert('RGB').resize((W // 2, H // 2), Image.NEAREST); m.save(os.path.join(DST, f'{nom}-ids-m.png'), optimize=True)
        print(f'{nom}-ids.png', 'codificación', 'sRGB' if tabla is srgb else 'lineal', 'apartamentos', sorted(set(np.unique(uid)) - {0}), os.path.getsize(os.path.join(DST, f'{nom}-ids.png')) // 1024, 'KB')
    n = lambda p: [round(p[0] / W, 5), round(p[1] / H, 5)]
    res[nom] = {'W': W, 'H': H, 'unidades': {k: {'tipo': u['tipo'], 'centro': n(u['centro']), 'etiqueta': n(u['etiqueta']), 'caja': n(u['caja'][:2]) + n(u['caja'][2:]), 'contorno': [n(p) for p in u['contorno']]} for k, u in v['unidades'].items()}}
aptos = {}
for mf in sorted(glob.glob(os.path.join(SRC, 'meta_unidades*.json'))):
    for clave, v in json.load(open(mf))['vistas'].items():
        k = clave.split('_')[1]; f = os.path.join(SRC, f'apto_{k}.png')
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGBA'); W, H = im.size
        k1 = webp(im, os.path.join(DST, f'apto-{k}.webp'), 88); k2 = webp(mitad(im), os.path.join(DST, f'apto-{k}-m.webp'), 84)
        aptos[k] = {'W': W, 'H': H, 'tipo': v['tipo'], 'cuartos': [{'grupo': c['grupo'], 'p': [round(c['p'][0] / W, 5), round(c['p'][1] / H, 5)], 'alto': [round(c['alto'][0] / W, 5), round(c['alto'][1] / H, 5)]} for c in v['cuartos']]}
        print(f'apto-{k}.webp', im.size, k1, 'KB · móvil', k2, 'KB ·', len(aptos[k]['cuartos']), 'cuartos')
res['aptos'] = aptos
json.dump(res, open(os.path.join(DST, 'maqueta.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('→', os.path.join(DST, 'maqueta.json'), list(res.keys()), len(aptos), 'apartamentos')

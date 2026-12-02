import sys, json, re, math, itertools
from PIL import Image, ImageDraw, ImageFont
root, place_path, out_json, check_dir = sys.argv[1:5]
m = json.load(open(root + '/assets/360/manifest.json'))
P = json.load(open(place_path))
ORDER = ["T1-A","T1-B1","T1-C1","T1-D1","T2-A","T2-B","T2-B1","T2-C","T2-C1","T2-D","T2-D1","T2-E"]
base = lambda c: re.sub(r'\s*\(.*\)\s*$', '', c or '').strip()   # same as app.js
def groups(slug):
    t = m['tours'][slug]; pk = {p['key']: p for p in t['panos']}
    orden = t.get('orden') or [p['key'] for p in t['panos']]
    gs = []
    for k in orden:
        p = pk.get(k)
        if not p or p.get('variante'): continue
        n = base(p.get('cuarto') or p.get('label'))
        g = next((x for x in gs if x['n'] == n), None)
        if g: g['keys'].append(k)
        else: gs.append({'n': n, 'keys': [k]})
    return gs
out = {}; ok = True
try:
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 13)
except Exception:
    font = ImageFont.load_default()
for plan in ORDER:
    e = P[plan]; slug = e['tour']
    if not slug:
        out[plan] = {'tour': None, 'puntos': []}; continue
    W, H = Image.open(f'{root}/assets/planos/render/{plan}.webp').size
    gs = groups(slug); names = [g['n'] for g in gs]
    missing = [n for n in names if n not in e['px']]; extra = [n for n in e['px'] if n not in names]
    if missing or extra:
        ok = False; print(plan, 'MISSING', missing, 'EXTRA', extra)
    pts = []
    for g in gs:
        if g['n'] not in e['px']: continue
        x, y = e['px'][g['n']]
        assert 0 <= x <= W and 0 <= y <= H, (plan, g['n'])
        pts.append({'grupo': g['n'], 'pano': g['keys'][0], 'x': round(x / W, 3), 'y': round(y / H, 3)})
    out[plan] = {'tour': slug, 'puntos': pts}
    dmin = min((math.hypot(a['x'] - b['x'], a['y'] - b['y']), a['grupo'], b['grupo']) for a, b in itertools.combinations(pts, 2))
    flag = '  <-- TOO CLOSE' if dmin[0] < 0.06 else ''
    print(f"{plan:6s} {slug:8s} {len(pts):2d} pts  min dist {dmin[0]:.3f} ({dmin[1]} / {dmin[2]}){flag}")
    if dmin[0] < 0.06: ok = False
    # check image
    im = Image.open(f'{root}/assets/planos/render/{plan}.webp').convert('RGB')
    k = 2 if max(W, H) < 900 else 1
    im = im.resize((W * k, H * k), Image.LANCZOS); d = ImageDraw.Draw(im)
    for p in pts:
        X, Y = p['x'] * W * k, p['y'] * H * k; r = 9
        d.ellipse([X - r, Y - r, X + r, Y + r], fill=(220, 30, 60), outline=(255, 255, 255), width=2)
        lab = f"{p['grupo']} [{p['pano']}]"
        tw = d.textlength(lab, font=font)
        tx = min(max(X - tw / 2, 2), W * k - tw - 2); ty = Y + r + 2
        d.rectangle([tx - 2, ty - 1, tx + tw + 2, ty + 15], fill=(0, 0, 0))
        d.text((tx, ty), lab, fill=(255, 255, 0), font=font)
    im.save(f'{check_dir}/check_{plan}.jpg', quality=88)
json.dump(out, open(out_json, 'w'), ensure_ascii=False, indent=1)
print('OK' if ok else 'PROBLEMS', '->', out_json)

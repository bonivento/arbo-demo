import sys, json, re
from PIL import Image, ImageDraw
root = sys.argv[1]; slug = sys.argv[2]; out = sys.argv[3]; keys = sys.argv[4].split(',')
W = int(sys.argv[5]) if len(sys.argv) > 5 else 1000
m = json.load(open(root + '/assets/360/manifest.json'))
t = m['tours'][slug]; pk = {p['key']: p for p in t['panos']}
H = W // 2
sheet = Image.new('RGB', (W, (H + 22) * len(keys)), 'white')
d = ImageDraw.Draw(sheet)
for i, k in enumerate(keys):
    p = pk[k]
    im = Image.open(root + '/' + p['preview']).convert('RGB').resize((W, H), Image.LANCZOS)
    y = i * (H + 22)
    sheet.paste(im, (0, y + 22))
    dd = ImageDraw.Draw(sheet)
    # yaw ticks: x = (yaw+180)/360*W
    for yaw in range(-180, 181, 45):
        X = int((yaw + 180) / 360 * (W - 1))
        dd.line([(X, y + 22), (X, y + 30)], fill=(255, 0, 0), width=2)
        dd.text((X + 2, y + 24), str(yaw), fill=(255, 0, 0))
    vm = p.get('vistaMar')
    lab = f"{k} | {p['cuarto']} | vistaMar={vm['yaw'] if vm else None}"
    d.text((4, y + 4), lab, fill=(0, 0, 0))
sheet.save(out, quality=85)
print(out, sheet.size)

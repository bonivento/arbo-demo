import sys, json, math
import numpy as np
root, slug = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else None
m = json.load(open(root + '/assets/360/manifest.json'))
t = m['tours'][slug]; pk = {p['key']: p for p in t['panos']}
keys = [p['key'] for p in t['panos']]
idx = {k: i for i, k in enumerate(keys)}
edges = []
for p in t['panos']:
    for a in p.get('adyacentes', []):
        if a['a'] not in idx: continue
        d = a.get('distancia')
        if d is None or d > 20 or d < 0.3: continue
        edges.append((p['key'], a['a'], a['yaw'], a.get('backwardYaw'), d))
# orientations via BFS using backwardYaw
theta = {keys[0]: 0.0}
from collections import deque
q = deque([keys[0]])
while q:
    i = q.popleft()
    for (s, e, yaw, by, d) in edges:
        if by is None: continue
        if s == i and e not in theta:
            theta[e] = (theta[i] + yaw + 180 - by) % 360; q.append(e)
        elif e == i and s not in theta:
            # s->e: theta[e] = theta[s] + yaw + 180 - by  => theta[s] = theta[e] - yaw - 180 + by
            theta[s] = (theta[i] - yaw - 180 + by) % 360; q.append(s)
missing = [k for k in keys if k not in theta]
# variants: share orientation with their base pano if in same spot; try matching via edges without backwardYaw
for k in missing:
    theta[k] = None
# least squares positions
known = [k for k in keys if theta[k] is not None]
ki = {k: i for i, k in enumerate(known)}
rows = []; rhs = []
for (s, e, yaw, by, d) in edges:
    if s not in ki or e not in ki: continue
    phi = math.radians(theta[s] + yaw)
    dx, dy = d * math.sin(phi), d * math.cos(phi)
    for comp, val in ((0, dx), (1, dy)):
        r = np.zeros(2 * len(known)); r[2 * ki[e] + comp] = 1; r[2 * ki[s] + comp] = -1
        rows.append(r); rhs.append(val)
# anchor first
for comp in (0, 1):
    r = np.zeros(2 * len(known)); r[comp] = 1; rows.append(r * 10); rhs.append(0)
A = np.array(rows); b = np.array(rhs)
sol, *_ = np.linalg.lstsq(A, b, rcond=None)
pos = {k: (sol[2 * ki[k]], sol[2 * ki[k] + 1]) for k in known}
res = {}
print('pano  theta   x      y    seaWorld  cuarto')
for k in keys:
    p = pk[k]
    vm = p.get('vistaMar')
    sea = (theta[k] + vm['yaw']) % 360 if (vm and theta[k] is not None) else None
    if k in pos:
        print(f"{k:6s} {theta[k]:6.1f} {pos[k][0]:6.2f} {pos[k][1]:6.2f}  {sea if sea is None else round(sea,1)!s:8s} {p['cuarto']}{' [VAR]' if p.get('variante') else ''}")
        res[k] = dict(theta=theta[k], x=pos[k][0], y=pos[k][1], cuarto=p['cuarto'], var=bool(p.get('variante')))
    else:
        print(f"{k:6s}  ?  {p['cuarto']}")
# residuals
print('edge residuals (m):')
for (s, e, yaw, by, d) in edges:
    if s in pos and e in pos:
        phi = math.radians(theta[s] + yaw)
        px = pos[s][0] + d * math.sin(phi); py = pos[s][1] + d * math.cos(phi)
        r = math.hypot(px - pos[e][0], py - pos[e][1])
        if r > 0.8: print(f'  {s}->{e} d={d} res={r:.2f}')
if out:
    json.dump(res, open(out, 'w'), indent=1)

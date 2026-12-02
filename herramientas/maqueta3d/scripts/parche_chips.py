import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def R(a, b):
    global s
    assert a in s, a[:80]
    s = s.replace(a, b, 1)

R("""  $('#dCuartos').innerHTML = orden.map(k => { const p = tour.panos.find(q => q.key === k); return `<button class="chip" data-k="${k}">${p.cuarto || p.label}</button>`; }).join('');
  $$('#dCuartos .chip').forEach(b => b.onclick = () => { v.autogiro = false; v.ir(b.dataset.k); });""",
"""  // un botón por cuarto: agrupa las vistas del mismo espacio ("Alcoba principal (ventanal)" → "Alcoba principal")
  const base = c => (c || '').replace(/\\s*\\(.*\\)\\s*$/, '').trim();
  const grupos = [];
  for (const k of orden) { const p = tour.panos.find(q => q.key === k); const n = base(p.cuarto || p.label); const g = grupos.find(x => x.n === n); if (g) g.keys.push(k); else grupos.push({ n, keys: [k] }); }
  estado.grupos = grupos;
  $('#dCuartos').innerHTML = grupos.map((g, i) => `<button class="chip" data-g="${i}">${g.n}</button>`).join('');
  $$('#dCuartos .chip').forEach(b => b.onclick = () => { v.autogiro = false; const g = grupos[+b.dataset.g]; if (!g.keys.includes(v.actual.key)) v.ir(g.keys[0]); });""")

R("""function marcarCuarto(k) {
  $$('#dCuartos .chip').forEach(b => b.classList.toggle('on', b.dataset.k === k));""",
"""function marcarCuarto(k) {
  const gi = (estado.grupos || []).findIndex(g => g.keys.includes(k));
  $$('#dCuartos .chip').forEach(b => b.classList.toggle('on', +b.dataset.g === gi));
  const on = $('#dCuartos .chip.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });""")

R("""$('#dMar').onclick = () => { const p = visor.actual; visor.autogiro = false; visor.mirar(p && p.vistaMar ? p.vistaMar.yaw : 180, 0); };""",
"""$('#dMar').onclick = async () => {
  const v = visor, p = v.actual; if (!p || v.transicion) return; v.autogiro = false;
  if (p.vistaMar) { v.mirar(p.vistaMar.yaw, 0); return; }
  // sin vista desde aquí: caminar al balcón (o al cuarto con vista más cercano) y girar al mar
  const destino = v.tour.panos.find(q => !q.variante && q.vistaMar && /balc|terraza/i.test(q.cuarto || '')) || v.tour.panos.find(q => !q.variante && q.vistaMar);
  if (!destino) return;
  await v.ir(destino.key); v.mirar(destino.vistaMar.yaw, 0);
};""")

open(p, 'w', encoding='utf-8').write(s)
print('ok')

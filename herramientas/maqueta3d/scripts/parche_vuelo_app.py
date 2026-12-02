import sys, re
raiz = sys.argv[1]

def leer(p): return open(p, encoding='utf-8').read()
def escribir(p, s): open(p, 'w', encoding='utf-8').write(s)

# ------------------------------------------------------------------ app.js
p = raiz + '/js/app.js'; s = leer(p)
i = s.index('async function entrar(id, { desdeAscensor = false } = {}) {')
j = s.index('function marcarCuarto(k) {')
entrar = r'''let transitando = false;   // bloquea clics mientras dura un vuelo
function configurarInterior(u, tour, orden, primero) {
  const v = visor;
  $('#dTit').innerHTML = `<small>Torre ${u.t} · Piso ${u.n}</small><b>Apto ${u.num} · ${u.tipo.nombre.replace(/^(Aparta-suite|Apartamento) /, '')}</b>`;
  // un botón por cuarto: agrupa las vistas del mismo espacio ("Alcoba principal (ventanal)" → "Alcoba principal")
  const base = c => (c || '').replace(/\s*\(.*\)\s*$/, '').trim();
  const grupos = [];
  for (const k of orden) { const p = tour.panos.find(q => q.key === k); const n = base(p.cuarto || p.label); const g = grupos.find(x => x.n === n); if (g) g.keys.push(k); else grupos.push({ n, keys: [k] }); }
  estado.grupos = grupos;
  $('#dCuartos').innerHTML = grupos.map((g, i) => `<button class="chip" data-g="${i}">${g.n}</button>`).join('');
  $$('#dCuartos .chip').forEach(b => b.onclick = () => { v.autogiro = false; const g = grupos[+b.dataset.g]; if (!g.keys.includes(v.actual.key)) v.ir(g.keys[0]); });
  marcarCuarto(primero.key);
  $('#dPlano').innerHTML = u.tipo.plano ? `<img src="${u.tipo.plano}" alt="Plano ${u.tipo.nombre}" />` : '';
  $('#dPlano').hidden = !u.tipo.plano; $('#dPlano').onclick = () => u.tipo.plano && abrirLB(u.tipo.plano);
  const ph = UNIDADES[D.penthouse];
  $('#dPent').hidden = !ph || ph.id === u.id || !tourDe(ph);
  $('#dMar').hidden = false;
}
/* VUELO: la cámara empuja hacia el piso con desenfoque de movimiento, el piso se enciende,
   destello cálido al "atravesar el vidrio" y el interior aparece en movimiento */
async function entrar(id) {
  const u = UNIDADES[id]; const tour = u && tourDe(u); if (!tour || transitando) return;
  transitando = true;
  const s = portada.s;
  try {
    estado.unidad = id; ruta(id + '/dentro');
    const v = asegurarVisor();
    const orden = (tour.orden && tour.orden.length ? tour.orden : tour.panos.map(p => p.key)).filter(k => { const p = tour.panos.find(q => q.key === k); return p && !p.variante; });
    const primero = tour.panos.find(p => p.key === orden[0]) || tour.panos[0];
    log('entrar', id, tour.nombre);
    ponerHover(null); cerrarPanel();
    const carga = v.abrir(tour, primero.key, { yaw: primero.inicio ? primero.inicio.yaw : 0 });   // carga durante el vuelo
    const c = portada.centro(u.t, u.n) || [.5, .5];
    s.sel[0] = u.t; s.sel[1] = u.n; portada.cajaSel = portada.caja(u.t, u.n);
    s.mov[0] = c[0]; s.mov[1] = c[1];
    gsap.killTweensOf(s); gsap.killTweensOf(s.mov);
    const dur = reducido ? .45 : 1.6;
    const vuelo = gsap.timeline()
      .to(s.sel, { 2: 1, duration: .3 }, 0)
      .to(s, { zoom: 5.6, cx: c[0], cy: 1 - c[1], duration: dur, ease: 'power3.in' }, 0)
      .to(s.mov, { 2: 1, duration: dur * .7, ease: 'power2.in' }, dur * .3)
      .to(s, { flash: 1, duration: dur * .24, ease: 'power2.in' }, dur * .76);
    await Promise.all([vuelo, carga]);
    log('panorama abierto');
    $('#destello').style.opacity = 1;
    pausaPortada = true;
    configurarInterior(u, tour, orden, primero);
    v.fov = 34; v.activo = true; v.autogiro = true; estado.modo = 'dentro';
    dentro.classList.add('on'); v.redimensionar();
    const lienzo = v.r.domElement;
    gsap.fromTo(lienzo, { filter: 'blur(16px) brightness(1.6)' }, { filter: 'blur(0px) brightness(1)', duration: reducido ? .3 : 1.4, ease: 'power2.out', clearProps: 'filter' });
    gsap.to('#destello', { opacity: 0, duration: reducido ? .3 : 1.05, ease: 'power1.out' });
    gsap.to(v, { fov: 75, duration: reducido ? .3 : 2.1, ease: 'power3.out' });
    const qm = new URLSearchParams(location.search).get('mirar');   // solo pruebas: ?mirar=yaw,pitch
    if (qm) { const [a, b] = qm.split(',').map(Number); v.autogiro = false; v.yaw = a * Math.PI / 180; v.pitch = b * Math.PI / 180; }
    s.flash = 0; s.mov[2] = 0;   // la portada queda lista (pegada al piso) para la salida en reversa
  } catch (err) {
    console.error(err);
    s.flash = 0; s.mov[2] = 0; pausaPortada = false; $('#destello').style.opacity = 0;
    estado.modo = 'unidad'; seleccionarUnidad(id); enfocar(u.t, u.n);
    toast('No se pudo abrir el recorrido. Revisa tu conexión e intenta de nuevo.');
  } finally { transitando = false; }
}
'''
s = s[:i] + entrar + s[j:]

i = s.index('async function salir() {')
j = s.index("$('#dSalir').onclick = salir;")
salir = r'''/* SALIDA EN REVERSA: el interior se desenfoca hacia adelante, destello, y la portada
   arranca pegada al piso y se aleja hasta mostrar la torre */
async function salir({ panel = true } = {}) {
  if (estado.modo !== 'dentro' || transitando) return;
  transitando = true;
  try {
    const v = visor, u = estado.unidad ? UNIDADES[estado.unidad] : null; const lienzo = v.r.domElement;
    v.autogiro = false;
    await Promise.all([
      gsap.to(v, { fov: 32, duration: .75, ease: 'power2.in' }),
      gsap.to(lienzo, { filter: 'blur(14px) brightness(1.55)', duration: .75, ease: 'power2.in' }),
      gsap.to('#destello', { opacity: 1, duration: .45, delay: .3, ease: 'power1.in' }),
    ]);
    dentro.classList.remove('on'); v.activo = false; lienzo.style.filter = '';
    pausaPortada = false; estado.modo = 'unidad';
    const s = portada.s;
    const c = u && portada.centro(u.t, u.n);
    if (c) {
      s.zoom = 5.6; s.cx = c[0]; s.cy = 1 - c[1]; s.mov[0] = c[0]; s.mov[1] = c[1]; s.mov[2] = 1; s.flash = 1;
      s.sel[0] = u.t; s.sel[1] = u.n; s.sel[2] = 1; portada.cajaSel = portada.caja(u.t, u.n);
    }
    gsap.to('#destello', { opacity: 0, duration: .45 });
    gsap.to(s, { flash: 0, duration: .7, ease: 'power1.out' });
    gsap.to(s.mov, { 2: 0, duration: 1.1, ease: 'power2.out' });
    if (u && panel) { seleccionarUnidad(u.id); enfocar(u.t, u.n); }
    else if (u) ruta(u.id);
    else if (estado.piso) seleccionarPiso(estado.piso.t, estado.piso.n, { animar: false });
    else volverPortada();
  } finally { transitando = false; }
}
'''
s = s[:i] + salir + s[j:]

i = s.index("$('#dPent').onclick = async () => {")
j = s.index('async function abrirAereo() {')
pent = r'''/* PENTHOUSE CON UN TOQUE: sales, la cámara se aleja, la luz sube por la torre hasta el
   último piso (con el contador de pisos) y vuelas de nuevo hacia adentro */
$('#dPent').onclick = async () => {
  const ph = UNIDADES[D.penthouse]; if (!ph || transitando) return;
  const desde = estado.unidad ? UNIDADES[estado.unidad] : null;
  await salir({ panel: false });
  transitando = true;
  const s = portada.s, cont = $('#contador');
  try {
    const c = portada.centro(ph.t, ph.n);
    gsap.killTweensOf(s);
    await gsap.to(s, { zoom: 1.15, cx: c ? c[0] : .5, cy: .5, duration: 1.1, ease: 'power2.inOut' });
    s.asc = [ph.t, desde && desde.t === ph.t ? desde.n : 1, 0, 1.3];
    gsap.to(s.sel, { 2: 0, duration: .3 });
    cont.querySelector('b').textContent = Math.round(s.asc[1]); cont.hidden = false;
    gsap.fromTo(cont, { opacity: 0 }, { opacity: 1, duration: .3 });
    await gsap.timeline()
      .to(s.asc, { 2: 1, duration: .25 }, 0)
      .to(s.asc, { 1: ph.n, duration: 1.8, ease: 'power2.inOut', onUpdate: () => { cont.querySelector('b').textContent = Math.round(s.asc[1]); } }, 0)
      .to(s.asc, { 2: 0, duration: .45 }, 1.6);
    await gsap.to(cont, { opacity: 0, duration: .3 });
    cont.hidden = true;
  } finally { transitando = false; }
  estado.piso = { t: ph.t, n: ph.n };
  await entrar(ph.id);
};
'''
s = s[:i] + pent + s[j:]

i = s.index('async function abrirAereo() {')
j = s.index('/* ---------------------------------------------------------------------\n   GALERÍA')
aereo = r'''async function abrirAereo() {
  if (!tours || !tours.tours[D.aereo360] || transitando) return;
  transitando = true;
  try {
    const v = asegurarVisor(); const tour = tours.tours[D.aereo360];
    cerrarPanel(); estado.unidad = null;
    const carga = v.abrir(tour, tour.panos[0].key, {});
    await Promise.all([gsap.to('#destello', { opacity: 1, duration: .55, ease: 'power1.in' }), carga]);
    pausaPortada = true;
    $('#dTit').innerHTML = `<small>Bello Horizonte · Santa Marta</small><b>El lote, visto desde el aire</b>`;
    $('#dCuartos').innerHTML = ''; $('#dPlano').hidden = true; $('#dPent').hidden = true; $('#dMar').hidden = true;
    v.fov = 40; v.activo = true; v.autogiro = true; estado.modo = 'dentro';
    dentro.classList.add('on'); v.redimensionar();
    gsap.fromTo(v.r.domElement, { filter: 'blur(12px) brightness(1.5)' }, { filter: 'blur(0px) brightness(1)', duration: 1.3, ease: 'power2.out', clearProps: 'filter' });
    gsap.to('#destello', { opacity: 0, duration: 1 });
    gsap.to(v, { fov: 75, duration: 2, ease: 'power3.out' });
  } catch (err) { console.error(err); $('#destello').style.opacity = 0; pausaPortada = false; toast('No se pudo abrir la vista aérea.'); }
  finally { transitando = false; }
}

'''
s = s[:i] + aereo + s[j:]

# selección de piso y botón de entrar respetan el bloqueo de vuelo
s = s.replace("async function seleccionarPiso(t, n, { animar = true } = {}) {\n  if (estado.modo === 'dentro') return;",
              "async function seleccionarPiso(t, n, { animar = true } = {}) {\n  if (estado.modo === 'dentro' || transitando) return;", 1)
# toast sencillo si no existe
if 'function toast(' not in s:
    s = s.replace("function cerrarLB() { lb.classList.remove('on'); }",
                  "function cerrarLB() { lb.classList.remove('on'); }\nfunction toast(t) { const el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 3200); }", 1)
escribir(p, s)

# ------------------------------------------------------------------ visor360.js: paso con desenfoque
p = raiz + '/js/visor360.js'; s = leer(p)
a = "    const sig = this.cubos[1]; this.aplicar(sig, t, 0); sig.visible = true;"
assert a in s
s = s.replace(a, a + "\n    const lienzo = this.r.domElement;\n    g.timeline().to(lienzo, { filter: 'blur(7px) brightness(1.06)', duration: .62, delay: .2, ease: 'power1.in' }).to(lienzo, { filter: 'blur(0px) brightness(1)', duration: .8, ease: 'power2.out', clearProps: 'filter' });", 1)
escribir(p, s)

# ------------------------------------------------------------------ index.html + css
p = raiz + '/index.html'; s = leer(p)
if 'id="destello"' not in s:
    s = s.replace('<div id="velo"></div>', '<div id="velo"></div>\n<div id="destello"></div>\n<div id="toast" class="vidrio" role="status"></div>', 1)
escribir(p, s)
p = raiz + '/css/app.css'; s = leer(p)
if '#destello' not in s:
    s = s.replace("#velo{position:fixed;inset:0;z-index:90;background:#0b1012;opacity:0;pointer-events:none}",
      "#velo{position:fixed;inset:0;z-index:90;background:#0b1012;opacity:0;pointer-events:none}\n#destello{position:fixed;inset:0;z-index:92;opacity:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 50%,#fffaf1 0%,#f6e6cf 60%,#e9cfa9 100%)}\n#toast{position:fixed;top:22px;left:50%;transform:translate(-50%,-16px);z-index:98;padding:12px 18px;border-radius:999px;font-size:13px;opacity:0;transition:all .35s;pointer-events:none}\n#toast.on{opacity:1;transform:translate(-50%,0)}\n#contador{text-shadow:0 6px 40px rgba(0,0,0,.55)}", 1)
escribir(p, s)
print('ok')

/* =====================================================================
   COSTA SERRANA · Experiencia interactiva
   portada (render oficial) → piso (plano / maqueta con renders oficiales)
   → apartamento → recorrido 360° (con plano y maqueta del apartamento)
   ===================================================================== */
import { Portada } from './hero.js';
import { Vista } from './vista.js';
import { UNIDADES, ESTADO, area, unidadesPiso, disponibles, esAmenidad, nombrePiso, amenidadesPiso } from './planta.js';

const D = window.COSTA_SERRANA, gsap = window.gsap;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const COP = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const m2 = v => v.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m²';
const tactil = matchMedia('(hover: none)').matches;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wa = txt => `https://wa.me/${D.proyecto.whatsapp}?text=${encodeURIComponent(txt)}`;
const QS = new URLSearchParams(location.search);
const PRUEBA = QS.has('prueba');
if (PRUEBA) gsap.ticker.lagSmoothing(0);
const log = (...a) => { if (PRUEBA) console.log('[cs]', ...a); };
const HASH_INICIAL = location.hash;                       // se lee una sola vez (no el hash "vivo")
/* misma regla que la precarga de index.html */
const IMG_GRANDE = matchMedia('(min-width: 1000px), (min-width: 500px) and (min-resolution: 2dppx)').matches;
const RENDER_TIPO = { 'T1-B': 'T1-B1', 'T1-C': 'T1-C1' };   // tipos que comparten render oficial

const estado = { modo: 'intro', torre: 1, piso: null, unidad: null, hover: null, volverA: 'portada', grupos: [] };
let portada, vista, visor = null, tours = null, pausaPortada = false, transitando = false, cuartos = null;

/* temporizadores con cancelación (evita llamadas tardías en medio de un vuelo) */
const timers = new Set();
const despues = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
const cancelarTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
const conTiempo = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo agotado')), ms))]);

/* ---------------------------------------------------------------------
   ARRANQUE
   --------------------------------------------------------------------- */
async function iniciar() {
  const P = D.portada;
  portada = new Portada($('#portada'));
  if (PRUEBA) portada.dpr = .5;   // pruebas con render por software
  const prog = $('#carga i');
  prog.style.width = '30%';
  await portada.cargar({ foto: IMG_GRANDE ? P.imagen.grande : P.imagen.movil, mapa: IMG_GRANDE ? P.mapa.grande : P.mapa.movil, meta: P.meta, centroX: P.centroX, viva: P.viva, vida: P.vida, video: P.video });
  prog.style.width = '80%';
  vista = new Vista($('#vpiso'));
  vista.onElegir = id => seleccionarUnidad(id);
  vista.onHover = id => $$('#pBody .ud').forEach(e => e.classList.toggle('hover', e.dataset.id === id));
  vista.onCuarto = (id, g) => entrarCuarto(id, g);
  vista.onCuartoHover = (g, on) => $$('#pBody .cto').forEach(e => e.classList.toggle('hover', on && e.dataset.g === g));
  fetch('assets/360/manifest.json').then(r => r.ok ? r.json() : null).then(j => { tours = j; }).catch(() => {});
  vista.cargarEscalas().catch(() => {});
  prog.style.width = '100%';
  requestAnimationFrame(cuadro);
  if (D.disponibilidadDeEjemplo) $('#demo').hidden = false;
  llenarAscensor(estado.torre);
  await gsap.to('#intro', { opacity: 0, duration: .9, delay: .25, ease: 'power2.out', onComplete: () => $('#intro').remove() });
  // apertura cinematográfica: aparece la imagen, leve zoom hacia atrás y la luz sube por las torres
  portada.s.zoom = 1.12;
  gsap.to(portada.s, { intro: 1, duration: reducido ? .3 : 2.2, ease: 'power2.out' });
  gsap.to(portada.s, { zoom: 1, duration: reducido ? .3 : 3.6, ease: 'power3.out' });
  if (!reducido) bienvenida();
  gsap.fromTo('.top, #ascensor, #titular', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1, stagger: .12, delay: 1.2, ease: 'power2.out', clearProps: 'opacity,transform' });
  estado.modo = 'portada';
  despues(reducido ? 300 : 2600, () => abrirRuta(HASH_INICIAL));
  const qh = QS.get('hover');   // solo pruebas: ?hover=1-12
  if (qh) despues(3000, () => { const [t, n] = qh.split('-').map(Number); ponerHover(t, n); colocarTip(t, n); });
  ubicarTitular(); addEventListener('resize', ubicarTitular);
}
function bienvenida() {
  const s = portada.s;
  s.asc = [0, 0, 0, 1.6];
  gsap.timeline({ delay: 1.1 })
    .to(s.asc, { 2: .9, duration: .5, ease: 'power1.out' }, 0)
    .to(s.asc, { 1: 24, duration: 2.6, ease: 'power2.inOut' }, 0)
    .to(s.asc, { 2: 0, duration: .8, ease: 'power1.in' }, 2.1);
}
/* el titular va en el cielo libre a la izquierda de las torres si cabe */
function ubicarTitular() {
  const el = $('#titular'); if (!portada || innerWidth <= 900) { el.classList.remove('cielo'); el.style.cssText = ''; return; }
  const [xT] = portada.aPantalla(860 / portada.W, .5);
  const libre = xT - 40 - 36;
  if (libre >= 280) { el.classList.add('cielo'); el.style.maxWidth = Math.min(libre, 560) + 'px'; }
  else { el.classList.remove('cielo'); el.style.maxWidth = ''; }
}

/* ---------------------------------------------------------------------
   BUCLE
   --------------------------------------------------------------------- */
function cuadro(t) {
  requestAnimationFrame(cuadro);
  if (estado.modo === 'dentro') { visor && visor.cuadro(); return; }
  portada.quieta = transitando || estado.modo !== 'portada';   // la cámara viva solo respira en reposo
  if (!pausaPortada) portada.dibujar(t);
  if (estado.hover) colocarTip(estado.hover.t, estado.hover.n);
}

/* ---------------------------------------------------------------------
   HOVER SOBRE LA PORTADA
   --------------------------------------------------------------------- */
const tip = $('#tip');
function ponerHover(t, n) {
  if (!t && !estado.hover) return;
  if (estado.hover && estado.hover.t === t && estado.hover.n === n) return;
  const s = portada.s;
  if (!t) {
    estado.hover = null; gsap.to(s.hov, { 2: 0, duration: .35, ease: 'power2.out', overwrite: true });
    tip.classList.remove('on'); $$('.piso.hover').forEach(b => b.classList.remove('hover'));
    return;
  }
  estado.hover = { t, n };
  s.hov[0] = t; s.hov[1] = n; portada.cajaHov = portada.caja(t, n);
  gsap.fromTo(s.hov, { 2: Math.max(.25, s.hov[2] * .5) }, { 2: 1, duration: .45, ease: 'power2.out', overwrite: true });
  const am = esAmenidad(t, n);
  tip.innerHTML = `<small>Torre ${t}</small><b>${am ? nombrePiso(t, n) : 'Piso ' + n}</b><span>${am ? amenidadesPiso(t, n).slice(0, 3).join(' · ') || 'Zonas comunes' : `${disponibles(t, n)} disponibles · ${unidadesPiso(t, n).length} aptos`}</span>`;
  tip.classList.add('on');
  $$('.piso').forEach(b => b.classList.toggle('hover', +b.dataset.t === t && +b.dataset.n === n));
}
function colocarTip(t, n) {
  const p = portada.meta.torres[t] && portada.meta.torres[t][n]; if (!p) { tip.classList.remove('on'); return; }
  // Torre 1: la etiqueta va a la izquierda (cielo libre); Torre 2: a la derecha
  const a = p.ancla || [p.caja[2], p.centro[1]];
  const [x, y] = portada.aPantalla(a[0] / portada.W, a[1] / portada.H);
  const izq = t === 1 || x > innerWidth - 260;
  tip.style.transform = `translate(${izq ? x - 16 : x + 16}px, ${y}px) translate(${izq ? '-100%' : '0'}, -50%)`;
}
const cv = $('#portada');
cv.addEventListener('pointermove', ev => {
  if (estado.modo !== 'portada' && estado.modo !== 'amenidad') return;
  if (tactil || transitando) return;
  const r = portada.elegir(ev.clientX, ev.clientY);
  cv.style.cursor = r ? 'pointer' : 'default';
  if (r && (!estado.piso || r.t !== estado.piso.t || r.n !== estado.piso.n)) ponerHover(r.t, r.n); else ponerHover(null);
});
cv.addEventListener('pointerleave', () => ponerHover(null));
cv.addEventListener('click', ev => {
  if (estado.modo === 'intro' || estado.modo === 'dentro' || transitando) return;
  const r = portada.elegir(ev.clientX, ev.clientY);
  if (r) seleccionarPiso(r.t, r.n);
  else if (estado.modo === 'amenidad') volverPortada();
});

/* ---------------------------------------------------------------------
   ASCENSOR (lista de pisos)
   --------------------------------------------------------------------- */
function llenarAscensor(t) {
  estado.torre = t;
  const T = D.torres[t]; let h = '';
  for (let n = T.rooftop; n >= 1; n--) {
    const am = esAmenidad(t, n);
    const sel = estado.piso && estado.piso.t === t && estado.piso.n === n;
    h += `<button class="piso${am ? ' amen' : ''}${sel ? ' on' : ''}" data-t="${t}" data-n="${n}" aria-label="${nombrePiso(t, n)}, Torre ${t}">
      <b>${n}</b><span>${am ? nombrePiso(t, n) : ''}</span>${am ? '' : `<em>${disponibles(t, n)}</em>`}</button>`;
  }
  $('#ascL').innerHTML = h;
  $$('[data-torre]').forEach(b => b.classList.toggle('on', +b.dataset.torre === t));
  $$('#ascL .piso').forEach(b => {
    b.onclick = () => seleccionarPiso(+b.dataset.t, +b.dataset.n);
    b.onmouseenter = () => { if (!tactil && estado.modo === 'portada') ponerHover(+b.dataset.t, +b.dataset.n); };
    b.onmouseleave = () => ponerHover(null);
  });
  const on = $('#ascL .on') || (innerWidth <= 900 ? $('#ascL .piso:last-child') : null);
  if (on) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
$$('[data-torre]').forEach(b => b.onclick = () => { llenarAscensor(+b.dataset.torre); if (estado.modo === 'portada') previewTorre(+b.dataset.torre); });
function previewTorre(t) {
  const s = portada.s; s.asc = [t, 0, 0, 1.6];
  gsap.timeline().to(s.asc, { 2: .8, duration: .3 }, 0).to(s.asc, { 1: D.torres[t].rooftop + 2, duration: 1.4, ease: 'power2.inOut' }, 0).to(s.asc, { 2: 0, duration: .5 }, 1.1);
}
function marcarAscensor(t, n) {
  if (estado.torre !== t) llenarAscensor(t);
  else $$('#ascL .piso').forEach(b => b.classList.toggle('on', +b.dataset.t === t && +b.dataset.n === n));
}

/* ---------------------------------------------------------------------
   PISO
   --------------------------------------------------------------------- */
const vistaAbierta = () => $('#vpiso').classList.contains('on');
function luzAscensor(t, desde, n) {
  const s = portada.s;
  s.asc = [t, desde, 0, 1.1];
  const dur = Math.min(1.6, .5 + Math.abs(n - desde) * .055);
  return gsap.timeline()
    .to(s.asc, { 2: 1, duration: .25 }, 0)
    .to(s.asc, { 1: n, duration: dur, ease: 'power2.inOut' }, 0)
    .add(() => { s.sel[0] = t; s.sel[1] = n; portada.cajaSel = portada.caja(t, n); }, dur - .15)
    .to(s.sel, { 2: 1, duration: .5, ease: 'power2.out' }, dur - .15)
    .to(s.asc, { 2: 0, duration: .45 }, dur - .05);
}
async function seleccionarPiso(t, n, { animar = true } = {}) {
  if (estado.modo === 'dentro' || transitando) return;
  ponerHover(null);
  const previo = estado.piso;
  estado.piso = { t, n }; estado.unidad = null;
  ruta(`T${t}-${n}`); marcarAscensor(t, n);
  const s = portada.s, mapa = !!portada.centro(t, n);
  // ----- zonas comunes: se quedan sobre la fachada -----
  if (esAmenidad(t, n)) {
    if (vistaAbierta()) await cerrarVista();
    estado.modo = 'amenidad';
    gsap.to(s.sel, { 2: 0, duration: .25 });
    if (animar && !reducido && mapa) luzAscensor(t, previo && previo.t === t ? previo.n : 1, n);
    else if (mapa) { s.sel[0] = t; s.sel[1] = n; portada.cajaSel = portada.caja(t, n); gsap.to(s.sel, { 2: 1, duration: .3 }); }
    enfocar(t, n, 1.2);
    panelAmenidad(t, n);
    return;
  }
  // ----- ya dentro de la vista de piso: cambiar de piso -----
  if (vistaAbierta()) {
    estado.modo = 'piso';
    transitando = true;
    try {
      const antes = vista.capa;   // la maqueta 3D (Torre 1) o la de renders (Torre 2)
      await gsap.to(antes, { opacity: 0, y: (previo && n > previo.n) ? 30 : -30, duration: .25, ease: 'power1.in' });
      await vista.mostrar(t, n);
      if (vista.capa !== antes) gsap.set(antes, { clearProps: 'opacity,y' });
      gsap.fromTo(vista.capa, { opacity: 0, y: (previo && n > previo.n) ? -30 : 30 }, { opacity: 1, y: 0, duration: .45, ease: 'power2.out', clearProps: 'opacity,y' });
      s.sel[0] = t; s.sel[1] = n; s.sel[2] = 1; portada.cajaSel = portada.caja(t, n);
    } finally { transitando = false; }
    panelPiso(t, n);
    return;
  }
  // ----- desde la fachada: luz de ascensor → empuje de cámara → vista de piso -----
  estado.modo = 'piso';
  transitando = true;
  try {
    gsap.to(s.sel, { 2: 0, duration: .2 });
    if (animar && !reducido && mapa) await luzAscensor(t, previo && previo.t === t ? previo.n : 1, n);
    await abrirVista(t, n);
  } finally { transitando = false; }
  panelPiso(t, n);
}
async function abrirVista(t, n) {
  const s = portada.s, c = portada.centro(t, n);
  document.body.classList.add('volando');
  await vista.mostrar(t, n);
  if (c && !reducido) {
    s.mov[0] = c[0]; s.mov[1] = c[1];
    await gsap.timeline()
      .to(s, { zoom: 2.4, cx: c[0], cy: 1 - c[1], duration: .95, ease: 'power3.in' }, 0)
      .to(s.mov, { 2: .85, duration: .65, ease: 'power2.in' }, .3);
  }
  const vp = $('#vpiso'); vp.classList.add('on'); document.body.classList.add('con-vista');
  gsap.fromTo(vp, { opacity: 0 }, { opacity: 1, duration: .55, ease: 'power2.out', clearProps: 'opacity' });
  gsap.fromTo('#vpiso .vp__escena', { scale: 1.1, filter: 'blur(12px)' }, { scale: 1, filter: 'blur(0px)', duration: reducido ? .2 : 1.05, ease: 'power3.out', clearProps: 'filter,transform' });
  despues(600, () => { if (vistaAbierta() && estado.modo !== 'dentro') pausaPortada = true; s.mov[2] = 0; });
  document.body.classList.remove('volando');
}
async function cerrarVista() {
  const vp = $('#vpiso'); if (!vistaAbierta()) return;
  pausaPortada = false;
  await gsap.to(vp, { opacity: 0, duration: .45, ease: 'power1.in' });
  vp.classList.remove('on'); document.body.classList.remove('con-vista'); gsap.set(vp, { clearProps: 'opacity' });
  gsap.to(portada.s, { zoom: 1, cx: portada.cxInicial(), cy: .5, duration: 1.2, ease: 'power3.inOut' });
  gsap.to(portada.s.mov, { 2: 0, duration: .5 });
}
/* acerca la fachada a un piso de zonas comunes dejando espacio al panel */
function enfocar(t, n, zoom = 1.2) {
  const c = portada.centro(t, n); if (!c) return;
  const ancho = innerWidth > 900;
  const ocupado = !ancho ? 0 : innerWidth > 1180 ? 180 + 410 + 18 : 18 + 410 + 18;
  const objetivoX = ancho ? (innerWidth - ocupado) / 2 : innerWidth / 2;
  const objetivoY = ancho ? innerHeight * .5 : innerHeight * .24;
  const e = portada.encuadreCon(zoom);
  let cx = c[0] - (objetivoX / innerWidth - .5) * e.ex;
  cx = Math.min(Math.max(cx, e.ex / 2), 1 - e.ex / 2);         // mismo límite que aplica el dibujo
  const cy = 1 - (c[1] - (objetivoY / innerHeight - .5) * e.ey);
  gsap.to(portada.s, { zoom, cx, cy, duration: reducido ? .01 : 1.3, ease: 'power3.inOut' });
}
async function volverPortada() {
  if (transitando || estado.modo === 'dentro') return;
  cancelarTimers();
  estado.modo = 'portada'; estado.piso = null; estado.unidad = null; ruta('');
  cerrarPanel();
  gsap.to(portada.s.sel, { 2: 0, duration: .4 });
  if (vistaAbierta()) await cerrarVista();
  else gsap.to(portada.s, { zoom: 1, cx: portada.cxInicial(), cy: .5, duration: 1.3, ease: 'power3.inOut' });
  llenarAscensor(estado.torre);
}
$('#vpVolver').onclick = () => volverPortada();

/* ---------------------------------------------------------------------
   PANEL
   --------------------------------------------------------------------- */
const panel = $('#panel'), pBody = $('#pBody'), pAcc = $('#pAcc');
function abrirPanel(html, acciones = '') {
  pBody.innerHTML = html; pAcc.innerHTML = acciones; pAcc.hidden = !acciones;
  pBody.scrollTop = 0;
  document.body.classList.add('con-panel');
  gsap.killTweensOf(panel);
  if (!panel.classList.contains('on')) { panel.classList.add('on'); gsap.fromTo(panel, { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: .6, ease: 'power3.out' }); }
  else { gsap.set(panel, { x: 0, opacity: 1 }); gsap.fromTo(pBody.children, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .45, stagger: .03, ease: 'power2.out' }); }
  pBody.querySelectorAll('[data-zoom]').forEach(el => el.addEventListener('click', () => abrirLB(el.dataset.zoom)));
  $('#pCerrar').onclick = () => volverPortada();
}
function cerrarPanel() {
  document.body.classList.remove('con-panel');
  if (!panel.classList.contains('on')) return;
  gsap.killTweensOf(panel);
  gsap.to(panel, { x: 40, opacity: 0, duration: .4, ease: 'power2.in', onComplete: () => panel.classList.remove('on') });
}
function panelPiso(t, n) {
  const us = unidadesPiso(t, n); const T = D.torres[t];
  const cuenta = k => us.filter(u => u.estado === k).length;
  abrirPanel(`
    <div class="ey">Torre ${t} · ${T.etapa}</div>
    <h2 class="tit">Piso <i>${n}</i></h2>
    <p class="sub">${us.length} aparta-suites · ${cuenta('disponible')} disponibles</p>
    <div class="leyenda">${Object.entries(ESTADO).map(([k, v]) => `<span><i style="background:${v.col}"></i>${v.txt} <b>${cuenta(k)}</b></span>`).join('')}</div>
    <p class="nota-izq">Elige un apartamento en la maqueta o en la lista.${t === 2 ? ' Distribución esquemática de la Torre 2.' : ''}</p>
    <div class="uds">${us.map(u => `<button class="ud${u.estado === 'vendido' ? ' vend' : ''}" data-id="${u.id}"><span class="dot" style="background:${ESTADO[u.estado].col}"></span><b>${u.num}</b><span>Tipo ${u.tipo.tipo} · ${Math.round(area(u))} m²</span></button>`).join('')}</div>
  `);
  pBody.querySelectorAll('[data-id]').forEach(el => {
    el.addEventListener('click', () => seleccionarUnidad(el.dataset.id));
    el.addEventListener('mouseenter', () => vista.resaltar(el.dataset.id, true));
    el.addEventListener('mouseleave', () => vista.resaltar(el.dataset.id, false));
  });
}
async function seleccionarUnidad(id) {
  const u = UNIDADES[id]; if (!u || transitando || estado.modo === 'dentro') return;
  if (!vistaAbierta() || !estado.piso || estado.piso.t !== u.t || estado.piso.n !== u.n) await seleccionarPiso(u.t, u.n, { animar: false });
  if (transitando || estado.modo === 'dentro') return;
  estado.unidad = id; estado.modo = 'unidad'; ruta(id);
  vista.marcar(id);
  const ti = u.tipo, E = ESTADO[u.estado];
  const tour = tourDe(u);
  const render = RENDER_TIPO[u.tipoId] || u.tipoId;
  const maq = u.t === 1 && vista.esMaqueta;      // Torre 1: la maqueta del apartamento ya está en escena
  const grupos = maq ? gruposApto(u, tour) : [];
  const areas = u.areas
    ? `<li>Área construida<b>${m2(u.areas.construida)}</b></li><li>Área privada<b>${m2(u.areas.privada)}</b></li><li>Terraza / balcón<b>${m2(u.areas.terraza)}</b></li>`
    : `<li>Área<b>${m2(ti.area)}</b></li>`;
  abrirPanel(`
    <button class="volver" id="vPiso">← Piso ${u.n}</button>
    <div class="ey">Torre ${u.t} · Piso ${u.n}</div>
    <h2 class="tit">Apto <i>${u.num}</i></h2>
    <p class="sub">${ti.nombre}${ti.lockoff ? ' · opcional lock-off' : ''}</p>
    <div class="chips"><span class="chip-e"><span class="dot" style="background:${E.col}"></span>${E.txt}</span><span class="chip-e">${ti.alcobas} alcoba${ti.alcobas > 1 ? 's' : ''}</span><span class="chip-e">${ti.banos} baño${ti.banos > 1 ? 's' : ''}</span></div>
    ${!maq && ti.plano ? `<figure class="plano plano--render" data-zoom="${ti.plano}"><img src="assets/planos/render/${render}-a.webp" alt="Distribución ${ti.nombre}" loading="lazy" /><figcaption>Ver plano oficial</figcaption></figure>` : ''}
    ${grupos.length ? `<div class="sec"><h4>Recorre el apartamento</h4><ol class="ctos">${grupos.map((g, i) => `<li><button class="cto" data-g="${g}"><b>${String(i + 1).padStart(2, '0')}</b><span>${g}</span><em>${tour ? '360°' : ''}</em></button></li>`).join('')}</ol></div>` : ''}
    <div class="sec"><h4>Áreas</h4><ul class="lista">${areas}</ul></div>
    <div class="sec"><h4>Espacios</h4><ul class="lista">${ti.espacios.map(e => `<li>${e}</li>`).join('')}</ul></div>
    <div class="sec"><h4>Precio</h4><div class="precio">${u.precio ? COP.format(u.precio) : 'Consultar'}</div><small class="nota">Proyecto desde ${COP.format(D.proyecto.precioDesde)}</small></div>
  `, `${tour ? `<button class="btn btn--luz" id="bEntrar">Entrar al apartamento <span class="kbd">Enter</span></button>` : `<button class="btn btn--luz" id="bFotos">Ver apartamento modelo</button>`}
      <a class="btn btn--linea" href="${wa(`Hola, quiero información del apartamento ${u.num} de la Torre ${u.t} en Costa Serrana.`)}" target="_blank" rel="noopener">Separar o consultar por WhatsApp</a>`);
  $('#vPiso').onclick = () => { estado.unidad = null; vista.marcar(null); estado.modo = 'piso'; ruta(`T${u.t}-${u.n}`); panelPiso(u.t, u.n); };
  const be = $('#bEntrar'); if (be) be.onclick = () => entrar(id);
  const bf = $('#bFotos'); if (bf) bf.onclick = () => abrirGaleria(D.apartamentoModelo.map(f => `assets/fotos/${f}.webp`));
  $$('#pBody .cto').forEach(b => {
    b.onclick = () => entrarCuarto(id, b.dataset.g);
    b.onmouseenter = b.onfocus = () => vista.resaltarCuarto(b.dataset.g, true);
    b.onmouseleave = b.onblur = () => vista.resaltarCuarto(b.dataset.g, false);
  });
}
/* espacios del apartamento: los de su maqueta o, si aún no tiene, los del recorrido 360 */
const baseCuarto = c => (c || '').replace(/\s*\(.*\)\s*$/, '').trim();
function gruposApto(u, tour) {
  const g = vista.maq.grupos(u.pos); if (g.length || !tour) return g;
  return [...new Set(tour.panos.filter(p => !p.variante).map(p => baseCuarto(p.cuarto || p.label)))];
}
/* un espacio de la maqueta → entra al 360 en ese espacio */
function entrarCuarto(id, grupo) {
  const u = UNIDADES[id]; if (!u) return;
  if (!tourDe(u)) { toast('Este tipo aún no tiene recorrido 360°.'); return; }
  entrar(id, { grupo });
}
function panelAmenidad(t, n) {
  const am = amenidadesPiso(t, n);
  const clave = n >= D.torres[t].rooftop ? D.torres[t].rooftop : n;
  const fotos = (D.fotos[t] && D.fotos[t][clave]) || [];
  abrirPanel(`
    <div class="ey">Torre ${t} · Zonas comunes</div>
    <h2 class="tit">${nombrePiso(t, n)}</h2>
    <p class="sub">${n >= D.torres[t].rooftop ? `Piso ${n} · vista al mar y a la Sierra` : `Piso ${n}`}</p>
    ${fotos.length ? `<div class="fotos">${fotos.map(f => `<img src="assets/fotos/${f}.webp" alt="${f.replace(/-/g, ' ')}" data-zoom="assets/fotos/${f}.webp" loading="lazy" />`).join('')}</div>` : ''}
    <div class="sec"><h4>En este piso</h4><ul class="lista">${am.map(a => `<li>${a}</li>`).join('')}</ul></div>
    ${n === 1 ? `<div class="sec"><h4>Sótano</h4><ul class="lista">${(D.amenidades[t].sotano || []).map(a => `<li>${a}</li>`).join('')}</ul></div>` : ''}
  `, tours && tours.tours && tours.tours[D.aereo360] ? `<button class="btn btn--luz" id="bAereo">Ver la vista real del lote · 360°</button>` : '');
  const ba = $('#bAereo'); if (ba) ba.onclick = () => abrirAereo();
}

/* ---------------------------------------------------------------------
   DENTRO DEL APARTAMENTO (360°)
   --------------------------------------------------------------------- */
const dentro = $('#dentro');
let rec = null;                                   // barra de navegación, recorrido guiado, mini-mapa y pista (js/recorrido.js)
function tourDe(u) { const k = D.tours360[u.tipoId]; return tours && tours.tours && tours.tours[k] ? tours.tours[k] : null; }
async function asegurarVisor() {
  if (visor) return visor;
  const [{ Visor360 }, { Recorrido }] = await Promise.all([import('./visor360.js'), import('./recorrido.js')]);   // three.js se carga solo al entrar
  visor = new Visor360($('#visor'), $('#puntos'));
  rec = new Recorrido(visor, {
    antes: () => { visor.autogiro = false; mostrarVistaInterior('360'); },
    irGrupo: g => {
      const gr = estado.grupos.find(x => x.n === g) || estado.grupos.find(x => x.n.startsWith(g));
      if (!gr) { toast('Este espacio aún no tiene vista 360°.'); return; }
      if (!gr.keys.includes(visor.actual.key)) visor.ir(gr.keys[0]).catch(() => {});
    },
    ampliar: modo => mostrarVistaInterior(modo),
  });
  visor.onCambio = p => { marcarCuarto(p.key); rec.cambio(p); if ($('#dVista').classList.contains('on')) pintarVistaInterior(); };
  visor.onGesto = () => rec.gesto();
  return visor;
}
function configurarInterior(u, tour, orden, primero) {
  const v = visor;
  $('#dTit').innerHTML = `<small>Torre ${u.t} · Piso ${u.n}</small><b>Apto ${u.num} · ${u.tipo.nombre.replace(/^(Aparta-suite|Apartamento) /, '')}</b>`;
  // un botón por cuarto: agrupa las vistas del mismo espacio ("Alcoba principal (ventanal)" → "Alcoba principal")
  const base = baseCuarto;
  const grupos = [];
  for (const k of orden) { const p = tour.panos.find(q => q.key === k); const n = base(p.cuarto || p.label); const g = grupos.find(x => x.n === n); if (g) g.keys.push(k); else grupos.push({ n, keys: [k] }); }
  estado.grupos = grupos;
  $('#dCuartos').innerHTML = grupos.map((g, i) => `<button class="chip" data-g="${i}">${g.n}</button>`).join('');
  $$('#dCuartos .chip').forEach(b => b.onclick = () => { v.autogiro = false; rec.pausar(); rec.abrirLista(false); const g = grupos[+b.dataset.g]; mostrarVistaInterior('360'); if (!g.keys.includes(v.actual.key)) v.ir(g.keys[0]); });
  marcarCuarto(primero.key);
  rec.configurar({ orden, grupos });
  mapaInterior(u).then(m => { if (estado.unidad === u.id) rec.ponerMapa(m); });
  const ph = UNIDADES[D.penthouse];
  $('#dPent').hidden = !ph || ph.id === u.id || !tourDe(ph);
  $('#dMar').hidden = false;
  $('.d__vistas').hidden = !u.tipo.plano && !(u.t === 1 && vista.maq.ok);
  mostrarVistaInterior('360', true);
}
/* mini-mapa del apartamento: su maqueta (Torre 1) o el plano render con sus puntos (Torre 2) */
async function mapaInterior(u) {
  const A = u.t === 1 && vista.maq.ok && vista.maq.M.aptos[u.pos];
  if (A) return { modo: 'maqueta', img: `assets/maqueta/t1/apto-${u.pos}-m.webp`, puntos: A.cuartos.map(c => { const [x, y] = c.alto || c.p; return { g: c.grupo, x, y }; }) };
  if (!u.tipo.plano) return null;
  if (!cuartos) cuartos = await fetch('assets/planos/render/cuartos.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const render = RENDER_TIPO[u.tipoId] || u.tipoId, c = cuartos && cuartos[render];
  return c ? { modo: 'plano', img: `assets/planos/render/${render}-a.webp`, puntos: c.puntos.map(p => ({ g: p.grupo, x: p.x, y: p.y, pano: p.pano })) } : null;
}
/* VUELO DE ENTRADA: desde la maqueta (acercamiento a la pieza) o desde la fachada */
async function entrar(id, { grupo = null } = {}) {
  const u = UNIDADES[id]; const tour = u && tourDe(u); if (!tour || transitando) return;
  transitando = true;
  const s = portada.s; let vuelo = null; const desdeVista = vistaAbierta();
  const esc = $('#vpiso .vp__escena');
  try {
    cancelarTimers();
    estado.unidad = id; ruta(id + '/dentro');
    const v = await asegurarVisor();
    const orden = (tour.orden && tour.orden.length ? tour.orden : tour.panos.map(p => p.key)).filter(k => { const p = tour.panos.find(q => q.key === k); return p && !p.variante; });
    let primero = tour.panos.find(p => p.key === orden[0]) || tour.panos[0];
    if (grupo) {   // empezar en el espacio elegido en la maqueta
      const nom = k => { const p = tour.panos.find(q => q.key === k); return baseCuarto(p.cuarto || p.label); };
      const k = orden.find(k => nom(k) === grupo) || orden.find(k => nom(k).startsWith(grupo));
      if (k) primero = tour.panos.find(p => p.key === k);
    }
    log('entrar', id, tour.nombre);
    ponerHover(null); cerrarPanel(); document.body.classList.add('volando');
    const carga = conTiempo(v.abrir(tour, primero.key, { yaw: primero.inicio ? primero.inicio.yaw : 0 }), 25000);
    const dur = reducido ? .45 : 1.5;
    if (desdeVista) {
      const [ux, uy] = vista.centroEnPantalla(id);
      esc.style.transformOrigin = `${ux}px ${uy}px`;
      vuelo = gsap.timeline()
        .to(esc, { scale: 3, duration: dur, ease: 'power3.in' }, 0)
        .to(esc, { filter: 'blur(9px)', duration: dur * .55, ease: 'power2.in' }, dur * .45)
        .to('#destello', { opacity: 1, duration: dur * .28, ease: 'power2.in' }, dur * .72);
    } else {
      const c = portada.centro(u.t, u.n) || [.5, .5];
      s.sel[0] = u.t; s.sel[1] = u.n; portada.cajaSel = portada.caja(u.t, u.n);
      s.mov[0] = c[0]; s.mov[1] = c[1];
      gsap.killTweensOf(s); gsap.killTweensOf(s.mov);
      vuelo = gsap.timeline()
        .to(s.sel, { 2: 1, duration: .3 }, 0)
        .to(s, { zoom: 3.8, cx: c[0], cy: 1 - c[1], duration: dur, ease: 'power3.in' }, 0)
        .to(s.mov, { 2: 1, duration: dur * .7, ease: 'power2.in' }, dur * .3)
        .to(s, { flash: 1, duration: dur * .24, ease: 'power2.in' }, dur * .76);
    }
    await Promise.all([vuelo, carga]);
    log('panorama abierto');
    $('#destello').style.opacity = 1;
    pausaPortada = true;
    configurarInterior(u, tour, orden, primero);
    v.fov = 34; v.activo = true; v.autogiro = true; estado.modo = 'dentro';
    estado.volverA = desdeVista ? 'vista' : 'portada';
    dentro.classList.add('on'); v.redimensionar(); rec.pista();
    if (desdeVista) gsap.set(esc, { clearProps: 'transform,filter,transformOrigin' });
    const lienzo = v.r.domElement;
    gsap.fromTo(lienzo, { filter: 'blur(14px) brightness(1.55)' }, { filter: 'blur(0px) brightness(1)', duration: reducido ? .3 : 1.3, ease: 'power2.out', clearProps: 'filter' });
    gsap.to('#destello', { opacity: 0, duration: reducido ? .3 : 1, ease: 'power1.out' });
    gsap.to(v, { fov: 75, duration: reducido ? .3 : 2, ease: 'power3.out' });
    const qm = QS.get('mirar');   // solo pruebas: ?mirar=yaw,pitch
    if (qm) { const [a, b] = qm.split(',').map(Number); v.autogiro = false; v.yaw = a * Math.PI / 180; v.pitch = b * Math.PI / 180; }
    s.flash = 0; s.mov[2] = 0;
    document.body.classList.remove('volando');
    $('#dSalir').focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    vuelo && vuelo.kill();
    s.flash = 0; s.mov[2] = 0; $('#destello').style.opacity = 0; document.body.classList.remove('volando');
    gsap.set(esc, { clearProps: 'transform,filter,transformOrigin' });
    pausaPortada = vistaAbierta();
    estado.modo = 'unidad'; transitando = false;
    seleccionarUnidad(id);
    toast('No se pudo abrir el recorrido. Revisa tu conexión e intenta de nuevo.');
  } finally { transitando = false; }
}
function marcarCuarto(k) {
  const gi = (estado.grupos || []).findIndex(g => g.keys.includes(k));
  $$('#dCuartos .chip').forEach(b => b.classList.toggle('on', +b.dataset.g === gi));
  const on = $('#dCuartos .chip.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  const p = visor.tour.panos.find(q => q.key === k);
  const el = $('#dCuarto'); el.textContent = p ? (p.cuarto || '') : '';
  gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .8, ease: 'power2.out' });
  gsap.to(el, { opacity: 0, duration: .8, delay: 2.6 });
}
/* SALIDA EN REVERSA: hacia la maqueta del piso (o hacia la fachada) */
async function salir({ panel = true } = {}) {
  if (estado.modo !== 'dentro' || transitando) return;
  transitando = true;
  let seguir = null;
  try {
    const v = visor, u = estado.unidad ? UNIDADES[estado.unidad] : null; const lienzo = v.r.domElement;
    v.autogiro = false; rec.detener(); mostrarVistaInterior('360', true);
    await Promise.all([
      gsap.to(v, { fov: 32, duration: .7, ease: 'power2.in' }),
      gsap.to(lienzo, { filter: 'blur(14px) brightness(1.55)', duration: .7, ease: 'power2.in' }),
      gsap.to('#destello', { opacity: 1, duration: .42, delay: .28, ease: 'power1.in' }),
    ]);
    dentro.classList.remove('on'); v.activo = false; lienzo.style.filter = '';
    if (v.liberar) v.liberar();
    if (estado.volverA === 'vista' && vistaAbierta() && u) {
      estado.modo = 'unidad';
      const esc = $('#vpiso .vp__escena'); const [ux, uy] = vista.centroEnPantalla(u.id);
      esc.style.transformOrigin = `${ux}px ${uy}px`;
      gsap.fromTo(esc, { scale: 3, filter: 'blur(9px)' }, { scale: 1, filter: 'blur(0px)', duration: reducido ? .2 : 1.1, ease: 'power3.out', clearProps: 'transform,filter,transformOrigin' });
      gsap.to('#destello', { opacity: 0, duration: .55 });
      if (panel) seguir = () => seleccionarUnidad(u.id);
    } else {
      pausaPortada = false; estado.modo = u ? 'unidad' : 'amenidad';
      const s = portada.s; const c = u && portada.centro(u.t, u.n);
      if (c) {
        s.zoom = 3.8; s.cx = c[0]; s.cy = 1 - c[1]; s.mov[0] = c[0]; s.mov[1] = c[1]; s.mov[2] = 1; s.flash = 1;
        s.sel[0] = u.t; s.sel[1] = u.n; s.sel[2] = 1; portada.cajaSel = portada.caja(u.t, u.n);
      }
      gsap.to('#destello', { opacity: 0, duration: .45 });
      gsap.to(s, { flash: 0, duration: .7, ease: 'power1.out' });
      gsap.to(s.mov, { 2: 0, duration: 1.1, ease: 'power2.out' });
      if (!u && estado.piso) seguir = () => seleccionarPiso(estado.piso.t, estado.piso.n, { animar: false });
      else if (!u) seguir = () => volverPortada();
      else if (panel) seguir = () => seleccionarUnidad(u.id);
    }
  } finally { transitando = false; }
  if (seguir) await seguir();
}
$('#dSalir').onclick = () => salir();
$('#dMar').onclick = async () => {
  const v = visor, p = v && v.actual; if (!p || v.transicion) return; v.autogiro = false;
  mostrarVistaInterior('360');
  if (p.vistaMar) { v.mirar(p.vistaMar.yaw, 0); return; }
  const destino = v.tour.panos.find(q => !q.variante && q.vistaMar && /balc|terraza/i.test(q.cuarto || '')) || v.tour.panos.find(q => !q.variante && q.vistaMar);
  if (!destino) return;
  await v.ir(destino.key); v.mirar(destino.vistaMar.yaw, 0);
};
/* PENTHOUSE CON UN TOQUE: sales, la cámara vuelve a la fachada, la luz sube por la torre
   hasta el último piso (con contador) y entras de nuevo volando por la maqueta */
$('#dPent').onclick = async () => {
  const ph = UNIDADES[D.penthouse]; if (!ph || transitando) return;
  const desde = estado.unidad ? UNIDADES[estado.unidad] : null;
  await salir({ panel: false });
  transitando = true;
  const s = portada.s, cont = $('#contador');
  try {
    document.body.classList.add('volando');
    if (vistaAbierta()) await cerrarVista();
    const c = portada.centro(ph.t, ph.n);
    gsap.killTweensOf(s, 'zoom,cx,cy');
    gsap.to(s, { flash: 0, duration: .5, ease: 'power1.out', overwrite: 'auto' });
    gsap.to(s.mov, { 2: 0, duration: .6, overwrite: 'auto' });
    await gsap.to(s, { zoom: 1.15, cx: c ? c[0] : .5, cy: .5, duration: 1, ease: 'power2.inOut' });
    gsap.to(s.sel, { 2: 0, duration: .3 });
    cont.querySelector('b').textContent = desde && desde.t === ph.t ? desde.n : 1; cont.hidden = false;
    gsap.fromTo(cont, { opacity: 0 }, { opacity: 1, duration: .3 });
    s.asc = [ph.t, desde && desde.t === ph.t ? desde.n : 1, 0, 1.3];
    await gsap.timeline()
      .to(s.asc, { 2: 1, duration: .25 }, 0)
      .to(s.asc, { 1: ph.n, duration: 1.8, ease: 'power2.inOut', onUpdate: () => { cont.querySelector('b').textContent = Math.round(s.asc[1]); } }, 0)
      .to(s.asc, { 2: 0, duration: .45 }, 1.6);
    await gsap.to(cont, { opacity: 0, duration: .3 });
    cont.hidden = true;
    estado.piso = { t: ph.t, n: ph.n }; marcarAscensor(ph.t, ph.n);
    s.sel[0] = ph.t; s.sel[1] = ph.n; portada.cajaSel = portada.caja(ph.t, ph.n); s.sel[2] = 1;
    await abrirVista(ph.t, ph.n);
    vista.marcar(ph.id); estado.modo = 'unidad'; estado.unidad = ph.id;
  } finally { transitando = false; document.body.classList.remove('volando'); }
  await new Promise(r => setTimeout(r, 700));
  await entrar(ph.id);
};
async function abrirAereo() {
  if (!tours || !tours.tours[D.aereo360] || transitando) return;
  transitando = true;
  try {
    const v = await asegurarVisor(); const tour = tours.tours[D.aereo360];
    cerrarPanel(); estado.unidad = null; estado.volverA = 'portada';
    const carga = conTiempo(v.abrir(tour, tour.panos[0].key, {}), 25000);
    await Promise.all([gsap.to('#destello', { opacity: 1, duration: .55, ease: 'power1.in' }), carga]);
    pausaPortada = true;
    $('#dTit').innerHTML = `<small>Bello Horizonte · Santa Marta</small><b>El lote, visto desde el aire</b>`;
    $('#dCuartos').innerHTML = ''; rec.aereo(); $('#dPlano').hidden = true; $('#dPent').hidden = true; $('#dMar').hidden = true; $('.d__vistas').hidden = true;
    mostrarVistaInterior('360', true);
    v.fov = 40; v.activo = true; v.autogiro = true; estado.modo = 'dentro';
    dentro.classList.add('on'); v.redimensionar();
    gsap.fromTo(v.r.domElement, { filter: 'blur(12px) brightness(1.5)' }, { filter: 'blur(0px) brightness(1)', duration: 1.3, ease: 'power2.out', clearProps: 'filter' });
    gsap.to('#destello', { opacity: 0, duration: 1 });
    gsap.to(v, { fov: 75, duration: 2, ease: 'power3.out' });
  } catch (err) { console.error(err); $('#destello').style.opacity = 0; pausaPortada = false; toast('No se pudo abrir la vista aérea.'); }
  finally { transitando = false; }
}

/* ---------------------------------------------------------------------
   PLANO / MAQUETA DEL APARTAMENTO (desde dentro del 360)
   --------------------------------------------------------------------- */
let modoInterior = '360';
async function mostrarVistaInterior(modo, inmediato = false) {
  modoInterior = modo;
  $$('[data-dv]').forEach(b => b.classList.toggle('on', b.dataset.dv === modo));
  const dv = $('#dVista');
  $('#dPlano').classList.toggle('oculto', modo !== '360');
  if (modo === '360') {
    if (!dv.classList.contains('on')) return;
    if (inmediato) { dv.classList.remove('on'); return; }
    gsap.to(dv, { opacity: 0, duration: .35, onComplete: () => { dv.classList.remove('on'); gsap.set(dv, { clearProps: 'opacity' }); } });
    return;
  }
  if (!cuartos) cuartos = await fetch('assets/planos/render/cuartos.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  if (!vista.esc) await vista.cargarEscalas().catch(() => {});
  const abriendo = !dv.classList.contains('on');
  dv.classList.add('on');
  pintarVistaInterior();
  if (abriendo) gsap.fromTo(dv, { opacity: 0 }, { opacity: 1, duration: .45, ease: 'power2.out', clearProps: 'opacity' });
}
function pintarVistaInterior() {
  const u = estado.unidad && UNIDADES[estado.unidad]; if (!u) return;
  const L0 = $('#dvLienzo'); L0.classList.remove('vm-dv', 'vm-dv--plano');
  if (u.t === 1 && vista.maq.ok && pintarVistaMaqueta(u)) return;
  const render = RENDER_TIPO[u.tipoId] || u.tipoId;
  const e = vista.esc && vista.esc[render]; if (!e) return;
  const maqueta = modoInterior === 'maqueta';
  const maxW = innerWidth * (innerWidth > 900 ? .62 : .9), maxH = innerHeight * (maqueta ? .78 : .66);
  const k = Math.min(maxW / e.w, maxH / e.h) * (maqueta ? 1.05 : 1);
  const w = e.w * k, h = e.h * k;
  const rx = maqueta ? 50 : 0, rz = maqueta ? -12 : 0;
  const L = $('#dvLienzo');
  const grupoActual = (estado.grupos.find(g => g.keys.includes(visor.actual.key)) || {}).n;
  const puntos = ((cuartos && cuartos[render]) || { puntos: [] }).puntos;
  L.style.width = w + 'px'; L.style.height = h + 'px';
  L.style.transform = `translate(-50%,-50%) rotateX(${rx}deg) rotateZ(${rz}deg)`;
  L.style.setProperty('--rx', rx + 'deg'); L.style.setProperty('--rz', rz + 'deg'); L.style.setProperty('--s', 1);
  L.innerHTML = `<img src="assets/planos/render/${render}-a.webp" alt="Distribución ${u.tipo.nombre}" />` +
    puntos.map(p => `<button class="dv__punto${p.grupo === grupoActual ? ' on' : ''}" style="left:${p.x * 100}%;top:${p.y * 100}%" data-pano="${p.pano}" aria-label="Ir a ${p.grupo}"><i></i><span>${p.grupo}</span></button>`).join('');
  L.querySelectorAll('.dv__punto').forEach(b => b.onclick = () => { const k2 = b.dataset.pano; mostrarVistaInterior('360'); visor.autogiro = false; if (visor.actual.key !== k2) visor.ir(k2); });
  $('#dvTit').innerHTML = `<small>${maqueta ? 'Maqueta' : 'Plano'} · Apto ${u.num}</small><b>${puntos.length ? 'Toca un espacio para ir' : u.tipo.nombre}</b>`;
}
/* Torre 1: la maqueta 3D del apartamento (o el plano arquitectónico recortado), sin inclinación */
function pintarVistaMaqueta(u) {
  const plano = modoInterior === 'plano';
  if (plano && !vista.maq.hayPlano) return false;
  const grupoActual = (estado.grupos.find(g => g.keys.includes(visor.actual.key)) || {}).n;
  const r = vista.maq.lienzoApto(u.pos, plano ? 'plano' : 'maqueta', { activo: grupoActual }); if (!r) return false;
  const ancho = innerWidth > 900;
  const maxW = innerWidth * (ancho ? .62 : .92), maxH = innerHeight * (ancho ? .7 : .54);
  const w = Math.min(maxW, maxH * r.asp), h = w / r.asp;
  const L = $('#dvLienzo');
  L.style.width = w + 'px'; L.style.height = h + 'px'; L.style.transform = 'translate(-50%,-50%)';
  L.style.setProperty('--rx', '0deg'); L.style.setProperty('--rz', '0deg'); L.style.setProperty('--s', 1);
  L.classList.add('vm-dv'); L.classList.toggle('vm-dv--plano', plano);
  L.innerHTML = r.html;
  L.querySelectorAll('.vm__c').forEach(b => b.onclick = () => {
    const g = b.dataset.g, gr = estado.grupos.find(x => x.n === g) || estado.grupos.find(x => x.n.startsWith(g));
    if (!gr) { toast('Este espacio aún no tiene vista 360°.'); return; }
    mostrarVistaInterior('360'); visor.autogiro = false; if (!gr.keys.includes(visor.actual.key)) visor.ir(gr.keys[0]);
  });
  $('#dvTit').innerHTML = `<small>${plano ? 'Plano' : 'Maqueta'} · Apto ${u.num}</small><b>${L.querySelector('.vm__c') ? 'Toca un espacio para ir' : u.tipo.nombre}</b>`;
  return true;
}
$$('[data-dv]').forEach(b => b.addEventListener('click', () => mostrarVistaInterior(b.dataset.dv)));
addEventListener('resize', () => { if ($('#dVista').classList.contains('on')) pintarVistaInterior(); });
// (la lista de espacios #dCuartos es vertical: se desplaza sola con la rueda)

/* ---------------------------------------------------------------------
   GALERÍA / LIGHTBOX / TOAST
   --------------------------------------------------------------------- */
const lb = $('#lb');
function abrirLB(src) { lb.querySelector('img').src = src; lb.classList.add('on'); lb.focus && lb.focus(); }
function abrirGaleria(lista) { let i = 0; abrirLB(lista[0]); lb.onclick = ev => { if (ev.target.tagName === 'IMG' && lista.length > 1) { i = (i + 1) % lista.length; lb.querySelector('img').src = lista[i]; } else cerrarLB(); }; }
function cerrarLB() { lb.classList.remove('on'); lb.onclick = cerrarLB; }
function toast(t) { const el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 3200); }
lb.onclick = cerrarLB;

/* ---------------------------------------------------------------------
   TECLADO
   --------------------------------------------------------------------- */
addEventListener('keydown', ev => {
  if (lb.classList.contains('on')) { if (ev.key === 'Escape') cerrarLB(); return; }
  if (estado.modo === 'dentro') {
    if (ev.key === 'Escape') { if ($('#dVista').classList.contains('on')) mostrarVistaInterior('360'); else salir(); }
    return;
  }
  if (transitando) return;
  if (ev.key === 'Escape') {
    if (estado.modo === 'unidad' && estado.piso) { $('#vPiso') && $('#vPiso').click(); }
    else if (estado.modo === 'piso' || estado.modo === 'amenidad') volverPortada();
  } else if (ev.key === 'Enter') {
    // Enter solo entra si el foco no está sobre otro control
    const t = ev.target; if (t && t !== document.body && t.closest && t.closest('button, a, input, select, textarea, [tabindex]')) return;
    if (estado.modo === 'unidad' && estado.unidad && tourDe(UNIDADES[estado.unidad])) entrar(estado.unidad);
  } else if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && estado.piso) {
    ev.preventDefault(); const t = estado.piso.t; const n = Math.max(1, Math.min(D.torres[t].rooftop, estado.piso.n + (ev.key === 'ArrowUp' ? 1 : -1)));
    seleccionarPiso(t, n);
  }
});

/* ---------------------------------------------------------------------
   ENLACES DIRECTOS: #T1-12 · #T1-1205 · #T1-1205/dentro
   --------------------------------------------------------------------- */
function ruta(r) { const h = r ? '#' + r : ''; if (location.hash !== h) history.replaceState(null, '', r ? h : location.pathname + location.search); }
async function abrirRuta(h, externo = false) {
  if (transitando || estado.modo === 'intro' || estado.modo === 'dentro') return;
  if (!externo && estado.modo !== 'portada') return;
  const r = decodeURIComponent((h || '').replace(/^#/, '')); if (!r) return; let m;
  if ((m = r.match(/^(T[12]-\d{4})(\/dentro)?$/)) && UNIDADES[m[1]]) {
    const u = UNIDADES[m[1]]; await seleccionarUnidad(u.id);
    if (m[2]) { await esperar(() => tours, 5000); if (tourDe(u) && estado.unidad === u.id) despues(700, () => entrar(u.id)); }
  } else if ((m = r.match(/^T([12])-(\d{1,2})$/))) { const t = +m[1], n = +m[2]; if (n >= 1 && n <= D.torres[t].rooftop) seleccionarPiso(t, n); }
  else if ((m = r.match(/^T([12])$/))) { llenarAscensor(+m[1]); previewTorre(+m[1]); }
}
// si alguien abre otro enlace (#T1-12, #T1-1205) con la página ya abierta, también navega
addEventListener('hashchange', () => abrirRuta(location.hash, true));
function esperar(cond, ms) { return new Promise(res => { const t0 = performance.now(); (function f() { if (cond() || performance.now() - t0 > ms) res(); else setTimeout(f, 60); })(); }); }

/* ---------------------------------------------------------------------
   OTROS
   --------------------------------------------------------------------- */
$('#cta').href = wa('Hola, quiero agendar una visita a la sala de ventas de Costa Serrana.');
$('#bPent').onclick = async () => { const ph = UNIDADES[D.penthouse]; if (!ph || transitando) return; await seleccionarPiso(ph.t, ph.n); await seleccionarUnidad(ph.id); };
addEventListener('resize', () => { portada && portada.redimensionar(); });
window.__cs = { estado, seleccionarPiso, seleccionarUnidad, entrar, salir, volverPortada, mostrarVistaInterior, get portada() { return portada; }, get visor() { return visor; }, get vista() { return vista; }, get tours() { return tours; } };

iniciar().catch(err => {
  console.error(err);
  const i = $('#intro'); if (i) { i.removeAttribute('aria-hidden'); i.innerHTML = `<div class="err" role="alert"><b>No se pudo iniciar la experiencia.</b><span>${err.message}</span><small>Abre la página desde un servidor (no con doble clic) y usa un navegador actualizado.</small></div>`; }
});

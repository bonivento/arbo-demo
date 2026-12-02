/* =====================================================================
   LANDING: la información del proyecto debajo de la portada.
   - La página baja solo mientras se está en la fachada; al abrir un piso,
     una zona común o el 360°, vuelve arriba y se bloquea el desplazamiento.
   - Todo dato sale de datos.js (lo que no existe queda [completar]).
   ===================================================================== */
const D = window.COSTA_SERRANA;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const P = D.proyecto;
const wa = (txt) => `https://wa.me/${P.whatsapp}?text=${encodeURIComponent(txt)}`;
const m2 = (v) => v.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/* ---------------- desplazamiento y bloqueo ---------------- */
const html = document.documentElement, body = document.body;
function arriba(suave = true) { scrollTo({ top: 0, behavior: suave && !reducido ? 'smooth' : 'auto' }); }
function ir(id) {
  if (id === 'arriba') return arriba();
  const el = document.getElementById(id); if (!el) return;
  el.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
}
// la experiencia (vista de piso, panel, 360°) bloquea la página y la deja arriba
const ocupado = () => body.classList.contains('con-panel') || body.classList.contains('con-vista') || !!document.querySelector('#dentro.on') || !!document.getElementById('intro');
function revisar() {
  const o = ocupado();
  if (o && scrollY > 0) scrollTo({ top: 0, behavior: 'auto' });
  html.classList.toggle('l-bloqueo', !!o);
}
new MutationObserver(revisar).observe(body, { attributes: true, attributeFilter: ['class'] });
const dentro = $('#dentro'); if (dentro) new MutationObserver(revisar).observe(dentro, { attributes: true, attributeFilter: ['class'] });
new MutationObserver(revisar).observe(body, { childList: true });
revisar();
// al bajar, la interfaz de la fachada se retira
let enCola = false;
addEventListener('scroll', () => {
  if (enCola) return; enCola = true;
  requestAnimationFrame(() => { enCola = false; body.classList.toggle('l-abajo', scrollY > innerHeight * .25); });
}, { passive: true });

/* abre un apartamento o piso de la experiencia desde la landing */
async function abrir(id, entrar = false) {
  const cs = window.__cs; if (!cs) return;
  arriba(false);
  const m = id.match(/^T([12])-(\d{2})(\d{2})$/); if (!m) return;
  const t = +m[1], n = +m[2];
  await cs.seleccionarPiso(t, n);
  await cs.seleccionarUnidad(id);
  if (entrar) setTimeout(() => cs.entrar(id), 500);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ir],[data-abrir],[data-entrar]'); if (!b) return;
  if (b.dataset.ir) ir(b.dataset.ir);
  else if (b.dataset.abrir) abrir(b.dataset.abrir);
  else if (b.dataset.entrar) abrir(b.dataset.entrar, true);
});

/* ---------------- contenido desde datos.js ---------------- */
$('#lCerca').innerHTML = (P.cercanias || []).map(([l, t]) => `<li><b>${t}</b><span>${l}</span></li>`).join('');
$('#lDir').textContent = `${P.direccion} · ${P.ciudad}`;
$('#lEdge').textContent = P.certificacion || '';

// tipologías por torre (área construida: Torre 1 del plano arquitectónico; Torre 2 de la web oficial)
const RENDER = { 'T1-B': 'T1-B1', 'T1-C': 'T1-C1' };
const POS = { 1: { 'T1-A': '01', 'T1-B': '02', 'T1-C1': '05', 'T1-C': '06', 'T1-D1': '10', 'T1-D2': '11' },
  2: { 'T2-C': '01', 'T2-B1': '02', 'T2-B': '03', 'T2-A': '04', 'T2-E': '05', 'T2-D1': '06', 'T2-D': '07', 'T2-C1': '08' } };
function areaTipo(k) {
  const t = D.tipos[k];
  if (t.torre === 1) {
    const v = Object.values(D.areasT1).filter((a) => a.tipo === k).map((a) => a.construida);
    if (!v.length) return null;
    const a = Math.min(...v), b = Math.max(...v);
    return a === b ? `${m2(a)} m²` : `${m2(a)}–${m2(b)} m²`;
  }
  return t.area ? `${m2(t.area)} m²` : null;
}
const PISO_EJEMPLO = 10;
function pintarTipos(torre) {
  const T = D.torres[torre];
  $('#lTorreSub').textContent = `${T.nombre} · ${T.etapa} · ${T.pisos} pisos, apartamentos del ${T.desde} al ${T.hasta}` + (torre === 2 ? ' · distribución esquemática hasta tener el plano arquitectónico' : '');
  const claves = Object.keys(D.tipos).filter((k) => D.tipos[k].torre === torre && POS[torre][k]);
  $('#lTipos').innerHTML = claves.map((k) => {
    const t = D.tipos[k], img = RENDER[k] || k, a = areaTipo(k);
    const id = `T${torre}-${String(PISO_EJEMPLO).padStart(2, '0')}${POS[torre][k]}`;
    const tieneImg = torre === 2 || ['T1-A', 'T1-B', 'T1-C', 'T1-C1', 'T1-D1'].includes(k);
    return `<article class="l-tipo" data-rv>
      <div class="l-tipo__img">${tieneImg ? `<img src="assets/planos/render/${img}-a.webp" alt="Distribución del ${t.nombre}" loading="lazy" />` : '<span class="l-tipo__sin">Render en preparación</span>'}</div>
      <div class="l-tipo__t">
        <p class="l-ey">${t.nombre.replace(/ Tipo .*/, '')}</p>
        <h3>Tipo <i>${t.tipo}</i></h3>
        <p class="l-tipo__d">${a ? `${a} · ` : ''}${t.alcobas} ${t.alcobas > 1 ? 'alcobas' : 'alcoba'} · ${t.banos} ${t.banos > 1 ? 'baños' : 'baño'}${t.lockoff ? ' · opcional lock-off' : ''}</p>
        <p class="l-tipo__e">${t.espacios.slice(0, 5).join(' · ')}</p>
        <button class="l-btn l-btn--linea" type="button" data-abrir="${id}">Ver en la maqueta 3D →</button>
      </div></article>`;
  }).join('');
  observar($$('#lTipos [data-rv]'));
}
$$('[data-ltorre]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-ltorre]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  pintarTipos(+b.dataset.ltorre);
}));

// amenidades por torre y piso
const nomPiso = (t, k) => (k === 'sotano' ? 'Sótano' : +k === D.torres[t].rooftop ? `Piso ${k} · rooftop` : +k === 1 ? 'Piso 1' : `Piso ${k}`);
$('#lAmen').innerHTML = Object.entries(D.amenidades).map(([t, pisos]) => `<div class="l-amen__t"><h3>${D.torres[t].nombre}</h3><dl>${
  Object.entries(pisos).sort(([a], [b]) => (a === 'sotano' ? -1 : b === 'sotano' ? 1 : a - b)).map(([k, l]) => `<div><dt>${nomPiso(+t, k)}</dt><dd>${l.join(' · ')}</dd></div>`).join('')}</dl></div>`).join('');

// ficha
const t1 = D.torres[1], t2 = D.torres[2];
const aptosT1 = Object.keys(D.areasT1).length;
$('#lNums').innerHTML = [
  ['2', 'torres'], [`${t1.pisos} y ${t2.pisos}`, 'pisos'], [String(aptosT1), 'aparta-suites por piso en la Torre 1'],
  [P.precioDesde ? `$${m2(P.precioDesde / 1e6)} millones` : 'Consultar', 'precio desde (COP)'],
].map(([b, s]) => `<li><b>${b}</b><span>${s}</span></li>`).join('');
const pend = '<span class="l-pend">[completar]</span>';
$('#lLista').innerHTML = [
  ['Dirección', `${P.direccion} · ${P.ciudad}`],
  ['Constructora', P.constructora || pend],
  ['Arquitectura', 'Taller Siete SAS'],
  ['Torres', `${t1.nombre} (${t1.etapa}): ${t1.pisos} pisos · ${t2.nombre} (${t2.etapa}): ${t2.pisos} pisos`],
  ['Torre 1, por piso', '1 tipo A (91,13 m²), 6 tipo B (35,8–35,9 m²), tipos C y C1 (58,6–58,9 m²), 1 tipo D1 (43,28 m²) y 1 tipo D2 (69,73 m²), en área construida'],
  ['Torre 2', 'Tipos A, B, B1, C, C1, D, D1 y E, de 31,6 a 65,7 m²'],
  ['Sostenibilidad', P.certificacion || pend],
  ['Entrega', pend],
  ['Parqueaderos', `En sótano y primer piso · cantidad ${pend}`],
].map(([dt, dd]) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`).join('');

// contacto: el formulario arma el mensaje y abre WhatsApp (sin servidor)
$('#lWa').href = wa('Hola, quiero información de Costa Serrana.');
$('#lInteres').innerHTML = ['Torre 1', 'Torre 2', ...Object.keys(D.tipos).map((k) => `${D.tipos[k].nombre} (Torre ${D.tipos[k].torre})`), 'Aún no sé']
  .map((o) => `<option>${o}</option>`).join('');
$('#lForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.currentTarget, d = new FormData(f), aviso = $('.l-form__aviso', f);
  const nombre = String(d.get('nombre') || '').trim(), tel = String(d.get('telefono') || '').trim();
  if (!nombre || tel.replace(/\D/g, '').length < 7) { aviso.textContent = 'Escribe tu nombre y un teléfono válido.'; return; }
  aviso.textContent = 'Abriendo WhatsApp…';
  open(wa(`Hola, soy ${nombre} (${tel}). Me interesa: ${d.get('interes')}. Quiero agendar una visita a Costa Serrana.`), '_blank', 'noopener');
});

/* ---------------- entradas al hacer scroll ---------------- */
const io = 'IntersectionObserver' in window && !reducido
  ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visto'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' })
  : null;
function observar(els) { els.forEach((el) => (io ? io.observe(el) : el.classList.add('visto'))); }
pintarTipos(1);
observar($$('#landing [data-rv]'));

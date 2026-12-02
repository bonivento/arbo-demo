/* =====================================================================
   VISTA DE PISO · TORRE 1: maqueta 3D amoblada (renders hechos con el
   plano arquitectónico). Todo sale de assets/maqueta/t1/maqueta.json y,
   para girar la maqueta, de assets/maqueta/t1/giro/giro.json.
   - Capa piso, modo "maqueta": WebGL2 mezcla el render con luces y sin
     luces por apartamento (máscara de ids) → al pasar el cursor, ese
     apartamento queda encendido y el resto del piso se va a la noche.
   - Giro: un ángulo continuo (acimut de la cámara) con física real:
     sigue al dedo 1:1, al soltar planea con fricción y se posa suave en
     un ángulo de reposo (piso: cuadros clave nítidos; apartamento:
     cualquier cuadro denso). En movimiento se dibujan los cuadros densos
     (giro/d/) y, si aún no existen, los cuadros clave livianos.
   - Capa piso, modo "plano": plano arquitectónico con un polígono y un
     punto por apartamento (plano.json, opcional). No gira.
   - Capa apartamento: la maqueta propia del apartamento (también gira)
     con un punto por espacio, o el plano recortado a ese apartamento.
   Sin giro.json se usan las imágenes fijas (piso / piso_v / apto-NN).
   ===================================================================== */
import { UNIDADES, ESTADO, area } from './planta.js';

const D = window.COSTA_SERRANA, gsap = window.gsap;
const RUTA = 'assets/maqueta/t1/', GIRO = RUTA + 'giro/';
/* misma regla que IMG_GRANDE en app.js */
const GRANDE = matchMedia('(min-width: 1000px), (min-width: 500px) and (min-resolution: 2dppx)').matches;
const QS = new URLSearchParams(location.search);
const PRUEBA = QS.has('prueba'), SINGIRO = QS.has('singiro');     // ?singiro: prueba del respaldo sin giro
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const archivo = n => RUTA + n + (GRANDE ? '' : '-m') + (/ids$/.test(n) ? '.png' : '.webp');
const pct = v => (v * 100).toFixed(3) + '%';
const dd = k => String(k).padStart(2, '0'), ddd = k => String(k).padStart(3, '0');
const POS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
const cargarImg = src => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i)); i.onerror = () => rej(new Error('No carga ' + src)); i.src = src; });
const esperar = ms => new Promise(r => setTimeout(r, ms));
const modn = (v, n) => ((v % n) + n) % n;
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (t, a, b) => { const q = lim((t - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); };
const distC = (a, b, n) => { const d = modn(a - b, n); return Math.min(d, n - d); };
/* caja del modelo interpolada entre dos cuadros vecinos */
function cajaEn(cuadros, q) {
  const n = cuadros.length, g = modn(q, n), i = Math.floor(g) % n, j = (i + 1) % n, t = g - Math.floor(g);
  const a = cuadros[i].caja, b = cuadros[j].caja;
  return a.map((v, k) => v + (b[k] - v) * t);
}
/* física del giro */
const TAU = .45;            // fricción: un lanzamiento recorre ≈ velocidad × TAU
const VMAX = 1200;          // °/s → como mucho ≈ vuelta y media
const UMBRAL_ETIQ = 3;      // grados de giro real antes de ocultar etiquetas
const DERIVA = 4;           // °/s de la deriva en reposo
const nuevaV = () => ({ ang: 0, reposo: 0, est: 'quieto', vel: 0, gl: null, vis: null, r: null, pint: null, obs: undefined });
const nuevaZ = () => ({ clave: '', base: '', n: 0, obj: new Map(), dec: new Map(), pend: new Set(), cola: [], act: 0, centro: null, dir: 0 });

/* ---------- shaders ---------- */
const VS = `#version 300 es
in vec2 aP; out vec2 vUv;
void main(){ vUv = vec2(aP.x * .5 + .5, .5 - aP.y * .5); gl_Position = vec4(aP, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uOn, uOff, uIds;
uniform vec4 uU[12];        // por apartamento → x: luz · y: contorno · z: vendido · w: reservado
uniform vec2 uPx, uTx;      // 1 px de pantalla y 1 texel de la máscara, en UV
uniform float uA;           // opacidad global (se funde con el shader, nunca con CSS sobre el lienzo)
in vec2 vUv; out vec4 o;
int ident(vec2 uv){ int k = int(floor(texture(uIds, uv).r * 12.75 + .5)); return k > 11 ? 0 : k; }
void main(){
  // luz suavizada en los bordes de la máscara (4 muestras sub-píxel)
  vec2 h = uPx * .35;
  vec4 m = (uU[ident(vUv - h)] + uU[ident(vUv + h)] + uU[ident(vUv + vec2(h.x, -h.y))] + uU[ident(vUv + vec2(-h.x, h.y))]) * .25;
  vec4 c = mix(texture(uOff, vUv), texture(uOn, vUv), m.x);
  float l = dot(c.rgb, vec3(.299, .587, .114));
  c.rgb = mix(c.rgb, vec3(l), .8 * m.z) * (1. - .18 * m.z);               // vendido: gris y más oscuro
  c.rgb *= mix(vec3(1.), vec3(1.07, .96, .78), .55 * m.w);                 // reservado: tinte ámbar
  c.rgb *= 1. + .07 * m.y;                                                 // el resaltado gana un poco de luz
  // contorno cálido: donde los vecinos cambian de id
  int ci = ident(vUv); float g = 0.;
  vec2 r = max(uTx * 1.5, uPx * 1.4);
  for (int i = 0; i < 8; i++) {
    float an = float(i) * .7853982; vec2 d = vec2(cos(an), sin(an));
    int n1 = ident(vUv + d * r);        if (n1 != ci) g += max(uU[ci].y, uU[n1].y);
    int n2 = ident(vUv + d * r * 2.4);  if (n2 != ci) g += .4 * max(uU[ci].y, uU[n2].y);
  }
  g = clamp(g / 3.2, 0., 1.) * .88;
  o = vec4(c.rgb * (1. - g) + vec3(.949, .827, .627) * g, c.a * (1. - g) + g) * uA;   // alfa premultiplicado
}`;

export class VistaMaqueta {
  constructor(raiz) {
    this.raiz = raiz;
    this.el = document.createElement('div'); this.el.className = 'vm';
    this.el.innerHTML = `
      <div class="vm__piso">
        <div class="vm__halo"></div><div class="vm__sombra"></div>
        <div class="vm__gf vm__gfp"><img class="a" alt="" draggable="false" /><img class="b" alt="" draggable="false" /></div>
        <div class="vm__maq"><canvas class="vm__gl"></canvas><img class="vm__img" alt="" draggable="false" /><div class="vm__pins"></div></div>
        <div class="vm__plano"><img class="vm__pimg" alt="Plano arquitectónico del piso" draggable="false" /><svg class="vm__psvg" preserveAspectRatio="none"></svg><div class="vm__pps"></div></div>
      </div>
      <div class="vm__apto"><div class="vm__halo"></div><div class="vm__sombra"></div><div class="vm__am"></div><div class="vm__ap"></div></div>
      <div class="vm__ctl vidrio" role="group" aria-label="Girar la maqueta"><button type="button" data-giro="-1" aria-label="Girar a la izquierda">‹</button><button type="button" data-giro="0" aria-label="Dar una vuelta completa">↻</button><button type="button" data-giro="1" aria-label="Girar a la derecha">›</button><span class="vm__pista">Arrastra para girar</span></div>`;
    raiz.querySelector('.vp__escena').appendChild(this.el);
    const q = s => this.el.querySelector(s);
    this.capaPiso = q('.vm__piso'); this.capaApto = q('.vm__apto');
    this.maq = q('.vm__maq'); this.cv = q('.vm__gl'); this.img = q('.vm__img'); this.pins = q('.vm__pins'); this.gfP = q('.vm__gfp'); this.alfa = 1;
    this.plano = q('.vm__plano'); this.psvg = q('.vm__psvg'); this.pps = q('.vm__pps');
    this.am = q('.vm__am'); this.ap = q('.vm__ap'); this.ctl = q('.vm__ctl');
    this.modo = 'maqueta'; this.capa = 'piso'; this.sel = null; this.hov = null; this.hovP = null;
    this.onElegir = null; this.onHover = null; this.onCuarto = null; this.onCuartoHover = null;
    this.U = new Float32Array(48);            // estado animado de las luces (vec4 por apartamento)
    this.V = { p: nuevaV(), a: nuevaV() };    // giro del piso y del apartamento (ángulos en grados)
    this.dz = { p: nuevaZ(), a: nuevaZ() };   // cuadros densos (blobs + ventana decodificada)
    this.cache = new Map(); this.hechas = new Set(); this.imgs = new Map(); this.cola = []; this.activas = 0;
    this.tokP = 0; this.tokA = 0; this.tInput = performance.now();
    try { if (sessionStorage.getItem('cs-giro')) this.el.classList.add('sin-pista'); } catch {}
    this.ok = false; this.listo = this.cargarDatos();
    gsap.set([this.plano, this.ap], { autoAlpha: 0 }); gsap.set(this.capaApto, { autoAlpha: 0 });
    this.eventos();
    addEventListener('resize', () => this.alRedimensionar());
    // cualquier gesto detiene la deriva en reposo
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach(t => addEventListener(t, () => this.alInteractuar(), { capture: true, passive: true }));
    setInterval(() => this.vigilarDeriva(), 1000);
    // al hacerse visible: ajustar, girar un poco y encender el piso
    new MutationObserver(() => {
      const v = raiz.classList.contains('on');
      if (v && !this.visible) { this.visible = true; this.ajustar(); if (this.pendEntrada) { this.pendEntrada = false; this.entrada(); } this.pedir(); }
      else if (!v) this.visible = false;
    }).observe(raiz, { attributes: true, attributeFilter: ['class'] });
  }
  async cargarDatos() {
    try {
      this.M = await (await fetch(RUTA + 'maqueta.json')).json();
      this.ok = !!(this.M && this.M.piso && this.M.aptos);
    } catch { this.ok = false; }
    try { const r = await fetch(RUTA + 'plano.json'); this.P = r.ok ? await r.json() : null; if (this.P && !this.P.unidades) this.P = null; } catch { this.P = null; }
    this.aplicarGiro(await this.leerGiro());
  }
  /* giro.json se vuelve a leer cada vez que se abre el piso: los cuadros llegan por partes */
  async leerGiro() {
    try {
      const r = await fetch(GIRO + (SINGIRO ? 'no-existe.json' : 'giro.json'), { cache: 'no-cache' });
      const g = r.ok ? await r.json() : null;
      return g && g.n > 1 && g.piso && g.piso.cuadros && g.piso.cuadros.length === g.n ? g : null;
    } catch { return null; }
  }
  aplicarGiro(g) {
    const dn = g && g.denso;
    const firma = g ? JSON.stringify([g.n, g.piso.W, Object.keys(g.aptos || {}), dn && dn.piso && dn.piso.n, dn && dn.aptos && Object.keys(dn.aptos)]) : '';
    if (firma === this.firma) return false;
    this.firma = firma; this.Gi = g; this.GP = g ? g.piso : null; this.nG = g ? g.n : 0;
    const ok = s => s && s.n > 1 && s.cuadros && s.cuadros.length === s.n;
    this.DP = dn && ok(dn.piso) ? dn.piso : null;
    // datos nuevos: se rehace el estado del giro
    for (const [, e] of this.cache) if (e !== this.ent) this.liberar(e);
    this.cache.clear(); this.kp = undefined; this.G = null; this.set = null;
    this.V = { p: nuevaV(), a: nuevaV() }; this.liberarDenso('p'); this.liberarDenso('a');
    this.el.classList.toggle('con-denso', !!this.DP);
    return true;
  }
  get hayPlano() { return !!this.P && D.planoOriginal !== false; }
  get giro() { return !!this.GP; }
  idDe(pos) { return `T1-${String(this.n).padStart(2, '0')}${pos}`; }
  unidad(pos) { return UNIDADES[this.idDe(pos)]; }

  /* ---------------- conjuntos de cuadros ---------------- */
  /* { n, az0, paso, W, H, cuadros, denso } — el ángulo de un cuadro k es az0 + k·paso */
  conjunto(s, denso) { return s ? { n: s.n || s.cuadros.length, az0: s.cuadros[0].az, paso: 360 / (s.n || s.cuadros.length), W: s.W, H: s.H, cuadros: s.cuadros, denso } : null; }
  claveP() { return this.GP ? this.conjunto({ ...this.GP, n: this.nG }, false) : null; }
  /* lo que se dibuja en movimiento: denso si existe, si no los cuadros clave */
  verSet(L) {
    if (L === 'p') return this.DP ? this.conjunto(this.DP, true) : this.claveP();
    if (this.DA) return this.conjunto(this.DA, true);
    return this.GA ? this.conjunto({ ...this.GA, n: this.nG }, false) : null;
  }
  /* donde puede quedar quieto: piso en cuadros clave; apartamento en cualquier cuadro */
  reposoSet(L) { return L === 'p' ? this.claveP() : this.verSet('a'); }
  reposoCerca(S, a, dir) { const q = (a - S.az0) / S.paso; const k = dir > 0 ? Math.ceil(q - 1e-6) : dir < 0 ? Math.floor(q + 1e-6) : Math.round(q); return S.az0 + k * S.paso; }
  /* reposo más cercano a donde la fricción lo dejaría, pero nunca detrás del ángulo actual (sin reversa) */
  destino(S, a, nat, dir) {
    const qa = (a - S.az0) / S.paso; let k = Math.round((nat - S.az0) / S.paso);
    if (dir > 0 && k < qa - 1e-6) k = Math.ceil(qa - 1e-6);
    if (dir < 0 && k > qa + 1e-6) k = Math.floor(qa + 1e-6);
    return S.az0 + k * S.paso;
  }
  indice(S, a) { return modn(Math.round((a - S.az0) / S.paso), S.n); }

  /* ---------------- carga en segundo plano ---------------- */
  cargar(url) {
    if (this.imgs.has(url)) return this.imgs.get(url).p;
    const e = {}; e.p = cargarImg(url).then(im => { e.im = im; this.hechas.add(url); this.pedir(); return im; });
    e.p.catch(() => {});
    this.imgs.set(url, e); return e.p;
  }
  encolar(urls, primero = false) {
    const nuevas = urls.filter(u => !this.imgs.has(u));
    this.cola = primero ? [...nuevas, ...this.cola.filter(u => !nuevas.includes(u))] : [...this.cola, ...nuevas.filter(u => !this.cola.includes(u))];
    this.bombear();
  }
  bombear() {
    while (this.activas < 3 && this.cola.length) {
      const u = this.cola.shift(); if (this.imgs.has(u)) continue;
      this.activas++; this.cargar(u).catch(() => {}).finally(() => { this.activas--; this.bombear(); });
    }
  }
  miniPiso(v, k) { return `${GIRO}piso-${v}-${dd(k)}-m.webp`; }
  miniApto(pos, k) { return `${GIRO}apto-${pos}-${dd(k)}-m.webp`; }
  nitidoApto(pos, k) { return `${GIRO}apto-${pos}-${dd(k)}${GRANDE ? '' : '-m'}.webp`; }

  /* cuadros densos: todos los blobs codificados (los más cercanos en el sentido del giro primero) y solo una
     ventana decodificada alrededor del ángulo actual; lo que sale de la ventana se libera */
  prepararDenso(L, pos = this.aptoPos) {
    const Z = this.dz[L], S = L === 'p' ? this.DP : this.Gi && this.Gi.denso && this.Gi.denso.aptos && this.Gi.denso.aptos[pos];
    if (!S) return;
    const clave = L === 'p' ? 'p' : 'a' + pos; if (Z.clave === clave) return;
    this.liberarDenso(L);
    Z.clave = clave; Z.n = S.n; Z.base = L === 'p' ? GIRO + 'd/piso-' : `${GIRO}d/apto-${pos}-`;
  }
  liberarDenso(L) {
    const Z = this.dz[L]; if (!Z) return;
    Z.obj.forEach(u => URL.revokeObjectURL(u)); Z.obj.clear(); Z.dec.clear(); Z.pend.clear(); Z.cola = []; Z.clave = ''; Z.centro = null;
  }
  asegurarDenso(L, i, dir) {
    const Z = this.dz[L]; if (!Z.clave) return;
    const n = Z.n; dir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
    if (Z.centro === i && Z.dir === dir) return;
    Z.centro = i; Z.dir = dir;
    // descarga: adelante en el sentido del giro primero, un poco hacia atrás, luego el resto
    const peso = k => { const d = modn((k - i) * (dir || 1), n); const atras = n - d; return dir ? Math.min(d, atras * 2.5) : Math.min(d, atras); };
    Z.cola = [...Array(n).keys()].filter(k => !Z.obj.has(k) && !Z.pend.has(k)).sort((a, b) => peso(a) - peso(b));
    this.bombearDenso(L);
    // ventana decodificada ±12 (sesgada hacia adelante); límite estricto: se suelta lo que sale
    const desde = dir > 0 ? -5 : dir < 0 ? -12 : -8, hasta = dir > 0 ? 12 : dir < 0 ? 5 : 8;
    for (let d = desde; d <= hasta; d++) this.decodificar(L, modn(i + d, n));
    for (const k of [...Z.dec.keys()]) if (distC(k, i, n) > 15) Z.dec.delete(k);
  }
  enVentana(Z, k) { return Z.centro !== null && distC(k, Z.centro, Z.n) <= 12; }
  decodificar(L, k) {
    const Z = this.dz[L]; if (Z.dec.has(k) || !Z.obj.has(k)) return;
    const e = { im: new Image(), ok: false }; e.im.src = Z.obj.get(k); Z.dec.set(k, e);
    e.im.decode().then(() => { e.ok = true; this.pedir(); }).catch(() => { Z.dec.delete(k); });
  }
  bombearDenso(L) {
    const Z = this.dz[L];
    while (Z.act < 4 && Z.cola.length) {
      const k = Z.cola.shift(); if (Z.obj.has(k) || Z.pend.has(k)) continue;
      const clave = Z.clave; Z.pend.add(k); Z.act++;
      fetch(Z.base + ddd(k) + '.webp').then(r => r.ok ? r.blob() : null).then(b => {
        if (!b || Z.clave !== clave) return;
        Z.obj.set(k, URL.createObjectURL(b));
        if (this.enVentana(Z, k)) this.decodificar(L, k);
      }).catch(() => {}).finally(() => { if (Z.clave === clave) { Z.pend.delete(k); Z.act--; this.bombearDenso(L); } });
    }
  }
  /* ¿el cuadro k del conjunto está listo para mostrarse? */
  urlCuadro(L, S, k) {
    if (S.denso) { const e = this.dz[L].dec.get(k); return e && e.ok ? this.dz[L].obj.get(k) : null; }
    const u = L === 'p' ? this.miniPiso(this.variante || 'on', k) : this.miniApto(this.aptoPos, k);
    if (this.hechas.has(u)) return u;
    this.encolar([u], true); return null;
  }

  /* ---------------- texturas y WebGL ---------------- */
  /* juego completo (con luces, sin luces, máscara) → entrada con texturas y máscara para elegir */
  crearEntrada(on, off, ids) {
    const c = document.createElement('canvas'); c.width = ids.naturalWidth; c.height = ids.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(ids, 0, 0);
    const e = { on, mask: { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }, texIds: [ids.naturalWidth, ids.naturalHeight], tex: null };
    if (this.gl === undefined) this.iniciarGL();
    if (this.gl && off) e.tex = this.subirTexturas(on, off, ids); else if (!off) this.sinGL();
    return e;
  }
  liberar(e) { if (e && e.tex && this.gl) e.tex.forEach(t => this.gl.deleteTexture(t)); if (e) { e.tex = null; e.mask = null; } }
  usarEntrada(e) {
    if (!e.mask) Object.assign(e, this.crearEntrada(e.on, e.off, e.ids));   // máscara + texturas: solo al posarse
    this.ent = e; this.mask = e.mask; this.img.src = e.on.src;
  }
  async prepararSet() {
    const clave = innerWidth < innerHeight ? 'piso_v' : 'piso';
    if (this.set === clave) return;
    if (this.cargando) return this.cargando;
    this.cargando = (async () => {
      const [on, off, ids] = await Promise.all([cargarImg(archivo(clave + '-on')), this.gl === null ? null : cargarImg(archivo(clave + '-off')).catch(() => null), cargarImg(archivo(clave + '-ids'))]);
      const viejo = this.ent; this.usarEntrada(this.crearEntrada(on, off, ids)); this.liberar(viejo);
      this.set = clave; this.G = this.M[clave];
    })();
    try { await this.cargando; } finally { this.cargando = null; }
  }
  /* juego nítido de un cuadro clave, con caché pequeña (≈4) y liberación de texturas */
  async entradaPiso(k) {
    if (this.cache.has(k)) { const e = this.cache.get(k); this.cache.delete(k); this.cache.set(k, e); return e; }
    const s = GRANDE ? '' : '-m';
    const [on, off, ids] = await Promise.all([cargarImg(`${GIRO}piso-on-${dd(k)}${s}.webp`), this.gl === null ? null : cargarImg(`${GIRO}piso-off-${dd(k)}${s}.webp`).catch(() => null), cargarImg(`${GIRO}piso-ids-${dd(k)}${s}.png`)]);
    if (this.cache.has(k)) return this.cache.get(k);
    const e = { on, off, ids, mask: null, tex: null, texIds: [ids.naturalWidth, ids.naturalHeight] };
    this.cache.set(k, e);
    for (const [k2, e2] of [...this.cache]) { if (this.cache.size <= 4) break; if (e2 === this.ent || k2 === k) continue; this.cache.delete(k2); this.liberar(e2); }
    return e;
  }
  frameG(k) { return { W: this.GP.W, H: this.GP.H, unidades: this.GP.cuadros[k].unidades }; }
  iniciarGL() {
    const gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) { this.sinGL(); return; }
    const sh = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(p, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.loc = { U: gl.getUniformLocation(p, 'uU'), px: gl.getUniformLocation(p, 'uPx'), tx: gl.getUniformLocation(p, 'uTx'), A: gl.getUniformLocation(p, 'uA') };
      ['uOn', 'uOff', 'uIds'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i));
      this.gl = gl;
      this.cv.addEventListener('webglcontextlost', ev => { ev.preventDefault(); this.sinGL(); });
    } catch (e) { console.warn('[maqueta] WebGL no disponible:', e.message); this.sinGL(); }
  }
  subirTexturas(on, off, ids) {
    const gl = this.gl;
    return [[on, false], [off, false], [ids, true]].map(([im, esIds], i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !esIds);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, esIds ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (esIds) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
      else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
      return t;
    });
  }
  sinGL() { this.gl = null; this.el.classList.add('sin-gl'); }

  /* ---------------- bucle: luces + giro (un solo ticker, independiente de la tasa de cuadros) ---------------- */
  objetivos(now) {
    const h = this.hov && this.capa === 'piso' ? +this.hov.slice(-2) : 0;
    const t = this.t0 ? (now - this.t0) / 1000 : 99, paso = this.paso || .095;
    if (t > .2 + paso * 11 + .5) this.t0 = 0;
    const T = new Float32Array(24);
    for (let k = 0; k < 12; k++) {
      let w = h ? (k === h ? 1 : k === 0 ? .55 : .4) : 1;
      if (k === 0 ? t < .2 + paso * 4 : t < .12 + paso * (k - 1)) w = 0;   // encendido escalonado al abrir
      T[k * 2] = w; T[k * 2 + 1] = k && k === h ? 1 : 0;
    }
    return T;
  }
  pedir() { if (!this.raf && this.visible) { this.raf = () => this.cuadro(performance.now()); gsap.ticker.add(this.raf); } }
  parar() { if (this.raf) { gsap.ticker.remove(this.raf); this.raf = 0; } }
  cuadro(now) {
    if (!this.visible) { this.parar(); return; }
    const dt = this.tPrev ? Math.min(.1, (now - this.tPrev) / 1000) : 0; this.tPrev = now;
    let mov = dt === 0;
    // giro
    if (this.pasoGiro('p', dt)) mov = true;
    if (this.pasoGiro('a', dt)) mov = true;
    // luces
    if (this.gl) {
      const T = this.objetivos(now), U = this.U, a = 1 - Math.exp(-dt / .12);
      if (this.t0) mov = true;
      for (let k = 0; k < 12; k++) for (let j = 0; j < 2; j++) {
        const i = k * 4 + j, d = T[k * 2 + j] - U[i];
        if (Math.abs(d) > .002) { U[i] += d * a; mov = true; } else U[i] = T[k * 2 + j];
      }
      // el lienzo nítido se apaga en cuanto hay giro (debajo quedan los cuadros) y vuelve al posarse
      const fa = this.el.classList.contains('mov-p') ? 0 : 1, da = fa - this.alfa;
      if (Math.abs(da) > .004) { this.alfa += da * (1 - Math.exp(-dt / (fa < this.alfa ? .04 : .06))); mov = true; } else this.alfa = fa;
      if (this.alfa > 0 || this.alfaPint !== 0) this.dibujar();      // lienzo transparente (girando): no se redibuja
    }
    if (!mov) { this.parar(); this.tPrev = 0; }
  }
  dibujar() {
    const gl = this.gl, e = this.ent; if (!gl || !e || !e.tex || gl.isContextLost()) return;
    e.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(this.loc.U, this.U); gl.uniform1f(this.loc.A, this.alfa);
    gl.uniform2f(this.loc.px, 1 / this.cv.width, 1 / this.cv.height);
    gl.uniform2f(this.loc.tx, 1 / e.texIds[0], 1 / e.texIds[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.alfaPint = this.alfa;
  }
  revelar(paso = .095) {
    if (reducido) return;
    for (let k = 0; k < 12; k++) this.U[k * 4] = 0;
    this.paso = paso; this.t0 = performance.now(); this.tPrev = 0; this.pedir();
  }
  estados() {
    for (let k = 1; k < 12; k++) {
      const u = this.unidad(POS[k - 1]); const e = u ? u.estado : 'disponible';
      this.U[k * 4 + 2] = e === 'vendido' ? 1 : 0; this.U[k * 4 + 3] = e === 'reservado' ? 1 : 0;
    }
  }

  /* ---------------- giro: física ---------------- */
  activa(L) { return L === 'p' ? this.giro && this.capa === 'piso' || this.V.p.est !== 'quieto' : this.capa === 'apto' && !!(this.GA || this.DA); }
  puedeGirar(L) { return this.modo === 'maqueta' && (L === 'a' ? this.capa === 'apto' && !!(this.GA || this.DA) : this.capa === 'piso' && this.giro); }
  /* empieza un movimiento: aparece la capa de cuadros, el lienzo nítido se funde, sin hover */
  empezarMov(L, llegada = false) {
    const V = this.V[L];
    if (L === 'p' && !llegada) { this.variante = 'on'; this.el.classList.remove('llegada'); this.trasReposo = this.trasReposo && (() => this.revelar()); }
    V.obs = this.obstaculo(this.areaModelo());
    if (L === 'p') {
      this.tokP++; this.el.classList.add('mov-p');
      if (this.hovP) { const h = this.hovP; this.hovP = null; this.resaltar(h, false); }
      if (this.hov) this.resaltar(this.hov, false);
    } else { this.tokA++; this.el.classList.add('mov-a'); }
    this.pedir();
  }
  /* planeo hasta el reposo: curva de Hermite que parte con la velocidad del gesto y llega con velocidad 0
     exactamente a un ángulo de reposo (elegido cerca de donde la fricción lo dejaría): sin cola ni salto */
  soltar(L, v0, { dir = null, T = null, m0 = null } = {}) {
    const V = this.V[L], S = this.reposoSet(L); if (!S) return;
    v0 = reducido ? 0 : lim(v0, -VMAX, VMAX);
    const d = dir !== null ? dir : Math.abs(v0) > 8 ? Math.sign(v0) : 0;
    const dest = this.destino(S, V.ang, V.ang + v0 * TAU, d), Dd = dest - V.ang;
    if (Math.abs(Dd) < 1e-4) { V.ang = dest; V.vel = 0; this.reposar(L); return; }
    let TT = T;
    if (TT === null) TT = Math.abs(v0) > 8 ? lim(3 * Math.abs(Dd) / Math.abs(v0), .35, 1.8) : reducido ? .2 : lim(.32 + Math.abs(Dd) / 45, .32, .8);
    const mm = m0 !== null ? m0 : lim(v0 * TT / Dd, 0, 3);
    V.gl = { a0: V.ang, D: Dd, T: TT, m0: mm, t: 0 }; V.est = 'glide';
    if (L === 'p') this.entradaPiso(this.indice(S, dest)).catch(() => {});   // el juego nítido del destino, desde ya
    this.pedir();
  }
  avanzar(V, dt) {
    const g = V.gl; g.t += dt; const u = Math.min(1, g.t / g.T), u2 = u * u, u3 = u2 * u;
    V.ang = g.a0 + g.D * ((u3 - 2 * u2 + u) * g.m0 + (-2 * u3 + 3 * u2));
    V.vel = g.D * ((3 * u2 - 4 * u + 1) * g.m0 + (-6 * u2 + 6 * u)) / g.T;
    return u >= 1;
  }
  pasoGiro(L, dt) {
    if (!this.activa(L)) return false;
    const V = this.V[L]; let mov = false;
    if (V.est === 'glide') { mov = true; if (this.avanzar(V, dt)) { V.ang = V.gl.a0 + V.gl.D; V.gl = null; V.vel = 0; this.reposar(L); } }
    else if (V.est === 'deriva') { V.vel += (DERIVA - V.vel) * (1 - Math.exp(-dt / 1.2)); V.ang += V.vel * dt; mov = true; }
    else if (V.est === 'arrastre') mov = true;
    // las etiquetas se van solo cuando el giro ya es real (no parpadean en un toque corto)
    if (V.est !== 'quieto' && Math.abs(V.ang - V.reposo) > UMBRAL_ETIQ) this.el.classList.add(L === 'p' ? 'gira-p' : 'gira-a');
    if (this.pintarGiro(L, dt)) mov = true;
    if (PRUEBA && this.registro && L === this.registro.L) this.registro.d.push([+performance.now().toFixed(1), +V.ang.toFixed(3), V.est]);
    return mov;
  }
  /* se posó: piso → cuadro clave nítido (mismo encuadre) y etiquetas de vuelta enseguida; apartamento → su cuadro */
  reposar(L) {
    const V = this.V[L]; V.est = 'quieto'; V.vel = 0; V.reposo = V.ang;
    if (L === 'p') {
      const S = this.claveP(), k = this.indice(S, V.ang); this.kp = k;
      this.G = this.frameG(k); this.pintarPins(); this.marcarClases();
      if (V.r) { this.rPiso = V.r; this.ponerCaja(this.maq, V.r); }
      this.separarPins();
      this.el.classList.remove('gira-p');
      const tok = ++this.tokP;
      this.entradaPiso(k).then(e => {
        if (tok !== this.tokP) return;
        this.usarEntrada(e); this.ajustarLienzo(); this.dibujar();
        this.el.classList.remove('mov-p', 'llegada'); this.variante = 'on';
        this.pedir();
        if (this.trasReposo) { const f = this.trasReposo; this.trasReposo = null; f(); }
      }).catch(() => {});
    } else this.reposarApto();
  }
  reposarApto() {
    const V = this.V.a, S = this.verSet('a'), pos = this.aptoPos; if (!S) return;
    const k = this.indice(S, V.ang); this.ka = k;
    const cs = this.am.querySelector('.vm__cs'), grupos = this.grupos(pos);
    if (cs) { cs.innerHTML = (S.cuadros[k].cuartos || []).map(q => this.htmlPunto(grupos, q.grupo, q.alto || q.p)).join(''); this.enlazarCuartos(cs); }
    this.el.classList.remove('gira-a');
    // imagen nítida: el cuadro 0 del denso trae una versión nítida; sin denso, cada cuadro clave tiene la suya
    const url = S.denso ? (k === 0 && this.DA.nitido ? GIRO + this.DA.nitido : null) : this.nitidoApto(pos, k);
    if (!url) return;                                    // reposo en un cuadro denso: se queda la imagen de giro
    const tok = ++this.tokA;
    this.cargar(url).then(() => {
      if (tok !== this.tokA || pos !== this.aptoPos) return;
      const nit = this.am.querySelector('.vm__nit'); if (!nit) return;
      nit.src = url; this.el.classList.remove('mov-a');
    }).catch(() => {});
  }
  /* rueda / trackpad horizontal: misma inercia */
  rueda(ev, L) {
    if (!this.puedeGirar(L)) return;
    const dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.shiftKey ? ev.deltaY : 0;
    if (!dx) return;
    ev.preventDefault();
    const V = this.V[L], now = performance.now(), px = ev.deltaMode === 1 ? dx * 16 : ev.deltaMode === 2 ? dx * 400 : dx;
    if (!this.rd || this.rd.L !== L) { this.rd = { L, h: [] }; V.est = 'arrastre'; V.gl = null; this.empezarMov(L); this.sinPista(); }
    V.ang += px * 360 / (1.3 * this.areaLibre().w);
    const r = this.rd; r.h.push([now, V.ang]); while (r.h.length > 2 && now - r.h[0][0] > 120) r.h.shift();
    clearTimeout(r.tm);
    r.tm = setTimeout(() => {
      if (this.rd !== r) return; this.rd = null;
      const [t0, a0] = r.h[0], [t1, a1] = r.h[r.h.length - 1];
      const v = t1 > t0 ? (a1 - a0) / ((t1 - t0) / 1000) : 0;
      this.soltar(L, v * .6, { dir: Math.sign(a1 - a0) || null });
    }, 140);
    this.pedir();
  }
  /* botones: recorren los cuadros densos con el mismo planeo; ↻ = una vuelta lenta */
  girarPaso(d) {
    const L = this.capa === 'apto' ? 'a' : 'p'; if (!this.puedeGirar(L)) return;
    const V = this.V[L], S = this.reposoSet(L); if (!S) return;
    const base = V.est === 'glide' ? V.gl.a0 + V.gl.D : V.ang, v0 = V.est === 'glide' ? V.vel : 0;
    if (V.est === 'quieto' || V.est === 'deriva') this.empezarMov(L); else this.el.classList.add(L === 'p' ? 'mov-p' : 'mov-a');
    V.est = 'glide';
    if (d === 0) {
      const dest = this.reposoCerca(S, base, 0) + 360;
      V.gl = { a0: V.ang, D: dest - V.ang, T: reducido ? .4 : 5.5, m0: lim(v0 * 5.5 / (dest - V.ang), 0, 3), t: 0 };
      this.pedir(); return;
    }
    const dest = this.reposoCerca(S, base + d * Math.max(S.paso, 22.5) * .999, d), Dd = dest - V.ang, T = reducido ? .2 : .6;
    if (Math.abs(Dd) < 1e-4) { V.ang = dest; this.reposar(L); return; }
    V.gl = { a0: V.ang, D: Dd, T, m0: lim(v0 * T / Dd, 0, 3), t: 0 };
    if (L === 'p') this.entradaPiso(this.indice(S, dest)).catch(() => {});
    this.pedir();
  }
  /* deriva lenta tras ~8 s sin tocar nada (solo con cuadros densos y sin movimiento reducido) */
  vigilarDeriva() {
    const V = this.V.p;
    if (!this.DP || reducido || !this.visible || this.capa !== 'piso' || this.modo !== 'maqueta' || V.est !== 'quieto' || this.hov || this.arr || document.hidden) return;
    // solo con puntero fino (nunca en táctil), ni con el cursor sobre el panel ni con un pin o punto enfocado
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || document.querySelector('#panel:hover')) return;
    const f = document.activeElement; if (f && f.closest && f.closest('.vm__pin, .vm__c, .vm__pp')) return;
    if (document.querySelector('#dentro.on') || performance.now() - this.tInput < 8000) return;
    V.est = 'deriva'; V.vel = 0; this.empezarMov('p');
  }
  alInteractuar() {
    this.tInput = performance.now();
    const V = this.V.p;
    if (V.est === 'deriva') this.soltar('p', V.vel, { dir: 1 });
  }

  /* ---------------- giro: dibujo ---------------- */
  /* dibuja el ángulo actual: dos cuadros vecinos con un fundido corto en el centro del paso; si un cuadro
     no está listo se sostiene el último mostrado. El encuadre sigue la caja del modelo con un filtro lento
     (y, en movimiento, la escala mínima de los ángulos que vienen), así nunca "respira" ni se sale */
  pintarGiro(L, dt) {
    const V = this.V[L], S = this.verSet(L), gf = L === 'p' ? this.gfP : this.gfA;
    if (!S || !gf) return false;
    const q = (V.ang - S.az0) / S.paso, i0 = Math.floor(q), t = q - i0, i = modn(i0, S.n), j = modn(i0 + 1, S.n);
    if (S.denso) this.asegurarDenso(L, i, V.vel || (V.gl ? V.gl.D : 0));
    const s = S.denso ? suave(t, .3, .7) : suave(t, .2, .8);
    this.fundir(L, gf, S, i, j, s);
    // encuadre
    const a = this.areaModelo(), o = V.obs !== undefined ? V.obs : (V.obs = this.obstaculo(a)), kf = L === 'p' ? 1 : .94;
    const obj = this.encuadrarCaja(cajaEn(S.cuadros, q), S.W, S.H, a, kf, o);
    let tw = obj.r.w;
    const ven = Math.min(45, Math.abs(V.vel) * .25);
    if (ven > 1) for (const f of [-1, -.5, .5, 1]) tw = Math.min(tw, this.encuadrarCaja(cajaEn(S.cuadros, q + f * ven / S.paso), S.W, S.H, a, kf, o).r.w);
    const tcx = obj.r.x + obj.r.w / 2, tcy = obj.r.y + obj.r.h / 2;
    let vis = V.vis, cambia = false;
    if (!vis || !dt) vis = V.vis = { w: tw, cx: tcx, cy: tcy };
    else {
      const k = 1 - Math.exp(-dt / .3);
      vis.w = Math.min(Math.exp(Math.log(vis.w) + (Math.log(tw) - Math.log(vis.w)) * k), obj.r.w);
      vis.cx += (tcx - vis.cx) * k; vis.cy += (tcy - vis.cy) * k;
      cambia = Math.abs(tw - vis.w) > .25 || Math.abs(tcx - vis.cx) > .25 || Math.abs(tcy - vis.cy) > .25;
    }
    const h = vis.w * S.H / S.W, r = V.r = { x: vis.cx - vis.w / 2, y: vis.cy - h / 2, w: vis.w, h };
    if (L === 'p') {
      this.ponerCaja(gf, r); this.halo(this.capaPiso, obj.f);
      // en reposo el lienzo nítido y los pins siguen al encuadre (mismo encuadre que los cuadros)
      if (V.est === 'quieto' && (cambia || V.conv)) { this.ponerCaja(this.maq, r); this.rPiso = r; if (!cambia) { this.ajustarLienzo(); this.separarPins(); } }
      V.conv = cambia;
      if (this.capa === 'piso') this.ponerCtl(a);
    } else {
      this.ponerCaja(this.am, r); this.rApto = obj.f;
      this.capaApto.style.transformOrigin = `${obj.f.x + obj.f.w / 2}px ${obj.f.y + obj.f.h / 2}px`;
      this.halo(this.capaApto, obj.f); this.ponerCtl(a);
    }
    return cambia;
  }
  fundir(L, gf, S, i, j, s) {
    const [a, b] = gf.querySelectorAll('img');
    let ua = this.urlCuadro(L, S, i), ub = this.urlCuadro(L, S, j);
    if (!ua) {                                    // sostener: el último mostrado o el vecino listo más cercano
      if (gf._S === S.denso && gf._k !== undefined && distC(gf._k, i, S.n) <= 2 && this.urlCuadro(L, S, gf._k)) ua = this.urlCuadro(L, S, gf._k);
      else for (let d = 1; d <= 8 && !ua; d++) ua = this.urlCuadro(L, S, modn(i - d, S.n)) || this.urlCuadro(L, S, modn(i + d, S.n));
      ub = null;
    } else { gf._k = i; gf._S = S.denso; }
    if (ua && a.getAttribute('src') !== ua) a.src = ua;
    if (ub && s > .002) { if (b.getAttribute('src') !== ub) b.src = ub; b.style.opacity = s.toFixed(3); }
    else b.style.opacity = 0;
  }
  esperarCuadro(L, S, k, ms) {
    return new Promise(res => { const t0 = performance.now(); const f = () => { if (this.urlCuadro(L, S, k) || performance.now() - t0 > ms) res(); else setTimeout(f, 50); }; f(); });
  }

  /* ---------------- giro: preparación y llegada ---------------- */
  /* cuadro inicial: el de la vista de siempre; en celular vertical, el más alto y angosto */
  cuadroInicial() {
    if (innerWidth >= innerHeight) return 0;
    let mejor = 0, r = -1;
    this.GP.cuadros.forEach((c, k) => { const [x0, y0, x1, y1] = c.caja, v = ((y1 - y0) * this.GP.H) / ((x1 - x0) * this.GP.W); if (v > r) { r = v; mejor = k; } });
    return mejor;
  }
  async prepararGiro() {
    if (this.G && this.kp !== undefined) return;
    const S = this.claveP(), k0 = this.kp = this.cuadroInicial(), V = this.V.p;
    V.ang = V.reposo = S.az0 + k0 * S.paso; V.est = 'quieto'; V.vis = null;
    // al abrir: el cuadro clave nítido + lo justo para la llegada
    let llegada;
    if (this.DP) {
      this.prepararDenso('p');
      const SD = this.verSet('p'), i = this.indice(SD, V.ang);
      this.asegurarDenso('p', modn(i - 10, SD.n), 1);
      llegada = this.esperarCuadro('p', SD, modn(i - Math.round(40 / SD.paso), SD.n), 1500);
    } else llegada = Promise.race([Promise.all([0, 1, 2, 3].map(d => this.cargar(this.miniPiso('off', modn(k0 - d, this.nG))).catch(() => {}))), esperar(1500)]);
    const [e] = await Promise.all([this.entradaPiso(k0), llegada]);
    this.usarEntrada(e); this.G = this.frameG(k0);
    if (!this.DP) this.encolar([...Array(this.nG).keys()].sort((a, b) => distC(a, k0, this.nG) - distC(b, k0, this.nG)).map(k => this.miniPiso('on', k)));
  }
  /* llegada al abrir el piso: un giro corto que se posa (de noche) y luego se encienden los apartamentos */
  entrada() {
    const V = this.V.p;
    if (this.giro && !reducido && this.modo === 'maqueta' && this.capa === 'piso') {
      for (let k = 0; k < 12; k++) this.U[k * 4] = 0;
      this.alfa = 0; this.variante = this.DP ? 'on' : 'off';
      const dest = V.reposo, S = this.verSet('p');
      V.ang = dest - (this.DP ? 40 : Math.min(40, S.paso * 3)); V.vis = null;
      this.el.classList.add('llegada');
      this.empezarMov('p', true);
      V.gl = { a0: V.ang, D: dest - V.ang, T: .9, m0: 2.2, t: 0 }; V.est = 'glide';
      this.trasReposo = () => this.revelar();
      this.pedir();
    } else this.revelar();
  }
  sinPista() { if (this.el.classList.contains('sin-pista')) return; this.el.classList.add('sin-pista'); try { sessionStorage.setItem('cs-giro', '1'); } catch {} }
  actualizarCtl() {
    const L = this.capa === 'apto' ? 'a' : 'p';
    this.el.classList.toggle('con-ctl', this.puedeGirar(L));
    this.el.classList.toggle('vm--giro-p', this.giro); this.el.classList.toggle('vm--giro-a', !!(this.GA || this.DA));
  }

  /* ---------------- API (la misma de VistaPiso) ---------------- */
  async mostrar(t, n) {
    await this.listo;
    // al volver a abrir el piso se relee giro.json (los cuadros densos llegan por partes)
    if (!this.visible && this.abierto) { const g = await this.leerGiro(); if (this.aplicarGiro(g)) this.GA = this.DA = null; }
    this.abierto = true;
    this.t = t; this.n = n;
    if (this.giro) await this.prepararGiro().catch(err => { console.warn('[maqueta] sin giro:', err.message); this.GP = null; this.G = null; });
    if (!this.giro) await this.prepararSet();
    this.raiz.querySelector('.vp__tit').innerHTML = `<small>Torre ${t}</small><b>Piso <i>${n}</i></b>`;
    this.estados(); this.pintarPins(); this.pintarPlano();
    this.hov = null; this.hovP = null; this.el.classList.remove('con-hov');
    this.marcar(null, true);
    this.actualizarCtl();
    this.ajustar();
    if (this.visible) this.revelar(.05); else this.pendEntrada = true;
    this.dibujar(); this.pedir();
  }
  resaltar(id, on) {
    if (on && this.el.classList.contains('mov-p')) return;        // sin hover mientras gira
    if (on) this.hov = id; else if (this.hov === id) this.hov = null;
    this.el.classList.toggle('con-hov', !!this.hov && this.capa === 'piso');
    this.el.querySelectorAll('.vm__piso [data-id]').forEach(e => e.classList.toggle('hover', e.dataset.id === this.hov));
    if (this.hov) this.precargarApto(this.hov.slice(-2));
    this.onHover && this.onHover(this.hov);
    this.pedir();
  }
  marcar(id, inmediato = false) {
    const prev = this.sel; this.sel = id || null;
    this.el.querySelectorAll('.vm__piso [data-id]').forEach(e => e.classList.toggle('sel', e.dataset.id === this.sel));
    const P = this.capaPiso, A = this.capaApto;
    if (this.sel) {
      const pos = this.sel.slice(-2), VP = this.V.p;
      // el piso deja de girar en su ángulo de destino (y, si venía llegando, se enciende igual)
      if (VP.est !== 'quieto') { VP.ang = VP.gl ? VP.gl.a0 + VP.gl.D : this.reposoCerca(this.claveP(), VP.ang, 0); VP.gl = null; this.reposar('p'); }
      if (this.aptoPos !== pos || prev !== this.sel) this.pintarApto(pos);
      const antes = this.capa; this.capa = 'apto';
      this.hov = null; this.el.classList.remove('con-hov'); this.el.classList.add('en-apto');
      this.el.querySelectorAll('.vm__piso .hover').forEach(e => e.classList.remove('hover'));
      // continuidad: el apartamento aparece con el ángulo que tenía el piso y gira hasta su vista principal
      let giroLlegada = null;
      const S = this.verSet('a'), V = this.V.a;
      if (S) {
        if (this.DA) this.prepararDenso('a', pos);
        const azP = this.giro ? VP.ang : S.az0;
        const ini = S.az0 + Math.round(modn(azP - S.az0, 360) / S.paso) * S.paso;
        let dest = Math.abs(ini - S.az0) <= Math.abs(S.az0 + 360 - ini) ? S.az0 : S.az0 + 360;   // sentido más corto
        // con cuadros densos: como mucho 90° hacia la vista principal y se posa donde termina (cualquier cuadro denso)
        if (this.DA && Math.abs(dest - ini) > 90) dest = ini + Math.sign(dest - ini) * Math.floor(90 / S.paso + 1e-6) * S.paso;
        V.ang = V.reposo = ini; V.est = 'quieto'; V.gl = null; V.vis = null; V.vel = 0; V.obs = undefined;
        this.el.classList.add('mov-a', 'gira-a');
        if (inmediato || reducido || ini === dest) { V.ang = dest; this.reposar('a'); }
        else giroLlegada = () => { this.empezarMov('a'); V.gl = { a0: V.ang, D: dest - V.ang, T: this.DA ? 1.1 : 1.05, m0: 0, t: 0 }; V.est = 'glide'; this.pedir(); };
        if (!this.DA) this.encolar([...Array(S.n).keys()].sort((a, b) => distC(a, 0, S.n) - distC(b, 0, S.n)).map(k => this.miniApto(pos, k)));
      }
      this.actualizarCtl();
      this.ajustarApto();
      gsap.killTweensOf([P, A]);
      if (inmediato || reducido) { gsap.set(P, { autoAlpha: 0 }); gsap.set(A, { autoAlpha: 1, scale: 1 }); return; }
      const listo = this.imgLista();
      if (antes === 'apto' && prev !== this.sel) {
        gsap.set(A, { autoAlpha: 0, scale: .95 });
        listo.then(() => { if (this.sel !== id) return; gsap.to(A, { autoAlpha: 1, scale: 1, duration: .55, ease: 'power3.out' }); giroLlegada && giroLlegada(); });
        return;
      }
      if (antes === 'apto') { gsap.to(A, { autoAlpha: 1, scale: 1, duration: .3 }); giroLlegada && giroLlegada(); return; }
      const [cx, cy] = this.centroPiso(this.sel), a = this.areaLibre();
      P.style.transformOrigin = `${cx}px ${cy}px`;
      gsap.to(P, { scale: 1.75, x: (a.x + a.w / 2 - cx) * .45, y: (a.y + a.h / 2 - cy) * .45, autoAlpha: 0, duration: .45, ease: 'power2.in' });
      gsap.set(A, { autoAlpha: 0, scale: .86 });
      const t0 = performance.now();
      listo.then(() => {
        if (this.sel !== id) return;
        const dl = Math.max(0, .2 - (performance.now() - t0) / 1000);
        gsap.to(A, { autoAlpha: 1, scale: 1, duration: .6, ease: 'power3.out', delay: dl });
        giroLlegada && gsap.delayedCall(dl + .05, () => this.sel === id && giroLlegada());
      });
    } else {
      if (this.capa !== 'apto' && !inmediato) return;
      this.capa = 'piso'; this.el.classList.remove('en-apto');
      const V = this.V.a; V.est = 'quieto'; V.gl = null; this.tokA++; this.el.classList.remove('gira-a', 'mov-a');
      this.actualizarCtl();
      gsap.killTweensOf([P, A]);
      if (inmediato || reducido) { gsap.set(A, { autoAlpha: 0 }); gsap.set(P, { autoAlpha: 1, scale: 1, x: 0, y: 0 }); this.pedir(); return; }
      gsap.to(A, { autoAlpha: 0, scale: .9, duration: .35, ease: 'power2.in' });
      gsap.to(P, { autoAlpha: 1, scale: 1, x: 0, y: 0, duration: .65, ease: 'power3.out', delay: .12 });
      this.pedir();
    }
  }
  imgLista() {
    const S = this.verSet('a');
    if (S && this.modo !== 'plano') { this.pedir(); return this.esperarCuadro('a', S, this.indice(S, this.V.a.ang), 1800); }
    const im = (this.modo === 'plano' && this.hayPlano ? this.ap : this.am).querySelector('img');
    return im ? Promise.race([im.decode().catch(() => {}), esperar(1800)]) : Promise.resolve();
  }
  /* al pasar sobre un apartamento: lo justo para su llegada */
  precargarApto(pos) {
    if (!this.pre) this.pre = new Set(); if (this.pre.has(pos)) return; this.pre.add(pos);
    const gi = this.Gi, DA = gi && gi.denso && gi.denso.aptos && gi.denso.aptos[pos], GA = gi && gi.aptos && gi.aptos[pos];
    if (DA && DA.nitido) this.encolar([GIRO + DA.nitido]);
    else if (GA && this.giro) this.encolar([this.nitidoApto(pos, 0), ...[0, 1, 2, 3].map(k => this.miniApto(pos, k))]);
    else { const i = new Image(); i.src = archivo('apto-' + pos); }
  }
  cambiarModo(m, inmediato = false) {
    if (m === 'plano' && !this.hayPlano) m = 'maqueta';
    this.modo = m;
    this.raiz.querySelectorAll('[data-modo]').forEach(b => {
      b.classList.toggle('on', b.dataset.modo === m);
      if (b.dataset.modo === 'plano') b.hidden = !this.hayPlano;
    });
    this.el.classList.toggle('vm--plano', m === 'plano');
    const pl = m === 'plano', d = inmediato || reducido ? 0 : .45;
    const ir = (el, on) => gsap.to(el, { autoAlpha: on ? 1 : 0, duration: d, ease: 'power2.inOut', overwrite: 'auto' });
    ir(this.maq, !pl); ir(this.plano, pl); ir(this.am, !pl); ir(this.ap, pl);
    if (pl && this.capa === 'piso') this.resaltar(this.hov, false);
    this.actualizarCtl();
    this.pedir();
  }
  /* centro en pantalla de lo que representa al apartamento en la capa actual */
  centroEnPantalla(id) {
    if (this.capa === 'apto' && this.sel === id && this.rApto) { const r = this.rApto; return [r.x + r.w / 2, r.y + r.h / 2]; }
    return this.centroPiso(id);
  }
  centroPiso(id) {
    const pos = id.slice(-2);
    if (this.modo === 'plano' && this.hayPlano && this.P.unidades[pos] && this.rPlano) return this.aPantallaPlano(this.P.unidades[pos].punto);
    const g = this.G && this.G.unidades[pos], r = this.rPiso; if (!g || !r) return [innerWidth / 2, innerHeight / 2];
    const [x0, y0, x1, y1] = g.caja;
    return [r.x + (x0 + x1) / 2 * r.w, r.y + (y0 + y1) / 2 * r.h];
  }
  aPantallaPlano([u, v]) {
    const r = this.rPlano, cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = (u - .5) * r.w, dy = (v - .5) * r.h;
    return r.rot ? [cx - dy, cy + dx] : [cx + dx, cy + dy];
  }
  /* nombres de los espacios del apartamento, en orden */
  grupos(pos) {
    const A = this.M && this.M.aptos[pos], pu = this.P && this.P.unidades[pos];
    // los de la maqueta primero y luego los que solo marca el plano: la numeración es la misma en ambos modos
    const lista = [...((A && A.cuartos) || []), ...((this.hayPlano && pu && pu.cuartos) || [])].map(c => c.grupo);
    return [...new Set(lista)];
  }
  resaltarCuarto(g, on) {
    this.el.querySelectorAll('.vm__c').forEach(b => b.classList.toggle('hover', on && b.dataset.g === g));
  }

  /* ---------------- pintar ---------------- */
  pintarPins() {
    const G = this.G.unidades;
    this.pins.innerHTML = POS.map(p => {
      const g = G[p], u = this.unidad(p); if (!g || !u) return '';
      const E = ESTADO[u.estado];
      return `<button class="vm__pin ${u.estado}" data-id="${u.id}" style="left:${pct(g.etiqueta[0])};top:${pct(g.etiqueta[1])};--c:${E.col}" aria-label="Apartamento ${u.num}, Tipo ${u.tipo.tipo}, ${E.txt}"><span><i style="background:${E.col}"></i>${u.num}</span><small>Tipo ${u.tipo.tipo} · ${Math.round(area(u))} m²</small></button>`;
    }).join('');
  }
  pintarPlano() {
    if (!this.P) return;
    const P = this.P, W = P.W, H = P.H;
    const im = this.plano.querySelector('img'); const src = archivo('plano'); if (!im.src.endsWith(src)) im.src = src;
    this.psvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let pol = '', pts = '';
    for (const p of POS) {
      const g = P.unidades[p], u = this.unidad(p); if (!g || !u) continue;
      if (g.poli) pol += `<polygon class="${u.estado}" data-id="${u.id}" points="${g.poli.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ')}"/>`;
      if (g.punto) pts += `<button class="vm__pp ${u.estado}" data-id="${u.id}" style="left:${pct(g.punto[0])};top:${pct(g.punto[1])}" aria-label="Apartamento ${u.num}, Tipo ${u.tipo.tipo}, ${ESTADO[u.estado].txt}"><i></i><b>${u.num}</b></button>`;
    }
    this.psvg.innerHTML = pol; this.pps.innerHTML = pts;
  }
  htmlPunto(grupos, g, [x, y], activo = null) {
    const i = grupos.indexOf(g), on = activo && (activo === g || activo.startsWith(g + ' '));
    return `<button class="dv__punto vm__c${on ? ' on' : ''}" data-g="${g}" style="left:${pct(x)};top:${pct(y)}" aria-label="Ir a ${g}"><i>${i + 1}</i><span>${g}</span></button>`;
  }
  /* contenido de la maqueta fija (o del plano recortado) de un apartamento → { asp, html } (también lo usa el 360) */
  lienzoApto(pos, modo, { activo = null } = {}) {
    const grupos = this.grupos(pos);
    const punto = (g, p) => this.htmlPunto(grupos, g, p, activo);
    if (modo === 'plano') {
      const P = this.P, U = P && P.unidades[pos]; if (!U || !U.caja) return null;
      let [x0, y0, x1, y1] = U.caja; const mx = (x1 - x0) * .07, my = (y1 - y0) * .07;
      x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(1, x1 + mx); y1 = Math.min(1, y1 + my);
      const cw = x1 - x0, ch = y1 - y0, vw = cw * P.W, vh = ch * P.H;
      const poli = (U.poli || []).map(([x, y]) => `${((x - x0) * P.W).toFixed(1)},${((y - y0) * P.H).toFixed(1)}`).join(' ');
      return { asp: vw / vh, html: `<div class="vm__rec"><img src="${archivo('plano')}" alt="Plano del apartamento" draggable="false" style="left:${pct(-x0 / cw)};top:${pct(-y0 / ch)};width:${pct(1 / cw)};height:${pct(1 / ch)}" />
        ${poli ? `<svg viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="none"><path class="velo" fill-rule="evenodd" d="M0 0H${vw.toFixed(1)}V${vh.toFixed(1)}H0Z M${poli.replace(/ /g, ' L')}Z"/><polygon class="linea" points="${poli}"/></svg>` : ''}</div>` +
        (U.cuartos || []).map(c => punto(c.grupo, [(c.p[0] - x0) / cw, (c.p[1] - y0) / ch])).join('') };
    }
    const A = this.M && this.M.aptos[pos]; if (!A) return null;
    return { asp: A.W / A.H, html: `<img src="${archivo('apto-' + pos)}" alt="Maqueta del apartamento" draggable="false" />` + A.cuartos.map(c => punto(c.grupo, c.alto || c.p)).join('') };
  }
  pintarApto(pos) {
    if (this.aptoPos !== pos && this.dz.a.clave) this.liberarDenso('a');
    this.aptoPos = pos; this.tokA++;
    const gi = this.giro ? this.Gi : null;
    const GA = gi && gi.aptos && gi.aptos[pos], DA = gi && gi.denso && gi.denso.aptos && gi.denso.aptos[pos];
    this.GA = GA && GA.cuadros && GA.cuadros.length === this.nG ? GA : null;
    this.DA = DA && DA.n > 1 && DA.cuadros && DA.cuadros.length === DA.n ? DA : null;
    if (this.GA || this.DA) {
      this.am.innerHTML = `<div class="vm__gf"><img class="a" alt="" draggable="false" /><img class="b" alt="" draggable="false" /></div><img class="vm__nit" alt="Maqueta del apartamento" draggable="false" /><div class="vm__cs"></div>`;
      this.gfA = this.am.querySelector('.vm__gf'); delete this.am.dataset.asp;
    } else {
      const m = this.lienzoApto(pos, 'maqueta');
      this.am.innerHTML = m ? m.html : ''; this.am.dataset.asp = m ? m.asp : 1; this.gfA = null;
    }
    const p = this.hayPlano ? this.lienzoApto(pos, 'plano') : null;
    this.ap.innerHTML = p ? p.html : ''; this.ap.dataset.asp = p ? p.asp : 1;
    this.enlazarCuartos(this.capaApto);
  }
  enlazarCuartos(cont) {
    cont.querySelectorAll('.vm__c').forEach(b => {
      b.onclick = () => this.onCuarto && this.sel && this.onCuarto(this.sel, b.dataset.g);
      b.onpointerenter = b.onfocus = () => { this.resaltarCuarto(b.dataset.g, true); this.onCuartoHover && this.onCuartoHover(b.dataset.g, true); };
      b.onpointerleave = b.onblur = () => { this.resaltarCuarto(b.dataset.g, false); this.onCuartoHover && this.onCuartoHover(b.dataset.g, false); };
    });
  }

  /* ---------------- encuadre ---------------- */
  /* área libre (a la izquierda del panel en escritorio, arriba del panel en celular) — como VistaPiso */
  areaLibre() {
    const ancho = innerWidth > 900;
    const der = ancho ? (innerWidth > 1180 ? 180 + 410 + 30 : 410 + 40) : 0;
    const arriba = ancho ? 96 : 108, abajo = ancho ? 92 : Math.round(innerHeight * .30) + 90;   // celular: panel de 30vh (ver CSS)
    return { x: 24, y: arriba, w: innerWidth - der - 48, h: Math.max(120, innerHeight - arriba - abajo) };
  }
  /* área para el modelo: deja abajo la franja del control de giro */
  areaModelo() {
    const a = this.areaLibre();
    if (this.el.classList.contains('con-ctl')) a.h -= innerWidth > 900 ? 50 : 40;
    return a;
  }
  /* título y "← Ver fachada" arriba a la izquierda: la imagen se acomoda a su derecha o debajo */
  obstaculo(a) {
    let r = null;
    for (const s of ['.vp__tit', '#vpVolver']) {
      const e = this.raiz.querySelector(s), b = e && e.getBoundingClientRect(); if (!b || !b.width) continue;
      r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }
    if (!r || r.r < a.x || r.l > a.x + a.w || r.b < a.y + 4 || r.t > a.y + a.h) return null;
    return r;
  }
  encajar(asp, a, k = 1, o = this.obstaculo(a)) {
    const cands = o ? [{ x: o.r + 20, y: a.y, w: a.x + a.w - o.r - 20, h: a.h }, { x: a.x, y: o.b + 16, w: a.w, h: a.y + a.h - o.b - 16 }] : [a];
    let mejor = null;
    for (const c of cands) {
      if (c.w < 60 || c.h < 60) continue;
      const w = Math.min(c.w, c.h * asp) * k, h = w / asp;
      if (!mejor || w > mejor.w) mejor = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
    }
    if (!mejor) { const w = Math.min(a.w, a.h * asp) * k, h = w / asp; mejor = { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h }; }
    return mejor;
  }
  /* encuadra la caja del MODELO (no la imagen): r = rectángulo de la imagen, f = del modelo */
  encuadrarCaja([x0, y0, x1, y1], W, H, a, k = 1, o) {
    const mx = (x1 - x0) * .03, my = (y1 - y0) * .03; x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(1, x1 + mx); y1 = Math.min(1, y1 + my);
    const f = this.encajar((x1 - x0) * W / ((y1 - y0) * H), a, k, o);
    const iw = f.w / (x1 - x0), ih = f.h / (y1 - y0);
    return { r: { x: f.x - x0 * iw, y: f.y - y0 * ih, w: iw, h: ih }, f };
  }
  /* escrituras de estilo solo si algo cambió (evita trabajo de composición en cada cuadro) */
  ponerCaja(el, r) { const c = `${r.x.toFixed(1)},${r.y.toFixed(1)},${r.w.toFixed(1)},${r.h.toFixed(1)}`; if (el._caja === c) return; el._caja = c; Object.assign(el.style, { left: r.x.toFixed(1) + 'px', top: r.y.toFixed(1) + 'px', width: r.w.toFixed(1) + 'px', height: r.h.toFixed(1) + 'px' }); }
  ponerCtl(a) { const c = `${a.x + a.w / 2},${a.y + a.h}`; if (this.ctl._p === c) return; this.ctl._p = c; Object.assign(this.ctl.style, { left: a.x + a.w / 2 + 'px', top: a.y + a.h + (innerWidth > 900 ? 10 : 4) + 'px' }); }
  ajustarLienzo() {
    const r = this.rPiso; if (!r) return;
    const dpr = PRUEBA ? 1 : Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(r.w * dpr), ch = Math.round(r.h * dpr);
    if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
  }
  ajustar() {
    if (!this.G) return;
    const a = this.areaModelo();
    if (this.giro) {
      const V = this.V.p; V.vis = null; V.obs = this.obstaculo(a);
      this.pintarGiro('p', 0);
      this.rPiso = V.r; this.ponerCaja(this.maq, V.r); this.ponerCtl(a);
    } else {
      // se encuadra el contenido (unión de las cajas de los apartamentos), no los márgenes transparentes del render
      const cs = Object.values(this.G.unidades).map(u => u.caja);
      const { r, f } = this.encuadrarCaja(cs.reduce((m, c) => [Math.min(m[0], c[0]), Math.min(m[1], c[1]), Math.max(m[2], c[2]), Math.max(m[3], c[3])], [1, 1, 0, 0]), this.G.W, this.G.H, a);
      this.rPiso = r; this.ponerCaja(this.maq, r); this.ponerCtl(a); this.halo(this.capaPiso, f);
    }
    this.ajustarLienzo();
    if (this.P) {
      const al = this.areaLibre(), rot = innerWidth < innerHeight, asp = this.P.W / this.P.H;
      const fp = this.encajar(rot ? 1 / asp : asp, al, .98);           // huella en pantalla
      const w = rot ? fp.h : fp.w, h = rot ? fp.w : fp.h;
      this.rPlano = { x: fp.x + fp.w / 2 - w / 2, y: fp.y + fp.h / 2 - h / 2, w, h, rot };
      this.ponerCaja(this.plano, this.rPlano); this.plano.style.transform = rot ? 'rotate(90deg)' : '';
      this.plano.classList.toggle('rot', rot);
    }
    this.ajustarApto();
    this.separarPins();
    this.dibujar(); this.pedir();
  }
  /* si dos pins se tocan (pantallas pequeñas), se separan lo justo */
  separarPins() {
    const r = this.rPiso, G = this.G && this.G.unidades; if (!r || !G) return;
    const ps = [...this.pins.querySelectorAll('.vm__pin')].map(b => {
      const s = b.querySelector('span'), g = G[b.dataset.id.slice(-2)];
      return { b, x: r.x + g.etiqueta[0] * r.w, y: r.y + g.etiqueta[1] * r.h, w: s.offsetWidth + 4, h: s.offsetHeight + 3, dx: 0, dy: 0 };
    });
    if (!ps.length || !ps[0].w) return;
    for (let it = 0; it < 30; it++) {
      let mov = false;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const ox = (a.w + b.w) / 2 - Math.abs((a.x + a.dx) - (b.x + b.dx)), oy = (a.h + b.h) / 2 - Math.abs((a.y + a.dy) - (b.y + b.dy));
        if (ox <= 0 || oy <= 0) continue;
        mov = true;
        if (oy <= ox) { const d = oy / 2 + .5, sg = (a.y + a.dy) <= (b.y + b.dy) ? 1 : -1; a.dy -= d * sg; b.dy += d * sg; }
        else { const d = ox / 2 + .5, sg = (a.x + a.dx) <= (b.x + b.dx) ? 1 : -1; a.dx -= d * sg; b.dx += d * sg; }
      }
      if (!mov) break;
    }
    ps.forEach(p => { p.b.style.setProperty('--dx', p.dx.toFixed(1) + 'px'); p.b.style.setProperty('--dy', p.dy.toFixed(1) + 'px'); });
  }
  ajustarApto() {
    if (!this.aptoPos) return;
    const a = this.areaModelo();
    let rm;
    if (this.GA || this.DA) { const V = this.V.a; V.vis = null; V.obs = this.obstaculo(a); this.pintarGiro('a', 0); rm = this.rApto; }
    else { rm = this.encajar(+this.am.dataset.asp || 1, a, .94); this.ponerCaja(this.am, rm); this.halo(this.capaApto, rm); }
    const rp = this.encajar(+this.ap.dataset.asp || 1, this.areaLibre(), .9); this.ponerCaja(this.ap, rp);
    this.rApto = this.modo === 'plano' && this.hayPlano ? rp : rm;
    this.capaApto.style.transformOrigin = `${this.rApto.x + this.rApto.w / 2}px ${this.rApto.y + this.rApto.h / 2}px`;
    if (this.capa === 'apto') this.ponerCtl(a);
  }
  halo(capa, r) {
    const h = capa.querySelector('.vm__halo'), c = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`; if (h._c === c) return; h._c = c;
    // sombra de contacto: elipse oscura y suave bajo la mitad inferior del modelo
    Object.assign(capa.querySelector('.vm__sombra').style, { left: r.x + r.w * .06 + 'px', top: r.y + r.h * .42 + 'px', width: r.w * .88 + 'px', height: r.h * .68 + 'px' });
    Object.assign(h.style, { left: r.x - r.w * .12 + 'px', top: r.y - r.h * .02 + 'px', width: r.w * 1.24 + 'px', height: r.h * 1.16 + 'px' });
  }
  alRedimensionar() {
    if (!this.G || this.t !== 1) return;
    const clave = innerWidth < innerHeight ? 'piso_v' : 'piso';
    if (!this.giro && clave !== this.set && this.n) this.prepararSet().then(() => { this.pintarPins(); this.marcarClases(); this.ajustar(); }).catch(() => {});
    else this.ajustar();
  }
  marcarClases() { this.el.querySelectorAll('.vm__piso [data-id]').forEach(e => { e.classList.toggle('sel', e.dataset.id === this.sel); e.classList.toggle('hover', e.dataset.id === this.hov); }); }

  /* ---------------- puntero ---------------- */
  elegirEn(x, y) {
    const r = this.rPiso, m = this.mask; if (!r || !m) return null;
    const u = (x - r.x) / r.w, v = (y - r.y) / r.h; if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    const i = (Math.floor(v * m.h) * m.w + Math.floor(u * m.w)) * 4;
    if (m.d[i + 1] < 128) return null;
    const k = Math.round(m.d[i] / 20);
    return k >= 1 && k <= 11 ? this.idDe(POS[k - 1]) : null;
  }
  /* arrastre horizontal = girar, 1:1 con el puntero (umbral pequeño: un clic quieto sigue eligiendo) */
  arrastre(el, L) {
    el.addEventListener('pointerdown', ev => {
      if (ev.button > 0 || !this.puedeGirar(L) || ev.target.closest('.vm__ctl')) return;
      this.arr = { L, id: ev.pointerId, x: ev.clientX, y: ev.clientY, activo: false, el, tipo: ev.pointerType };
    });
    el.addEventListener('pointermove', ev => {
      const a = this.arr; if (!a || a.id !== ev.pointerId || a.el !== el) return;
      const dx = ev.clientX - a.x, dy = ev.clientY - a.y, now = performance.now(), V = this.V[L];
      if (!a.activo) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { this.arr = null; return; }
        if (Math.abs(dx) < (a.tipo === 'touch' ? 8 : 5) || Math.abs(dx) < Math.abs(dy)) return;
        a.activo = true; a.x0 = ev.clientX; a.k = 360 / (1.3 * this.areaLibre().w);
        if (V.est === 'quieto') V.reposo = V.ang;
        V.est = 'arrastre'; V.gl = null; a.a0 = V.ang; a.h = [[now, V.ang]];
        try { el.setPointerCapture(ev.pointerId); } catch {}
        this.empezarMov(L); this.el.classList.add('arrastrando'); this.sinPista();
      }
      V.ang = a.a0 - (ev.clientX - a.x0) * a.k;
      a.h.push([now, V.ang]); while (a.h.length > 2 && now - a.h[0][0] > 100) a.h.shift();
      this.pedir();
    });
    const fin = ev => {
      const a = this.arr; if (!a || a.id !== ev.pointerId) return;
      this.arr = null; if (!a.activo) return;
      this.el.classList.remove('arrastrando'); this.tArr = performance.now();
      const [t0, a0] = a.h[0], [t1, a1] = a.h[a.h.length - 1], now = performance.now();
      const v = ev.type === 'pointercancel' || t1 <= t0 || now - t1 > 70 ? 0 : (a1 - a0) / ((t1 - t0) / 1000);
      this.soltar(L, v);
    };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
    el.addEventListener('wheel', ev => this.rueda(ev, L), { passive: false });
  }
  eventos() {
    const fijarHover = id => { if (id === this.hovP) return; const viejo = this.hovP; this.hovP = id; if (viejo) this.resaltar(viejo, false); if (id) this.resaltar(id, true); };
    this.maq.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch' || this.capa !== 'piso' || this.arr && this.arr.activo || this.el.classList.contains('mov-p')) return;
      const pin = ev.target.closest('.vm__pin');
      const id = pin ? pin.dataset.id : this.elegirEn(ev.clientX, ev.clientY);
      this.maq.style.cursor = id ? 'pointer' : '';
      fijarHover(id);
    });
    this.maq.addEventListener('pointerleave', () => fijarHover(null));
    this.maq.addEventListener('click', ev => {
      if (this.capa !== 'piso' || this.el.classList.contains('gira-p')) return;
      const pin = ev.target.closest('.vm__pin');
      const id = pin ? pin.dataset.id : this.elegirEn(ev.clientX, ev.clientY);
      if (id && this.onElegir) { fijarHover(null); this.onElegir(id); }
    });
    // después de arrastrar no cuenta como clic (ni en apartamentos ni en puntos de espacios)
    this.el.addEventListener('click', ev => { if (performance.now() - (this.tArr || 0) < 300) { ev.stopPropagation(); ev.preventDefault(); } }, true);
    this.arrastre(this.maq, 'p'); this.arrastre(this.am, 'a');
    this.ctl.addEventListener('click', ev => { const b = ev.target.closest('[data-giro]'); if (b) this.girarPaso(+b.dataset.giro); });
    // plano: polígonos y puntos
    this.plano.addEventListener('pointerover', ev => { const e = ev.target.closest('[data-id]'); if (ev.pointerType !== 'touch') fijarHover(e ? e.dataset.id : null); });
    this.plano.addEventListener('pointerleave', () => fijarHover(null));
    this.plano.addEventListener('click', ev => { const e = ev.target.closest('[data-id]'); if (e && this.onElegir && this.capa === 'piso') { fijarHover(null); this.onElegir(e.dataset.id); } });
    // teclado: foco en un pin = hover
    this.el.addEventListener('focusin', ev => { const e = ev.target.closest('.vm__piso [data-id]'); if (e) this.resaltar(e.dataset.id, true); });
    this.el.addEventListener('focusout', ev => { const e = ev.target.closest('.vm__piso [data-id]'); if (e) this.resaltar(e.dataset.id, false); });
  }
}

/* =====================================================================
   VISTA DE PISO · TORRE 1: maqueta 3D amoblada (renders hechos con el
   plano arquitectónico). Todo sale de assets/maqueta/t1/maqueta.json y,
   para girar la maqueta, de assets/maqueta/t1/giro/giro.json.
   - Capa piso, modo "maqueta": WebGL2 mezcla el render con luces y sin
     luces por apartamento (máscara de ids) → al pasar el cursor, ese
     apartamento queda encendido y el resto del piso se va a la noche.
     Se gira arrastrando: mientras gira se funden los cuadros vecinos
     (versión liviana) y al detenerse se carga el cuadro nítido completo.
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
const dd = k => String(k).padStart(2, '0');
const POS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
const cargarImg = src => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => rej(new Error('No carga ' + src)); i.src = src; });
const esperar = ms => new Promise(r => setTimeout(r, ms));
const modn = (v, n) => ((v % n) + n) % n;
/* caja del modelo interpolada entre dos cuadros vecinos (para que la escala no salte al girar) */
function cajaEn(cuadros, f) {
  const n = cuadros.length, g = modn(f, n), i = Math.floor(g) % n, j = (i + 1) % n, t = g - Math.floor(g);
  const a = cuadros[i].caja, b = cuadros[j].caja;
  return a.map((v, q) => v + (b[q] - v) * t);
}
const difAng = (a, b) => { const d = modn(a - b, 360); return Math.min(d, 360 - d); };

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
        <div class="vm__halo"></div>
        <div class="vm__gf vm__gfp"><img class="a" alt="" draggable="false" /><img class="b" alt="" draggable="false" /></div>
        <div class="vm__maq"><canvas class="vm__gl"></canvas><img class="vm__img" alt="" draggable="false" /><div class="vm__pins"></div></div>
        <div class="vm__plano"><img class="vm__pimg" alt="Plano arquitectónico del piso" draggable="false" /><svg class="vm__psvg" preserveAspectRatio="none"></svg><div class="vm__pps"></div></div>
      </div>
      <div class="vm__apto"><div class="vm__halo"></div><div class="vm__am"></div><div class="vm__ap"></div></div>
      <div class="vm__ctl vidrio" role="group" aria-label="Girar la maqueta"><button type="button" data-giro="-1" aria-label="Girar a la izquierda">‹</button><button type="button" data-giro="0" aria-label="Dar una vuelta completa">↻</button><button type="button" data-giro="1" aria-label="Girar a la derecha">›</button><span class="vm__pista">Arrastra para girar</span></div>`;
    raiz.querySelector('.vp__escena').appendChild(this.el);
    const q = s => this.el.querySelector(s);
    this.capaPiso = q('.vm__piso'); this.capaApto = q('.vm__apto');
    this.maq = q('.vm__maq'); this.cv = q('.vm__gl'); this.img = q('.vm__img'); this.pins = q('.vm__pins'); this.gfP = q('.vm__gfp'); this.alfa = 1;
    this.plano = q('.vm__plano'); this.psvg = q('.vm__psvg'); this.pps = q('.vm__pps');
    this.am = q('.vm__am'); this.ap = q('.vm__ap'); this.ctl = q('.vm__ctl');
    this.modo = 'maqueta'; this.capa = 'piso'; this.sel = null; this.hov = null; this.hovP = null;
    this.onElegir = null; this.onHover = null; this.onCuarto = null; this.onCuartoHover = null;
    this.U = new Float32Array(48);            // estado animado (vec4 por apartamento)
    this.rp = { f: 0 }; this.ra = { f: 0 };   // posición de giro (en cuadros) del piso y del apartamento
    this.cache = new Map(); this.hechas = new Set(); this.imgs = new Map(); this.cola = []; this.activas = 0;
    this.tokP = 0; this.tokA = 0;
    try { if (sessionStorage.getItem('cs-giro')) this.el.classList.add('sin-pista'); } catch {}
    this.ok = false; this.listo = this.cargarDatos();
    gsap.set([this.plano, this.ap], { autoAlpha: 0 }); gsap.set(this.capaApto, { autoAlpha: 0 });
    this.eventos();
    addEventListener('resize', () => this.alRedimensionar());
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
    try {
      const r = await fetch(GIRO + (SINGIRO ? 'no-existe.json' : 'giro.json'));
      const g = r.ok ? await r.json() : null;
      this.Gi = g && g.n > 1 && g.piso && g.piso.cuadros && g.piso.cuadros.length === g.n ? g : null;
    } catch { this.Gi = null; }
    if (this.Gi) { this.GP = this.Gi.piso; this.nG = this.Gi.n; }
  }
  get hayPlano() { return !!this.P && D.planoOriginal !== false; }
  get giro() { return !!this.GP; }
  idDe(pos) { return `T1-${String(this.n).padStart(2, '0')}${pos}`; }
  unidad(pos) { return UNIDADES[this.idDe(pos)]; }

  /* ---------------- carga en segundo plano (cuadros livianos, los más cercanos primero) ---------------- */
  cargar(url) {
    if (this.imgs.has(url)) return this.imgs.get(url).p;
    const e = {}; e.p = cargarImg(url).then(im => { e.im = im; this.hechas.add(url); return im; });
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
  /* orden de cuadros por cercanía circular a k */
  cercanos(k) { const n = this.nG, o = []; for (let d = 0; d <= n / 2; d++) { o.push(modn(k + d, n)); if (d && d < n / 2) o.push(modn(k - d, n)); } return o; }
  miniPiso(v, k) { return `${GIRO}piso-${v}-${dd(k)}-m.webp`; }
  miniApto(pos, k) { return `${GIRO}apto-${pos}-${dd(k)}-m.webp`; }
  nitidoApto(pos, k) { return `${GIRO}apto-${pos}-${dd(k)}${GRANDE ? '' : '-m'}.webp`; }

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
  liberar(e) { if (e && e.tex && this.gl) e.tex.forEach(t => this.gl.deleteTexture(t)); if (e) e.tex = null; }
  usarEntrada(e) { this.ent = e; this.mask = e.mask; this.img.src = e.on.src; }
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
  /* juego completo de un cuadro del giro, con caché pequeña (≈4) y liberación de texturas */
  async entradaPiso(k) {
    if (this.cache.has(k)) { const e = this.cache.get(k); this.cache.delete(k); this.cache.set(k, e); return e; }
    const s = GRANDE ? '' : '-m';
    const [on, off, ids] = await Promise.all([cargarImg(`${GIRO}piso-on-${dd(k)}${s}.webp`), this.gl === null ? null : cargarImg(`${GIRO}piso-off-${dd(k)}${s}.webp`).catch(() => null), cargarImg(`${GIRO}piso-ids-${dd(k)}${s}.png`)]);
    if (this.cache.has(k)) return this.cache.get(k);
    const e = this.crearEntrada(on, off, ids);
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

  /* ---------------- animación de luces ---------------- */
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
  /* el bucle va en el ticker de GSAP (siempre activo mientras hay animación) y se apaga al quedar quieto */
  pedir() { if (!this.raf && this.gl && this.visible) { this.raf = () => this.cuadro(performance.now()); gsap.ticker.add(this.raf); } }
  parar() { if (this.raf) { gsap.ticker.remove(this.raf); this.raf = 0; } }
  cuadro(now) {
    if (!this.visible || !this.gl) { this.parar(); return; }
    const dt = this.tPrev ? Math.min(.1, (now - this.tPrev) / 1000) : 0; this.tPrev = now;
    const T = this.objetivos(now), U = this.U, a = 1 - Math.exp(-dt / .12);
    let mov = !!this.t0 || dt === 0;
    for (let k = 0; k < 12; k++) for (let j = 0; j < 2; j++) {
      const i = k * 4 + j, d = T[k * 2 + j] - U[i];
      if (Math.abs(d) > .002) { U[i] += d * a; mov = true; } else U[i] = T[k * 2 + j];
    }
    // el lienzo nítido se apaga mientras gira (debajo queda el fundido de cuadros) y vuelve al detenerse
    const fa = this.el.classList.contains('gira-p') ? 0 : 1, da = fa - this.alfa;
    if (Math.abs(da) > .004) { this.alfa += da * (1 - Math.exp(-dt / .09)); mov = true; } else this.alfa = fa;
    this.dibujar();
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

  /* ---------------- giro ---------------- */
  /* cuadro inicial: el de la vista de siempre; en celular vertical, el más alto y angosto */
  cuadroInicial() {
    if (innerWidth >= innerHeight) return 0;
    let mejor = 0, r = -1;
    this.GP.cuadros.forEach((c, k) => { const [x0, y0, x1, y1] = c.caja, v = ((y1 - y0) * this.GP.H) / ((x1 - x0) * this.GP.W); if (v > r) { r = v; mejor = k; } });
    return mejor;
  }
  async prepararGiro() {
    if (this.G && this.kp !== undefined) return;
    const k0 = this.kp = this.k0 = this.cuadroInicial(); this.rp.f = k0;
    // al abrir: el cuadro inicial completo + los livianos sin luces del giro de llegada
    const llegada = [0, 1, 2, 3].map(d => this.miniPiso('off', modn(k0 - d, this.nG)));
    const [e] = await Promise.all([this.entradaPiso(k0), Promise.race([Promise.all(llegada.map(u => this.cargar(u).catch(() => {}))), esperar(1500)])]);
    this.usarEntrada(e); this.G = this.frameG(k0);
    this.encolar(this.cercanos(k0).map(k => this.miniPiso('on', k)));
  }
  sujeto(c) { return c === 'a' ? this.ra : this.rp; }
  puedeGirar(c) { return this.modo === 'maqueta' && (c === 'a' ? this.capa === 'apto' && !!this.GA : this.capa === 'piso' && this.giro); }
  empezarGiro(c) {
    gsap.killTweensOf(this.sujeto(c));
    if (c === 'p') {
      this.tokP++; this.el.classList.add('gira-p');
      if (this.hovP) { const h = this.hovP; this.hovP = null; this.resaltar(h, false); }
      if (this.hov) this.resaltar(this.hov, false);
      this.pedir();
    } else { this.tokA++; this.el.classList.add('gira-a'); }
    this.obsC = this.obstaculo(this.areaModelo());
  }
  pintarGiro(c) { c === 'a' ? this.pintarGiroApto() : this.pintarGiroPiso(); }
  /* fundido entre los dos cuadros vecinos; si un cuadro aún no llegó, se sostiene el último disponible */
  fundir(gf, ua, ub, t) {
    const [a, b] = gf.querySelectorAll('img');
    // curva suave en el centro del paso: casi siempre domina un solo cuadro (menos "doble exposición")
    const q = Math.min(1, Math.max(0, (t - .2) / .6)); t = q * q * (3 - 2 * q);
    if (this.hechas.has(ua)) { if (a.getAttribute('src') !== ua) a.src = ua; }
    else { this.encolar([ua], true); }
    if (this.hechas.has(ub) && t > .001) { if (b.getAttribute('src') !== ub) b.src = ub; b.style.opacity = t.toFixed(3); }
    else { b.style.opacity = 0; if (!this.hechas.has(ub)) this.encolar([ub], true); }
  }
  pintarGiroPiso() {
    const n = this.nG, f = modn(this.rp.f, n), i = Math.floor(f) % n;
    const v = this.variante || 'on';
    this.fundir(this.gfP, this.miniPiso(v, i), this.miniPiso(v, (i + 1) % n), f - Math.floor(f));
    const a = this.areaModelo(), { r, f: m } = this.rectGiro(this.GP, this.rp.f, a, 1, this.obsC);
    this.ponerCaja(this.gfP, r); this.halo(this.capaPiso, m); this.ponerCtl(a);
  }
  pintarGiroApto() {
    if (!this.GA || !this.gfA) return;
    const n = this.nG, f = modn(this.ra.f, n), i = Math.floor(f) % n;
    this.fundir(this.gfA, this.miniApto(this.aptoPos, i), this.miniApto(this.aptoPos, (i + 1) % n), f - Math.floor(f));
    this.ajustarApto(this.obsC);
  }
  tweenGiro(c, dest, dur, ease, despues) {
    const s = this.sujeto(c);
    gsap.to(s, { f: dest, duration: dur, ease, overwrite: true, onUpdate: () => this.pintarGiro(c), onComplete: () => { this.asentar(c).then(r => r && despues && despues()); } });
  }
  soltar(c, v) {
    const s = this.sujeto(c), n = this.nG;
    const dest = Math.round(reducido ? s.f : s.f + Math.max(-n, Math.min(n, v * .32)));
    this.tweenGiro(c, dest, reducido ? .2 : Math.min(1.4, .35 + Math.abs(dest - s.f) * .09), 'power3.out');
  }
  girarPaso(d) {
    const c = this.capa === 'apto' ? 'a' : 'p'; if (!this.puedeGirar(c)) return;
    const s = this.sujeto(c), base = Math.round(gsap.isTweening(s) ? gsap.getTweensOf(s)[0].vars.f : s.f);
    this.empezarGiro(c);
    if (d === 0) this.tweenGiro(c, base + this.nG, reducido ? .3 : 2.6, 'power1.inOut');
    else this.tweenGiro(c, base + d, reducido ? .2 : .5, 'power2.inOut');
  }
  /* al detenerse: cuadro exacto + su juego nítido completo; luego aparecen la imagen nítida y las etiquetas */
  async asentar(c) { return c === 'a' ? this.asentarApto() : this.asentarPiso(); }
  async asentarPiso() {
    const n = this.nG, k = modn(Math.round(this.rp.f), n); this.rp.f = k; this.kp = k;
    this.pintarGiroPiso();
    const tok = ++this.tokP;
    const e = await this.entradaPiso(k).catch(() => null);
    if (tok !== this.tokP || !e) return false;
    this.usarEntrada(e); this.G = this.frameG(k);
    this.pintarPins(); this.marcarClases(); this.ajustar(); this.dibujar();
    this.el.classList.remove('gira-p'); this.variante = 'on';
    this.encolar(this.cercanos(k).map(q => this.miniPiso('on', q)));
    this.pedir();
    return true;
  }
  async asentarApto() {
    if (!this.GA) return false;
    const n = this.nG, k = modn(Math.round(this.ra.f), n), pos = this.aptoPos; this.ra.f = k; this.ka = k;
    this.pintarGiroApto();
    const tok = ++this.tokA, url = this.nitidoApto(pos, k);
    await this.cargar(url).catch(() => {});
    if (tok !== this.tokA || pos !== this.aptoPos) return false;
    const nit = this.am.querySelector('.vm__nit'); if (nit) nit.src = url;
    const cs = this.am.querySelector('.vm__cs'), grupos = this.grupos(pos);
    if (cs) { cs.innerHTML = this.GA.cuadros[k].cuartos.map(q => this.htmlPunto(grupos, q.grupo, q.alto || q.p)).join(''); this.enlazarCuartos(cs); }
    if (nit && !nit.complete) await Promise.race([nit.decode().catch(() => {}), esperar(800)]);
    if (tok !== this.tokA) return false;
    this.el.classList.remove('gira-a');
    return true;
  }
  /* llegada al abrir el piso: unos cuadros de giro (sin luces) y luego se encienden los apartamentos */
  entrada() {
    if (this.giro && !reducido && this.modo === 'maqueta' && this.capa === 'piso') {
      for (let k = 0; k < 12; k++) this.U[k * 4] = 0;
      const k0 = this.kp; this.variante = 'off'; this.rp.f = k0 - 3; this.alfa = 0;
      this.empezarGiro('p'); this.pintarGiroPiso();
      this.tweenGiro('p', k0, .9, 'power2.out', () => this.revelar());
    } else this.revelar();
  }
  sinPista() { if (this.el.classList.contains('sin-pista')) return; this.el.classList.add('sin-pista'); try { sessionStorage.setItem('cs-giro', '1'); } catch {} }
  actualizarCtl() {
    const c = this.capa === 'apto' ? 'a' : 'p';
    this.el.classList.toggle('con-ctl', this.puedeGirar(c));
    this.el.classList.toggle('vm--giro-p', this.giro); this.el.classList.toggle('vm--giro-a', !!this.GA);
  }

  /* ---------------- API (la misma de VistaPiso) ---------------- */
  async mostrar(t, n) {
    await this.listo;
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
    if (on && this.el.classList.contains('gira-p')) return;        // sin hover mientras gira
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
      const pos = this.sel.slice(-2);
      if (gsap.isTweening(this.rp) || this.el.classList.contains('gira-p')) { gsap.killTweensOf(this.rp); this.asentarPiso(); }
      if (this.aptoPos !== pos || prev !== this.sel) this.pintarApto(pos);
      const antes = this.capa; this.capa = 'apto';
      this.hov = null; this.el.classList.remove('con-hov'); this.el.classList.add('en-apto');
      this.el.querySelectorAll('.vm__piso .hover').forEach(e => e.classList.remove('hover'));
      // continuidad: el apartamento aparece con el mismo ángulo que tenía el piso y gira hasta su vista principal
      let giroLlegada = null;
      if (this.GA) {
        const n = this.nG, az = this.giro ? this.GP.cuadros[this.kp].az : this.GA.az0;
        let s = 0, mejor = 999; this.GA.cuadros.forEach((c, k) => { const d = difAng(c.az, az); if (d < mejor) { mejor = d; s = k; } });
        let d = modn(-s, n); if (d > n / 2) d -= n;
        if (inmediato || reducido || !d) { this.ra.f = 0; this.empezarGiro('a'); this.asentarApto(); }
        else { this.ra.f = s; this.empezarGiro('a'); giroLlegada = () => this.tweenGiro('a', s + d, .9, 'power2.inOut'); }
        this.encolar(this.cercanos(0).map(k => this.miniApto(pos, k)));
      }
      this.actualizarCtl();
      this.ajustarApto(); if (this.GA) this.pintarGiroApto();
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
        giroLlegada && gsap.delayedCall(dl + .1, () => this.sel === id && giroLlegada());
      });
    } else {
      if (this.capa !== 'apto' && !inmediato) return;
      this.capa = 'piso'; this.el.classList.remove('en-apto');
      gsap.killTweensOf(this.ra); this.tokA++; this.el.classList.remove('gira-a');
      this.actualizarCtl();
      gsap.killTweensOf([P, A]);
      if (inmediato || reducido) { gsap.set(A, { autoAlpha: 0 }); gsap.set(P, { autoAlpha: 1, scale: 1, x: 0, y: 0 }); this.pedir(); return; }
      gsap.to(A, { autoAlpha: 0, scale: .9, duration: .35, ease: 'power2.in' });
      gsap.to(P, { autoAlpha: 1, scale: 1, x: 0, y: 0, duration: .65, ease: 'power3.out', delay: .12 });
      this.pedir();
    }
  }
  imgLista() {
    if (this.GA && this.modo !== 'plano') { const u = this.miniApto(this.aptoPos, modn(Math.round(this.ra.f), this.nG)); return Promise.race([this.cargar(u).catch(() => {}), esperar(1800)]); }
    const im = (this.modo === 'plano' && this.hayPlano ? this.ap : this.am).querySelector('img');
    return im ? Promise.race([im.decode().catch(() => {}), esperar(1800)]) : Promise.resolve();
  }
  /* al pasar sobre un apartamento: lo justo para su llegada (cuadros desde el ángulo del piso hasta su vista principal) */
  precargarApto(pos) {
    if (!this.pre) this.pre = new Set(); if (this.pre.has(pos)) return; this.pre.add(pos);
    const GA = this.Gi && this.Gi.aptos && this.Gi.aptos[pos];
    if (!GA || !this.giro) { const i = new Image(); i.src = archivo('apto-' + pos); return; }
    const n = this.nG, az = this.GP.cuadros[this.kp].az;
    let s = 0, mejor = 999; GA.cuadros.forEach((c, k) => { const d = difAng(c.az, az); if (d < mejor) { mejor = d; s = k; } });
    let d = modn(-s, n); if (d > n / 2) d -= n;
    const camino = []; for (let q = 0; q <= Math.abs(d); q++) camino.push(this.miniApto(pos, modn(s + Math.sign(d) * q, n)));
    this.encolar([...camino, this.nitidoApto(pos, 0)], true);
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
    this.aptoPos = pos; this.tokA++;
    const GA = this.giro && this.Gi.aptos && this.Gi.aptos[pos];
    this.GA = GA && GA.cuadros && GA.cuadros.length === this.nG ? GA : null;
    if (this.GA) {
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
  rectGiro(Dg, fpos, a, k = 1, o) { return this.encuadrarCaja(cajaEn(Dg.cuadros, fpos), Dg.W, Dg.H, a, k, o === undefined ? this.obstaculo(a) : o); }
  ponerCaja(el, r) { Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }
  ponerCtl(a) { Object.assign(this.ctl.style, { left: a.x + a.w / 2 + 'px', top: a.y + a.h + (innerWidth > 900 ? 10 : 4) + 'px' }); }
  ajustar() {
    if (!this.G) return;
    const a = this.areaModelo();
    let r, f;
    if (this.giro) ({ r, f } = this.rectGiro(this.GP, this.rp.f, a));
    else {
      // se encuadra el contenido (unión de las cajas de los apartamentos), no los márgenes transparentes del render
      const cs = Object.values(this.G.unidades).map(u => u.caja);
      ({ r, f } = this.encuadrarCaja(cs.reduce((m, c) => [Math.min(m[0], c[0]), Math.min(m[1], c[1]), Math.max(m[2], c[2]), Math.max(m[3], c[3])], [1, 1, 0, 0]), this.G.W, this.G.H, a));
    }
    this.rPiso = r; this.ponerCaja(this.maq, r); this.ponerCaja(this.gfP, r); this.ponerCtl(a);
    const dpr = PRUEBA ? 1 : Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(r.w * dpr), ch = Math.round(r.h * dpr);
    if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
    this.halo(this.capaPiso, f);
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
  ajustarApto(o) {
    if (!this.aptoPos) return;
    const a = this.areaModelo();
    let rm;
    if (this.GA) { const g = this.rectGiro(this.GA, this.ra.f, a, .94, o); this.ponerCaja(this.am, g.r); rm = g.f; }
    else { rm = this.encajar(+this.am.dataset.asp || 1, a, .94, o); this.ponerCaja(this.am, rm); }
    const rp = this.encajar(+this.ap.dataset.asp || 1, this.areaLibre(), .9); this.ponerCaja(this.ap, rp);
    this.rApto = this.modo === 'plano' && this.hayPlano ? rp : rm;
    this.capaApto.style.transformOrigin = `${this.rApto.x + this.rApto.w / 2}px ${this.rApto.y + this.rApto.h / 2}px`;
    this.halo(this.capaApto, this.rApto);
    if (this.capa === 'apto') this.ponerCtl(a);
  }
  halo(capa, r) {
    const h = capa.querySelector('.vm__halo');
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
  /* arrastre horizontal = girar (umbral de 7 px: un clic quieto sigue eligiendo) */
  arrastre(el, c) {
    el.addEventListener('pointerdown', ev => {
      if (ev.button > 0 || !this.puedeGirar(c) || ev.target.closest('.vm__ctl')) return;
      this.arr = { c, id: ev.pointerId, x: ev.clientX, y: ev.clientY, activo: false, el };
    });
    el.addEventListener('pointermove', ev => {
      const a = this.arr; if (!a || a.id !== ev.pointerId || a.el !== el) return;
      const dx = ev.clientX - a.x, dy = ev.clientY - a.y, now = performance.now();
      if (!a.activo) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { this.arr = null; return; }
        if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy)) return;
        a.activo = true; a.x0 = ev.clientX; a.f0 = this.sujeto(c).f; a.h = [[now, ev.clientX]];
        try { el.setPointerCapture(ev.pointerId); } catch {}
        this.empezarGiro(c); if (c === 'p') this.variante = 'on';
        this.el.classList.add('arrastrando'); this.sinPista();
      }
      this.sujeto(c).f = a.f0 - (ev.clientX - a.x0) / (1.3 * this.areaLibre().w) * this.nG;
      a.h.push([now, ev.clientX]); while (a.h.length > 2 && now - a.h[0][0] > 120) a.h.shift();
      this.pintarGiro(c);
    });
    const fin = ev => {
      const a = this.arr; if (!a || a.id !== ev.pointerId) return;
      this.arr = null; if (!a.activo) return;
      this.el.classList.remove('arrastrando'); this.tArr = performance.now();
      const [t0, x0] = a.h[0], [t1, x1] = a.h[a.h.length - 1], dt = (t1 - t0) / 1000;
      const v = ev.type === 'pointercancel' || dt <= 0 || performance.now() - t1 > 90 ? 0 : -((x1 - x0) / dt) / (1.3 * this.areaLibre().w) * this.nG;
      this.soltar(c, v);
    };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
  }
  eventos() {
    const fijarHover = id => { if (id === this.hovP) return; const viejo = this.hovP; this.hovP = id; if (viejo) this.resaltar(viejo, false); if (id) this.resaltar(id, true); };
    this.maq.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch' || this.capa !== 'piso' || this.arr && this.arr.activo || this.el.classList.contains('gira-p')) return;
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

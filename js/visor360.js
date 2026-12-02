/* =====================================================================
   VISOR 360° (panoramas oficiales en cubo: caras f, r, b, l, u, d)
   - Arrastrar / girar el celular para mirar, rueda o pellizco para zoom.
   - Puntos de paso entre cuartos (enlaces del tour oficial) como aros en
     perspectiva sobre el piso; clic / toque en el piso camina al más cercano,
     doble clic o rueda al máximo zoom camina hacia el centro de la vista.
   - Transición "caminar": avanza dentro del panorama mientras el siguiente
     se funde desde delante, ya orientado en la dirección de marcha.
   - Memoria acotada: caché LRU de máx. 3 panoramas (actual, anterior y un
     vecino precargado); liberar() suelta todo menos el panorama actual.
   - Solo redibuja cuando algo cambia (arrastre, inercia, tween, autogiro).
   ===================================================================== */
import * as THREE from 'three';

// Mapeo de caras 3DVista → cubo de Three (material [+x, -x, +y, -y, +z, -z]).
// Cámara mirando a -z = cara "f". Ajustable si el manifiesto indica otra convención.
// El cubo se espeja en x (scale -1) para verse desde dentro sin invertir: por eso +x lleva 'l'.
const CARAS = ['l', 'r', 'u', 'd', 'b', 'f'];
const MAX_PANOS = 3;                  // panoramas con texturas en memoria: actual + anterior + 1 vecino
const FOV_MIN = 35, FOV_MAX = 95, PITCH_MAX = 1.35;
const EPS = 1e-5;                     // inercia (rad/cuadro) por debajo de esto = quieto
const INERCIA_MS = 80;                // si el dedo se detuvo más que esto antes de soltar, no hay inercia
const V = new THREE.Vector3();        // vector de trabajo (sin basura por cuadro)
const V2 = new THREE.Vector3();
/* ---------- marcas en el piso (aros en perspectiva) ---------- */
const ALTO = 1.45;                    // altura de los ojos sobre el piso (m): ubica los aros sobre el piso del panorama
const ANG_MAX = 40 * Math.PI / 180;   // un clic camina al enlace más cercano dentro de este ángulo
const TOQUE_PX = { mouse: 6, otro: 12 }, TOQUE_MS = 450, DOBLE_MS = 330;
const plano = g => g.rotateX(-Math.PI / 2);   // geometría acostada sobre el piso, mirando hacia arriba
const G_ARO = plano(new THREE.RingGeometry(.8, 1, 72)), G_BORDE = plano(new THREE.RingGeometry(1, 1.09, 72));
const G_RET = plano(new THREE.RingGeometry(.9, 1, 72)), G_PUNTO = plano(new THREE.CircleGeometry(.16, 32));
const G_DISCO = plano(new THREE.CircleGeometry(.8, 56)), G_ONDA = plano(new THREE.RingGeometry(.92, 1, 72));
const ORO = new THREE.Color('#F2D3A0'), BLANCO = new THREE.Color('#ffffff');
const matMarca = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const dirDe = (yaw, pitch, v = new THREE.Vector3()) => v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

export class Visor360 {
  constructor(contenedor, capaPuntos) {
    this.el = contenedor; this.capa = capaPuntos;
    this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.domElement.style.touchAction = 'none';    // los gestos son del visor (sin zoom ni scroll de la página)
    this.el.appendChild(this.r.domElement);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(75, 1, .1, 100);
    this.cubos = [this.cubo(), this.cubo()];          // actual y siguiente (para fundir)
    this.cubos[1].visible = false; this.cubos[1].renderOrder = 1;
    this.marcas = new THREE.Group(); this.marcas.renderOrder = 10; this.scene.add(this.marcas);
    this.ret = this.crearMarca(true); this.ret.visible = false; this.scene.add(this.ret);   // retícula que sigue al cursor sobre el piso
    this.cursor = null; this.sobre = null; this.centro = null; this.cargando = null; this.onGesto = null; this.animMarcas = false;
    this.reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.yaw = 0; this.pitch = 0; this.fov = 75; this.vy = 0; this.vp = 0;
    this.activo = false; this.autogiro = false; this.transicion = false; this.tour = null; this.actual = null; this.onCambio = null;
    this.mirando = false; this.enlaces = []; this.puntos = [];
    this.cache = new Map();       // carpeta de caras → promesa de sus 6 texturas, en orden LRU (la última es la más reciente)
    this.claveActual = null;      // carpeta que muestra el cubo principal (nunca se desaloja)
    this.fijas = new Map();       // carpeta → nº de cargas en curso que la esperan (tampoco se desalojan)
    this.gen = 0;                 // sube con cada abrir(): una transición anterior ya no toca el estado
    this.filtro = null;           // desenfoque CSS de la transición en curso
    this.sucio = true;            // fuerza el próximo dibujo
    this.dib = null;              // vista con la que se dibujó el último cuadro
    // en táctiles siempre 1024 (memoria de GPU limitada); en escritorio, 2048 si la pantalla lo aprovecha
    const tactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.calidad = tactil ? '1024' : Math.min(screen.width, screen.height) * (devicePixelRatio || 1) > 1100 ? '2048' : '1024';
    this.eventos();
    this.redimensionar();
    addEventListener('resize', () => this.redimensionar());
  }
  cubo() {
    const mats = CARAS.map(() => new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 1, depthWrite: false }));
    const g = new THREE.BoxGeometry(20, 20, 20);
    const m = new THREE.Mesh(g, mats); m.scale.set(-1, 1, 1);   // espejo: vemos las caras desde dentro sin invertir
    this.scene.add(m); return m;
  }
  redimensionar() {
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.sucio = true;
  }

  /* ---------- texturas: caché LRU acotada ---------- */
  /* carpeta de las caras para la calidad actual (también es la clave de la caché) */
  base(caras) { return typeof caras === 'string' ? caras + this.calidad + '/' : (caras[this.calidad] || caras['2048'] || caras['1024']); }
  texturas(caras) {
    const clave = this.base(caras);
    const previa = this.cache.get(clave);
    if (previa) { this.usar(clave); return previa; }
    const loader = new THREE.TextureLoader();
    const cargas = CARAS.map(c => new Promise((res, rej) => loader.load(`${clave}${c}.webp`, t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.r.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
      if (c === 'u' || c === 'd') { t.center.set(.5, .5); t.rotation = Math.PI; }   // techo y piso: en la caja espejada quedan girados 180°
      res(t);
    }, undefined, () => rej(new Error(`No se pudo cargar ${clave}${c}.webp`)))));
    const prom = Promise.all(cargas);
    prom.n = 0; cargas.forEach(c => c.then(() => { prom.n++; this.sucio = true; }, () => {}));   // caras listas (anillo de progreso)
    prom.then(t => { prom.texs = t; }, () => {
      if (this.cache.get(clave) === prom) this.cache.delete(clave);   // sin entrada rota: el próximo intento vuelve a cargar
      cargas.forEach(c => c.then(t => t.dispose(), () => {}));          // las caras que sí llegaron no se quedan en memoria
    });
    this.cache.set(clave, prom);
    this.recortar();
    return prom;
  }
  usar(clave) { const p = clave != null && this.cache.get(clave); if (p) { this.cache.delete(clave); this.cache.set(clave, p); } }
  fijar(clave) { this.fijas.set(clave, (this.fijas.get(clave) || 0) + 1); }
  soltar(clave) {
    const n = (this.fijas.get(clave) || 0) - 1;
    if (n > 0) this.fijas.set(clave, n); else this.fijas.delete(clave);
    this.recortar();
  }
  /* texturas puestas en un cubo visible */
  enUso() {
    const s = new Set();
    for (const c of this.cubos) if (c.visible) for (const m of c.material) if (m.map) s.add(m.map);
    return s;
  }
  /* desaloja los panoramas menos usados por encima de `max` (nunca el actual, uno que se está esperando ni uno a la vista) */
  recortar(max = MAX_PANOS) {
    if (this.cache.size <= max) return;
    const uso = this.enUso();
    for (const [clave, prom] of this.cache) {
      if (this.cache.size <= max) break;
      if (clave === this.claveActual || this.fijas.has(clave) || (prom.texs && prom.texs.some(t => uso.has(t)))) continue;
      this.cache.delete(clave); this.desechar(prom);
    }
  }
  desechar(prom) {
    const fuera = texs => { const uso = this.enUso(); texs.forEach(t => { if (!uso.has(t)) t.dispose(); }); };
    if (prom.texs) fuera(prom.texs); else prom.then(fuera, () => {});   // si aún carga, se libera al llegar
  }
  /* libera la memoria de todos los panoramas menos el actual (p. ej. al salir del recorrido) */
  liberar() { this.recortar(0); }
  aplicar(cubo, texs, opacidad = 1) {
    cubo.material.forEach((m, i) => { m.map = texs[i]; m.opacity = opacidad; m.needsUpdate = true; });
    this.sucio = true;
  }
  /* oculta el cubo de la transición y suelta sus texturas */
  ocultarSiguiente() {
    const sig = this.cubos[1];
    if (window.gsap) window.gsap.killTweensOf(sig.material);
    sig.visible = false; sig.position.set(0, 0, 0); sig.rotation.y = 0; this.cubos[0].position.set(0, 0, 0);
    sig.material.forEach(m => { m.map = null; m.opacity = 0; m.needsUpdate = true; });
    this.sucio = true;
  }
  /* corta el desenfoque de la transición si sigue en curso */
  cortarFiltro() {
    if (this.filtro && this.filtro.isActive()) { this.filtro.kill(); this.r.domElement.style.filter = ''; }
    this.filtro = null;
  }

  /* abre un panorama del tour. Si algo no carga, rechaza y el visor queda como estaba */
  async abrir(tour, key, { yaw = null, pitch = 0 } = {}) {
    const p = tour.panos.find(q => q.key === key) || tour.panos[0];
    if (!p) throw new Error('El tour no tiene panoramas');
    const clave = this.base(p.caras);
    this.fijar(clave);
    try {
      const texs = await this.texturas(p.caras);
      // todo cargó: recién ahora cambia el estado
      this.gen++;                                          // una transición en curso ya no toca nada
      if (window.gsap) window.gsap.killTweensOf(this);     // giros / zooms del panorama anterior
      this.cortarFiltro(); this.ocultarSiguiente(); this.transicion = false; this.cargando = null;
      this.tour = tour; this.actual = p;
      this.aplicar(this.cubos[0], texs, 1); this.claveActual = clave; this.usar(clave);
      this.yaw = rad(yaw ?? p.inicio?.yaw ?? 0); this.pitch = rad(pitch ?? 0); this.fov = 75; this.vy = this.vp = 0;
      this.ponerEnlaces(p);
      this.precargarVecinos(p);
    } finally { this.soltar(clave); }
    return p;
  }
  /* precarga UN vecino: el punto de paso más cercano a donde se mira (la caché guarda pocos panoramas) */
  precargarVecinos(p) {
    try {
      let mejor = null, dmin = Infinity;
      for (const e of p.enlaces || []) {
        const q = this.tour.panos.find(x => x.key === e.a);
        if (!q || q === p || this.cache.has(this.base(q.caras))) continue;
        const d = Math.abs(normal(rad(e.yaw) - this.yaw)) + (e.tipo === 'variante' ? 10 : 0);
        if (d < dmin) { dmin = d; mejor = q; }
      }
      if (mejor) this.texturas(mejor.caras).catch(() => {});
    } catch { /* la precarga es opcional */ }
  }
  /* caminar a otro cuarto: gira lo justo, AVANZA dentro del panorama mientras el siguiente aparece
     delante (ya girado para llegar mirando en la dirección de marcha) y lo reemplaza sin cortes.
     Si una imagen no carga, rechaza y el visor sigue usable en el cuarto actual */
  async ir(key, { haciaYaw = null } = {}) {
    if (this.transicion || !this.tour) return;
    const p = this.tour.panos.find(q => q.key === key); if (!p || p === this.actual) return;
    const clave = this.base(p.caras), gen = this.gen, fov0 = this.fov;
    const g = window.gsap, act = this.cubos[0], sig = this.cubos[1];
    this.transicion = true; this.fijar(clave); this.sucio = true;
    this.vy = this.vp = 0;          // la inercia de un arrastre anterior no sigue al llegar
    let llego = false, ok = false;
    try {
      const enlace = (this.actual.enlaces || []).find(e => e.a === key);
      const objetivo = enlace ? rad(enlace.yaw) : haciaYaw != null ? rad(haciaYaw) : this.yaw;
      const texs = this.texturas(p.caras);
      // 1. si el destino queda muy de lado o detrás, un giro corto previo (el resto del giro va con el paso)
      let dy = normal(objetivo - this.yaw);
      const giro = Math.abs(dy) > rad(70) ? dy - Math.sign(dy) * rad(40) : 0;
      if (giro && !this.reducido) await animar(this, { yaw: this.yaw + giro, duration: Math.min(.5, .22 + Math.abs(giro) * .14), ease: 'power2.inOut' });
      if (gen !== this.gen) return;
      // 2. espera a la imagen (normalmente ya precargada); mientras tanto se puede mirar y el aro destino muestra el progreso
      if (!texs.texs) { this.cargando = key; this.cargaProm = texs; this.sucio = true; }
      const t = await texs;
      this.cargando = null; this.cargaProm = null;
      if (gen !== this.gen) return;
      // el siguiente cuarto arranca mirando en la dirección de marcha (opuesta a la de regreso)
      const ady = (this.actual.adyacentes || []).find(a => a.a === key);
      const llegada = ady && ady.backwardYaw != null ? rad(ady.backwardYaw + 180) : enlace && enlace.llegada != null ? rad(enlace.llegada) : objetivo;
      // 3. el paso: el cuarto actual se acerca (avanzamos), el siguiente se funde desde delante
      const y0 = this.yaw, p0 = this.pitch; dy = normal(objetivo - y0);
      sig.rotation.y = llegada - objetivo;          // lo que se ve hacia "objetivo" es lo que se verá hacia "llegada"
      this.aplicar(sig, t, 0); sig.visible = true;
      const dist = enlace ? ALTO / Math.tan(Math.max(rad(8), -rad(enlace.pitch ?? -20))) : 3;
      const K = this.reducido ? 0 : clamp(dist * .7, 1.6, 3.4);
      const dx = Math.sin(objetivo), dz = -Math.cos(objetivo), est = { k: 0 };
      const suave = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
      await animar(est, {
        k: 1, duration: this.reducido ? .3 : 1, ease: this.reducido ? 'none' : 'power1.inOut',
        onUpdate: () => {
          const k = est.k, kg = 1 - Math.pow(1 - clamp(k / .6, 0, 1), 2);
          act.position.set(-dx * K * k, 0, -dz * K * k);
          sig.position.set(dx * K * (1 - k), 0, dz * K * (1 - k));
          const o = this.reducido ? k : suave(.18, .8, k); sig.material.forEach(m => { m.opacity = o; });
          this.yaw = y0 + dy * kg; this.pitch = p0 + (rad(-6) - p0) * kg;
          this.fov = fov0 + (75 - fov0) * k - (this.reducido ? 0 : 9 * Math.sin(Math.PI * k));
          this.sucio = true;
        },
      });
      if (gen !== this.gen) return;
      // 4. intercambio (sin salto: misma imagen, mismo encuadre)
      const previa = this.claveActual;
      this.aplicar(act, t, 1); this.ocultarSiguiente();
      this.claveActual = clave; this.usar(previa); this.usar(clave);   // LRU: … anterior, actual
      this.actual = p; this.yaw = llegada; this.pitch = rad(-6); this.fov = 75; llego = true;
      this.ponerEnlaces(p); this.precargarVecinos(p);
      ok = true;
    } finally {
      this.soltar(clave);
      if (gen === this.gen) {       // (si hubo un abrir() en medio, ese ya dejó el estado limpio)
        this.cargando = null; this.cargaProm = null;
        if (!ok) {
          this.cortarFiltro();
          const f = llego ? 75 : fov0;
          if (this.fov !== f) { if (g) g.to(this, { fov: f, duration: .45, ease: 'power2.out' }); else this.fov = f; }
        }
        this.ocultarSiguiente(); this.filtro = null;
        this.transicion = false; this.sucio = true;
      }
    }
    this.onCambio && this.onCambio(p);
  }
  /* camina al enlace que está en el centro de la vista (doble clic, rueda al máximo zoom) */
  irCentro() {
    if (this.transicion || !this.actual) return null;
    const p = this.alFrente();
    if (p) this.ir(p.key).catch(err => console.warn('[visor360]', err));
    return p;
  }
  /* el enlace de paso hacia donde se mira: manda el rumbo (yaw), la altura del punto pesa poco */
  alFrente(max = rad(50)) {
    let mejor = null, smin = Infinity;
    for (const p of this.puntos) {
      if (p.var) continue;
      const dy = Math.abs(normal(p.yaw - this.yaw)); if (dy > max) continue;
      const s = dy + .3 * Math.abs(p.pitch - Math.min(this.pitch, rad(-8)));
      if (s < smin) { smin = s; mejor = p; }
    }
    return mejor;
  }
  /* el enlace de paso más cercano a una dirección (por encima del horizonte = el piso lejano en esa dirección) */
  masCercano(dir, max = ANG_MAX) {
    const yaw = Math.atan2(dir.x, -dir.z), pitch = Math.min(Math.asin(clamp(dir.y, -1, 1)), rad(-8));
    const d = dirDe(yaw, pitch, V2.clone());
    let mejor = null, amin = max;
    for (const p of this.puntos) {
      if (p.var) continue;
      const a = Math.acos(clamp(d.dot(p.dir), -1, 1));
      if (a < amin) { amin = a; mejor = p; }
    }
    return mejor;
  }
  /* qué enlace caminaría un clic en (x, y) del lienzo: primero el aro bajo el cursor, si no el más cercano en dirección */
  elegirEn(x, y) {
    let mejor = null, dmin = 1;
    for (const p of this.puntos) {
      if (p.var || !p.vis) continue;
      const d = Math.hypot((x - p.sx) / Math.max(p.sr, 26), (y - p.sy) / Math.max(p.ry, 24));
      if (d <= dmin) { dmin = d; mejor = p; }
    }
    if (mejor) return { p: mejor, aro: true };
    const c = this.r.domElement, w = c.clientWidth, h = c.clientHeight;
    const ray = V2.set(x / w * 2 - 1, -(y / h) * 2 + 1, .5).unproject(this.cam).normalize();
    const p = this.masCercano(ray);
    return p ? { p, aro: false, piso: ray.y < -.06 } : null;
  }
  tocar(x, y) {
    const e = this.elegirEn(x, y);
    if (e && !this.transicion) this.ir(e.p.key).catch(err => console.warn('[visor360]', err));
  }
  mirar(yawGrados, pitchGrados = 0, dur = 1.6) {
    const dy = normal(rad(yawGrados) - this.yaw);
    return window.gsap.to(this, { yaw: this.yaw + dy, pitch: rad(pitchGrados), fov: 70, duration: dur, ease: 'power3.inOut' });
  }
  /* aro acostado en el piso: borde oscuro (contraste en pisos claros), relleno suave, aro y onda de pulso */
  crearMarca(ret = false) {
    const g = new THREE.Group();
    const borde = new THREE.Mesh(G_BORDE, matMarca(0x000000, .3)), disco = new THREE.Mesh(G_DISCO, matMarca(0xffffff, ret ? .1 : .16));
    const aro = new THREE.Mesh(ret ? G_RET : G_ARO, matMarca(0xffffff, .95)), onda = new THREE.Mesh(ret ? G_PUNTO : G_ONDA, matMarca(0xffffff, 0));
    [borde, disco, aro, onda].forEach((m, i) => { m.renderOrder = 10 + i; g.add(m); });
    g.userData = { borde, disco, aro, onda };
    return g;
  }
  ponerEnlaces(p) {
    this.capa.innerHTML = ''; this.puntos = []; this.sobre = this.centro = null;
    for (const m of [...this.marcas.children]) { this.marcas.remove(m); m.children.forEach(c => c.material.dispose()); }
    for (const e of p.enlaces || []) {
      const q = this.tour.panos.find(x => x.key === e.a); if (!q) continue;
      const b = document.createElement('button');
      const txt = e.texto || q.cuarto || 'Siguiente', varia = e.tipo === 'variante';
      b.className = 'punto' + (varia ? ' punto--var' : ' punto--piso');
      b.innerHTML = varia ? `<i></i><span>${txt}</span>` : `<span>${txt}</span><svg class="punto__prog" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" pathLength="1"/></svg>`;
      b.setAttribute('aria-label', varia ? txt : 'Caminar a ' + txt);
      b.onclick = ev => { ev.stopPropagation(); this.ir(q.key).catch(err => console.warn('[visor360]', err)); };
      this.capa.appendChild(b);
      const yaw = rad(e.yaw), pitch = rad(Math.min(e.pitch ?? -15, -6));
      const pt = { el: b, key: q.key, var: varia, yaw, pitch: varia ? rad(e.pitch ?? -15) : pitch, dir: dirDe(yaw, pitch), a: 0, h: 0, vis: false, sx: 0, sy: 0, sr: 0, ry: 0 };
      if (!varia) {   // posición sobre el piso y tamaño que crece un poco con la distancia (legible lejos, discreto cerca)
        const d = ALTO / Math.tan(-pitch);
        pt.g = this.crearMarca(); pt.g.position.set(Math.sin(yaw) * d, -ALTO, -Math.cos(yaw) * d);
        pt.r = clamp(.17 + .055 * d, .26, .55); pt.g.visible = false;
        this.marcas.add(pt.g);
      }
      this.puntos.push(pt);
    }
    this.tMarcas = performance.now();
    this.sucio = true;    // ubicar los puntos nuevos en el próximo cuadro
  }
  eventos() {
    const c = this.r.domElement;
    const dedos = new Map();               // pointerId → [x, y] de cada puntero apoyado
    let ult = null, tMov = 0, dist0 = 1, fov0 = 75;
    let gesto = null, ultToque = null;     // toque en curso (para distinguir clic de arrastre) y el anterior (doble toque)
    let rueda = 0, tRueda = 0, tPaso = 0;  // rueda hacia delante acumulada al zoom máximo
    const local = ev => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    const separacion = () => { const [a, b] = dedos.values(); return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
    const pellizco = () => { dist0 = separacion(); fov0 = this.fov; ult = null; this.vy = this.vp = 0; };
    const libre = () => !this.transicion || this.cargando;   // mientras espera una imagen se puede seguir mirando
    c.addEventListener('pointerdown', ev => {
      if (ev.isPrimary) dedos.clear();       // primer dedo de un gesto nuevo: descarta punteros que no avisaron al soltar
      dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
      try { c.setPointerCapture(ev.pointerId); } catch { /* puntero ya no activo */ }
      this.vy = this.vp = 0; this.mirando = true; this.sucio = true;
      if (dedos.size === 1) { ult = [ev.clientX, ev.clientY]; tMov = performance.now(); gesto = { x: ev.clientX, y: ev.clientY, t: tMov, mov: 0, tipo: ev.pointerType }; }
      else { pellizco(); if (gesto) gesto.mov = Infinity; }   // 2+ dedos: zoom, sin girar (y no es un toque)
      this.onGesto && this.onGesto('toque');
    });
    c.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'mouse') { this.cursor = local(ev); this.sucio = true; }
      const d = dedos.get(ev.pointerId); if (!d) return;
      d[0] = ev.clientX; d[1] = ev.clientY;
      if (gesto && dedos.size === 1) gesto.mov = Math.max(gesto.mov, Math.hypot(d[0] - gesto.x, d[1] - gesto.y));
      if (!libre()) { if (dedos.size >= 2) pellizco(); else ult = [d[0], d[1]]; return; }   // sin saltos al terminar
      if (dedos.size >= 2) { this.fov = clamp(fov0 * dist0 / separacion(), FOV_MIN, FOV_MAX); this.vy = this.vp = 0; return; }
      if (!ult) return;
      const k = this.fov / 75 * .0042;
      const dx = (d[0] - ult[0]) * k, dy = (d[1] - ult[1]) * k;
      this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -PITCH_MAX, PITCH_MAX); this.vy = -dx; this.vp = dy;
      ult = [d[0], d[1]]; tMov = performance.now();
    });
    c.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { this.cursor = null; this.sucio = true; } });
    const fin = ev => {
      if (!dedos.delete(ev.pointerId)) return;
      if (dedos.size >= 2) { pellizco(); return; }
      if (dedos.size === 1) {                // queda un dedo: sigue arrastrando desde donde está (sin salto)
        const [d] = dedos.values(); ult = [d[0], d[1]]; tMov = performance.now(); this.vy = this.vp = 0; return;
      }
      ult = null; this.mirando = false; this.sucio = true;
      if (performance.now() - tMov > INERCIA_MS) this.vy = this.vp = 0;   // se detuvo antes de soltar: sin inercia
      // ¿fue un toque (clic) y no un arrastre? → caminar
      const g = gesto; gesto = null;
      if (!g || ev.type !== 'pointerup') return;
      const ahora = performance.now();
      if (g.mov > (g.tipo === 'mouse' ? TOQUE_PX.mouse : TOQUE_PX.otro) || ahora - g.t > TOQUE_MS) return;
      this.vy = this.vp = 0;
      const [x, y] = local(ev);
      const doble = ultToque && ahora - ultToque.t < DOBLE_MS && Math.hypot(x - ultToque.x, y - ultToque.y) < 40;
      ultToque = doble ? null : { t: ahora, x, y };
      if (doble) this.irCentro(); else this.tocar(x, y);
    };
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin); c.addEventListener('lostpointercapture', fin);
    c.addEventListener('wheel', ev => {
      ev.preventDefault(); this.onGesto && this.onGesto('rueda');
      const ahora = performance.now();
      // seguir girando la rueda hacia delante con el zoom al máximo = dar un paso hacia lo que está al centro
      if (ev.deltaY < 0 && this.fov <= FOV_MIN + .5) {
        rueda = ahora - tRueda > 450 ? -ev.deltaY : rueda - ev.deltaY; tRueda = ahora;
        if (rueda > 160 && ahora - tPaso > 1400 && !this.transicion && this.irCentro()) { rueda = 0; tPaso = ahora; }
      } else rueda = 0;
      if (!this.transicion) this.fov = clamp(this.fov + ev.deltaY * .04, FOV_MIN, FOV_MAX);
    }, { passive: false });
    c.addEventListener('webglcontextrestored', () => { this.sucio = true; });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sucio = true; });
    // teclado (opcional, nunca necesario): el yaw crece hacia la derecha y el pitch hacia arriba
    const TECLAS = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] };
    addEventListener('keydown', ev => {
      const k = TECLAS[ev.key];
      if (!k || !this.activo || ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const el = ev.target;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      ev.preventDefault();
      if (k[0]) this.vy = k[0];
      if (k[1]) this.vp = k[1];
    });
  }
  cuadro() {
    if (!this.activo) { this.sucio = true; return; }     // al volver a mostrarse, dibuja de nuevo
    if (!this.mirando && !this.transicion) {
      if (Math.abs(this.vy) > EPS || Math.abs(this.vp) > EPS) {
        this.yaw += this.vy; this.pitch = clamp(this.pitch + this.vp, -PITCH_MAX, PITCH_MAX);
        this.vy *= .92; this.vp *= .9;
      } else this.vy = this.vp = 0;
      if (this.autogiro && Math.abs(this.vy) < .0004) this.yaw -= .00045;
    }
    const w = this.r.domElement.clientWidth, h = this.r.domElement.clientHeight, u = this.dib, ahora = performance.now();
    // nada cambió desde el último cuadro: no se redibuja (la imagen anterior sigue en pantalla);
    // el pulso de los aros redibuja a ~30 cuadros/s
    const quieto = !this.sucio && !this.transicion && u && !u.transicion && u.yaw === this.yaw && u.pitch === this.pitch && u.fov === this.fov && u.w === w && u.h === h;
    if (quieto && !(this.animMarcas && ahora - (this.tPulso || 0) > 32)) return;
    this.tPulso = ahora;
    this.cam.fov = this.fov; this.cam.updateProjectionMatrix();
    // desfase mínimo: evita la diagonal exacta del cubo (caso degenerado en algunos rasterizadores)
    const yw = this.yaw + 7e-4, pt = this.pitch + 7e-4;
    this.cam.lookAt(V.set(Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)));
    this.cam.updateMatrixWorld();
    this.animMarcas = this.ubicarMarcas(w, h, ahora);
    this.r.render(this.scene, this.cam);
    this.dib = { yaw: this.yaw, pitch: this.pitch, fov: this.fov, w, h, transicion: this.transicion };
    this.sucio = false;
  }
  /* aros, etiquetas, retícula y cursor. Devuelve true si algo sigue animándose */
  ubicarMarcas(w, h, ahora) {
    let anim = false;
    const tg = Math.tan(rad(this.fov) / 2), mitad = h / 2;
    // a qué aro apunta el cursor (escritorio) o, en táctil, el que caminaría un doble toque (para mostrar su nombre)
    let ret = null;
    if (this.cursor && !this.mirando && !this.transicion) ret = this.elegirEn(this.cursor[0], this.cursor[1]);
    this.sobre = ret ? ret.p : null;
    this.centro = !this.cursor && !this.transicion ? this.alFrente() : null;
    const entrada = clamp((ahora - (this.tMarcas || 0) - 120) / 450, 0, 1);
    this.puntos.forEach((p, i) => {
      if (p.var) {      // variantes ("Abrir sofá cama"): botón flotante como antes
        const v = V.copy(p.dir).project(this.cam);
        const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !this.transicion;
        p.el.style.opacity = visible ? 1 : 0; p.el.style.pointerEvents = visible ? 'auto' : 'none';
        p.el.style.transform = `translate(${(v.x * .5 + .5) * w}px, ${(-v.y * .5 + .5) * h}px) translate(-50%, -50%)`;
        return;
      }
      const mostrar = !this.transicion || this.cargando === p.key;
      const a = mostrar ? (this.cargando === p.key ? 1 : entrada) : 0;
      if (Math.abs(a - p.a) > .001 || mostrar && a < 1) anim = true;   // sigue dibujando hasta que aparezcan del todo
      p.a = a;
      const hObj = p === this.sobre || this.cargando === p.key ? 1 : 0;
      p.h += (hObj - p.h) * (this.reducido ? 1 : .22); if (Math.abs(hObj - p.h) > .01) anim = true; else p.h = hObj;
      const { borde, disco, aro, onda } = p.g.userData, s = p.r * (1 + .28 * p.h);
      p.g.visible = a > .01; p.g.scale.setScalar(s);
      aro.material.color.copy(BLANCO).lerp(ORO, p.h); aro.material.opacity = .95 * a;
      disco.material.color.copy(BLANCO).lerp(ORO, p.h); disco.material.opacity = (.16 + .26 * p.h) * a;
      borde.material.opacity = .22 * a;
      if (!this.reducido && a > .01) {
        const f = (ahora / 1000 * .55 + i * .27) % 1;
        onda.visible = true; onda.scale.setScalar(1 + .8 * f); onda.material.color.copy(aro.material.color); onda.material.opacity = .55 * (1 - f) * a;
        anim = true;
      } else onda.visible = false;
      // en pantalla: centro y radios de la elipse del aro (para el clic, la etiqueta y el progreso)
      const dist = p.g.position.length();
      V.copy(p.g.position).project(this.cam);
      p.vis = a > .5 && V.z < 1 && Math.abs(V.x) < 1.15 && Math.abs(V.y) < 1.15;
      p.sx = (V.x * .5 + .5) * w; p.sy = (-V.y * .5 + .5) * h;
      p.sr = s / dist / tg * mitad; p.ry = p.sr * ALTO / dist;
      const el = p.el;
      el.style.transform = `translate(${p.sx}px, ${p.sy}px) translate(-50%, -50%)`;
      el.style.opacity = p.vis || this.cargando === p.key ? 1 : 0;
      el.style.setProperty('--ry', Math.max(p.ry, 10).toFixed(1) + 'px');
      el.style.setProperty('--rx', Math.max(p.sr, 14).toFixed(1) + 'px');
      el.classList.toggle('on', (p === this.sobre || p === this.centro) && p.sy < h - 110 && p.sy > 90);   // no bajo la barra ni la cabecera
      const carga = this.cargando === p.key;
      el.classList.toggle('cargando', carga);
      if (carga) { el.style.setProperty('--prog', ((this.cargaProm && this.cargaProm.n) || 0) / 6); anim = true; }
    });
    // retícula: sigue al cursor sobre el piso (debajo del horizonte) y se "fija" si un clic ahí caminaría
    const R = this.ret, fija = !!ret;
    let ver = false;
    if (this.cursor && !this.mirando && !this.transicion && this.puntos.some(p => !p.var)) {   // sin enlaces (vista aérea) no hay retícula
      const ray = V2.set(this.cursor[0] / w * 2 - 1, -(this.cursor[1] / h) * 2 + 1, .5).unproject(this.cam).normalize();
      if (ray.y < -.06) {
        ver = true;
        R.position.copy(ray).multiplyScalar(ALTO / -ray.y); R.scale.setScalar(.24);
        const { borde, disco, aro, onda } = R.userData;     // retícula: aro fino; fijada = dorada con punto al centro
        aro.material.color.copy(fija ? ORO : BLANCO); aro.material.opacity = fija ? .95 : .6;
        disco.material.opacity = 0; borde.material.opacity = fija ? .25 : .15;
        onda.material.color.copy(ORO); onda.material.opacity = fija ? .95 : 0;
      }
    }
    R.visible = ver && !(ret && ret.aro);    // sobre un aro, el aro mismo hace de retícula
    this.r.domElement.style.cursor = this.mirando ? '' : ret ? 'pointer' : '';
    return anim;
  }
}
const rad = g => g * Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const normal = a => Math.atan2(Math.sin(a), Math.cos(a));
/* tween de GSAP como promesa que también se resuelve si lo cancelan (killTweensOf), para no quedar colgada */
const animar = (obj, vars) => new Promise(res => { window.gsap.to(obj, { ...vars, onComplete: res, onInterrupt: res }); });

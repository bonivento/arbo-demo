/* =====================================================================
   MAQUETA 3D DE LA TORRE 2 (en vivo, Three.js)
   La Torre 2 no tiene plano CAD ni renders de Blender: el piso se arma con
   los renders oficiales de cada apartamento (la misma distribución de
   VistaPiso), apoyados sobre la losa, y los muros se levantan en 3D a partir
   de assets/maqueta/t2/muros.json (herramientas/t2-muros.mjs).
   Misma interfaz que VistaPiso: mostrar, marcar, resaltar, centroEnPantalla,
   onElegir, onHover. Se arrastra para girar.
   ===================================================================== */
import { UNIDADES, ESTADO, area } from './planta.js';

const PX_M = 48;                         // escala del esquema de VistaPiso (px por metro)
const RUTA = 'assets/planos/render/';
const ALTO_MURO = 1.15;                  // m: muros "cortados" como en una maqueta de arquitecto
const LOSA = 0.32;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TINTE = { disponible: [1, 1, 1], reservado: [1, .9, .72], vendido: [.6, .62, .64] };
const NOCHE = [.42, .47, .58];

function hayWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export class VistaMaqueta2 {
  constructor(raiz, piso) {
    this.raiz = raiz; this.piso = piso;
    this.el = document.createElement('div'); this.el.className = 'm2';
    this.el.innerHTML = '<canvas class="m2__gl"></canvas><div class="m2__pins"></div><p class="m2__pista">Arrastra para girar la maqueta</p>';
    raiz.querySelector('.vp__escena').appendChild(this.el);
    this.cv = this.el.querySelector('canvas'); this.capaPins = this.el.querySelector('.m2__pins');
    this.onElegir = null; this.onHover = null;
    this.ok = hayWebGL();
    this.activo = false; this.hov = null; this.sel = null;
    this.vista = { az: 0, pol: 52, d: 40 };       // grados / metros
    this.listo = this.ok ? fetch('assets/maqueta/t2/muros.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('sin muros.json'))))
      .then((j) => { this.muros = j; }).catch((e) => { console.warn('[maqueta T2]', e.message); this.ok = false; }) : Promise.resolve();
    addEventListener('resize', () => this.activo && this.ajustar());
  }

  /* ---------------- escena (una sola vez: todos los pisos tipo son iguales) ---------------- */
  async construir() {
    if (this.escena) return;
    const THREE = this.T = await import('three');
    await this.piso.cargarEscalas();
    const piezas = this.piso.piezas(2), L = this.piso.t2;
    const m = (px) => px / PX_M;
    this.W = m(L.ancho); this.H = m(L.alto);
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const esc = this.escena = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(28, 1, .5, 400);
    this.centro = new THREE.Vector3(this.W / 2, 0, this.H / 2);

    // luz: cielo cálido + sol de tarde con sombras suaves
    esc.add(new THREE.HemisphereLight(0xfff4e6, 0x8a8478, 2.1));
    const sol = this.sol = new THREE.DirectionalLight(0xffe2bf, 1.55);
    sol.position.set(this.W / 2 - 14, 22, this.H / 2 + 10); sol.target.position.copy(this.centro);
    sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = .02;
    const sc = sol.shadow.camera; sc.left = -this.W * .62; sc.right = this.W * .62; sc.top = this.H * .9; sc.bottom = -this.H * .9; sc.near = 1; sc.far = 80;
    esc.add(sol, sol.target);

    // losa con canto, núcleos y circulación
    const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
    const canto = mat(0x9e8f7a), cara = mat(0xe8dfd2);
    const losa = new THREE.Mesh(new THREE.BoxGeometry(m(L.ancho - 20), LOSA, m(L.alto - 60)), [canto, canto, cara, canto, canto, canto]);
    losa.position.set(this.W / 2, -LOSA / 2, this.H / 2); losa.receiveShadow = true; esc.add(losa);
    const nucleo = mat(0xa39b8f);
    for (const x0 of [10, L.ancho - L.nucleo]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(m(L.nucleo - 10), ALTO_MURO, m(L.alto - 60)), nucleo);
      b.position.set(m(x0 + (L.nucleo - 10) / 2), ALTO_MURO / 2, this.H / 2); b.castShadow = b.receiveShadow = true; esc.add(b);
    }
    const corr = new THREE.Mesh(new THREE.PlaneGeometry(m(L.ancho - L.nucleo * 2), m(L.corredor)), new THREE.MeshLambertMaterial({ map: this.rotulo(THREE, 'CIRCULACIÓN', m(L.ancho - L.nucleo * 2) / m(L.corredor)) }));
    corr.rotation.x = -Math.PI / 2; corr.position.set(this.W / 2, .005, m(L.yCorr + L.corredor / 2)); corr.receiveShadow = true; esc.add(corr);

    // apartamentos: el render oficial como piso + muros levantados
    const carga = new THREE.TextureLoader();
    const aniso = r.capabilities.getMaxAnisotropy();
    this.unidades = {};
    await Promise.all(piezas.map(async (p) => {
      const tex = await carga.loadAsync(`${RUTA}${p.r}-a.webp`);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
      const w = m(p.w), h = m(p.h), x = m(p.x), z = m(p.y);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const piso = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: .5 }));
      piso.rotation.x = -Math.PI / 2; piso.position.set(w / 2, .012, h / 2); piso.receiveShadow = true;
      piso.userData.pos = p.pos; g.add(piso);
      const muros = this.muros[p.r];
      let mur = null;
      if (muros && muros.cajas.length) {
        mur = new THREE.Mesh(this.cajas(THREE, muros.cajas, w, h), new THREE.MeshLambertMaterial({ color: 0xf3eee7 }));
        mur.castShadow = mur.receiveShadow = true; g.add(mur);
      }
      esc.add(g);
      // alfa del render para que el cursor solo cuente donde hay apartamento
      const c = document.createElement('canvas'); c.width = 96; c.height = Math.round(96 * p.h / p.w);
      const cx = c.getContext('2d'); cx.drawImage(tex.image, 0, 0, c.width, c.height);
      this.unidades[p.pos] = { pos: p.pos, g, piso, mur, alfa: { d: cx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height },
        centro: new THREE.Vector3(x + w / 2, ALTO_MURO + .5, z + h / 2), color: [1, 1, 1], meta: [1, 1, 1] };
    }));
    this.ray = new THREE.Raycaster();
    this.eventos();
    const bucle = () => { requestAnimationFrame(bucle); if (this.activo) this.cuadro(); };
    requestAnimationFrame(bucle);
  }
  /* las cajas de muros de un render, unidas en una sola malla (5 caras: sin la de abajo) */
  cajas(THREE, cajas, w, h) {
    const pos = [], nor = [], H = ALTO_MURO;
    const cara = (a, b, c, d, n) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) nor.push(...n); };
    for (const [u0, v0, u1, v1] of cajas) {
      const x0 = u0 * w, x1 = u1 * w, z0 = v0 * h, z1 = v1 * h;
      cara([x0, H, z0], [x0, H, z1], [x1, H, z1], [x1, H, z0], [0, 1, 0]);
      cara([x0, 0, z1], [x1, 0, z1], [x1, H, z1], [x0, H, z1], [0, 0, 1]);
      cara([x1, 0, z0], [x0, 0, z0], [x0, H, z0], [x1, H, z0], [0, 0, -1]);
      cara([x1, 0, z1], [x1, 0, z0], [x1, H, z0], [x1, H, z1], [1, 0, 0]);
      cara([x0, 0, z0], [x0, 0, z1], [x0, H, z1], [x0, H, z0], [-1, 0, 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }
  rotulo(THREE, txt, aspecto) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(32, Math.round(1024 / aspecto));
    const x = c.getContext('2d'); x.fillStyle = '#d9cfbf'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = 'rgba(111,99,82,.55)'; x.font = `600 ${Math.round(c.height * .34)}px Manrope, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '6px'; x.fillText(txt, c.width / 2, c.height / 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* ---------------- cámara y encuadre ---------------- */
  vertical() { return innerWidth < innerHeight; }
  azBase() { return this.vertical() ? -90 : -16; }
  pose(v = this.vista) {
    const T = this.T, az = T.MathUtils.degToRad(this.azBase() + v.az), pol = T.MathUtils.degToRad(v.pol);
    this.cam.position.set(this.centro.x + v.d * Math.sin(pol) * Math.sin(az), v.d * Math.cos(pol), this.centro.z + v.d * Math.sin(pol) * Math.cos(az));
    this.cam.up.set(0, 1, 0); this.cam.lookAt(this.centro);
  }
  ajustar() {
    if (!this.r) return;
    const W = innerWidth, H = innerHeight;
    this.r.setSize(W, H, false); this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px';
    this.cam.aspect = W / H; this.cam.clearViewOffset(); this.cam.updateProjectionMatrix();
    const a = this.piso.areaLibre(); this.area = a;
    // distancia que hace caber la losa (ocho esquinas) en el área libre
    const T = this.T, esq = [];
    for (const x of [0, this.W]) for (const z of [0, this.H]) for (const y of [-LOSA, ALTO_MURO * 1.25]) esq.push(new T.Vector3(x, y, z));
    const medir = (d) => {
      this.pose({ ...this.vista, d }); this.cam.updateMatrixWorld();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const p of esq) { const q = p.clone().project(this.cam); const sx = (q.x + 1) / 2 * W, sy = (1 - q.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };
    let d = 40;
    for (let i = 0; i < 4; i++) { const b = medir(d); d *= Math.max(b.w / a.w, b.h / a.h) / .94; }
    this.vista.d = this.dBase = d;
    const b = medir(d);
    this.off = [b.cx - (a.x + a.w / 2), b.cy - (a.y + a.h / 2)];
    this.cam.setViewOffset(W, H, this.off[0], this.off[1], W, H);
    this.pose();
  }

  /* ---------------- cuadro ---------------- */
  cuadro() {
    // colores: estado de venta × (noche para los que no están en foco)
    const foco = this.hov || this.sel;
    for (const u of Object.values(this.unidades)) {
      const id = this.idDe(u.pos), U = UNIDADES[id]; if (!U) continue;
      const t = TINTE[U.estado] || TINTE.disponible;
      const enFoco = !foco || foco === id;
      const brillo = foco === id ? 1.08 : 1;
      for (let i = 0; i < 3; i++) { u.meta[i] = t[i] * (enFoco ? brillo : NOCHE[i]); u.color[i] += (u.meta[i] - u.color[i]) * (reducido ? 1 : .14); }
      u.piso.material.color.setRGB(u.color[0], u.color[1], u.color[2]);
      if (u.mur) u.mur.material.color.setRGB(u.color[0] * .96, u.color[1] * .94, u.color[2] * .91);
      u.g.position.y += ((foco === id ? .35 : 0) - u.g.position.y) * (reducido ? 1 : .16);
    }
    this.pose();
    this.r.render(this.escena, this.cam);
    // etiquetas
    const W = innerWidth, H = innerHeight;
    for (const u of Object.values(this.unidades)) {
      const el = this.pins[u.pos]; if (!el) continue;
      const q = u.centro.clone(); q.y += u.g.position.y; q.project(this.cam);
      el.style.transform = `translate(${((q.x + 1) / 2 * W).toFixed(1)}px, ${((1 - q.y) / 2 * H).toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
  idDe(pos) { return `T2-${String(this.n).padStart(2, '0')}${pos}`; }

  /* ---------------- interacción ---------------- */
  eventos() {
    const cv = this.el;
    let arr = null, movio = false;
    cv.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.m2__pin')) return;
      arr = { x: e.clientX, y: e.clientY, az: this.vista.az, pol: this.vista.pol }; movio = false;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (arr) {
        const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
        if (!movio && Math.hypot(dx, dy) > 5) { movio = true; this.el.classList.add('arrastrando', 'giro'); this.resaltar(null, false); }
        if (movio) {
          this.vista.az = arr.az - dx * .35;
          this.vista.pol = Math.min(68, Math.max(18, arr.pol - dy * .18));
        }
        return;
      }
      if (e.pointerType === 'mouse') { const id = this.tocar(e); if (id !== this.hov) { if (this.hov) this.resaltar(this.hov, false); if (id) this.resaltar(id, true); } }
    });
    const soltar = (e) => {
      if (!arr) return;
      if (!movio) { const id = this.tocar(e); if (id && this.onElegir) this.onElegir(id); }
      arr = null; this.el.classList.remove('arrastrando');
    };
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', () => { arr = null; this.el.classList.remove('arrastrando'); });
    cv.addEventListener('pointerleave', (e) => { if (!arr && e.pointerType === 'mouse' && this.hov) this.resaltar(this.hov, false); });
  }
  /* apartamento bajo el cursor (solo donde el render tiene alfa) */
  tocar(e) {
    const T = this.T, r = this.cv.getBoundingClientRect();
    const v = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hits = this.ray.intersectObjects(Object.values(this.unidades).flatMap((u) => [u.piso, u.mur].filter(Boolean)), false);
    for (const h of hits) {
      const u = Object.values(this.unidades).find((q) => q.piso === h.object || q.mur === h.object); if (!u) continue;
      if (h.object === u.piso && h.uv) {
        const a = u.alfa, px = Math.min(a.w - 1, Math.floor(h.uv.x * a.w)), py = Math.min(a.h - 1, Math.floor((1 - h.uv.y) * a.h));
        if (a.d[(py * a.w + px) * 4 + 3] < 100) continue;
      }
      return UNIDADES[this.idDe(u.pos)] ? this.idDe(u.pos) : null;
    }
    return null;
  }

  /* ---------------- interfaz de VistaPiso ---------------- */
  async mostrar(t, n, { seleccion = null } = {}) {
    this.n = n;
    await this.construir();
    this.activo = true;
    // etiquetas del piso
    let h = '';
    for (const pos of Object.keys(this.unidades).sort()) {
      const id = this.idDe(pos), U = UNIDADES[id]; if (!U) continue; const E = ESTADO[U.estado];
      h += `<button class="m2__pin ${U.estado}" data-id="${id}" data-pos="${pos}" aria-label="Apartamento ${U.num}, ${U.tipo.nombre}, ${E.txt}"><span><i style="background:${E.col}"></i>${U.num}</span><small>${U.tipo.tipo} · ${Math.round(area(U))} m²</small></button>`;
    }
    this.capaPins.innerHTML = h;
    this.pins = {};
    this.capaPins.querySelectorAll('.m2__pin').forEach((b) => {
      this.pins[b.dataset.pos] = b;
      b.addEventListener('click', () => this.onElegir && this.onElegir(b.dataset.id));
      b.addEventListener('pointerenter', () => this.resaltar(b.dataset.id, true));
      b.addEventListener('pointerleave', () => this.resaltar(b.dataset.id, false));
    });
    for (const u of Object.values(this.unidades)) { const U = UNIDADES[this.idDe(u.pos)]; const c = (U && TINTE[U.estado]) || TINTE.disponible; u.color = [...c]; }
    this.raiz.querySelector('.vp__tit').innerHTML = `<small>Torre ${t} · Etapa 2</small><b>Piso <i>${n}</i></b>`;
    this.marcar(seleccion);
    const primera = !this.yaVisto; this.yaVisto = true;
    this.vista.az = 0; this.vista.pol = 52;
    this.ajustar();
    if (primera && !reducido && window.gsap) {
      // la cámara baja desde arriba hasta la vista de maqueta
      const d = this.vista.d; Object.assign(this.vista, { pol: 22, d: d * 1.25, az: 14 });
      gsap.to(this.vista, { pol: 52, d, az: 0, duration: 1.5, ease: 'power3.out' });
    }
    this.cuadro();
  }
  ocultar() { this.activo = false; }
  resaltar(id, on) {
    const nuevo = on ? id : (this.hov === id ? null : this.hov);
    if (nuevo === this.hov && on) return;
    this.hov = nuevo;
    this.capaPins.querySelectorAll('.m2__pin').forEach((e) => e.classList.toggle('hover', e.dataset.id === this.hov));
    this.el.classList.toggle('con-hov', !!this.hov);
    this.cv.style.cursor = this.hov ? 'pointer' : '';
    this.onHover && this.onHover(this.hov);
  }
  marcar(id) {
    this.sel = id;
    this.capaPins.querySelectorAll('.m2__pin').forEach((e) => e.classList.toggle('sel', e.dataset.id === id));
  }
  centroEnPantalla(id) {
    const u = this.unidades && Object.values(this.unidades).find((q) => this.idDe(q.pos) === id);
    if (!u) return [innerWidth / 2, innerHeight / 2];
    const q = u.centro.clone(); q.y = .4; q.project(this.cam);
    return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight];
  }
}

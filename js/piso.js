/* =====================================================================
   VISTA DE PISO: el piso completo armado con los renders oficiales de cada
   apartamento, a escala real y en su posición del plano.
   - Modo "plano": vista cenital.
   - Modo "maqueta": la misma pieza inclinada en 3D, como una maqueta física.
   ===================================================================== */
import { PLANTA, UNIDADES, ESTADO, area } from './planta.js';

const PX_M = 48;                       // escala del plano arquitectónico (px por metro)
const RUTA = 'assets/planos/render/';

/* Render por posición. rot: 0 | 180 ; espejo: voltear en vertical (C ← C1) */
const PIEZAS = {
  1: {
    '01': { r: 'T1-A' }, '02': { r: 'T1-B1' }, '03': { r: 'T1-B1' }, '04': { r: 'T1-B1' }, '05': { r: 'T1-C1' },
    '06': { r: 'T1-C1', espejo: true }, '07': { r: 'T1-B1', rot: 180 }, '08': { r: 'T1-B1', rot: 180 }, '09': { r: 'T1-B1', rot: 180 },
    '10': { r: 'T1-D1' }, '11': { r: null },
  },
  2: {
    '01': { r: 'T2-C' }, '02': { r: 'T2-B1' }, '03': { r: 'T2-B' }, '04': { r: 'T2-A' },
    '05': { r: 'T2-E' }, '06': { r: 'T2-D1' }, '07': { r: 'T2-D' }, '08': { r: 'T2-C1' },
  },
};
/* Torre 2: no hay plano arquitectónico → se arma en fila según los renders (esquema) */
const FILAS_T2 = { arriba: ['01', '02', '03', '04'], abajo: ['08', '07', '06', '05'] };

const bbox = pts => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
const ptsStr = p => p.map(q => q.join(',')).join(' ');

export class VistaPiso {
  constructor(raiz) {
    this.el = raiz;
    this.escena = raiz.querySelector('.vp__escena');
    this.mesa = raiz.querySelector('.vp__mesa');
    this.modo = innerWidth < innerHeight ? 'plano' : 'maqueta';   // en celular vertical abre en plano
    this.escala = null;
    this.onElegir = null; this.onHover = null;
    raiz.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => this.cambiarModo(b.dataset.modo)));
    this.cambiarModo(this.modo, false);
    addEventListener('resize', () => this.el.classList.contains('on') && this.ajustar());
    // leve paralaje en modo maqueta
    this.escena.addEventListener('pointermove', ev => {
      if (this.modo !== 'maqueta' || matchMedia('(pointer: coarse)').matches) return;
      const r = this.escena.getBoundingClientRect();
      this.par = [((ev.clientX - r.left) / r.width - .5), ((ev.clientY - r.top) / r.height - .5)];
      this.aplicarTransform();
    });
    this.escena.addEventListener('pointerleave', () => { this.par = [0, 0]; this.aplicarTransform(); });
    this.par = [0, 0];
  }
  /* escala de cada render (px por metro) calculada con su área oficial */
  async cargarEscalas() {
    if (this.esc) return this.esc;
    this.esc = await (await fetch(RUTA + 'escala.json')).json();
    return this.esc;
  }
  /* rectángulo de cada pieza en coordenadas del plano */
  piezas(t) {
    const P = PLANTA[t], E = this.esc, out = [];
    if (t === 1) {
      for (const u of P.unidades) {
        const def = PIEZAS[1][u.pos]; const [x0, y0, x1, y1] = bbox([...u.poly, ...u.balc]);
        const arriba = y1 <= 500;
        if (!def.r) { out.push({ pos: u.pos, r: null, poly: u.poly, balc: u.balc, caja: [x0, y0, x1, y1] }); continue; }
        const e = E[def.r]; const w = e.w / e.pxm * PX_M, h = e.h / e.pxm * PX_M;
        const cx = (x0 + x1) / 2;
        const y = arriba ? 495 - h : 575;      // la entrada toca el corredor
        out.push({ pos: u.pos, r: def.r, rot: def.rot || 0, espejo: !!def.espejo, x: cx - w / 2, y, w, h });
      }
    } else {
      // Torre 2: piezas en fila con muros compartidos (−0,2 m) y núcleos en los extremos
      const sol = .2 * PX_M, nucleo = 3.4 * PX_M, corredor = 1.7 * PX_M;
      const medir = pos => { const e = E[PIEZAS[2][pos].r]; return { w: e.w / e.pxm * PX_M, h: e.h / e.pxm * PX_M }; };
      const anchoFila = fila => fila.reduce((s, p) => s + medir(p).w - sol, 0) + sol;
      const ancho = Math.max(anchoFila(FILAS_T2.arriba), anchoFila(FILAS_T2.abajo));
      const altoArr = Math.max(...FILAS_T2.arriba.map(p => medir(p).h));
      const yCorr = 40 + altoArr;
      for (const [nombre, fila] of Object.entries(FILAS_T2)) {
        let x = nucleo + (ancho - anchoFila(fila)) / 2;
        for (const pos of fila) {
          const m = medir(pos); const def = PIEZAS[2][pos];
          const y = nombre === 'arriba' ? yCorr - m.h : yCorr + corredor;
          out.push({ pos, r: def.r, rot: 0, espejo: false, x, y, w: m.w, h: m.h });
          x += m.w - sol;
        }
      }
      this.t2 = { ancho: ancho + nucleo * 2, yCorr, corredor, nucleo, alto: yCorr + corredor + Math.max(...FILAS_T2.abajo.map(p => medir(p).h)) + 40 };
    }
    return out;
  }
  async mostrar(t, n, { seleccion = null } = {}) {
    await this.cargarEscalas();
    this.t = t; this.n = n;
    const piezas = this.piezas(t);
    let W, H;
    if (t === 1) { W = PLANTA[1].w; H = PLANTA[1].h; } else { W = this.t2.ancho; H = this.t2.alto; }
    this.W = W; this.H = H;
    this.mesa.style.width = W + 'px'; this.mesa.style.height = H + 'px';
    // losa (base de la maqueta)
    let losa;
    if (t === 1) {
      const P = PLANTA[1];
      const formas = [...P.unidades.map(u => u.poly), ...P.unidades.map(u => u.balc), ...P.nucleos, P.corredor];
      losa = `<svg class="vp__losa" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <g class="sombra">${formas.map(p => `<polygon points="${ptsStr(p)}"/>`).join('')}</g>
        <g class="base">${formas.map(p => `<polygon points="${ptsStr(p)}"/>`).join('')}</g>
        <g class="nucleo">${P.nucleos.map(p => `<polygon points="${ptsStr(p)}"/>`).join('')}</g>
        <polygon class="corredor" points="${ptsStr(P.corredor)}"/>
        <text x="${(P.corredor[0][0] + P.corredor[1][0]) / 2}" y="${(P.corredor[0][1] + P.corredor[2][1]) / 2 + 9}" class="rotulo">CIRCULACIÓN</text>
      </svg>`;
    } else {
      const { ancho, yCorr, corredor, nucleo, alto } = this.t2;
      const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${c}"/>`;
      losa = `<svg class="vp__losa" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <g class="sombra">${r(10, 30, ancho - 20, alto - 60, '')}</g>
        <g class="base">${r(10, 30, ancho - 20, alto - 60, '')}</g>
        <g class="nucleo">${r(10, 30, nucleo - 10, alto - 60, '')}${r(ancho - nucleo, 30, nucleo - 10, alto - 60, '')}</g>
        ${r(nucleo, yCorr, ancho - nucleo * 2, corredor, 'corredor')}
        <text x="${ancho / 2}" y="${yCorr + corredor / 2 + 9}" class="rotulo">CIRCULACIÓN</text>
      </svg>`;
    }
    // piezas
    let html = '', pins = '';
    for (const p of piezas) {
      const id = `T${t}-${String(n).padStart(2, '0')}${p.pos}`; const U = UNIDADES[id]; if (!U) continue;
      const E = ESTADO[U.estado];
      let cx, cy;
      if (p.r) {
        const tr = p.rot === 180 ? 'rotate(180deg)' : p.espejo ? 'scaleY(-1)' : 'none';
        html += `<button class="vp__u ${U.estado}" data-id="${id}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px" aria-label="Apartamento ${U.num}, ${U.tipo.nombre}, ${E.txt}">
          <img src="${RUTA}${p.r}-a.webp" alt="" draggable="false" style="transform:${tr}" /></button>`;
        cx = p.x + p.w / 2; cy = p.y + p.h / 2;
      } else {
        // sin render oficial: pieza dibujada con su forma real
        const [x0, y0, x1, y1] = p.caja;
        html += `<button class="vp__u vp__u--esq ${U.estado}" data-id="${id}" style="left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px" aria-label="Apartamento ${U.num}, ${U.tipo.nombre}, ${E.txt}">
          <svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="100%" height="100%"><polygon class="balc" points="${ptsStr(p.balc)}"/><polygon class="cuerpo" points="${ptsStr(p.poly)}"/>
          <text x="${(x0 + x1) / 2}" y="${(y0 + y1) / 2 + 70}" class="esq-t">Tipo ${U.tipo.tipo}</text><text x="${(x0 + x1) / 2}" y="${(y0 + y1) / 2 + 108}" class="esq-s">${Math.round(area(U))} m² · ${U.tipo.alcobas} alcobas</text></svg></button>`;
        cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
      }
      pins += `<div class="vp__pin ${U.estado}" data-id="${id}" style="left:${cx}px;top:${cy}px"><span><i style="background:${E.col}"></i>${U.num}</span><small>${U.tipo.tipo} · ${Math.round(area(U))} m²</small></div>`;
    }
    // canto de la losa (grosor visible en modo maqueta)
    const formasBase = (losa.match(/<g class="base">([\s\S]*?)<\/g>/) || [, ''])[1];
    const canto = `<svg class="vp__canto" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${formasBase}</svg>`;
    this.mesa.innerHTML = canto + losa + `<div class="vp__uds">${html}</div><div class="vp__pins">${pins}</div>`;
    this.mesa.querySelectorAll('.vp__u').forEach(b => {
      b.addEventListener('click', () => this.onElegir && this.onElegir(b.dataset.id));
      b.addEventListener('pointerenter', () => this.resaltar(b.dataset.id, true));
      b.addEventListener('pointerleave', () => this.resaltar(b.dataset.id, false));
      b.addEventListener('focus', () => this.resaltar(b.dataset.id, true));
      b.addEventListener('blur', () => this.resaltar(b.dataset.id, false));
    });
    this.el.querySelector('.vp__tit').innerHTML = `<small>Torre ${t}${t === 2 ? ' · Etapa 2' : ''}</small><b>Piso <i>${n}</i></b>`;
    this.marcar(seleccion);
    this.ajustar();
  }
  resaltar(id, on) {
    this.mesa.querySelectorAll(`[data-id="${id}"]`).forEach(e => e.classList.toggle('hover', on));
    this.onHover && this.onHover(on ? id : null);
  }
  marcar(id) {
    this.sel = id;
    this.mesa.classList.toggle('con-sel', !!id);
    this.mesa.querySelectorAll('.vp__u, .vp__pin').forEach(e => e.classList.toggle('sel', e.dataset.id === id));
  }
  /* área libre (a la izquierda del panel en escritorio, arriba del panel en celular) */
  areaLibre() {
    const ancho = innerWidth > 900;
    const der = ancho ? (innerWidth > 1180 ? 180 + 410 + 30 : 410 + 40) : 0;
    const arriba = ancho ? 96 : 150, abajo = ancho ? 40 : Math.round(innerHeight * .38) + 84;
    return { x: 24, y: arriba, w: innerWidth - der - 48, h: innerHeight - arriba - abajo };
  }
  /* proyecta en pantalla las 4 esquinas de la losa con la misma perspectiva del CSS */
  proyectar(s, rx, rz, tx, ty) {
    const m = new DOMMatrix().translate(tx + this.W / 2, ty + this.H / 2).scale(s).rotate(rx, 0, 0).rotate(0, 0, rz).translate(-this.W / 2, -this.H / 2);
    const r = this.escena.getBoundingClientRect(); const p = 2600, ox = r.width * .4, oy = r.height * .2;
    return [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map(([x, y]) => {
      const q = m.transformPoint(new DOMPoint(x, y, 0)); const f = p / (p - q.z);
      return [ox + (q.x - ox) * f, oy + (q.y - oy) * f];
    });
  }
  ajustar() {
    const a = this.areaLibre();
    const maqueta = this.modo === 'maqueta';
    const vertical = innerWidth < innerHeight;
    const rx = maqueta ? (vertical ? 30 : 54) : 0, rz = vertical ? (maqueta ? -84 : -90) : (maqueta ? -16 : 0);
    // ajuste iterativo: escala y posición para que la losa proyectada quepa centrada
    let s = Math.min(a.w / this.W, a.h / this.H), tx = a.x + a.w / 2 - this.W / 2, ty = a.y + a.h / 2 - this.H / 2;
    for (let i = 0; i < 6; i++) {
      const pts = this.proyectar(s, rx, rz, tx, ty);
      const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
      const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
      const k = Math.min(a.w / bw, a.h / bh) * .96;
      s *= Math.min(1.6, Math.max(.6, k));
      const p2 = this.proyectar(s, rx, rz, tx, ty);
      const cx = (Math.min(...p2.map(q => q[0])) + Math.max(...p2.map(q => q[0]))) / 2, cy = (Math.min(...p2.map(q => q[1])) + Math.max(...p2.map(q => q[1]))) / 2;
      tx += a.x + a.w / 2 - cx; ty += a.y + a.h / 2 - cy;
    }
    this.escala = s; this.tras = [tx, ty]; this.rot = [rx, rz];
    this.aplicarTransform();
  }
  aplicarTransform() {
    if (!this.escala) return;
    const [tx, ty] = this.tras, s = this.escala;
    const maqueta = this.modo === 'maqueta';
    const rx = maqueta ? this.rot[0] - this.par[1] * 5 : 0, rz = maqueta ? this.rot[1] + this.par[0] * 6 : this.rot[1];
    this.mesa.style.transform = `translate(${tx}px, ${ty}px) scale(${s}) rotateX(${rx}deg) rotateZ(${rz}deg)`;
    this.mesa.style.setProperty('--rx', rx + 'deg'); this.mesa.style.setProperty('--rz', rz + 'deg');
    this.mesa.style.setProperty('--s', 1 / s);
  }
  cambiarModo(m, ajustar = true) {
    this.modo = m;
    this.el.classList.toggle('plano', m === 'plano');
    this.el.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === m));
    if (ajustar && this.W) this.ajustar();
  }
  /* centro de una pieza en pantalla (para volar hacia ella) */
  centroEnPantalla(id) {
    const b = this.mesa.querySelector(`.vp__u[data-id="${id}"]`); if (!b) return [innerWidth / 2, innerHeight / 2];
    const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
  }
}

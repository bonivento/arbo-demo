// Maqueta 3D del piso tipo de Costa Serrana, hecha en código a partir del plano arquitectónico (planta.pdf, escala 1:100).
//
// Entrada: el PDF renderizado a 2.5× (entrada/planta-piso3.png, de pdf2png) y los textos del plano con su posición
// (planta-textos.json, de planta-textos.mjs). Salida: public/modelos/tipo-2048.glb, tipo-4096.glb y tipo.json (poses).
//
// Cómo se arma, sin Blender:
//   - el plano es CAD a color: los muros son líneas verdes, las columnas tienen contorno rojo, los ventanales son cian;
//     cada color se vuelve una máscara y la máscara se vuelve volumen (rectángulos fusionados, extruidos);
//   - la losa es la huella del edificio (todo lo dibujado, cerrado); el borde sin muro lleva baranda de vidrio;
//   - los muebles salen de los rótulos del plano: cama en cada ALCOBA, sofá en cada SALA, jacuzzi en cada HIDROMASAJE;
//   - la luz se hornea: el piso lleva una textura con oclusión y sombra del sol (calculadas sobre el mapa de alturas)
//     y los volúmenes, color por vértice con el sol de la tarde. El sitio dibuja todo sin luz (MeshBasicMaterial).
//
// Uso: node fonte/costa-serrana-herramientas/modelo-piso.mjs entrada/planta-piso3.png fonte/costa-serrana-herramientas/planta-textos.json public/modelos
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [PNG, TEXTOS, SAIDA = 'public/modelos'] = process.argv.slice(2);
const T0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);

// ---------- recorte y escala ----------
const X0 = 1800, Y0 = 1370, X1 = 4680, Y1 = 2870; // el piso en el png (el mismo recorte del corte 2D)
const CW = X1 - X0, CH = Y1 - Y0;
const PXM = 2.5 / 0.0352778; // píxeles por metro: 1 pt del PDF a 1:100 = 3.528 cm
const G = 2; // celda de la malla, en píxeles (2.8 cm)
const GW = CW / G, GH = CH / G;
const ALT_MURO = 2.45, ALT_LAJE = 0.28, ALT_GUARDA = 1.05;
const m2px = (m) => m * PXM;
// coordenadas: x a la derecha, y arriba, z hacia el frente (abajo en el plano); el centro del recorte en el origen
const mx = (px) => (px - CW / 2) / PXM;
const mz = (py) => (py - CH / 2) / PXM;

const { data: RGB } = await sharp(PNG).extract({ left: X0, top: Y0, width: CW, height: CH }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const textos = JSON.parse(fs.readFileSync(TEXTOS, 'utf8')).map((t) => ({ ...t, cx: t.x + t.w / 2 - X0, cy: t.y - t.h / 2 - Y0 }));
log('plano', CW, 'x', CH, 'px =', (CW / PXM).toFixed(1), 'x', (CH / PXM).toFixed(1), 'm');

// ---------- máscaras y morfología ----------
const N = CW * CH;
const mascara = (f) => {
  const m = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 3) m[i] = f(RGB[p], RGB[p + 1], RGB[p + 2]) ? 1 : 0;
  return m;
};
/** dilatación (modo 'd') o erosión (modo 'e') con un cuadrado de lado 2r+1, separable con sumas acumuladas */
function morf(m, w, h, r, modo) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  const lado = 2 * r + 1;
  const linha = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) linha[x + 1] = linha[x] + m[y * w + x];
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r), b = Math.min(w, x + r + 1);
      const s = linha[b] - linha[a];
      tmp[y * w + x] = modo === 'd' ? (s > 0 ? 1 : 0) : s === b - a && b - a === lado ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) linha[y + 1] = linha[y] + tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r), b = Math.min(h, y + r + 1);
      const s = linha[b] - linha[a];
      out[y * w + x] = modo === 'd' ? (s > 0 ? 1 : 0) : s === b - a && b - a === lado ? 1 : 0;
    }
  }
  return out;
}
const fecha = (m, r, w = CW, h = CH) => morf(morf(m, w, h, r, 'd'), w, h, r, 'e');
const abre = (m, r, w = CW, h = CH) => morf(morf(m, w, h, r, 'e'), w, h, r, 'd');
/** componentes conexos (4-vecinos): devuelve rótulos y áreas */
function componentes(m, w, h) {
  const rot = new Int32Array(w * h).fill(-1);
  const areas = [];
  const pilha = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || rot[i] >= 0) continue;
    const id = areas.length;
    let n = 0, topo = 0;
    pilha[topo++] = i;
    rot[i] = id;
    while (topo) {
      const k = pilha[--topo];
      n++;
      const x = k % w, y = (k / w) | 0;
      const viz = [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1];
      for (const v of viz) if (v >= 0 && m[v] && rot[v] < 0) { rot[v] = id; pilha[topo++] = v; }
    }
    areas.push(n);
  }
  return { rot, areas };
}
const filtra = (m, w, h, ok) => {
  const { rot, areas } = componentes(m, w, h);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (rot[i] >= 0 && ok(areas[rot[i]], rot[i])) out[i] = 1;
  return out;
};
/** lo que no se alcanza desde el borde andando por lo que no es `m` */
function interior(m, w, h) {
  const fora = new Uint8Array(w * h);
  const pilha = [];
  for (let x = 0; x < w; x++) pilha.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) pilha.push(y * w, y * w + w - 1);
  while (pilha.length) {
    const k = pilha.pop();
    if (fora[k] || m[k]) continue;
    fora[k] = 1;
    const x = k % w, y = (k / w) | 0;
    if (x > 0) pilha.push(k - 1);
    if (x < w - 1) pilha.push(k + 1);
    if (y > 0) pilha.push(k - w);
    if (y < h - 1) pilha.push(k + w);
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = fora[i] ? 0 : 1;
  return out;
}
const ou = (a, b) => a.map((v, i) => v | b[i]);
const e_ = (a, b) => a.map((v, i) => v & b[i]);
const nao = (a) => a.map((v) => 1 - v);

const verde = mascara((r, g, b) => g > 140 && g - Math.max(r, b) > 45);
const vermelho = mascara((r, g, b) => r > 150 && r - Math.max(g, b) > 60);
const ciano = mascara((r, g, b) => g > 150 && b > 150 && r < Math.min(g, b) - 45);
const tinta = mascara((r, g, b) => Math.min(r, g, b) < 225);
const azul = mascara((r, g, b) => b > 150 && b - r > 80 && b - g > 25); // textos y cotas (no van al piso)
const cinza = mascara((r, g, b) => Math.max(r, g, b) < 215 && Math.max(r, g, b) - Math.min(r, g, b) < 28);
log('máscaras');

// muros: las dos líneas de cada muro se cierran en un volumen
const muros = filtra(fecha(verde, 6), CW, CH, (a) => a > m2px(1) ** 2 * 0.06);
// columnas: el interior de cada contorno rojo (de 0.03 a 3 m²), más el contorno
const contornoR = fecha(vermelho, 2);
const furos = e_(interior(contornoR, CW, CH), nao(contornoR));
const colunas = morf(filtra(furos, CW, CH, (a) => a > m2px(1) ** 2 * 0.03 && a < m2px(1) ** 2 * 3), CW, CH, 3, 'd');
log('muros y columnas');

// losa: la huella de todo lo dibujado; columna por columna se llenan los huecos menores de 4 m (el pasillo entre las alas)
let laje = abre(interior(fecha(e_(tinta, nao(azul)), 12), CW, CH), 18);
laje = filtra(laje, CW, CH, (a) => a > m2px(1) ** 2 * 6);
for (let x = 0; x < CW; x++) {
  let ult = -1;
  for (let y = 0; y < CH; y++) {
    if (!laje[y * CW + x]) continue;
    if (ult >= 0 && y - ult > 1 && y - ult < m2px(4)) for (let k = ult + 1; k < y; k++) laje[k * CW + x] = 1;
    ult = y;
  }
}
laje = ou(laje, e_(ou(muros, colunas), morf(laje, CW, CH, 4, 'd')));
const muros2 = e_(muros, laje); muros.set(muros2);
// ventanales y puertas corredizas: lo cian a menos de 0.6 m del borde de la losa (la fachada), sin muros
const fachadaPerto = e_(morf(nao(laje), CW, CH, Math.round(m2px(0.6)), 'd'), laje);
const vidros = filtra(e_(e_(fecha(ciano, 3), fachadaPerto), nao(ou(muros, colunas))), CW, CH, (a) => a > m2px(1) ** 2 * 0.01);
// balcones (sombreado gris denso) para el color del piso
const balcao = e_(filtra(abre(fecha(e_(cinza, nao(azul)), 7), 14), CW, CH, (a) => a > m2px(1) ** 2 * 1.2), laje);
log('losa y balcones');

// ---------- muebles, desde los rótulos ----------
const moveis = []; // { x0, z0, x1, z1, y0, y1, cor, mat, redondo }
const muroEm = (px, py) => px < 0 || py < 0 || px >= CW || py >= CH || muros[(py | 0) * CW + (px | 0)] || colunas[(py | 0) * CW + (px | 0)] || !laje[(py | 0) * CW + (px | 0)];
/** distancia (px) hasta el muro en la dirección (dx, dy), hasta `max` */
function ateMuro(px, py, dx, dy, max) {
  for (let d = 0; d < max; d++) if (muroEm(px + dx * d, py + dy * d)) return d;
  return max;
}
/** el rectángulo (px) está libre de muros */
function livre(x0, y0, x1, y1) {
  for (let y = Math.floor(y0); y < y1; y += 2) for (let x = Math.floor(x0); x < x1; x += 2) if (muroEm(x, y)) return false;
  return true;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** apoya en el muro más cercano un mueble de `larg` (a lo largo del muro) × `prof` (hacia el cuarto), en metros */
function apoia(px, py, larg, prof, folga = 0.05) {
  const L = m2px(larg), P = m2px(prof), F = m2px(folga);
  const ords = DIRS.map(([dx, dy]) => ({ dx, dy, d: ateMuro(px, py, dx, dy, m2px(3.2)) })).sort((a, b) => a.d - b.d);
  for (const { dx, dy, d } of ords) {
    if (d >= m2px(3.2)) continue;
    // la pared queda en (px + dx*d); el mueble va de la pared hacia adentro
    const wx = px + dx * (d - F), wy = py + dy * (d - F);
    let r;
    if (dx) r = { x0: Math.min(wx, wx - dx * P), x1: Math.max(wx, wx - dx * P), y0: py - L / 2, y1: py + L / 2 };
    else r = { y0: Math.min(wy, wy - dy * P), y1: Math.max(wy, wy - dy * P), x0: px - L / 2, x1: px + L / 2 };
    // se corre a lo largo de la pared hasta quedar libre
    for (const corre of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
      const c = m2px(corre);
      const q = dx ? { ...r, y0: r.y0 + c, y1: r.y1 + c } : { ...r, x0: r.x0 + c, x1: r.x1 + c };
      if (livre(q.x0, q.y0, q.x1, q.y1)) return { ...q, dx, dy };
    }
  }
  return null;
}
const SRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const caixaPx = (r, y0, y1, cor, mat = 'moveis', extra = {}) => moveis.push({ x0: r.x0, z0: r.y0, x1: r.x1, z1: r.y1, y0, y1, cor: SRGB(cor), mat, ...extra });
/** recorta un pedazo del rectángulo apoyado: `de` y `ate` en metros desde la pared */
function faixa(r, de, ate) {
  const a = m2px(de), b = m2px(ate);
  if (r.dx > 0) return { ...r, x1: r.x1 - a, x0: r.x1 - b };
  if (r.dx < 0) return { ...r, x0: r.x0 + a, x1: r.x0 + b };
  if (r.dy > 0) return { ...r, y1: r.y1 - a, y0: r.y1 - b };
  return { ...r, y0: r.y0 + a, y1: r.y0 + b };
}
let nCamas = 0, nSofas = 0, nBanheiras = 0;
for (const t of textos) {
  if (/^ALCOBA/.test(t.s)) {
    const r = apoia(t.cx, t.cy, 1.6, 2.05);
    if (!r) continue;
    caixaPx(r, 0, 0.46, '#efebe3');
    caixaPx(faixa(r, 0.62, 2.05), 0.46, 0.5, '#a7b096'); // manta
    caixaPx(faixa(r, 0.12, 0.5), 0.46, 0.58, '#f6f3ee'); // almohadas
    caixaPx(faixa(r, 0, 0.08), 0, 1.05, '#c8ad86'); // cabecera de madera
    nCamas++;
  } else if (t.s === 'SALA' || t.s === 'SALON') {
    let r = null;
    for (const [ox, oy] of [[0, 0], [0, 0.6], [0, -0.6], [0.6, 0], [-0.6, 0], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]]) {
      r = apoia(t.cx + m2px(ox), t.cy + m2px(oy), 1.9, 0.85);
      if (r) break;
    }
    if (!r) continue;
    caixaPx(r, 0, 0.42, '#d9cfbf');
    caixaPx(faixa(r, 0, 0.22), 0.42, 0.8, '#d2c7b5'); // respaldo
    const tapete = faixa(r, 1.05, 2.55);
    if (livre(tapete.x0, tapete.y0, tapete.x1, tapete.y1)) {
      caixaPx(tapete, 0, 0.012, '#bdb4a5');
      caixaPx(faixa({ ...r, ...shrink(r, 0.55) }, 1.4, 2.0), 0, 0.36, '#b8946a'); // mesa de centro
    }
    nSofas++;
  } else if (t.s === 'HIDROMASAJE') {
    const R = m2px(0.62);
    const lugar = perto(t.cx, t.cy - m2px(0.1), (x, y) => livre(x - R - 4, y - R - 4, x + R + 4, y + R + 4));
    if (!lugar) continue;
    const [jx, jy] = lugar;
    moveis.push({ x0: jx - R, z0: jy - R, x1: jx + R, z1: jy + R, y0: 0, y1: 0.58, cor: SRGB('#f3f2ee'), mat: 'moveis', redondo: true });
    moveis.push({ x0: jx - R * 0.8, z0: jy - R * 0.8, x1: jx + R * 0.8, z1: jy + R * 0.8, y0: 0.5, y1: 0.5, cor: SRGB('#5fa3a3'), mat: 'agua', redondo: true });
    nBanheiras++;
  }
}
/** el punto libre más cercano a (px, py), en espiral, hasta 1.2 m */
function perto(px, py, ok) {
  for (let r = 0; r <= m2px(1.2); r += m2px(0.1)) {
    const n = Math.max(1, Math.round((r / m2px(0.1)) * 6));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
      if (ok(x, y)) return [x, y];
    }
  }
  return null;
}
/** encoge el rectángulo a lo largo de la pared, dejando `frac` del largo */
function shrink(r, frac) {
  if (r.dx) { const c = (r.y0 + r.y1) / 2, l = ((r.y1 - r.y0) * frac) / 2; return { y0: c - l, y1: c + l }; }
  const c = (r.x0 + r.x1) / 2, l = ((r.x1 - r.x0) * frac) / 2;
  return { x0: c - l, x1: c + l };
}
log(`muebles: ${nCamas} camas, ${nSofas} sofás, ${nBanheiras} jacuzzis`);

// ---------- malla de celdas y mapa de alturas ----------
const reduz = (m) => {
  const o = new Uint8Array(GW * GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    let v = 0;
    for (let dy = 0; dy < G && !v; dy++) for (let dx = 0; dx < G && !v; dx++) v = m[(y * G + dy) * CW + x * G + dx];
    o[y * GW + x] = v;
  }
  return o;
};
const gMuros = reduz(muros), gColunas = reduz(colunas), gVidros = reduz(vidros), gLaje = reduz(laje);
const altura = new Float32Array(GW * GH);
for (let i = 0; i < GW * GH; i++) if (gMuros[i] || gColunas[i]) altura[i] = ALT_MURO;
for (const m of moveis) {
  if (m.mat === 'agua') continue;
  const cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2, rx = (m.x1 - m.x0) / 2, rz = (m.z1 - m.z0) / 2;
  for (let y = Math.floor(m.z0 / G); y <= m.z1 / G; y++) for (let x = Math.floor(m.x0 / G); x <= m.x1 / G; x++) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
    if (m.redondo && ((x * G - cx) / rx) ** 2 + ((y * G - cz) / rz) ** 2 > 1) continue;
    altura[y * GW + x] = Math.max(altura[y * GW + x], m.y1);
  }
}

// ---------- luz horneada ----------
// el sol de la tarde, desde la izquierda y el frente, cálido; el cielo, frío
const SOL = (() => { const v = [-0.5, 0.62, 0.6]; const n = Math.hypot(...v); return v.map((c) => c / n); })();
const COR_SOL = [1.0, 0.85, 0.66], COR_CEU = [0.63, 0.68, 0.75];
const K_SOL = 0.62, K_CEU = 0.62;
const elev = Math.asin(SOL[1]);
const sdir = (() => { const h = Math.hypot(SOL[0], SOL[2]); return [SOL[0] / h, SOL[2] / h]; })(); // en el plano (x, z)
const CEL = G / PXM; // metros por celda
const ao = new Float32Array(GW * GH), sombra = new Float32Array(GW * GH);
const ANG = 12, PASSOS = [0.03, 0.06, 0.1, 0.15, 0.22, 0.32, 0.45, 0.62, 0.85, 1.15, 1.5];
const hAt = (x, y) => (x < 0 || y < 0 || x >= GW || y >= GH ? 0 : altura[y * GW + x]);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  const i = y * GW + x;
  if (!gLaje[i] || altura[i] > 0.02) { ao[i] = 1; sombra[i] = 1; continue; }
  let occ = 0;
  for (let a = 0; a < ANG; a++) {
    const th = (a / ANG) * Math.PI * 2, dx = Math.cos(th), dy = Math.sin(th);
    let hor = 0;
    for (const d of PASSOS) {
      const h = hAt(Math.round(x + (dx * d) / CEL), Math.round(y + (dy * d) / CEL));
      if (h > 0) hor = Math.max(hor, Math.atan2(h, d));
    }
    occ += Math.sin(hor);
  }
  ao[i] = 1 - 0.8 * (occ / ANG);
  // sombra: hacia el sol, ¿algo más alto que el rayo?
  let luz = 1;
  for (let d = 0.04; d < ALT_MURO / Math.tan(elev) + 0.1; d += 0.05) {
    const h = hAt(Math.round(x + (sdir[0] * d) / CEL), Math.round(y + (sdir[1] * d) / CEL));
    const hr = d * Math.tan(elev);
    if (h > hr) { luz = Math.min(luz, Math.max(0, 1 - (h - hr) / 0.06)); if (!luz) break; }
  }
  sombra[i] = luz;
}
log('oclusión y sombra');

// textura del piso, en la resolución del plano: color de la zona × luz; las líneas grises del plano (muebles fijos, sanitarios,
// cocinas) quedan apenas marcadas, como en una maqueta impresa
const BASE_INT = SRGB('#ebe4d8'), BASE_BAL = SRGB('#cdc8bf'), BASE_FORA = SRGB('#0f1620');
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
const amostra = (arr, px, py) => {
  // bilineal de la malla de celdas en la posición del píxel
  const gx = Math.min(GW - 1.001, Math.max(0, px / G - 0.5)), gy = Math.min(GH - 1.001, Math.max(0, py / G - 0.5));
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0;
  const a = arr[y0 * GW + x0], b = arr[y0 * GW + x0 + 1], c = arr[(y0 + 1) * GW + x0], d = arr[(y0 + 1) * GW + x0 + 1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
};
const tex = Buffer.alloc(N * 3);
for (let py = 0; py < CH; py++) for (let px = 0; px < CW; px++) {
  const i = py * CW + px;
  let cor;
  if (!laje[i]) cor = BASE_FORA;
  else {
    const base = balcao[i] ? BASE_BAL : BASE_INT;
    const a = amostra(ao, px, py), s = amostra(sombra, px, py);
    const traco = !muros[i] && !azul[i] && cinza[i] ? 0.92 : 1;
    cor = base.map((c, k) => srgb(lin(c) * traco * (K_CEU * COR_CEU[k] * a * 1.25 + K_SOL * COR_SOL[k] * s * SOL[1] * 1.6)));
  }
  for (let k = 0; k < 3; k++) tex[i * 3 + k] = Math.round(Math.min(1, Math.max(0, cor[k])) * 255);
}
log('textura del piso');

// ---------- geometría ----------
class Malha {
  constructor(nome) { this.nome = nome; this.pos = []; this.nor = []; this.cor = []; this.uv = []; this.idx = []; }
  quad(a, b, c, d, n, cores, uvs) {
    const o = this.pos.length / 3;
    for (const [k, p] of [a, b, c, d].entries()) {
      this.pos.push(...p);
      this.nor.push(...n);
      if (cores) this.cor.push(...(Array.isArray(cores[0]) ? cores[k] : cores), 1);
      if (uvs) this.uv.push(...uvs[k]);
    }
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}
/** sombreado de una cara vertical o de la tapa, en lineal: cielo + sol (con oclusión de abajo hacia arriba en los lados) */
const tom = (base, n, ocl = 1) => base.map((c, k) => lin(c) * (K_CEU * COR_CEU[k] * (0.75 + 0.25 * n[1]) * 1.25 * ocl + K_SOL * COR_SOL[k] * Math.max(0, n[0] * SOL[0] + n[1] * SOL[1] + n[2] * SOL[2]) * 1.45));
/** caja de x0..x1, z0..z1 (m), y0..y1: tapa y cuatro lados; los lados oscurecen hacia abajo (contacto con el piso) */
function caixa(m, x0, z0, x1, z1, y0, y1, cor, { tampa = cor, contato = true } = {}) {
  const t = tom(tampa, [0, 1, 0]);
  m.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], t);
  const lados = [
    [[x0, z1], [x1, z1], [0, 0, 1]],
    [[x1, z1], [x1, z0], [1, 0, 0]],
    [[x1, z0], [x0, z0], [0, 0, -1]],
    [[x0, z0], [x0, z1], [-1, 0, 0]],
  ];
  for (const [[ax, az], [bx, bz], n] of lados) {
    const baixo = tom(cor, n, contato ? (y0 <= 0.01 ? 0.62 : 0.85) : 1), alto = tom(cor, n, 1);
    m.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, [baixo, baixo, alto, alto]);
  }
}
/** cilindro (jacuzzi) de radio r, de y0 a y1, con tapa */
function cilindro(m, cx, cz, rx, rz, y0, y1, cor, tampa = true) {
  const S = 28;
  const pt = (a, y) => [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz];
  for (let k = 0; k < S; k++) {
    const a = (k / S) * Math.PI * 2, b = ((k + 1) / S) * Math.PI * 2, am = (a + b) / 2;
    const n = [Math.cos(am), 0, Math.sin(am)];
    if (y1 > y0) m.quad(pt(b, y0), pt(a, y0), pt(a, y1), pt(b, y1), n, [tom(cor, n, 0.7), tom(cor, n, 0.7), tom(cor, n), tom(cor, n)]);
    if (tampa) { const c = tom(cor, [0, 1, 0]); m.quad([cx, y1, cz], pt(b, y1), pt(a, y1), [cx, y1, cz], [0, 1, 0], c); }
  }
}
/** rectángulos fusionados de una máscara de celdas: [x0, y0, x1, y1] (x1/y1 exclusivos) */
function retangulos(g) {
  const usado = new Uint8Array(GW * GH), out = [];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x;
    if (!g[i] || usado[i]) continue;
    let w = 1;
    while (x + w < GW && g[i + w] && !usado[i + w]) w++;
    let h = 1;
    outer: while (y + h < GH) {
      for (let k = 0; k < w; k++) { const j = (y + h) * GW + x + k; if (!g[j] || usado[j]) break outer; }
      h++;
    }
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) usado[yy * GW + xx] = 1;
    out.push([x, y, x + w, y + h]);
  }
  return out;
}
const cx = (gx) => mx(gx * G), cz = (gy) => mz(gy * G);

const mPiso = new Malha('piso'), mLaje = new Malha('laje'), mParedes = new Malha('paredes'), mMoveis = new Malha('moveis'), mVidro = new Malha('vidro'), mAgua = new Malha('agua');
// piso: la tapa de la losa, con la textura (uv = posición en el plano)
for (const [x0, y0, x1, y1] of retangulos(gLaje)) {
  const u0 = (x0 * G) / CW, u1 = (x1 * G) / CW, v0 = (y0 * G) / CH, v1 = (y1 * G) / CH;
  mPiso.quad([cx(x0), 0, cz(y0)], [cx(x0), 0, cz(y1)], [cx(x1), 0, cz(y1)], [cx(x1), 0, cz(y0)], [0, 1, 0], null, [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]);
}
// canto de la losa: las aristas de la huella, en tramos
const COR_LAJE = SRGB('#c9c2b5');
const lajeEm = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && gLaje[y * GW + x];
for (const [dx, dy, n] of [[0, -1, [0, 0, -1]], [0, 1, [0, 0, 1]], [-1, 0, [-1, 0, 0]], [1, 0, [1, 0, 0]]]) {
  const vert = dx !== 0;
  const A = vert ? GW : GH, B = vert ? GH : GW;
  for (let a = 0; a < A; a++) {
    let ini = -1;
    for (let b = 0; b <= B; b++) {
      const x = vert ? a : b, y = vert ? b : a;
      const borda = b < B && lajeEm(x, y) && !lajeEm(x + dx, y + dy);
      if (borda && ini < 0) ini = b;
      if (!borda && ini >= 0) {
        const c0 = tom(COR_LAJE, n, 0.8), c1 = tom(COR_LAJE, n, 1);
        if (vert) {
          const X = cx(a + (dx > 0 ? 1 : 0));
          const za = cz(ini), zb = cz(b);
          const [p, q] = dx > 0 ? [zb, za] : [za, zb];
          mLaje.quad([X, -ALT_LAJE, p], [X, -ALT_LAJE, q], [X, 0, q], [X, 0, p], n, [c0, c0, c1, c1]);
        } else {
          const Z = cz(a + (dy > 0 ? 1 : 0));
          const xa = cx(ini), xb = cx(b);
          const [p, q] = dy > 0 ? [xa, xb] : [xb, xa];
          mLaje.quad([p, -ALT_LAJE, Z], [q, -ALT_LAJE, Z], [q, 0, Z], [p, 0, Z], n, [c0, c0, c1, c1]);
        }
        ini = -1;
      }
    }
  }
}
// muros y columnas
const COR_MURO = SRGB('#f2efe9'), TAMPA_MURO = SRGB('#fbf9f5'), COR_COLUNA = SRGB('#dcd8d1');
for (const [x0, y0, x1, y1] of retangulos(gMuros)) caixa(mParedes, cx(x0), cz(y0), cx(x1), cz(y1), 0, ALT_MURO, COR_MURO, { tampa: TAMPA_MURO });
for (const [x0, y0, x1, y1] of retangulos(e_(gColunas, nao(gMuros)))) caixa(mParedes, cx(x0), cz(y0), cx(x1), cz(y1), 0, ALT_MURO, COR_COLUNA, { tampa: COR_COLUNA });
// ventanales: vidrio entero, con un marco fino abajo y arriba
for (const [x0, y0, x1, y1] of retangulos(gVidros)) {
  caixa(mVidro, cx(x0), cz(y0), cx(x1), cz(y1), 0.04, ALT_MURO - 0.05, [1, 1, 1], { contato: false });
  caixa(mParedes, cx(x0), cz(y0), cx(x1), cz(y1), 0, 0.04, SRGB('#9a9590'));
  caixa(mParedes, cx(x0), cz(y0), cx(x1), cz(y1), ALT_MURO - 0.05, ALT_MURO, SRGB('#9a9590'));
}
// baranda de vidrio: el borde de la losa que no tiene muro, columna ni ventanal cerca
const pertoMuro = morf(ou(ou(gMuros, gColunas), gVidros), GW, GH, 3, 'd');
const gGuarda = new Uint8Array(GW * GH);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  const i = y * GW + x;
  if (!gLaje[i] || pertoMuro[i]) continue;
  if (!lajeEm(x - 1, y) || !lajeEm(x + 1, y) || !lajeEm(x, y - 1) || !lajeEm(x, y + 1)) gGuarda[i] = 1;
}
for (const [x0, y0, x1, y1] of retangulos(gGuarda)) {
  caixa(mVidro, cx(x0), cz(y0), cx(x1), cz(y1), 0, ALT_GUARDA, [1, 1, 1], { contato: false });
  caixa(mParedes, cx(x0), cz(y0), cx(x1), cz(y1), ALT_GUARDA - 0.03, ALT_GUARDA, SRGB('#8f8a84'), { contato: false });
}
// muebles
for (const m of moveis) {
  const x0 = mx(m.x0), x1 = mx(m.x1), z0 = mz(m.z0), z1 = mz(m.z1);
  if (m.mat === 'agua') cilindro(mAgua, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, m.y0, m.y1, m.cor);
  else if (m.redondo) cilindro(mMoveis, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, m.y0, m.y1, m.cor);
  else caixa(mMoveis, x0, z0, x1, z1, m.y0, m.y1, m.cor);
}
log('geometría', { piso: mPiso.idx.length / 3, laje: mLaje.idx.length / 3, paredes: mParedes.idx.length / 3, moveis: mMoveis.idx.length / 3, vidro: mVidro.idx.length / 3 }, 'triángulos');

// ---------- glb ----------
async function glb(arquivo, lado) {
  const png = await sharp(tex, { raw: { width: CW, height: CH, channels: 3 } }).resize(lado, lado / 2, { fit: 'fill', kernel: 'lanczos3' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  const blocos = [], views = [], accessors = [], meshes = [], nodes = [], materials = [];
  let off = 0;
  const pad4 = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
  const view = (buf, target) => {
    const b = pad4(buf);
    views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) });
    blocos.push(b);
    off += b.length;
    return views.length - 1;
  };
  const acc = (arr, tipo, comp, target, mm, normalizado) => {
    const buf = comp === 5125 ? Buffer.from(new Uint32Array(arr).buffer) : comp === 5121 ? Buffer.from(new Uint8Array(arr).buffer) : Buffer.from(new Float32Array(arr).buffer);
    const v = view(buf, target);
    const n = tipo === 'SCALAR' ? 1 : tipo === 'VEC2' ? 2 : tipo === 'VEC3' ? 3 : 4;
    const a = { bufferView: v, componentType: comp, count: arr.length / n, type: tipo, ...(normalizado ? { normalized: true } : {}) };
    if (mm) {
      const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity);
      for (let i = 0; i < arr.length; i++) { min[i % n] = Math.min(min[i % n], arr[i]); max[i % n] = Math.max(max[i % n], arr[i]); }
      Object.assign(a, { min, max });
    }
    accessors.push(a);
    return accessors.length - 1;
  };
  const imgView = view(png);
  const images = [{ bufferView: imgView, mimeType: 'image/jpeg' }];
  const textures = [{ source: 0, sampler: 0 }];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
  for (const m of [mPiso, mLaje, mParedes, mMoveis, mVidro, mAgua]) {
    if (!m.idx.length) continue;
    const attr = { POSITION: acc(m.pos, 'VEC3', 5126, 34962, true) };
    if (m.nome === 'vidro' || m.nome === 'agua') attr.NORMAL = acc(m.nor, 'VEC3', 5126, 34962);
    if (m.cor.length) attr.COLOR_0 = acc(m.cor.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), 'VEC4', 5121, 34962, false, true);
    if (m.uv.length) attr.TEXCOORD_0 = acc(m.uv, 'VEC2', 5126, 34962);
    const mat = { name: m.nome, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true, extensions: { KHR_materials_unlit: {} } };
    if (m.uv.length) mat.pbrMetallicRoughness.baseColorTexture = { index: 0 };
    materials.push(mat);
    meshes.push({ name: m.nome, primitives: [{ attributes: attr, indices: acc(m.idx, 'SCALAR', 5125, 34963), material: materials.length - 1 }] });
    nodes.push({ name: m.nome, mesh: meshes.length - 1 });
  }
  const json = {
    asset: { version: '2.0', generator: 'Costa Serrana · modelo-piso.mjs' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: off }], images, textures, samplers,
  };
  const bin = Buffer.concat(blocos);
  const js = Buffer.from(JSON.stringify(json));
  const jsP = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const total = 12 + 8 + jsP.length + 8 + bin.length;
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8);
  const cj = Buffer.alloc(8); cj.writeUInt32LE(jsP.length, 0); cj.writeUInt32LE(0x4e4f534a, 4);
  const cb = Buffer.alloc(8); cb.writeUInt32LE(bin.length, 0); cb.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(arquivo, Buffer.concat([h, cj, jsP, cb, bin]));
  log(path.basename(arquivo), (total / 1e6).toFixed(2), 'MB');
}
fs.mkdirSync(SAIDA, { recursive: true });
await glb(path.join(SAIDA, 'tipo-2048.glb'), 2048);
await glb(path.join(SAIDA, 'tipo-4096.glb'), 4096);

// ---------- poses de cámara (las mismas cuentas de maquete3d.js) ----------
const QUADRO = [1600, 900], SENSOR = 36, ASP = QUADRO[1] / QUADRO[0];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** punto → píxel del cuadro virtual de 1600×900 */
function projeta(p, pose) {
  const f = norm(sub(pose.alvo, pose.loc)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const d = sub(p, pose.loc), zc = dot(d, f), k = SENSOR / pose.lente;
  const x = dot(d, r) / zc / k, y = dot(d, u) / zc / k;
  return [(x + 0.5 - pose.sx) * QUADRO[0], (0.5 - (y - pose.sy) / ASP) * QUADRO[1]];
}
const bbox = { x: [mx(0), mx(CW)], z: [mz(0), mz(CH)], y: [-ALT_LAJE, ALT_MURO] };
// la huella real (las celdas de la losa), para encuadrar sin aire
let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (gLaje[y * GW + x]) { hx0 = Math.min(hx0, cx(x)); hx1 = Math.max(hx1, cx(x + 1)); hz0 = Math.min(hz0, cz(y)); hz1 = Math.max(hz1, cz(y + 1)); }
const cantos = [];
for (const x of [hx0, hx1]) for (const z of [hz0, hz1]) for (const y of [-ALT_LAJE, ALT_MURO]) cantos.push([x, y, z]);
/** encaja los puntos en el rectángulo `r` (fracción del cuadro) moviendo la distancia y el shift */
function encaixa(pts, az, el, lente, alvo, r) {
  let dist = 60, pose;
  for (let it = 0; it < 60; it++) {
    const loc = [alvo[0] + Math.sin(az) * Math.cos(el) * dist, alvo[1] + Math.sin(el) * dist, alvo[2] + Math.cos(az) * Math.cos(el) * dist];
    pose = { loc, alvo, lente, sx: 0, sy: 0 };
    let ps = pts.map((p) => projeta(p, pose));
    const minX = Math.min(...ps.map((p) => p[0])), maxX = Math.max(...ps.map((p) => p[0]));
    const minY = Math.min(...ps.map((p) => p[1])), maxY = Math.max(...ps.map((p) => p[1]));
    const escala = Math.max((maxX - minX) / ((r.x1 - r.x0) * QUADRO[0]), (maxY - minY) / ((r.y1 - r.y0) * QUADRO[1]));
    dist *= escala ** 0.7;
    // shift: el centro del encuadre en el centro del rectángulo
    pose.sx = ((minX + maxX) / 2 - ((r.x0 + r.x1) / 2) * QUADRO[0]) / QUADRO[0];
    pose.sy = -(((minY + maxY) / 2 - ((r.y0 + r.y1) / 2) * QUADRO[1]) / QUADRO[1]) * ASP;
  }
  return { ...pose, loc: pose.loc.map((v) => +v.toFixed(4)), sx: +pose.sx.toFixed(4), sy: +pose.sy.toFixed(4) };
}
const FOCO = { x0: 0.0313, y0: 0.0661, x1: 0.9688, y1: 0.9344 }; // el mismo del corte 2D (hotspots.json)
const centro = [(hx0 + hx1) / 2, 0.6, (hz0 + hz1) / 2];
const corte = encaixa(cantos, -0.12, (54 * Math.PI) / 180, 50, centro, FOCO);
// de frente: el canto delantero de la losa ocupa el 72% del ancho, centrado (encaja sobre la losa de la fachada)
const frenteMeia = (1 - 0.72) / 2;
const ptsFrente = [];
for (const x of [hx0, hx1]) for (const y of [-ALT_LAJE, ALT_MURO]) ptsFrente.push([x, y, hz1]);
const frente = encaixa(ptsFrente, 0, (9 * Math.PI) / 180, 50, [centro[0], 0.9, hz1 - 6], { x0: frenteMeia, x1: 1 - frenteMeia, y0: 0.35, y1: 0.65 });

// apartamentos: el punto de cada uno (el rótulo "30X - (TIPO ...)") y la cámara de la inmersión, a la altura de los ojos,
// mirando hacia el balcón (fachada más cercana)
const hotspots = {}, comodos = {};
for (const t of textos) {
  const m = /^3(\d\d) - \(TIPO/.exec(t.s);
  if (!m) continue;
  const fin = m[1];
  const x = +mx(t.cx).toFixed(3), z = +mz(t.cy).toFixed(3);
  hotspots[fin] = [x, 0.9, z];
  let dir;
  if (x < hx0 + 7) dir = [-1, 0, 0];
  else dir = z < centro[2] ? [0, 0, -1] : [0, 0, 1];
  const loc = [x - dir[0] * 1.2, 1.55, z - dir[2] * 1.2];
  comodos[`u${fin}`] = { loc: loc.map((v) => +v.toFixed(3)), alvo: [loc[0] + dir[0] * 6, 1.4, loc[2] + dir[2] * 6].map((v) => +v.toFixed(3)), lente: 22, sx: 0, sy: -0.05 };
}
const poses = {
  tipologia: 'tipo',
  quadro: QUADRO,
  sensor: SENSOR,
  frente,
  corte,
  comodos,
  hotspots,
  caixa: { x: [+hx0.toFixed(3), +hx1.toFixed(3)], y: [-ALT_LAJE, ALT_MURO], z: [+hz0.toFixed(3), +hz1.toFixed(3)] },
  centro: centro.map((v) => +v.toFixed(3)),
};
fs.writeFileSync(path.join(SAIDA, 'tipo.json'), JSON.stringify(poses, null, 1));
log('tipo.json:', Object.keys(hotspots).length, 'apartamentos', { corte: corte.loc, frente: frente.loc });

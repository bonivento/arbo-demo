// Extrae los muros de los renders oficiales de la Torre 2 (assets/planos/render/T2-*-a.webp)
// para levantarlos en la maqueta 3D en vivo (js/maqueta2.js).
// Muro = trazo blanco y delgado: píxel claro y sin color que NO pertenece a una mancha ancha
// (camas, tinas, sanitarios se quitan con una apertura morfológica de ~0,4 m).
// Salida: assets/maqueta/t2/muros.json  { "T2-C": { "w","h", "cajas": [[x0,y0,x1,y1], ...] } }  (normalizado 0..1)
// Uso: CANVAS_DIR=<carpeta con node_modules/@napi-rs/canvas> node herramientas/t2-muros.mjs [--ver carpeta]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const req = createRequire(process.env.CANVAS_DIR ? path.join(process.env.CANVAS_DIR, 'x.js') : import.meta.url);
const { loadImage, createCanvas } = req('@napi-rs/canvas');
const ver = process.argv.includes('--ver') ? process.argv[process.argv.indexOf('--ver') + 1] : null;

const esc = JSON.parse(fs.readFileSync(path.join(raiz, 'assets/planos/render/escala.json'), 'utf8'));
const tipos = Object.keys(esc).filter((k) => k.startsWith('T2-'));

// mín/máx por ventana cuadrada (separable)
function filtro(src, w, h, r, max) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = max ? 0 : 1;
    for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) { const s = src[y * w + k]; if (max ? s : !s) { v = max ? 1 : 0; break; } }
    tmp[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = max ? 0 : 1;
    for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { const s = tmp[k * w + x]; if (max ? s : !s) { v = max ? 1 : 0; break; } }
    out[y * w + x] = v;
  }
  return out;
}

const salida = {};
for (const t of tipos) {
  const img = await loadImage(path.join(raiz, `assets/planos/render/${t}-a.webp`));
  const w = img.width, h = img.height, pxm = esc[t].pxm;
  const cv = createCanvas(w, h), cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, w, h).data;
  const blanco = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    blanco[i] = a > 200 && mn > 203 && mx > 218 && mx - mn < 17 ? 1 : 0;
  }
  const rA = Math.round(0.2 * pxm);                 // quita lo que mide más de ~0,4 m de ancho
  const ancho = filtro(filtro(blanco, w, h, rA, false), w, h, rA + 3, true);
  const muro = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) muro[i] = blanco[i] && !ancho[i] ? 1 : 0;
  // componentes chicas fuera (< 0,05 m²)
  const lab = new Int32Array(w * h), minPx = 0.05 * pxm * pxm; let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (!muro[i] || lab[i]) continue;
    const pila = [i], comp = []; lab[i] = ++n;
    while (pila.length) { const p = pila.pop(); comp.push(p); const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) if (q !== false && muro[q] && !lab[q]) { lab[q] = n; pila.push(q); } }
    if (comp.length < minPx) for (const p of comp) muro[p] = 0;
  }
  // rejilla de ~4 cm y rectángulos (corridas por fila, unidas hacia abajo)
  const c = Math.max(2, Math.round(0.04 * pxm)), gw = Math.ceil(w / c), gh = Math.ceil(h / c);
  const g = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let s = 0, tot = 0;
    for (let y = gy * c; y < Math.min(h, gy * c + c); y++) for (let x = gx * c; x < Math.min(w, gx * c + c); x++) { s += muro[y * w + x]; tot++; }
    g[gy * gw + gx] = s > tot * 0.45 ? 1 : 0;
  }
  const abiertas = new Map(), cajas = [];
  for (let gy = 0; gy <= gh; gy++) {
    const corr = new Map();
    if (gy < gh) for (let gx = 0; gx < gw;) { if (!g[gy * gw + gx]) { gx++; continue; } const a = gx; while (gx < gw && g[gy * gw + gx]) gx++; corr.set(`${a},${gx}`, [a, gx]); }
    for (const [k, r] of abiertas) if (!corr.has(k)) { cajas.push(r); abiertas.delete(k); }
    for (const [k, [a, b]] of corr) { if (abiertas.has(k)) abiertas.get(k)[3] = gy + 1; else abiertas.set(k, [a, gy, b, gy + 1]); }
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  salida[t] = { w, h, cajas: cajas.map(([a, y0, b, y1]) => [r4(a * c / w), r4(y0 * c / h), r4(Math.min(w, b * c) / w), r4(Math.min(h, y1 * c) / h)]) };
  console.log(t, `${w}×${h}`, 'cajas:', cajas.length);
  if (ver) {
    cx.fillStyle = 'rgba(230,30,60,.75)';
    for (const [x0, y0, x1, y1] of salida[t].cajas) cx.fillRect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h);
    fs.mkdirSync(ver, { recursive: true });
    fs.writeFileSync(path.join(ver, `${t}.png`), cv.toBuffer('image/png'));
  }
}
const dest = path.join(raiz, 'assets/maqueta/t2');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'muros.json'), JSON.stringify(salida));
console.log('Listo:', path.join(dest, 'muros.json'));

// el plano CAD del piso (PDF renderizado, fondo blanco y líneas de color) → "plano nocturno" de 3200×1800
// uso: node planta-piso.mjs <png> <saida.png> x0 y0 x1 y1   (el recorte, en píxeles del png)
import sharp from 'sharp';
const [src, out, ...r] = process.argv.slice(2);
const [X0, Y0, X1, Y1] = r.map(Number);
const cw = X1 - X0, ch = Y1 - Y0;
const CW = 3200, CH = 1800, lw = 3000, alt = Math.round((lw * ch) / cw);
const { data } = await sharp(src).extract({ left: X0, top: Y0, width: cw, height: ch }).resize(lw, alt, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const FUNDO = [0x0f, 0x16, 0x20], TINTA = [0xf1, 0xec, 0xe3];
const o = Buffer.alloc(CW * CH * 3);
for (let i = 0; i < CW * CH; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = FUNDO[c];
const ox = Math.round((CW - lw) / 2), oy = Math.round((CH - alt) / 2);
for (let y = 0; y < alt; y++) for (let x = 0; x < lw; x++) {
  const i = (y * lw + x) * 3;
  const m = Math.min(data[i], data[i + 1], data[i + 2]);
  let t = Math.min(1, Math.max(0, (245 - m) / 200)); t = Math.pow(t, 0.8);
  const p = ((y + oy) * CW + x + ox) * 3;
  for (let c = 0; c < 3; c++) o[p + c] = Math.round(FUNDO[c] * (1 - t) + TINTA[c] * t * 0.9);
}
await sharp(o, { raw: { width: CW, height: CH, channels: 3 } }).png().toFile(out);
// mapa de píxel del png → fracción del corte
const k = lw / cw;
console.log(JSON.stringify({ ox, oy, k, X0, Y0, foco: { x0: +(ox / CW).toFixed(4), y0: +(oy / CH).toFixed(4), x1: +((ox + lw) / CW).toFixed(4), y1: +((oy + alt) / CH).toFixed(4) } }));

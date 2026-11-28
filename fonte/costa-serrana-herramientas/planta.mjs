// la planta del tour (fondo claro, líneas oscuras) → "plano nocturno": fondo pizarra y líneas crema, en 3200×1800
import sharp from 'sharp';
const [src, out, y0s, y1s] = process.argv.slice(2);
const Y0 = +y0s, Y1 = +y1s;
const g = await sharp(src).greyscale().raw().toBuffer({ resolveWithObject: true });
const W = g.info.width, bg = g.data[5 * W + 5];
let x0 = W, x1 = 0;
for (let y = Y0; y < Y1; y++) for (let x = 40; x < W - 40; x++) if (g.data[y * W + x] < bg - 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
x0 = Math.max(0, x0 - 20); x1 = Math.min(W - 1, x1 + 20);
const cw = x1 - x0, ch = Y1 - Y0;
const CW = 3200, CH = 1800, alt = 1440, s = alt / ch, lw = Math.round(cw * s);
const { data, info } = await sharp(src).extract({ left: x0, top: Y0, width: cw, height: ch }).resize(lw, alt, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const FUNDO = [0x0f, 0x16, 0x20], TINTA = [0xf1, 0xec, 0xe3], LUZ = [0xf3, 0xc9, 0x8b];
const o = Buffer.alloc(CW * CH * 3);
for (let i = 0; i < CW * CH; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = FUNDO[c];
const ox = Math.round((CW - lw) / 2), oy = Math.round((CH - alt) / 2);
for (let y = 0; y < alt; y++) for (let x = 0; x < lw; x++) {
  const i = (y * lw + x) * 3, r = data[i], gg = data[i + 1], b = data[i + 2];
  const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
  let t = Math.min(1, Math.max(0, (bg - 8 - L) / (bg - 70))); t = Math.pow(t, 0.75);
  if (x < 6 || x > lw - 7) t = 0;
  const quente = Math.min(1, Math.max(0, (r - b) / 60)); // el marcador de la entrada (rojizo) sale en el color de la luz
  const p = ((y + oy) * CW + x + ox) * 3;
  for (let c = 0; c < 3; c++) { const tinta = TINTA[c] * (1 - quente) + LUZ[c] * quente; o[p + c] = Math.round(FUNDO[c] * (1 - t) + tinta * t * 0.92); }
}
await sharp(o, { raw: { width: CW, height: CH, channels: 3 } }).png().toFile(out);
console.log(JSON.stringify({ foco: { x0: +(ox / CW).toFixed(4), y0: +(oy / CH).toFixed(4), x1: +((ox + lw) / CW).toFixed(4), y1: +((oy + alt) / CH).toFixed(4) }, map: { x0, Y0, s, ox, oy } }));

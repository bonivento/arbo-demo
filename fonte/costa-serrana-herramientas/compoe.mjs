// compone la fachada 16:9: el render (recortado desde Y0) escalado a 1440 de alto, desplazado OX; fondo = el mismo render estirado y muy desenfocado
import sharp from 'sharp';
const [src, out] = process.argv.slice(2);
const W = 2560, H = 1440, Y0 = 250, OX = 620;
const m = await sharp(src).metadata();
const ch = m.height - Y0, s = H / ch, iw = Math.round(m.width * s);
const nitida = await sharp(src).extract({ left: 0, top: Y0, width: m.width, height: ch }).resize(iw, H).removeAlpha().raw().toBuffer();
// fondo: cada fila continúa el color del borde del render (cielo, árboles, calle), suavizado en vertical
const borda = (x0) => { const v = new Float32Array(H * 3); for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { let t = 0; for (let x = x0; x < x0 + 30; x++) t += nitida[(y * iw + x) * 3 + c]; v[y * 3 + c] = t / 30; } return v; };
const suave = (v, r) => { const o = new Float32Array(v.length); for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { let t = 0, n = 0; for (let d = -r; d <= r; d++) { const yy = y + d; if (yy < 0 || yy >= H) continue; t += v[yy * 3 + c]; n++; } o[y * 3 + c] = t / n; } return o; };
const bE = suave(borda(4), 40), bD = suave(borda(iw - 34), 40);
const fundo = Buffer.alloc(W * H * 3);
const B = 240, tri = (d) => { const m = d % (2 * B); return m < B ? m : 2 * B - 1 - m; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const t = Math.min(1, Math.max(0, (x - OX) / iw));
  // abajo (árboles, calle): espejo de la franja del borde, repetido; arriba (cielo): el color del borde
  const b = Math.min(1, Math.max(0, (y - 880) / 80));
  const xi = x - OX, xm = xi < iw / 2 ? tri(Math.abs(xi)) : iw - 1 - tri(Math.abs(xi - iw + 1));
  for (let c = 0; c < 3; c++) { const liso = bE[y * 3 + c] * (1 - t) + bD[y * 3 + c] * t; fundo[(y * W + x) * 3 + c] = liso * (1 - b) + nitida[(y * iw + xm) * 3 + c] * b; } }
const outb = Buffer.alloc(W * H * 3); const F = 120;
const ss = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const xi = x - OX; let a = 0;
  if (xi >= 0 && xi < iw) a = ss(xi / F) * ss((iw - 1 - xi) / F);
  // escurece: la noche más profunda arriba y a la izquierda (donde va el título)
  const esq = 0.5 + 0.5 * ss((x - 150) / 1100), topo = 0.8 + 0.2 * ss(y / 900);
  const k = 0.9 * esq * topo;
  for (let c = 0; c < 3; c++) {
    const v = a * (xi >= 0 && xi < iw ? nitida[(y * iw + xi) * 3 + c] : 0) + (1 - a) * fundo[(y * W + x) * 3 + c];
    outb[(y * W + x) * 3 + c] = Math.round(Math.min(255, v * k));
  }
}
await sharp(outb, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out);
console.log({ s, iw, OX, Y0 });

// node pano.mjs <tourBase> <panoId> <yaw> <hfov> <pitch> <out.png> [width]
import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
const [base, id, yawS, hfovS, pitchS, out, wS] = process.argv.slice(2);
const cache = path.join(path.dirname(out), 'facecache'); fs.mkdirSync(cache, { recursive: true });
async function face(f) {
  const fp = path.join(cache, `${id}_${f}.png`);
  if (fs.existsSync(fp)) return sharp(fp).raw().toBuffer({ resolveWithObject: true });
  const tiles = [];
  for (let r = 0; r < 8; r++) { const row = [];
    for (let c = 0; c < 8; c++) { const res = await fetch(`${base}/media/${id}_0/${f}/0/${r}_${c}.webp`); if (!res.ok) break; row.push(Buffer.from(await res.arrayBuffer())); }
    if (!row.length) break; tiles.push(row); }
  const comps = []; let y = 0, W = 0;
  for (const row of tiles) { let x = 0, h = 0; for (const t of row) { const m = await sharp(t).metadata(); comps.push({ input: t, left: x, top: y }); x += m.width; h = m.height; } W = Math.max(W, x); y += h; }
  await sharp({ create: { width: W, height: y, channels: 3, background: '#000' } }).composite(comps).png().toFile(fp);
  return sharp(fp).raw().toBuffer({ resolveWithObject: true });
}
const yaw = +yawS * Math.PI / 180, hf = +hfovS * Math.PI / 180, pitch = +pitchS * Math.PI / 180;
const OW = +(wS || 1672), OH = Math.round(OW * 9 / 16);
const names = ['f', 'r', 'b', 'l', 'u', 'd']; const F = {};
for (const n of names) F[n] = await face(n);
const outb = Buffer.alloc(OW * OH * 3); const t = Math.tan(hf / 2);
const fw = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
const rt = [Math.cos(yaw), 0, -Math.sin(yaw)];
const up = [fw[1] * rt[2] - fw[2] * rt[1], fw[2] * rt[0] - fw[0] * rt[2], fw[0] * rt[1] - fw[1] * rt[0]];
for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) {
  const x = ((i + 0.5) / OW * 2 - 1) * t, y = ((j + 0.5) / OH * 2 - 1) * t * OH / OW;
  const d = [0, 1, 2].map(k => fw[k] + rt[k] * x - up[k] * y);
  let fn, fu, fv;
  const ax=Math.abs(d[0]), ay=Math.abs(d[1]), az=Math.abs(d[2]);
  if (ay >= ax && ay >= az) { if (d[1] > 0) { fn='u'; fu=d[0]/ay; fv=d[2]/ay; } else { fn='d'; fu=d[0]/ay; fv=-d[2]/ay; } }
  else { let phi = Math.atan2(d[0], d[2]) * 180 / Math.PI; if (phi < 0) phi += 360;
    const fi = Math.floor(((phi + 45) % 360) / 90); const c = fi * Math.PI / 2;
    const lx = d[0] * Math.cos(c) - d[2] * Math.sin(c), lz = d[0] * Math.sin(c) + d[2] * Math.cos(c);
    fn=names[fi]; fu=lx/lz; fv=-d[1]/lz; }
  const { data, info } = F[fn]; const N = info.width;
  let u = (fu + 1) / 2 * N - 0.5, v = (fv + 1) / 2 * info.height - 0.5;
  u = Math.min(Math.max(u, 0), N - 1.001); v = Math.min(Math.max(v, 0), info.height - 1.001);
  const u0 = Math.floor(u), v0 = Math.floor(v), du = u - u0, dv = v - v0, ch = info.channels;
  for (let k = 0; k < 3; k++) {
    const p = (yy, xx) => data[(yy * N + xx) * ch + k];
    outb[(j * OW + i) * 3 + k] = Math.round(p(v0, u0) * (1 - du) * (1 - dv) + p(v0, u0 + 1) * du * (1 - dv) + p(v0 + 1, u0) * (1 - du) * dv + p(v0 + 1, u0 + 1) * du * dv);
  }
}
await sharp(outb, { raw: { width: OW, height: OH, channels: 3 } }).png().toFile(out);
console.log('ok', out);

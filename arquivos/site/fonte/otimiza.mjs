// Renders y fotos (fonte/render/) → las imágenes del sitio en public/img/ y el public/img/assets.json.
// Cada pieza es opcional: lo que no esté en fonte/render/ queda como está en public/ (y el sitio tiene respaldo para
// placa, clip y modelo 3D ausentes). Nunca amplía: una foto más chica que el tamaño pedido sale en su tamaño.
//
// fonte/render/                          → public/
//   hero/base.png, hero/acesa.png        → img/hero/base-2560|1280.webp, acesa-2560|1280.webp (2560×1440)
//   placa/regiao.json + Nx-base|acesa.png → img/placa/Nx-base|acesa-<faixa>.webp e img/hero/torre-*.webp (N = 2, 4, 8)
//   <tipologia>/corte.png               → img/<tipologia>/corte-2880|1440.webp (3200×1800)
//   fotos/<tipologia>/<comodo>.png      → img/<tipologia>/<comodo>-1672|960.webp (tipologia = tipo, cobertura, ...)
//   fotos/lazer/<nome>.png              → img/lazer/<nome>-1672|960.webp
//   fotos/predio/fachada.png            → img/predio/fachada-1920|960.webp
// Los ids (mapa de los pisos) salen con `npm run andares`; el clip, con `npm run clipe`.
// Uso: npm run otimiza
import fs from 'node:fs';
import path from 'node:path';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const sharp = await precisa('sharp');
const QUALIDADE = 84;
const FAIXA = 240; // altura de cada franja de la placa, en píxeles del hero
const SOBRA = 2; // píxeles del hero repetidos abajo de cada franja (la unión queda bajo la franja de arriba)
const existe = (p) => fs.existsSync(p);
const IMG = `${PUBLIC}img/`;
const feitos = [];

async function webp(origem, destino, largura) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const { width } = await sharp(origem).metadata();
  await sharp(origem).resize({ width: Math.min(largura, width), kernel: 'lanczos3' }).webp({ quality: QUALIDADE, effort: 6 }).toFile(destino);
  feitos.push(path.relative(PUBLIC, destino));
}

// ---------- hero ----------
for (const passe of ['base', 'acesa']) {
  const o = `${RENDER}hero/${passe}.png`;
  if (!existe(o)) continue;
  for (const w of [2560, 1280]) await webp(o, `${IMG}hero/${passe}-${w}.webp`, w);
}

// ---------- placa (la torre en alta para el zoom del clic) ----------
const assetsArq = `${IMG}assets.json`;
const assets = existe(assetsArq) ? JSON.parse(fs.readFileSync(assetsArq, 'utf8')) : {};
if (existe(`${RENDER}placa/regiao.json`)) {
  const regiao = JSON.parse(fs.readFileSync(`${RENDER}placa/regiao.json`, 'utf8')).regiao; // [x0, y0, x1, y1] en el hero
  const [x0, y0, x1, y1] = regiao;
  const niveis = {};
  for (const n of [2, 4, 8]) {
    const arqs = ['base', 'acesa'].map((p) => `${RENDER}placa/${n}x-${p}.png`);
    if (!arqs.every(existe)) continue;
    const faixas = [];
    for (let y = y0; y < y1; y += FAIXA) faixas.push({ x0, y0: y, y1: Math.min(y + FAIXA, y1) });
    for (const [k, passe] of ['base', 'acesa'].entries()) {
      const img = sharp(arqs[k]);
      const { width, height } = await img.metadata();
      if (width !== (x1 - x0) * n || height !== (y1 - y0) * n) throw new Error(`${arqs[k]}: ${width}×${height}, se esperaba ${(x1 - x0) * n}×${(y1 - y0) * n}`);
      for (const [i, f] of faixas.entries()) {
        const topo = (f.y0 - y0) * n;
        const alt = Math.min((f.y1 - f.y0 + SOBRA) * n, height - topo);
        const destino = `${IMG}placa/${n}x-${passe}-${i}.webp`;
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        await sharp(arqs[k]).extract({ left: 0, top: topo, width, height: alt }).webp({ quality: QUALIDADE, effort: 6 }).toFile(destino);
        feitos.push(path.relative(PUBLIC, destino));
      }
      // la torre entera a 2×: la fachada quieta en pantallas con más píxeles que el hero
      if (n === 2) {
        await sharp(arqs[k]).webp({ quality: QUALIDADE, effort: 6 }).toFile(`${IMG}hero/torre-${passe}.webp`);
        feitos.push(`img/hero/torre-${passe}.webp`);
      }
    }
    niveis[n] = { arquivo: `/img/placa/${n}x-{passe}-{i}.webp`, faixas };
  }
  if (Object.keys(niveis).length) {
    assets.placa = { regiao, niveis };
    if (niveis[2]) assets.torre = { regiao, base: '/img/hero/torre-base.webp', acesa: '/img/hero/torre-acesa.webp' };
  }
}

// ---------- cortes y fotos ----------
// cada tipología es una carpeta: fonte/render/<tipologia>/corte.png y fonte/render/fotos/<tipologia>/
const pastas = (d) => (existe(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
const NAO_TIPOLOGIA = ['hero', 'placa', 'fotos', 'fotos-base', 'clipe', 'lazer', 'predio'];
const tipologias = new Set([
  ...pastas(RENDER).filter((d) => !NAO_TIPOLOGIA.includes(d) && existe(`${RENDER}${d}/corte.png`)),
  ...pastas(`${RENDER}fotos/`).filter((d) => !NAO_TIPOLOGIA.includes(d)),
]);
for (const tip of tipologias) {
  const c = `${RENDER}${tip}/corte.png`;
  if (existe(c)) for (const w of [2880, 1440]) await webp(c, `${IMG}${tip}/corte-${w}.webp`, w);
  const dir = `${RENDER}fotos/${tip}/`;
  if (!existe(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))) {
    const id = f.replace(/\.[^.]+$/, '');
    for (const w of [1672, 960]) await webp(dir + f, `${IMG}${tip}/${id}-${w}.webp`, w);
    ((assets.fotos ??= {})[tip] ??= {})[id] = 'foto';
  }
}
if (existe(`${RENDER}fotos/lazer/`)) {
  for (const f of fs.readdirSync(`${RENDER}fotos/lazer/`).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))) {
    const id = f.replace(/\.[^.]+$/, '');
    for (const w of [1672, 960]) await webp(`${RENDER}fotos/lazer/${f}`, `${IMG}lazer/${id}-${w}.webp`, w);
    (assets.lazer ??= {})[id] = true;
  }
}
const fach = ['png', 'jpg', 'webp'].map((e) => `${RENDER}fotos/predio/fachada.${e}`).find(existe);
if (fach) for (const w of [1920, 960]) await webp(fach, `${IMG}predio/fachada-${w}.webp`, w);

// ---------- clip ----------
for (const k of ['ida', 'volta']) {
  if (existe(`${PUBLIC}video/cobertura-${k}.mp4`)) (assets.video ??= {})[k] = `/video/cobertura-${k}.mp4`;
}

fs.writeFileSync(assetsArq, JSON.stringify(assets, null, 1));
console.log(feitos.length ? `${feitos.length} imágenes:\n  ${feitos.join('\n  ')}` : 'nada en fonte/render/ para optimizar');
console.log('assets.json actualizado');

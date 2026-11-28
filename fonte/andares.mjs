// Mapa de IDs → public/img/hero/andares.json y los ids-2560.png / ids-1280.png que lee el sitio.
// Entrada: fonte/render/hero/ids.png (2560×1440), salido de `npm run blender -- hero.py --passe ids`.
// Color de cada piso: R = número del piso (2 a 21), G = 0, B = 255; negro = fuera de las unidades. Sin antialiasing.
// Uso: npm run andares   (o: node fonte/andares.mjs [ids.png])
import fs from 'node:fs';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const sharp = await precisa('sharp');
const entrada = process.argv[2] ?? `${RENDER}hero/ids.png`;
const { data, info } = await sharp(entrada).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
if (W !== 2560 || H !== 1440) console.warn(`aviso: el mapa mide ${W}×${H}; el sitio espera 2560×1440`);

const acc = new Map();
let sujos = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r === 0 && g === 0 && b === 0) continue;
    if (g !== 0 || b !== 255 || r < 1) { sujos++; continue; }
    let a = acc.get(r);
    if (!a) acc.set(r, (a = { x0: W, y0: H, x1: 0, y1: 0, sx: 0, sy: 0, n: 0 }));
    if (x < a.x0) a.x0 = x;
    if (y < a.y0) a.y0 = y;
    if (x + 1 > a.x1) a.x1 = x + 1;
    if (y + 1 > a.y1) a.y1 = y + 1;
    a.sx += x; a.sy += y; a.n++;
  }
}
if (sujos) console.warn(`aviso: ${sujos} píxeles con color fuera del código (¿borde con antialiasing?). Renderiza el pase ids con 1 muestra y filtro 0.`);

const r1 = (v) => Math.round(v * 10) / 10;
const andares = {};
for (const [andar, a] of [...acc].sort((p, q) => p[0] - q[0])) {
  andares[andar] = { caixa: [a.x0, a.y0, a.x1, a.y1], centro: [r1(a.sx / a.n), r1(a.sy / a.n)], area: a.n };
}
// dónde está la torre en el cuadro: el centro de los pisos (el encuadre de la fachada sostiene ese punto en el celular) y el
// lobby, justo debajo del piso más bajo (hacia donde se acerca la apertura)
const lista = Object.values(andares);
const caixa = lista.reduce((c, a) => [Math.min(c[0], a.caixa[0]), Math.min(c[1], a.caixa[1]), Math.max(c[2], a.caixa[2]), Math.max(c[3], a.caixa[3])], [W, H, 0, 0]);
const baixo = lista.reduce((m, a) => (a.caixa[3] > m.caixa[3] ? a : m), lista[0]);
const altAndar = baixo.caixa[3] - baixo.caixa[1];
const json = {
  res: [W, H],
  origem: 'esquina superior izquierda; x1 y y1 exclusivos',
  cor: 'R = piso, G = 0, B = 255; negro = fuera de las unidades',
  torre_x: Math.round(((caixa[0] + caixa[2]) / 2 / W) * 1e4) / 1e4,
  hall: [Math.round((baixo.caixa[0] + baixo.caixa[2]) / 2), Math.round(Math.min(H - 40, baixo.caixa[3] + altAndar * 1.3))],
  andares,
};
const destino = `${PUBLIC}img/hero/`;
fs.mkdirSync(destino, { recursive: true });
// el centro siempre con un decimal (849.0), como en el archivo original
const texto = JSON.stringify(json, (k, v) => (k === 'centro' ? v.map((n) => `#${n.toFixed(1)}#`) : v), 1).replace(/"#([\d.]+)#"/g, '$1');
fs.writeFileSync(`${destino}andares.json`, texto);
// la copia en 2560 y la mitad en 1280 (vecino más cercano: ningún color nuevo en el borde)
await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(`${destino}ids-2560.png`);
await sharp(data, { raw: info }).resize(W / 2, H / 2, { kernel: 'nearest' }).png({ compressionLevel: 9 }).toFile(`${destino}ids-1280.png`);
console.log(`andares.json: ${acc.size} pisos (${[...acc.keys()].sort((p, q) => p - q).join(', ')})`);

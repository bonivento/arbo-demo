// Marcador: una página local para marcar, sin editor de imágenes,
//   1. los pisos sobre la fachada (fonte/render/hero/base.png) → fonte/render/hero/ids.png + `npm run andares`;
//   2. el área de la maqueta y el punto de cada espacio sobre el corte (fonte/render/<tipologia>/corte.png)
//      → public/img/hotspots.json (`foco` y los puntos).
// La persona arrastra las esquinas y las líneas en la página; quien dibuja el mapa (sin antialiasing, el color exacto de cada
// piso) es este servidor. También graba las revisiones, para que la IA las mire sin abrir el navegador:
// fonte/render/hero/conferencia.jpg (las franjas y el número de cada piso) y fonte/render/<tipologia>/conferencia.jpg.
// Uso: npm run marcador   (abre http://localhost:5198)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const sharp = await precisa('sharp');
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PORTA = 5198;
const HERO = [2560, 1440];
const CORTE = [3200, 1800];
const LINHAS = `${RENDER}hero/andares-linhas.json`;
const HOTSPOTS = `${PUBLIC}img/hotspots.json`;
const existe = (p) => fs.existsSync(p);
const le = (p, padrao) => (existe(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : padrao);

async function dados() {
  // el archivo de datos del sitio es un módulo sin dependencias: se puede importar aquí (siempre la versión actual)
  const u = await import(`${pathToFileURL(path.join(AQUI, '../src/data/unidades.js')).href}?v=${Date.now()}`);
  const tipologias = {};
  const usadas = new Set(Object.values(u.ANDARES).map((a) => a.tipologia)); // solo las que muestra algún piso
  for (const [id, t] of Object.entries(u.TIPOLOGIAS)) {
    if (!usadas.has(id)) continue;
    tipologias[id] = { nome: t.nome, comodos: t.comodos, temCorte: existe(`${RENDER}${id}/corte.png`) };
  }
  return { predio: u.PREDIO, tipologias, linhas: le(LINHAS, null), hotspots: le(HOTSPOTS, {}), temFachada: existe(`${RENDER}hero/base.png`) };
}

// ---------- el mapa de los pisos ----------
/** punto dentro del polígono (rayo hacia la derecha) */
function dentro(px, py, poli) {
  let d = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

/** líneas: [{ e: [x, y], d: [x, y] }] de arriba hacia abajo, en píxeles del hero; el piso k queda entre las líneas k y k+1 */
async function gravaAndares({ linhas, primeiro }) {
  const [W, H] = HERO;
  const n = linhas.length - 1;
  const ids = Buffer.alloc(W * H * 3);
  const polis = [];
  for (let k = 0; k < n; k++) {
    const andar = primeiro + (n - 1 - k); // la línea 0 es la parte de arriba: el piso de arriba
    const a = linhas[k], b = linhas[k + 1];
    polis.push({ andar, poli: [a.e, a.d, b.d, b.e] });
  }
  for (const { andar, poli } of polis) {
    const xs = poli.map((p) => p[0]), ys = poli.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!dentro(x + 0.5, y + 0.5, poli)) continue;
        const i = (y * W + x) * 3;
        ids[i] = andar;
        ids[i + 1] = 0;
        ids[i + 2] = 255;
      }
    }
  }
  fs.mkdirSync(`${RENDER}hero/`, { recursive: true });
  await sharp(ids, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${RENDER}hero/ids.png`);
  fs.writeFileSync(LINHAS, JSON.stringify({ primeiro, linhas }, null, 1));

  // revisión: la fachada con las franjas alternadas y el número de cada piso
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${polis
    .map(({ andar, poli }, i) => {
      const c = poli.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
      const cor = i % 2 ? '#ffb347' : '#4fc3f7';
      return `<polygon points="${poli.map((p) => p.join(',')).join(' ')}" fill="${cor}" fill-opacity="0.38" stroke="${cor}" stroke-width="2"/><text x="${c[0]}" y="${c[1] + 9}" font-family="Arial" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${andar}</text>`;
    })
    .join('')}</svg>`;
  await sharp(`${RENDER}hero/base.png`).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toFile(`${RENDER}hero/conferencia.jpg`);

  // y el andares.json y los ids que lee el sitio
  const saida = await new Promise((ok) => {
    execFile(process.execPath, [path.join(AQUI, 'andares.mjs')], (erro, out, err) => ok((out || '') + (err || '') + (erro ? `\n${erro.message}` : '')));
  });
  return saida.trim();
}

async function gravaPlanta(tip, { foco, pontos, nomes = {} }) {
  const h = le(HOTSPOTS, {});
  (h.res ??= {})[tip] = CORTE;
  (h.foco ??= {})[tip] = foco;
  h[tip] = pontos;
  fs.writeFileSync(HOTSPOTS, JSON.stringify(h, null, 1));

  // revisión: el corte con el área de la maqueta y los puntos con el nombre de cada espacio
  const arq = `${RENDER}${tip}/corte.png`;
  const { width: W, height: H } = await sharp(arq).metadata();
  const esc = (t) => String(t).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="${foco.x0 * W}" y="${foco.y0 * H}" width="${(foco.x1 - foco.x0) * W}" height="${(foco.y1 - foco.y0) * H}" fill="none" stroke="#4fc3f7" stroke-width="4" stroke-dasharray="16 10"/>${Object.entries(pontos)
    .map(([id, [x, y]]) => `<circle cx="${x * W}" cy="${y * H}" r="16" fill="#f3c98b" stroke="#0f1620" stroke-width="4"/><text x="${x * W}" y="${y * H - 30}" font-family="Arial" font-size="40" font-weight="700" fill="#fff" stroke="#0f1620" stroke-width="6" paint-order="stroke" text-anchor="middle">${esc(nomes[id] ?? id)}</text>`)
    .join('')}</svg>`;
  await sharp(arq).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toFile(`${RENDER}${tip}/conferencia.jpg`);
  return `hotspots.json: ${tip} (${Object.keys(pontos).length} puntos y el área de la maqueta). Revisión: fonte/render/${tip}/conferencia.jpg`;
}

// ---------- servidor ----------
const corpo = (req) => new Promise((ok) => {
  let s = '';
  req.on('data', (c) => (s += c));
  req.on('end', () => ok(s ? JSON.parse(s) : {}));
});
const envia = (res, tipo, dado, status = 200) => {
  res.writeHead(status, { 'content-type': tipo, 'cache-control': 'no-store' });
  res.end(dado);
};

http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/') return envia(res, 'text/html; charset=utf-8', fs.readFileSync(path.join(AQUI, 'marcador.html')));
      if (url.pathname === '/dados') return envia(res, 'application/json', JSON.stringify(await dados()));
      if (url.pathname === '/img/fachada') return envia(res, 'image/png', fs.readFileSync(`${RENDER}hero/base.png`));
      if (url.pathname.startsWith('/img/corte/')) {
        const tip = path.basename(url.pathname);
        return envia(res, 'image/png', fs.readFileSync(`${RENDER}${tip}/corte.png`));
      }
      if (req.method === 'POST' && url.pathname === '/andares') {
        const msg = await gravaAndares(await corpo(req));
        console.log(msg);
        return envia(res, 'text/plain; charset=utf-8', msg);
      }
      if (req.method === 'POST' && url.pathname.startsWith('/planta/')) {
        const msg = await gravaPlanta(path.basename(url.pathname), await corpo(req));
        console.log(msg);
        return envia(res, 'text/plain; charset=utf-8', msg);
      }
      envia(res, 'text/plain', 'no encontré', 404);
    } catch (e) {
      console.error(e);
      envia(res, 'text/plain; charset=utf-8', `erro: ${e.message}`, 500);
    }
  })
  .listen(PORTA, () => {
    const url = `http://localhost:${PORTA}`;
    console.log(`Marcador en ${url} (Ctrl+C para cerrar)`);
    if (process.env.MARCADOR_SEM_ABRIR) return;
    const abre = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
    spawn(abre[0], abre[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  });

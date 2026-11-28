// Prepara una imagen nueva (generada en ChatGPT, render del arquitecto, foto del departamento muestra) al formato que lee el sitio.
// Recorta en 16:9 sin deformar, lleva al tamaño correcto y graba en fonte/render/; después, `npm run otimiza` pasa todo
// a public/. Nunca toca el contenido de la imagen, solo el recorte y el tamaño (la fachada gana también la versión encendida).
//
//   npm run prepara -- fachada <imagem> [--x 0.5] [--y 0.5]
//       → fonte/render/hero/base.png (2560×1440) y acesa.png, la misma imagen con la luz de los departamentos encendida en código
//         (el sitio recorta de ella el piso bajo el mouse). --x/--y: el punto que conserva el recorte en 16:9 (0 a 1).
//         Si la persona tiene una versión encendida de verdad, alineada píxel a píxel: --acesa <imagem>.
//   npm run prepara -- corte <tipologia> <imagem>
//       → fonte/render/<tipologia>/corte.png (3200×1800) y el color del fondo, para poner en `corte.fundo` (unidades.js)
//   npm run prepara -- foto <tipologia> <comodo> <imagem>     → fonte/render/fotos/<tipologia>/<comodo>.png
//   npm run prepara -- lazer <nome> <imagem>                  → fonte/render/fotos/lazer/<nome>.png
//   npm run prepara -- destaque <imagem>                      → fonte/render/fotos/predio/fachada.png
//
// Una imagen pequeña se amplía (lanczos) hasta el tamaño pedido, y el script avisa: para más nitidez, ampliarla antes en un
// ampliador de imágenes (Upscayl, gratuito, o el del generador) y correrlo de nuevo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const sharp = await precisa('sharp');
const args = process.argv.slice(2);
const opcao = (nome, padrao) => {
  const i = args.indexOf(`--${nome}`);
  if (i < 0) return padrao;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const fx = +opcao('x', 0.5);
const fy = +opcao('y', 0.5);
const acesaPronta = opcao('acesa', null);
const [tipo, ...resto] = args;

const COMO = `Uso:
  npm run prepara -- fachada <imagem> [--x 0.5] [--y 0.5] [--acesa <imagem acesa>]
  npm run prepara -- corte <tipologia> <imagem>
  npm run prepara -- foto <tipologia> <comodo> <imagem>
  npm run prepara -- lazer <nome> <imagem>
  npm run prepara -- destaque <imagem>`;

function sai(msg) {
  console.error(`\n${msg}\n\n${COMO}\n`);
  process.exit(1);
}

const confere = (arq) => {
  if (!arq || !fs.existsSync(arq)) sai(`No encontré la imagen "${arq ?? ''}".`);
  return arq;
};

/** recorta en 16:9 alrededor de (fx, fy) y lleva a `largura`; devuelve el sharp listo y un aviso si amplió */
async function emDezesseisNove(arq, largura) {
  const img = sharp(arq, { failOn: 'none' }).rotate();
  const { width: w, height: h } = await img.metadata();
  const alvo = 16 / 9;
  let cw = w, ch = h;
  if (w / h > alvo) cw = Math.round(h * alvo);
  else ch = Math.round(w / alvo);
  const left = Math.round(Math.min(Math.max(fx * w - cw / 2, 0), w - cw));
  const top = Math.round(Math.min(Math.max(fy * h - ch / 2, 0), h - ch));
  const avisos = [];
  if (Math.abs(w / h - alvo) > 0.02) {
    const perda = Math.round((1 - (cw * ch) / (w * h)) * 100);
    avisos.push(`la imagen mide ${w}×${h} (no es 16:9): el recorte quitó ${perda}% ${cw < w ? 'de los lados' : 'de arriba y de abajo'}`);
  }
  if (cw < largura * 0.5) avisos.push(`la imagen tiene solo ${cw} px de ancho útil y se amplió a ${largura}: revisa la nitidez; si queda borrosa, amplíala 2× antes (Upscayl, gratuito) y córrelo de nuevo`);
  const altura = Math.round((largura * 9) / 16);
  const pronto = sharp(arq, { failOn: 'none' })
    .rotate()
    .extract({ left, top, width: cw, height: ch })
    .resize(largura, altura, { kernel: 'lanczos3' })
    .removeAlpha()
    .toColourspace('srgb');
  return { pronto, avisos, altura };
}

async function grava(pronto, destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  await pronto.png({ compressionLevel: 9 }).toFile(destino);
  console.log(`  ${path.relative(process.cwd(), destino)}`);
}

// ---------- la fachada encendida en código ----------
// El vidrio que refleja el cielo (azulado y oscuro) se vuelve vidrio con luz cálida por dentro, con los marcos más oscuros que el
// vidrio; el resto (losas, jardineras, piel) gana una exposición cálida. El sitio solo muestra esto dentro de la máscara del piso.
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
const passo = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
async function acende(base) {
  const { data, info } = await sharp(base).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const borrada = await sharp(base).removeAlpha().greyscale().blur(5).raw().toBuffer();
  const out = Buffer.alloc(W * H * 3);
  const QUENTE = [1.0, 0.55, 0.27];
  const yq = 0.2126 * QUENTE[0] + 0.7152 * QUENTE[1] + 0.0722 * QUENTE[2];
  const VIDRO = [1.0, 0.64, 0.33];
  for (let i = 0, p = 0; p < W * H; p++, i += 3) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const R = lin(r), G = lin(g), B = lin(b);
    const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    // exposición cálida con techo suave (Reinhard); el color tira a cálido, menos en lo que ya es claro (losa blanca)
    const vs = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const y = (0.9 * 12 * l) / (1 + 12 * l);
    const k = Math.max(l, 1e-5);
    const mix = 0.8 * (1 - passo(0.45, 0.8, vs));
    const quente = [0, 1, 2].map((c) => srgb(Math.min(1, ((QUENTE[c] / yq) * mix + ([R, G, B][c] / k) * (1 - mix)) * y)));
    // vidrio que refleja el cielo: azulado, de oscuro a medio (el cielo claro queda fuera)
    const frio = Math.min(1, Math.max(0, (b - r) * 14)) * passo(0.62, 0.45, vs);
    const detalhe = vs - borrada[p] / 255;
    const brilho = Math.min(1.05, Math.max(0.2, 0.68 + 4 * detalhe));
    for (let c = 0; c < 3; c++) {
      const v = quente[c] * (1 - frio) + VIDRO[c] * brilho * frio;
      out[i + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } });
}

/** el color del fondo del corte: la mediana del borde (donde el generador pinta el fondo liso) */
async function corDoFundo(arq) {
  const { data, info } = await sharp(arq).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const borda = [[], [], []];
  const m = Math.round(H * 0.03);
  for (let y = 0; y < H; y += 3) {
    for (let x = 0; x < W; x += 3) {
      if (y >= m && y < H - m && x >= m && x < W - m) continue; // solo el marco de 3% alrededor
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) borda[c].push(data[i + c]);
    }
  }
  const med = borda.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  const espalha = borda.map((v) => v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]);
  return { hex: `#${med.map((v) => v.toString(16).padStart(2, '0')).join('')}`, liso: Math.max(...espalha) < 28 };
}

// ---------- lo que es del edificio de la demo sale del sitio ----------
// La torre en alta del zoom, el vuelo del penthouse y la maqueta 3D son renders del edificio de Arbo: con la fachada o el corte
// nuevos, mostrarían el edificio equivocado. Van a fonte/demo/ (no se borran) y el sitio usa el respaldo de cada uno.
const DEMO = fileURLToPath(new URL('./demo/', import.meta.url));
function aposenta(rel) {
  const de = `${PUBLIC}${rel}`;
  if (!fs.existsSync(de)) return false;
  const para = `${DEMO}${rel}`;
  fs.mkdirSync(path.dirname(para), { recursive: true });
  fs.rmSync(para, { recursive: true, force: true });
  fs.renameSync(de, para);
  console.log(`  ${rel} → fonte/demo/ (era del edificio de la demo)`);
  return true;
}
function tiraDoManifesto(...chaves) {
  const arq = `${PUBLIC}img/assets.json`;
  if (!fs.existsSync(arq)) return;
  const a = JSON.parse(fs.readFileSync(arq, 'utf8'));
  for (const k of chaves) delete a[k];
  fs.writeFileSync(arq, JSON.stringify(a, null, 1));
}

// ---------- los tipos de imagen ----------
const avisa = (avisos) => avisos.forEach((a) => console.warn(`  aviso: ${a}`));

if (tipo === 'fachada') {
  const arq = confere(resto[0]);
  console.log('Fachada:');
  const { pronto, avisos } = await emDezesseisNove(arq, 2560);
  const base = `${RENDER}hero/base.png`;
  await grava(pronto, base);
  if (acesaPronta) {
    const a = await emDezesseisNove(confere(acesaPronta), 2560);
    await grava(a.pronto, `${RENDER}hero/acesa.png`);
  } else {
    await grava(await acende(base), `${RENDER}hero/acesa.png`);
  }
  avisa(avisos);
  for (const rel of ['img/placa', 'img/hero/torre-base.webp', 'img/hero/torre-acesa.webp', 'video/cobertura-ida.mp4', 'video/cobertura-volta.mp4']) aposenta(rel);
  tiraDoManifesto('placa', 'torre', 'video');
  console.log(`\nSiguiente paso: marcar los pisos sobre la fachada.\n  npm run marcador\n`);
} else if (tipo === 'corte') {
  const [tip, arq] = resto;
  if (!tip || !/^[a-z0-9_]+$/.test(tip)) sai('Indica la tipología (tipo, cobertura, garden...), en minúsculas y sin espacios.');
  confere(arq);
  console.log(`Corte (${tip}):`);
  const { pronto, avisos } = await emDezesseisNove(arq, 3200);
  const destino = `${RENDER}${tip}/corte.png`;
  await grava(pronto, destino);
  avisa(avisos);
  for (const lado of [4096, 2048]) aposenta(`modelos/${tip}-${lado}.glb`);
  // los puntos y el área de la maqueta eran de la planta anterior: el marcador empieza de cero
  const hs = `${PUBLIC}img/hotspots.json`;
  if (fs.existsSync(hs)) {
    const h = JSON.parse(fs.readFileSync(hs, 'utf8'));
    delete h[tip];
    if (h.foco) delete h.foco[tip];
    if (h.res) h.res[tip] = [3200, 1800];
    fs.writeFileSync(hs, JSON.stringify(h, null, 1));
  }
  const fundo = await corDoFundo(destino);
  console.log(`\nFondo del corte: ${fundo.hex}. Ponlo en TIPOLOGIAS.${tip}.corte.fundo, en src/data/unidades.js.`);
  if (!fundo.liso) console.warn('  aviso: el fondo de la imagen no es liso (degradado, sombra o escenario en el borde). Se va a notar la unión con el fondo del sitio: pídele al generador un fondo de un solo color, sin viñeta.');
  console.log(`Siguiente paso: marcar el área de la maqueta y los puntos de los espacios.\n  npm run marcador\n`);
} else if (tipo === 'foto' || tipo === 'lazer' || tipo === 'destaque') {
  let destino, arq, largura = 1672;
  if (tipo === 'foto') {
    const [tip, comodo, a] = resto;
    if (!tip || !comodo) sai('Indica la tipología y el espacio (el id del espacio en src/data/unidades.js).');
    destino = `${RENDER}fotos/${tip}/${comodo}.png`;
    arq = a;
  } else if (tipo === 'lazer') {
    const [nome, a] = resto;
    if (!nome) sai('Indica el nombre del ambiente (lobby, terraco...).');
    destino = `${RENDER}fotos/lazer/${nome}.png`;
    arq = a;
  } else {
    destino = `${RENDER}fotos/predio/fachada.png`;
    arq = resto[0];
    largura = 1920;
  }
  confere(arq);
  console.log('Foto:');
  const { pronto, avisos } = await emDezesseisNove(arq, largura);
  await grava(pronto, destino);
  avisa(avisos);
  console.log('\nDespués de preparar todas las imágenes: npm run otimiza\n');
} else {
  sai(tipo ? `No conozco "${tipo}".` : 'Indica el tipo de imagen.');
}

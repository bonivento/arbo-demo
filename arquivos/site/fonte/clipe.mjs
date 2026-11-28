// Cuadros del vuelo del penthouse (fonte/render/clipe/0001.png …, salidos de clipe.py) → public/video/cobertura-ida.mp4
// y cobertura-volta.mp4 (los mismos cuadros de atrás hacia adelante). H.264, 1920×1080, 60 fps, sin audio.
// El sitio espera 78 cuadros: la cámara quieta del 1 al 8, moviéndose del 8 al 74 y quieta de nuevo hasta el 78
// (CLIPE_T0 y CLIPE_T1 en src/motion/explorador/index.js; cámbialos ahí si tu vuelo tiene otras marcas).
// Uso: npm run clipe
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const ffmpeg = await precisa('ffmpeg-static');
const dir = `${RENDER}clipe/`;
const quadros = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d+\.png$/.test(f)).sort() : [];
if (!quadros.length) {
  console.error('ningún cuadro en fonte/render/clipe/ (corre antes: npm run blender -- clipe.py)');
  process.exit(1);
}
if (quadros.length !== 78) console.warn(`aviso: ${quadros.length} cuadros; el sitio se ajustó para 78 (ver CLIPE_T0/CLIPE_T1)`);
const primeiro = parseInt(quadros[0], 10);
const digitos = quadros[0].replace(/\.png$/, '').length;
fs.mkdirSync(`${PUBLIC}video`, { recursive: true });
for (const [nome, filtro] of [['ida', 'null'], ['volta', 'reverse']]) {
  const saida = `${PUBLIC}video/cobertura-${nome}.mp4`;
  const r = spawnSync(ffmpeg, ['-y', '-v', 'error', '-framerate', '60', '-start_number', String(primeiro), '-i', `${dir}%0${digitos}d.png`,
    '-vf', `scale=1920:1080:flags=lanczos,${filtro}`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-g', '600', '-r', '60', '-an', '-movflags', '+faststart', saida], { stdio: 'inherit' });
  if (r.status) process.exit(r.status);
  console.log(`${saida}: ${(fs.statSync(saida).size / 1024).toFixed(0)} KB`);
}
console.log('después: npm run otimiza (el assets.json pasa a apuntar al clip)');

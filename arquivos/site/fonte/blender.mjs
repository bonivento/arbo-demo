// Corre un script de Blender sin abrir la interfaz, sobre el archivo del edificio.
// Uso: npm run blender -- <script.py> [opciones del script]      ej.: npm run blender -- hero.py --passe ids
// Blender: BLENDER_BIN, o la ubicación estándar en Mac, Windows y Linux. El .blend: ARBO_BLEND, --cena <arquivo>
// o fonte/predio.blend.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const [script, ...resto] = process.argv.slice(2);
if (!script) {
  console.error('Uso: npm run blender -- <script.py> [opciones]   (scripts disponibles: hero.py, modelos.py, exporta_glb.py, clipe.py, cena_exemplo.py)');
  process.exit(1);
}

function acha() {
  if (process.env.BLENDER_BIN) return process.env.BLENDER_BIN;
  const lugares = [
    '/Applications/Blender.app/Contents/MacOS/Blender',
    ...['C:/Program Files/Blender Foundation'].flatMap((d) =>
      fs.existsSync(d) ? fs.readdirSync(d).sort().reverse().map((v) => `${d}/${v}/blender.exe`) : []),
    '/usr/bin/blender', '/snap/bin/blender', '/usr/local/bin/blender',
  ];
  const ok = lugares.find((l) => fs.existsSync(l));
  if (ok) return ok;
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' });
  if (r.status === 0) return r.stdout.split(/\r?\n/)[0].trim();
  console.error('No encontré Blender. Instala Blender 5.2 LTS (blender.org/download) o indica dónde está:\n  BLENDER_BIN="/ruta/de/blender" npm run blender -- ' + script);
  process.exit(1);
}

let cena = process.env.ARBO_BLEND ?? path.join(AQUI, 'predio.blend');
const i = resto.indexOf('--cena');
if (i >= 0) { cena = path.resolve(resto[i + 1]); resto.splice(i, 2); }
const arq = path.isAbsolute(script) ? script : path.join(AQUI, path.basename(script));
const criaCena = path.basename(script) === 'cena_exemplo.py';
if (!criaCena && !fs.existsSync(cena)) {
  console.error(`No encontré el archivo del edificio: ${cena}\nGuarda tu .blend como fonte/predio.blend, usa --cena <archivo>, o genera el de ejemplo: npm run blender -- cena_exemplo.py`);
  process.exit(1);
}
const a = ['--background', ...(criaCena ? ['--factory-startup'] : [cena]), '--python-exit-code', '1', '--python', arq, '--', ...resto];
const { status } = spawnSync(acha(), a, { stdio: 'inherit' });
process.exit(status ?? 1);

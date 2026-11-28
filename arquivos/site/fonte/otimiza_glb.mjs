// .glb horneado en Blender (fonte/render/glb/<tipologia>.glb, salido de exporta_glb.py) → public/modelos/<tipologia>-4096.glb
// y -2048.glb: texturas en WebP al tamaño de la versión, malla comprimida (meshopt) y cuantizada.
// El sitio elige la versión según la pantalla (2048 en el celular). Los materiales siguen sin luz (KHR_materials_unlit).
// Uso: npm run otimiza:glb
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

// el paquete no exporta el bin: la ruta es directa en node_modules
const cli = fileURLToPath(new URL('../node_modules/@gltf-transform/cli/bin/cli.js', import.meta.url));
if (!fs.existsSync(cli)) await precisa('@gltf-transform/cli-ausente'); // explica cómo instalar y sale
const roda = (...a) => {
  const r = spawnSync(process.execPath, [cli, ...a], { stdio: 'inherit' });
  if (r.status) process.exit(r.status);
};
let algum = false;
for (const tip of ['tipo', 'cobertura']) {
  const o = `${RENDER}glb/${tip}.glb`;
  if (!fs.existsSync(o)) continue;
  algum = true;
  for (const lado of [4096, 2048]) {
    const d = `${PUBLIC}modelos/${tip}-${lado}.glb`;
    // sin simplificar ni soldar: la malla ya sale limpia de Blender y el UV del atlas no puede cambiar
    roda('optimize', o, d, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', String(lado), '--simplify', 'false', '--weld', 'false', '--instance', 'false', '--flatten', 'false', '--join', 'false');
    console.log(`${d}: ${(fs.statSync(d).size / 1024).toFixed(0)} KB`);
  }
}
if (!algum) console.log('ningún .glb en fonte/render/glb/ (corre antes: npm run blender -- exporta_glb.py)');

// Herramientas que solo usa el pipeline del edificio (el sitio no las necesita). Instálalas una vez, cuando vayas a rehacer el edificio:
//   npm i -D -E sharp@0.35.5 @gltf-transform/cli@4.5.1 ffmpeg-static@5.3.0
import { fileURLToPath } from 'node:url';

const COMO = 'npm i -D -E sharp@0.35.5 @gltf-transform/cli@4.5.1 ffmpeg-static@5.3.0';

export async function precisa(nome) {
  try {
    const m = await import(nome);
    return m.default ?? m;
  } catch {
    console.error(`\nFalta la herramienta "${nome}". Corre una vez, en la carpeta del sitio:\n  ${COMO}\n`);
    process.exit(1);
  }
}

/** carpeta de salida de los renders de Blender (fonte/render), relativa a este archivo */
export const RENDER = fileURLToPath(new URL('./render/', import.meta.url));
export const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

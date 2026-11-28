// Cuentas de encuadre. Cada capa del escenario (fachada, corte) es un bloque del tamaño natural de la imagen,
// posicionado con una transformación única {x, y, s} (origen en la esquina superior izquierda). Todo lo que queda dentro
// de él (pases, máscaras, puntos) hereda la misma transformación y sigue alineado píxel a píxel.
import { gsap } from 'gsap';

export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

/** object-fit: cover, con el punto (fx, fy) de la imagen lo más cerca posible del centro sin mostrar borde */
export function cobre(iw, ih, W, H, fx = 0.5, fy = 0.5) {
  const s = Math.max(W / iw, H / ih);
  const x = clamp(W / 2 - fx * iw * s, W - iw * s, 0);
  const y = clamp(H / 2 - fy * ih * s, H - ih * s, 0);
  return { x, y, s };
}

/** encaja el rectángulo `foco` (en fracción de la imagen) dentro de `area` (px del escenario), centrado */
export function encaixa(iw, ih, area, foco, sMax = Infinity) {
  const fw = (foco.x1 - foco.x0) * iw;
  const fh = (foco.y1 - foco.y0) * ih;
  const s = Math.min(area.w / fw, area.h / fh, sMax);
  const cx = ((foco.x0 + foco.x1) / 2) * iw;
  const cy = ((foco.y0 + foco.y1) / 2) * ih;
  return { x: area.x + area.w / 2 - cx * s, y: area.y + area.h / 2 - cy * s, s };
}

export const aplica = (el, t) => gsap.set(el, { x: t.x, y: t.y, scale: t.s, transformOrigin: '0 0' });

/** punto de la imagen → escenario */
export const naTela = (t, px, py) => [t.x + px * t.s, t.y + py * t.s];

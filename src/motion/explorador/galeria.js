// Galería: foto del espacio a pantalla completa, dos <img> que se alternan para el disolvido, leyenda y pestañas.
import { gsap } from 'gsap';
import { PREDIO, TIPOLOGIAS } from '../../data/unidades.js';

// dónde queda el sujeto de cada foto (object-position), para que el recorte en pantallas más angostas que 16:9 no pierda lo esencial
// (en una pantalla vertical la foto aparece entera y esto no tiene efecto)
const FOCO_X = {
  tipo: { a_living: 42, a_varanda: 40 },
};

export function criaGaleria(raiz, { reduzido }) {
  const palco = raiz.querySelector('.palco');
  const camada = raiz.querySelector('.galeria');
  const fotos = [...camada.querySelectorAll('.galeria__foto')];
  const onde = camada.querySelector('.galeria__onde');
  const nome = camada.querySelector('.galeria__nome');
  const abas = camada.querySelector('.galeria__abas');
  let atual = 0; // índice de la <img> visible
  let tipologia = 'tipo';
  let andar = PREDIO.exemplo;
  let comodo = null;
  // los espacios del recorrido abierto (con recorridos por apartamento, solo los de ese apartamento)
  let lista = [];
  let titulo = '';
  let ocupado = false;

  // las fotos salen del otimiza.mjs en 1672 y 960 de ancho (el tamaño de las fuentes; nunca ampliadas)
  const largura = () => (palco.clientWidth * Math.min(devicePixelRatio || 1, 2) > 1000 ? 1672 : 960);
  const src = (tip, c) => `/img/${tip}/${c}-${largura()}.webp`;
  const rotulo = (c) => TIPOLOGIAS[tipologia].comodos.find(([id]) => id === c)?.[1] ?? c;

  /** el recorrido que contiene el espacio c (o la tipología entera, sin recorridos) */
  function grupo(tip, c) {
    const t = TIPOLOGIAS[tip];
    const r = t.recorridos && Object.values(t.recorridos).find((g) => g.comodos.some(([id]) => id === c));
    return r ? { comodos: r.comodos, nome: r.nome } : { comodos: t.comodos, nome: t.nome };
  }

  function precarrega(tip, c) {
    for (const [id] of c ? grupo(tip, c).comodos : TIPOLOGIAS[tip].comodos) {
      const i = new Image();
      i.src = src(tip, id);
    }
  }

  function monta(tip, novoAndar, c) {
    tipologia = tip;
    andar = novoAndar;
    const g = grupo(tip, c);
    lista = g.comodos;
    titulo = g.nome;
    abas.innerHTML = '';
    for (const [id, n] of lista) {
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.dataset.comodo = id;
      b.textContent = n;
      abas.append(b);
    }
    onde.textContent = `Piso ${andar} · ${titulo}`;
  }

  function marca(c) {
    comodo = c;
    abas.querySelectorAll('button').forEach((b) => {
      const sim = b.dataset.comodo === c;
      b.classList.toggle('ativa', sim);
      b.setAttribute('aria-selected', sim);
    });
    nome.textContent = rotulo(c);
    const el = fotos[atual];
    el.alt = `${rotulo(c)} del ${titulo.toLowerCase()}, piso ${andar}`;
  }

  /** foto inicial, sin disolvido (la transición de entrada se encarga del movimiento) */
  async function abre(c) {
    const el = fotos[atual];
    el.style.objectPosition = `${FOCO_X[tipologia][c] ?? 50}% 50%`;
    el.src = src(tipologia, c);
    gsap.set(el, { autoAlpha: 1, scale: 1 });
    gsap.set(fotos[1 - atual], { autoAlpha: 0 });
    marca(c);
    await el.decode().catch(() => {});
    precarrega(tipologia, c);
  }

  /** cambio de espacio por disolvido */
  async function troca(c) {
    if (c === comodo || ocupado) return;
    ocupado = true;
    const prox = fotos[1 - atual];
    const ant = fotos[atual];
    prox.style.objectPosition = `${FOCO_X[tipologia][c] ?? 50}% 50%`;
    prox.src = src(tipologia, c);
    await prox.decode().catch(() => {});
    atual = 1 - atual;
    marca(c);
    gsap.set(prox, { zIndex: 2 });
    gsap.set(ant, { zIndex: 1 });
    const tl = gsap.timeline({ onComplete: () => { gsap.set(ant, { autoAlpha: 0 }); ocupado = false; } });
    if (reduzido) tl.fromTo(prox, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 });
    else tl.fromTo(prox, { autoAlpha: 0, scale: 1.04 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power2.out' });
    gsap.fromTo(nome, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.5, delay: 0.15, ease: 'power2.out' });
  }

  abas.addEventListener('click', (e) => {
    const b = e.target.closest('[data-comodo]');
    if (b) troca(b.dataset.comodo);
  });

  // las flechas del teclado cambian de espacio mientras la galería está abierta
  addEventListener('keydown', (e) => {
    if (raiz.dataset.estado !== 'galeria' || !comodo) return;
    const ids = lista.map(([id]) => id);
    const i = ids.indexOf(comodo);
    if (e.key === 'ArrowRight') troca(ids[(i + 1) % ids.length]);
    if (e.key === 'ArrowLeft') troca(ids[(i - 1 + ids.length) % ids.length]);
  });

  return {
    monta,
    abre,
    troca,
    precarrega,
    fotoAtual: () => fotos[atual],
    quadro: camada.querySelector('.galeria__fotos'),
    focoX: (c) => FOCO_X[tipologia][c] ?? 50,
    get comodo() { return comodo; },
    camada,
  };
}

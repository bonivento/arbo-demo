// Explorador del edificio: tres estados en el mismo escenario (fachada → planta → galería, y de regreso).
//
// Tipo (pisos 2 al 20), la "inmersión":
//   1. mira (0.6 s): la fachada se acerca hasta que la losa del piso ocupa el 72% del ancho (92% en el celular), centrada, con el
//      piso encendido y contorneado y el resto oscurecido. Se pinta en canvas, con la placa de la torre en alta (zoom.js);
//   2. el piso sale (0.4 s): la fachada se desenfoca en su lugar y se vuelve transparente, y el piso se disuelve en la maqueta 3D, de frente,
//      en el mismo lugar;
//   3. la cámara sube hasta la vista del corte (Three.js, maquete3d.js) y la tarjeta entra por la derecha. Quieta, la maqueta
//      flota y se puede arrastrar, con límites. El regreso hace el camino inverso.
// Penthouse (piso 21): un clip de Blender parte del cuadro del hero, la cámara sube y termina viendo el penthouse desde arriba, con el
// techo y la terraza, en la misma cámara del corte; el último cuadro se disuelve en la maqueta 3D sin techo. Sin el clip, la inmersión.
// Apertura del sitio: un zoom muy leve cerca del lobby, que retrocede hasta el cuadro normal de la fachada (solo CSS, sin video).
// Ver fotos: la cámara se sumerge por el hueco sin techo hasta la mirada exacta de la foto del espacio y se disuelve en ella.
// Respaldo sin WebGL, con el modelo todavía cargando o con prefers-reduced-motion: la imagen fija del corte, inclinada
// en CSS 3D (solo fades con movimiento reducido). Si el modelo llega después, entra por disolvido sobre la imagen.
import { gsap } from 'gsap';
import { criaFachada } from './fachada.js';
import { CORTE, criaPlanta } from './planta.js';
import { criaGaleria } from './galeria.js';
import { criaZoom } from './zoom.js';
import { aplica, clamp, cobre } from './enquadra.js';
import { ANDARES, PREDIO, TIPOLOGIAS } from '../../data/unidades.js';

const ZOOM = 2.6; // inmersión en la sala sin 3D (la imagen fija se acerca al punto del espacio)
const INCLINA = 55; // grados del corte en el respaldo en CSS 3D
// el lobby del edificio, en píxeles del hero de 2560: lo que manda es el `hall` del andares.json (lo calcula `npm run andares`);
// este valor es el de Arbo
const HALL = [1270, 1235];
const INTRO_ZOOM = 1.1; // cuánto retrocede la fachada cuando abre el sitio
// el clip tiene 78 cuadros a 60 fps (1.3 s); la cámara empieza a moverse en el cuadro 8 y se asienta en el 74 (medido en el video terminado,
// fonte/monta_clipe_video.mjs)
const CLIPE_T0 = 8 / 78;
const CLIPE_T1 = 74 / 78;
const LARGURA_FRENTE = 0.72; // la pose "de frente" del .glb: el frente de la losa ocupa esa fracción del cuadro virtual

const temWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

export function explorador({ lenis, reduzido }) {
  const raiz = document.querySelector('.explorador');
  const palco = raiz.querySelector('.palco');
  const html = document.documentElement;
  const mqMovel = matchMedia('(max-width: 760px)');
  const movel = () => mqMovel.matches;
  const mqFotoInteira = matchMedia('(max-aspect-ratio: 1/1)'); // la misma regla del layout de la galería en explorador.css

  const elFachada = raiz.querySelector('.fachada');
  const cenaFachada = raiz.querySelector('.fachada__cena');
  const veu = raiz.querySelector('.fachada__veu');
  const fachada = criaFachada(raiz, { movel });
  if (reduzido) fachada.mostraNumeros(); // sin el zoom de apertura, la fachada ya nace en el cuadro normal
  const planta = criaPlanta(raiz, { movel, onComodo: (c) => irGaleria(c) });
  const galeria = criaGaleria(raiz, { reduzido });
  const legenda = raiz.querySelector('.galeria__legenda');
  const uiFachada = raiz.querySelectorAll('.fachada__texto, .fachada__dica, .fachada__pe, .fachada__numeros');
  const abas = raiz.querySelector('.galeria__abas');
  const canvas3d = raiz.querySelector('.planta__maquete');
  const zoom = criaZoom({ palco, canvas: raiz.querySelector('.fachada__zoom'), fachada, movel });

  let estado = 'fachada';
  let ocupado = false;

  function poeEstado(e) {
    estado = e;
    raiz.dataset.estado = e;
    for (const [nome, el] of [['fachada', elFachada], ['planta', planta.camada], ['galeria', galeria.camada]]) {
      el.toggleAttribute('inert', nome !== e);
      el.setAttribute('aria-hidden', nome !== e);
    }
  }
  poeEstado('fachada');
  gsap.set([planta.camada, galeria.camada], { autoAlpha: 0 });
  gsap.set(planta.zoom, { transformOrigin: '0 0' });

  function trava(sim) {
    if (sim) {
      lenis?.stop();
      html.classList.add('travado');
    } else {
      html.classList.remove('travado');
      lenis?.start();
    }
  }

  const rolaTopo = () =>
    new Promise((res) => {
      if (scrollY < 2) return res();
      if (!lenis) { scrollTo(0, 0); return res(); }
      lenis.scrollTo(0, { duration: Math.min(1.6, 0.6 + scrollY / 2500), force: true, onComplete: res });
    });

  // ---------- clip del penthouse ----------
  // un <video> para la ida y otro para el regreso; assets.json dice si existen y si existe la placa de la torre
  let assets = {};
  const modelo = raiz.querySelector('.clipe');
  const videos = { ida: modelo, volta: modelo.cloneNode() };
  modelo.after(videos.volta);
  gsap.set(Object.values(videos), { autoAlpha: 0, transformOrigin: '0 0' });
  const temClipe = (k) => !reduzido && !!assets.video?.[k];
  const clipePronto = (k) => temClipe(k) && videos[k].readyState >= 3 && !videos[k].error;

  function preparaClipe() {
    for (const k of Object.keys(videos)) {
      const v = videos[k];
      if (!temClipe(k) || v.getAttribute('src')) continue;
      v.preload = 'auto';
      v.src = assets.video[k];
      v.load();
    }
  }
  fetch('/img/assets.json')
    .then((r) => r.json())
    .then((j) => {
      assets = j;
      zoom.manifesto = j.placa ?? null;
      fachada.nitida(j.torre).catch(() => {});
    })
    .catch(() => {});

  /** resuelve true cuando el video puede reproducirse sin trabarse, false si no lo logra en `ms` */
  const esperaVideo = (v, ms) =>
    new Promise((res) => {
      if (!v.getAttribute('src')) return res(false);
      if (v.readyState >= 3) return res(true);
      const ok = () => { clearTimeout(id); res(true); };
      const id = setTimeout(() => { v.removeEventListener('canplay', ok); res(v.readyState >= 3); }, ms);
      v.addEventListener('canplay', ok, { once: true });
    });

  const umQuadro = (v) => new Promise((r) => ('requestVideoFrameCallback' in v ? v.requestVideoFrameCallback(() => r()) : setTimeout(r, 60)));

  /** el encuadre avanza junto con la cámara del clip, en fracción del clip */
  const curvaClipe = (u) => {
    let f = clamp((u - CLIPE_T0) / (CLIPE_T1 - CLIPE_T0), 0, 1);
    f **= 0.82;
    return f * f * f * (f * (6 * f - 15) + 10);
  };

  /**
   * el bloque del video cubre la pantalla del principio al fin: en el primer cuadro, centrado en la torre, como la fachada; en el último,
   * centrado en el penthouse. La maqueta 3D recibe ese mismo encuadre (poseFimClipe) y solo después va al de la planta.
   */
  function quadrosClipe(v) {
    const vw = v.videoWidth || 1920;
    const vh = v.videoHeight || 1080;
    v.style.width = `${vw}px`;
    v.style.height = `${vh}px`;
    const [fx, fy] = planta.focoFrac('cobertura');
    return { tf: fachada.enquadraPara(vw, vh), tp: cobre(vw, vh, W(), H(), fx, fy), vw };
  }
  const poseFimClipe = (v) => {
    const { tp, vw } = quadrosClipe(v);
    return maquete.pose('corte', { x: tp.x, y: tp.y, s: (tp.s * vw) / CORTE[0] });
  };

  /**
   * reproduce el video con la transformación atada al cuadro mostrado (no al reloj): si se traba, el encuadre espera.
   * `volta` recorre la curva al revés, porque el clip del regreso es el de la ida invertido.
   */
  function acompanha(v, tf, tp, volta) {
    return new Promise((res) => {
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 1.3;
      let fim = false;
      const aplicaU = (u) => {
        const e = curvaClipe(u);
        aplica(v, { x: tf.x + (tp.x - tf.x) * e, y: tf.y + (tp.y - tf.y) * e, s: tf.s + (tp.s - tf.s) * e });
      };
      const acaba = () => {
        if (fim) return;
        fim = true;
        aplicaU(volta ? 0 : 1);
        res();
      };
      const rvfc = 'requestVideoFrameCallback' in v;
      const passo = (_, meta) => {
        if (fim) return;
        const u = clamp((meta?.mediaTime ?? v.currentTime) / dur, 0, 1);
        aplicaU(volta ? 1 - u : u);
        if (v.ended) return acaba();
        if (rvfc) v.requestVideoFrameCallback(passo);
        else requestAnimationFrame(passo);
      };
      v.addEventListener('ended', acaba, { once: true });
      setTimeout(acaba, dur * 1000 + 2500); // garantía si el 'ended' no llega
      passo();
    });
  }

  // ---------- apertura del sitio: un zoom muy leve cerca del lobby, que retrocede hasta el cuadro normal de la fachada ----------
  function introZoom() {
    fachada.ajusta();
    const t0 = fachada.t;
    const f = fachada.res[0] / 2560;
    const hall = fachada.hall ?? HALL;
    const hx = hall[0] * f, hy = hall[1] * f;
    const s = t0.s * INTRO_ZOOM;
    // el lobby mantiene su lugar en la pantalla, jalado un poco hacia el centro; la imagen nunca deja un borde a la vista
    const px = t0.x + hx * t0.s, py = t0.y + hy * t0.s;
    const alvoX = px + (W() / 2 - px) * 0.2, alvoY = py + (H() / 2 - py) * 0.2;
    const e = {
      x: clamp(alvoX - hx * s, W() - fachada.res[0] * s, 0),
      y: clamp(alvoY - hy * s, H() - fachada.res[1] * s, 0),
      s,
    };
    ocupado = true;
    aplica(cenaFachada, e);
    return gsap.to(e, {
      x: t0.x,
      y: t0.y,
      s: t0.s,
      duration: 1.3,
      delay: 0.35, // empieza cuando la pantalla de apertura ya está saliendo
      ease: 'sine.inOut',
      onUpdate: () => aplica(cenaFachada, e),
      onComplete: () => {
        fachada.ajusta();
        fachada.mostraNumeros();
        ocupado = false;
      },
    }).then();
  }

  async function clipeIda() {
    const v = videos.ida;
    const { tf, tp } = quadrosClipe(v);
    fachada.escondeCard(true);
    gsap.set([planta.camada, planta.card, planta.pontos], { autoAlpha: 0 });
    gsap.set(planta.zoom, { x: 0, y: 0, scale: 1 });
    v.currentTime = 0;
    aplica(v, tf);
    try {
      await v.play();
      await umQuadro(v);
    } catch (e) {
      gsap.set(v, { autoAlpha: 0 });
      throw e;
    }
    // los primeros cuadros son el hero quieto: es cuando el título y el velo salen y el video entra encima
    gsap.to(v, { autoAlpha: 1, duration: 0.08, ease: 'none' });
    gsap.to([...uiFachada, veu], { autoAlpha: 0, duration: 0.14 });
    await acompanha(v, tf, tp, false);

    // la cámara del último cuadro es la del corte: debajo del video, la maqueta sin techo en el mismo encuadre; se disuelve
    // sobre el video y solo entonces se desliza al lugar de la planta
    gsap.set(elFachada, { autoAlpha: 0 });
    gsap.set(planta.camada, { autoAlpha: 1 });
    const usa3d = await espera3d('cobertura', 300);
    const tl = gsap.timeline();
    let B = null;
    if (usa3d) {
      await maquete.usa('cobertura');
      const A = poseFimClipe(v);
      B = maquete.pose('corte', { ...planta.t });
      maquete.setPose(A);
      modoMaquete(true);
      gsap.set(canvas3d, { autoAlpha: 1 });
      const p = { u: 0 };
      tl.to(p, { u: 1, duration: 0.6, ease: 'sine.inOut', onUpdate: () => maquete.setPose(maquete.arco(A, B, p.u)) }, 0.04);
    }
    tl.to(v, { autoAlpha: 0, duration: 0.3, ease: 'power1.inOut' }, 0).add(entradaCard(), 0.25);
    await tl.then();
    v.pause();
    if (B) maquete.assenta(B);
    return true;
  }

  async function clipeVolta() {
    const v = videos.volta;
    const { tf, tp } = quadrosClipe(v);
    fachada.ajusta();
    gsap.to(planta.card, { autoAlpha: 0, duration: 0.25 });
    gsap.to(planta.pontos, { autoAlpha: 0, duration: 0.25 });
    // la maqueta vuelve al encuadre del final del clip, y el video entra encima de ella
    if (modo3d) {
      maquete.solta();
      const A = maquete.poseAtual;
      const B = poseFimClipe(v);
      const p = { u: 0 };
      await gsap.to(p, { u: 1, duration: 0.45, ease: 'sine.inOut', onUpdate: () => maquete.setPose(maquete.arco(A, B, p.u)) }).then();
    }
    v.currentTime = 0;
    aplica(v, tp);
    await gsap.to(v, { autoAlpha: 1, duration: 0.2, ease: 'power1.inOut' }).then();
    gsap.set(planta.camada, { autoAlpha: 0 });
    fachada.ativaSemCard(PREDIO.voo);
    gsap.set(elFachada, { autoAlpha: 1 });
    gsap.set([...uiFachada, veu], { autoAlpha: 0 });
    await v.play();
    await acompanha(v, tf, tp, true);
    gsap.fromTo(veu, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35 });
    gsap.fromTo(uiFachada, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.05, ease: 'power3.out' });
    await gsap.to(v, { autoAlpha: 0, duration: 0.15 }).then();
    v.pause();
    return true;
  }

  // ---------- maqueta 3D ----------
  // el módulo (y three) solo se importa en el primer hover, junto con el .glb de la tipología
  const pode3d = PREDIO.maquete3d !== false && !reduzido && temWebGL();
  // la persona eligió ver el plano en lugar de la maqueta (vale hasta que vuelva a elegir)
  let preferePlano = false;
  const corteImg = raiz.querySelector('.planta__corte');
  const botaoAlterna = raiz.querySelector('.planta__alterna');
  const rotuloAlterna = () => {
    if (!botaoAlterna) return;
    botaoAlterna.hidden = !pode3d;
    botaoAlterna.textContent = modo3d ? 'Ver plano' : 'Ver maqueta 3D';
    botaoAlterna.setAttribute('aria-pressed', String(!modo3d));
  };
  let maquete = null;
  let maqueteP = null;
  let modo3d = false; // la planta está mostrando el canvas (y no la imagen fija)
  const carregadas = {};

  function pegaMaquete() {
    if (!pode3d) return Promise.resolve(null);
    return (maqueteP ||= import('./maquete3d.js')
      .then((m) => {
        maquete = m.criaMaquete({ palco, canvas: canvas3d, movel });
        maquete.aoDesenhar((ps) => planta.moveAncoras(ps));
        maquete.ligaArrasto(raiz.querySelector('.planta__vista'), () => estado === 'planta' && !ocupado);
        return maquete;
      })
      .catch(() => null));
  }

  function carrega3d(tipologia) {
    return pegaMaquete()
      .then((m) => (m ? m.carrega(tipologia) : null))
      .then((r) => {
        if (r) carregadas[tipologia] = true;
        return !!r;
      })
      .catch(() => false);
  }

  /** lo que el clic va a necesitar (placa y modelo): se llama con el hover quieto y en el primer toque */
  function precarrega(andar) {
    if (TIPOLOGIAS[ANDARES[andar]?.tipologia]?.comum) return;
    if (andar === PREDIO.voo) preparaClipe();
    zoom.prepara(andar);
    carrega3d(ANDARES[andar].tipologia);
  }

  /** espera el modelo como máximo `ms`; resuelve si se puede usar ahora */
  function espera3d(tipologia, ms) {
    if (!pode3d || preferePlano) return Promise.resolve(false);
    if (carregadas[tipologia]) return Promise.resolve(true);
    return Promise.race([carrega3d(tipologia), new Promise((res) => setTimeout(() => res(false), ms))]);
  }

  function qFrente(alvo) {
    const s = alvo.w / (LARGURA_FRENTE * CORTE[0]);
    return { x: alvo.x - 0.5 * CORTE[0] * s, y: alvo.y - 0.5 * CORTE[1] * s, s };
  }

  /** el canvas pasa a ser la maqueta de la planta (la imagen fija desaparece por CSS); la viñeta acompaña el encuadre */
  function modoMaquete(sim) {
    modo3d = sim;
    planta.camada.dataset.modo = sim ? '3d' : 'imagem';
    if (sim) planta.poeVinheta();
    else {
      gsap.set(canvas3d, { autoAlpha: 0 });
      planta.pontos2d();
    }
    rotuloAlterna();
  }

  /** disolvido de la imagen fija al canvas, con la cámara en la pose del corte (el modelo llegó después de la transición) */
  // el plano y la maqueta no coinciden cuadro a cuadro: el cambio es un disolvido cruzado (el plano sale mientras la maqueta entra)
  async function assenta3d(dur = 0.5) {
    await maquete.usa(planta.tipologia);
    const pc = maquete.pose('corte', { ...planta.t });
    maquete.setPose(pc);
    maquete.assenta(pc);
    planta.poeVinheta();
    gsap.set(canvas3d, { autoAlpha: 0 });
    modo3d = true;
    rotuloAlterna();
    await gsap.timeline()
      .to(canvas3d, { autoAlpha: 1, duration: dur, ease: 'power1.inOut' }, 0)
      .to(corteImg, { autoAlpha: 0, duration: dur * 0.8, ease: 'power1.inOut' }, 0)
      .then();
    planta.camada.dataset.modo = '3d';
    gsap.set(corteImg, { clearProps: 'opacity,visibility' });
  }

  /** de la maqueta al plano: el plano entra encima y la maqueta se apaga */
  async function assentaPlano(dur = 0.5) {
    if (maquete) maquete.solta();
    gsap.set(corteImg, { autoAlpha: 0 });
    planta.camada.dataset.modo = 'imagem';
    modo3d = false;
    planta.pontos2d();
    rotuloAlterna();
    await gsap.timeline()
      .to(corteImg, { autoAlpha: 1, duration: dur, ease: 'power1.inOut' }, 0)
      .to(canvas3d, { autoAlpha: 0, duration: dur, ease: 'power1.inOut' }, 0.1)
      .then();
    gsap.set(corteImg, { clearProps: 'opacity,visibility' });
  }

  botaoAlterna?.addEventListener('click', async () => {
    if (ocupado || estado !== 'planta' || !pode3d) return;
    ocupado = true;
    gsap.to(planta.pontos, { autoAlpha: 0, duration: 0.2 });
    if (modo3d) {
      preferePlano = true;
      await assentaPlano();
    } else {
      preferePlano = false;
      const ok = await carrega3d(planta.tipologia);
      if (ok) await assenta3d();
    }
    gsap.to(planta.pontos, { autoAlpha: 1, duration: 0.35 });
    ocupado = false;
  });

  // ---------- fachada: hover, clic y toque ----------
  let ponteiro = 'mouse';
  let parado = 0;
  palco.addEventListener('pointerdown', (e) => (ponteiro = e.pointerType));
  // el piso bajo el puntero: el número al lado de la torre vale tanto como la franja misma del piso
  const andarDoAlvo = (e) => +e.target.closest?.('.numero-andar')?.dataset.andar || fachada.andarEm(e.clientX, e.clientY);
  palco.addEventListener('pointermove', (e) => {
    if (estado !== 'fachada' || ocupado || e.pointerType !== 'mouse') return;
    const a = andarDoAlvo(e);
    fachada.acende(a);
    elFachada.style.cursor = a ? 'pointer' : '';
    // el mouse se detuvo en un piso: ya busca la placa y el modelo, para que el clic no espere
    clearTimeout(parado);
    if (a) parado = setTimeout(() => precarrega(a), 160);
  });
  palco.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && estado === 'fachada' && !ocupado) fachada.acende(0);
  });
  elFachada.addEventListener('click', (e) => {
    if (estado !== 'fachada' || ocupado) return;
    if (e.target.closest('.card-andar__ver')) return abrir(fachada.ativo);
    if (e.target.closest('.card-andar, .fachada__lista')) return;
    const a = andarDoAlvo(e);
    if (ponteiro === 'mouse') return a && abrir(a);
    // toque: el primer toque selecciona (tarjeta con "Ver planta"); tocar de nuevo el mismo piso abre
    if (a && a === fachada.ativo) return abrir(a);
    fachada.acende(a);
    if (a) precarrega(a);
  });
  raiz.querySelector('.fachada__lista').addEventListener('click', (e) => {
    const a = +e.target.closest('[data-andar]')?.dataset.andar;
    if (a) abrir(a);
  });

  // ---------- planta ----------
  planta.card.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (acao === 'fotos') irGaleria(planta.primeiroComodo()); // la galería abre por el primer espacio (la sala del tipo A)
    if (acao === 'fachada') voltarFachada();
  });
  raiz.querySelector('.galeria__voltar').addEventListener('click', () => voltarPlanta());
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || ocupado) return;
    if (estado === 'galeria') voltarPlanta();
    else if (estado === 'planta') voltarFachada();
  });

  // ---------- transiciones ----------
  const W = () => palco.clientWidth;
  const H = () => palco.clientHeight;
  const fracLaje = () => (movel() ? 0.92 : 0.72);

  function entradaCard() {
    const tl = gsap.timeline();
    tl.fromTo(planta.card, { autoAlpha: 0, x: movel() ? 0 : 56, y: movel() ? 24 : 0 }, { autoAlpha: 1, x: 0, y: 0, duration: 0.55, ease: 'power3.out' }, 0)
      .fromTo(planta.pontos, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: 'power1.out' }, 0.1);
    return tl;
  }

  async function abrir(andar) {
    if (ocupado || !andar || estado !== 'fachada') return;
    const tipA = TIPOLOGIAS[ANDARES[andar]?.tipologia];
    if (tipA?.comum) {
      // nivel común: no hay planta; la página baja hasta las amenidades
      const alvo = document.querySelector(tipA.destino ?? '#lazer');
      fachada.acende(0);
      if (alvo) lenis ? lenis.scrollTo(alvo, { duration: 1.4, offset: -10 }) : alvo.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    ocupado = true;
    await rolaTopo();
    trava(true);
    await fachada.pronta;
    await fachada.mascaras;
    await planta.carregaHotspots;
    fachada.acende(andar);
    modoMaquete(false);
    if (!reduzido) precarrega(andar);
    // la mira no depende de la planta: el corte se decodifica mientras la fachada se acerca
    const preenchida = planta.preenche(andar);
    if (reduzido) await preenchida;
    const tipo = ANDARES[andar].tipologia;
    new Image().src = `/img/${tipo}/${TIPOLOGIAS[tipo].comodos[0][0]}-${W() * Math.min(devicePixelRatio || 1, 2) > 1000 ? 1672 : 960}.webp`;
    if (reduzido) await fadeIda();
    else {
      let foi = false;
      if (andar === PREDIO.voo) {
        await preenchida;
        foi = (clipePronto('ida') || (await esperaVideo(videos.ida, 900))) && (await clipeIda().catch(() => false));
      }
      if (!foi) await mergulhoIda(andar, preenchida);
    }
    poeEstado('planta');
    planta.card.querySelector('.planta__nome').focus({ preventScroll: true });
    ocupado = false;
    // el modelo no llegó a tiempo para la transición: entra por disolvido cuando llegue
    rotuloAlterna();
    if (pode3d && !modo3d && !preferePlano) {
      const tip = planta.tipologia;
      carrega3d(tip).then((ok) => {
        if (ok && !modo3d && !ocupado && estado === 'planta' && planta.tipologia === tip) assenta3d();
      });
    }
  }

  async function voltarFachada() {
    if (ocupado || estado !== 'planta') return;
    ocupado = true;
    const andar = planta.andar;
    if (reduzido) await fadeVolta();
    else {
      const foi = andar === PREDIO.voo && clipePronto('volta') && (await clipeVolta().catch(() => false));
      if (!foi) await mergulhoVolta(andar);
    }
    if (maquete) maquete.solta();
    modoMaquete(false);
    poeEstado('fachada');
    trava(false);
    fachada.acende(0);
    ocupado = false;
  }

  // ---------- movimiento reducido: solo fades ----------
  function fadeIda() {
    fachada.escondeCard();
    gsap.set(planta.zoom, { x: 0, y: 0, scale: 1 });
    gsap.set([planta.card, planta.pontos], { autoAlpha: 1 });
    const tl = gsap.timeline();
    tl.to(elFachada, { autoAlpha: 0, duration: 0.45 }, 0).fromTo(planta.camada, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45 }, 0);
    return tl.then();
  }

  function fadeVolta() {
    fachada.ajusta();
    gsap.set([...uiFachada, veu], { autoAlpha: 1, y: 0 });
    const tl = gsap.timeline();
    tl.to(planta.camada, { autoAlpha: 0, duration: 0.45 }, 0).to(elFachada, { autoAlpha: 1, duration: 0.45 }, 0);
    return tl.then();
  }

  // ---------- mira, hendidura y maqueta 3D (o corte en CSS 3D) ----------
  /** dónde queda la losa del piso en la pantalla al final de la mira */
  function alvoMira(andar) {
    const t1 = fachada.zoomPara(andar, fracLaje());
    const g = fachada.geo(andar);
    return { t1, alvo: { x: t1.x + g.cx * t1.s, y: t1.y + g.cy * t1.s, w: (g.x1 - g.x0) * t1.s } };
  }

  /** respaldo: el corte inclinado (casi de frente), con el centro de la maqueta sobre la losa del piso */
  function inclinado(alvo) {
    const { fx, fy, mw } = planta.focoTela();
    return {
      origem: `${fx}px ${fy}px`,
      inclinado: { rotationX: INCLINA, x: alvo.x - fx, y: alvo.y - fy, scale: alvo.w / mw },
      deitado: { rotationX: 0, x: 0, y: 0, scale: 1 },
    };
  }
  // en el celular la vista del corte es una franja con overflow oculto: inclinado, el corte queda sobre el piso, fuera de ella
  const vista = raiz.querySelector('.planta__vista');
  function preparaInclinacao(origem) {
    vista.style.overflow = 'visible';
    gsap.set(planta.zoom, { transformOrigin: origem, transformPerspective: Math.max(W(), H()) * 0.85 });
  }
  function soltaInclinacao() {
    vista.style.overflow = '';
    gsap.set(planta.zoom, { clearProps: 'transform,transformOrigin' });
    gsap.set(planta.zoom, { x: 0, y: 0, scale: 1, transformOrigin: '0 0' });
  }

  // la pintura del zoom sigue el reloj de GSAP mientras la fachada está en el canvas
  let pintando = null;
  function pintaZoom(e) {
    if (pintando) gsap.ticker.remove(pintando);
    pintando = e ? () => zoom.pinta(e) : null;
    if (pintando) gsap.ticker.add(pintando);
  }

  async function mergulhoIda(andar, preenchida) {
    fachada.ajusta();
    const { t1, alvo } = alvoMira(andar);
    fachada.escondeCard(true);
    gsap.set([planta.camada, planta.card, planta.pontos], { autoAlpha: 0 });
    gsap.set(planta.zoom, { x: 0, y: 0, scale: 1 });
    zoom.prepara(andar);

    // la fachada pasa de la pila de capas al canvas: mismo cuadro, sin salto
    const e = { ...fachada.t, andar, escurece: 0, mira: 0, opacidade: 1, blur: 0, faixa: 1 };
    zoom.pinta(e);
    gsap.set(zoom.canvas, { autoAlpha: 1 });
    gsap.set(cenaFachada, { visibility: 'hidden' });
    pintaZoom(e);

    // 1. mira
    const tl = gsap.timeline();
    tl.to([...uiFachada, veu], { autoAlpha: 0, duration: 0.2, ease: 'power2.in' }, 0)
      .to(e, { x: t1.x, y: t1.y, s: t1.s, duration: 0.6, ease: 'power3.inOut' }, 0)
      .to(e, { escurece: 0.42, duration: 0.4, ease: 'power1.out' }, 0.06)
      .to(e, { mira: 1, duration: 0.2, ease: 'power1.out' }, 0.16);
    // el piso sale al final de la desaceleración
    await gsap.delayedCall(0.54, () => {}).then();
    await preenchida; // el encuadre final (planta.t) solo existe después de esto
    const tipologia = ANDARES[andar].tipologia;
    const usa3d = await espera3d(tipologia, 500);

    // debajo de la fachada: la maqueta de frente, o el corte inclinado
    palco.style.backgroundColor = 'var(--fundo-corte)';
    gsap.set(elFachada, { zIndex: 3 });
    const ci = inclinado(alvo);
    let A, B;
    if (usa3d) {
      await maquete.usa(tipologia);
      A = maquete.pose('frente', qFrente(alvo));
      B = maquete.pose('corte', { ...planta.t });
      maquete.setPose(A);
      modoMaquete(true);
      gsap.set(canvas3d, { autoAlpha: 1 });
    } else {
      preparaInclinacao(ci.origem);
      gsap.set(planta.zoom, ci.inclinado);
    }
    gsap.set(planta.camada, { autoAlpha: 1 });

    // 2. el piso sale
    const tl2 = gsap.timeline();
    tl2.to(e, { opacidade: 0, blur: 16, duration: 0.4, ease: 'power2.in' }, 0)
      .to(e, { faixa: 0, duration: 0.28, ease: 'power1.inOut' }, 0.08);

    // 3. la cámara sube hasta la vista del corte
    await gsap.delayedCall(0.1, () => {}).then();
    const tl3 = gsap.timeline();
    if (usa3d) {
      const p = { u: 0 };
      tl3.to(p, { u: 1, duration: 1.3, ease: 'power2.inOut', onUpdate: () => maquete.setPose(maquete.arco(A, B, p.u)) }, 0).add(entradaCard(), 0.8);
    } else {
      tl3.to(planta.zoom, { ...ci.deitado, duration: 1.1, ease: 'power2.inOut' }, 0).add(entradaCard(), 0.7);
    }
    await tl2.then();
    pintaZoom(null);
    zoom.limpa();
    gsap.set(zoom.canvas, { autoAlpha: 0 });
    await tl3.then();
    if (usa3d) maquete.assenta(B);
    else soltaInclinacao();
    gsap.set(elFachada, { autoAlpha: 0, zIndex: '' });
    gsap.set(cenaFachada, { clearProps: 'visibility' });
    palco.style.backgroundColor = '';
  }

  async function mergulhoVolta(andar) {
    fachada.ajusta(); // la escena desaparece bajo la planta: aquí solo recalcula el cuadro normal (t0)
    const t0 = fachada.t;
    const { t1, alvo } = alvoMira(andar);
    const ci = inclinado(alvo);
    palco.style.backgroundColor = 'var(--fundo-corte)';
    gsap.to(planta.card, { autoAlpha: 0, x: movel() ? 0 : 32, duration: 0.3, ease: 'power2.in' });
    gsap.to(planta.pontos, { autoAlpha: 0, duration: 0.25 });

    // 1. la cámara baja del corte hasta el departamento de frente
    if (modo3d) {
      maquete.solta();
      const A = maquete.poseAtual;
      const B = maquete.pose('frente', qFrente(alvo));
      const p = { u: 0 };
      gsap.to(p, { u: 1, duration: 1.05, ease: 'power2.inOut', onUpdate: () => maquete.setPose(maquete.arco(A, B, p.u)) });
      await gsap.delayedCall(0.9, () => {}).then();
    } else {
      preparaInclinacao(ci.origem);
      gsap.set(planta.zoom, ci.deitado);
      gsap.to(planta.zoom, { ...ci.inclinado, duration: 0.9, ease: 'power2.inOut', delay: 0.05 });
      await gsap.delayedCall(0.9, () => {}).then(); // la fachada empieza a cerrarse al final de la inclinación
    }

    // 2. la fachada cierra el hueco, en el canvas
    const e = { x: t1.x, y: t1.y, s: t1.s, andar, escurece: 0.42, mira: 1, opacidade: 0, blur: 16, faixa: 0 };
    zoom.prepara(andar);
    fachada.ativaSemCard(andar);
    gsap.set([...uiFachada, veu], { autoAlpha: 0 });
    gsap.set(cenaFachada, { visibility: 'hidden' });
    zoom.pinta(e);
    gsap.set(zoom.canvas, { autoAlpha: 1 });
    pintaZoom(e);
    gsap.set(elFachada, { autoAlpha: 1, zIndex: 3 });
    const tl = gsap.timeline();
    tl.to(e, { faixa: 1, duration: 0.25, ease: 'power1.inOut' }, 0)
      .to(e, { opacidade: 1, blur: 0, duration: 0.36, ease: 'power2.out' }, 0.04)
      .call(() => {
        gsap.set(planta.camada, { autoAlpha: 0 });
        if (!modo3d) soltaInclinacao();
        gsap.set(elFachada, { zIndex: '' });
        palco.style.backgroundColor = '';
      }, null, 0.4)
      // 3. el zoom sale hasta el cuadro normal, ya empalmado con el cierre
      .to(e, { x: t0.x, y: t0.y, s: t0.s, duration: 0.65, ease: 'power3.inOut' }, 0.36)
      .to(e, { escurece: 0, duration: 0.5, ease: 'power1.inOut' }, 0.46)
      .to(e, { mira: 0, duration: 0.3 }, 0.52)
      .to(veu, { autoAlpha: 1, duration: 0.4 }, 0.65)
      .fromTo(uiFachada, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.05, ease: 'power3.out' }, 0.75);
    await tl.then();
    pintaZoom(null);
    gsap.set(cenaFachada, { clearProps: 'visibility' });
    gsap.set(zoom.canvas, { autoAlpha: 0 });
    zoom.limpa();
  }

  // ---------- galería ----------
  /** dónde queda el cuadro virtual para coincidir con la foto: en su rectángulo en una pantalla vertical, en object-fit: cover en el resto */
  function qFoto(comodo) {
    if (mqFotoInteira.matches) {
      const r = galeria.quadro.getBoundingClientRect();
      const p = palco.getBoundingClientRect();
      return { x: r.left - p.left, y: r.top - p.top, s: r.width / CORTE[0] };
    }
    const fx = galeria.focoX(comodo) / 100;
    const s = Math.max(W() / CORTE[0], H() / CORTE[1]);
    return { x: (W() - CORTE[0] * s) * fx, y: (H() - CORTE[1] * s) * 0.5, s };
  }

  let posesGaleria = null; // de dónde partió la inmersión y adónde llegó

  async function irGaleria(comodo) {
    if (ocupado || estado !== 'planta') return;
    ocupado = true;
    galeria.monta(planta.tipologia, planta.andar, comodo);
    await galeria.abre(comodo);
    const foto = galeria.fotoAtual();
    gsap.set(galeria.camada, { autoAlpha: 0 });
    gsap.set([legenda, abas], { autoAlpha: 0 });
    const tl = gsap.timeline();
    if (reduzido) {
      tl.to(galeria.camada, { autoAlpha: 1, duration: 0.45 }).set([legenda, abas], { autoAlpha: 1 });
    } else if (modo3d) {
      // la cámara entra por el hueco sin techo y termina en la mirada de la foto; la foto se disuelve cuando los cuadros coinciden
      maquete.solta();
      const A = maquete.poseAtual;
      const B = maquete.pose(planta.chavePose(comodo), qFoto(comodo));
      posesGaleria = { A: maquete.pose('corte', { ...planta.t }), B };
      const p = { u: 0 };
      gsap.set(foto, { scale: 1, transformOrigin: '50% 50%' });
      tl.to(planta.card, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0)
        .to(planta.pontos, { autoAlpha: 0, duration: 0.25 }, 0)
        .to(p, { u: 1, duration: 1.8, ease: 'power2.inOut', onUpdate: () => maquete.setPose(maquete.mergulho(A, B, p.u)) }, 0)
        .to(galeria.camada, { autoAlpha: 1, duration: 0.5, ease: 'power1.inOut' }, 1.3)
        .fromTo([legenda, abas], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' }, 1.6);
    } else {
      const [hx, hy] = planta.pontoDe(comodo);
      const cx = W() / 2, cy = H() / 2;
      gsap.set(foto, { scale: 1.08, transformOrigin: '50% 50%' });
      tl.to(planta.card, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0)
        .to(planta.zoom, { x: cx - hx * ZOOM, y: cy - hy * ZOOM, scale: ZOOM, duration: 1.0, ease: 'power2.inOut' }, 0)
        .to(planta.zoom, { filter: 'blur(4px)', duration: 0.4, ease: 'power1.in' }, 0.5)
        .to(galeria.camada, { autoAlpha: 1, duration: 0.55, ease: 'power1.inOut' }, 0.5)
        .to(foto, { scale: 1, duration: 1.2, ease: 'power3.out' }, 0.5)
        .fromTo([legenda, abas], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' }, 0.95);
    }
    await tl.then();
    gsap.set(planta.camada, { autoAlpha: 0 });
    poeEstado('galeria');
    galeria.camada.querySelector('.galeria__abas .ativa')?.focus({ preventScroll: true });
    ocupado = false;
  }

  async function voltarPlanta() {
    if (ocupado || estado !== 'galeria') return;
    ocupado = true;
    const foto = galeria.fotoAtual();
    const tl = gsap.timeline();
    gsap.set(planta.camada, { autoAlpha: 1 });
    if (reduzido) {
      gsap.set(planta.zoom, { x: 0, y: 0, scale: 1 });
      tl.to(galeria.camada, { autoAlpha: 0, duration: 0.45 }).set(planta.card, { autoAlpha: 1 });
    } else if (modo3d) {
      // el espacio pudo haber cambiado en las pestañas: el regreso parte de la mirada del espacio que está en la pantalla
      const A = maquete.pose('corte', { ...planta.t });
      const B = maquete.pose(planta.chavePose(galeria.comodo), qFoto(galeria.comodo));
      posesGaleria = { A, B };
      const p = { u: 1 };
      gsap.set(planta.card, { autoAlpha: 0 });
      maquete.setPose(maquete.mergulho(A, B, 1));
      tl.to([legenda, abas], { autoAlpha: 0, duration: 0.25 }, 0)
        .to(galeria.camada, { autoAlpha: 0, duration: 0.45, ease: 'power1.inOut' }, 0.05)
        .to(p, { u: 0, duration: 1.7, ease: 'power2.inOut', onUpdate: () => maquete.setPose(maquete.mergulho(A, B, p.u)) }, 0.1)
        .add(entradaCard(), 1.15);
      await tl.then();
      maquete.assenta(A);
    } else {
      const [hx, hy] = planta.pontoDe(galeria.comodo);
      const cx = W() / 2, cy = H() / 2;
      gsap.set(planta.zoom, { x: cx - hx * ZOOM, y: cy - hy * ZOOM, scale: ZOOM, filter: 'blur(4px)' });
      gsap.set(planta.card, { autoAlpha: 0 });
      tl.to([legenda, abas], { autoAlpha: 0, duration: 0.25 }, 0)
        .to(foto, { scale: 1.08, duration: 0.7, ease: 'power2.in' }, 0)
        .to(galeria.camada, { autoAlpha: 0, duration: 0.5, ease: 'power1.inOut' }, 0.25)
        .to(planta.zoom, { x: 0, y: 0, scale: 1, duration: 1.05, ease: 'power3.out' }, 0.25)
        .to(planta.zoom, { filter: 'blur(0px)', duration: 0.5 }, 0.3)
        .add(entradaCard(), 0.7);
    }
    await tl.then();
    gsap.set(planta.zoom, { clearProps: 'filter' });
    gsap.set(foto, { scale: 1 });
    poeEstado('planta');
    ocupado = false;
  }

  /** regresa a la fachada sin animación (enlace de la nav mientras la planta o la galería están abiertas) */
  function fechaJa() {
    if (estado === 'fachada') return;
    const vs = Object.values(videos);
    gsap.killTweensOf([cenaFachada, elFachada, planta.camada, planta.zoom, planta.card, planta.pontos, galeria.camada, veu, ...uiFachada, ...vs]);
    vs.forEach((v) => v.pause());
    gsap.set([planta.camada, galeria.camada, ...vs], { autoAlpha: 0 });
    gsap.set(elFachada, { autoAlpha: 1, zIndex: '' });
    gsap.set([...uiFachada, veu], { autoAlpha: 1, y: 0 });
    gsap.set(planta.pontos, { autoAlpha: 1 });
    gsap.set(planta.zoom, { clearProps: 'filter' });
    soltaInclinacao();
    pintaZoom(null);
    gsap.set(zoom.canvas, { autoAlpha: 0 });
    gsap.set(cenaFachada, { clearProps: 'visibility' });
    if (maquete) maquete.solta();
    modoMaquete(false);
    palco.style.backgroundColor = '';
    fachada.ajusta();
    fachada.acende(0);
    poeEstado('fachada');
    trava(false);
    ocupado = false;
  }

  // ---------- redimensionar ----------
  let rz = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      if (ocupado) return;
      fachada.ajusta();
      planta.ajusta();
      if (modo3d && maquete) {
        planta.poeVinheta();
        if (estado === 'planta') maquete.assenta(maquete.pose('corte', { ...planta.t }));
      }
    });
  });

  return {
    pronta: fachada.pronta,
    introZoom,
    abrir,
    fechaJa,
    get estado() { return estado; },
  };
}

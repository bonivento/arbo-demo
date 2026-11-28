// Planta: el corte de la tipología encuadrado a la izquierda (o arriba, en el celular), los puntos de los espacios (hotspots.json,
// en fracción de la imagen: proyectados desde Blender o marcados en el `npm run marcador`) y la tarjeta con los datos de la unidad,
// o con la lista de las unidades del piso cuando la tipología tiene varias por piso.
import { ANDARES, PREDIO, STATUS, TIPOLOGIAS } from '../../data/unidades.js';
import { aplica, encaixa } from './enquadra.js';

// tamaño lógico del corte (el bloque de la escena): los puntos y el FOCO son fracciones de él. La imagen puede tener más píxeles
// (los cortes salen en 2880 y 1440 del otimiza.mjs) y se elige por la densidad de la pantalla.
export const CORTE = [1600, 900];
// rectángulo que ocupa la maqueta en el corte (fracción de la imagen): es lo que tiene que caber en el área libre del escenario.
// Lo que manda es el `foco` del hotspots.json (lo graba `npm run marcador`); estos valores son los de Arbo.
const FOCO_ARBO = {
  tipo: { x0: 0.07, y0: 0.16, x1: 0.715, y1: 0.84 },
  cobertura: { x0: 0.08, y0: 0.15, x1: 0.695, y1: 0.84 },
};

export function criaPlanta(raiz, { movel, onComodo }) {
  const palco = raiz.querySelector('.palco');
  const camada = raiz.querySelector('.planta');
  const vista = raiz.querySelector('.planta__vista');
  const zoom = raiz.querySelector('.planta__zoom');
  const cena = raiz.querySelector('.planta__cena');
  const corte = raiz.querySelector('.planta__corte');
  const pontos = raiz.querySelector('.planta__pontos');
  const card = raiz.querySelector('.planta__card');
  const lista = card.querySelector('.planta__comodos');

  cena.style.width = `${CORTE[0]}px`;
  cena.style.height = `${CORTE[1]}px`;

  let hotspots = null;
  const carregaHotspots = fetch('/img/hotspots.json').then((r) => r.json()).then((j) => (hotspots = j)).catch(() => (hotspots = {}));
  const FOCO = new Proxy({}, { get: (_, tip) => hotspots?.foco?.[tip] ?? FOCO_ARBO[tip] ?? { x0: 0.08, y0: 0.15, x1: 0.72, y1: 0.85 } });

  let t = { x: 0, y: 0, s: 1 };
  let tipologia = 'tipo';
  let andar = PREDIO.exemplo;
  // el ancho del corte en píxeles del dispositivo decide la versión: arriba de ~1600, la de 2880
  const largura = () => (CORTE[0] * t.s * Math.min(devicePixelRatio || 1, 3) > 1600 ? 2880 : 1440);

  function area() {
    const w = palco.clientWidth;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 70;
    if (movel()) {
      const vh = vista.clientHeight;
      return { x: 6, y: navH + 4, w: w - 12, h: vh - navH - 10 };
    }
    const m = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--margem')) || 32;
    const cw = card.offsetWidth || 360;
    return { x: m, y: navH + 24, w: w - cw - m * 3.2, h: palco.clientHeight - navH - m * 1.6 - 24 };
  }

  function ajusta() {
    t = encaixa(CORTE[0], CORTE[1], area(), FOCO[tipologia], movel() ? 0.6 : 1.2);
    aplica(cena, t);
    cena.style.setProperty('--inv', 1 / t.s);
  }

  function preenche(novoAndar) {
    andar = novoAndar;
    const u = ANDARES[andar];
    tipologia = u.tipologia;
    const tip = TIPOLOGIAS[tipologia];
    camada.dataset.tipologia = tipologia;
    palco.style.setProperty('--fundo-corte', tip.corte.fundo);
    corte.alt = `Maqueta cortada: ${tip.nome.toLowerCase()} del piso ${andar}, sin techo, con los muebles`;

    const q = (s) => card.querySelector(s);
    q('.planta__andar').innerHTML = `Piso ${andar} <span class="selo" data-status="${u.status}"><i></i><b>${STATUS[u.status]}</b></span>`;
    q('.planta__nome').textContent = tip.titulo(andar);
    q('.planta__numeros').innerHTML = tip.numeros.map(([n, r]) => `<div><dt>${r}</dt><dd>${n}</dd></div>`).join('');
    q('.planta__preco').textContent = u.precoCard;
    q('.planta__texto').textContent = tip.texto;
    listaUnidades(u);

    lista.innerHTML = '';
    pontos.innerHTML = '';
    const hs = hotspots?.[tipologia] ?? {};
    if (tip.recorridos && u.unidades) {
      preencheRecorridos(tip, u, hs);
    } else tip.comodos.forEach(([id, nome], i) => {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" data-comodo="${id}"><span class="planta__n">${String(i + 1).padStart(2, '0')}</span>${nome}<span class="planta__seta" aria-hidden="true">→</span></button>`;
      lista.append(li);
      const p = hs[id];
      if (!p) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ponto';
      b.dataset.comodo = id;
      b.style.left = `${p[0] * CORTE[0]}px`;
      b.style.top = `${p[1] * CORTE[1]}px`;
      b.setAttribute('aria-label', `Ver fotos: ${nome}`);
      b.innerHTML = `<span class="ponto__alvo"><i></i></span><span class="ponto__rotulo">${nome}</span>`;
      pontos.append(b);
    });
    ajusta();
    const src = `${tip.corte.img}-${largura()}.webp`;
    if (!corte.src.endsWith(src)) corte.src = src;
    return corte.decode().catch(() => {});
  }

  // ---------- planta del piso con recorridos: un punto por apartamento, que abre el recorrido de su tipo ----------
  let ultimo = null; // el final del apartamento que abrió la galería (de su punto sale y a él regresa la inmersión)
  const primeiro = (tip, r) => tip.recorridos[r]?.comodos[0]?.[0];
  function preencheRecorridos(tip, u, hs) {
    Object.entries(tip.recorridos).forEach(([r, rec], i) => {
      const nums = u.unidades.filter((x) => x.recorrido === r).map((x) => x.numero);
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" data-comodo="${primeiro(tip, r)}"><span class="planta__n">${String(i + 1).padStart(2, '0')}</span>Recorrer el ${rec.nome.replace('Apartamento', 'apartamento')}<small class="planta__nums">${nums.join(' · ')}</small><span class="planta__seta" aria-hidden="true">→</span></button>`;
      lista.append(li);
    });
    for (const x of u.unidades) {
      const p = hs[x.final];
      if (!p) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ponto';
      b.dataset.un = x.final;
      const nome = `${x.numero} · Tipo ${x.tipo}`;
      if (x.recorrido) {
        b.dataset.comodo = primeiro(tip, x.recorrido);
        b.setAttribute('aria-label', `Recorrer el apartamento ${x.numero}, tipo ${x.tipo}`);
      } else {
        b.classList.add('ponto--sem');
        b.setAttribute('aria-label', `Apartamento ${x.numero}, tipo ${x.tipo}: sin recorrido todavía`);
      }
      b.style.left = `${p[0] * CORTE[0]}px`;
      b.style.top = `${p[1] * CORTE[1]}px`;
      b.innerHTML = `<span class="ponto__alvo"><i></i></span><span class="ponto__rotulo">${nome}${x.recorrido ? '' : ' · sin recorrido'}</span>`;
      pontos.append(b);
    }
  }

  // varias unidades por piso: la lista entra justo debajo del precio (solo existe en ese caso)
  let unidadesEl = null;
  function listaUnidades(u) {
    card.classList.toggle('planta__card--unidades', !!u.unidades);
    if (!u.unidades) {
      unidadesEl?.remove();
      unidadesEl = null;
      return;
    }
    if (!unidadesEl) {
      unidadesEl = document.createElement('ul');
      unidadesEl.className = 'planta__unidades';
      unidadesEl.setAttribute('aria-label', 'Unidades del piso');
      card.querySelector('.planta__preco').after(unidadesEl);
      liga(unidadesEl);
      unidadesEl.addEventListener('keydown', (e) => {
        const el = (e.key === 'Enter' || e.key === ' ') && e.target.closest('li[data-comodo]');
        if (!el) return;
        e.preventDefault();
        ultimo = el.dataset.un;
        onComodo(el.dataset.comodo);
      });
    }
    unidadesEl.innerHTML = u.unidades
      .map((un) => {
        const conta = (n, um, varios) => n && `${n} ${n === 1 ? um : varios}`;
        const m2 = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : v);
        const desc = [un.tipo && `Tipo ${un.tipo}`, un.area && `${m2(un.area)} m²${un.privada ? ' const.' : ''}`, un.privada && `${m2(un.privada)} m² priv.`, conta(un.dormitorios, 'alcoba', 'alcobas'), conta(un.suites, 'suite', 'suites'), conta(un.vagas, 'estac.', 'estac.')].filter(Boolean).join(' · ');
        const valor = un.status === 'vendido' ? 'Vendida' : un.preco;
        const rec = un.recorrido && TIPOLOGIAS[tipologia].recorridos?.[un.recorrido];
        const abre = rec ? ` data-comodo="${rec.comodos[0][0]}" data-un="${un.final}" tabindex="0" role="button" aria-label="Recorrer el apartamento ${un.numero}"` : '';
        return `<li data-status="${un.status}"${abre}><span class="planta__un-num">${un.numero}</span><span class="planta__un-desc">${desc}<span class="selo" data-status="${un.status}"><i></i><b>${STATUS[un.status]}</b></span></span><span class="planta__un-preco">${valor}</span></li>`;
      })
      .join('');
  }

  // resaltado cruzado: punto ↔ elemento de la lista
  const destaca = (id) => {
    raiz.querySelectorAll('.ponto, .planta__comodos button, .planta__unidades li').forEach((el) => el.classList.toggle('ativo', !!id && el.dataset.comodo === id));
  };
  const sobre = (e) => {
    const el = e.target.closest('[data-comodo]');
    destaca(el ? el.dataset.comodo : null);
  };
  function liga(alvo) {
    alvo.addEventListener('pointerover', sobre);
    alvo.addEventListener('pointerleave', () => destaca(null));
    alvo.addEventListener('focusin', sobre);
    alvo.addEventListener('click', (e) => {
      const el = e.target.closest('[data-comodo]');
      if (!el) return;
      ultimo = el.dataset.un ?? null;
      onComodo(el.dataset.comodo);
    });
  }
  liga(pontos);
  liga(lista);

  /** anclas 3D proyectadas en cada cuadro: { id: [x, y] } en píxeles del escenario → posición dentro del bloque de la escena */
  function moveAncoras(ps) {
    for (const b of pontos.children) {
      const p = ps[b.dataset.un ?? b.dataset.comodo];
      if (!p) continue;
      b.style.left = `${((p[0] - t.x) / t.s).toFixed(1)}px`;
      b.style.top = `${((p[1] - t.y) / t.s).toFixed(1)}px`;
    }
  }

  /** la viñeta del fondo, centrada en la maqueta (en la imagen fija venía del render, alrededor del mismo punto) */
  function poeVinheta() {
    const fo = FOCO[tipologia];
    const cx = t.x + ((fo.x0 + fo.x1) / 2) * CORTE[0] * t.s;
    const cy = t.y + ((fo.y0 + fo.y1) / 2) * CORTE[1] * t.s;
    camada.style.setProperty('--vx', `${cx.toFixed(0)}px`);
    camada.style.setProperty('--vy', `${cy.toFixed(0)}px`);
    camada.style.setProperty('--vr', `${(855 * t.s).toFixed(0)}px`);
  }

  /** los puntos vuelven a su lugar en la imagen del plano (después de la maqueta 3D, que los mueve en cada cuadro) */
  function pontos2d() {
    const hs = hotspots?.[tipologia] ?? {};
    for (const b of pontos.children) {
      const p = hs[b.dataset.un ?? b.dataset.comodo];
      if (!p) continue;
      b.style.left = `${p[0] * CORTE[0]}px`;
      b.style.top = `${p[1] * CORTE[1]}px`;
    }
  }

  /** el apartamento abierto (o el primero del recorrido de `id`): la cámara de la inmersión en la maqueta 3D */
  function unidadeDe(id) {
    const tip = TIPOLOGIAS[tipologia];
    if (!tip.recorridos) return null;
    const r = Object.keys(tip.recorridos).find((k) => tip.recorridos[k].comodos.some(([c]) => c === id));
    const uns = (ANDARES[andar].unidades ?? []).filter((x) => x.recorrido === r);
    return uns.find((y) => y.final === ultimo) ?? uns[0] ?? null;
  }

  return {
    moveAncoras,
    pontos2d,
    /** clave de la pose de la inmersión: el apartamento (u01...) con recorridos, el espacio sin ellos */
    chavePose(id) {
      const u = unidadeDe(id);
      return u ? `u${u.final}` : id;
    },
    /** el primer espacio del recorrido de la tipología (el botón "Ver fotos") */
    primeiroComodo() {
      return TIPOLOGIAS[tipologia].comodos[0][0];
    },
    poeVinheta,
    carregaHotspots,
    preenche,
    ajusta,
    get t() { return t; },
    get tipologia() { return tipologia; },
    get andar() { return andar; },
    /** centro de la maqueta, en fracción del cuadro del corte */
    focoFrac(tip = tipologia) {
      const fo = FOCO[tip];
      return [(fo.x0 + fo.x1) / 2, (fo.y0 + fo.y1) / 2];
    },
    /** centro de la maqueta en el escenario (hacia donde se acerca la fachada) */
    centroFoco() {
      const fo = FOCO[tipologia];
      return [t.x + ((fo.x0 + fo.x1) / 2) * CORTE[0] * t.s, t.y + ((fo.y0 + fo.y1) / 2) * CORTE[1] * t.s];
    },
    /** la maqueta en el escenario: centro y ancho (donde la transición encaja la losa del piso) */
    focoTela() {
      const fo = FOCO[tipologia];
      const [fx, fy] = this.centroFoco();
      return { fx, fy, mw: (fo.x1 - fo.x0) * CORTE[0] * t.s, mh: (fo.y1 - fo.y0) * CORTE[1] * t.s };
    },
    pontos,
    /** posición del hotspot en el escenario (el centro de la pantalla si el espacio no tiene punto) */
    pontoDe(id) {
      const tip = TIPOLOGIAS[tipologia];
      let p = hotspots?.[tipologia]?.[id];
      if (tip.recorridos) {
        const r = Object.keys(tip.recorridos).find((k) => tip.recorridos[k].comodos.some(([c]) => c === id));
        const uns = (ANDARES[andar].unidades ?? []).filter((x) => x.recorrido === r && hotspots?.[tipologia]?.[x.final]);
        const x = uns.find((y) => y.final === ultimo) ?? uns[0];
        p = x && hotspots[tipologia][x.final];
      }
      if (!p) return [palco.clientWidth / 2, palco.clientHeight / 2];
      return [t.x + p[0] * CORTE[0] * t.s, t.y + p[1] * CORTE[1] * t.s];
    },
    zoom,
    card,
    camada,
  };
}

// Datos del edificio, de las tipologías y de las unidades. DEMO para presentación: Costa Serrana · Etapa 2 (Santa Marta).
// Torre interactiva: la de la derecha en el render nocturno. 21 niveles, como el plano: 1 lobby, 2 amenidades (las piscinas del
// piso 2), 3 a 20 apartamentos (las 18 losas del render) y 21 zonas comunes de la cubierta (control de cambios del plano).
// Apartamentos por piso, tipos y áreas: del plano arquitectónico del piso 3 (planta.pdf). Precios: "A consultar". Estatus: todo disponible.

// ---------- el edificio ----------
export const PREDIO = {
  // del primer al último piso con unidades: el mismo número que el mapa de los pisos pinta en R (rgb(andar, 0, 255))
  primeiro: 1,
  ultimo: 21,
  // el piso de ejemplo: los botones "Ver la planta" de las secciones abren en él, y la página se prepara con él
  exemplo: 10,
  // sin vuelo (no hay video del edificio)
  voo: null,
  // maqueta 3D del piso (public/modelos/tipo-*.glb, hecha en código desde el plano: fonte/costa-serrana-herramientas/modelo-piso.mjs);
  // false: la planta es solo la imagen del plano y Three.js no se carga
  maquete3d: true,
  // la regla de los números a la izquierda de la torre: de dos pisos regulares (el lobby y la cubierta tienen otra altura)
  regua: [3, 19],
};

/** la tipología de cada piso (una clave de TIPOLOGIAS) */
export const tipologiaDoAndar = (andar) => ({ 1: 'lobby', 2: 'amenidades', 21: 'cubierta' })[andar] ?? 'tipo';

export const STATUS = {
  disponivel: 'Disponible',
  reservado: 'Reservado',
  vendido: 'Vendido',
  comum: 'Zona común',
};

// estatus por piso, en un edificio de un departamento por piso (lo que no está aquí es "disponivel")
const STATUS_ANDAR = {};

// estatus por apartamento: { 1001: 'vendido', 1003: 'reservado' } [completar con el inventario real]
const STATUS_UNIDADE = {};

const consultar = () => 'A consultar';
// una línea por apartamento, con los datos del plano arquitectónico del piso 3 (planta.pdf, Taller Siete, lámina 1103):
// área construida, privada y de terraza en m², alcobas, baños y el recorrido de fotos que abre (null: sin recorrido todavía)
const un = (final, tipo, area, privada, terraza, dormitorios, banos, recorrido) => ({ final, tipo, area, privada, terraza, dormitorios, banos, recorrido, preco: consultar });

// los recorridos: las fotos salen de los recorridos 360° del tour de cada apartamento (91, 35 y 58 m²)
const RECORRIDOS = {
  a: {
    nome: 'Apartamento tipo A',
    comodos: [
      ['a_living', 'Sala y cocina'],
      ['a_varanda', 'Balcón con jacuzzi'],
      ['a_cozinha', 'Cocina'],
      ['a_suite', 'Alcoba principal'],
      ['a_banho', 'Baño'],
    ],
  },
  b: {
    nome: 'Apartamento tipo B',
    comodos: [
      ['b_alcoba', 'Alcoba y sala'],
      ['b_varanda', 'Balcón con jacuzzi'],
      ['b_cozinha', 'Cocineta'],
      ['b_banho', 'Baño'],
    ],
  },
  c: {
    nome: 'Apartamento tipo C',
    comodos: [
      ['c_living', 'Sala y cocina'],
      ['c_varanda', 'Balcón con jacuzzi'],
      ['c_cozinha', 'Cocina'],
      ['c_suite', 'Alcoba'],
      ['c_banho', 'Baño'],
    ],
  },
};

// los niveles comunes: en la fachada muestran la tarjeta y el clic lleva a la sección de amenidades (no abren planta)
const comum = (nome, resumo) => ({ nome, comum: true, resumo, destino: '#lazer', acao: 'Ver amenidades', dica: 'Haz clic para ver las amenidades', preco: () => 'Zona común' });

export const TIPOLOGIAS = {
  lobby: comum('Lobby', 'Lobby, portería y acceso'),
  amenidades: comum('Amenidades', 'Piscinas, spa y gimnasio'),
  cubierta: comum('Cubierta', 'Terrazas y zonas comunes'),
  tipo: {
    nome: 'Piso tipo',
    titulo: (andar) => `Piso ${andar}`,
    preco: consultar,
    texto:
      'Once apartamentos por piso, de 35 a 91 m² construidos, todos con balcón cubierto. Toca un apartamento A, B o C en la planta para recorrerlo; los D1 y D2 todavía no tienen recorrido.',
    numeros: [
      ['11', 'apartamentos'],
      ['35–91', 'm² construidos'],
      ['1 y 2', 'alcobas'],
    ],
    // la planta del piso entero (plano del piso 3); los puntos son los apartamentos (hotspots.json, por el final del número)
    corte: { img: '/img/tipo/corte', fundo: '#0f1620' },
    recorridos: RECORRIDOS,
    // todas las fotos, en orden (la galería muestra solo las del recorrido abierto)
    comodos: Object.values(RECORRIDOS).flatMap((r) => r.comodos),
    unidades: [
      un('01', 'A', 91.13, 60.4, 21.78, 2, 2, 'a'),
      un('02', 'B', 35.8, 23.87, 7.76, 1, 1, 'b'),
      un('03', 'B', 35.8, 23.5, 8.52, 1, 1, 'b'),
      un('04', 'B', 35.9, 23.29, 7.87, 1, 1, 'b'),
      un('05', 'C1', 58.63, 42.37, 9.39, 1, 2, 'c'),
      un('06', 'C', 58.86, 38.12, 14.41, 1, 2, 'c'),
      un('07', 'B', 35.8, 24.63, 7.96, 1, 1, 'b'),
      un('08', 'B', 35.9, 24.25, 8.19, 1, 1, 'b'),
      un('09', 'B', 35.9, 24.73, 7.71, 1, 1, 'b'),
      un('10', 'D1', 43.28, 35.37, 3.2, 1, 1, null),
      un('11', 'D2', 69.73, 49.2, 13.4, 2, 2, null),
    ],
  },
};

// ---------- armado (no hace falta tocar de aquí para abajo) ----------
/** 2.5 → "US$ 2.5 M"; 1.05 → "US$ 1.05 M"; 0.85 → "US$ 850 mil"; un texto pasa tal como está */
export const moeda = (v) => {
  if (typeof v !== 'number') return v;
  if (v >= 2) return `US$ ${v.toFixed(1)} M`;
  if (v >= 1) return `US$ ${v.toFixed(2).replace(/0$/, '')} M`;
  return `US$ ${Math.round(v * 1000)} mil`;
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export const ANDARES = {};
for (let andar = PREDIO.primeiro; andar <= PREDIO.ultimo; andar++) {
  const tipologia = tipologiaDoAndar(andar);
  const tip = TIPOLOGIAS[tipologia];
  if (!tip?.unidades?.length) {
    // un departamento por piso
    const status = tip.comum ? 'comum' : (STATUS_ANDAR[andar] ?? 'disponivel');
    const preco = moeda(tip.preco(andar));
    ANDARES[andar] = {
      andar,
      tipologia,
      status,
      preco,
      resumo: tip.resumo,
      precoCard: status === 'vendido' ? 'Unidad vendida' : preco,
      comum: !!tip.comum,
      unidades: null,
    };
    continue;
  }
  // varias unidades por piso
  const unidades = tip.unidades.map((un) => {
    const numero = `${andar}${un.final}`;
    const status = STATUS_UNIDADE[numero] ?? 'disponivel';
    const valor = un.preco(andar);
    return { ...un, numero, status, valor, preco: moeda(valor) };
  });
  const livres = unidades.filter((u) => u.status !== 'vendido');
  const disponiveis = unidades.filter((u) => u.status === 'disponivel').length;
  const status = disponiveis ? 'disponivel' : livres.length ? 'reservado' : 'vendido';
  const valores = livres.map((u) => u.valor).filter((v) => typeof v === 'number');
  const preco = valores.length ? `desde ${moeda(Math.min(...valores))}` : livres.length ? moeda(livres[0].valor) : 'Piso vendido';
  ANDARES[andar] = {
    andar,
    tipologia,
    status,
    preco,
    resumo: `${plural(unidades.length, 'unidad', 'unidades')} · ${plural(disponiveis, 'disponible', 'disponibles')}`,
    precoCard: preco,
    unidades,
  };
}

export const ordinal = (n) => `${n}º`;

// Datos del edificio, de las tipologías y de las unidades. Todo ficticio: cambia aquí pisos, precios, estatus y textos.
// Arbo tiene un departamento por piso: del 2 al 20 son el tipo, el 21 es el penthouse.
// Edificio con más de una unidad por piso: ver `unidades` en la tipología (más abajo).

// ---------- el edificio ----------
export const PREDIO = {
  // del primer al último piso con unidades: el mismo número que el mapa de los pisos pinta en R (rgb(andar, 0, 255))
  primeiro: 2,
  ultimo: 21,
  // el piso de ejemplo: los botones "Ver en 3D" de las secciones abren en él, y la página se prepara con él
  exemplo: 14,
  // el piso que abre con el vuelo (public/video/cobertura-*.mp4); null si no hay vuelo
  voo: 21,
  // la regla de los números a la izquierda de la torre sale de estos dos pisos (los de diseño regular; el basamento y
  // el penthouse suelen tener otro). Edificio regular: [primeiro, ultimo]
  regua: [4, 20],
};

/** la tipología de cada piso (una clave de TIPOLOGIAS) */
export const tipologiaDoAndar = (andar) => (andar === 21 ? 'cobertura' : 'tipo');

export const STATUS = {
  disponivel: 'Disponible',
  reservado: 'Reservado',
  vendido: 'Vendido',
};

// estatus por piso, en un edificio de un departamento por piso (lo que no está aquí es "disponivel")
const STATUS_ANDAR = {
  2: 'vendido', 3: 'vendido', 5: 'reservado', 6: 'vendido', 9: 'vendido', 11: 'reservado',
  13: 'vendido', 16: 'reservado', 18: 'vendido', 20: 'reservado',
};

// estatus por departamento, en un edificio de varias unidades por piso: { 1401: 'vendido', 1403: 'reservado' }
const STATUS_UNIDADE = {};

/** "US$ 2.2 M": el piso 2 parte de 2.2 millones y cada piso de arriba vale cerca de 1.2% más */
export const precoTipo = (andar) => 2.2 * 1.012 ** (andar - 2);

export const TIPOLOGIAS = {
  tipo: {
    nome: 'Tipo',
    titulo: (andar) => `Departamento ${andar}1`,
    area: 248,
    suites: 3,
    vagas: 4,
    resumo: 'Tipo · 3 suites · 248 m²',
    // precio en millones de dólares (número) o un texto ("A consultar")
    preco: precoTipo,
    texto:
      'Un departamento por piso, con la sala orientada al sur. La sala de 14 m de frente se abre entera a la terraza gourmet, la cocina tiene isla de mármol y el estudio queda al fondo, lejos de la calle.',
    numeros: [
      ['248 m²', 'área privada'],
      ['3', 'suites'],
      ['4', 'estacionamientos'],
    ],
    corte: { img: '/img/tipo/corte', fundo: '#03070d' },
    // orden de la galería: la primera es la que la página precarga
    comodos: [
      ['living', 'Sala y comedor'],
      ['cozinha', 'Cocina'],
      ['suite_master', 'Suite principal'],
      ['banho_master', 'Baño principal'],
      ['home_office', 'Estudio'],
      ['varanda', 'Terraza gourmet'],
    ],
    // Varias unidades por piso: una línea por unidad; el número del departamento es el piso seguido del final (1401).
    // Con la lista, la tarjeta del piso muestra el resumen (4 unidades · 2 disponibles, desde US$ ...), la planta es la
    // del nivel completo y la tarjeta de la planta lista las unidades. Sin la lista, el piso es un solo departamento (Arbo).
    // Con la lista, `area`, `suites`, `vagas` y `resumo` de la tipología dejan de aparecer (pueden salir); los `comodos`
    // son los del departamento muestra (una unidad del piso, con los puntos marcados en ella).
    // unidades: [
    //   { final: '01', area: 112, dormitorios: 3, suites: 1, vagas: 2, preco: (andar) => 0.98 * 1.01 ** (andar - 1) },
    //   { final: '02', area: 84, dormitorios: 2, suites: 1, vagas: 1, preco: (andar) => 0.72 * 1.01 ** (andar - 1) },
    // ],
  },
  cobertura: {
    nome: 'Penthouse',
    titulo: () => 'Penthouse',
    area: 316,
    suites: 2,
    vagas: 6,
    resumo: 'Penthouse · 316 m²',
    preco: () => 'A consultar',
    texto:
      'La última losa, remetida de la fachada. Planta en L con sala en esquina acristalada en dos caras, cocina en nogal con isla de piedra negra y 100 m² de terraza descubierta con piscina infinita de 9 m.',
    numeros: [
      ['316 m²', '216 interiores + 100 de terraza'],
      ['2', 'suites amplias'],
      ['6', 'estacionamientos'],
    ],
    corte: { img: '/img/cobertura/corte', fundo: '#0d141c' },
    comodos: [
      ['living', 'Sala en esquina'],
      ['terraco', 'Terraza y piscina'],
      ['cozinha', 'Cocina'],
      ['suite_master', 'Suite principal'],
      ['banho_master', 'Baño principal'],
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
    const status = STATUS_ANDAR[andar] ?? 'disponivel';
    const preco = moeda(tip.preco(andar));
    ANDARES[andar] = {
      andar,
      tipologia,
      status,
      preco,
      resumo: tip.resumo,
      precoCard: status === 'vendido' ? 'Unidad vendida' : preco,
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

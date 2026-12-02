/* =====================================================================
   PLANTAS Y UNIDADES
   Torre 1: polígonos trazados sobre el plano arquitectónico PISO 3 (Rev. 6),
   48 px = 1 m. Torre 2: esquema a partir de las plantas comerciales.
   ===================================================================== */
const D = window.COSTA_SERRANA;
const R = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];

export const PLANTA = {
  1: {
    w: 1900, h: 1060, esquema: false,
    unidades: [
      { pos: '01', poly: R(140, 115, 540, 495), balc: [[262, 115], [140, 115], [140, 480], [45, 490], [5, 115], [240, 40]] },
      { pos: '02', poly: R(690, 180, 865, 495), balc: [[865, 180], [690, 180], [690, 95], [780, 40], [865, 90]] },
      { pos: '03', poly: R(865, 180, 1075, 495), balc: [[1075, 180], [865, 180], [865, 90], [970, 40], [1075, 95]] },
      { pos: '04', poly: R(1075, 180, 1260, 495), balc: [[1260, 180], [1075, 180], [1075, 95], [1165, 40], [1260, 110]] },
      { pos: '05', poly: [[1490, 175], [1830, 175], [1860, 470], [1830, 495], [1490, 495]], balc: [[1735, 175], [1490, 175], [1490, 95], [1570, 40], [1735, 100]] },
      { pos: '06', poly: R(1490, 575, 1860, 885), balc: [[1490, 885], [1740, 885], [1740, 990], [1620, 1040], [1490, 985]] },
      { pos: '07', poly: R(1075, 575, 1260, 885), balc: [[1075, 885], [1260, 885], [1260, 975], [1170, 1035], [1075, 985]] },
      { pos: '08', poly: R(870, 575, 1075, 885), balc: [[870, 885], [1075, 885], [1075, 985], [975, 1035], [870, 980]] },
      { pos: '09', poly: R(685, 575, 870, 885), balc: [[685, 885], [870, 885], [870, 980], [780, 1035], [685, 985]] },
      { pos: '10', poly: R(400, 575, 685, 885), balc: [[400, 885], [685, 885], [685, 940], [400, 940]] },
      { pos: '11', poly: R(110, 575, 400, 945), balc: [[400, 945], [110, 945], [110, 620], [20, 640], [0, 900], [130, 975], [300, 1005], [400, 975]] },
    ],
    nucleos: [R(540, 240, 690, 500), R(1260, 115, 1490, 495), R(1260, 575, 1490, 930)],
    corredor: R(140, 495, 1860, 575),
  },
  2: {
    w: 1400, h: 1060, esquema: true,
    unidades: [
      { pos: '01', poly: R(170, 180, 520, 495), balc: [[520, 180], [170, 180], [170, 90], [345, 30], [520, 90]] },
      { pos: '02', poly: R(520, 180, 700, 495), balc: [[700, 180], [520, 180], [520, 95], [610, 40], [700, 95]] },
      { pos: '03', poly: R(700, 180, 880, 495), balc: [[880, 180], [700, 180], [700, 95], [790, 40], [880, 95]] },
      { pos: '04', poly: R(880, 180, 1230, 495), balc: [[1230, 180], [880, 180], [880, 95], [980, 35], [1080, 95], [1230, 95]] },
      { pos: '05', poly: R(880, 575, 1230, 885), balc: [[880, 885], [1230, 885], [1230, 950], [1050, 1030], [880, 950]] },
      { pos: '06', poly: R(700, 575, 880, 885), balc: [[700, 885], [880, 885], [880, 980], [790, 1035], [700, 980]] },
      { pos: '07', poly: R(520, 575, 700, 885), balc: [[520, 885], [700, 885], [700, 980], [610, 1035], [520, 980]] },
      { pos: '08', poly: R(170, 575, 520, 885), balc: [[170, 885], [520, 885], [520, 960], [345, 1030], [170, 960]] },
    ],
    nucleos: [R(0, 115, 170, 885), R(1230, 180, 1400, 885)],
    corredor: R(170, 495, 1230, 575),
  },
};
const TIPO_T2 = { '01': 'T2-C', '02': 'T2-B1', '03': 'T2-B', '04': 'T2-A', '05': 'T2-E', '06': 'T2-D1', '07': 'T2-D', '08': 'T2-C1' };

export const ESTADO = {
  disponible: { txt: 'Disponible', col: '#5BC79A' },
  reservado: { txt: 'Reservado', col: '#E8B54F' },
  vendido: { txt: 'Vendido', col: '#7E858B' },
};

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export const UNIDADES = {};
for (const t of [1, 2]) {
  const T = D.torres[t];
  for (let n = T.desde; n <= T.hasta; n++) {
    for (const u of PLANTA[t].unidades) {
      const id = `T${t}-${String(n).padStart(2, '0')}${u.pos}`;
      const num = String(n * 100 + parseInt(u.pos, 10));
      let tipoId, areas = null;
      if (t === 1) { areas = D.areasT1[u.pos]; tipoId = areas.tipo; } else tipoId = TIPO_T2[u.pos];
      const tipo = D.tipos[tipoId];
      let estado = D.estados[id];
      if (!estado) {
        if (!D.disponibilidadDeEjemplo) estado = 'disponible';
        else {
          const r = (hash(id) % 1000) / 1000, pv = 0.6 - (n / T.pisos) * 0.34;
          estado = r < pv ? 'vendido' : r < pv + 0.1 ? 'reservado' : 'disponible';
        }
      }
      UNIDADES[id] = { id, t, n, pos: u.pos, num, tipoId, tipo, areas, estado, precio: D.precios[id] || null, geo: u };
    }
  }
}
export const area = u => (u.areas ? u.areas.construida : u.tipo.area);
export const unidadesPiso = (t, n) => Object.values(UNIDADES).filter(u => u.t === t && u.n === n);
export const disponibles = (t, n) => unidadesPiso(t, n).filter(u => u.estado === 'disponible').length;
export const esAmenidad = (t, n) => n <= 2 || n >= D.torres[t].rooftop;
export function nombrePiso(t, n) {
  if (n === 1) return 'Lobby';
  if (n === 2 && esAmenidad(t, n)) return 'Amenidades';
  if (n >= D.torres[t].rooftop) return 'Rooftop';
  return `Piso ${n}`;
}
export function amenidadesPiso(t, n) {
  const A = D.amenidades[t] || {};
  if (n >= D.torres[t].rooftop) return A[D.torres[t].rooftop] || [];
  return A[n] || [];
}

/* ---------- SVG de la planta (estilo maqueta arquitectónica) ---------- */
const pts = p => p.map(q => q.join(',')).join(' ');
export function svgPlanta(t, n, { seleccion = null } = {}) {
  const P = PLANTA[t];
  const centro = poly => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);
  let s = `<svg class="planta" viewBox="-30 -10 ${P.w + 60} ${P.h + 30}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Planta del piso ${n}, Torre ${t}">
  <defs>
    <pattern id="rayas${t}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="rgba(255,255,255,.035)"/><line x1="0" y1="0" x2="0" y2="14" stroke="rgba(255,255,255,.13)" stroke-width="3"/></pattern>
    <filter id="sombra${t}" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".45"/></filter>
  </defs>
  <g filter="url(#sombra${t})">
    <polygon points="${pts(P.corredor)}" fill="rgba(255,255,255,.06)"/>
    ${P.nucleos.map(c => `<polygon points="${pts(c)}" fill="url(#rayas${t})" stroke="rgba(255,255,255,.22)" stroke-width="4"/>`).join('')}`;
  for (const u of P.unidades) {
    const id = `T${t}-${String(n).padStart(2, '0')}${u.pos}`; const U = UNIDADES[id]; if (!U) continue;
    const col = ESTADO[U.estado].col; const [cx, cy] = centro(u.poly);
    const sel = seleccion === id;
    s += `<g class="u${sel ? ' sel' : ''}${U.estado === 'vendido' ? ' vend' : ''}" data-id="${id}" tabindex="0" role="button" aria-label="Apartamento ${U.num}, ${U.tipo.nombre}, ${ESTADO[U.estado].txt}">
      <polygon class="u-balc" points="${pts(u.balc)}" fill="${col}" fill-opacity=".22" stroke="${col}" stroke-opacity=".5" stroke-width="3"/>
      <polygon class="u-cuerpo" points="${pts(u.poly)}" fill="${col}" fill-opacity="${U.estado === 'vendido' ? .28 : .62}" stroke="#F5EFE6" stroke-opacity=".85" stroke-width="7"/>
      <text x="${cx}" y="${cy - 6}" text-anchor="middle" class="u-num">${U.num}</text>
      <text x="${cx}" y="${cy + 44}" text-anchor="middle" class="u-tipo">${U.tipo.tipo} · ${Math.round(area(U))} m²</text>
    </g>`;
  }
  return s + '</g></svg>';
}

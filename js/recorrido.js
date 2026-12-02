/* =====================================================================
   RECORRIDO 360 · navegación sin teclado
   - Barra inferior: ‹ anterior · cuarto actual "3 / 9" (abre la lista de
     espacios #dCuartos) · siguiente › · "Recorrido guiado" (reproducir/pausa).
   - Recorrido guiado: paneo lento (~7 s) girando hacia el siguiente punto
     y luego camina; da la vuelta completa al apartamento. Cualquier
     arrastre, clic o rueda lo pausa.
   - Mini-mapa: maqueta (Torre 1) o plano render (Torre 2) con un punto por
     espacio; el actual late; tocar un punto lleva a ese espacio.
   - Pista de la primera vez (por sesión): "Arrastra para mirar · toca el piso para caminar".
   ===================================================================== */
const $ = s => document.querySelector(s);
const gsap = window.gsap;
const rad = g => g * Math.PI / 180;
const normal = a => Math.atan2(Math.sin(a), Math.cos(a));
const baseCuarto = c => (c || '').replace(/\s*\(.*\)\s*$/, '').trim();
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PANEO = 7;          // segundos de paneo por panorama en el recorrido guiado

export class Recorrido {
  /* v: Visor360 · antes(): vuelve a la vista 360 · irGrupo(g): camina a un espacio por nombre · ampliar(modo): abre la maqueta / plano grande */
  constructor(v, { antes, irGrupo, ampliar }) {
    this.v = v; this.antes = antes; this.irGrupo = irGrupo; this.ampliar = ampliar;
    this.orden = []; this.grupos = []; this.idx = 0; this.guia = false; this.tl = null; this.espera = null; this.mapa = null;
    this.nav = $('#dNav'); this.lista = $('#dCuartos'); this.mm = $('#dPlano'); this.hint = $('#dHint');
    $('#dAnt').onclick = () => this.paso(-1);
    $('#dSig').onclick = () => this.paso(1);
    $('#dAqui').onclick = () => this.abrirLista(!this.lista.classList.contains('abierto'));
    $('#dGuia').onclick = () => (this.guia ? this.pausar() : this.reproducir());
  }

  /* ---------- al entrar a un apartamento ---------- */
  configurar({ orden, grupos }) {
    this.detener();
    this.orden = orden; this.grupos = grupos; this.idx = 0;
    this.nav.hidden = false; this.mm.hidden = true; this.mapa = null;
    const multi = orden.length > 1;
    $('#dAnt').hidden = $('#dSig').hidden = $('#dGuia').hidden = !multi;
    if (this.v.actual) this.cambio(this.v.actual);
  }
  /* vista aérea: un solo panorama, sin barra ni mapa */
  aereo() { this.detener(); this.nav.hidden = true; this.mm.hidden = true; this.mapa = null; this.pista(true); }
  /* mapa = { img, modo: 'maqueta' | 'plano', puntos: [{ g, x, y, pano? }] } o null */
  ponerMapa(mapa) {
    this.mapa = mapa; const mm = this.mm;
    if (!mapa || !mapa.puntos.length) { mm.hidden = true; return; }
    const ancho = innerWidth > 900;
    mm.className = 'd__plano mm' + (ancho ? ' abierto' : '');
    mm.innerHTML = `<button class="mm__tog vidrio" type="button" aria-label="Mostrar mapa del apartamento" aria-expanded="${ancho}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Zm0 0v13m6-10.5v13"/></svg></button>
      <div class="mm__card">
        <div class="mm__img"><img src="${mapa.img}" alt="" draggable="false" />${mapa.puntos.map((p, i) => `<button class="mm__p${this.tiene(p) ? '' : ' sin'}" type="button" data-i="${i}" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%" aria-label="Ir a ${p.g}"><i></i><span>${p.g}</span></button>`).join('')}</div>
        <figcaption><small>Estás en</small><b id="mmAqui"></b></figcaption>
        <button class="mm__exp" type="button" aria-label="Ampliar ${mapa.modo === 'maqueta' ? 'la maqueta' : 'el plano'}" title="Ampliar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></button>
      </div>`;
    mm.hidden = false;
    mm.querySelector('.mm__tog').onclick = () => { const on = !mm.classList.contains('abierto'); mm.classList.toggle('abierto', on); mm.querySelector('.mm__tog').setAttribute('aria-expanded', on); };
    mm.querySelector('.mm__exp').onclick = () => { this.pausar(); this.abrirLista(false); this.ampliar(mapa.modo); };
    mm.querySelector('.mm__img img').onclick = () => { this.pausar(); this.abrirLista(false); this.ampliar(mapa.modo); };
    mm.querySelectorAll('.mm__p').forEach(b => b.onclick = () => {
      const p = mapa.puntos[+b.dataset.i]; this.pausar(); this.abrirLista(false); this.antes();
      if (p.pano) { if (this.v.actual.key !== p.pano) this.v.ir(p.pano).catch(() => {}); } else this.irGrupo(p.g);
    });
    if (this.v.actual) this.cambio(this.v.actual);
  }
  tiene(p) { return p.pano || this.grupos.some(x => x.n === p.g || x.n.startsWith(p.g)); }

  /* ---------- cada vez que cambia el panorama ---------- */
  cambio(p) {
    const i = this.orden.indexOf(p.key); if (i >= 0) this.idx = i;   // las variantes (sofá abierto…) conservan la posición
    const n = baseCuarto(p.cuarto || p.label);
    $('#dAquiN').textContent = n;
    $('#dAquiI').textContent = this.orden.length > 1 ? `${this.idx + 1} / ${this.orden.length}` : '';
    $('#dAnt').disabled = this.idx <= 0; $('#dSig').disabled = this.idx >= this.orden.length - 1 && !this.guia;
    // mini-mapa: el espacio actual late
    if (this.mapa) {
      const on = q => q.pano ? q.pano === p.key || (this.grupoDe(q.pano) === n) : n === q.g || n.startsWith(q.g + ' ');
      let alguno = false;
      this.mm.querySelectorAll('.mm__p').forEach(b => { const s = !alguno && on(this.mapa.puntos[+b.dataset.i]); if (s) alguno = true; b.classList.toggle('on', s); });
      const aqui = $('#mmAqui'); if (aqui) aqui.textContent = n;
    }
  }
  grupoDe(key) { const q = this.v.tour && this.v.tour.panos.find(x => x.key === key); return q ? baseCuarto(q.cuarto || q.label) : ''; }

  /* ---------- barra: anterior / siguiente / lista ---------- */
  paso(d) {
    this.pausar(); this.antes(); this.abrirLista(false);
    const k = this.orden[this.idx + d]; if (!k || this.v.transicion) return;
    this.v.ir(k).catch(err => console.warn('[recorrido]', err));
  }
  abrirLista(on) {
    if (!this.lista.children.length) on = false;
    this.lista.classList.toggle('abierto', on); $('#dAqui').setAttribute('aria-expanded', on);
    if (on) { const c = this.lista.querySelector('.chip.on'); if (c) c.scrollIntoView({ block: 'nearest' }); }
  }

  /* ---------- recorrido guiado ---------- */
  reproducir() {
    if (this.orden.length < 2) return;
    this.guia = true; this.v.autogiro = false; this.antes(); this.abrirLista(false); this.ocultarPista();
    this.estadoBoton();
    this.paneo();
  }
  pausar() {
    if (!this.guia) return;
    this.guia = false; this.estadoBoton();
    if (this.tl) { this.tl.kill(); this.tl = null; }
    clearTimeout(this.espera);
  }
  detener() { this.pausar(); this.abrirLista(false); this.ocultarPista(); }
  estadoBoton() {
    const b = $('#dGuia'); b.classList.toggle('on', this.guia); b.setAttribute('aria-pressed', this.guia);
    b.querySelector('span').textContent = this.guia ? 'Pausar recorrido' : 'Recorrido guiado';
    if (this.v.actual) this.cambio(this.v.actual);
  }
  /* gira despacio el panorama hacia el siguiente punto y luego camina */
  paneo() {
    if (!this.guia) return;
    const v = this.v, sig = this.orden[(this.idx + 1) % this.orden.length];
    const e = (v.actual.enlaces || []).find(x => x.a === sig && x.tipo !== 'variante');
    const avanzar = () => {
      this.tl = null; if (!this.guia) return;
      if (v.transicion) { this.espera = setTimeout(avanzar, 400); return; }
      v.ir(sig).then(() => { if (this.guia) this.espera = setTimeout(() => this.paneo(), reducido ? 2500 : 500); }, () => this.pausar());
    };
    if (reducido) { this.espera = setTimeout(avanzar, 4000); return; }   // sin paneo automático
    const y0 = v.yaw, objetivo = e ? rad(e.yaw) : y0 + rad(70);
    const d = normal(objetivo - y0);
    this.tl = gsap.timeline({ onComplete: avanzar });
    if (Math.abs(d) < rad(70)) {      // el siguiente punto está casi al frente: primero mira el cuarto hacia el otro lado
      const ida = -Math.sign(d || 1) * rad(55);
      this.tl.to(v, { yaw: y0 + ida, pitch: rad(-4), fov: 75, duration: PANEO * .42, ease: 'sine.inOut' })
        .to(v, { yaw: y0 + d, duration: PANEO * .58, ease: 'sine.inOut' });
    } else this.tl.to(v, { yaw: y0 + d, pitch: rad(-4), fov: 75, duration: PANEO, ease: 'sine.inOut' });
  }

  /* ---------- gestos del usuario sobre el visor ---------- */
  gesto() { this.pausar(); this.abrirLista(false); this.ocultarPista(); this.v.autogiro = false; }

  /* ---------- pista de la primera vez ---------- */
  pista(aereo = false) {
    const clave = 'cs-pista360' + (aereo ? '-aire' : '');
    let vista = false; try { vista = sessionStorage.getItem(clave) === '1'; } catch { /* sin almacenamiento */ }
    if (vista) return;
    const h = this.hint;
    h.querySelector('.d__pista2').hidden = aereo;
    h.classList.add('on');
    clearTimeout(this.tPista); this.tPista = setTimeout(() => this.ocultarPista(), 9000);
    try { sessionStorage.setItem(clave, '1'); } catch { /* sin almacenamiento */ }
  }
  ocultarPista() { clearTimeout(this.tPista); this.hint.classList.remove('on'); }
}

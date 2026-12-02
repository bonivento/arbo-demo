/* =====================================================================
   VISTA DE PISO por torre: Torre 1 → maqueta 3D amoblada (VistaMaqueta),
   Torre 2 → maqueta 3D en vivo (VistaMaqueta2) y, con "Ver plano", la vista
   cenital armada con los renders oficiales (VistaPiso).
   Misma interfaz para app.js: delega cada llamada en la vista activa.
   ===================================================================== */
import { VistaPiso } from './piso.js';
import { VistaMaqueta } from './maqueta.js';
import { VistaMaqueta2 } from './maqueta2.js';

export class Vista {
  constructor(raiz) {
    this.raiz = raiz;
    this.piso = new VistaPiso(raiz);
    this.maq = new VistaMaqueta(raiz);
    this.m2 = new VistaMaqueta2(raiz, this.piso);
    this.modo2 = 'maqueta';            // Torre 2: 'maqueta' (3D) o 'plano'
    this.act = null;
    // los botones Ver plano / Maqueta los atiende la vista activa (captura antes que VistaPiso)
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-modo]');
      if (!b) return;
      if (this.act === this.maq) { ev.stopPropagation(); this.maq.cambiarModo(b.dataset.modo); return; }
      if (this.t === 2 && this.m2.ok) {
        ev.stopPropagation();
        if (b.dataset.modo === this.modo2) return;
        this.modo2 = b.dataset.modo;
        const sel = this.act && this.act.sel;
        this.cruzar(() => this.mostrar(2, this.n, { seleccion: sel }));
      }
    }, true);
  }
  set onElegir(f) { this.piso.onElegir = f; this.maq.onElegir = f; this.m2.onElegir = f; }
  set onHover(f) { this.piso.onHover = f; this.maq.onHover = f; this.m2.onHover = f; }
  set onCuarto(f) { this.maq.onCuarto = f; }
  set onCuartoHover(f) { this.maq.onCuartoHover = f; }
  /* la maqueta 3D amoblada (prerenderizada) está disponible para la Torre 1 */
  get esMaqueta() { return this.act === this.maq; }
  /* elemento que se anima al cambiar de piso */
  get capa() { return this.act === this.maq ? this.maq.el : this.act === this.m2 ? this.m2.el : this.piso.mesa; }
  get esc() { return this.piso.esc; }
  cargarEscalas() { return this.piso.cargarEscalas(); }
  async cruzar(fn) {
    const g = window.gsap;
    if (g) await g.to(this.capa, { opacity: 0, duration: .25, ease: 'power1.in' });
    const antes = this.capa;
    await fn();
    if (g) { if (antes !== this.capa) g.set(antes, { clearProps: 'opacity' }); g.fromTo(this.capa, { opacity: 0 }, { opacity: 1, duration: .45, ease: 'power2.out', clearProps: 'opacity' }); }
  }
  usar(v) {
    if (v === this.act) return;
    if (this.act === this.m2) this.m2.ocultar();
    this.act = v;
    this.raiz.classList.toggle('t1', v === this.maq);
    this.raiz.classList.toggle('t2g', v === this.m2);
    if (v === this.maq) this.maq.cambiarModo(this.maq.modo, true);
    else { this.raiz.querySelectorAll('[data-modo]').forEach(b => { b.hidden = false; }); if (v === this.piso) this.piso.cambiarModo(this.piso.modo, false); }
  }
  async mostrar(t, n, opc = {}) {
    await Promise.all([this.maq.listo, this.m2.listo]);
    this.t = t; this.n = n;
    let v = this.piso;
    if (t === 1 && this.maq.ok) v = this.maq;
    else if (t === 2 && this.m2.ok && this.modo2 === 'maqueta') v = this.m2;
    if (t === 2 && this.m2.ok && v === this.piso) this.piso.cambiarModo('plano', false);
    this.usar(v);
    if (t === 2 && this.m2.ok) this.raiz.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === this.modo2));
    try { await v.mostrar(t, n, opc); }
    catch (err) {
      if (v === this.piso) throw err;
      console.warn('[maqueta] no se pudo cargar, se usa la vista anterior:', err.message);
      v.ok = false; this.usar(this.piso); return this.piso.mostrar(t, n, opc);
    }
  }
  marcar(id) { this.act && this.act.marcar(id); }
  resaltar(id, on) { this.act && this.act.resaltar(id, on); }
  resaltarCuarto(g, on) { this.act === this.maq && this.maq.resaltarCuarto(g, on); }
  centroEnPantalla(id) { return this.act ? this.act.centroEnPantalla(id) : [innerWidth / 2, innerHeight / 2]; }
}

/* =====================================================================
   VISTA DE PISO por torre: Torre 1 → maqueta 3D amoblada (VistaMaqueta),
   Torre 2 → maqueta armada con renders oficiales (VistaPiso, sin cambios).
   Misma interfaz para app.js: delega cada llamada en la vista activa.
   ===================================================================== */
import { VistaPiso } from './piso.js';
import { VistaMaqueta } from './maqueta.js';

export class Vista {
  constructor(raiz) {
    this.raiz = raiz;
    this.piso = new VistaPiso(raiz);
    this.maq = new VistaMaqueta(raiz);
    this.act = null;
    // los botones Ver plano / Maqueta los atiende la vista activa (captura antes que VistaPiso)
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-modo]');
      if (b && this.act === this.maq) { ev.stopPropagation(); this.maq.cambiarModo(b.dataset.modo); }
    }, true);
  }
  set onElegir(f) { this.piso.onElegir = f; this.maq.onElegir = f; }
  set onHover(f) { this.piso.onHover = f; this.maq.onHover = f; }
  set onCuarto(f) { this.maq.onCuarto = f; }
  set onCuartoHover(f) { this.maq.onCuartoHover = f; }
  /* la maqueta 3D está disponible para la Torre 1 */
  get esMaqueta() { return this.act === this.maq; }
  /* elemento que se anima al cambiar de piso */
  get capa() { return this.act === this.maq ? this.maq.el : this.piso.mesa; }
  get esc() { return this.piso.esc; }
  cargarEscalas() { return this.piso.cargarEscalas(); }
  usar(v) {
    if (v === this.act) return;
    this.act = v;
    this.raiz.classList.toggle('t1', v === this.maq);
    if (v === this.maq) this.maq.cambiarModo(this.maq.modo, true);
    else { this.raiz.querySelectorAll('[data-modo]').forEach(b => { b.hidden = false; }); this.piso.cambiarModo(this.piso.modo, false); }
  }
  async mostrar(t, n) {
    await this.maq.listo;
    const v = t === 1 && this.maq.ok ? this.maq : this.piso;
    this.usar(v);
    try { await v.mostrar(t, n); }
    catch (err) {
      if (v !== this.maq) throw err;
      console.warn('[maqueta] no se pudo cargar, se usa la vista anterior:', err.message);
      this.maq.ok = false; this.usar(this.piso); return this.piso.mostrar(t, n);
    }
  }
  marcar(id) { this.act && this.act.marcar(id); }
  resaltar(id, on) { this.act && this.act.resaltar(id, on); }
  resaltarCuarto(g, on) { this.act === this.maq && this.maq.resaltarCuarto(g, on); }
  centroEnPantalla(id) { return this.act ? this.act.centroEnPantalla(id) : [innerWidth / 2, innerHeight / 2]; }
}

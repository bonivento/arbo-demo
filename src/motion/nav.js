// Anclas de la página y nav en vidrio claro después del explorador. Con la planta o la galería abiertas, un enlace de la nav
// primero devuelve el explorador a la fachada (sin animación) y solo después desplaza.
export function nav({ lenis, explorador }) {
  const el = document.querySelector('.nav');
  const solida = () => el.classList.toggle('nav--clara', scrollY > document.querySelector('.explorador').offsetHeight - 60);
  lenis?.on('scroll', solida);
  addEventListener('scroll', solida, { passive: true });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const alvo = document.querySelector(a.getAttribute('href'));
    if (!alvo) return;
    e.preventDefault();
    const andar = +a.dataset.andar;
    if (andar) {
      explorador.fechaJa();
      explorador.abrir(andar);
      return;
    }
    explorador.fechaJa();
    if (lenis) lenis.scrollTo(alvo, { duration: 1.4, offset: alvo.id === 'explorador' ? 0 : -10 });
    else alvo.scrollIntoView({ behavior: 'smooth' });
  });

  // "Ver en 3D" de las secciones del departamento y del penthouse: sube y abre el explorador ya en la planta
  document.querySelectorAll('[data-explorar]').forEach((b) =>
    b.addEventListener('click', () => {
      explorador.fechaJa();
      explorador.abrir(+b.dataset.explorar);
    }),
  );
}

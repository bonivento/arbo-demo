// Formulario sin backend: valida, simula el envío y avisa. Para conectarlo a un servicio real, cambia el setTimeout por un fetch.
export function contato() {
  const form = document.querySelector('.form');
  const aviso = form.querySelector('.form__aviso');
  const botao = form.querySelector('.form__enviar');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let ok = true;
    for (const campo of form.querySelectorAll('input[required]')) {
      const valido = campo.value.trim() && campo.checkValidity();
      campo.setAttribute('aria-invalid', !valido);
      if (!valido && ok) {
        campo.focus();
        ok = false;
      }
    }
    if (!ok) {
      aviso.textContent = 'Revisa los campos marcados.';
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    setTimeout(() => {
      const nome = form.nome.value.trim().split(' ')[0];
      aviso.textContent = `Gracias, ${nome}. Un asesor te llamará en un plazo de un día hábil para agendar la cita. (Envío simulado en esta demostración.)`;
      botao.textContent = 'Solicitud enviada';
      form.reset();
    }, 900);
  });
}

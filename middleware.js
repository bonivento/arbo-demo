// Contraseña de la demo (Vercel Routing Middleware, corre en el servidor antes de servir cualquier archivo).
// La contraseña está en la variable de entorno DEMO_PASSWORD del proyecto en Vercel, no en el código.
// El navegador pide usuario y contraseña: el usuario puede ser cualquiera; solo se revisa la contraseña.
// Para quitar la protección: borra este archivo y vuelve a subir el sitio.
export const config = { matcher: '/:path*' };

export default function middleware(request) {
  const clave = process.env.DEMO_PASSWORD;
  const auth = request.headers.get('authorization') || '';
  const [esquema, cifrado] = auth.split(' ');
  if (clave && esquema === 'Basic' && cifrado) {
    try {
      const texto = atob(cifrado);
      const senha = texto.slice(texto.indexOf(':') + 1);
      if (senha === clave) return; // sigue al sitio
    } catch {
      // encabezado mal formado: cae en el 401
    }
  }
  return new Response('Acceso restringido. Demo privada de Costa Serrana.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Costa Serrana - demo privada", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}

# Guía del proyecto — Costa Serrana (demo privada)

Sitio estático (HTML + JS sin compilar, GSAP y Three.js en `vendor/`) para presentar Costa Serrana a la constructora: portada con las dos torres y hover por piso, maqueta 3D del piso (Torre 1), recorridos 360° oficiales. **La guía completa está en `README.md`**; los datos editables, en `datos.js`.

## Reglas
- Demo privada: en Vercel la protege `middleware.js` (Basic Auth con la variable de entorno `DEMO_PASSWORD`; la contraseña nunca va en el código).
- El repositorio de GitHub es **público**: el PDF del plano (marcado CONFIDENCIAL) y `herramientas/video-originales/` no se versionan (`.gitignore`).
- No inventar datos: disponibilidad (`disponibilidadDeEjemplo`), precios y lo que la constructora no confirmó se marcan como ejemplo o "Consultar".

## Ver y publicar
- Local: cualquier servidor estático en la raíz (los módulos no corren en `file://`). En macOS, `abrir-local.command`.
- Vercel (proyecto `costa-serrana-demo`): `npx vercel@latest deploy --prod` desde la raíz. Se sube la raíz sin compilar; `.vercelignore` deja fuera el PDF, `herramientas/` y los originales. `herramientas/preparar-dist.sh` sigue sirviendo para otros servicios (Netlify, Cloudflare).

## Historial
- `v1-planos` y `v2-maqueta3d`: la versión anterior (Vite, a partir de la plantilla Arbo). La actual es la que entregó el equipo en `COSTA SERRANA/`.

# Guía del proyecto — Arbo

(Guárdala como `CLAUDE.md` en la raíz del proyecto si usas Claude Code, o como `AGENTS.md` si usas Codex, Cursor u otro agente. El contenido es el mismo.)

Landing page de preventa de Arbo, una torre residencial ficticia en la Ciudad de México (veinte pisos, un departamento por piso). Vite sin framework, GSAP (ScrollTrigger), Lenis y Three.js. **El edificio es la interfaz:** la primera pantalla es la torre de noche; cada piso se enciende con el hover y, con el clic, se vuelve la maqueta 3D del departamento, desde donde la cámara se sumerge en cada espacio hasta la foto. Debajo del explorador, una página de preventa clara y tranquila. La vara es un sitio de premiación: si una transición parece "ok", todavía no está lista.

## Arquitectura
- **El explorador** (`src/motion/explorador/index.js`) tiene tres estados en el mismo escenario: `fachada`, `planta` y `galeria` (`data-estado` en la sección). Cada transición es un evento con tiempo fijo, con la página bloqueada (`html.travado`, Lenis detenido); nada sigue al scroll.
  - `fachada.js`: el pase base en el `<img>`, el recorte del pase encendido por piso (la máscara sale del mapa de IDs `public/img/hero/ids-*.png`: R = piso, G = 0, B = 255), el contorno, la tarjeta con hilo y los números. El hit-test es un acceso directo a un `Uint8Array` del tamaño de la imagen.
  - `zoom.js`: el zoom del clic, pintado en un canvas cuadro por cuadro con la **placa** (la región de la torre renderizada a 2×, 4× y 8× con la misma cámara, en franjas: `public/img/placa/`, descritas en el `assets.json`). En canvas, y no en CSS, porque un bloque con `will-change: transform` se rasteriza una sola vez y el `scale()` estira la textura.
  - `maquete3d.js`: el `.glb` horneado en Blender, en vivo en Three.js, con material sin luz (el atlas ya trae la luz de Cycles en el tono AgX). La cámara es la de Blender (lente, sensor de 36 mm, shift) y las poses vienen de `public/modelos/<tipologia>.json`. Se importa bajo demanda: Three no entra en la carga inicial.
  - `planta.js` (el corte, los puntos de los espacios de `public/img/hotspots.json` y la tarjeta), `galeria.js` (dos `<img>` que se alternan para el disolvido) y `enquadra.js` (las cuentas de encuadre: cada capa es un bloque del tamaño natural de la imagen con una transformación única `{x, y, s}`, y todo lo que está dentro queda alineado píxel a píxel).
- **Datos** en `src/data/unidades.js`: el edificio (`PREDIO`: primer y último piso, el piso de ejemplo, el del vuelo, la regla de los números), la tipología de cada piso, el estatus, las tipologías (precios: el piso 2 parte de US$ 2.2 M y cada piso de arriba vale ~1.2% más), espacios y textos. Con `unidades` en una tipología, cada piso tiene varias unidades: la tarjeta del piso muestra el resumen y la planta lista las unidades.
- **El resto de la página** son `<section>` comunes; `src/motion/revela.js` hace las entradas (`data-revela="y:40,dur:0.8,atraso:0.1"` en el propio HTML), `nav.js` las anclas y la nav clara, `contato.js` el formulario sin backend (simula el envío; para conectarlo a un servicio real, cambia el `setTimeout` por un `fetch`).
- **Respaldos** ya en el código: sin placa, el zoom pinta el hero (queda suave); sin el video, el penthouse usa la inmersión; sin WebGL, con movimiento reducido o sin el `.glb`, la planta es la imagen fija del corte inclinada en CSS 3D.
- `fonte/` no entra al sitio: son los scripts que rehacen el edificio (ver "Personalizar").

## Design system
- Tokens en `src/styles/tokens.css`, nunca colores sueltos en el CSS de las secciones.
  - La noche: `--ardosia #0f1620`, `--ardosia-2 #1a2430`, `--ardosia-3 #243140`, `--breu #070b11`.
  - Luz y materiales: `--luz #f3c98b`, `--oliva #6f7350`, `--travertino #d9cbb4`, `--areia #e2cfa8`, `--creme #f1ece3`, `--papel #efe9df`.
  - La marca en las secciones claras: `--branco`, `--musgo #4c5b34` (botones y logo), `--tinta #12150f`.
  - Vidrio oscuro `--vidro rgba(12,18,26,.84)`, hilos `--fio` y `--fio-forte`.
- **Tipografías:** Instrument Serif 400 e itálica (títulos, números, la marca; la itálica marca la palabra que importa: "*un departamento* en cada uno") e Inter 400/500/600 (el resto). Solo los subconjuntos latin y latin-ext (`src/styles/fonts.css`).
- Oscuro en el explorador, claro en la página. Botones en píldora: crema, musgo, vidrio, hilo.

## Reglas de motion
- Curvas: `--ease cubic-bezier(0.22,1,0.36,1)` y `--ease-io cubic-bezier(0.65,0,0.35,1)`; en JS, las de GSAP (`power2`, `power3`).
- **Nada corta:** cada paso se disuelve en el siguiente en el mismo lugar de la pantalla (la losa sobre la losa, la maqueta en la foto, el último cuadro del video en la maqueta).
- La inmersión en el espacio termina exactamente en la mirada de la foto: la cámara de la foto y la del `.json` son la misma.
- Sin `filter: blur` animado en un área grande, sin destellos.
- `prefers-reduced-motion`: solo fades, planta fija, sin video.

## Cómo revisar
1. `npm run dev` (puerto 5197); mirar a 1456 × 840 y a 390 × 844, en Chrome y en Safari.
2. Recargar: la apertura oscura se desvanece y la fachada retrocede desde el zoom leve del lobby.
3. Pasar el mouse por los pisos: solo el piso bajo el cursor se enciende, el contorno no se desborda, la tarjeta sigue con el hilo. En el celular: el primer toque muestra la tarjeta, el segundo abre.
4. Hacer clic en el 14º: el zoom se ve nítido hasta muy cerca, la losa se disuelve en la maqueta en la misma posición, la cámara sube hasta el corte y entra la tarjeta. Arrastrar la maqueta.
5. "Ver fotos" y cada pestaña: la inmersión termina en la mirada de la foto. Volver a la planta y a la fachada.
6. Hacer clic en el 21º: el video sale del cuadro del hero y se disuelve en la maqueta sin techo, sin salto.
7. "Ver en 3D" de las secciones del departamento y del penthouse abre el explorador en la planta; los enlaces de la nav cierran el explorador antes de desplazar.
8. Movimiento reducido; consola sin errores; `npm run build` pasa.

## Personalizar

El sitio llega como la demo de Arbo, un desarrollo inventado. Esta sección vale siempre que la persona pida un cambio, hoy o dentro de meses: cambiar la marca, un texto, un precio, una imagen, el edificio, o llevar una pieza a otro sitio.

### Antes de tocar
- Si todavía no sabes el objetivo, pregunta cuál de estos es (en lenguaje sencillo):
  1. **Ver la demo funcionando** tal como está, para cambiarla después.
  2. **El sitio de mi desarrollo**, con esta estructura y estas animaciones.
  3. **Solo algunas piezas** (el explorador de la fachada, la planta con los espacios, la galería) para un sitio que ya existe.
- Para el camino 2, pide en un solo mensaje lo que todavía no sabes: nombre, dirección, pisos (del primero al último con departamentos) y unidades por piso, tipologías (área, suites, estacionamientos, precio o "a consultar"), estatus, desarrolladora, arquitectura, entrega, contacto y **el material que ya tiene** (la imagen de la fachada, la planta arquitectónica a color de cada tipología, fotos o renders del departamento muestra y de las áreas comunes, logo). Lo que falte queda `[completar]`.
- Para el camino 3, pregunta qué piezas y dónde está el sitio de destino. Lee antes el código del destino: si es React, Next u otro framework, adapta los módulos de `src/motion/explorador/` en lugar de pegar el HTML de esta página.
- Dilo con claridad: **las imágenes del sitio (la fachada, la maqueta del departamento, las fotos) muestran el edificio de la demo.** No se edita el edificio de Arbo hasta volverlo el de la persona. Las imágenes nuevas salen de su material, rehechas en un generador de imágenes (ChatGPT) con Arbo como referencia, una a la vez, contigo diciendo qué adjuntar y qué escribir (`arquivos/ia/LEIA.md`). Nadie necesita 3D. La maqueta 3D que gira y el vuelo del penthouse son opcionales (ver "3D, opcional").

### Qué cambia y dónde
| qué | dónde | cómo |
|---|---|---|
| Nombre, dirección, textos, títulos, ficha, pie de página, teléfono, aviso legal | `index.html` (el `<title>` y la `description` también) | texto; lo que la persona no informó queda `[completar]` |
| Pisos del edificio, tipología de cada piso, varias unidades por piso | `src/data/unidades.js`: `PREDIO`, `tipologiaDoAndar`, `unidades` en la tipología | texto (ver "Su edificio") |
| Precio, estatus, área, suites, estacionamientos, texto y espacios de cada tipología | `src/data/unidades.js` (`STATUS_ANDAR` o `STATUS_UNIDADE`, `TIPOLOGIAS`); los números de las secciones en el `index.html` | texto |
| Colores y tipografías | `src/styles/tokens.css` y `src/styles/fonts.css` | texto |
| Formulario de contacto | `src/motion/contato.js` (cambia el `setTimeout` por un `fetch` al servicio de la persona) | código |
| Fachada del hero y el hover por piso | `public/img/hero/` (base, acesa, ids, `andares.json`) | `npm run prepara -- fachada`, `npm run marcador`, `npm run otimiza` |
| La planta de cada tipología y los puntos de los espacios | `public/img/<tipologia>/corte-*.webp`, `public/img/hotspots.json` | `npm run prepara -- corte`, `npm run marcador`, `npm run otimiza` |
| Fotos de los espacios | `public/img/<tipologia>/<comodo>-1672|960.webp` | `npm run prepara -- foto`, `npm run otimiza` |
| Áreas comunes y la fachada de cerca | `public/img/lazer/*`, `public/img/predio/fachada-*` | `npm run prepara -- lazer` / `destaque`, `npm run otimiza` |
| Torre en alta del zoom, maqueta 3D, vuelo del penthouse | `public/img/placa/`, `public/modelos/*.glb`, `public/video/` | solo con 3D (opcional); el `prepara` quita los de Arbo cuando cambian la fachada o la planta |
| Quitar una sección de la página | su HTML y el import del CSS en `src/main.js` | código |

Las herramientas de `fonte/` piden `sharp`, que se instala una vez cuando se usan: `npm i -D -E sharp@0.35.5`.

### Su edificio (`src/data/unidades.js`)
- `PREDIO.primeiro` y `PREDIO.ultimo`: el primer y el último piso con departamentos (los números que el marcador pinta en el mapa). `PREDIO.exemplo`: un piso intermedio, que abren los botones "Ver en 3D" de las secciones. `PREDIO.voo`: el piso del vuelo del penthouse, o `null` sin vuelo. `PREDIO.regua`: `[primeiro, ultimo]` en un edificio regular.
- `tipologiaDoAndar(andar)`: qué tipología muestra cada piso (el penthouse en el último, un garden en el primero...). Cada tipología nueva es una entrada en `TIPOLOGIAS` con su planta (`corte.img: '/img/<tipologia>/corte'`, `corte.fundo` con el color que imprime el `prepara`) y sus espacios.
- **Varias unidades por piso:** pon la lista `unidades` en la tipología, una línea por unidad (`{ final: '01', area: 112, dormitorios: 3, suites: 1, vagas: 2, preco: (andar) => 0.98 * 1.01 ** (andar - 1) }`), y el estatus por departamento en `STATUS_UNIDADE` (`{ 1401: 'vendido' }`). El hover muestra "4 unidades · 2 disponibles" y "desde US$ ..."; la planta es la del nivel completo y su tarjeta lista las unidades con área, estatus y precio. Ajusta `titulo`, `numeros` y `texto` de la tipología para que hablen del piso ("Piso 14", "4 unidades", "84–112 m²"); `area`, `suites`, `vagas` y `resumo` de la tipología dejan de aparecer. Los `comodos` son los del departamento muestra: una unidad del piso (normalmente la más grande), con sus fotos y los puntos marcados en ella en la planta; dilo en el texto ("Fotos de la unidad 01").
- Precio en millones de dólares (`10.8` se vuelve "US$ 10.8 M", `1.05` se vuelve "US$ 1.05 M", `0.85` se vuelve "US$ 850 mil") o un texto ("A consultar").
- Si cambió el edificio: cambia también los textos del `index.html` ("Veinte pisos, *un departamento* en cada uno." se vuelve lo que vale para el suyo) y los botones "Ver en 3D" (`data-explorar="14"` y `"21"`), que abren un piso: apúntalos a pisos que existan. Sin penthouse: quita la sección "El penthouse", sus enlaces en la nav y en el pie de página, su opción en el formulario de contacto, la entrada `cobertura` de `TIPOLOGIAS` y las imágenes en `public/img/cobertura/`, y pon `PREDIO.voo: null`.
- **Haz los pisos junto con la fachada.** Mientras la fachada sea la de Arbo, el mapa pinta los pisos 2 a 21: con otro `PREDIO`, el hover enciende franjas que no son de su edificio. Cambia `PREDIO` y ejecuta el marcador en la misma etapa, o avisa que el hover es provisional hasta entonces.
- Sin la maqueta 3D (el camino sin 3D), cambia la etiqueta de los botones "Ver en 3D" por "Ver la planta".
- Edificio ancho (más ancho que alto): en el celular la fachada aparece de cerca y las puntas salen de la pantalla; los pisos se encienden y abren igual. Es lo esperado, no necesita una imagen propia.

### Las imágenes del desarrollo (el camino sin 3D)
Sigue `arquivos/ia/LEIA.md`, una pieza a la vez: qué adjunta la persona en el generador, el texto listo (completa los [corchetes] con sus datos), dónde lo guarda, qué revisar y el comando que ejecutas después. En resumen:
1. **Fachada:** su imagen se vuelve la fachada a la hora azul, en 16:9. `npm run prepara -- fachada entrada/fachada.png` recorta, ajusta y crea la versión encendida (la luz de los departamentos, en código, alineada píxel a píxel). `npm run marcador` (déjalo corriendo en segundo plano) abre la página en la que la persona arrastra las cuatro esquinas de los pisos (cada línea en medio de una losa; el penthouse y el garden cuentan como piso) y guarda; el mapa sale sin antialiasing y el `andares.json` lleva la posición de la torre y del lobby (el encuadre y la apertura se ajustan solos). Revisa en `fonte/render/hero/conferencia.jpg` que cada franja cubra un piso.
2. **Planta:** su planta arquitectónica a color se vuelve la maqueta cortada, sobre fondo liso oscuro. `npm run prepara -- corte <tipologia> ...`, el color del fondo en `corte.fundo`, y en el marcador la persona ajusta el área de la maqueta y hace clic en cada espacio.
3. **Fotos de los espacios, áreas comunes, fachada de cerca:** de su departamento muestra o generadas a partir de la maqueta; `npm run prepara -- foto | lazer | destaque`.
4. `npm run otimiza` y "Cómo revisar".

El render o la foto que la persona ya tiene, en el formato y el ambiente correctos, entra directo al `prepara`, sin pasar por el generador. Dile que el generador aproxima el edificio y la planta (las imágenes son "meramente ilustrativas", como las de toda preventa) y que la cuenta gratuita de ChatGPT alcanza: lo mínimo son la fachada y la maqueta de cada tipología; las fotos que ya tiene entran directo y el resto se genera poco a poco (el orden está en `arquivos/ia/LEIA.md`). Si se acaba el límite del día, Gemini gratuito acepta el mismo texto.

La pieza que todavía no llegó queda la de la demo, y el explorador sigue funcionando: se pueden cambiar los datos hoy y las imágenes poco a poco. Pero no publiques el sitio con una mezcla (la fachada nueva y la maqueta de Arbo): lo que todavía es de la demo entra en la lista del final.

### 3D, opcional
Solo si la persona pide la maqueta que gira con el mouse, la torre nítida en el zoom o el vuelo hasta el penthouse. Sin ellos el sitio está completo: la planta es la imagen fija (el piso se acerca, se disuelve en la maqueta y cada espacio abre la foto), el zoom pinta la fachada y el penthouse abre con la misma inmersión que los otros pisos.
- **En Blender**, como se hizo la demo: `fonte/LEIA.md`, paso a paso. Dilo antes, sin rodeos: necesita **Blender 5.2 LTS** (gratuito) y el **modelo 3D del edificio** (el del arquitecto, en FBX, OBJ, glTF o IFC, o modelado), y **renderizar es pesado: el conjunto tarda horas, y en una laptop sin tarjeta de video puede pasar de un día** (la cuenta: el primer pase del hero por unas 100 veces). Los renders corren en su computadora: avisa el tiempo de la prueba con pocas muestras y la estimación del definitivo antes de empezar.
- **En código, con Three.js**, sin Blender (trabajo largo de la IA; el resultado tiene cara de maqueta de arquitecto, más simple que la de la demo): un script de Node con `three` arma el departamento a partir de la planta (muros extruidos con las medidas de la planta, piso, puertas y ventanas como vanos, muebles en volúmenes simples), hornea la luz en los colores de los vértices (un sol de atardecer y una oclusión aproximada) y exporta `public/modelos/<tipologia>-2048.glb` y `-4096.glb` con el `GLTFExporter`. El `maquete3d.js` ya dibuja mallas con color por vértice sin luz (`MeshBasicMaterial` con `vertexColors`). Junto va el `public/modelos/<tipologia>.json` en el formato del de Arbo: `quadro`, `sensor`, `caixa` (los límites del departamento en metros), las poses `frente` y `corte` y una por espacio en `comodos` (`loc`, `alvo`, `lente`, `sx`, `sy`, con y hacia arriba) y los `hotspots` en 3D. La imagen del corte (`corte.png`) y las fotos de los espacios salen de ese mismo modelo y de las mismas cámaras (render en el navegador headless, rehecho como foto en el generador); si no, el disolvido entre la maqueta y la imagen salta.

### Reglas al cambiar
- Las reglas de motion siguen valiendo: nada corta, todo por tiempo.
- Con la planta fija (sin `.glb`), la foto de cada espacio no necesita salir de un ángulo exacto: la imagen del corte se acerca al punto del espacio y se disuelve en la foto. Con la maqueta 3D, la foto tiene que coincidir con la cámara de ese espacio en el `.json`; si no, el final de la inmersión salta.
- Una fachada y una planta nuevas quitan del sitio lo que mostraba el edificio de Arbo (la torre en alta, el vuelo, la maqueta 3D): el `prepara` lo mueve a `fonte/demo/`. No lo regreses.
- El mapa de los pisos no puede tener borde suavizado ni colores fuera del código: hazlo siempre con el marcador (o con Blender), nunca en un editor de imágenes con pincel.
- El texto descriptivo que la persona no dio (la arquitectura, los acabados, el barrio) puede entrar verosímil, avisado como provisional. Un dato nunca: nada de precio, área, número de registro del proyecto, licencia del asesor inmobiliario ni testimonio inventado como si fuera del desarrollo: lo que la persona no informó queda `[completar]` y entra en la lista del final. El aviso "Imágenes meramente ilustrativas" y el número de registro del proyecto son obligatorios en una preventa real: pídele el número a la persona.
- Después de cada cambio, vuelve a correr "Cómo revisar" en las partes que cambiaron, y al final enlista para la persona lo que todavía es de la demo (imágenes, textos, el edificio) y lo que falta que mande.

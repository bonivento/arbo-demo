# Arbo: landing page de preventa inmobiliaria con la torre que se explora piso por piso

## Antes de empezar: pregunta

Antes de escribir cualquier código, pregunta, en lenguaje sencillo (la persona puede no ser programadora ni saber nada de 3D):

1. **¿Qué quieres hacer con este sitio?**
   - **Montar la demo tal como es**, para verla funcionando y cambiarla después.
   - **Hacer el sitio de mi desarrollo** con esta estructura y estas animaciones.
   - **Usar solo algunas piezas** (el explorador de la fachada con el hover en los pisos, la planta con los espacios, la galería) en un sitio que ya tengo.
2. Si es su desarrollo, pídele en un solo mensaje, diciéndole que puede mandar lo que tenga y que lo que falte queda marcado para después:
   - **el edificio:** nombre, dirección con barrio y ciudad, cuántos pisos de departamentos (del primero al último), cuántas unidades por piso, si tiene penthouse o garden;
   - **las tipologías:** para cada una, área, habitaciones y suites, estacionamientos y precio (o "a consultar"); el estatus de cada unidad, si ya lo sabe;
   - desarrolladora, arquitectura, fecha de entrega y el contacto (teléfono, correo, dirección del departamento muestra);
   - **el material que ya tiene**, en una lista para que lo marque: la imagen de la fachada (render del arquitecto, la del folleto de ventas o hasta una foto); la planta arquitectónica a color de cada tipología (la ilustrada, vista desde arriba, del material de ventas); fotos o renders del departamento muestra y de las áreas comunes; el logo.

   Y dile, con estas palabras o parecidas: **"Las imágenes del sitio (la fachada, la maqueta del departamento y las fotos de los espacios) muestran el edificio de la demo. Para mostrar el tuyo, generamos imágenes nuevas a partir del material que ya tienes, en un generador de imágenes como ChatGPT. No necesitas saber 3D: yo te digo, una imagen a la vez, qué adjuntar y qué escribir, y hago el resto aquí."** No empieces hablando de Blender, modelo 3D ni render: ese camino es opcional (ver abajo).
3. Si son piezas: cuáles, y dónde está el sitio que las va a recibir.

Después, en cualquier camino, **monta primero la demo completa como se describe abajo** y revisa que funcione: es el camino probado y queda de referencia (no hace falta detenerte a mostrarla). Luego, para el desarrollo:

1. **Los datos**, que cambian solo con texto: el edificio y las unidades en `src/data/unidades.js` (el primer y el último piso, la tipología de cada piso, varias unidades por piso cuando sea el caso, precios y estatus), los textos del `index.html` y el contacto. El dato que la persona no mandó queda `[completar]`, nunca inventado.
2. **El plan de las imágenes:** muestra una tabla corta, pieza por pieza (fachada, planta de cada tipología, fotos de los espacios, áreas comunes, fachada de cerca), diciendo de dónde va a salir cada una: de su material tal como está, del generador a partir de su material, o de la demo por ahora.
3. **Las imágenes, una a la vez,** siguiendo `arquivos/ia/LEIA.md`: qué adjuntar en el generador (su material y la referencia de Arbo en `arquivos/ia/referencias/`), el texto listo para pegar, dónde guardar. Cada imagen que llega pasa por `npm run prepara`; la fachada y la planta pasan también por `npm run marcador`, una página en la que la persona arrastra las esquinas de los pisos y hace clic en los espacios. Revisa cada una antes de seguir.
4. **Revisar** en el navegador y terminar con una lista corta de lo que todavía es de la demo y de lo que falta que la persona mande.

**Opcional, solo si la persona pide la maqueta que gira con el mouse o el vuelo hasta el penthouse:** la maqueta 3D se rehace en Blender (gratuito, con los scripts de `fonte/`; renderizar tarda horas) o se arma en código con Three.js. La guía, sección "Personalizar", explica los dos. Sin ellos, la planta es la imagen fija y el sitio sigue completo.

## La demo

Construye la landing page de **Arbo**, la preventa de una torre residencial ficticia en Polanco, en la Ciudad de México: veinte pisos, un departamento por piso, tipo de 248 m² y penthouse de 316 m² con piscina, entrega en diciembre de 2028. Lee antes la guía del proyecto de esta carpeta (`CLAUDE.md`, o `AGENTS.md` en Codex y otros agentes: arquitectura, design system, reglas de motion, cómo revisar y cómo personalizar) y mira las imágenes en `arquivos/conceito/`. Son capturas del sitio terminado, el objetivo de cada estado, en `-desktop` y `-mobile`: `01-fachada`, `02-andar` (hover en el 14º), `03-planta` (la maqueta del tipo), `04-galeria` (la sala), `06-cobertura` (la maqueta del penthouse) y las secciones de la página (`10-sobre` a `19-rodape`).

**Todo lo que usa el sitio ya viene listo en `arquivos/site/`**: el `index.html`, el `package.json` con las versiones fijas y el `package-lock.json`, el código en `src/` (CSS por sección, los módulos de movimiento, los datos de las unidades), las imágenes, los modelos 3D y los videos en `public/`, y las herramientas para rehacer el edificio en `fonte/`. Usa todo eso tal como está: no generes imágenes nuevas, no reescribas los módulos, no cambies versiones de librerías y no "mejores" nada al montar la demo. La demo tiene que salir idéntica.

La idea de la página: **el edificio es la interfaz.** La primera pantalla es la torre de noche, en una calle arbolada, y cada piso se puede hacer clic.
- Pasar el mouse por un piso enciende solo ese, con el contorno y una tarjeta unida por un hilo: el número, la tipología, el precio y el estatus.
- El clic lleva hacia adentro: la fachada se acerca hasta la losa de ese piso y la losa se disuelve en la **maqueta 3D del departamento, cortada y amueblada**, que la cámara muestra desde arriba, con la tarjeta de la unidad al lado.
- Desde la maqueta, la cámara se sumerge en cada espacio hasta la mirada exacta de la foto, que ocupa la pantalla.
- Debajo del explorador, una página de preventa tranquila y clara: el proyecto, la arquitectura, el departamento, el penthouse, las áreas comunes, la ficha y el contacto.

Nivel de acabado: sitio de premiación. Ninguna transición corta: cada paso se disuelve en el siguiente, en el mismo lugar de la pantalla.

---

## Parte 1 — El sitio

### Marca y tono
- Público: compradores de alto nivel en la Ciudad de México (familias de 35 a 60 años) y asesores inmobiliarios que les muestran la preventa.
- Tono de desarrolladora seria: frases cortas, con números concretos ("Cada losa avanza 2.4 m sobre la calle"), sin "vive lo extraordinario" ni superlativos vacíos.
- Tokens (`src/styles/tokens.css`):
  - la noche: pizarra `#0f1620`, `#1a2430`, `#243140` y negro profundo `#070b11`;
  - la luz y los materiales: luz `#f3c98b`, oliva `#6f7350`, travertino `#d9cbb4`, arena `#e2cfa8`, crema `#f1ece3`, papel `#efe9df`;
  - la marca en las secciones claras: blanco `#ffffff`, musgo `#4c5b34` (botones y logo) y tinta `#12150f`;
  - vidrio oscuro `rgba(12,18,26,.84)` con hilos en crema al 16% y al 42%.
- Tipografías (Fontsource, libres): **Instrument Serif** 400 e itálica (títulos, números, la marca) e **Inter** 400, 500 y 600 (el resto).
- Logo: "Arbo" en Instrument Serif.

### 00 — Carga y apertura
- Una pantalla oscura con "Arbo" y una línea que corre, hasta que llegan las fuentes y la fachada. Entonces se desvanece y la fachada retrocede desde un zoom leve cerca del lobby hasta el cuadro normal; la nav y los textos suben.

### 01 — Explorador del edificio (objetivo: `conceito/01` a `06`)
- **Nav** en píldoras de vidrio: "Arbo · Polanco · Ciudad de México" a la izquierda; Proyecto · Departamento · Penthouse y el botón crema "Agendar visita" a la derecha. Después del explorador, la nav se vuelve clara.
- **Fachada:** la torre a la hora azul, con "Preventa · Calle Jacarandas 410" y el título "Veinte pisos, *un departamento* en cada uno." a la izquierda, "Pasa el mouse por un piso" (en táctil, "Toca un piso") y, al pie, "Entrega dic/2028 · Desplázate para ver el proyecto ↓". Números de los pisos a la izquierda de la torre.
- **Hover en un piso:** el piso se enciende (el recorte del render encendido), gana contorno, y la tarjeta de vidrio aparece unida por un hilo: "Piso", el sello de estatus (Disponible, Reservado, Vendido), "14º", "Tipo · 3 suites · 248 m²", el precio ("US$ 2.5 M") y "Haz clic para ver la planta". En el celular, el primer toque muestra la tarjeta con "Ver planta →" y el segundo la abre.
- **Clic (pisos 2 al 20):** el zoom pinta la torre en alta resolución, en un canvas, hasta que la losa ocupa el 72% del ancho; la fachada se desenfoca y la losa se disuelve en la maqueta 3D de frente, que sube hasta la vista del corte. La tarjeta de la unidad entra por la derecha: "Departamento 141", área, suites, estacionamientos, precio, el texto, la lista de los espacios y los botones "Ver fotos" y "Volver a la fachada". La maqueta flota y se puede arrastrar, con límite.
- **Penthouse (piso 21):** un video de 1.3 s parte del cuadro de la fachada, sube por el edificio y termina viendo el penthouse desde arriba; el último cuadro se disuelve en la maqueta sin techo.
- **Galería:** la cámara se sumerge por el hueco sin techo hasta la mirada exacta de la foto y se disuelve en ella; leyenda en serif ("Sala y comedor"), "← Volver a la planta" y las pestañas de los espacios.
- **En el celular:** la torre ocupa la pantalla en vertical, con los números de los pisos al lado; la tarjeta del piso sube al pie de la pantalla con el botón "Ver planta →"; en la planta, la maqueta queda arriba y la tarjeta abajo, con "Ver fotos" y "Volver a la fachada" fijos al pie; la galería muestra la foto entera en el centro, con las pestañas que se desplazan de lado.
- **Respaldos:** sin WebGL, con movimiento reducido o con el modelo todavía cargando, la planta es la imagen fija del corte inclinada en CSS 3D; sin el video, el penthouse usa la misma inmersión que los otros pisos.

### 02 — La página (objetivo: `conceito/10-sobre` a `19-rodape`)
- **El proyecto:** la frase "Veinte pisos sobre la calle Jacarandas, *un departamento en cada uno* y la sala *orientada al sur.*"
- **La arquitectura:** la foto de la fachada destacada, con la nota de vidrio (las losas en voladizo de 2.4 m, las jardineras en zigzag, la lámina de basalto) y el botón "Explorar el edificio".
- **Departamento tipo** y **El penthouse:** foto grande y texto lado a lado (el penthouse invertido), los números (248 m², 3 suites, 4 estacionamientos; 316 m², 2 suites, 6 estacionamientos), el precio y el botón "Ver en 3D", que sube y abre el explorador ya en la planta de ese piso; abajo, tres ambientes.
- **Para quienes viven aquí:** dos tarjetas de vidrio, el lobby con doble altura de 6 m y la terraza sobre el basamento.
- **El proyecto en números:** 22 niveles, 20 unidades, 1,480 m² de terreno, dic/2028, y la ficha (dirección, desarrolladora Seiva, arquitectura Estudio Linde, paisajismo, interiorismo, estacionamientos, elevadores).
- **Contacto:** "Agenda una *visita* al departamento muestra.", el teléfono y el formulario (nombre, teléfono, correo, tipología), que valida y simula el envío.
- **Pie de página:** la marca, las columnas de enlaces, el aviso legal ("Imágenes meramente ilustrativas…") y "Arbo" gigante.
- Cada bloque entra una vez, con fade y un desplazamiento corto, cuando llega a la pantalla.

### Interacciones y movimiento
- Todo lo que se puede hacer clic tiene hover, foco visible y estado de clic. Los enlaces de la nav y del pie de página, con la planta o la galería abiertas, primero devuelven el explorador a la fachada y solo después desplazan.
- Scroll suave con Lenis en el reloj de GSAP; durante las transiciones del explorador, la página queda bloqueada.
- Movimiento reducido: solo fades, la planta es la imagen fija y el video no se reproduce.

---

## Parte 2 — Cómo construir (stack)

- **Vite sin framework**: HTML, CSS y JS puros. GSAP 3.15.0 (ScrollTrigger), Lenis 1.3.27, Three 0.187.0 (importado solo cuando el explorador necesita la maqueta), Instrument Serif e Inter por Fontsource 5.3.0, Vite 8.3.5. Las versiones están fijas en el `package.json` y en el `package-lock.json`.
- **Móntalo así, en este orden:**
  1. Copia **todo** el contenido de `arquivos/site/` a la raíz del proyecto, manteniendo las carpetas (`index.html`, `package.json`, `package-lock.json`, `.gitignore`, `src/`, `public/`, `fonte/`). Copia, no reescribas: son más de 4 mil líneas ajustadas una por una. No copies `arquivos/conceito/` ni `arquivos/ia/` al sitio (son las capturas de referencia y el material para generar las imágenes del desarrollo; se quedan donde están).
  2. Ejecuta `npm ci` (instala exactamente las versiones del `package-lock.json`). Si `npm ci` falla, usa `npm install` sin cambiar ninguna versión.
  3. Ejecuta `npm run build` (tiene que pasar; el aviso de bloque grande de `maquete3d` es esperado: es Three, cargado bajo demanda).
  4. Ejecuta `npm run dev` y abre `http://localhost:5197`.
- **Compara con las capturas de `arquivos/conceito/`**, en la pantalla de 1456×840 y en la de 390×844: la fachada, el hover en el 14º, la planta del 14º, la galería, el penthouse y cada sección. Consola sin errores. Si algo no coincide, el error está en la copia (un archivo que falta o que cambió), no en el código: compara con `arquivos/site/`.
- `fonte/` no entra al sitio (Vite ignora la carpeta). Son las herramientas para cambiar las imágenes por las del desarrollo: `npm run prepara` y `npm run marcador` (el camino sin 3D, en `arquivos/ia/LEIA.md`) y los scripts de Blender (el camino opcional con 3D, en `fonte/LEIA.md`). Piden una herramienta más, que se instala solo cuando se usan: `npm i -D -E sharp@0.35.5`.
- Al final: `npm run build` genera el `dist/`, que se sube a cualquier hosting estático.

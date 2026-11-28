# Las imágenes del desarrollo, sin 3D

Este archivo es para la IA que monta el sitio. Dice cómo llevar a la persona, paso a paso, a cambiar las imágenes de Arbo por las de su desarrollo usando un generador de imágenes en el navegador: ChatGPT (el sitio normal, la cuenta gratuita sirve) o Gemini, que también acepta imágenes de referencia. Nadie necesita saber 3D, Blender, línea de comandos ni editores de imágenes: la persona adjunta, pega el texto, descarga y guarda. Tú nunca generas las imágenes; tú dices qué generar y procesas lo que llega.

## Cómo funciona
Cada pieza visual del sitio sale de una imagen que la persona genera **a partir del material que ya tiene** (el render de la fachada, la planta arquitectónica a color, las fotos del departamento muestra), con una imagen de Arbo como referencia de estilo. La persona genera y guarda el archivo. La IA hace el resto: recorta, ajusta, enciende los pisos en código, abre el marcador y revisa.

| pieza del sitio | lo que la persona adjunta en el generador | referencia (`ia/referencias/`) | lo que la IA corre después |
|---|---|---|---|
| 1. Fachada del hero | el render o la foto de la fachada de su edificio | `1-fachada.jpg` | `npm run prepara -- fachada` y `npm run marcador` (pestaña Pisos) |
| 2. Maqueta cortada (planta) | la planta arquitectónica a color de cada tipología (o del nivel completo) | `2-maquete.jpg` | `npm run prepara -- corte <tipologia>` y `npm run marcador` (pestaña Planta) |
| 3. Fotos de los espacios | la maqueta del paso 2 (y fotos del departamento muestra, si tiene) | `3-comodo-living.jpg`, `3-comodo-suite.jpg` | `npm run prepara -- foto <tipologia> <comodo>` |
| 4. Áreas comunes | los renders de amenidades de la desarrolladora (o nada) | `4-area-comum.jpg` | `npm run prepara -- lazer <nome>` |
| 5. Fachada de cerca (sección "La arquitectura") | la fachada del paso 1 | `5-fachada-de-perto.jpg` | `npm run prepara -- destaque` |

Al final: `npm run otimiza` y revisar en el navegador.

**Un render listo no necesita pasar por el generador.** Si la persona ya tiene un buen render, horizontal y en el ambiente correcto (una fachada de noche entera en el cuadro, la foto del departamento muestra de un espacio), úsalo directo en `npm run prepara`. El generador entra cuando su imagen no tiene el formato o el ambiente de la escena.

## Antes de la primera imagen
Instala una vez la herramienta que usan el `prepara` y el `marcador`: `npm i -D -E sharp@0.35.5`. `npm run marcador` levanta una página en http://localhost:5198 y abre solo el navegador de la persona; déjalo corriendo en segundo plano y dile qué hacer en la página.

## Reglas para guiar
- **Una pieza a la vez.** Di qué adjuntar (los archivos y en qué orden), pega el texto listo ya completado (cambia todo lo que está entre [corchetes] por sus datos) y el nombre con el que debe guardar el resultado.
- **Dónde guardar:** pídele que descargue la imagen del generador y la guarde en la carpeta `entrada/` del proyecto, con el nombre que digas (`fachada.png`, `corte-tipo.png`, `foto-tipo-living.png`...). Crea la carpeta antes. No dependas de la imagen pegada en el chat: el script necesita el archivo.
- **Revisa cada imagen antes de seguir** (abre el archivo y mira): lo que pide la lista "Revisa" de cada pieza. Si falla, di qué corregir, con un pedido corto en la misma conversación del generador ("mantén todo y corrige solo: el edificio tiene 14 pisos, no 16"). Dos o tres intentos son normales.
- **El generador no es exacto.** Aproxima el edificio, la planta y los muebles. Díselo a la persona: las imágenes son "ilustrativas", como las de toda preventa, y el aviso "Imágenes meramente ilustrativas" queda en el pie de página.
- **Genera solo lo que falta, en orden de prioridad.** La cuenta gratuita de ChatGPT genera pocas imágenes por día, así que el plan empieza por lo mínimo:
  1. **obligatorias (2 imágenes, o 1 + una por cada tipología adicional):** la fachada (paso 1) y la maqueta de cada tipología (paso 2). Con ellas el explorador ya es su edificio;
  2. **fotos de los espacios:** primero las que ya tiene (departamento muestra, renders de la desarrolladora), que entran directo al `prepara`; genera solo las que falten, y de 3 a 4 espacios bastan (acorta la lista `comodos`);
  3. **áreas comunes y fachada de cerca:** casi toda preventa tiene render de esto; generarlas queda al final.
  Con la cuenta gratuita, esto cabe en uno o dos días. Cuando se acabe el límite del día, puede seguir en Gemini (gratuito, acepta las mismas imágenes y el mismo texto) o esperar al día siguiente; el sitio funciona entre un paso y otro, con lo que todavía es de la demo.
- Una imagen que sale pequeña: el `prepara` la amplía y avisa, y en la mayoría de las pantallas se ve bien. Solo si la fachada se ve borrosa en un monitor grande, sugiere ampliarla 2× en Upscayl (gratuito, upscayl.org) y prepararla de nuevo.

---

## 1. Fachada del hero

**La persona adjunta, en este orden:** (1) la imagen de su edificio (render del arquitecto o foto; de día sirve); (2) `ia/referencias/1-fachada.jpg`.

```
Crea una fotografía de arquitectura del edificio de la PRIMERA imagen, con el ambiente y el encuadre de la SEGUNDA imagen.

El edificio es el de la primera imagen y no puede cambiar: [N] pisos de departamentos sobre la planta baja, los mismos balcones, los mismos materiales, colores y proporciones. No agregues ni quites pisos. De la segunda imagen viene solo el ambiente y el encuadre, nunca el edificio.

Encuadre (lo más importante):
- horizontal 16:9;
- el edificio entero, del suelo a la azotea, derecho y de frente, visto desde la acera del otro lado de la calle, con las verticales paralelas (sin distorsión de gran angular);
- el edificio ocupa cerca del 80% de la altura de la imagen y queda un poco a la derecha del centro; el tercio izquierdo queda libre (cielo, copas de árboles, edificios bajos al fondo), porque ahí va el título del sitio;
- cielo encima de la azotea y un pedazo de calle abajo: nada toca el borde.

Ambiente: hora azul, cielo azul profundo con un resto de atardecer en el horizonte; la mitad de las ventanas de los departamentos encendidas con luz cálida, la otra mitad apagadas reflejando el cielo; iluminación de fachada discreta; calle arbolada con postes encendidos; vecinos más bajos y un poco desenfocados. Fotografía realista, no render 3D. Sin texto, sin logotipo, sin personas en primer plano.
```

**Revisa:** el edificio entero en el cuadro, con holgura arriba y abajo; el número de pisos coincide; los pisos se distinguen fácil (losas o franjas visibles); la izquierda libre para el título; ningún texto. Si su render está en esquina y el generador, al ponerlo de frente, cambió demasiado el edificio, pide "en el mismo ángulo de la primera imagen": el marcador acepta la fachada inclinada (cada línea de piso se arrastra por las dos puntas).
**Después:** guarda como `entrada/fachada.png` y corre `npm run prepara -- fachada entrada/fachada.png` (si la torre quedó lejos del centro y el recorte en 16:9 la cortó, usa `--x 0.6`, el punto que conserva el recorte). Luego `npm run marcador` (en segundo plano) y pídele a la persona que arrastre las cuatro esquinas, cada línea en medio de una losa (la de arriba en la losa encima del último piso, la de abajo en la losa debajo del primero), y guarde. La página ya trae el primer y el último piso del `PREDIO`: el penthouse y el garden cuentan como piso y tienen su propia franja (con penthouse en el piso 10, la línea de arriba va en la parte de arriba del penthouse, no en la losa del 9). Un piso de altura diferente: la persona desmarca "uniformes" y arrastra las puntas de esa línea. Abre `fonte/render/hero/conferencia.jpg` y revisa que cada franja cubra un piso; si no, di dónde ajustar.

## 2. Maqueta cortada (la planta)

Una por tipología (el departamento tipo, el penthouse, el garden...). Edificio con varias unidades por piso: la planta del **nivel tipo** completo, con todas las unidades.

**La persona adjunta:** (1) la planta arquitectónica a color (la de ventas, ilustrada, vista desde arriba); (2) `ia/referencias/2-maquete.jpg`.

```
Transforma la planta de la PRIMERA imagen en una maqueta 3D cortada, con el estilo, el ángulo y la luz de la SEGUNDA imagen.

- La planta es la de la primera imagen: los mismos muros, los mismos espacios en los mismos lugares y con las mismas proporciones, las mismas puertas, ventanas y balcón. No agregues ni quites espacios.[ Si hay varias unidades en el piso, mantén los muros entre ellas y el vestíbulo en el mismo lugar.]
- Sin techo: los muros cortados a la misma altura, todos los espacios amueblados como muestra la planta (sofá, mesa, camas, cubiertas, plantas).
- NO es una vista cenital. Cámara alta, al frente y un poco de lado, inclinada unos 50 grados como en la segunda imagen: se ve la altura de los muros, la cara exterior del balcón y el grosor de la losa, como una maqueta de verdad sobre la mesa.
- Luz cálida interior de atardecer, sombras suaves, materiales claros y naturales.
- Fondo de UN solo color, azul noche casi negro (#03070d), liso: sin suelo, sin sombra en el fondo, sin viñeta, sin degradado.
- La maqueta entera visible, centrada, ocupando cerca del 70% del ancho, con holgura alrededor.
- Horizontal 16:9. Sin texto, sin cotas, sin leyendas, sin nombres de espacios.
```

**Revisa:** los espacios en el lugar correcto, comparados con la planta; el fondo liso y oscuro (el `prepara` avisa si no lo es); la maqueta entera, sin cortar ninguna punta. Si salió vista cenital, pide una vez más solo el ángulo ("mantén todo, pero inclina la cámara como en la segunda imagen"); si insiste, la cenital sirve.
**Después:** guarda como `entrada/corte-<tipologia>.png`, corre `npm run prepara -- corte <tipologia> entrada/corte-<tipologia>.png`, pon el color que imprime en `corte.fundo` de la tipología (`src/data/unidades.js`) y abre el marcador en la pestaña de la planta: la persona arrastra el rectángulo de la maqueta y hace clic en un punto de cada espacio. Antes, acuerda la lista `comodos` (paso 3) y, en un nivel con varias unidades, pregunta cuál unidad es el departamento muestra y dónde queda en la planta: los puntos van en ella. Después de guardar, abre `fonte/render/<tipologia>/conferencia.jpg` y revisa cada punto en el espacio correcto. Sin `.glb`, la planta usa la imagen fija: el piso se acerca, se disuelve en la maqueta y cada espacio abre la foto.

## 3. Fotos de los espacios

Una por espacio de la lista `comodos` de la tipología (el id es el nombre del archivo: `living`, `cozinha`, `suite_master`...). Reescribe la lista con los espacios que tiene su departamento antes de generar (de 4 a 6 bastan). Nivel con varias unidades: los espacios de una sola unidad, la del departamento muestra (normalmente la más grande); di en el texto cuál es ("de la unidad 01, la de la izquierda"). Si la persona tiene fotos o renders del departamento muestra, úsalos directo (`npm run prepara -- foto`), sin generar.

**La persona adjunta:** (1) la maqueta generada en el paso 2; (2) `ia/referencias/3-comodo-living.jpg` (o `3-comodo-suite.jpg` para habitaciones y baños); (3) si la tiene, una foto o render de ese espacio.

```
Crea una fotografía de interiores de [espacio: sala y comedor / cocina / suite principal...] del departamento de la PRIMERA imagen, como si la maqueta fuera real.

- Los mismos muebles, materiales y colores que muestra la maqueta en ese espacio, la misma posición de la ventana y del balcón.[ Usa la tercera imagen como referencia de los acabados.]
- Cámara a la altura de los ojos (1.55 m), lente de 24 mm, verticales rectas, mirando hacia [la ventana y el balcón / la isla / la cama].
- Luz natural de atardecer entrando por la ventana, lámparas encendidas, ambiente y acabado de la SEGUNDA imagen: fotografía de revista de arquitectura, realista.
- Horizontal 16:9. Sin personas, sin texto.
```

**Revisa:** es el espacio correcto, con los muebles de la maqueta; nada torcido ni derretido (brazos de sillas, patas de mesa, ventanas); con suficiente luz (una foto oscura apaga la galería).
**Después:** `entrada/foto-<tipologia>-<comodo>.png` → `npm run prepara -- foto <tipologia> <comodo> entrada/foto-<tipologia>-<comodo>.png`. Las secciones de la página ("El departamento") usan las mismas fotos de la galería: cambian juntas.

## 4. Áreas comunes (sección "Para quienes viven aquí")

Usa los renders de amenidades de la desarrolladora (toda preventa los tiene): `npm run prepara -- lazer <nome> <arquivo>` (los nombres que usa el HTML: `lobby` y `terraco`; otro nombre pide cambiar el `src` en el `index.html`). Sin render, genera:

**La persona adjunta:** `ia/referencias/4-area-comum.jpg` (y la fachada del paso 1, para que los materiales combinen).

```
Crea una fotografía de arquitectura del [lobby / piscina / salón de fiestas / gimnasio] de un edificio residencial de [lujo / nivel medio], con los materiales y los colores de la fachada de la SEGUNDA imagen y el ambiente y el acabado de la PRIMERA: [lo que existe de verdad en el desarrollo, ej.: doble altura, piscina con carril de 25 m]. Cámara a la altura de los ojos, verticales rectas, luz cálida, realista. Horizontal 16:9, sin personas, sin texto, sin logotipo.
```

## 5. Fachada de cerca (sección "La arquitectura")

**La persona adjunta:** (1) la fachada generada en el paso 1; (2) `ia/referencias/5-fachada-de-perto.jpg`.

```
Acerca el edificio de la PRIMERA imagen como en la SEGUNDA: un recorte de cerca de los pisos intermedios de la fachada, de noche, con algunas ventanas encendidas, mostrando los materiales y los detalles (balcones, marcos de las ventanas, jardineras). El mismo edificio, los mismos materiales. Fotografía realista, horizontal 16:9, sin texto.
```

**Después:** `npm run prepara -- destaque entrada/fachada-de-perto.png`.

---

## Después de las imágenes
1. `npm run otimiza` (pasa todo a `public/` en WebP).
2. Revisa en el navegador: el hover enciende el piso correcto, el clic se acerca y se disuelve en la maqueta, cada espacio abre su foto, no quedó nada de Arbo (edificio, maqueta, fotos).
3. Lo que el `prepara` quitó del sitio (la torre en alta de Arbo, el vuelo del penthouse, la maqueta 3D) se fue a `fonte/demo/`. El sitio usa el respaldo de cada uno: el zoom del clic pinta la fachada, el penthouse abre con la misma inmersión que los otros pisos y la planta es la imagen fija.

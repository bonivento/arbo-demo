# Rehacer el edificio en 3D (el camino opcional de Blender)

**Este camino es opcional.** El edificio de la persona entra al sitio sin 3D: imágenes generadas a partir de su material, con `npm run prepara` y `npm run marcador` (`arquivos/ia/LEIA.md` del paquete). Blender sirve para quien quiere lo que solo el 3D hace: la maqueta que gira con el mouse, la torre nítida en el zoom del clic y el vuelo hasta el penthouse, rehechos como se hizo la demo. Necesita el modelo 3D del edificio y horas de render.

## Cómo se hizo la demo (y lo que rehacen estos scripts)

Revisado en los propios archivos de la demo:

| pieza del sitio | cómo se hizo | archivos |
|---|---|---|
| Fachada del hero | render de Blender (Cycles, tono AgX), 2560×1440, en dos pases: **base** (algunos pisos encendidos) y **acesa** (todos encendidos; el sitio recorta de ella el piso del hover) | `public/img/hero/base-*.webp`, `acesa-*.webp` |
| Mapa de los pisos | el mismo cuadro, con cada piso pintado de un color plano (R = número del piso, G = 0, B = 255), sin luz y sin antialiasing | `public/img/hero/ids-*.png`, `andares.json` |
| Torre en alta (zoom del clic) | la región de la torre renderizada 2×, 4× y 8× más grande, con la misma cámara, cortada en 5 franjas | `public/img/placa/`, `hero/torre-*.webp`, `assets.json` |
| Maqueta 3D | cada tipología horneada en Cycles en dos atlas de 4096 (casco e itens), con material sin luz, comprimida con glTF-Transform (meshopt y WebP) en dos versiones, 4096 y 2048 | `public/modelos/*.glb` |
| Cámaras de la maqueta | la vista de frente (la misma cámara del hero, vista desde el piso), la del corte y una por espacio: lente en mm, sensor de 36 mm, shift | `public/modelos/*.json` |
| Puntos de la planta | los puntos de los espacios proyectados por la cámara del corte | `public/img/hotspots.json` |
| Planta fija (respaldo sin 3D) | el corte renderizado en 3200×1800 | `public/img/<tipologia>/corte-*.webp` |
| Fotos de los espacios | render de Blender en la mirada de cada espacio, rehecho como fotografía en un generador de imágenes (salida de 1672×941), sin ampliar | `public/img/<tipologia>/<comodo>-*.webp` |
| Vuelo del penthouse | 78 cuadros a 60 fps (1.3 s) renderizados en Blender, de la fachada hasta el penthouse visto desde arriba, en H.264; el regreso es el mismo vuelo de atrás hacia adelante | `public/video/cobertura-*.mp4` |

Los scripts de esta carpeta rehacen cada paso y generan los archivos **en el mismo formato** que lee el sitio. Se revisaron contra los archivos de la demo: `andares.mjs` y `hotspots.mjs` rehacen `andares.json`, `ids-1280.png` y `hotspots.json` idénticos, byte por byte (en esta versión en español, las dos descripciones de texto del `andares.json` están traducidas); `otimiza.mjs` corta la placa en las mismas franjas y escribe el mismo manifiesto; `clipe.mjs` arma la ida y el regreso con los mismos 78 cuadros; `otimiza_glb.mjs` sale con las mismas extensiones y prácticamente el mismo peso. El archivo `.blend` de la demo no viene en el paquete: el edificio nuevo es el tuyo (o el de tu arquitecto).

## Antes de empezar: es pesado

**Renderizar es pesado.** Según la computadora, el conjunto entero tarda **horas**, y en una laptop sin tarjeta de video puede pasar de un día. Lo que más pesa:

| paso | tamaño | peso relativo |
|---|---|---|
| hero (base + acesa) | 2 × 2560×1440 | 2 |
| placa 2×, 4× y 8× (base + acesa) | 6 imágenes; solo la de 8× tiene 4160×9600 por pase | ~28 |
| vuelo del penthouse | 78 cuadros de 1920×1080 | ~44 |
| corte y espacios | 2 × 3200×1800 + 11 × 1672×941 | ~8 |
| maqueta 3D (hornear los atlas) | 4 atlas de 4096×4096 | ~18 |

**La cuenta que vale para tu computadora:** renderiza primero solo el pase base del hero con las muestras finales y anota el tiempo (T). El conjunto entero cuesta cerca de **100 × T**. Ejemplo: si el pase base tardó 3 minutos en una tarjeta de video, cuenta unas 5 horas; si tardó 40 minutos en el procesador, cuenta unos 3 días. Por eso:

- Usa **tarjeta de video** (NVIDIA, AMD o Apple Silicon). Los scripts eligen la GPU solos; en el procesador, avisan que va a tardar.
- Haz todo primero con **pocas muestras** (`--amostras 16`) para ajustar cámara, luz y encuadre. Solo al final corre con las muestras finales.
- Deja la computadora conectada a la corriente, sin suspender. En Mac, pon `caffeinate -i` delante del comando (`caffeinate -i npm run blender -- hero.py`); en Windows, en Configuración › Sistema › Energía, pon "Suspender" en "Nunca" mientras renderizas. Un render detenido a la mitad se puede retomar: `clipe.py` se salta los cuadros que ya existen.
- Memoria: con 16 GB de RAM o más, todo cabe. Con 8 GB, la placa de 8× (4160×9600) y los atlas de 4096 pueden trabarse: haz la placa solo a 2× y 4× (`--placa 2,4`) y la maqueta con `--lado 2048`.
- Para darte una idea: en una computadora débil en la nube (4 núcleos de procesador, sin tarjeta de video), con la escena de ejemplo y poquísimas muestras, el pase base del hero tardó 0.5 min, la placa de 8× tardó de 6 a 8 min por pase y los 78 cuadros del vuelo, unos 16 min. Una escena de verdad, con las muestras finales, tarda muchas veces más.
- Cada paso es independiente. Se puede rehacer solo la fachada hoy y el vuelo otro día.

**Sin Blender** (el camino principal): las imágenes nuevas salen del material de la persona en un generador de imágenes, y las herramientas `npm run prepara` y `npm run marcador` hacen el formato, la fachada encendida y el mapa de los pisos. Paso a paso en `arquivos/ia/LEIA.md` del paquete y en la sección "Personalizar" de la guía. El sitio tiene respaldo para cada pieza que solo hace el 3D: sin la placa, el zoom pinta la fachada; sin el vuelo, el penthouse abre con la misma inmersión que los otros pisos; sin el `.glb`, la planta es la imagen fija del corte.

## 0. Instalar

1. **Blender 5.2 LTS** (gratuito): descárgalo en <https://www.blender.org/download/lts/5-2/>.
   - Mac: abre el `.dmg` y arrastra Blender a Aplicaciones.
   - Windows: corre el instalador `.msi` (queda en `C:\Program Files\Blender Foundation\Blender 5.2\`).
   - Linux: descomprime el `.tar.xz` y apunta la ruta: `export BLENDER_BIN=/ruta/blender-5.2.x-linux-x64/blender`.
   - ¿En otro lugar? Indica dónde: `BLENDER_BIN="/ruta/de/blender" npm run blender -- ...`.
   - Tarjeta de video: los scripts intentan OptiX, CUDA, HIP, Metal y oneAPI, en ese orden. En Windows y en Linux, mantén actualizado el driver de la tarjeta.
2. **Las herramientas del pipeline** (una vez, en la carpeta del sitio; el sitio en sí no las necesita):
   ```bash
   npm i -D -E sharp@0.35.5 @gltf-transform/cli@4.5.1 ffmpeg-static@5.3.0
   ```
3. **Prueba la instalación** con la escena de ejemplo (un edificio simple que sigue la convención, armado por script en segundos):
   ```bash
   npm run blender -- cena_exemplo.py
   ```
   ```bash
   npm run blender -- hero.py --cena fonte/predio-exemplo.blend --amostras 8
   ```
   Si aparecen `fonte/render/hero/base.png`, `acesa.png` e `ids.png`, todo está bien. Abre `fonte/predio-exemplo.blend` en Blender para ver cómo tiene que estar organizada la escena.
4. **Un generador de imágenes que acepte imágenes de referencia** (ChatGPT, Codex, Gemini, Midjourney con referencia u otro) para las fotos de los espacios.

## 1. El modelo del edificio

- **¿Tienes el 3D del arquitecto?** Impórtalo en Blender (Archivo › Importar: FBX, OBJ, glTF, o IFC con el complemento Bonsai). SketchUp y Revit exportan FBX. Revisa la escala (1 unidad = 1 metro).
- **¿No lo tienes?** Modélalo en Blender a partir de la planta, o pídeselo a un modelador 3D. Para la maqueta cortada, lo que importa es el piso tipo y el penthouse amueblados; para la fachada, la torre, la calle y el entorno.
- Guárdalo como `fonte/predio.blend` (o usa `--cena otro.blend` en cada comando, o la variable `ARBO_BLEND`).

**La convención de la escena** (lo que buscan los scripts; detalles al inicio de `fonte/_blender.py`):

| nombre en Blender | qué es |
|---|---|
| cámara `Cam_Hero` | la cámara de la fachada (el cuadro del hero) |
| colección `Acesas` | las luces y ventanas que encienden todos los pisos (queda fuera del pase base) |
| colección `Mascaras` | un objeto por piso, con la propiedad personalizada `andar` (2 a 21): el volumen de la unidad visto desde `Cam_Hero` |
| colecciones `Tipo` y `Cobertura` | la maqueta cortada de cada tipología, sin techo, con el origen en medio de la losa; cada objeto puede tener la propiedad `grupo`: `casco`, `itens` (el valor por defecto), `vidro`, `cortinas`, `folhas` o `agua` |
| vacíos `Ancora_tipo`, `Ancora_cobertura` | donde encaja la maqueta en la torre (el piso 14 y el penthouse) |
| cámaras `Cam_tipo_corte`, `Cam_cobertura_corte` | la vista de la planta en el sitio |
| cámaras `Cam_<tipologia>_<comodo>` | la mirada de cada foto (`living`, `cozinha`, `suite_master`, `banho_master`, `home_office`, `varanda`, `terraco`), a la altura de los ojos (1.55 m) |
| vacíos `Ponto_<tipologia>_<comodo>` | el punto de cada espacio en el que se hace clic en la planta |
| cámara `Cam_Clipe` (opcional) | el vuelo animado hasta el penthouse; sin ella, `clipe.py` crea un vuelo suave de `Cam_Hero` hasta la cámara del corte del penthouse |

Las cámaras usan sensor de 36 mm (Sensor Fit: Auto) y pueden apuntar con la restricción **Track To**; el objetivo se vuelve el punto hacia donde mira la cámara en el sitio.

## 2. La fachada

```bash
npm run blender -- hero.py --amostras 16
```
Revisa `fonte/render/hero/` (encuadre, luz, el mapa cubriendo cada piso). Con todo bien, las muestras finales:
```bash
npm run blender -- hero.py --amostras 512
```
```bash
npm run andares
```
La torre en alta para el zoom (el render más pesado de todos; la región es la caja de la torre en el hero, en píxeles: `x0,y0,x1,y1`, con holgura alrededor del edificio entero):
```bash
npm run blender -- hero.py --placa todas --regiao 1030,120,1550,1320 --amostras 512
```
Para ir poco a poco: `--placa 2`, después `--placa 4`, después `--placa 8`.

## 3. Las maquetas cortadas

```bash
npm run blender -- modelos.py --amostras 256
```
```bash
npm run hotspots
```
Genera `public/modelos/tipo.json` y `cobertura.json` (las cámaras), el corte en `fonte/render/<tipologia>/corte.png` y un render por espacio en `fonte/render/fotos-base/<tipologia>/`. El script imprime el **FOCO** de cada tipología: cópialo a `foco.<tipologia>` en el `public/img/hotspots.json` (`{ "x0": ..., "y0": ..., "x1": ..., "y1": ... }`; `npm run hotspots` conserva ese campo), o marca el área en `npm run marcador`.

## 4. Las fotos de los espacios

Para cada render en `fonte/render/fotos-base/<tipologia>/<comodo>.png`:

1. Abre el generador de imágenes, adjunta el render y pega el prompt de `fonte/fotos.prompt.txt`, cambiando la línea de los materiales por lo que tiene ese espacio.
2. Revisa: el mismo ángulo, los mismos muebles en los mismos lugares, la misma ventana. Si el generador cambió la planta, genera de nuevo; la foto tiene que coincidir con la inmersión de la cámara en el sitio, que termina exactamente en esa mirada.
3. Guarda la mejor en `fonte/render/fotos/<tipologia>/<comodo>.png` (16:9, 1672 px de ancho o más).

Áreas comunes y la fachada destacada: `fonte/render/fotos/lazer/lobby.png` y `terraco.png`, `fonte/render/fotos/predio/fachada.png` (un render de cerca de la fachada, rehecho de la misma forma).

```bash
npm run otimiza
```

## 5. La maqueta 3D

```bash
npm run blender -- exporta_glb.py --amostras 256
```
```bash
npm run otimiza:glb
```
Hornea la luz de cada tipología en dos atlas (casco e itens) y genera `public/modelos/<tipologia>-4096.glb` y `-2048.glb`. Es lento: empieza con `--lado 1024 --amostras 32` para revisar y solo después corre el definitivo.

## 6. El vuelo del penthouse

```bash
npm run blender -- clipe.py --amostras 16
```
```bash
npm run clipe
```
Revisa el vuelo en `public/video/cobertura-ida.mp4`. Con todo bien, borra `fonte/render/clipe/` y corre de nuevo con `--amostras 256`, después `npm run clipe` y `npm run otimiza`. El sitio espera 78 cuadros: cámara quieta del 1 al 8, moviéndose del 8 al 74, quieta hasta el 78. ¿Otro ritmo? Ajusta `CLIPE_T0` y `CLIPE_T1` en `src/motion/explorador/index.js`.

## 7. Qué ajustar en el código cuando cambia el edificio

| cuándo | dónde |
|---|---|
| la torre quedó en otro lugar del cuadro | nada: `npm run andares` graba en el `andares.json` el centro de la torre (`torre_x`) y el lobby (`hall`, hacia donde se acerca la apertura). Para ajustarlo a mano, edita esos dos campos |
| otro número de pisos | `PREDIO` y `tipologiaDoAndar` en `src/data/unidades.js`, los textos del `index.html` y las máscaras de la escena |
| la maqueta ocupa otra área del corte | `foco` en el `public/img/hotspots.json` (`modelos.py` imprime los valores; el marcador también los graba) |
| otro ancho de la losa en la vista de frente | `LARGURA_FRENTE` en `src/motion/explorador/index.js` |
| otros espacios | `comodos` en `src/data/unidades.js` (el nombre del archivo de cada foto es el id del espacio), las cámaras y los puntos de la escena, y `FOCO_X` en `src/motion/explorador/galeria.js` |
| otro fondo del corte | `corte.fundo` en `src/data/unidades.js` y `FUNDO` en `fonte/modelos.py` |

## 8. Revisar

`npm run dev` y, en el navegador: pasa el mouse por los pisos (el recorte encendido cubre el piso correcto, sin desbordarse), haz clic en el 14º (el zoom se ve nítido hasta muy cerca, la losa se disuelve en la maqueta en la misma posición), arrastra la maqueta, abre las fotos (la inmersión termina en la misma mirada de la foto), regresa y haz clic en el 21º (el vuelo sale del cuadro del hero y termina en el penthouse visto desde arriba, y se disuelve en la maqueta sin salto). Repite en el celular.

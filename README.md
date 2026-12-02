# Costa Serrana · Experiencia interactiva

Página para elegir piso y entrar al apartamento:

1. **Portada.** Es el render oficial nocturno de las dos torres. Al pasar el cursor, cada piso se ilumina sobre la foto, siguiendo la arquitectura real: los balcones en punta, las esquinas y las palmeras que lo tapan.
2. **Piso.** Al hacer clic, una luz de ascensor sube hasta el piso y la cámara vuela hacia él. Se abre la **vista de piso**: el piso completo armado con los **renders oficiales de cada apartamento**, a escala real y en su posición del plano. Tiene dos modos:
   - **Maqueta**: el piso inclinado en 3D.
   - **Plano**: vista cenital.

   La disponibilidad aparece sobre cada unidad.
3. **Apartamento.** Muestra las áreas, la distribución renderizada, el precio, un botón de WhatsApp y *Entrar al apartamento*.
4. **Dentro.** Es el recorrido 360° oficial del tipo de apartamento. Incluye:
   - **360° / Plano / Maqueta** del apartamento, con un punto por cuarto para caminar directo a él;
   - *Mirar el mar*;
   - *Subir al penthouse*.

## Verla en tu computador

Haz doble clic en **`abrir-local.command`** y se abre el navegador.

No funciona abriendo `index.html` con doble clic, porque los navegadores bloquean los módulos en `file://`.

## Lo que se edita: `datos.js`

| Qué | Dónde |
|---|---|
| Disponibilidad real | `estados: { 'T1-1205': 'vendido', ... }`. Cuando esté completa, pon `disponibilidadDeEjemplo: false`. |
| Precios por unidad | `precios: { 'T1-1205': 412000000 }` |
| WhatsApp, textos, "desde" | `proyecto` |
| Pisos por torre | `torres` |
| Tipologías, áreas y espacios | `tipos`, `areasT1` |
| Amenidades y fotos por piso | `amenidades`, `fotos` |
| Tour 360° de cada tipología | `tours360` |
| Unidad del botón "Subir al penthouse" | `penthouse` |
| Videos de vuelo (Higgsfield) | `videos` |

La numeración de las unidades es `T1-1205`: Torre 1, piso 12, posición 05.

## Publicar

```
./herramientas/preparar-dist.sh          # producción: exige disponibilidad real
./herramientas/preparar-dist.sh --demo   # versión de muestra con disponibilidad de ejemplo
```

Mientras `disponibilidadDeEjemplo` siga en `true`, el script **se niega a publicar**. Así se evita salir con estados inventados.

El script crea la carpeta **`dist/`** con solo lo que se publica, unos 140 MB. Esa carpeta se puede subir a cualquiera de estos servicios:

- **Vercel**: `vercel deploy dist`. Incluye `vercel.json` con la caché y las cabeceras.
- **Netlify**: arrastra `dist/` a app.netlify.com/drop.
- **Cloudflare Pages**: sube `dist/`. Incluye el archivo `_headers`.
- **Profitize**: sube el contenido de `dist/` como sitio estático.

`dist/` **no incluye** estos archivos:
- el plano PDF, que está marcado como CONFIDENCIAL;
- `herramientas/`;
- los JPG originales de los 360°;
- las descargas de trabajo.

No publiques la carpeta completa del proyecto.

## De dónde sale cada cosa

- **Render de portada, fotos interiores, lobby y terraza.** Son renders oficiales de la constructora, tomados de la demo de la empresa.
- **Mapa de pisos (`assets/render/oficial/pisos-*.png`).** Lo trazamos sobre el render a partir de la línea del horizonte, el contorno escalonado del techo y las losas medidas. Cada píxel guarda R = piso y G = torre.
- **Recorridos 360°.** Son los tours oficiales de toursvirtuales.co: 7 apartamentos con 102 escenas, más la vista aérea con dron. Se convirtieron a caras WebP. El índice está en `assets/360/manifest.json`.
- **Planta de la Torre 1.** Se trazó sobre el plano arquitectónico Piso 3, Rev. 6, con 11 aparta-suites y sus áreas reales.
- **Vista de piso.** Usa los renders oficiales de las láminas de costaserrana.co, recortados con fondo transparente (`assets/planos/render/*-a.webp`). La escala de cada uno se calcula con su área oficial (`escala.json`). El Tipo D2 no tiene render oficial y se muestra como pieza dibujada.
- **Planta de la Torre 2.** Es un esquema hecho a partir de las plantas comerciales. Hay que reemplazarla cuando exista el plano arquitectónico.

## Maqueta 3D del piso (Torre 1)

Al elegir un piso de la Torre 1 se abre una **maqueta 3D amoblada** del piso típico (pisos 3 a 20). Tiene tres vistas:

- **Piso.** Todo el piso con las luces encendidas. Al pasar el cursor por un apartamento, ese queda iluminado y el resto del piso pasa a la noche. Los vendidos se ven en gris y los reservados con un tono ámbar.
- **Apartamento.** Al elegir uno, la maqueta se acerca y aparece el apartamento solo, con un punto numerado por espacio. Cada punto (y cada fila de la lista del panel) entra al recorrido 360° en ese espacio.
- **Ver plano.** El plano arquitectónico del piso, con un punto por apartamento. Dentro de un apartamento muestra el plano recortado con los mismos espacios.

Los archivos están en `assets/maqueta/t1/`:
- `piso-on.webp` y `piso-off.webp`: el piso con luces y sin luces; `piso-ids.png`: la máscara que dice qué apartamento es cada píxel;
- `piso_v-*`: lo mismo girado, para celulares en vertical;
- `apto-01.webp` … `apto-11.webp`: cada apartamento solo;
- `plano.webp`: el plano arquitectónico;
- cada imagen tiene una versión liviana con `-m` para pantallas pequeñas;
- `maqueta.json` (posiciones de etiquetas, cajas y espacios) y `plano.json` (polígonos, puntos y espacios del plano).

Se generan con Blender a partir del plano CAD con `herramientas/maqueta3d/scripts/render_final.sh`. El amoblado de cada apartamento está en `herramientas/maqueta3d/m3d/muebles/NN.json` (NN = posición en el piso). Si vuelves a renderizar, la web toma los cambios sola: todo se lee de los JSON.

**Girar la maqueta.** El piso y cada apartamento se giran arrastrando (o con los botones ‹ ↻ › debajo). Usan cuadros prerenderizados de una vuelta completa en `assets/maqueta/t1/giro/` (`piso-on/off/ids-KK`, `apto-NN-KK`, con su versión `-m`, y `giro.json` con el número de cuadros y las posiciones en cada ángulo). Se producen con `herramientas/maqueta3d/scripts/render_giro.sh`; si `giro.json` falta, la web muestra las imágenes fijas de siempre.

**El plano es confidencial.** La vista "Ver plano" sale del PDF arquitectónico marcado CONFIDENCIAL. Para ocultarla, pon `planoOriginal: false` en `datos.js`; con eso el botón desaparece y `preparar-dist.sh` deja `plano.*` fuera de `dist/`.

La **Torre 2** sigue con la vista esquemática anterior hasta que exista su plano CAD.

## Pendientes a confirmar con la constructora

- **Número de pisos.** costaserrana.co dice que la Torre 1 tiene 21 pisos y la Torre 2 tiene 23. El render muestra un piso más en la Torre 1 y menos en la Torre 2. La web alinea el piso superior del render con el rooftop oficial. Si el conteo es otro, se cambia en `datos.js → torres`.
- **Áreas de la Torre 2.** El Tipo A figura como 53,20 m² en la web y como 59 m² en la sala de ventas virtual. Para el recorrido 360° se usa el tour de 59 m², que tiene 2 alcobas.
- **Tours 360° faltantes.** No hay tour para los tipos D1 y D2 de la Torre 1. En esos casos la web muestra el apartamento modelo.
- **Disponibilidad.** La actual es de ejemplo.

## Siguiente nivel: videos de vuelo (Higgsfield / Kling)

Los reels de referencia unen la fachada y el interior con videos encadenados, donde cada clip empieza en el último cuadro del anterior. Para hacerlo:

1. Toma los cuadros de inicio y fin:
   - de la portada: `assets/render/oficial/torres-noche-2560.webp`;
   - del interior: el panorama de entrada de cada tipo.
2. Genera en Higgsfield cada clip a partir de su cuadro inicial y su cuadro final.
3. Pon los MP4 en `assets/video/` y regístralos en `datos.js → videos`.

`herramientas/maqueta-3d.html` es la maqueta 3D interna para generar tomas de cámara exactas: `?captura&cam=x,y,z&tgt=x,y,z&fov=40`.

## Maqueta 3D del piso (Torre 2)

La Torre 2 no tiene plano CAD ni renders de Blender, así que su maqueta se arma **en vivo con Three.js** (`js/maqueta2.js`): los renders oficiales de cada apartamento se apoyan sobre la losa en la distribución esquemática de siempre y sus muros se levantan en 3D. Se gira arrastrando; al pasar el cursor el apartamento se ilumina y el resto pasa a la noche; los vendidos se ven en gris y los reservados en ámbar. **Ver plano** vuelve a la vista cenital.

Los muros salen de `assets/maqueta/t2/muros.json`, que se rehace con `herramientas/t2-muros.mjs` si cambian los renders (`T2-*-a.webp`). Sin WebGL, la Torre 2 usa la vista anterior. Cuando exista el plano CAD de la Torre 2, se puede renderizar en Blender como la Torre 1.

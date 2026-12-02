# Brief — integrate the 3D furnished maquette into the Costa Serrana web experience

## Context
PROJECT = `/Users/harold/Documents/Claude/Projects/COSTA SERRANA` is a premium static real-estate site (no build step:
HTML + CSS + ES modules, GSAP as a global, UI text and identifiers in SPANISH). Flow today: night façade of two towers
(`js/hero.js`, WebGL) → click a floor → floor view (`js/piso.js`, class `VistaPiso`, a CSS-3D collage of official
top-down renders — the client REJECTED this look) → select apartment (info panel) → fly into the official 360° tour
(`js/visor360.js`). `js/app.js` orchestrates everything; `js/planta.js` has units/availability; `datos.js` the content.

The client wants what the "Arbo" template does: click a floor → the floor becomes a FURNISHED 3D MAQUETTE; choose an
apartment on it; then see that apartment's own furnished maquette with a point per room; plus a "Ver plano" view built
from the original architectural plan. We now have real Blender renders of the typical floor of Torre 1 made from the
CAD plan. Your job: replace the Torre 1 floor view with them and wire the whole flow. Torre 2 has no CAD plan and
keeps the existing `VistaPiso` collage unchanged.

SCRATCH = `/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad`

## Assets you build against (already in PROJECT/assets/maqueta/t1/)
They are PLACEHOLDER renders (only apartment 302 is furnished, low sample count). The final renders will replace them
with the SAME file names but different pixel sizes and with all 11 apartments furnished — never hard-code sizes or
positions: read everything from `maqueta.json`.
- `piso-on.webp` / `piso-off.webp`: the whole floor, landscape, same camera, RGBA with transparent background.
  "on" = warm interior lights on; "off" = lights off, dim blue night. `piso-ids.png`: same framing, RGB, the RED channel
  = apartment number × 20 (apartment 01 → 20 … 11 → 220; 0 = common areas / walls shared / background), GREEN = 255
  where there is model. Aliased on purpose (sample it with NEAREST).
- `piso_v-on.webp`, `piso_v-off.webp`, `piso_v-ids.png`: the same floor from a camera turned 90°, PORTRAIT format,
  for phones held vertically.
- `apto-01.webp` … `apto-11.webp`: each apartment alone (RGBA, transparent background), seen from its balcony.
- every image also exists at half size with the suffix `-m` (`piso-on-m.webp`, `piso-ids-m.png`, `apto-02-m.webp`):
  use `-m` when the page uses its small images (same media rule as `IMG_GRANDE` in `js/app.js`).
- `maqueta.json`:
  ```
  { "piso":   { "W","H", "unidades": { "02": { "tipo":"B", "centro":[x,y], "etiqueta":[x,y], "caja":[x0,y0,x1,y1], "contorno":[[x,y],…] }, … } },
    "piso_v": { same structure for the portrait render },
    "aptos":  { "02": { "W","H","tipo":"B", "cuartos":[ { "grupo":"Alcoba", "p":[x,y], "alto":[x,y] }, … ] }, … } }
  ```
  All coordinates are NORMALIZED (0…1, origin top-left of that image). `etiqueta` = where the apartment's label/pin
  goes (above the walls); `caja` = bounding box of the apartment in the floor image; `cuartos[].p` = a room's point on
  the floor of the apartment image, `alto` = the same point 1.2 m up (use `alto` for the hotspot so it floats above
  furniture). `grupo` names equal the room groups of the 360° tour (see "Rooms ↔ 360°").
  Apartment keys "01"…"11" are the position on the floor: unit id `T1-1205` = floor 12, position "05".
- `plano.webp`, `plano-m.webp`, `plano.json` — the original architectural plan drawn as a dark blueprint. ANOTHER agent
  is producing them right now with this contract (code against it; if the files are not there yet, your code must
  degrade gracefully and you test once they appear):
  ```
  { "W","H", "unidades": { "02": { "tipo":"B", "poli":[[x,y],…], "punto":[x,y], "caja":[x0,y0,x1,y1],
                                   "cuartos":[ { "grupo":"Alcoba", "p":[x,y] }, … ] }, … } }      (normalized)
  ```
  The plan image is top-down, landscape, north-up like the CAD sheet, opaque dark background.

## What to build

### 1. `js/maqueta.js` — `export class VistaMaqueta` (Torre 1)
Lives inside `#vpiso .vp__escena` in its own element (e.g. `<div class="vm">`), next to the existing `.vp__mesa` used by
`VistaPiso`. It must expose the same surface `js/app.js` uses on `VistaPiso` (`mostrar(t, n)`, `marcar(id)`,
`resaltar(id, on)`, `centroEnPantalla(id)`, `onElegir`, `onHover`, mode buttons `[data-modo]`), plus `onCuarto`.
Fit: the stage is the free area to the LEFT of the info panel on desktop / ABOVE it on phones — reuse the logic of
`VistaPiso.areaLibre()`. Images are shown "contain", centered in that area, re-fit on resize. Use the portrait set
(`piso_v`) when `innerWidth < innerHeight`.

**a) Floor layer, mode "maqueta" (default).** A WebGL2 canvas that draws the floor with a shader:
`color = mix(off, on, w[id])` where `id` comes from the ids texture and `w[0…11]` are per-apartment weights animated
in JS (ease toward targets, ~120 ms time constant). Targets: nothing hovered/selected → every weight 1 (all lights
on). An apartment hovered → that one 1, the other apartments 0.25, common areas (id 0) 0.45: the hovered apartment
keeps its lights on and the rest of the floor goes to night. Add a soft warm outline (#F2D3A0) around the hovered
apartment computed from the ids texture (8 neighbour taps ~1.5 texels: edge where neighbours differ). Sold apartments
(`estado === 'vendido'`): desaturate ~80 % and darken ~18 % always; reserved: a slight amber tint. Output
premultiplied alpha so the transparent background shows the page behind. Opening reveal: when the floor view opens,
start all weights at 0 and switch the apartments on one after another (stagger by position, ~1.2 s total).
Picking: read the ids image once into a 2D canvas (`getImageData`) and map pointer → pixel → id. Hover = `resaltar`,
click/tap = `onElegir(id)`; cursor pointer over apartments. On touch devices a tap selects directly.
Pins: one per apartment at `etiqueta`: a real `<button>` (keyboard focusable, `aria-label="Apartamento 1205, Tipo C1,
Disponible"`) showing the unit number and its availability dot, and on hover/focus the type and area — reuse the
look of the existing `.vp__pin` (without its CSS-3D transforms). Focus/hover on a pin = hover on the apartment.
If WebGL2 is not available or the context is lost: fall back to a plain `<img>` of `piso-on` with the pins (still
selectable through pins and the mask picking).

**b) Floor layer, mode "plano".** The blueprint image fitted the same way, with an SVG overlay: one polygon per
apartment (`plano.json → unidades[k].poli`), transparent by default, on hover fill `rgba(242,211,160,.16)` + 1.5 px
stroke `#F2D3A0`; sold ones with a grey veil; a pulsing point at `punto` with the unit number (this is the "a point
per apartment" the client asked for). Click = `onElegir`. On portrait phones rotate the whole plan container 90° so
it uses the height (counter-rotate the labels). If `plano.json` is missing or `window.COSTA_SERRANA.planoOriginal`
is `false`, hide the "Plano" mode button for Torre 1 and stay in "maqueta".
The existing buttons `#vpiso [data-modo="plano"|"maqueta"]` switch a/b with a crossfade. Rename the visible label of
the plano button to "Ver plano" and keep "Maqueta".

**c) Apartment layer.** `marcar(id)` with an id switches from the floor to THAT apartment's own maquette: the floor
zooms toward the apartment's `caja` center and fades (~0.45 s) while `apto-NN.webp` fades/scales in (0.86 → 1,
~0.6 s) centered and as large as the free area allows. On it, one hotspot per room at `cuartos[].alto`: pulsing dot,
label with the room name on hover/focus (reuse the look of `.dv__punto`), keyboard focusable. Clicking a hotspot calls
`onCuarto(id, grupo)`. With the mode buttons in "plano" the apartment layer shows instead the blueprint cropped to that
apartment (`plano.json → caja`, with a small margin, same hotspots from `plano.json → cuartos`). `marcar(null)` goes
back to the floor layer with the reverse animation. `centroEnPantalla(id)` returns the screen center of whatever
represents that apartment in the current layer. The floor number/tower title (`.vp__tit`) and "← Ver fachada"
(`#vpVolver`) stay as they are.
`mostrar(t, n)` only changes pins/availability (same floor image for every typical floor 3–20) — no reload of images.

### 2. Tower switch
In `js/app.js` the single `vista` object must work for both towers: Torre 1 → `VistaMaqueta`, Torre 2 → the existing
`VistaPiso` (untouched look). Do it with a small wrapper (e.g. `js/vista.js`) that shows/hides `.vm` and `.vp__mesa`
and delegates every call; keep `vista.esc` / `cargarEscalas()` working because the in-apartment plan view uses them.
The floor-change animation in `seleccionarPiso` currently targets `#vpiso .vp__mesa` — make it target whichever is
visible.

### 3. Apartment panel and rooms ↔ 360°
- In `seleccionarUnidad` (Torre 1): the stage now shows the apartment maquette, so drop the small official-render
  thumbnail from the panel and add, above "Áreas", a section "Recorre el apartamento": a numbered list (01, 02, …) of
  the room groups of that apartment (from `maqueta.json → aptos[NN].cuartos`), each a button. Hovering a row
  highlights its hotspot on the maquette and vice versa; clicking a row or a hotspot enters the 360° tour AT THAT ROOM.
- `entrar(id, { grupo })`: optional room; choose as first panorama the first one of the tour whose base room name
  (`cuarto` without the trailing "(…)" — see `configurarInterior`) equals `grupo`; default = current behaviour.
- Apartments whose type has no 360° tour (types D1 and D2: positions 10 and 11): hotspots and rows are shown but
  clicking shows the existing toast with "Este tipo aún no tiene recorrido 360°." (the panel keeps "Ver apartamento
  modelo").
- The "← Piso N" button of the panel and Escape return to the floor maquette (`vista.marcar(null)`), as today.

### 4. Inside the 360° (`#dVista`, buttons `[data-dv="plano"|"maqueta"]`)
For Torre 1 apartments: "Maqueta" shows `apto-NN.webp` with the room hotspots (the current room highlighted; clicking
one jumps to that room's first panorama — `estado.grupos` has `{ n, keys }`); "Plano" shows the blueprint crop of the
apartment with the same hotspots if `plano.json` is available and `planoOriginal !== false`, otherwise today's
official top-down render with `cuartos.json`. No CSS-3D tilt for these (they are already 3D renders). Torre 2 keeps
today's behaviour.

### 5. Small things
- `datos.js`: add `planoOriginal: true` with a one-line Spanish comment: the plan view comes from the architectural
  PDF marked CONFIDENCIAL; set to `false` to hide it.
- `index.html`: adjust the `#vpiso` markup as needed; keep ids used by `app.js`.
- `css/app.css`: add the styles (prefix `.vm`); respect the existing palette variables (`--oro`, `--arena`, `--crema`,
  `--tinta`, `--verde`, `--rosa`), the glass panels (`.vidrio`) and `prefers-reduced-motion`.
- A soft warm glow under the maquette (CSS radial gradient behind the canvas) so it does not float on flat black.
- Keep deep links working: `#T1-12`, `#T1-1205`, `#T1-1205/dentro`, and the penthouse buttons (`#bPent`, `#dPent`).

## Constraints
- Do not add dependencies or a build step. Do not modify `js/hero.js` or `js/visor360.js` unless strictly necessary.
  Do not delete files. Do not touch anything in SCRATCH except your own temp folder `SCRATCH/tmp_web/` (screenshots).
- Do not regenerate or overwrite the images/JSON in `assets/maqueta/t1/` (others own them).
- Match the code style of `js/app.js` (compact ES modules, Spanish names and comments).
- Never open the PDF in the project root and never copy it.

## Testing (mandatory — look at your screenshots)
- Server: `python3 -m http.server 8931` from PROJECT (check first with `curl -sI http://localhost:8931/` whether it is
  already running; start it in the background if not; leave it running when you finish).
- Screenshot helper (real-time headless Chrome with software WebGL):
  `node SCRATCH/scripts/cdp.mjs "<url>" <out.png> <width> <height> <wait_ms> ["js to run after the wait"] [wait2_ms]`
  It prints the page's console output. ALWAYS add `?prueba` to the URL (stable timings for headless), e.g.
  `http://localhost:8931/?prueba#T1-12`. State is reachable from JS through `window.__cs`
  (`estado`, `seleccionarPiso(t,n)`, `seleccionarUnidad(id)`, `entrar(id)`, `salir()`, `volverPortada()`, `vista`).
  Software WebGL is slow: wait 9–12 s after load before the first screenshot.
- Check at 1440×900 and at 390×844 (phone, portrait), with no console errors:
  1. `#T1-12`: floor maquette fits its area, pins on every apartment, legend visible.
  2. hover an apartment (dispatch a `pointermove` on the canvas, or call `__cs.vista.resaltar('T1-1205', true)`):
     it stays lit, the others go dark, outline visible, pin highlighted.
  3. `#T1-1202`: apartment maquette with hotspots; panel shows the numbered rooms list.
  4. click a room → 360° opens at that room; "Maqueta"/"Plano" buttons inside the 360° show the new views.
  5. "Ver plano" mode at floor level and at apartment level (once `plano.*` exist).
  6. `#T2-12` (Torre 2) still works exactly as before; `#T1-1` / amenity floors still stay on the façade.
  7. a sold apartment looks grey on the floor; Escape / "← Piso" / "← Ver fachada" all work; resize re-fits.
- Report back: files changed/added (one line each), what you verified with screenshots (paths), anything that does
  not work yet or that you had to decide, and anything in the data contract that gave you trouble.

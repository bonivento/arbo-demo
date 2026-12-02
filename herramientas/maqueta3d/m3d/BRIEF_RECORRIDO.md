# Brief — make the 360° apartment tour navigable with the mouse / finger (no keyboard), Matterport-style

## Context
PROJECT = `/Users/harold/Documents/Claude/Projects/COSTA SERRANA` — premium static real-estate site (no build step,
ES modules, GSAP global, three.js vendored and loaded only for the tour; UI text and identifiers in SPANISH).
Inside an apartment the visitor is in a 360° tour made of official cube panoramas (`js/visor360.js`, class
`Visor360`, ~320 lines; data in `assets/360/manifest.json`: per tour `panos[]` with `key`, `cuarto`, links to
neighbouring panoramas, `orden`). `js/app.js` section "DENTRO DEL APARTAMENTO (360°)" wires it (`entrar`,
`configurarInterior`, room chips `#dCuartos`, `marcarCuarto`, `salir`, the "Plano / Maqueta" overlay `#dVista`).
The client's complaint: today he ends up moving through the apartment with the PC's ARROW KEYS; the walking points
are small flat dots and it is not obvious how to move. He wants to walk through it naturally with the mouse (and
finger on a phone), like the tours in the Instagram reels he showed us. Arrow keys may keep working but must never
be needed.

SCRATCH = `/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad`

## What to build
1. **Floor markers in perspective.** Each link to a neighbouring panorama becomes a ring lying ON THE FLOOR (drawn in
   the 3D scene or projected so it is correctly foreshortened and scales with distance), placed in the direction of
   that neighbour, with a soft pulse; on hover it grows, brightens (warm gold `#F2D3A0`) and shows the destination
   room's name; cursor = pointer. Minimum touch target 44 px. Markers hide while a transition is running.
2. **Click / tap to walk.** A click or tap that is not a drag and not on UI walks to the linked panorama whose
   direction is closest to the click (accept within ~40°; otherwise nothing happens). A reticle ring follows the
   cursor over the floor (below the horizon) on desktop and "locks" visually when a click there would walk
   somewhere. Double-click / double-tap walks toward the centre of the view.
3. **Walking transition.** Moving must feel like advancing, not like a slide change: ease the FOV in (push forward),
   crossfade to the next panorama, arrive looking in the travel direction (the code already has a transition using
   the neighbour's backward yaw — keep what works, polish duration ~0.9–1.1 s, never leave the screen black or
   frozen; if the next panorama is not loaded yet show a subtle progress ring on the destination marker).
4. **On-screen navigation bar** (bottom centre, glass style like the rest of the site, thumb-friendly on phones):
   `‹ anterior` · current room name + position "3 / 9" · `siguiente ›`, following the tour's room order; plus a
   **"Recorrido guiado"** play/pause button: when playing it slowly pans the current panorama (≈7 s, turning toward
   the next link) and then walks to the next one, looping through the whole apartment; any drag, click or wheel
   pauses it. Reuse/merge with the existing room chips `#dCuartos` instead of duplicating them (keep one clear way
   to jump to a room).
5. **Wheel.** Keep wheel = zoom, and add: when the user keeps scrolling forward at maximum zoom, walk to the
   neighbour in the centre of the view (with a short cooldown so it does not chain-jump).
6. **Mini-map.** A small card (bottom-left on desktop, collapsible on phones) showing where you are: for Torre 1
   apartments the apartment maquette image `assets/maqueta/t1/apto-NN-m.webp` with one dot per room from
   `assets/maqueta/t1/maqueta.json → aptos[NN].cuartos` (`alto` normalized coordinates; `grupo` = room name equal to
   the tour's room names without the trailing "(…)"); the current room's dot is highlighted and pulsing; clicking a
   dot walks/jumps to that room's first panorama; a small "expand" button opens the existing full "Maqueta" overlay.
   For Torre 2 apartments (no maquette) use what the "Plano" overlay uses today (official top-down render +
   `assets/planos/render/cuartos.json`). The existing thumbnail `#dPlano` can become this mini-map.
7. **Hints.** First time inside (per session) show a short animated hint: "Arrastra para mirar · toca el piso para
   caminar" with a small gesture animation, auto-dismiss on first interaction; update the existing `.d__hint`.
8. Keep everything that works: `Visor360` public surface used by `app.js` (`abrir`, `ir`, `mirar`, `onCambio`,
   `actual`, `tour`, `fov`, `yaw`, `pitch`, `autogiro`, `activo`, `redimensionar`, `cuadro`, `liberar`, `r`), the
   texture LRU and mobile face size, pinch zoom, inertia, the "Mirar el mar" and "Subir al penthouse" buttons, the
   aerial 360 (single panorama, no links: no markers, no nav bar arrows), Escape to leave, deep link
   `#T1-1205/dentro`, and `prefers-reduced-motion` (no auto-pan, instant transitions).

## Constraints
- Files you may change: `js/visor360.js`; a new `js/recorrido.js` if you want the UI logic separate; in `js/app.js`
  ONLY the sections "DENTRO DEL APARTAMENTO (360°)" and "PLANO / MAQUETA DEL APARTAMENTO"; in `index.html` ONLY the
  inside of `<div id="dentro">`; in `css/app.css` add your rules at the END of the file under a comment
  `/* ===== RECORRIDO 360 · navegación ===== */` (adjust existing `.d__*` rules only when necessary).
  Use small targeted edits; never rewrite whole files. Do not touch `js/maqueta.js`, `js/vista.js`, `js/piso.js`,
  `js/hero.js`, `datos.js`, `assets/`. Do not delete files. No new dependencies.
- Match the code style (compact ES modules, Spanish names/comments) and the visual language (dark glass panels
  `.vidrio`, serif titles, gold accents `--oro`).

## Testing (mandatory — look at your screenshots)
- Local server (no cache) is running on port 8931 (`curl -sI http://localhost:8931/`; if it is down start it with
  `python3 herramientas/servidor-local.py 8931` from PROJECT in the background).
- Screenshot helper (headless Chrome, software WebGL, prints the page console):
  `node SCRATCH/scripts/cdp.mjs "<url>" <out.png> <width> <height> <wait_ms> ["js after wait"] [wait2_ms]`
  Always add `?prueba` (stable timings), e.g. `http://localhost:8931/?prueba#T1-1205/dentro`; state is reachable via
  `window.__cs` (`estado`, `visor`, `entrar(id)`, `salir()`); `?mirar=yaw,pitch` sets the initial view direction.
  Software WebGL is slow: wait ~16 s for a tour to open. Put screenshots in `SCRATCH/tmp_recorrido/`.
- Verify at 1440×900 and 390×844, no console errors: markers lie on the floor and point to real neighbours (compare
  two panoramas of tour `t1-c-58`); a synthetic click in a marker's direction changes panorama and keeps heading;
  the nav bar shows the right room and count and its arrows work; guided tour advances by itself through at least
  3 panoramas and pauses on interaction; mini-map highlights the current room and its dots navigate; the aerial 360
  (`__cs` → amenity floor → "Ver la vista real del lote") still opens without markers; leaving with "← Volver"
  returns to the apartment maquette; Torre 2 tour (`#T2-1204/dentro`) works with its mini-map fallback.
- Report back (short): what you built per item, files changed, screenshots (paths) and what each proves, anything
  not working or decided differently, and any data problem in the manifest (e.g. panoramas without links).

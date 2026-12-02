# Brief — bring the hero façade to life (a living shot, not a still photo)

## Context
PROJECT = `/Users/harold/Documents/Claude/Projects/COSTA SERRANA` — premium static real-estate site (no build step,
ES modules, GSAP global; UI text and identifiers in SPANISH).
SCRATCH = `/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad`
The landing view is an official dusk render of two residential towers (`assets/render/oficial/torres-noche-2560.webp`,
`-1280`) drawn by a WebGL2 fragment shader in `js/hero.js` (class `Portada`, ~210 lines). A mask image
(`pisos-2560.png` / `pisos-1280.png`: RED = floor number, GREEN = tower 1/2, 0 outside the towers) lets the shader
light up the floor under the cursor, the selected floor and an "elevator light", and lets JS pick floors
(`elegir`, `caja`, `centro`, `aPantalla`, `encuadre`). `js/app.js` drives it (`iniciar`, `cuadro`, hover section).
The client's complaint: it looks like a static photo. He wants it to feel REAL and alive, like the video shots of
the Instagram reels he showed us (drone-like footage of a tower at dusk). The image: plain gradient dusk sky (no
clouds), two lit towers, palm trees and hedges in the lower third, an avenue with a few motion-blurred cars at the
very bottom, an illuminated vertical sign "COSTA SERRANA" on the left tower. Look at
`assets/render/oficial/torres-noche-1280.webp` once.

## Goal
Turn the still into a believable living shot ("cinemagraph"): everything that would move in real footage moves a
little; the architecture stays pixel-exact so floor hover/picking keep working. Subtle and photoreal — if an effect
reads as an "effect" it is too strong. Art direction: calm Caribbean dusk, warm lights, light breeze.

## What to build
1. **Layer masks** — a small script `herramientas/portada_capas.py` (Python: `SCRATCH/venv/bin/python -I`, has Pillow
   and numpy) that derives from the photo + the floor mask a second mask `assets/render/oficial/capas-2560.png` and
   `capas-1280.png`: RED = sky (soft 0…255 alpha, clean edge against towers, palms and the far tree line),
   GREEN = vegetation that can sway (palm crowns and hedges, stronger at leaf tips, 0 on trunks' base),
   BLUE = the avenue band where cars travel. Verify by looking at one debug overlay.
2. **Shader life** in `js/hero.js` (each one independently switchable, see flags below):
   - `nubes`: two very slow layers of thin high clouds (fbm noise, ≤ 4 octaves) drifting across the SKY only, lit
     warm near the horizon and cool higher up, low contrast, never covering the towers.
   - `estrellas`: sparse stars in the upper sky that twinkle slowly and fade toward the horizon glow.
   - `ventanas`: the apartments feel inhabited — inside the towers, lit window areas (warm bright pixels) breathe
     slightly and a few of them switch off/on over time (hash per window-sized cell; slow, staggered; at most
     ~8 % changing at once); must not fight the hover/selection highlight.
   - `palmas`: palm crowns and hedges sway (small UV displacement driven by low-frequency noise × GREEN mask,
     amplitude growing toward leaf tips, a couple of pixels at 1440p); no tearing at mask edges.
   - `trafico`: cars pass along the avenue — soft head/tail-light streaks travelling in both directions inside the
     BLUE band with a faint glow on the asphalt; irregular spacing; they must look like long-exposure traffic.
   - `letrero`: the vertical sign breathes very slightly (±6 %).
   - `atmosfera`: a touch of bloom on bright lights, very light haze drifting low, fine animated film grain.
   - `camara`: the shot is never perfectly still — an idle drift (zoom ±0.8 %, pan ±0.3 %, ~20 s period, eased) and
     a gentle parallax following the cursor (≤ 0.6 %), implemented INSIDE `encuadre()` (or wherever both drawing and
     picking read the framing) so `elegir`/`aPantalla`/`caja` stay exact. No cursor parallax on touch devices.
     Disable drift/parallax while the camera is flying or zoomed (state `zoom` far from 1, or when app says so).
3. **Optional ambient video** — if `window.COSTA_SERRANA.portada.video` is set (e.g.
   `{ src: 'assets/video/portada.mp4' }`), load it muted/looping/inline as a texture and use it for everything OUTSIDE
   the towers (towers always come from the still, blended over a 2–3 px soft edge using the GREEN>0 tower mask), so
   an AI-generated locked-camera clip of the same shot (moving palms, traffic, sky) can replace the procedural sky/
   palms/traffic while floors stay exact. When a video is active, switch off `nubes`, `estrellas`, `palmas`,
   `trafico` automatically. If the file is missing or fails, fall back silently to the procedural version. There is
   no real clip yet: test the code path with a short synthetic clip if `ffmpeg` is installed (e.g. made from the
   still with a subtle brightness wobble) in `SCRATCH/tmp_portada/` — do not add test videos to PROJECT.
4. **Flags** in `datos.js` inside `portada`: `viva: true` (master) and
   `vida: { nubes, estrellas, ventanas, palmas, trafico, letrero, atmosfera, camara }` all `true`, plus a commented
   `// video: { src: 'assets/video/portada.mp4' }` line, each with a short Spanish comment. With `viva: false` the
   hero must look exactly as today.
5. **Performance and respect**: must hold 60 fps on integrated laptop GPUs at 1440p (keep per-pixel work small:
   no loops beyond ~8 taps besides what exists; cheaper path — fewer octaves, no `palmas`, no bloom — on small or
   coarse-pointer devices and when `devicePixelRatio` is high); `prefers-reduced-motion` → everything static;
   nothing runs while the hero is paused/hidden (the app already stops calling `dibujar`).
   Keep every existing uniform and effect (hover, selection, elevator light, radial motion blur, flash, intro).

## Constraints
- You may change: `js/hero.js`; `datos.js` (only the `portada` block); in `js/app.js` only tiny hooks inside the
  sections "ARRANQUE", "BUCLE" and "HOVER SOBRE LA PORTADA" (e.g. passing the pointer position or a "camera busy"
  flag); add files only in `assets/render/oficial/` (the two masks) and `herramientas/` (the script). Another
  developer is editing other sections of `js/app.js`, `css/app.css` and `index.html` right now: small targeted edits
  only, never rewrite whole files, re-read the lines right before editing. Do not touch `js/maqueta.js`,
  `js/vista.js`, `js/visor360.js`, `js/recorrido.js`, `css/`, `index.html`. Do not delete files. No dependencies.
- Code style of `js/hero.js` (compact, Spanish names and comments).

## Testing (mandatory — look at your screenshots)
- Local no-cache server on port 8931 (`curl -sI http://localhost:8931/`; if down:
  `python3 herramientas/servidor-local.py 8931` from PROJECT in the background).
- `node SCRATCH/scripts/cdp.mjs "<url>" <out.png> <w> <h> <wait_ms> ["js after wait"] [wait2_ms]` (headless Chrome,
  software WebGL — slow, so judge looks, not frame rate; prints the console). Always add `?prueba`. Test params that
  already exist: `?prueba&hover=1-12` lights floor 12 of tower 1 after ~3 s. `window.__cs.portada` is the instance.
  Screenshots in `SCRATCH/tmp_portada/`.
- Verify: (a) two screenshots a few seconds apart differ where they should (sky, palms, avenue, some windows) and
  NOT on the towers' geometry; (b) with `hover=1-12` the lit floor sits exactly on floor 12 with life on and with
  `camara` drifting (compare against `viva:false`); (c) `viva:false` equals today's look; (d) 390×844 looks right;
  (e) clicking a floor still opens the floor view (`#T1-12`) and coming back works; (f) crop and LOOK at the sky, the
  palms and the avenue at 100 % — reject anything cartoonish, banded or noisy and tune it.
- Report back (short): what each effect does and its strength, files changed, screenshots (paths), the estimated
  shader cost you added, what you tuned down or left out and why, and how the optional video path was tested.

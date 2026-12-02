# Brief — turntable ("giro") renders of the maquette, so the web can let the user ROTATE it

## Context
SCRATCH = `/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad`
PROJECT = `/Users/harold/Documents/Claude/Projects/COSTA SERRANA`
A Blender (5.1, Cycles, Metal GPU) pipeline already renders the furnished 3D maquette of a real building floor and of
each of its 11 apartments as still images for a sales website:
- `scripts/maqueta.py` (≈330 lines, read it fully) builds the scene from `m3d/escena.json` + `m3d/muebles/NN.json`
  with `scripts/maqueta_lib.py`, sets a perspective camera with `encuadrar(pts, az, el, fov, res)` and renders passes
  (`on` = lights on, `off` = night, `ids` = apartment mask). Cameras per view: `m3d/camaras.json`.
- `scripts/render_final.sh` runs the stills; `scripts/exportar_web.py` converts them to WebP/PNG + `maqueta.json`
  (normalized coordinates) into `PROJECT/assets/maqueta/t1/`. Look at `PROJECT/assets/maqueta/t1/piso-on.webp` and
  `apto-05.webp` once: that is the look that must be preserved exactly.
The client now wants to rotate the models with the mouse. We will do it the robust way: pre-rendered turntables
(N frames around the vertical axis) that the web swaps while dragging. Your job is the rendering side.

## What to build
1. In `scripts/maqueta.py`, a turntable option that keeps everything else working as today:
   `giro=N` (number of frames, e.g. 32). For the floor (`modo=piso`) and for apartments (`modo=unidades`).
   - Frame k has azimuth `az0 + k·360/N`, where `az0` is that view's azimuth in `camaras.json` (so frame 0 is exactly
     today's still angle). Same elevation and fov as the still.
   - The camera must ORBIT: one fixed target point and one fixed distance and lens for all N frames of a view, and one
     fixed output size, chosen so the whole model (slab to tallest object ≈ 2.2 m) fits in EVERY frame with a small
     margin. Nothing may jump or rescale between frames. (Today's `encuadrar` re-frames tightly per view; generalize
     it: evaluate the N orientations and take the worst case.) Scene is built ONCE per view; only the camera, the sun
     (it already follows the camera azimuth through `ambiente(pase, az)`) and the frame index change.
   - Floor frames: passes `on`, `off` and `ids` for every frame. Apartment frames: `on` only.
   - Outputs under the given `salida`: `piso_on_KK.png`, `piso_off_KK.png`, `piso_ids_KK.png`, `apto_NN_KK.png`
     (KK = 2-digit frame), plus `meta_giro_piso.json` / `meta_giro_unidades[_NN…].json` with, per view: `W`, `H`,
     `n`, `az0`, `el`, `fov`, and per frame: `az`, the model's bounding box in pixels (`caja`, from projecting the
     slab outline at z = −0.36 and z = 2.2), and for the floor per apartment `etiqueta`, `centro`, `caja`; for
     apartments per room `p` and `alto` (same meaning as in the existing `datos_unidad`).
   - It must be resumable: skip frames whose output file already exists (the full job takes ~1.5 h and may be
     interrupted), and it must accept `solo=05,06` for apartments as today.
2. `scripts/exportar_giro.py SRC DST`: converts to `DST/giro/`: `piso-on-KK.webp`, `piso-off-KK.webp`,
   `piso-ids-KK.png` (clean mask exactly like `exportar_web.py` does: red = apartment × 20, nearest, no antialias),
   `apto-NN-KK.webp`, each also at half size with suffix `-m` (`piso-on-KK-m.webp`, `piso-ids-KK-m.png`,
   `apto-NN-KK-m.webp`), and ONE `giro.json`:
   ```
   { "n": 32,
     "piso":  { "W","H","az0", "cuadros": [ { "az", "caja":[x0,y0,x1,y1],
                 "unidades": { "01": { "etiqueta":[x,y], "centro":[x,y], "caja":[x0,y0,x1,y1] }, … } }, … ] },
     "aptos": { "01": { "W","H","az0", "cuadros": [ { "az", "caja":[…], "cuartos": [ { "grupo", "p":[x,y], "alto":[x,y] }, … ] }, … ] }, … } }
   ```
   All coordinates normalized 0…1 (origin top-left). WebP quality ~84 for frames (they are many: keep each floor
   frame ≲ 260 KB at full size and each apartment frame ≲ 120 KB); must tolerate missing frames (export what exists
   and say what is missing) and be re-runnable.
3. `scripts/render_giro.sh`: the full job, resumable, logging progress lines with elapsed time, using the same
   lock directory convention as `render_final.sh` (`.bloqueo_render`). Defaults: `N=32`; floor `res=1920`,
   80 samples; apartments `res=1280`, 64 samples; output `m3d/giro`; at the end runs `exportar_giro.py` into
   `PROJECT/assets/maqueta/t1`. Variables to override: `N`, `RESP`, `RESU`, `MP`, `MU`, `SOLO`, `PARTES=piso,unidades`.

## Test before you report (do NOT run the full job — I will launch it)
- Quick set: `N=8`, floor `res=900` 16 samples, apartments 02 and 05 only at `res=700` 16 samples, output
  `m3d/giro_prueba`, exported into `SCRATCH/tmp_giro/web/` (NOT into PROJECT). Build a contact sheet of the 8 floor
  frames and one of an apartment's 8 frames and LOOK at them: the model must stay centered and the same size, never
  clipped, lighting consistent, frame 0 = today's still angle. Check an `ids` frame decodes to apartments 1–11.
- Verify the projected `etiqueta` / `cuartos` points by drawing them on two frames (debug images in
  `SCRATCH/tmp_giro/`) and looking: they must sit on the right apartments / rooms.
- Measure seconds per frame at the FULL settings by rendering exactly one floor frame (on+off+ids) and one apartment
  frame at full quality, and report the estimated total time for the full job.
- Finally also write the quick set into `PROJECT/assets/maqueta/t1/giro/` (export of the N=8 test) so the web
  developer has real files to code against until the full job replaces them — `giro.json` then says `"n": 8`.

## Constraints
- Work only in SCRATCH (`scripts/`, `m3d/giro*`, `tmp_giro/`) and in `PROJECT/assets/maqueta/t1/giro/`. Do not touch
  `scripts/estable/`, `m3d/muebles/`, `m3d/escena.json`, `m3d/plan.json`, or any other PROJECT file. Do not delete
  files. Keep `modo=piso|unidades` without `giro` producing exactly what they produce today (run one tiny still of
  apartment 02 before/after your change to confirm).
- Blender: `/Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/maqueta.py -- key=value …`. Python for
  scripts: `venv/bin/python -I`. Take the render lock (`mkdir .bloqueo_render` … `rmdir`) around your Blender runs.
- Be economical with images: only the contact sheets and two debug images.

## Report back (short)
What you changed, the exact command for the full job, seconds per frame and total estimate, sizes of the exported
test files, and anything that looks wrong at any angle (e.g. a wall that hides an apartment's interior from behind).

# Furnishing brief — Costa Serrana, Torre 1, typical floor (shared by all furnishing agents)

You are furnishing apartments of a REAL building floor plan so they can be built as a premium furnished 3D scale
model ("maqueta") in Blender (the reference level is a high-end real-estate sales site: warm, rich, fully furnished,
nothing empty, nothing absurd). Your output is one JSON file per apartment with furniture placements in plan
coordinates. Work autonomously; do not ask questions. Accuracy against the real plan matters: this is a sales tool.

## Paths
- SCRATCH = /private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad
- PROJECT = /Users/harold/Documents/Claude/Projects/COSTA SERRANA   (READ-ONLY for you: never modify anything there)
- Python: `venv/bin/python -I` (Pillow, numpy, shapely, pymupdf). Always `cd` to SCRATCH first; all paths below are relative to it.
- Write ONLY: your output JSON(s) in `m3d/muebles/` and temporary files in your own `tmp_uNN/` folder.
  Do not edit anything in `scripts/` or other files of `m3d/` (other agents use them at the same time).
- Do not delete files. Do not use the network.

## Coordinates
Meters on the plan; x to the right, y DOWN the page. The floor spans about x −0.5…38.7, y 1…21.6. A corridor runs
horizontally at y 10.5…12.1. Units ABOVE it (301–305) have their entrance on their bottom wall and balconies at the
top; units BELOW it (306–311) are the opposite.

## Tools (each prints its output path; look at images with the Read tool)
1. True plan with a meter grid (any zone, any zoom):
   `venv/bin/python -I scripts/cad_real.py OUT.png x0 y0 x1 y1 ppm`   (ppm = pixels per meter; whole unit at 90–130,
   a bathroom or kitchen at 200–240 to read exact positions).
2. Vector layers in colors on a dark background (walls = white outlines, structural columns = orange hatch, door
   leaves = yellow with swing arcs, glazing / sliding doors = cyan, fixtures such as toilets, sinks, cooktops = green,
   balcony parapets = red):  `venv/bin/python -I scripts/cad_zoom.py OUT.png x0 y0 x1 y1 ppm t`  (the final `t` adds labels).
3. CHECKER — mandatory, iterate until it prints `sin avisos ✔`:
   `venv/bin/python -I scripts/muebles_ver.py m3d/muebles/NN.json tmp_uNN/check.png 120`
   Draws every piece (number + type; the red line with a dot is the FRONT) over the real plan, and reports pieces that
   enter walls, leave the unit, overlap each other, or room points that fall on furniture. LOOK at the image every
   time: the checker cannot see door swings, sliding doors or whether the layout makes sense — you must.
4. 3D TEST VIEW — mandatory before you finish (about 10–20 s; renders are queued automatically, one at a time):
   `scripts/prueba_apto.sh NN [az] [el] [hc]`   → `tmp_uNN/3d_NN_az<az>_el<el>.jpg`
   A quick render of the real 3D model of your unit with your furniture (walls cut low so you can see inside).
   `az=0` keeps the plan orientation (up = up); `az=180` looks from the opposite side; `el` = elevation (default 66,
   90 = straight down); `hc` = wall cut height (default 1.3). It is a geometry check, not the final image: use it to
   catch what the 2D checker cannot — a bed with the headboard on the wrong side, a sofa facing a wall, a TV unit
   facing away, a toilet turned backwards, a kitchen with its doors against the wall, pieces floating in mid-room,
   furniture poking through glass. Look once at `az=0` and once at `az=180`.
5. Data: `m3d/plan.json` → `unidades["NN"]` has `bbox` [x0,y0,x1,y1], `region` (outline incl. balcony), `interior`,
   `balcon`; `textos` has every plan label with x,y. `m3d/catalogo.json` is the furniture catalog — READ IT FIRST
   (types, default sizes, which sizes you may change, what "front" means for each type, options).
6. Output format example: `m3d/muebles/ejemplo-02.json` (a rough draft of a studio; do not trust its positions).
7. An earlier attempt left plan crops and reference images in the `tmp_u01`, `tmp_u02`, `tmp_u05`, `tmp_u07`,
   `tmp_u10` folders (names tell the zone). You may reuse them instead of re-rendering, but they are not required.

## Be economical with images
Each image you open costs a lot. Budget: the official top-down render of the type (1–2 images), the plan of your
unit (1 overall + 2–4 zooms), at most 3–4 of the 360° previews, then the checker and 3D test images of your
iterations. Do not open every panorama; do not re-open an image you already looked at.

## Output JSON
```
{ "unidad": "3NN", "tipo": "<type>", "tour": "<tour id or null>",
  "muebles": [ { "tipo": "<catalog type>", "x": <m>, "y": <m>,
                 "mira": "abajo|izquierda|arriba|derecha"   (or "rot": degrees — 0 = abajo, 90 = izquierda, 180 = arriba,
                                                            270 = derecha; intermediate values for diagonal pieces),
                 optional "w"/"d" where the catalog allows, plus the type's options }, ... ],
  "cuartos": [ { "grupo": "<exact group name>", "x": <m>, "y": <m> }, ... ],
  "notas": "anything the 3D builder should know" }
```
`x`,`y` is always the CENTER of the piece's footprint. `mira` = where the FRONT points on the plan image.

## Rules
1. FIXED FIXTURES come from the CAD plan and sit exactly on their symbols: every toilet (`inodoro`), washbasin
   (`lavamanos`), shower (`ducha`: its tray area; list in `vidrio` the sides that are open to the bathroom, i.e. not
   against a wall), kitchen counter (`cocina`, with `estufa` and `lavaplatos` coordinates read from the plan symbols;
   `barra` if the plan draws an island/peninsula), fridge ("ESPACIO NEVERA" → `nevera`), washer ("ROPAS" /
   "ESPACIO L.V.DORA" → `lavadora`, `torre: true`), closets (niches drawn in bedrooms / "ROPAS" wardrobes →
   `closet`), "ESPACIO DE T.V." → `mueble_tv`, and the hot tub where the plan says "ESPACIO DE HIDROMASAJE"
   (`jacuzzi`).
2. LOOSE FURNITURE follows the official render of the type (beds with nightstands, sofa, coffee table, TV unit,
   dining set / bar stools, balcony furniture), adapted to the exact CAD geometry — the CAD plan is the truth for
   walls, doors, bathrooms and kitchens; the official render may be mirrored or rotated relative to your unit.
3. RICHNESS of a high-end model: a rug (`alfombra`) under every bed and every seating group, plants (`planta`,
   vary `especie` and `alto`) in interior corners and on balconies, a floor lamp (`lampara_pie`) by the sofa,
   pendant lamps (`lampara_colgante`) over the dining table / bar / island, a `consola` or `estante` on a free wall,
   outdoor seating on every balcony (`sofa_exterior`, `sillon_exterior`, `mesa_exterior`, `comedor_exterior`,
   `asoleadora` where it fits). No room and no balcony should look empty — but never cram.
4. NEVER BLOCK: door swings (dashed arcs), the entrance, sliding doors ("PUERTA CORREDIZA", cyan) — keep a clear
   path ≥ 0.7 m to them; keep ≥ 0.6 m circulation between pieces; beds need ≥ 0.45 m on at least one long side.
   Pieces that belong against a wall (headboards, sofas, TV units, kitchens, closets, toilets, vanities, consoles,
   shelves) must TOUCH the wall without entering it (the checker tolerates ~2 cm).
5. ORIENTATION: check the red front line of EVERY piece in the checker image and again in the 3D test view (bed
   foot points into the room and the headboard is on a wall, toilet bowl points into the bathroom, sofa faces the
   TV, kitchen doors face the room, TV screen faces the sofa/bed, closet doors face the room).
6. `cuartos`: one point for EACH group listed in your assignment, with EXACTLY those names (they link the model to
   the 360° tour rooms and place the hotspots). Put each point on FREE FLOOR inside the matching room (not on
   furniture, not on walls), at least 0.5 m apart from each other.
7. FINISH only when: the checker prints `sin avisos ✔`, you have looked at the final checker image, and you have
   looked at the 3D test view from `az=0` and `az=180` and fixed what looked wrong.

## Report back (short)
Per unit: pieces per room (one line each room), which room/bathroom is which when it was a judgement call, any
checker warning you could not remove and why, and anything in the plan that surprised you (fixtures you could not
identify, conflicts between the official render and the CAD plan).

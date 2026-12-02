# Plano arquitectónico original (PDF vectorial) -> imagen "blueprint" oscura para la web + JSON de unidades.
# Re-ejecutable sin argumentos. Escribe en PROJECT/assets/maqueta/t1/: plano.webp, plano-m.webp, plano.json
# El PDF solo se abre en memoria (nunca se guarda). Cada capa CAD (OCG) se renderiza por separado en negro
# (recoloreando el content stream en memoria) => alpha exacto por capa, luego se compone con la paleta nocturna.
import json, os, re, sys
import numpy as np, pymupdf
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon

PROJECT = "/Users/harold/Documents/Claude/Projects/COSTA SERRANA"
SCRATCH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.path.join(PROJECT, "2025.11.11.CS.Vers.0.Rev.6-Plantas Arquit. - copia-1103.pdf")
OUT = os.path.join(PROJECT, "assets", "maqueta", "t1")
TMP = os.path.join(SCRATCH, "tmp_plano")
PT = 28.3465
OX, OY = 740.0, 540.0
FLOOR = (-0.54, 0.99, 38.74, 21.58)   # bbox de la planta en metros
MARGIN = 0.9
W_TARGET = 3200
X0, Y0, X1, Y1 = FLOOR[0] - MARGIN, FLOOR[1] - MARGIN, FLOOR[2] + MARGIN, FLOOR[3] + MARGIN
PPM = W_TARGET / (X1 - X0)            # px por metro
W = W_TARGET
H = int(round((Y1 - Y0) * PPM))

BG = (11, 18, 22)                     # #0B1216
FILL_INT = (17, 28, 33)               # interior de apartamento, un pelo más claro
FILL_BAL = (14, 23, 27)               # balcón, apenas perceptible

# grupo: (capas, color RGB, opacidad, gamma alpha) — orden = orden de composición
GROUPS = [
    ("piso",    ["A-PISO", ".", "0", "A-PLANO 03", "FDV-MUEBLES"], (95, 128, 138), 0.42, 1.0),
    ("cotas",   ["A-COTA-INTE - 100"],                              (110, 146, 158), 0.50, 1.0),
    ("ductos",  ["A-DUCTOS"],                                       (110, 146, 158), 0.55, 1.0),
    ("muebles", ["A-MUEB"],                                         (128, 165, 177), 0.70, 0.85),
    ("ventana", ["A-VENT-PARC"],                                    (150, 200, 216), 0.85, 0.8),
    ("puertas", ["A-PUER"],                                         (226, 200, 160), 0.62, 0.85),
    ("escalera",["A-PISO-ESCA"],                                    (196, 214, 221), 0.80, 0.8),
    ("anot",    ["A-ANOT-TEX1 - 500", "A-ANOT-TEXT - 500"],         (150, 190, 204), 0.70, 0.9),
    ("muros",   ["A-MURO", "A-MURO-PATR"],                          (234, 242, 245), 1.00, 0.6),
    ("pilas",   ["A-PILA"],                                         (234, 242, 245), 1.00, 0.7),
    ("textos",  ["A-ANOT-TEX1 - 100", "A-ANOT-TEXT - 100"],         (206, 226, 233), 0.92, 0.85),
]
TEXT_GROUPS = {"anot", "textos"}
THICK = {"muros", "escalera"}
PILA_FILL = (44, 60, 67)

# Textos propios del piso 3 que se eliminan (el sitio pone sus propias etiquetas)
RX_REMOVE = [r"APARTA-SUITE", r"^\s*3\d\d\s*-\s*\(TIPO", r"ÁREA\s+(CONST|PRIVA|TERRAZA)",
             r"^\s*\(3\d\d\)\s*$", r"\(3xx\)", r"N\.[EA]\.\s*\+", r"LLEGA DE", r"SUBE A", r"^\s*PISO (\d+|TIPO)\s*$"]
STAIR_ZONES = [(11.4, 6.0, 14.2, 10.7), (26.5, 15.5, 31.2, 19.2)]  # para números/burbujas de peldaños


def m2px(x, y):
    return ((x - X0) * PPM, (y - Y0) * PPM)


def sheet2m(px, py):
    return ((px - OX) / PT, (py - OY) / PT)


def recolor_black(doc, page):
    """Pone en negro (en memoria) todo color no blanco de los content streams de la página."""
    num = r"[-+]?(?:\d+\.?\d*|\.\d+)"
    def rgb(m):
        v = [float(t) for t in m.group(1).split()]
        return m.group(0) if all(c >= 0.999 for c in v) else f"0 0 0 {m.group(2)}"
    def gray(m):
        return m.group(0) if float(m.group(1)) >= 0.999 else f"0 {m.group(2)}"
    def cmyk(m):
        v = [float(t) for t in m.group(1).split()]
        return m.group(0) if all(c <= 0.001 for c in v) else f"0 0 0 1 {m.group(2)}"
    for xref in page.get_contents():
        s = doc.xref_stream(xref).decode("latin-1")
        s = re.sub(rf"(?<![\w.])({num}\s+{num}\s+{num})\s+(RG|rg)(?=\s)", rgb, s)
        s = re.sub(rf"(?<![\w.])({num}\s+{num}\s+{num}\s+{num})\s+(K|k)(?=\s)", cmyk, s)
        s = re.sub(rf"(?<![\w.])({num})\s+(G|g)(?=\s)", gray, s)
        doc.update_stream(xref, s.encode("latin-1"))


def render_layers(doc, page, names_on, clip, ui_by_name, thick=False):
    """alpha (0..1) de un grupo de capas. thick: render 2x + dilatación 3px + reducción 2x
    => los trazos 'hairline' de CAD quedan ~1.5 px nítidos en vez de 1 px."""
    on = {ui_by_name[n] for n in names_on if n in ui_by_name}
    for num in ui_by_name.values():
        doc.set_layer_ui_config(num, 0 if num in on else 2)
    f = 2 if thick else 1
    pm = page.get_pixmap(matrix=pymupdf.Matrix(f * PPM / PT, f * PPM / PT), clip=clip, alpha=False)
    a = np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.width, pm.n)[..., :3].min(2)
    if thick:
        im = Image.fromarray(a).filter(ImageFilter.MinFilter(3))       # tinta oscura => Min = dilatar trazo
        a = np.asarray(im.resize((im.width // 2, im.height // 2), Image.BOX))
    a = 1.0 - a.astype(np.float32) / 255.0
    out = np.zeros((H, W), np.float32)
    h, w = min(H, a.shape[0]), min(W, a.shape[1])
    out[:h, :w] = a[:h, :w]
    return out


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    doc = pymupdf.open(PDF)          # solo lectura: nunca se llama a save()
    page = doc[0]
    clip = pymupdf.Rect(OX + X0 * PT, OY + Y0 * PT, OX + X1 * PT, OY + Y1 * PT)
    ui_by_name = {c["text"]: c["number"] for c in doc.layer_ui_configs()}

    # --- cajas de texto a borrar (solo en las capas de texto) ---
    kill = []   # rects en px
    removed = []
    td = page.get_text("dict", clip=clip)
    for b in td["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                t = s["text"]
                x0, y0 = sheet2m(s["bbox"][0], s["bbox"][1])
                x1, y1 = sheet2m(s["bbox"][2], s["bbox"][3])
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                hit = any(re.search(rx, t) for rx in RX_REMOVE)
                if not hit and re.fullmatch(r"\s*\d{1,2}\s*", t):   # números de peldaño
                    hit = any(z[0] <= cx <= z[2] and z[1] <= cy <= z[3] for z in STAIR_ZONES)
                if hit:
                    removed.append(t.strip())
                    p0, p1 = m2px(x0, y0), m2px(x1, y1)
                    kill.append((p0[0] - 2, p0[1] - 1, p1[0] + 2, p1[1] + 1))
    # máscaras por dibujo (solo afectan a la capa indicada, nunca a muros):
    #  - burbujas (círculos) de numeración de peldaños (texto 1:100)
    #  - marcas de corte de sección que entran desde fuera de la planta (texto 1:500)
    #  - "ticks" sueltos de cota (rayitas diagonales sin línea de cota => ruido visual)
    kill_cota = []
    fx0, fy0, fx1, fy1 = FLOOR
    for d in page.get_drawings():
        lay = d.get("layer")
        r = d["rect"]
        x0, y0 = sheet2m(r.x0, r.y0); x1, y1 = sheet2m(r.x1, r.y1)
        wm, hm = x1 - x0, y1 - y0
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        kinds = {it[0] for it in d["items"]}
        p0, p1 = m2px(x0, y0), m2px(x1, y1)
        if lay == "A-ANOT-TEX1 - 100":
            if 0.18 < wm < 0.30 and abs(wm - hm) < 0.03 and any(z[0] <= cx <= z[2] and z[1] <= cy <= z[3] for z in STAIR_ZONES):
                kill.append((p0[0] - 2, p0[1] - 2, p1[0] + 2, p1[1] + 2))
        elif lay == "A-ANOT-TEXT - 500":
            if kinds == {"l"} and (x0 < fx0 or y0 < fy0 or x1 > fx1 or y1 > fy1):
                kill.append((p0[0] - 3, p0[1] - 3, p1[0] + 3, p1[1] + 3))
        elif lay == "A-COTA-INTE - 100":
            if kinds == {"l"} and max(wm, hm) <= 0.25:
                kill_cota.append((p0[0] - 2, p0[1] - 2, p1[0] + 2, p1[1] + 2))
    def to_mask(rects):
        im = Image.new("L", (W, H), 0)
        dr = ImageDraw.Draw(im)
        for k in rects:
            dr.rectangle(k, fill=255)
        return np.asarray(im, np.float32) / 255.0
    killmask = to_mask(kill)
    cotamask = to_mask(kill_cota)

    recolor_black(doc, page)

    # --- fondo + relleno sutil de apartamentos ---
    canvas = np.empty((H, W, 3), np.float32); canvas[:] = BG
    plan = load_json(os.path.join(SCRATCH, "m3d", "plan.json"))
    unidades = plan["unidades"]
    SS = 4  # supersampling para bordes suaves del relleno
    big_bal = Image.new("L", (W * SS // 2, H * SS // 2), 0)
    big_int = Image.new("L", (W * SS // 2, H * SS // 2), 0)
    bb, bi = ImageDraw.Draw(big_bal), ImageDraw.Draw(big_int)
    s2 = SS / 2
    def poly_px(pts):
        return [tuple(c * s2 for c in m2px(x, y)) for x, y in pts]
    for k, u in unidades.items():
        bb.polygon(poly_px(u["region"]["ext"]), fill=255)
        for hole in u["region"].get("huecos", []):
            bb.polygon(poly_px(hole), fill=0)
        for it in u.get("interior", []):
            bi.polygon(poly_px(it["ext"]), fill=255)
            for hole in it.get("huecos", []):
                bi.polygon(poly_px(hole), fill=0)
    m_reg = np.asarray(big_bal.resize((W, H), Image.LANCZOS), np.float32)[..., None] / 255.0
    m_int = np.asarray(big_int.resize((W, H), Image.LANCZOS), np.float32)[..., None] / 255.0
    m_int = np.minimum(m_int, m_reg)
    canvas = canvas * (1 - m_reg) + np.array(FILL_BAL, np.float32) * m_reg
    canvas = canvas * (1 - m_int) + np.array(FILL_INT, np.float32) * m_int

    # --- capas ---
    for name, layers, col, op, gam in GROUPS:
        a = render_layers(doc, page, layers, clip, ui_by_name, thick=(name in THICK))
        if name in TEXT_GROUPS:
            a = a * (1.0 - killmask)
        if name == "cotas":
            a = a * (1.0 - cotamask)
        if name == "pilas":
            # relleno sólido de columnas (en vez del achurado) + contorno nítido
            solid = Image.fromarray((a > 0.08).astype(np.uint8) * 255)
            solid = solid.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
            solid = np.asarray(solid.filter(ImageFilter.GaussianBlur(0.6)), np.float32)[..., None] / 255.0
            canvas = canvas * (1 - solid) + np.array(PILA_FILL, np.float32) * solid
            edge = np.asarray(Image.fromarray((solid[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES), np.float32) / 255.0
            a = np.clip(edge * 1.4, 0, 1)
        a = np.clip(a, 0, 1) ** gam * op
        canvas = canvas * (1 - a[..., None]) + np.array(col, np.float32) * a[..., None]
        if "--debug" in sys.argv:
            Image.fromarray((a * 255).astype(np.uint8)).save(os.path.join(TMP, f"g_{name}.png"))

    img = Image.fromarray(np.clip(canvas + 0.5, 0, 255).astype(np.uint8), "RGB")
    img.save(os.path.join(OUT, "plano.webp"), "WEBP", quality=90, method=6)
    img.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(OUT, "plano-m.webp"), "WEBP", quality=90, method=6)

    # --- JSON normalizado ---
    def nx(x): return round((x - X0) / (X1 - X0), 5)
    def ny(y): return round((y - Y0) / (Y1 - Y0), 5)
    res = {"W": W, "H": H, "unidades": {}}
    for k in sorted(unidades):
        u = unidades[k]
        ext = u["region"]["ext"]
        poly = Polygon(ext)
        tol, simp = 0.0, poly
        while len(simp.exterior.coords) - 1 > 60:
            tol += 0.02
            simp = poly.simplify(tol, preserve_topology=True)
        pts = list(simp.exterior.coords)[:-1]
        bx0, by0, bx1, by1 = poly.bounds
        cuartos = []
        mj = load_json(os.path.join(SCRATCH, "m3d", "muebles", f"{k}.json"))
        if isinstance(mj, dict) and isinstance(mj.get("cuartos"), list):
            for c in mj["cuartos"]:
                try:
                    cuartos.append({"grupo": str(c["grupo"]), "p": [nx(float(c["x"])), ny(float(c["y"]))]})
                except Exception:
                    pass
        res["unidades"][k] = {
            "tipo": u.get("tipo"),
            "poli": [[nx(x), ny(y)] for x, y in pts],
            "punto": [nx(u["punto"][0]), ny(u["punto"][1])],
            "caja": [nx(bx0), ny(by0), nx(bx1), ny(by1)],
            "cuartos": cuartos,
        }
    with open(os.path.join(OUT, "plano.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, separators=(",", ":"))
    doc.close()
    print(f"plano {W}x{H}  ppm={PPM:.2f}  textos quitados={len(removed)}  cajas={len(kill)}")
    if "--debug" in sys.argv:
        print(sorted(set(removed)))


if __name__ == "__main__":
    main()

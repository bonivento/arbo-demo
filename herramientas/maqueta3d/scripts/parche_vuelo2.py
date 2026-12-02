import sys
raiz = sys.argv[1]
def leer(p): return open(p, encoding='utf-8').read()
def escribir(p, s): open(p, 'w', encoding='utf-8').write(s)

p = raiz + '/js/app.js'; s = leer(p)
def R(a, b, n=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, n)

R("  const grande = innerWidth * (devicePixelRatio || 1) > 1500;",
  "  const grande = innerWidth * (devicePixelRatio || 1) > 1000;")
# zoom del vuelo
R(".to(s, { zoom: 5.6, cx: c[0], cy: 1 - c[1], duration: dur, ease: 'power3.in' }, 0)",
  ".to(s, { zoom: 3.8, cx: c[0], cy: 1 - c[1], duration: dur, ease: 'power3.in' }, 0)")
R("      s.zoom = 5.6; s.cx = c[0]; s.cy = 1 - c[1]; s.mov[0] = c[0]; s.mov[1] = c[1]; s.mov[2] = 1; s.flash = 1;",
  "      s.zoom = 3.8; s.cx = c[0]; s.cy = 1 - c[1]; s.mov[0] = c[0]; s.mov[1] = c[1]; s.mov[2] = 1; s.flash = 1;")
# interfaz oculta durante el vuelo
R("    log('entrar', id, tour.nombre);\n    ponerHover(null); cerrarPanel();",
  "    log('entrar', id, tour.nombre);\n    ponerHover(null); cerrarPanel(); document.body.classList.add('volando');")
R("    s.flash = 0; s.mov[2] = 0;   // la portada queda lista (pegada al piso) para la salida en reversa",
  "    s.flash = 0; s.mov[2] = 0;   // la portada queda lista (pegada al piso) para la salida en reversa\n    document.body.classList.remove('volando');")
R("    s.flash = 0; s.mov[2] = 0; pausaPortada = false; $('#destello').style.opacity = 0;",
  "    s.flash = 0; s.mov[2] = 0; pausaPortada = false; $('#destello').style.opacity = 0; document.body.classList.remove('volando');")
R("    dentro.classList.remove('on'); v.activo = false; lienzo.style.filter = '';\n    pausaPortada = false; estado.modo = 'unidad';",
  "    dentro.classList.remove('on'); v.activo = false; lienzo.style.filter = '';\n    pausaPortada = false; estado.modo = 'unidad';\n    document.body.classList.add('volando'); setTimeout(() => document.body.classList.remove('volando'), 900);")
escribir(p, s)

p = raiz + '/css/app.css'; s = leer(p)
a = "#destello{"
assert a in s
s = s.replace(a, ".top,#ascensor,#titular,#demo{transition:opacity .5s ease, transform .5s ease}\nbody.volando .top,body.volando #ascensor,body.volando #titular,body.volando #demo,body.volando #tip{opacity:0!important;pointer-events:none}\n#destello{", 1)
escribir(p, s)
print('ok')

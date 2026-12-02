import sys
p = sys.argv[1] + '/js/app.js'
s = open(p, encoding='utf-8').read()
def R(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)

# salir: si no abre panel (lo llama el penthouse), la interfaz sigue oculta
R("    document.body.classList.add('volando'); setTimeout(() => document.body.classList.remove('volando'), 900);",
  "    document.body.classList.add('volando');\n    if (panel) setTimeout(() => document.body.classList.remove('volando'), 900);")

# penthouse: no cancelar el apagado del destello; apagarlo explícitamente
R("    const c = portada.centro(ph.t, ph.n);\n    gsap.killTweensOf(s);\n    await gsap.to(s, { zoom: 1.15, cx: c ? c[0] : .5, cy: .5, duration: 1.1, ease: 'power2.inOut' });",
  "    const c = portada.centro(ph.t, ph.n);\n    document.body.classList.add('volando');\n    gsap.killTweensOf(s, 'zoom,cx,cy');\n    gsap.to(s, { flash: 0, duration: .5, ease: 'power1.out', overwrite: 'auto' });\n    gsap.to(s.mov, { 2: 0, duration: .6, overwrite: 'auto' });\n    await gsap.to(s, { zoom: 1.15, cx: c ? c[0] : .5, cy: .5, duration: 1.1, ease: 'power2.inOut' });")
open(p, 'w', encoding='utf-8').write(s)
print('ok')

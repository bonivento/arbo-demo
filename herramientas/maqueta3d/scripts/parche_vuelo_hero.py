import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def R(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)

# uniforms nuevos
R("uniform float uOsc, uT, uIntro, uVel;",
  "uniform float uOsc, uT, uIntro, uVel;\nuniform vec3 uMov;                     // foco del vuelo (uv imagen) + intensidad del desenfoque\nuniform float uFlash;                  // destello cálido al atravesar el vidrio")

# muestreo con desenfoque radial (zoom blur) hacia el foco del vuelo
R("  vec3 c = texture(uFoto, uvc).rgb;",
  """  vec3 c;
  if (uMov.z > .001) {
    vec3 acc = vec3(0.); vec2 dir = uMov.xy - uvc;
    for (int i = 0; i < 14; i++) { float t = float(i) / 13.; acc += texture(uFoto, clamp(uvc + dir * t * uMov.z * .18, 0., 1.)).rgb; }
    c = acc / 14.;
  } else c = texture(uFoto, uvc).rgb;""")

# destello al final
R("  c *= uIntro;\n  o = vec4(c, 1.);",
  "  c *= uIntro;\n  c = mix(c, vec3(1., .95, .87), uFlash);\n  o = vec4(c, 1.);")

# estado y uniforms en JS
R("for (const n of ['uFoto', 'uIds', 'uEsc', 'uCen', 'uTx', 'uHov', 'uSel', 'uAsc', 'uCaja', 'uOsc', 'uT', 'uIntro', 'uVel'])",
  "for (const n of ['uFoto', 'uIds', 'uEsc', 'uCen', 'uTx', 'uHov', 'uSel', 'uAsc', 'uCaja', 'uOsc', 'uT', 'uIntro', 'uVel', 'uMov', 'uFlash'])")
R("this.s = { hov: [0, 0, 0], sel: [0, 0, 0], asc: [0, 0, 0, 1.2], caja: [0, 0, 1, 1], osc: 1, intro: 0, zoom: 1, cx: .5, cy: .5 };",
  "this.s = { hov: [0, 0, 0], sel: [0, 0, 0], asc: [0, 0, 0, 1.2], caja: [0, 0, 1, 1], osc: 1, intro: 0, zoom: 1, cx: .5, cy: .5, mov: [.5, .5, 0], flash: 0 };")
R("gl.uniform1f(u.uOsc, s.osc); gl.uniform1f(u.uT, t / 1000); gl.uniform1f(u.uIntro, s.intro);",
  "gl.uniform1f(u.uOsc, s.osc); gl.uniform1f(u.uT, t / 1000); gl.uniform1f(u.uIntro, s.intro);\n    gl.uniform3f(u.uMov, s.mov[0], 1 - s.mov[1], s.mov[2]); gl.uniform1f(u.uFlash, s.flash);")

open(p, 'w', encoding='utf-8').write(s)
print('ok')

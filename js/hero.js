/* =====================================================================
   PORTADA: render oficial + mapa de pisos, iluminación por shader (WebGL2)
   - Cada píxel del mapa guarda R = piso, G = torre.
   - El piso bajo el cursor se "enciende": luz cálida, borde de luz y halo.
   - "Ascensor": una franja de luz sube por la torre hasta el piso elegido.
   ===================================================================== */
const VS = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uFoto, uIds, uCapas, uVid;
uniform vec2 uEsc, uCen, uTx;          // escala/centro en espacio imagen, texel del mapa
uniform vec3 uHov;                     // torre, piso, intensidad
uniform vec3 uSel;                     // torre, piso, intensidad
uniform vec4 uAsc;                     // torre, piso (float), intensidad, ancho
uniform vec4 uCaja;                    // caja del piso activo (uv) para acelerar
uniform float uOsc, uT, uIntro, uVel;
uniform vec3 uMov;                     // foco del vuelo (uv imagen) + intensidad del desenfoque
uniform float uFlash;                  // destello cálido al atravesar el vidrio
// portada viva: interruptores (0/1), tiempo de vida, vídeo, ruta barata, píxel de imagen por píxel de pantalla
uniform float uViva, uTv, uVideo, uBarato, uPxI, uLodV;
uniform vec4 uVidaA;                   // nubes, estrellas, ventanas, palmas
uniform vec4 uVidaB;                   // tráfico, letrero, atmósfera, -

vec2 idEn(vec2 uv){ vec4 c = texture(uIds, uv); return floor(c.rg * 255. + .5); }
float es(vec2 id, vec3 tf){ return (id.y == tf.x && id.x == tf.y) ? 1. : 0.; }

// cobertura suave del piso tf alrededor de uv (radio r en texeles)
float cob(vec2 uv, vec3 tf, float r){
  float s = 0.;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++)
    s += es(idEn(uv + vec2(i, j) * uTx * r), tf);
  return s / 25.;
}
float halo(vec2 uv, vec3 tf, float r){
  float s = 0.;
  for (int k = 0; k < 12; k++){ float a = float(k) * .5235988; s += es(idEn(uv + vec2(cos(a), sin(a)) * uTx * r), tf); }
  return s / 12.;
}
vec3 encender(vec3 c, float m){
  // ventanas que se encienden: realza los cálidos y lleva todo hacia luz dorada
  float l = dot(c, vec3(.299, .587, .114));
  vec3 calido = vec3(1., .82, .56);
  vec3 encendido = c * 1.42 + calido * (.16 + .42 * smoothstep(.3, .85, l));
  return mix(c, encendido, m);
}
/* ---- vida: ruido barato (hash sin seno, ruido de valor, fbm ≤ 4 octavas) ---- */
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + 1.), f.x), f.y);
}
float fbm(vec2 p, int n){
  float v = 0., a = .5; mat2 r = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 4; i++){ if (i >= n) break; v += a * ruido(p); p = r * p * 2.03 + 7.1; a *= .5; }
  return v;
}
// un carril de la avenida: carros con desenfoque de movimiento (cuerpo, vidrios, sombra) + faros y luz sobre el asfalto
// px: píxel de imagen (base 2560), y0: altura de los faros, e: escala por perspectiva, dir: sentido, oc: oclusión (setos delante)
float tramo(float s, float a, float b, float d){ return smoothstep(a - d, a + d, s) * smoothstep(b + d, b - d, s); }
void carril(inout vec3 c, vec2 px, float y0, float e, float dir, float sem, float asf, float oc){
  float dy = (px.y - y0) / e;
  if (dy < -44. || dy > 34.) return;
  float L = 760.;
  float xs = px.x / e - dir * uTv * 230. + sem * 917.;
  float cel = floor(xs / L), f = xs - cel * L;
  float h = h12(vec2(cel, sem));
  if (h > .52) return;
  float lc = 190. + 40. * h12(vec2(cel, sem + 9.1));
  float u = f - 80. - (L - lc - 300.) * h12(vec2(cel, sem + 4.7));
  float s = dir > 0. ? u : lc - u;                    // 0 = cola, lc = frente
  if (s < -110. || s > lc + 220.) return;
  float bl = 30.;                                     // desenfoque de movimiento (exposición)
  // sombra suave bajo el carro
  c *= 1. - .45 * tramo(s, 0., lc, bl + 10.) * tramo(dy, 17., 27., 4.) * oc;
  // carrocería + cabina (el parabrisas inclinado va hacia el frente)
  float fz = clamp((-dy - 10.) / 24., 0., 1.), sn = s / lc;
  float capo = -11. + 7. * smoothstep(.72, 1., sn) + 3. * smoothstep(.2, 0., sn);   // capó y baúl más bajos que la cintura
  float cuerpo = tramo(s, 2., lc - 2., bl) * tramo(dy, capo, 21., 2.5);
  float cabina = tramo(s, lc * (.2 + .1 * fz), lc * (.8 - .2 * fz), bl * .8) * tramo(dy, -33., -9., 2.5);
  float p = h12(vec2(cel, sem + 2.3));
  vec3 pintura = p < .35 ? vec3(.74, .75, .78) : p < .65 ? vec3(.58, .60, .64) : p < .85 ? vec3(.13, .14, .16) : vec3(.36, .07, .07);
  vec3 col = pintura * (.5 + .5 * smoothstep(18., -8., dy)) + vec3(.17, .18, .21) * exp(-pow((dy - capo - 2.) / 2.2, 2.));
  col *= 1. - .5 * smoothstep(10., 18., dy);           // bajos
  float rueda = (tramo(s, lc * .14, lc * .26, bl * .6) + tramo(s, lc * .74, lc * .86, bl * .6)) * tramo(dy, 8., 21., 2.);
  col = mix(col, vec3(.05, .05, .06), rueda * .75);   // ruedas, borrosas por el movimiento
  vec3 vidrio = vec3(.10, .115, .14) + vec3(.10, .11, .13) * smoothstep(-9., -30., dy);
  float a = max(cuerpo, cabina) * .94 * oc;
  c = mix(c, mix(col, vidrio, cabina * (1. - cuerpo)), a);
  // faros (blancos cálidos al frente), pilotos (rojos atrás), haz sobre el asfalto
  float fy = exp(-pow((dy + 1.) / 2.2, 2.));
  float frente = tramo(s, lc - 24., lc + 2., 8.);
  float cola = tramo(s, -3., 16., 7.) * exp(-pow((dy + 5.) / 2.6, 2.));
  float haz = exp(-pow((dy - 22.) / 6., 2.)) * smoothstep(lc + 210., lc, s) * smoothstep(lc - 20., lc + 10., s);
  float roja = exp(-pow((dy - 20.) / 6., 2.)) * smoothstep(-90., 0., s) * smoothstep(30., 0., s);
  c += (vec3(1., .93, .8) * frente * fy * .9 + vec3(1., .14, .06) * cola * .7) * oc
     + (vec3(1., .84, .64) * haz * .12 + vec3(.9, .12, .05) * roja * .07) * asf * oc;
}
void main(){
  vec2 uv = (vUv - .5) * uEsc + uCen;
  uv.y = 1. - uv.y;
  // fuera de la imagen (celular vertical): extender cielo / suelo
  vec2 uvc = clamp(uv, vec2(0.), vec2(1.));
  bool viva = uViva > .5;
  vec3 k = viva ? texture(uCapas, uvc).rgb : vec3(0.);   // r cielo, g vegetación, b calzada
  vec2 px = uv * vec2(2560., 1440.);                        // píxel de imagen (base 2560)
  vec2 uvf = uvc;
  // palmas y setos: desplazamiento leve por ráfagas lentas + aleteo de hojas (más en las puntas)
  if (viva && uVidaA.w > .5 && k.g > .004){
    float rafaga = ruido(vec2(uv.x * 3.5 - uTv * .24, uTv * .09)) - .5;
    float aleteo = ruido(px / 42. + vec2(uTv * 1.2, -uTv * .8)) - .5;
    vec2 d = vec2(rafaga * 1.3 + aleteo * .45 + .22 * sin(uTv * .9 + uv.x * 9.), (aleteo * .45 - rafaga * .3)) * 3.2 * k.g;
    uvf = clamp(uvc + d / vec2(2560., 1440.), 0., 1.);
  }
  vec3 c;
  if (uMov.z > .001) {
    vec3 acc = vec3(0.); vec2 dir = uMov.xy - uvc;
    for (int i = 0; i < 14; i++) { float t = float(i) / 13.; acc += texture(uFoto, clamp(uvc + dir * t * uMov.z * .18, 0., 1.)).rgb; }
    c = acc / 14.;
  } else c = texture(uFoto, uvf).rgb;
  vec2 id = idEn(uvc);
  if (viva){
    // vídeo ambiental: cielo, vegetación (también la que cruza delante de las torres) y avenida vienen del vídeo;
    // torres, letrero y fachadas quedan de la foto nítida. Borde suave (capas) + ajuste del color medio del vídeo cerca del borde.
    if (uVideo > .5){
      float tw = (1. - k.r) * (1. - k.g) * (1. - smoothstep(1232., 1252., px.y));
      if (tw < .999){
        vec3 vc = texture(uVid, uvc).rgb;
        vec3 kb = textureLod(uCapas, uvc, 4.).rgb;            // cercanía (borrosa) a la zona de la foto
        // solo donde no hay cielo cerca (palmas delante de las torres): en el cielo el ajuste dejaría un halo claro
        float cerca = clamp((1. - kb.r) * (1. - kb.g) * 2.2, 0., 1.) * (1. - smoothstep(.04, .2, kb.r)) * (1. - smoothstep(1180., 1240., px.y));
        vc += (textureLod(uFoto, uvc, 4.).rgb - textureLod(uVid, uvc, uLodV).rgb) * cerca;
        c = mix(vc, c, tw);
      }
    }
    // destello suave de las luces fuertes (un solo tap en un mip alto)
    if (uVidaB.z > .5 && uBarato < .5){ vec3 b = textureLod(uFoto, uvc, 4.5).rgb; c += max(b - .62, 0.) * .32 * (1. - k.r); }
  }
  float fuera = (uv.y < 0. ? -uv.y : 0.) + (uv.y > 1. ? uv.y - 1. : 0.);
  if (uv.y < 0.) c = mix(c, c * .78, smoothstep(0., .25, -uv.y));
  if (uv.y > 1.) c = mix(c, vec3(.05, .06, .07), smoothstep(0., .2, uv.y - 1.));
  bool enCaja = uv.x > uCaja.x && uv.x < uCaja.z && uv.y > uCaja.y && uv.y < uCaja.w;

  float mH = 0., mS = 0., hH = 0.;
  if (uHov.z > .001 && enCaja){ mH = cob(uvc, uHov, 1.); hH = halo(uvc, uHov, 7.) * (1. - es(id, uHov)); }
  if (uSel.z > .001 && enCaja){ mS = cob(uvc, uSel, 1.); }
  // con la portada viva las palmas se mueven delante de los pisos bajos: el piso encendido queda detrás de ellas
  if (viva){ float tapa = 1. - .65 * smoothstep(.05, .35, k.g); mH *= tapa; mS *= tapa; hH *= tapa; }
  float dentro = max(mH, mS);

  if (viva){
    float l = dot(c, vec3(.299, .587, .114));
    float cielo = uv.y < 0. ? 1. : k.r;
    // cielo: dos capas de nubes altas, finas y lentas (cálidas abajo, frías arriba) + estrellas
    if (cielo > .004){
      if (uVidaA.x > .5){
        vec2 q = vec2(uv.x * 1.78, uv.y);
        int n = uBarato > .5 ? 3 : 4;
        float n1 = fbm(q * vec2(1.5, 6.) + vec2(uTv * .0065, uTv * .0008), n);
        float n2 = fbm(q * vec2(2.6, 9.5) + vec2(uTv * .011 + 5.2, 1.7), n);
        float d = smoothstep(.42, .78, n1) * .7 + smoothstep(.48, .82, n2) * .45;
        d *= smoothstep(.76, .45, uv.y) * (.55 + .45 * smoothstep(-.1, .3, uv.y));
        vec3 tono = mix(vec3(.85, .88, .96), vec3(1.17, 1.06, .97), smoothstep(.12, .62, uv.y));
        c = mix(c, c * tono, clamp(d, 0., 1.) * .95 * cielo);
      }
      if (uVidaA.y > .5){
        vec2 cel = floor(px / 24.); float h = h12(cel);
        if (h < .045){
          vec2 pos = (cel + .2 + .6 * vec2(h12(cel + 7.1), h12(cel + 3.7))) * 24.;
          float r = max(1.1, .75 * uPxI), dd = length(px - pos);
          float brillo = (.35 + .65 * h12(cel + 1.3)) * (.7 + .3 * sin(uTv * (.6 + h * 20.) + h * 300.));
          c += vec3(.86, .91, 1.) * exp(-dd * dd / (r * r)) * brillo * smoothstep(.37, .22, l) * .32 * cielo;
        }
      }
    }
    // ventanas habitadas: respiran apenas y algunas se apagan/encienden con calma
    if (uVidaA.z > .5 && id.y > .5 && id.x > 2.5){
      float calida = smoothstep(.04, .16, c.r - c.b) * smoothstep(.34, .6, l) * (1. - k.g) * (1. - dentro);
      if (calida > .01){
        float xa = px.x / 74. + id.y * 3.1;
        float cx = floor(xa), bx = smoothstep(0., .16, fract(xa)) * smoothstep(1., .84, fract(xa));
        vec2 cel = vec2(cx, id.x + id.y * 40.);
        float h1 = h12(cel), h2 = h12(cel + 17.3), h3 = h12(cel + 41.9);
        float ph = fract(uTv / (48. + 55. * h1) + h2);
        float apag = smoothstep(0., .014, ph) * (1. - smoothstep(.075, .089, ph)) * step(h3, .6) * bx;
        float resp = 1. + .022 * sin(uTv * (.3 + .4 * h3) + h1 * 6.283);
        c = mix(c, mix(c * resp, c * vec3(.44, .42, .47), apag), calida);
      }
    }
    // letrero vertical: respira ±6 %
    vec2 lt = smoothstep(vec2(893., 172.), vec2(905., 184.), px) * smoothstep(vec2(945., 604.), vec2(933., 592.), px);
    if (uVidaB.y > .5 && lt.x * lt.y > 0.) c *= 1. + .06 * (.6 * sin(uTv * .75) + .4 * sin(uTv * 1.31 + 2.)) * lt.x * lt.y * (.35 + .65 * smoothstep(.45, .75, l));
    // avenida: carros que pasan (dos carriles cercanos →, dos lejanos ←)
    if (uVidaB.x > .5 && px.y > 1255. && px.y < 1440.){
      float oc = 1. - clamp(k.g * 3., 0., 1.);      // los setos de los separadores tapan los carriles de atrás
      carril(c, px, 1280., .42, -1., 4., k.b, oc);
      carril(c, px, 1326., .64, -1., 3., k.b, oc);
      carril(c, px, 1390., 1., 1., 1., k.b, 1.);
    }
    // atmósfera: bruma baja que se desplaza sobre los árboles del fondo
    if (uVidaB.z > .5){
      float banda = smoothstep(.6, .73, uv.y) * smoothstep(.9, .76, uv.y);
      if (banda > 0.){
        float bz = ruido(vec2(uv.x * 4. - uTv * .015, uv.y * 16. + uTv * .004)) * ruido(vec2(uv.x * 1.6 + uTv * .006, uv.y * 5.));
        c = mix(c, vec3(.58, .60, .64), banda * bz * .09 * (1. - step(.5, id.y)) * (1. - k.r * .7));
      }
    }
  }

  // atenuar lo demás cuando hay foco
  float foco = max(uHov.z, uSel.z) * uOsc;
  c *= mix(1., .62, foco * (1. - dentro));
  c = mix(c, vec3(dot(c, vec3(.33))), foco * .25 * (1. - dentro));

  // piso seleccionado (persistente) + piso bajo el cursor
  c = encender(c, mS * uSel.z * .85);
  c = encender(c, mH * uHov.z);
  float borde = clamp(dentro * (1. - dentro) * 4., 0., 1.);
  c += vec3(1., .80, .52) * borde * max(uHov.z, uSel.z) * .55;
  c += vec3(1., .72, .45) * hH * uHov.z * .28;

  // destello que recorre el piso de izquierda a derecha
  float barrido = smoothstep(.0, .08, .08 - abs(fract(uT * .25) * 1.6 - .3 - uv.x * 1.0 + (uCaja.x)));
  c += vec3(1., .9, .7) * barrido * mS * uSel.z * .12;

  // ascensor: franja de luz que sube por la torre
  if (uAsc.z > .001 && id.y == uAsc.x && id.x > 0.){
    float d = id.x - uAsc.y;
    float f = exp(-d * d / (uAsc.w * uAsc.w));
    float estela = d < 0. ? exp(d * .35) * .35 : 0.;
    c = encender(c, clamp(f + estela, 0., 1.) * uAsc.z);
  }
  // grano fino de película (animado)
  if (viva && uVidaB.z > .5) c += (h12(gl_FragCoord.xy + fract(uTv * 7.31) * vec2(113., 71.)) - .5) * (uVideo > .5 ? .012 : .022) * (.35 + dot(c, vec3(.33)));
  // intro: viñeta y aparición
  float v = smoothstep(1.25, .35, length((vUv - .5) * vec2(1.25, 1.)));
  c *= mix(.72, 1., v);
  c *= uIntro;
  c = mix(c, vec3(1., .95, .87), uFlash);
  o = vec4(c, 1.);
}`;

export class Portada {
  constructor(canvas) {
    this.cv = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    this.pr = pr; gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['uFoto', 'uIds', 'uEsc', 'uCen', 'uTx', 'uHov', 'uSel', 'uAsc', 'uCaja', 'uOsc', 'uT', 'uIntro', 'uVel', 'uMov', 'uFlash', 'uCapas', 'uVid', 'uViva', 'uTv', 'uVideo', 'uBarato', 'uPxI', 'uVidaA', 'uVidaB', 'uLodV']) this.u[n] = gl.getUniformLocation(pr, n);
    // estado animable
    this.s = { hov: [0, 0, 0], sel: [0, 0, 0], asc: [0, 0, 0, 1.2], caja: [0, 0, 1, 1], osc: 1, intro: 0, zoom: 1, cx: .5, cy: .5, mov: [.5, .5, 0], flash: 0 };
    this.cajaHov = [0, 0, 1, 1]; this.cajaSel = [0, 0, 1, 1];
    this.dpr = Math.min(devicePixelRatio || 1, 1.75);
    // portada viva: cámara que respira (deriva + paralaje con el cursor); la lee encuadre() → dibujo y selección coinciden
    this.cam = { w: 0, z: 1, x: 0, y: 0 }; this.par = [0, 0]; this.parObj = [0, 0]; this.quieta = false; this.viva = false;
    this.quietud = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.barato = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600 || (devicePixelRatio || 1) > 2.5;
    if (matchMedia('(hover: hover) and (pointer: fine)').matches)
      addEventListener('pointermove', ev => { this.parObj = [ev.clientX / innerWidth * 2 - 1, ev.clientY / innerHeight * 2 - 1]; }, { passive: true });
  }
  async cargar({ foto, mapa, meta, centroX, viva = false, vida = {}, video = null }) {
    const img = await cargarImg(foto); const ids = await cargarImg(mapa);
    // pruebas: ?prueba&viva=0 · ?prueba&sin=nubes,palmas · ?prueba&video=ruta.mp4
    const qs = new URLSearchParams(location.search), pr = qs.has('prueba');
    if (pr && qs.has('viva')) viva = qs.get('viva') !== '0';
    const sin = pr ? (qs.get('sin') || '').split(',') : [];
    if (pr && qs.get('video')) video = { src: qs.get('video') };
    const capas = viva ? await cargarImg(mapa.replace('pisos-', 'capas-')).catch(() => null) : null;
    this.viva = !!capas;
    this.vida = {}; for (const n of ['nubes', 'estrellas', 'ventanas', 'palmas', 'trafico', 'letrero', 'atmosfera', 'camara']) this.vida[n] = this.viva && vida[n] !== false && !sin.includes(n);
    if (this.barato) this.vida.palmas = false;
    if (this.quietud) this.vida.camara = false;
    this.meta = await (await fetch(meta)).json();
    this.W = this.meta.res[0]; this.H = this.meta.res[1]; this.aspecto = this.W / this.H; this.centroX = centroX;
    const gl = this.gl;
    const tex = (im, unidad, filtro, srgb) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro === 'lin' ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro === 'lin' ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (filtro === 'lin') gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    };
    // la foto se sube como sRGB pero el canvas es lineal→ trabajamos en espacio de la imagen (sin conversión)
    tex(img, 0, 'lin', false); tex(ids, 1, 'near', false);
    gl.uniform1i(this.u.uFoto, 0); gl.uniform1i(this.u.uIds, 1); gl.uniform1i(this.u.uCapas, 2); gl.uniform1i(this.u.uVid, 3);
    if (capas) { tex(capas, 2, 'lin', false); gl.activeTexture(gl.TEXTURE2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
    this.texVid = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.texVid);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const ahorro = navigator.connection && navigator.connection.saveData;
    if (this.viva && video && video.src && !this.quietud && !ahorro) this.ponerVideo(video.src);
    gl.uniform2f(this.u.uTx, 1 / ids.naturalWidth, 1 / ids.naturalHeight);
    // copia del mapa en CPU para saber qué piso hay bajo el cursor
    const c = document.createElement('canvas'); c.width = ids.naturalWidth; c.height = ids.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(ids, 0, 0);
    this.mapa = x.getImageData(0, 0, c.width, c.height); this.mw = c.width; this.mh = c.height;
    this.s.cx = this.cxInicial();
    this.redimensionar();
  }
  redimensionar() {
    const w = innerWidth, h = innerHeight;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.gl.viewport(0, 0, this.cv.width, this.cv.height);
  }
  /* escala en espacio imagen: "cover" en escritorio; en vertical se asegura ver las dos torres */
  encuadre() {
    const va = innerWidth / innerHeight, ia = this.aspecto;
    let ex, ey;
    if (va > ia) { ex = 1; ey = ia / va; } else { ex = va / ia; ey = 1; }
    if (va < 1) { const minAncho = .46; if (ex < minAncho) { const k = minAncho / ex; ex *= k; ey *= k; } }
    const k = this.cam; ex /= this.s.zoom * k.z; ey /= this.s.zoom * k.z;
    let cx = this.s.cx + k.x * ex, cy = this.s.cy + k.y * ey;
    // no mostrar fuera de la imagen en horizontal
    cx = Math.min(Math.max(cx, ex / 2), 1 - ex / 2);
    if (ey <= 1) cy = Math.min(Math.max(cy, ey / 2), 1 - ey / 2);
    return { ex, ey, cx, cy };
  }
  /* centro horizontal de reposo: en vertical se centra en las torres */
  cxInicial() { return innerWidth / innerHeight < 1 ? this.centroX : .5; }
  /* escala del encuadre para un zoom dado (sin recorte de centro) */
  encuadreCon(zoom) {
    const va = innerWidth / innerHeight, ia = this.aspecto; let ex, ey;
    if (va > ia) { ex = 1; ey = ia / va; } else { ex = va / ia; ey = 1; }
    if (va < 1) { const minAncho = .46; if (ex < minAncho) { const k = minAncho / ex; ex *= k; ey *= k; } }
    return { ex: ex / zoom, ey: ey / zoom };
  }
  /* pantalla → píxel del mapa */
  aImagen(px, py) {
    const { ex, ey, cx, cy } = this.encuadre();
    const u = (px / innerWidth - .5) * ex + cx; const v = (py / innerHeight - .5) * ey + (1 - cy);
    return [u, v];
  }
  aPantalla(u, v) {
    const { ex, ey, cx, cy } = this.encuadre();
    return [((u - cx) / ex + .5) * innerWidth, ((v - (1 - cy)) / ey + .5) * innerHeight];
  }
  elegir(px, py) {
    const [u, v] = this.aImagen(px, py);
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const i = (Math.floor(v * this.mh) * this.mw + Math.floor(u * this.mw)) * 4;
    const piso = this.mapa.data[i], torre = this.mapa.data[i + 1];
    return piso && torre ? { t: torre, n: piso } : null;
  }
  caja(t, n) {
    const p = this.meta.torres[t] && this.meta.torres[t][n]; if (!p) return [0, 0, 1, 1];
    const m = 30; return [(p.caja[0] - m) / this.W, (p.caja[1] - m) / this.H, (p.caja[2] + m) / this.W, (p.caja[3] + m) / this.H];
  }
  centro(t, n) { const p = this.meta.torres[t] && this.meta.torres[t][n]; return p ? [p.centro[0] / this.W, p.centro[1] / this.H] : null; }
  /* vídeo ambiental opcional (mudo, en bucle): reemplaza cielo, palmas y tráfico fuera de las torres */
  // mientras carga (o si falla / el navegador bloquea la reproducción) se ve la versión procedural sobre la foto: nada parpadea.
  // Solo corre mientras la portada se dibuja: si la app deja de llamar dibujar(), el vídeo se pausa.
  ponerVideo(src) {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.addEventListener('playing', () => { if (!this.videoMal) this.video = v; this.vidNuevo = true; });
    v.addEventListener('error', () => { this.video = null; this.videoMal = true; }, { once: true });
    if (v.requestVideoFrameCallback) { const f = () => { this.vidNuevo = true; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    v.src = src; this.videoEl = v;
    this.vidReloj = setInterval(() => { if (!v.paused && performance.now() - (this.ultimoCuadro || 0) > 400) v.pause(); }, 500);
  }
  videoAlDia() {
    const v = this.videoEl; if (!v || this.videoMal) return;
    this.ultimoCuadro = performance.now();
    if (v.paused && !this.pidiendo && this.s.intro > .3) { this.pidiendo = true; v.play().catch(() => {}).finally(() => { this.pidiendo = false; }); }
  }
  /* cámara viva: deriva lenta (zoom ±0,8 %, paneo ±0,3 %, ~20 s) + paralaje ≤ 0,6 %; se apaga al volar o con zoom */
  respirar(T) {
    const k = this.cam, s = this.s, dt = Math.min(.1, Math.max(0, T - (this.tPrev || T))); this.tPrev = T;
    const obj = this.vida && this.vida.camara && !this.quieta ? Math.max(0, 1 - Math.abs(s.zoom - 1) * 25) : 0;
    k.w += (obj - k.w) * Math.min(1, dt * 1.2);
    for (let i = 0; i < 2; i++) this.par[i] += (this.parObj[i] - this.par[i]) * Math.min(1, dt * 1.6);
    const w = k.w, P = Math.PI * 2;
    k.z = 1 + w * (.02 + .008 * Math.sin(P * T / 21));
    k.x = w * (.003 * Math.sin(P * T / 26 + 1) + .006 * this.par[0] * .5);
    k.y = w * (.002 * Math.sin(P * T / 19 + 2) + .006 * this.par[1] * .35);
  }
  dibujar(t) {
    const gl = this.gl, s = this.s, u = this.u;
    const T = t / 1000; if (this.viva) this.respirar(T);
    const e = this.encuadre();
    gl.uniform2f(u.uEsc, e.ex, e.ey); gl.uniform2f(u.uCen, e.cx, e.cy);
    gl.uniform3f(u.uHov, ...s.hov); gl.uniform3f(u.uSel, ...s.sel); gl.uniform4f(u.uAsc, ...s.asc);
    // caja que cubre hover y selección
    const a = this.cajaHov, b = this.cajaSel; const hv = s.hov[2] > .001, sl = s.sel[2] > .001;
    const cj = hv && sl ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : hv ? a : sl ? b : [0, 0, 0, 0];
    gl.uniform4f(u.uCaja, ...cj);
    gl.uniform1f(u.uOsc, s.osc); gl.uniform1f(u.uT, t / 1000); gl.uniform1f(u.uIntro, s.intro);
    gl.uniform3f(u.uMov, s.mov[0], s.mov[1], s.mov[2]); gl.uniform1f(u.uFlash, s.flash);
    gl.uniform1f(u.uViva, this.viva ? 1 : 0);
    if (this.viva) {
      this.videoAlDia();
      const v = this.vida, hayVid = !!(this.video && this.video.readyState >= 2);
      if (hayVid && this.vidNuevo) {
        this.vidNuevo = !this.video.requestVideoFrameCallback; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.texVid);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.video); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.uniform1f(u.uLodV, 4 + Math.log2((this.video.videoWidth || 1280) / 2560));
      }
      const p = !hayVid;   // con vídeo, el vídeo trae cielo, palmas y tráfico
      gl.uniform1f(u.uTv, this.quietud ? 37 : T % 2400); gl.uniform1f(u.uVideo, hayVid ? 1 : 0); gl.uniform1f(u.uBarato, this.barato ? 1 : 0);
      gl.uniform1f(u.uPxI, e.ex * 2560 / this.cv.width);
      gl.uniform4f(u.uVidaA, +(v.nubes && p), +(v.estrellas && p), +v.ventanas, +(v.palmas && p && !this.quietud));
      gl.uniform4f(u.uVidaB, +(v.trafico && p && !this.quietud), +v.letrero, +v.atmosfera, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
function cargarImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo cargar ' + src)); i.src = src; });
}

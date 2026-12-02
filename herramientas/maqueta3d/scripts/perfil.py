import sys, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
L = im @ np.array([.299,.587,.114])
def perfil(x0, x1, y0, y1):
    p = L[y0:y1, x0:x1].mean(1)
    g = np.diff(p)            # gradiente vertical (claro->oscuro negativo)
    return p, g
for (name, x0, x1, y0, y1) in [(a, int(b), int(c), int(d), int(e)) for a,b,c,d,e in [s.split(':') for s in sys.argv[2:]]]:
    p, g = perfil(x0, x1, y0, y1)
    # autocorrelación para el periodo
    q = p - np.convolve(p, np.ones(61)/61, mode='same')
    ac = np.correlate(q, q, mode='full')[len(q)-1:]; ac /= ac[0]
    lag = np.argmax(ac[30:120]) + 30
    # bordes fuertes: mínimos del gradiente (claro arriba -> oscuro abajo)
    idx = [i for i in range(2, len(g)-2) if g[i] < g[i-1] and g[i] <= g[i+1] and g[i] < -6]
    print(name, 'periodo~', lag, 'ac', round(float(ac[lag]),2))
    print('  bordes claro->oscuro y:', [y0+i for i in idx])

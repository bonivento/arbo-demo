import sys, os, glob
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
raiz = sys.argv[1]
def conv(f):
    out = f[:-4] + '.webp'
    if os.path.exists(out): return 0
    im = Image.open(f); im.load()
    q = 78 if f.endswith('preview.jpg') else 80
    im.save(out, 'WEBP', quality=q, method=4)
    return 1
if __name__ == '__main__':
    fs = sorted(glob.glob(os.path.join(raiz, 'assets/360/**/*.jpg'), recursive=True))
    with ProcessPoolExecutor(max_workers=8) as ex:
        n = sum(ex.map(conv, fs, chunksize=8))
    print('convertidos', n, 'de', len(fs))

import sys, zlib, struct
from collections import Counter
def read_png(path):
    data = open(path,'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    pos = 8; idat = b''; w=h=None; ct=bd=None; plte=None
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos+4])[0]; typ = data[pos+4:pos+8]; body = data[pos+8:pos+8+ln]
        pos += 12+ln
        if typ == b'IHDR':
            w,h,bd,ct,_,_,il = struct.unpack('>IIBBBBB', body)
            assert il == 0, 'interlaced'
        elif typ == b'PLTE': plte = body
        elif typ == b'IDAT': idat += body
        elif typ == b'IEND': break
    raw = zlib.decompress(idat)
    ch = {0:1,2:3,3:1,4:2,6:4}[ct]; assert bd == 8, bd
    bpp = ch; stride = w*bpp
    out = bytearray(h*stride); prev = bytearray(stride); i = 0
    for y in range(h):
        f = raw[i]; i += 1; line = bytearray(raw[i:i+stride]); i += stride
        for x in range(stride):
            a = line[x-bpp] if x >= bpp else 0; b = prev[x]; c = prev[x-bpp] if x >= bpp else 0
            if f == 1: line[x] = (line[x] + a) & 255
            elif f == 2: line[x] = (line[x] + b) & 255
            elif f == 3: line[x] = (line[x] + ((a + b) >> 1)) & 255
            elif f == 4:
                p = a + b - c; pa = abs(p-a); pb = abs(p-b); pc = abs(p-c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 255
        out[y*stride:(y+1)*stride] = line; prev = line
    return w,h,ct,ch,out,plte
path = sys.argv[1]
w,h,ct,ch,px,plte = read_png(path)
print(path, w, h, 'colortype', ct, 'channels', ch)
cnt = Counter()
for i in range(0, len(px), ch):
    if ct == 3:
        idx = px[i]; r,g = plte[idx*3], plte[idx*3+1]
    else:
        r = px[i]; g = px[i+1] if ch>=2 else 0
    if r or g: cnt[(g, r)] += 1
for k in sorted(cnt): print('torre', k[0], 'piso', k[1], 'px', cnt[k])

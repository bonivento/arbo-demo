import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
x0, y0, x1, y1, step, k = map(int, sys.argv[3:9])
im = Image.open(src).convert('RGB').crop((x0, y0, x1, y1)).resize(((x1-x0)*k, (y1-y0)*k), Image.LANCZOS)
d = ImageDraw.Draw(im)
for x in range((x0//step+1)*step, x1, step):
    X=(x-x0)*k; d.line([(X,0),(X,im.height)], fill=(255,0,255) if x%(step*5)==0 else (0,200,255), width=1); d.text((X+2,2), str(x), fill=(255,255,0))
for y in range((y0//step+1)*step, y1, step):
    Y=(y-y0)*k; d.line([(0,Y),(im.width,Y)], fill=(255,0,255) if y%(step*5)==0 else (0,200,255), width=1); d.text((2,Y+2), str(y), fill=(255,255,0))
im.save(out, quality=90); print(out, im.size)

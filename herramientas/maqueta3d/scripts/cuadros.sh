#!/bin/zsh
S=/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad
P="/Users/harold/Documents/Claude/Projects/COSTA SERRANA"
while read tour nombre pano yaw; do
  node $S/scripts/cdp.mjs "http://127.0.0.1:8931/herramientas/test360.html?tour=$tour&pano=$pano&yaw=$yaw&pitch=-2&fov=72&calidad=2048&sinpuntos" "$S/cuadro.png" 1920 1080 12000 >/dev/null
  $S/venv/bin/python -I -c "from PIL import Image; Image.open('$S/cuadro.png').convert('RGB').save('$P/assets/video/cuadros/$tour-$nombre.jpg', quality=92)"
  echo "$tour-$nombre ok"
done < $S/cuadros.txt

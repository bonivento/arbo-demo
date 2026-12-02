#!/bin/zsh
# uso: shot.sh nombre "url" [ancho alto presupuesto_ms]
S=/private/tmp/claude-501/-Users-harold-Documents-Claude-Projects-COSTA-SERRANA/079fd1a9-12fd-4971-9369-20d1a472eb2e/scratchpad
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
W=${3:-1440}; H=${4:-900}; B=${5:-14000}
rm -rf $S/prof-$1
"$C" --headless=new --user-data-dir=$S/prof-$1 --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --hide-scrollbars --window-size=$W,$H --virtual-time-budget=$B --enable-logging=stderr --v=0 --screenshot=$S/$1.png "$2" 2>&1 | grep -iE "console|uncaught|error" | grep -v -E "crashpad|CVDisplayLink|GL Driver|gpu_|ReadPixels|SharedImage|viz|dbus|Fontconfig|angle|GPU stall" | head -15
ls -la $S/$1.png | awk '{print $5}'

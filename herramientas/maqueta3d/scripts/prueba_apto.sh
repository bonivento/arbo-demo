#!/bin/bash
# Vista 3D de PRUEBA de un apartamento amoblado (para revisar posiciones y orientaciones, no es el render final).
# Uso: scripts/prueba_apto.sh NN [az=0] [el=66] [hc=1.3] [json=m3d/muebles/NN.json]
#   az: 0 = la imagen queda orientada como el plano (arriba = arriba); 180 = vista desde el lado opuesto. el: 90 = cenital.
S="$(cd "$(dirname "$0")/.." && pwd)"; cd "$S" || exit 1
NN="$1"; AZ="${2:-0}"; EL="${3:-66}"; HC="${4:-1.3}"; J="${5:-m3d/muebles/$NN.json}"
[ -f "$J" ] || { echo "no existe $J"; exit 1; }
T="$S/tmp_u$NN"; mkdir -p "$T/3d_m" "$T/3d"; cp "$J" "$T/3d_m/$NN.json"
L="$S/.bloqueo_render"; n=0
until mkdir "$L" 2>/dev/null; do
  if [ -n "$(find "$L" -maxdepth 0 -mmin +6 2>/dev/null)" ]; then rmdir "$L" 2>/dev/null; continue; fi
  sleep 4; n=$((n+1)); [ $n -gt 150 ] && { echo "otro render sigue ocupando la GPU; intenta de nuevo"; exit 1; }
done
trap 'rmdir "$L" 2>/dev/null' EXIT
/Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/estable/maqueta.py -- escena=m3d/escena.json muebles="$T/3d_m" salida="$T/3d" modo=unidades solo="$NN" hc="$HC" az="$AZ" el="$EL" res=1150 resu=1150 muestras=36 sin_ids=1 amb=0.55 sol=1.6 > "$T/3d/log.txt" 2>&1
OUT="$T/3d_${NN}_az${AZ}_el${EL}.jpg"
venv/bin/python -I - "$T/3d/apto_$NN.png" "$OUT" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA'); bg = Image.new('RGBA', im.size, (236, 232, 224, 255)); bg.alpha_composite(im)
bg.convert('RGB').save(sys.argv[2], quality=88); print(sys.argv[2], im.size)
PY
grep -E "ERROR en mueble|mueble desconocido|Traceback|Error" "$T/3d/log.txt" | head -20

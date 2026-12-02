#!/bin/bash
# GIRO (turntable) de la maqueta: N cuadros alrededor del eje vertical para el piso (on/off/ids) y los apartamentos (on).
# Reanudable: los cuadros que ya existen en $OUT no se vuelven a renderizar. Al final exporta a la web (assets/maqueta/t1/giro).
# Uso: scripts/render_giro.sh   (variables: N=32 RESP=1920 RESU=1280 MP=80 MU=64 SOLO=02,05 PARTES=piso,unidades
#                                OUT=m3d/giro DST=<proyecto>/assets/maqueta/t1)
S="$(cd "$(dirname "$0")/.." && pwd)"; cd "$S" || exit 1
P="/Users/harold/Documents/Claude/Projects/COSTA SERRANA"; B=/Applications/Blender.app/Contents/MacOS/Blender
N=${N:-32}; RESP=${RESP:-1920}; RESU=${RESU:-1280}; MP=${MP:-80}; MU=${MU:-64}; PARTES=${PARTES:-piso,unidades}
OUT=${OUT:-m3d/giro}; DST=${DST:-"$P/assets/maqueta/t1"}; mkdir -p "$OUT"
L="$S/.bloqueo_render"; until mkdir "$L" 2>/dev/null; do sleep 4; done; trap 'rmdir "$L" 2>/dev/null' EXIT
t0=$(date +%s); seg() { echo "$(( $(date +%s) - t0 )) s"; }
echo "giro N=$N · piso res=$RESP muestras=$MP · aptos res=$RESU muestras=$MU ${SOLO:+solo=$SOLO} · salida $OUT"
vigilar() {   # muestra el avance (líneas "cuadro KK ... OK") con el tiempo transcurrido
  grep --line-buffered -E "giro .* (cuadro|faltan)|Traceback|Error" | while IFS= read -r l; do echo "[$(seg)] ${l#\[maqueta\] }"; done
}
case ",$PARTES," in *,piso,*)
  $B -b -P scripts/maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=$OUT modo=piso nombre=piso camaras=m3d/camaras.json \
     giro=$N res=$RESP muestras=$MP pases=on,off,ids 2>&1 | tee $OUT/log_giro_piso.txt | vigilar
  echo "piso listo ($(seg))";; esac
case ",$PARTES," in *,unidades,*)
  $B -b -P scripts/maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=$OUT modo=unidades camaras=m3d/camaras.json \
     giro=$N res=$RESU muestras=$MU ${SOLO:+solo=$SOLO} 2>&1 | tee $OUT/log_giro_unidades.txt | vigilar
  echo "apartamentos listos ($(seg))";; esac
venv/bin/python -I scripts/exportar_giro.py $OUT "$DST" | tail -8
echo "FIN ($(seg))"

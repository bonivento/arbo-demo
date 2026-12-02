#!/bin/bash
# Renders FINALES de la maqueta (piso apaisado, piso vertical y los 11 apartamentos) y exportación a la web.
# Uso: scripts/render_final.sh            (variables opcionales: RESP=2880 RESV=2600 RESU=2000 MP=160 MU=128 SOLO=02,05 PARTES=piso,piso_v,unidades)
S="$(cd "$(dirname "$0")/.." && pwd)"; cd "$S" || exit 1
P="/Users/harold/Documents/Claude/Projects/COSTA SERRANA"; B=/Applications/Blender.app/Contents/MacOS/Blender
OUT=m3d/final; mkdir -p "$OUT"
RESP=${RESP:-2880}; RESV=${RESV:-2600}; RESU=${RESU:-2000}; MP=${MP:-160}; MU=${MU:-128}; PARTES=${PARTES:-piso,piso_v,unidades}
venv/bin/python -I scripts/m3d_prep.py m3d/plan.json m3d/escena.json | tail -1
L="$S/.bloqueo_render"; until mkdir "$L" 2>/dev/null; do sleep 4; done; trap 'rmdir "$L" 2>/dev/null' EXIT
t0=$(date +%s)
case ",$PARTES," in *,piso,*) $B -b -P scripts/maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=$OUT modo=piso nombre=piso camaras=m3d/camaras.json res=$RESP muestras=$MP pases=on,off,ids > $OUT/log_piso.txt 2>&1; grep -E "ERROR|Traceback" -A3 $OUT/log_piso.txt | head; echo "piso listo ($(( $(date +%s) - t0 )) s)";; esac
case ",$PARTES," in *,piso_v,*) $B -b -P scripts/maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=$OUT modo=piso nombre=piso_v camaras=m3d/camaras.json res=$RESV muestras=$MP pases=on,off,ids > $OUT/log_piso_v.txt 2>&1; grep -E "ERROR|Traceback" -A3 $OUT/log_piso_v.txt | head; echo "piso vertical listo ($(( $(date +%s) - t0 )) s)";; esac
case ",$PARTES," in *,unidades,*) $B -b -P scripts/maqueta.py -- escena=m3d/escena.json muebles=m3d/muebles salida=$OUT modo=unidades camaras=m3d/camaras.json res=$RESU muestras=$MU ${SOLO:+solo=$SOLO} > $OUT/log_unidades.txt 2>&1; grep -E "ERROR|Traceback" -A3 $OUT/log_unidades.txt | head; echo "apartamentos listos ($(( $(date +%s) - t0 )) s)";; esac
venv/bin/python -I scripts/exportar_web.py $OUT "$P/assets/maqueta/t1" | tail -4
[ -f scripts/plano_web.py ] && venv/bin/python -I scripts/plano_web.py | tail -2
echo "FIN ($(( $(date +%s) - t0 )) s)"

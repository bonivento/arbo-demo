#!/bin/zsh
# Doble clic para ver Costa Serrana en tu navegador (servidor local).
cd "$(dirname "$0")"
PUERTO=8944
while lsof -iTCP:$PUERTO -sTCP:LISTEN >/dev/null 2>&1; do PUERTO=$((PUERTO+1)); done
echo "Abriendo Costa Serrana en http://localhost:$PUERTO  (cierra esta ventana para detener)"
( sleep 1; open "http://localhost:$PUERTO/" ) &
python3 herramientas/servidor-local.py $PUERTO

#!/bin/zsh
# Arma dist/ con SOLO lo que se publica (sin el PDF confidencial ni herramientas internas).
# Uso:  ./herramientas/preparar-dist.sh          (producción: exige disponibilidad real)
#       ./herramientas/preparar-dist.sh --demo   (permite la disponibilidad de ejemplo)
set -e
cd "$(dirname "$0")/.."
if grep -q "disponibilidadDeEjemplo: true" datos.js && [ "$1" != "--demo" ]; then
  echo "✋ datos.js tiene disponibilidadDeEjemplo: true (estados inventados)."
  echo "   Carga la disponibilidad real y ponlo en false, o usa --demo para una versión de muestra."
  exit 1
fi
rm -rf dist && mkdir -p dist
cp index.html datos.js vercel.json _headers dist/
cat > dist/netlify.toml <<'TOML'
[build]
  publish = "."
TOML
cp -R css js vendor dist/
mkdir -p dist/assets/planos dist/assets/render
cp -R assets/marca assets/fotos assets/interiores dist/assets/
cp assets/planos/*.webp dist/assets/planos/
mkdir -p dist/assets/planos/render && cp assets/planos/render/*-a.webp assets/planos/render/escala.json dist/assets/planos/render/
[ -f assets/planos/render/cuartos.json ] && cp assets/planos/render/cuartos.json dist/assets/planos/render/
cp -R assets/render/oficial dist/assets/render/
# maqueta 3D de la Torre 1 (imágenes fijas + maqueta.json + cuadros de giro en t1/giro/ con giro.json); el plano solo si planoOriginal no está en false
if [ -d assets/maqueta ]; then
  if grep -q "planoOriginal: false" datos.js; then sinPlano=(--exclude='plano*'); else sinPlano=(); fi
  rsync -a "${sinPlano[@]}" --include='*/' --include='*.webp' --include='*.png' --include='*.json' --exclude='*' assets/maqueta/ dist/assets/maqueta/
fi
rsync -a --include='*/' --include='*.webp' --include='manifest.json' --exclude='*' assets/360/ dist/assets/360/
[ -d assets/video ] && rsync -a --include='*/' --include='*.mp4' --include='*.webm' --exclude='*' assets/video/ dist/assets/video/ || true
find dist -name '.DS_Store' -delete
if find dist -iname '*.pdf' | grep -q .; then echo "❌ Hay un PDF dentro de dist/. Abortado."; rm -rf dist; exit 1; fi
echo "Listo: $(du -sh dist | cut -f1) en dist/ — $(find dist -type f | wc -l | tr -d ' ') archivos"

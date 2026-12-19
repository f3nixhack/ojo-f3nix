#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "============================================================"
echo "  OJO F3NIX — Centro de Operaciones 3D y Ciberseguridad"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] No se encontró Node.js. Instalalo gratis desde https://nodejs.org/es"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Instalando dependencias por primera vez..."
  npm install
fi

if [ ! -f "dist/index.html" ]; then
  echo "[2/3] Compilando Ojo F3nix..."
  npm run build
fi

echo "[3/3] Iniciando Ojo F3nix en http://127.0.0.1:5179 ..."
(sleep 2 && (xdg-open "http://127.0.0.1:5179" 2>/dev/null || open "http://127.0.0.1:5179" 2>/dev/null || true)) &
npm run start

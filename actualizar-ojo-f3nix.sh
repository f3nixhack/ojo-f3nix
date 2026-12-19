#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "============================================================"
echo "  ACTUALIZADOR DE OJO F3NIX (GitHub -> PC Local)"
echo "============================================================"

git pull origin main
npm install
npm run build

echo "============================================================"
echo "  OJO F3NIX ACTUALIZADO! Abrilo con ./iniciar-ojo-f3nix.sh"
echo "============================================================"

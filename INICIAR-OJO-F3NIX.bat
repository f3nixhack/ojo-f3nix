@echo off
chcp 65001 >nul
title Ojo F3nix — Centro de Operaciones 3D y Ciberseguridad
cd /d "%~dp0"

echo ============================================================
echo   OJO F3NIX — Centro de Operaciones 3D y Ciberseguridad
echo   100%% Gratis · Stack $0 · En Español
echo ============================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] No se detecto Node.js instalado en esta PC.
  echo Descargalo gratis desde: https://nodejs.org/es
  echo Luego volve a hacer doble clic en este archivo.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Instalando dependencias por primera vez...
  call npm.cmd install
  if %errorlevel% neq 0 (
    echo [ERROR] Fallo la instalacion de dependencias.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] Compilando Ojo F3nix por primera vez...
  call npm.cmd run build
  if %errorlevel% neq 0 (
    echo [ERROR] Fallo la compilacion.
    pause
    exit /b 1
  )
)

echo [3/3] Iniciando Ojo F3nix en http://127.0.0.1:5179 ...
echo       Deja esta ventana abierta mientras uses la app.
echo.
start "" "http://127.0.0.1:5179"
call npm.cmd run start
pause

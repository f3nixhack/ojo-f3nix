@echo off
chcp 65001 >nul
title Actualizar Ojo F3nix desde GitHub
cd /d "%~dp0"

echo ============================================================
echo   ACTUALIZADOR DE OJO F3NIX (GitHub -> PC Local)
echo ============================================================
echo.

where git >nul 2>nul
if %errorlevel% neq 0 (
  echo [AVISO] No tenes Git instalado para actualizar automaticamente.
  echo Podes descargar la ultima version desde:
  echo https://github.com/f3nixhack/ojo-f3nix/releases
  echo.
  pause
  exit /b 1
)

echo [1/3] Descargando novedades desde GitHub...
git pull origin main
if %errorlevel% neq 0 (
  echo [ERROR] No se pudo descargar la actualizacion. Verifica tu conexion a Internet.
  pause
  exit /b 1
)

echo.
echo [2/3] Actualizando dependencias...
call npm.cmd install
if %errorlevel% neq 0 (
  echo [ERROR] Fallo npm install.
  pause
  exit /b 1
)

echo.
echo [3/3] Recompilando Ojo F3nix...
call npm.cmd run build
if %errorlevel% neq 0 (
  echo [ERROR] Fallo la compilacion.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   OJO F3NIX ACTUALIZADO CORRECTAMENTE!
echo   Ya podes abrirlo con INICIAR-OJO-F3NIX.bat
echo ============================================================
echo.
pause

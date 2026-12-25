@echo off
chcp 65001 >nul
title Deliveo EC
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Instala la version 22 desde https://nodejs.org y vuelve a abrir este archivo.
  pause
  exit /b 1
)
node servidor\deliveo.js iniciar %*
if errorlevel 1 pause

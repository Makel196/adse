@echo off
chcp 65001 >nul
setlocal
title ADSE - Telefon Prototip Onizleme
cd /d "%~dp0frontend"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js bulunamadi.
  pause
  exit /b 1
)
node scripts/preview.mjs
if errorlevel 1 pause

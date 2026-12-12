@echo off
chcp 65001 >nul
setlocal
title ADSE - Adil ve Sevgi
cd /d "%~dp0frontend" || exit /b 1
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurun.
  pause
  exit /b 1
)
if not exist "node_modules\esbuild\package.json" (
  echo ADSE ilk kullanim icin hazirlaniyor. Bu islem bir kez yapilir...
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo Kurulum tamamlanamadi. Internet baglantinizi kontrol edip tekrar deneyin.
    pause
    exit /b 1
  )
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts\setup-preview.ps1"
if errorlevel 1 echo Masaustu kisayolu olusturulamadi. Onizleme yine acilacak.
node scripts/launch-preview.mjs
if errorlevel 1 pause

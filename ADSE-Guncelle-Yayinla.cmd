@echo off
chcp 65001 >nul
setlocal
title ADSE - Dogrudan Guncelleme Yayinla
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Publish-ADSE.ps1"
set "ADSE_EXIT=%ERRORLEVEL%"
echo.
pause
exit /b %ADSE_EXIT%

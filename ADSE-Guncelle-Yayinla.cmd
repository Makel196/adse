@echo off
chcp 65001 >nul
setlocal
title ADSE - Guncelleme Yayinla
cd /d "%~dp0"

echo ============================================
echo   ADSE - Telefonlara Guncelleme Yayinla
echo ============================================
echo.

git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo [!] Henuz bir GitHub deposu ^(origin^) bagli degil.
  echo Once GitHub'da bir repo acip su komutu calistirin:
  echo   git remote add origin https://github.com/KULLANICI/REPO.git
  echo.
  pause
  exit /b 1
)

echo [1/3] Frontend test ve derleme kontrolu yapiliyor...
cd /d "%~dp0frontend"
call npm run typecheck
if errorlevel 1 (
  echo [!] TypeScript hatasi bulundu, yayin iptal edildi.
  pause
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo [!] Build basarisiz oldu.
  pause
  exit /b 1
)

cd /d "%~dp0"
set /p MSG=Guncelleme aciklamasi yazin (bos birakirsaniz otomatik mesaj): 
if "%MSG%"=="" set MSG=Uygulama guncellemesi

echo [2/3] Degisiklikler kaydediliyor...
git add .
git commit -m "%MSG%"

echo [3/3] GitHub'a gonderiliyor...
git push origin main
if errorlevel 1 (
  echo [!] Git push basarisiz oldu. Git kimlik bilgilerinizi kontrol edin.
  pause
  exit /b 1
)

echo.
echo [+] Tamamlandi! GitHub Actions yaklasik 1 dakikada yeni surumu
echo     telefonlara otomatik olarak ulastiracaktir.
pause

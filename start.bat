@echo off
chcp 65001 >nul
title TOEIC Master - Local Server
cd /d "%~dp0"

set PORT=8080
echo ===================================================
echo   TOEIC Master - Flashcards & ETS 2022 (10 De)
echo ===================================================
echo.
echo   Mo tren may tinh : http://localhost:%PORT%
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do (
    echo   Mo tren iPad/DT  : http://%%b:%PORT%
  )
)
echo.
echo   (Giu cua so nay mo khi dang hoc. Nhan Ctrl+C de tat.)
echo ===================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  python -m http.server %PORT%
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  py -m http.server %PORT%
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  npx --yes serve -l %PORT% .
  goto :eof
)

echo Khong tim thay Python hoac Node.js! Hay cai Python 3 de chay local server.
pause

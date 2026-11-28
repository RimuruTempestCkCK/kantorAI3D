@echo off
title Kantor AI - Server
echo.
echo ============================================
echo   KANTOR AI - Studio Roni
echo   Server sedang berjalan...
echo ============================================
echo.
echo Buka browser dan pergi ke:
echo   http://127.0.0.1:8000
echo.
echo Login dengan:
echo   Email    : admin@aioffice.local
echo   Password : admin123
echo.
echo JANGAN TUTUP JENDELA INI selama pakai aplikasi!
echo.
cd /d "%~dp0"
php -S 127.0.0.1:8000
pause

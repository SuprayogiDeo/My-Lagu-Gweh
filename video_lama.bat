@echo off
cd /d "%~dp0"
git pull --rebase --autostash
if errorlevel 1 goto gagal
python video_lama.py
if errorlevel 1 goto gagal
pause
exit /b

:gagal
echo.
echo GAGAL. Foto pesan di atas lalu kirim.
pause

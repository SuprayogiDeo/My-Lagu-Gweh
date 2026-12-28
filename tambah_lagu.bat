@echo off
cd /d "%~dp0"

echo [1/5] Menyimpan daftar lagu...
git add daftar_lagu.txt
git diff --cached --quiet || git commit -m "Tambah lagu"

echo [2/5] Mengambil versi terbaru...
git pull --rebase --autostash -X theirs
if errorlevel 1 goto gagal
call :siapkan Laguku-Musik
if errorlevel 1 goto gagal
call :siapkan Laguku-Musik-2
if errorlevel 1 goto gagal

echo [3/5] Mengunduh lagu baru (MP3 dan video)...
python auto_github.py
if errorlevel 1 goto gagal

echo [4/5] Mengirim lagu ke repo gudang...
call :kirim Laguku-Musik
if errorlevel 1 goto gagal
call :kirim Laguku-Musik-2
if errorlevel 1 goto gagal

echo [5/5] Mengirim daftar ke GitHub...
if not exist lirik mkdir lirik
git add daftar_lagu.txt sampul bank.json video.json lirik
git diff --cached --quiet || git commit -m "Update lagu otomatis"
git pull --rebase --autostash -X theirs
if errorlevel 1 goto gagal
git push
if errorlevel 1 goto gagal

echo.
echo SELESAI.
pause
exit /b

:siapkan
if not exist "_gudang\%1\.git" (
  git clone https://github.com/SuprayogiDeo/%1.git "_gudang\%1"
) else (
  git -C "_gudang\%1" pull --rebase --autostash
)
exit /b %errorlevel%

:kirim
if exist "_gudang\%1\musik\*.mp3" git -C "_gudang\%1" add "musik/*.mp3"
git -C "_gudang\%1" diff --cached --quiet || git -C "_gudang\%1" commit -m "Tambah lagu"
git -C "_gudang\%1" push
exit /b %errorlevel%

:gagal
echo.
echo GAGAL. Foto pesan di atas lalu kirim.
pause

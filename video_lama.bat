@echo off
setlocal
cd /d "%~dp0"

echo [1/4] Mengambil versi terbaru repository...
git pull --rebase --autostash
if errorlevel 1 goto gagal

echo [2/4] Memeriksa Python 3.10 atau lebih baru...
python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>&1
if errorlevel 1 (
  echo Python 3.10 atau lebih baru belum tersedia.
  echo Instal Python 3.10+ lalu pastikan perintah python dapat digunakan.
  goto gagal
)

echo [3/4] Memeriksa yt-dlp dan rclone...
python -c "import yt_dlp" >nul 2>&1
if errorlevel 1 (
  echo Paket yt-dlp belum terpasang. Jalankan:
  echo python -m pip install --upgrade yt-dlp
  goto gagal
)
if not exist "rclone.exe" (
  echo rclone.exe tidak ditemukan di folder utama repository.
  echo Letakkan rclone.exe di folder yang sama dengan video_lama.py.
  goto gagal
)
where ffmpeg >nul 2>&1
if errorlevel 1 if not exist "ffmpeg.exe" (
  echo FFmpeg tidak ditemukan.
  echo Instal FFmpeg dan tambahkan ke PATH, atau letakkan ffmpeg.exe di folder repository.
  goto gagal
)

echo [4/4] Memproses antrean video lama...
python video_lama.py
if errorlevel 1 goto gagal

echo.
echo Skrip selesai. Periksa video_lama_report.txt untuk status sisanya.
pause
exit /b 0

:gagal
echo.
echo Proses belum selesai. Baca pesan di atas, perbaiki prasyaratnya,
echo lalu jalankan video_lama.bat lagi. File sementara tidak dihapus.
pause
exit /b 1

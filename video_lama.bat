@echo off
setlocal
cd /d "%~dp0"

echo [1/7] Mengambil versi terbaru repository...
git pull --rebase --autostash
if errorlevel 1 goto gagal

echo [2/7] Memeriksa Python 3.11 atau lebih baru...
python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
if errorlevel 1 (
  echo Python 3.11 atau lebih baru belum tersedia.
  echo yt-dlp terbaru sudah tidak mendukung Python 3.10.
  echo Instal Python 3.11+ lalu pastikan perintah python mengarah ke versi tersebut.
  goto gagal
)

echo [3/7] Memperbarui yt-dlp, EJS, dan PO Token Provider...
python -m pip install --upgrade "yt-dlp[default]" "bgutil-ytdlp-pot-provider==2.0.2"
if errorlevel 1 (
  echo Paket yt-dlp atau PO Token Provider gagal dipasang.
  goto gagal
)
python -c "import yt_dlp; from yt_dlp_plugins.extractor.getpot_bgutil import __version__; assert __version__ == '2.0.2'; print('yt-dlp:', yt_dlp.version.__version__, '| bgutil:', __version__)"
if errorlevel 1 (
  echo PO Token Provider tidak dapat dimuat oleh Python aktif.
  goto gagal
)

echo [4/7] Memastikan Deno 2.4.3 atau lebih baru...
set "DENO_HOME=%USERPROFILE%\.deno\bin"
if exist "%DENO_HOME%\deno.exe" set "PATH=%DENO_HOME%;%PATH%"
where deno >nul 2>&1
if errorlevel 1 (
  echo Deno belum ada. Memasang Deno resmi untuk akun Windows ini...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; irm https://deno.land/install.ps1 | iex"
  if errorlevel 1 goto gagal
  if exist "%DENO_HOME%\deno.exe" set "PATH=%DENO_HOME%;%PATH%"
)
python -c "import re,subprocess,sys; s=subprocess.check_output(['deno','--version'],text=True); m=re.search(r'deno\s+(\d+)\.(\d+)\.(\d+)',s); sys.exit(0 if m and tuple(map(int,m.groups())) >= (2,4,3) else 1)"
if errorlevel 1 (
  echo Deno terlalu lama atau gagal dipasang. Memperbarui Deno...
  deno upgrade
  if errorlevel 1 goto gagal
  python -c "import re,subprocess,sys; s=subprocess.check_output(['deno','--version'],text=True); m=re.search(r'deno\s+(\d+)\.(\d+)\.(\d+)',s); sys.exit(0 if m and tuple(map(int,m.groups())) >= (2,4,3) else 1)"
  if errorlevel 1 goto gagal
)
deno --version

echo [5/7] Menyiapkan mesin PO Token lokal...
if not exist "%USERPROFILE%\bgutil-ytdlp-pot-provider\server\src\generate_once.ts" (
  if exist "%USERPROFILE%\bgutil-ytdlp-pot-provider" (
    echo Folder provider sudah ada tetapi tidak lengkap:
    echo %USERPROFILE%\bgutil-ytdlp-pot-provider
    echo Ubah nama folder tersebut lalu jalankan file ini kembali.
    goto gagal
  )
  git clone --depth 1 --single-branch --branch 2.0.2 https://github.com/Brainicism/bgutil-ytdlp-pot-provider.git "%USERPROFILE%\bgutil-ytdlp-pot-provider"
  if errorlevel 1 goto gagal
)
pushd "%USERPROFILE%\bgutil-ytdlp-pot-provider\server"
deno install --allow-scripts=npm:canvas --frozen
if errorlevel 1 (
  popd
  echo Komponen BgUtils gagal dipasang. Periksa koneksi internet dan coba lagi.
  goto gagal
)
popd
echo PO Token Provider 2.0.2 dan skrip Deno siap.

echo [6/7] Memeriksa Rclone dan FFmpeg...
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

echo [7/7] Memproses antrean video dengan mweb + PO Token...
echo Jika provider berhasil digunakan, log yt-dlp menampilkan "Generating a gvs PO Token".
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

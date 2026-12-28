# Backfill video CuTube untuk lagu yang sudah ada

Dokumen ini menjelaskan cara mengisi video untuk lagu di `bank.json` yang belum mempunyai pasangan di `video.json`.

## Kondisi awal yang diaudit

- Lagu di `bank.json`: 233
- Video di `video.json`: 172
- Lagu yang belum mempunyai pasangan video: 61

Daftar awal ada di [video_lama_report.txt](video_lama_report.txt). Angka pada laporan akan berubah otomatis setelah skrip dijalankan dan katalog diperbarui.

## Persyaratan komputer

Jalankan proses ini di komputer yang menyimpan clone repository WAVERA dan memiliki:

- Python 3.11 atau lebih baru.
- Paket Python `yt-dlp[default]` (diperbarui otomatis oleh `video_lama.bat`).
- Deno 2.3.0 atau lebih baru di `PATH` untuk menjalankan JavaScript challenge solver YouTube (disarankan).
- `rclone.exe` di folder utama repository.
- FFmpeg tersedia melalui PATH (`ffmpeg`) atau `ffmpeg.exe` di folder utama repository.
- Konfigurasi Rclone dengan remote `gdrive1`, `gdrive2`, dan/atau `gdrive3`, yang sudah bisa mengakses Google Drive.

Untuk backfill video dari lagu lama, FFmpeg diperlukan bila YouTube menyediakan stream video dan audio terpisah; yt-dlp menggabungkannya menjadi MP4. MP3 lagu yang sudah ada tidak diubah. Skrip hanya mencari dan mengunduh MP4, lalu mengunggah MP4 tersebut ke Google Drive.

## Cara menjalankan

1. Pastikan clone repository `My-Lagu-Gweh` berada di komputer yang memiliki konfigurasi Rclone.
2. Buka folder repository tersebut.
3. Klik dua kali `video_lama.bat`.
4. Biarkan skrip memeriksa daftar lagu, mencari kandidat YouTube, mengunduh MP4, dan mengunggahnya ke folder `Video_Laguku` pada remote Drive yang tersedia.
5. Skrip akan memperbarui `yt-dlp` beserta komponen EJS, lalu memproses antrean dengan urutan pemulihan upload, lagu pending, dan retry kegagalan.
6. Setelah satu batch selesai, skrip akan memperbarui `video.json` dan `video_lama_report.txt`, lalu mencoba mengirim keduanya ke GitHub.

Jangan memindahkan `rclone.exe` ke folder lain. File konfigurasi Rclone harus tersedia bagi proses Rclone di komputer tersebut.

## Aman dihentikan dan dilanjutkan

Tekan `Ctrl+C` untuk menghentikan proses. MP4 dan metadata yang belum selesai akan dipertahankan. Jalankan `video_lama.bat` kembali untuk melanjutkan.

- Unduhan yang belum selesai dapat dilanjutkan oleh yt-dlp.
- Jika upload Drive gagal, MP4 dan sidecar tetap disimpan.
- Jika file sudah berhasil diunggah tetapi katalog belum sempat ditulis, file ID di sidecar akan digunakan untuk memulihkan pencatatan tanpa upload ulang.
- Skrip tidak menghapus MP3 di folder musik, tidak mengubah `bank.json`, dan tidak mengubah lirik.

File lokal sementara berada di `temp_video/lama/`. Jangan menghapus folder tersebut ketika masih ada status tertunda.

## Status laporan

- `uploaded`: video sudah diunggah dan dicatat di `video.json`.
- `search_failed`: YouTube tidak dapat ditelusuri saat proses berlangsung; boleh dicoba lagi.
- `download_failed`: kandidat sudah dipilih tetapi MP4 gagal diunduh; file parsial dipertahankan.
- `upload_pending`: MP4 sudah tersedia tetapi upload Drive gagal; jalankan ulang setelah koneksi/kuota pulih.
- `catalog_pending`: upload sudah berhasil, tetapi pencatatan katalog belum selesai; jalankan ulang untuk memulihkan dari sidecar.
- `needs_review`: hasil yang ditemukan belum cukup meyakinkan berdasarkan judul dan artis. Skrip sengaja tidak mengunduh kandidat yang berisiko salah dan tidak akan mengulang pencarian otomatis sampai URL manual disetujui.
- `id_conflict`: YouTube ID sudah dipakai oleh entri lain dan tidak akan didaftarkan ulang secara diam-diam.

Skrip menampilkan kandidat, skor, dan alasan penolakan untuk status yang perlu diperiksa. Lagu dengan status `needs_review` harus dicocokkan manual sebelum dimasukkan ke katalog.

### Menyetujui kandidat secara manual

Untuk lagu berstatus `needs_review`:

1. Buka URL kandidat yang tercantum di `video_lama_report.txt`.
2. Pastikan video tersebut benar-benar lagu dan versi yang dimaksud.
3. Salin `video_lama_overrides.example.json` menjadi `video_lama_overrides.json` di folder utama repository.
4. Tambahkan objek dengan nama artis dan judul **persis seperti di bank.json**, beserta URL YouTube yang sudah diperiksa:

```json
[
  {
    "artist": "Nama artis sesuai bank.json",
    "title": "Judul lagu sesuai bank.json",
    "youtube_url": "https://www.youtube.com/watch?v=ID_VIDEO"
  }
]
```

5. Jalankan `video_lama.bat` lagi. Skrip akan mengunduh URL yang disetujui secara eksplisit, bukan memilih kandidat otomatis.

File `video_lama_overrides.json` bersifat lokal dan diabaikan Git; file contoh tetap ada di repository. Jangan menambahkan URL sebelum memastikan versi lagu dan artisnya benar.

## Setelah selesai

Periksa [video_lama_report.txt](video_lama_report.txt). Jumlah lagu yang belum selesai harus berkurang seiring bertambahnya entri video yang valid. Pastikan setiap entri baru memiliki `youtube_id` dan `gdrive_id` sebelum video dinyatakan tersedia di CuTube.

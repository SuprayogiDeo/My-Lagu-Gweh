# CuTube — menyiapkan streaming MP4

## Mengapa perlu Worker?

File video di Google Drive sudah mendukung HTTP byte-range (206 Partial Content dan Accept-Ranges: bytes). Namun, endpoint unduhan Drive mengirim Content-Disposition: attachment; uji browser menunjukkan URL Drive mentah tidak dapat dipakai sebagai sumber langsung pemutar HTML5.

Cloudflare Worker di sini bertindak sebagai proxy streaming tipis. Worker meneruskan header Range ke Drive, mengalirkan response tanpa mengunduh seluruh file ke memori, lalu menyajikannya sebagai video/mp4 dengan Content-Disposition: inline. Daftar ID juga dibatasi pada video yang tercantum di video.json.

Worker belum dipakai oleh CuTube sampai URL publik Worker dimasukkan ke konfigurasi frontend. Sampai langkah itu selesai, pemutar CuTube saat ini tetap menggunakan iframe Drive.

## Yang perlu dilakukan

1. Buat atau masuk ke akun Cloudflare: https://dash.cloudflare.com/sign-up
2. Buka Workers & Pages di dashboard.
3. Pilih Create application → Create Worker → beri nama wavera-cutube-stream, lalu deploy Worker awal.
4. Setelah Worker dibuat, buka Edit code / Quick Edit.
5. Ganti isi editor dengan seluruh isi file .cloudflare/cutube-stream-worker.mjs:
   https://github.com/SuprayogiDeo/My-Lagu-Gweh/blob/main/.cloudflare/cutube-stream-worker.mjs
   Lalu pilih Deploy.
6. Pastikan alamat workers.dev aktif. Cloudflare akan memberi alamat sejenis:
   https://wavera-cutube-stream.NAMA-SUBDOMAIN-KAMU.workers.dev
7. Buka alamat tersebut dengan akhiran /health. Hasil yang benar adalah JSON berisi "ok": true.
8. Kirim alamat publik Worker saja ke chat ini. Jangan kirim password, cookie Google, Cloudflare API token, atau kredensial lainnya.

Panduan resmi Cloudflare: https://developers.cloudflare.com/workers/get-started/dashboard/

## Uji setelah Worker aktif

Saya akan menghubungkan URL Worker ke CuTube, kemudian menjalankan pengujian berikut terhadap file Google Drive asli:

- metadata MP4 terbaca oleh elemen HTML5;
- pemutaran dimulai tanpa mengunduh seluruh video;
- permintaan Range menghasilkan 206 Partial Content;
- seek maju/mundur berhasil;
- buffering, pause, dan resume terdeteksi;
- event ended berpindah ke video berikutnya secara otomatis;
- tampilan desktop, tablet, dan HP tetap sama.

## Catatan penggunaan

Workers Free saat ini mencakup 100.000 request per hari dengan batas CPU 10 ms per invocation. Setiap permintaan range video dihitung sebagai request Worker, jadi jumlah request bisa lebih besar daripada jumlah lagu yang diputar. Pantau penggunaan di dashboard Cloudflare. Rincian terbaru:
https://developers.cloudflare.com/workers/platform/limits/

Worker hanya mem-proxy file MP4 yang ID-nya ada di katalog WAVERA. Video harus sudah dapat diakses oleh siapa pun yang memiliki tautan Drive. Worker tidak mengubah, memindahkan, atau mengunggah ulang file di Google Drive.

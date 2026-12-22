import json
import os
import yt_dlp

FOLDER_MUSIK = "musik"
FILE_KATALOG = "bank.json"

os.makedirs(FOLDER_MUSIK, exist_ok=True)

print("Masukkan link YouTube (atau langsung ketik 'mulai' untuk mendata lagu yang sudah ada):")

links = []
while True:
    baris = input().strip()
    if baris.lower() == "mulai":
        break
    if baris:
        links.extend(baris.split())

if links:
    opsi = {
        "format": "bestaudio/best",
        "noplaylist": True,
        "ignoreerrors": True,
        "download_archive": "sudah_diunduh.txt",
        "sleep_interval": 5,
        "max_sleep_interval": 10,
        "outtmpl": f"{FOLDER_MUSIK}/%(title)s.%(ext)s",
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }
        ],
    }
    with yt_dlp.YoutubeDL(opsi) as ydl:
        ydl.download(links)

daftar_lagu = []
lama = {}
if os.path.exists(FILE_KATALOG):
    with open(FILE_KATALOG, encoding="utf-8") as f:
        lama = {x["url"]: x for x in json.load(f)}
for nama_file in sorted(os.listdir(FOLDER_MUSIK)):
    if nama_file.lower().endswith(".mp3"):
        url = f"{FOLDER_MUSIK}/{nama_file}"
        daftar_lagu.append(lama.get(url) or {
            "title": os.path.splitext(nama_file)[0],
            "url": f"{FOLDER_MUSIK}/{nama_file}"
        })

with open(FILE_KATALOG, "w", encoding="utf-8") as f:
    json.dump(daftar_lagu, f, ensure_ascii=False, indent=2)

print(f"\nBerhasil! Total ada {len(daftar_lagu)} lagu di dalam Bank Musik.")

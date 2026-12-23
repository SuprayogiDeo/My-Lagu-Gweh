import hashlib
import json
import os
import re
import time
import unicodedata
import urllib.parse
import urllib.request
import yt_dlp

FOLDER_MUSIK = "musik"
FOLDER_SAMPUL = "sampul"
FILE_KATALOG = "bank.json"
FILE_INPUT = "daftar_lagu.txt"

os.makedirs(FOLDER_MUSIK, exist_ok=True)
os.makedirs(FOLDER_SAMPUL, exist_ok=True)

def bersihkan_nama(teks: str) -> str:
    return re.sub(r'[\\/*?:"<>|]', "", teks).strip()

def polos(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s).lower())

def cari_sampul_itunes(judul: str, artis: str):
    q = urllib.parse.urlencode({"term": f"{artis} {judul}", "entity": "song", "limit": 10})
    with urllib.request.urlopen("https://itunes.apple.com/search?" + q, timeout=20) as r:
        for x in json.load(r)["results"]:
            if polos(artis.split(",")[0]) in polos(x["artistName"]) and polos(judul) in polos(x["trackName"]):
                return x["artworkUrl100"].replace("100x100", "500x500")
    return None

# Muat katalog bank.json yang sudah ada agar data 26 lagu lama tidak berubah
data_lama = json.load(open(FILE_KATALOG, encoding="utf-8")) if os.path.exists(FILE_KATALOG) else []
katalog_map = {item["url"]: item for item in data_lama}

daftar_judul = [b.strip() for b in open(FILE_INPUT, encoding="utf-8") if b.strip()] if os.path.exists(FILE_INPUT) else []

for query in daftar_judul:
    nama_aman = bersihkan_nama(query)
    rel_mp3 = f"{FOLDER_MUSIK}/{nama_aman}.mp3"

    # 1. Unduh MP3 jika belum ada
    if not os.path.exists(rel_mp3):
        opsi = {
            "format": "bestaudio/best",
            "default_search": "ytsearch1",
            "noplaylist": True,
            "ignoreerrors": True,
            "sleep_interval": 5,
            "max_sleep_interval": 10,
            "outtmpl": os.path.join(FOLDER_MUSIK, f"{nama_aman}.%(ext)s"),
            "postprocessors": [
                {"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}
            ],
        }
        with yt_dlp.YoutubeDL(opsi) as ydl:
            ydl.download([query])

    # 2. Daftarkan ke bank.json + ambil sampul resmi 500x500 (lirik otomatis diambil app.js via lrclib)
    if os.path.exists(rel_mp3):
        item = katalog_map.get(rel_mp3, {"url": rel_mp3})
        if "artist" not in item or "title" not in item:
            artis, _, judul = query.replace(" – ", " - ").partition(" - ")
            if not judul:
                artis, judul = "", artis
            item["title"] = judul.strip()
            item["artist"] = artis.strip()

        if not item.get("cover") and item["artist"]:
            file_sampul = f"{FOLDER_SAMPUL}/{hashlib.md5(rel_mp3.encode()).hexdigest()[:10]}.jpg"
            try:
                url_cover = cari_sampul_itunes(item["title"], item["artist"])
                if url_cover:
                    urllib.request.urlretrieve(url_cover, file_sampul)
                    item["cover"] = file_sampul
            except Exception as e:
                print("Gagal sampul:", item["title"], e)
            time.sleep(2)

        katalog_map[rel_mp3] = item

# Pastikan file MP3 lama yang ada di folder musik tetap masuk katalog
for nama_file in sorted(os.listdir(FOLDER_MUSIK)):
    if nama_file.lower().endswith(".mp3"):
        rel_mp3 = f"{FOLDER_MUSIK}/{nama_file}"
        if rel_mp3 not in katalog_map:
            katalog_map[rel_mp3] = {"title": os.path.splitext(nama_file)[0], "url": rel_mp3}

hasil_akhir = sorted(katalog_map.values(), key=lambda x: x.get("title", "").lower())
json.dump(hasil_akhir, open(FILE_KATALOG, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(f"Selesai! Total {len(hasil_akhir)} lagu di {FILE_KATALOG}.")

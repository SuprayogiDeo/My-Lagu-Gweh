import hashlib
import json
import os
import re
import shutil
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

# Lagu baru disimpan ke repo gudang (repo utama hampir penuh). Tambah nama di sini bila perlu repo lagi.
GUDANG = ["Laguku-Musik", "Laguku-Musik-2"]
BATAS = 900 * 1024 * 1024  # batas situs GitHub Pages 1 GB, sisakan ruang

def isi_folder(d):
    return sum(os.path.getsize(os.path.join(a, f)) for a, _, fs in os.walk(d) if ".git" not in a.split(os.sep) for f in fs)

def simpan_ke_gudang(rel_mp3):
    nama = os.path.basename(rel_mp3)
    for repo in GUDANG:
        akar = os.path.join("_gudang", repo)
        if os.path.isdir(akar) and isi_folder(akar) + os.path.getsize(rel_mp3) <= BATAS:
            os.makedirs(os.path.join(akar, "musik"), exist_ok=True)
            shutil.move(rel_mp3, os.path.join(akar, "musik", nama))
            return f"/{repo}/musik/{nama}"
    os.remove(rel_mp3)
    print("SEMUA GUDANG PENUH, lagu dilewati:", nama)
    return None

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

# tanpa folder gudang, lagu baru tidak punya tempat: berhenti sebelum mengunduh
if not any(os.path.isdir(os.path.join("_gudang", r)) for r in GUDANG):
    raise SystemExit("Folder _gudang belum ada. Jalankan lewat tambah_lagu.bat versi baru.")

for query in daftar_judul:
    nama_aman = bersihkan_nama(query)
    rel_mp3 = f"{FOLDER_MUSIK}/{nama_aman}.mp3"

    # sudah ada di katalog (repo mana pun): jangan unduh lagi
    if any(u.split("/")[-1] == f"{nama_aman}.mp3" for u in katalog_map):
        lama = next(u for u in katalog_map if u.split("/")[-1] == f"{nama_aman}.mp3")
        item = katalog_map[lama]
        if item.get("cover") or not item.get("artist"):
            continue
        rel_mp3, baru = lama, False
    else:
        baru = True

    # 1. Unduh MP3 jika belum ada
    if baru and not os.path.exists(rel_mp3):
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
    if baru and os.path.exists(rel_mp3):
        rel_mp3 = simpan_ke_gudang(rel_mp3)
        if rel_mp3 is None:
            continue
        baru = False
        item = None
    elif baru:
        continue  # unduhan gagal

    if True:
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

# nama album untuk halaman album di aplikasi (paling banyak 20 lagu per jalan)
try:
    import isi_album
    isi_album.isi(FILE_KATALOG, batas=20)
    isi_album.isi_populer(FILE_KATALOG, batas=20)
except Exception as e:
    print("Gagal isi album:", e)

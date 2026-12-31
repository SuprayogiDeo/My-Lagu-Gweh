import hashlib
import json
import os
import re
import shutil
import subprocess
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

# Video lagu baru: MP4 diunduh sekali, MP3-nya dibuat dari situ, lalu MP4 diunggah ke Drive (CuTube).
# MP4 yang belum terunggah menunggu di sini dan dicoba lagi pada proses berikutnya.
FOLDER_VIDEO_LAGU = os.path.join("temp_video", "lagu")
FILE_VIDEO = "video.json"

def unduh_video(query, nama_aman, rel_mp3):
    """Unduh MP4 lalu buat MP3 darinya. False bila gagal (lagu diunduh audio saja)."""
    ffmpeg = shutil.which("ffmpeg") or ("ffmpeg.exe" if os.path.isfile("ffmpeg.exe") else None)
    if not ffmpeg:
        print("FFmpeg tidak ditemukan, video dilewati.")
        return False
    os.makedirs(FOLDER_VIDEO_LAGU, exist_ok=True)
    mp4 = os.path.join(FOLDER_VIDEO_LAGU, nama_aman + ".mp4")
    opsi = {
        # H.264 (avc1) dulu supaya iPhone lama bisa memutar; AV1/VP9 hanya cadangan
        "format": "bestvideo[height<=720][vcodec^=avc1]+bestaudio[ext=m4a]/best[height<=720][vcodec^=avc1][ext=mp4]/bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]",
        "merge_output_format": "mp4",
        "default_search": "ytsearch1",
        "noplaylist": True,
        "ignoreerrors": True,
        "sleep_interval": 5,
        "max_sleep_interval": 10,
        "outtmpl": os.path.join(FOLDER_VIDEO_LAGU, nama_aman.replace("%", "%%") + ".%(ext)s"),
    }
    try:
        with yt_dlp.YoutubeDL(opsi) as ydl:
            info = ydl.extract_info(query, download=True)
        if info and "entries" in info:
            info = next((x for x in info["entries"] if x), None)
    except Exception as e:
        print("Gagal mengunduh video:", query, e)
        return False
    if not info or not os.path.isfile(mp4):
        return False
    sementara = mp4[:-4] + ".mp3"
    hasil = subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", mp4, "-vn",
        "-codec:a", "libmp3lame", "-b:a", "192k", sementara])
    if hasil.returncode != 0 or not os.path.isfile(sementara):
        os.remove(mp4)
        return False
    os.replace(sementara, rel_mp3)
    with open(mp4[:-4] + ".json", "w", encoding="utf-8") as f:
        json.dump({"query": query, "id": info.get("id"), "duration": info.get("duration")}, f)
    return True

def unggah_video_menunggu():
    if not os.path.isdir(FOLDER_VIDEO_LAGU):
        return
    antre = sorted(f for f in os.listdir(FOLDER_VIDEO_LAGU) if f.endswith(".mp4"))
    if not antre:
        return
    try:
        import isi_bank
        daftar = isi_bank.muat_video()
    except Exception as e:
        print("Video belum diunggah:", e)
        return
    for nama in antre:
        mp4 = os.path.join(FOLDER_VIDEO_LAGU, nama)
        catatan = mp4[:-4] + ".json"
        try:
            with open(catatan, encoding="utf-8") as f:
                info = json.load(f)
            if not any(v.get("youtube_id") == info["id"] for v in daftar):
                file_id = isi_bank.unggah_video(isi_bank.Path(mp4).resolve(), info)
                artis, _, judul = info["query"].replace(" – ", " - ").partition(" - ")
                if not judul:
                    artis, judul = "", artis
                daftar.append({"title": judul.strip(), "artist": artis.strip(), "youtube_id": info["id"],
                               "gdrive_id": file_id, "video_duration": info.get("duration")})
                isi_bank.simpan_video(daftar)
                print("  Video masuk CuTube:", info["query"])
            os.remove(mp4)
            os.remove(catatan)
        except Exception as e:
            print(f"Video menunggu di {FOLDER_VIDEO_LAGU} (dicoba lagi nanti): {nama}: {e}")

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

def simpan_lirik(query, nama_aman, rel_mp3):
    """Simpan lirik bertiming ke lirik/. Hanya versi yang durasinya cocok (selisih <= 3 detik)."""
    tujuan = os.path.join("lirik", nama_aman + ".txt")
    artis, pisah, judul = query.replace(" – ", " - ").partition(" - ")
    if not pisah or os.path.exists(tujuan):
        return
    durasi = os.path.getsize(rel_mp3) * 8 / 192000  # MP3 selalu 192 kbps
    q = urllib.parse.urlencode({"track_name": judul.strip(), "artist_name": artis.strip()})
    try:
        minta = urllib.request.Request("https://lrclib.net/api/search?" + q, headers={"User-Agent": "WAVERA"})
        with urllib.request.urlopen(minta, timeout=20) as r:
            hasil = [x for x in json.load(r) if x.get("syncedLyrics") and abs((x.get("duration") or 0) - durasi) <= 3]
        if not hasil:
            print("  Lirik yang cocok belum ada:", query)
            return
        os.makedirs("lirik", exist_ok=True)
        with open(tujuan, "w", encoding="utf-8") as f:
            f.write(min(hasil, key=lambda x: abs(x["duration"] - durasi))["syncedLyrics"] + "\n")
        print("  Lirik tersimpan:", query)
    except Exception as e:
        print("Gagal lirik:", query, e)

# Muat katalog bank.json yang sudah ada agar data 26 lagu lama tidak berubah
data_lama = json.load(open(FILE_KATALOG, encoding="utf-8")) if os.path.exists(FILE_KATALOG) else []
katalog_map = {item["url"]: item for item in data_lama}

daftar_judul = [b.strip() for b in open(FILE_INPUT, encoding="utf-8") if b.strip()] if os.path.exists(FILE_INPUT) else []

# tanpa folder gudang, lagu baru tidak punya tempat: berhenti sebelum mengunduh
if not any(os.path.isdir(os.path.join("_gudang", r)) for r in GUDANG):
    raise SystemExit("Folder _gudang belum ada. Jalankan lewat tambah_lagu.bat versi baru.")

for baris in daftar_judul:
    # "Artis - Judul | https://youtu.be/...": versi di link itu yang diunduh
    query, _, tautan = (x.strip() for x in baris.partition("|"))
    sumber = tautan if tautan.startswith(("https://", "http://")) else query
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
    if baru and not os.path.exists(rel_mp3) and not unduh_video(sumber, nama_aman, rel_mp3):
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
            ydl.download([sumber])

    # 2. Daftarkan ke bank.json + ambil sampul resmi 500x500 (lirik disimpan di atas)
    if baru and os.path.exists(rel_mp3):
        simpan_lirik(query, nama_aman, rel_mp3)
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

unggah_video_menunggu()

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

import json
import math
import os
import re
import subprocess
import unicodedata
from pathlib import Path

import yt_dlp

# Semua path relatif terhadap lokasi isi_bank.py, bukan working directory terminal.
ROOT = Path(__file__).resolve().parent
FOLDER_MUSIK = ROOT / "musik"
FOLDER_VIDEO = ROOT / "temp_video"
FILE_KATALOG = ROOT / "bank.json"
FILE_ARSIP_AUDIO = ROOT / "sudah_diunduh.txt"
RCLONE = ROOT / "rclone.exe"

REMOTES = ("gdrive1", "gdrive2", "gdrive3")
FOLDER_DRIVE = "Video_Laguku"
BATAS_MINIMUM_BEBAS = 1024 ** 3  # 1 GiB
FORMAT_VIDEO = (
    "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/"
    "best[height<=720][ext=mp4]"
)

FOLDER_MUSIK.mkdir(parents=True, exist_ok=True)
FOLDER_VIDEO.mkdir(parents=True, exist_ok=True)


def muat_bank():
    if not FILE_KATALOG.exists():
        return []
    try:
        with FILE_KATALOG.open("r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, list):
            raise ValueError("bank.json harus berisi array JSON.")
        return data
    except (json.JSONDecodeError, OSError, ValueError) as e:
        raise RuntimeError(f"Gagal membaca {FILE_KATALOG.name}: {e}") from e


def simpan_bank(daftar):
    """Simpan secara atomik agar bank.json tidak rusak bila proses terhenti."""
    sementara = FILE_KATALOG.with_suffix(".json.tmp")
    with sementara.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(daftar, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(sementara, FILE_KATALOG)


def normalisasi(teks):
    teks = unicodedata.normalize("NFKD", str(teks or ""))
    teks = "".join(c for c in teks if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "", teks.casefold())


def cari_lagu_yang_cocok(info, daftar):
    """
    Cocokkan judul YouTube dengan title atau nama file MP3 di bank.json.
    Kecocokan harus cukup kuat dan unik supaya ID video tidak masuk ke lagu salah.
    """
    judul_video = normalisasi(info.get("track") or info.get("title") or info.get("fulltitle"))
    judul_panjang = normalisasi(info.get("title") or info.get("fulltitle"))
    artis_video = normalisasi(
        info.get("artist") or info.get("creator") or info.get("uploader") or info.get("channel")
    )

    kandidat = []
    for lagu in daftar:
        judul_lagu = normalisasi(lagu.get("title"))
        nama_file = normalisasi(Path(str(lagu.get("url", "")).replace("\\", "/")).stem)
        target = [x for x in (judul_lagu, nama_file) if len(x) >= 4]
        skor = 0

        for nama in target:
            if nama and nama in (judul_video, judul_panjang):
                skor = max(skor, 100)
            elif nama and (nama in judul_panjang or judul_panjang in nama):
                skor = max(skor, 75)

        artis_lagu = normalisasi(lagu.get("artist"))
        if skor and artis_lagu:
            if artis_lagu in artis_video or artis_lagu in judul_panjang:
                skor += 20

        if skor:
            kandidat.append((skor, lagu))

    if not kandidat:
        return None

    kandidat.sort(key=lambda x: x[0], reverse=True)
    if len(kandidat) > 1 and kandidat[0][0] == kandidat[1][0]:
        return None
    return kandidat[0][1]


def jalankan_rclone(argumen, wajib=True):
    if not RCLONE.is_file():
        raise FileNotFoundError(
            f"rclone.exe tidak ditemukan di {RCLONE}. Letakkan rclone.exe di folder yang sama dengan isi_bank.py."
        )

    proses = subprocess.run(
        [str(RCLONE), *map(str, argumen)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if wajib and proses.returncode != 0:
        detail = (proses.stderr or proses.stdout or "Tidak ada detail dari rclone.").strip()
        raise RuntimeError(f"Perintah rclone gagal ({proses.returncode}): {detail}")
    return proses


def ruang_kosong(remote):
    proses = jalankan_rclone(["about", f"{remote}:", "--json"], wajib=False)
    if proses.returncode != 0:
        alasan = (proses.stderr or proses.stdout or "Remote tidak bisa diperiksa.").strip()
        print(f"  - {remote}: gagal memeriksa kuota ({alasan})")
        return None

    try:
        data = json.loads(proses.stdout)
        # rclone menghilangkan field 'free' bila backend menyatakan kuota tidak terbatas.
        # Menurut format rclone --json, field free yang dihilangkan berarti kuota tidak terbatas.
        if "free" not in data:
            return math.inf
        return int(data["free"])
    except (json.JSONDecodeError, TypeError, ValueError):
        print(f"  - {remote}: keluaran rclone about bukan JSON kuota yang valid.")
        return None


def pilih_remote(ukuran_file):
    print("Memeriksa ruang Google Drive...")
    for remote in REMOTES:
        bebas = ruang_kosong(remote)
        if bebas is None:
            continue

        label = "tidak terbatas" if math.isinf(bebas) else f"{bebas / (1024 ** 3):.2f} GiB"
        print(f"  - {remote}: sisa {label}")

        if bebas < BATAS_MINIMUM_BEBAS:
            print(f"    Dilewati: sisa ruang di bawah 1 GiB.")
            continue
        if ukuran_file > bebas:
            print("    Dilewati: file video lebih besar daripada ruang yang tersedia.")
            continue
        return remote

    raise RuntimeError(
        "Tidak ada remote Google Drive yang memenuhi batas ruang minimal 1 GiB dan ukuran file."
    )


def ambil_file_id(remote, path_remote):
    proses = jalankan_rclone(["lsjson", f"{remote}:{path_remote}", "--stat"], wajib=True)
    try:
        data = json.loads(proses.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError("rclone lsjson tidak menghasilkan JSON yang valid.") from e

    if isinstance(data, dict):
        items = [data]
    elif isinstance(data, list):
        items = data
    else:
        items = []

    nama_target = Path(path_remote).name
    for item in items:
        if item.get("Name") == nama_target or str(item.get("Path") or "").endswith(nama_target):
            file_id = item.get("ID") or item.get("Id")
            if file_id:
                return str(file_id)

    raise RuntimeError(
        "File ditemukan/diunggah, tetapi ID Google Drive tidak ditemukan pada keluaran rclone lsjson."
    )


def unggah_video(file_video, info, lagu, daftar):
    ukuran = file_video.stat().st_size
    if ukuran <= 0:
        raise RuntimeError(f"File video kosong: {file_video.name}")

    remote = pilih_remote(ukuran)
    nama_remote = f"{info.get('id') or file_video.stem}.mp4"
    path_remote = f"{FOLDER_DRIVE}/{nama_remote}"
    tujuan = f"{remote}:{path_remote}"

    print(f"Membuat folder {remote}:{FOLDER_DRIVE} ...")
    jalankan_rclone(["mkdir", f"{remote}:{FOLDER_DRIVE}"])
    # Bagikan folder dan file agar pemutar Google Drive dapat membukanya tanpa login.
    jalankan_rclone(["link", f"{remote}:{FOLDER_DRIVE}"])

    print(f"Mengunggah {file_video.name} ke {tujuan} ...")
    jalankan_rclone(["copyto", str(file_video), tujuan])

    # rclone link membuat atau mengambil tautan publik (siapa pun yang memiliki tautan).
    # Jika kebijakan Drive menolak berbagi publik, proses dihentikan dan file lokal dipertahankan.
    print("Mengaktifkan tautan publik...")
    jalankan_rclone(["link", tujuan])

    print("Mengambil ID file dengan rclone lsjson...")
    file_id = ambil_file_id(remote, path_remote)

    lagu["gdrive_id"] = file_id
    lagu["video_duration"] = info.get("duration")
    simpan_bank(daftar)

    # Hapus hanya sesudah upload, pembuatan tautan, pembacaan ID, dan penyimpanan bank.json berhasil.
    file_video.unlink(missing_ok=True)
    print(f"  Berhasil: {lagu.get('title', file_video.stem)} → {file_id}")
    print(f"  File sementara dihapus: {file_video.name}")


def ambil_info_video(ydl, link):
    try:
        info = ydl.extract_info(link, download=False)
        if info and "entries" in info:
            info = next((x for x in info["entries"] if x), None)
        return info
    except Exception as e:
        print(f"Tidak bisa membaca metadata video {link}: {e}")
        return None


def cari_video_sementara(video_id):
    for file_video in FOLDER_VIDEO.glob(f"{video_id}.*"):
        if file_video.is_file() and file_video.suffix.lower() == ".mp4":
            return file_video
    return None


def pastikan_entri_lagu(info, daftar):
    """Temukan lagu bank atau daftarkan MP3 yang baru saja diunduh."""
    lagu = cari_lagu_yang_cocok(info, daftar)
    if lagu:
        return lagu

    judul_video = str(info.get("track") or info.get("title") or info.get("fulltitle") or "").strip()
    artis_video = str(
        info.get("artist") or info.get("creator") or info.get("uploader") or info.get("channel") or ""
    ).strip()
    kunci = {
        normalisasi(info.get("title")),
        normalisasi(info.get("fulltitle")),
        normalisasi(info.get("track")),
    }
    kunci.discard("")
    if not kunci:
        return None

    kandidat = []
    for mp3 in FOLDER_MUSIK.glob("*.mp3"):
        stem = normalisasi(mp3.stem)
        if not stem:
            continue
        skor = max((100 if stem == x else 75 if x in stem or stem in x else 0) for x in kunci)
        if skor:
            kandidat.append((skor, mp3))

    if not kandidat:
        return None

    kandidat.sort(key=lambda x: x[0], reverse=True)
    if len(kandidat) > 1 and kandidat[0][0] == kandidat[1][0]:
        return None

    file_mp3 = kandidat[0][1]
    lagu = {
        "title": judul_video or file_mp3.stem,
        "url": f"musik/{file_mp3.name}",
    }
    if artis_video:
        lagu["artist"] = artis_video

    daftar.append(lagu)
    print(f"Menambahkan entri baru ke bank.json: {lagu['title']}")
    return lagu


def tambah_mp3_lokal(daftar):
    """Pertahankan semua entri lama; tambahkan MP3 lokal yang belum tercatat."""
    url_ada = {str(x.get("url", "")).replace("\\", "/") for x in daftar}
    stem_ada = {
        normalisasi(Path(str(x.get("url", "")).replace("\\", "/")).stem)
        for x in daftar
        if x.get("url")
    }

    for file_mp3 in sorted(FOLDER_MUSIK.glob("*")):
        if not file_mp3.is_file() or file_mp3.suffix.lower() != ".mp3":
            continue
        url = f"musik/{file_mp3.name}"
        if url in url_ada or normalisasi(file_mp3.stem) in stem_ada:
            continue
        daftar.append({"title": file_mp3.stem, "url": url})
        url_ada.add(url)
        stem_ada.add(normalisasi(file_mp3.stem))


def main():
    print("Masukkan link YouTube (satu per baris). Ketik 'mulai' untuk memproses:")
    links = []
    while True:
        baris = input().strip()
        if baris.lower() == "mulai":
            break
        if baris:
            links.extend(baris.split())

    daftar = muat_bank()
    tambah_mp3_lokal(daftar)

    info_video = {}
    if links:
        print(f"\nMengunduh audio MP3 ke folder {FOLDER_MUSIK.name}/ ...")
        opsi_audio = {
            "format": "bestaudio/best",
            "noplaylist": True,
            "ignoreerrors": True,
            "download_archive": str(FILE_ARSIP_AUDIO),
            "sleep_interval": 5,
            "max_sleep_interval": 10,
            "outtmpl": str(FOLDER_MUSIK / "%(title)s.%(ext)s"),
            "postprocessors": [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }],
        }
        with yt_dlp.YoutubeDL(opsi_audio) as ydl_audio:
            ydl_audio.download(links)

        print(f"\nMengunduh video MP4 maksimal 720p ke {FOLDER_VIDEO.name}/ ...")
        opsi_info = {"quiet": True, "no_warnings": True, "noplaylist": True}
        with yt_dlp.YoutubeDL(opsi_info) as ydl_info:
            for link in links:
                info = ambil_info_video(ydl_info, link)
                if not info:
                    continue

                video_id = str(info.get("id") or "")
                if not video_id:
                    print(f"Melewati {link}: ID video tidak tersedia.")
                    continue

                lagu = pastikan_entri_lagu(info, daftar)
                if lagu and lagu.get("gdrive_id"):
                    print(f"Melewati {lagu.get('title')}: sudah memiliki gdrive_id.")
                    continue
                if not lagu:
                    print(
                        f"Video '{info.get('title', video_id)}' tetap diunduh. "
                        "Pemetaan ke bank.json akan dicoba lagi sebelum upload."
                    )

                info_video[video_id] = info
                if cari_video_sementara(video_id):
                    continue

                opsi_video = {
                    "format": FORMAT_VIDEO,
                    "merge_output_format": "mp4",
                    "noplaylist": True,
                    "ignoreerrors": True,
                    "outtmpl": str(FOLDER_VIDEO / "%(id)s.%(ext)s"),
                    "sleep_interval": 2,
                    "max_sleep_interval": 5,
                    "retries": 5,
                    "fragment_retries": 5,
                }
                try:
                    with yt_dlp.YoutubeDL(opsi_video) as ydl_video:
                        ydl_video.download([link])
                except Exception as e:
                    print(f"Gagal mengunduh video '{info.get('title', video_id)}': {e}")

    # File yang tersisa dari proses sebelumnya juga dicoba lagi, tanpa mengunduh ulang.
    file_video_tersisa = sorted(FOLDER_VIDEO.glob("*.mp4"))
    if file_video_tersisa:
        with yt_dlp.YoutubeDL({"quiet": True, "no_warnings": True, "noplaylist": True}) as ydl_info:
            for file_video in file_video_tersisa:
                video_id = file_video.stem
                info = info_video.get(video_id) or ambil_info_video(
                    ydl_info, f"https://www.youtube.com/watch?v={video_id}"
                )
                if not info:
                    print(f"Video sementara dipertahankan; metadata gagal dibaca: {file_video.name}")
                    continue

                lagu = pastikan_entri_lagu(info, daftar)
                if not lagu:
                    print(
                        f"Video sementara dipertahankan; lagu yang cocok tidak ditemukan: "
                        f"{file_video.name}"
                    )
                    continue
                if lagu.get("gdrive_id"):
                    # Entri sudah menunjuk video Drive yang berhasil direkam; buang sisa lokalnya.
                    file_video.unlink(missing_ok=True)
                    print(f"Menghapus {file_video.name}: lagu sudah memiliki gdrive_id.")
                    continue

                try:
                    unggah_video(file_video, info, lagu, daftar)
                except Exception as e:
                    # Jangan hapus video lokal ketika kuota, upload, sharing, ID atau bank gagal.
                    print(f"Unggah tertunda untuk {file_video.name}: {e}")

    simpan_bank(daftar)
    sisa = list(FOLDER_VIDEO.glob("*.mp4"))
    print(f"\nSelesai. Total lagu dalam bank.json: {len(daftar)}.")
    if sisa:
        print(f"{len(sisa)} video masih berada di temp_video/ karena belum berhasil diunggah.")
    else:
        print("Semua video yang berhasil diunggah sudah dihapus dari temp_video/.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nDibatalkan pengguna. File sementara yang belum diunggah tetap dipertahankan.")
    except Exception as error:
        print(f"\nERROR: {error}")
        raise

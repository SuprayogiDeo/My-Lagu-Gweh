"""Unduh video YouTube, unggah ke Google Drive, catat di video.json (daftar CuTube).

Tidak menyentuh bank.json, folder musik, atau lirik milik Musik.
"""
import json
import math
import os
import subprocess
from pathlib import Path

import yt_dlp

# Semua path relatif terhadap lokasi isi_bank.py, bukan working directory terminal.
ROOT = Path(__file__).resolve().parent
FOLDER_VIDEO = ROOT / "temp_video"
FILE_VIDEO = ROOT / "video.json"
RCLONE = ROOT / "rclone.exe"

REMOTES = ("gdrive1", "gdrive2", "gdrive3")
FOLDER_DRIVE = "Video_Laguku"
BATAS_MINIMUM_BEBAS = 1024 ** 3  # 1 GiB
FORMAT_VIDEO = (
    # H.264 (avc1) dulu supaya iPhone lama bisa memutar; sisanya cadangan
    "bestvideo[height<=720][vcodec^=avc1]+bestaudio[ext=m4a]/"
    "best[height<=720][vcodec^=avc1][ext=mp4]/"
    "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/"
    "best[height<=720][ext=mp4]"
)

FOLDER_VIDEO.mkdir(parents=True, exist_ok=True)


def muat_video():
    if not FILE_VIDEO.exists():
        return []
    try:
        data = json.loads(FILE_VIDEO.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise ValueError("video.json harus berisi array JSON.")
        return data
    except (json.JSONDecodeError, OSError, ValueError) as e:
        raise RuntimeError(f"Gagal membaca {FILE_VIDEO.name}: {e}") from e


def simpan_video(daftar):
    """Simpan secara atomik agar video.json tidak rusak bila proses terhenti."""
    sementara = FILE_VIDEO.with_suffix(".json.tmp")
    with sementara.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(daftar, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(sementara, FILE_VIDEO)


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


def unggah_video(file_video, info):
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

    return file_id


def ambil_info(ydl, link):
    try:
        info = ydl.extract_info(link, download=False)
        if info and "entries" in info:
            info = next((x for x in info["entries"] if x), None)
        return info
    except Exception as e:
        print(f"Tidak bisa membaca metadata video {link}: {e}")
        return None


def main():
    print("Masukkan link YouTube (satu per baris). Ketik 'mulai' untuk memproses:")
    links = []
    while True:
        baris = input().strip()
        if baris.lower() == "mulai":
            break
        if baris:
            links.extend(baris.split())

    daftar = muat_video()
    sudah = {v.get("youtube_id") for v in daftar}
    opsi_info = {"quiet": True, "no_warnings": True, "noplaylist": True}
    opsi_video = {
        "format": FORMAT_VIDEO, "merge_output_format": "mp4", "noplaylist": True,
        "ignoreerrors": True, "outtmpl": str(FOLDER_VIDEO / "%(id)s.%(ext)s"),
        "sleep_interval": 2, "max_sleep_interval": 5, "retries": 5, "fragment_retries": 5,
    }
    info_video = {}
    with yt_dlp.YoutubeDL(opsi_info) as ydl_info:
        for link in links:
            info = ambil_info(ydl_info, link)
            video_id = str((info or {}).get("id") or "")
            if not video_id:
                print(f"Melewati {link}: video tidak bisa dibaca.")
                continue
            if video_id in sudah:
                print(f"Melewati {info.get('title')}: sudah ada di CuTube.")
                continue
            info_video[video_id] = info
            if (FOLDER_VIDEO / f"{video_id}.mp4").is_file():
                continue
            try:
                with yt_dlp.YoutubeDL(opsi_video) as ydl_video:
                    ydl_video.download([link])
            except Exception as e:
                print(f"Gagal mengunduh video '{info.get('title', video_id)}': {e}")

        # Termasuk sisa unggahan yang gagal pada proses sebelumnya.
        for file_video in sorted(FOLDER_VIDEO.glob("*.mp4")):
            video_id = file_video.stem
            if video_id in sudah:
                file_video.unlink(missing_ok=True)
                continue
            info = info_video.get(video_id) or ambil_info(
                ydl_info, f"https://www.youtube.com/watch?v={video_id}"
            )
            if not info:
                continue
            try:
                file_id = unggah_video(file_video, info)
            except Exception as e:
                print(f"Unggah tertunda untuk {file_video.name}: {e}")
                continue
            judul = info.get("track") or info.get("title") or video_id
            daftar.append({
                "title": judul,
                "artist": info.get("artist") or info.get("uploader") or info.get("channel") or "",
                "youtube_id": video_id,
                "gdrive_id": file_id,
                "video_duration": info.get("duration"),
            })
            sudah.add(video_id)
            simpan_video(daftar)
            # Hapus hanya sesudah unggah dan pencatatan berhasil.
            file_video.unlink(missing_ok=True)
            print(f"  Berhasil: {judul}")

    print(f"\nSelesai. Total video di CuTube: {len(daftar)}.")
    print('Kirim ke GitHub:\n  git add video.json\n  git commit -m "tambah video"\n  git push')
    sisa = list(FOLDER_VIDEO.glob("*.mp4"))
    if sisa:
        print(f"{len(sisa)} video masih di temp_video/ karena belum berhasil diunggah.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nDibatalkan pengguna. File sementara yang belum diunggah tetap dipertahankan.")
    except Exception as error:
        print(f"\nERROR: {error}")
        raise

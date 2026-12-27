"""Unggah video untuk semua lagu yang sudah ada di Musik (bank.json) ke CuTube.

MP3, bank.json, dan lirik tidak disentuh. Aman dihentikan: jalankan lagi untuk melanjutkan.
"""
import json
import subprocess

import yt_dlp

import isi_bank

FOLDER = isi_bank.FOLDER_VIDEO / "lama"
KIRIM_TIAP = 10
BATAS_GAGAL = 5  # gagal berturut-turut: biasanya YouTube menolak sementara atau Drive penuh


def kunci(artis, judul):
    return (artis.casefold(), judul.casefold())


def kirim():
    """Kirim video.json ke GitHub supaya yang sudah terunggah langsung tampil."""
    def git(*a):
        return subprocess.run(["git", *a], cwd=str(isi_bank.ROOT)).returncode
    git("add", "video.json")
    if git("diff", "--cached", "--quiet", "--", "video.json"):
        git("commit", "-m", "Tambah video", "--", "video.json")
    if git("pull", "--rebase", "--autostash") or git("push"):
        print("Belum terkirim ke GitHub. Video tetap tercatat di video.json.")


def main():
    daftar = isi_bank.muat_video()
    ada = {kunci(v.get("artist", ""), v.get("title", "")) for v in daftar}
    dengan_id = {v.get("youtube_id") for v in daftar}
    katalog = json.loads((isi_bank.ROOT / "bank.json").read_text(encoding="utf-8"))
    lagu = {kunci(s.get("artist", ""), s.get("title", "")): (s.get("artist", ""), s.get("title", "")) for s in katalog}
    antre = [x for k, x in lagu.items() if k not in ada]
    print(f"{len(antre)} lagu belum punya video. Tekan Ctrl+C untuk berhenti.")
    FOLDER.mkdir(parents=True, exist_ok=True)
    for sisa in FOLDER.iterdir():  # sisa unduhan dari proses yang terhenti
        sisa.unlink()

    opsi = {
        "format": isi_bank.FORMAT_VIDEO, "merge_output_format": "mp4", "default_search": "ytsearch1",
        "noplaylist": True, "ignoreerrors": True, "sleep_interval": 5, "max_sleep_interval": 10,
        "outtmpl": str(FOLDER / "%(id)s.%(ext)s"),
    }
    gagal = baru = 0
    try:
        for n, (artis, judul) in enumerate(antre, 1):
            query = f"{artis} - {judul}" if artis else judul
            print(f"\n[{n}/{len(antre)}] {query}")
            try:
                with yt_dlp.YoutubeDL(opsi) as ydl:
                    info = ydl.extract_info(query, download=True)
                if info and "entries" in info:
                    info = next((x for x in info["entries"] if x), None)
                mp4 = FOLDER / f"{info['id']}.mp4"
                if not mp4.is_file():
                    raise RuntimeError("video tidak terunduh")
                if info["id"] not in dengan_id:
                    file_id = isi_bank.unggah_video(mp4, info)
                    daftar.append({"title": judul, "artist": artis, "youtube_id": info["id"],
                                   "gdrive_id": file_id, "video_duration": info.get("duration")})
                    dengan_id.add(info["id"])
                    isi_bank.simpan_video(daftar)
                    baru += 1
                    if baru % KIRIM_TIAP == 0:
                        kirim()
                mp4.unlink(missing_ok=True)
                gagal = 0
            except Exception as e:
                print("Gagal:", e)
                for sisa in FOLDER.iterdir():
                    sisa.unlink()
                gagal += 1
                if gagal >= BATAS_GAGAL:
                    print(f"\n{BATAS_GAGAL} kali gagal berturut-turut. Berhenti dulu, coba lagi beberapa jam lagi.")
                    break
    except KeyboardInterrupt:
        print("\nDihentikan.")
    finally:
        if baru:
            kirim()
    print(f"\nSelesai. {baru} video baru, total {len(daftar)} di CuTube.")


if __name__ == "__main__":
    main()

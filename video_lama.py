"""Resume-safe backfill video untuk lagu yang sudah ada di bank.json.

Skrip ini tidak mengubah MP3, bank.json, atau lirik. Video yang berhasil
diunggah dicatat ke video.json. File unduhan dan metadata tetap disimpan
sampai katalog berhasil ditulis.
"""
from __future__ import annotations

import difflib
import json
import re
import shutil
import subprocess
import time
import unicodedata
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse
import platform

import yt_dlp
import isi_bank

ROOT = Path(isi_bank.ROOT)
FOLDER = Path(isi_bank.FOLDER_VIDEO) / "lama"
STATE_FILE = ROOT / ".video_lama_state.json"
REPORT_FILE = ROOT / "video_lama_report.txt"
OVERRIDE_FILE = ROOT / "video_lama_overrides.json"  # Pilihan lokal, tetap diabaikan oleh Git.
APPROVED_OVERRIDE_FILE = ROOT / "video_lama_overrides.approved.json"  # Persetujuan bersama di repository.
BANK_FILE = ROOT / "bank.json"
VIDEO_FILE = ROOT / "video.json"

KIRIM_TIAP = 10
JUMLAH_HASIL_CARI = 8
BATAS_COCOK_JUDUL = 0.94
BATAS_COCOK_ARTIS = 0.82


def kunci(artis: str, judul: str) -> tuple[str, str]:
    return (normalisasi(artis), normalisasi(judul))


def normalisasi(teks: str) -> str:
    teks = unicodedata.normalize("NFKD", str(teks or ""))
    teks = "".join(ch for ch in teks if not unicodedata.combining(ch))
    teks = teks.casefold().replace("&", " and ")
    teks = re.sub(r"[^a-z0-9]+", " ", teks)
    return " ".join(teks.split())


def mirip(a: str, b: str) -> float:
    a, b = normalisasi(a), normalisasi(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    return difflib.SequenceMatcher(None, a, b).ratio()


def bagian_artis(artis: str) -> list[str]:
    bagian = re.split(r"\s*(?:,|&|\bfeat(?:uring)?\.?|\bft\.?)\s*", artis, flags=re.I)
    return [normalisasi(x) for x in bagian if normalisasi(x)]


def info_teks(info: dict) -> str:
    fields = (
        "title", "track", "artist", "creator", "uploader",
        "channel", "channel_title", "album"
    )
    return normalisasi(" ".join(str(info.get(k) or "") for k in fields))


def cocok_kandidat(artis: str, judul: str, info: dict) -> tuple[bool, float, str]:
    """Terima kandidat hanya bila judul dan identitas artis cukup kuat.

    Pemeriksaan konservatif ini sengaja menolak kandidat yang hanya mirip
    satu-dua huruf (misalnya Evaluasi vs Evakuasi).
    """
    target_judul = normalisasi(judul)
    target_artis = normalisasi(artis)
    judul_video = normalisasi(info.get("track") or info.get("title") or "")
    teks_video = info_teks(info)

    if not target_judul or not judul_video:
        return False, 0.0, "judul kandidat kosong"

    title_score = mirip(target_judul, judul_video)
    # Tambahan resmi seperti "Official Video", "Lyrics", atau "Audio"
    # diperbolehkan, tetapi judul lagu harus muncul utuh di metadata.
    if target_judul in judul_video:
        title_score = max(title_score, 0.96)
    title_ok = target_judul in judul_video or title_score >= BATAS_COCOK_JUDUL
    if not title_ok:
        return False, title_score, f"judul tidak cukup cocok ({title_score:.2f})"

    if not target_artis:
        return True, title_score, "artis kosong di katalog; judul cocok"

    expected_parts = bagian_artis(artis)
    matched_parts = [part for part in expected_parts if part and part in teks_video]
    artist_score = len(matched_parts) / max(1, len(expected_parts))
    artist_ok = bool(expected_parts) and len(matched_parts) == len(expected_parts)

    score = title_score * 0.78 + artist_score * 0.22
    if not artist_ok:
        return False, score, f"identitas artis tidak lengkap ({len(matched_parts)}/{len(expected_parts)})"
    return True, score, "judul dan artis cocok"


def pilih_kandidat(artis: str, judul: str, entries: list[dict]) -> tuple[dict | None, list[dict]]:
    dinilai = []
    for item in entries or []:
        if not item:
            continue
        ok, score, reason = cocok_kandidat(artis, judul, item)
        dinilai.append((ok, score, item, reason))
    dinilai.sort(key=lambda x: (x[0], x[1]), reverse=True)
    cocok = next((item for ok, _, item, _ in dinilai if ok), None)
    ringkas = [
        {
            "title": str(item.get("title") or item.get("track") or ""),
            "uploader": str(item.get("uploader") or item.get("channel") or ""),
            "score": round(score, 3),
            "accepted": ok,
            "reason": reason,
            "id": str(item.get("id") or ""),
            "url": str(item.get("webpage_url") or (f"https://www.youtube.com/watch?v={item.get('id')}" if item.get("id") else "")),
        }
        for ok, score, item, reason in dinilai[:5]
    ]
    return cocok, ringkas


def baca_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Tidak dapat membaca {path.name}: {error}") from error


def tulis_json_atomik(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    with temp.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    temp.replace(path)


def baca_state() -> dict:
    state = baca_json(STATE_FILE, {})
    return state if isinstance(state, dict) else {}

def parse_overrides(data) -> dict[tuple[str, str], str]:
    if not isinstance(data, list):
        raise RuntimeError("video_lama_overrides.json harus berupa array JSON.")
    overrides = {}
    for number, item in enumerate(data, 1):
        if not isinstance(item, dict):
            raise RuntimeError(f"Override nomor {number} harus berupa objek.")
        artist = str(item.get("artist") or "").strip()
        title = str(item.get("title") or "").strip()
        url = str(item.get("youtube_url") or "").strip()
        if not artist or not title or not url:
            raise RuntimeError(
                f"Override nomor {number} wajib memiliki artist, title, dan youtube_url."
            )
        parsed = urlparse(url)
        host = (parsed.hostname or "").casefold()
        allowed_hosts = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}
        if parsed.scheme not in {"http", "https"} or host not in allowed_hosts:
            raise RuntimeError(
                f"Override nomor {number} harus memakai URL YouTube (youtube.com atau youtu.be)."
            )
        key = kunci(artist, title)
        if key in overrides:
            raise RuntimeError(f"Override ganda untuk {artist} — {title}.")
        overrides[key] = url
    return overrides


def baca_overrides() -> dict[tuple[str, str], str]:
    # Persetujuan bersama dimuat lebih dulu; override lokal milik pengguna
    # boleh menggantinya tanpa pernah dikirim atau ditimpa oleh Git.
    overrides = {}
    if APPROVED_OVERRIDE_FILE.exists():
        overrides.update(parse_overrides(baca_json(APPROVED_OVERRIDE_FILE, [])))
    if OVERRIDE_FILE.exists():
        overrides.update(parse_overrides(baca_json(OVERRIDE_FILE, [])))
    return overrides


STATUS_PRIORITAS = {
    "upload_pending": 0,
    "catalog_pending": 0,
    "pending": 1,
    "download_failed": 2,
    "search_failed": 3,
    "needs_review": 4,
    "id_conflict": 5,
}


def susun_antrean(antre: list[tuple[str, str]], state: dict, overrides: dict) -> list[tuple[str, str]]:
    """Pulihkan upload, proses yang belum dicoba, lalu retry error yang bisa diulang."""
    posisi = {kunci_state(artist, title): index for index, (artist, title) in enumerate(antre)}

    def urutan(pair):
        artist, title = pair
        key = kunci_state(artist, title)
        if kunci(artist, title) in overrides:
            return (-1, posisi[key])
        status = state.get(key, {}).get("status", "pending")
        return (STATUS_PRIORITAS.get(status, 3), posisi[key])

    return sorted(antre, key=urutan)


def harus_ditinjau_manual(artist: str, title: str, state: dict, overrides: dict) -> bool:
    """Jangan mengulang pencarian otomatis untuk kandidat yang sudah ditolak."""
    if kunci(artist, title) in overrides:
        return False
    status = state.get(kunci_state(artist, title), {}).get("status", "")
    return status in {"needs_review", "id_conflict"}


def versi_yt_dlp() -> str:
    try:
        from yt_dlp.version import __version__
        return str(__version__)
    except Exception:
        return "tidak diketahui"


def versi_deno() -> str:
    executable = shutil.which("deno")
    if not executable:
        return "tidak ditemukan"
    try:
        result = subprocess.run(
            [executable, "--version"], capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=8, check=False
        )
        return (result.stdout or result.stderr).splitlines()[0].strip()
    except (OSError, subprocess.SubprocessError, IndexError):
        return "gagal diperiksa"


def versi_po_token_provider() -> str:
    try:
        from yt_dlp_plugins.extractor.getpot_bgutil import __version__
        return str(__version__)
    except Exception:
        return "tidak terpasang"


def opsi_youtube_403() -> dict:
    """Gunakan mweb dengan PO Token Provider untuk GVS yang membutuhkan attestation."""
    return {
        "extractor_args": {
            "youtube": {
                "player_client": ["mweb"],
            }
        }
    }


def ambil_metadata_url(url: str) -> dict | None:
    opsi = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "skip_download": True,
        "socket_timeout": 30,
        "extractor_retries": 3,
    }
    with yt_dlp.YoutubeDL(opsi) as ydl:
        info = ydl.extract_info(url, download=False)
    if info and "entries" in info:
        info = next((x for x in info["entries"] if x), None)
    return info



def simpan_state(state: dict) -> None:
    tulis_json_atomik(STATE_FILE, state)


def kunci_state(artis: str, judul: str) -> str:
    return "|".join(kunci(artis, judul))


def catat(state: dict, artis: str, judul: str, status: str, pesan: str = "", kandidat=None) -> None:
    key = kunci_state(artis, judul)
    previous = state.get(key, {})
    state[key] = {
        "artist": artis,
        "title": judul,
        "status": status,
        "attempts": int(previous.get("attempts", 0)) + (1 if status not in ("pending", "uploaded") else 0),
        "last_attempt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "message": pesan[:1000],
        "candidates": kandidat or [],
    }
    simpan_state(state)


def sidecar_path(video_id: str) -> Path:
    return FOLDER / f"{video_id}.json"


def baca_sidecar(path: Path) -> dict | None:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(value, dict) and value.get("youtube_id") and value.get("artist") is not None and value.get("title"):
            return value
    except (OSError, json.JSONDecodeError):
        return None
    return None


def cari_sidecar(artis: str, judul: str) -> tuple[Path, dict] | tuple[None, None]:
    target = kunci(artis, judul)
    for path in sorted(FOLDER.glob("*.json")):
        info = baca_sidecar(path)
        if info and kunci(info.get("artist", ""), info.get("title", "")) == target:
            return path, info
    return None, None


def buat_opsi_download() -> dict:
    ffmpeg = shutil.which("ffmpeg") or (str(ROOT / "ffmpeg.exe") if (ROOT / "ffmpeg.exe").is_file() else None)
    if not ffmpeg:
        raise RuntimeError("FFmpeg tidak ditemukan. Instal FFmpeg dan pastikan ffmpeg bisa dipanggil dari PATH, atau letakkan ffmpeg.exe di folder repository.")
    return {
        "ffmpeg_location": ffmpeg,
        "format": isi_bank.FORMAT_VIDEO,
        "merge_output_format": "mp4",
        **opsi_youtube_403(),
        "quiet": False,
        "no_warnings": False,
        "noplaylist": True,
        "ignoreerrors": False,
        "continuedl": True,
        "overwrites": False,
        "retries": 5,
        "fragment_retries": 5,
        "extractor_retries": 3,
        "socket_timeout": 30,
        "concurrent_fragment_downloads": 2,
        "sleep_interval": 3,
        "max_sleep_interval": 6,
        "outtmpl": str(FOLDER / "%(id)s.%(ext)s"),
    }


def cari_video(artis: str, judul: str) -> tuple[dict | None, list[dict]]:
    query = f"{artis} - {judul}" if artis else judul
    opsi = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "skip_download": True,
        "socket_timeout": 30,
        "extractor_retries": 3,
    }
    with yt_dlp.YoutubeDL(opsi) as ydl:
        hasil = ydl.extract_info(f"ytsearch{JUMLAH_HASIL_CARI}:{query}", download=False)
    entries = hasil.get("entries", []) if isinstance(hasil, dict) else []
    return pilih_kandidat(artis, judul, entries)


def unduh_kandidat(info: dict) -> Path:
    video_id = str(info.get("id") or "")
    if not video_id:
        raise RuntimeError("Hasil pencarian tidak memiliki YouTube ID.")
    url = info.get("webpage_url") or f"https://www.youtube.com/watch?v={video_id}"
    with yt_dlp.YoutubeDL(buat_opsi_download()) as ydl:
        hasil = ydl.extract_info(url, download=True)
    if not hasil:
        raise RuntimeError("yt-dlp tidak mengembalikan metadata setelah unduhan.")
    target = FOLDER / f"{video_id}.mp4"
    if not target.is_file() or target.stat().st_size <= 0:
        raise RuntimeError("MP4 belum terbentuk atau berukuran 0 byte.")
    return target


def simpan_sidecar(info: dict) -> Path:
    video_id = str(info.get("youtube_id") or "")
    if not video_id:
        raise RuntimeError("Sidecar tidak memiliki YouTube ID.")
    path = sidecar_path(video_id)
    tulis_json_atomik(path, info)
    return path


def tulis_laporan(daftar_video: list[dict], katalog: list[dict], state: dict) -> None:
    sudah = {kunci(v.get("artist", ""), v.get("title", "")) for v in daftar_video}
    missing = [s for s in katalog if kunci(s.get("artist", ""), s.get("title", "")) not in sudah]
    status_counts: dict[str, int] = {}
    lines = [
        "LAPORAN BACKFILL CUTUBE",
        f"Diperbarui: {datetime.now().astimezone().isoformat(timespec='seconds')}",
        f"Python: {platform.python_version()}",
        f"yt-dlp: {versi_yt_dlp()}",
        f"Deno: {versi_deno()}",
        f"PO Token Provider: {versi_po_token_provider()}",
        f"Lagu di bank.json: {len(katalog)}",
        f"Video tercatat: {len(daftar_video)}",
        f"Belum memiliki pasangan video: {len(missing)}",
        "",
        "DAFTAR YANG BELUM SELESAI",
    ]
    for song in missing:
        artist, title = song.get("artist", ""), song.get("title", "")
        entry = state.get(kunci_state(artist, title), {})
        status = entry.get("status", "pending")
        status_counts[status] = status_counts.get(status, 0) + 1
        message = entry.get("message", "")
        lines.append(f"- {artist} — {title} [{status}]" + (f" — {message}" if message else ""))
        for candidate in entry.get("candidates", [])[:3]:
            lines.append(
                f"    kandidat: {candidate.get('title','')} | {candidate.get('uploader','')} "
                f"| skor {candidate.get('score','-')} | {candidate.get('reason','')} "
                f"| {candidate.get('url','')}"
            )
    lines.extend(["", "RINGKASAN STATUS"])
    lines.extend(f"- {name}: {count}" for name, count in sorted(status_counts.items()))
    REPORT_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def kirim() -> None:
    """Commit video.json dan laporan; tidak pernah menghapus hasil sementara."""
    def git(*args):
        return subprocess.run(
            ["git", *args],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )

    add = git("add", "video.json", "video_lama_report.txt")
    if add.returncode:
        print("Belum dapat menyiapkan perubahan Git:", add.stderr.strip())
        return
    diff = git("diff", "--cached", "--quiet", "--", "video.json", "video_lama_report.txt")
    if diff.returncode == 1:
        commit = git("commit", "-m", "Perbarui katalog video CuTube", "--", "video.json", "video_lama_report.txt")
        if commit.returncode:
            print("Commit belum berhasil:", commit.stderr.strip())
            return
    elif diff.returncode != 0:
        print("Tidak dapat memeriksa perubahan Git:", diff.stderr.strip())
        return

    pull = git("pull", "--rebase", "--autostash")
    if pull.returncode:
        print("Belum terkirim: git pull --rebase gagal.")
        print(pull.stderr.strip())
        return
    push = git("push")
    if push.returncode:
        print("Belum terkirim ke GitHub. Data lokal tetap aman.")
        print(push.stderr.strip())
    else:
        print("Katalog video dan laporan berhasil dikirim ke GitHub.")


def main() -> None:
    FOLDER.mkdir(parents=True, exist_ok=True)
    katalog = baca_json(BANK_FILE, [])
    daftar = isi_bank.muat_video()
    if not isinstance(katalog, list):
        raise RuntimeError("bank.json harus berupa array.")
    if not isinstance(daftar, list):
        raise RuntimeError("video.json harus berupa array.")

    ada = {kunci(v.get("artist", ""), v.get("title", "")) for v in daftar}
    dengan_id = {str(v.get("youtube_id")) for v in daftar if v.get("youtube_id")}
    unik = {}
    for song in katalog:
        artist, title = str(song.get("artist") or ""), str(song.get("title") or "")
        key = kunci(artist, title)
        if artist and title and key not in unik:
            unik[key] = (artist, title)
    antre = [pair for key, pair in unik.items() if key not in ada]

    state = baca_state()
    overrides = baca_overrides()
    antre = susun_antrean(antre, state, overrides)
    print(f"{len(overrides)} persetujuan URL manual dimuat.")
    print(f"{len(katalog)} lagu di bank.json.")
    print(f"{len(daftar)} video sudah tercatat di CuTube.")
    print(f"{len(antre)} lagu masih perlu video.")
    print(f"Python {platform.python_version()} | yt-dlp {versi_yt_dlp()} | Deno {versi_deno()}")
    print(f"PO Token Provider: {versi_po_token_provider()} | YouTube client: mweb")
    print("Urutan: pemulihan upload → lagu pending → retry unduhan/pencarian.")
    if versi_po_token_provider() == "tidak terpasang":
        print("PERINGATAN: PO Token Provider belum terpasang; unduhan 403 mungkin tetap gagal.")
    print("Kandidat needs_review/id_conflict ditahan sampai ada URL manual.")
    print("File MP4/metadata yang sudah ada akan dilanjutkan, bukan dihapus.")
    print("Hentikan kapan saja dengan Ctrl+C; hasil sementara tetap disimpan.")

    baru = 0
    try:
        for number, (artist, title) in enumerate(antre, 1):
            key = kunci(artist, title)
            if key in ada:
                continue
            print(f"\n[{number}/{len(antre)}] {artist} — {title}")

            sidecar, info = cari_sidecar(artist, title)
            mp4 = FOLDER / f"{info.get('youtube_id')}.mp4" if info else None

            if not info and harus_ditinjau_manual(artist, title, state, overrides):
                print("Ditahan untuk pemeriksaan manual; tidak mengulang pencarian kandidat.")
                continue

            # Jika Drive sudah menerima file pada proses sebelumnya, lanjutkan
            # pencatatan katalog tanpa mengunggah file yang sama lagi.
            if info and info.get("gdrive_id"):
                video_id = str(info["youtube_id"])
                if video_id in dengan_id:
                    catat(state, artist, title, "id_conflict", "YouTube ID sudah dipakai entri lain.")
                    continue
                entry = {
                    "title": title, "artist": artist, "youtube_id": video_id,
                    "gdrive_id": info["gdrive_id"], "video_duration": info.get("video_duration")
                }
                daftar.append(entry)
                isi_bank.simpan_video(daftar)
                ada.add(key); dengan_id.add(video_id); baru += 1
                if mp4 and mp4.exists():
                    mp4.unlink()
                if sidecar and sidecar.exists():
                    sidecar.unlink()
                catat(state, artist, title, "uploaded", "Pencatatan katalog dipulihkan dari sidecar.")
                if baru % KIRIM_TIAP == 0:
                    tulis_laporan(daftar, katalog, state); kirim()
                continue

            if not info:
                query = f"{artist} - {title}" if artist else title
                manual_url = overrides.get(key)

                if manual_url:
                    try:
                        kandidat = ambil_metadata_url(manual_url)
                    except Exception as error:
                        catat(state, artist, title, "search_failed", f"URL persetujuan manual gagal dibaca: {error}")
                        print("URL override belum bisa dibaca:", error)
                        continue
                    if not kandidat or not kandidat.get("id"):
                        catat(state, artist, title, "needs_review", "URL override tidak mengarah ke video YouTube yang valid.")
                        continue
                    video_id = str(kandidat["id"])
                    if video_id in dengan_id:
                        catat(state, artist, title, "id_conflict", f"YouTube ID {video_id} sudah digunakan entri lain.")
                        print("ID YouTube override sudah dipakai entri lain; periksa URL manual.")
                        continue
                    info = {
                        "artist": artist, "title": title, "youtube_id": video_id,
                        "youtube_url": kandidat.get("webpage_url") or manual_url,
                        "youtube_title": kandidat.get("title") or title,
                        "video_duration": kandidat.get("duration"),
                        "manual_override": True,
                        "query": manual_url,
                    }
                    print("Memakai URL yang sudah disetujui manual.")
                else:
                    try:
                        kandidat, candidates = cari_video(artist, title)
                    except Exception as error:
                        catat(state, artist, title, "search_failed", str(error))
                        print("Pencarian gagal:", error)
                        continue
                    if not kandidat:
                        catat(state, artist, title, "needs_review", "Tidak ada kandidat dengan judul dan artis yang cukup cocok.", candidates)
                        print("Tidak ditemukan hasil yang cukup meyakinkan; dilewati untuk verifikasi manual.")
                        for candidate in candidates[:3]:
                            print("  -", candidate.get("title"), "|", candidate.get("uploader"), "|", candidate.get("reason"))
                        continue

                    video_id = str(kandidat.get("id") or "")
                    if not video_id:
                        catat(state, artist, title, "needs_review", "Kandidat tidak memiliki YouTube ID.", candidates)
                        continue
                    if video_id in dengan_id:
                        catat(state, artist, title, "id_conflict", f"YouTube ID {video_id} sudah digunakan entri lain.", candidates)
                        print("ID YouTube sudah dipakai entri lain; tidak akan dicatat sebagai lagu baru.")
                        continue

                    info = {
                        "artist": artist, "title": title, "youtube_id": video_id,
                        "youtube_url": kandidat.get("webpage_url") or f"https://www.youtube.com/watch?v={video_id}",
                        "youtube_title": kandidat.get("title") or "",
                        "video_duration": kandidat.get("duration"),
                        "match_score": round(cocok_kandidat(artist, title, kandidat)[1], 4),
                        "query": query,
                    }
                sidecar = simpan_sidecar(info)
                mp4 = FOLDER / f"{video_id}.mp4"

            video_id = str(info.get("youtube_id") or "")
            if video_id in dengan_id:
                catat(state, artist, title, "id_conflict", f"YouTube ID {video_id} sudah digunakan entri lain.")
                continue

            if not mp4 or not mp4.is_file() or mp4.stat().st_size <= 0:
                try:
                    download_info = {
                        "id": video_id,
                        "webpage_url": info.get("youtube_url") or f"https://www.youtube.com/watch?v={video_id}",
                    }
                    mp4 = unduh_kandidat(download_info)
                except Exception as error:
                    catat(state, artist, title, "download_failed", str(error))
                    print("Unduhan gagal; hasil parsial dipertahankan:", error)
                    continue

            try:
                file_id = isi_bank.unggah_video(mp4, {
                    "id": video_id, "title": info.get("youtube_title") or title,
                    "duration": info.get("video_duration")
                })
                if not file_id:
                    raise RuntimeError("Google Drive tidak mengembalikan file ID.")
            except Exception as error:
                info["upload_error"] = str(error)[:1000]
                simpan_sidecar(info)
                catat(state, artist, title, "upload_pending", str(error))
                print("Unggahan gagal. MP4 dan metadata tetap disimpan:", error)
                print("Proses dihentikan agar tidak memenuhi disk dengan unduhan lain.")
                break

            info["gdrive_id"] = file_id
            info["video_duration"] = info.get("video_duration")
            simpan_sidecar(info)

            entry = {
                "title": title, "artist": artist, "youtube_id": video_id,
                "gdrive_id": file_id, "video_duration": info.get("video_duration")
            }
            daftar.append(entry)
            try:
                isi_bank.simpan_video(daftar)
            except Exception as error:
                catat(state, artist, title, "catalog_pending", f"Video sudah di Drive tetapi katalog belum tersimpan: {error}")
                print("Video sudah diunggah, tetapi video.json belum berhasil ditulis.")
                print("Sidecar menyimpan file ID; jalankan ulang untuk memulihkan pencatatan.")
                break

            ada.add(key); dengan_id.add(video_id); baru += 1
            mp4.unlink(missing_ok=True)
            sidecar.unlink(missing_ok=True)
            catat(
                state, artist, title, "uploaded",
                "Video berhasil diunggah dan dicatat."
                + (" URL YouTube disetujui manual." if info.get("manual_override") else "")
            )
            print("Berhasil dicatat di CuTube.")
            if baru % KIRIM_TIAP == 0:
                tulis_laporan(daftar, katalog, state); kirim()
            time.sleep(1)

    except KeyboardInterrupt:
        print("\nDihentikan. MP4 dan sidecar yang belum selesai tetap disimpan.")

    tulis_laporan(daftar, katalog, state)
    print(f"\nSelesai untuk sesi ini. {baru} video baru.")
    print(f"Total katalog: {len(daftar)} video dari {len(katalog)} lagu.")
    print(f"Sisa lagu tanpa video: {max(0, len(unik) - len(ada))}.")
    print(f"Laporan detail: {REPORT_FILE.name}")
    if baru or REPORT_FILE.exists():
        kirim()

    orphan = [
        p.name for p in FOLDER.glob("*.mp4")
        if not sidecar_path(p.stem).is_file()
    ]
    if orphan:
        print("\nFile MP4 tanpa metadata (dipertahankan, tidak dihapus):")
        for name in orphan:
            print("  -", name)


if __name__ == "__main__":
    main()

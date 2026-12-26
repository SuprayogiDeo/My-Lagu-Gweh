"""Isi nama album di bank.json dari iTunes (untuk halaman album di aplikasi).

Jalankan sekali:  python isi_album.py
Aman diulang: lagu yang sudah diperiksa dilewati.
"""
import json
import re
import time
import urllib.parse
import urllib.request


def polos(t):
    return re.sub(r"[\W_]+", "", (t or "").lower())


def cari_album(judul, artis):
    q = urllib.parse.urlencode({"term": f"{artis} {judul}", "entity": "song", "limit": 10})
    with urllib.request.urlopen("https://itunes.apple.com/search?" + q, timeout=20) as r:
        hasil = json.load(r)["results"]
    cocok = [x for x in hasil
             if polos(artis.split(",")[0]) in polos(x.get("artistName"))
             and polos(judul) in polos(x.get("trackName"))
             and x.get("collectionName")]
    # judul yang persis sama didahulukan (bukan versi live/remix)
    cocok.sort(key=lambda x: polos(x["trackName"]) != polos(judul))
    return cocok[0]["collectionName"] if cocok else ""


def isi(berkas="bank.json", batas=None, jeda=3):
    data = json.load(open(berkas, encoding="utf-8"))

    def simpan():
        with open(berkas, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    belum = [x for x in data if "album" not in x and x.get("artist") and x.get("title")]
    if batas:
        belum = belum[:batas]
    for n, x in enumerate(belum, 1):
        try:
            x["album"] = cari_album(x["title"], x["artist"])
        except Exception as e:  # iTunes menolak / internet putus: lanjutkan lain kali
            print("Berhenti, coba lagi nanti:", e)
            break
        print(f"[{n}/{len(belum)}] {x['title']} -> {x['album'] or '(tidak ketemu)'}")
        if n % 10 == 0:
            simpan()
        time.sleep(jeda)
    if belum:
        simpan()


if __name__ == "__main__":
    isi()

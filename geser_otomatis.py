# Pakai: python geser_otomatis.py "judul" "judul lain"   (atau --semua)
# Hasil (nomor lirik lrclib + selisih detik) disimpan di geser.json. Teks lirik tidak disimpan.
import difflib, json, os, re, statistics, sys, urllib.parse, urllib.request

def kata(t): return re.findall(r"[a-z0-9]+", t.lower().replace("'", "").replace("’", ""))

def cocokkan(lrc, dengar):
    """dengar = [(kata, detik)]. Hasil: (geser, jumlah baris yang sepakat, rasio sepakat)"""
    a, awal = [], {}
    for m in re.finditer(r"\[(\d+):([\d.]+)\](.*)", lrc):
        k = kata(m[3])
        if k:
            awal[len(a)] = int(m[1]) * 60 + float(m[2]); a += k
    s = difflib.SequenceMatcher(None, a, [k for k, _ in dengar], autojunk=False)
    d = [dengar[j + i][1] - awal[x + i] for x, j, n in s.get_matching_blocks() if n >= 3 for i in range(n) if x + i in awal]
    if not d: return 0, 0, 0
    # kelompok selisih terbesar yang saling berdekatan
    g = max(([y for y in d if abs(y - x) <= 1] for x in d), key=len)
    return round(statistics.median(g), 2), len(g), len(g) / len(d)

def cari(judul, artis):
    q = urllib.parse.urlencode({"track_name": judul, "artist_name": artis})
    r = urllib.request.Request("https://lrclib.net/api/search?" + q, headers={"User-Agent": "Laguku"})
    return [x for x in json.load(urllib.request.urlopen(r, timeout=20)) if x.get("syncedLyrics")]

def berkas(url):
    if not url.startswith("/"): return url
    _, repo, sisa = url.split("/", 2)
    return os.path.join("_gudang", repo, sisa)

def main():
    from faster_whisper import WhisperModel
    bank = json.load(open("bank.json", encoding="utf-8"))
    mau = [a.lower() for a in sys.argv[1:]]
    if not mau: sys.exit('Tulis judulnya, misalnya: python geser_otomatis.py "whatever"')
    hasil = json.load(open("geser.json", encoding="utf-8")) if os.path.exists("geser.json") else {}
    model = WhisperModel("small", device="cpu", compute_type="int8")
    for s in bank:
        if "--semua" not in mau and not any(m in s["title"].lower() for m in mau): continue
        nama = s["url"].split("/")[-1][:-4]
        if "--semua" in mau and nama in hasil: continue
        if os.path.exists(os.path.join("lirik", nama + ".txt")): continue
        try:
            judul = re.sub(r"\(.*?\)", "", s["title"]).strip()
            versi = cari(judul, re.split(r",|&", s.get("artist", ""))[0].strip())
            if not versi: print("TIDAK ADA LIRIK:", s["title"]); continue
            print("Mendengarkan:", s["title"], "...", flush=True)
            seg, _ = model.transcribe(berkas(s["url"]), word_timestamps=True, condition_on_previous_text=False)
            dengar = [(k, w.start) for g in seg for w in g.words for k in kata(w.word)]
            nilai, x = max(((cocokkan(v["syncedLyrics"], dengar), v) for v in versi[:8]), key=lambda p: (p[0][1], p[0][2]))
            geser, n, rasio = nilai
            if "--semua" in mau and n >= 5 and rasio >= 0.5 and abs(geser) < 0.7:
                print("  SUDAH PAS, tidak diubah")
            elif n >= 5 and rasio >= 0.5:
                hasil[nama] = {"id": x["id"], "geser": geser}
                print(f"  OK: geser {geser:+} detik ({n} titik cocok)")
                json.dump(hasil, open("geser.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            else:
                print("  TIDAK YAKIN, dilewati. Pakai Samakan atau sinkron.html")
        except Exception as e:
            print("  GAGAL:", e)

if __name__ == "__main__":
    main()

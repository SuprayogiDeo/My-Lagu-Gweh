# Jalankan: python sampul.py  (merapikan judul/artis dan mengunduh sampul album ke sampul/)
import json, re, os, time, hashlib, unicodedata, urllib.request, urllib.parse
TERBALIK = ("Cukup -", "Dinda -", "LOVE -")  # nama file berformat "Judul - Artis"

def rapi(nama):
    a, _, j = re.sub(r"\s*｜.*", "", nama).replace(" – ", " - ").partition(" - ")
    if not j: a, j = "", a
    if nama.startswith(TERBALIK): a, j = j, a
    j = re.sub(r"\s*\(.*", "", j).strip()
    a = re.sub(r"\s*\(.*", "", a).strip().replace("@TheMarias", "The Marías")
    return j, a

def polos(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s).lower())

def cari(judul, artis):
    q = urllib.parse.urlencode({"term": f"{artis} {judul}", "entity": "song", "limit": 10})
    with urllib.request.urlopen("https://itunes.apple.com/search?" + q, timeout=20) as r:
        for x in json.load(r)["results"]:
            if polos(artis.split(",")[0]) in polos(x["artistName"]) and polos(judul) in polos(x["trackName"]):
                return x["artworkUrl100"].replace("100x100", "500x500")

data = json.load(open("bank.json", encoding="utf-8"))
os.makedirs("sampul", exist_ok=True)
for s in data:
    if "artist" not in s:
        s["title"], s["artist"] = rapi(s["title"])
    if not s.get("cover"):
        file = "sampul/" + hashlib.md5(s["url"].encode()).hexdigest()[:10] + ".jpg"
        try:
            url = cari(s["title"], s["artist"])
            if url:
                urllib.request.urlretrieve(url, file)
                s["cover"] = file
            else:
                print("Tidak ketemu:", s["title"])
        except Exception as e:
            print("Gagal:", s["title"], e)
        time.sleep(3)
json.dump(data, open("bank.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)

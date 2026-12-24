import html
import re
import ssl
import urllib.request

try:
  link = input("Tempel (Paste) link playlist Spotify di sini, lalu Enter: ")

  # Ubah link biasa menjadi link embed Spotify agar semua lagu muncul di HTML
  embed_url = link.replace("/playlist/", "/embed/playlist/").split("?")[0]

  # Abaikan pengecekan sertifikat SSL yang menyebabkan error di Windows
  konteks_ssl = ssl._create_unverified_context()

  req = urllib.request.Request(
      embed_url, headers={"User-Agent": "Mozilla/5.0"}
  )
  html_text = (
      urllib.request.urlopen(req, context=konteks_ssl).read().decode("utf-8")
  )

  # Ekstrak pasangan judul dan artis dari data halaman
  tracks = re.findall(
      r'"title":"([^"]+)","subtitle":"([^"]+)"', html.unescape(html_text)
  )

  # Hapus nama pembuat playlist di urutan pertama jika ikut terbaca
  lagu_list = [f"{artis} - {judul}" for judul, artis in tracks[1:]]

  with open("daftar_lagu.txt", "a", encoding="utf-8") as target:
    for baris in lagu_list:
      target.write(baris + "\n")
      print("Ditambahkan:", baris)

  print(f"\nSUKSES! {len(lagu_list)} lagu berhasil masuk ke daftar_lagu.txt.")

except Exception as e:
  print(f"\nTERJADI ERROR: {e}")

input("\nTekan Enter untuk keluar...")

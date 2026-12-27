import importlib.util
import sys
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

fake_yt = types.ModuleType("yt_dlp")
fake_yt.YoutubeDL = object
sys.modules["yt_dlp"] = fake_yt

fake_bank = types.ModuleType("isi_bank")
fake_bank.ROOT = ROOT
fake_bank.FOLDER_VIDEO = ROOT / "temp_video"
fake_bank.FORMAT_VIDEO = "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]"
fake_bank.muat_video = lambda: []
fake_bank.simpan_video = lambda _data: None
fake_bank.unggah_video = lambda *_args: "drive-id"
sys.modules["isi_bank"] = fake_bank

spec = importlib.util.spec_from_file_location("video_lama", ROOT / "video_lama.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class VideoBackfillMatchingTests(unittest.TestCase):
    def test_normalizes_unicode_and_punctuation(self):
        self.assertEqual(module.normalisasi("eńau & Ari Lesmana"), "enau and ari lesmana")
        self.assertEqual(module.kunci("Hindia", "Satu-Bulan"), module.kunci("hindia", "Satu Bulan"))

    def test_accepts_exact_title_and_artist(self):
        ok, score, reason = module.cocok_kandidat(
            "Hindia",
            "Evaluasi",
            {"title": "Hindia - Evaluasi (Official Music Video)", "uploader": "Hindia"},
        )
        self.assertTrue(ok)
        self.assertGreaterEqual(score, 0.9)
        self.assertIn("cocok", reason)

    def test_rejects_similar_but_different_title(self):
        ok, _, reason = module.cocok_kandidat(
            "Hindia",
            "Evaluasi",
            {"title": "Hindia - Evakuasi (Official Video)", "uploader": "Hindia"},
        )
        self.assertFalse(ok)
        self.assertIn("judul", reason)

    def test_rejects_exact_title_from_wrong_artist(self):
        ok, _, reason = module.cocok_kandidat(
            "wave to earth",
            "love.",
            {"title": "LOVE (Official Audio)", "uploader": "Keyshia Cole", "channel": "Keyshia Cole"},
        )
        self.assertFalse(ok)
        self.assertIn("identitas artis tidak lengkap", reason)

    def test_accepts_multiple_artist_credit_across_title_and_uploader(self):
        ok, _, _ = module.cocok_kandidat(
            "Daniel Caesar, H.E.R.",
            "Best Part",
            {"title": "Best Part feat. H.E.R.", "uploader": "Daniel Caesar"},
        )
        self.assertTrue(ok)

    def test_rejects_solo_version_when_song_is_credited_to_multiple_artists(self):
        ok, _, reason = module.cocok_kandidat(
            "Daniel Caesar, H.E.R.",
            "Best Part",
            {"title": "Best Part", "uploader": "H.E.R."},
        )
        self.assertFalse(ok)
        self.assertIn("identitas artis tidak lengkap", reason)

    def test_rejects_short_partial_title_candidate(self):
        ok, _, reason = module.cocok_kandidat(
            "Daniel Caesar, H.E.R.",
            "Best Part feat. H.E.R.",
            {"title": "Best", "uploader": "Daniel Caesar"},
        )
        self.assertFalse(ok)
        self.assertIn("judul", reason)

    def test_parses_manual_url_override_with_normalized_song_key(self):
        overrides = module.parse_overrides([
            {
                "artist": "eńau & Ari Lesmana",
                "title": "Sesi Potret",
                "youtube_url": "https://youtu.be/abc123",
            }
        ])
        self.assertEqual(
            overrides[module.kunci("enau and Ari Lesmana", "Sesi-Potret")],
            "https://youtu.be/abc123",
        )

    def test_rejects_duplicate_manual_override_for_same_song(self):
        with self.assertRaises(RuntimeError):
            module.parse_overrides([
                {"artist": "Hindia", "title": "Evaluasi", "youtube_url": "https://youtu.be/one"},
                {"artist": "hindia", "title": "evaluasi", "youtube_url": "https://youtu.be/two"},
            ])

    def test_rejects_incomplete_manual_override(self):
        with self.assertRaises(RuntimeError):
            module.parse_overrides([
                {"artist": "Hindia", "title": "Evaluasi"}
            ])

    def test_rejects_non_youtube_manual_override_url(self):
        with self.assertRaises(RuntimeError):
            module.parse_overrides([
                {"artist": "Hindia", "title": "Evaluasi", "youtube_url": "https://example.com/video"}
            ])

    def test_candidate_selection_prefers_matching_result(self):
        entries = [
            {"id": "wrong", "title": "Hindia - Evakuasi", "uploader": "Hindia"},
            {"id": "right", "title": "Hindia - Evaluasi (Lyrics)", "uploader": "Hindia"},
        ]
        chosen, report = module.pilih_kandidat("Hindia", "Evaluasi", entries)
        self.assertEqual(chosen["id"], "right")
        self.assertTrue(report[0]["accepted"])


if __name__ == "__main__":
    unittest.main(verbosity=2)

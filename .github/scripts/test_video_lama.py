import importlib.util
import json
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

    def test_403_downloads_use_mweb_po_token_client(self):
        options = module.opsi_youtube_403()
        self.assertEqual(options, {
            "extractor_args": {
                "youtube": {
                    "player_client": ["mweb"],
                }
            }
        })

    def test_queue_prioritizes_recovery_then_pending_then_retries(self):
        recovery = ("Hindia", "Upload Pending")
        pending = ("Hindia", "Belum Dicoba")
        failed = ("Hindia", "HTTP 403")
        review = ("Hindia", "Butuh Review")
        state = {
            module.kunci_state(*recovery): {"status": "upload_pending"},
            module.kunci_state(*pending): {"status": "pending"},
            module.kunci_state(*failed): {"status": "download_failed"},
            module.kunci_state(*review): {"status": "needs_review"},
        }
        ordered = module.susun_antrean([review, failed, pending, recovery], state, {})
        self.assertEqual(ordered, [recovery, pending, failed, review])

    def test_manual_override_moves_review_item_to_front(self):
        pending = ("Hindia", "Pending")
        review = ("Hindia", "Perlu Manual")
        state = {
            module.kunci_state(*pending): {"status": "pending"},
            module.kunci_state(*review): {"status": "needs_review"},
        }
        overrides = {module.kunci(*review): "https://youtu.be/abc123"}
        ordered = module.susun_antrean([pending, review], state, overrides)
        self.assertEqual(ordered, [review, pending])
        self.assertFalse(module.harus_ditinjau_manual(*review, state, overrides))

    def test_review_candidates_are_not_searched_again_without_approval(self):
        song = ("Hildir Svensson, Six Dior", "Innocence")
        state = {module.kunci_state(*song): {"status": "needs_review"}}
        self.assertTrue(module.harus_ditinjau_manual(*song, state, {}))
        overrides = {module.kunci(*song): "https://youtu.be/abc123"}
        self.assertFalse(module.harus_ditinjau_manual(*song, state, overrides))

    def test_committed_manual_overrides_match_all_remaining_tracks(self):
        override_path = ROOT / "video_lama_overrides.approved.json"
        self.assertTrue(override_path.exists(), "Approved manual override file must be committed.")
        data = json.loads(override_path.read_text(encoding="utf-8"))
        overrides = module.parse_overrides(data)
        self.assertEqual(module.baca_overrides(), overrides, "The loader must read shared approved overrides.")
        expected = {
            module.kunci("Daniel Caesar, H.E.R.", "Best Part (feat. H.E.R.)"),
            module.kunci("The Weeknd, Ariana Grande", "Die For You (with Ariana Grande) - Remix"),
            module.kunci("Bring Me The Horizon", "Drown (New)"),
            module.kunci("Hildir Svensson, Six Dior", "Innocence"),
            module.kunci("Coldplay", "Fix You"),
        }
        self.assertEqual(set(overrides), expected)
        bank = json.loads((ROOT / "bank.json").read_text(encoding="utf-8"))
        catalog = json.loads((ROOT / "video.json").read_text(encoding="utf-8"))
        bank_keys = {module.kunci(item.get("artist", ""), item.get("title", "")) for item in bank}
        catalog_keys = {module.kunci(item.get("artist", ""), item.get("title", "")) for item in catalog}
        self.assertTrue(expected.issubset(bank_keys), "Every override must match a real bank.json song.")
        # Lagu yang videonya sedang diganti boleh belum ada sampai video_lama.py dijalankan.
        menunggu = {module.kunci("Coldplay", "Fix You")} - catalog_keys
        self.assertTrue((expected - menunggu).issubset(catalog_keys), "Every approved override must now be present in video.json.")
        by_youtube_id = {str(item.get("youtube_id", "")): item for item in catalog}
        for item in data:
            if module.kunci(item["artist"], item["title"]) in menunggu:
                continue
            video_id = item["youtube_url"].split("v=", 1)[-1].split("&", 1)[0]
            self.assertIn(video_id, by_youtube_id, f"Approved YouTube source {video_id} is missing from video.json.")
            entry = by_youtube_id[video_id]
            self.assertEqual(
                module.kunci(entry.get("artist", ""), entry.get("title", "")),
                module.kunci(item["artist"], item["title"]),
                f"YouTube source {video_id} is attached to the wrong artist/title.",
            )
        youtube_ids = [str(item.get("youtube_id", "")) for item in catalog]
        self.assertEqual(len(youtube_ids), len(set(youtube_ids)), "video.json must not contain duplicate YouTube IDs.")


if __name__ == "__main__":
    unittest.main(verbosity=2)

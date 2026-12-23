import json
import unittest
from unittest.mock import patch


class DailyArtTests(unittest.TestCase):
    def test_hours_cover_global_midnights_with_one_hour_lead(self):
        import datetime as dt

        from daily_art import required_dates

        def at(hour):
            return required_dates(dt.datetime(2027, 1, 1, hour, tzinfo=dt.UTC))

        self.assertEqual(at(8), ["2026-12-31", "2027-01-01"])
        self.assertEqual(at(9), ["2026-12-31", "2027-01-01", "2027-01-02"])
        self.assertEqual(at(12), ["2027-01-01", "2027-01-02"])

    def test_public_audit_fails_for_missing_or_repeated_images_and_stale_heartbeat(self):
        import datetime as dt

        import daily_art as art

        now = dt.datetime(2026, 12, 17, 1, tzinfo=dt.UTC)
        beat = {"at": now.timestamp() * 1000, "status": "current"}

        def calendar(path, date):
            text = [date + str(i) for i in range(6)]
            if path.startswith("order"):
                return {"events": [{"year": 1915, "text": t} for t in text]}
            return {"targetYear": 1914, "events": text}

        with (
            patch.object(art, "read", side_effect=lambda _: json.dumps(beat)),
            patch.object(art, "calendar", side_effect=calendar),
            patch.object(art, "inspect") as image,
        ):
            image.side_effect = lambda k: k
            self.assertEqual(art.audit(now), [])
            missing = art.edition_key(1914, "2026-12-160")
            image.side_effect = lambda k: None if k == missing else k
            self.assertIn("2026-12-16 Classic 5/6", art.audit(now)[0])
            image.side_effect = lambda k: "same"
            self.assertIn("repeated", art.audit(now)[0])
            image.side_effect = lambda k: k
            beat["at"] -= 1800000
            self.assertIn("missed two", art.audit(now)[0])
            beat.update(at=now.timestamp() * 1000, status="unconfigured")
            self.assertIn("credential missing", art.audit(now)[0])

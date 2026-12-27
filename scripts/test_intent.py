"""Keep Chrondle's numbered promises reachable by the studio's scheduled walks."""
from pathlib import Path
import re
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[1]
AUTOMATIONS = ROOT / "automations"


class IntentTests(unittest.TestCase):
    def test_studio_orders(self):
        self.assertEqual(tomllib.loads((AUTOMATIONS / "packs.toml").read_text()), {
            "packs": ["foundations", "studio-craft", "game-design"],
        })
        orders = set(AUTOMATIONS.glob("*.toml")) - {AUTOMATIONS / "packs.toml"}
        self.assertTrue(orders)
        for path in orders:
            order = tomllib.loads(path.read_text())
            self.assertEqual(order.get("id", path.stem), path.stem)
            for field in ("trigger", "action", "fence", "proof"):
                self.assertTrue(order[field].strip(), f"{path.name} lacks {field}")

    def test_walks_cover_all_promises(self):
        promises = set()
        for path in (ROOT / "intent").glob("*.md"):
            # Hands stops at a second-level heading. Design files are separate.
            text = path.read_text()
            self.assertTrue(text.startswith("# "), path.name)
            self.assertNotRegex(text, r"(?m)^(?:## |- )", path.name)
            numbers = re.findall(r"(?m)^([1-9][0-9]{0,3})\. +\S", text)
            self.assertTrue(numbers, path.name)
            self.assertEqual(len(numbers), len(set(numbers)), path.name)
            promises.update(f"{path.stem}/{n}" for n in numbers)

        for name in ("overview", "invite-is-turn-one-and-honest-v0",
                     "overmind-native-foundations", "passwordless-accounts-and-continuity"):
            self.assertIn(f"{name}/1", promises)

        covered = set()
        for path in (AUTOMATIONS / "simulacra").glob("*.md"):
            text = path.read_text()
            self.assertTrue(text.startswith("+++\n"), path.name)
            header, body = text[4:].split("\n+++\n", 1)
            meta = tomllib.loads(header)
            self.assertIn(meta["schedule"], {"daily", "every-2d", "weekly"})
            refs = meta["verifies"]
            self.assertIsInstance(refs, list)
            self.assertTrue(refs, path.name)
            self.assertEqual(len(refs), len(set(refs)), path.name)
            self.assertFalse(set(refs) - promises, f"{path.name} has unknown IDs")
            covered.update(refs)
            story, observer = body.split("\n## Observer\n")
            self.assertTrue(story.strip().startswith("# ") and observer.strip(), path.name)
        self.assertSetEqual(promises, covered)


if __name__ == "__main__":
    unittest.main()

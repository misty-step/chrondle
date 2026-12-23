"""Each release publishes its own notes, whichever heading size its version uses."""

import json
import unittest
from pathlib import Path

from release_notes import notes

CHANGELOG = """# Changelog

## [0.26.1](https://example.com) (2026-12-23)

### What's new

- The fix.

# [0.26.0](https://example.com) (2026-12-23)

- The feature.

## [0.25.10](https://example.com) (2026-12-22)

- Older.
"""


class ReleaseNotesTest(unittest.TestCase):
    def test_fix_release_does_not_repeat_the_feature_before_it(self):
        self.assertEqual(notes(CHANGELOG, "0.26.1"), "### What's new\n\n- The fix.")

    def test_feature_release_stops_at_an_older_fix(self):
        self.assertEqual(notes(CHANGELOG, "0.26.0"), "- The feature.")

    def test_missing_or_similar_version_fails(self):
        for version in ("0.26.2", "0.25.1", "0.2"):
            with self.assertRaises(SystemExit):
                notes(CHANGELOG, version)

    def test_the_version_being_released_has_notes(self):
        version = json.loads(Path("package.json").read_text())["version"]
        self.assertTrue(notes(Path("CHANGELOG.md").read_text(), version))

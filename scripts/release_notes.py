"""Print one version's own CHANGELOG.md entry, or fail instead of printing another's."""

import re
import sys
from pathlib import Path


def notes(changelog, version):
    # Features are headed "# [x.y.0]" and fixes "## [x.y.z]". Both end the entry above.
    entries = re.split(r"^##? (?=\S)", changelog, flags=re.MULTILINE)
    own = [e for e in entries if re.match(rf"\[?{re.escape(version)}[\]\s]", e)]
    if len(own) != 1:
        raise SystemExit(f"Expected one CHANGELOG.md entry for {version}, found {len(own)}")
    _, _, body = own[0].partition("\n")
    if not body.strip():
        raise SystemExit(f"The CHANGELOG.md entry for {version} is empty")
    return body.strip()


if __name__ == "__main__":
    print(notes(Path("CHANGELOG.md").read_text(), sys.argv[1]))

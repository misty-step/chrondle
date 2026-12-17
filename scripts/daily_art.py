"""Independent read-only probe of the live calendars, public prints and press heartbeat."""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import hashlib
import json
import re
import sys
import unicodedata
import urllib.request

SITE = "https://www.chrondle.app/api/prints/"
CALENDAR = "https://chrondle-backend.mistystep.io/api/query"


def required_dates(now):
    utc = now.astimezone(dt.timezone.utc)
    # UTC-12 keeps yesterday until 12:00 UTC. UTC+14 begins tomorrow at
    # 10:00 UTC. Require that edition an hour ahead of the first player.
    offsets = range(-1 if utc.hour < 12 else 0, 2 if utc.hour >= 9 else 1)
    return [(utc.date() + dt.timedelta(days=i)).isoformat() for i in offsets]


def read(url, data=None):
    headers = {"User-Agent": "Mozilla/5.0 ChrondleDailyArt/1", "Content-Type": "application/json"}
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=20) as r:
        if r.status != 200 or r.url != url:
            raise ValueError("Missing public resource")
        return r.read()


def calendar(path, date):
    args = {"page": 1, "pageSize": 1, "maxDate": date}
    data = json.loads(read(CALENDAR, json.dumps({"path": path, "args": [args]}).encode()))
    puzzle = data["value"]["puzzles"][0]
    if puzzle["date"] != date or len(puzzle["events"]) != 6:
        raise ValueError("Missing edition")
    return puzzle


def edition_key(year, text):
    # Mirrors src/lib/storyArt.ts. Never send story text or years to the log.
    a, b = 2166136261, 5381
    pair = [year, unicodedata.normalize("NFC", text.strip())]
    for char in json.dumps(pair, ensure_ascii=False, separators=(",", ":")):
        a = ((a ^ ord(char)) * 16777619) & 0xffffffff
        b = ((b * 33) ^ ord(char)) & 0xffffffff
    return f"{a:08x}{b:08x}"


def inspect(key):
    try:
        pointer = read(SITE + key)
        if not re.fullmatch(rb"[a-f0-9]{20}", pointer):
            return None
        body = read(SITE + pointer.decode("ascii"))
        if len(body) >= 5000 and body.startswith(b"\xff\xd8") and body.endswith(b"\xff\xd9"):
            return hashlib.sha256(body).hexdigest()
    except (OSError, ValueError):
        return None


def audit(now):
    errors = []
    try:
        beat = json.loads(read(SITE + "status"))
        age = now.timestamp() - beat["at"] / 1000
        if not -60 <= age < 1800:
            errors.append("Press missed two scheduled runs")
        if beat["status"] == "unconfigured":
            errors.append("Press credential missing")
        elif beat["status"] not in ("current", "pending", "submitted", "published", "awaiting puzzles"):
            errors.append("Press failed, stopped for budget, or has incomplete results")
    except Exception:
        errors.append("Press heartbeat unavailable")

    seen = {}
    for date in required_dates(now):
        for mode, path in (("Classic", "puzzles:getArchivePuzzles"), ("Order", "orderPuzzles:getArchiveOrderPuzzles")):
            try:
                puzzle = calendar(path, date)
                events = puzzle["events"]
                keys = ([edition_key(puzzle["targetYear"], text) for text in events] if mode == "Classic"
                        else [edition_key(e["year"], e["text"]) for e in events])
                with ThreadPoolExecutor(max_workers=4) as pool:
                    results = list(pool.map(inspect, keys))
                missing = [i for i, (key, digest) in enumerate(zip(keys, results), 1)
                           if not digest or seen.setdefault(digest, key) != key]
                summary = f"{date} {mode} {6-len(missing)}/6"
                print(summary, flush=True)
                if missing:
                    errors.append(f"{summary}, missing or repeated art in slots {missing}")
            except Exception:
                errors.append(f"{date} {mode} could not verify six events")
    return errors


def verify():
    failures = audit(dt.datetime.now(dt.timezone.utc))
    if failures:
        raise RuntimeError(" | ".join(failures))


if __name__ == "__main__":
    try:
        verify()
    except RuntimeError as error:
        print(f"::error::{error}", file=sys.stderr)
        sys.exit(1)

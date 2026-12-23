"""Switch existing Workers to tested versions. Only the operator backup touches data."""

import json
import os
import re
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import NamedTuple
from uuid import UUID

ACCOUNT = "b069014f6a46558ea9146fb6c4ff8f6c"
API = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/scripts"
WEB = "chrondle"
BACKEND = "chrondle-backend"
ORIGIN = "https://chrondle-backend.mistystep.io"
HOSTS = ("https://chrondle.mistystep.io", "https://chrondle.app", "https://www.chrondle.app")


class Version(NamedTuple):
    id: str
    sha: str


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(url, data=None, headers=None, expected=(200,)):
    req = urllib.request.Request(
        url, headers={"User-Agent": "ChrondleRelease/1", **(headers or {})}
    )
    if data is not None:
        req.data = json.dumps(data).encode()
        req.add_header("Content-Type", "application/json")
    try:
        response = urllib.request.build_opener(NoRedirect()).open(req, timeout=30)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        if response.status not in expected:
            raise RuntimeError(f"{url} returned HTTP {response.status}")
        return response.headers, response.read()


def provider(worker, path, data=None):
    _, body = request(
        f"{API}/{worker}/{path}",
        data,
        {"Authorization": "Bearer " + os.environ["CLOUDFLARE_API_TOKEN"]},
        expected=(200, 201),
    )
    result = json.loads(body)
    if not result["success"]:
        raise RuntimeError(f"Cloudflare failed for {worker}/{path}")
    return result["result"]


def active(worker):
    versions = provider(worker, "deployments")["deployments"][0]["versions"]
    if len(versions) != 1 or versions[0]["percentage"] != 100:
        raise RuntimeError(f"Expected one serving version for {worker}")
    return str(UUID(versions[0]["version_id"]))


def inspect(worker, version_id):
    version = provider(worker, "versions/" + version_id)
    sha = version["annotations"]["workers/message"].removeprefix("git:")
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise RuntimeError(f"Unknown source for {worker}")
    bindings = {b["name"]: b.get("text") for b in version["resources"]["bindings"]}
    if worker == WEB and bindings.get("NEXT_PUBLIC_CONVEX_URL") != ORIGIN:
        raise RuntimeError("Backend origin change requires separate data migration")
    if worker == BACKEND and bindings.get("REVISION") != sha:
        raise RuntimeError("Backend revision binding mismatch")
    return Version(version_id, sha)


def backup():
    _, body = request(
        ORIGIN + "/_backend/admin/backup",
        {},
        {
            "CF-Access-Client-Id": os.environ["CF_ACCESS_CLIENT_ID"],
            "CF-Access-Client-Secret": os.environ["CF_ACCESS_CLIENT_SECRET"],
        },
    )
    key = json.loads(body).get("key")
    if not re.fullmatch(r"backups/[0-9TZ-]+\.ndjson", key or ""):
        raise RuntimeError("Missing backup receipt")
    print("Recovery copy:", key)


def upload(worker, sha):
    directory = Path(".release/backend" if worker == BACKEND else ".release")
    config = directory / "wrangler.json"
    settings = json.loads(config.read_text())
    if (
        settings["name"] != worker
        or settings["account_id"] != ACCOUNT
        or not settings["no_bundle"]
        or "build" in settings
    ):
        raise RuntimeError("Unexpected deployment configuration")
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "upload.jsonl"
        env = {k: os.environ[k] for k in ("PATH", "HOME", "CLOUDFLARE_API_TOKEN")}
        env.update(CI="true", WRANGLER_SEND_METRICS="false", WRANGLER_OUTPUT_FILE_PATH=str(output))
        # Wrangler otherwise probes storage and may provision resources.
        subprocess.run(
            [
                "node_modules/.bin/wrangler",
                "versions",
                "upload",
                "--config",
                str(config),
                "--name",
                worker,
                "--no-experimental-provision",
                "--message",
                "git:" + sha,
            ],
            check=True,
            env=env,
            timeout=300,
        )
        rows = map(json.loads, output.read_text().splitlines())
        [row] = [r for r in rows if r["type"] == "version-upload" and r["worker_name"] == worker]
    version = inspect(worker, str(UUID(row["version_id"])))
    if version.sha != sha:
        raise RuntimeError(f"Uploaded the wrong source for {worker}")
    return version


def switch(worker, version):
    print("Setting", worker, "to", version)
    deployment = {
        "strategy": "percentage",
        "versions": [{"version_id": version.id, "percentage": 100}],
    }
    if worker == BACKEND:
        # By default its running object keeps the old code for up to five minutes. Neither a
        # release nor a way back can wait for that. Players' pages reconnect by themselves.
        deployment["code_update_strategy"] = {"mode": "immediate"}
    provider(worker, "deployments", deployment)


def verify(worker, version, release=None):
    if active(worker) != version.id:
        raise RuntimeError(f"Cloudflare serves the wrong {worker} version")
    # Only a healthy older revision may wait for propagation.
    origins = HOSTS if worker == WEB else (ORIGIN,)
    deadline = time.monotonic() + 120
    for origin in origins:
        path = "/api/health" if worker == WEB else "/_backend/version"
        while True:
            _, body = request(f"{origin}{path}?readback={time.time_ns()}")
            info = json.loads(body)
            if info["service"] != worker:
                raise RuntimeError(f"Wrong service at {origin}")
            if worker == WEB:
                if info["status"] != "ok" or info["checks"]["convex"] != "ok":
                    raise RuntimeError(f"Unhealthy game at {origin}")
            elif info["environment"] != "production":
                raise RuntimeError("Wrong backend environment")
            if info["revision"] == version.sha:
                if worker == BACKEND:
                    break
                if release and info.get("version") != release:
                    raise RuntimeError(f"Expected release {release} at {origin}")
                headers, robots = request(f"{origin}/robots.txt?readback={time.time_ns()}")
                if (
                    headers.get("X-Chrondle-Runtime") != "rust"
                    or b"Sitemap: https://chrondle.app/sitemap.xml" not in robots
                ):
                    raise RuntimeError(f"Discovery failed at {origin}")
                if headers.get("X-Chrondle-Revision") == version.sha:
                    break
            if time.monotonic() >= deadline or not re.fullmatch("[0-9a-f]{40}", info["revision"]):
                raise RuntimeError(f"Wrong revision at {origin}")
            time.sleep(3)
    print("Verified", worker, version)


def smoke():
    for path in ("/classic", "/order", "/table"):
        _, body = request(HOSTS[-1] + path)
        marker = b"Create table" if path == "/table" else b"Chrondle"
        if marker not in body or b"</html>" not in body or b'\\"digest\\"' in body:
            raise RuntimeError(f"Broken page at {path}")
    for path, code in (
        ("/api/table", 400),
        ("/api/stripe/checkout", 401),
        ("/api/webhooks/stripe", 400),
    ):
        request(HOSTS[-1] + path, {}, expected=(code,))


def backend_changed(old, sha):
    return bool(
        subprocess.check_output(
            ["git", "diff", "--name-only", old, sha, "--", "backend/", "convex/"]
        )
    )


def deploy(sha):
    old = {w: inspect(w, active(w)) for w in (WEB, BACKEND)}
    for worker, version in old.items():
        print("Previous", worker, version)
        subprocess.run(["git", "merge-base", "--is-ancestor", version.sha, sha], check=True)
        verify(worker, version)
    backend = old[BACKEND]
    attempted = []
    try:
        if backend_changed(backend.sha, sha):
            backup()
            backend = upload(BACKEND, sha)
            attempted.append(BACKEND)
            switch(BACKEND, backend)
            verify(BACKEND, backend)
        if old[WEB].sha != sha:
            web = upload(WEB, sha)
            attempted.append(WEB)
            switch(WEB, web)
            verify(WEB, web, json.loads(Path("package.json").read_text())["version"])
        smoke()
        verify(BACKEND, backend)
    except Exception:
        # Even an HTTP timeout can mean the switch happened. Restore the site
        # first, and try both writes before either potentially slow readback.
        if attempted:
            failures = []
            for worker in reversed(attempted):
                try:
                    switch(worker, old[worker])
                except Exception as error:  # noqa: BLE001 - always attempt both recoveries
                    failures.append(f"{worker} restore: {error}")
            for worker, previous in old.items():
                try:
                    verify(worker, previous)
                    if worker == WEB:
                        smoke()
                except Exception as error:  # noqa: BLE001 - always attempt both recoveries
                    failures.append(f"{worker} readback: {error}")
            if failures:
                raise RuntimeError("ROLLBACK INCOMPLETE: " + ", ".join(failures))
            print("Prior versions recovered. No data restored.")
        raise


if __name__ == "__main__":
    deploy(os.environ["GITHUB_SHA"])

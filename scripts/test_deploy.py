"""Rehearse the same release and recovery path with no network or credentials."""

import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import deploy
from deploy import BACKEND, WEB, Version

SHA = "c" * 40


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.old = {WEB: Version(str(uuid4()), "a" * 40), BACKEND: Version(str(uuid4()), "b" * 40)}
        self.new = {w: Version(str(uuid4()), SHA) for w in self.old}
        self.live = self.old.copy()
        self.events = []
        self.failure = None
        self.enterContext(
            patch.dict(
                os.environ,
                CLOUDFLARE_API_TOKEN="fake",
                CF_ACCESS_CLIENT_ID="id",
                CF_ACCESS_CLIENT_SECRET="fake",
            )
        )
        self.enterContext(patch.object(deploy, "request", self.request))
        self.enterContext(patch("builtins.print"))
        self.upload = self.enterContext(
            patch.object(deploy, "upload", side_effect=lambda w, sha: self.new[w])
        )
        self.enterContext(patch.object(deploy.subprocess, "run"))
        self.diff = self.enterContext(patch.object(deploy, "backend_changed", return_value=True))

    def request(self, url, data=None, headers=None, expected=(200,)):
        def reply(result):
            return {}, json.dumps(result).encode()

        if url.startswith(deploy.API + "/"):
            worker, path = url[len(deploy.API) + 1 :].split("/", 1)
            current = self.live[worker]
            if path == "deployments" and data:
                version_id = data["versions"][0]["version_id"]
                target = self.new[worker] if version_id == self.new[worker].id else self.old[worker]
                self.assertEqual(data["versions"], [{"version_id": target.id, "percentage": 100}])
                # Cloudflare lets the running backend keep its old code for five minutes otherwise.
                strategy = {"mode": "immediate"} if worker == BACKEND else None
                self.assertEqual(data.get("code_update_strategy"), strategy)
                restoring = target == self.old[worker]
                self.events.append(("restore " if restoring else "switch ") + worker)
                if self.failure == "restore" and restoring and worker == WEB:
                    raise RuntimeError("site recovery unavailable")
                self.live[worker] = target
                if self.failure == "timeout" and not restoring and worker == WEB:
                    raise TimeoutError("lost response")
                result = {}
            elif path == "deployments":
                versions = [{"version_id": current.id, "percentage": 100}]
                result = {"deployments": [{"versions": versions}]}
            else:
                self.assertEqual(path, "versions/" + current.id)
                result = {
                    "annotations": {"workers/message": "git:" + current.sha},
                    "resources": {
                        "bindings": [
                            {"name": "REVISION", "text": current.sha},
                            {"name": "NEXT_PUBLIC_CONVEX_URL", "text": deploy.ORIGIN},
                        ]
                    },
                }
            return reply({"success": True, "result": result})
        if url == deploy.ORIGIN + "/_backend/admin/backup":
            self.assertEqual(data, {})
            self.assertEqual(
                headers, {"CF-Access-Client-Id": "id", "CF-Access-Client-Secret": "fake"}
            )
            self.events.append("backup")
            if self.failure == "refused":
                raise RuntimeError("HTTP 403")
            return reply(
                {}
                if self.failure == "backup"
                else {"key": "backups/2026-12-23T12-00-00-001Z.ndjson"}
            )
        if "/_backend/version?" in url:
            sha = self.live[BACKEND].sha
            if sha == SHA:
                self.events.append("backend verified")
                if self.failure == "backend":
                    raise RuntimeError("backend failed")
            return reply({"service": BACKEND, "environment": "production", "revision": sha})
        sha = self.live[WEB].sha
        if "/api/health?" in url:
            return reply(
                {
                    "service": WEB,
                    "revision": sha,
                    "version": json.loads(Path("package.json").read_text())["version"],
                    "status": "ok",
                    "checks": {"convex": "ok"},
                }
            )
        if "/robots.txt?" in url:
            return (
                {"X-Chrondle-Runtime": "rust", "X-Chrondle-Revision": sha},
                b"Sitemap: https://chrondle.app/sitemap.xml",
            )
        if url.endswith("/classic") and sha == SHA and self.failure in ("site", "restore"):
            return {}, b"Broken game"
        return {}, b"Chrondle Create table</html>"

    def test_backend_first(self):
        deploy.deploy(SHA)
        self.diff.assert_called_once_with(self.old[BACKEND].sha, SHA)
        self.assertEqual(
            self.events,
            [
                "backup",
                "switch " + BACKEND,
                "backend verified",
                "switch " + WEB,
                "backend verified",
            ],
        )
        self.assertEqual(self.live, self.new)

    def test_missing_receipt_stops_before_promotion(self):
        self.failure = "backup"
        with self.assertRaisesRegex(RuntimeError, "receipt"):
            deploy.deploy(SHA)
        self.assertEqual(self.events, ["backup"])
        self.upload.assert_not_called()

    def test_failed_backup_stops_before_upload(self):
        self.failure = "refused"
        with self.assertRaisesRegex(RuntimeError, "403"):
            deploy.deploy(SHA)
        self.assertEqual(self.events, ["backup"])
        self.upload.assert_not_called()

    def test_bad_backend_never_switches_site(self):
        self.failure = "backend"
        with self.assertRaisesRegex(RuntimeError, "backend failed"):
            deploy.deploy(SHA)
        self.assertEqual(self.live, self.old)
        self.assertNotIn("switch " + WEB, self.events)

    def test_site_failure_or_lost_reply_recovers_both_and_fails(self):
        for failure in ("site", "timeout"):
            self.failure = failure
            with self.assertRaises((RuntimeError, TimeoutError)):
                deploy.deploy(SHA)
            self.assertEqual(self.events[-2:], ["restore " + WEB, "restore " + BACKEND])
            self.assertEqual(self.live, self.old)

    def test_failed_restore_does_not_skip_other_worker(self):
        self.failure = "restore"
        with self.assertRaisesRegex(RuntimeError, "ROLLBACK INCOMPLETE"):
            deploy.deploy(SHA)
        self.assertEqual(self.live[BACKEND], self.old[BACKEND])

    def test_web_only_never_touches_backend(self):
        self.diff.return_value = False
        self.failure = "site"
        with self.assertRaisesRegex(RuntimeError, "Broken page"):
            deploy.deploy(SHA)
        self.assertEqual(self.events, ["switch " + WEB, "restore " + WEB])
        self.assertEqual(self.live, self.old)

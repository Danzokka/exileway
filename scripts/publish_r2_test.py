import contextlib
import hashlib
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import publish_r2
from publish_r2 import PublishError, publish

URL = "https://exileway.example.workers.dev"
SETUP = "v0.2.2/exileway-setup.exe"


class PublishTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        (self.folder / "exileway-setup.exe").write_bytes(b"installer")
        (self.folder / "exileway-setup.exe.sig").write_text("signature")
        (self.folder / "notes.md").write_text("- Novo, com acento: ção\n", "utf-8")
        self.write_latest()
        self.bucket = {"latest.json": b"old"}
        self.order = []

    def write_latest(self, version="0.2.2", signature="signature"):
        (self.folder / "latest.json").write_text(json.dumps({
            "version": version, "notes": "ção", "platforms": {"windows-x86_64": {"signature": signature, "url": "https://github.com/x"}}}))

    def put(self, key, path, *options):
        if options and key in self.bucket:
            raise PublishError(f"{key} já existe")
        self.bucket[key] = Path(path).read_bytes()
        self.order.append(key)

    def fetch(self, url):
        self.order.append(url)
        return hashlib.sha256(self.bucket[url.removeprefix(URL + "/")]).hexdigest()

    def publish(self, **changes):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            publish(self.folder, URL, **{"put": self.put, "fetch": self.fetch, **changes})
        return out.getvalue()

    def assert_refused(self, message, **changes):
        with self.assertRaisesRegex(PublishError, message):
            self.publish(**changes)
        self.assertEqual(self.bucket["latest.json"], b"old")

    def test_latest_changes_last_and_points_to_the_new_address(self):
        self.publish()
        self.assertEqual(self.order, [
            SETUP, f"{SETUP}.sig", "v0.2.2/notes.md", "v0.2.2/latest.json",
            f"{URL}/{SETUP}", f"{URL}/{SETUP}.sig", f"{URL}/v0.2.2/notes.md", "latest.json"])
        latest = json.loads(self.bucket["latest.json"])
        self.assertEqual(latest["platforms"]["windows-x86_64"], {"signature": "signature", "url": f"{URL}/{SETUP}"})
        self.assertEqual(latest["notes"], "ção")
        # o latest.json que vai para o GitHub continua como o sign.sh escreveu
        self.assertIn("https://github.com/x", (self.folder / "latest.json").read_text())

    def test_a_version_that_exists_is_refused_and_kept(self):
        self.bucket[SETUP] = b"published"
        self.assert_refused("já existe")
        self.assertEqual(self.bucket, {"latest.json": b"old", SETUP: b"published"})

    def test_any_failure_before_the_end_keeps_the_old_version_visible(self):
        for broken in (SETUP, f"{SETUP}.sig", "v0.2.2/notes.md", "v0.2.2/latest.json"):
            with self.subTest(broken):
                self.bucket = {"latest.json": b"old"}

                def put(key, path, *options):
                    if key == broken:
                        raise PublishError("caiu")
                    self.put(key, path, *options)
                self.assert_refused("caiu", put=put)

    def test_a_download_that_differs_is_refused(self):
        for changed in (SETUP, f"{SETUP}.sig"):
            with self.subTest(changed):
                self.bucket = {"latest.json": b"old"}
                self.assert_refused("não é igual", fetch=lambda url: "other" if url.endswith(changed) else self.fetch(url))

    def test_bad_input_sends_nothing(self):
        self.write_latest(signature="other")
        self.assert_refused("assinatura")
        self.write_latest(version="../0.2.2")
        self.assert_refused("versão inválida")
        self.write_latest()
        (self.folder / "notes.md").unlink()
        self.assert_refused("notes.md")
        self.assertEqual(self.order, [])
        with self.assertRaisesRegex(PublishError, "https"):
            publish(self.folder, "http://example.test", self.put)

    def test_dry_run_only_talks(self):
        out = self.publish(dry_run=True)
        self.assertEqual(self.order, [])
        self.assertIn("trocaria latest.json pela versão 0.2.2", out)

    def test_aws_failures_become_messages(self):
        for stderr, message in (("An error occurred (PreconditionFailed) when calling", "já existe no bucket"), ("no route", "falhou: no route")):
            with self.subTest(message), mock.patch.object(subprocess, "run", return_value=mock.Mock(returncode=254, stderr=stderr)):
                with self.assertRaisesRegex(PublishError, message):
                    publish_r2.aws("account", "bucket", SETUP, "x")


if __name__ == "__main__":
    unittest.main()

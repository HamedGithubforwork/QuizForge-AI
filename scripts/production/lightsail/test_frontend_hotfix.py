from __future__ import annotations
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest

from scripts.production.lightsail.frontend_hotfix import REMOTE_APPLY


class FrontendHotfixTests(unittest.TestCase):
    def test_remote_hotfix_is_frontend_only_with_atomic_rollback(self):
        self.assertIn("/opt/quizforge/frontend", REMOTE_APPLY)
        self.assertIn(".frontend-rollback-", REMOTE_APPLY)
        self.assertIn('move_directory "$live" "$backup" "$original_id"', REMOTE_APPLY)
        self.assertIn('move_directory "$backup" "$live" "$original_id"', REMOTE_APPLY)
        self.assertIn('mv -nT -- "$1" "$2"', REMOTE_APPLY)
        self.assertNotIn('rm -rf /opt/quizforge/frontend', REMOTE_APPLY)
        self.assertIn("--force-recreate --no-deps web", REMOTE_APPLY)
        self.assertIn("Continue to your existing account", REMOTE_APPLY)
        self.assertIn("New here? Start with a fresh account", REMOTE_APPLY)
        self.assertNotIn('b"Sign in or create account"', REMOTE_APPLY)
        self.assertIn("quizfromnotes.com:443:127.0.0.1", REMOTE_APPLY)
        self.assertIn("https_ready=0", REMOTE_APPLY)
        self.assertIn("for _ in $(seq 1 30)", REMOTE_APPLY)
        self.assertIn('test "$https_ready" -eq 1', REMOTE_APPLY)
        self.assertNotIn("route53", REMOTE_APPLY.lower())
        self.assertNotIn("generation_policy", REMOTE_APPLY)
        self.assertNotIn("OPENAI_API_KEY", REMOTE_APPLY)
        self.assertNotIn("systemctl enable", REMOTE_APPLY)
        self.assertNotIn("systemctl disable", REMOTE_APPLY)


@unittest.skipUnless(sys.platform == "linux", "Exercises the Linux host script in a temporary directory")
class FrontendSwapTests(unittest.TestCase):
    # Only filesystem operations inside the fixture run for real. Replace all
    # service, ownership, network and delay commands before sourcing the script.
    STUBS = r"""
    systemctl() { :; }
    chown() { :; }
    sleep() { :; }
    curl() { [ "$fault" != https-rollback ]; }
    docker() {
      if [ "$1" = compose ]; then
        cat "$live/index.html" >> restarted
        [ "$fault" != restart ] || return 1
        if [ "$fault" = https-rollback ]; then
          same_directory "$live" "$stage_id" || return 1
          stat -c '%d:%i' -- "$live" > mounted
        fi
        if [ "$fault" = candidate-start ] && same_directory "$live" "$stage_id"; then
          return 1
        fi
      else
        echo running
      fi
    }
    mv() {
      if [ "$3" = "$stage" ] && [ "$fault" != success ] &&
          [ "$fault" != candidate-start ] && [ "$fault" != https-rollback ]; then
        if [ "$fault" = conflict ]; then
          mkdir "$live"
          echo unrelated > "$live/index.html"
        fi
        return 42
      fi
      if [ "$3" = "$backup" ] && [ "$fault" = no-restore ]; then
        return 0  # A no-clobber move can report success without restoring.
      fi
      command mv "$@"
    }
    fault="$3"
    """

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.live = self.root / "frontend"
        self.live.mkdir()
        (self.live / "index.html").write_text("original\n")
        self.original = self.live.stat().st_ino
        (self.root / "current").mkdir()
        (self.root / "current/compose.json").write_text("{}")
        for name in ("launch-approved", "database-initialized"):
            (self.root / name).touch()
        candidate = self.root / "index.html"
        candidate.write_text("Continue to your existing account\nNew here? Start with a fresh account\n")
        self.tree = hashlib.sha256(b"index.html\0" + hashlib.sha256(candidate.read_bytes()).digest()).hexdigest()
        self.backup = self.root / f".frontend-rollback-{self.tree}"
        with tarfile.open(self.root / "candidate.tar.gz", "w:gz") as archive:
            archive.add(candidate, arcname="index.html")

    def promoted_layout(self):
        sha = "a" * 40
        release = self.root / "releases" / sha
        release.parent.mkdir()
        current = self.root / "current"
        current.rename(release)
        current.symlink_to(release)
        snapshot = self.root / "frontends" / sha
        snapshot.parent.mkdir()
        self.live.rename(snapshot)
        self.live.symlink_to(snapshot)
        return snapshot

    def apply(self, fault, expected_code):
        script = REMOTE_APPLY.replace("/opt/quizforge/", "$PWD/").replace("/etc/quizforge/", "./")
        self.assertNotIn("/opt/", script)
        self.assertNotIn("/etc/", script)
        result = subprocess.run(
            ["bash", "-s", "--", "candidate.tar.gz", self.tree, fault],
            input=self.STUBS + script, text=True, cwd=self.root, env={"PATH": os.environ["PATH"]},
            capture_output=True, timeout=15,
        )
        self.assertEqual(result.returncode, expected_code, result.stderr)
        self.assertEqual("QF_RESULT=" in result.stdout, expected_code == 0)
        stage = self.root / f".frontend-hotfix-{self.tree}"
        if fault == "https-rollback":
            mounted = (self.root / "mounted").read_text().strip()
            self.assertEqual(f"{stage.stat().st_dev}:{stage.stat().st_ino}", mounted)
            self.assertEqual((stage / "index.html").read_bytes(), (self.root / "index.html").read_bytes())
        else:
            self.assertFalse(stage.exists())

    def test_promoted_link_becomes_directory_without_mutating_snapshot(self):
        snapshot = self.promoted_layout()
        self.apply("success", 0)
        self.assertFalse(self.live.is_symlink())
        self.assertEqual((self.live / "index.html").read_bytes(), (self.root / "index.html").read_bytes())
        self.assertEqual((snapshot / "index.html").read_text(), "original\n")
        self.assertFalse(self.backup.is_symlink())

    def test_failure_restores_exact_promoted_link(self):
        snapshot = self.promoted_layout()
        inode = self.live.lstat().st_ino
        self.apply("second-move", 42)
        self.assertEqual(self.live.lstat().st_ino, inode)
        self.assertEqual(self.live.readlink(), snapshot)
        self.assertEqual((snapshot / "index.html").read_text(), "original\n")
        self.assertEqual((self.root / "restarted").read_text(), "original\n")

    def test_invalid_promoted_links_are_rejected_before_swap(self):
        snapshot = self.promoted_layout()
        unrelated = self.root / "frontends" / ("b" * 40)
        unrelated.mkdir()
        (unrelated / "index.html").write_text("unrelated\n")
        for target in (unrelated, self.root / "missing", snapshot.relative_to(self.root)):
            with self.subTest(target=target):
                self.live.unlink()
                self.live.symlink_to(target)
                self.apply("success", 1)
                self.assertEqual(self.live.readlink(), target)
                self.assertFalse((self.root / "restarted").exists())
                self.assertEqual((unrelated / "index.html").read_text(), "unrelated\n")

    def test_failed_https_and_rollback_restart_preserve_mounted_candidate(self):
        snapshot = self.promoted_layout()
        self.apply("https-rollback", 71)
        self.assertEqual(self.live.readlink(), snapshot)
        self.assertEqual((self.root / "restarted").read_text(),
                         (self.root / "index.html").read_text() + "original\n")

    def test_second_move_failure_restores_original_before_restart(self):
        self.apply("second-move", 42)
        self.assertEqual(self.live.stat().st_ino, self.original)
        self.assertEqual((self.root / "restarted").read_text(), "original\n")
        self.assertFalse(self.backup.exists())

    def test_unrelated_directory_is_preserved_alongside_backup(self):
        self.apply("conflict", 71)
        self.assertEqual((self.live / "index.html").read_text(), "unrelated\n")
        self.assertEqual(self.backup.stat().st_ino, self.original)
        self.assertFalse((self.root / "restarted").exists())

    def test_rollback_checks_that_the_original_really_moved(self):
        self.apply("no-restore", 71)
        self.assertFalse(self.live.exists())
        self.assertEqual(self.backup.stat().st_ino, self.original)
        self.assertFalse((self.root / "restarted").exists())

    def test_rollback_restart_failure_is_reported(self):
        self.apply("restart", 71)
        self.assertEqual(self.live.stat().st_ino, self.original)
        self.assertEqual((self.root / "restarted").read_text(), "original\n")

    def test_candidate_restart_failure_also_restores_original(self):
        self.apply("candidate-start", 1)
        self.assertEqual(self.live.stat().st_ino, self.original)
        self.assertEqual((self.root / "restarted").read_text(),
                         (self.root / "index.html").read_text() + "original\n")

    def test_success_restarts_only_the_candidate(self):
        self.apply("success", 0)
        self.assertEqual((self.root / "restarted").read_text(), (self.root / "index.html").read_text())
        self.assertFalse(self.backup.exists())


if __name__ == "__main__":
    unittest.main()

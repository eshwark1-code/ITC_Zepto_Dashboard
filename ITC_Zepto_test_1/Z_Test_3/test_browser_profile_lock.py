import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from browser_profile_lock import BrowserProfileError, browser_profile_lock


class BrowserProfileLockTests(unittest.TestCase):
    def test_lock_rejects_another_process_and_releases_afterward(self):
        child_code = """
import sys
from pathlib import Path
from browser_profile_lock import BrowserProfileError, browser_profile_lock

try:
    with browser_profile_lock(Path(sys.argv[1])):
        print("acquired")
except BrowserProfileError as error:
    print(error)
    raise SystemExit(23)
"""

        with tempfile.TemporaryDirectory(prefix="zepto-profile-lock-test-") as temp_dir:
            lock_path = Path(temp_dir) / "kw_p.lock"
            with browser_profile_lock(lock_path):
                busy = subprocess.run(
                    [sys.executable, "-c", child_code, str(lock_path)],
                    cwd=Path(__file__).resolve().parent,
                    capture_output=True,
                    text=True,
                )
                self.assertEqual(busy.returncode, 23)
                self.assertIn("already using", busy.stdout)

            available = subprocess.run(
                [sys.executable, "-c", child_code, str(lock_path)],
                cwd=Path(__file__).resolve().parent,
                capture_output=True,
                text=True,
            )
            self.assertEqual(available.returncode, 0, available.stderr)
            self.assertEqual(available.stdout.strip(), "acquired")

    @unittest.skipUnless(os.name == "nt", "Chrome process detection is Windows-specific.")
    def test_waits_until_chrome_releases_the_profile(self):
        with tempfile.TemporaryDirectory(prefix="zepto-profile-lock-test-") as temp_dir:
            lock_path = Path(temp_dir) / "kw_p.lock"
            profile_dir = Path(temp_dir) / "kw_p"
            notices = []
            with patch(
                "browser_profile_lock._chrome_process_ids_using_profile",
                side_effect=[[1234], []],
            ), patch("browser_profile_lock.time.sleep") as sleep:
                with browser_profile_lock(
                    lock_path,
                    profile_dir=profile_dir,
                    wait_timeout_seconds=10,
                    on_wait=notices.append,
                ):
                    pass

            sleep.assert_called_once()
            self.assertEqual(len(notices), 1)

    @unittest.skipUnless(os.name == "nt", "Chrome process detection is Windows-specific.")
    def test_busy_profile_error_releases_the_mutex(self):
        with tempfile.TemporaryDirectory(prefix="zepto-profile-lock-test-") as temp_dir:
            lock_path = Path(temp_dir) / "kw_p.lock"
            profile_dir = Path(temp_dir) / "kw_p"
            with patch(
                "browser_profile_lock._chrome_process_ids_using_profile",
                return_value=[1234],
            ):
                with self.assertRaisesRegex(BrowserProfileError, "process IDs: 1234"):
                    with browser_profile_lock(lock_path, profile_dir=profile_dir):
                        self.fail("A busy Chrome profile must not enter the protected block.")

            with browser_profile_lock(lock_path):
                pass


if __name__ == "__main__":
    unittest.main()

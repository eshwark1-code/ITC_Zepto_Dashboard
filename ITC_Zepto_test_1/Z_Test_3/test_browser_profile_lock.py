import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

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


if __name__ == "__main__":
    unittest.main()

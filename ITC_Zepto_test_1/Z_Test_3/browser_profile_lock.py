from contextlib import contextmanager
import os
from pathlib import Path
import subprocess
import time
from typing import Callable, Iterator


class BrowserProfileError(RuntimeError):
    pass


@contextmanager
def browser_profile_lock(
    lock_path: Path,
    profile_dir: Path | None = None,
    wait_timeout_seconds: float = 0,
    on_wait: Callable[[str], None] | None = None,
) -> Iterator[None]:
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + wait_timeout_seconds
    last_notice = 0.0
    with lock_path.open("a+b") as lock_file:
        lock_file.seek(0, os.SEEK_END)
        if lock_file.tell() == 0:
            lock_file.write(b"\0")
            lock_file.flush()

        locked = False
        try:
            while True:
                if not locked:
                    lock_file.seek(0)
                    try:
                        if os.name == "nt":
                            import msvcrt

                            msvcrt.locking(lock_file.fileno(), msvcrt.LK_NBLCK, 1)
                        else:
                            import fcntl

                            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                        locked = True
                    except OSError as exc:
                        if wait_timeout_seconds <= 0:
                            raise BrowserProfileError(
                                "Another Zepto downloader is already using this Chrome profile. "
                                "Wait for it to finish before starting another run."
                            ) from exc
                        remaining = deadline - time.monotonic()
                        if remaining <= 0:
                            raise BrowserProfileError(
                                f"Timed out waiting for the browser profile lock at {lock_path}."
                            ) from exc
                        now = time.monotonic()
                        if on_wait and now - last_notice >= 30:
                            on_wait("Another Zepto downloader holds the browser profile lock; waiting.")
                            last_notice = now
                        time.sleep(min(5, remaining))
                        continue

                if profile_dir is not None and os.name == "nt":
                    active_pids = _chrome_process_ids_using_profile(profile_dir)
                    if active_pids:
                        remaining = deadline - time.monotonic()
                        if wait_timeout_seconds <= 0 or remaining <= 0:
                            raise BrowserProfileError(
                                f"Chrome is already using the browser profile at {profile_dir} "
                                f"(process IDs: {', '.join(map(str, active_pids))})."
                            )
                        now = time.monotonic()
                        if on_wait and now - last_notice >= 30:
                            on_wait(
                                f"Chrome process(es) {', '.join(map(str, active_pids))} "
                                f"still use {profile_dir}; waiting before opening another browser."
                            )
                            last_notice = now
                        time.sleep(min(5, remaining))
                        continue
                break

            yield
        finally:
            if locked:
                lock_file.seek(0)
                if os.name == "nt":
                    msvcrt.locking(lock_file.fileno(), msvcrt.LK_UNLCK, 1)
                else:
                    fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def _chrome_process_ids_using_profile(profile_dir: Path) -> list[int]:
    profile_path = str(profile_dir.resolve()).rstrip("\\/")
    environment = os.environ.copy()
    environment["ZEPTO_PROFILE_DIR_TO_CHECK"] = profile_path
    script = r"""
$targetProfilePath = [System.IO.Path]::GetFullPath($env:ZEPTO_PROFILE_DIR_TO_CHECK).TrimEnd('\')
Get-CimInstance -ClassName Win32_Process -Filter "Name = 'chrome.exe'" |
    ForEach-Object {
        if ($_.CommandLine) {
            $userDataDir = [regex]::Match(
                $_.CommandLine,
                '--user-data-dir=(?:"(?<quoted>[^"]+)"|(?<plain>\S+))',
                [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
            )
            if ($userDataDir.Success) {
                $candidate = if ($userDataDir.Groups['quoted'].Success) {
                    $userDataDir.Groups['quoted'].Value
                } else {
                    $userDataDir.Groups['plain'].Value
                }
                $candidatePath = [System.IO.Path]::GetFullPath($candidate).TrimEnd('\')
                if ($candidatePath.Equals(
                    $targetProfilePath,
                    [System.StringComparison]::OrdinalIgnoreCase
                )) {
                    [Console]::WriteLine([string]$_.ProcessId)
                }
            }
        }
    }
"""
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            env=environment,
            text=True,
            timeout=15,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise BrowserProfileError(
            f"Could not check whether Chrome is already using {profile_dir}: {exc}"
        ) from exc
    if result.returncode != 0:
        detail = result.stderr.strip() or f"PowerShell exited with code {result.returncode}."
        raise BrowserProfileError(
            f"Could not check whether Chrome is already using {profile_dir}: {detail}"
        )
    try:
        return sorted({int(line.strip()) for line in result.stdout.splitlines() if line.strip()})
    except ValueError as exc:
        raise BrowserProfileError(
            f"Chrome profile check returned an invalid process ID for {profile_dir}."
        ) from exc

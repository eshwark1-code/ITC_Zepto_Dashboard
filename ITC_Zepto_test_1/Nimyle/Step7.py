"""
Downloads the Zepto "Campaign Performance" table for ITC ENGAGE, DAILY, for the
last 30 days, across all three ad categories, dumping one file per day into its
folder (this script lives in the Engage folder):

    E_SD_Campaign  <- Sponsored Display   (categoryType=sponsored_display)
    E_SP_Campaign  <- Sponsored Products  (categoryType=sponsored_products)
    E_SB_Campaign  <- Sponsored Brands    (categoryType=sponsored_brands)

This is STEP 1 of the Engage campaign pipeline (later steps merge + build the
report). Same daily-download engine as the Zepto Dry Fruits downloader, but on a
rolling 30-day window instead of a calendar month.

Login: vaibhav.pednekar@dentsu.com (headless auto-login: email + password from
config, OTP typed in the terminal). Uses the same dedicated Chrome profile as
the other Engage downloader, so you only ever log in once.

Refresh / backfill policy (per folder, every run):
    * First run only: seed the last 30 days ending yesterday (D-1; Zepto data lags
        one day).
    * Subsequent runs: download any missing days in the configured window; history
        accumulates (older files are kept).

Cross-platform: Chrome is launched via channel="chrome" (found automatically on
Windows / macOS / Linux); all paths use pathlib, so it runs on a Windows laptop
without changes.
"""

import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
from datetime import date, datetime, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

# ----------------------------- CONFIG ---------------------------------------
ENGAGE_ROOT = Path(__file__).resolve().parent
# Own profile for this downloader (kept separate so wiping it for a fresh login
# never disturbs the weekly Engage downloader's session).
USER_DATA_DIR = Path.home() / "zepto-engage-campaign-profile"

# Every run: kill any Chrome still holding this profile, then wipe it so the run
# always starts logged-out and prompts for a fresh OTP.
KILL_STALE_CHROME = True
FRESH_LOGIN = True

HEADLESS = True
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"
LOGIN_EMAIL = "prathamesh.deshmukh@dentsu.com"
# SECURITY: prefer the ZEPTO_ENGAGE_PASSWORD env var over the plaintext fallback
# (this file may sync to the cloud). Rotate the password if it ever leaks.
LOGIN_PASSWORD = os.environ.get("ZEPTO_PRATHAMESH_PASSWORD", "Dentsu@2026")

BRAND_ID = "0f753b00-966c-42e5-802a-c6054f484076"   # Nimyle
REPORTS_URL = f"https://brands.zepto.co.in/ads/reports?tab=download&selectedBrand={BRAND_ID}"

# category -> (URL slug, destination folder)
CATEGORIES = {
    "SD": ("sponsored_display", "N_SD_Campaign"),
    "SP": ("sponsored_products", "N_SP_Campaign"),
    "SB": ("sponsored_brands", "N_SB_Campaign"),
}

# Download window start. Set a fixed date to always start from there; leave None
# to use a rolling last-WINDOW_DAYS window instead.
FIXED_START = date(2026, 6, 1)   # download from 1st June 2026 onwards
# Per-category override: skip days before this date for a category (hardcoded
# known-no-data periods).
CATEGORY_MIN_DATE = {}
# Hardcoded interior no-data date ranges (inclusive) per category - never
# downloaded. Engage Sponsored Display has NO data from 12 Jul to 26 Jul 2026.
CATEGORY_SKIP_RANGES = {
    "SD": [(date(2026, 7, 12), date(2026, 7, 26))],
}
WINDOW_DAYS = 30                 # rolling window length (used only if FIXED_START is None)
DATA_LAG_DAYS = 1                # Zepto data available only up to D-1

REPORT_WAIT_SECS = 180
STEP_TIMEOUT = 20_000
DOWNLOAD_WAIT = 60_000
MAX_ATTEMPTS = 5                 # a couple of tries catches transient fails; then skip fast
PACE_SECS = 3                    # small pause between report requests (be nice to the queue)
FAIL_BACKOFF_SECS = 10           # short flat wait after a Zepto-side failure (no long stalls)
DEBUG = False
DEBUG_DIR = ENGAGE_ROOT / "debug"
# -----------------------------------------------------------------------------


class ReportFailed(Exception):
    """Zepto's report generation itself failed - safe to re-request."""


class NoData(Exception):
    """Zepto shows 'No data found' for this date/category - an empty day, not an
    error. Skip it immediately (no point retrying)."""


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def kill_stale_chrome(profile_dir: Path):
    """Kill any Chrome process still holding this automation profile (e.g. left
    over from an interrupted run), so the profile can be wiped/relaunched cleanly.
    Best-effort and cross-platform; it only targets Chrome instances launched with
    THIS profile, so your normal Chrome windows are left alone."""
    token = profile_dir.name
    # Preferred: precise match on the command line via psutil (if installed).
    try:
        import psutil
        killed = 0
        for p in psutil.process_iter(["name", "cmdline"]):
            try:
                cl = " ".join(p.info.get("cmdline") or [])
                if token in cl and "chrome" in (p.info.get("name") or "").lower():
                    p.kill()
                    killed += 1
            except Exception:
                continue
        if killed:
            log(f"  killed {killed} stale Chrome process(es) for {token}")
        return
    except Exception:
        pass
    # Fallback without psutil: match the profile path on the command line.
    try:
        if sys.platform.startswith("win"):
            subprocess.run(
                ["powershell", "-NoProfile", "-Command",
                 "Get-CimInstance Win32_Process | "
                 f"Where-Object {{ $_.CommandLine -like '*{token}*' }} | "
                 "ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"],
                capture_output=True)
        else:
            subprocess.run(["pkill", "-f", token], capture_output=True)
    except Exception:
        pass


def reset_profile(profile_dir: Path):
    """Kill stale Chrome for this profile then wipe it, so the run starts logged
    out and asks for a fresh OTP every time."""
    if KILL_STALE_CHROME:
        kill_stale_chrome(profile_dir)
        time.sleep(2)                       # let the OS release file handles
    if FRESH_LOGIN and profile_dir.exists():
        shutil.rmtree(profile_dir, ignore_errors=True)
        log(f"  wiped profile {profile_dir.name} - a fresh OTP login is required")


def snap(page, name):
    if DEBUG:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        try:
            page.screenshot(path=DEBUG_DIR / f"{name}.png", full_page=False)
        except Exception:
            pass


def dump_dom(page, name):
    DEBUG_DIR.mkdir(parents=True, exist_ok=True)
    try:
        (DEBUG_DIR / f"{name}.html").write_text(page.content(), encoding="utf-8")
    except Exception:
        pass


def click_first(page, selectors, desc, tag):
    for sel in selectors:
        loc = page.locator(sel)
        try:
            if loc.count() > 0:
                loc.first.click(timeout=5000)
                return
        except Exception:
            continue
    dump_dom(page, f"{tag}_dom")
    snap(page, f"{tag}_no_selector")
    raise RuntimeError(f"No selector matched for: {desc} (DOM saved to debug/)")


# ------------------------------ URL ------------------------------------------
IST_OFFSET = timedelta(hours=5, minutes=30)


def _ist_day_bounds_utc(d: date):
    """(start_utc, end_utc) spanning IST midnight-to-midnight for date d, in UTC
    - matching what Zepto's own date picker sends
    (e.g. 2026-07-07 IST -> 2026-07-06T18:30:00.000Z .. 2026-07-07T18:29:59.999Z)."""
    start_ist = datetime(d.year, d.month, d.day)
    end_ist = start_ist + timedelta(days=1) - timedelta(milliseconds=1)
    return start_ist - IST_OFFSET, end_ist - IST_OFFSET


def _iso_ms(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_analytics_url(slug: str, d: date) -> str:
    start_utc, _ = _ist_day_bounds_utc(d)
    _, end_utc = _ist_day_bounds_utc(d)
    sp = urllib.parse.quote(_iso_ms(start_utc), safe="")
    ep = urllib.parse.quote(_iso_ms(end_utc), safe="")
    return ("https://brands.zepto.co.in/ads/analytics"
            f"?selectedBrand={BRAND_ID}&categoryType={slug}&selectedTab={slug}"
            f"&analyticsStartDate={sp}&analyticsEndDate={ep}")


# ----------------------- CAMPAIGN REPORT DOWNLOAD ----------------------------
def request_campaign_report(page, tag):
    """Scroll to Campaign Performance and click its download icon (queues a
    report on the Reports page)."""
    heading = page.get_by_text("Campaign Performance", exact=True).first
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)

    # Wait for the Campaign Performance table to resolve. Prioritise the DATA
    # signal (Active/Paused campaign rows) and break the moment it appears.
    # Conclude "no data" ONLY on the TABLE's own empty state - "Sorry we couldn't
    # find the data ... Try changing the filters ..." - which is specific to an
    # empty Campaign Performance table. (The Overview/Traffic charts show a generic
    # "No data found!" that also flashes up mid-load, so we deliberately do NOT
    # trigger off that, or we'd skip days that actually have data.)
    SETTLE_SECS = 8
    start = time.time()
    deadline = start + 60
    found_data = False
    while time.time() < deadline:
        try:
            if page.get_by_text(
                    re.compile(r"^(Active|Paused|Completed|Ended)$")).count() > 0:
                found_data = True
                break
            if (time.time() - start > SETTLE_SECS and page.get_by_text(
                    re.compile(r"changing the filters|find the data you were looking",
                               re.I)).count() > 0):
                raise NoData("Campaign Performance table is empty for this date")
        except NoData:
            raise
        except Exception:
            pass
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)
    snap(page, f"{tag}_before_dl_click")

    click_first(
        page,
        ["xpath=//*[text()='Campaign Performance']/following::img[@alt='download icon'][1]",
         "xpath=//*[text()='Campaign Performance']/following::img[contains(@src, 'download')][1]",
         "xpath=//*[text()='Campaign Performance']/following::button[.//img][1]"],
        "Campaign Performance download icon", tag,
    )
    page.wait_for_timeout(1500)
    snap(page, f"{tag}_after_dl_click")

    try:
        page.get_by_text("Request successful").wait_for(timeout=30_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(1000)


def download_latest_report(page, dest_dir: Path, prefix: str, seen: set) -> Path:
    """Open the Reports page, wait for OUR report (newest = first row) to reach
    Success, then download it. A filename already grabbed this run means we hit a
    stale row - wait and re-check."""
    page.goto(REPORTS_URL, wait_until="domcontentloaded")
    page.wait_for_timeout(5000)

    deadline = time.time() + REPORT_WAIT_SECS
    while time.time() < deadline:
        first_status = page.get_by_text(
            re.compile(r"^(Success|Pending|In Progress|Processing|Failed)$")).first
        try:
            status_txt = first_status.inner_text(timeout=10_000).strip()
        except PWTimeout:
            status_txt = ""

        if status_txt == "Success":
            dl_btn = None
            for sel in ["xpath=(//img[contains(@alt, 'ownload')])[1]",
                        "xpath=(//img[contains(@src, 'download')])[1]",
                        "xpath=(//*[text()='Success'])[1]/following::button[1]"]:
                loc = page.locator(sel)
                if loc.count() > 0:
                    dl_btn = loc.first
                    break
            if dl_btn is None:
                dump_dom(page, f"{prefix}_reports_dom")
                raise RuntimeError("No download control found on Reports page")

            with page.expect_download(timeout=DOWNLOAD_WAIT) as dl_info:
                dl_btn.click()
            download = dl_info.value
            name = download.suggested_filename
            if name in seen:
                log(f"  got duplicate ({name}), our report not ready - retrying...")
                page.wait_for_timeout(5000)
                page.reload(wait_until="domcontentloaded")
                page.wait_for_timeout(3000)
                continue
            seen.add(name)
            dest_dir.mkdir(parents=True, exist_ok=True)
            target = dest_dir / f"{prefix}_{name}"
            download.save_as(target)
            return target

        if status_txt == "Failed":
            raise ReportFailed("Zepto report generation failed")

        log(f"  first row status: {status_txt or 'unknown'} - waiting...")
        page.wait_for_timeout(5000)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(3000)

    raise RuntimeError("Report never reached Success status within wait window")


# --------------------------- PLAN / CLEAN ------------------------------------
DATE_IN_NAME_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def _source_files(folder: Path):
    if not folder.exists():
        return []
    return [f for f in folder.glob("*.xlsx") if not f.name.startswith("~$")]


def existing_dates(folder: Path):
    out = set()
    for f in _source_files(folder):
        m = DATE_IN_NAME_RE.search(f.name)
        if m:
            try:
                out.add(date.fromisoformat(m.group(1)))
            except ValueError:
                pass
    return out


def daterange(start: date, end: date):
    out, d = [], start
    while d <= end:
        out.append(d)
        d += timedelta(days=1)
    return out


def plan_downloads(folder: Path, window_start: date, window_end: date):
    """Return (download_dates, delete_from). History accumulates: everything with
    a date BEFORE delete_from is kept; the days from delete_from..window_end are
    deleted and (re)downloaded.

    * First run (nothing on disk): seed the whole window.
    * Otherwise: return only the missing days in the requested window
    """
    # Download only the missing days in the requested window. Do NOT delete
    # any existing files or attempt a refresh window: history accumulates.
    present = existing_dates(folder)
    desired = daterange(window_start, window_end)
    missing = [d for d in desired if d not in present]
    # delete_from is unused when we don't remove files; return None so callers
    # know not to delete anything.
    return missing, None


def parse_download_input(text: str):
    """Parse user-supplied comma/newline-separated download list of the form
    'SD Campaign 2026-08-05' and return list of (cat, date).
    Non-matching lines are ignored with a log message."""
    out = []
    if not text:
        return out
    parts = re.split(r"[\n,]+", text)
    pattern = re.compile(r"^(SD|SP|SB)\s+Campaign\s+(\d{4}-\d{2}-\d{2})$", re.I)
    for p in parts:
        s = p.strip()
        # strip surrounding parentheses or other wrapping punctuation
        s = s.strip().lstrip('(').rstrip(')')
        if not s:
            continue
        m = pattern.match(s)
        if not m:
            log(f"ignored invalid input: {s}")
            continue
        cat = m.group(1).upper()
        try:
            d = date.fromisoformat(m.group(2))
        except Exception:
            log(f"ignored invalid date: {s}")
            continue
        out.append((cat, d))
    return out


def apply_deletions(folder: Path, label: str, delete_from: date):
    """Delete only the report files whose date is >= delete_from (the refresh /
    new window that gets re-downloaded). Everything older is kept, so accumulated
    history is preserved and the folder grows over time."""
    # Deletions disabled in this modified flow. If delete_from is provided we
    # keep the old behaviour disabled to avoid accidental removals.
    return


# ------------------------------- LOGIN ---------------------------------------
def _fill_first(page, selectors, value, timeout=15_000):
    deadline = time.time() + timeout / 1000
    while time.time() < deadline:
        for sel in selectors:
            loc = page.locator(sel)
            try:
                if loc.count() > 0 and loc.first.is_visible():
                    loc.first.click(timeout=3000)
                    loc.first.fill("")
                    loc.first.fill(value, timeout=5000)
                    return True
            except Exception:
                continue
        page.wait_for_timeout(400)
    return False


def _try_click(page, selectors, timeout=10_000):
    deadline = time.time() + timeout / 1000
    while time.time() < deadline:
        for sel in selectors:
            loc = page.locator(sel)
            try:
                if loc.count() > 0 and loc.first.is_visible():
                    loc.first.click(timeout=5000)
                    return True
            except Exception:
                continue
        page.wait_for_timeout(400)
    return False


def _enter_otp(page, otp):
    boxes = page.locator("input[autocomplete='one-time-code'], input[maxlength='1']")
    try:
        n = boxes.count()
    except Exception:
        n = 0
    if n > 1 and n >= len(otp):
        for i, ch in enumerate(otp):
            boxes.nth(i).fill(ch)
        return True
    return _fill_first(page, ["#otp", "input[name='otp']", "input[autocomplete='one-time-code']",
                              "input[placeholder*='otp' i]", "input[type='tel']", "input[type='text']"], otp)


def do_login(page):
    log("Not logged in - starting headless auto-login...")
    page.goto(ZEPTO_LOGIN_URL, wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    dump_dom(page, "login_page")
    if not _fill_first(page, ["#email", "input[name='email']", "input[type='email']"], LOGIN_EMAIL):
        dump_dom(page, "login_email_dom")
        raise RuntimeError("Login email field not found (DOM saved to debug/)")
    if not _fill_first(page, ["#password", "input[name='password']", "input[type='password']"], LOGIN_PASSWORD):
        dump_dom(page, "login_password_dom")
        raise RuntimeError("Login password field not found (DOM saved to debug/)")
    if not _try_click(page, ["button:has-text('Log In')", "button:has-text('Login')",
                             "button:has-text('Sign In')", "button[type='submit']"]):
        dump_dom(page, "login_button_dom")
        raise RuntimeError("'Log In' button not found (DOM saved to debug/)")
    page.wait_for_timeout(4000)
    # Allow a few OTP tries: if the code was mistyped/expired we stay on the login
    # page, so re-prompt rather than crashing the whole run.
    for otp_try in range(1, 4):
        otp = input(f"\nEnter the OTP sent for {LOGIN_EMAIL}: ").strip()
        if not _enter_otp(page, otp):
            dump_dom(page, "login_otp_dom")
            raise RuntimeError("OTP field not found (DOM saved to debug/)")
        _try_click(page, ["button:has-text('Confirm')", "button:has-text('Verify')",
                          "button:has-text('Submit')", "button:has-text('Log In')",
                          "button:has-text('Continue')", "button[type='submit']"])
        # Poll up to ~25s for the redirect off the login page (it can be slow).
        deadline = time.time() + 25
        while time.time() < deadline:
            page.wait_for_timeout(2000)
            if "/login" not in page.url and page.get_by_text("Login to Vendor Portal").count() == 0:
                log("Login successful - session stored in the profile for next time.")
                return
        log(f"  OTP attempt {otp_try}/3 didn't go through (wrong or expired?) - "
            f"check your email and try again.")
    dump_dom(page, "login_after_otp_dom")
    raise RuntimeError("Still on the login page after 3 OTP attempts - login failed.")


# -------------------------------- MAIN ---------------------------------------
def main():
    today = date.today()
    window_end = today - timedelta(days=DATA_LAG_DAYS)     # D-1 (latest with data)
    if FIXED_START:
        window_start = FIXED_START
    else:
        window_start = window_end - timedelta(days=WINDOW_DAYS - 1)
    span = (window_end - window_start).days + 1
    log(f"Window: {window_start.isoformat()} .. {window_end.isoformat()} "
        f"({span} days, data lag {DATA_LAG_DAYS}d)")
    # Accept an optional command-line/args list to avoid interactive prompt
    # Example usage:
    #   python Step7.py "(SD Campaign 2026-08-07, SD Campaign 2026-08-08)"
    if len(sys.argv) > 1:
        raw = " ".join(sys.argv[1:]).strip()
        download_jobs = parse_download_input(raw)
    else:
        # Ask the user for optional explicit download items. If the user pastes
        # items in the form "SD Campaign 2026-08-05, SP Campaign 2026-08-09" (comma
        # or newline separated) the script will only download those exact days.
        print("\nPaste reports to download (format: 'SD Campaign 2026-08-05').")
        print("Leave blank and press Enter on a blank line to use the default window.\n")
        lines = []
        while True:
            try:
                line = input()
            except EOFError:
                break
            if not line.strip():
                break
            lines.append(line)

        download_jobs = parse_download_input("\n".join(lines))

    # Per-category plan: either use the explicit user list, or build the
    # download window (missing days) as before.
    plans = {}
    if download_jobs:
        for cat, d in download_jobs:
            if cat not in CATEGORIES:
                log(f"ignored unknown category: {cat}")
                continue
            folder_name = CATEGORIES[cat][1]
            folder = ENGAGE_ROOT / folder_name
            # enforce per-category min date and skip ranges
            if d < CATEGORY_MIN_DATE.get(cat, date.min):
                log(f"ignored {cat} {d.isoformat()} before category min date")
                continue
            skips = CATEGORY_SKIP_RANGES.get(cat, [])
            if any(lo <= d <= hi for lo, hi in skips):
                log(f"ignored {cat} {d.isoformat()} inside hardcoded skip range")
                continue
            plans.setdefault(cat, (folder, []) )[1].append(d)
        # normalize and report
        for cat, (folder, dates) in list(plans.items()):
            dates_sorted = sorted(dates)
            plans[cat] = (folder, dates_sorted)
            log(f"  {CATEGORIES[cat][1]}: download {dates_sorted[0].isoformat()} .. {dates_sorted[-1].isoformat()} ({len(dates_sorted)} days)")
    else:
        for cat, (slug, folder_name) in CATEGORIES.items():
            folder = ENGAGE_ROOT / folder_name
            # skip hardcoded known-no-data days before a per-category start date
            cat_start = max(window_start, CATEGORY_MIN_DATE.get(cat, window_start))
            dl_dates, delete_from = plan_downloads(folder, cat_start, window_end)
            # drop any dates inside hardcoded no-data ranges (e.g. Engage SD 12-26 Jul)
            skips = CATEGORY_SKIP_RANGES.get(cat, [])
            if skips:
                before = len(dl_dates)
                dl_dates = [d for d in dl_dates
                            if not any(lo <= d <= hi for lo, hi in skips)]
                if before != len(dl_dates):
                    log(f"  {folder_name}: skipping {before - len(dl_dates)} "
                        f"hardcoded no-data day(s)")
            apply_deletions(folder, folder_name, delete_from)
            plans[cat] = (folder, dl_dates)
            if dl_dates:
                log(f"  {folder_name}: download {dl_dates[0].isoformat()} .. "
                    f"{dl_dates[-1].isoformat()} ({len(dl_dates)} days)")
            else:
                log(f"  {folder_name}: nothing to download (already up to date)")

    # Kill any leftover Chrome for this profile and wipe it, so every run starts
    # clean and prompts for a fresh OTP.
    reset_profile(USER_DATA_DIR)

    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            str(USER_DATA_DIR), channel="chrome", headless=HEADLESS,
            accept_downloads=True, args=["--no-first-run", "--no-default-browser-check"])
        page = context.pages[0] if context.pages else context.new_page()

        if FRESH_LOGIN:
            # Profile was wiped -> always log in fresh (asks for OTP).
            do_login(page)
        else:
            page.goto(build_analytics_url("sponsored_products", window_end),
                      wait_until="domcontentloaded")
            page.wait_for_timeout(3000)
            if "/login" in page.url or page.get_by_text("Login to Vendor Portal").count() > 0:
                do_login(page)

        results, failures, no_data = [], [], []
        seen = set()
        for cat, (folder, dl_dates) in plans.items():
            slug = CATEGORIES[cat][0]
            for d in dl_dates:
                prefix = f"N_{cat}_Campaign_{d.isoformat()}"
                label = f"{cat} Campaign {d.isoformat()}"
                log(f"--- {label} ---")
                for attempt in range(1, MAX_ATTEMPTS + 1):
                    try:
                        page.goto(build_analytics_url(slug, d), wait_until="domcontentloaded")
                        page.wait_for_timeout(3000)
                        request_campaign_report(page, prefix)
                        saved = download_latest_report(page, folder, prefix, seen)
                        log(f"  saved -> {saved}")
                        results.append(saved)
                        break
                    except NoData:
                        # Empty day on Zepto - nothing to download, don't retry.
                        log(f"  no data for {label} - skipping (empty day)")
                        no_data.append(label)
                        break
                    except Exception as e:
                        log(f"  attempt {attempt}/{MAX_ATTEMPTS} failed: {e}")
                        snap(page, f"{prefix}_FAILED_attempt{attempt}")
                        if attempt == MAX_ATTEMPTS:
                            log(f"  giving up on {label} - skipping (a re-run will retry it)")
                            failures.append(label)
                        else:
                            # A short flat wait catches transient failures; if the
                            # date genuinely can't be generated we abandon it quickly
                            # rather than stalling the whole job on one bad day.
                            backoff = FAIL_BACKOFF_SECS if isinstance(e, ReportFailed) else 5
                            log(f"  waiting {backoff}s before retry...")
                            page.wait_for_timeout(backoff * 1000)
                page.wait_for_timeout(PACE_SECS * 1000)   # gentle pacing between dates

        log(f"Done. {len(results)} downloaded, {len(no_data)} empty (no data), "
            f"{len(failures)} failed.")
        if no_data:
            log("No data (empty days, nothing to download): " + ", ".join(no_data))
        if failures:
            log("Failed (will be retried on re-run): " + ", ".join(failures))
        context.close()


if __name__ == "__main__":
    main()

r"""
UNIFIED ENGAGE PIPELINE - TERMINAL TABLE RETRY ENGINE (5 BRANDS)
--------------------------------------------------------------------------------
Script Location : C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\Missing_test_3.py
Download Output : C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\C_Data
Login           : OTP is read automatically from Outlook (new mail only).
                  If nothing arrives in 3 minutes, you type it in the terminal.
(Excel Merging is handled separately by the standalone merger script).
--------------------------------------------------------------------------------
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
from local_credentials import LOGIN_EMAIL, LOGIN_PASSWORD

# ==============================================================================
# DIRECTORIES
# ==============================================================================
ENGAGE_ROOT = Path(__file__).resolve().parent

# Where the downloaded campaign files are saved
OUTPUT_ROOT = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\C_Data")

DEBUG_DIR = ENGAGE_ROOT / "debug"
USER_DATA_DIR = Path.home() / "zepto-dashboard-profile"
REMOTE_DEBUG_URL = "http://127.0.0.1:9222"

KILL_STALE_CHROME = True
FRESH_LOGIN = True
HEADLESS = True

# ==============================================================================
# CREDENTIALS
# ==============================================================================
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"

# ==============================================================================
# OUTLOOK OTP SETTINGS
# OTP_MAILBOX = "" reads the default Inbox of the account open in classic Outlook.
# ==============================================================================
OTP_MAILBOX = ""
OTP_SENDER_HINT = "gaurav nawale"
OTP_SUBJECT_HINT = "otp"
OTP_BODY_HINT = "zeptonow"
OTP_TIMEOUT_SECS = 180          # wait up to 3 minutes, then ask for manual entry
OTP_POLL_SECS = 2
OTP_SYNC_EVERY_SECS = 10
OTP_SETTLE_SECS = 4
OTP_CLOCK_SKEW_SECS = 5
OTP_BASELINE_LIMIT = 1000
OTP_SCAN_LIMIT = 200
OTP_CODE_RE = re.compile(r"otp\s+code\s+is\s*[:\-]?\s*(\d{4,8})", re.I)

# Complete Brand Configurations (All 5 Brands)
BRANDS_CONFIG = {
    "Savlon": {
        "brand_id": "744f7f04-d82b-43a3-9fed-dc3c01fa6a06",
        "prefix": "S",
        "categories": {
            "SD": ("sponsored_display", "S_SD_Campaign"),
            "SP": ("sponsored_products", "S_SP_Campaign"),
            "SB": ("sponsored_brands", "S_SB_Campaign"),
        },
        "category_min_date": {},
        "category_skip_ranges": {
            "SD": [
                (date(2026, 6, 1), date(2026, 6, 3)),
                (date(2026, 6, 5), date(2026, 6, 11)),
                (date(2026, 7, 16), date(2026, 7, 24)),
            ],
        },
    },
    "Vivel": {
        "brand_id": "10b1eb85-82b8-4f43-a81b-d8be8cc8609a",
        "prefix": "V",
        "categories": {
            "SD": ("sponsored_display", "V_SD_Campaign"),
            "SP": ("sponsored_products", "V_SP_Campaign"),
            "SB": ("sponsored_brands", "V_SB_Campaign"),
        },
        "category_min_date": {
            "SD": date(2026, 6, 10),
        },
        "category_skip_ranges": {
            "SD": [(date(2026, 6, 16), date(2026, 7, 23))],
        },
    },
    "Engage": {
        "brand_id": "6823bdff-7e44-443e-8d1c-7d5cdf6b31cc",
        "prefix": "E",
        "categories": {
            "SD": ("sponsored_display", "E_SD_Campaign"),
            "SP": ("sponsored_products", "E_SP_Campaign"),
            "SB": ("sponsored_brands", "E_SB_Campaign"),
        },
        "category_min_date": {},
        "category_skip_ranges": {
            "SD": [(date(2026, 7, 12), date(2026, 7, 26))],
        },
    },
    "Fiama": {
        "brand_id": "9c96f6e3-c3bc-4982-84e2-bc7cf84613ab",
        "prefix": "F",
        "categories": {
            "SD": ("sponsored_display", "F_SD_Campaign"),
            "SP": ("sponsored_products", "F_SP_Campaign"),
            "SB": ("sponsored_brands", "F_SB_Campaign"),
        },
        "category_min_date": {},
        "category_skip_ranges": {},
    },
    "Nimyle": {
        "brand_id": "0f753b00-966c-42e5-802a-c6054f484076",
        "prefix": "N",
        "categories": {
            "SD": ("sponsored_display", "N_SD_Campaign"),
            "SP": ("sponsored_products", "N_SP_Campaign"),
            "SB": ("sponsored_brands", "N_SB_Campaign"),
        },
        "category_min_date": {
            "SD": date(2026, 7, 18),
        },
        "category_skip_ranges": {},
    },
    "Dermafique": {
        "brand_id": "fc446683-6697-4d4d-b593-9f89661ee598",
        "prefix": "D",
        "categories": {
            "SD": ("sponsored_display", "D_SD_Campaign"),
            "SP": ("sponsored_products", "D_SP_Campaign"),
            "SB": ("sponsored_brands", "D_SB_Campaign"),
        },
        "category_min_date": {
            "SD": date(2026, 7, 18),
        },
        "category_skip_ranges": {},
    },
}

# Download Parameters
FIXED_START = date(2026, 9, 1)
WINDOW_DAYS = 30
REFRESH_DAYS = 1
DATA_LAG_DAYS = 1

REPORT_WAIT_SECS = 180
STEP_TIMEOUT = 20_000
DOWNLOAD_WAIT = 60_000
MAX_ATTEMPTS = 3
PACE_SECS = 3
FAIL_BACKOFF_SECS = 10
DEBUG = False

DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")
IST_OFFSET = timedelta(hours=5, minutes=30)


# ==============================================================================
# UTILS & LOGGING
# ==============================================================================
def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def kill_stale_chrome(profile_dir: Path):
    token = profile_dir.name
    try:
        import psutil
        for p in psutil.process_iter(["name", "cmdline"]):
            cl = " ".join(p.info.get("cmdline") or [])
            if token in cl and "chrome" in (p.info.get("name") or "").lower():
                p.kill()
        return
    except Exception:
        pass
    try:
        if sys.platform.startswith("win"):
            subprocess.run(["powershell", "-NoProfile", "-Command",
                            f"Get-CimInstance Win32_Process | Where-Object {{ $_.CommandLine -like '*{token}*' }} | ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force }}"],
                           capture_output=True)
        else:
            subprocess.run(["pkill", "-f", token], capture_output=True)
    except Exception:
        pass


def reset_profile(profile_dir: Path):
    if KILL_STALE_CHROME:
        kill_stale_chrome(profile_dir)
        time.sleep(2)
    if FRESH_LOGIN and profile_dir.exists():
        shutil.rmtree(profile_dir, ignore_errors=True)
        log(f"Wiped automation profile {profile_dir.name} for clean run.")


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


# ==============================================================================
# OUTLOOK OTP READER (automatic login)
# ==============================================================================
def _get_inbox(outlook):
    if OTP_MAILBOX:
        ns = outlook.GetNamespace("MAPI")
        for store in ns.Folders:
            if OTP_MAILBOX.lower() in (store.Name or "").lower():
                return store.Folders["Inbox"]
        return None
    return outlook.GetNamespace("MAPI").GetDefaultFolder(6)  # 6 = Inbox


def _entry_id(item):
    try:
        return str(item.EntryID or "")
    except Exception:
        return ""


def _com_time(value):
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    try:
        return datetime.fromtimestamp(float(value))
    except Exception:
        return None


def snapshot_mail_ids():
    """Record the mails already in the Inbox, BEFORE the login button is clicked."""
    import pythoncom
    import win32com.client

    pythoncom.CoInitialize()
    try:
        outlook = win32com.client.Dispatch("Outlook.Application")
        inbox = _get_inbox(outlook)
        if inbox is None:
            log("Outlook Inbox not found; OTP will be typed manually.")
            return None
        items = inbox.Items
        items.Sort("[ReceivedTime]", True)
        ids = set()
        for i in range(1, min(items.Count, OTP_BASELINE_LIMIT) + 1):
            eid = _entry_id(items.Item(i))
            if eid:
                ids.add(eid)
        log(f"Outlook baseline saved: {len(ids)} existing mail(s).")
        return ids
    except Exception as exc:
        log(f"Outlook baseline error: {exc}; OTP will be typed manually.")
        return None
    finally:
        pythoncom.CoUninitialize()


def fetch_otp_from_outlook(login_time, baseline_ids, used_otps):
    """Wait for a NEW Zepto OTP mail. Returns the code, or None after the timeout."""
    import pythoncom
    import win32com.client

    if baseline_ids is None:
        return None

    pythoncom.CoInitialize()
    try:
        outlook = win32com.client.Dispatch("Outlook.Application")
        end_time = time.monotonic() + OTP_TIMEOUT_SECS
        last_sync = 0.0
        selected = None          # (received_time, code)
        selected_at = None

        log(f"Waiting up to {OTP_TIMEOUT_SECS // 60} minutes for a NEW OTP mail in Outlook...")

        while time.monotonic() < end_time:
            if time.monotonic() - last_sync >= OTP_SYNC_EVERY_SECS:
                try:
                    outlook.Session.SendAndReceive(False)
                except Exception:
                    pass
                last_sync = time.monotonic()

            inbox = _get_inbox(outlook)
            if inbox is not None:
                items = inbox.Items
                items.Sort("[ReceivedTime]", True)
                for i in range(1, min(items.Count, OTP_SCAN_LIMIT) + 1):
                    item = items.Item(i)
                    eid = _entry_id(item)
                    if not eid or eid in baseline_ids:
                        continue  # old mail, ignore
                    received = _com_time(item.ReceivedTime)
                    if received is None or received < login_time - timedelta(seconds=OTP_CLOCK_SKEW_SECS):
                        continue
                    subject = str(item.Subject or "")
                    body = str(item.Body or "")
                    sender = str(item.SenderName or "")
                    if (
                        OTP_SENDER_HINT not in sender.lower()
                        and OTP_SUBJECT_HINT not in subject.lower()
                        and OTP_BODY_HINT not in body.lower()
                    ):
                        continue
                    m = OTP_CODE_RE.search(body)
                    if not m or m.group(1) in used_otps:
                        continue
                    if selected is None or received > selected[0]:
                        selected = (received, m.group(1))
                        selected_at = time.monotonic()
                        log(f"OTP mail found (received {received:%H:%M:%S}), checking for a newer one...")

            if selected and time.monotonic() - selected_at >= OTP_SETTLE_SECS:
                log(f"OTP selected: {selected[1]}")
                return selected[1]

            time.sleep(OTP_POLL_SECS)

        if selected:
            log(f"OTP selected at timeout: {selected[1]}")
            return selected[1]

        log("No new OTP mail arrived within the time limit.")
        return None
    except Exception as exc:
        log(f"Outlook OTP reader failed: {exc}")
        return None
    finally:
        pythoncom.CoUninitialize()


# ==============================================================================
# PROMPT & PARSER (PROMPTS FIRST BEFORE BROWSER LAUNCH)
# ==============================================================================
def parse_download_input(raw_text: str):
    out = []
    if not raw_text or not raw_text.strip():
        return out

    # Accept rows copied from the dashboard or terminal in either form:
    # ``Brand | TYPE | YYYY-MM-DD`` or ``Brand TYPE YYYY-MM-DD``.
    table_pattern = re.compile(
        r"(Savlon|Vivel|Engage|Fiama|Nimyle|Dermafique)"
        r"(?:\s*\|\s*|\s+)"
        r"(SD|SP|SB)"
        r"(?:\s*\|\s*|\s+)"
        r"(\d{4}-\d{2}-\d{2})",
        re.IGNORECASE,
    )

    for line in raw_text.splitlines():
        s = line.strip()
        if not s or s.startswith("-") or "BRAND" in s or "====" in s:
            continue

        m = table_pattern.search(s)
        if m:
            brand = m.group(1).capitalize()
            cat = m.group(2).upper()
            d_str = m.group(3)
            try:
                out.append((brand, cat, date.fromisoformat(d_str)))
            except ValueError:
                pass

    return out


def get_user_targeted_jobs():
    print("\n" + "=" * 80)
    print(" PASTE TERMINAL LOG ROWS BELOW TO RETRY SPECIFIC MISSING ITEMS ")
    print(" Copy rows directly from terminal, then press ENTER TWICE.")
    print(" (Or press ENTER immediately on a blank line to run FULL SCAN)")
    print("=" * 80)

    user_lines = []
    while True:
        try:
            line = input()
        except (EOFError, KeyboardInterrupt):
            break
        if not line.strip():
            break
        user_lines.append(line)

    jobs = parse_download_input("\n".join(user_lines))

    if jobs:
        print(f"\n[CONFIRMATION] Successfully parsed {len(jobs)} targeted job(s):")
        for b, c, d in jobs:
            print(f"  -> {b} | {c} | {d.isoformat()}")
        print("-" * 80 + "\n")
    else:
        print("\n[CONFIRMATION] No specific rows entered. Proceeding with FULL AUTOMATIC SCAN.\n")

    return jobs


# ==============================================================================
# SCRAPER HELPERS
# ==============================================================================
class ReportFailed(Exception): pass
class NoData(Exception): pass


def _ist_day_bounds_utc(d: date):
    start_ist = datetime(d.year, d.month, d.day)
    end_ist = start_ist + timedelta(days=1) - timedelta(milliseconds=1)
    return start_ist - IST_OFFSET, end_ist - IST_OFFSET


def _iso_ms(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_analytics_url(brand_id: str, slug: str, d: date) -> str:
    start_utc, end_utc = _ist_day_bounds_utc(d)
    sp = urllib.parse.quote(_iso_ms(start_utc), safe="")
    ep = urllib.parse.quote(_iso_ms(end_utc), safe="")
    return (f"https://brands.zepto.co.in/ads/analytics"
            f"?selectedBrand={brand_id}&categoryType={slug}&selectedTab={slug}"
            f"&analyticsStartDate={sp}&analyticsEndDate={ep}")


def click_first(page, selectors, desc, tag):
    for sel in selectors:
        loc = page.locator(sel)
        try:
            if loc.count() > 0:
                loc.first.click(timeout=10000)
                return
        except Exception:
            continue
    dump_dom(page, f"{tag}_dom")
    snap(page, f"{tag}_no_selector")
    raise RuntimeError(f"No selector matched for: {desc}")


def request_campaign_report(page, tag):
    log("    -> Waiting for Campaign Performance table to load...")
    try:
        heading = page.get_by_text("Campaign Performance", exact=True).first
        heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)
    except PWTimeout:
        raise RuntimeError("Failed to find 'Campaign Performance' heading.")

    SETTLE_SECS = 8
    start = time.time()
    deadline = start + 60
    while time.time() < deadline:
        try:
            if page.get_by_text(re.compile(r"^(Active|Paused|Completed|Ended)$")).count() > 0:
                break
            if (time.time() - start > SETTLE_SECS and
                page.get_by_text(re.compile(r"changing the filters|find the data you were looking", re.I)).count() > 0):
                raise NoData("Campaign Performance table is empty for this date")
        except NoData:
            raise
        except Exception:
            pass
        page.wait_for_timeout(1000)

    page.wait_for_timeout(1500)

    log("    -> Triggering report download generation...")
    click_first(
        page,
        ["xpath=//*[text()='Campaign Performance']/following::img[@alt='download icon'][1]",
         "xpath=//*[text()='Campaign Performance']/following::img[contains(@src, 'download')][1]",
         "xpath=//*[text()='Campaign Performance']/following::button[.//img][1]"],
        "Campaign Performance download icon", tag,
    )
    page.wait_for_timeout(1500)

    try:
        page.get_by_text("Request successful").wait_for(timeout=15_000)
        log("    -> Zepto confirmed request successful.")
    except PWTimeout:
        log("    -> (Warning) Did not see 'Request successful' toast, proceeding anyway.")

    page.wait_for_timeout(1000)


def download_latest_report(page, brand_id: str, dest_dir: Path, prefix: str, seen: set) -> Path:
    log("    -> Navigating to Reports Queue...")
    reports_url = f"https://brands.zepto.co.in/ads/reports?tab=download&selectedBrand={brand_id}"
    page.goto(reports_url, wait_until="domcontentloaded", timeout=45000)
    page.wait_for_timeout(5000)

    deadline = time.time() + REPORT_WAIT_SECS
    attempt_count = 1

    while time.time() < deadline:
        first_status = page.get_by_text(re.compile(r"^(Success|Pending|In Progress|Processing|Failed)$")).first
        try:
            status_txt = first_status.inner_text(timeout=5000).strip()
        except PWTimeout:
            status_txt = ""

        if status_txt == "Success":
            log("    -> Report Status: SUCCESS! Triggering local file save...")
            dl_btn = None
            for sel in ["xpath=(//img[contains(@alt, 'ownload')])[1]",
                        "xpath=(//img[contains(@src, 'download')])[1]",
                        "xpath=(//*[text()='Success'])[1]/following::button[1]"]:
                loc = page.locator(sel)
                if loc.count() > 0:
                    dl_btn = loc.first
                    break
            if dl_btn is None:
                raise RuntimeError("No download control found on Reports page")

            with page.expect_download(timeout=DOWNLOAD_WAIT) as dl_info:
                dl_btn.click()
            download = dl_info.value
            name = download.suggested_filename
            if name in seen:
                log("    -> Warning: Duplicate file detected, refreshing queue...")
                page.wait_for_timeout(5000)
                page.reload(wait_until="domcontentloaded", timeout=45000)
                page.wait_for_timeout(3000)
                continue
            seen.add(name)
            dest_dir.mkdir(parents=True, exist_ok=True)
            target = dest_dir / f"{prefix}_{name}"
            download.save_as(target)
            return target

        if status_txt == "Failed":
            raise ReportFailed("Zepto server generated a 'Failed' status for this report.")

        if attempt_count % 3 == 0:
            log(f"    -> Report Status: {status_txt or 'Unknown'}... waiting.")

        attempt_count += 1
        page.wait_for_timeout(5000)
        page.reload(wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(3000)

    raise RuntimeError("Timed out waiting for Zepto to finish generating the report.")


# ==============================================================================
# AUTHENTICATION
# ==============================================================================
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


def do_login(page):
    log(f"Starting auto-login for {LOGIN_EMAIL}...")
    page.goto(ZEPTO_LOGIN_URL, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(3000)

    if not _fill_first(page, ["#email", "input[name='email']", "input[type='email']"], LOGIN_EMAIL):
        raise RuntimeError("Email field not found")
    if not _fill_first(page, ["#password", "input[name='password']", "input[type='password']"], LOGIN_PASSWORD):
        raise RuntimeError("Password field not found")

    # Record existing Outlook mails first, so only NEW OTP mails are used.
    baseline_ids = snapshot_mail_ids()
    login_time = datetime.now()

    if not _try_click(page, ["button:has-text('Log In')", "button:has-text('Login')", "button[type='submit']"]):
        raise RuntimeError("Login button not found")

    page.wait_for_timeout(4000)
    used_otps = set()

    for otp_try in range(1, 4):
        otp = fetch_otp_from_outlook(login_time, baseline_ids, used_otps)
        if not otp:
            otp = input(f"\n[ACTION REQUIRED] Enter the OTP for {LOGIN_EMAIL}: ").strip()
        if not otp:
            raise RuntimeError("No OTP supplied.")
        used_otps.add(otp)

        boxes = page.locator("input[autocomplete='one-time-code'], input[maxlength='1']")
        if boxes.count() >= len(otp):
            for i, ch in enumerate(otp):
                boxes.nth(i).fill(ch)
        else:
            _fill_first(page, ["#otp", "input[name='otp']", "input[type='tel']"], otp)

        _try_click(page, ["button:has-text('Confirm')", "button:has-text('Verify')", "button[type='submit']"])

        deadline = time.time() + 25
        while time.time() < deadline:
            page.wait_for_timeout(2000)
            if "/login" not in page.url and page.get_by_text("Login to Vendor Portal").count() == 0:
                log("Login Successful! Continuing with session...")
                return
        log(f"OTP Attempt {otp_try}/3 failed. Re-enter OTP.")

    raise RuntimeError("Login failed after 3 OTP attempts.")


# ==============================================================================
# DOWNLOAD PIPELINE
# ==============================================================================
def plan_downloads(folder: Path, window_start: date, window_end: date):
    out = set()
    if folder.exists():
        for f in folder.glob("*.xlsx"):
            if not f.name.startswith("~$"):
                m = DATE_RE.search(f.name)
                if m:
                    out.add(date.fromisoformat(m.group(1)))

    if not out:
        cur = window_start
        dates = []
        while cur <= window_end:
            dates.append(cur)
            cur += timedelta(days=1)
        return dates, window_start

    refresh_start = max(window_start, window_end - timedelta(days=REFRESH_DAYS - 1))
    cur = refresh_start
    dates = []
    while cur <= window_end:
        dates.append(cur)
        cur += timedelta(days=1)
    return dates, refresh_start


def apply_deletions(folder: Path, label: str, delete_from: date):
    if not folder.exists():
        return
    for f in folder.glob("*.xlsx"):
        if f.name.startswith("~$"):
            continue
        m = DATE_RE.search(f.name)
        if m and date.fromisoformat(m.group(1)) >= delete_from:
            f.unlink()


def run_download_pipeline(custom_jobs=None):
    today = date.today()
    window_end = today - timedelta(days=DATA_LAG_DAYS)
    window_start = FIXED_START if FIXED_START else (window_end - timedelta(days=WINDOW_DAYS - 1))

    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    reset_profile(USER_DATA_DIR)

    results = []
    no_data_list = []
    failed_list = []
    skipped_config_list = []

    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            str(USER_DATA_DIR), channel="chrome", headless=HEADLESS,
            accept_downloads=True, args=["--no-first-run", "--no-default-browser-check"]
        )

        context.set_default_timeout(45000)
        context.set_default_navigation_timeout(60000)

        page = context.pages[0] if context.pages else context.new_page()

        # Login ONCE
        do_login(page)
        seen = set()

        # IF TARGETED JOBS WERE PASTED -> EXECUTE ONLY THOSE
        if custom_jobs:
            log(f"\n=================== TARGETED RETRY PASS ({len(custom_jobs)} ITEMS) ===================")
            for brand_name, cat, d in custom_jobs:
                if brand_name not in BRANDS_CONFIG:
                    continue
                config = BRANDS_CONFIG[brand_name]
                if cat not in config["categories"]:
                    continue

                slug, folder_name = config["categories"][cat]
                folder = OUTPUT_ROOT / folder_name
                prefix = f"{folder_name[:1]}_{cat}_Campaign_{d.isoformat()}"
                label = f"{brand_name} {cat} {d.isoformat()}"

                # Ensure old targeted file is deleted before downloading
                if folder.exists():
                    for f in folder.glob(f"{prefix}_*.xlsx"):
                        f.unlink()

                log(f"--- Fetching Targeted Item: {label} ---")
                try:
                    page.goto(build_analytics_url(config["brand_id"], slug, d), wait_until="domcontentloaded", timeout=45000)
                    page.wait_for_timeout(3000)
                    request_campaign_report(page, prefix)
                    saved = download_latest_report(page, config["brand_id"], folder, prefix, seen)
                    log(f"  -> Successfully Saved: {saved.name}")
                    results.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "File": saved.name})
                except NoData:
                    log("  -> Skipping: No Data found on Zepto")
                    no_data_list.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "Folder": folder_name, "Reason": "No Data on Zepto (Empty Table)"})
                except Exception as e:
                    log(f"  -> Failed: {str(e)[:50]}...")
                    failed_list.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "Folder": folder_name, "Reason": str(e)[:50] + "..."})

                page.wait_for_timeout(PACE_SECS * 1000)

        # ELSE -> RUN FULL AUTOMATIC SCAN
        else:
            log(f"\nRunning FULL AUTOMATIC SCAN from {window_start.isoformat()} to {window_end.isoformat()}...")
            for brand_name, config in BRANDS_CONFIG.items():
                log(f"\n=================== PROCESSING BRAND: {brand_name.upper()} ===================")
                brand_id = config["brand_id"]

                for cat, (slug, folder_name) in config["categories"].items():
                    folder = OUTPUT_ROOT / folder_name
                    cat_start = max(window_start, config["category_min_date"].get(cat, window_start))
                    dl_dates, delete_from = plan_downloads(folder, cat_start, window_end)

                    skips = config["category_skip_ranges"].get(cat, [])
                    if skips:
                        skipped_dates = [d for d in dl_dates if any(lo <= d <= hi for lo, hi in skips)]
                        for sd in skipped_dates:
                            skipped_config_list.append({
                                "Brand": brand_name, "Category": cat, "Date": sd.isoformat(),
                                "Folder": folder_name, "Reason": "Configured Skip Range"
                            })
                        dl_dates = [d for d in dl_dates if d not in skipped_dates]

                    apply_deletions(folder, folder_name, delete_from)

                    for d in dl_dates:
                        prefix = f"{folder_name[:1]}_{cat}_Campaign_{d.isoformat()}"
                        label = f"{brand_name} {cat} {d.isoformat()}"
                        log(f"--- Fetching {label} ---")

                        for attempt in range(1, MAX_ATTEMPTS + 1):
                            try:
                                page.goto(build_analytics_url(brand_id, slug, d), wait_until="domcontentloaded", timeout=45000)
                                page.wait_for_timeout(3000)
                                request_campaign_report(page, prefix)
                                saved = download_latest_report(page, brand_id, folder, prefix, seen)
                                log(f"  -> Successfully Saved: {saved.name}")
                                results.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "File": saved.name})
                                break
                            except NoData:
                                log("  -> Skipping: No Data found on Zepto")
                                no_data_list.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "Folder": folder_name, "Reason": "No Data on Zepto (Empty Table)"})
                                break
                            except Exception as e:
                                log(f"  -> Attempt {attempt}/{MAX_ATTEMPTS} Failed: {str(e)[:50]}...")
                                if attempt == MAX_ATTEMPTS:
                                    failed_list.append({"Brand": brand_name, "Category": cat, "Date": d.isoformat(), "Folder": folder_name, "Reason": str(e)[:50] + "..."})
                                else:
                                    page.wait_for_timeout(FAIL_BACKOFF_SECS * 1000)

                        page.wait_for_timeout(PACE_SECS * 1000)

        context.close()

    # PRINT SUMMARY TABLE
    log("\n" + "=" * 90)
    log("                     UNDOWNLOADED / SKIPPED REPORT SUMMARY                     ")
    log("=" * 90)
    all_undownloaded = no_data_list + failed_list + skipped_config_list
    if not all_undownloaded:
        log("SUCCESS: All requested campaign files were downloaded successfully!")
    else:
        log(f"Total Downloaded Files : {len(results)}")
        log(f"Total Undownloaded Days: {len(all_undownloaded)}")
        log("-" * 90)
        log(f"{'BRAND':<10} | {'CATEGORY':<10} | {'DATE':<12} | {'FOLDER':<18} | {'REASON / STATUS'}")
        log("-" * 90)
        for item in all_undownloaded:
            log(f"{item['Brand']:<10} | {item['Category']:<10} | {item['Date']:<12} | {item['Folder']:<18} | {item['Reason']}")
        log("=" * 90)


def run_login_only():
    """Complete Zepto login in the browser session that opened the dashboard."""
    with sync_playwright() as p:
        try:
            browser = p.chromium.connect_over_cdp(REMOTE_DEBUG_URL)
        except Exception as exc:
            raise RuntimeError(
                "Could not connect to the dashboard Chrome session. "
                "Start the dashboard with Start Dashboard.bat, then try Login to Zepto again."
            ) from exc

        if not browser.contexts:
            raise RuntimeError("The dashboard Chrome session has no browser context.")
        context = browser.contexts[0]
        context.set_default_timeout(45_000)
        context.set_default_navigation_timeout(60_000)
        page = context.new_page()
        do_login(page)
        log("Login successful in the dashboard Chrome session.")
        page.close()


# ==============================================================================
# MAIN ENTRY POINT
# ==============================================================================
if __name__ == "__main__":
    log(f"Execution Target Directory: {OUTPUT_ROOT}")

    if "--login-only" in sys.argv[1:]:
        run_login_only()
        raise SystemExit(0)

    # 1. Ask user for pasted missing rows BEFORE browser initialization
    custom_jobs = get_user_targeted_jobs()

    # 2. Run downloads (targeted or full scan)
    run_download_pipeline(custom_jobs)

    log("\nAll download tasks completed successfully in one execution!")

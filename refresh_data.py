r"""
ZEPTO UNIFIED PIPELINE (DOWNLOAD + MERGE, WITH MEMORY)
--------------------------------------------------------------------------------
Modes:
  1) Download missing/refresh data, then merge ONLY the dates that were downloaded
  2) Merge only the dates changed by the last download run (no Zepto login)
  3) Full rebuild of the workbook from every file in the folders

Memory file (download_memory.json) records every date's status (ok / no_data /
failed) so Zepto is not asked again for dates it has already confirmed as empty.
--------------------------------------------------------------------------------
"""

import json
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout
from local_credentials import LOGIN_EMAIL, LOGIN_PASSWORD

# ==============================================================================
# PATHS
# ==============================================================================
ENGAGE_ROOT = Path(__file__).resolve().parent
OUTPUT_ROOT = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\C_Data")
MEMORY_FILE = ENGAGE_ROOT / "download_memory.json"
LOOKUP_FILE = ENGAGE_ROOT / "LookUp_ITC_Zepto.xlsx"
OUTPUT_WORKBOOK = ENGAGE_ROOT / "Merged_PLA_PCA_SD.xlsx"
USER_DATA_DIR = Path.home() / "zepto-unified-campaign-profile"

# ==============================================================================
# SETTINGS
# ==============================================================================
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"
HEADLESS = True
FRESH_LOGIN = True
KILL_STALE_CHROME = True

DATA_LAG_DAYS = 1
DEFAULT_START = date(2026, 11, 15)
REFRESH_CHOICES = [1, 2, 3, 4, 5, 6, 7, 14]
DEFAULT_REFRESH_DAYS = 7

REPORT_WAIT_SECS = 180
STEP_TIMEOUT = 20_000
DOWNLOAD_WAIT = 60_000
MAX_ATTEMPTS = 3
PACE_SECS = 3
FAIL_BACKOFF_SECS = 10

OTP_SENDER_HINT = "gaurav nawale"
OTP_SUBJECT_HINT = "otp"
OTP_BODY_HINT = "zeptonow"
OTP_TIMEOUT_SECS = 180
OTP_POLL_SECS = 2
OTP_SYNC_EVERY_SECS = 10
OTP_SETTLE_SECS = 4
OTP_CLOCK_SKEW_SECS = 5
OTP_BASELINE_LIMIT = 1000
OTP_SCAN_LIMIT = 200
OTP_CODE_RE = re.compile(r"otp\s+code\s+is\s*[:\-]?\s*(\d{4,8})", re.I)

DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")
IST_OFFSET = timedelta(hours=5, minutes=30)

# ==============================================================================
# BRANDS (single source of truth for downloader AND merger)
# ==============================================================================
BRANDS_CONFIG = {
    "Savlon": {
        "brand_id": "744f7f04-d82b-43a3-9fed-dc3c01fa6a06",
        "categories": {"SD": ("sponsored_display", "S_SD_Campaign"),
                       "SP": ("sponsored_products", "S_SP_Campaign"),
                       "SB": ("sponsored_brands", "S_SB_Campaign")},
        "category_min_date": {},
        "category_skip_ranges": {"SD": [(date(2026, 6, 1), date(2026, 6, 3)),
                                        (date(2026, 6, 5), date(2026, 6, 11)),
                                        (date(2026, 7, 16), date(2026, 7, 24))]},
    },
    "Vivel": {
        "brand_id": "10b1eb85-82b8-4f43-a81b-d8be8cc8609a",
        "categories": {"SD": ("sponsored_display", "V_SD_Campaign"),
                       "SP": ("sponsored_products", "V_SP_Campaign"),
                       "SB": ("sponsored_brands", "V_SB_Campaign")},
        "category_min_date": {"SD": date(2026, 6, 10)},
        "category_skip_ranges": {"SD": [(date(2026, 6, 16), date(2026, 7, 23))]},
    },
    "Engage": {
        "brand_id": "6823bdff-7e44-443e-8d1c-7d5cdf6b31cc",
        "categories": {"SD": ("sponsored_display", "E_SD_Campaign"),
                       "SP": ("sponsored_products", "E_SP_Campaign"),
                       "SB": ("sponsored_brands", "E_SB_Campaign")},
        "category_min_date": {},
        "category_skip_ranges": {"SD": [(date(2026, 7, 12), date(2026, 7, 26))]},
    },
    "Fiama": {
        "brand_id": "9c96f6e3-c3bc-4982-84e2-bc7cf84613ab",
        "categories": {"SD": ("sponsored_display", "F_SD_Campaign"),
                       "SP": ("sponsored_products", "F_SP_Campaign"),
                       "SB": ("sponsored_brands", "F_SB_Campaign")},
        "category_min_date": {},
        "category_skip_ranges": {},
    },
    "Nimyle": {
        "brand_id": "0f753b00-966c-42e5-802a-c6054f484076",
        "categories": {"SD": ("sponsored_display", "N_SD_Campaign"),
                       "SP": ("sponsored_products", "N_SP_Campaign"),
                       "SB": ("sponsored_brands", "N_SB_Campaign")},
        "category_min_date": {"SD": date(2026, 7, 18)},
        "category_skip_ranges": {},
    },
    "Dermafique": {
        "brand_id": "fc446683-6697-4d4d-b593-9f89661ee598",
        "categories": {"SD": ("sponsored_display", "D_SD_Campaign"),
                       "SP": ("sponsored_products", "D_SP_Campaign"),
                       "SB": ("sponsored_brands", "D_SB_Campaign")},
        "category_min_date": {"SD": date(2026, 7, 18)},
        "category_skip_ranges": {},
    },
}

# Merged sheet -> Zepto category it is built from
SHEET_CATEGORIES = {"Dump PLA": "SP", "Dump PCA": "SB", "Dump SD": "SD"}
PCA_SHEET = "Dump PCA"
CAMPAIGN_COL = "CampaignName"
BRAND_COL = "BrandName"
LOOKUP_KEY = "Campaign"
LOOKUP_FIELDS = {"Category": "Category", "City": "City", "BCG": "BCG"}
PCA_FIELD = ("PCA for Scrum", "PCA")
LOOKUP_COLUMN_ALIASES = {
    "Campaign": ("Campaign", "CAMP"),
    "Category": ("Category", "cat"),
    "City": ("City",),
    "BCG": ("BCG",),
    "PCA": ("PCA",),
}
UNMAPPED = "unmapped"


class ReportFailed(Exception):
    pass


class NoData(Exception):
    pass


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ==============================================================================
# MEMORY
# ==============================================================================
def load_memory():
    if MEMORY_FILE.exists():
        try:
            return json.loads(MEMORY_FILE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            backup = MEMORY_FILE.with_name(f"download_memory.corrupt-{datetime.now():%Y%m%d-%H%M%S}.json")
            shutil.copy2(MEMORY_FILE, backup)
            log(f"[warn] Memory file unreadable. Backed up to {backup.name} and starting fresh.")
    return {"settings": {}, "brands": {}, "last_changed": []}


def save_memory(mem):
    tmp = MEMORY_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(mem, indent=2), encoding="utf-8")
    tmp.replace(MEMORY_FILE)


def memory_status(mem, brand, cat, d: date):
    return mem.get("brands", {}).get(brand, {}).get(cat, {}).get(d.isoformat(), {}).get("status")


def remember(mem, brand, cat, d: date, status, note=""):
    entry = {"status": status, "checked": datetime.now().isoformat(timespec="seconds"), "note": note}
    mem.setdefault("brands", {}).setdefault(brand, {}).setdefault(cat, {})[d.isoformat()] = entry
    save_memory(mem)


# ==============================================================================
# TERMINAL PROMPTS
# ==============================================================================
def ask_refresh_days():
    print("\nRefresh window (how many recent days to re-download):")
    print(f"  Options: {' '.join(str(c) for c in REFRESH_CHOICES)}")
    while True:
        raw = input(f"Refresh days [default {DEFAULT_REFRESH_DAYS}]: ").strip() or str(DEFAULT_REFRESH_DAYS)
        if raw.isdigit() and int(raw) in REFRESH_CHOICES:
            return int(raw)
        print("  Invalid. Choose one of the listed options.")


def ask_start_date(default: date, latest: date):
    while True:
        raw = input(f"Start date YYYY-MM-DD [default {default.isoformat()}]: ").strip()
        if not raw:
            return default
        try:
            d = date.fromisoformat(raw)
        except ValueError:
            print("  Invalid format. Use YYYY-MM-DD.")
            continue
        if d > latest:
            print(f"  Start date cannot be after {latest.isoformat()}.")
            continue
        return d


# ==============================================================================
# FILE HELPERS
# ==============================================================================
def date_of_file(path: Path):
    m = DATE_RE.search(path.name)
    return date.fromisoformat(m.group(1)) if m else None


def files_for_date(folder: Path, d: date):
    if not folder.exists():
        return []
    return [f for f in folder.glob("*.xlsx")
            if not f.name.startswith("~$") and date_of_file(f) == d]


# ==============================================================================
# PLAN (uses folders + memory to decide what to request)
# ==============================================================================
def build_plan(start: date, end: date, refresh_days: int, mem: dict):
    refresh_start = max(start, end - timedelta(days=refresh_days - 1))
    queue, skipped = [], []
    remembered_no_data = 0

    for brand, cfg in BRANDS_CONFIG.items():
        for cat, (slug, folder_name) in cfg["categories"].items():
            folder = OUTPUT_ROOT / folder_name
            on_disk = {date_of_file(f) for f in folder.glob("*.xlsx")} if folder.exists() else set()
            skips = cfg["category_skip_ranges"].get(cat, [])
            cur = max(start, cfg["category_min_date"].get(cat, start))

            while cur <= end:
                in_window = cur >= refresh_start
                base = {"brand": brand, "cat": cat, "date": cur, "folder": folder_name}

                if any(lo <= cur <= hi for lo, hi in skips):
                    skipped.append({**base, "Reason": "Configured skip range"})
                elif cur in on_disk and not in_window:
                    pass
                elif not in_window and memory_status(mem, brand, cat, cur) == "no_data":
                    remembered_no_data += 1
                else:
                    queue.append({
                        **base,
                        "brand_id": cfg["brand_id"], "slug": slug,
                        "folder": folder,
                        "prefix": f"{folder_name[:1]}_{cat}_Campaign_{cur.isoformat()}",
                        "reason": "refresh" if (cur in on_disk and in_window) else "missing",
                    })
                cur += timedelta(days=1)

    return queue, skipped, remembered_no_data, refresh_start


def print_plan(queue, skipped, remembered, start, end, refresh_start):
    print("\n" + "=" * 70)
    print(f"Date range     : {start.isoformat()} to {end.isoformat()}")
    print(f"Refresh window : {refresh_start.isoformat()} to {end.isoformat()}")
    print("=" * 70)
    print(f"{'BRAND':<11} | {'CAT':<4} | {'TO FETCH':>8} | {'REFRESH':>7} | {'SKIPPED':>7}")
    print("-" * 70)
    for brand, cfg in BRANDS_CONFIG.items():
        for cat in cfg["categories"]:
            q = [x for x in queue if x["brand"] == brand and x["cat"] == cat]
            n_ref = sum(1 for x in q if x["reason"] == "refresh")
            n_skip = sum(1 for x in skipped if x["brand"] == brand and x["cat"] == cat)
            print(f"{brand:<11} | {cat:<4} | {len(q):>8} | {n_ref:>7} | {n_skip:>7}")
    print("-" * 70)
    print(f"Total to fetch: {len(queue)}   Remembered no-data (not re-asked): {remembered}")
    print("=" * 70)


# ==============================================================================
# OUTLOOK OTP READER
# ==============================================================================
def _get_inbox(outlook):
    return outlook.GetNamespace("MAPI").GetDefaultFolder(6)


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
    import pythoncom
    import win32com.client
    pythoncom.CoInitialize()
    try:
        outlook = win32com.client.Dispatch("Outlook.Application")
        items = _get_inbox(outlook).Items
        items.Sort("[ReceivedTime]", True)
        ids = {_entry_id(items.Item(i)) for i in range(1, min(items.Count, OTP_BASELINE_LIMIT) + 1)}
        ids.discard("")
        log(f"Outlook baseline saved: {len(ids)} existing mail(s).")
        return ids
    except Exception as exc:
        log(f"Outlook baseline error: {exc}. OTP will be typed manually.")
        return None
    finally:
        pythoncom.CoUninitialize()


def fetch_otp_from_outlook(login_time, baseline_ids, used_otps):
    import pythoncom
    import win32com.client
    if baseline_ids is None:
        return None
    pythoncom.CoInitialize()
    try:
        outlook = win32com.client.Dispatch("Outlook.Application")
        end_time = time.monotonic() + OTP_TIMEOUT_SECS
        last_sync, selected, selected_at = 0.0, None, None
        log(f"Waiting up to {OTP_TIMEOUT_SECS // 60} minutes for a NEW OTP mail...")
        while time.monotonic() < end_time:
            if time.monotonic() - last_sync >= OTP_SYNC_EVERY_SECS:
                try:
                    outlook.Session.SendAndReceive(False)
                except Exception:
                    pass
                last_sync = time.monotonic()
            items = _get_inbox(outlook).Items
            items.Sort("[ReceivedTime]", True)
            for i in range(1, min(items.Count, OTP_SCAN_LIMIT) + 1):
                item = items.Item(i)
                eid = _entry_id(item)
                if not eid or eid in baseline_ids:
                    continue
                received = _com_time(item.ReceivedTime)
                if received is None or received < login_time - timedelta(seconds=OTP_CLOCK_SKEW_SECS):
                    continue
                subject, body = str(item.Subject or ""), str(item.Body or "")
                sender = str(item.SenderName or "")
                if (OTP_SENDER_HINT not in sender.lower() and OTP_SUBJECT_HINT not in subject.lower()
                        and OTP_BODY_HINT not in body.lower()):
                    continue
                m = OTP_CODE_RE.search(body)
                if not m or m.group(1) in used_otps:
                    continue
                if selected is None or received > selected[0]:
                    selected = (received, m.group(1))
                    selected_at = time.monotonic()
            if selected and time.monotonic() - selected_at >= OTP_SETTLE_SECS:
                log(f"OTP selected: {selected[1]}")
                return selected[1]
            time.sleep(OTP_POLL_SECS)
        if selected:
            return selected[1]
        log("No new OTP mail arrived within the time limit.")
        return None
    except Exception as exc:
        log(f"Outlook OTP reader failed: {exc}")
        return None
    finally:
        pythoncom.CoUninitialize()


# ==============================================================================
# BROWSER / SCRAPER
# ==============================================================================
def kill_stale_chrome(profile_dir: Path):
    token = profile_dir.name
    try:
        if sys.platform.startswith("win"):
            subprocess.run(["powershell", "-NoProfile", "-Command",
                            f"Get-CimInstance Win32_Process | Where-Object {{ $_.CommandLine -like '*{token}*' }} "
                            f"| ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force }}"], capture_output=True)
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
        log(f"Wiped automation profile {profile_dir.name}.")


def _ist_day_bounds_utc(d: date):
    start_ist = datetime(d.year, d.month, d.day)
    end_ist = start_ist + timedelta(days=1) - timedelta(milliseconds=1)
    return start_ist - IST_OFFSET, end_ist - IST_OFFSET


def _iso_ms(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_analytics_url(brand_id, slug, d: date):
    start_utc, end_utc = _ist_day_bounds_utc(d)
    sp = urllib.parse.quote(_iso_ms(start_utc), safe="")
    ep = urllib.parse.quote(_iso_ms(end_utc), safe="")
    return (f"https://brands.zepto.co.in/ads/analytics?selectedBrand={brand_id}"
            f"&categoryType={slug}&selectedTab={slug}&analyticsStartDate={sp}&analyticsEndDate={ep}")


def click_first(page, selectors, desc):
    for sel in selectors:
        loc = page.locator(sel)
        try:
            if loc.count() > 0:
                loc.first.click(timeout=5000)
                return
        except Exception:
            continue
    raise RuntimeError(f"No selector matched for: {desc}")


def request_campaign_report(page):
    heading = page.get_by_text("Campaign Performance", exact=True).first
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)
    start = time.time()
    while time.time() < start + 60:
        if page.get_by_text(re.compile(r"^(Active|Paused|Completed|Ended)$")).count() > 0:
            break
        if (time.time() - start > 8 and
                page.get_by_text(re.compile(r"changing the filters|find the data you were looking", re.I)).count() > 0):
            raise NoData("Campaign Performance table is empty")
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)
    click_first(page, [
        "xpath=//*[text()='Campaign Performance']/following::img[@alt='download icon'][1]",
        "xpath=//*[text()='Campaign Performance']/following::img[contains(@src, 'download')][1]",
        "xpath=//*[text()='Campaign Performance']/following::button[.//img][1]",
    ], "Campaign Performance download icon")
    page.wait_for_timeout(1500)
    try:
        page.get_by_text("Request successful").wait_for(timeout=30_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(1000)


def download_latest_report(page, brand_id, dest_dir: Path, prefix, seen: set) -> Path:
    page.goto(f"https://brands.zepto.co.in/ads/reports?tab=download&selectedBrand={brand_id}",
              wait_until="domcontentloaded", timeout=45000)
    page.wait_for_timeout(5000)
    deadline = time.time() + REPORT_WAIT_SECS
    while time.time() < deadline:
        first_status = page.get_by_text(re.compile(r"^(Success|Pending|In Progress|Processing|Failed)$")).first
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
                raise RuntimeError("No download control found on Reports page")
            with page.expect_download(timeout=DOWNLOAD_WAIT) as dl_info:
                dl_btn.click()
            download = dl_info.value
            name = download.suggested_filename
            if name in seen:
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
            raise ReportFailed("Zepto report generation failed")
        page.wait_for_timeout(5000)
        page.reload(wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(3000)
    raise RuntimeError("Report timeout")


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
                log("Login successful.")
                return
        log(f"OTP attempt {otp_try}/3 failed.")
    raise RuntimeError("Login failed after 3 OTP attempts.")


def replace_old_files(folder: Path, d: date, keep: Path):
    """Remove older files for this date only after the new file saved successfully."""
    for f in files_for_date(folder, d):
        if f != keep:
            f.unlink()


# ==============================================================================
# DOWNLOAD RUN
# ==============================================================================
def run_downloads(queue, mem):
    results, failed, no_data = [], [], []
    if not LOGIN_PASSWORD:
        raise RuntimeError("Set LOGIN_PASSWORD in local_credentials.py.")

    reset_profile(USER_DATA_DIR)
    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            str(USER_DATA_DIR), channel="chrome", headless=HEADLESS,
            accept_downloads=True, args=["--no-first-run", "--no-default-browser-check"])
        context.set_default_timeout(45000)
        context.set_default_navigation_timeout(60000)
        page = context.pages[0] if context.pages else context.new_page()
        try:
            do_login(page)
            seen = set()
            current = None
            for task in queue:
                if task["brand"] != current:
                    current = task["brand"]
                    log(f"\n--- Brand: {current.upper()} ---")
                log(f"Fetching {task['brand']} {task['cat']} {task['date'].isoformat()} ({task['reason']})")

                for attempt in range(1, MAX_ATTEMPTS + 1):
                    try:
                        page.goto(build_analytics_url(task["brand_id"], task["slug"], task["date"]),
                                  wait_until="domcontentloaded", timeout=45000)
                        page.wait_for_timeout(3000)
                        request_campaign_report(page)
                        saved = download_latest_report(page, task["brand_id"], task["folder"], task["prefix"], seen)
                        replace_old_files(task["folder"], task["date"], keep=saved)
                        remember(mem, task["brand"], task["cat"], task["date"], "ok", saved.name)
                        log(f"  -> Saved: {saved.name}")
                        results.append(task)
                        break
                    except NoData:
                        log("  -> No data on Zepto (remembered)")
                        remember(mem, task["brand"], task["cat"], task["date"], "no_data", "Empty table on Zepto")
                        no_data.append({**task, "Reason": "No data on Zepto (remembered)"})
                        break
                    except Exception as e:
                        log(f"  -> Attempt {attempt}/{MAX_ATTEMPTS} failed: {str(e)[:60]}")
                        if attempt == MAX_ATTEMPTS:
                            remember(mem, task["brand"], task["cat"], task["date"], "failed", str(e)[:80])
                            failed.append({**task, "Reason": str(e)[:60]})
                        else:
                            page.wait_for_timeout(FAIL_BACKOFF_SECS * 1000)
                page.wait_for_timeout(PACE_SECS * 1000)
        finally:
            context.close()
    return results, no_data, failed


# ==============================================================================
# MERGER (incremental by exact changed dates; full rebuild as fallback)
# ==============================================================================
def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def build_lookup():
    lookup_path = LOOKUP_FILE if LOOKUP_FILE.exists() else ENGAGE_ROOT.parent / "LookUp_ITC_Zepto.xlsx"
    if not lookup_path.exists():
        log(f"  [warn] Lookup not found. Everything will be '{UNMAPPED}'.")
        return {}
    lu = pd.read_excel(lookup_path)
    rename = {}
    for canonical, aliases in LOOKUP_COLUMN_ALIASES.items():
        keys = {_norm(a) for a in aliases}
        src = next((c for c in lu.columns if _norm(c) in keys), None)
        if src is not None:
            rename[src] = canonical
    lu = lu.rename(columns=rename)
    if LOOKUP_KEY not in lu.columns:
        raise ValueError(f"Lookup file is missing the '{LOOKUP_KEY}' column.")
    lu["_k"] = lu[LOOKUP_KEY].map(_norm)
    fields = dict(LOOKUP_FIELDS)
    fields[PCA_FIELD[0]] = PCA_FIELD[1]
    maps = {}
    for out_col, src_col in fields.items():
        m = {}
        if src_col in lu.columns:
            for k, v in zip(lu["_k"], lu[src_col]):
                if k and k not in m and pd.notna(v) and str(v).strip():
                    m[k] = str(v).strip()
        maps[out_col] = m
    return maps


def _front_order(df, with_pca):
    front = [CAMPAIGN_COL, "Month", "Date"] + list(LOOKUP_FIELDS)
    if with_pca:
        front.append(PCA_FIELD[0])
    front = [c for c in front if c in df.columns]
    return df[front + [c for c in df.columns if c not in front]]


def load_existing_workbook():
    if not OUTPUT_WORKBOOK.exists():
        return {}
    try:
        return pd.read_excel(OUTPUT_WORKBOOK, sheet_name=None)
    except (EOFError, zipfile.BadZipFile) as exc:
        backup = OUTPUT_WORKBOOK.with_name(f"{OUTPUT_WORKBOOK.stem}.corrupt-{datetime.now():%Y%m%d-%H%M%S}.xlsx")
        shutil.copy2(OUTPUT_WORKBOOK, backup)
        log(f"  [warn] Workbook unreadable ({exc}). Backed up to {backup.name}; rebuilding.")
        return {}


def merge_dates(dates: set):
    """Replace only the given dates for managed brands. Reads just those daily files."""
    if not dates:
        log("Merge: no dates changed, workbook left as is.")
        return

    log(f"\n=== MERGING {len(dates)} CHANGED DATE(S) ===")
    maps = build_lookup()
    existing = load_existing_workbook()
    managed = [b.lower() for b in BRANDS_CONFIG]
    final = {}

    for sheet, cat in SHEET_CATEGORIES.items():
        with_pca = sheet == PCA_SHEET
        frames = []
        for cfg in BRANDS_CONFIG.values():
            folder = OUTPUT_ROOT / cfg["categories"][cat][1]
            for d in sorted(dates):
                for f in files_for_date(folder, d):
                    try:
                        df = pd.read_excel(f)
                    except Exception as exc:
                        log(f"  [warn] Skipping unreadable file {f.name}: {exc}")
                        continue
                    for col in ("Month", "Date"):
                        if col in df.columns:
                            df.drop(columns=[col], inplace=True)
                    df.insert(0, "Month", d.strftime("%B"))
                    df.insert(1, "Date", d)
                    frames.append(df)

        new_df = pd.DataFrame()
        if frames:
            new_df = pd.concat(frames, ignore_index=True, sort=False)
            key = (new_df[CAMPAIGN_COL].map(_norm) if CAMPAIGN_COL in new_df.columns
                   else pd.Series([""] * len(new_df), index=new_df.index))
            add_cols = list(LOOKUP_FIELDS) + ([PCA_FIELD[0]] if with_pca else [])
            for col in add_cols:
                new_df[col] = key.map(maps.get(col, {})).fillna(UNMAPPED)

        old = existing.get(sheet, pd.DataFrame())
        if not old.empty and "Date" in old.columns and BRAND_COL in old.columns:
            old_dates = pd.to_datetime(old["Date"], errors="coerce").dt.date
            is_managed = old[BRAND_COL].astype(str).str.strip().str.lower().isin(managed)
            old = old[~(old_dates.isin(dates) & is_managed)]

        if old.empty and new_df.empty:
            combined = pd.DataFrame({CAMPAIGN_COL: []})
        else:
            combined = pd.concat([old, new_df], ignore_index=True, sort=False)
            combined["_d"] = pd.to_datetime(combined["Date"], errors="coerce")
            combined = combined.sort_values("_d", kind="stable").drop(columns="_d").reset_index(drop=True)
            combined = _front_order(combined, with_pca)
        final[sheet] = combined
        log(f"  {sheet}: {len(new_df)} new row(s) for {len(dates)} date(s)")

    for sheet, df in existing.items():
        if sheet not in final:
            final[sheet] = df

    with pd.ExcelWriter(OUTPUT_WORKBOOK, engine="openpyxl") as writer:
        for sheet, df in final.items():
            df.to_excel(writer, sheet_name=sheet, index=False)
        for ws in writer.book.worksheets:
            headers = [c.value for c in ws[1]]
            if "Date" in headers:
                col = headers.index("Date") + 1
                for row in range(2, ws.max_row + 1):
                    ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"
    log(f"Workbook saved: {OUTPUT_WORKBOOK.name}")


def merge_all():
    """Full rebuild from every date that has a file on disk (fallback)."""
    all_dates = set()
    for cfg in BRANDS_CONFIG.values():
        for _, folder_name in cfg["categories"].values():
            folder = OUTPUT_ROOT / folder_name
            if folder.exists():
                for f in folder.glob("*.xlsx"):
                    d = date_of_file(f)
                    if d and not f.name.startswith("~$"):
                        all_dates.add(d)
    merge_dates(all_dates)


# ==============================================================================
# SUMMARY & MAIN
# ==============================================================================
def print_summary(results, no_data, failed, skipped):
    print("\n" + "=" * 90)
    print("DOWNLOAD SUMMARY")
    print("=" * 90)
    print(f"Downloaded/refreshed : {len(results)}")
    print(f"No data on Zepto    : {len(no_data)} (remembered, will not be re-asked)")
    print(f"Failed              : {len(failed)} (will be retried next run)")
    print(f"Configured skips    : {len(skipped)}")
    problems = no_data + failed
    if problems:
        print("-" * 90)
        print(f"{'BRAND':<11} | {'CAT':<4} | {'DATE':<11} | REASON")
        for item in problems:
            print(f"{item['brand']:<11} | {item['cat']:<4} | {item['date'].isoformat():<11} | {item['Reason']}")
    print("=" * 90)


def main():
    print(f"Output folder : {OUTPUT_ROOT}")
    print(f"Memory file   : {MEMORY_FILE}")
    mem = load_memory()

    print("\nWhat do you want to run?")
    print("  1) Download missing/refresh data, then merge only what changed")
    print("  2) Merge only the dates changed by the last download run (no Zepto login)")
    print("  3) Full rebuild of the workbook from all folders")
    mode = input("Choice [1]: ").strip() or "1"

    if mode == "3":
        merge_all()
        return
    if mode == "2":
        changed = {date.fromisoformat(d) for d in mem.get("last_changed", [])}
        merge_dates(changed)
        return
    if mode != "1":
        print("Invalid choice.")
        return

    latest = date.today() - timedelta(days=DATA_LAG_DAYS)
    saved_start = mem.get("settings", {}).get("start_date")
    default_start = date.fromisoformat(saved_start) if saved_start else DEFAULT_START
    refresh_days = ask_refresh_days()
    start = ask_start_date(default_start, latest)
    end = latest

    mem["settings"] = {"start_date": start.isoformat(), "refresh_days": refresh_days}
    save_memory(mem)

    queue, skipped, remembered, refresh_start = build_plan(start, end, refresh_days, mem)
    print_plan(queue, skipped, remembered, start, end, refresh_start)

    results, no_data, failed = [], [], []
    if queue:
        if input(f"Proceed with {len(queue)} download(s)? [Y/n]: ").strip().lower() not in ("n", "no"):
            results, no_data, failed = run_downloads(queue, mem)
    else:
        log("Nothing to download. Everything is up to date or remembered.")

    print_summary(results, no_data, failed, skipped)

    changed = {t["date"] for t in results}
    mem["last_changed"] = sorted(d.isoformat() for d in changed)
    save_memory(mem)
    merge_dates(changed)
    log("\nAll tasks completed.")


if __name__ == "__main__":
    main()
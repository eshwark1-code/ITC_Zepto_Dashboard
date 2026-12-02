r"""
PRODUCT & KEYWORD DOWNLOADER (DRIVEN BY C_DATA CAMPAIGN FILES, WITH FIXED START DATE)
--------------------------------------------------------------------------------
1. Asks for a start date (or uses FIXED_START_DATE / a command-line argument).
2. Scans C_Data (Campaign files) for SP/SB brand-day combinations.
3. Keeps only combinations on or after the start date and up to the newest Campaign day.
4. Plans a Product and a Keyword download for each, skipping days already in
   P_K_data unless they fall inside the REFRESH_DAYS window.
5. Reuses a saved browser session if it is still valid. Only if it has expired
   (or the site has logged out) does it log in again with the OTP.
6. Downloads each task, skips days where Spends = 0, retries failures,
   and prints a summary table.

Session: stored in SESSION_DIR (outside OneDrive). Expires after SESSION_MAX_AGE,
or when clear_session() is called (the dashboard can delete SESSION_DIR too).
--------------------------------------------------------------------------------
"""

import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
from datetime import date, datetime, timedelta
from pathlib import Path

from browser_profile_lock import BrowserProfileError, browser_profile_lock
from playwright.sync_api import Error as PlaywrightError, sync_playwright, TimeoutError as PWTimeout

# ==============================================================================
# LOGIN
# Email is fixed. Password comes ONLY from the environment variable
# ZEPTO_KW_P_PASSWORD (set once with: setx ZEPTO_KW_P_PASSWORD "...").
# ==============================================================================
LOGIN_EMAIL = "prathamesh.deshmukh@dentsu.com"
LOGIN_PASSWORD = os.environ.get("ZEPTO_KW_P_PASSWORD", "Dentsu@2026").strip()

# ==============================================================================
# SESSION (saved login)
# ==============================================================================
SESSION_DIR = Path.home() / "ZeptoSession" / "kw_p"       # local, not synced
SESSION_META = SESSION_DIR.parent / "kw_p_session.json"   # login timestamp
SESSION_MAX_AGE = timedelta(hours=12)
KILL_STALE_CHROME = False          # never close a browser the user may be using

# ==============================================================================
# START DATE
# ==============================================================================
FIXED_START_DATE = date(2026, 11, 1)

# ==============================================================================
# PATHS
# ==============================================================================
ENGAGE_ROOT = Path(__file__).resolve().parent
CAMPAIGN_ROOT = ENGAGE_ROOT / "C_Data"
OUTPUT_ROOT = ENGAGE_ROOT / "P_K_data"
OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
DEBUG_DIR = OUTPUT_ROOT / "debug"

HEADLESS = True
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"

# ==============================================================================
# OUTLOOK OTP SETTINGS
# ==============================================================================
OTP_MAILBOX = ""
OTP_SENDER_HINT = ""                 # empty = do not match on sender
OTP_SUBJECT_HINT = "email otp"
OTP_BODY_HINT = "zeptonow"
OTP_TIMEOUT_SECS = 180
OTP_POLL_SECS = 2
OTP_SYNC_EVERY_SECS = 10
OTP_SETTLE_SECS = 4
OTP_CLOCK_SKEW_SECS = 5
OTP_BASELINE_LIMIT = 1000
OTP_SCAN_LIMIT = 200
OTP_CODE_RE = re.compile(r"otp\s+code\s+is\s*[:\-]?\s*(\d{4,8})", re.I)

# ==============================================================================
# BRANDS
# ==============================================================================
BRANDS = {
    "S": {"name": "Savlon",     "brand_id": "744f7f04-d82b-43a3-9fed-dc3c01fa6a06"},
    "V": {"name": "Vivel",      "brand_id": "10b1eb85-82b8-4f43-a81b-d8be8cc8609a"},
    "E": {"name": "Engage",     "brand_id": "6823bdff-7e44-443e-8d1c-7d5cdf6b31cc"},
    "F": {"name": "Fiama",      "brand_id": "9c96f6e3-c3bc-4982-84e2-bc7cf84613ab"},
    "N": {"name": "Nimyle",     "brand_id": "0f753b00-966c-42e5-802a-c6054f484076"},
    "D": {"name": "Dermafique", "brand_id": "fc446683-6697-4d4d-b593-9f89661ee598"},
}

CATEGORIES = {"SP": "sponsored_products", "SB": "sponsored_brands"}
TABLES = {"Product": "Product Performance", "Keyword": "Keyword Performance"}

# ==============================================================================
# DOWNLOAD SETTINGS
# ==============================================================================
REFRESH_DAYS = 0
REPORT_WAIT_SECS = 180
DOWNLOAD_WAIT = 60_000
# Retry each product/keyword download at least five times before reporting it
# as failed. This covers transient Zepto page and report-generation failures.
MAX_ATTEMPTS = 5
PACE_SECS = 3
FAIL_BACKOFF_SECS = 10
DEBUG = False

CAMPAIGN_NAME_RE = re.compile(r"^([A-Z])_(SP|SB)_Campaign_(\d{4}-\d{2}-\d{2})", re.I)
DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")
IST_OFFSET = timedelta(hours=5, minutes=30)


# ==============================================================================
# UTILS & LOGGING
# ==============================================================================
def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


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


def dump_dom(page, name):
    DEBUG_DIR.mkdir(parents=True, exist_ok=True)
    try:
        (DEBUG_DIR / f"{name}.html").write_text(page.content(), encoding="utf-8")
    except Exception:
        pass


# ==============================================================================
# SESSION MANAGEMENT
# ==============================================================================
def session_meta_is_fresh() -> bool:
    """True if the saved login timestamp is younger than SESSION_MAX_AGE."""
    if not SESSION_META.exists() or not SESSION_DIR.exists():
        return False
    try:
        ts = datetime.fromisoformat(json.loads(SESSION_META.read_text(encoding="utf-8"))["logged_in_at"])
    except Exception:
        return False
    return datetime.now() - ts < SESSION_MAX_AGE


def mark_session():
    SESSION_META.parent.mkdir(parents=True, exist_ok=True)
    SESSION_META.write_text(
        json.dumps({"logged_in_at": datetime.now().isoformat(timespec="seconds"),
                    "email": LOGIN_EMAIL}, indent=2),
        encoding="utf-8")


def clear_session():
    """Delete the saved login. The next run will ask for the OTP again.
    The dashboard can run this same logic (or delete SESSION_DIR and SESSION_META)."""
    if KILL_STALE_CHROME:
        kill_stale_chrome(SESSION_DIR)
        time.sleep(2)
    if SESSION_DIR.exists():
        shutil.rmtree(SESSION_DIR, ignore_errors=True)
    if SESSION_META.exists():
        SESSION_META.unlink()
    log("Saved session cleared. OTP will be needed on next run.")


def session_time_left():
    """Remaining session time in minutes (0 if expired or missing). For a dashboard card."""
    if not SESSION_META.exists():
        return 0
    try:
        ts = datetime.fromisoformat(json.loads(SESSION_META.read_text(encoding="utf-8"))["logged_in_at"])
    except Exception:
        return 0
    left = SESSION_MAX_AGE - (datetime.now() - ts)
    return max(0, int(left.total_seconds() // 60))


def ensure_logged_in(page):
    """Reuse the saved session when it is fresh and Zepto still accepts it.
    Otherwise run the normal login (email, password, OTP)."""
    if session_meta_is_fresh():
        page.goto(build_analytics_url(BRANDS["S"]["brand_id"], CATEGORIES["SP"], date.today()),
                  wait_until="domcontentloaded", timeout=60000)
        page.wait_for_timeout(3000)
        logged_out = ("/login" in page.url or
                      page.get_by_text("Login to Vendor Portal").count() > 0)
        if not logged_out:
            log(f"Saved session reused ({session_time_left()} min left) - no OTP needed.")
            return
        log("Saved session was rejected by Zepto - logging in again.")
        clear_session()
    else:
        log("No valid saved session - logging in.")

    do_login(page)
    mark_session()


# ==============================================================================
# START DATE INPUT
# ==============================================================================
def _parse_date(text: str):
    try:
        return datetime.strptime(text.strip(), "%Y-%m-%d").date()
    except ValueError:
        return None


def get_start_date(latest_allowed: date, earliest_available: date | None) -> date:
    default = FIXED_START_DATE or earliest_available or latest_allowed

    if len(sys.argv) > 1:
        parsed = _parse_date(sys.argv[1])
        if parsed:
            log(f"Start date from command line: {parsed.isoformat()}")
            return min(parsed, latest_allowed)
        log(f"[warn] Invalid start date argument '{sys.argv[1]}', asking instead.")

    while True:
        raw = input(
            f"\nEnter start date (YYYY-MM-DD) [Enter = {default.isoformat()}, "
            f"latest allowed {latest_allowed.isoformat()}]: "
        ).strip()
        if not raw:
            chosen = default
        else:
            chosen = _parse_date(raw)
            if chosen is None:
                print("  Invalid format. Use YYYY-MM-DD, for example 2026-11-10.")
                continue
        if chosen > latest_allowed:
            print(f"  Date is after the latest allowed day ({latest_allowed.isoformat()}). Try again.")
            continue
        return chosen


# ==============================================================================
# OUTLOOK OTP READER
# ==============================================================================
def _get_inbox(outlook):
    if OTP_MAILBOX:
        ns = outlook.GetNamespace("MAPI")
        for store in ns.Folders:
            if OTP_MAILBOX.lower() in (store.Name or "").lower():
                return store.Folders["Inbox"]
        return None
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


def _mail_matches(item) -> bool:
    subject = str(item.Subject or "").lower()
    body = str(item.Body or "").lower()
    sender = str(item.SenderName or "").lower()
    if OTP_SENDER_HINT and OTP_SENDER_HINT in sender:
        return True
    return OTP_SUBJECT_HINT in subject or OTP_BODY_HINT in body


def fetch_otp_from_outlook(login_time, baseline_ids, used_otps):
    import pythoncom
    import win32com.client

    if baseline_ids is None:
        return None

    pythoncom.CoInitialize()
    try:
        outlook = win32com.client.Dispatch("Outlook.Application")
        end_time = time.monotonic() + OTP_TIMEOUT_SECS
        last_sync = 0.0
        selected = None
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
                        continue
                    received = _com_time(item.ReceivedTime)
                    if received is None or received < login_time - timedelta(seconds=OTP_CLOCK_SKEW_SECS):
                        continue
                    if not _mail_matches(item):
                        continue
                    m = OTP_CODE_RE.search(str(item.Body or ""))
                    if not m:
                        try:
                            m = OTP_CODE_RE.search(str(item.HTMLBody or ""))
                        except Exception:
                            m = None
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
                loc.first.click(timeout=5000)
                return
        except Exception:
            continue
    dump_dom(page, f"{tag}_dom")
    raise RuntimeError(f"No selector matched for: {desc}")


def _spend_is_zero(page) -> bool:
    try:
        label = page.get_by_text("Spends", exact=True).first
        label.wait_for(timeout=15_000)
        txt = label.locator("xpath=ancestor::div[1]").inner_text()
    except Exception:
        return False
    m = re.search(r"[\d][\d.,]*", txt.replace("Spends", ""))
    if not m:
        return False
    try:
        return float(m.group(0).replace(",", "")) == 0
    except Exception:
        return False


def request_table_report(page, table_text, tag):
    tab_sels = [f"button:has-text('{table_text}')", f"text={table_text}",
                f"xpath=//*[normalize-space(text())='{table_text}']"]

    tab = None
    deadline = time.time() + 45
    while time.time() < deadline:
        for sel in tab_sels:
            loc = page.locator(sel)
            try:
                if loc.count() > 0 and loc.first.is_visible():
                    tab = loc.first
                    break
            except Exception:
                pass
        if tab is not None:
            break
        page.wait_for_timeout(1000)
    if tab is None:
        dump_dom(page, f"{tag}_tab_dom")
        raise RuntimeError(f"'{table_text}' tab not found (DOM saved to debug/)")
    tab.click(timeout=8000)
    page.wait_for_timeout(2500)

    try:
        page.get_by_text(re.compile(r"(Match Type|Keyword|Product|Spend)")).first.wait_for(timeout=20_000)
    except PWTimeout:
        pass

    page.wait_for_timeout(3000)
    if _spend_is_zero(page):
        raise NoData(f"{table_text} empty for this day (spend = 0)")

    click_first(
        page,
        [f"xpath=//*[normalize-space(text())='{table_text}']/following::img[contains(@alt,'ownload')][1]",
         f"xpath=//*[normalize-space(text())='{table_text}']/following::img[contains(@src,'download')][1]",
         f"xpath=//*[normalize-space(text())='{table_text}']/following::button[.//img][1]",
         "xpath=(//img[contains(@alt,'ownload')])[last()]"],
        f"{table_text} download icon", tag,
    )
    page.wait_for_timeout(1500)
    try:
        page.get_by_text("Request successful").wait_for(timeout=20_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(1000)


def download_latest_report(page, brand_id: str, dest_dir: Path, prefix: str, seen: set) -> Path:
    reports_url = f"https://brands.zepto.co.in/ads/reports?tab=download&selectedBrand={brand_id}"
    page.goto(reports_url, wait_until="domcontentloaded", timeout=45000)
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
    log(f"Starting login for {LOGIN_EMAIL}...")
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
                log("Login successful. Session saved.")
                return
        log(f"OTP attempt {otp_try}/3 failed. Re-enter OTP.")

    raise RuntimeError("Login failed after 3 OTP attempts.")


# ==============================================================================
# STEP 1: READ C_DATA -> SET OF (brand letter, category, date)
# ==============================================================================
def scan_campaign_keys():
    keys = set()
    if not CAMPAIGN_ROOT.exists():
        log(f"[warn] Campaign folder not found: {CAMPAIGN_ROOT}")
        return []

    for folder in CAMPAIGN_ROOT.iterdir():
        if not folder.is_dir():
            continue
        for f in folder.glob("*.xlsx"):
            if f.name.startswith("~$"):
                continue
            m = CAMPAIGN_NAME_RE.match(f.name)
            if not m:
                continue
            brand_letter, cat, day = m.group(1).upper(), m.group(2).upper(), m.group(3)
            if brand_letter in BRANDS and cat in CATEGORIES:
                keys.add((brand_letter, cat, date.fromisoformat(day)))
    return sorted(keys)


# ==============================================================================
# STEP 2: PLAN PRODUCT / KEYWORD TASKS
# ==============================================================================
def folder_name(brand_letter, cat, table_key):
    return f"{brand_letter}_{cat}_{table_key}"


def existing_dates(folder: Path):
    out = set()
    if folder.exists():
        for f in folder.glob("*.xlsx"):
            if not f.name.startswith("~$"):
                m = DATE_RE.search(f.name)
                if m:
                    out.add(date.fromisoformat(m.group(1)))
    return out


def delete_from(folder: Path, cutoff: date):
    if not folder.exists():
        return
    count = 0
    for f in folder.glob("*.xlsx"):
        if f.name.startswith("~$"):
            continue
        m = DATE_RE.search(f.name)
        if m and date.fromisoformat(m.group(1)) >= cutoff:
            f.unlink()
            count += 1
    if count:
        log(f"  [Clean] {folder.name}: deleted {count} file(s) on/after {cutoff.isoformat()} for refresh.")


def build_tasks(campaign_keys, start_date: date):
    tasks = []
    if not campaign_keys:
        return tasks

    newest = max(d for _, _, d in campaign_keys)
    refresh_start = max(start_date, newest - timedelta(days=REFRESH_DAYS - 1))

    folders_cleaned = set()
    for brand_letter, cat, _ in campaign_keys:
        for table_key in TABLES:
            fname = folder_name(brand_letter, cat, table_key)
            if fname not in folders_cleaned:
                delete_from(OUTPUT_ROOT / fname, refresh_start)
                folders_cleaned.add(fname)

    present_cache = {}
    for brand_letter, cat, day in campaign_keys:
        for table_key, table_text in TABLES.items():
            fname = folder_name(brand_letter, cat, table_key)
            folder = OUTPUT_ROOT / fname
            if fname not in present_cache:
                present_cache[fname] = existing_dates(folder)

            if day in present_cache[fname] and day < refresh_start:
                continue

            tasks.append({
                "brand_letter": brand_letter,
                "brand": BRANDS[brand_letter]["name"],
                "brand_id": BRANDS[brand_letter]["brand_id"],
                "cat": cat,
                "slug": CATEGORIES[cat],
                "table_key": table_key,
                "table_text": table_text,
                "date": day,
                "folder": folder,
                "folder_name": fname,
                "prefix": f"{brand_letter}_{cat}_{table_key}_{day.isoformat()}",
                "label": f"{BRANDS[brand_letter]['name']} {cat} {table_key} {day.isoformat()}",
            })

    tasks.sort(key=lambda t: (t["brand_letter"], t["cat"], t["date"], t["table_key"]))
    return tasks


# ==============================================================================
# STEP 3: RUN TASKS
# ==============================================================================
def run_pipeline():
    campaign_keys = scan_campaign_keys()
    if not campaign_keys:
        log("No campaign files found in C_Data. Nothing to do.")
        return

    newest = max(d for _, _, d in campaign_keys)
    earliest = min(d for _, _, d in campaign_keys)
    log(f"Found {len(campaign_keys)} campaign brand-day(s) in C_Data "
        f"({earliest.isoformat()} .. {newest.isoformat()}).")

    start_date = get_start_date(latest_allowed=newest, earliest_available=earliest)
    log(f"Using start date: {start_date.isoformat()}")

    campaign_keys = [k for k in campaign_keys if k[2] >= start_date]
    if not campaign_keys:
        log("No campaign days on or after the start date. Nothing to do.")
        return

    tasks = build_tasks(campaign_keys, start_date)
    if not tasks:
        log("Pre-flight complete: everything is up to date. Skipping login and downloads.")
        return

    log(f"Pre-flight complete: {len(tasks)} Product/Keyword item(s) queued.")

    if not LOGIN_PASSWORD:
        raise RuntimeError("ZEPTO_KW_P_PASSWORD is not set. Run: setx ZEPTO_KW_P_PASSWORD \"...\" "
                           "and open a new terminal.")

    SESSION_DIR.mkdir(parents=True, exist_ok=True)
    results, no_data_list, failed_list = [], [], []

    with browser_profile_lock(
        SESSION_DIR.parent / "kw_p.lock",
        profile_dir=SESSION_DIR,
        wait_timeout_seconds=6 * 60 * 60,
        on_wait=log,
    ), sync_playwright() as p:
        # Persistent profile: cookies stay here between runs.
        try:
            context = p.chromium.launch_persistent_context(
                str(SESSION_DIR), channel="chrome", headless=HEADLESS,
                accept_downloads=True, args=["--no-first-run", "--no-default-browser-check"])
        except PlaywrightError as exc:
            raise BrowserProfileError(
                f"Chrome could not open the saved profile at {SESSION_DIR}. "
                "The profile may be unavailable or damaged. Check the browser log details below. "
                f"Playwright error: {exc}"
            ) from exc
        context.set_default_timeout(45000)
        context.set_default_navigation_timeout(60000)
        page = context.pages[0] if context.pages else context.new_page()

        ensure_logged_in(page)
        seen = set()

        log("\n=================== STARTING DOWNLOADS ===================")
        current_brand = None

        for task in tasks:
            if task["brand"] != current_brand:
                current_brand = task["brand"]
                log(f"\n--- Processing brand: {current_brand.upper()} ---")

            log(f"Fetching {task['label']}")
            for attempt in range(1, MAX_ATTEMPTS + 1):
                try:
                    page.goto(build_analytics_url(task["brand_id"], task["slug"], task["date"]),
                              wait_until="domcontentloaded", timeout=45000)
                    page.wait_for_timeout(3000)

                    request_table_report(page, task["table_text"], task["prefix"])
                    saved = download_latest_report(page, task["brand_id"], task["folder"],
                                                   task["prefix"], seen)
                    log(f"  -> Saved: {saved.name}")
                    results.append(task["label"])
                    break

                except NoData:
                    log("  -> Skipping: no spend on Zepto for this day")
                    no_data_list.append({"Brand": task["brand"], "Category": task["cat"],
                                         "Date": task["date"].isoformat(),
                                         "Folder": task["folder_name"],
                                         "Reason": "No data on Zepto (spend = 0)"})
                    break

                except Exception as e:
                    log(f"  -> Attempt {attempt}/{MAX_ATTEMPTS} failed: {str(e)[:60]}")
                    if attempt == MAX_ATTEMPTS:
                        failed_list.append({"Brand": task["brand"], "Category": task["cat"],
                                            "Date": task["date"].isoformat(),
                                            "Folder": task["folder_name"],
                                            "Reason": str(e)[:50] + "..."})
                    else:
                        page.wait_for_timeout(FAIL_BACKOFF_SECS * 1000)

            page.wait_for_timeout(PACE_SECS * 1000)

        context.close()

    log("\n" + "=" * 96)
    log("                     DOWNLOAD SUMMARY")
    log("=" * 96)
    log(f"Start date : {start_date.isoformat()}")
    log(f"Downloaded : {len(results)}")
    log(f"No data    : {len(no_data_list)}")
    log(f"Failed     : {len(failed_list)}")

    problems = no_data_list + failed_list
    if problems:
        log("-" * 96)
        log(f"{'BRAND':<12} | {'CATEGORY':<8} | {'DATE':<12} | {'FOLDER':<18} | {'REASON / STATUS'}")
        log("-" * 96)
        for item in problems:
            log(f"{item['Brand']:<12} | {item['Category']:<8} | {item['Date']:<12} | "
                f"{item['Folder']:<18} | {item['Reason']}")
    log("=" * 96)


# ==============================================================================
# MAIN ENTRY POINT
# ==============================================================================
if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1].lower() == "--clear-session":
        clear_session()
        sys.exit(0)

    log(f"Login email     : {LOGIN_EMAIL}")
    log(f"Session folder  : {SESSION_DIR}")
    log(f"Campaign source : {CAMPAIGN_ROOT}")
    log(f"Output folder   : {OUTPUT_ROOT}")
    try:
        run_pipeline()
    except BrowserProfileError as error:
        log(f"[error] {error}")
        raise SystemExit(1) from None
    log("\nAll download tasks completed.")

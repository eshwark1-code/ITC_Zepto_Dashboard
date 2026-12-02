r"""
PRODUCT / KEYWORD / CAMPAIGN DOWNLOADER + MERGER (MONTH ON MONTH, START MONTH -> CURRENT MONTH)
--------------------------------------------------------------------------------
1. Scans C_Data for brand / ad-type combinations (SP, SB, SD).
2. Asks for brand (or All), ad type (SP, SB, SD, or All), data type
   (Product, Keyword, Campaign, or All), and the START year + month.
3. Downloads one report per month, from the START month up to the CURRENT month.
   Each report sets the Zepto date range to the 1st of that month through the
   month end (the current month stops at today).
4. Refresh logic (month version of REFRESH_DAYS):
     - Months inside the REFRESH_MONTHS window (counting back from today) are
       deleted and downloaded again every run.
     - Older months are skipped if their file already covers the full month.
5. Merges all months from the start month to the current month into
   Merged_PK_SP_SB.xlsx (in MOM folder), adding Month, Start Date, End Date and
   Category / City / BCG (plus PCA for Scrum on SB Campaign) from the lookup file.

Command line (all optional):
    python zepto_mom.py 2026-04 S SP PRODUCT     -> Savlon, SP, Product, Apr 2026 -> today
    python zepto_mom.py 2026-04 ALL SD CAMPAIGN  -> All brands, SD, Campaign
    python zepto_mom.py 2026-04 ALL ALL CAMPAIGN -> All brands, SP + SB + SD, Campaign
    python zepto_mom.py 2026-04 ALL ALL ALL      -> everything (Product + Keyword + Campaign)
    python zepto_mom.py 2026-04 --merge-only     -> skip downloads, only merge
    python zepto_mom.py --clear-session          -> delete saved login

Session: stored in SESSION_DIR (outside OneDrive). Expires after SESSION_MAX_AGE,
or when clear_session() is called.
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
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from browser_profile_lock import BrowserProfileError, browser_profile_lock

import pandas as pd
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
# PATHS
# ==============================================================================
CAMPAIGN_ROOT = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\C_Data")

MOM_DIR = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\MOM")
OUTPUT_ROOT = MOM_DIR / "Product and KW data"     # monthly downloads land here
LOOKUP_FILE = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\LookUp_ITC_Zepto.xlsx")
MERGED_FILE = MOM_DIR / "Merged_PK_SP_SB.xlsx"
DEBUG_DIR = OUTPUT_ROOT / "debug"

HEADLESS = True
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"

# ==============================================================================
# REFRESH (month version of REFRESH_DAYS)
# 0 = never refresh a month that already has a complete file
# 1 = refresh only the current month on every run (default)
# 2 = refresh the current month and the month before it, and so on
# ==============================================================================
REFRESH_MONTHS = 1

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
# BRANDS, CATEGORIES & REPORT TYPES
# ==============================================================================
BRANDS = {
    "S": {"name": "Savlon",     "brand_id": "744f7f04-d82b-43a3-9fed-dc3c01fa6a06"},
    "V": {"name": "Vivel",      "brand_id": "10b1eb85-82b8-4f43-a81b-d8be8cc8609a"},
    "E": {"name": "Engage",     "brand_id": "6823bdff-7e44-443e-8d1c-7d5cdf6b31cc"},
    "F": {"name": "Fiama",      "brand_id": "9c96f6e3-c3bc-4982-84e2-bc7cf84613ab"},
    "N": {"name": "Nimyle",     "brand_id": "0f753b00-966c-42e5-802a-c6054f484076"},
    "D": {"name": "Dermafique", "brand_id": "fc446683-6697-4d4d-b593-9f89661ee598"},
}
BRAND_NAMES = [b["name"] for b in BRANDS.values()]

CATEGORIES = {
    "SP": "sponsored_products",
    "SB": "sponsored_brands",
    "SD": "sponsored_display",
}
CATEGORY_LABELS = {
    "SP": "Sponsored Products",
    "SB": "Sponsored Brands",
    "SD": "Sponsored Display",
}
CAMPAIGN_AD_TYPES = ("SP", "SB", "SD")
TABLE_AD_TYPES = ("SP", "SB")

# Report types. Key = data type shown in the menu, value = heading on the Zepto page.
TABLES = {
    "Product": "Product Performance",
    "Keyword": "Keyword Performance",
    "Campaign": "Campaign Performance",
}
DATA_TYPE_LABELS = {
    "Product": "Product data",
    "Keyword": "Keyword data",
    "Campaign": "Campaign data",
}

# ==============================================================================
# DOWNLOAD SETTINGS
# ==============================================================================
REPORT_WAIT_SECS = 180
STEP_TIMEOUT = 20_000
DOWNLOAD_WAIT = 60_000
MAX_ATTEMPTS = 5          # retry each download at least five times before failing
PACE_SECS = 3
FAIL_BACKOFF_SECS = 10
IST_OFFSET = timedelta(hours=5, minutes=30)

CAMPAIGN_NAME_RE = re.compile(r"^([A-Z])_(SP|SB|SD)_Campaign_(\d{4}-\d{2}-\d{2})", re.I)
RANGE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})_to_(\d{4}-\d{2}-\d{2})")

# ==============================================================================
# MERGE SETTINGS
# ==============================================================================
SHEETS_FOLDERS = {
    "Dump SP Product":  [f"{b}_SP_Product"  for b in "SVEFND"],
    "Dump SP Keyword":  [f"{b}_SP_Keyword"  for b in "SVEFND"],
    "Dump SP Campaign": [f"{b}_SP_Campaign" for b in "SVEFND"],
    "Dump SB Product":  [f"{b}_SB_Product"  for b in "SVEFND"],
    "Dump SB Keyword":  [f"{b}_SB_Keyword"  for b in "SVEFND"],
    "Dump SB Campaign": [f"{b}_SB_Campaign" for b in "SVEFND"],
    "Dump SD Campaign": [f"{b}_SD_Campaign" for b in "SVEFND"],
}
CAMPAIGN_SHEETS = ("Dump SP Campaign", "Dump SB Campaign", "Dump SD Campaign")
SHEET_DATA_TYPE = {
    "Dump SP Product": "Product",
    "Dump SB Product": "Product",
    "Dump SP Keyword": "Keyword",
    "Dump SB Keyword": "Keyword",
    "Dump SP Campaign": "Campaign",
    "Dump SB Campaign": "Campaign",
    "Dump SD Campaign": "Campaign",
}
CAMPAIGN_ALIASES = ("Campaign_name", "CampaignName", "Campaign name", "Campaign")
BRAND_COL = "BrandName"
LOOKUP_KEY = "Campaign"
LOOKUP_FIELDS = ["Category", "City", "BCG"]
PCA_FIELD = ("PCA for Scrum", "PCA")
LOOKUP_COLUMN_ALIASES = {
    "Campaign": ("Campaign", "CAMP", "Campaign_name", "CampaignName"),
    "Category": ("Category", "cat"),
    "City": ("City",),
    "BCG": ("BCG",),
    "PCA": ("PCA",),
}
UNMAPPED = "Unmapped"


# ==============================================================================
# UTILS & LOGGING
# ==============================================================================
def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def _loose(s) -> str:
    return "".join(ch for ch in str(s).lower() if ch.isalnum())


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def _find_col(df, aliases):
    wanted = {_loose(a) for a in aliases}
    for col in df.columns:
        if _loose(col) in wanted:
            return col
    return None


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
    """Delete the saved login. The next run will ask for the OTP again."""
    if KILL_STALE_CHROME:
        kill_stale_chrome(SESSION_DIR)
        time.sleep(2)
    if SESSION_DIR.exists():
        shutil.rmtree(SESSION_DIR, ignore_errors=True)
    if SESSION_META.exists():
        SESSION_META.unlink()
    log("Saved session cleared. OTP will be needed on next run.")


def session_time_left():
    if not SESSION_META.exists():
        return 0
    try:
        ts = datetime.fromisoformat(json.loads(SESSION_META.read_text(encoding="utf-8"))["logged_in_at"])
    except Exception:
        return 0
    left = SESSION_MAX_AGE - (datetime.now() - ts)
    return max(0, int(left.total_seconds() // 60))


def ensure_logged_in(page):
    """Reuse the saved session if it is fresh and Zepto still accepts it."""
    if session_meta_is_fresh():
        today = date.today()
        page.goto(build_analytics_url(BRANDS["S"]["brand_id"], CATEGORIES["SP"], today, today),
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
# COMMAND-LINE ARGUMENTS
# ==============================================================================
FLAGS = {a.lower() for a in sys.argv[1:] if a.startswith("--")}
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]


# ==============================================================================
# START MONTH SELECTION
# ==============================================================================
def _parse_year_month(text: str):
    m = re.match(r"^(\d{4})-(\d{1,2})$", text.strip())
    if not m:
        return None
    year, month = int(m.group(1)), int(m.group(2))
    if 2000 <= year <= 2100 and 1 <= month <= 12:
        return year, month
    return None


def get_month_selection():
    """START year and month: first argument (e.g. 2026-04) or prompts."""
    if ARGS:
        parsed = _parse_year_month(ARGS[0])
        if parsed:
            log(f"Start month from command line: {parsed[0]}-{parsed[1]:02d}")
            return parsed
        log(f"[warn] Invalid month argument '{ARGS[0]}', asking instead.")

    while True:
        y = input("\nEnter START year (for example 2026): ").strip()
        m = input("Enter START month number 1-12 (for example 4 for April): ").strip()
        try:
            year, month = int(y), int(m)
        except ValueError:
            print("  Please enter numbers only.")
            continue
        if 2000 <= year <= 2100 and 1 <= month <= 12:
            return year, month
        print("  Year must be 2000-2100 and month must be 1-12. Try again.")


def first_of_month(year: int, month: int) -> date:
    return date(year, month, 1)


def month_end(d: date) -> date:
    nxt = date(d.year + (d.month == 12), (d.month % 12) + 1, 1)
    return nxt - timedelta(days=1)


def months_back(d: date, n: int) -> date:
    """First day of the month that is n months before d's month."""
    y, m = d.year, d.month - n
    while m < 1:
        m += 12
        y -= 1
    return date(y, m, 1)


def month_list(start: date, today: date):
    """First day of every month from `start` up to the current month."""
    out = []
    cur = date(start.year, start.month, 1)
    last = date(today.year, today.month, 1)
    while cur <= last:
        out.append(cur)
        cur = date(cur.year + (cur.month == 12), (cur.month % 12) + 1, 1)
    return out


# ==============================================================================
# BRAND, AD TYPE & DATA TYPE SELECTION
# ==============================================================================
def _ask_choice(title, options: dict, allow_all=True):
    print(f"\n{title}")
    keys = list(options.keys())
    for i, k in enumerate(keys, start=1):
        print(f"  {i}. {options[k]} ({k})")
    if allow_all:
        print("  0. All")

    while True:
        raw = input("Enter number: ").strip()
        if not raw.isdigit():
            print("  Please enter a number from the list.")
            continue
        n = int(raw)
        if allow_all and n == 0:
            return keys
        if 1 <= n <= len(keys):
            return [keys[n - 1]]
        print("  That number is not in the list. Try again.")


def get_data_type_selection():
    """Product, Keyword, Campaign, or All.
    Command line 4th argument: PRODUCT / KEYWORD / CAMPAIGN / ALL (BOTH = Product + Keyword)."""
    if len(ARGS) > 3:
        arg = ARGS[3].upper()
        if arg == "ALL":
            log("Data type from command line: ALL")
            return list(TABLES.keys())
        if arg == "BOTH":
            log("Data type from command line: BOTH (Product + Keyword)")
            return ["Product", "Keyword"]
        if arg.title() in TABLES:
            log(f"Data type from command line: {arg}")
            return [arg.title()]
        log(f"[warn] Invalid data type argument '{ARGS[3]}', asking instead.")

    return _ask_choice("Select data type:", DATA_TYPE_LABELS, allow_all=True)


def get_brand_and_category_selection(available_brand_cats, data_types):
    """Command line: python zepto_mom.py 2026-04 S SD CAMPAIGN
    (brand letter or ALL, SP/SB/SD or ALL, PRODUCT/KEYWORD/CAMPAIGN/ALL)."""
    allowed_cats = CAMPAIGN_AD_TYPES if data_types == ["Campaign"] else tuple(CATEGORIES.keys())
    filtered_pairs = [(b, c) for b, c in available_brand_cats if c in allowed_cats] or list(available_brand_cats)
    available_brands = sorted({b for b, _ in filtered_pairs})
    available_cats = sorted({c for _, c in filtered_pairs}, key=lambda item: list(CATEGORIES.keys()).index(item) if item in CATEGORIES else 99)

    if len(ARGS) > 2:
        b_arg = ARGS[1].upper()
        c_arg = ARGS[2].upper()
        brands_sel = available_brands if b_arg == "ALL" else [b_arg]
        cats_sel = available_cats if c_arg == "ALL" else [c_arg]
        if all(b in available_brands for b in brands_sel) and all(c in available_cats for c in cats_sel):
            log(f"Selection from command line: brands={brands_sel}, ad types={cats_sel}")
            return brands_sel, cats_sel
        log("[warn] Invalid brand or ad type argument, asking instead.")

    brand_options = {b: BRANDS[b]["name"] for b in available_brands}
    brands_sel = _ask_choice("Select brand:", brand_options, allow_all=True)

    cat_options = {c: CATEGORY_LABELS.get(c, c) for c in available_cats}
    cats_sel = _ask_choice("Select ad type:", cat_options, allow_all=True)

    return brands_sel, cats_sel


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


def _range_bounds_utc(start: date, end: date):
    """IST start-of-day of `start` to IST end-of-day of `end`, returned in UTC."""
    start_ist = datetime(start.year, start.month, start.day)
    end_ist = datetime(end.year, end.month, end.day) + timedelta(days=1) - timedelta(milliseconds=1)
    return start_ist - IST_OFFSET, end_ist - IST_OFFSET


def _iso_ms(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_analytics_url(brand_id: str, slug: str, start: date, end: date) -> str:
    """Analytics page with the date range set to start..end (inclusive)."""
    start_utc, end_utc = _range_bounds_utc(start, end)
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


def _find_tab(page, table_text, timeout_ms=60000):
    """Find a report tab by label, ignoring case and extra spaces."""
    words = table_text.split()
    pattern = re.compile(r"\s*".join(re.escape(w) for w in words), re.I)
    candidates = [
        lambda: page.get_by_role("tab", name=pattern),
        lambda: page.get_by_role("button", name=pattern),
        lambda: page.get_by_text(pattern),
    ]
    deadline = time.time() + timeout_ms / 1000
    while time.time() < deadline:
        for make in candidates:
            try:
                loc = make()
                if loc.count() > 0 and loc.first.is_visible():
                    return loc.first
            except Exception:
                continue
        page.wait_for_timeout(1000)
    return None


def request_table_report(page, table_text, tag):
    """Product / Keyword: open the tab, then click its download icon."""
    try:
        page.wait_for_load_state("networkidle", timeout=20_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(2000)

    tab = _find_tab(page, table_text, timeout_ms=45_000)
    if tab is None:
        page.reload(wait_until="domcontentloaded", timeout=60_000)
        page.wait_for_timeout(5000)
        tab = _find_tab(page, table_text, timeout_ms=45_000)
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
        raise NoData(f"{table_text} empty for this period (spend = 0)")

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


def request_campaign_report(page, tag):
    """Campaign: the 'Campaign Performance' table is on the analytics page itself."""
    heading = page.get_by_text("Campaign Performance", exact=True).first
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)

    SETTLE_SECS = 8
    start = time.time()
    deadline = start + 60
    while time.time() < deadline:
        try:
            if page.get_by_text(re.compile(r"^(Active|Paused|Completed|Ended)$")).count() > 0:
                break
            if (time.time() - start > SETTLE_SECS and
                    page.get_by_text(re.compile(r"changing the filters|find the data you were looking", re.I)).count() > 0):
                raise NoData("Campaign Performance table is empty for this period")
        except NoData:
            raise
        except Exception:
            pass
        page.wait_for_timeout(1000)

    page.wait_for_timeout(1500)
    heading.scroll_into_view_if_needed(timeout=STEP_TIMEOUT)

    click_first(
        page,
        ["xpath=//*[text()='Campaign Performance']/following::img[@alt='download icon'][1]",
         "xpath=//*[text()='Campaign Performance']/following::img[contains(@src, 'download')][1]",
         "xpath=//*[text()='Campaign Performance']/following::button[.//img][1]"],
        "Campaign Performance download icon", tag,
    )
    page.wait_for_timeout(1500)

    try:
        page.get_by_text("Request successful").wait_for(timeout=30_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(1000)


def request_report(page, task):
    """Pick the right request routine for the task's data type."""
    if task["table_key"] == "Campaign":
        request_campaign_report(page, task["prefix"])
    else:
        request_table_report(page, task["table_text"], task["prefix"])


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
# C_DATA SCAN & TASK PLANNING (one report per month, with month refresh)
# ==============================================================================
def scan_brand_categories():
    combos = set()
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
            brand_letter, cat = m.group(1).upper(), m.group(2).upper()
            if brand_letter in BRANDS and cat in CATEGORIES:
                combos.add((brand_letter, cat))
    return sorted(combos, key=lambda item: (item[0], list(CATEGORIES.keys()).index(item[1])))


def folder_name(brand_letter, cat, table_key):
    return f"{brand_letter}_{cat}_{table_key}"


def file_range(fname: str):
    """(start, end) from a name like ..._2026-04-01_to_2026-04-30_....xlsx, or (None, None)."""
    m = RANGE_RE.search(fname)
    if not m:
        return None, None
    return (datetime.strptime(m.group(1), "%Y-%m-%d").date(),
            datetime.strptime(m.group(2), "%Y-%m-%d").date())


def existing_files_for_start(folder: Path, start: date):
    """All saved files in `folder` whose range starts on `start`."""
    out = []
    if folder.exists():
        for f in folder.glob("*.xlsx"):
            if f.name.startswith("~$"):
                continue
            f_start, _ = file_range(f.name)
            if f_start == start:
                out.append(f)
    return out


def delete_month_files(folder: Path, start: date):
    """Delete saved files for this month so they can be downloaded again."""
    files = existing_files_for_start(folder, start)
    for f in files:
        f.unlink()
    if files:
        log(f"  [Refresh] {folder.name}: deleted {len(files)} old file(s) for {start:%B %Y}.")


def is_refresh_month(month_start: date, today: date) -> bool:
    """True if this month falls inside the REFRESH_MONTHS window (counting back from today)."""
    if REFRESH_MONTHS <= 0:
        return False
    cutoff = months_back(today, REFRESH_MONTHS - 1)
    return month_start >= cutoff


def build_tasks(brand_cats, data_types, months, today: date):
    """One task per brand / ad type / data type / month.

    For every month from the start month to the current month:
      - range = 1st of the month to the month end (current month: to today)
      - months in the refresh window are deleted and downloaded again
      - older months are skipped only if their file already covers the full range
    """
    tasks = []
    for brand_letter, cat in brand_cats:
        for table_key in data_types:
            if table_key != "Campaign" and cat not in TABLE_AD_TYPES:
                continue
            fname = folder_name(brand_letter, cat, table_key)
            folder = OUTPUT_ROOT / fname

            for m_start in months:
                m_end = min(month_end(m_start), today)
                refresh = is_refresh_month(m_start, today)
                already = existing_files_for_start(folder, m_start)
                complete = any(file_range(f.name)[1] == m_end for f in already)

                if complete and not refresh:
                    continue                    # finished month, already downloaded
                if already:
                    delete_month_files(folder, m_start)

                tasks.append({
                    "brand_letter": brand_letter,
                    "brand": BRANDS[brand_letter]["name"],
                    "brand_id": BRANDS[brand_letter]["brand_id"],
                    "cat": cat,
                    "slug": CATEGORIES[cat],
                    "table_key": table_key,
                    "table_text": TABLES[table_key],
                    "start": m_start,
                    "end": m_end,
                    "folder": folder,
                    "folder_name": fname,
                    "prefix": f"{brand_letter}_{cat}_{table_key}_{m_start.isoformat()}_to_{m_end.isoformat()}",
                    "label": f"{BRANDS[brand_letter]['name']} {cat} {table_key} {m_start:%B %Y}",
                })

    tasks.sort(key=lambda t: (t["brand_letter"], t["cat"], t["table_key"], t["start"]))
    return tasks


# ==============================================================================
# STEP 1: DOWNLOAD MONTHLY REPORTS (START MONTH -> CURRENT MONTH)
# ==============================================================================
def run_downloads(year: int, month: int, data_types):
    brand_cats_all = scan_brand_categories()
    if not brand_cats_all:
        log("No campaign files found in C_Data. Skipping downloads.")
        return

    log("Brand/category pairs found in C_Data: " +
        ", ".join(f"{BRANDS[b]['name']} {c}" for b, c in brand_cats_all))

    brands_sel, cats_sel = get_brand_and_category_selection(brand_cats_all, data_types)
    brand_cats = [(b, c) for b, c in brand_cats_all if b in brands_sel and c in cats_sel]
    if not brand_cats:
        log("No matching brand/ad type combination in C_Data. Skipping downloads.")
        return
    log("Selected: " + ", ".join(f"{BRANDS[b]['name']} {c}" for b, c in brand_cats))
    log("Data type: " + ", ".join(data_types))

    today = date.today()
    start = first_of_month(year, month)
    if start > today:
        log(f"{start:%B %Y} has not started yet. Nothing to download.")
        return

    months = month_list(start, today)
    log(f"Start month: {start:%B %Y}  ->  current month: {today:%B %Y}  ({len(months)} month(s))")
    log("Months: " + ", ".join(f"{m:%b %Y}" for m in months))
    log(f"Refresh window: last {REFRESH_MONTHS} month(s)"
        if REFRESH_MONTHS > 0 else "Refresh window: off (complete months are skipped)")

    tasks = build_tasks(brand_cats, data_types, months, today)
    if not tasks:
        log("Everything is already downloaded and nothing is in the refresh window. Skipping login.")
        return
    log(f"Pre-flight complete: {len(tasks)} monthly report(s) queued.")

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

            log(f"Fetching {task['label']}  ({task['start'].isoformat()} to {task['end'].isoformat()})")
            for attempt in range(1, MAX_ATTEMPTS + 1):
                try:
                    page.goto(build_analytics_url(task["brand_id"], task["slug"],
                                                  task["start"], task["end"]),
                              wait_until="domcontentloaded", timeout=45000)
                    page.wait_for_timeout(3000)

                    request_report(page, task)
                    saved = download_latest_report(page, task["brand_id"], task["folder"],
                                                   task["prefix"], seen)
                    log(f"  -> Saved: {saved.name}")
                    results.append(task["label"])
                    break

                except NoData:
                    log("  -> Skipping: no data on Zepto for this month")
                    no_data_list.append({"Brand": task["brand"], "Category": task["cat"],
                                         "Date": task["start"].isoformat(),
                                         "Folder": task["folder_name"],
                                         "Reason": "No data on Zepto (empty table)"})
                    break

                except Exception as e:
                    log(f"  -> Attempt {attempt}/{MAX_ATTEMPTS} failed: {str(e)[:60]}")
                    if attempt == MAX_ATTEMPTS:
                        failed_list.append({"Brand": task["brand"], "Category": task["cat"],
                                            "Date": task["start"].isoformat(),
                                            "Folder": task["folder_name"],
                                            "Reason": str(e)[:50] + "..."})
                    else:
                        page.wait_for_timeout(FAIL_BACKOFF_SECS * 1000)

            page.wait_for_timeout(PACE_SECS * 1000)

        context.close()

    log("\n" + "=" * 96)
    log("                     DOWNLOAD SUMMARY")
    log("=" * 96)
    log(f"Period     : {start.isoformat()} to {today.isoformat()}")
    log(f"Downloaded : {len(results)}")
    log(f"No data    : {len(no_data_list)}")
    log(f"Failed     : {len(failed_list)}")

    problems = no_data_list + failed_list
    if problems:
        log("-" * 96)
        log(f"{'BRAND':<12} | {'CATEGORY':<8} | {'MONTH START':<12} | {'FOLDER':<22} | {'REASON / STATUS'}")
        log("-" * 96)
        for item in problems:
            log(f"{item['Brand']:<12} | {item['Category']:<8} | {item['Date']:<12} | "
                f"{item['Folder']:<22} | {item['Reason']}")
    log("=" * 96)


# ==============================================================================
# STEP 2: MERGE ALL MONTHS (START MONTH -> CURRENT MONTH) -> Merged_PK_SP_SB.xlsx
# ==============================================================================
def build_lookup():
    if not LOOKUP_FILE.exists():
        log(f"  [warn] lookup not found: {LOOKUP_FILE} - Category/City/BCG -> {UNMAPPED}")
        return {}
    lu = pd.read_excel(LOOKUP_FILE)
    rename = {}
    for canonical, aliases in LOOKUP_COLUMN_ALIASES.items():
        src = _find_col(lu, aliases)
        if src is not None:
            rename[src] = canonical
    lu = lu.rename(columns=rename)
    if LOOKUP_KEY not in lu.columns:
        raise ValueError(f"Lookup missing '{LOOKUP_KEY}' column. Found: {', '.join(map(str, lu.columns))}")

    lu["_k"] = lu[LOOKUP_KEY].map(_norm)
    maps = {}
    for field in LOOKUP_FIELDS + [PCA_FIELD[0]]:
        src_col = PCA_FIELD[1] if field == PCA_FIELD[0] else field
        m = {}
        if src_col in lu.columns:
            for k, v in zip(lu["_k"], lu[src_col]):
                if k and k not in m and pd.notna(v) and str(v).strip():
                    m[k] = str(v).strip()
        maps[field] = m
    return maps


def _report_files(folder: Path):
    if not folder.exists():
        return []
    return sorted(f for f in folder.glob("*.xlsx") if not f.name.startswith("~$"))


def build_sheet(folder_names, maps, first_month: date, last_month: date, with_pca: bool = False):
    """Stack every monthly file whose start month is between first_month and last_month."""
    frames = []
    for folder_name_ in folder_names:
        for f in _report_files(OUTPUT_ROOT / folder_name_):
            start, end = file_range(f.name)
            if start is None or start < first_month or start > last_month:
                continue
            df = pd.read_excel(f)
            df = df.drop(columns=[c for c in ("Month", "Start Date", "End Date", PCA_FIELD[0]) if c in df.columns])
            df.insert(0, "Month", start.strftime("%B %Y"))
            df.insert(1, "Start Date", start)
            df.insert(2, "End Date", end)
            frames.append(df)
    if not frames:
        return pd.DataFrame()

    out = pd.concat(frames, ignore_index=True, sort=False)
    camp_col = _find_col(out, CAMPAIGN_ALIASES)
    key = out[camp_col].map(_norm) if camp_col else pd.Series([""] * len(out), index=out.index)
    add_cols = list(LOOKUP_FIELDS) + ([PCA_FIELD[0]] if with_pca else [])
    for col in add_cols:
        out[col] = key.map(maps.get(col, {})).fillna(UNMAPPED)

    front = [c for c in ["Month", "Start Date", "End Date", camp_col] + add_cols
             if c and c in out.columns]
    rest = [c for c in out.columns if c not in front]
    out = out[front + rest]
    matched = int((out["Category"] != UNMAPPED).sum()) if "Category" in out.columns else 0
    log(f"  {len(frames)} file(s) -> {len(out)} rows ({matched} mapped, {len(out) - matched} unmapped)")
    return out


def _existing_other_sheets():
    """Read the existing merged workbook so other months / brands / sheets are kept."""
    if not MERGED_FILE.exists():
        return {}
    try:
        return pd.read_excel(MERGED_FILE, sheet_name=None)
    except PermissionError:
        log("  [wait] Merged file is locked, retrying...")
        time.sleep(10)
        return pd.read_excel(MERGED_FILE, sheet_name=None)
    except (EOFError, zipfile.BadZipFile):
        backup = MERGED_FILE.with_name(
            f"{MERGED_FILE.stem}.corrupt-{datetime.now():%Y%m%d-%H%M%S}{MERGED_FILE.suffix}")
        shutil.copy2(MERGED_FILE, backup)
        log(f"  [warn] Unreadable file preserved at {backup.name}; rebuilding.")
        return {}


def merge_brands(sheet, new_df, existing, month_labels):
    """Replace managed-brand rows for the merged months only; keep other months and brands."""
    old = existing.get(sheet, pd.DataFrame())
    if not old.empty and BRAND_COL in old.columns and "Month" in old.columns:
        managed = {b.lower() for b in BRAND_NAMES}
        is_managed = old[BRAND_COL].astype(str).str.strip().str.lower().isin(managed)
        is_in_range = old["Month"].astype(str).str.strip().isin(month_labels)
        old = old[~(is_managed & is_in_range)]
    if old.empty:
        return new_df
    if new_df.empty:
        return old
    return pd.concat([old, new_df], ignore_index=True, sort=False)


def _write_workbook(final, path):
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        for sheet, df in final.items():
            df.to_excel(writer, sheet_name=sheet, index=False)
        for ws in writer.book.worksheets:
            headers = [c.value for c in ws[1]]
            for name in ("Start Date", "End Date"):
                if name in headers:
                    col = headers.index(name) + 1
                    for row in range(2, ws.max_row + 1):
                        ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"


def step_merge(year, month, data_types):
    today = date.today()
    first_month = first_of_month(year, month)
    last_month = date(today.year, today.month, 1)
    months = month_list(first_month, today)
    month_labels = {m.strftime("%B %Y") for m in months}

    log("\n" + "=" * 60)
    log(f"MERGE: {first_month:%B %Y} -> {last_month:%B %Y}  |  data: {', '.join(data_types)}")
    log(f"Source : {OUTPUT_ROOT}")
    log(f"Output : {MERGED_FILE}")
    if not OUTPUT_ROOT.exists():
        raise SystemExit(f"Source folder not found: {OUTPUT_ROOT}")

    maps = build_lookup()
    selected_sheets = [s for s in SHEETS_FOLDERS if SHEET_DATA_TYPE[s] in data_types]

    new_sheets = {}
    for sheet_name in selected_sheets:
        log(f"\nSheet: {sheet_name}")
        new_sheets[sheet_name] = build_sheet(
            SHEETS_FOLDERS[sheet_name],
            maps,
            first_month,
            last_month,
            with_pca=(sheet_name == "Dump SB Campaign"),
        )

    existing = _existing_other_sheets()
    final = {}
    for sheet in SHEETS_FOLDERS:
        if sheet in new_sheets:
            combined = merge_brands(sheet, new_sheets[sheet], existing, month_labels)
            final[sheet] = combined if not combined.empty else pd.DataFrame({"Campaign_name": []})
        elif sheet in existing:
            # Data type not selected this run: keep the existing sheet untouched.
            final[sheet] = existing[sheet]
    for sheet, df in existing.items():
        if sheet not in final:
            final[sheet] = df

    log("\nWriting merged workbook...")
    try:
        _write_workbook(final, MERGED_FILE)
        return MERGED_FILE
    except PermissionError:
        alt = MERGED_FILE.with_name(f"{MERGED_FILE.stem}_{datetime.now():%Y%m%d-%H%M%S}{MERGED_FILE.suffix}")
        log(f"  [warn] {MERGED_FILE.name} is open - saving to {alt.name} instead.")
        _write_workbook(final, alt)
        return alt


# ==============================================================================
# MAIN
# ==============================================================================
def main():
    if "--clear-session" in FLAGS:
        clear_session()
        return

    if OUTPUT_ROOT.exists() and not OUTPUT_ROOT.is_dir():
        raise SystemExit(
            f"'{OUTPUT_ROOT.name}' exists as a file, not a folder.\n"
            f"Rename or move that file, then run the script again."
        )

    year, month = get_month_selection()
    data_types = get_data_type_selection()
    MOM_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)

    log(f"Login email     : {LOGIN_EMAIL}")
    log(f"Campaign source : {CAMPAIGN_ROOT}")
    log(f"Lookup file     : {LOOKUP_FILE}")
    log(f"Output folder   : {MOM_DIR}")
    log(f"Data type       : {', '.join(data_types)}")

    if "--merge-only" not in FLAGS:
        run_downloads(year, month, data_types)
    else:
        log("--merge-only: skipping downloads.")

    step_merge(year, month, data_types)
    log("\nAll done.")


if __name__ == "__main__":
    try:
        main()
    except BrowserProfileError as error:
        log(f"[error] {error}")
        raise SystemExit(1) from None

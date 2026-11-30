"""
Downloads Zepto ad reports for ITC Dermafique - WEEKLY (Mon-Sun), last 10 completed
weeks. For each of Sponsored Products & Sponsored Brands it downloads TWO tables:
"Product Performance" and "Keyword Performance".

Folders (this script lives in the "Dermafique" folder):
    D_SP_Product   <- Sponsored Products / Product Performance
    D_SP_Keyword   <- Sponsored Products / Keyword Performance
    D_SB_Product   <- Sponsored Brands  / Product Performance
    D_SB_Keyword   <- Sponsored Brands  / Keyword Performance

Login: vaibhav.pednekar@dentsu.com (headless auto-login: email + password from
config, OTP typed in the terminal). Own Chrome profile so it never clashes with
the other Zepto accounts.

Weeks are Monday->Sunday; a week is only downloaded once it has completed
(its Sunday is before today). Each run keeps the last KEEP_WEEKS weeks per
folder - older week files are deleted and any missing recent weeks downloaded.

NOTE: the "Product/Keyword Performance" table + its download control are a part
of the Zepto UI whose exact DOM isn't known here, so those selectors are
defensive with fallbacks. Run once with DEBUG = True; on any failure it saves
the page HTML + a screenshot to Dermafique/debug/ so the selector can be pinned.
"""

import calendar
import os
import re
import time
import urllib.parse
from datetime import date, datetime, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

# ----------------------------- CONFIG ---------------------------------------
DERMAFIQUE_ROOT = Path(__file__).resolve().parent
USER_DATA_DIR = Path.home() / "zepto-dermafique-chrome-profile"

HEADLESS = True
ZEPTO_LOGIN_URL = "https://brands.zepto.co.in/login"
LOGIN_EMAIL = "prathamesh.deshmukh@dentsu.com"
# SECURITY: prefer the ZEPTO_DERMAFIQUE_PASSWORD env var over the plaintext fallback
# (this file syncs to the cloud). Rotate the password if it leaks.
LOGIN_PASSWORD = os.environ.get("ZEPTO_DERMAFIQUE_PASSWORD", "Dentsu@2026")

BRAND_ID = "fc446683-6697-4d4d-b593-9f89661ee598"   # Dermafique

# History ACCUMULATES: older weeks are kept. Every run re-downloads the most
# recent REFRESH_WEEKS completed weeks (backfill), and fills any gap up to the
# latest completed week. Only when EVERY product/keyword folder is empty does it
# prompt for how many weeks to seed.
REFRESH_WEEKS = 2
WEEK_ANCHOR_MONDAY = date(2025, 12, 29)   # a Monday (W1 of the calendar table)

# tab -> categoryType slug
TABS = {"SP": "sponsored_products", "SB": "sponsored_brands"}
# table -> (visible tab text, folder-name prefix)
TABLES = {
    "Product": ("Product Performance", None),
    "Keyword": ("Keyword Performance", None),
}
# job -> folder name inside Dermafique
FOLDERS = {
    ("SP", "Product"): "D_SP_Product",
    ("SP", "Keyword"): "D_SP_Keyword",
    ("SB", "Product"): "D_SB_Product",
    ("SB", "Keyword"): "D_SB_Keyword",
}

REPORT_WAIT_SECS = 180
STEP_TIMEOUT = 20_000
DOWNLOAD_WAIT = 60_000
MAX_ATTEMPTS = 4
DEBUG = True
DEBUG_DIR = DERMAFIQUE_ROOT / "debug"
# -----------------------------------------------------------------------------


class ReportFailed(Exception):
    pass


class NoData(Exception):
    """The Product/Keyword table is empty for this week (Zepto's 'No Data found'
    empty state) - nothing to download, so skip it without retrying."""


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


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


def click_first(page, selectors, desc, tag, timeout=20_000):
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
    dump_dom(page, f"{tag}_dom")
    snap(page, f"{tag}_no_selector")
    raise RuntimeError(f"No selector matched for: {desc} (DOM saved to debug/)")


# ------------------------------ WEEKS ----------------------------------------
def all_weeks(until: date):
    weeks, d = [], WEEK_ANCHOR_MONDAY
    while d <= until + timedelta(days=7):
        weeks.append((d, d + timedelta(days=6)))     # (Monday, Sunday)
        d += timedelta(days=7)
    return weeks


def completed_weeks(today: date):
    """All Mon-Sun weeks whose Sunday is before today, ascending (oldest first)."""
    return [w for w in all_weeks(today) if w[1] < today]


def prompt_weeks(max_n: int) -> int:
    """First-time seed: ask how many recent weeks to download."""
    while True:
        raw = input(
            f"\nNo product/keyword data found yet. How many recent weeks to "
            f"download? (1-{max_n}): "
        ).strip()
        if raw.isdigit() and 1 <= int(raw) <= max_n:
            return int(raw)
        print(f"  Please enter a number from 1 to {max_n}.")


# ------------------------------ URL ------------------------------------------
IST_OFFSET = timedelta(hours=5, minutes=30)


def _ist_day_bounds_utc(d: date):
    start_ist = datetime(d.year, d.month, d.day)
    end_ist = start_ist + timedelta(days=1) - timedelta(milliseconds=1)
    return start_ist - IST_OFFSET, end_ist - IST_OFFSET


def _iso_ms(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_analytics_url(slug, wk_from: date, wk_to: date) -> str:
    start_utc, _ = _ist_day_bounds_utc(wk_from)
    _, end_utc = _ist_day_bounds_utc(wk_to)
    sp = urllib.parse.quote(_iso_ms(start_utc), safe="")
    ep = urllib.parse.quote(_iso_ms(end_utc), safe="")
    return ("https://brands.zepto.co.in/ads/analytics"
            f"?selectedBrand={BRAND_ID}&categoryType={slug}&selectedTab={slug}"
            f"&analyticsStartDate={sp}&analyticsEndDate={ep}")


def reports_url() -> str:
    return f"https://brands.zepto.co.in/ads/reports?tab=download&selectedBrand={BRAND_ID}"


def safe_goto(page, url, tries=3, timeout=45_000):
    """Navigate with retries - Zepto's SPA sometimes times out or re-navigates
    to the same URL mid-load, which raises. Retry a few times before giving up."""
    last = None
    for i in range(tries):
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=timeout)
            return
        except Exception as e:
            last = e
            page.wait_for_timeout(2000)
    raise last


def _week_spend_zero(page) -> bool:
    """True only if the top 'Spends' metric card clearly reads zero (no activity
    this week). Any uncertainty (card missing / unparseable) returns False, so we
    still attempt the download rather than wrongly skipping a week with data."""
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


# ------------------------- TABLE SELECT + DOWNLOAD ----------------------------
def request_table_report(page, table_text, tag):
    """Select the Product/Keyword Performance tab, then click its download
    control (which queues a report on the Reports page)."""
    tab_sels = [f"button:has-text('{table_text}')", f"text={table_text}",
                f"xpath=//*[normalize-space(text())='{table_text}']"]

    # 1) Wait (patiently) for the sub-tab to appear, then click it. If it never
    #    shows, the page didn't load or this login can't see the brand.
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
        raise RuntimeError(f"'{table_text}' tab not found - page didn't load or this "
                           f"login has no access to the brand (DOM saved to debug/)")
    tab.click(timeout=8000)
    page.wait_for_timeout(2500)

    # 2) wait for the selected table to render
    try:
        page.get_by_text(re.compile(r"(Match Type|Keyword|Product|Spend)")).first.wait_for(
            timeout=20_000)
    except PWTimeout:
        pass

    # 3) Empty week? Judged by the top "Spends" metric card (this category's total
    #    spend for the selected week) - a clear zero means nothing ran, so skip.
    #    We deliberately do NOT use the per-table "No data" text: on a Product page
    #    the inactive Keyword/Category sub-panels keep their own empty-state nodes,
    #    which would wrongly flag a week that actually has data. Any doubt -> we
    #    still download (never skip on an unparseable card).
    page.wait_for_timeout(3000)
    if _week_spend_zero(page):
        raise NoData(f"{table_text} empty for this week (spend = 0)")

    # 3) click the download icon belonging to this performance section
    click_first(
        page,
        [f"xpath=//*[normalize-space(text())='{table_text}']"
         "/following::img[contains(@alt,'ownload')][1]",
         f"xpath=//*[normalize-space(text())='{table_text}']"
         "/following::img[contains(@src,'download')][1]",
         f"xpath=//*[normalize-space(text())='{table_text}']"
         "/following::button[.//img][1]",
         "xpath=(//img[contains(@alt,'ownload')])[last()]"],
        f"{table_text} download icon", tag,
    )
    page.wait_for_timeout(1500)
    # 4) confirmation toast (same pattern as the campaign-report download)
    try:
        page.get_by_text("Request successful").wait_for(timeout=20_000)
    except PWTimeout:
        pass
    page.wait_for_timeout(1000)


def download_latest_report(page, dest_dir, prefix, seen) -> Path:
    page.goto(reports_url(), wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    deadline = time.time() + REPORT_WAIT_SECS
    while time.time() < deadline:
        first = page.get_by_text(
            re.compile(r"^(Success|Pending|In Progress|Processing|Failed)$")).first
        try:
            status = first.inner_text(timeout=10_000).strip()
        except PWTimeout:
            status = ""
        if status == "Success":
            dl = None
            for sel in ["xpath=(//img[contains(@alt,'ownload')])[1]",
                        "xpath=(//img[contains(@src,'download')])[1]",
                        "xpath=(//*[text()='Success'])[1]/following::button[1]"]:
                loc = page.locator(sel)
                if loc.count() > 0:
                    dl = loc.first
                    break
            if dl is None:
                dump_dom(page, f"{prefix}_reports_dom")
                raise RuntimeError("No download control on Reports page")
            with page.expect_download(timeout=DOWNLOAD_WAIT) as info:
                dl.click()
            download = info.value
            name = download.suggested_filename
            if name in seen:
                page.wait_for_timeout(5000)
                page.reload(wait_until="domcontentloaded")
                page.wait_for_timeout(3000)
                continue
            seen.add(name)
            dest_dir.mkdir(parents=True, exist_ok=True)
            target = dest_dir / f"{prefix}_{name}"
            download.save_as(target)
            return target
        if status == "Failed":
            raise ReportFailed("Zepto report generation failed")
        log(f"  first row status: {status or 'unknown'} - waiting...")
        page.wait_for_timeout(5000)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
    raise RuntimeError("Report never reached Success within the wait window")


# --------------------------- PLAN / CLEAN ------------------------------------
DATE_IN_NAME_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def _source_files(folder: Path):
    if not folder.exists():
        return []
    return [f for f in folder.glob("*.xlsx") if not f.name.startswith("~$")]


def existing_weeks(folder: Path):
    """Set of week-Sunday date strings already present (from filenames)."""
    out = set()
    for f in _source_files(folder):
        m = re.search(r"to_(\d{4}-\d{2}-\d{2})", f.name)
        if m:
            out.add(m.group(1))
    return out


def delete_weeks(folder: Path, sundays: set, label: str):
    """Delete files for the given week-Sundays (the ones we're about to
    re-download). Everything else is kept, so history accumulates."""
    for f in _source_files(folder):
        m = re.search(r"to_(\d{4}-\d{2}-\d{2})", f.name)
        if m and m.group(1) in sundays:
            log(f"  [clean] {label}: deleting {f.name}")
            f.unlink()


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
    otp = input(f"\nEnter the OTP sent for {LOGIN_EMAIL}: ").strip()
    if not _enter_otp(page, otp):
        dump_dom(page, "login_otp_dom")
        raise RuntimeError("OTP field not found (DOM saved to debug/)")
    if not _try_click(page, ["button:has-text('Confirm')", "button:has-text('Verify')",
                             "button:has-text('Submit')", "button:has-text('Log In')",
                             "button:has-text('Continue')", "button[type='submit']"]):
        dump_dom(page, "login_confirm_dom")
        raise RuntimeError("OTP 'Confirm' button not found (DOM saved to debug/)")
    page.wait_for_timeout(4000)
    if "/login" in page.url or page.get_by_text("Login to Vendor Portal").count() > 0:
        dump_dom(page, "login_after_otp_dom")
        raise RuntimeError("Still on the login page after OTP - login failed.")
    log("Login successful - session stored in the profile for next time.")


# -------------------------------- MAIN ---------------------------------------
def main():
    today = date.today()
    comp = completed_weeks(today)                 # ascending, oldest first
    if not comp:
        log("No completed Mon-Sun week yet - nothing to download.")
        return
    n = len(comp)
    folders = {job: DERMAFIQUE_ROOT / name for job, name in FOLDERS.items()}

    # Seed mode ONLY if every product/keyword folder is empty.
    all_empty = all(not existing_weeks(f) for f in folders.values())

    plans = {}
    if all_empty:
        nweeks = prompt_weeks(n)
        seed = comp[-nweeks:]
        log(f"All folders empty - seeding the last {len(seed)} completed week(s): "
            f"{seed[0][0].isoformat()} .. {seed[-1][1].isoformat()}")
        for job, folder in folders.items():
            plans[job] = (folder, seed)
    else:
        # Accumulate: re-download the last REFRESH_WEEKS weeks (+ any gap), keep rest.
        refresh_start_idx = max(0, n - REFRESH_WEEKS)
        for job, folder in folders.items():
            present = existing_weeks(folder)
            present_idxs = [i for i, (m, s) in enumerate(comp)
                            if s.isoformat() in present]
            if present_idxs:
                start_idx = min(refresh_start_idx, max(present_idxs) + 1)
            else:
                start_idx = refresh_start_idx      # empty folder in a mixed run
            todo = comp[start_idx:]
            # delete just the weeks we're about to re-fetch; keep everything older
            delete_weeks(folder, {s.isoformat() for (m, s) in todo}, FOLDERS[job])
            plans[job] = (folder, todo)
            log(f"  {FOLDERS[job]}: refresh {len(todo)} week(s) "
                f"({todo[0][0].isoformat()} .. {todo[-1][1].isoformat()}), "
                f"keeping {len(present_idxs)} older" if todo else
                f"  {FOLDERS[job]}: up to date")

    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            str(USER_DATA_DIR), channel="chrome", headless=HEADLESS,
            accept_downloads=True, args=["--no-first-run", "--no-default-browser-check"])
        page = context.pages[0] if context.pages else context.new_page()

        page.goto(build_analytics_url("sponsored_products", comp[-1][0], comp[-1][1]),
                  wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
        if "/login" in page.url or page.get_by_text("Login to Vendor Portal").count() > 0:
            do_login(page)

        results, failures, no_data = [], [], []
        seen = set()
        for (tab, table), (folder, todo) in plans.items():
            slug = TABS[tab]
            table_text = TABLES[table][0]
            for wk_from, wk_to in todo:
                prefix = f"D_{tab}_{table}_{wk_from.isoformat()}_to_{wk_to.isoformat()}"
                label = f"{tab} {table} {wk_from.isoformat()}..{wk_to.isoformat()}"
                log(f"--- {label} ---")
                for attempt in range(1, MAX_ATTEMPTS + 1):
                    try:
                        safe_goto(page, build_analytics_url(slug, wk_from, wk_to))
                        page.wait_for_timeout(3000)
                        request_table_report(page, table_text, prefix)
                        saved = download_latest_report(page, folder, prefix, seen)
                        log(f"  saved -> {saved}")
                        results.append(saved)
                        break
                    except NoData:
                        log(f"  no data for {label} - skipping (empty week)")
                        no_data.append(label)
                        break
                    except Exception as e:
                        log(f"  attempt {attempt}/{MAX_ATTEMPTS} failed: {e}")
                        if attempt == MAX_ATTEMPTS:
                            failures.append(label)
                        else:
                            page.wait_for_timeout(5000)

        log(f"Done. {len(results)} downloaded, {len(no_data)} empty (no data), "
            f"{len(failures)} failed.")
        if no_data:
            log("No data (empty weeks): " + ", ".join(no_data))
        if failures:
            log("Failed: " + ", ".join(failures))
        context.close()


if __name__ == "__main__":
    main()

r"""
KW & PRODUCT MERGER + CAMPAIGN LINKS
--------------------------------------------------------------------------------
Step 1: Merges the Product and Keyword report files in P_K_data (including
        category subfolders) into Merged_KW_Product.xlsx with sheets
        "Dump KW" and "Dump Product". Adds Month, Date, and Category, City,
        BCG from the lookup file by campaign name.
Step 2: Builds Campaign_Links.xlsx: one clickable Zepto edit link per unique
        campaign, using the Campaign_id, BrandID and BrandName from step 1.

Clicking an Edit URL cell opens the campaign in the default browser.
--------------------------------------------------------------------------------
"""

import re
import shutil
import time
import zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode

import pandas as pd
from openpyxl.styles import Font

# ----------------------------- CONFIG ---------------------------------------
Z_TEST_3 = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3")
DATA_DIR = Z_TEST_3 / "P_K_data"
LOOKUP_FILE = Z_TEST_3 / "LookUp_ITC_Zepto.xlsx"
MERGED_FILE = DATA_DIR / "Merged_KW_Product.xlsx"
LINKS_FILE = Z_TEST_3 / "Campaign_Links.xlsx"
LINKS_SHEET = "Campaign Links"

SHEET_MATCH = {
    "Dump KW": ["keyword", "_kw"],
    "Dump Product": ["product"],
}

CAMPAIGN_ALIASES = ("Campaign_name", "CampaignName", "Campaign name", "Campaign")
LOOKUP_KEY = "Campaign"
LOOKUP_FIELDS = ["Category", "City", "BCG"]
LOOKUP_COLUMN_ALIASES = {
    "Campaign": ("Campaign", "CAMP", "Campaign_name", "CampaignName"),
    "Category": ("Category", "cat"),
    "City": ("City",),
    "BCG": ("BCG",),
}
UNMAPPED = "Unmapped"
DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")

BASE_URL = "https://brands.zepto.co.in/ads/campaign-management/edit/{cid}"
SUBTYPE = "AUCTION_UP_SELL"
SHEET_AD_TYPE = {"SP": "PLA", "SB": "PCA"}
PAGE_NUMBER = 0

# Zepto uses different editor query parameters for Sponsored Brands. The
# report family is PCA, but the editor route is the Display route with PCA as
# its campaign subtype.
AD_TYPE_LINK_DEFAULTS = {
    "PCA": {"campaignSubType": "PCA", "campaignType": "Display"},
}

# Some campaigns use a different Zepto editor route than the report family
# suggests. Keep these exceptions explicit until the source export includes
# CampaignSubType/CampaignType columns for every campaign.
CAMPAIGN_LINK_OVERRIDES = {
    "2470855": {
        "campaignSubType": "SWAP_AND_SAVE",
        "campaignType": "Display",
        "pageNumber": 0,
    },
}


def log(msg):
    print(msg, flush=True)


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def _loose(s) -> str:
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def _find_col(df, aliases):
    wanted = {_loose(a) for a in aliases}
    for col in df.columns:
        if _loose(col) in wanted:
            return col
    return None


def _ad_type(sheet_name, campaign_name):
    """Return the Zepto campaign type from the source family/name."""
    sheet_tokens = re.split(r"[^A-Z0-9]+", str(sheet_name).upper())
    for token, ad_type in SHEET_AD_TYPE.items():
        if token in sheet_tokens:
            return ad_type

    # Merged_KW_Product sheets are intentionally generic, so fall back to the
    # campaign naming convention used by the Zepto exports (…_SP_…/…_SB_…).
    name = str(campaign_name).upper()
    if re.search(r"(?:^|_)SP(?:_|$)", name):
        return "PLA"
    if re.search(r"(?:^|_)SB(?:_|$)", name):
        return "PCA"
    if re.search(r"(?:^|_)SD(?:_|$)", name):
        return "Display"
    return None


# ============================================================================
# STEP 1: MERGE P_K_data -> Merged_KW_Product.xlsx
# ============================================================================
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
        log(f"  [warn] lookup has no '{LOOKUP_KEY}' column - Category/City/BCG -> {UNMAPPED}")
        return {}
    lu["_k"] = lu[LOOKUP_KEY].map(_norm)
    maps = {}
    for field in LOOKUP_FIELDS:
        m = {}
        if field in lu.columns:
            for k, v in zip(lu["_k"], lu[field]):
                if k and k not in m and pd.notna(v) and str(v).strip():
                    m[k] = str(v).strip()
        maps[field] = m
    return maps


def _month_date(fname: str):
    m = DATE_RE.search(fname)
    if not m:
        return UNMAPPED, UNMAPPED
    d = datetime.strptime(m.group(1), "%Y-%m-%d").date()
    return d.strftime("%B"), d


def _matching_files(keywords):
    # Recursive: reports sit in category subfolders such as N_SB_Keyword
    files = []
    for f in sorted(DATA_DIR.rglob("*.xlsx")):
        if f.name.startswith("~$") or f.name == MERGED_FILE.name:
            continue
        if any(k in f.name.lower() for k in keywords):
            files.append(f)
    return files


def build_sheet(keywords, maps):
    files = _matching_files(keywords)
    if not files:
        log("  no matching files")
        return pd.DataFrame()

    frames = []
    for f in files:
        df = pd.read_excel(f)
        month, dte = _month_date(f.name)
        df = df.drop(columns=[c for c in ("Month", "Date") if c in df.columns])
        df.insert(0, "Month", month)
        df.insert(1, "Date", dte)
        frames.append(df)
    out = pd.concat(frames, ignore_index=True, sort=False)

    camp_col = _find_col(out, CAMPAIGN_ALIASES)
    key = out[camp_col].map(_norm) if camp_col else pd.Series([""] * len(out), index=out.index)
    for field in LOOKUP_FIELDS:
        out[field] = key.map(maps.get(field, {})).fillna(UNMAPPED)

    front = [c for c in ["Month", "Date", camp_col] + LOOKUP_FIELDS if c and c in out.columns]
    rest = [c for c in out.columns if c not in front]
    out = out[front + rest]

    matched = int((out["Category"] != UNMAPPED).sum())
    log(f"  {len(files)} file(s) -> {len(out)} rows ({matched} mapped, {len(out) - matched} unmapped)")
    if len(out) - matched and camp_col:
        misses = Counter(str(v) for v in out.loc[out["Category"] == UNMAPPED, camp_col].head(2000))
        for name, n in misses.most_common(5):
            log(f"      unmapped {n:>6}  {name}")
    return out


def _write_merged(sheets, path):
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        for sheet_name, df in sheets.items():
            df.to_excel(writer, sheet_name=sheet_name, index=False)
        for ws in writer.book.worksheets:
            headers = [c.value for c in ws[1]]
            if "Date" in headers:
                col = headers.index("Date") + 1
                for row in range(2, ws.max_row + 1):
                    ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"


def save_with_retry(sheets, path):
    for attempt in range(1, 7):
        try:
            _write_merged(sheets, path)
            return path
        except PermissionError:
            log(f"  [wait] {path.name} is open - close it in Excel. Retry {attempt}/6...")
            time.sleep(10)
    alt = path.with_name(f"{path.stem}_{datetime.now():%Y%m%d-%H%M%S}{path.suffix}")
    log(f"  [warn] still locked - saving to {alt.name} instead.")
    _write_merged(sheets, alt)
    return alt


def step1_merge():
    log("=" * 60)
    log("STEP 1: merging P_K_data")
    if not DATA_DIR.exists():
        raise SystemExit(f"Source folder not found: {DATA_DIR}")
    maps = build_lookup()
    sheets = {}
    for sheet_name, keywords in SHEET_MATCH.items():
        log(f"\nSheet: {sheet_name}")
        df = build_sheet(keywords, maps)
        sheets[sheet_name] = df if not df.empty else pd.DataFrame({"Campaign_name": []})
    out = save_with_retry(sheets, MERGED_FILE)
    log(f"Saved: {out}")
    return sheets


# ============================================================================
# STEP 2: CAMPAIGN LINKS (clickable)
# ============================================================================
def collect_campaigns(sheets):
    rows = []
    for sheet_name, df in sheets.items():
        if df.empty:
            continue
        c_id = _find_col(df, ("Campaign_id", "CampaignId", "Campaign id"))
        c_name = _find_col(df, CAMPAIGN_ALIASES)
        b_id = _find_col(df, ("BrandID", "Brand_id", "Brand id"))
        b_name = _find_col(df, ("BrandName", "Brand_name", "Brand name"))
        if c_id is None or b_id is None:
            log(f"  [skip] {sheet_name}: Campaign_id or BrandID column missing")
            continue
        for _, r in df.dropna(subset=[c_id]).iterrows():
            cid = str(r[c_id]).split(".")[0].strip()
            if cid.isdigit():
                campaign_name = r[c_name] if c_name else ""
                ad = _ad_type(sheet_name, campaign_name)
                if ad is None:
                    continue
                rows.append({
                    "Campaign_id": cid,
                    "Campaign_name": campaign_name,
                    "BrandName": r[b_name] if b_name else "",
                    "BrandID": str(r[b_id]).strip(),
                    "Ad Type": ad,
                })
    return rows


def step2_links(sheets):
    log("\n" + "=" * 60)
    log("STEP 2: building campaign links")
    rows = collect_campaigns(sheets)
    if not rows:
        log("No campaigns found.")
        return
    df = pd.DataFrame(rows).drop_duplicates(subset=["Campaign_id", "Ad Type"])

    def link_parts(row):
        campaign_id = str(row["Campaign_id"]).strip()
        params = {
            "campaignSubType": SUBTYPE,
            "campaignType": row["Ad Type"],
            "selectedBrand": str(row["BrandID"]).strip(),
            "pageNumber": PAGE_NUMBER,
        }
        params.update(AD_TYPE_LINK_DEFAULTS.get(row["Ad Type"], {}))
        params.update(CAMPAIGN_LINK_OVERRIDES.get(campaign_id, {}))
        return params

    df["CampaignSubType"] = [link_parts(row)["campaignSubType"] for _, row in df.iterrows()]
    df["CampaignType"] = [link_parts(row)["campaignType"] for _, row in df.iterrows()]
    df["PageNumber"] = [link_parts(row)["pageNumber"] for _, row in df.iterrows()]
    df["Edit URL"] = [
        f"{BASE_URL.format(cid=row['Campaign_id'])}?{urlencode(link_parts(row))}"
        for _, row in df.iterrows()
    ]
    df = df.sort_values(["BrandName", "Ad Type", "Campaign_id"]).reset_index(drop=True)

    with pd.ExcelWriter(LINKS_FILE, engine="openpyxl") as writer:
        df.to_excel(writer, sheet_name=LINKS_SHEET, index=False)
        ws = writer.book[LINKS_SHEET]
        url_col = list(df.columns).index("Edit URL") + 1
        blue = Font(color="0563C1", underline="single")
        for r in range(2, ws.max_row + 1):
            cell = ws.cell(row=r, column=url_col)
            cell.hyperlink = cell.value
            cell.font = blue
        ws.column_dimensions["B"].width = 60
        ws.column_dimensions[ws.cell(1, url_col).column_letter].width = 120
        ws.freeze_panes = "A2"
    log(f"Wrote {len(df)} clickable campaign link(s) to {LINKS_FILE.name}")


def main():
    sheets = step1_merge()
    step2_links(sheets)
    log("\nDone.")


if __name__ == "__main__":
    main()

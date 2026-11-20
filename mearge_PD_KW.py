r"""
PRODUCT & KEYWORD MERGER + CAMPAIGN LINK BUILDER
--------------------------------------------------------------------------------
Step 1: Stacks the daily Product and Keyword files in P_K_data into
        Merged_PK_SP_SB.xlsx (sheets: Dump SP Product, Dump SP Keyword,
        Dump SB Product, Dump SB Keyword). Adds Month, Date, and Category,
        City, BCG from LookUp_ITC_Zepto.xlsx by campaign name.
Step 2: Reads that workbook and writes Campaign_Links.xlsx, one Zepto
        campaign edit link per unique campaign.
--------------------------------------------------------------------------------
"""

import re
import shutil
import time
import zipfile
from datetime import datetime
from pathlib import Path

import pandas as pd

# ----------------------------- CONFIG ---------------------------------------
Z_TEST_3 = Path(r"C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3")
DATA_DIR = Z_TEST_3 / "P_K_data"
LOOKUP_FILE = Z_TEST_3 / "LookUp_ITC_Zepto.xlsx"
MERGED_FILE = Z_TEST_3 / "Merged_PK_SP_SB.xlsx"
LINKS_FILE = Z_TEST_3 / "Campaign_Links.xlsx"
LINKS_SHEET = "Campaign Links"

BRANDS = ["S", "V", "E", "F", "N", "D"]
BRAND_NAMES = ["Savlon", "Vivel", "Engage", "Fiama", "Nimyle", "Dermafique"]
SHEETS_FOLDERS = {
    "Dump SP Product": [f"{b}_SP_Product" for b in BRANDS],
    "Dump SP Keyword": [f"{b}_SP_Keyword" for b in BRANDS],
    "Dump SB Product": [f"{b}_SB_Product" for b in BRANDS],
    "Dump SB Keyword": [f"{b}_SB_Keyword" for b in BRANDS],
}
MANAGED_BRANDS = BRAND_NAMES

CAMPAIGN_ALIASES = ("Campaign_name", "CampaignName", "Campaign name", "Campaign")
BRAND_COL = "BrandName"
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
DEFAULT_SUBTYPE = "AUCTION_UP_SELL"
SHEET_AD_TYPE = {"SP": "PLA", "SB": "PCA"}
LINK_COLS = {
    "campaign_id": "Campaign_id",
    "campaign_name": "Campaign_name",
    "brand_id": "BrandID",
    "brand_name": "BrandName",
}


def log(msg):
    print(msg, flush=True)


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def _loose(s) -> str:
    return "".join(ch for ch in str(s).lower() if ch.isalnum())


def _find_col(df, aliases):
    wanted = {_loose(a) for a in aliases}
    for col in df.columns:
        if _loose(col) in wanted:
            return col
    return None


# ============================================================================
# STEP 1: MERGE P_K_data -> Merged_PK_SP_SB.xlsx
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
        raise ValueError(f"Lookup missing '{LOOKUP_KEY}' column. Found: {', '.join(map(str, lu.columns))}")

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


def _report_files(folder: Path):
    if not folder.exists():
        return []
    return sorted(f for f in folder.glob("*.xlsx") if not f.name.startswith("~$"))


def _month_date(fname: str):
    m = DATE_RE.search(fname)
    if not m:
        return UNMAPPED, UNMAPPED
    d = datetime.strptime(m.group(1), "%Y-%m-%d").date()
    return d.strftime("%B"), d


def build_sheet(folder_names, maps):
    frames = []
    for folder_name in folder_names:
        for f in _report_files(DATA_DIR / folder_name):
            df = pd.read_excel(f)
            month, dte = _month_date(f.name)
            df = df.drop(columns=[c for c in ("Month", "Date") if c in df.columns])
            df.insert(0, "Month", month)
            df.insert(1, "Date", dte)
            frames.append(df)
    if not frames:
        return pd.DataFrame()

    out = pd.concat(frames, ignore_index=True, sort=False)
    camp_col = _find_col(out, CAMPAIGN_ALIASES)
    key = out[camp_col].map(_norm) if camp_col else pd.Series([""] * len(out), index=out.index)
    for field in LOOKUP_FIELDS:
        out[field] = key.map(maps.get(field, {})).fillna(UNMAPPED)

    front = [c for c in ["Month", "Date", camp_col] + LOOKUP_FIELDS if c and c in out.columns]
    rest = [c for c in out.columns if c not in front]
    out = out[front + rest]
    matched = int((out["Category"] != UNMAPPED).sum())
    log(f"  {len(frames)} file(s) -> {len(out)} rows ({matched} mapped, {len(out) - matched} unmapped)")
    return out


def _existing_other_sheets():
    """Keep sheets that this script does not manage, and brands not in MANAGED_BRANDS."""
    if not MERGED_FILE.exists():
        return {}
    try:
        return pd.read_excel(MERGED_FILE, sheet_name=None)
    except PermissionError:
        log("  [wait] Merged file is locked, retrying...")
        time.sleep(10)
        return pd.read_excel(MERGED_FILE, sheet_name=None)
    except (EOFError, zipfile.BadZipFile) as exc:
        backup = MERGED_FILE.with_name(
            f"{MERGED_FILE.stem}.corrupt-{datetime.now():%Y%m%d-%H%M%S}{MERGED_FILE.suffix}")
        shutil.copy2(MERGED_FILE, backup)
        log(f"  [warn] Unreadable file preserved at {backup.name}; rebuilding.")
        return {}


def merge_brands(sheet, new_df, existing):
    old = existing.get(sheet, pd.DataFrame())
    if not old.empty and BRAND_COL in old.columns:
        managed = {b.lower() for b in MANAGED_BRANDS}
        old = old[~old[BRAND_COL].astype(str).str.strip().str.lower().isin(managed)]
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
            if "Date" in headers:
                col = headers.index("Date") + 1
                for row in range(2, ws.max_row + 1):
                    ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"


def step1_merge():
    log("=" * 60)
    log("STEP 1: merging P_K_data")
    log(f"Source : {DATA_DIR}")
    log(f"Output : {MERGED_FILE}")
    if not DATA_DIR.exists():
        raise SystemExit(f"Source folder not found: {DATA_DIR}")

    maps = build_lookup()
    new_sheets = {}
    for sheet_name, folders in SHEETS_FOLDERS.items():
        log(f"\nSheet: {sheet_name}")
        new_sheets[sheet_name] = build_sheet(folders, maps)

    existing = _existing_other_sheets()
    final = {}
    for sheet in SHEETS_FOLDERS:
        combined = merge_brands(sheet, new_sheets[sheet], existing)
        final[sheet] = combined if not combined.empty else pd.DataFrame({"Campaign_name": []})
    for sheet, df in existing.items():
        if sheet not in final:
            final[sheet] = df

    log("\nWriting merged workbook...")
    try:
        _write_workbook(final, MERGED_FILE)
    except PermissionError:
        alt = MERGED_FILE.with_name(f"{MERGED_FILE.stem}_{datetime.now():%Y%m%d-%H%M%S}{MERGED_FILE.suffix}")
        log(f"  [warn] {MERGED_FILE.name} is open - saving to {alt.name} instead.")
        _write_workbook(final, alt)
        return alt
    return MERGED_FILE


# ============================================================================
# STEP 2: BUILD CAMPAIGN LINKS
# ============================================================================
def ad_type_from_sheet(sheet: str):
    for part in sheet.upper().split():
        if part in SHEET_AD_TYPE:
            return SHEET_AD_TYPE[part]
    return None


def collect_campaigns(source: Path):
    sheets = pd.read_excel(source, sheet_name=None)
    rows = []
    for sheet, df in sheets.items():
        if not sheet.lower().startswith("dump"):
            continue
        ad_type = ad_type_from_sheet(sheet)
        if ad_type is None:
            continue
        c_id = _find_col(df, LINK_COLS["campaign_id"].split())  # exact-ish match below
        c_id = _find_col(df, (LINK_COLS["campaign_id"],))
        c_name = _find_col(df, (LINK_COLS["campaign_name"],))
        b_id = _find_col(df, (LINK_COLS["brand_id"],))
        b_name = _find_col(df, (LINK_COLS["brand_name"],))
        if c_id is None:
            log(f"  [skip] {sheet}: no Campaign_id column")
            continue
        used = 0
        for _, r in df.dropna(subset=[c_id]).iterrows():
            cid = str(r[c_id]).split(".")[0].strip()
            if not cid.isdigit():
                continue
            rows.append({
                "Campaign_id": cid,
                "Campaign_name": r[c_name] if c_name else "",
                "BrandName": r[b_name] if b_name else "",
                "BrandID": str(r[b_id]).strip() if b_id else "",
                "Ad Type": ad_type,
            })
            used += 1
        log(f"  {sheet}: {used} row(s) read")
    return rows


def build_links(rows):
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).drop_duplicates(subset=["Campaign_id", "Ad Type"]).copy()
    df["CampaignSubType"] = DEFAULT_SUBTYPE
    df["Edit URL"] = [
        f"{BASE_URL.format(cid=cid)}?campaignSubType={st}&campaignType={at}&selectedBrand={bid}"
        for cid, st, at, bid in zip(df["Campaign_id"], df["CampaignSubType"],
                                    df["Ad Type"], df["BrandID"])
    ]
    cols = ["Campaign_id", "Campaign_name", "BrandName", "BrandID",
            "Ad Type", "CampaignSubType", "Edit URL"]
    return df[cols].sort_values(["BrandName", "Ad Type", "Campaign_id"]).reset_index(drop=True)


def step2_links(source: Path):
    log("\n" + "=" * 60)
    log("STEP 2: building campaign links")
    rows = collect_campaigns(source)
    out = build_links(rows)
    if out.empty:
        log("No campaigns found.")
        return
    with pd.ExcelWriter(LINKS_FILE, engine="openpyxl") as writer:
        out.to_excel(writer, sheet_name=LINKS_SHEET, index=False)
        ws = writer.book[LINKS_SHEET]
        ws.column_dimensions["B"].width = 60
        ws.column_dimensions["G"].width = 120
        ws.freeze_panes = "A2"
    log(f"Wrote {len(out)} unique campaign(s) to {LINKS_FILE.name}")


def main():
    written = step1_merge()
    step2_links(written)
    log("\nDone.")


if __name__ == "__main__":
    main()
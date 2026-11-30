"""
STEP 2 of the Dermafique campaign pipeline.

Merges the daily "Campaign Performance" files downloaded by Step 1 into a single
workbook, "Merged_PLA_PCA_SD.xlsx", with three sheets:

    Dump PLA  <- D_SP_Campaign  (Sponsored Products)
    Dump PCA  <- D_SB_Campaign  (Sponsored Brands)
    Dump SD   <- D_SD_Campaign  (Sponsored Display)

Every sheet stacks all the daily files for its category and adds:
    * Month, Date   - taken from each file's name (e.g. ..._2026-06-21_...).
    * Category, City, BCG - looked up from LookUp_ITC_Zepto.xlsx by CampaignName.
Dump PCA additionally gets:
    * PCA for Scrum - the lookup's "PCA" column.

Anything with no match in the lookup (or a blank lookup value) is written as
"unmapped".

Re-run safe: if "Merged_PLA_PCA_SD.xlsx" already exists it is deleted first, so
we never keep a stale/duplicate copy.
"""

import re
from datetime import datetime
from pathlib import Path

import pandas as pd

# ----------------------------- CONFIG ---------------------------------------
DERMAFIQUE_ROOT = Path(__file__).resolve().parent

# sheet name -> source folder
SHEETS = {
    "Dump PLA": "D_SP_Campaign",
    "Dump PCA": "D_SB_Campaign",
    "Dump SD": "D_SD_Campaign",
}
PCA_SHEET = "Dump PCA"                       # the sheet that also gets "PCA for Scrum"

CAMPAIGN_COL = "CampaignName"
BRAND_COL = "BrandName"
BRAND = "Dermafique"        # this script owns the Dermafique rows in the shared file

LOOKUP_FILE = DERMAFIQUE_ROOT.parent / "LookUp_ITC_Zepto.xlsx"   # shared across brands
LOOKUP_KEY = "Campaign"
LOOKUP_FIELDS = {                            # output column -> lookup column
    "Category": "Category",
    "City": "City",
    "BCG": "BCG",
}
PCA_FIELD = ("PCA for Scrum", "PCA")         # output column, lookup column

# Shared across brands: lives one level ABOVE this brand folder (the brand
# folders sit side by side under this parent), so all brands feed one workbook.
OUTPUT_FILE = DERMAFIQUE_ROOT.parent / "Merged_PLA_PCA_SD.xlsx"
UNMAPPED = "unmapped"
DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def log(msg):
    print(msg, flush=True)


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip().lower()


# ------------------------------ LOOKUP ---------------------------------------
def build_lookup():
    """Return {output_col: {campaign_key: value}} for every lookup field
    (Category/City/BCG/PCA). First non-null wins per campaign."""
    if not LOOKUP_FILE.exists():
        log(f"  [warn] lookup not found: {LOOKUP_FILE.name} - everything -> unmapped")
        return {}
    lu = pd.read_excel(LOOKUP_FILE)
    lu.columns = lu.columns.map(lambda col: str(col).strip())
    if LOOKUP_KEY not in lu.columns:
        raise ValueError(
            f"Lookup workbook {LOOKUP_FILE.name} is missing the required "
            f"{LOOKUP_KEY!r} column; found: {list(lu.columns)}"
        )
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


# ------------------------------ FILES ----------------------------------------
def _report_files(folder: Path):
    if not folder.exists():
        return []
    return sorted(f for f in folder.glob("*.xlsx") if not f.name.startswith("~$"))


def _month_date(fname: str):
    m = DATE_RE.search(fname)
    if not m:
        return UNMAPPED, UNMAPPED
    d = datetime.strptime(m.group(1), "%Y-%m-%d").date()
    return d.strftime("%B"), d               # Month name, real date


def build_sheet(folder_name: str, maps: dict, with_pca: bool) -> pd.DataFrame:
    folder = DERMAFIQUE_ROOT / folder_name
    files = _report_files(folder)
    frames = []
    for f in files:
        df = pd.read_excel(f)
        month, dte = _month_date(f.name)
        df.insert(0, "Month", month)
        df.insert(1, "Date", dte)
        frames.append(df)
    if not frames:
        log(f"  {folder_name}: no files")
        return pd.DataFrame()

    out = pd.concat(frames, ignore_index=True, sort=False)
    key = out[CAMPAIGN_COL].map(_norm) if CAMPAIGN_COL in out.columns else pd.Series([""] * len(out))

    add_cols = list(LOOKUP_FIELDS.keys()) + ([PCA_FIELD[0]] if with_pca else [])
    for col in add_cols:
        out[col] = key.map(maps.get(col, {})).fillna(UNMAPPED)

    # order: CampaignName, Month, Date, Category, City, BCG, [PCA for Scrum], rest
    front = [c for c in [CAMPAIGN_COL, "Month", "Date"] + add_cols if c in out.columns]
    rest = [c for c in out.columns if c not in front]
    out = out[front + rest]

    matched = int((out["Category"] != UNMAPPED).sum()) if "Category" in out else 0
    log(f"  {folder_name}: {len(files)} files -> {len(out)} rows "
        f"({matched} mapped, {len(out) - matched} unmapped)")
    return out


def _front_order(df, with_pca):
    front = [CAMPAIGN_COL, "Month", "Date"] + list(LOOKUP_FIELDS)
    if with_pca:
        front.append(PCA_FIELD[0])
    front = [c for c in front if c in df.columns]
    rest = [c for c in df.columns if c not in front]
    return df[front + rest]


def merge_brand(sheet, new_df, existing):
    """Combine this brand's fresh rows with the existing sheet: drop the old
    rows for THIS brand (matched on BrandName), keep every other brand, then
    append the new rows - so the brand's row count can grow or shrink freely."""
    old_df = existing.get(sheet, pd.DataFrame())
    if not old_df.empty and BRAND_COL in old_df.columns:
        keep = old_df[BRAND_COL].astype(str).str.strip().str.lower() != BRAND.lower()
        dropped = int((~keep).sum())
        old_df = old_df[keep]
        if dropped:
            log(f"    ({sheet}: replaced {dropped} existing '{BRAND}' row(s))")
    if old_df.empty:
        return new_df
    if new_df.empty:
        return old_df
    return pd.concat([old_df, new_df], ignore_index=True, sort=False)


def main():
    maps = build_lookup()

    # Build this brand's fresh dump per sheet.
    new_sheets = {s: build_sheet(f, maps, with_pca=(s == PCA_SHEET))
                  for s, f in SHEETS.items()}

    # Read what's already in the shared file (other brands + any extra sheets),
    # so we only replace THIS brand's rows and leave the rest intact.
    existing = pd.read_excel(OUTPUT_FILE, sheet_name=None) if OUTPUT_FILE.exists() else {}

    final = {}
    for sheet in SHEETS:
        combined = merge_brand(sheet, new_sheets[sheet], existing)
        if combined.empty:
            combined = pd.DataFrame({CAMPAIGN_COL: []})
        else:
            combined = _front_order(combined, with_pca=(sheet == PCA_SHEET))
        final[sheet] = combined
    # Preserve any other sheets already in the file (unknown to this script).
    for sheet, df in existing.items():
        if sheet not in final:
            final[sheet] = df

    with pd.ExcelWriter(OUTPUT_FILE, engine="openpyxl") as writer:
        for sheet, df in final.items():
            df.to_excel(writer, sheet_name=sheet, index=False)
        for ws in writer.book.worksheets:       # Date -> DD-MM-YYYY on every sheet
            headers = [c.value for c in ws[1]]
            if "Date" in headers:
                col = headers.index("Date") + 1
                for row in range(2, ws.max_row + 1):
                    ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"
    log(f"Updated {OUTPUT_FILE.name} ('{BRAND}' rows refreshed, other brands kept)")


if __name__ == "__main__":
    main()

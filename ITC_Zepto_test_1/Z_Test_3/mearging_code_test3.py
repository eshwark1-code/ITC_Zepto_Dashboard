r"""
STEP 2: UNIFIED MULTI-BRAND EXCEL MERGER
--------------------------------------------------------------------------------
Script Location: this file's directory
Input Folder   : C_Data beside this file
Output File    : Merged_PLA_PCA_SD.xlsx (saved next to this script)

Merges the daily "Campaign Performance" files for 6 Brands into a single
workbook, "Merged_PLA_PCA_SD.xlsx", with three sheets:

    Dump PLA  <- S_SP, V_SP, E_SP, F_SP, N_SP, D_SP
    Dump PCA  <- S_SB, V_SB, E_SB, F_SB, N_SB, D_SB
    Dump SD   <- S_SD, V_SD, E_SD, F_SD, N_SD, D_SD

Every sheet stacks all the daily files for its category and adds:
    * Month, Date   - taken from each file's name (e.g. ..._2026-06-21_...).
    * Category, City, BCG - looked up from LookUp_ITC_Zepto.xlsx by CampaignName.
Dump PCA additionally gets:
    * PCA for Scrum - the lookup's "PCA" column.

Re-run safe: Replaces existing rows for the managed brands while preserving
any external brands that might be in the file.
--------------------------------------------------------------------------------
"""

import re
import shutil
import zipfile
from datetime import datetime
from pathlib import Path
import pandas as pd

# ----------------------------- CONFIG ---------------------------------------
ENGAGE_ROOT = Path(__file__).resolve().parent

# Folder where the daily Zepto files are saved by the downloader
INPUT_ROOT = ENGAGE_ROOT / "C_Data"

# Map of sheet name -> list of source folders for all 6 brands
SHEETS_FOLDERS = {
    "Dump PLA": ["S_SP_Campaign", "V_SP_Campaign", "E_SP_Campaign", "F_SP_Campaign", "N_SP_Campaign", "D_SP_Campaign"],
    "Dump PCA": ["S_SB_Campaign", "V_SB_Campaign", "E_SB_Campaign", "F_SB_Campaign", "N_SB_Campaign", "D_SB_Campaign"],
    "Dump SD":  ["S_SD_Campaign", "V_SD_Campaign", "E_SD_Campaign", "F_SD_Campaign", "N_SD_Campaign", "D_SD_Campaign"],
}

PCA_SHEET = "Dump PCA"                       # the sheet that also gets "PCA for Scrum"

CAMPAIGN_COL = "CampaignName"
BRAND_COL = "BrandName"
# The brands this script officially manages in the shared Excel file
MANAGED_BRANDS = ["Savlon", "Vivel", "Engage", "Fiama", "Nimyle", "Dermafique"]

# Lookup & output files
LOOKUP_FILE = ENGAGE_ROOT / "LookUp_ITC_Zepto.xlsx"
OUTPUT_FILE = ENGAGE_ROOT / "Merged_PLA_PCA_SD.xlsx"

LOOKUP_KEY = "Campaign"
LOOKUP_FIELDS = {                            # output column -> lookup column
    "Category": "Category",
    "City": "City",
    "BCG": "BCG",
}
PCA_FIELD = ("PCA for Scrum", "PCA")         # output column, lookup column
LOOKUP_COLUMN_ALIASES = {
    "Campaign": ("Campaign", "CAMP"),
    "Category": ("Category", "cat"),
    "City": ("City",),
    "BCG": ("BCG",),
    "PCA": ("PCA",),
}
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
    # Check current folder, fallback to parent if necessary
    lookup_path = LOOKUP_FILE if LOOKUP_FILE.exists() else ENGAGE_ROOT.parent / "LookUp_ITC_Zepto.xlsx"
    if not lookup_path.exists():
        log(f"  [warn] lookup not found: {lookup_path.name} - everything -> unmapped")
        return {}

    log(f"  [info] Using lookup file: {lookup_path}")
    lu = pd.read_excel(lookup_path)
    rename = {}
    for canonical, aliases in LOOKUP_COLUMN_ALIASES.items():
        alias_keys = {_norm(alias) for alias in aliases}
        source = next((col for col in lu.columns if _norm(col) in alias_keys), None)
        if source is not None:
            rename[source] = canonical
    lu = lu.rename(columns=rename)
    if LOOKUP_KEY not in lu.columns:
        raise ValueError(
            f"Lookup file is missing the required '{LOOKUP_KEY}' column. "
            f"Found columns: {', '.join(map(str, lu.columns))}"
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


def build_sheet(folder_names: list, maps: dict, with_pca: bool) -> pd.DataFrame:
    """Builds the unified dataframe for a specific sheet by concatenating all mapped folders."""
    frames = []
    total_files = 0

    for folder_name in folder_names:
        folder = INPUT_ROOT / folder_name
        files = _report_files(folder)
        total_files += len(files)

        for f in files:
            df = pd.read_excel(f)
            month, dte = _month_date(f.name)

            # --- PREVENT PANDAS DATE ERROR ---
            # Drop the columns if Zepto already included them in their raw export
            if "Month" in df.columns:
                df.drop(columns=["Month"], inplace=True)
            if "Date" in df.columns:
                df.drop(columns=["Date"], inplace=True)
            # ---------------------------------

            df.insert(0, "Month", month)
            df.insert(1, "Date", dte)
            frames.append(df)

        if not files:
            log(f"  {folder_name}: no files")

    if not frames:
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
    log(f"  Combined {len(folder_names)} folders: {total_files} files -> {len(out)} rows "
        f"({matched} mapped, {len(out) - matched} unmapped)")
    return out


def _front_order(df, with_pca):
    front = [CAMPAIGN_COL, "Month", "Date"] + list(LOOKUP_FIELDS)
    if with_pca:
        front.append(PCA_FIELD[0])
    front = [c for c in front if c in df.columns]
    rest = [c for c in df.columns if c not in front]
    return df[front + rest]


def merge_brands(sheet, new_df, existing):
    """Combine our fresh rows with the existing sheet: drop the old rows for ALL managed
    brands (matched on BrandName), keep any unknown brands, then append the new rows."""
    old_df = existing.get(sheet, pd.DataFrame())

    if not old_df.empty and BRAND_COL in old_df.columns:
        managed_lower = [b.lower() for b in MANAGED_BRANDS]
        # Keep rows where the BrandName is NOT in our managed list
        keep = ~old_df[BRAND_COL].astype(str).str.strip().str.lower().isin(managed_lower)
        dropped = int((~keep).sum())
        old_df = old_df[keep]
        if dropped:
            log(f"    ({sheet}: replaced {dropped} existing managed row(s))")

    if old_df.empty:
        return new_df
    if new_df.empty:
        return old_df

    return pd.concat([old_df, new_df], ignore_index=True, sort=False)


def load_existing_workbook():
    if not OUTPUT_FILE.exists():
        return {}

    try:
        return pd.read_excel(OUTPUT_FILE, sheet_name=None)
    except (EOFError, zipfile.BadZipFile) as exc:
        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        backup = OUTPUT_FILE.with_name(
            f"{OUTPUT_FILE.stem}.corrupt-{timestamp}{OUTPUT_FILE.suffix}"
        )
        shutil.copy2(OUTPUT_FILE, backup)
        log(f"  [warn] Existing output workbook is unreadable ({type(exc).__name__}: {exc}).")
        log(f"  [warn] Preserved the damaged workbook at: {backup}")
        log("  [warn] Rebuilding without its existing rows or additional sheets.")
        return {}


def ensure_output_available():
    """Fail early with an actionable message when Excel has the output locked."""
    if not OUTPUT_FILE.exists():
        return

    try:
        with OUTPUT_FILE.open("rb+"):
            pass
    except PermissionError as exc:
        raise SystemExit(
            "\n[error] The output workbook is locked by another process:\n"
            f"        {OUTPUT_FILE}\n"
            "Close this workbook in Excel (and finish any OneDrive sync), then rerun the script."
        ) from exc


def main():
    log(f"Input Directory : {INPUT_ROOT}")
    log(f"Output File     : {OUTPUT_FILE}")
    log("=" * 60)

    ensure_output_available()

    maps = build_lookup()

    # Build fresh dataframes for all 3 sheets
    new_sheets = {}
    for sheet_name, folders in SHEETS_FOLDERS.items():
        log(f"\nProcessing Sheet: {sheet_name}")
        new_sheets[sheet_name] = build_sheet(folders, maps, with_pca=(sheet_name == PCA_SHEET))

    # Read what's already in the shared file
    existing = load_existing_workbook()

    final = {}
    for sheet in SHEETS_FOLDERS:
        combined = merge_brands(sheet, new_sheets[sheet], existing)
        if combined.empty:
            combined = pd.DataFrame({CAMPAIGN_COL: []})
        else:
            combined = _front_order(combined, with_pca=(sheet == PCA_SHEET))
        final[sheet] = combined

    # Preserve any other sheets already in the file (unknown to this script)
    for sheet, df in existing.items():
        if sheet not in final:
            final[sheet] = df

    # Write to Excel
    log("\nWriting to Excel...")
    with pd.ExcelWriter(OUTPUT_FILE, engine="openpyxl") as writer:
        for sheet, df in final.items():
            df.to_excel(writer, sheet_name=sheet, index=False)

        for ws in writer.book.worksheets:       # Date -> DD-MM-YYYY on every sheet
            headers = [c.value for c in ws[1]]
            if "Date" in headers:
                col = headers.index("Date") + 1
                for row in range(2, ws.max_row + 1):
                    ws.cell(row=row, column=col).number_format = "DD-MM-YYYY"

    log("=" * 60)
    log(f"Successfully Updated: {OUTPUT_FILE.name}")
    log(f"(All 6 Brands Refreshed: {', '.join(MANAGED_BRANDS)})")


if __name__ == "__main__":
    main()

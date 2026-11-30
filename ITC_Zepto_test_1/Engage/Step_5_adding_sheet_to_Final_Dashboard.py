"""
Builds a readable, week-by-week "WoW Performance" workbook from the ITC Engage
weekly report files - mirroring the reference "ITC Engage Zepto WoW Performance"
layout.

Output: adds three sheets to "<Brand>_Final_Dashboard.xlsx":

  * "Product Performance" - products aggregated by Product + Category per week
    (Campaign name is used only to resolve each product's Category, then dropped),
    PLA (Sponsored Products) on the left, PCA (Sponsored Brands) on the right,
    each split into weekly blocks (yellow header + product rows + navy Total row).

  * "Keyword_Performance_PLA" / "Keyword_Performance_PCA" - one sheet per ad
    type, keyed on Keyword + Match Type, with an Intent column instead of
    Category.

Aggregation (per week x ad type x product/keyword):
    MTY Spends = SUM Spend                 Impressions = SUM Impressions
    Revenue    = SUM Revenue               Clicks      = SUM Clicks
    Same Order = SUM Same_skus             Other Order = SUM Other_skus
    Orders (SKUs Sold) = Same + Other
    RoAS = Rev/Spend   CTR% = Clicks/Impr   CVR% = Orders/Clicks
    CPC  = Spend/Clicks (PLA)   CPM = Spend/Impr*1000 (PCA)   AOV = Rev/Orders
Ratios are always recomputed from the summed totals, never averaged.
"""

import re
from collections import Counter
from datetime import datetime
from pathlib import Path

import pandas as pd
from openpyxl import load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

# ----------------------------- CONFIG ---------------------------------------
ENGAGE_ROOT = Path(__file__).resolve().parent
BRAND = ENGAGE_ROOT.name                     # "Engage", "Fiama", ... (folder name)
_P = BRAND[0].upper()                        # per-brand report-folder prefix (E/F/N/S/V)

PRODUCT_FOLDERS = {"PLA": f"{_P}_SP_Product", "PCA": f"{_P}_SB_Product"}
KEYWORD_FOLDERS = {"PLA": f"{_P}_SP_Keyword", "PCA": f"{_P}_SB_Keyword"}

# Both the Product-sheet Category and the Keyword-sheet Intent come from the
# lookup, keyed on the campaign name the report files already carry.
INTENT_FILE = ENGAGE_ROOT.parent / "LookUp_ITC_Zepto.xlsx"   # shared across brands
INTENT_SHEET, INTENT_CAMP_COL = "Sheet1", "Campaign"
INTENT_VALUE_COL = "BCG"          # Keyword Intent
CAT_VALUE_COL = "Category"        # Product Category

# Step 5 ADDS its sheets to the Step 3 dashboard instead of a new workbook.
DASHBOARD_FILE = ENGAGE_ROOT / f"{BRAND}_Final_Dashboard.xlsx"
ADDED_SHEETS = ["Product Performance",
                "Keyword_Performance_PLA", "Keyword_Performance_PCA"]
LEGACY_SHEETS = ["Keyword Performance"]   # old single-sheet name to clean up
HIDDEN_SHEETS = ["KWData_PLA", "KWData_PCA"]   # per-run hidden data for filters

UNMAPPED = "Unmapped"
WEEK_RE = re.compile(r"(\d{4}-\d{2}-\d{2})_to_(\d{4}-\d{2}-\d{2})")

# ------------------------------ STYLE ---------------------------------------
TITLE_FILL = PatternFill("solid", fgColor="FCE4D6")   # peach
HEAD_FILL = PatternFill("solid", fgColor="FFFF00")    # yellow
TOTAL_FILL = PatternFill("solid", fgColor="1F3864")   # dark navy
WHITE = Font(color="FFFFFF", bold=True, size=11)
BOLD = Font(bold=True, size=11)
HEAD_FONT = Font(bold=True, size=11)
THIN = Side(style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)
LEFT_NW = Alignment(horizontal="left", vertical="center", wrap_text=False)
SEP_FILL = PatternFill("solid", fgColor="BFBFBF")   # divider band between panels
VCENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)


def log(msg):
    print(msg, flush=True)


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s)).strip()


# ------------------------- DATE / LOOKUPS -----------------------------------
def _ordinal(n: int) -> str:
    if 10 <= n % 100 <= 20:
        suf = "th"
    else:
        suf = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def pretty_week(start: datetime, end: datetime) -> str:
    """(11 May, 17 May) -> '11th to 17th May'26'; spans months if needed."""
    yy = end.strftime("%y")
    if start.month == end.month and start.year == end.year:
        return f"{_ordinal(start.day)} to {_ordinal(end.day)} {end.strftime('%B')}'{yy}"
    return (f"{_ordinal(start.day)} {start.strftime('%B')}'{start.strftime('%y')} "
            f"to {_ordinal(end.day)} {end.strftime('%B')}'{yy}")


def parse_week(fname: str):
    m = WEEK_RE.search(fname)
    if not m:
        return None
    return (datetime.strptime(m.group(1), "%Y-%m-%d"),
            datetime.strptime(m.group(2), "%Y-%m-%d"))


def _report_files(folder: Path):
    if not folder.exists():
        return []
    return sorted(f for f in folder.glob("*.xlsx") if not f.name.startswith("~$"))


def load_lookup(value_col):
    """Campaign name -> value_col, from LookUp_ITC_Zepto.xlsx (Category / BCG)."""
    if not INTENT_FILE.exists():
        log(f"  [warn] lookup missing: {INTENT_FILE.name} - values = Unmapped")
        return {}
    df = pd.read_excel(INTENT_FILE, sheet_name=INTENT_SHEET)
    if value_col not in df.columns:
        log(f"  [warn] column '{value_col}' not in {INTENT_FILE.name}")
        return {}
    return {_norm(c): str(v).strip()
            for c, v in zip(df[INTENT_CAMP_COL], df[value_col])
            if pd.notna(c) and pd.notna(v) and str(v).strip()}


# ------------------------------ LOAD ----------------------------------------
def _stack(folders: dict) -> pd.DataFrame:
    frames = []
    for ad_type, name in folders.items():
        for f in _report_files(ENGAGE_ROOT / name):
            wk = parse_week(f.name)
            if not wk:
                continue
            df = pd.read_excel(f)
            df["AdType"] = ad_type
            df["WkStart"], df["WkEnd"] = wk
            frames.append(df)
    return pd.concat(frames, ignore_index=True, sort=False) if frames else pd.DataFrame()


def _metrics(g) -> dict:
    spend = g["Spend"].sum(); rev = g["Revenue"].sum()
    impr = g["Impressions"].sum(); clk = g["Clicks"].sum()
    same = g["Same_skus"].sum(); other = g["Other_skus"].sum()
    orders = same + other
    return {
        "MTY Spends": spend, "RoAS": rev / spend if spend else 0, "Revenue": rev,
        "CTR%": clk / impr if impr else 0, "CVR%": orders / clk if clk else 0,
        "CPC": spend / clk if clk else 0, "CPM": spend / impr * 1000 if impr else 0,
        "Impressions": impr, "Clicks": clk, "Same Order": same,
        "Other Order": other, "Orders (SKUs Sold)": orders,
        "AOV": rev / orders if orders else 0,
    }


# --------------------------- SHEET WRITER -----------------------------------
NUMFMT = {
    "MTY Spends": "#,##0", "RoAS": "0.0", "Revenue": "#,##0", "CTR%": "0.0%",
    "CVR%": "0%", "CPC": "#,##0", "CPM": "#,##0", "Impressions": "#,##0",
    "Clicks": "#,##0", "Same Order": "#,##0", "Other Order": "#,##0",
    "Orders (SKUs Sold)": "#,##0", "AOV": "#,##0",
}
SUMCOLS = ["MTY Spends", "Revenue", "Impressions", "Clicks",
           "Same Order", "Other Order", "Orders (SKUs Sold)"]


def _write_section(ws, c0, title, id_cols, metric_cols, weeks, block_getter):
    """Write one section (PLA or PCA) starting at 1-based column c0."""
    cols = id_cols + metric_cols
    ncol = len(cols)
    # title row
    ws.merge_cells(start_row=1, start_column=c0, end_row=1, end_column=c0 + ncol - 1)
    t = ws.cell(1, c0, title); t.font = BOLD; t.alignment = CENTER; t.fill = TITLE_FILL
    for k in range(ncol):
        ws.cell(1, c0 + k).fill = TITLE_FILL

    r = 2
    for wk in weeks:
        label, rows, totals = block_getter(wk)
        if rows is None:
            continue
        # header
        for k, name in enumerate(cols):
            cell = ws.cell(r, c0 + k, name)
            cell.font = HEAD_FONT; cell.fill = HEAD_FILL
            cell.alignment = CENTER; cell.border = BORDER
        r += 1
        first = r
        for row in rows:
            for k, name in enumerate(cols):
                cell = ws.cell(r, c0 + k, row.get(name))
                cell.border = BORDER
                if name in NUMFMT:
                    cell.number_format = NUMFMT[name]
                    cell.alignment = VCENTER
                elif name in ("Product Name", "Keyword"):
                    cell.alignment = LEFT
                else:
                    cell.alignment = VCENTER
            r += 1
        last = r - 1
        # merge the Date Range column across the block's product rows
        if last >= first:
            ws.merge_cells(start_row=first, start_column=c0, end_row=last, end_column=c0)
            dr = ws.cell(first, c0, label); dr.alignment = VCENTER; dr.font = BOLD
        # total row
        ws.merge_cells(start_row=r, start_column=c0, end_row=r, end_column=c0 + len(id_cols) - 1)
        tot = ws.cell(r, c0, "Total"); tot.font = WHITE; tot.alignment = CENTER
        for k in range(len(id_cols)):
            ws.cell(r, c0 + k).fill = TOTAL_FILL; ws.cell(r, c0 + k).border = BORDER
        for k, name in enumerate(metric_cols):
            cell = ws.cell(r, c0 + len(id_cols) + k, totals.get(name))
            cell.fill = TOTAL_FILL; cell.font = WHITE; cell.border = BORDER
            cell.alignment = VCENTER
            if name in NUMFMT:
                cell.number_format = NUMFMT[name]
        r += 2  # blank spacer row


def _col_widths(ws, c0, id_cols, metric_cols, wide_name):
    wide = wide_name if isinstance(wide_name, (set, list, tuple)) else {wide_name}
    widths = {}
    for k, name in enumerate(id_cols):
        widths[c0 + k] = 22 if name == "Date Range" else (48 if name in wide else 16)
    for k, name in enumerate(metric_cols):
        widths[c0 + len(id_cols) + k] = 12
    for col, w in widths.items():
        ws.column_dimensions[get_column_letter(col)].width = w


# --------------------------- PRODUCT SHEET ----------------------------------
def build_product_sheet(wb, data, cat_map):
    ws = wb.create_sheet("Product Performance")
    weeks = sorted({(r.WkStart, r.WkEnd) for r in data.itertuples()},
                   key=lambda x: x[1], reverse=True)

    def block(wk, ad_type):
        start, end = wk
        sub = data[(data["AdType"] == ad_type) & (data["WkStart"] == start)]
        if sub.empty:
            return pretty_week(start, end), None, None
        sub = sub.copy()
        # Campaign name is only needed to resolve the Category; after that we
        # aggregate by Product + Category (campaigns collapse into their product).
        sub["_cat"] = sub["Campaign_name"].map(
            lambda c: cat_map.get(_norm(c), UNMAPPED))
        sub["_pnorm"] = sub["ProductName"].map(_norm)
        rows = []
        for (_pn, cat), g in sub.groupby(["_pnorm", "_cat"]):
            m = _metrics(g)
            rows.append({"Product Name": g["ProductName"].iloc[0],
                         "Category": cat, **m})
        rows.sort(key=lambda x: x["MTY Spends"], reverse=True)
        return pretty_week(start, end), rows, _metrics(sub)

    id_cols = ["Date Range", "Product Name", "Category"]
    pla_metrics = ["MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%", "CPC",
                   "Impressions", "Clicks", "Same Order", "Other Order",
                   "Orders (SKUs Sold)", "AOV"]
    pca_metrics = ["MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%", "CPM",
                   "Impressions", "Clicks", "Same Order", "Other Order",
                   "Orders (SKUs Sold)"]
    _write_section(ws, 1, f"{BRAND} PLA", id_cols, pla_metrics, weeks,
                   lambda wk: block(wk, "PLA"))
    pca_c0 = 1 + len(id_cols) + len(pla_metrics) + 2  # gap of 2 cols
    _write_section(ws, pca_c0, f"{BRAND} PCA", id_cols, pca_metrics, weeks,
                   lambda wk: block(wk, "PCA"))
    _col_widths(ws, 1, id_cols, pla_metrics, {"Product Name"})
    _col_widths(ws, pca_c0, id_cols, pca_metrics, {"Product Name"})
    ws.sheet_view.showGridLines = False
    log(f"  Product Performance: {len(weeks)} weeks")


# --------------------------- KEYWORD SHEET ----------------------------------
KW_ID_COLS = ["Week", "Campaign name", "Keyword", "Match Type", "Intent"]
ADDITIVE = {"MTY Spends", "Revenue", "Impressions", "Clicks",
            "Same Order", "Other Order", "Orders (SKUs Sold)"}


def _kw_metrics(ad_type):
    if ad_type == "PLA":
        return ["MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%", "CPC",
                "Impressions", "Clicks", "Same Order", "Other Order",
                "Orders (SKUs Sold)", "AOV"]
    return ["MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%", "CPM",
            "Impressions", "Clicks", "Same Order", "Other Order",
            "Orders (SKUs Sold)"]


def _agg_keyword_rows(data, ad_type, intent_map):
    """All keyword rows for one ad type, grouped Week -> Campaign x Keyword x
    Match Type, already sorted by Week (newest first) then MTY Spends desc.
    Returns (week_labels_newest_first, rows)."""
    sub = data[data["AdType"] == ad_type]
    weeks = sorted({(r.WkStart, r.WkEnd) for r in sub.itertuples()},
                   key=lambda x: x[1], reverse=True)
    rows = []
    for start, end in weeks:
        wk = sub[sub["WkStart"] == start]
        label = pretty_week(start, end)
        block = []
        grp = wk.groupby([wk["Campaign_name"], wk["KeywordName"].map(_norm),
                          wk["KeywordMatchType"].astype(str)])
        for (camp, _kn, mt), g in grp:
            m = _metrics(g)
            block.append({"Week": label, "Campaign name": camp,
                          "Keyword": g["KeywordName"].iloc[0], "Match Type": mt,
                          "Intent": intent_map.get(_norm(camp), UNMAPPED), **m})
        block.sort(key=lambda x: x["MTY Spends"], reverse=True)
        rows.extend(block)
    return [pretty_week(a, b) for a, b in weeks], rows


def _write_compare_panel(ws, c0, disp_cols, metrics, hidden_title,
                         match_col_letter, last, maxrows, brand_ad):
    """One filtered panel: dropdown(row1) + headers(row3) + INDEX/SMALL rows +
    a Total row. The panel's rows follow whichever week the dropdown holds."""
    hq = f"'{hidden_title}'"
    n_id = len(disp_cols) - len(metrics)

    # row 1: dropdown label + the (already-populated) dropdown cell
    lab = ws.cell(1, c0, "Compare Week:"); lab.font = BOLD; lab.alignment = LEFT
    dd = ws.cell(1, c0 + 1)                       # value/DV set by the caller
    dd.font = Font(bold=True, color="C00000")
    dd.fill = PatternFill("solid", fgColor="FFF2CC"); dd.border = BORDER
    tt = ws.cell(2, c0, brand_ad); tt.font = BOLD; tt.fill = TITLE_FILL
    for k in range(len(disp_cols)):
        ws.cell(2, c0 + k).fill = TITLE_FILL

    # row 3: header
    for k, name in enumerate(disp_cols):
        c = ws.cell(3, c0 + k, name)
        c.font = HEAD_FONT; c.fill = HEAD_FILL; c.alignment = CENTER; c.border = BORDER

    # rows 4..: pull the k-th row whose Week matches this panel's dropdown
    first = 4
    for idx in range(1, maxrows + 1):
        rr = first + idx - 1
        small = (f"SMALL({hq}!${match_col_letter}$2:${match_col_letter}${last},"
                 f"{idx})")
        for k, name in enumerate(disp_cols):
            src = get_column_letter(k + 1)       # matching data col on hidden sheet
            c = ws.cell(rr, c0 + k, value=(
                f'=IFERROR(INDEX({hq}!${src}$2:${src}${last},{small}),"")'))
            c.border = BORDER
            if name in NUMFMT:
                c.number_format = NUMFMT[name]; c.alignment = VCENTER
            elif name in ("Keyword", "Campaign name", "Week"):
                c.alignment = LEFT_NW
            else:
                c.alignment = VCENTER

    # Total row (sums for additive cols, ratios recomputed from those sums)
    tr = first + maxrows
    mcol = {name: get_column_letter(c0 + n_id + i) for i, name in enumerate(metrics)}
    ws.merge_cells(start_row=tr, start_column=c0, end_row=tr, end_column=c0 + n_id - 1)
    t = ws.cell(tr, c0, "Total"); t.font = WHITE; t.alignment = CENTER
    for k in range(n_id):
        ws.cell(tr, c0 + k).fill = TOTAL_FILL; ws.cell(tr, c0 + k).border = BORDER
    sp, rev = mcol.get("MTY Spends"), mcol.get("Revenue")
    imp, clk = mcol.get("Impressions"), mcol.get("Clicks")
    ordc = mcol.get("Orders (SKUs Sold)")
    for name in metrics:
        col = mcol[name]
        if name in ADDITIVE:
            f = f"=SUM({col}{first}:{col}{tr - 1})"
        elif name == "RoAS":
            f = f"=IFERROR({rev}{tr}/{sp}{tr},0)"
        elif name == "CTR%":
            f = f"=IFERROR({clk}{tr}/{imp}{tr},0)"
        elif name == "CVR%":
            f = f"=IFERROR({ordc}{tr}/{clk}{tr},0)"
        elif name == "CPC":
            f = f"=IFERROR({sp}{tr}/{clk}{tr},0)"
        elif name == "CPM":
            f = f"=IFERROR({sp}{tr}/{imp}{tr}*1000,0)"
        elif name == "AOV":
            f = f"=IFERROR({rev}{tr}/{ordc}{tr},0)"
        else:
            f = None
        c = ws.cell(tr, c0 + n_id + metrics.index(name), f)
        c.fill = TOTAL_FILL; c.font = WHITE; c.border = BORDER; c.alignment = VCENTER
        if name in NUMFMT:
            c.number_format = NUMFMT[name]

    # widths
    labels = {"Week": 20, "Campaign name": 40, "Keyword": 34,
              "Match Type": 14, "Intent": 14}
    for k, name in enumerate(disp_cols):
        w = labels.get(name, 12)
        ws.column_dimensions[get_column_letter(c0 + k)].width = w


def build_keyword_sheet(wb, data, intent_map, ad_type, sheet_name):
    """Keyword sheet with TWO independent week filters side by side (left panel
    cols A.., right panel from col T) so any two weeks can be compared WoW."""
    week_labels, rows = _agg_keyword_rows(data, ad_type, intent_map)
    metrics = _kw_metrics(ad_type)
    disp_cols = KW_ID_COLS + metrics

    ws = wb.create_sheet(sheet_name)
    ws.sheet_view.showGridLines = False
    if not rows:
        ws["A1"] = f"No {ad_type} keyword data."
        log(f"  {sheet_name}: no data")
        return

    # hidden data sheet: all rows + two match-index columns + a week list
    hid = wb.create_sheet(f"KWData_{ad_type}")
    for j, name in enumerate(disp_cols, 1):
        hid.cell(1, j, name)
    for i, row in enumerate(rows, 2):
        for j, name in enumerate(disp_cols, 1):
            hid.cell(i, j, row.get(name))
    last = len(rows) + 1
    MATCH_L, MATCH_R, WK_LIST = 24, 25, 27       # hidden cols X, Y, AA
    for i, wl in enumerate(week_labels, 2):
        hid.cell(i, WK_LIST, wl)
    wk_last = len(week_labels) + 1

    left_c0, right_c0 = 1, 20                     # panels start at A and T
    LEFT_DD, RIGHT_DD = "B1", "U1"                # dropdown cells (col c0+1)
    hname = f"'{hid.title}'"
    wk_col = get_column_letter(WK_LIST)
    dv = DataValidation(
        type="list", allow_blank=False,
        formula1=f"={hname}!${wk_col}$2:${wk_col}${wk_last}")
    ws.add_data_validation(dv)
    dv.add(ws[LEFT_DD]); dv.add(ws[RIGHT_DD])
    # independent defaults (user can change either freely)
    ws[LEFT_DD] = week_labels[0]
    ws[RIGHT_DD] = week_labels[1] if len(week_labels) > 1 else week_labels[0]

    # match-index columns on the hidden sheet (row# when Week == that dropdown)
    svis = f"'{sheet_name}'"
    lX, rX = get_column_letter(MATCH_L), get_column_letter(MATCH_R)
    for k in range(2, last + 1):
        hid.cell(k, MATCH_L, f'=IF($A{k}={svis}!${LEFT_DD},ROW()-1,"")')
        hid.cell(k, MATCH_R, f'=IF($A{k}={svis}!${RIGHT_DD},ROW()-1,"")')
    hid.sheet_state = "hidden"

    maxrows = max(Counter(r["Week"] for r in rows).values(), default=1)
    _write_compare_panel(ws, left_c0, disp_cols, metrics, hid.title,
                         lX, last, maxrows, f"{BRAND} {ad_type}")
    _write_compare_panel(ws, right_c0, disp_cols, metrics, hid.title,
                         rX, last, maxrows, f"{BRAND} {ad_type}")

    # shaded divider band in the gap columns between the two panels so it is
    # visually obvious they are two separate, independently-filtered tables
    total_row = 4 + maxrows
    for cc in range(len(disp_cols) + 1, right_c0):     # gap cols up to just before T
        for r in range(1, total_row + 1):
            ws.cell(r, cc).fill = SEP_FILL
        ws.column_dimensions[get_column_letter(cc)].width = 2.5

    ws.freeze_panes = "A4"
    log(f"  {sheet_name}: {len(week_labels)} weeks, up to {maxrows} rows/panel")


def main():
    # 1) The dashboard must already exist - this step only ADDS sheets to it.
    if not DASHBOARD_FILE.exists():
        raise SystemExit(
            f"'{DASHBOARD_FILE.name}' does not exist yet.\n"
            f"Please generate it first by running Step 3 "
            f"(Step_3_build_engage_mty_performance.py), then re-run this step.")

    cat_map = load_lookup(CAT_VALUE_COL)
    intent_map = load_lookup(INTENT_VALUE_COL)

    wb = load_workbook(DASHBOARD_FILE)
    # 2) If the Product/Keyword sheets are already there, delete them first, then
    #    insert the fresh ones (so re-runs never duplicate them). Also drop the
    #    legacy single "Keyword Performance" sheet left by older versions.
    for sn in ADDED_SHEETS + LEGACY_SHEETS + HIDDEN_SHEETS:
        if sn in wb.sheetnames:
            log(f"  removing existing '{sn}' sheet before re-inserting")
            del wb[sn]

    log("Building Product Performance...")
    prod = _stack(PRODUCT_FOLDERS)
    if not prod.empty:
        build_product_sheet(wb, prod, cat_map)

    log("Building Keyword Performance (PLA + PCA)...")
    kw = _stack(KEYWORD_FOLDERS)
    if not kw.empty:
        build_keyword_sheet(wb, kw, intent_map, "PLA", "Keyword_Performance_PLA")
        build_keyword_sheet(wb, kw, intent_map, "PCA", "Keyword_Performance_PCA")

    wb.save(DASHBOARD_FILE)
    log(f"Added {', '.join(ADDED_SHEETS)} to {DASHBOARD_FILE.name}")


if __name__ == "__main__":
    main()

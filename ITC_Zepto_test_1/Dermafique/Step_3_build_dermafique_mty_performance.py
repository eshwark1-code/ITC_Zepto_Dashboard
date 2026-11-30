"""
Build an MTY (Month-Till-Yesterday / MTD) Performance sheet for brand Dermafique
from the "Dump SD", "Dump PLA" and "Dump PCA" sheets of the rough scrum workbook.

Output layout mirrors the brand's existing weekly performance report:
  - Dermafique PLA block   (cols A..Q)  : CPC based
  - Dermafique PCA block   (cols S..AH) : CPM based
  - Dermafique Display (SD) block (cols AK..AX) : CPM based
One block per month found in the dumps (newest month on top), each with a Total row.

Usage:
    python3 build_dermafique_mty_performance.py
Edit the CONFIG section below (file names, brand, budgets) as needed.
"""

import calendar
import datetime as dt
from collections import defaultdict
from pathlib import Path

import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

# ----------------------------- CONFIG ---------------------------------------
BASE_DIR = Path(__file__).resolve().parent          # runs from any working dir
SOURCE_FILE = BASE_DIR.parent / "Merged_PLA_PCA_SD.xlsx"   # shared file, one level up
OUTPUT_FILE = BASE_DIR / "Dermafique_Final_Dashboard.xlsx"
# Campaign -> Match Type comes from the lookup workbook (the dumps don't carry it)
MATCH_TYPE_FILE = BASE_DIR.parent / "LookUp_ITC_Zepto.xlsx"   # shared across brands
BRAND = "Dermafique"

# Category code -> display name (from the Look up / pivot legend)
CAT_MAP = {}   # category codes shown as-is; add per-brand names if wanted
# Display order of categories inside each month block
CAT_ORDER = []   # alphabetical by default; set a per-brand order if wanted

# Monthly budgets per (channel, month, category). Dumps carry no monthly budget,
# so fill these in; anything missing defaults to 0.
BUDGETS = {
    # ("PLA", "July", "Premium Perfume"): 90000,
    # ("PLA", "July", "Maracuja"): 207000,
    # ("PCA", "July", "Maracuja"): 200000,
}

MONTH_NUM = {m: i for i, m in enumerate(calendar.month_name) if m}

# Year the dump data belongs to (used to build real dates for weekly buckets)
YEAR = 2026

# Normalize inconsistent BCG (Intent) values in the dumps: variant -> canonical.
# Values are stripped of extra spaces first; add more pairs as needed.
BCG_NORM = {
    "G - C": "G-C",
}

# Normalize inconsistent city values: variant -> canonical.
CITY_NORM = {
    "BLR-HYD-CHE": "BLR-CHE-HYD",
    # "Delhi": "DNCR",   # uncomment if Delhi and DNCR are the same market
}

# ----------------------------------------------------------------------------

METRICS = ["Spend", "Impressions", "Clicks", "Orders", "Revenue",
           "Same_skus", "Other_skus"]


def norm(s):
    return str(s).strip() if s is not None else ""


def ordinal(n):
    n = int(n)
    if 10 <= n % 100 <= 20:
        suf = "th"
    else:
        suf = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def read_dump(wb, sheet_name):
    """Aggregate one dump sheet -> {month: {category: {metric: sum}}} + day span."""
    ws = wb[sheet_name]
    rows = ws.iter_rows(values_only=True)
    hdr = [norm(h) for h in next(rows)]
    hl = [h.lower() for h in hdr]

    def col(*names):
        for n in names:
            if n.lower() in hl:
                return hl.index(n.lower())
        return None

    i = {
        "brand": col("BrandName"),
        "cat": col("Cat", "CAT", "Category"),
        "month": col("Month"),
        "day": col("Date", "date scrum", "Scrum DATE"),
        "Spend": col("Spend"),
        "Impressions": col("Impressions"),
        "Clicks": col("Clicks"),
        "Orders": col("Orders"),
        "Revenue": col("Revenue"),
        "Same_skus": col("Same_skus"),
        "Other_skus": col("Other_skus"),
    }

    agg = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    days = defaultdict(set)
    for r in rows:
        # Merged dump may hold several brands - keep only Dermafique.
        if i["brand"] is None or norm(r[i["brand"]]).lower() != BRAND.lower():
            continue
        month = norm(r[i["month"]])
        cat_code = norm(r[i["cat"]])
        cat = CAT_MAP.get(cat_code, cat_code)
        for m in METRICS:
            ci = i[m]
            v = r[ci] if ci is not None else None
            if isinstance(v, (int, float)):
                agg[month][cat][m] += v
        dv = r[i["day"]] if i["day"] is not None else None
        day = (dv.day if hasattr(dv, "day")
               else int(dv) if isinstance(dv, (int, float)) else None)
        if day is not None:
            days[month].add(day)
    return agg, days


def read_dump_records(wb, sheet_name):
    """Row-level records: one dict per dump row (date, campaign, cat, city,
    intent, metrics). Used by the BCG and Campaign Performance sheets."""
    ws = wb[sheet_name]
    rows = ws.iter_rows(values_only=True)
    hdr = [norm(h) for h in next(rows)]
    hl = [h.lower() for h in hdr]

    def col(*names):
        for n in names:
            if n.lower() in hl:
                return hl.index(n.lower())
        return None

    i = {m: col(m) for m in METRICS}
    i_brand, i_bcg = col("BrandName"), col("BCG")
    i_month, i_day = col("Month"), col("Date", "date scrum", "Scrum DATE")
    i_camp, i_cat, i_city = col("CampaignName"), col("Cat", "CAT", "Category"), col("city", "City")

    out = []
    for r in rows:
        # Merged dump may hold several brands - keep only Dermafique.
        if i_brand is None or norm(r[i_brand]).lower() != BRAND.lower():
            continue
        month_n = MONTH_NUM.get(norm(r[i_month]))
        dv = r[i_day] if i_day is not None else None
        if hasattr(dv, "year") and hasattr(dv, "day"):
            date = dt.date(dv.year, dv.month, dv.day)      # real Date column
        else:
            try:
                date = dt.date(YEAR, month_n, int(dv))     # fallback: day integer
            except (TypeError, ValueError):
                continue
        vals = {}
        for m in METRICS:
            v = r[i[m]] if i[m] is not None else None
            vals[m] = v if isinstance(v, (int, float)) else 0
        intent = norm(r[i_bcg])
        intent = BCG_NORM.get(intent, intent)
        city = norm(r[i_city]) if i_city is not None else ""
        city = CITY_NORM.get(city, city)
        out.append({"date": date, "campaign": norm(r[i_camp]),
                    "cat": norm(r[i_cat]), "city": city,
                    "intent": intent, "vals": vals})
    return out


def read_match_types():
    """Campaign name -> Match Type, from LookUp_ITC_Zepto.xlsx."""
    if not MATCH_TYPE_FILE.exists():
        return {}
    wb = openpyxl.load_workbook(MATCH_TYPE_FILE, data_only=True, read_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    hdr = [norm(h).lower() for h in next(rows)]

    def ci(*names):
        for n in names:
            if n.lower() in hdr:
                return hdr.index(n.lower())
        return None

    i_c, i_mt = ci("Campaign", "CAMP"), ci("Match Type")
    out = {}
    if i_c is None or i_mt is None:
        wb.close()
        return {}
    for r in rows:
        c, mt = norm(r[i_c]), norm(r[i_mt])
        if c and mt and c not in out:
            out[c] = mt
    wb.close()
    return out


def week_start(d):
    """Monday of the week containing d (weeks run Mon-Sun)."""
    return d - dt.timedelta(days=d.weekday())


def week_label(ws_date):
    we = ws_date + dt.timedelta(days=6)
    yy = lambda d: f"{calendar.month_name[d.month]}'{d.year % 100}"
    if ws_date.month == we.month:
        return f"{ordinal(ws_date.day)} to {ordinal(we.day)} {yy(we)}"
    return f"{ordinal(ws_date.day)} {yy(ws_date)} to {ordinal(we.day)} {yy(we)}"


def write_bcg_sheet(ws, records):
    """BCG Performance: a flat, PivotTable-ready Excel Table with one row per
    Week x Ad Type x Category x Intent (additive metrics only). The user drops a
    PivotTable on it and adds real slicers for Week / Ad Type / Category. Only
    this brand's rows are present, so the slicers list this brand's values."""
    cols = ["Week", "Ad Type", "Category", "Intent",
            "Spends", "Revenue", "Impressions", "Clicks",
            "Same SKUs Sold", "Other SKUs Sold", "Orders (SKUs Sold)"]
    # display column -> source key in rec["vals"]
    METMAP = [("Spends", "Spend"), ("Revenue", "Revenue"),
              ("Impressions", "Impressions"), ("Clicks", "Clicks"),
              ("Same SKUs Sold", "Same_skus"), ("Other SKUs Sold", "Other_skus"),
              ("Orders (SKUs Sold)", "Orders")]

    # aggregate to Week x Ad Type x Category x Intent
    agg = defaultdict(lambda: defaultdict(float))
    order = []
    for rec in records:
        w = week_start(rec["date"])
        key = (w, rec.get("adtype", ""), rec["cat"] or "Uncategorised",
               rec["intent"] or "-")
        if key not in agg:
            order.append(key)
        for disp, src in METMAP:
            agg[key][disp] += rec["vals"].get(src, 0)
    order.sort(key=lambda k: (-k[0].toordinal(), k[1], k[2], k[3]))

    # header
    for j, h in enumerate(cols, 1):
        c = ws.cell(1, j, h)
        c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BORDER

    r = 2
    for key in order:
        w, at, cat, intent = key
        vals = agg[key]
        row = [week_label(w), at, cat, intent] + [vals[d] for d, _ in METMAP]
        for j, v in enumerate(row, 1):
            c = ws.cell(r, j, v)
            c.border = BORDER
            if j >= 5:
                c.number_format = NUM0
        r += 1
    last = r - 1

    # real Excel Table (so a PivotTable + slicers can be built on it)
    if last >= 2:
        from openpyxl.worksheet.table import Table, TableStyleInfo
        ref = f"A1:{openpyxl.utils.get_column_letter(len(cols))}{last}"
        tbl = Table(displayName="BCGData", ref=ref)
        tbl.tableStyleInfo = TableStyleInfo(
            name="TableStyleMedium2", showRowStripes=True,
            showColumnStripes=False)
        ws.add_table(tbl)

    widths = {1: 22, 2: 9, 3: 24, 4: 14}
    for j in range(1, len(cols) + 1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(j)].width = \
            widths.get(j, 14)

    # short how-to note off to the side (does not touch the table)
    notes = [
        "How to add slicers (one-time):",
        "1) Click any cell in this table.",
        "2) Insert > PivotTable > OK (New Worksheet).",
        "3) Rows = Intent; Values = Spends, Revenue, ... (Sum).",
        "4) PivotTable Analyze > Insert Slicer > tick Week, Ad Type, Category.",
        "5) Ratios as calculated fields (Formulas > Calculated Field):",
        "   RoAS = Revenue / Spends",
        "   CTR = Clicks / Impressions",
        "   CVR = 'Orders (SKUs Sold)' / Clicks",
        "   CPC = Spends / Clicks",
        "   AOV = Revenue / 'Orders (SKUs Sold)'",
    ]
    for i, t in enumerate(notes, 1):
        c = ws.cell(i, 13, t)                       # column M
        c.font = Font(italic=True, color="808080")
    ws.column_dimensions["M"].width = 58
    ws.freeze_panes = "A2"



def write_campaign_block(ws, left, title, records, match_types, cost_label):
    """One column-group of the Campaign Performance sheet: weekly blocks of
    campaign-level rows (newest week first) with a Total row per week."""
    headers = ["Date Range", "Campaign Name", "Category ", "Intent",
               "Match type ", "MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%",
               cost_label, "Impressions", "Clicks", "Same Orders",
               "Other Orders", "Orders (SKUs Sold)"]
    fmt = {"MTY Spends": NUM0, "RoAS": NUM2, "Revenue": NUM0, "CTR%": PCT2,
           "CVR%": PCT2, cost_label: NUM2, "Impressions": NUM0, "Clicks": NUM0,
           "Same Orders": NUM0, "Other Orders": NUM0,
           "Orders (SKUs Sold)": NUM0}

    # week -> campaign key -> summed metrics
    weeks = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    meta = {}
    for rec in records:
        w = week_start(rec["date"])
        key = (rec["campaign"], rec["cat"], rec["city"], rec["intent"])
        meta[key] = rec
        for m, v in rec["vals"].items():
            weeks[w][key][m] += v

    c = ws.cell(row=1, column=left, value=title)
    c.font, c.fill = TITLE_FONT, TITLE_FILL

    r = 2
    for w in sorted(weeks, reverse=True):
        for j, h in enumerate(headers):
            c = ws.cell(row=r, column=left + j, value=h)
            c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BORDER
        r += 1

        total = defaultdict(float)
        keys = sorted(weeks[w], key=lambda k: (k[3], k[0]))  # intent, name
        first = True
        for key in keys:
            t = weeks[w][key]
            for m in METRICS:
                total[m] += t[m]
            d = derived(t, cost_label)
            camp, cat_code, city, intent = key
            cat_name = (CAT_MAP.get(cat_code, cat_code) + " " + city).strip()
            row = {"Date Range": week_label(w) if first else "",
                   "Campaign Name": camp, "Category ": cat_name,
                   "Intent": intent,
                   "Match type ": match_types.get(camp, ""),
                   "MTY Spends": t["Spend"], "RoAS": d["ROAS"],
                   "Revenue": t["Revenue"], "CTR%": d["CTR"],
                   "CVR%": d["CVR"], cost_label: d["COST"],
                   "Impressions": t["Impressions"], "Clicks": t["Clicks"],
                   "Same Orders": t["Same_skus"],
                   "Other Orders": t["Other_skus"],
                   "Orders (SKUs Sold)": t["Orders"]}
            for j, h in enumerate(headers):
                c = ws.cell(row=r, column=left + j, value=row.get(h))
                c.border = BORDER
                if h in fmt:
                    c.number_format = fmt[h]
            first = False
            r += 1

        d = derived(total, cost_label)
        row = {"Date Range": "Total", "MTY Spends": total["Spend"],
               "RoAS": d["ROAS"], "Revenue": total["Revenue"],
               "CTR%": d["CTR"], "CVR%": d["CVR"], cost_label: d["COST"],
               "Impressions": total["Impressions"],
               "Clicks": total["Clicks"], "Same Orders": total["Same_skus"],
               "Other Orders": total["Other_skus"],
               "Orders (SKUs Sold)": total["Orders"]}
        for j, h in enumerate(headers):
            c = ws.cell(row=r, column=left + j, value=row.get(h))
            c.font, c.fill, c.border = TOT_FONT, TOT_FILL, BORDER
            if h in fmt:
                c.number_format = fmt[h]
        r += 2
    return len(headers)


def write_campaign_sheet(ws, pla_records, pca_records, sd_records,
                         match_types):
    """PLA: one table per category group; PCA and Display: one table each."""
    left = 1
    stride = 17  # 16 columns + 1 spacer

    # One PLA table per distinct category present in the data - dynamic, so it
    # scales automatically as categories grow. Names come straight from the
    # lookup (no fixed group list).
    for cat in sorted({r["cat"] for r in pla_records if r["cat"]}):
        recs = [r for r in pla_records if r["cat"] == cat]
        if not recs:
            continue
        write_campaign_block(ws, left, cat, recs, match_types, "CPC")
        left += stride

    write_campaign_block(ws, left, f"{BRAND} PCA", pca_records, match_types,
                         "CPM")
    left += stride
    write_campaign_block(ws, left, f"{BRAND} Display Ads", sd_records,
                         match_types, "CPM")
    left += stride

    for c in range(1, left):
        j = (c - 1) % stride
        letter = openpyxl.utils.get_column_letter(c)
        ws.column_dimensions[letter].width = (22 if j == 0 else
                                              38 if j == 1 else 13)
    ws.freeze_panes = "A2"


DATA_SHEET = "PLA Data"


def write_pla_data_sheet(ws, pla_records, match_types):
    """Hidden week x campaign level PLA data feeding the selector sheet.
    Returns (n_rows, week_labels_newest_first, categories, cities)."""
    weeks = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    for rec in pla_records:
        w = week_start(rec["date"])
        key = (rec["campaign"], rec["cat"], rec["city"], rec["intent"])
        for m, v in rec["vals"].items():
            weeks[w][key][m] += v

    hdr = ["WeekStart", "Week", "Campaign Name", "Category", "City", "Intent",
           "Match type", "Spend", "RoAS", "Revenue", "CTR", "CVR", "CPC",
           "Impressions", "Clicks", "Same Orders", "Other Orders", "Orders",
           "AOV"]
    ws.append(hdr)

    labels, cats, cities = [], set(), set()
    r = 1
    for w in sorted(weeks, reverse=True):
        labels.append(week_label(w))
        for key in sorted(weeks[w], key=lambda k: (k[3], k[0])):
            camp, cat_code, city, intent = key
            t = weeks[w][key]
            d = derived(t, "CPC")
            cat = CAT_MAP.get(cat_code, cat_code)
            cats.add(cat)
            cities.add(city)
            ws.append([w, week_label(w), camp, cat, city, intent,
                       match_types.get(camp, ""), t["Spend"], d["ROAS"],
                       t["Revenue"], d["CTR"], d["CVR"], d["COST"],
                       t["Impressions"], t["Clicks"], t["Same_skus"],
                       t["Other_skus"], t["Orders"], d["AOV"]])
            r += 1

    # helper column T: data-row index of rows matching the current selection
    # (drives the INDEX/SMALL formulas on the selector sheet)
    sel = "'Category and City'"
    ws.cell(row=1, column=20, value="Match")
    for k in range(2, r + 1):
        ws.cell(row=k, column=20, value=(
            f'=IF(AND(OR($D{k}={sel}!$B$1,{sel}!$B$1="(All)"),'
            f'OR($E{k}={sel}!$B$2,{sel}!$B$2="(All)")),ROW()-1,"")'))

    # unique lists for the dropdowns (cols U and V)
    for j, vals in ((21, ["(All)"] + sorted(cats)),
                    (22, ["(All)"] + sorted(cities))):
        for k, v in enumerate(vals, 1):
            ws.cell(row=k, column=j, value=v)
    ws.sheet_state = "hidden"
    return r, labels, sorted(cats), sorted(cities)


def write_cat_city_sheet(ws, n_rows, labels, n_cats, n_cities):
    """'Category and City' selector sheet: dropdowns + live SUMIFS summary
    per week + spilled campaign detail (FILTER, needs Excel 365)."""
    D = f"'{DATA_SHEET}'"
    last = n_rows + 1  # last data row on the hidden sheet

    ws["A1"], ws["A2"] = "Category", "City"
    ws["B1"], ws["B2"] = "(All)", "(All)"
    for cell in ("B1", "B2"):
        ws[cell].font = Font(bold=True, color="C00000")
        ws[cell].fill = PatternFill("solid", fgColor="FFF2CC")
        ws[cell].border = BORDER
    ws["A1"].font = ws["A2"].font = Font(bold=True)
    ws["D1"] = "Pick Category / City from the dropdowns - all values below" \
               " update automatically. (All) = no filter."
    ws["D1"].font = Font(italic=True, color="808080")

    dv_cat = DataValidation(type="list",
                            formula1=f"={D}!$U$2:$U${n_cats + 1}",
                            allow_blank=False)
    dv_city = DataValidation(type="list",
                             formula1=f"={D}!$V$2:$V${n_cities + 1}",
                             allow_blank=False)
    ws.add_data_validation(dv_cat)
    ws.add_data_validation(dv_city)
    dv_cat.add(ws["B1"])
    dv_city.add(ws["B2"])

    cat_crit = 'IF($B$1="(All)","*",$B$1)'
    city_crit = 'IF($B$2="(All)","*",$B$2)'

    def sumifs(col, wrow):
        return (f"=SUMIFS({D}!${col}$2:${col}${last},"
                f"{D}!$B$2:$B${last},$A{wrow},"
                f"{D}!$D$2:$D${last},{cat_crit},"
                f"{D}!$E$2:$E${last},{city_crit})")

    # ---- weekly summary ----
    title = ws.cell(row=4, column=1, value="Weekly Summary (PLA)")
    title.font, title.fill = TITLE_FONT, TITLE_FILL
    headers = ["Date Range", "MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%",
               "CPC", "Impressions", "Clicks", "Same Orders", "Other Orders",
               "Orders (SKUs Sold)", "AOV"]
    fmt = ["", NUM0, NUM2, NUM0, PCT2, PCT2, NUM2, NUM0, NUM0, NUM0, NUM0,
           NUM0, NUM2]
    for j, h in enumerate(headers):
        c = ws.cell(row=5, column=1 + j, value=h)
        c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BORDER

    r0 = 6
    for k, lab in enumerate(labels):
        r = r0 + k
        vals = [lab, sumifs("H", r), f"=IFERROR(D{r}/B{r},0)",
                sumifs("J", r), f"=IFERROR(I{r}/H{r},0)",
                f"=IFERROR(L{r}/I{r},0)", f"=IFERROR(B{r}/I{r},0)",
                sumifs("N", r), sumifs("O", r), sumifs("P", r),
                sumifs("Q", r), sumifs("R", r), f"=IFERROR(D{r}/L{r},0)"]
        for j, v in enumerate(vals):
            c = ws.cell(row=r, column=1 + j, value=v)
            c.border = BORDER
            if fmt[j]:
                c.number_format = fmt[j]
    # total row
    rt = r0 + len(labels)
    re_ = rt - 1
    vals = ["Total", f"=SUM(B{r0}:B{re_})", f"=IFERROR(D{rt}/B{rt},0)",
            f"=SUM(D{r0}:D{re_})", f"=IFERROR(I{rt}/H{rt},0)",
            f"=IFERROR(L{rt}/I{rt},0)", f"=IFERROR(B{rt}/I{rt},0)",
            f"=SUM(H{r0}:H{re_})", f"=SUM(I{r0}:I{re_})",
            f"=SUM(J{r0}:J{re_})", f"=SUM(K{r0}:K{re_})",
            f"=SUM(L{r0}:L{re_})", f"=IFERROR(D{rt}/L{rt},0)"]
    for j, v in enumerate(vals):
        c = ws.cell(row=rt, column=1 + j, value=v)
        c.font, c.fill, c.border = TOT_FONT, TOT_FILL, BORDER
        if fmt[j]:
            c.number_format = fmt[j]

    # ---- campaign detail (dynamic array; needs Excel 365) ----
    rd = rt + 3
    title = ws.cell(row=rd, column=1,
                    value="Campaign Detail (week-wise, newest first)")
    title.font, title.fill = TITLE_FONT, TITLE_FILL
    det_hdr = ["Week", "Campaign Name", "Category", "City", "Intent",
               "Match type", "MTY Spends", "RoAS", "Revenue", "CTR%", "CVR%",
               "CPC", "Impressions", "Clicks", "Same Orders", "Other Orders",
               "Orders (SKUs Sold)", "AOV"]
    for j, h in enumerate(det_hdr):
        c = ws.cell(row=rd + 1, column=1 + j, value=h)
        c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BORDER

    # data columns B..S on the hidden sheet, in display order
    data_cols = ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
                 "N", "O", "P", "Q", "R", "S"]
    det_fmt = {7: NUM0, 8: NUM2, 9: NUM0, 10: PCT2, 11: PCT2, 12: NUM2,
               13: NUM0, 14: NUM0, 15: NUM0, 16: NUM0, 17: NUM0, 18: NUM2}
    for k in range(1, n_rows + 1):
        rr = rd + 1 + k
        small = f"SMALL({D}!$T$2:$T${last},{k})"
        for j, col in enumerate(data_cols, 1):
            c = ws.cell(row=rr, column=j, value=(
                f'=IFERROR(INDEX({D}!${col}$2:${col}${last},{small}),"")'))
            if j in det_fmt:
                c.number_format = det_fmt[j]

    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 38
    for j in range(3, 19):
        ws.column_dimensions[get_column_letter(j)].width = 13
    ws.freeze_panes = "A6"


def date_range_label(month, dayset):
    if not dayset:
        return month
    return f"{ordinal(min(dayset))} to {ordinal(max(dayset))} {month}"


def derived(t, cost_metric):
    """Compute ROAS/CTR/CVR/CPC-CPM/AOV from summed metrics dict t."""
    sp, imp, clk, orders, rev = (t["Spend"], t["Impressions"], t["Clicks"],
                                 t["Orders"], t["Revenue"])
    return {
        "ROAS": rev / sp if sp else 0,
        "CTR": clk / imp if imp else 0,
        "CVR": orders / clk if clk else 0,
        "COST": (sp / clk if clk else 0) if cost_metric == "CPC"
                else (sp / imp * 1000 if imp else 0),
        "AOV": rev / orders if orders else 0,
    }


# ------------------------------ styling -------------------------------------
TITLE_FONT = Font(bold=True, size=12, color="FFFFFF")
TITLE_FILL = PatternFill("solid", fgColor="4472C4")
HDR_FONT = Font(bold=True, color="FFFFFF")
HDR_FILL = PatternFill("solid", fgColor="8EAADB")
TOT_FONT = Font(bold=True)
TOT_FILL = PatternFill("solid", fgColor="D9E2F3")
THIN = Side(style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

NUM0 = "#,##0"
NUM2 = "#,##0.00"
PCT2 = "0.00%"


def write_block(ws, top, left, title, cost_label, agg, days, channel,
                with_budget=True):
    """Write one channel block (all months stacked). Returns last row used."""
    headers = ["Date Range", "Brand", "Category"]
    if with_budget:
        headers.append("Budget")
    headers += ["MTD SPENDS", "ROAS", "Revenue", "CTR", "CVR", cost_label,
                "Impressions", "Clicks", "Same SKUs Sold", "Other SKUs Sold",
                "Orders"]
    if with_budget:
        headers += ["Remaining Budget", "AOV"]
    else:
        headers += ["AOV"]

    fmt = {"Budget": NUM0, "MTD SPENDS": NUM0, "ROAS": NUM2, "Revenue": NUM0,
           "CTR": PCT2, "CVR": PCT2, cost_label: NUM2, "Impressions": NUM0,
           "Clicks": NUM0, "Same SKUs Sold": NUM0, "Other SKUs Sold": NUM0,
           "Orders": NUM0, "Remaining Budget": NUM0, "AOV": NUM2}

    # Title row
    c = ws.cell(row=top, column=left, value=title)
    c.font, c.fill = TITLE_FONT, TITLE_FILL
    r = top + 1

    months = sorted(agg.keys(), key=lambda m: -MONTH_NUM.get(m, 0))
    for month in months:
        # header row
        for j, h in enumerate(headers):
            c = ws.cell(row=r, column=left + j, value=h)
            c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BORDER
        r += 1

        cats = sorted(agg[month].keys(),
                      key=lambda c: (CAT_ORDER.index(c) if c in CAT_ORDER
                                     else 99, c))
        total = defaultdict(float)
        first = True
        for cat in cats:
            t = agg[month][cat]
            for m in METRICS:
                total[m] += t[m]
            d = derived(t, cost_label)
            budget = BUDGETS.get((channel, month, cat), 0)
            row = {"Date Range": date_range_label(month, days.get(month))
                   if first else "",
                   "Brand": BRAND if first else "", "Category": cat,
                   "Budget": budget, "MTD SPENDS": t["Spend"],
                   "ROAS": d["ROAS"], "Revenue": t["Revenue"],
                   "CTR": d["CTR"], "CVR": d["CVR"], cost_label: d["COST"],
                   "Impressions": t["Impressions"], "Clicks": t["Clicks"],
                   "Same SKUs Sold": t["Same_skus"],
                   "Other SKUs Sold": t["Other_skus"], "Orders": t["Orders"],
                   "Remaining Budget": budget - t["Spend"], "AOV": d["AOV"]}
            for j, h in enumerate(headers):
                c = ws.cell(row=r, column=left + j, value=row.get(h))
                c.border = BORDER
                if h in fmt:
                    c.number_format = fmt[h]
            first = False
            r += 1

        # Total row
        d = derived(total, cost_label)
        tot_budget = sum(BUDGETS.get((channel, month, c), 0) for c in cats)
        row = {"Date Range": "", "Brand": "Total", "Category": "",
               "Budget": tot_budget, "MTD SPENDS": total["Spend"],
               "ROAS": d["ROAS"], "Revenue": total["Revenue"],
               "CTR": d["CTR"], "CVR": d["CVR"], cost_label: d["COST"],
               "Impressions": total["Impressions"], "Clicks": total["Clicks"],
               "Same SKUs Sold": total["Same_skus"],
               "Other SKUs Sold": total["Other_skus"],
               "Orders": total["Orders"],
               "Remaining Budget": tot_budget - total["Spend"],
               "AOV": d["AOV"]}
        for j, h in enumerate(headers):
            c = ws.cell(row=r, column=left + j, value=row.get(h))
            c.font, c.fill, c.border = TOT_FONT, TOT_FILL, BORDER
            if h in fmt:
                c.number_format = fmt[h]
        r += 2  # blank row between month blocks
    return r


def main():
    src = openpyxl.load_workbook(SOURCE_FILE, data_only=True, read_only=True)
    pla, pla_days = read_dump(src, "Dump PLA")
    pca, pca_days = read_dump(src, "Dump PCA")
    sd, sd_days = read_dump(src, "Dump SD")
    pla_records = read_dump_records(src, "Dump PLA")
    pca_records = read_dump_records(src, "Dump PCA")
    sd_records = read_dump_records(src, "Dump SD")
    # tag each record with its ad type so the BCG table can slice by PLA/PCA/SD
    for at, recs in (("PLA", pla_records), ("PCA", pca_records), ("SD", sd_records)):
        for rec in recs:
            rec["adtype"] = at
    bcg_records = pla_records + pca_records          # BCG sheet: PLA + PCA only (no SD)
    src.close()
    match_types = read_match_types()

    # Sheets this script owns (rebuilt from the DAILY dumps). Product/Keyword
    # Performance are added weekly by Step 5, so we must NOT wipe the whole file -
    # we only delete + rebuild our own sheets and leave the rest intact.
    MANAGED = ["MTY Performance", "BCG Performance", "Campaign Performance",
               DATA_SHEET, "Category and City"]
    if OUTPUT_FILE.exists():
        out = openpyxl.load_workbook(OUTPUT_FILE)
        for sn in MANAGED:
            if sn in out.sheetnames:
                del out[sn]
    else:
        out = Workbook()
        out.remove(out.active)          # drop the default empty sheet

    ws = out.create_sheet("MTY Performance")

    write_block(ws, 1, 1, f"{BRAND} PLA", "CPC", pla, pla_days, "PLA")
    write_block(ws, 1, 19, f"{BRAND} PCA", "CPM", pca, pca_days, "PCA")
    write_block(ws, 1, 37, f"{BRAND} Display (SD)", "CPM", sd, sd_days, "SD",
                with_budget=False)

    # column widths
    for col_start in (1, 19, 37):
        for j in range(17):
            letter = openpyxl.utils.get_column_letter(col_start + j)
            ws.column_dimensions[letter].width = 16 if j == 0 else 13
    ws.freeze_panes = "A2"

    ws_bcg = out.create_sheet("BCG Performance")
    write_bcg_sheet(ws_bcg, bcg_records)

    ws_camp = out.create_sheet("Campaign Performance")
    write_campaign_sheet(ws_camp, pla_records, pca_records, sd_records,
                         match_types)

    ws_data = out.create_sheet(DATA_SHEET)
    n_rows, labels, cats, cities = write_pla_data_sheet(ws_data, pla_records,
                                                        match_types)
    ws_sel = out.create_sheet("Category and City")
    write_cat_city_sheet(ws_sel, n_rows, labels, len(cats), len(cities))

    # keep our sheets in front, any others (Product/Keyword Performance) after
    order = MANAGED + [s for s in out.sheetnames if s not in MANAGED]
    out._sheets = [out[s] for s in order]

    out.save(OUTPUT_FILE)
    kept = [s for s in out.sheetnames if s not in MANAGED]
    print(f"Saved: {OUTPUT_FILE}"
          + (f" (kept: {', '.join(kept)})" if kept else ""))


if __name__ == "__main__":
    main()

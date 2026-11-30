"""
Step 6 (WINDOWS ONLY - needs Excel installed): build a PivotTable + real
slicers (Week / Ad Type / Category) on a new 'BCG_Slicer' sheet.

Run this AFTER Step 3 (which writes the flat 'BCGData' table on 'BCG Performance').

    pip install xlwings
    python Step_6_add_bcg_slicers.py

Notes:
- Windows only. It drives the installed Excel through its COM object model
  (PivotCaches / SlicerCaches), which Mac Excel does not expose - on Mac it just
  prints a message and exits.
- The 'BCG Performance' data sheet is LEFT VISIBLE (the pivot reads from it).
- Re-running is safe: the 'BCG_Slicer' sheet is deleted and rebuilt each run, so
  the routine is always: run Step 3, then run Step 6.
"""
import sys
from pathlib import Path

import xlwings as xw

ROOT = Path(__file__).resolve().parent
BRAND = ROOT.name                                   # folder name = brand
DASHBOARD = ROOT / f"{BRAND}_Final_Dashboard.xlsx"

SRC_SHEET = "BCG Performance"
TABLE = "BCGData"
PIVOT_SHEET = "BCG_Slicer"
ROW_FIELD = "Intent"
VALUE_FIELDS = ["Spends", "Revenue", "Impressions", "Clicks",
                "Same SKUs Sold", "Other SKUs Sold", "Orders (SKUs Sold)"]
SLICER_FIELDS = ["Week", "Ad Type", "Category"]
CALC_FIELDS = [                                     # ratios as calculated fields
    ("RoAS", "=Revenue/Spends"),
    ("CTR",  "=Clicks/Impressions"),
    ("CVR",  "='Orders (SKUs Sold)'/Clicks"),
    ("CPC",  "=Spends/Clicks"),
    ("AOV",  "=Revenue/'Orders (SKUs Sold)'"),
]

# Excel enum values (hard-coded so we don't depend on win32com's constants cache)
xlDatabase, xlRowField, xlDataField, xlSum = 1, 1, 4, -4157
IS_WIN = sys.platform.startswith("win")


def log(m):
    print(m, flush=True)


def build_pivot_and_slicers(wb, ws_src, pv):
    """Full PivotTable + slicers via the Excel COM object model (Windows)."""
    api_wb = wb.api
    src_range = ws_src.api.ListObjects(TABLE).Range

    pc = api_wb.PivotCaches().Create(SourceType=xlDatabase, SourceData=src_range)
    pt = pc.CreatePivotTable(TableDestination=pv.api.Range("A3"),
                             TableName="BCGPivot")
    pt.PivotCache().RefreshOnFileOpen = True

    pt.PivotFields(ROW_FIELD).Orientation = xlRowField
    for m in VALUE_FIELDS:
        pt.AddDataField(pt.PivotFields(m), f"Sum {m}", xlSum)

    for name, formula in CALC_FIELDS:
        try:
            pt.CalculatedFields().Add(name, formula)
            pt.PivotFields(name).Orientation = xlDataField
        except Exception as e:                       # keep going if one fails
            log(f"  [skip] calculated field {name}: {e}")

    top, left = 15, 460
    for f in SLICER_FIELDS:
        sc = api_wb.SlicerCaches.Add2(pt, f)
        sc.Slicers.Add(SlicerDestination=pv.api, Name=f"{f}_slicer",
                       Caption=f, Top=top, Left=left, Width=120, Height=170)
        left += 140
    log("  PivotTable + slicers (Week / Ad Type / Category) created on "
        f"'{PIVOT_SHEET}'.")


def main():
    if not IS_WIN:
        raise SystemExit(
            "Step 6 is Windows-only (it automates Excel via COM, which Mac Excel "
            "does not support for slicers). Run it on a Windows PC with Excel, "
            "or add the pivot + slicers by hand on Mac.")
    if not DASHBOARD.exists():
        raise SystemExit(f"{DASHBOARD.name} not found - run Step 3 first.")

    app = xw.App(visible=False, add_book=False)
    try:
        wb = app.books.open(str(DASHBOARD))
        if SRC_SHEET not in [s.name for s in wb.sheets]:
            wb.close()
            raise SystemExit(f"'{SRC_SHEET}' sheet missing - run Step 3 first.")

        for s in list(wb.sheets):                    # fresh pivot sheet each run
            if s.name == PIVOT_SHEET:
                s.delete()
        ws_src = wb.sheets[SRC_SHEET]
        pv = wb.sheets.add(PIVOT_SHEET, after=ws_src)   # BCG Performance stays visible

        try:
            build_pivot_and_slicers(wb, ws_src, pv)
            wb.save()
            log(f"Done -> {DASHBOARD.name} (sheet '{PIVOT_SHEET}')")
        except Exception as e:
            log(f"[!] Could not build pivot/slicers: {e}")
        finally:
            wb.close()
    finally:
        app.quit()


if __name__ == "__main__":
    main()

import * as React from "react";
import { strToU8, zipSync } from "fflate";

type DailyTotals = {
  date: string;
  totals: {
    impressions: number;
    clicks: number;
    spend: number;
    revenue: number;
    orders: number;
  };
};

type MetricKey =
  | "impressions"
  | "clicks"
  | "ctr"
  | "spend"
  | "sales"
  | "cpc"
  | "roas"
  | "acos"
  | "orders"
  | "cvr";
type SortKey = "date" | MetricKey;
type DailyRow = {
  date: string;
  values: Record<MetricKey, number | null>;
  empty: boolean;
};

export interface EngageDailyPreferences {
  hideEmptyDays: boolean;
  selectedDate: string | null;
  sortKey: SortKey;
  sortDirection: "asc" | "desc";
  selectedYear: string | null;
  selectedMonth: string;
}

interface EngageDailyTableProps {
  data: DailyTotals[];
  availableMonths: string[];
  dashboardRange: { from: string; to: string };
  preferences: EngageDailyPreferences;
  onPreferencesChange: (preferences: EngageDailyPreferences) => void;
  brandLabel: string;
  categoryLabel: string;
  adTypeLabel: string;
  loading: boolean;
  error: string | null;
  formatCurrency: (value: number) => string;
  formatNumber: (value: number) => string;
}

const columns: Array<{
  key: MetricKey;
  label: string;
  format: "count" | "currency" | "percent" | "ratio";
  higherIsBetter: boolean;
  heatmap?: boolean;
}> = [
  { key: "impressions", label: "Impressions", format: "count", higherIsBetter: true },
  { key: "clicks", label: "Clicks", format: "count", higherIsBetter: true },
  { key: "ctr", label: "CTR", format: "percent", higherIsBetter: true },
  { key: "spend", label: "Spends", format: "currency", higherIsBetter: false },
  { key: "sales", label: "Sales", format: "currency", higherIsBetter: true },
  { key: "cpc", label: "CPC", format: "currency", higherIsBetter: false },
  { key: "roas", label: "ROAS", format: "ratio", higherIsBetter: true },
  { key: "acos", label: "ACOS", format: "percent", higherIsBetter: false },
  { key: "orders", label: "Orders", format: "count", higherIsBetter: true },
  { key: "cvr", label: "CVR", format: "percent", higherIsBetter: true },
];

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const monthFormatter = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });
const dashboardRangeOption = "__dashboard_range__";

function formatDate(value: string) {
  return dateFormatter.format(new Date(`${value}T00:00:00`));
}

function formatMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return monthFormatter.format(new Date(year, month - 1, 1));
}

function formatMonthName(value: string) {
  const [, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2000, month - 1, 1));
}

function xmlEscape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;").replaceAll("'", "&apos;");
}

function excelColumnName(index: number) {
  let value = index;
  let result = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function excelDateSerial(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

function deriveRow(day: DailyTotals): DailyRow {
  const { impressions, clicks, spend, revenue, orders } = day.totals;
  const divide = (numerator: number, denominator: number) =>
    denominator > 0 ? numerator / denominator : null;
  return {
    date: day.date,
    empty: impressions === 0 && clicks === 0 && spend === 0 && revenue === 0 && orders === 0,
    values: {
      impressions,
      clicks,
      ctr: divide(clicks, impressions),
      spend,
      sales: revenue,
      cpc: divide(spend, clicks),
      roas: divide(revenue, spend),
      acos: divide(spend, revenue),
      orders,
      cvr: divide(orders, clicks),
    },
  };
}

export default function EngageDailyTable({
  data,
  availableMonths,
  dashboardRange,
  preferences,
  onPreferencesChange,
  brandLabel,
  categoryLabel,
  adTypeLabel,
  loading,
  error,
  formatCurrency,
  formatNumber,
}: EngageDailyTableProps) {
  const { hideEmptyDays, selectedDate, sortKey, sortDirection, selectedYear, selectedMonth } = preferences;
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);

  const months = availableMonths;
  const years = React.useMemo(
    () => [...new Set(months.map((month) => month.slice(0, 4)))].sort(),
    [months],
  );
  React.useEffect(() => {
    if (years.length === 0) return;
    if (selectedYear === null || (selectedYear !== "all" && !years.includes(selectedYear))) {
      onPreferencesChange({ ...preferences, selectedYear: years[years.length - 1] ?? "all" });
    }
  }, [onPreferencesChange, preferences, selectedYear, years]);
  const monthsForSelectedYear = React.useMemo(
    () => selectedYear === "all" ? months : months.filter((month) => month.startsWith(`${selectedYear}-`)),
    [months, selectedYear],
  );
  React.useEffect(() => {
    if (
      selectedMonth &&
      selectedMonth !== dashboardRangeOption &&
      !monthsForSelectedYear.includes(selectedMonth)
    ) {
      onPreferencesChange({ ...preferences, selectedMonth: "" });
    }
  }, [monthsForSelectedYear, onPreferencesChange, preferences, selectedMonth]);
  React.useEffect(() => {
    if (selectedMonth === dashboardRangeOption && (!dashboardRange.from || !dashboardRange.to)) {
      onPreferencesChange({ ...preferences, selectedMonth: "" });
    }
  }, [dashboardRange.from, dashboardRange.to, onPreferencesChange, preferences, selectedMonth]);
  const scopedData = React.useMemo(
    () => data.filter(({ date }) => selectedMonth === dashboardRangeOption
      ? date >= dashboardRange.from && date <= dashboardRange.to
      : (selectedYear === "all" || date.startsWith(`${selectedYear}-`)) &&
        (!selectedMonth || date.startsWith(`${selectedMonth}-`))),
    [data, dashboardRange.from, dashboardRange.to, selectedMonth, selectedYear],
  );
  const allRows = React.useMemo(() => scopedData.map(deriveRow), [scopedData]);
  const visibleRows = React.useMemo(() => {
    const filtered = hideEmptyDays ? allRows.filter((row) => !row.empty) : [...allRows];
    return filtered.sort((left, right) => {
      const direction = sortDirection === "asc" ? 1 : -1;
      if (sortKey === "date") return left.date.localeCompare(right.date) * direction;
      const leftValue = left.values[sortKey];
      const rightValue = right.values[sortKey];
      if (leftValue === null || rightValue === null) {
        if (leftValue === rightValue) return left.date.localeCompare(right.date) * direction;
        return leftValue === null ? 1 : -1;
      }
      return (leftValue - rightValue) * direction || left.date.localeCompare(right.date) * direction;
    });
  }, [allRows, hideEmptyDays, sortDirection, sortKey]);
  const columnScales = React.useMemo(() => {
    const rowsForScale = visibleRows.filter((row) => !row.empty);
    return new Map(columns.map(({ key }) => {
      const values = rowsForScale
        .map((row) => row.values[key])
        .filter((value): value is number => value !== null);
      return [key, values.length === 0
        ? null
        : { minimum: Math.min(...values), maximum: Math.max(...values) }] as const;
    }));
  }, [visibleRows]);

  const totals = React.useMemo(() => {
    const sums = scopedData.reduce((aggregate, day) => ({
      impressions: aggregate.impressions + day.totals.impressions,
      clicks: aggregate.clicks + day.totals.clicks,
      spend: aggregate.spend + day.totals.spend,
      revenue: aggregate.revenue + day.totals.revenue,
      orders: aggregate.orders + day.totals.orders,
    }), { impressions: 0, clicks: 0, spend: 0, revenue: 0, orders: 0 });
    return deriveRow({
      date: "",
      totals: sums,
    }).values;
  }, [scopedData]);

  const valueFor = (
    value: number | null,
    format: typeof columns[number]["format"],
  ) => {
    if (value === null) return "—";
    if (format === "currency") return formatCurrency(value);
    if (format === "count") return formatNumber(value);
    if (format === "percent") return `${(value * 100).toFixed(2)}%`;
    return `${value.toFixed(2)}×`;
  };
  const updateSort = (key: SortKey) => {
    onPreferencesChange({
      ...preferences,
      sortKey: key,
      sortDirection: sortKey === key ? sortDirection === "asc" ? "desc" : "asc" : "asc",
    });
  };
  const monthLabel = selectedMonth === dashboardRangeOption
    ? `Dashboard range · ${formatDate(dashboardRange.from)} – ${formatDate(dashboardRange.to)}`
    : selectedMonth
    ? formatMonth(selectedMonth)
    : selectedYear === "all"
      ? "All available months"
      : `All months in ${selectedYear ?? "…"}`;
  const contextLine = `Brand: ${brandLabel} · Category: ${categoryLabel} · Ad format: ${adTypeLabel} · ${selectedMonth === dashboardRangeOption ? "Date range" : "Month"}: ${monthLabel}`;
  const exportContextLine = `Scrum · ${contextLine}`;
  const firstVisibleDate = scopedData[0]?.date;
  const lastVisibleDate = scopedData[scopedData.length - 1]?.date;
  const dateContext = firstVisibleDate && lastVisibleDate
    ? firstVisibleDate === lastVisibleDate
      ? formatDate(firstVisibleDate)
      : `${formatDate(firstVisibleDate)} – ${formatDate(lastVisibleDate)}`
    : "No dates";

  const exportWorkbook = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const headings = ["Day", ...columns.map(({ label }) => label)];
      const lastDataRow = 3 + visibleRows.length;
      const totalRowNumber = lastDataRow + 1;
      const cell = (reference: string, value: string | number | null, style: number) => {
        if (value === null) return `<c r="${reference}" s="9" t="inlineStr"><is><t>—</t></is></c>`;
        if (typeof value === "number") {
          return `<c r="${reference}" s="${style}"><v>${Number.isFinite(value) ? value : 0}</v></c>`;
        }
        return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
      };
      const rowXml = (
        rowNumber: number,
        values: Array<string | number | null>,
        styleFor: (columnIndex: number) => number,
      ) => `<row r="${rowNumber}">${values
        .map((value, index) => cell(`${excelColumnName(index + 1)}${rowNumber}`, value, styleFor(index)))
        .join("")}</row>`;
      const cellStyle = (columnIndex: number, isTotal = false) => {
        if (columnIndex === 0) return isTotal ? 10 : 4;
        const format = columns[columnIndex - 1].format;
        if (isTotal) {
          if (format === "currency") return 12;
          if (format === "percent") return 13;
          if (format === "ratio") return 14;
          return 11;
        }
        if (format === "currency") return 6;
        if (format === "percent") return 7;
        if (format === "ratio") return 8;
        return 5;
      };
      const rowsXml = [
        rowXml(1, [exportContextLine], () => 1),
        rowXml(2, [`Displayed dates · ${dateContext}`], () => 2),
        rowXml(3, headings, () => 3),
        ...visibleRows.map((day, index) => rowXml(
          index + 4,
          [excelDateSerial(day.date), ...columns.map(({ key }) => day.values[key])],
          (columnIndex) => cellStyle(columnIndex),
        )),
        rowXml(totalRowNumber, ["Total", ...columns.map(({ key }) => totals[key])], (columnIndex) => cellStyle(columnIndex, true)),
      ].join("");
      const widths = [
        '<col min="1" max="1" width="22" customWidth="1"/>',
        ...columns.map((column, index) => `<col min="${index + 2}" max="${index + 2}" width="${column.format === "count" ? 16 : 14}" customWidth="1"/>`),
      ].join("");
      const conditionalFormatting = visibleRows.length === 0
        ? ""
        : columns.flatMap((column, index) => {
          if (column.heatmap === false) return [];
          const worksheetColumn = excelColumnName(index + 2);
          const colors = column.higherIsBetter
            ? ["FF8B252B", "FF80610D", "FF187044"]
            : ["FF187044", "FF80610D", "FF8B252B"];
          return [`<conditionalFormatting sqref="${worksheetColumn}4:${worksheetColumn}${lastDataRow}"><cfRule type="colorScale" priority="${index + 1}"><colorScale><cfvo type="min"/><cfvo type="percentile" val="50"/><cfvo type="max"/><color rgb="${colors[0]}"/><color rgb="${colors[1]}"/><color rgb="${colors[2]}"/></colorScale></cfRule></conditionalFormatting>`];
        }).join("");
      const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="22"/><cols>${widths}</cols><sheetData>${rowsXml}</sheetData>
  <autoFilter ref="A3:K${lastDataRow}"/>
  <mergeCells count="2"><mergeCell ref="A1:K1"/><mergeCell ref="A2:K2"/></mergeCells>
  ${conditionalFormatting}
</worksheet>`;
      const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="5">
    <numFmt numFmtId="164" formatCode="d mmmm yyyy"/>
    <numFmt numFmtId="165" formatCode="&quot;₹&quot;#,##0.00"/>
    <numFmt numFmtId="166" formatCode="0.00%"/>
    <numFmt numFmtId="167" formatCode="0.00&quot;x&quot;"/>
    <numFmt numFmtId="168" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FFB8B8B8"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF174A6E"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF8A4B08"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF242629"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF30343B"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="15">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="168" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="165" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="166" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="167" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="168" fontId="3" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="165" fontId="3" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="166" fontId="3" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
    <xf numFmtId="167" fontId="3" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
      const files = {
        "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
        "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
        "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews><sheets><sheet name="Scrum" sheetId="1" r:id="rId1"/></sheets>
</workbook>`),
        "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
        "xl/worksheets/sheet1.xml": strToU8(worksheetXml),
        "xl/styles.xml": strToU8(stylesXml),
      };
      const bytes = zipSync(files, { level: 6 });
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const filename = exportContextLine.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
      link.href = url;
      link.download = `${filename || "scrum"}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      console.error("Could not export Scrum workbook.", caught);
      setExportError(caught instanceof Error ? caught.message : "Could not create the Excel file.");
    } finally {
      setExporting(false);
    }
  };

  const heatStyle = (
    key: MetricKey,
    value: number | null,
    empty: boolean,
  ): React.CSSProperties | undefined => {
    if (empty || value === null) return undefined;
    const metric = columns.find((column) => column.key === key);
    const scale = columnScales.get(key);
    if (!metric || metric.heatmap === false || !scale) return undefined;
    const rawScore = scale.minimum === scale.maximum
      ? 0.5
      : (value - scale.minimum) / (scale.maximum - scale.minimum);
    const score = metric.higherIsBetter ? rawScore : 1 - rawScore;
    const colorMix = score <= 0.5
      ? `color-mix(in srgb, var(--engage-heat-bad) ${Math.round((1 - score * 2) * 100)}%, var(--engage-heat-middle))`
      : `color-mix(in srgb, var(--engage-heat-good) ${Math.round((score - 0.5) * 200)}%, var(--engage-heat-middle))`;
    return {
      backgroundColor: colorMix,
      color: "var(--engage-heat-text)",
      fontWeight: 700,
    };
  };

  return (
    <article className="engage-daily-widget min-w-0">
      <div className="engage-daily-controls mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{selectedMonth === dashboardRangeOption || selectedYear === "all" ? "Widget date range" : selectedMonth ? "Widget month" : "Widget year"} · {dateContext}</p>
          <h2 className="engage-daily-context mt-1 text-base font-bold tracking-tight">{contextLine}</h2>
        </div>
        <div className="engage-daily-control-actions flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            Year
            <select
              aria-label="Engage table year"
              value={selectedYear ?? ""}
              onChange={(event) => {
                onPreferencesChange({
                  ...preferences,
                  selectedYear: event.currentTarget.value,
                  selectedMonth: "",
                });
              }}
              disabled={selectedMonth === dashboardRangeOption}
              className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="all">All years</option>
              {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            Month
            <select
              aria-label="Engage table month"
              value={selectedMonth}
              onChange={(event) => onPreferencesChange({ ...preferences, selectedMonth: event.currentTarget.value })}
              className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="">{selectedYear === "all" ? "All available months" : "All months in year"}</option>
              {dashboardRange.from && dashboardRange.to && (
                <option value={dashboardRangeOption}>Dashboard date range</option>
              )}
              {monthsForSelectedYear.map((month) => (
                <option key={month} value={month}>
                  {selectedYear === "all" ? formatMonth(month) : formatMonthName(month)}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={hideEmptyDays}
              onChange={(event) => onPreferencesChange({ ...preferences, hideEmptyDays: event.target.checked })}
              className="accent-[var(--accent-primary)]"
            />
            Hide empty days
          </label>
          <button
            type="button"
            onClick={() => void exportWorkbook()}
            disabled={loading || exporting || scopedData.length === 0}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? "Creating Excel…" : "Export Excel"}
          </button>
        </div>
      </div>
      {loading && <p role="status" className="mb-2 text-xs text-[var(--text-secondary)]">Updating the table from the selected dashboard filters…</p>}
      {error && <p role="alert" className="mb-2 text-xs text-[var(--accent-error)]">{error}</p>}
      {exportError && <p role="alert" className="mb-2 text-xs text-[var(--accent-error)]">Excel export failed: {exportError}</p>}

      {scopedData.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-3 py-2">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Selected range · {dateContext}</p>
          {columns.map((column) => (
            <p key={column.key} className="text-[10px] text-[var(--text-secondary)]">
              <span className="font-medium">{column.label}:</span>{" "}
              {valueFor(totals[column.key], column.format)}
            </p>
          ))}
        </div>
      )}

      <div className="engage-daily-scroll">
        <table className="engage-daily-table">
          <thead>
            <tr>
              <th scope="col" className="engage-daily-sticky">
                <button type="button" onClick={() => updateSort("date")}>
                  Day {sortKey === "date" ? sortDirection === "asc" ? "↑" : "↓" : "↕"}
                </button>
              </th>
              {columns.map((column) => (
                <th scope="col" key={column.key}>
                  <button type="button" onClick={() => updateSort(column.key)}>
                    {column.label} {sortKey === column.key ? sortDirection === "asc" ? "↑" : "↓" : "↕"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length > 0 ? visibleRows.map((row) => (
              <tr
                key={row.date}
                tabIndex={0}
                aria-selected={selectedDate === row.date}
                aria-label={`${formatDate(row.date)} daily metrics`}
                className={selectedDate === row.date ? "is-selected" : undefined}
                onClick={() => onPreferencesChange({ ...preferences, selectedDate: row.date })}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPreferencesChange({ ...preferences, selectedDate: row.date });
                  }
                }}
              >
                <th scope="row" className="engage-daily-sticky">{formatDate(row.date)}</th>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    style={heatStyle(column.key, row.values[column.key], row.empty)}
                    title={`${column.label}: ${valueFor(row.values[column.key], column.format)}${row.values[column.key] === null ? "" : ` · exact ${row.values[column.key]}`}`}
                  >
                    {valueFor(row.values[column.key], column.format)}
                  </td>
                ))}
              </tr>
            )) : (
              <tr>
                <td colSpan={11} className="engage-daily-empty">
                  {scopedData.length === 0
                    ? "No data matches the selected homepage filters for this month."
                    : hideEmptyDays
                      ? "No non-empty days in this view. Turn off “Hide empty days” to show all dates."
                      : "No daily data is available in this view."}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="engage-daily-total-label">Total</th>
              {columns.map((column) => (
                <td key={column.key}>{valueFor(totals[column.key], column.format)}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </article>
  );
}

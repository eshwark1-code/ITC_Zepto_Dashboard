import * as React from "react";

type ChartMetric = {
  date: string;
  revenue: number;
  spend: number;
  clicks: number;
  impressions: number;
  orders: number;
};

type DateRange = { from: string; to: string };
type ViewMode = "range" | "monthly" | "comparison";
type MetricKey = "revenue" | "spend" | "clicks" | "impressions" | "orders";
type ChartPoint = { label: string; value: number; date?: string };

interface HoverTraceBarChartProps {
  periodAData: ChartMetric[];
  allFilteredData: ChartMetric[];
  periodA: DateRange;
  periodB: DateRange;
  filterContext: string;
  loading: boolean;
  error: string | null;
  formatCurrency: (value: number, compact?: boolean) => string;
  formatNumber: (value: number) => string;
}

const metrics: Array<{ key: MetricKey; label: string; format: "currency" | "number" }> = [
  { key: "revenue", label: "Revenue", format: "currency" },
  { key: "spend", label: "Spend", format: "currency" },
  { key: "clicks", label: "Clicks", format: "number" },
  { key: "impressions", label: "Impressions", format: "number" },
  { key: "orders", label: "Orders", format: "number" },
];

function monthLabel(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" })
    .format(new Date(year, month - 1, 1));
}

function dateLabel(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function axisDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function rangeLabel(range: DateRange) {
  if (!range.from || !range.to) return "No date range";
  if (range.from === range.to) return dateLabel(range.from);
  return `${dateLabel(range.from)} – ${dateLabel(range.to)}`;
}

function totalForRange(rows: ChartMetric[], range: DateRange, key: MetricKey) {
  return rows.reduce((total, row) =>
    row.date >= range.from && row.date <= range.to ? total + row[key] : total,
  0);
}

function percentageChange(a: number, b: number) {
  return b === 0 ? null : ((a - b) / b) * 100;
}

export default function HoverTraceBarChart({
  periodAData,
  allFilteredData,
  periodA,
  periodB,
  filterContext,
  loading,
  error,
  formatCurrency,
  formatNumber,
}: HoverTraceBarChartProps) {
  const [view, setView] = React.useState<ViewMode>("range");
  const [metricKey, setMetricKey] = React.useState<MetricKey>("revenue");
  const [selectedMonth, setSelectedMonth] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  const months = React.useMemo(
    () => [...new Set(periodAData.map(({ date }) => date.slice(0, 7)))].sort(),
    [periodAData],
  );
  React.useEffect(() => {
    if (selectedMonth && !months.includes(selectedMonth)) setSelectedMonth("");
  }, [months, selectedMonth]);

  const points = React.useMemo<ChartPoint[]>(() => {
    if (view === "comparison") {
      return [
        { label: `Period A · ${rangeLabel(periodA)}`, value: totalForRange(allFilteredData, periodA, metricKey) },
        { label: `Period B · ${rangeLabel(periodB)}`, value: totalForRange(allFilteredData, periodB, metricKey) },
      ];
    }

    if (view === "monthly") {
      const monthTotals = new Map<string, number>();
      for (const row of periodAData) {
        const month = row.date.slice(0, 7);
        if (!selectedMonth || month === selectedMonth) {
          monthTotals.set(month, (monthTotals.get(month) ?? 0) + row[metricKey]);
        }
      }
      return [...monthTotals.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([month, value]) => ({ label: monthLabel(month), value }));
    }

    const dailyTotals = new Map<string, number>();
    for (const row of periodAData) {
      dailyTotals.set(row.date, (dailyTotals.get(row.date) ?? 0) + row[metricKey]);
    }
    return [...dailyTotals.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, value]) => ({ label: dateLabel(date), value, date }));
  }, [allFilteredData, metricKey, periodA, periodAData, periodB, selectedMonth, view]);

  const metric = metrics.find(({ key }) => key === metricKey) ?? metrics[0];
  const maximum = Math.max(1, ...points.map(({ value }) => value));
  const highestPoint = points.reduce<ChartPoint | null>(
    (highest, point) => highest === null || point.value > highest.value ? point : highest,
    null,
  );
  const selectedPoint = activeIndex === null ? highestPoint : points[activeIndex] ?? highestPoint;
  const pointFormatter = (value: number) =>
    metric.format === "currency" ? formatCurrency(value) : formatNumber(value);
  const change = view === "comparison" && points.length === 2
    ? percentageChange(points[0].value, points[1].value)
    : null;
  const chartWidth = Math.max(640, points.length * 52);
  const plotLeft = 104;
  const plotRight = 20;
  const plotTop = 24;
  const plotBottom = 226;
  const plotHeight = plotBottom - plotTop;
  const plotWidth = chartWidth - plotLeft - plotRight;
  const yAxisLabel = metric.format === "currency" ? `${metric.label} (₹)` : `${metric.label} (count)`;
  const xAxisLabel = view === "comparison" ? "Comparison period" : view === "monthly" ? "Month" : "Date";
  const xLabelInterval = Math.max(1, Math.ceil(points.length / (view === "range" ? 12 : 8)));
  const yTicks = Array.from({ length: 5 }, (_, index) => (maximum * (4 - index)) / 4);
  const formatAxisValue = (value: number) => metric.format === "currency"
    ? formatCurrency(value, true)
    : new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
  const formatPointAxisLabel = (point: ChartPoint) => {
    if (view === "comparison") return point.label.startsWith("Period A") ? "Period A" : "Period B";
    if (point.date) return axisDateLabel(point.date);
    return point.label.replace(/\s+\d{4}$/, "");
  };

  return (
    <section className="hover-trace-widget" aria-labelledby="hover-trace-title">
      <header className="hover-trace-header">
        <div className="min-w-0">
          <p className="eyebrow">Metric view · {filterContext}</p>
          <h2 id="hover-trace-title" className="mt-1 text-lg font-bold tracking-tight">Campaign trend</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {view === "comparison"
              ? `Period A compared with Period B · ${rangeLabel(periodA)} vs ${rangeLabel(periodB)}`
              : view === "monthly"
                ? `Monthly ${metric.label.toLowerCase()} · Period A ${rangeLabel(periodA)}`
                : `Daily ${metric.label.toLowerCase()} · Period A ${rangeLabel(periodA)}`}
          </p>
        </div>
        <div className="hover-trace-controls">
          <label className="flex items-center gap-2 text-[10px] font-medium text-[var(--text-secondary)]">
            Metric
            <select
              aria-label="Campaign trend metric"
              value={metricKey}
              onChange={(event) => {
                const next = event.currentTarget.value;
                if (metrics.some(({ key }) => key === next)) setMetricKey(next as MetricKey);
              }}
              className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {metrics.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {view === "monthly" && (
            <label className="flex items-center gap-2 text-[10px] font-medium text-[var(--text-secondary)]">
              Month
              <select
                aria-label="Campaign trend month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.currentTarget.value)}
                className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">All months</option>
                {months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
              </select>
            </label>
          )}
        </div>
      </header>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Campaign trend date view">
        {([
          ["range", "Date range"],
          ["monthly", "Monthly"],
          ["comparison", "Period A vs Period B"],
        ] as Array<[ViewMode, string]>).map(([mode, label]) => (
          <button
            type="button"
            key={mode}
            aria-pressed={view === mode}
            onClick={() => {
              setView(mode);
              setActiveIndex(null);
            }}
            className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${
              view === mode
                ? "border-[var(--accent-primary)] bg-[var(--surface-selected)] text-[var(--text-primary)]"
                : "border-[var(--border-color)] text-[var(--text-secondary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-3 sm:p-4">
        {loading && <p role="status" className="mb-2 text-xs text-[var(--text-secondary)]">Loading filtered campaign data…</p>}
        {error && <p role="alert" className="mb-2 text-xs text-[var(--accent-error)]">{error}</p>}
        {selectedPoint && (
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] text-[var(--text-secondary)]">{metric.label} · {selectedPoint.label}</p>
              <p className="mt-1 truncate font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {pointFormatter(selectedPoint.value)}
              </p>
            </div>
            {change !== null && (
              <p className={`text-xs font-semibold ${points[0].value >= points[1].value ? "text-[var(--accent-primary)]" : "text-[var(--accent-error)]"}`}>
                {points[0].value >= points[1].value ? "▲" : "▼"} {change > 0 ? "+" : ""}{change.toFixed(2)}%
              </p>
            )}
          </div>
        )}
        {points.length > 0 ? (
          <div className="hover-trace-chart-scroll">
            <svg
              viewBox={`0 0 ${chartWidth} 282`}
              role="img"
              aria-label={`${metric.label} ${view === "comparison" ? "Period A versus Period B" : view === "monthly" ? "by month" : "by date"}`}
              className="hover-trace-chart"
              style={{ width: "100%", height: 282 }}
            >
              {yTicks.map((value, index) => {
                const y = plotTop + (plotHeight * index) / 4;
                return (
                  <g key={value}>
                    <line
                      x1={plotLeft}
                      x2={chartWidth - plotRight}
                      y1={y}
                      y2={y}
                      stroke="var(--border-color)"
                      strokeDasharray={index === 4 ? undefined : "3 5"}
                    />
                    <text
                      x={plotLeft - 10}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--text-secondary)"
                      fontSize="10"
                    >
                      {formatAxisValue(value)}
                    </text>
                  </g>
                );
              })}
              <line x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} stroke="var(--text-secondary)" strokeOpacity="0.7" />
              <line x1={plotLeft} x2={chartWidth - plotRight} y1={plotBottom} y2={plotBottom} stroke="var(--text-secondary)" strokeOpacity="0.7" />
              <text
                x="18"
                y={plotTop + plotHeight / 2}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                transform={`rotate(-90 18 ${plotTop + plotHeight / 2})`}
              >
                {yAxisLabel}
              </text>
              {points.map((point, index) => {
                const slot = plotWidth / points.length;
                const barWidth = Math.min(34, slot * 0.66);
                const x = plotLeft + slot * index + (slot - barWidth) / 2;
                const barHeight = (point.value / maximum) * plotHeight;
                const y = plotBottom - barHeight;
                const isActive = index === (activeIndex ?? points.indexOf(highestPoint!));
                return (
                  <g
                    key={`${point.label}-${index}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${point.label}: ${pointFormatter(point.value)}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() => setActiveIndex(null)}
                    onClick={() => setActiveIndex(index)}
                    className="cursor-pointer outline-none"
                  >
                    <rect
                      x={plotLeft + slot * index}
                      y={plotTop}
                      width={slot}
                      height={plotHeight}
                      fill="transparent"
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={Math.max(0, barHeight)}
                      rx="4"
                      fill="var(--accent-primary)"
                      opacity={isActive ? 1 : 0.28}
                      className="hover-trace-bar"
                    />
                    <line x1={x + barWidth / 2} x2={x + barWidth / 2} y1={plotBottom} y2={plotBottom + 4} stroke="var(--text-secondary)" strokeOpacity="0.7" />
                    {(index % xLabelInterval === 0 || index === points.length - 1) && (
                      <text
                        x={x + barWidth / 2}
                        y={plotBottom + 17}
                        textAnchor="middle"
                        fill="var(--text-secondary)"
                        fontSize={points.length > 18 ? "8" : "9"}
                      >
                        {formatPointAxisLabel(point)}
                      </text>
                    )}
                    <title>{`${point.label}: ${pointFormatter(point.value)}`}</title>
                  </g>
                );
              })}
              <text
                x={plotLeft + plotWidth / 2}
                y="274"
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                fontWeight="600"
              >
                {xAxisLabel}
              </text>
            </svg>
          </div>
        ) : (
          <p className="grid min-h-40 place-items-center text-xs text-[var(--text-secondary)]">
            No data matches this view and the active homepage filters.
          </p>
        )}
      </div>
    </section>
  );
}

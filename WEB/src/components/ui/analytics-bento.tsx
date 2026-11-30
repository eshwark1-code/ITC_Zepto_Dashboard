import * as React from "react";

type AnalyticsMetric = {
  date: string;
  category: string;
  revenue: number;
  spend: number;
  orders: number;
  clicks: number;
  impressions: number;
};

type DateRange = { from: string; to: string };
type MetricKey = "revenue" | "spend" | "clicks" | "orders" | "ctr" | "cpc" | "cvr" | "roas" | "aov";
type TimeWindow = { label: string; range: DateRange };
type CategoryTotals = Omit<AnalyticsMetric, "date" | "category">;

const categoryMetrics: Array<{ key: MetricKey; label: string; description: string }> = [
  { key: "revenue", label: "Sales", description: "Sales (revenue)" },
  { key: "spend", label: "Spend", description: "Ad spend" },
  { key: "clicks", label: "Clicks", description: "Clicks" },
  { key: "orders", label: "Orders", description: "Orders" },
  { key: "ctr", label: "CTR", description: "Click-through rate · clicks ÷ impressions" },
  { key: "cpc", label: "CPC", description: "Cost per click · spend ÷ clicks" },
  { key: "cvr", label: "CVR", description: "Conversion rate · orders ÷ clicks" },
  { key: "roas", label: "ROAS", description: "Return on ad spend · revenue ÷ spend" },
  { key: "aov", label: "AOV", description: "Average order value · revenue ÷ orders" },
];

interface AnalyticsBentoProps {
  data: AnalyticsMetric[];
  history: AnalyticsMetric[];
  period: DateRange;
  filterContext: string;
  loading: boolean;
  error: string | null;
  formatCurrency: (value: number, compact?: boolean) => string;
  formatNumber: (value: number) => string;
}

const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const categoryColors = ["#2997ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff453a", "#64d2ff", "#ac8e68"];

function dayOffset(value: string, offset: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function formatDay(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function rangeLabel(range: DateRange) {
  if (!range.from || !range.to) return "Dates unavailable";
  return range.from === range.to
    ? formatDay(range.from)
    : `${formatDay(range.from)} – ${formatDay(range.to)}`;
}

function totals(rows: AnalyticsMetric[]) {
  return rows.reduce((result, row) => ({
    revenue: result.revenue + row.revenue,
    spend: result.spend + row.spend,
    orders: result.orders + row.orders,
    clicks: result.clicks + row.clicks,
    impressions: result.impressions + row.impressions,
  }), { revenue: 0, spend: 0, orders: 0, clicks: 0, impressions: 0 });
}

function rangeTotals(rows: AnalyticsMetric[], range: DateRange) {
  return totals(rows.filter((row) => row.date >= range.from && row.date <= range.to));
}

function categoryMetricValue(value: CategoryTotals, metric: MetricKey): number | null {
  switch (metric) {
    case "revenue": return value.revenue;
    case "spend": return value.spend;
    case "clicks": return value.clicks;
    case "orders": return value.orders;
    case "ctr": return value.impressions > 0 ? (value.clicks / value.impressions) * 100 : null;
    case "cpc": return value.clicks > 0 ? value.spend / value.clicks : null;
    case "cvr": return value.clicks > 0 ? (value.orders / value.clicks) * 100 : null;
    case "roas": return value.spend > 0 ? value.revenue / value.spend : null;
    case "aov": return value.orders > 0 ? value.revenue / value.orders : null;
  }
}

function formatCategoryMetric(
  value: number | null,
  metric: MetricKey,
  formatCurrency: AnalyticsBentoProps["formatCurrency"],
  formatNumber: AnalyticsBentoProps["formatNumber"],
) {
  if (value === null) return "—";
  switch (metric) {
    case "revenue":
    case "spend":
    case "cpc":
    case "aov":
      return formatCurrency(value, true);
    case "ctr":
    case "cvr":
      return `${value.toFixed(2)}%`;
    case "roas":
      return `${value.toFixed(2)}×`;
    case "clicks":
    case "orders":
      return formatNumber(value);
  }
}

function percentageChange(current: number, previous: number) {
  return previous === 0 ? null : ((current - previous) / previous) * 100;
}

function formatChange(value: number | null) {
  if (value === null) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function makeLine(values: number[], maximum: number, height = 150) {
  if (values.length === 0) return "";
  const range = maximum || 1;
  return values.map((value, index) => {
    const x = values.length === 1 ? 320 : 12 + (index / (values.length - 1)) * 616;
    const y = height - 12 - (value / range) * (height - 28);
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

function TrendChart({
  points,
  color,
  label,
  formatValue,
}: {
  points: Array<{ date: string; value: number }>;
  color: string;
  label: string;
  formatValue: (value: number) => string;
}) {
  if (points.length === 0) {
    return <p className="grid h-36 place-items-center text-xs text-[var(--text-secondary)]">No data for this date range.</p>;
  }
  const values = points.map(({ value }) => value);
  const maximum = Math.max(...values);
  const path = makeLine(values, maximum);
  return (
    <svg
      viewBox="0 0 640 150"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label} trend across ${values.length} days`}
      className="h-36 w-full overflow-visible"
    >
      {[0.25, 0.5, 0.75].map((position) => (
        <line key={position} x1="0" x2="640" y1={138 - position * 120} y2={138 - position * 120} stroke="var(--border-color)" strokeDasharray="3 5" />
      ))}
      <path d={`${path} L638,138 L12,138 Z`} fill={color} fillOpacity="0.11" />
      <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map(({ date, value }, index) => {
        const x = values.length === 1 ? 320 : 12 + (index / (values.length - 1)) * 616;
        const y = 150 - 12 - (value / (maximum || 1)) * 122;
        return <circle key={date} cx={x} cy={y} r="2.5" fill={color}><title>{`${formatDay(date)}: ${formatValue(value)}`}</title></circle>;
      })}
    </svg>
  );
}

export default function AnalyticsBento({
  data,
  history,
  period,
  filterContext,
  loading,
  error,
  formatCurrency,
  formatNumber,
}: AnalyticsBentoProps) {
  const [categoryMetric, setCategoryMetric] = React.useState<MetricKey>("revenue");
  const [selectedWindow, setSelectedWindow] = React.useState(2);
  const years = React.useMemo(
    () => [...new Set(history.map(({ date }) => Number(date.slice(0, 4))))].sort((a, b) => b - a),
    [history],
  );
  const [selectedYear, setSelectedYear] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (years.length > 0 && !years.includes(selectedYear ?? -1)) setSelectedYear(years[0]);
    if (years.length === 0) setSelectedYear(null);
  }, [selectedYear, years]);

  const activeRange = React.useMemo<DateRange>(() => {
    if (period.from && period.to) return period;
    const dates = data.map(({ date }) => date).sort();
    return { from: dates[0] ?? "", to: dates[dates.length - 1] ?? "" };
  }, [data, period]);
  const currentTotals = React.useMemo(() => totals(data), [data]);
  const dayCount = activeRange.from && activeRange.to
    ? Math.max(1, Math.round((Date.parse(`${activeRange.to}T00:00:00Z`) - Date.parse(`${activeRange.from}T00:00:00Z`)) / 86_400_000) + 1)
    : 1;
  const previousRange = activeRange.from && activeRange.to
    ? { from: dayOffset(activeRange.from, -dayCount), to: dayOffset(activeRange.from, -1) }
    : { from: "", to: "" };
  const previousTotals = React.useMemo(
    () => rangeTotals(history, previousRange),
    [history, previousRange.from, previousRange.to],
  );
  const revenueChange = percentageChange(currentTotals.revenue, previousTotals.revenue);
  const revenueSeries = React.useMemo(() => {
    const buckets = new Map<string, number>();
    for (const row of data) buckets.set(row.date, (buckets.get(row.date) ?? 0) + row.revenue);
    return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  const clicksSeries = React.useMemo(() => {
    const buckets = new Map<string, { clicks: number; impressions: number }>();
    for (const row of data) {
      const current = buckets.get(row.date) ?? { clicks: 0, impressions: 0 };
      buckets.set(row.date, {
        clicks: current.clicks + row.clicks,
        impressions: current.impressions + row.impressions,
      });
    }
    return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);

  const endDate = activeRange.to || activeRange.from;
  const selectedMonth = endDate.slice(0, 7);
  const monthStart = selectedMonth ? `${selectedMonth}-01` : "";
  const monthEnd = endDate;
  const last7Start = endDate ? dayOffset(endDate, -6) : "";
  const windows: TimeWindow[] = [
    { label: "Last 7 days", range: { from: last7Start, to: endDate } },
    { label: "Selected month", range: { from: monthStart, to: monthEnd } },
    { label: "Selected range", range: activeRange },
  ].map(({ label, range }) => ({
    label,
    range: {
      from: activeRange.from && range.from < activeRange.from ? activeRange.from : range.from,
      to: activeRange.to && range.to > activeRange.to ? activeRange.to : range.to,
    },
  }));
  const currentWindow = windows[selectedWindow] ?? windows[windows.length - 1];
  const previousWindowDays = currentWindow?.range.from && currentWindow.range.to
    ? Math.max(1, Math.round((Date.parse(`${currentWindow.range.to}T00:00:00Z`) - Date.parse(`${currentWindow.range.from}T00:00:00Z`)) / 86_400_000) + 1)
    : 1;
  const previousWindowRange = currentWindow?.range.from
    ? { from: dayOffset(currentWindow.range.from, -previousWindowDays), to: dayOffset(currentWindow.range.from, -1) }
    : { from: "", to: "" };
  const categoryTotals = React.useMemo(() => {
    const values = new Map<string, CategoryTotals>();
    for (const row of history) {
      if (row.date < currentWindow.range.from || row.date > currentWindow.range.to) continue;
      const category = row.category.trim() || "Unmapped";
      const current = values.get(category) ?? { revenue: 0, spend: 0, orders: 0, clicks: 0, impressions: 0 };
      values.set(category, {
        revenue: current.revenue + row.revenue,
        spend: current.spend + row.spend,
        orders: current.orders + row.orders,
        clicks: current.clicks + row.clicks,
        impressions: current.impressions + row.impressions,
      });
    }
    return [...values.entries()]
      .map(([category, value]) => ({ category, value, metricValue: categoryMetricValue(value, categoryMetric) }))
      .sort((left, right) => {
        if (left.metricValue === null) return right.metricValue === null ? left.category.localeCompare(right.category) : 1;
        if (right.metricValue === null) return -1;
        return right.metricValue - left.metricValue;
      });
  }, [categoryMetric, currentWindow.range.from, currentWindow.range.to, history]);
  const categoryCurrentValue = React.useMemo(
    () => categoryMetricValue(rangeTotals(history, currentWindow.range), categoryMetric),
    [categoryMetric, currentWindow.range.from, currentWindow.range.to, history],
  );
  const categoryPreviousValue = React.useMemo(
    () => categoryMetricValue(rangeTotals(history, previousWindowRange), categoryMetric),
    [history, previousWindowRange.from, previousWindowRange.to, categoryMetric],
  );
  const categoryChange = categoryCurrentValue === null || categoryPreviousValue === null
    ? null
    : percentageChange(categoryCurrentValue, categoryPreviousValue);
  const categoryMaximum = Math.max(0, ...categoryTotals.map(({ metricValue }) => metricValue ?? 0));
  const activeCategoryMetric = categoryMetrics.find(({ key }) => key === categoryMetric) ?? categoryMetrics[0];
  const seasonal = React.useMemo(() => {
    const monthsByYear = new Map<number, { sales: number[]; orders: number }>();
    for (const row of history) {
      const year = Number(row.date.slice(0, 4));
      const month = Number(row.date.slice(5, 7)) - 1;
      if (!Number.isInteger(year) || month < 0 || month > 11) continue;
      const values = monthsByYear.get(year) ?? { sales: Array(12).fill(0) as number[], orders: 0 };
      values.sales[month] += row.revenue;
      values.orders += row.orders;
      monthsByYear.set(year, values);
    }
    return monthsByYear;
  }, [history]);
  const yearValues = selectedYear === null ? undefined : seasonal.get(selectedYear);
  const yearSales = yearValues?.sales.reduce((sum, value) => sum + value, 0) ?? 0;
  const monthsWithData = yearValues?.sales.filter((value) => value > 0).length ?? 0;
  const previousYearSales = selectedYear === null ? 0 : seasonal.get(selectedYear - 1)?.sales.reduce((sum, value) => sum + value, 0) ?? 0;
  const yearChange = percentageChange(yearSales, previousYearSales);
  const maxMonthSales = Math.max(1, ...(yearValues?.sales ?? []));
  const cardClass = "min-w-0 overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-5 text-[var(--text-primary)] sm:p-6";
  const mutedClass = "text-[var(--text-secondary)]";
  const monoClass = "font-mono tabular-nums tracking-tight";

  return (
    <section aria-labelledby="analytics-bento-title" className="analytics-bento">
      <header className="analytics-bento-heading mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Live analytics</p>
          <h2 id="analytics-bento-title" className="mt-1 text-xl font-bold tracking-tight">Power insights</h2>
        </div>
        <p className={`analytics-bento-filter-context text-xs ${mutedClass}`}>
          {filterContext} · {rangeLabel(activeRange)}
        </p>
      </header>
      {loading && <p role="status" className={`mb-3 text-xs ${mutedClass}`}>Loading insights from filtered campaign data…</p>}
      {error && <p role="alert" className="mb-3 text-xs text-[var(--accent-error)]">{error}</p>}
      <div className="analytics-bento-grid">
        <article className={`${cardClass} analytics-bento-revenue`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className={`text-sm ${mutedClass}`}>Revenue</p>
              <p className={`mt-2 text-3xl font-semibold sm:text-4xl ${monoClass}`}>{formatCurrency(currentTotals.revenue)}</p>
              <p className={`mt-2 text-xs ${mutedClass}`}>
                {formatChange(revenueChange)} vs previous {dayCount}-day period
              </p>
            </div>
            <span className="rounded-full bg-[var(--surface-selected)] px-2.5 py-1 text-[10px] font-semibold">
              {currentTotals.orders ? `${formatCurrency(currentTotals.revenue / currentTotals.orders)} AOV` : "AOV —"}
            </span>
          </div>
          <div className="mt-5">
            <TrendChart
              points={revenueSeries.map(([date, value]) => ({ date, value }))}
              color="var(--accent-primary)"
              label="Revenue"
              formatValue={(value) => formatCurrency(value)}
            />
            <div className={`mt-2 flex justify-between text-[10px] ${mutedClass}`}>
              <span>{activeRange.from ? formatDay(activeRange.from) : "—"}</span>
              <span>{activeRange.to ? formatDay(activeRange.to) : "—"}</span>
            </div>
          </div>
        </article>

        <article className={`${cardClass} analytics-bento-delivery`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className={`text-sm ${mutedClass}`}>Delivery trend</p>
              <p className={`mt-2 text-3xl font-semibold sm:text-4xl ${monoClass}`}>{formatNumber(currentTotals.clicks)} clicks</p>
              <p className={`mt-2 text-xs ${mutedClass}`}>{formatNumber(currentTotals.impressions)} impressions · selected range</p>
            </div>
            <div className="flex flex-wrap gap-3 text-[10px]">
              <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--accent-primary)]" />Clicks</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--accent-highlight)]" />Impressions</span>
            </div>
          </div>
          {clicksSeries.length > 0 ? (
            <svg viewBox="0 0 640 150" preserveAspectRatio="none" role="img" aria-label="Daily clicks and impressions trend" className="mt-5 h-36 w-full overflow-visible">
              {[0.25, 0.5, 0.75].map((position) => (
                <line key={position} x1="0" x2="640" y1={138 - position * 120} y2={138 - position * 120} stroke="var(--border-color)" strokeDasharray="3 5" />
              ))}
              <path d={makeLine(clicksSeries.map(([, value]) => value.clicks), Math.max(1, ...clicksSeries.map(([, value]) => value.clicks)))} fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinecap="round" />
              <path d={makeLine(clicksSeries.map(([, value]) => value.impressions), Math.max(1, ...clicksSeries.map(([, value]) => value.impressions)))} fill="none" stroke="var(--accent-highlight)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
            </svg>
          ) : <p className={`mt-5 grid h-36 place-items-center text-xs ${mutedClass}`}>No delivery data for this date range.</p>}
          <p className={`mt-2 text-[10px] ${mutedClass}`}>Each line is scaled independently to show its daily trend.</p>
        </article>

        <article className={`${cardClass} analytics-bento-category`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">Category performance</h3>
              <p className={`mt-1 text-xs ${mutedClass}`}>{rangeLabel(currentWindow?.range ?? activeRange)}</p>
            </div>
            <div className="category-metric-picker" role="group" aria-label="Category performance metric">
              <span className={`category-metric-caption ${mutedClass}`}>Metric</span>
              <div className="category-metric-options">
              {categoryMetrics.map(({ key, label, description }) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={categoryMetric === key}
                  aria-label={`Rank categories by ${description}`}
                  onClick={() => setCategoryMetric(key)}
                  className={`category-metric-option ${categoryMetric === key ? "is-selected" : ""}`}
                >
                  {label}
                </button>
              ))}
              </div>
            </div>
          </div>
          <p className={`mt-3 text-[10px] ${mutedClass}`}>Ranked by {activeCategoryMetric.description}. Rates use category totals, not averages.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {windows.map((window, index) => (
              <button
                type="button"
                key={`${window.label}-${window.range.from}-${window.range.to}`}
                aria-pressed={selectedWindow === index}
                onClick={() => setSelectedWindow(index)}
                title={rangeLabel(window.range)}
                className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${selectedWindow === index ? "border-[var(--accent-primary)] bg-[var(--surface-selected)] text-[var(--text-primary)]" : `border-[var(--border-color)] ${mutedClass}`}`}
              >
                {window.label}
              </button>
            ))}
            <span className={`self-center text-[10px] ${mutedClass}`}>
              {formatChange(categoryChange)} vs previous equal-length window
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {categoryTotals.length > 0 ? categoryTotals.slice(0, 7).map(({ category, metricValue }, index) => (
              <div key={category} className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,2fr)_auto] items-center gap-3" title={`${category}: ${formatCategoryMetric(metricValue, categoryMetric, formatCurrency, formatNumber)}`}>
                <span className="truncate text-xs font-medium" title={category}>{category}</span>
                <span className="h-2 overflow-hidden rounded-full bg-[var(--surface-selected)]">
                  <span className="block h-full rounded-full" style={{
                    width: `${metricValue !== null && categoryMaximum > 0 ? (metricValue / categoryMaximum) * 100 : 0}%`,
                    backgroundColor: categoryColors[index % categoryColors.length],
                  }} />
                </span>
                <span className={`text-right text-xs ${monoClass}`}>{formatCategoryMetric(metricValue, categoryMetric, formatCurrency, formatNumber)}</span>
              </div>
            )) : <p className={`py-8 text-center text-xs ${mutedClass}`}>No category data matches this period and the active filters.</p>}
          </div>
        </article>

        <article className={`${cardClass} analytics-bento-seasonality`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">Sales seasonality</h3>
              <p className={`mt-1 text-xs ${mutedClass}`}>Monthly revenue from filtered history</p>
            </div>
            {years.length > 0 && (
              <div className="flex gap-1" aria-label="Seasonality year">
                {years.slice(0, 4).map((year) => (
                  <button
                    type="button"
                    key={year}
                    aria-pressed={selectedYear === year}
                    onClick={() => setSelectedYear(year)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold ${selectedYear === year ? "bg-[var(--surface-selected)] text-[var(--text-primary)]" : mutedClass}`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            )}
          </div>
          {yearValues ? (
            <>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <p className={`text-[10px] ${mutedClass}`}>Year-to-date revenue</p>
                  <p className={`mt-1 text-xl font-semibold ${monoClass}`}>{formatCurrency(yearSales, true)}</p>
                </div>
                <p className={`text-right text-[10px] ${mutedClass}`}>
                  {yearChange === null ? "No prior-year data" : `${formatChange(yearChange)} vs ${selectedYear ? selectedYear - 1 : "previous year"}`}
                  {" · "}{formatNumber(yearValues.orders)} orders
                </p>
              </div>
              <div className="mt-5 grid h-36 grid-cols-12 items-end gap-1.5" role="img" aria-label={`Monthly sales for ${selectedYear}`}>
                {yearValues.sales.map((value, index) => (
                  <div key={index} className="flex h-full flex-col items-center justify-end gap-1" title={`${monthLabels[index]} ${selectedYear}: ${formatCurrency(value)}`}>
                    <span className="w-full rounded-t-sm bg-[var(--accent-primary)]" style={{ height: `${value ? Math.max(3, (value / maxMonthSales) * 100) : 0}%`, opacity: value ? 0.85 : 0.12 }} />
                    <span className={`text-[8px] sm:text-[9px] ${mutedClass}`}>{monthLabels[index]}</span>
                  </div>
                ))}
              </div>
              <p className={`mt-2 text-[10px] ${mutedClass}`}>
                Monthly average · {formatCurrency(monthsWithData ? yearSales / monthsWithData : 0, true)} across {monthsWithData} months with data
              </p>
            </>
          ) : (
            <p className={`grid h-52 place-items-center text-xs ${mutedClass}`}>No historical data for seasonality.</p>
          )}
        </article>
      </div>
    </section>
  );
}

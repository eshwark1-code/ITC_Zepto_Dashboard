import * as React from "react";

export type PeriodComparisonMetricKey =
  | "spend"
  | "impressions"
  | "clicks"
  | "revenue"
  | "orders"
  | "sameSkuOrders"
  | "otherSkuOrders"
  | "ctr"
  | "cpc"
  | "cvr"
  | "roas"
  | "acos"
  | "roi"
  | "aov";

export interface PeriodComparisonDataRow {
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  revenue: number;
  orders: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
}

export interface PeriodComparisonMetric {
  key: PeriodComparisonMetricKey;
  label: string;
  format: "currency" | "number" | "percent" | "ratio";
}

export interface PeriodComparisonRange {
  from: string;
  to: string;
}

interface PeriodComparisonMatrixProps {
  title: string;
  description: string;
  rows: PeriodComparisonDataRow[];
  metrics: PeriodComparisonMetric[];
  periodA: PeriodComparisonRange;
  periodB: PeriodComparisonRange;
  loading: boolean;
  error: string | null;
  formatCurrency: (value: number) => string;
  formatNumber: (value: number) => string;
  preferences: PeriodComparisonPreferences;
  onPreferencesChange: (preferences: PeriodComparisonPreferences) => void;
  onMetricSelect?: (metric: PeriodComparisonMetricKey) => void;
}

type ComparisonValue = {
  metric: PeriodComparisonMetric;
  valueA: number | null;
  valueB: number | null;
  difference: number | null;
  percentChange: number | null;
};

export interface PeriodComparisonPreferences {
  visibleMetrics: PeriodComparisonMetricKey[];
  selectedMetric: PeriodComparisonMetricKey;
  sortKey: "metric" | "change";
  sortDirection: "asc" | "desc";
}

function totalsForPeriod(
  rows: PeriodComparisonDataRow[],
  period: PeriodComparisonRange,
) {
  return rows.reduce((total, row) => {
    if (row.date < period.from || row.date > period.to) return total;
    return {
      spend: total.spend + row.spend,
      impressions: total.impressions + row.impressions,
      clicks: total.clicks + row.clicks,
      revenue: total.revenue + row.revenue,
      orders: total.orders + row.orders,
      sameSkuOrders: total.sameSkuOrders + row.sameSkuOrders,
      otherSkuOrders: total.otherSkuOrders + row.otherSkuOrders,
    };
  }, {
    spend: 0,
    impressions: 0,
    clicks: 0,
    revenue: 0,
    orders: 0,
    sameSkuOrders: 0,
    otherSkuOrders: 0,
  });
}

function metricValue(
  totals: ReturnType<typeof totalsForPeriod>,
  key: PeriodComparisonMetricKey,
): number | null {
  if (key === "ctr") return totals.impressions > 0 ? totals.clicks / totals.impressions : null;
  if (key === "cpc") return totals.clicks > 0 ? totals.spend / totals.clicks : null;
  if (key === "cvr") return totals.clicks > 0 ? totals.orders / totals.clicks : null;
  if (key === "roas") return totals.spend > 0 ? totals.revenue / totals.spend : null;
  if (key === "acos") return totals.revenue > 0 ? totals.spend / totals.revenue : null;
  if (key === "roi") return totals.spend > 0 ? (totals.revenue - totals.spend) / totals.spend : null;
  if (key === "aov") return totals.orders > 0 ? totals.revenue / totals.orders : null;
  return totals[key];
}

export function PeriodComparisonMatrix({
  title,
  description,
  rows,
  metrics,
  periodA,
  periodB,
  loading,
  error,
  formatCurrency,
  formatNumber,
  preferences,
  onPreferencesChange,
  onMetricSelect,
}: PeriodComparisonMatrixProps) {
  const { visibleMetrics, selectedMetric, sortKey, sortDirection } = preferences;

  const comparisonValues = React.useMemo<ComparisonValue[]>(() => {
    const totalsA = totalsForPeriod(rows, periodA);
    const totalsB = totalsForPeriod(rows, periodB);
    return metrics
      .filter(({ key }) => visibleMetrics.includes(key))
      .map((metric) => {
        const valueA = metricValue(totalsA, metric.key);
        const valueB = metricValue(totalsB, metric.key);
        const difference = valueA === null || valueB === null ? null : valueA - valueB;
        return {
          metric,
          valueA,
          valueB,
          difference,
          percentChange: difference === null || valueB === null || valueB === 0
            ? null
            : (difference / valueB) * 100,
        };
      })
      .sort((left, right) => {
        const order = sortKey === "metric"
          ? left.metric.label.localeCompare(right.metric.label)
          : left.percentChange === null
            ? right.percentChange === null ? 0 : 1
            : right.percentChange === null ? -1 : left.percentChange - right.percentChange;
        if (sortKey === "change" && (left.percentChange === null || right.percentChange === null)) {
          return order;
        }
        return sortDirection === "asc" ? order : -order;
      });
  }, [metrics, periodA, periodB, rows, sortDirection, sortKey, visibleMetrics]);

  const selected = comparisonValues.find(({ metric }) => metric.key === selectedMetric);
  const formatValue = (value: number | null, metric: PeriodComparisonMetric) => {
    if (value === null) return "—";
    if (metric.format === "currency") return formatCurrency(value);
    if (metric.format === "percent") return `${(value * 100).toFixed(2)}%`;
    if (metric.format === "ratio") return `${value.toFixed(2)}×`;
    return formatNumber(value);
  };
  const formatDifference = (value: number | null, metric: PeriodComparisonMetric) =>
    value === null
      ? "—"
      : metric.format === "percent"
      ? `${(value * 100).toFixed(2)}%`
      : formatValue(value, metric);
  const changeColor = (difference: number | null, metric: PeriodComparisonMetric) => difference === null || difference === 0
    ? "text-[var(--text-secondary)]"
    : (difference > 0) !== (metric.key === "acos")
      ? "period-comparison-positive"
      : "period-comparison-negative";

  const toggleMetric = (metric: PeriodComparisonMetric) => {
    const next = visibleMetrics.includes(metric.key)
      ? visibleMetrics.filter((key) => key !== metric.key)
      : [...visibleMetrics, metric.key];
    const nextSelectedMetric = !next.includes(selectedMetric) && next[0] ? next[0] : selectedMetric;
    onPreferencesChange({ ...preferences, visibleMetrics: next, selectedMetric: nextSelectedMetric });
    if (nextSelectedMetric !== selectedMetric) onMetricSelect?.(nextSelectedMetric);
  };

  const selectMetric = (metric: PeriodComparisonMetricKey) => {
    onPreferencesChange({ ...preferences, selectedMetric: metric });
    onMetricSelect?.(metric);
  };

  const updateSort = (nextKey: "metric" | "change") => {
    const sameSort = sortKey === nextKey;
    onPreferencesChange({
      ...preferences,
      sortKey: nextKey,
      sortDirection: sameSort
        ? sortDirection === "asc" ? "desc" : "asc"
        : nextKey === "change" ? "desc" : "asc",
    });
  };

  return (
    <article className="panel min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Period comparison</p>
          <h2 className="mt-2 text-lg font-bold tracking-tight">{title}</h2>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{description}</p>
        </div>
        {selected && (
          <div className="min-w-[155px] rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-3 py-2">
            <p
              className="text-[10px] text-[var(--text-secondary)]"
              title={`${selected.metric.label}: Period A compared with Period B`}
            >
              Focused · {selected.metric.label} · A vs B
            </p>
            <p className={`mt-1 text-sm font-bold tabular-nums ${changeColor(selected.difference, selected.metric)}`}>
              {selected.difference === null ? "" : selected.difference > 0 ? "▲ " : selected.difference < 0 ? "▼ " : "• "}
              {selected.difference === null
                ? "—"
                : selected.difference === 0
                ? formatDifference(0, selected.metric)
                : `${selected.difference > 0 ? "+" : "−"}${formatDifference(Math.abs(selected.difference), selected.metric)}`}
            </p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {selected.percentChange === null
                ? "— · Period B is zero"
                : `${selected.percentChange > 0 ? "+" : ""}${selected.percentChange.toFixed(2)}%`}
            </p>
          </div>
        )}
      </header>

      <fieldset className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-0 p-0">
        <legend className="sr-only">Metrics shown in {title}</legend>
        {metrics.map((metric) => (
          <label key={metric.key} className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={visibleMetrics.includes(metric.key)}
              onChange={() => toggleMetric(metric)}
              className="accent-[var(--accent-primary)]"
            />
            {metric.label}
          </label>
        ))}
      </fieldset>

      {loading ? (
        <p role="status" className="mt-5 rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
          Loading campaign metrics…
        </p>
      ) : error ? (
        <p role="alert" className="mt-5 rounded-xl border border-[var(--accent-error)]/40 bg-[var(--surface-raised)] p-4 text-sm text-[var(--accent-error)]">
          {error}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-5 rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
          No campaign data matches the current filters.
        </p>
      ) : comparisonValues.length === 0 ? (
        <p className="mt-5 rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
          Select at least one metric to display.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-color)]">
          <table className="data-table min-w-[620px]">
            <thead>
              <tr>
                <th scope="col">
                  <button type="button" onClick={() => updateSort("metric")} className="font-semibold">
                    Metric {sortKey === "metric" ? (sortDirection === "asc" ? "↑" : "↓") : ""}
                  </button>
                </th>
                <th scope="col">Period A</th>
                <th scope="col">Period B</th>
                <th scope="col">Difference</th>
                <th scope="col">
                  <button type="button" onClick={() => updateSort("change")} className="font-semibold">
                    % change {sortKey === "change" ? (sortDirection === "asc" ? "↑" : "↓") : ""}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {comparisonValues.map(({ metric, valueA, valueB, difference, percentChange }) => (
                <tr
                  key={metric.key}
                  tabIndex={0}
                  aria-selected={selectedMetric === metric.key}
                  onClick={() => selectMetric(metric.key)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectMetric(metric.key);
                    }
                  }}
                  className={`cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
                    selectedMetric === metric.key ? "bg-[var(--surface-selected)]" : ""
                  }`}
                >
                  <th scope="row" className="font-semibold">{metric.label}</th>
                  <td title={`Period A: ${formatValue(valueA, metric)}`}>{formatValue(valueA, metric)}</td>
                  <td title={`Period B: ${formatValue(valueB, metric)}`}>{formatValue(valueB, metric)}</td>
                  <td className={changeColor(difference, metric)} title={difference === null ? "Difference is unavailable because a derived metric has no denominator." : `Difference: ${difference}`}>
                    {difference === null ? "" : difference > 0 ? "▲ +" : difference < 0 ? "▼ −" : "• "}
                    {formatDifference(difference === null ? null : Math.abs(difference), metric)}
                  </td>
                  <td
                    className={changeColor(difference, metric)}
                    title={percentChange === null ? "Percentage change is unavailable because Period B is zero." : `${percentChange.toFixed(2)}% · Period A compared with Period B`}
                  >
                    {percentChange === null
                      ? "—"
                      : `${difference !== null && difference > 0 ? "▲ +" : difference !== null && difference < 0 ? "▼ " : "• "}${percentChange.toFixed(2)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

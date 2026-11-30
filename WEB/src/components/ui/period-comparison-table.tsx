import * as React from "react";

type MetricKey =
  | "spend"
  | "revenue"
  | "impressions"
  | "clicks"
  | "orders"
  | "aov"
  | "ctr"
  | "cvr"
  | "cpc";
type MetricKind = "currency" | "count" | "percent";
type SortKey = "label" | "percentChange";

interface PeriodTotals {
  spend: number;
  revenue: number;
  impressions: number;
  clicks: number;
  orders: number;
}

interface MetricDefinition {
  key: MetricKey;
  label: string;
  kind: MetricKind;
  lowerIsBetter?: boolean;
}

interface PeriodComparisonTableProps {
  periodA: PeriodTotals;
  periodB: PeriodTotals;
  formatCurrency: (value: number) => string;
  formatNumber: (value: number) => string;
}

const metrics: MetricDefinition[] = [
  { key: "spend", label: "Spend", kind: "currency" },
  { key: "revenue", label: "Revenue", kind: "currency" },
  { key: "impressions", label: "Impressions", kind: "count" },
  { key: "clicks", label: "Clicks", kind: "count" },
  { key: "orders", label: "Orders", kind: "count" },
  { key: "aov", label: "AOV", kind: "currency" },
  { key: "ctr", label: "CTR", kind: "percent" },
  { key: "cvr", label: "CVR", kind: "percent" },
  { key: "cpc", label: "CPC", kind: "currency", lowerIsBetter: true },
];

type DerivedMetrics = Record<MetricKey, number | null>;

function derive(totals: PeriodTotals): DerivedMetrics {
  const divide = (numerator: number, denominator: number) =>
    denominator > 0 ? numerator / denominator : null;

  return {
    spend: totals.spend,
    revenue: totals.revenue,
    impressions: totals.impressions,
    clicks: totals.clicks,
    orders: totals.orders,
    aov: divide(totals.revenue, totals.orders),
    ctr: divide(totals.clicks, totals.impressions),
    cvr: divide(totals.orders, totals.clicks),
    cpc: divide(totals.spend, totals.clicks),
  };
}

function formatValue(
  value: number | null,
  kind: MetricKind,
  formatCurrency: (value: number) => string,
  formatNumber: (value: number) => string,
): string {
  if (value === null) return "—";
  if (kind === "currency") return formatCurrency(value);
  if (kind === "percent") return `${(value * 100).toFixed(2)}%`;
  return formatNumber(value);
}

export default function PeriodComparisonTable({
  periodA,
  periodB,
  formatCurrency,
  formatNumber,
}: PeriodComparisonTableProps) {
  const [visibleMetrics, setVisibleMetrics] = React.useState<MetricKey[]>(
    () => metrics.map(({ key }) => key),
  );
  const [sortKey, setSortKey] = React.useState<SortKey>("label");
  const [sortDirection, setSortDirection] = React.useState<"asc" | "desc">("asc");

  const valuesA = React.useMemo(() => derive(periodA), [periodA]);
  const valuesB = React.useMemo(() => derive(periodB), [periodB]);
  const rows = React.useMemo(() => metrics
    .filter((metric) => visibleMetrics.includes(metric.key))
    .map((metric) => {
      const valueA = valuesA[metric.key];
      const valueB = valuesB[metric.key];
      const difference = valueA === null || valueB === null ? null : valueA - valueB;
      const percentChange = valueA === null || valueB === null || valueB === 0
        ? null
        : ((valueA - valueB) / valueB) * 100;
      return { ...metric, valueA, valueB, difference, percentChange };
    })
    .sort((left, right) => {
      const direction = sortDirection === "asc" ? 1 : -1;
      if (sortKey === "label") return left.label.localeCompare(right.label) * direction;
      if (left.percentChange === null || right.percentChange === null) {
        if (left.percentChange === right.percentChange) return 0;
        return left.percentChange === null ? 1 : -1;
      }
      return (left.percentChange - right.percentChange) * direction;
    }), [sortDirection, sortKey, valuesA, valuesB, visibleMetrics]);

  const toggleMetric = (key: MetricKey) => {
    setVisibleMetrics((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const toggleSort = (key: SortKey) => {
    setSortDirection((current) => sortKey === key && current === "asc" ? "desc" : "asc");
    setSortKey(key);
  };

  return (
    <div>
      <fieldset className="mb-4 flex flex-wrap gap-x-4 gap-y-2 border-0 p-0">
        <legend className="sr-only">Metrics displayed in the period comparison</legend>
        {metrics.map((metric) => (
          <label key={metric.key} className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={visibleMetrics.includes(metric.key)}
              onChange={() => toggleMetric(metric.key)}
              className="accent-[var(--accent-primary)]"
            />
            {metric.label}
          </label>
        ))}
      </fieldset>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-color)] bg-[var(--surface)]">
        <table className="data-table min-w-[650px]">
          <thead>
            <tr>
              <th scope="col">
                <button type="button" className="table-sort-button" onClick={() => toggleSort("label")}>
                  Metric {sortKey === "label" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </th>
              <th scope="col">Period A</th>
              <th scope="col">Period B</th>
              <th scope="col">Difference</th>
              <th scope="col">
                <button type="button" className="table-sort-button" onClick={() => toggleSort("percentChange")}>
                  % change {sortKey === "percentChange" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-[var(--text-secondary)]">
                  Select at least one metric.
                </td>
              </tr>
            ) : rows.map((row) => {
              const direction = row.difference === null || row.difference === 0
                ? "flat"
                : row.difference > 0 ? "up" : "down";
              const positive = direction !== "flat" &&
                (row.lowerIsBetter ? direction === "down" : direction === "up");
              const tone = direction === "flat"
                ? "text-[var(--text-secondary)]"
                : positive
                  ? "period-comparison-positive"
                  : "period-comparison-negative";
              const arrow = direction === "up" ? "▲" : direction === "down" ? "▼" : "•";
              const differenceText = row.difference === null
                ? "—"
                : row.kind === "percent"
                  ? `${row.difference > 0 ? "+" : row.difference < 0 ? "−" : ""}${Math.abs(row.difference * 100).toFixed(2)}%`
                  : `${row.difference > 0 ? "+" : row.difference < 0 ? "−" : ""}${formatValue(
                    Math.abs(row.difference),
                    row.kind,
                    formatCurrency,
                    formatNumber,
                  )}`;

              return (
                <tr key={row.key}>
                  <th scope="row" className="font-semibold text-[var(--text-primary)]">{row.label}</th>
                  <td className="text-[var(--text-secondary)]" title={`Period A: ${formatValue(row.valueA, row.kind, formatCurrency, formatNumber)}`}>
                    {formatValue(row.valueA, row.kind, formatCurrency, formatNumber)}
                  </td>
                  <td className="text-[var(--text-secondary)]" title={`Period B: ${formatValue(row.valueB, row.kind, formatCurrency, formatNumber)}`}>
                    {formatValue(row.valueB, row.kind, formatCurrency, formatNumber)}
                  </td>
                  <td className={tone} title={row.difference === null ? "Difference is unavailable because one period has no denominator." : `Difference: ${row.difference}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="text-[10px]">{arrow}</span>
                      {differenceText}
                    </span>
                  </td>
                  <td
                    className={tone}
                    title={row.percentChange === null ? "Percentage change is unavailable because Period B is zero or a metric denominator is missing." : `${row.percentChange.toFixed(2)}% · Period A compared with Period B`}
                  >
                    {row.percentChange === null
                      ? "—"
                      : (
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden="true" className="text-[10px]">{arrow}</span>
                          {`${row.percentChange > 0 ? "+" : row.percentChange < 0 ? "−" : ""}${Math.abs(row.percentChange).toFixed(2)}%`}
                        </span>
                      )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import * as React from "react";
import { IconArrowLeft, IconKey, IconPackage, IconRefresh, IconSearch } from "@tabler/icons-react";

type ReportKind = "product" | "keyword";
type ReportRange = { from: string; to: string };
type ReportRow = {
  date: string;
  adType: "PLA" | "PCA";
  brandName: string;
  category: string;
  city: string;
  bcg: string;
  name: string;
  matchType?: string;
  campaignName?: string;
  campaigns: number;
  atc: number;
  impressions: number;
  clicks: number;
  orders: number;
  revenue: number;
  spend: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
};
type ReportColumnKey =
  | "name" | "matchType" | "brandName" | "adType" | "category" | "campaignName" | "city" | "bcg" | "date"
  | "campaigns" | "atc" | "impressions" | "clicks" | "sameSkuOrders" | "otherSkuOrders" | "orders"
  | "cpc" | "aov" | "roi" | "ctr" | "cvr" | "roas" | "acos" | "spend" | "revenue";
type Totals = { spend: number; revenue: number; orders: number; clicks: number; impressions: number; roas: number | null; acos: number | null };

const reportColumns: Array<{ key: ReportColumnKey; label: string }> = [
  { key: "name", label: "Name" },
  { key: "matchType", label: "Match type" },
  { key: "brandName", label: "Brand" },
  { key: "adType", label: "Ad format" },
  { key: "category", label: "Category" },
  { key: "campaignName", label: "Campaign name" },
  { key: "city", label: "City" },
  { key: "bcg", label: "BCG" },
  { key: "date", label: "Date / period" },
  { key: "campaigns", label: "Campaign count" },
  { key: "atc", label: "ATC" },
  { key: "impressions", label: "Impressions" },
  { key: "clicks", label: "Clicks" },
  { key: "sameSkuOrders", label: "Same SKU orders" },
  { key: "otherSkuOrders", label: "Other SKU orders" },
  { key: "orders", label: "Orders" },
  { key: "cpc", label: "CPC" },
  { key: "aov", label: "AOV" },
  { key: "roi", label: "ROI" },
  { key: "ctr", label: "CTR" },
  { key: "cvr", label: "CVR" },
  { key: "roas", label: "ROAS" },
  { key: "acos", label: "ACOS" },
  { key: "spend", label: "Spend" },
  { key: "revenue", label: "Revenue" },
];
const reportColumnOrderStorageKey = (kind: ReportKind) => `itc-zepto-${kind}-report-column-order-v1`;

function readReportColumnOrder(kind: ReportKind): ReportColumnKey[] {
  const defaults = reportColumns
    .map(({ key }) => key)
    .filter((key) => kind === "keyword" || (key !== "matchType" && key !== "campaignName"));
  try {
    const raw = window.localStorage.getItem(reportColumnOrderStorageKey(kind));
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((key): key is ReportColumnKey =>
      typeof key === "string" && reportColumns.some((column) => column.key === key),
    )) return defaults;
    const order = parsed.filter((key) => defaults.includes(key));
    for (const [index, key] of defaults.entries()) {
      if (!order.includes(key)) order.splice(index, 0, key);
    }
    return order;
  } catch {
    return defaults;
  }
}

type Props = {
  kind: ReportKind;
  period: ReportRange;
  comparisonPeriod: ReportRange;
  selectedBrand: string[] | null;
  selectedCategory: string[] | null;
  selectedCity: string[] | null;
  selectedBcg: string[] | null;
  selectedType: "PLA" | "PCA" | "SD" | "All";
  onBack: () => void;
  controls?: React.ReactNode;
};

const reportTitles: Record<ReportKind, { title: string; eyebrow: string; description: string }> = {
  product: {
    title: "Product report",
    eyebrow: "Product performance",
    description: "Product-level delivery, revenue, orders, and spend across the selected campaign scope.",
  },
  keyword: {
    title: "Keyword report",
    eyebrow: "Keyword performance",
    description: "Keyword-level delivery and conversion performance across the selected campaign scope.",
  },
};

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number(value) || 0;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "Unmapped" : String(value);
}

function uniqueValues(values: string[]): string {
  return [...new Map(values.map((value) => [value.trim().toLocaleLowerCase(), value.trim()])).values()].join(" · ");
}

function parseRow(value: unknown, kind: ReportKind): ReportRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = asText(kind === "product" ? row.productName : row.keywordName).trim();
  const date = asText(row.date);
  if (!date || date === "Unmapped" || !name || name === "Unmapped") return null;
  return {
    date,
    adType: row.adType === "PCA" ? "PCA" : "PLA",
    brandName: asText(row.brandName),
    category: asText(row.category),
    city: asText(row.city),
    bcg: asText(row.bcg),
    name,
    matchType: kind === "keyword" ? asText(row.keywordMatchType) : undefined,
    campaignName: kind === "keyword" && typeof row.campaignName === "string" ? row.campaignName.trim() : undefined,
    campaigns: asNumber(row.campaigns),
    atc: asNumber(row.atc),
    impressions: asNumber(row.impressions),
    clicks: asNumber(row.clicks),
    orders: asNumber(row.orders),
    revenue: asNumber(row.revenue),
    spend: asNumber(row.spend),
    sameSkuOrders: asNumber(row.sameSkuOrders),
    otherSkuOrders: asNumber(row.otherSkuOrders),
  };
}

function includesSelection(value: string, selection: string[] | null): boolean {
  return selection === null || selection.includes(value);
}

function sumRows(list: ReportRow[]): Totals {
  const sums = list.reduce(
    (result, row) => ({
      spend: result.spend + row.spend,
      revenue: result.revenue + row.revenue,
      orders: result.orders + row.orders,
      clicks: result.clicks + row.clicks,
      impressions: result.impressions + row.impressions,
    }),
    { spend: 0, revenue: 0, orders: 0, clicks: 0, impressions: 0 },
  );
  return {
    ...sums,
    roas: sums.spend ? sums.revenue / sums.spend : null,
    acos: sums.revenue ? sums.spend / sums.revenue : null,
  };
}

function money(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function integer(value: number): string {
  return Math.round(value).toLocaleString("en-IN");
}

function roasText(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(2)}×`;
}

function acosText(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(2)}%`;
}

function inRange(date: string, range: ReportRange): boolean {
  return date >= range.from && date <= range.to;
}

function aggregateProducts(rows: ReportRow[], period: ReportRange): ReportRow[] {
  const grouped = new Map<string, ReportRow & { brands: string[]; categories: string[]; cities: string[]; bcgs: string[] }>();

  for (const row of rows) {
    const key = row.name.toLocaleLowerCase();
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        ...row,
        date: `${period.from} to ${period.to}`,
        brands: [row.brandName],
        categories: [row.category],
        cities: [row.city],
        bcgs: [row.bcg],
      });
      continue;
    }

    current.campaigns += row.campaigns;
    current.atc += row.atc;
    current.impressions += row.impressions;
    current.clicks += row.clicks;
    current.orders += row.orders;
    current.revenue += row.revenue;
    current.spend += row.spend;
    current.sameSkuOrders += row.sameSkuOrders;
    current.otherSkuOrders += row.otherSkuOrders;
    current.brands.push(row.brandName);
    current.categories.push(row.category);
    current.cities.push(row.city);
    current.bcgs.push(row.bcg);
  }

  return [...grouped.values()].map(({ brands, categories, cities, bcgs, ...row }) => ({
    ...row,
    brandName: uniqueValues(brands),
    category: uniqueValues(categories),
    city: uniqueValues(cities),
    bcg: uniqueValues(bcgs),
  }));
}

export default function ProductKeywordReport({
  kind,
  period,
  comparisonPeriod,
  selectedBrand,
  selectedCategory,
  selectedCity,
  selectedBcg,
  selectedType,
  onBack,
  controls,
}: Props) {
  const [rows, setRows] = React.useState<ReportRow[]>([]);
  const [query, setQuery] = React.useState("");
  const [selectedCampaigns, setSelectedCampaigns] = React.useState<Set<string>>(() => new Set());
  const [showCampaignColumn, setShowCampaignColumn] = React.useState(true);
  const [campaignFilterOpen, setCampaignFilterOpen] = React.useState(false);
  const [campaignFilterSearch, setCampaignFilterSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const loadedRowsKind = React.useRef<ReportKind | null>(null);
  const [columnOrders, setColumnOrders] = React.useState<Record<ReportKind, ReportColumnKey[]>>(() => ({
    product: readReportColumnOrder("product"),
    keyword: readReportColumnOrder("keyword"),
  }));
  const [sort, setSort] = React.useState<{ key: ReportColumnKey; direction: "asc" | "desc" }>({ key: "spend", direction: "desc" });
  const [draggedColumn, setDraggedColumn] = React.useState<ReportColumnKey | null>(null);
  const [openColumnMenu, setOpenColumnMenu] = React.useState<string | null>(null);
  const [selectedEntities, setSelectedEntities] = React.useState<Set<string>>(() => new Set());
  const columnOrder = columnOrders[kind];
  const copy = reportTitles[kind];

  React.useEffect(() => {
    setRows([]);
    loadedRowsKind.current = null;
    setSelectedEntities(new Set());
    setSelectedCampaigns(new Set());
    setShowCampaignColumn(true);
    setCampaignFilterOpen(false);
    setCampaignFilterSearch("");
    setSort({ key: "spend", direction: "desc" });
    setOpenColumnMenu(null);
  }, [kind]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(reportColumnOrderStorageKey(kind), JSON.stringify(columnOrder));
    } catch (saveError) {
      console.warn(`Could not save the ${kind} report column order.`, saveError);
    }
  }, [columnOrder, kind]);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      if (loadedRowsKind.current === kind) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        if (kind === "keyword") {
          const indexResponse = await fetch(`/data/keyword-report-index.json?v=${reloadKey}`, { cache: "no-store" });
          if (indexResponse.ok) {
            const indexPayload: unknown = await indexResponse.json();
            const dates = indexPayload && typeof indexPayload === "object" && "dates" in indexPayload && indexPayload.dates && typeof indexPayload.dates === "object"
              ? Object.keys(indexPayload.dates)
              : [];
            const hasDataForSelection = dates.some((date) => inRange(date, period) || inRange(date, comparisonPeriod));
            if (!hasDataForSelection) {
              if (active) setRows([]);
              return;
            }
          }
        }
        const response = await fetch(`/data/${kind}-report.json?v=${reloadKey}`, { cache: "no-store" });
        if (!response.ok) throw new Error(`Could not load the ${kind} report (${response.status}).`);
        const payload: unknown = await response.json();
        if (!Array.isArray(payload)) throw new Error(`The ${kind} report returned an invalid data format.`);
        const parsed = payload.map((item) => parseRow(item, kind)).filter((item): item is ReportRow => item !== null);
        if (active) {
          setRows(parsed);
          loadedRowsKind.current = kind;
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : `Could not load the ${kind} report.`);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [comparisonPeriod, kind, period, reloadKey]);

  // Campaign filters (brand, category, city, BCG, ad type) apply to both periods.
  const scopedRows = React.useMemo(
    () =>
      rows
        .filter((row) => selectedType === "All" || row.adType === selectedType)
        .filter((row) => includesSelection(row.brandName, selectedBrand))
        .filter((row) => includesSelection(row.category, selectedCategory))
        .filter((row) => includesSelection(row.city, selectedCity))
        .filter((row) => includesSelection(row.bcg, selectedBcg)),
    [rows, selectedBcg, selectedBrand, selectedCategory, selectedCity, selectedType],
  );

  const campaignOptions = React.useMemo(() => {
    if (kind !== "keyword") return [];
    return [...new Set(scopedRows.map((row) => row.campaignName).filter((name): name is string => Boolean(name && name !== "Unmapped")))]
      .sort((left, right) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" }));
  }, [kind, scopedRows]);
  const campaignFilteredRows = React.useMemo(
    () => kind !== "keyword" || selectedCampaigns.size === 0
      ? scopedRows
      : scopedRows.filter((row) => Boolean(row.campaignName && selectedCampaigns.has(row.campaignName))),
    [kind, scopedRows, selectedCampaigns],
  );

  const rowsA = React.useMemo(() => campaignFilteredRows.filter((row) => inRange(row.date, period)), [campaignFilteredRows, period]);
  const rowsB = React.useMemo(() => campaignFilteredRows.filter((row) => inRange(row.date, comparisonPeriod)), [campaignFilteredRows, comparisonPeriod]);
  const periodAvailabilityNotice = React.useMemo(() => {
    if (loading || error || kind !== "keyword") return null;
    const missing: string[] = [];
    if (rowsA.length === 0) missing.push(`Period A (${period.from} to ${period.to})`);
    if (rowsB.length === 0) missing.push(`Period B (${comparisonPeriod.from} to ${comparisonPeriod.to})`);
    if (missing.length === 0) return null;
    return missing.length === 2
      ? "No keyword data is available for either selected period. Choose a date range with keyword data to load the report."
      : `No keyword data is available for ${missing[0]}. The report remains available for the other period.`;
  }, [comparisonPeriod, error, kind, loading, period, rowsA.length, rowsB.length]);

  const reportRowsA = React.useMemo(() => {
    const reportRows = kind === "product" ? aggregateProducts(rowsA, period) : rowsA;
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return reportRows.filter((row) =>
      !normalizedQuery || `${row.name} ${row.matchType ?? ""} ${row.brandName} ${row.category} ${row.campaignName ?? ""} ${row.city} ${row.bcg} ${row.adType}`.toLocaleLowerCase().includes(normalizedQuery),
    );
  }, [kind, period, query, rowsA]);
  const reportRowsB = React.useMemo(() => {
    const reportRows = kind === "product" ? aggregateProducts(rowsB, comparisonPeriod) : rowsB;
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return reportRows.filter((row) =>
      !normalizedQuery || `${row.name} ${row.matchType ?? ""} ${row.brandName} ${row.category} ${row.campaignName ?? ""} ${row.city} ${row.bcg} ${row.adType}`.toLocaleLowerCase().includes(normalizedQuery),
    );
  }, [comparisonPeriod, kind, query, rowsB]);
  const filteredRows = reportRowsA;

  const entityKey = React.useCallback((row: ReportRow) =>
    JSON.stringify(kind === "product" ? [row.name] : [row.name, row.matchType ?? "", row.campaignName ?? ""]).toLocaleLowerCase(),
  [kind]);
  const metricValue = (row: ReportRow, key: ReportColumnKey): string | number | null => {
    switch (key) {
      case "name": return row.name;
      case "matchType": return row.matchType ?? "";
      case "brandName": return row.brandName;
      case "adType": return row.adType;
      case "category": return row.category;
      case "campaignName": return row.campaignName ?? "";
      case "city": return row.city;
      case "bcg": return row.bcg;
      case "date": return row.date;
      case "campaigns": return row.campaigns;
      case "atc": return row.atc;
      case "impressions": return row.impressions;
      case "clicks": return row.clicks;
      case "sameSkuOrders": return row.sameSkuOrders;
      case "otherSkuOrders": return row.otherSkuOrders;
      case "orders": return row.orders;
      case "spend": return row.spend;
      case "revenue": return row.revenue;
      case "cpc": return row.clicks ? row.spend / row.clicks : null;
      case "aov": return row.orders ? row.revenue / row.orders : null;
      case "roi": return row.spend ? ((row.revenue - row.spend) / row.spend) * 100 : null;
      case "ctr": return row.impressions ? (row.clicks / row.impressions) * 100 : null;
      case "cvr": return row.clicks ? (row.orders / row.clicks) * 100 : null;
      case "roas": return row.spend ? row.revenue / row.spend : null;
      case "acos": return row.revenue ? (row.spend / row.revenue) * 100 : null;
    }
  };
  const sortedRows = (reportRows: ReportRow[]) => [...reportRows].sort((a, b) => {
    const aValue = metricValue(a, sort.key);
    const bValue = metricValue(b, sort.key);
    const compared = typeof aValue === "number" && typeof bValue === "number"
      ? aValue - bValue
      : String(aValue ?? "").localeCompare(String(bValue ?? ""), undefined, { numeric: true, sensitivity: "base" });
    return sort.direction === "asc" ? compared : -compared;
  });
  const sortedRowsA = React.useMemo(() => sortedRows(reportRowsA), [reportRowsA, sort]);
  const sortedRowsB = React.useMemo(() => sortedRows(reportRowsB), [reportRowsB, sort]);
  const compareTotals = (reportRows: ReportRow[]) => {
    const map = new Map<string, ReportRow>();
    for (const row of reportRows) {
      const key = entityKey(row);
      const existing = map.get(key);
      if (!existing) map.set(key, { ...row });
      else {
        existing.campaigns += row.campaigns;
        existing.atc += row.atc;
        existing.impressions += row.impressions;
        existing.clicks += row.clicks;
        existing.orders += row.orders;
        existing.revenue += row.revenue;
        existing.spend += row.spend;
        existing.sameSkuOrders += row.sameSkuOrders;
        existing.otherSkuOrders += row.otherSkuOrders;
      }
    }
    return map;
  };
  const entityTotalsA = React.useMemo(() => compareTotals(reportRowsA), [reportRowsA, entityKey]);
  const entityTotalsB = React.useMemo(() => compareTotals(reportRowsB), [reportRowsB, entityKey]);
  const moveColumn = (key: ReportColumnKey, offset: -1 | 1) => {
    setColumnOrders((orders) => ({ ...orders, [kind]: (() => {
      const current = orders[kind];
      const index = current.indexOf(key);
      const targetIndex = index + offset;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    })() }));
  };
  const reorderColumn = (source: ReportColumnKey, target: ReportColumnKey) => {
    setColumnOrders((orders) => ({ ...orders, [kind]: (() => {
      const current = orders[kind];
      const sourceIndex = current.indexOf(source);
      const targetIndex = current.indexOf(target);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
      const next = [...current];
      next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, source);
      return next;
    })() }));
  };

  const totalsA = React.useMemo(() => sumRows(rowsA), [rowsA]);
  const totalsB = React.useMemo(() => sumRows(rowsB), [rowsB]);

  const comparisonMetrics: { label: string; a: number | null; b: number | null; format: (v: number) => string }[] = [
    { label: "Spend", a: totalsA.spend, b: totalsB.spend, format: money },
    { label: "Revenue", a: totalsA.revenue, b: totalsB.revenue, format: money },
    { label: "Orders", a: totalsA.orders, b: totalsB.orders, format: integer },
    { label: "Clicks", a: totalsA.clicks, b: totalsB.clicks, format: integer },
    { label: "Impressions", a: totalsA.impressions, b: totalsB.impressions, format: integer },
    { label: "ROAS", a: totalsA.roas, b: totalsB.roas, format: (v) => roasText(v) },
    { label: "ACOS", a: totalsA.acos, b: totalsB.acos, format: (v) => acosText(v) },
  ];

  const visibleColumns = columnOrder.filter((key) =>
    kind !== "product" || (key !== "matchType" && key !== "campaignName"),
  ).filter((key) => kind !== "keyword" || showCampaignColumn || key !== "campaignName");
  const visibleCampaignOptions = React.useMemo(() => {
    const available = campaignOptions.filter((name) => !campaignFilterSearch || name.toLocaleLowerCase().includes(campaignFilterSearch.trim().toLocaleLowerCase()));
    const selectedButUnavailable = [...selectedCampaigns].filter((name) => !campaignOptions.includes(name));
    return [...selectedButUnavailable, ...available];
  }, [campaignFilterSearch, campaignOptions, selectedCampaigns]);
  const toggleCampaignFilter = (campaignName: string) => {
    setSelectedCampaigns((current) => {
      const next = new Set(current);
      if (next.has(campaignName)) next.delete(campaignName);
      else next.add(campaignName);
      return next;
    });
  };
  const rowTotal = (list: ReportRow[], range: ReportRange, label: string): ReportRow => list.reduce<ReportRow>(
    (total, row) => ({
      ...total,
      campaigns: total.campaigns + row.campaigns,
      atc: total.atc + row.atc,
      impressions: total.impressions + row.impressions,
      clicks: total.clicks + row.clicks,
      orders: total.orders + row.orders,
      revenue: total.revenue + row.revenue,
      spend: total.spend + row.spend,
      sameSkuOrders: total.sameSkuOrders + row.sameSkuOrders,
      otherSkuOrders: total.otherSkuOrders + row.otherSkuOrders,
    }),
    {
      date: `${range.from} to ${range.to}`, adType: "PLA", brandName: "", category: "", city: "", bcg: "", campaignName: "",
      name: `${label} total`, campaigns: 0, atc: 0, impressions: 0, clicks: 0, orders: 0, revenue: 0,
      spend: 0, sameSkuOrders: 0, otherSkuOrders: 0,
    },
  );
  const formatCell = (row: ReportRow, key: ReportColumnKey): string => {
    const value = metricValue(row, key);
    if (value === null) return "—";
    if (typeof value === "string") return value || "—";
    if (key === "spend" || key === "revenue" || key === "cpc" || key === "aov") {
      return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: key === "cpc" || key === "aov" ? 2 : 0 }).format(value);
    }
    if (key === "roas") return roasText(value);
    if (key === "acos" || key === "roi" || key === "ctr" || key === "cvr") return `${value.toFixed(2)}%`;
    return integer(value);
  };
  const renderReportCell = (
    row: ReportRow,
    key: ReportColumnKey,
    isPeriodB: boolean,
    otherTotals: Map<string, ReportRow>,
    isTotal = false,
  ) => {
    const total = (isPeriodB ? entityTotalsB : entityTotalsA).get(entityKey(row));
    const compared = otherTotals.get(entityKey(row));
    const keyValue = metricValue(row, key);
    const currentValue = total ? metricValue(total, key) : keyValue;
    const comparisonValue = compared ? metricValue(compared, key) : null;
    const isComparable = ["atc", "impressions", "clicks", "sameSkuOrders", "otherSkuOrders", "orders", "spend", "revenue", "cpc", "aov", "roi", "ctr", "cvr", "roas", "acos"].includes(key);
    const lowerIsBetter = key === "spend" || key === "cpc" || key === "acos";
    const improved = typeof currentValue === "number" && typeof comparisonValue === "number" && currentValue !== comparisonValue
      ? (lowerIsBetter ? currentValue < comparisonValue : currentValue > comparisonValue)
      : null;
    const tone = !isTotal && isComparable && improved !== null
      ? improved ? "period-comparison-positive" : "period-comparison-negative"
      : "";
    if (key === "name") {
      return isTotal ? <th key={key} scope="row">{row.name} · {integer(isPeriodB ? sortedRowsB.length : sortedRowsA.length)} rows</th> : (
        <th key={key} scope="row" title={row.name} className="max-w-[360px] truncate">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="raw-campaign-select max-w-[300px] truncate font-semibold"
              aria-pressed={selectedEntities.has(entityKey(row))}
              aria-label={`Select ${kind} ${row.name} to highlight its rows in both periods`}
              onClick={() => setSelectedEntities((current) => {
                const next = new Set(current);
                const keyValue = entityKey(row);
                if (next.has(keyValue)) next.delete(keyValue);
                else next.add(keyValue);
                return next;
              })}
            >
              {row.name}
            </button>
          </div>
        </th>
      );
    }
    if (key === "matchType" && kind === "product") return <td key={key}>—</td>;
    if (key === "campaignName" && kind === "keyword") {
      return isTotal ? <td key={key}>—</td> : (
        <td key={key}>
          <button
            type="button"
            className="keyword-campaign-filter-value"
            aria-pressed={Boolean(row.campaignName && selectedCampaigns.has(row.campaignName))}
            aria-label={`Filter keyword report by campaign ${row.campaignName || "Unmapped"}`}
            title="Click to filter this keyword report to this campaign"
            onClick={() => row.campaignName && toggleCampaignFilter(row.campaignName)}
          >
            {row.campaignName || "Unmapped"}
          </button>
        </td>
      );
    }
    const isText = ["matchType", "brandName", "adType", "category", "campaignName", "city", "bcg", "date"].includes(key);
    return (
      <td
        key={key}
        className={`${isText ? "" : "text-right"} ${tone} ${key === "date" ? "whitespace-nowrap" : ""}`}
        title={tone ? `Compared with Period ${isPeriodB ? "A" : "B"}; ${lowerIsBetter ? "lower" : "higher"} is better.` : undefined}
      >
        {formatCell(row, key)}
      </td>
    );
  };
  const renderReportTable = (list: ReportRow[], tableId: "period-a" | "period-b", range: ReportRange) => {
    const isPeriodB = tableId === "period-b";
    const otherTotals = isPeriodB ? entityTotalsA : entityTotalsB;
    const totalRow = rowTotal(list, range, isPeriodB ? "Period B" : "Period A");
    return (
      <div className="mt-5">
        <h3 className="mb-2 text-sm font-bold text-[var(--text-primary)]">
          Period {isPeriodB ? "B · Comparison selection" : "A · Main selection"} · {range.from} to {range.to}
        </h3>
        <div className="max-h-[52vh] overflow-auto">
          <table className="data-table min-w-[2200px]">
            <thead>
              <tr>
                {visibleColumns.map((key) => {
                  const column = reportColumns.find((item) => item.key === key);
                  if (!column) return null;
                  const menuId = `${tableId}:${key}`;
                  const menuOpen = openColumnMenu === menuId;
                  return (
                    <th
                      key={key}
                      scope="col"
                      draggable
                      onDragStart={(event) => {
                        setDraggedColumn(key);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", key);
                      }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const source = event.dataTransfer.getData("text/plain") as ReportColumnKey || draggedColumn;
                        if (source) reorderColumn(source, key);
                      }}
                      onDragEnd={() => setDraggedColumn(null)}
                      className={draggedColumn === key ? "raw-campaign-column-dragging" : ""}
                    >
                      <div className="raw-campaign-column-heading">
                        <button
                          type="button"
                          className="table-sort-button"
                          aria-label={`Sort by ${column.label}`}
                          onClick={() => setSort((current) => ({ key, direction: current.key === key && current.direction === "asc" ? "desc" : "asc" }))}
                        >
                          {column.label}<span aria-hidden="true">{sort.key === key ? sort.direction === "asc" ? "↑" : "↓" : "↕"}</span>
                        </button>
                        <span className="raw-campaign-column-actions">
                          <button
                            type="button"
                            className="raw-campaign-column-menu-trigger"
                            aria-label={`${column.label} column options`}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            title={`${column.label} column options`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenColumnMenu((current) => current === menuId ? null : menuId);
                            }}
                          >⋯</button>
                          {menuOpen && (
                            <span className="raw-campaign-column-menu" role="menu" aria-label={`${column.label} column options`}>
                              <button type="button" role="menuitem" disabled={columnOrder[0] === key} onClick={() => { moveColumn(key, -1); setOpenColumnMenu(null); }}>Move left</button>
                              <button type="button" role="menuitem" disabled={columnOrder[columnOrder.length - 1] === key} onClick={() => { moveColumn(key, 1); setOpenColumnMenu(null); }}>Move right</button>
                            </span>
                          )}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={visibleColumns.length} className="py-10 text-center text-[var(--text-secondary)]">Loading report…</td></tr>
              ) : list.map((row, index) => {
                const selectionIndex = [...selectedEntities].indexOf(entityKey(row));
                return (
                  <tr
                    key={`${entityKey(row)}:${row.date}:${index}`}
                    className={selectionIndex >= 0 ? `raw-campaign-row-selected raw-campaign-row-selected-${selectionIndex % 5}` : ""}
                  >
                    {visibleColumns.map((key) => renderReportCell(row, key, isPeriodB, otherTotals))}
                  </tr>
                );
              })}
              {!loading && list.length === 0 && (
                <tr><td colSpan={visibleColumns.length} className="py-10 text-center text-[var(--text-secondary)]">No report rows match the current filters.</td></tr>
              )}
            </tbody>
            {!loading && list.length > 0 && (
              <tfoot>
                <tr>{visibleColumns.map((key) => renderReportCell(totalRow, key, isPeriodB, otherTotals, true))}</tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    );
  };

  return (
    <section className="dashboard-shell min-h-screen px-4 py-6 text-[var(--text-primary)] sm:px-7 sm:py-8 lg:px-10">
      <div className="dashboard-report-page mx-auto max-w-[1440px]">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--text-primary)]">
            <img className="app-logo app-logo-sm" src="/logo.svg" alt="" aria-hidden="true" />
            <span>Zepto · Campaign intelligence</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
          >
            <IconRefresh size={15} /> Refresh report
          </button>
        </header>

        <button
          type="button"
          onClick={onBack}
          className="mb-5 inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
        >
          <IconArrowLeft size={16} /> Back to dashboard
        </button>

        <div className="mb-6">
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{copy.title}</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{copy.description}</p>
        </div>

        {controls && <section className="dashboard-report-controls mb-5">{controls}</section>}

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Rows", value: integer(filteredRows.length) },
            { label: "Spend", value: money(totalsA.spend) },
            { label: "Revenue", value: money(totalsA.revenue) },
            { label: "Orders", value: integer(totalsA.orders) },
            { label: "ROAS", value: roasText(totalsA.roas) },
            { label: "ACOS", value: acosText(totalsA.acos) },
          ].map((card) => (
            <div key={card.label} className="panel">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)]">{card.label}</p>
              <p className="mt-2 text-xl font-bold">{card.value}</p>
            </div>
          ))}
        </div>

        <section className="panel mb-5 overflow-hidden">
          <div className="mb-3 text-sm font-bold">Period comparison</div>
          <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
            Period A: {period.from} to {period.to} · Period B: {comparisonPeriod.from} to {comparisonPeriod.to}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[10px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <th className="px-3 py-3">Metric</th>
                  <th className="px-3 py-3 text-right">Period A</th>
                  <th className="px-3 py-3 text-right">Period B</th>
                  <th className="px-3 py-3 text-right">Difference</th>
                  <th className="px-3 py-3 text-right">% Change</th>
                </tr>
              </thead>
              <tbody>
                {comparisonMetrics.map((metric) => {
                  const diff = metric.a !== null && metric.b !== null ? metric.a - metric.b : null;
                  const pct = diff !== null && metric.b ? (diff / metric.b) * 100 : null;
                  const up = diff !== null && diff > 0;
                  const improved = metric.label === "ACOS" ? diff !== null && diff < 0 : up;
                  const color = diff === null || diff === 0 ? "text-[var(--text-secondary)]" : improved ? "text-emerald-400" : "text-rose-400";
                  return (
                    <tr key={metric.label} className="border-b border-[var(--border-color)]/60">
                      <td className="px-3 py-3 font-semibold">{metric.label}</td>
                      <td className="px-3 py-3 text-right">{metric.a === null ? "—" : metric.format(metric.a)}</td>
                      <td className="px-3 py-3 text-right">{metric.b === null ? "—" : metric.format(metric.b)}</td>
                      <td className={`px-3 py-3 text-right ${color}`}>{diff === null ? "—" : `${diff > 0 ? "+" : ""}${metric.format(diff)}`}</td>
                      <td className={`px-3 py-3 text-right ${color}`}>{pct === null ? "—" : `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] pb-4">
            <div>
              <h2 className="text-sm font-bold">{copy.title} details</h2>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Search applies to both periods · Period A: {sortedRowsA.length.toLocaleString("en-IN")} rows · Period B: {sortedRowsB.length.toLocaleString("en-IN")} rows
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              {kind === "keyword" && (
                <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={showCampaignColumn}
                    onChange={(event) => setShowCampaignColumn(event.currentTarget.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  Show campaign name
                </label>
              )}
              {kind === "keyword" && (
                <div className="relative">
                  <button
                    type="button"
                    className="inline-flex h-10 min-w-[170px] items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                    aria-haspopup="dialog"
                    aria-expanded={campaignFilterOpen}
                    onClick={() => setCampaignFilterOpen((open) => !open)}
                  >
                    <span>{selectedCampaigns.size ? `Campaigns (${selectedCampaigns.size})` : "All campaigns"}</span>
                    <span aria-hidden="true">{campaignFilterOpen ? "⌃" : "⌄"}</span>
                  </button>
                  {campaignFilterOpen && (
                    <div className="keyword-campaign-filter-menu absolute right-0 top-[calc(100%+6px)] z-30 w-[min(420px,calc(100vw-32px))] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-raised)] p-3 shadow-2xl" role="dialog" aria-label="Filter keyword report by campaign">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-bold">Filter campaigns</p>
                        <button type="button" className="text-[11px] font-semibold text-[var(--accent-highlight)] hover:text-[var(--text-primary)]" onClick={() => setSelectedCampaigns(new Set())}>
                          All campaigns
                        </button>
                      </div>
                      <label className="relative mt-3 block">
                        <span className="sr-only">Search campaigns</span>
                        <IconSearch size={14} className="pointer-events-none absolute left-3 top-2.5 text-[var(--text-secondary)]" />
                        <input
                          value={campaignFilterSearch}
                          onChange={(event) => setCampaignFilterSearch(event.currentTarget.value)}
                          placeholder="Search campaign names…"
                          className="h-9 w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] pl-9 pr-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                        />
                      </label>
                      <div className="mt-2 max-h-64 space-y-1 overflow-y-auto" role="group" aria-label="Campaign names">
                        {visibleCampaignOptions.map((campaignName) => (
                          <label key={campaignName} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-xs hover:bg-[var(--surface-hover)]">
                            <input
                              type="checkbox"
                              checked={selectedCampaigns.has(campaignName)}
                              onChange={() => toggleCampaignFilter(campaignName)}
                              className="mt-0.5 accent-[var(--accent-primary)]"
                            />
                            <span className="min-w-0 break-words">{campaignName}</span>
                          </label>
                        ))}
                        {visibleCampaignOptions.length === 0 && (
                          <p className="px-2 py-3 text-xs text-[var(--text-secondary)]">{campaignOptions.length ? "No campaign names match your search." : "No campaigns match the selected dashboard filters."}</p>
                        )}
                      </div>
                      <div className="mt-3 flex justify-end border-t border-[var(--border-color)] pt-2">
                        <button type="button" className="lookup-secondary-button h-8 px-3 text-[11px]" onClick={() => setCampaignFilterOpen(false)}>Done</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <label className="relative block w-full sm:w-80">
                <span className="sr-only">Search report</span>
                <IconSearch size={15} className="pointer-events-none absolute left-3 top-3 text-[var(--text-secondary)]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  placeholder={kind === "keyword" ? "Search keyword, campaign, brand…" : "Search product name, brand, category…"}
                  className="h-10 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] pl-9 pr-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </label>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-[var(--accent-error)]/50 bg-[var(--surface)] px-4 py-3 text-xs text-[var(--accent-error)]">
              {error}
            </p>
          )}
          <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
            Sort by any header, drag columns or use the column menu to reorder them. Column order is saved on this device. Select multiple {kind}s to highlight their matching rows in both periods; metric colors show which period performs better.
            {kind === "keyword" && " The campaign filter applies only to this report; dashboard filters stay unchanged when you return."}
          </p>
          {periodAvailabilityNotice && (
            <p role="status" className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-[var(--text-primary)]">
              {periodAvailabilityNotice}
            </p>
          )}
          {!loading && !error && (
            <>
              {renderReportTable(sortedRowsA, "period-a", period)}
              {renderReportTable(sortedRowsB, "period-b", comparisonPeriod)}
            </>
          )}
        </section>
      </div>
    </section>
  );
}

export const reportIcons = {
  product: <IconPackage size={17} />,
  keyword: <IconKey size={17} />,
};

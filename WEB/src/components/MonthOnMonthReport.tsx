import * as React from "react";
import { IconArrowLeft, IconDownload, IconExternalLink, IconRefresh, IconSearch } from "@tabler/icons-react";
import {
  PeriodComparisonMatrix,
  type PeriodComparisonDataRow,
  type PeriodComparisonMetric,
  type PeriodComparisonMetricKey,
  type PeriodComparisonPreferences,
  type PeriodComparisonRange,
} from "./ui/period-comparison-matrix";

type ReportType = "Product" | "Keyword" | "Campaign";
type AdType = "SP" | "SB" | "SD";
type DownloadBrand = "" | "ALL" | "S" | "V" | "E" | "F" | "N" | "D";
type DownloadAdType = "" | "ALL" | AdType;
type DownloadDataType = "" | "ALL" | "BOTH" | "PRODUCT" | "KEYWORD" | "CAMPAIGN";
type MonthRange = { from: string; to: string };
type DetailSortKey =
  | "campaignName" | "itemName" | "brandName" | "adType" | "category" | "city" | "bcg" | "activeDays"
  | "dailyBudget" | "spend" | "budgetGap" | "budgetTarget" | "revenue" | "impressions" | "clicks"
  | "sameSkuOrders" | "otherSkuOrders" | "orders" | "cpc" | "aov" | "roi" | "ctr" | "cvr" | "roas"
  | "acos" | "campaignType" | "campaignStatus" | "matchType" | "monthKey" | "atc";
type SortDirection = "asc" | "desc";

type MonthOnMonthRow = {
  month: string;
  monthKey: string;
  startDate: string;
  endDate: string;
  reportType: ReportType;
  adType: AdType;
  brandName: string;
  category: string;
  city: string;
  bcg: string;
  itemName: string;
  campaignName: string;
  campaignType: string;
  campaignStatus: string;
  matchType: string;
  productId: string;
  campaignId: string;
  campaignUrl?: string;
  atc: number;
  impressions: number;
  clicks: number;
  orders: number;
  revenue: number;
  spend: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
  dailyBudget: number;
};

type RunnerRun = {
  action: string;
  status: "running" | "completed" | "failed" | "cancelled";
  startedAt: string;
  output: string;
  exitCode: number | null;
  awaitingOtp: boolean;
  awaitingInput: boolean;
};

type DataStatus = {
  state: "checking" | "building" | "ready" | "error";
  version: string | null;
  error: string | null;
};

type Totals = {
  spend: number;
  revenue: number;
  impressions: number;
  clicks: number;
  orders: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
  atc: number;
  dailyBudget: number;
  campaignCount: number;
};

type MonthlyBreakdown = Totals & {
  monthKey: string;
  daysCovered: number;
};

const reportTypes: Array<{ value: ReportType; label: string }> = [
  { value: "Campaign", label: "Campaign level" },
  { value: "Product", label: "Product level" },
  { value: "Keyword", label: "Keyword level" },
];
const adTypes: AdType[] = ["SP", "SB", "SD"];
const MTY_REFERENCE_BRANDS = ["Engage", "Fiama", "Nimyle", "Savlon"];
const downloadBrands: Array<{ value: DownloadBrand; label: string }> = [
  { value: "ALL", label: "All brands" },
  { value: "S", label: "Savlon" },
  { value: "V", label: "Vivel" },
  { value: "E", label: "Engage" },
  { value: "F", label: "Fiama" },
  { value: "N", label: "Nimyle" },
  { value: "D", label: "Dermafique" },
];
const downloadAdTypes: Array<{ value: DownloadAdType; label: string }> = [
  { value: "ALL", label: "All formats (SP + SB + SD)" },
  { value: "SP", label: "Sponsored Products (SP)" },
  { value: "SB", label: "Sponsored Brands (SB)" },
  { value: "SD", label: "Sponsored Display (SD)" },
];
const downloadDataTypes: Array<{ value: DownloadDataType; label: string }> = [
  { value: "ALL", label: "All reports" },
  { value: "BOTH", label: "Product + Keyword" },
  { value: "PRODUCT", label: "Product" },
  { value: "KEYWORD", label: "Keyword" },
  { value: "CAMPAIGN", label: "Campaign" },
];
const detailColumnDefinitions: Array<{ key: DetailSortKey; label: string }> = [
  { key: "campaignName", label: "Campaign name" },
  { key: "itemName", label: "Product / keyword" },
  { key: "brandName", label: "Brand" },
  { key: "adType", label: "Ad format" },
  { key: "category", label: "Category" },
  { key: "city", label: "City" },
  { key: "bcg", label: "BCG" },
  { key: "activeDays", label: "Active days" },
  { key: "dailyBudget", label: "Daily set DRR" },
  { key: "spend", label: "Spend" },
  { key: "budgetGap", label: "Gap vs DRR" },
  { key: "revenue", label: "Revenue" },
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
  { key: "campaignType", label: "Campaign type" },
  { key: "campaignStatus", label: "Status" },
  { key: "matchType", label: "Match type" },
  { key: "monthKey", label: "Month" },
  { key: "atc", label: "ATC" },
  { key: "budgetTarget", label: "Budget target" },
];
const detailColumnOrderStorageKey = "itc-zepto-mom-detail-column-order-v1";
const allComparisonMetrics: PeriodComparisonMetric[] = [
  { key: "spend", label: "Spend", format: "currency" },
  { key: "revenue", label: "Revenue", format: "currency" },
  { key: "impressions", label: "Impressions", format: "number" },
  { key: "clicks", label: "Clicks", format: "number" },
  { key: "orders", label: "Orders", format: "number" },
  { key: "sameSkuOrders", label: "Same SKU orders", format: "number" },
  { key: "otherSkuOrders", label: "Other SKU orders", format: "number" },
  { key: "aov", label: "AOV", format: "currency" },
  { key: "roi", label: "ROI", format: "percent" },
  { key: "ctr", label: "CTR", format: "percent" },
  { key: "cvr", label: "CVR", format: "percent" },
  { key: "cpc", label: "CPC", format: "currency" },
  { key: "roas", label: "ROAS", format: "ratio" },
  { key: "acos", label: "ACOS", format: "percent" },
];

const initialComparisonPreferences: PeriodComparisonPreferences = {
  visibleMetrics: allComparisonMetrics.map(({ key }) => key),
  selectedMetric: "spend",
  sortKey: "change",
  sortDirection: "desc",
};

function readDetailColumnOrder(): DetailSortKey[] {
  const defaults = detailColumnDefinitions.map(({ key }) => key);
  try {
    const stored = window.localStorage.getItem(detailColumnOrderStorageKey);
    if (!stored) return defaults;
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every((key): key is DetailSortKey =>
      typeof key === "string" && detailColumnDefinitions.some((column) => column.key === key),
    )) {
      console.warn("Ignoring an invalid saved month-on-month column order.");
      return defaults;
    }
    const order = [...new Set(parsed)];
    return [...order, ...defaults.filter((key) => !order.includes(key))];
  } catch (error) {
    console.warn("Could not restore the saved month-on-month column order.", error);
    return defaults;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isMonthOnMonthRow(value: unknown): value is MonthOnMonthRow {
  if (!isRecord(value)) return false;
  const stringFields = [
    "month", "monthKey", "startDate", "endDate", "brandName", "category", "city", "bcg",
    "itemName", "campaignName", "campaignType", "campaignStatus", "matchType", "productId", "campaignId",
  ];
  const numericFields = [
    "atc", "impressions", "clicks", "orders", "revenue", "spend", "sameSkuOrders", "otherSkuOrders", "dailyBudget",
  ];
  return stringFields.every((field) => typeof value[field] === "string") &&
    (value.campaignUrl === undefined || typeof value.campaignUrl === "string") &&
    numericFields.every((field) => typeof value[field] === "number" && Number.isFinite(value[field])) &&
    reportTypes.some(({ value: reportType }) => reportType === value.reportType) &&
    adTypes.includes(value.adType as AdType);
}

function isRunnerRun(value: unknown): value is RunnerRun {
  return isRecord(value) &&
    typeof value.action === "string" &&
    (value.status === "running" || value.status === "completed" || value.status === "failed" || value.status === "cancelled") &&
    typeof value.startedAt === "string" &&
    typeof value.output === "string" &&
    (typeof value.exitCode === "number" || value.exitCode === null) &&
    typeof value.awaitingOtp === "boolean" &&
    typeof value.awaitingInput === "boolean";
}

function isDataStatus(value: unknown): value is DataStatus {
  return isRecord(value) &&
    (value.state === "checking" || value.state === "building" || value.state === "ready" || value.state === "error") &&
    (typeof value.version === "string" || value.version === null) &&
    (typeof value.error === "string" || value.error === null);
}

async function readJson(response: Response): Promise<unknown> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The dashboard returned an invalid response.");
  }
  if (!response.ok) {
    throw new Error(isRecord(payload) && typeof payload.error === "string"
      ? payload.error
      : `The dashboard returned ${response.status}.`);
  }
  return payload;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function formatMonth(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function monthRangeToDates(range: MonthRange): PeriodComparisonRange {
  const [year, month] = range.to.split("-").map(Number);
  const lastDay = year && month ? new Date(year, month, 0).getDate() : 31;
  return {
    from: range.from ? `${range.from}-01` : "0000-01-01",
    to: range.to ? `${range.to}-${String(lastDay).padStart(2, "0")}` : "9999-12-31",
  };
}

function daysBetweenInclusive(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.floor((end - start) / 86_400_000) + 1;
}

function emptyTotals(): Totals {
  return {
    spend: 0,
    revenue: 0,
    impressions: 0,
    clicks: 0,
    orders: 0,
    sameSkuOrders: 0,
    otherSkuOrders: 0,
    atc: 0,
    dailyBudget: 0,
    campaignCount: 0,
  };
}

function campaignKey(row: MonthOnMonthRow): string {
  return row.campaignId || `${row.brandName}:${row.campaignName || row.itemName}`;
}

function sumRows(rows: MonthOnMonthRow[]): Totals {
  const campaignKeys = new Set<string>();
  const campaignBudgets = new Map<string, number>();
  rows.forEach((row) => {
    const key = `${row.adType}:${campaignKey(row)}`;
    if (row.campaignName || row.campaignId) campaignKeys.add(key);
    const budgetKey = `${row.monthKey}:${key}`;
    campaignBudgets.set(budgetKey, Math.max(campaignBudgets.get(budgetKey) ?? 0, row.dailyBudget));
  });
  const totals = rows.reduce((result, row) => {
    return {
      spend: result.spend + row.spend,
      revenue: result.revenue + row.revenue,
      impressions: result.impressions + row.impressions,
      clicks: result.clicks + row.clicks,
      orders: result.orders + row.orders,
      sameSkuOrders: result.sameSkuOrders + row.sameSkuOrders,
      otherSkuOrders: result.otherSkuOrders + row.otherSkuOrders,
      atc: result.atc + row.atc,
      dailyBudget: result.dailyBudget,
      campaignCount: result.campaignCount,
    };
  }, emptyTotals());
  const dailyBudget = [...campaignBudgets.values()].reduce((total, budget) => total + budget, 0);
  return { ...totals, dailyBudget, campaignCount: campaignKeys.size };
}

function metricValue(totals: Totals, key: PeriodComparisonMetricKey): number {
  if (key === "aov") return totals.orders > 0 ? totals.revenue / totals.orders : 0;
  if (key === "roi") return totals.spend > 0 ? (totals.revenue - totals.spend) / totals.spend : 0;
  if (key === "ctr") return totals.impressions > 0 ? totals.clicks / totals.impressions : 0;
  if (key === "cvr") return totals.clicks > 0 ? totals.orders / totals.clicks : 0;
  if (key === "cpc") return totals.clicks > 0 ? totals.spend / totals.clicks : 0;
  if (key === "roas") return totals.spend > 0 ? totals.revenue / totals.spend : 0;
  if (key === "acos") return totals.revenue > 0 ? totals.spend / totals.revenue : 0;
  return totals[key];
}

function uniqueValues(rows: MonthOnMonthRow[], field: "brandName" | "category" | "city" | "bcg" | "campaignName" | "campaignType"): string[] {
  return [...new Set(rows.map((row) => row[field].trim()).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}

function selectRangeMonth(
  setter: React.Dispatch<React.SetStateAction<MonthRange>>,
  edge: "from" | "to",
  value: string,
): void {
  setter((current) => {
    const updated = { ...current, [edge]: value };
    if (updated.from && updated.to && updated.from > updated.to) {
      return edge === "from"
        ? { from: value, to: value }
        : { from: value, to: value };
    }
    return updated;
  });
}

function monthBreakdownFor(rows: MonthOnMonthRow[]): MonthlyBreakdown[] {
  const byMonth = new Map<string, MonthOnMonthRow[]>();
  rows.forEach((row) => {
    const existing = byMonth.get(row.monthKey) ?? [];
    existing.push(row);
    byMonth.set(row.monthKey, existing);
  });
  return [...byMonth.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([monthKey, monthRows]) => {
    const totals = sumRows(monthRows);
    const startDate = monthRows.map((row) => row.startDate).sort()[0];
    const endDate = monthRows.map((row) => row.endDate).sort().at(-1) ?? startDate;
    return {
      ...totals,
      monthKey,
      daysCovered: daysBetweenInclusive(startDate, endDate),
    };
  });
}

function detailRowKey(row: MonthOnMonthRow): string {
  return JSON.stringify([
    row.monthKey,
    row.reportType,
    row.adType,
    row.campaignId || row.campaignName,
    row.productId || row.itemName,
    row.matchType,
    row.brandName,
    row.category,
    row.city,
    row.bcg,
  ]);
}

function summarizeDetailRows(rows: MonthOnMonthRow[]): Totals & { activeDays: number; budgetTarget: number } {
  const totals = emptyTotals();
  const campaignKeys = new Set<string>();
  const campaignMonths = new Map<string, { dailyBudget: number; activeDays: number }>();
  rows.forEach((row) => {
    totals.spend += row.spend;
    totals.revenue += row.revenue;
    totals.impressions += row.impressions;
    totals.clicks += row.clicks;
    totals.orders += row.orders;
    totals.sameSkuOrders += row.sameSkuOrders;
    totals.otherSkuOrders += row.otherSkuOrders;
    totals.atc += row.atc;
    const key = `${row.adType}:${row.monthKey}:${campaignKey(row)}`;
    if (row.campaignName || row.campaignId) campaignKeys.add(`${row.adType}:${campaignKey(row)}`);
    const existing = campaignMonths.get(key);
    const dailyBudget = Math.max(existing?.dailyBudget ?? 0, row.dailyBudget);
    const activeDays = Math.max(existing?.activeDays ?? 0, daysBetweenInclusive(row.startDate, row.endDate));
    campaignMonths.set(key, { dailyBudget, activeDays });
  });
  const budgetTotals = [...campaignMonths.values()].reduce<{
    dailyBudget: number;
    activeDays: number;
    budgetTarget: number;
  }>(
    (result, item) => ({
      dailyBudget: result.dailyBudget + item.dailyBudget,
      activeDays: result.activeDays + item.activeDays,
      budgetTarget: result.budgetTarget + item.dailyBudget * item.activeDays,
    }),
    { dailyBudget: 0, activeDays: 0, budgetTarget: 0 },
  );
  totals.campaignCount = campaignKeys.size;
  totals.dailyBudget = budgetTotals.dailyBudget;
  return { ...totals, activeDays: budgetTotals.activeDays, budgetTarget: budgetTotals.budgetTarget };
}

function rowSortValue(row: MonthOnMonthRow, key: DetailSortKey): string | number {
  const days = daysBetweenInclusive(row.startDate, row.endDate);
  switch (key) {
    case "activeDays": return days;
    case "budgetGap": return row.dailyBudget * days - row.spend;
    case "budgetTarget": return row.dailyBudget * days;
    case "cpc": return row.clicks > 0 ? row.spend / row.clicks : 0;
    case "aov": return row.orders > 0 ? row.revenue / row.orders : 0;
    case "roi": return row.spend > 0 ? (row.revenue - row.spend) / row.spend : 0;
    case "ctr": return row.impressions > 0 ? row.clicks / row.impressions : 0;
    case "cvr": return row.clicks > 0 ? row.orders / row.clicks : 0;
    case "roas": return row.spend > 0 ? row.revenue / row.spend : 0;
    case "acos": return row.revenue > 0 ? row.spend / row.revenue : 0;
    case "campaignName": return row.campaignName;
    case "itemName": return row.itemName;
    case "brandName": return row.brandName;
    case "adType": return row.adType;
    case "category": return row.category;
    case "city": return row.city;
    case "bcg": return row.bcg;
    case "dailyBudget": return row.dailyBudget;
    case "spend": return row.spend;
    case "revenue": return row.revenue;
    case "impressions": return row.impressions;
    case "clicks": return row.clicks;
    case "sameSkuOrders": return row.sameSkuOrders;
    case "otherSkuOrders": return row.otherSkuOrders;
    case "orders": return row.orders;
    case "campaignType": return row.campaignType;
    case "campaignStatus": return row.campaignStatus;
    case "matchType": return row.matchType;
    case "monthKey": return row.monthKey;
    case "atc": return row.atc;
  }
}

export default function MonthOnMonthReport({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = React.useState<MonthOnMonthRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dataError, setDataError] = React.useState<string | null>(null);
  const [runnerError, setRunnerError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [run, setRun] = React.useState<RunnerRun | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [otp, setOtp] = React.useState("");
  const [terminalInput, setTerminalInput] = React.useState("");
  const [downloading, setDownloading] = React.useState(false);
  const [startMonth, setStartMonth] = React.useState("");
  const [downloadBrand, setDownloadBrand] = React.useState<DownloadBrand>("");
  const [downloadAdType, setDownloadAdType] = React.useState<DownloadAdType>("");
  const [downloadDataType, setDownloadDataType] = React.useState<DownloadDataType>("");
  const isUnsupportedDownloadSelection =
    downloadAdType === "SD" && downloadDataType !== "ALL" && downloadDataType !== "CAMPAIGN";
  const [reportType, setReportType] = React.useState<ReportType>("Product");
  const [selectedAdTypes, setSelectedAdTypes] = React.useState<AdType[]>(["SP", "SB"]);
  const [selectedBrands, setSelectedBrands] = React.useState<string[] | null>(null);
  const [selectedCategory, setSelectedCategory] = React.useState("all");
  const [selectedCity, setSelectedCity] = React.useState("all");
  const [selectedBcg, setSelectedBcg] = React.useState("all");
  const [selectedCampaign, setSelectedCampaign] = React.useState("all");
  const [selectedCampaignType, setSelectedCampaignType] = React.useState("all");
  const [selectedMonth, setSelectedMonth] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [showFilters, setShowFilters] = React.useState(true);
  const [showCampaignName, setShowCampaignName] = React.useState(true);
  const [periodA, setPeriodA] = React.useState<MonthRange>({ from: "", to: "" });
  const [periodB, setPeriodB] = React.useState<MonthRange>({ from: "", to: "" });
  const [comparisonPreferences, setComparisonPreferences] =
    React.useState<PeriodComparisonPreferences>(initialComparisonPreferences);
  const [detailColumnOrder, setDetailColumnOrder] = React.useState<DetailSortKey[]>(readDetailColumnOrder);
  const [draggedDetailColumn, setDraggedDetailColumn] = React.useState<DetailSortKey | null>(null);
  const [openDetailColumnMenu, setOpenDetailColumnMenu] =
    React.useState<{ period: "A" | "B"; key: DetailSortKey } | null>(null);
  const [selectedRowsA, setSelectedRowsA] = React.useState<Set<string>>(() => new Set());
  const [selectedRowsB, setSelectedRowsB] = React.useState<Set<string>>(() => new Set());
  const [detailSort, setDetailSort] = React.useState<{ key: DetailSortKey; direction: SortDirection }>({
    key: "spend",
    direction: "desc",
  });
  const [visibleCount, setVisibleCount] = React.useState(100);
  const baselineVersionRef = React.useRef<string | null>(null);
  const previousRunRef = React.useRef<RunnerRun | null>(null);

  React.useEffect(() => {
    setSelectedAdTypes(reportType === "Campaign" ? adTypes : ["SP", "SB"]);
  }, [reportType]);

  const loadRows = React.useCallback(async () => {
    setLoading(true);
    setDataError(null);
    try {
      const deadline = Date.now() + 90_000;
      let dataReady = false;
      while (Date.now() < deadline) {
        const statusResponse = await fetch("/api/dashboard/data-status", { cache: "no-store" });
        if (statusResponse.status === 404) {
          dataReady = true;
          break;
        }
        const status = await readJson(statusResponse);
        if (!isDataStatus(status)) throw new Error("The dashboard data status response is invalid.");
        if (status.state === "error") throw new Error(status.error ?? "Could not generate month-on-month data.");
        if (status.state === "ready") {
          dataReady = true;
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1_000));
      }
      if (!dataReady) throw new Error("Dashboard data is still being generated. Try reloading in a moment.");
      const payload = await readJson(await fetch(`/data/month-on-month.json?v=${Date.now()}`, { cache: "no-store" }));
      if (!Array.isArray(payload) || !payload.every(isMonthOnMonthRow)) {
        throw new Error("The month-on-month data file has an invalid format.");
      }
      setRows(payload);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : "Could not load month-on-month data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const waitForUpdatedData = React.useCallback(async (completedRun: RunnerRun) => {
    const downloaded = /\bDownloaded\s*:\s*[1-9]\d*/i.test(completedRun.output);
    const deadline = Date.now() + 90_000;
    const noChangeFallbackAt = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const status = await readJson(await fetch("/api/dashboard/data-status", { cache: "no-store" }));
      if (!isDataStatus(status)) throw new Error("The dashboard data status response is invalid.");
      if (status.state === "error") throw new Error(status.error ?? "Could not rebuild dashboard data.");
      if (status.state === "ready" && status.version !== baselineVersionRef.current) {
        await loadRows();
        setNotice("Month-on-month data was refreshed from the updated workbook.");
        return;
      }
      if (!downloaded && status.state === "ready" && Date.now() >= noChangeFallbackAt) {
        await loadRows();
        setNotice("The downloader completed. No new reports were downloaded, so the current workbook is shown.");
        return;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1_000));
    }
    throw new Error(downloaded
      ? "The downloader finished, but the dashboard did not finish rebuilding its data. Retry the refresh."
      : "The downloader finished, but the dashboard is still rebuilding its data. Retry reloading in a moment.");
  }, [loadRows]);

  React.useEffect(() => {
    void loadRows();
  }, [loadRows]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(detailColumnOrderStorageKey, JSON.stringify(detailColumnOrder));
    } catch (error) {
      console.warn("Could not save the month-on-month column order.", error);
    }
  }, [detailColumnOrder]);

  React.useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const payload = await readJson(await fetch("/api/terminal/state", { cache: "no-store" }));
        if (!isRecord(payload) || (payload.run !== null && !isRunnerRun(payload.run))) {
          throw new Error("The local runner returned an invalid task status.");
        }
        const nextRun = payload.run as RunnerRun | null;
        if (!active) return;
        const previous = previousRunRef.current;
        if (
          previous?.action === "mom" &&
          previous.status === "running" &&
          nextRun?.action === "mom" &&
          nextRun.status === "completed" &&
          nextRun.startedAt === previous.startedAt
        ) {
          void waitForUpdatedData(nextRun).catch((error: unknown) => {
            if (active) setRunnerError(error instanceof Error ? error.message : "Could not reload month-on-month data.");
          });
        }
        previousRunRef.current = nextRun;
        setRun(nextRun);
        setRunnerError(null);
      } catch (error) {
        if (active) setRunnerError(error instanceof Error ? error.message : "Could not connect to the local runner.");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [waitForUpdatedData]);

  const monthOptions = React.useMemo(
    () => [...new Set(rows.map((row) => row.monthKey))].sort(),
    [rows],
  );
  const availableAdTypes: AdType[] = reportType === "Campaign" ? adTypes : ["SP", "SB"];
  React.useEffect(() => {
    if (!monthOptions.length) return;
    if (!startMonth || !monthOptions.includes(startMonth)) setStartMonth(monthOptions[0]);
    const latestMonth = monthOptions[monthOptions.length - 1];
    const priorMonth = monthOptions[monthOptions.length - 2] ?? latestMonth;
    setPeriodA((current) =>
      current.from && monthOptions.includes(current.from) && monthOptions.includes(current.to)
        ? current
        : { from: latestMonth, to: latestMonth },
    );
    setPeriodB((current) =>
      current.from && monthOptions.includes(current.from) && monthOptions.includes(current.to)
        ? current
        : { from: priorMonth, to: priorMonth },
    );
  }, [monthOptions, startMonth]);

  const reportRows = React.useMemo(
    () => rows.filter((row) =>
      row.reportType === reportType &&
      (reportType === "Campaign" || row.adType !== "SD") &&
      selectedAdTypes.includes(row.adType),
    ),
    [reportType, rows, selectedAdTypes],
  );
  const brandFilterOptions = React.useMemo(() => uniqueValues(reportRows, "brandName"), [reportRows]);
  const categoryOptions = React.useMemo(() => uniqueValues(reportRows, "category"), [reportRows]);
  const cityOptions = React.useMemo(() => uniqueValues(reportRows, "city"), [reportRows]);
  const bcgOptions = React.useMemo(() => uniqueValues(reportRows, "bcg"), [reportRows]);
  const campaignOptions = React.useMemo(() => uniqueValues(reportRows, "campaignName"), [reportRows]);
  const campaignTypeOptions = React.useMemo(() => uniqueValues(reportRows, "campaignType"), [reportRows]);

  const toggleBrand = (brand: string) => {
    setSelectedBrands((current) => {
      const selected = current === null
        ? brandFilterOptions
        : current.filter((item) => brandFilterOptions.includes(item));
      const next = selected.includes(brand)
        ? selected.filter((item) => item !== brand)
        : [...selected, brand];
      return next.length === brandFilterOptions.length ? null : next;
    });
  };
  const applyMtyReferenceScope = () => {
    const latestMonth = monthOptions[monthOptions.length - 1];
    if (!latestMonth) return;
    const priorMonth = monthOptions[monthOptions.length - 2] ?? latestMonth;
    setSelectedBrands(MTY_REFERENCE_BRANDS);
    setSelectedCategory("all");
    setSelectedCity("all");
    setSelectedBcg("all");
    setSelectedCampaign("all");
    setSelectedCampaignType("all");
    setSelectedMonth("all");
    setSelectedAdTypes(availableAdTypes);
    setSearch("");
    setPeriodA({ from: latestMonth, to: latestMonth });
    setPeriodB({ from: priorMonth, to: priorMonth });
  };

  const filteredRows = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return reportRows.filter((row) =>
      (selectedBrands === null || selectedBrands.includes(row.brandName)) &&
      (selectedCategory === "all" || row.category === selectedCategory) &&
      (selectedCity === "all" || row.city === selectedCity) &&
      (selectedBcg === "all" || row.bcg === selectedBcg) &&
      (selectedCampaign === "all" || row.campaignName.toLocaleLowerCase().includes(selectedCampaign.toLocaleLowerCase())) &&
      (selectedCampaignType === "all" || row.campaignType === selectedCampaignType) &&
      (!query || [
        row.month, row.brandName, row.adType, row.reportType, row.itemName, row.campaignName,
        row.campaignType, row.matchType, row.category, row.city, row.bcg, row.productId, row.campaignId,
      ].join(" ").toLocaleLowerCase().includes(query)),
    );
  }, [
    reportRows, search, selectedBrands, selectedCampaign, selectedCampaignType, selectedCategory, selectedCity, selectedBcg,
  ]);

  const periodDatesA = React.useMemo(() => monthRangeToDates(periodA), [periodA]);
  const periodDatesB = React.useMemo(() => monthRangeToDates(periodB), [periodB]);
  const rowsA = React.useMemo(
    () => filteredRows.filter((row) => row.monthKey >= periodA.from && row.monthKey <= periodA.to),
    [filteredRows, periodA],
  );
  const rowsB = React.useMemo(
    () => filteredRows.filter((row) => row.monthKey >= periodB.from && row.monthKey <= periodB.to),
    [filteredRows, periodB],
  );
  const totalsA = React.useMemo(() => sumRows(rowsA), [rowsA]);
  const comparisonRows = React.useMemo<PeriodComparisonDataRow[]>(() => {
    const byMonth = new Map<string, MonthOnMonthRow[]>();
    filteredRows.forEach((row) => {
      const existing = byMonth.get(row.monthKey) ?? [];
      existing.push(row);
      byMonth.set(row.monthKey, existing);
    });
    return [...byMonth.entries()].map(([monthKey, monthRows]) => {
      const totals = sumRows(monthRows);
      return {
        date: `${monthKey}-01`,
        spend: totals.spend,
        impressions: totals.impressions,
        clicks: totals.clicks,
        revenue: totals.revenue,
        orders: totals.orders,
        sameSkuOrders: totals.sameSkuOrders,
        otherSkuOrders: totals.otherSkuOrders,
      };
    });
  }, [filteredRows]);

  const monthlyBreakdown = React.useMemo(() => {
    const months = monthBreakdownFor(rowsA);
    return selectedMonth === "all" ? months : months.filter(({ monthKey }) => monthKey === selectedMonth);
  }, [rowsA, selectedMonth]);
  const detailRowsA = React.useMemo(
    () => rowsA.filter((row) => selectedMonth === "all" || row.monthKey === selectedMonth),
    [rowsA, selectedMonth],
  );
  const detailRowsB = React.useMemo(
    () => rowsB.filter((row) => selectedMonth === "all" || row.monthKey === selectedMonth),
    [rowsB, selectedMonth],
  );

  React.useEffect(() => {
    setVisibleCount(100);
  }, [search, selectedAdTypes, selectedBrands, selectedCampaign, selectedCampaignType, selectedCategory, selectedCity, selectedBcg, selectedMonth, reportType, periodA, periodB]);

  const startDownload = async () => {
    if (!startMonth) {
      setRunnerError("Choose a start month before running the monthly downloader.");
      return;
    }
    if (!downloadBrand || !downloadAdType || !downloadDataType) {
      setRunnerError("Choose a brand, ad format, and report scope before running the downloader.");
      return;
    }
    if (isUnsupportedDownloadSelection) {
      setRunnerError("Sponsored Display is only supported for Campaign reports. Choose Campaign or All reports.");
      return;
    }
    setBusy(true);
    setRunnerError(null);
    setNotice(null);
    try {
      if (isRunning) {
        const stopPayload = await readJson(await fetch("/api/terminal/stop", { method: "POST" }));
        if (!isRecord(stopPayload) || !isRunnerRun(stopPayload.run)) {
          throw new Error("The current MOM downloader did not stop cleanly.");
        }
        setRun(stopPayload.run);
        previousRunRef.current = stopPayload.run;
      }
      const status = await readJson(await fetch("/api/dashboard/data-status", { cache: "no-store" }));
      if (!isDataStatus(status)) throw new Error("The dashboard data status response is invalid.");
      baselineVersionRef.current = status.version;
      const payload = await readJson(await fetch("/api/terminal/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mom",
          startMonth,
          brand: downloadBrand,
          adType: downloadAdType,
          dataType: downloadDataType,
        }),
      }));
      if (!isRecord(payload) || !isRunnerRun(payload.run)) {
        throw new Error("The local runner did not return a valid task status.");
      }
      previousRunRef.current = payload.run;
      setRun(payload.run);
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not start the month-on-month downloader.");
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{4,8}$/.test(otp)) {
      setRunnerError("Enter the 4-8 digit OTP requested by Zepto.");
      return;
    }
    setBusy(true);
    setRunnerError(null);
    try {
      const payload = await readJson(await fetch("/api/terminal/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp }),
      }));
      if (!isRecord(payload) || !isRunnerRun(payload.run)) {
        throw new Error("The local runner did not return a valid task status.");
      }
      previousRunRef.current = payload.run;
      setRun(payload.run);
      setOtp("");
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not submit the OTP.");
    } finally {
      setBusy(false);
    }
  };

  const submitTerminalInput = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = terminalInput.trim();
    if (!input || input.length > 500) {
      setRunnerError("Enter a response of up to 500 characters.");
      return;
    }
    if (!run?.awaitingInput) {
      setRunnerError("The script is not currently waiting for input.");
      return;
    }
    setBusy(true);
    setRunnerError(null);
    try {
      const payload = await readJson(await fetch("/api/terminal/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      }));
      if (!isRecord(payload) || !isRunnerRun(payload.run)) {
        throw new Error("The local runner did not return a valid task status.");
      }
      previousRunRef.current = payload.run;
      setRun(payload.run);
      setTerminalInput("");
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not send input to the downloader.");
    } finally {
      setBusy(false);
    }
  };

  const stopDownload = async () => {
    setBusy(true);
    setRunnerError(null);
    try {
      const payload = await readJson(await fetch("/api/terminal/stop", { method: "POST" }));
      if (!isRecord(payload) || !isRunnerRun(payload.run)) {
        throw new Error("The local runner did not return a valid task status.");
      }
      setRun(payload.run);
      previousRunRef.current = payload.run;
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not stop the downloader.");
    } finally {
      setBusy(false);
    }
  };

  const downloadWorkbook = async () => {
    setDownloading(true);
    setRunnerError(null);
    try {
      const response = await fetch("/api/mom/download", { cache: "no-store" });
      if (!response.ok) {
        const payload: unknown = await response.json();
        throw new Error(isRecord(payload) && typeof payload.error === "string"
          ? payload.error
          : `Workbook download failed (${response.status}).`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "Merged_PK_SP_SB.xlsx";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not download the merged workbook.");
    } finally {
      setDownloading(false);
    }
  };

  const toggleAdType = (adType: AdType) => {
    setSelectedAdTypes((current) =>
      current.includes(adType) ? current.filter((value) => value !== adType) : [...current, adType],
    );
  };

  const updateDetailSort = (key: DetailSortKey) => {
    setDetailSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
  };

  const moveDetailColumn = (key: DetailSortKey, offset: -1 | 1) => {
    setDetailColumnOrder((current) => {
      const sourceIndex = current.indexOf(key);
      const targetIndex = sourceIndex + offset;
      if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
      return next;
    });
  };

  const reorderDetailColumn = (source: DetailSortKey, target: DetailSortKey) => {
    setDetailColumnOrder((current) => {
      const sourceIndex = current.indexOf(source);
      const targetIndex = current.indexOf(target);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
      const next = [...current];
      next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, source);
      return next;
    });
  };

  const toggleDetailRowSelection = (period: "A" | "B", key: string) => {
    const updateSelection = (current: Set<string>) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    };
    if (period === "A") setSelectedRowsA(updateSelection);
    else setSelectedRowsB(updateSelection);
  };

  const renderRowsTable = (
    tableRows: MonthOnMonthRow[],
    title: string,
    period: "A" | "B",
    selectedRows: Set<string>,
  ) => {
    const sortedRows = [...tableRows].sort((left, right) => {
      const leftValue = rowSortValue(left, detailSort.key);
      const rightValue = rowSortValue(right, detailSort.key);
      const comparison = typeof leftValue === "number" && typeof rightValue === "number"
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue));
      return detailSort.direction === "asc" ? comparison : -comparison;
    });
    const visibleRows = sortedRows.slice(0, visibleCount);
    const visibleColumnOrder = detailColumnOrder.filter((key) =>
      (key !== "campaignName" || (reportType !== "Campaign" && showCampaignName)) &&
      (key !== "matchType" || reportType === "Keyword"),
    );
    const summary = summarizeDetailRows(tableRows);
    const formatRowValue = (row: MonthOnMonthRow, key: DetailSortKey): string => {
      const value = rowSortValue(row, key);
      switch (key) {
        case "campaignName": return row.campaignName || "—";
        case "itemName": return row.itemName || "—";
        case "brandName": return row.brandName || "—";
        case "adType": return row.adType;
        case "category": return row.category || "—";
        case "city": return row.city || "—";
        case "bcg": return row.bcg || "—";
        case "activeDays": return formatCount(Number(value));
        case "dailyBudget": return row.dailyBudget > 0 ? formatCurrency(row.dailyBudget) : "—";
        case "spend": return formatCurrency(row.spend);
        case "budgetGap": {
          if (row.dailyBudget <= 0) return "—";
          const gap = Number(value);
          return `${formatCurrency(Math.abs(gap))} ${gap > 0 ? "behind" : gap < 0 ? "over" : "on target"}`;
        }
        case "budgetTarget": return Number(value) > 0 ? formatCurrency(Number(value)) : "—";
        case "revenue": return formatCurrency(row.revenue);
        case "impressions": return formatCount(row.impressions);
        case "clicks": return formatCount(row.clicks);
        case "sameSkuOrders": return formatCount(row.sameSkuOrders);
        case "otherSkuOrders": return formatCount(row.otherSkuOrders);
        case "orders": return formatCount(row.orders);
        case "cpc": return row.clicks > 0 ? formatCurrency(Number(value)) : "—";
        case "aov": return row.orders > 0 ? formatCurrency(Number(value)) : "—";
        case "roi": return row.spend > 0 ? `${(Number(value) * 100).toFixed(2)}%` : "—";
        case "ctr": return row.impressions > 0 ? `${(Number(value) * 100).toFixed(2)}%` : "—";
        case "cvr": return row.clicks > 0 ? `${(Number(value) * 100).toFixed(2)}%` : "—";
        case "roas": return row.spend > 0 ? `${Number(value).toFixed(2)}×` : "—";
        case "acos": return row.revenue > 0 ? `${(Number(value) * 100).toFixed(2)}%` : "—";
        case "campaignType": return row.campaignType || "—";
        case "campaignStatus": return row.campaignStatus || "—";
        case "matchType": return row.matchType || "—";
        case "monthKey": return formatMonth(row.monthKey);
        case "atc": return formatCount(row.atc);
      }
    };
    const summaryValue = (key: DetailSortKey): string => {
      const gap = summary.budgetTarget - summary.spend;
      switch (key) {
        case "activeDays": return formatCount(summary.activeDays);
        case "dailyBudget": return summary.dailyBudget > 0 ? formatCurrency(summary.dailyBudget) : "—";
        case "spend": return formatCurrency(summary.spend);
        case "budgetGap": return summary.budgetTarget > 0
          ? `${formatCurrency(Math.abs(gap))} ${gap > 0 ? "behind" : gap < 0 ? "over" : "on target"}`
          : "—";
        case "budgetTarget": return summary.budgetTarget > 0 ? formatCurrency(summary.budgetTarget) : "—";
        case "revenue": return formatCurrency(summary.revenue);
        case "impressions": return formatCount(summary.impressions);
        case "clicks": return formatCount(summary.clicks);
        case "sameSkuOrders": return formatCount(summary.sameSkuOrders);
        case "otherSkuOrders": return formatCount(summary.otherSkuOrders);
        case "orders": return formatCount(summary.orders);
        case "cpc": return summary.clicks > 0 ? formatCurrency(summary.spend / summary.clicks) : "—";
        case "aov": return summary.orders > 0 ? formatCurrency(summary.revenue / summary.orders) : "—";
        case "roi": return summary.spend > 0
          ? `${(((summary.revenue - summary.spend) / summary.spend) * 100).toFixed(2)}%`
          : "—";
        case "ctr": return summary.impressions > 0
          ? `${((summary.clicks / summary.impressions) * 100).toFixed(2)}%`
          : "—";
        case "cvr": return summary.clicks > 0
          ? `${((summary.orders / summary.clicks) * 100).toFixed(2)}%`
          : "—";
        case "roas": return summary.spend > 0 ? `${(summary.revenue / summary.spend).toFixed(2)}×` : "—";
        case "acos": return summary.revenue > 0
          ? `${((summary.spend / summary.revenue) * 100).toFixed(2)}%`
          : "—";
        case "atc": return formatCount(summary.atc);
        default: return "";
      }
    };
    const sortableHeader = (key: DetailSortKey) => {
      const definition = detailColumnDefinitions.find((column) => column.key === key);
      const label = key === "itemName"
        ? reportType === "Campaign" ? "Campaign" : reportType === "Product" ? "Product" : "Keyword"
        : definition?.label ?? key;
      const columnIndex = detailColumnOrder.indexOf(key);
      const menuOpen = openDetailColumnMenu?.period === period && openDetailColumnMenu.key === key;
      return (
        <th
          key={key}
          scope="col"
          draggable
          aria-sort={detailSort.key === key ? detailSort.direction === "asc" ? "ascending" : "descending" : "none"}
          onDragStart={(event) => {
            setDraggedDetailColumn(key);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", key);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const draggedKey = detailColumnDefinitions.find(
              (column) => column.key === event.dataTransfer.getData("text/plain"),
            )?.key ?? draggedDetailColumn;
            if (draggedKey) reorderDetailColumn(draggedKey, key);
          }}
          onDragEnd={() => setDraggedDetailColumn(null)}
          className={draggedDetailColumn === key ? "raw-campaign-column-dragging" : ""}
        >
          <div className="raw-campaign-column-heading">
            <button type="button" onClick={() => updateDetailSort(key)} className="table-sort-button whitespace-nowrap">
              {label}
              <span aria-hidden="true">
                {detailSort.key === key ? detailSort.direction === "asc" ? "↑" : "↓" : "↕"}
              </span>
            </button>
            <span className="raw-campaign-column-actions">
              <button
                type="button"
                className="raw-campaign-column-menu-trigger"
                aria-label={`${label} column options`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={`${label} column options`}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpenDetailColumnMenu((current) =>
                    current?.period === period && current.key === key ? null : { period, key },
                  );
                }}
              >
                ⋯
              </button>
              {menuOpen && (
                <span className="raw-campaign-column-menu" role="menu" aria-label={`${label} column options`}>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={columnIndex === 0}
                    onClick={() => {
                      moveDetailColumn(key, -1);
                      setOpenDetailColumnMenu(null);
                    }}
                  >
                    Move left
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={columnIndex === detailColumnOrder.length - 1}
                    onClick={() => {
                      moveDetailColumn(key, 1);
                      setOpenDetailColumnMenu(null);
                    }}
                  >
                    Move right
                  </button>
                </span>
              )}
            </span>
          </div>
        </th>
      );
    };
    return (
      <section className="panel min-w-0 space-y-3">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">{title}</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {formatCount(tableRows.length)} matching rows · showing {formatCount(visibleRows.length)} · {formatCount(selectedRows.size)} selected
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {selectedRows.size > 0 && (
              <button
                type="button"
                onClick={() => period === "A" ? setSelectedRowsA(new Set()) : setSelectedRowsB(new Set())}
                className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
              >
                Clear selection
              </button>
            )}
            <button
              type="button"
              onClick={() => setDetailColumnOrder(detailColumnDefinitions.map(({ key }) => key))}
              className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
              title="Restore the default column order for both period tables"
            >
              Reset columns
            </button>
            {reportType !== "Campaign" && (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showCampaignName}
                  onChange={(event) => setShowCampaignName(event.currentTarget.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                Show campaign name
              </label>
            )}
          </div>
        </header>
        {tableRows.length === 0 ? (
          <p className="rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
            No rows match this period and the selected filters.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-color)]">
              <table className="data-table min-w-[1900px]">
                <thead>
                  <tr>
                    <th scope="col">Select</th>
                    {visibleColumnOrder.map((key) => sortableHeader(key))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const key = detailRowKey(row);
                    const selected = selectedRows.has(key);
                    const gap = row.dailyBudget * daysBetweenInclusive(row.startDate, row.endDate) - row.spend;
                    return (
                      <tr
                        key={key}
                        className={selected ? period === "A" ? "mom-row-selected-a" : "mom-row-selected-b" : ""}
                      >
                        <td>
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleDetailRowSelection(period, key)}
                            aria-label={`Select ${row.campaignName || row.itemName} in Period ${period}`}
                            className="accent-[var(--accent-primary)]"
                          />
                        </td>
                        {visibleColumnOrder.map((columnKey) => (
                          <td
                            key={columnKey}
                            className={columnKey === "budgetGap"
                              ? gap > 0 ? "period-comparison-positive" : gap < 0 ? "period-comparison-negative" : ""
                              : ""}
                          >
                            {columnKey === "campaignName" && row.campaignUrl ? (
                              <a
                                href={row.campaignUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open campaign in Zepto"
                                aria-label={`Open campaign ${row.campaignName} in Zepto`}
                                className="inline-flex max-w-full items-center gap-1 text-[var(--accent-primary)] underline decoration-transparent underline-offset-2 transition hover:decoration-current"
                              >
                                <span className="truncate">{formatRowValue(row, columnKey)}</span>
                                <IconExternalLink size={14} aria-hidden="true" />
                              </a>
                            ) : formatRowValue(row, columnKey)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <th scope="row">Total</th>
                    {visibleColumnOrder.map((key, index) => (
                      <td key={key} className={key === "budgetGap"
                        ? summary.budgetTarget - summary.spend > 0
                          ? "period-comparison-positive"
                          : summary.budgetTarget - summary.spend < 0
                            ? "period-comparison-negative"
                            : ""
                        : ""}
                      >
                        {index === 0
                          ? `${formatCount(summary.campaignCount)} campaigns`
                          : summaryValue(key)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
            {visibleRows.length < sortedRows.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + 100)}
                className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
              >
                Show 100 more rows
              </button>
            )}
          </>
        )}
      </section>
    );
  };

  const isRunning = run?.action === "mom" && run.status === "running";
  const anotherTaskIsRunning = run?.status === "running" && run.action !== "mom";
  const reportTypeAvailable = rows.some((row) => row.reportType === reportType);
  const activeAdTypes = selectedAdTypes.length ? selectedAdTypes.join(", ") : "none";
  const kpiCards: Array<{ label: string; value: string; hint: string }> = [
    { label: "Spend · Period A", value: formatCurrency(totalsA.spend), hint: `${formatCount(rowsA.length)} rows` },
    { label: "Revenue · Period A", value: formatCurrency(totalsA.revenue), hint: `${reportType} · ${activeAdTypes}` },
    { label: "Orders · Period A", value: formatCount(totalsA.orders), hint: `AOV ${formatCurrency(metricValue(totalsA, "aov"))}` },
    { label: "ROAS · Period A", value: `${metricValue(totalsA, "roas").toFixed(2)}×`, hint: `ROI ${(metricValue(totalsA, "roi") * 100).toFixed(2)}% · ACOS ${(metricValue(totalsA, "acos") * 100).toFixed(2)}%` },
    { label: "Add to cart · Period A", value: formatCount(totalsA.atc), hint: "ATC events" },
    { label: "Campaigns · Period A", value: formatCount(totalsA.campaignCount), hint: totalsA.dailyBudget > 0 ? `Daily DRR ${formatCurrency(totalsA.dailyBudget)}` : "Distinct campaign names" },
  ];

  return (
    <main className="min-h-screen bg-[var(--background)] px-4 py-6 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-[1800px] space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-2 text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              aria-label="Back to dashboard"
              title="Back to dashboard"
            >
              <IconArrowLeft size={18} />
            </button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-primary)]">Monthly performance</p>
              <h1 className="mt-1 text-2xl font-semibold">Month on Month</h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Compare whole months, filter the report dimensions, and inspect Product, Keyword, or Campaign performance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void downloadWorkbook()}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm font-semibold transition hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <IconDownload size={17} />
            {downloading ? "Preparing workbook..." : "Download merged workbook"}
          </button>
        </header>

        <section className="panel space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Refresh month-on-month data</h2>
              <p className="mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
                Runs the MOM downloader from the selected start month using your chosen brand, ad format, and report scope,
                then merges the results into the workbook used by this page.
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Choose an option in every field; choose an All option to include that entire scope.
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Starting a new MOM run stops any older MOM downloader (including one started in the VS Code terminal) before using these selections.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-[150px] gap-1 text-xs font-medium text-[var(--text-secondary)]">
                Start month
                <input
                  type="month"
                  value={startMonth}
                  onChange={(event) => setStartMonth(event.currentTarget.value)}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  disabled={anotherTaskIsRunning || busy}
                />
              </label>
              <label className="grid min-w-[150px] gap-1 text-xs font-medium text-[var(--text-secondary)]">
                Download brand
                <select
                  value={downloadBrand}
                  onChange={(event) => setDownloadBrand(event.currentTarget.value as DownloadBrand)}
                  disabled={anotherTaskIsRunning || busy}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                >
                  <option value="">Choose a brand...</option>
                  {downloadBrands.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid min-w-[190px] gap-1 text-xs font-medium text-[var(--text-secondary)]">
                Ad format
                <select
                  value={downloadAdType}
                  onChange={(event) => setDownloadAdType(event.currentTarget.value as DownloadAdType)}
                  disabled={anotherTaskIsRunning || busy}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                >
                  <option value="">Choose an ad format...</option>
                  {downloadAdTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid min-w-[165px] gap-1 text-xs font-medium text-[var(--text-secondary)]">
                Report data
                <select
                  value={downloadDataType}
                  onChange={(event) => setDownloadDataType(event.currentTarget.value as DownloadDataType)}
                  disabled={anotherTaskIsRunning || busy}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                >
                  <option value="">Choose a report scope...</option>
                  {downloadDataTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {isRunning && (
                <button
                  type="button"
                  onClick={() => void stopDownload()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-error)] px-3 py-2 text-sm font-semibold text-[var(--accent-error)] disabled:opacity-50"
                >
                  Stop downloader
                </button>
              )}
              <button
                type="button"
                onClick={() => void startDownload()}
                disabled={
                  busy || loading || !startMonth || !downloadBrand || !downloadAdType || !downloadDataType ||
                  anotherTaskIsRunning || isUnsupportedDownloadSelection
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconRefresh size={17} />
                {busy
                  ? isRunning ? "Stopping previous run..." : "Starting..."
                  : anotherTaskIsRunning
                    ? "Another task is running"
                    : isRunning ? "Stop & run selected options" : "Run MOM downloader"}
              </button>
            </div>
          </div>
          {downloadAdType === "SD" && (
            <p role="status" className="text-xs text-[var(--text-secondary)]">
              {downloadDataType === "ALL"
                ? "Sponsored Display is available for Campaign reports only; All reports will skip SD for Product and Keyword."
                : downloadDataType === "CAMPAIGN"
                  ? "Sponsored Display will run for Campaign reports."
                  : "Sponsored Display is only supported for Campaign reports. Choose Campaign or All reports to continue."}
            </p>
          )}
          {run?.action === "mom" && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="font-semibold">
                  Downloader: <span className="capitalize">{run.status}</span>
                  {run.exitCode !== null && ` (exit ${run.exitCode})`}
                </p>
                {run.awaitingOtp && (
                  <form onSubmit={(event) => void submitOtp(event)} className="flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                      Zepto OTP
                      <input
                        type="password"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={8}
                        value={otp}
                        onChange={(event) => setOtp(event.currentTarget.value)}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-sm font-semibold disabled:opacity-50"
                    >
                      Submit OTP
                    </button>
                  </form>
                )}
              </div>
              {run.output && (
                <pre role="log" aria-live="polite" aria-label="MOM downloader terminal output" className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/5 p-3 text-xs text-[var(--text-secondary)]">
                  {run.output}
                </pre>
              )}
              {run.status === "running" && (
                <form onSubmit={(event) => void submitTerminalInput(event)} className="mt-3 flex flex-wrap items-end gap-2">
                  <label htmlFor="mom-terminal-input" className="grid min-w-[220px] flex-1 gap-1 text-xs text-[var(--text-secondary)]">
                    {run.awaitingInput ? "The script is waiting for input" : "Terminal input"}
                    <input
                      id="mom-terminal-input"
                      type="text"
                      maxLength={500}
                      autoComplete="off"
                      value={terminalInput}
                      onChange={(event) => setTerminalInput(event.currentTarget.value)}
                      disabled={!run.awaitingInput || busy}
                      placeholder={run.awaitingInput ? "Enter the response shown in the output" : "Input will be enabled when the script prompts"}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={!run.awaitingInput || busy || !terminalInput.trim()}
                    className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy && run.awaitingInput ? "Sending..." : "Send input"}
                  </button>
                </form>
              )}
            </div>
          )}
          {runnerError && <p role="alert" className="text-sm text-[var(--accent-error)]">{runnerError}</p>}
          {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}
        </section>

        {!reportTypeAvailable && !loading && !dataError && (
          <p role="status" className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
            {reportType} data is not present in the current merged workbook snapshot. Run the MOM downloader to merge the available {reportType.toLowerCase()} sheets.
          </p>
        )}
        {dataError && (
          <p role="alert" className="rounded-xl border border-[var(--accent-error)]/40 bg-[var(--surface-raised)] p-4 text-sm text-[var(--accent-error)]">
            {dataError}
          </p>
        )}

        <div className="mom-report-layout">
          <aside className="panel mom-report-filter-rail space-y-3">
            <div>
              <h2 className="text-sm font-bold">Campaign filters</h2>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Reference scope: Engage, Fiama, Nimyle, and Savlon; excludes Dermafique and unmapped rows.
              </p>
            </div>
            <button
              type="button"
              onClick={applyMtyReferenceScope}
              disabled={!monthOptions.length || loading}
              className="w-full rounded-xl border border-[var(--accent-primary)] bg-[var(--surface-selected)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Match MTY reference
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((visible) => !visible)}
              aria-expanded={showFilters}
              className="w-full rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
            >
              {showFilters ? "Hide filters" : "Show filters"}
            </button>
            {showFilters && (
              <div className="grid gap-3">
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  Report
                  <select
                    value={reportType}
                    onChange={(event) => setReportType(event.currentTarget.value as ReportType)}
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    {reportTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <details className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)]">
                  <summary className="cursor-pointer px-3 py-2 text-sm text-[var(--text-primary)]">
                    Brand · {selectedBrands === null ? "All brands" : selectedBrands.length === 0 ? "None selected" : `${selectedBrands.length} selected`}
                  </summary>
                  <div className="grid max-h-48 gap-1 overflow-y-auto border-t border-[var(--border-color)] p-2 text-xs text-[var(--text-secondary)]">
                    <label className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-[var(--surface-hover)]">
                      <input
                        type="checkbox"
                        checked={selectedBrands === null}
                        onChange={(event) => setSelectedBrands(event.currentTarget.checked ? null : [])}
                      />
                      All brands
                    </label>
                    {brandFilterOptions.map((brand) => (
                      <label key={brand} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-[var(--surface-hover)]">
                        <input
                          type="checkbox"
                          checked={selectedBrands === null || selectedBrands.includes(brand)}
                          onChange={() => toggleBrand(brand)}
                        />
                        <span className="truncate">{brand}</span>
                      </label>
                    ))}
                  </div>
                </details>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  Category
                  <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    <option value="all">All categories</option>
                    {categoryOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  City
                  <select value={selectedCity} onChange={(event) => setSelectedCity(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    <option value="all">All cities</option>
                    {cityOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  BCG
                  <select value={selectedBcg} onChange={(event) => setSelectedBcg(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    <option value="all">All BCG values</option>
                    {bcgOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  Campaign contains
                  <input
                    type="search"
                    list="mom-campaign-options"
                    value={selectedCampaign === "all" ? "" : selectedCampaign}
                    onChange={(event) => setSelectedCampaign(event.currentTarget.value || "all")}
                    placeholder="All campaigns"
                    autoComplete="off"
                    className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                  <datalist id="mom-campaign-options">
                    {campaignOptions.map((option) => <option key={option} value={option} />)}
                  </datalist>
                </label>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  Campaign type
                  <select value={selectedCampaignType} onChange={(event) => setSelectedCampaignType(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    <option value="all">All campaign types</option>
                    {campaignTypeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                  Detail month
                  <select value={selectedMonth} onChange={(event) => setSelectedMonth(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    <option value="all">All months in period</option>
                    {monthOptions.map((option) => <option key={option} value={option}>{formatMonth(option)}</option>)}
                  </select>
                </label>
                <label className="relative grid gap-1 text-xs text-[var(--text-secondary)]">
                  Search
                  <span className="relative">
                    <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.currentTarget.value)}
                      placeholder="Product, keyword, campaign..."
                      className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
                    />
                  </span>
                </label>
                <fieldset className="grid gap-2">
                  <legend className="mb-1 text-xs text-[var(--text-secondary)]">Ad format · {selectedAdTypes.length} selected</legend>
                  <button
                    type="button"
                    aria-pressed={availableAdTypes.every((adType) => selectedAdTypes.includes(adType))}
                    onClick={() => setSelectedAdTypes(availableAdTypes)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-semibold ${availableAdTypes.every((adType) => selectedAdTypes.includes(adType)) ? "border-[var(--accent-primary)] bg-[var(--surface-selected)]" : "border-[var(--border-color)]"}`}
                  >
                    All formats
                  </button>
                  {availableAdTypes.map((adType) => (
                    <button
                      key={adType}
                      type="button"
                      aria-pressed={selectedAdTypes.includes(adType)}
                      onClick={() => toggleAdType(adType)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-semibold ${selectedAdTypes.includes(adType) ? "border-[var(--accent-primary)] bg-[var(--surface-selected)]" : "border-[var(--border-color)]"}`}
                    >
                      {adType === "SP" ? "Sponsored Products (SP)" : adType === "SB" ? "Sponsored Brands (SB)" : "Sponsored Display (SD)"}
                    </button>
                  ))}
                </fieldset>
              </div>
            )}
            <div className="flex flex-wrap gap-2 border-t border-[var(--border-color)] pt-3 text-xs text-[var(--text-secondary)]">
              <span>{loading ? "Loading workbook data..." : `${formatCount(filteredRows.length)} matching rows`}</span>
              <span>·</span>
              <span>{reportType}</span>
              <span>·</span>
              <span>{activeAdTypes} formats</span>
            </div>
          </aside>

          <div className="mom-report-content space-y-5">
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">Month-only period selection</p>
                  <h2 className="mt-1 text-base font-semibold">Choose comparison periods</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Each period includes complete calendar months, including the first and last month selected.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodA(periodB);
                    setPeriodB(periodA);
                  }}
                  className="rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
                >
                  Swap periods
                </button>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {([
                  ["Period A", periodA, setPeriodA],
                  ["Period B", periodB, setPeriodB],
                ] as const).map(([label, range, setter]) => (
                  <fieldset key={label} className="grid gap-3 rounded-xl border border-[var(--border-color)] p-3 sm:grid-cols-2">
                    <legend className="px-1 text-xs font-semibold">{label}</legend>
                    <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                      From month
                      <input
                        type="month"
                        value={range.from}
                        min={monthOptions[0]}
                        max={monthOptions[monthOptions.length - 1]}
                        onChange={(event) => selectRangeMonth(setter, "from", event.currentTarget.value)}
                        disabled={!monthOptions.length}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-[var(--text-secondary)]">
                      To month
                      <input
                        type="month"
                        value={range.to}
                        min={monthOptions[0]}
                        max={monthOptions[monthOptions.length - 1]}
                        onChange={(event) => selectRangeMonth(setter, "to", event.currentTarget.value)}
                        disabled={!monthOptions.length}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      />
                    </label>
                  </fieldset>
                ))}
              </div>
            </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {kpiCards.map((card) => (
            <article key={card.label} className="panel min-w-0">
              <p className="text-xs font-medium text-[var(--text-secondary)]">{card.label}</p>
              <p className="mt-2 truncate text-xl font-bold tabular-nums">{card.value}</p>
              <p className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">{card.hint}</p>
            </article>
          ))}
        </section>

        <PeriodComparisonMatrix
          title="Period A vs Period B"
          description="Select the metrics to compare. Totals and derived rates use the same report, ad-format, and dimension filters above."
          rows={comparisonRows}
          metrics={allComparisonMetrics}
          periodA={periodDatesA}
          periodB={periodDatesB}
          loading={loading}
          error={dataError}
          formatCurrency={formatCurrency}
          formatNumber={formatCount}
          preferences={comparisonPreferences}
          onPreferencesChange={setComparisonPreferences}
        />

        <section className="panel min-w-0 space-y-3">
          <div>
            <p className="eyebrow">Period A</p>
            <h2 className="mt-1 text-base font-semibold">Monthly performance breakdown</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Budget target is daily budget multiplied by the number of dates covered in the source workbook.
            </p>
          </div>
          {monthlyBreakdown.length === 0 ? (
            <p className="rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
              No monthly data matches Period A and the selected filters.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--border-color)]">
              <table className="data-table min-w-[1900px]">
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col">Campaigns</th>
                    <th scope="col">ATC</th>
                    <th scope="col">Daily budget</th>
                    <th scope="col">Budget target</th>
                    <th scope="col">Spend</th>
                    <th scope="col">Budget gap</th>
                    <th scope="col">Revenue</th>
                    <th scope="col">Orders</th>
                    <th scope="col">Same SKU orders</th>
                    <th scope="col">Other SKU orders</th>
                    <th scope="col">Impressions</th>
                    <th scope="col">Clicks</th>
                    <th scope="col">CPC</th>
                    <th scope="col">AOV</th>
                    <th scope="col">ROI</th>
                    <th scope="col">CTR</th>
                    <th scope="col">CVR</th>
                    <th scope="col">ROAS</th>
                    <th scope="col">ACOS</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyBreakdown.map((month) => {
                    const targetBudget = month.dailyBudget * month.daysCovered;
                    return (
                      <tr key={month.monthKey}>
                        <th scope="row">{formatMonth(month.monthKey)}</th>
                        <td>{formatCount(month.campaignCount)}</td>
                        <td>{formatCount(month.atc)}</td>
                        <td>{month.dailyBudget > 0 ? formatCurrency(month.dailyBudget) : "—"}</td>
                        <td>{targetBudget > 0 ? formatCurrency(targetBudget) : "—"}</td>
                        <td>{formatCurrency(month.spend)}</td>
                        <td>{targetBudget > 0 ? formatCurrency(targetBudget - month.spend) : "—"}</td>
                        <td>{formatCurrency(month.revenue)}</td>
                        <td>{formatCount(month.orders)}</td>
                        <td>{formatCount(month.sameSkuOrders)}</td>
                        <td>{formatCount(month.otherSkuOrders)}</td>
                        <td>{formatCount(month.impressions)}</td>
                        <td>{formatCount(month.clicks)}</td>
                        <td>{month.clicks > 0 ? formatCurrency(month.spend / month.clicks) : "—"}</td>
                        <td>{month.orders > 0 ? formatCurrency(month.revenue / month.orders) : "—"}</td>
                        <td>{month.spend > 0 ? `${(((month.revenue - month.spend) / month.spend) * 100).toFixed(2)}%` : "—"}</td>
                        <td>{month.impressions > 0 ? `${((month.clicks / month.impressions) * 100).toFixed(2)}%` : "—"}</td>
                        <td>{month.clicks > 0 ? `${((month.orders / month.clicks) * 100).toFixed(2)}%` : "—"}</td>
                        <td>{month.spend > 0 ? `${(month.revenue / month.spend).toFixed(2)}×` : "—"}</td>
                        <td>{month.revenue > 0 ? `${((month.spend / month.revenue) * 100).toFixed(2)}%` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {renderRowsTable(detailRowsA, "Period A detail", "A", selectedRowsA)}
        {renderRowsTable(detailRowsB, "Period B detail", "B", selectedRowsB)}
          </div>
        </div>
      </div>
    </main>
  );
}

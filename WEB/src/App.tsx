import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  IconArrowUpRight,
  IconArrowLeft,
  IconCalendar,
  IconChartLine,
  IconCircleCheck,
  IconCopy,
  IconGripVertical,
  IconHistory,
  IconLayoutDashboard,
  IconMaximize,
  IconMinus,
  IconMoon,
  IconRefresh,
  IconShoppingBag,
  IconSparkles,
  IconSun,
  IconTargetArrow,
  IconTerminal2,
  IconX,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import EngageDailyTable, { type EngageDailyPreferences } from "@/components/ui/engage-daily-table";
import AnalyticsBento from "@/components/ui/analytics-bento";
import HoverTraceBarChart from "@/components/ui/hover-trace-bar-chart";
import type { DateRange } from "react-day-picker";
import RangeCalendar from "@/components/ui/c-calendar-16";
import {
  PeriodComparisonMatrix,
  type PeriodComparisonMetric,
  type PeriodComparisonMetricKey,
  type PeriodComparisonPreferences,
} from "@/components/ui/period-comparison-matrix";
import CategoryWorkspace from "@/components/ui/category-workspace";
import PeriodComparisonTable from "@/components/ui/period-comparison-table";
import TerminalPage from "@/components/TerminalPage";
import ProductKeywordReport, { reportIcons } from "@/components/ProductKeywordReport";
import MonthOnMonthReport from "@/components/MonthOnMonthReport";

type AdType = "PLA" | "PCA" | "SD";
type ComparisonRange = { from: string; to: string };
type ChartPoint = { date: string; totals: Totals };
type CampaignMetric = {
  brand: string;
  adType: AdType;
  date: string;
  category: string;
  city: string;
  bcg: string;
  campaigns: number;
  spend: number;
  revenue: number;
  orders: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
  clicks: number;
  impressions: number;
};
type CampaignRawRecord = {
  id: string;
  brand: string;
  adType: AdType;
  date: string;
  campaignName: string;
  campaignUrl: string;
  category: string;
  city: string;
  bcg: string;
  campaigns: number;
  dailyBudget: number;
  spend: number;
  revenue: number;
  orders: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
  clicks: number;
  impressions: number;
};
type Totals = Omit<CampaignMetric, "brand" | "adType" | "date" | "category" | "city" | "bcg">;
type DashboardTab = "overview" | "brands" | "formats" | "product-report" | "keyword-report" | "month-on-month";
type ReportView = "product" | "keyword";
type DashboardWidgetId = "brands" | "categories" | "pulse" | "revenue" | "spend" | "engage-daily" | "analytics-insights" | "hover-trace" | "brand-performance" | "formats";
type WidgetLayout = { columns: number; height: number; order: number };
type DashboardLayout = Record<DashboardWidgetId, WidgetLayout>;
type DashboardWidgetStatus = "open" | "minimized" | "closed";
type DashboardWidgetVisibility = Record<DashboardWidgetId, DashboardWidgetStatus>;
type ComparisonPreferencesByPanel = {
  spendDelivery: PeriodComparisonPreferences;
  revenueOrders: PeriodComparisonPreferences;
};
type DashboardPreferences = {
  selectedBrand: string[] | null;
  selectedCategory: string[] | null;
  selectedCity: string[] | null;
  selectedBcg: string[] | null;
  selectedType: AdType | "All";
  period: ComparisonRange;
  comparisonPeriodB: ComparisonRange;
  layout: DashboardLayout;
  widgetVisibility: DashboardWidgetVisibility;
  colorMode: ColorMode;
  activeTab: DashboardTab;
  comparison: ComparisonPreferencesByPanel;
  engageDaily: EngageDailyPreferences;
};
type DashboardActivityEvent = { timestamp: string; category: string; description: string };
type BreakdownRow = { label: string; totals: Totals; dailySetDrr: number };
type ColorMode = "dark" | "light";
type TaskClockRun = {
  action: string;
  status: "running" | "completed" | "failed" | "cancelled";
  startedAt: string;
  elapsedMs: number;
  averageDurationMs: number | null;
  averageItemDurationMs: number | null;
  queuedCount: number | null;
  downloadedCount: number;
  estimatedRemainingMs: number | null;
};
type CampaignFilterOptions = { brands: string[]; categories: string[]; cities: string[]; bcgs: string[] };
type SortDirection = "asc" | "desc";
type BreakdownSortKey = "label" | keyof Totals | "dailySetDrr" | "dailyGap" | "roas" | "acos";
type CampaignConfirmations = Record<string, string>;
type LoginNotice = { status: "success" | "error"; message: string };
type RawDerivedMetricKey = "aov" | "roi" | "ctr" | "cvr" | "roas" | "acos" | "cpc";
type AggregatedCampaignRawRecord = Omit<CampaignRawRecord, "date">;
type RawCampaignColumnKey =
  | "campaignName"
  | "brand"
  | "adType"
  | "category"
  | "city"
  | "bcg"
  | "campaigns"
  | "dailyBudget"
  | "spend"
  | "drrGap"
  | "revenue"
  | "impressions"
  | "clicks"
  | "sameSkuOrders"
  | "otherSkuOrders"
  | "orders"
  | RawDerivedMetricKey;
type RawCampaignSortKey = RawCampaignColumnKey;
type RawCampaignTotals = Pick<
  CampaignRawRecord,
  "campaigns" | "dailyBudget" | "spend" | "revenue" | "orders" | "sameSkuOrders" | "otherSkuOrders" | "clicks" | "impressions"
>;
type BcgSummaryRow = Pick<
  CampaignRawRecord,
  "dailyBudget" | "spend" | "revenue" | "orders" | "sameSkuOrders" | "otherSkuOrders" | "clicks" | "impressions"
> & { bcg: string; campaigns: number };
type BcgSummaryColumnKey =
  | "bcg"
  | "periodChange"
  | "campaigns"
  | "dailyBudget"
  | "spend"
  | "roas"
  | "acos"
  | "roi"
  | "revenue"
  | "ctr"
  | "cvr"
  | "cpc"
  | "impressions"
  | "clicks"
  | "sameSkuOrders"
  | "otherSkuOrders"
  | "orders"
  | "spendShare"
  | "aov";
const campaignConfirmationStorageKey = "itc-zepto-campaign-confirmations-v1";
const campaignConfirmationLogStorageKey = "itc-zepto-campaign-confirmations-log-v1";
const rawCampaignColumnOrderStorageKey = "itc-zepto-raw-campaign-column-order-v1";
const bcgSummaryColumnOrderStorageKey = "itc-zepto-bcg-summary-column-order-v1";
const rawCampaignColumns: Array<{ key: RawCampaignColumnKey; label: string }> = [
  { key: "campaignName", label: "Campaign name" },
  { key: "brand", label: "Brand" },
  { key: "adType", label: "Ad format" },
  { key: "category", label: "Category" },
  { key: "city", label: "City" },
  { key: "bcg", label: "BCG" },
  { key: "campaigns", label: "Active days" },
  { key: "dailyBudget", label: "Daily set DRR" },
  { key: "spend", label: "Spend" },
  { key: "drrGap", label: "Gap vs DRR" },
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
];
const bcgSummaryColumns: Array<{ key: BcgSummaryColumnKey; label: string }> = [
  { key: "bcg", label: "BCG" },
  { key: "periodChange", label: "Uplift / decline vs Period B" },
  { key: "campaigns", label: "Campaigns" },
  { key: "dailyBudget", label: "Set DRR total" },
  { key: "spend", label: "Spend" },
  { key: "roas", label: "ROAS" },
  { key: "acos", label: "ACOS" },
  { key: "roi", label: "ROI" },
  { key: "revenue", label: "Revenue" },
  { key: "ctr", label: "CTR" },
  { key: "cvr", label: "CVR" },
  { key: "cpc", label: "CPC" },
  { key: "impressions", label: "Impressions" },
  { key: "clicks", label: "Clicks" },
  { key: "sameSkuOrders", label: "Same SKU orders" },
  { key: "otherSkuOrders", label: "Other SKU orders" },
  { key: "orders", label: "Orders" },
  { key: "spendShare", label: "Spend share" },
  { key: "aov", label: "AOV" },
];

function previousDateRange(range: ComparisonRange): ComparisonRange {
  const start = dateFromInput(range.from);
  const end = dateFromInput(range.to);
  const duration = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - duration + 1);
  return { from: dateToInput(previousStart), to: dateToInput(previousEnd) };
}

function readRawCampaignColumnOrder(): RawCampaignColumnKey[] {
  try {
    const stored = window.localStorage.getItem(rawCampaignColumnOrderStorageKey);
    if (!stored) return rawCampaignColumns.map(({ key }) => key);
    const parsed: unknown = JSON.parse(stored);
    if (
      !Array.isArray(parsed) ||
      !parsed.every((key): key is RawCampaignColumnKey =>
        typeof key === "string" && rawCampaignColumns.some((column) => column.key === key),
      )
    ) {
      console.warn("Ignoring an invalid saved raw campaign column order.");
      return rawCampaignColumns.map(({ key }) => key);
    }

    return [...parsed, ...rawCampaignColumns
      .map(({ key }) => key)
      .filter((key) => !parsed.includes(key))];
  } catch (error) {
    console.warn("Could not restore the saved raw campaign column order.", error);
    return rawCampaignColumns.map(({ key }) => key);
  }
}

function readBcgSummaryColumnOrder(): BcgSummaryColumnKey[] {
  try {
    const stored = window.localStorage.getItem(bcgSummaryColumnOrderStorageKey);
    if (!stored) return bcgSummaryColumns.map(({ key }) => key);
    const parsed: unknown = JSON.parse(stored);
    if (
      !Array.isArray(parsed) ||
      !parsed.every((key): key is BcgSummaryColumnKey =>
        typeof key === "string" && bcgSummaryColumns.some((column) => column.key === key),
      )
    ) {
      console.warn("Ignoring an invalid saved BCG summary column order.");
      return bcgSummaryColumns.map(({ key }) => key);
    }
    const order = [...parsed];
    for (const [index, { key }] of bcgSummaryColumns.entries()) {
      if (order.includes(key)) continue;
      const nextDefaultKey = bcgSummaryColumns
        .slice(index + 1)
        .find((column) => order.includes(column.key))?.key;
      const insertAt = nextDefaultKey ? order.indexOf(nextDefaultKey) : order.length;
      order.splice(insertAt, 0, key);
    }
    return order;
  } catch (error) {
    console.warn("Could not restore the saved BCG summary column order.", error);
    return bcgSummaryColumns.map(({ key }) => key);
  }
}

function campaignRawMetricValue(
  totals: Pick<CampaignRawRecord, "revenue" | "orders" | "spend" | "clicks" | "impressions">,
  key: RawDerivedMetricKey,
): number | null {
  switch (key) {
    case "aov": return totals.orders > 0 ? totals.revenue / totals.orders : null;
    case "roi": return totals.spend > 0 ? ((totals.revenue - totals.spend) / totals.spend) * 100 : null;
    case "ctr": return totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : null;
    case "cvr": return totals.clicks > 0 ? (totals.orders / totals.clicks) * 100 : null;
    case "roas": return totals.spend > 0 ? totals.revenue / totals.spend : null;
    case "acos": return totals.revenue > 0 ? (totals.spend / totals.revenue) * 100 : null;
    case "cpc": return totals.clicks > 0 ? totals.spend / totals.clicks : null;
  }
}

function formatRawDerivedMetric(
  totals: Pick<CampaignRawRecord, "revenue" | "orders" | "spend" | "clicks" | "impressions">,
  key: RawDerivedMetricKey,
): string {
  const value = campaignRawMetricValue(totals, key);
  if (value === null) return "—";
  if (key === "aov" || key === "cpc") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  if (key === "roi" || key === "ctr" || key === "cvr" || key === "acos") return `${value.toFixed(2)}%`;
  return `${value.toFixed(2)}×`;
}

function aggregateRawCampaignRows(rows: CampaignRawRecord[]): AggregatedCampaignRawRecord[] {
  const grouped = new Map<string, AggregatedCampaignRawRecord>();
  const activeDates = new Map<string, Set<string>>();

  for (const row of rows) {
    const id = JSON.stringify([
      row.campaignName,
      row.brand,
      row.adType,
      row.category,
      row.city,
      row.bcg,
    ]);
    const aggregate = grouped.get(id);
    if (aggregate) {
      aggregate.dailyBudget += row.dailyBudget;
      aggregate.spend += row.spend;
      aggregate.revenue += row.revenue;
      aggregate.impressions += row.impressions;
      aggregate.clicks += row.clicks;
      aggregate.sameSkuOrders += row.sameSkuOrders;
      aggregate.otherSkuOrders += row.otherSkuOrders;
      aggregate.orders += row.orders;
      activeDates.get(id)?.add(row.date);
    } else {
      grouped.set(id, {
        ...row,
        id,
        campaigns: 1,
        dailyBudget: row.dailyBudget,
      });
      activeDates.set(id, new Set([row.date]));
    }
  }

  for (const [id, aggregate] of grouped) {
    aggregate.campaigns = activeDates.get(id)?.size ?? 1;
  }
  return [...grouped.values()];
}

function aggregateBcgSummaryRows(rows: CampaignRawRecord[], bcgLevels: string[]): BcgSummaryRow[] {
  const grouped = new Map<string, BcgSummaryRow>();
  const campaignIdsByBcg = new Map<string, Set<string>>();

  for (const bcg of bcgLevels) {
    grouped.set(bcg, {
      bcg,
      campaigns: 0,
      dailyBudget: 0,
      spend: 0,
      revenue: 0,
      orders: 0,
      sameSkuOrders: 0,
      otherSkuOrders: 0,
      clicks: 0,
      impressions: 0,
    });
    campaignIdsByBcg.set(bcg, new Set());
  }

  for (const row of rows) {
    const bcg = row.bcg.trim() || "Unmapped";
    const summary = grouped.get(bcg);
    if (!summary) continue;
    summary.dailyBudget += row.dailyBudget;
    summary.spend += row.spend;
    summary.revenue += row.revenue;
    summary.orders += row.orders;
    summary.sameSkuOrders += row.sameSkuOrders;
    summary.otherSkuOrders += row.otherSkuOrders;
    summary.clicks += row.clicks;
    summary.impressions += row.impressions;
    campaignIdsByBcg.get(bcg)?.add(JSON.stringify([row.brand, row.campaignName]));
  }

  for (const [bcg, summary] of grouped) {
    summary.campaigns = campaignIdsByBcg.get(bcg)?.size ?? 0;
  }
  return [...grouped.values()].filter((summary) =>
    summary.campaigns > 0 ||
    summary.dailyBudget !== 0 ||
    summary.spend !== 0 ||
    summary.revenue !== 0 ||
    summary.orders !== 0 ||
    summary.sameSkuOrders !== 0 ||
    summary.otherSkuOrders !== 0 ||
    summary.clicks !== 0 ||
    summary.impressions !== 0,
  );
}

function aggregateBcgSummaryTotals(rows: CampaignRawRecord[]): BcgSummaryRow {
  const campaignIds = new Set<string>();
  const totals: BcgSummaryRow = {
    bcg: "Total",
    campaigns: 0,
    dailyBudget: 0,
    spend: 0,
    revenue: 0,
    orders: 0,
    sameSkuOrders: 0,
    otherSkuOrders: 0,
    clicks: 0,
    impressions: 0,
  };
  for (const row of rows) {
    totals.dailyBudget += row.dailyBudget;
    totals.spend += row.spend;
    totals.revenue += row.revenue;
    totals.orders += row.orders;
    totals.sameSkuOrders += row.sameSkuOrders;
    totals.otherSkuOrders += row.otherSkuOrders;
    totals.clicks += row.clicks;
    totals.impressions += row.impressions;
    campaignIds.add(rawCampaignSelectionKey(row));
  }
  totals.campaigns = campaignIds.size;
  return totals;
}

function rawCampaignSelectionKey(row: Pick<CampaignRawRecord, "brand" | "campaignName">): string {
  return JSON.stringify([row.brand, row.campaignName]);
}

function serializeCampaignConfirmations(confirmations: CampaignConfirmations): string {
  return Object.entries(confirmations)
    .sort(([leftId], [rightId]) => leftId.localeCompare(rightId))
    .map(([id, savedAt]) => `${new Date(savedAt).toISOString()} | ${id}`)
    .join("\n");
}

function isCampaignMetric(value: unknown): value is CampaignMetric {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.brand === "string" &&
    (record.adType === "PLA" || record.adType === "PCA" || record.adType === "SD") &&
    typeof record.date === "string" &&
    typeof record.category === "string" &&
    typeof record.city === "string" &&
    typeof record.bcg === "string" &&
    ["campaigns", "spend", "revenue", "orders", "sameSkuOrders", "otherSkuOrders", "clicks", "impressions"]
      .every((key) => typeof record[key] === "number" && Number.isFinite(record[key]))
  );
}

function downloadCampaignConfirmationLog(confirmations: CampaignConfirmations) {
  try {
    const content = [
      "ITC Zepto campaign confirmation log",
      `Generated: ${new Date().toISOString()}`,
      "",
      serializeCampaignConfirmations(confirmations) || "No confirmations recorded yet.",
      "",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "campaign-confirmations.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Could not export campaign confirmation log.", error);
  }
}

function isCampaignRawRecord(value: unknown): value is CampaignRawRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.brand === "string" &&
    (record.adType === "PLA" || record.adType === "PCA" || record.adType === "SD") &&
    typeof record.date === "string" &&
    typeof record.campaignName === "string" &&
    typeof record.campaignUrl === "string" &&
    typeof record.category === "string" &&
    typeof record.city === "string" &&
    typeof record.bcg === "string" &&
    ["campaigns", "dailyBudget", "spend", "revenue", "orders", "sameSkuOrders", "otherSkuOrders", "clicks", "impressions"]
      .every((key) => typeof record[key] === "number" && Number.isFinite(record[key]))
  );
}

function readCampaignConfirmations(): CampaignConfirmations {
  try {
    const stored = window.localStorage.getItem(campaignConfirmationStorageKey);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch (error) {
    console.warn("Could not read campaign confirmation marks.", error);
    return {};
  }
}

function SortableHeader({
  label,
  direction,
  onClick,
}: {
  label: string;
  direction?: SortDirection;
  onClick: () => void;
}) {
  return (
    <th scope="col" aria-sort={direction ? direction === "asc" ? "ascending" : "descending" : "none"}>
      <button
        type="button"
        className="table-sort-button"
        aria-label={`Sort by ${label}${direction ? `, currently ${direction === "asc" ? "low to high" : "high to low"}` : ""}`}
        onClick={onClick}
      >
        {label}
        <span aria-hidden="true">{direction === "asc" ? "↑" : direction === "desc" ? "↓" : "↕"}</span>
      </button>
    </th>
  );
}

function compareSortValues(left: string | number, right: string | number): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });
}

function summarizeSelections(values: string[] | null, allLabel: string): string {
  if (values === null) return allLabel;
  if (values.length === 0) return "None selected";
  return values.length === 1 ? values[0] : `${values.length} selected`;
}

function CampaignFilters({
  className,
  showTypeFilter = true,
  selectedBrand,
  selectedCategory,
  selectedCity,
  selectedBcg,
  selectedType,
  options,
  onBrandChange,
  onCategoryChange,
  onCityChange,
  onBcgChange,
  onTypeChange,
}: {
  className?: string;
  showTypeFilter?: boolean;
  selectedBrand: string[] | null;
  selectedCategory: string[] | null;
  selectedCity: string[] | null;
  selectedBcg: string[] | null;
  selectedType: AdType | "All";
  options: CampaignFilterOptions;
  onBrandChange: (value: string[] | null) => void;
  onCategoryChange: (value: string[] | null) => void;
  onCityChange: (value: string[] | null) => void;
  onBcgChange: (value: string[] | null) => void;
  onTypeChange: (value: AdType | "All") => void;
}) {
  const [openFilter, setOpenFilter] = React.useState<string | null>(null);
  const [pinnedFilter, setPinnedFilter] = React.useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = React.useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const filters = [
    { label: "Brand", value: selectedBrand, allValue: "All brands", options: options.brands, onChange: onBrandChange },
    { label: "Category", value: selectedCategory, allValue: "All categories", options: options.categories, onChange: onCategoryChange },
    { label: "City", value: selectedCity, allValue: "All cities", options: options.cities, onChange: onCityChange },
    { label: "BCG", value: selectedBcg, allValue: "All BCG", options: options.bcgs, onChange: onBcgChange },
  ];

  React.useEffect(() => {
    if (!pinnedFilter) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setPinnedFilter(null);
        setOpenFilter(null);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [pinnedFilter]);

  const openFilterOptions = filters.find(({ label }) => label === openFilter)?.options;
  React.useLayoutEffect(() => {
    if (!openFilter) return;

    const updateMenuPosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const bounds = trigger.getBoundingClientRect();
      const padding = 8;
      const gap = 6;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const width = Math.min(Math.max(bounds.width, 200), viewportWidth - padding * 2);
      const left = Math.min(
        Math.max(bounds.left, padding),
        viewportWidth - width - padding,
      );
      const preferredHeight = Math.min(menu.scrollHeight, 300);
      const spaceBelow = Math.max(0, viewportHeight - bounds.bottom - gap - padding);
      const spaceAbove = Math.max(0, bounds.top - gap - padding);
      const opensAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
      const availableHeight = opensAbove ? spaceAbove : spaceBelow;
      const height = Math.min(preferredHeight, availableHeight);

      setMenuPosition({
        top: opensAbove ? bounds.top - gap - height : bounds.bottom + gap,
        left,
        width,
        maxHeight: availableHeight,
      });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [openFilter, openFilterOptions?.length]);

  const toggleOption = (
    selected: string[] | null,
    value: string,
    available: string[],
    onChange: (value: string[] | null) => void,
  ) => {
    const next = selected === null
      ? available.filter((item) => item !== value)
      : selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value];
    onChange(next.length === available.length ? null : next);
  };

  return (
    <div ref={containerRef} className={cn("campaign-slicers", className)}>
      <button
        type="button"
        className="campaign-filter-collapse"
        aria-expanded={!isCollapsed}
        aria-controls="campaign-filter-controls"
        onClick={() => setIsCollapsed((current) => !current)}
      >
        <span>{isCollapsed ? "Show filters" : "Hide filters"}</span>
        {isCollapsed ? <IconMaximize size={14} aria-hidden="true" /> : <IconMinus size={14} aria-hidden="true" />}
      </button>
      <div id="campaign-filter-controls" hidden={isCollapsed} className="campaign-filter-controls">
      {filters.map((filter) => {
        const isOpen = openFilter === filter.label;
        const isAllSelected = filter.value === null;
        const hasNoSelection = filter.value !== null && filter.value.length === 0;
        const selectedSummary = summarizeSelections(filter.value, filter.allValue);
        return (
          <div
            key={filter.label}
            className={cn("filter-slicer", isOpen && "is-open")}
            onMouseEnter={() => setOpenFilter(filter.label)}
            onMouseLeave={(event) => {
              const nextTarget = event.relatedTarget;
              if (nextTarget instanceof Node && menuRef.current?.contains(nextTarget)) return;
              if (pinnedFilter !== filter.label) setOpenFilter(null);
            }}
            onFocus={() => setOpenFilter(filter.label)}
            onBlur={(event) => {
              const nextTarget = event.relatedTarget;
              const focusRemainsInSlicer = nextTarget instanceof Node &&
                (event.currentTarget.contains(nextTarget) || menuRef.current?.contains(nextTarget));
              if (!focusRemainsInSlicer && pinnedFilter !== filter.label) {
                setOpenFilter(null);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setPinnedFilter(null);
                setOpenFilter(null);
              }
            }}
          >
            <span className="filter-slicer-label">{filter.label}</span>
            <button
              ref={isOpen ? triggerRef : null}
              type="button"
              className="filter-slicer-trigger"
              aria-label={`${filter.label}: ${selectedSummary}. Hover or click to choose multiple values.`}
              aria-haspopup="true"
              aria-expanded={isOpen}
              onClick={() => {
                if (pinnedFilter === filter.label) {
                  setPinnedFilter(null);
                  setOpenFilter(null);
                } else {
                  setPinnedFilter(filter.label);
                  setOpenFilter(filter.label);
                }
              }}
            >
              <span className="truncate">{selectedSummary}</span>
              <span aria-hidden="true" className="filter-slicer-chevron">{isOpen ? "⌃" : "⌄"}</span>
            </button>
            {isOpen && createPortal(
              <div
                ref={menuRef}
                className="filter-slicer-menu"
                role="group"
                aria-label={`${filter.label} options`}
                style={menuPosition ?? { visibility: "hidden" }}
                onMouseEnter={() => setOpenFilter(filter.label)}
                onMouseLeave={() => {
                  if (pinnedFilter !== filter.label) setOpenFilter(null);
                }}
              >
                <div className="filter-slicer-actions">
                  <button type="button" aria-pressed={isAllSelected} onClick={() => filter.onChange(null)}>
                    Select all
                  </button>
                  <button type="button" aria-pressed={hasNoSelection} onClick={() => filter.onChange([])}>
                    Clear
                  </button>
                </div>
                <div className="filter-slicer-options">
                  {filter.options.map((option) => {
                    const checked = isAllSelected || filter.value?.includes(option) === true;
                    return (
                      <label key={option} className="filter-slicer-option">
                        <input
                          type="checkbox"
                          aria-label={option}
                          checked={checked}
                          onChange={() => toggleOption(filter.value, option, filter.options, filter.onChange)}
                        />
                        <span className="filter-slicer-checkbox" aria-hidden="true">{checked ? "✓" : ""}</span>
                        <span className="truncate">{option}</span>
                      </label>
                    );
                  })}
                </div>
              </div>,
              document.body,
            )}
          </div>
        );
      })}
      {showTypeFilter && (
        <label className="filter-slicer">
          <span className="filter-slicer-label">CT · Campaign type</span>
          <select
            className="filter-slicer-trigger"
            value={selectedType}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onTypeChange(value === "All" || types.includes(value as AdType) ? value as AdType | "All" : "All");
            }}
          >
            <option value="All">All campaign types</option>
            {types.map((adType) => (
              <option key={adType} value={adType}>{typeNames[adType]}</option>
            ))}
          </select>
        </label>
      )}
      </div>
    </div>
  );
}

const minimumWidgetHeights: Record<DashboardWidgetId, number> = {
  brands: 400,
  categories: 400,
  pulse: 400,
  revenue: 420,
  spend: 420,
  "brand-performance": 280,
  formats: 280,
  "engage-daily": 480,
  "analytics-insights": 900,
  "hover-trace": 320,
};
const initialLayout: DashboardLayout = {
  brands: { columns: 4, height: 500, order: 1 },
  categories: { columns: 4, height: 500, order: 2 },
  pulse: { columns: 4, height: 500, order: 3 },
  revenue: { columns: 4, height: 500, order: 4 },
  spend: { columns: 6, height: 420, order: 5 },
  "engage-daily": { columns: 12, height: 620, order: 8 },
  "analytics-insights": { columns: 12, height: 900, order: 9 },
  "hover-trace": { columns: 12, height: 440, order: 0 },
  "brand-performance": { columns: 7, height: 320, order: 6 },
  formats: { columns: 5, height: 320, order: 7 },
};
const layoutStorageKey = "itc-zepto-dashboard-layout-v3";
const colorModeStorageKey = "itc-zepto-color-mode";
const periodStorageKey = "itc-zepto-dashboard-period-v1";
const comparisonPeriodStorageKey = "itc-zepto-dashboard-comparison-period-v1";
const dashboardLocalPreferencesStorageKey = "itc-zepto-dashboard-preferences-v2";
const initialRange: ComparisonRange = { from: "", to: "" };
const types: AdType[] = ["PLA", "PCA", "SD"];
const MTY_REFERENCE_BRANDS = ["Engage", "Fiama", "Nimyle", "Savlon"];
const typeNames: Record<AdType, string> = {
  PLA: "Sponsored Products",
  PCA: "Sponsored Brands",
  SD: "Sponsored Display",
};
const typeColors: Record<AdType, string> = {
  PLA: "var(--accent-primary)",
  PCA: "var(--accent-highlight)",
  SD: "var(--surface-selected)",
};
const spendDeliveryComparisonMetrics: PeriodComparisonMetric[] = [
  { key: "spend", label: "Spend", format: "currency" },
  { key: "roas", label: "ROAS", format: "ratio" },
  { key: "acos", label: "ACOS", format: "percent" },
  { key: "impressions", label: "Impressions", format: "number" },
  { key: "clicks", label: "Clicks", format: "number" },
  { key: "ctr", label: "CTR", format: "percent" },
  { key: "cpc", label: "CPC", format: "currency" },
];
const revenueOrderComparisonMetrics: PeriodComparisonMetric[] = [
  { key: "revenue", label: "Revenue", format: "currency" },
  { key: "orders", label: "Orders", format: "number" },
  { key: "sameSkuOrders", label: "Same SKU", format: "number" },
  { key: "otherSkuOrders", label: "Other SKU", format: "number" },
  { key: "cvr", label: "CVR", format: "percent" },
  { key: "roas", label: "ROAS", format: "ratio" },
  { key: "acos", label: "ACOS", format: "percent" },
  { key: "aov", label: "AOV", format: "currency" },
];
const initialComparisonPreferences: ComparisonPreferencesByPanel = {
  spendDelivery: {
    visibleMetrics: spendDeliveryComparisonMetrics.map(({ key }) => key),
    selectedMetric: "spend",
    sortKey: "metric",
    sortDirection: "asc",
  },
  revenueOrders: {
    visibleMetrics: revenueOrderComparisonMetrics.map(({ key }) => key),
    selectedMetric: "revenue",
    sortKey: "metric",
    sortDirection: "asc",
  },
};
const initialEngageDailyPreferences: EngageDailyPreferences = {
  hideEmptyDays: true,
  selectedDate: null,
  sortKey: "date",
  sortDirection: "asc",
  selectedYear: null,
  selectedMonth: "",
};
const widgetTitles: Record<DashboardWidgetId, string> = {
  brands: "Brand selector",
  categories: "Category workspace",
  pulse: "Campaign pulse",
  revenue: "Revenue performance",
  spend: "Spend performance",
  "engage-daily": "Scrum",
  "analytics-insights": "Power insights",
  "hover-trace": "Campaign trend",
  "brand-performance": "Portfolio performance",
  formats: "Ad format performance",
};
const widgetVisibilityStorageKey = "itc-zepto-dashboard-widget-visibility-v1";
const dashboardWidgetIds = Object.keys(widgetTitles) as DashboardWidgetId[];
const initialWidgetVisibility = Object.fromEntries(
  dashboardWidgetIds.map((id) => [id, "open"]),
) as DashboardWidgetVisibility;
const DashboardWidgetVisibilityContext = React.createContext<{
  visibility: DashboardWidgetVisibility;
  setVisibility: (id: DashboardWidgetId, status: DashboardWidgetStatus) => void;
  moveWidget: (sourceId: DashboardWidgetId, targetId: DashboardWidgetId, before: boolean) => void;
  moveWidgetBy: (id: DashboardWidgetId, offset: number) => void;
  announceMove: (message: string) => void;
} | null>(null);

function readSavedWidgetVisibility(): DashboardWidgetVisibility {
  try {
    const saved = window.localStorage.getItem(widgetVisibilityStorageKey);
    if (!saved) return initialWidgetVisibility;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return initialWidgetVisibility;

    const restored = { ...initialWidgetVisibility };
    for (const id of dashboardWidgetIds) {
      const status = (parsed as Record<string, unknown>)[id];
      if (status === "open" || status === "minimized" || status === "closed") {
        restored[id] = status;
      }
    }
    return restored;
  } catch (error) {
    console.warn("Could not restore dashboard widget visibility.", error);
    return initialWidgetVisibility;
  }
}

function sumMetrics(rows: CampaignMetric[]): Totals {
  return rows.reduce<Totals>(
    (total, row) => ({
      campaigns: total.campaigns + row.campaigns,
      spend: total.spend + row.spend,
      revenue: total.revenue + row.revenue,
      orders: total.orders + row.orders,
      sameSkuOrders: total.sameSkuOrders + row.sameSkuOrders,
      otherSkuOrders: total.otherSkuOrders + row.otherSkuOrders,
      clicks: total.clicks + row.clicks,
      impressions: total.impressions + row.impressions,
    }),
    { campaigns: 0, spend: 0, revenue: 0, orders: 0, sameSkuOrders: 0, otherSkuOrders: 0, clicks: 0, impressions: 0 },
  );
}

function getWidgetFromUrl(): DashboardWidgetId | null {
  const value = new URLSearchParams(window.location.search).get("detail");
  return value && Object.prototype.hasOwnProperty.call(widgetTitles, value)
    ? value as DashboardWidgetId
    : null;
}

function getSavedColorMode(): ColorMode {
  try {
    return window.localStorage.getItem(colorModeStorageKey) === "light" ? "light" : "dark";
  } catch (error) {
    console.warn("Could not restore the saved color mode.", error);
    return "dark";
  }
}

function ColorModeButton({ mode, onToggle }: { mode: ColorMode; onToggle: () => void }) {
  const nextMode = mode === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      aria-label={`Switch to ${nextMode} mode`}
      title={`Switch to ${nextMode} mode`}
      onClick={onToggle}
      className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
    >
      {mode === "dark" ? <IconSun size={16} /> : <IconMoon size={16} />}
      <span>{mode === "dark" ? "Light mode" : "Dark mode"}</span>
    </button>
  );
}

function dateFromInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function dateToInput(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function isValidDateInput(value: unknown): value is string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    dateToInput(dateFromInput(value)) === value;
}

function readSavedDateRange(storageKey: string): ComparisonRange {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (!saved) return initialRange;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return initialRange;
    const range = parsed as Record<string, unknown>;
    if (
      !isValidDateInput(range.from) ||
      !isValidDateInput(range.to) ||
      range.from > range.to
    ) {
      return initialRange;
    }
    return { from: range.from, to: range.to };
  } catch (error) {
    console.warn("Could not restore a saved dashboard date range.", error);
    return initialRange;
  }
}

function readSavedDashboardSelection(
  key: "selectedBrand" | "selectedCategory" | "selectedCity" | "selectedBcg",
): string[] | null {
  try {
    const saved = window.localStorage.getItem(dashboardLocalPreferencesStorageKey);
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (!isRecordValue(parsed)) return null;
    const value = parsed[key];
    return value === null || (Array.isArray(value) && value.every((item) => typeof item === "string"))
      ? value as string[] | null
      : null;
  } catch (error) {
    console.warn("Could not restore saved dashboard filters.", error);
    return null;
  }
}

function readSavedDashboardType(): AdType | "All" {
  try {
    const saved = window.localStorage.getItem(dashboardLocalPreferencesStorageKey);
    if (!saved) return "All";
    const parsed: unknown = JSON.parse(saved);
    if (!isRecordValue(parsed)) return "All";
    return parsed.selectedType === "PLA" || parsed.selectedType === "PCA" || parsed.selectedType === "SD"
      ? parsed.selectedType
      : "All";
  } catch (error) {
    console.warn("Could not restore the saved campaign type filter.", error);
    return "All";
  }
}

function formatInputDate(value: string) {
  if (!value) return "Select date";
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

function ComparisonRangePicker({
  label,
  range,
  dateBounds,
  open,
  onOpenChange,
  onChange,
}: {
  label: string;
  range: ComparisonRange;
  dateBounds: ComparisonRange;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (range: ComparisonRange) => void;
}) {
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const [draftRange, setDraftRange] = React.useState<DateRange | undefined>();
  const [popoverPosition, setPopoverPosition] = React.useState<{ top: number; left: number } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setDraftRange({
      from: range.from ? dateFromInput(range.from) : undefined,
      to: range.to ? dateFromInput(range.to) : undefined,
    });
  }, [open, range.from, range.to]);

  const handleDateSelect = (nextRange: DateRange | undefined) => {
    setDraftRange(nextRange);
    if (!nextRange?.from || !nextRange.to) return;
    onChange({
      from: dateToInput(nextRange.from),
      to: dateToInput(nextRange.to),
    });
    onOpenChange(false);
  };

  React.useLayoutEffect(() => {
    if (!open) {
      setPopoverPosition(null);
      return;
    }

    const updatePosition = () => {
      const anchor = pickerRef.current;
      const popover = popoverRef.current;
      if (!anchor || !popover) return;

      const anchorRect = anchor.getBoundingClientRect();
      const popoverRect = popover.getBoundingClientRect();
      const margin = 12;
      const left = Math.max(
        margin,
        Math.min(anchorRect.left, window.innerWidth - popoverRect.width - margin),
      );
      const top = anchorRect.bottom + popoverRect.height + 8 <= window.innerHeight - margin
        ? anchorRect.bottom + 8
        : Math.max(margin, anchorRect.top - popoverRect.height - 8);

      setPopoverPosition({ top, left });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!pickerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        onOpenChange(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [onOpenChange, open]);

  return (
    <>
      <div ref={pickerRef} className="comparison-range-control">
        <span>{label}</span>
        <div className="comparison-range-inputs">
          {(["from", "to"] as const).map((edge) => (
            <button
              type="button"
              key={edge}
              className="comparison-range-date"
              aria-label={`${label} ${edge === "from" ? "start" : "end"} date: ${formatInputDate(range[edge])}`}
              aria-expanded={open}
              onClick={() => onOpenChange(!open)}
            >
              <span>{edge === "from" ? "Start" : "End"}</span>
              <span className="comparison-range-date-value">
                <span>{formatInputDate(range[edge])}</span>
                <IconCalendar size={15} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </div>
      {open && createPortal(
        <div
          ref={popoverRef}
          className="comparison-range-popover"
          role="dialog"
          aria-label={`${label} date range`}
          style={{
            position: "fixed",
            top: popoverPosition?.top ?? 0,
            left: popoverPosition?.left ?? 0,
            visibility: popoverPosition ? "visible" : "hidden",
          }}
        >
          <p className="comparison-range-popover-title">Select start and end dates</p>
          <RangeCalendar
            value={draftRange}
            onChange={handleDateSelect}
            minDate={dateFromInput(dateBounds.from)}
            maxDate={dateFromInput(dateBounds.to)}
          />
        </div>,
        document.body,
      )}
    </>
  );
}

function WidgetDetailPage({
  id,
  rows,
  comparisonRows,
  campaignRows,
  allCampaignRows,
  totals,
  period,
  initialComparisonPeriodB,
  openDateRangePicker,
  onDateRangePickerOpenChange,
  onDateRangeChange,
  dateBounds,
  latestCampaignDate,
  campaignDataError,
  campaignConfirmations,
  selectedBrand,
  selectedCategory,
  selectedCity,
  selectedBcg,
  selectedType,
  filterOptions,
  onBrandChange,
  onCategoryChange,
  onCityChange,
  onBcgChange,
  onAdTypeChange,
  onToggleCampaignConfirmation,
  onStartZeptoLogin,
  loginStarting,
  loginError,
  loginNotice,
  onDismissLoginNotice,
  onBack,
}: {
  id: DashboardWidgetId;
  rows: CampaignMetric[];
  comparisonRows: CampaignMetric[];
  campaignRows: CampaignRawRecord[];
  allCampaignRows: CampaignRawRecord[];
  totals: Totals;
  period: ComparisonRange;
  initialComparisonPeriodB: ComparisonRange;
  openDateRangePicker: boolean;
  onDateRangePickerOpenChange: (open: boolean) => void;
  onDateRangeChange: (range: ComparisonRange) => void;
  dateBounds: ComparisonRange;
  latestCampaignDate: string | null;
  campaignDataError: string | null;
  campaignConfirmations: CampaignConfirmations;
  selectedBrand: string[] | null;
  selectedCategory: string[] | null;
  selectedCity: string[] | null;
  selectedBcg: string[] | null;
  selectedType: AdType | "All";
  filterOptions: { brands: string[]; categories: string[]; cities: string[]; bcgs: string[] };
  onBrandChange: (value: string[] | null) => void;
  onCategoryChange: (value: string[] | null) => void;
  onCityChange: (value: string[] | null) => void;
  onBcgChange: (value: string[] | null) => void;
  onAdTypeChange: (value: AdType | "All") => void;
  onToggleCampaignConfirmation: (campaign: CampaignRawRecord, confirmed: boolean) => void;
  onStartZeptoLogin: () => void;
  loginStarting: boolean;
  loginError: string | null;
  loginNotice: LoginNotice | null;
  onDismissLoginNotice: () => void;
  onBack: () => void;
}) {
  const [breakdownSort, setBreakdownSort] = React.useState<{ key: BreakdownSortKey; direction: SortDirection }>({
    key: "label",
    direction: "asc",
  });
  const [rawSort, setRawSort] = React.useState<{ key: RawCampaignSortKey | null; direction: SortDirection }>({
    key: null,
    direction: "asc",
  });
  const [comparisonPeriodA, setComparisonPeriodA] = React.useState(period);
  const [comparisonPeriodB, setComparisonPeriodB] = React.useState(() =>
    initialComparisonPeriodB.from === period.from && initialComparisonPeriodB.to === period.to
      ? previousDateRange(period)
      : initialComparisonPeriodB,
  );
  const [rawColumnOrder, setRawColumnOrder] = React.useState(readRawCampaignColumnOrder);
  const [draggedColumnKey, setDraggedColumnKey] = React.useState<RawCampaignColumnKey | null>(null);
  const [selectedRawCampaignKeys, setSelectedRawCampaignKeys] = React.useState<Set<string>>(() => new Set());
  const [openRawColumnMenu, setOpenRawColumnMenu] = React.useState<string | null>(null);
  const [bcgSummaryColumnOrder, setBcgSummaryColumnOrder] = React.useState(readBcgSummaryColumnOrder);
  const [draggedBcgColumnKey, setDraggedBcgColumnKey] = React.useState<BcgSummaryColumnKey | null>(null);
  const [selectedBcgLevels, setSelectedBcgLevels] = React.useState<Set<string>>(() => new Set());
  const [openBcgColumnMenu, setOpenBcgColumnMenu] = React.useState<string | null>(null);
  const [periodAPickerOpen, setPeriodAPickerOpen] = React.useState(false);
  const [periodBPickerOpen, setPeriodBPickerOpen] = React.useState(false);
  const [confirmationLogSaveStatus, setConfirmationLogSaveStatus] = React.useState("Saving confirmation log…");
  const [copiedCampaignId, setCopiedCampaignId] = React.useState<string | null>(null);
  const [copyErrorCampaignId, setCopyErrorCampaignId] = React.useState<string | null>(null);
  const latestCampaignConfirmations = React.useRef(campaignConfirmations);
  latestCampaignConfirmations.current = campaignConfirmations;
  const rawDataRange = id === "spend" ? comparisonPeriodA : period;
  const rawComparisonRange = React.useMemo(() => {
    const comparison = id === "spend" ? comparisonPeriodB : previousDateRange(period);
    return comparison.from === rawDataRange.from && comparison.to === rawDataRange.to
      ? previousDateRange(rawDataRange)
      : comparison;
  }, [comparisonPeriodB.from, comparisonPeriodB.to, id, period.from, period.to, rawDataRange.from, rawDataRange.to]);

  const saveConfirmationLog = React.useCallback(async (confirmations: CampaignConfirmations) => {
    try {
      const response = await fetch("/api/terminal/campaign-confirmations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmations }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : `The local runner returned ${response.status}.`;
        throw new Error(errorMessage);
      }
      setConfirmationLogSaveStatus(`Saved locally at ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      console.error("Could not automatically save campaign confirmation log.", error);
      setConfirmationLogSaveStatus("Auto-save failed. The marks remain saved in this browser.");
    }
  }, []);

  React.useEffect(() => {
    void saveConfirmationLog(campaignConfirmations);
  }, [campaignConfirmations, saveConfirmationLog]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      void saveConfirmationLog(latestCampaignConfirmations.current);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [saveConfirmationLog]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(rawCampaignColumnOrderStorageKey, JSON.stringify(rawColumnOrder));
    } catch (error) {
      console.warn("Could not save the raw campaign column order.", error);
    }
  }, [rawColumnOrder]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(bcgSummaryColumnOrderStorageKey, JSON.stringify(bcgSummaryColumnOrder));
    } catch (error) {
      console.warn("Could not save the BCG summary column order.", error);
    }
  }, [bcgSummaryColumnOrder]);

  const copyCampaignName = async (campaign: CampaignRawRecord) => {
    try {
      await navigator.clipboard.writeText(campaign.campaignName);
      setCopiedCampaignId(campaign.id);
      setCopyErrorCampaignId(null);
      window.setTimeout(() => {
        setCopiedCampaignId((current) => current === campaign.id ? null : current);
      }, 2000);
    } catch (error) {
      console.error(`Could not copy campaign name for ${campaign.id}.`, error);
      setCopyErrorCampaignId(campaign.id);
      setCopiedCampaignId(null);
    }
  };

  const breakdownRows = React.useMemo<BreakdownRow[]>(() => {
    const groups = new Map<string, CampaignMetric[]>();
    const dailySetDrrByDate = new Map<string, number>();
    if (id === "revenue" || id === "spend") {
      for (const row of campaignRows) {
        dailySetDrrByDate.set(
          row.date,
          (dailySetDrrByDate.get(row.date) ?? 0) + row.dailyBudget,
        );
      }
    }
    for (const row of rows) {
      const key = id === "revenue" || id === "spend"
        ? row.date
        : id === "pulse" || id === "formats"
          ? row.adType
          : row.brand;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return [...groups.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([label, group]) => ({
        label: id === "revenue" || id === "spend" ? formatDay(label) : label,
        totals: sumMetrics(group),
        dailySetDrr: dailySetDrrByDate.get(label) ?? 0,
      }));
  }, [campaignRows, id, rows]);
  const sortedBreakdownRows = React.useMemo(() => [...breakdownRows].sort((left, right) => {
    const getValue = (row: BreakdownRow) => {
      if (breakdownSort.key === "label") return row.label;
      if (breakdownSort.key === "dailySetDrr") return row.dailySetDrr;
      if (breakdownSort.key === "dailyGap") return row.dailySetDrr - row.totals.spend;
      if (breakdownSort.key === "roas" || breakdownSort.key === "acos") {
        return campaignRawMetricValue(row.totals, breakdownSort.key) ?? Number.NEGATIVE_INFINITY;
      }
      return row.totals[breakdownSort.key];
    };
    const leftValue = getValue(left);
    const rightValue = getValue(right);
    const result = compareSortValues(leftValue, rightValue);
    return breakdownSort.direction === "asc" ? result : -result;
  }), [breakdownRows, breakdownSort]);
  const rawRowsForRange = React.useCallback((range: ComparisonRange) => allCampaignRows.filter((row) =>
    row.date >= range.from &&
    row.date <= range.to &&
    (selectedBrand === null || selectedBrand.includes(row.brand)) &&
    (selectedCategory === null || selectedCategory.includes(row.category)) &&
    (selectedCity === null || selectedCity.includes(row.city)) &&
    (selectedBcg === null || selectedBcg.includes(row.bcg)) &&
    (selectedType === "All" || row.adType === selectedType),
  ), [
    allCampaignRows,
    selectedBrand,
    selectedCategory,
    selectedCity,
    selectedBcg,
    selectedType,
  ]);
  const rawRowsForBcgRange = React.useCallback((range: ComparisonRange) => allCampaignRows.filter((row) =>
    row.date >= range.from &&
    row.date <= range.to &&
    (selectedCategory === null || selectedCategory.includes(row.category)) &&
    (selectedCity === null || selectedCity.includes(row.city)) &&
    (selectedType === "All" || row.adType === selectedType),
  ), [
    allCampaignRows,
    selectedCategory,
    selectedCity,
    selectedType,
  ]);
  const allBcgLevels = React.useMemo(
    () => [...new Set(allCampaignRows.map((row) => row.bcg.trim() || "Unmapped"))].sort((a, b) => a.localeCompare(b)),
    [allCampaignRows],
  );
  const bcgSummaryRowsA = React.useMemo(
    () => aggregateBcgSummaryRows(rawRowsForBcgRange(rawDataRange), allBcgLevels),
    [allBcgLevels, rawDataRange.from, rawDataRange.to, rawRowsForBcgRange],
  );
  const bcgSummaryRowsB = React.useMemo(
    () => aggregateBcgSummaryRows(rawRowsForBcgRange(rawComparisonRange), allBcgLevels),
    [allBcgLevels, rawComparisonRange.from, rawComparisonRange.to, rawRowsForBcgRange],
  );
  const bcgSummaryTotalsA = React.useMemo(
    () => aggregateBcgSummaryTotals(rawRowsForBcgRange(rawDataRange)),
    [rawDataRange.from, rawDataRange.to, rawRowsForBcgRange],
  );
  const bcgSummaryTotalsB = React.useMemo(
    () => aggregateBcgSummaryTotals(rawRowsForBcgRange(rawComparisonRange)),
    [rawComparisonRange.from, rawComparisonRange.to, rawRowsForBcgRange],
  );
  const matchingRawRows = React.useMemo(
    () => aggregateRawCampaignRows(rawRowsForRange(rawDataRange)),
    [rawDataRange.from, rawDataRange.to, rawRowsForRange],
  );
  const comparisonRawRows = React.useMemo(
    () => aggregateRawCampaignRows(rawRowsForRange(rawComparisonRange)),
    [rawComparisonRange.from, rawComparisonRange.to, rawRowsForRange],
  );
  const comparisonRawRowsById = React.useMemo(
    () => new Map(comparisonRawRows.map((row) => [row.id, row])),
    [comparisonRawRows],
  );
  const matchingRawRowsById = React.useMemo(
    () => new Map(matchingRawRows.map((row) => [row.id, row])),
    [matchingRawRows],
  );
  const getRawSortValue = (row: AggregatedCampaignRawRecord, sortKey: RawCampaignSortKey): string | number => {
    if (sortKey === "drrGap") return row.dailyBudget - row.spend;
    if (sortKey === "aov" || sortKey === "roi" || sortKey === "ctr" || sortKey === "cvr" || sortKey === "roas" || sortKey === "acos" || sortKey === "cpc") {
      return campaignRawMetricValue(row, sortKey) ?? Number.NEGATIVE_INFINITY;
    }
    return row[sortKey];
  };
  const sortedRawRows = React.useMemo(() => {
    const sortKey = rawSort.key ?? "campaignName";
    return [...matchingRawRows].sort((left, right) => {
      const result = compareSortValues(getRawSortValue(left, sortKey), getRawSortValue(right, sortKey));
      return rawSort.direction === "asc" ? result : -result;
    });
  }, [getRawSortValue, matchingRawRows, rawSort]);
  const sortedComparisonRawRows = React.useMemo(() => {
    const sortKey = rawSort.key ?? "campaignName";
    return [...comparisonRawRows].sort((left, right) => {
      const result = compareSortValues(getRawSortValue(left, sortKey), getRawSortValue(right, sortKey));
      return rawSort.direction === "asc" ? result : -result;
    });
  }, [comparisonRawRows, getRawSortValue, rawSort]);
  const displayedCampaignRows = sortedRawRows;
  const rawTotals = React.useMemo<RawCampaignTotals>(() => displayedCampaignRows.reduce((total, row) => ({
    campaigns: total.campaigns + row.campaigns,
    dailyBudget: total.dailyBudget + row.dailyBudget,
    spend: total.spend + row.spend,
    revenue: total.revenue + row.revenue,
    orders: total.orders + row.orders,
    sameSkuOrders: total.sameSkuOrders + row.sameSkuOrders,
    otherSkuOrders: total.otherSkuOrders + row.otherSkuOrders,
    clicks: total.clicks + row.clicks,
    impressions: total.impressions + row.impressions,
  }), {
    campaigns: 0,
    dailyBudget: 0,
    spend: 0,
    revenue: 0,
    orders: 0,
    sameSkuOrders: 0,
    otherSkuOrders: 0,
    clicks: 0,
    impressions: 0,
  }), [displayedCampaignRows]);
  const campaignsToEdit = React.useMemo(
    () => campaignRows
      .filter((row) =>
        row.date === latestCampaignDate &&
        row.dailyBudget > 0 &&
        row.spend < row.dailyBudget &&
        row.dailyBudget - row.spend > 100,
      )
      .sort((left, right) =>
        (right.dailyBudget - right.spend) - (left.dailyBudget - left.spend) ||
        left.campaignName.localeCompare(right.campaignName),
      ),
    [campaignRows, latestCampaignDate],
  );

  const updateBreakdownSort = (key: BreakdownSortKey) => {
    setBreakdownSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };
  const updateRawSort = (key: RawCampaignSortKey) => {
    setRawSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };
  const reorderRawColumn = (sourceKey: RawCampaignColumnKey, targetKey: RawCampaignColumnKey) => {
    if (sourceKey === targetKey) return;
    setRawColumnOrder((current) => {
      const next = [...current];
      const sourceIndex = next.indexOf(sourceKey);
      const targetIndex = next.indexOf(targetKey);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, sourceKey);
      return next;
    });
    setDraggedColumnKey(null);
  };
  const moveRawColumn = (key: RawCampaignColumnKey, offset: -1 | 1) => {
    const currentIndex = rawColumnOrder.indexOf(key);
    const targetKey = rawColumnOrder[currentIndex + offset];
    if (targetKey) reorderRawColumn(key, targetKey);
  };
  const reorderBcgColumn = (sourceKey: BcgSummaryColumnKey, targetKey: BcgSummaryColumnKey) => {
    if (sourceKey === targetKey) return;
    setBcgSummaryColumnOrder((current) => {
      const next = [...current];
      const sourceIndex = next.indexOf(sourceKey);
      const targetIndex = next.indexOf(targetKey);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, sourceKey);
      return next;
    });
    setDraggedBcgColumnKey(null);
  };
  const moveBcgColumn = (key: BcgSummaryColumnKey, offset: -1 | 1) => {
    const currentIndex = bcgSummaryColumnOrder.indexOf(key);
    const targetKey = bcgSummaryColumnOrder[currentIndex + offset];
    if (targetKey) reorderBcgColumn(key, targetKey);
  };
  const bcgComparisonMetricKeys = [
    "spend",
    "roas",
    "acos",
    "roi",
    "revenue",
    "ctr",
    "cvr",
    "cpc",
    "impressions",
    "clicks",
    "sameSkuOrders",
    "otherSkuOrders",
    "orders",
    "spendShare",
    "aov",
  ] as const satisfies readonly BcgSummaryColumnKey[];
  const bcgComparisonValue = (
    row: BcgSummaryRow,
    totals: BcgSummaryRow,
    key: typeof bcgComparisonMetricKeys[number],
  ): number | null => {
    if (key === "spendShare") return totals.spend > 0 ? (row.spend / totals.spend) * 100 : null;
    if (
      key === "roas" || key === "acos" || key === "roi" || key === "ctr" || key === "cvr" ||
      key === "cpc" || key === "aov"
    ) {
      return campaignRawMetricValue(row, key);
    }
    return row[key];
  };
  const bcgMetricTone = (
    row: BcgSummaryRow,
    key: typeof bcgComparisonMetricKeys[number],
    isPeriodB: boolean,
  ) => {
    const otherRows = isPeriodB ? bcgSummaryRowsA : bcgSummaryRowsB;
    const otherTotals = isPeriodB ? bcgSummaryTotalsA : bcgSummaryTotalsB;
    const selectedTotals = isPeriodB ? bcgSummaryTotalsB : bcgSummaryTotalsA;
    const otherRow = row.bcg === "All BCG total"
      ? otherTotals
      : otherRows.find((candidate) => candidate.bcg === row.bcg) ?? {
      ...row,
      campaigns: 0,
      dailyBudget: 0,
      spend: 0,
      revenue: 0,
      orders: 0,
      sameSkuOrders: 0,
      otherSkuOrders: 0,
      clicks: 0,
      impressions: 0,
      };
    const selectedValue = bcgComparisonValue(row, selectedTotals, key);
    const otherValue = bcgComparisonValue(otherRow, otherTotals, key);
    if (selectedValue === null || otherValue === null || selectedValue === otherValue) return "";
    const lowerIsBetter = key === "spend" || key === "cpc" || key === "acos";
    const improved = lowerIsBetter ? selectedValue < otherValue : selectedValue > otherValue;
    return improved ? "period-comparison-positive" : "period-comparison-negative";
  };
  const bcgPeriodChangeSummary = (
    row: BcgSummaryRow,
    isPeriodB: boolean,
  ): { label: string; tone: string; title: string } => {
    const otherRows = isPeriodB ? bcgSummaryRowsA : bcgSummaryRowsB;
    const otherTotals = isPeriodB ? bcgSummaryTotalsA : bcgSummaryTotalsB;
    const selectedTotals = isPeriodB ? bcgSummaryTotalsB : bcgSummaryTotalsA;
    const otherRow = row.bcg === "All BCG total"
      ? otherTotals
      : otherRows.find((candidate) => candidate.bcg === row.bcg) ?? {
      ...row,
      campaigns: 0,
      dailyBudget: 0,
      spend: 0,
      revenue: 0,
      orders: 0,
      sameSkuOrders: 0,
      otherSkuOrders: 0,
      clicks: 0,
      impressions: 0,
      };
    const improved: string[] = [];
    const declined: string[] = [];
    let unchanged = 0;
    for (const key of bcgComparisonMetricKeys) {
      const selectedValue = bcgComparisonValue(row, selectedTotals, key);
      const otherValue = bcgComparisonValue(otherRow, otherTotals, key);
      if (selectedValue === null || otherValue === null || selectedValue === otherValue) {
        unchanged += 1;
        continue;
      }
      const lowerIsBetter = key === "spend" || key === "cpc" || key === "acos";
      const gotBetter = lowerIsBetter ? selectedValue < otherValue : selectedValue > otherValue;
      const label = bcgSummaryColumns.find((column) => column.key === key)?.label ?? key;
      (gotBetter ? improved : declined).push(label);
    }
    const tone = improved.length > declined.length
      ? "period-comparison-positive"
      : declined.length > improved.length
        ? "period-comparison-negative"
        : "";
    const periodAName = "Period A";
    const periodBName = "Period B";
    return {
      label: `${improved.length} improved · ${declined.length} declined`,
      tone,
      title: `${row.bcg} vs ${isPeriodB ? periodAName : periodBName}: improved: ${improved.join(", ") || "none"}; declined: ${declined.join(", ") || "none"}; unchanged/unavailable: ${unchanged}.`,
    };
  };
  const formatBcgMetric = (
    row: BcgSummaryRow,
    totals: BcgSummaryRow,
    key: BcgSummaryColumnKey,
  ): string => {
    switch (key) {
      case "campaigns": return formatNumber(row.campaigns);
      case "dailyBudget": return formatCurrency(row.dailyBudget);
      case "spend": return formatCurrency(row.spend);
      case "revenue": return formatCurrency(row.revenue);
      case "impressions": return formatNumber(row.impressions);
      case "clicks": return formatNumber(row.clicks);
      case "sameSkuOrders": return formatNumber(row.sameSkuOrders);
      case "otherSkuOrders": return formatNumber(row.otherSkuOrders);
      case "orders": return formatNumber(row.orders);
      case "spendShare": return totals.spend > 0 ? `${((row.spend / totals.spend) * 100).toFixed(2)}%` : "—";
      case "roas":
      case "acos":
      case "roi":
      case "ctr":
      case "cvr":
      case "cpc":
      case "aov":
        return formatRawDerivedMetric(row, key);
      default: return "—";
    }
  };
  const bcgMetricTitle = (
    row: BcgSummaryRow,
    key: typeof bcgComparisonMetricKeys[number],
    isPeriodB: boolean,
  ) => {
    const otherRows = isPeriodB ? bcgSummaryRowsA : bcgSummaryRowsB;
    const otherTotals = isPeriodB ? bcgSummaryTotalsA : bcgSummaryTotalsB;
    const selectedTotals = isPeriodB ? bcgSummaryTotalsB : bcgSummaryTotalsA;
    const otherRow = row.bcg === "All BCG total"
      ? otherTotals
      : otherRows.find((candidate) => candidate.bcg === row.bcg) ?? {
      ...row,
      campaigns: 0,
      dailyBudget: 0,
      spend: 0,
      revenue: 0,
      orders: 0,
      sameSkuOrders: 0,
      otherSkuOrders: 0,
      clicks: 0,
      impressions: 0,
      };
    const periodAValue = isPeriodB
      ? formatBcgMetric(otherRow, otherTotals, key)
      : formatBcgMetric(row, selectedTotals, key);
    const periodBValue = isPeriodB
      ? formatBcgMetric(row, selectedTotals, key)
      : formatBcgMetric(otherRow, otherTotals, key);
    return `Period A: ${periodAValue}; Period B: ${periodBValue}. ${key === "spend" || key === "cpc" ? "Lower is better." : "Higher is better."}`;
  };

  const comparisonTotalsA = React.useMemo(
    () => sumMetrics(comparisonRows.filter((row) =>
      row.date >= comparisonPeriodA.from && row.date <= comparisonPeriodA.to,
    )),
    [comparisonRows, comparisonPeriodA.from, comparisonPeriodA.to],
  );
  const comparisonTotalsB = React.useMemo(
    () => sumMetrics(comparisonRows.filter((row) =>
      row.date >= comparisonPeriodB.from && row.date <= comparisonPeriodB.to,
    )),
    [comparisonRows, comparisonPeriodB.from, comparisonPeriodB.to],
  );
  const rawComparisonTotals = React.useMemo<RawCampaignTotals>(() => comparisonRawRows.reduce((total, row) => ({
    campaigns: total.campaigns + row.campaigns,
    dailyBudget: total.dailyBudget + row.dailyBudget,
    spend: total.spend + row.spend,
    revenue: total.revenue + row.revenue,
    orders: total.orders + row.orders,
    sameSkuOrders: total.sameSkuOrders + row.sameSkuOrders,
    otherSkuOrders: total.otherSkuOrders + row.otherSkuOrders,
    clicks: total.clicks + row.clicks,
    impressions: total.impressions + row.impressions,
  }), {
    campaigns: 0,
    dailyBudget: 0,
    spend: 0,
    revenue: 0,
    orders: 0,
    sameSkuOrders: 0,
    otherSkuOrders: 0,
    clicks: 0,
    impressions: 0,
  }), [comparisonRawRows]);
  const rawTotalValue = (totals: RawCampaignTotals, key: RawCampaignSortKey): number | null => {
    if (key === "drrGap") return totals.dailyBudget - totals.spend;
    if (key === "aov" || key === "roi" || key === "ctr" || key === "cvr" || key === "roas" || key === "acos" || key === "cpc") {
      return campaignRawMetricValue(totals, key);
    }
    switch (key) {
      case "campaigns": return totals.campaigns;
      case "dailyBudget": return totals.dailyBudget;
      case "spend": return totals.spend;
      case "revenue": return totals.revenue;
      case "impressions": return totals.impressions;
      case "clicks": return totals.clicks;
      case "sameSkuOrders": return totals.sameSkuOrders;
      case "otherSkuOrders": return totals.otherSkuOrders;
      case "orders": return totals.orders;
      default: return null;
    }
  };
  const rawTotalTone = (
    key: RawCampaignSortKey,
    totals: RawCampaignTotals = rawTotals,
    comparedTotals: RawCampaignTotals = rawComparisonTotals,
  ) => {
    if (key === "campaigns" || key === "dailyBudget") return "";
    const value = rawTotalValue(totals, key);
    const comparedValue = rawTotalValue(comparedTotals, key);
    if (value === null || comparedValue === null || value === comparedValue) return "";
    if (key === "drrGap") {
      return Math.abs(value) < Math.abs(comparedValue)
        ? "period-comparison-positive"
        : "period-comparison-negative";
    }
    const lowerIsBetter = key === "spend" || key === "cpc" || key === "acos";
    const improved = lowerIsBetter ? value < comparedValue : value > comparedValue;
    return improved ? "period-comparison-positive" : "period-comparison-negative";
  };
  const rawCampaignTone = (row: AggregatedCampaignRawRecord, key: RawCampaignSortKey, isPeriodB = false) => {
    if (key === "campaigns" || key === "dailyBudget") return "";
    const comparedRow = (isPeriodB ? matchingRawRowsById : comparisonRawRowsById).get(row.id);
    if (!comparedRow) return "";
    const comparedRowValue = key === "drrGap"
      ? comparedRow.dailyBudget - comparedRow.spend
      : key === "aov" || key === "roi" || key === "ctr" || key === "cvr" || key === "roas" || key === "acos" || key === "cpc"
        ? campaignRawMetricValue(comparedRow, key)
        : comparedRow[key];
    const selectedRowValue = key === "drrGap"
      ? row.dailyBudget - row.spend
      : key === "aov" || key === "roi" || key === "ctr" || key === "cvr" || key === "roas" || key === "acos" || key === "cpc"
        ? campaignRawMetricValue(row, key)
        : row[key];
    if (typeof selectedRowValue !== "number" || typeof comparedRowValue !== "number" || selectedRowValue === comparedRowValue) return "";

    if (key === "drrGap") {
      return Math.abs(selectedRowValue) < Math.abs(comparedRowValue)
        ? "period-comparison-positive"
        : "period-comparison-negative";
    }
    const lowerIsBetter = key === "spend" || key === "cpc" || key === "acos";
    const improved = lowerIsBetter ? selectedRowValue < comparedRowValue : selectedRowValue > comparedRowValue;
    return improved ? "period-comparison-positive" : "period-comparison-negative";
  };
  const renderRawCampaignCell = (
    row: AggregatedCampaignRawRecord,
    key: RawCampaignColumnKey,
    isPeriodB = false,
  ): React.ReactNode => {
    const tone = rawCampaignTone(row, key, isPeriodB);
    switch (key) {
      case "campaignName":
        return (
          <td title={row.campaignName} className="max-w-[360px] truncate">
            <div className="flex items-center gap-2">
              {row.campaignUrl ? (
                <a
                  href={row.campaignUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate text-[var(--accent-primary)] underline decoration-transparent underline-offset-2 transition hover:decoration-current"
                  aria-label={`Open campaign ${row.campaignName} in Zepto`
                  }
                >
                  {row.campaignName}
                </a>
              ) : (
                <span className="truncate">{row.campaignName}</span>
              )}
              <button
                type="button"
                className="raw-campaign-select shrink-0"
                aria-pressed={selectedRawCampaignKeys.has(rawCampaignSelectionKey(row))}
                aria-label={`Select campaign ${row.campaignName} for comparison across Period A and Period B`}
                onClick={() => {
                  const key = rawCampaignSelectionKey(row);
                  setSelectedRawCampaignKeys((current) => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  });
                }}
              >
                Select
              </button>
            </div>
          </td>
        );
      case "brand": return <td>{row.brand}</td>;
      case "adType": return <td>{row.adType}</td>;
      case "category": return <td>{row.category}</td>;
      case "city": return <td>{row.city}</td>;
      case "bcg": return <td>{row.bcg}</td>;
      case "campaigns": return <td>{formatNumber(row.campaigns)}</td>;
      case "dailyBudget": return <td>{formatCurrency(row.dailyBudget)}</td>;
      case "spend":
        return (
          <td className={tone} title={`Compared with this campaign in Period ${isPeriodB ? "A" : "B"}; lower spend is positive.`}>
            {formatCurrency(row.spend)}
          </td>
        );
      case "drrGap":
        return (
          <td
            className={`whitespace-nowrap font-semibold ${tone}`}
            title={`Compared with the distance from target in Period ${isPeriodB ? "A" : "B"}.`}
          >
            {row.dailyBudget > row.spend
              ? `${formatCurrency(row.dailyBudget - row.spend)} behind`
              : row.dailyBudget < row.spend
                ? `${formatCurrency(row.spend - row.dailyBudget)} over`
                : "On target"}
          </td>
        );
      case "revenue": return <td className={tone}>{formatCurrency(row.revenue)}</td>;
      case "impressions": return <td className={tone}>{formatNumber(row.impressions)}</td>;
      case "clicks": return <td className={tone}>{formatNumber(row.clicks)}</td>;
      case "sameSkuOrders": return <td className={tone}>{formatNumber(row.sameSkuOrders)}</td>;
      case "otherSkuOrders": return <td className={tone}>{formatNumber(row.otherSkuOrders)}</td>;
      case "orders": return <td className={tone}>{formatNumber(row.orders)}</td>;
      case "cpc":
      case "aov":
      case "roi":
      case "ctr":
      case "cvr":
      case "roas":
      case "acos":
        return <td className={tone}>{formatRawDerivedMetric(row, key)}</td>;
    }
  };
  const renderRawTotalCell = (key: RawCampaignColumnKey, isPeriodB = false): React.ReactNode => {
    const totals = isPeriodB ? rawComparisonTotals : rawTotals;
    const comparedTotals = isPeriodB ? rawTotals : rawComparisonTotals;
    const campaignCount = isPeriodB ? sortedComparisonRawRows.length : displayedCampaignRows.length;
    const periodLabel = isPeriodB ? "Period B · Comparison selection" : "Period A · Main selection";
    const tone = rawTotalTone(key, totals, comparedTotals);
    switch (key) {
      case "campaignName":
        return (
          <th scope="row">
            {periodLabel} total · {campaignCount} campaigns
          </th>
        );
      case "brand":
      case "adType":
      case "category":
      case "city":
      case "bcg":
        return <td>—</td>;
      case "campaigns": return <td>{formatNumber(totals.campaigns)}</td>;
      case "dailyBudget": return <td>{formatCurrency(totals.dailyBudget)}</td>;
      case "spend": return <td className={tone}>{formatCurrency(totals.spend)}</td>;
      case "drrGap":
        return (
          <td className={tone}>
            {totals.dailyBudget > totals.spend
              ? `${formatCurrency(totals.dailyBudget - totals.spend)} behind`
              : totals.dailyBudget < totals.spend
                ? `${formatCurrency(totals.spend - totals.dailyBudget)} over`
                : "On target"}
          </td>
        );
      case "revenue": return <td className={tone}>{formatCurrency(totals.revenue)}</td>;
      case "impressions": return <td className={tone}>{formatNumber(totals.impressions)}</td>;
      case "clicks": return <td className={tone}>{formatNumber(totals.clicks)}</td>;
      case "sameSkuOrders": return <td className={tone}>{formatNumber(totals.sameSkuOrders)}</td>;
      case "otherSkuOrders": return <td className={tone}>{formatNumber(totals.otherSkuOrders)}</td>;
      case "orders": return <td className={tone}>{formatNumber(totals.orders)}</td>;
      case "cpc":
      case "aov":
      case "roi":
      case "ctr":
      case "cvr":
      case "roas":
      case "acos":
        return <td className={tone}>{formatRawDerivedMetric(totals, key)}</td>;
    }
  };
  const ratioValue = (numerator: number, denominator: number) =>
    denominator > 0 ? numerator / denominator : null;
  const summaryMetrics: Array<{
    label: string;
    value: string;
  }> = [
    { label: "Spend", value: formatCurrency(totals.spend, true) },
    { label: "Revenue", value: formatCurrency(totals.revenue, true) },
    { label: "Impressions", value: formatNumber(totals.impressions) },
    { label: "Clicks", value: formatNumber(totals.clicks) },
    { label: "Orders", value: formatNumber(totals.orders) },
    { label: "Campaign rows", value: formatNumber(totals.campaigns) },
    ...(id === "revenue" ? [
      {
        label: "CTR",
        value: ratioValue(totals.clicks, totals.impressions) === null
          ? "—"
          : `${((ratioValue(totals.clicks, totals.impressions) ?? 0) * 100).toFixed(2)}%`,
      },
      {
        label: "CVR",
        value: ratioValue(totals.orders, totals.clicks) === null
          ? "—"
          : `${((ratioValue(totals.orders, totals.clicks) ?? 0) * 100).toFixed(2)}%`,
      },
      {
        label: "ROAS",
        value: ratioValue(totals.revenue, totals.spend) === null
          ? "—"
          : `${(ratioValue(totals.revenue, totals.spend) ?? 0).toFixed(2)}×`,
      },
      {
        label: "ACOS",
        value: ratioValue(totals.spend, totals.revenue) === null
          ? "—"
          : `${((ratioValue(totals.spend, totals.revenue) ?? 0) * 100).toFixed(2)}%`,
      },
      {
        label: "AOV (revenue / order)",
        value: ratioValue(totals.revenue, totals.orders) === null
          ? "—"
          : formatCurrency(ratioValue(totals.revenue, totals.orders) ?? 0, true),
      },
    ] : []),
  ];
  const renderRawColumnHeaders = (tableId: string) => rawColumnOrder.map((key) => {
    const column = rawCampaignColumns.find((candidate) => candidate.key === key);
    if (!column) return null;
    const menuId = `${tableId}:${key}`;
    const menuOpen = openRawColumnMenu === menuId;
    return (
      <th
        key={key}
        scope="col"
        draggable
        onDragStart={(event) => {
          setDraggedColumnKey(key);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", key);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const sourceKey = event.dataTransfer.getData("text/plain") as RawCampaignColumnKey || draggedColumnKey;
          if (sourceKey) reorderRawColumn(sourceKey, key);
        }}
        onDragEnd={() => setDraggedColumnKey(null)}
        className={draggedColumnKey === key ? "raw-campaign-column-dragging" : ""}
      >
        <div className="raw-campaign-column-heading">
          <button
            type="button"
            className="table-sort-button"
            aria-label={`Sort by ${column.label}`}
            onClick={() => updateRawSort(key)}
          >
            {column.label}
            <span aria-hidden="true">
              {rawSort.key === key ? rawSort.direction === "asc" ? "↑" : "↓" : "↕"}
            </span>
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
                setOpenRawColumnMenu((current) => current === menuId ? null : menuId);
              }}
            >
              ⋯
            </button>
            {menuOpen && (
              <span className="raw-campaign-column-menu" role="menu" aria-label={`${column.label} column options`}>
                <button
                  type="button"
                  role="menuitem"
                  disabled={rawColumnOrder[0] === key}
                  onClick={(event) => {
                    event.stopPropagation();
                    moveRawColumn(key, -1);
                    setOpenRawColumnMenu(null);
                  }}
                >
                  Move left
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={rawColumnOrder[rawColumnOrder.length - 1] === key}
                  onClick={(event) => {
                    event.stopPropagation();
                    moveRawColumn(key, 1);
                    setOpenRawColumnMenu(null);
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
  });
  const renderBcgSummaryTable = (
    periodName: string,
    range: ComparisonRange,
    rows: BcgSummaryRow[],
    totals: BcgSummaryRow,
    tableId: string,
    isPeriodB: boolean,
  ) => (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-bold text-[var(--text-primary)]">
        {periodName} · {formatComparisonRange(range)}
      </h3>
      <div className="max-h-[48vh] overflow-auto">
        <table className="data-table min-w-[1800px]">
          <thead>
            <tr>
              {bcgSummaryColumnOrder.map((key) => {
                const column = bcgSummaryColumns.find((candidate) => candidate.key === key);
                if (!column) return null;
                const menuId = `${tableId}:${key}`;
                const menuOpen = openBcgColumnMenu === menuId;
                return (
                  <th
                    key={key}
                    scope="col"
                    draggable
                    onDragStart={(event) => {
                      setDraggedBcgColumnKey(key);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", key);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceKey = event.dataTransfer.getData("text/plain") as BcgSummaryColumnKey || draggedBcgColumnKey;
                      if (sourceKey) reorderBcgColumn(sourceKey, key);
                    }}
                    onDragEnd={() => setDraggedBcgColumnKey(null)}
                    className={draggedBcgColumnKey === key ? "raw-campaign-column-dragging" : ""}
                  >
                    <div className="raw-campaign-column-heading">
                      <span>{key === "periodChange" ? `Uplift / decline vs Period ${isPeriodB ? "A" : "B"}` : column.label}</span>
                      <span className="raw-campaign-column-actions">
                        <button
                          type="button"
                          className="raw-campaign-column-menu-trigger"
                          aria-label={`${column.label} BCG column options`}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          title={`${column.label} BCG column options`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setOpenBcgColumnMenu((current) => current === menuId ? null : menuId);
                          }}
                        >
                          ⋯
                        </button>
                        {menuOpen && (
                          <span className="raw-campaign-column-menu" role="menu" aria-label={`${column.label} BCG column options`}>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={bcgSummaryColumnOrder[0] === key}
                              onClick={(event) => {
                                event.stopPropagation();
                                moveBcgColumn(key, -1);
                                setOpenBcgColumnMenu(null);
                              }}
                            >
                              Move left
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={bcgSummaryColumnOrder[bcgSummaryColumnOrder.length - 1] === key}
                              onClick={(event) => {
                                event.stopPropagation();
                                moveBcgColumn(key, 1);
                                setOpenBcgColumnMenu(null);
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
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selectionIndex = [...selectedBcgLevels].indexOf(row.bcg);
              const selectedTotals = isPeriodB ? bcgSummaryTotalsB : bcgSummaryTotalsA;
              const periodChange = bcgPeriodChangeSummary(row, isPeriodB);
              return (
                <tr
                  key={row.bcg}
                  className={selectionIndex >= 0 ? `raw-campaign-row-selected raw-campaign-row-selected-${selectionIndex % 5}` : ""}
                >
                  {bcgSummaryColumnOrder.map((key) => {
                    switch (key) {
                      case "bcg":
                        return (
                          <th key={key} scope="row">
                            <button
                              type="button"
                              className="raw-campaign-select"
                              aria-pressed={selectedBcgLevels.has(row.bcg)}
                              aria-label={`Select BCG level ${row.bcg} across Period A and Period B`}
                              onClick={() => setSelectedBcgLevels((current) => {
                                const next = new Set(current);
                                if (next.has(row.bcg)) next.delete(row.bcg);
                                else next.add(row.bcg);
                                return next;
                              })}
                            >
                              {row.bcg}
                            </button>
                          </th>
                        );
                      case "periodChange":
                        return <td key={key} className={periodChange.tone} title={periodChange.title}>{periodChange.label}</td>;
                      case "campaigns": return <td key={key}>{formatNumber(row.campaigns)}</td>;
                      case "dailyBudget": return <td key={key}>{formatCurrency(row.dailyBudget)}</td>;
                      case "spend":
                      case "revenue":
                      case "impressions":
                      case "clicks":
                      case "sameSkuOrders":
                      case "otherSkuOrders":
                      case "orders":
                      case "roas":
                      case "acos":
                      case "roi":
                      case "ctr":
                      case "cvr":
                      case "cpc":
                      case "spendShare":
                      case "aov":
                        return (
                          <td
                            key={key}
                            className={bcgMetricTone(row, key, isPeriodB)}
                            title={bcgMetricTitle(row, key, isPeriodB)}
                          >
                            {formatBcgMetric(row, selectedTotals, key)}
                          </td>
                        );
                    }
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              {bcgSummaryColumnOrder.map((key) => {
                switch (key) {
                  case "bcg": return <th key={key} scope="row">All BCG total</th>;
                  case "periodChange": {
                    const summary = bcgPeriodChangeSummary(
                      { ...totals, bcg: "All BCG total" },
                      isPeriodB,
                    );
                    return <td key={key} className={summary.tone} title={summary.title}>{summary.label}</td>;
                  }
                  case "campaigns": return <td key={key}>{formatNumber(totals.campaigns)}</td>;
                  case "dailyBudget": return <td key={key}>{formatCurrency(totals.dailyBudget)}</td>;
                  case "spend":
                  case "revenue":
                  case "impressions":
                  case "clicks":
                  case "sameSkuOrders":
                  case "otherSkuOrders":
                  case "orders":
                  case "roas":
                  case "acos":
                  case "roi":
                  case "ctr":
                  case "cvr":
                  case "cpc":
                  case "spendShare":
                  case "aov":
                    return (
                      <td
                        key={key}
                        className={bcgMetricTone(totals, key, isPeriodB)}
                        title={bcgMetricTitle(totals, key, isPeriodB)}
                      >
                        {key === "spendShare"
                          ? totals.spend > 0 ? "100.00%" : "—"
                          : formatBcgMetric(totals, totals, key)}
                      </td>
                    );
                }
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
  const renderRawTable = (
    rows: AggregatedCampaignRawRecord[],
    periodName: string,
    range: ComparisonRange,
    isPeriodB: boolean,
  ) => (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-bold text-[var(--text-primary)]">{periodName} · {formatComparisonRange(range)}</h3>
      <div className="max-h-[52vh] overflow-auto">
        <table className="data-table min-w-[2100px]">
          <thead>
            <tr>{renderRawColumnHeaders(isPeriodB ? "period-b" : "period-a")}</tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selectionIndex = [...selectedRawCampaignKeys].indexOf(rawCampaignSelectionKey(row));
              return (
                <tr
                  key={row.id}
                  className={selectionIndex >= 0 ? `raw-campaign-row-selected raw-campaign-row-selected-${selectionIndex % 5}` : ""}
                >
                {rawColumnOrder.map((key) => (
                  <React.Fragment key={key}>{renderRawCampaignCell(row, key, isPeriodB)}</React.Fragment>
                ))}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={rawColumnOrder.length} className="py-8 text-center text-[var(--text-secondary)]">
                  No campaigns match the current filters and date range.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                {rawColumnOrder.map((key) => (
                  <React.Fragment key={key}>{renderRawTotalCell(key, isPeriodB)}</React.Fragment>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );

  return (
    <main className="dashboard-detail-page mx-auto max-w-[1440px]">
      {loginNotice && (
        <div className="terminal-completion-layer">
          <section
            className="terminal-completion-toast"
            role={loginNotice.status === "error" ? "alert" : "status"}
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="terminal-completion-icon" aria-hidden="true">
              {loginNotice.status === "success" ? <IconCircleCheck size={20} /> : <IconX size={20} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="terminal-completion-title">
                {loginNotice.status === "success" ? "Zepto login successful" : "Zepto login failed"}
              </p>
              <p className="terminal-completion-message">{loginNotice.message}</p>
            </div>
            <button
              type="button"
              className="terminal-completion-dismiss"
              aria-label="Dismiss login notification"
              onClick={onDismissLoginNotice}
            >
              <IconX size={17} />
            </button>
          </section>
        </div>
      )}
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
      >
        <IconArrowLeft size={16} />
        Back to dashboard
      </button>

      <section className="panel mb-5">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="eyebrow">Widget details</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{widgetTitles[id]}</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              {id === "spend"
                ? `Comparing ${formatComparisonRange(comparisonPeriodA)} with ${formatComparisonRange(comparisonPeriodB)}`
                : `Values for ${formatComparisonRange(period)}`}
            </p>
          </div>
          {id === "spend" ? (
            <div className="comparison-range-controls">
              <ComparisonRangePicker
                label="Period A · Base"
                range={comparisonPeriodA}
                dateBounds={dateBounds}
                open={periodAPickerOpen}
                onOpenChange={(open) => {
                  setPeriodAPickerOpen(open);
                  if (open) setPeriodBPickerOpen(false);
                }}
                onChange={(range) => setComparisonPeriodA(
                  range.from <= range.to ? range : { from: range.to, to: range.from },
                )}
              />
              <ComparisonRangePicker
                label="Period B · Compare"
                range={comparisonPeriodB}
                dateBounds={dateBounds}
                open={periodBPickerOpen}
                onOpenChange={(open) => {
                  setPeriodBPickerOpen(open);
                  if (open) setPeriodAPickerOpen(false);
                }}
                onChange={(range) => setComparisonPeriodB(
                  range.from <= range.to ? range : { from: range.to, to: range.from },
                )}
              />
            </div>
          ) : (
            <div className="comparison-range-controls">
              <ComparisonRangePicker
                label="Date range"
                range={period}
                dateBounds={dateBounds}
                open={openDateRangePicker}
                onOpenChange={onDateRangePickerOpenChange}
                onChange={onDateRangeChange}
              />
            </div>
          )}
        </div>
        {id === "spend" ? (
          <div className="mt-5">
            <fieldset className="mb-5 border-0 p-0">
              <legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Ad format</legend>
              <div className="flex flex-wrap gap-2">
                {(["All", ...types] as const).map((adType) => (
                  <button
                    key={adType}
                    type="button"
                    aria-pressed={selectedType === adType}
                    onClick={() => onAdTypeChange(adType)}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                      selectedType === adType && "border-[var(--accent-primary)] bg-[var(--surface-selected)] text-[var(--text-primary)]",
                    )}
                  >
                    {adType !== "All" && (
                      <span className="size-2 rounded-full" style={{ backgroundColor: typeColors[adType] }} />
                    )}
                    {adType === "All" ? "All ad formats" : typeNames[adType]}
                  </button>
                ))}
              </div>
            </fieldset>
            <PeriodComparisonTable
              periodA={comparisonTotalsA}
              periodB={comparisonTotalsB}
              formatCurrency={(value) => formatCurrency(value)}
              formatNumber={formatNumber}
            />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {summaryMetrics.map((metric) => (
              <div
                key={metric.label}
                title={`${metric.label} for ${formatComparisonRange(period)}`}
                className="min-w-0 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-3"
              >
                <p className="text-[10px] text-[var(--text-secondary)]">{metric.label}</p>
                <p className="mt-1 truncate text-base font-bold text-[var(--text-primary)]">{metric.value}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel campaign-filters-panel dashboard-filter-rail mb-5">
        <div>
          <h2 className="text-sm font-bold">Campaign filters</h2>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">These selections apply to the breakdown and raw dashboard data.</p>
        </div>
        <CampaignFilters
          className="mt-4"
          selectedBrand={selectedBrand}
          selectedCategory={selectedCategory}
          selectedCity={selectedCity}
          selectedBcg={selectedBcg}
          selectedType={selectedType}
          options={filterOptions}
          onBrandChange={onBrandChange}
          onCategoryChange={onCategoryChange}
          onCityChange={onCityChange}
          onBcgChange={onBcgChange}
          onTypeChange={onAdTypeChange}
        />
      </section>

      <section className="panel mb-5">
        <h2 className="text-lg font-bold">Data breakdown</h2>
        {(id === "revenue" || id === "spend") && (
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Daily set DRR and shortfall are totaled across the campaigns matching your current filters.
          </p>
        )}
        <div className="mt-4 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <SortableHeader
                  label={id === "revenue" || id === "spend" ? "Date" : id === "pulse" || id === "formats" ? "Ad format" : "Brand"}
                  direction={breakdownSort.key === "label" ? breakdownSort.direction : undefined}
                  onClick={() => updateBreakdownSort("label")}
                />
                {(id === "revenue" || id === "spend") && (
                  <SortableHeader
                    label="Daily set DRR"
                    direction={breakdownSort.key === "dailySetDrr" ? breakdownSort.direction : undefined}
                    onClick={() => updateBreakdownSort("dailySetDrr")}
                  />
                )}
                <SortableHeader
                  label="Spend"
                  direction={breakdownSort.key === "spend" ? breakdownSort.direction : undefined}
                  onClick={() => updateBreakdownSort("spend")}
                />
                {(id === "revenue" || id === "spend") && (
                  <SortableHeader
                    label="Lacking vs DRR"
                    direction={breakdownSort.key === "dailyGap" ? breakdownSort.direction : undefined}
                    onClick={() => updateBreakdownSort("dailyGap")}
                  />
                )}
                {([
                  ["revenue", "Revenue"],
                  ["roas", "ROAS"],
                  ["acos", "ACOS"],
                  ["impressions", "Impressions"],
                  ["clicks", "Clicks"],
                  ["orders", "Orders"],
                ] as const).map(([key, label]) => (
                  <SortableHeader
                    key={key}
                    label={label}
                    direction={breakdownSort.key === key ? breakdownSort.direction : undefined}
                    onClick={() => updateBreakdownSort(key)}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedBreakdownRows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {(id === "revenue" || id === "spend") && (
                    <td>{row.dailySetDrr > 0 ? formatCurrency(row.dailySetDrr) : "—"}</td>
                  )}
                  <td>{formatCurrency(row.totals.spend)}</td>
                  {(id === "revenue" || id === "spend") && (
                    <td
                      className={`whitespace-nowrap font-semibold ${
                        row.dailySetDrr > row.totals.spend
                          ? "text-[var(--accent-error)]"
                          : row.dailySetDrr < row.totals.spend
                            ? "text-[var(--accent-primary)]"
                            : "text-[var(--text-secondary)]"
                      }`}
                      title={
                        row.dailySetDrr <= 0
                          ? "No daily set DRR is available for this day"
                          : row.dailySetDrr > row.totals.spend
                            ? `${formatCurrency(row.dailySetDrr - row.totals.spend)} below the daily set DRR`
                            : row.dailySetDrr < row.totals.spend
                              ? `${formatCurrency(row.totals.spend - row.dailySetDrr)} above the daily set DRR`
                              : "Spend is on the daily set DRR"
                      }
                    >
                      {row.dailySetDrr <= 0
                        ? "—"
                        : row.dailySetDrr > row.totals.spend
                          ? `${formatCurrency(row.dailySetDrr - row.totals.spend)} lacking`
                          : row.dailySetDrr < row.totals.spend
                            ? `${formatCurrency(row.totals.spend - row.dailySetDrr)} over`
                            : "On target"}
                    </td>
                  )}
                  <td>{formatCurrency(row.totals.revenue)}</td>
                  <td>{formatRawDerivedMetric(row.totals, "roas")}</td>
                  <td>{formatRawDerivedMetric(row.totals, "acos")}</td>
                  <td>{formatNumber(row.totals.impressions)}</td>
                  <td>{formatNumber(row.totals.clicks)}</td>
                  <td>{formatNumber(row.totals.orders)}</td>
                </tr>
              ))}
              {breakdownRows.length === 0 && (
                <tr><td colSpan={id === "revenue" || id === "spend" ? 10 : 8} className="py-8 text-center text-[var(--text-secondary)]">No rows match the current filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel mb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Previous-day campaigns to edit</h2>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              {latestCampaignDate
                ? `Latest available report date for the current filters: ${formatDay(latestCampaignDate)} · campaigns with over INR 100 left against their daily budget.`
                : "Waiting for campaign data."}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Confirmation marks save automatically every 10 seconds on this computer and can also be exported as a text log.
            </p>
            <p role="status" aria-live="polite" className="mt-1 text-[10px] text-[var(--text-secondary)]">
              {confirmationLogSaveStatus}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCampaignConfirmationLog(campaignConfirmations)}
              className="rounded-full border border-[var(--border-color)] bg-[var(--surface)] px-3 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
            >
              Export log
            </button>
            <button
              type="button"
              onClick={onStartZeptoLogin}
              disabled={loginStarting}
              title="Open Chrome and sign in to Zepto using the Outlook OTP reader"
              className="rounded-full border border-[var(--accent-primary)] bg-[var(--surface-selected)] px-3 py-1.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loginStarting ? "Opening login…" : "Login to Zepto"}
            </button>
            <span className="rounded-full border border-[var(--border-color)] bg-[var(--surface)] px-3 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">
              {campaignsToEdit.length} need review
            </span>
          </div>
        </div>
        {loginError && (
          <p role="alert" className="mt-3 text-right text-xs text-[var(--accent-highlight)]">{loginError}</p>
        )}
        {campaignDataError ? (
          <p role="alert" className="mt-4 text-sm text-[var(--accent-highlight)]">{campaignDataError}</p>
        ) : campaignsToEdit.length > 0 ? (
          <div className="mt-4 max-h-[50vh] overflow-auto">
            <table className="data-table min-w-[1020px]">
              <thead>
                <tr>
                  <th scope="col">Campaign name</th>
                  <th scope="col">Ad format</th>
                  <th scope="col">Category</th>
                  <th scope="col">BCG</th>
                  <th scope="col">Daily budget</th>
                  <th scope="col">Spend</th>
                  <th scope="col">ROAS</th>
                  <th scope="col">ACOS</th>
                  <th scope="col">Remaining</th>
                  <th scope="col">Confirmation</th>
                </tr>
              </thead>
              <tbody>
                {campaignsToEdit.map((campaign) => {
                  const confirmedAt = campaignConfirmations[campaign.id];
                  const remaining = campaign.dailyBudget - campaign.spend;
                  return (
                    <tr key={campaign.id}>
                      <td title={campaign.campaignName} className="min-w-[420px] break-words whitespace-normal">
                        <div className="flex items-center justify-between gap-3">
                          {campaign.campaignUrl ? (
                            <a
                              href={campaign.campaignUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--accent-primary)] underline decoration-transparent underline-offset-2 transition hover:decoration-current"
                            >
                              {campaign.campaignName}
                            </a>
                          ) : (
                            <span>{campaign.campaignName}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyCampaignName(campaign)}
                            aria-label={`Copy campaign name: ${campaign.campaignName}`}
                            title={copyErrorCampaignId === campaign.id ? "Copy failed" : copiedCampaignId === campaign.id ? "Copied" : "Copy campaign name"}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
                          >
                            {copiedCampaignId === campaign.id ? <IconCircleCheck size={14} /> : <IconCopy size={14} />}
                            {copyErrorCampaignId === campaign.id ? "Copy failed" : copiedCampaignId === campaign.id ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </td>
                      <td>{campaign.adType}</td>
                      <td>{campaign.category}</td>
                      <td>{campaign.bcg}</td>
                      <td>{formatCurrency(campaign.dailyBudget)}</td>
                      <td>{formatCurrency(campaign.spend)}</td>
                      <td title="Revenue divided by spend">{formatRawDerivedMetric(campaign, "roas")}</td>
                      <td title="Spend divided by revenue">{formatRawDerivedMetric(campaign, "acos")}</td>
                      <td>{formatCurrency(remaining)}</td>
                      <td>
                        <label className="campaign-confirmation">
                          <input
                            type="checkbox"
                            aria-label={`Confirm ${campaign.campaignName} edited`}
                            checked={Boolean(confirmedAt)}
                            onChange={(event) => onToggleCampaignConfirmation(campaign, event.target.checked)}
                          />
                          <span>{confirmedAt ? `Confirmed · ${formatConfirmationTime(confirmedAt)}` : "Mark edited"}</span>
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-4 text-sm text-[var(--text-secondary)]">
            No campaigns have more than INR 100 remaining against their daily budget for the latest report day matching the current filters and date range.
          </p>
        )}
      </section>

      <section className="panel">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Raw dashboard data</h2>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Period A is the main selection ({formatComparisonRange(rawDataRange)}); Period B is the comparison selection
              {" "}({formatComparisonRange(rawComparisonRange)}). Matching metrics are colored by which period performs better.
              {" "}Drag column headers or use each column's ellipsis menu to customize and save the shared matrix order on this device.
              {" "}Select multiple campaign names in either period to highlight their matches in both tables; each selection gets a distinct highlight.
            </p>
          </div>
        </div>
        {renderRawTable(displayedCampaignRows, "Period A · Main selection", rawDataRange, false)}
        {renderRawTable(sortedComparisonRawRows, "Period B · Comparison selection", rawComparisonRange, true)}
        <div className="mt-8 border-t border-[var(--border-color)] pt-5">
          <h3 className="text-base font-bold text-[var(--text-primary)]">BCG-level period summary</h3>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Includes all BCG levels and brands regardless of the Brand or BCG slicers; selected dates, category, city, and ad format filters still apply.
            {" "}Spend share is calculated within each period. CPC is spend per click.
            {" "}Select BCG names to highlight matching rows in both periods; drag columns or use the ellipsis menu to reorder them.
          </p>
          {renderBcgSummaryTable("Period A · Main selection", rawDataRange, bcgSummaryRowsA, bcgSummaryTotalsA, "period-a", false)}
          {renderBcgSummaryTable("Period B · Comparison selection", rawComparisonRange, bcgSummaryRowsB, bcgSummaryTotalsB, "period-b", true)}
        </div>
      </section>
    </main>
  );
}

function formatCurrency(value: number, compact = false) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function formatDay(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" })
    .format(date);
}

function formatComparisonRange(range: ComparisonRange) {
  if (!range.from) return range.to ? formatDay(range.to) : "—";
  if (!range.to || range.from === range.to) return formatDay(range.from);
  return `${formatDay(range.from)} – ${formatDay(range.to)}`;
}

function formatConfirmationTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "saved"
    : new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short" }).format(date);
}

function readSavedLayout(): DashboardLayout {
  try {
    const saved = window.localStorage.getItem(layoutStorageKey);
    if (!saved) return initialLayout;
    const parsed: unknown = JSON.parse(saved);
    return normalizeLayout(parsed, initialLayout);
  } catch (error) {
    console.warn("Could not restore the saved dashboard layout.", error);
    return initialLayout;
  }
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeLayout(value: unknown, fallback: DashboardLayout): DashboardLayout {
  if (!isRecordValue(value)) return fallback;
  const result = { ...fallback };
  for (const id of Object.keys(fallback) as DashboardWidgetId[]) {
    const item = value[id];
    if (!isRecordValue(item)) continue;
    let columns = result[id].columns;
    let height = result[id].height;
    let order = result[id].order;
    if (typeof item.columns === "number" && Number.isFinite(item.columns)) {
      columns = Math.min(12, Math.max(3, Math.round(item.columns)));
    }
    if (typeof item.height === "number" && Number.isFinite(item.height)) {
      height = Math.min(1200, Math.max(minimumWidgetHeights[id], Math.round(item.height)));
    }
    if (typeof item.order === "number" && Number.isFinite(item.order)) {
      order = Math.min(Object.keys(fallback).length - 1, Math.max(0, Math.round(item.order)));
    }
    result[id] = { columns, height, order };
  }
  return result;
}

function normalizeDashboardPreferences(
  value: unknown,
  fallback: DashboardPreferences,
): DashboardPreferences {
  if (!isRecordValue(value)) return fallback;
  const next = { ...fallback };
  const readSelection = (input: unknown, previous: string[] | null) =>
    input === null || (Array.isArray(input) && input.every((item) => typeof item === "string"))
      ? input as string[] | null
      : previous;
  next.selectedBrand = readSelection(value.selectedBrand, next.selectedBrand);
  next.selectedCategory = readSelection(value.selectedCategory, next.selectedCategory);
  next.selectedCity = readSelection(value.selectedCity, next.selectedCity);
  next.selectedBcg = readSelection(value.selectedBcg, next.selectedBcg);
  if (value.selectedType === "All" || value.selectedType === "PLA" || value.selectedType === "PCA" || value.selectedType === "SD") {
    next.selectedType = value.selectedType;
  }
  const readRange = (input: unknown, previous: ComparisonRange) => {
    if (
      isRecordValue(input) &&
      isValidDateInput(input.from) &&
      isValidDateInput(input.to) &&
      input.from <= input.to
    ) {
      return { from: input.from, to: input.to };
    }
    return previous;
  };
  next.period = readRange(value.period, next.period);
  next.comparisonPeriodB = readRange(value.comparisonPeriodB, next.comparisonPeriodB);
  next.layout = normalizeLayout(value.layout, next.layout);
  if (isRecordValue(value.widgetVisibility)) {
    const visibility = { ...next.widgetVisibility };
    for (const id of dashboardWidgetIds) {
      const status = value.widgetVisibility[id];
      if (status === "open" || status === "minimized" || status === "closed") visibility[id] = status;
    }
    next.widgetVisibility = visibility;
  }
  if (value.colorMode === "dark" || value.colorMode === "light") next.colorMode = value.colorMode;
  if (
    value.activeTab === "overview" ||
    value.activeTab === "brands" ||
    value.activeTab === "formats" ||
    value.activeTab === "product-report" ||
    value.activeTab === "keyword-report" ||
    value.activeTab === "month-on-month"
  ) {
    next.activeTab = value.activeTab;
  }

  const normalizePanel = (
    input: unknown,
    previous: PeriodComparisonPreferences,
    allowed: PeriodComparisonMetricKey[],
  ): PeriodComparisonPreferences => {
    if (!isRecordValue(input)) return previous;
    const savedVisibleMetrics = Array.isArray(input.visibleMetrics)
      ? input.visibleMetrics.filter((metric): metric is PeriodComparisonMetricKey =>
        typeof metric === "string" && allowed.includes(metric as PeriodComparisonMetricKey),
      )
      : previous.visibleMetrics;
    const visibleMetrics = [...new Set([
      ...savedVisibleMetrics,
      ...previous.visibleMetrics.filter((metric) => !savedVisibleMetrics.includes(metric)),
    ])];
    const selectedMetric = typeof input.selectedMetric === "string" &&
      allowed.includes(input.selectedMetric as PeriodComparisonMetricKey)
      ? input.selectedMetric as PeriodComparisonMetricKey
      : previous.selectedMetric;
    return {
      visibleMetrics,
      selectedMetric,
      sortKey: input.sortKey === "change" ? "change" : input.sortKey === "metric" ? "metric" : previous.sortKey,
      sortDirection: input.sortDirection === "desc" ? "desc" : input.sortDirection === "asc" ? "asc" : previous.sortDirection,
    };
  };
  if (isRecordValue(value.comparison)) {
    next.comparison = {
      spendDelivery: normalizePanel(
        value.comparison.spendDelivery,
        next.comparison.spendDelivery,
        spendDeliveryComparisonMetrics.map(({ key }) => key),
      ),
      revenueOrders: normalizePanel(
        value.comparison.revenueOrders,
        next.comparison.revenueOrders,
        revenueOrderComparisonMetrics.map(({ key }) => key),
      ),
    };
  }
  if (isRecordValue(value.engageDaily)) {
    const input = value.engageDaily;
    const validSortKeys: Array<EngageDailyPreferences["sortKey"]> = [
      "date", "impressions", "clicks", "ctr", "spend", "sales", "cpc", "roas", "acos", "orders", "cvr",
    ];
    next.engageDaily = {
      hideEmptyDays: typeof input.hideEmptyDays === "boolean" ? input.hideEmptyDays : next.engageDaily.hideEmptyDays,
      selectedDate: input.selectedDate === null || isValidDateInput(input.selectedDate)
        ? input.selectedDate as string | null
        : next.engageDaily.selectedDate,
      sortKey: typeof input.sortKey === "string" && validSortKeys.includes(input.sortKey as EngageDailyPreferences["sortKey"])
        ? input.sortKey as EngageDailyPreferences["sortKey"]
        : next.engageDaily.sortKey,
      sortDirection: input.sortDirection === "desc" ? "desc" : input.sortDirection === "asc" ? "asc" : next.engageDaily.sortDirection,
      selectedYear: input.selectedYear === null || input.selectedYear === "all" ||
        (typeof input.selectedYear === "string" && /^\d{4}$/.test(input.selectedYear))
        ? input.selectedYear as string | null
        : next.engageDaily.selectedYear,
      selectedMonth: input.selectedMonth === "" || input.selectedMonth === "__dashboard_range__" ||
        (typeof input.selectedMonth === "string" && /^\d{4}-\d{2}$/.test(input.selectedMonth))
        ? input.selectedMonth
        : next.engageDaily.selectedMonth,
    };
  }
  return next;
}

function ResizableWidget({
  id,
  title,
  layout,
  onLayoutChange,
  onOpenDetails,
  className,
  children,
}: {
  id: DashboardWidgetId;
  title: string;
  layout: WidgetLayout;
  onLayoutChange: (id: DashboardWidgetId, layout: WidgetLayout) => void;
  onOpenDetails: (id: DashboardWidgetId) => void;
  className: string;
  children: React.ReactNode;
}) {
  const dragStart = React.useRef<{
    x: number;
    y: number;
    columns: number;
    height: number;
    widthPerColumn: number;
    latest: WidgetLayout;
  } | undefined>(undefined);
  const resizeFrame = React.useRef<number | null>(null);
  const [isResizing, setIsResizing] = React.useState(false);
  const [keyboardMoveActive, setKeyboardMoveActive] = React.useState(false);
  const [isDragTarget, setIsDragTarget] = React.useState(false);
  const draggedFromHandle = React.useRef(false);
  const [isCompactLayout, setIsCompactLayout] = React.useState(
    () => window.matchMedia("(max-width: 1023px)").matches,
  );
  const reduceMotion = useReducedMotion();
  React.useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 1023px)");
    const updateLayout = () => setIsCompactLayout(mediaQuery.matches);
    mediaQuery.addEventListener("change", updateLayout);
    return () => mediaQuery.removeEventListener("change", updateLayout);
  }, []);
  const windowContext = React.useContext(DashboardWidgetVisibilityContext);
  if (!windowContext) throw new Error("Dashboard widget controls require a visibility context.");
  const status = windowContext.visibility[id];
  const isMinimized = status === "minimized";
  const updateByKey = (key: string) => {
    const columnStep = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
    const heightStep = key === "ArrowDown" ? 48 : key === "ArrowUp" ? -48 : 0;
    if (columnStep || heightStep) {
      onLayoutChange(id, {
        columns: Math.min(12, Math.max(3, layout.columns + columnStep)),
        height: Math.min(1200, Math.max(minimumWidgetHeights[id], layout.height + heightStep)),
        order: layout.order,
      });
    }
  };

  if (status === "closed") return null;

  return (
    <motion.article
      layout={isResizing ? false : "position"}
      animate={{
        height: isMinimized
          ? 58
          : isCompactLayout ? "auto" : Math.max(minimumWidgetHeights[id], layout.height),
      }}
      transition={reduceMotion
        ? { height: { duration: 0 }, layout: { duration: 0 } }
        : {
          height: { type: "spring", bounce: 0, duration: 0.42 },
          layout: { type: "spring", bounce: 0, duration: 0.36 },
        }}
      id={id}
      className={cn(
        "dashboard-widget relative min-w-0",
        isDragTarget && "is-widget-drop-target",
        id === "analytics-insights" && "dashboard-widget-analytics-insights",
        isMinimized && "dashboard-widget-minimized",
        className,
      )}
      onClick={(event) => {
        const target = event.target;
        if (target === event.currentTarget || target === event.currentTarget.querySelector(".widget-content")) {
          onOpenDetails(id);
        }
      }}
      style={{
        gridColumn: `span ${layout.columns} / span ${layout.columns}`,
        order: layout.order,
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("text/plain")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setIsDragTarget(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragTarget(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const sourceId = event.dataTransfer.getData("text/plain") as DashboardWidgetId;
        setIsDragTarget(false);
        if (!dashboardWidgetIds.includes(sourceId) || sourceId === id) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const relativeX = (event.clientX - bounds.left) / Math.max(1, bounds.width);
        const relativeY = (event.clientY - bounds.top) / Math.max(1, bounds.height);
        const before = Math.abs(relativeX - 0.5) > Math.abs(relativeY - 0.5)
          ? relativeX < 0.5
          : relativeY < 0.5;
        windowContext.moveWidget(sourceId, id, before);
      }}
    >
      <div className="widget-window-titlebar">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            draggable
            aria-label={`Move ${title} widget`}
            aria-pressed={keyboardMoveActive}
            aria-describedby="widget-move-help"
            title="Drag to move. Or select, then use arrow keys."
            className={cn(
              "widget-move-handle grid size-7 shrink-0 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]",
              keyboardMoveActive && "is-keyboard-moving",
            )}
            onClick={(event) => {
              event.stopPropagation();
              if (draggedFromHandle.current) {
                draggedFromHandle.current = false;
                return;
              }
              const next = !keyboardMoveActive;
              setKeyboardMoveActive(next);
              windowContext.announceMove(next
                ? `${title} selected. Use arrow keys to change its position. Press Enter to finish or Escape to cancel.`
                : `${title} move finished.`);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && keyboardMoveActive) {
                event.preventDefault();
                setKeyboardMoveActive(false);
                windowContext.announceMove(`${title} move cancelled.`);
                return;
              }
              if (keyboardMoveActive && ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(event.key)) {
                event.preventDefault();
                const offset = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
                windowContext.moveWidgetBy(id, offset);
              }
            }}
            onDragStart={(event) => {
              event.stopPropagation();
              draggedFromHandle.current = true;
              setKeyboardMoveActive(false);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", id);
              windowContext.announceMove(`${title} picked up. Drop it on another widget to change its position.`);
            }}
            onDragEnd={() => {
              setIsDragTarget(false);
              window.setTimeout(() => { draggedFromHandle.current = false; }, 0);
            }}
          >
            <IconGripVertical size={15} aria-hidden="true" />
          </button>
          <IconCircleCheck size={15} aria-hidden="true" className="shrink-0 text-[var(--accent-primary)]" />
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{title}</span>
          {isMinimized && <span className="text-[10px] text-[var(--text-secondary)]">Minimized</span>}
        </div>
        <div className="widget-window-controls flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={`${isMinimized ? "Restore" : "Minimize"} ${title} widget`}
            title={isMinimized ? "Restore widget" : "Minimize widget"}
            onClick={(event) => {
              event.stopPropagation();
              windowContext.setVisibility(id, isMinimized ? "open" : "minimized");
            }}
            className="grid size-7 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
          >
            {isMinimized ? <IconMaximize size={14} /> : <IconMinus size={14} />}
          </button>
          <button
            type="button"
            aria-label={`Close ${title} widget`}
            title="Close widget; restore it from the widget dock"
            onClick={(event) => {
              event.stopPropagation();
              windowContext.setVisibility(id, "closed");
            }}
            className="grid size-7 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
          >
            <IconX size={14} />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!isMinimized && (
          <motion.div
            key="widget-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.23, 1, 0.32, 1] }}
            className={cn("widget-content", id === "revenue" && "widget-content-revenue")}
            title="Click empty space to view widget data"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
      {!isMinimized && <button
        type="button"
        aria-label={`Resize ${title} widget`}
        title="Drag to resize · use arrow keys when focused"
        className="widget-resize-handle absolute bottom-2 right-2 z-10 grid size-7 touch-none place-items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)]/90 text-[var(--text-secondary)] opacity-50 shadow transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] focus-visible:opacity-100"
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const gridWidth = event.currentTarget.closest(".widget-grid")?.getBoundingClientRect().width ?? 1200;
          dragStart.current = {
            x: event.clientX,
            y: event.clientY,
            columns: layout.columns,
            height: layout.height,
            widthPerColumn: gridWidth / 12,
            latest: layout,
          };
          setIsResizing(true);
        }}
        onPointerMove={(event) => {
          const start = dragStart.current;
          if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const next = {
            columns: Math.min(12, Math.max(3, start.columns + Math.round((event.clientX - start.x) / start.widthPerColumn))),
            height: Math.min(
              1200,
              Math.max(minimumWidgetHeights[id], Math.round(start.height + event.clientY - start.y)),
            ),
            order: layout.order,
          };
          start.latest = next;
          if (resizeFrame.current === null) {
            resizeFrame.current = window.requestAnimationFrame(() => {
              resizeFrame.current = null;
              const latest = dragStart.current?.latest;
              const widget = document.getElementById(id);
              if (!latest || !widget) return;
              widget.style.gridColumn = `span ${latest.columns} / span ${latest.columns}`;
              widget.style.height = `${latest.height}px`;
            });
          }
        }}
        onPointerUp={(event) => {
          const finalLayout = dragStart.current?.latest;
          if (resizeFrame.current !== null) {
            window.cancelAnimationFrame(resizeFrame.current);
            resizeFrame.current = null;
          }
          if (finalLayout) {
            const widget = document.getElementById(id);
            if (widget) {
              widget.style.gridColumn = `span ${finalLayout.columns} / span ${finalLayout.columns}`;
              widget.style.height = `${finalLayout.height}px`;
            }
            onLayoutChange(id, finalLayout);
          }
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          dragStart.current = undefined;
          setIsResizing(false);
        }}
        onPointerCancel={() => {
          if (resizeFrame.current !== null) {
            window.cancelAnimationFrame(resizeFrame.current);
            resizeFrame.current = null;
          }
          const widget = dragStart.current && document.getElementById(id);
          if (widget) {
            widget.style.gridColumn = `span ${layout.columns} / span ${layout.columns}`;
            widget.style.height = `${isMinimized ? 58 : Math.max(minimumWidgetHeights[id], layout.height)}px`;
          }
          dragStart.current = undefined;
          setIsResizing(false);
        }}
        onKeyDown={(event) => {
          if (event.key.startsWith("Arrow")) {
            event.preventDefault();
            updateByKey(event.key);
          }
        }}
      >
        <IconGripVertical size={15} />
      </button>}
    </motion.article>
  );
}

const timedTaskLabels: Record<string, string> = {
  download: "Task 01 · Download reports",
  merge: "Task 02 · Merge workbooks",
  retry: "Task 03 · Retry missing data",
  productKeyword: "Task 04 · Product & keyword download",
  keywordMerge: "Task 05 · Product & keyword merge",
  mom: "Month-on-month data download",
};

function formatTaskClock(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function TaskClockWidget() {
  const [run, setRun] = React.useState<TaskClockRun | null>(null);
  const [now, setNow] = React.useState(Date.now());
  const [minimized, setMinimized] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/terminal/state", { cache: "no-store" });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        if (!isRecordValue(payload) || !isRecordValue(payload.run)) return;
        const candidate = payload.run;
        if (
          typeof candidate.action !== "string" ||
          (candidate.status !== "running" && candidate.status !== "completed" && candidate.status !== "failed" && candidate.status !== "cancelled") ||
          typeof candidate.startedAt !== "string" ||
          typeof candidate.elapsedMs !== "number"
        ) return;
        if (active) setRun({
          action: candidate.action,
          status: candidate.status,
          startedAt: candidate.startedAt,
          elapsedMs: candidate.elapsedMs,
          averageDurationMs: typeof candidate.averageDurationMs === "number" ? candidate.averageDurationMs : null,
          averageItemDurationMs: typeof candidate.averageItemDurationMs === "number" ? candidate.averageItemDurationMs : null,
          queuedCount: typeof candidate.queuedCount === "number" ? candidate.queuedCount : null,
          downloadedCount: typeof candidate.downloadedCount === "number" ? candidate.downloadedCount : 0,
          estimatedRemainingMs: typeof candidate.estimatedRemainingMs === "number" ? candidate.estimatedRemainingMs : null,
        });
      } catch {
        // Keep the last task status visible if a temporary poll fails.
      }
    };
    void refresh();
    const poll = window.setInterval(() => void refresh(), 1000);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, []);

  const running = run?.status === "running";
  React.useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running, run?.startedAt]);

  React.useEffect(() => {
    setMinimized(false);
    setDismissed(false);
  }, [run?.startedAt]);

  if (!run || !timedTaskLabels[run.action] || dismissed) return null;
  const elapsed = running ? Math.max(0, now - Date.parse(run.startedAt)) : Math.max(0, run.elapsedMs);
  const stateLabel = running ? "Running" : run.status === "completed" ? "Last run" : run.status === "failed" ? "Failed" : "Stopped";
  const avgPerFile = run.averageItemDurationMs;
  const estimate = run.estimatedRemainingMs ?? (running && run.queuedCount !== null && avgPerFile !== null
    ? Math.max(0, (run.queuedCount - run.downloadedCount) * avgPerFile)
    : null);
  return (
    <aside role="timer" className={`task-clock-widget${minimized ? " is-minimized" : ""}`} aria-label={`${timedTaskLabels[run.action]}, ${stateLabel}, ${formatTaskClock(elapsed)} elapsed`}>
      <span className={`task-clock-face${running ? " is-running" : ""}`} aria-hidden="true">
        <span className="task-clock-hour-hand" />
        <span className="task-clock-second-hand" />
        <span className="task-clock-center" />
      </span>
      {!minimized && <span className="task-clock-copy">
        <span className="task-clock-heading">
          <span>{timedTaskLabels[run.action]}</span>
          <span className={`task-clock-state${running ? " is-running" : ""}`}>{stateLabel}</span>
        </span>
        <span className="task-clock-values">
          <span>{running ? "Elapsed" : "Time"} <strong>{formatTaskClock(elapsed)}</strong></span>
          <span className="task-clock-divider" aria-hidden="true" />
          <span>Avg/file <strong>{avgPerFile === null ? "—" : formatTaskClock(avgPerFile)}</strong></span>
          {estimate !== null && <><span className="task-clock-divider" aria-hidden="true" /><span>ETA <strong>{formatTaskClock(estimate)}</strong></span></>}
        </span>
      </span>}
      <span className="task-clock-actions">
        <button type="button" className="task-clock-action" onClick={() => setMinimized((value) => !value)} aria-label={minimized ? "Restore timer" : "Minimize timer"} title={minimized ? "Restore timer" : "Minimize timer"}>
          <IconMinus size={13} aria-hidden="true" />
        </button>
        <button type="button" className="task-clock-action" onClick={() => setDismissed(true)} aria-label="Close timer" title="Close timer">
          <IconX size={13} aria-hidden="true" />
        </button>
      </span>
    </aside>
  );
}

function App() {
  const [metrics, setMetrics] = React.useState<CampaignMetric[]>([]);
  const [campaignRows, setCampaignRows] = React.useState<CampaignRawRecord[]>([]);
  const [campaignDataLoaded, setCampaignDataLoaded] = React.useState(false);
  const [campaignDataError, setCampaignDataError] = React.useState<string | null>(null);
  const [campaignConfirmations, setCampaignConfirmations] = React.useState<CampaignConfirmations>(readCampaignConfirmations);
  const [reportPeriodAOpen, setReportPeriodAOpen] = React.useState(false);
  const [reportPeriodBOpen, setReportPeriodBOpen] = React.useState(false);
  const [selectedBrand, setSelectedBrand] = React.useState<string[] | null>(() => readSavedDashboardSelection("selectedBrand"));
  const [selectedCategory, setSelectedCategory] = React.useState<string[] | null>(() => readSavedDashboardSelection("selectedCategory"));
  const [selectedCity, setSelectedCity] = React.useState<string[] | null>(() => readSavedDashboardSelection("selectedCity"));
  const [selectedBcg, setSelectedBcg] = React.useState<string[] | null>(() => readSavedDashboardSelection("selectedBcg"));
  const [selectedType, setSelectedType] = React.useState<AdType | "All">(readSavedDashboardType);
  const [period, setPeriod] = React.useState<ComparisonRange>(() => readSavedDateRange(periodStorageKey));
  const [openDateRangePicker, setOpenDateRangePicker] = React.useState(false);
  const [comparisonPeriodB, setComparisonPeriodB] = React.useState<ComparisonRange>(
    () => readSavedDateRange(comparisonPeriodStorageKey),
  );
  const [openComparisonDateRangePicker, setOpenComparisonDateRangePicker] = React.useState(false);
  const [layout, setLayout] = React.useState<DashboardLayout>(readSavedLayout);
  const [widgetVisibility, setWidgetVisibilityState] = React.useState<DashboardWidgetVisibility>(readSavedWidgetVisibility);
  const [activeTab, setActiveTab] = React.useState<DashboardTab>("overview");
  const [reportView, setReportView] = React.useState<ReportView | null>(null);
  const [comparisonPreferences, setComparisonPreferences] = React.useState<ComparisonPreferencesByPanel>(initialComparisonPreferences);
  const [engageDailyPreferences, setEngageDailyPreferences] = React.useState<EngageDailyPreferences>(initialEngageDailyPreferences);
  const [activityEvents, setActivityEvents] = React.useState<DashboardActivityEvent[]>([]);
  const [activityLogOpen, setActivityLogOpen] = React.useState(false);
  const [preferencesReady, setPreferencesReady] = React.useState(false);
  const [preferencesError, setPreferencesError] = React.useState<string | null>(null);
  const [preferencesSavedAt, setPreferencesSavedAt] = React.useState<string | null>(null);
  const [navigationQuery, setNavigationQuery] = React.useState("");
  const [detailWidget, setDetailWidget] = React.useState<DashboardWidgetId | null>(getWidgetFromUrl);
  const [widgetMoveAnnouncement, setWidgetMoveAnnouncement] = React.useState("");
  const [showTerminal, setShowTerminal] = React.useState(() => window.location.pathname === "/terminal");
  const [loginStarting, setLoginStarting] = React.useState(false);
  const [loginError, setLoginError] = React.useState<string | null>(null);
  const [loginNotice, setLoginNotice] = React.useState<LoginNotice | null>(null);
  const [colorMode, setColorMode] = React.useState<ColorMode>(getSavedColorMode);
  const metricsRef = React.useRef(metrics);
  const skipNextPreferenceSaveRef = React.useRef(false);
  const previousPreferencesRef = React.useRef<DashboardPreferences | null>(null);
  const preferenceSaveQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  metricsRef.current = metrics;

  React.useEffect(() => {
    let active = true;
    const loadPreferences = async () => {
      try {
        const response = await fetch("/api/dashboard/preferences", { cache: "no-store" });
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.includes("application/json")) {
          if (active) setPreferencesError(null);
          return;
        }
        const payload: unknown = await response.json();
        if (!isRecordValue(payload) || !Array.isArray(payload.events)) {
          throw new Error("The saved dashboard file returned an invalid response.");
        }
        const events = payload.events.filter((event): event is DashboardActivityEvent =>
          isRecordValue(event) &&
          typeof event.timestamp === "string" &&
          typeof event.category === "string" &&
          typeof event.description === "string",
        );
        if (events.length !== payload.events.length) {
          throw new Error("The saved dashboard activity log contains invalid entries.");
        }
        if (!active) return;
        setActivityEvents(events);
        setPreferencesSavedAt(typeof payload.updatedAt === "string" ? payload.updatedAt : null);
        if (payload.preferences !== null) {
          const fallback: DashboardPreferences = {
            selectedBrand,
            selectedCategory,
            selectedCity,
            selectedBcg,
            selectedType,
            period,
            comparisonPeriodB,
            layout,
            widgetVisibility,
            colorMode,
            activeTab,
            comparison: comparisonPreferences,
            engageDaily: engageDailyPreferences,
          };
          const saved = normalizeDashboardPreferences(payload.preferences, fallback);
          skipNextPreferenceSaveRef.current = true;
          setSelectedBrand(saved.selectedBrand);
          setSelectedCategory(saved.selectedCategory);
          setSelectedCity(saved.selectedCity);
          setSelectedBcg(saved.selectedBcg);
          setSelectedType(saved.selectedType);
          setPeriod(saved.period);
          setComparisonPeriodB(saved.comparisonPeriodB);
          setLayout(saved.layout);
          setWidgetVisibilityState(saved.widgetVisibility);
          setColorMode(saved.colorMode);
          setActiveTab(saved.activeTab);
          if (saved.activeTab === "product-report" || saved.activeTab === "keyword-report") {
            setReportView(saved.activeTab === "product-report" ? "product" : "keyword");
          }
          setComparisonPreferences(saved.comparison);
          setEngageDailyPreferences(saved.engageDaily);
        }
      } catch (error) {
        if (active) {
          setPreferencesError(error instanceof Error ? error.message : "Could not load dashboard preferences.");
        }
      } finally {
        if (active) setPreferencesReady(true);
      }
    };
    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    let dataVersion: string | null = null;
    let lastSyncError: string | null = null;
    const refreshDashboardData = async () => {
      try {
        const statusResponse = await fetch("/api/dashboard/data-status", { cache: "no-store" });
        const statusContentType = statusResponse.headers.get("content-type") ?? "";
        let version: string | null;
        if (statusResponse.status === 404 || !statusContentType.includes("application/json")) {
          version = "static";
        } else {
          if (!statusResponse.ok) {
            throw new Error(`Dashboard data status request failed: ${statusResponse.status} ${statusResponse.statusText}`);
          }
          const statusPayload: unknown = await statusResponse.json();
          if (
            !statusPayload ||
            typeof statusPayload !== "object" ||
            !("state" in statusPayload) ||
            !("version" in statusPayload) ||
            !("error" in statusPayload)
          ) {
            throw new Error("Dashboard data status has an invalid shape.");
          }
          const { state, version: statusVersion, error } = statusPayload;
          if (
            (state !== "checking" && state !== "building" && state !== "ready" && state !== "error") ||
            (statusVersion !== null && typeof statusVersion !== "string") ||
            (error !== null && typeof error !== "string")
          ) {
            throw new Error("Dashboard data status has invalid values.");
          }
          if (state === "error") throw new Error(error ?? "Could not update dashboard data from the merged workbook.");
          if (state !== "ready") {
            lastSyncError = null;
            if (!cancelled) setCampaignDataError(null);
            return;
          }
          version = statusVersion;
        }
        if (version === null || version === dataVersion) return;

        const versionQuery = encodeURIComponent(version);
        const [metricsResponse, campaignsResponse] = await Promise.all([
          fetch(`/data/metrics.json?v=${versionQuery}`, { cache: "no-store" }),
          fetch(`/data/campaigns.json?v=${versionQuery}`, { cache: "no-store" }),
        ]);
        if (!metricsResponse.ok) {
          throw new Error(`Metrics data request failed: ${metricsResponse.status} ${metricsResponse.statusText}`);
        }
        if (!campaignsResponse.ok) {
          throw new Error(`Campaign data request failed: ${campaignsResponse.status} ${campaignsResponse.statusText}`);
        }
        const [metricsPayload, campaignsPayload]: [unknown, unknown] = await Promise.all([
          metricsResponse.json(),
          campaignsResponse.json(),
        ]);
        if (!Array.isArray(metricsPayload) || !metricsPayload.every(isCampaignMetric)) {
          throw new Error("Metrics data has an invalid shape.");
        }
        if (!Array.isArray(campaignsPayload) || !campaignsPayload.every(isCampaignRawRecord)) {
          throw new Error("Campaign data has an invalid shape.");
        }
        if (metricsPayload.length === 0 || campaignsPayload.length === 0) {
          throw new Error("The merged workbook did not produce any dashboard data.");
        }

        const dates = metricsPayload.map((row) => row.date).sort();
        const earliestDate = dates[0];
        const latestDate = dates[dates.length - 1];
        const previousDates = metricsRef.current.map((row) => row.date).sort();
        const previousLatestDate = previousDates[previousDates.length - 1];

        metricsRef.current = metricsPayload;
        dataVersion = version;
        setMetrics(metricsPayload);
        setCampaignRows(campaignsPayload);
        setCampaignDataLoaded(true);
        setPeriod((current) => {
          const hasSelectedPeriod = Boolean(current.from && current.to);
          const shouldAdvanceEndDate = !hasSelectedPeriod ||
            Boolean(previousLatestDate && current.to === previousLatestDate);
          const to = shouldAdvanceEndDate ? latestDate : current.to > latestDate ? latestDate : current.to;
          const from = !current.from || current.from < earliestDate
            ? earliestDate
            : current.from > to ? to : current.from;
          return { from, to };
        });
        lastSyncError = null;
        setCampaignDataError(null);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update dashboard data from the merged workbook.";
        if (lastSyncError !== message) {
          console.error("Could not sync dashboard data from the merged workbook.", error);
          lastSyncError = message;
        }
        if (!cancelled) {
          setCampaignDataError(message);
          setCampaignDataLoaded(true);
        }
      }
    };
    void refreshDashboardData();
    const timer = window.setInterval(() => void refreshDashboardData(), 3_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  React.useEffect(() => {
    const handlePopState = () => {
      setDetailWidget(getWidgetFromUrl());
      setShowTerminal(window.location.pathname === "/terminal");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  React.useEffect(() => {
    document.documentElement.dataset.theme = colorMode;
    document.documentElement.style.colorScheme = colorMode;
    try {
      window.localStorage.setItem(colorModeStorageKey, colorMode);
    } catch (error) {
      console.warn("Could not save the selected color mode.", error);
    }
  }, [colorMode]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(periodStorageKey, JSON.stringify(period));
    } catch (error) {
      console.warn("Could not save the selected dashboard date range.", error);
    }
  }, [period]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(comparisonPeriodStorageKey, JSON.stringify(comparisonPeriodB));
    } catch (error) {
      console.warn("Could not save the selected comparison date range.", error);
    }
  }, [comparisonPeriodB]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(layoutStorageKey, JSON.stringify(layout));
    } catch (error) {
      console.warn("Could not save the dashboard layout in this browser.", error);
    }
  }, [layout]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(widgetVisibilityStorageKey, JSON.stringify(widgetVisibility));
    } catch (error) {
      console.warn("Could not save dashboard widget visibility.", error);
    }
  }, [widgetVisibility]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(campaignConfirmationStorageKey, JSON.stringify(campaignConfirmations));
      window.localStorage.setItem(campaignConfirmationLogStorageKey, serializeCampaignConfirmations(campaignConfirmations));
    } catch (error) {
      console.error("Could not save campaign confirmation marks.", error);
    }
  }, [campaignConfirmations]);

  const dashboardPreferences = React.useMemo<DashboardPreferences>(() => ({
    selectedBrand,
    selectedCategory,
    selectedCity,
    selectedBcg,
    selectedType,
    period,
    comparisonPeriodB,
    layout,
    widgetVisibility,
    colorMode,
    activeTab,
    comparison: comparisonPreferences,
    engageDaily: engageDailyPreferences,
  }), [
    activeTab,
    colorMode,
    comparisonPeriodB,
    comparisonPreferences,
    engageDailyPreferences,
    layout,
    period,
    selectedBcg,
    selectedBrand,
    selectedCategory,
    selectedCity,
    selectedType,
    widgetVisibility,
  ]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(dashboardLocalPreferencesStorageKey, JSON.stringify(dashboardPreferences));
    } catch (error) {
      console.warn("Could not save dashboard filters and date ranges in this browser.", error);
    }
  }, [dashboardPreferences]);

  React.useEffect(() => {
    if (!preferencesReady) return;
    if (skipNextPreferenceSaveRef.current) {
      skipNextPreferenceSaveRef.current = false;
      previousPreferencesRef.current = dashboardPreferences;
      return;
    }

    const previous = previousPreferencesRef.current;
    previousPreferencesRef.current = dashboardPreferences;
    let event: { category: string; description: string } | undefined;
    if (previous) {
      const changes: string[] = [];
      const filtersChanged =
        JSON.stringify(previous.selectedBrand) !== JSON.stringify(dashboardPreferences.selectedBrand) ||
        JSON.stringify(previous.selectedCategory) !== JSON.stringify(dashboardPreferences.selectedCategory) ||
        JSON.stringify(previous.selectedCity) !== JSON.stringify(dashboardPreferences.selectedCity) ||
        JSON.stringify(previous.selectedBcg) !== JSON.stringify(dashboardPreferences.selectedBcg) ||
        previous.selectedType !== dashboardPreferences.selectedType;
      if (filtersChanged) {
        const describeSelection = (value: string[] | null) =>
          value === null ? "All" : value.length > 0 ? value.join(", ") : "None";
        changes.push(
          `Filters: Brand ${describeSelection(dashboardPreferences.selectedBrand)}; Category ${describeSelection(dashboardPreferences.selectedCategory)}; City ${describeSelection(dashboardPreferences.selectedCity)}; BCG ${describeSelection(dashboardPreferences.selectedBcg)}; Ad type ${dashboardPreferences.selectedType}`,
        );
      }
      if (JSON.stringify(previous.period) !== JSON.stringify(dashboardPreferences.period)) {
        changes.push(`Dashboard date range: ${formatComparisonRange(dashboardPreferences.period)}`);
      }
      if (JSON.stringify(previous.comparisonPeriodB) !== JSON.stringify(dashboardPreferences.comparisonPeriodB)) {
        changes.push(`Comparison period B: ${formatComparisonRange(dashboardPreferences.comparisonPeriodB)}`);
      }
      if (previous.activeTab !== dashboardPreferences.activeTab) {
        changes.push(`Dashboard section: ${dashboardPreferences.activeTab}`);
      }
      if (dashboardWidgetIds.some((id) => previous.layout[id].order !== dashboardPreferences.layout[id].order)) {
        changes.push("Widget positions updated");
      }
      if (previous.colorMode !== dashboardPreferences.colorMode) {
        changes.push(`Appearance: ${dashboardPreferences.colorMode} mode`);
      }
      for (const id of dashboardWidgetIds) {
        if (previous.widgetVisibility[id] !== dashboardPreferences.widgetVisibility[id]) {
          changes.push(`${widgetTitles[id]} ${dashboardPreferences.widgetVisibility[id]}`);
        }
        if (
          previous.layout[id].columns !== dashboardPreferences.layout[id].columns ||
          previous.layout[id].height !== dashboardPreferences.layout[id].height
        ) {
          const nextLayout = dashboardPreferences.layout[id];
          changes.push(`${widgetTitles[id]} size: ${nextLayout.columns} columns × ${nextLayout.height}px`);
        }
      }
      for (const [key, label] of [
        ["spendDelivery", "Spend & delivery"],
        ["revenueOrders", "Revenue & orders"],
      ] as const) {
        const before = previous.comparison[key];
        const after = dashboardPreferences.comparison[key];
        if (
          before.selectedMetric !== after.selectedMetric ||
          JSON.stringify(before.visibleMetrics) !== JSON.stringify(after.visibleMetrics) ||
          before.sortKey !== after.sortKey ||
          before.sortDirection !== after.sortDirection
        ) {
          changes.push(
            `${label}: focused ${after.selectedMetric.toUpperCase()}, showing ${after.visibleMetrics.map((metric) => metric.toUpperCase()).join(", ") || "no metrics"}, sorted by ${after.sortKey} (${after.sortDirection})`,
          );
        }
      }
      if (JSON.stringify(previous.engageDaily) !== JSON.stringify(dashboardPreferences.engageDaily)) {
        const daily = dashboardPreferences.engageDaily;
        const dateView = daily.selectedMonth === "__dashboard_range__"
          ? `dashboard range ${formatComparisonRange(dashboardPreferences.period)}`
          : daily.selectedMonth || daily.selectedYear || "available dates";
        changes.push(
          `Scrum: ${dateView}; ${daily.hideEmptyDays ? "hide" : "show"} empty days; ${daily.selectedDate ? `selected ${formatDay(daily.selectedDate)}` : "latest date"}; sorted by ${daily.sortKey} (${daily.sortDirection})`,
        );
      }
      if (changes.length > 0) {
        event = { category: "Dashboard", description: changes.join(" · ").slice(0, 500) };
      }
    }

    preferenceSaveQueueRef.current = preferenceSaveQueueRef.current
      .then(async () => {
        const response = await fetch("/api/dashboard/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferences: dashboardPreferences, event }),
        });
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.includes("application/json")) {
          setPreferencesError(null);
          return;
        }
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message = isRecordValue(payload) && typeof payload.error === "string"
            ? payload.error
            : `Could not save dashboard preferences (${response.status}).`;
          throw new Error(message);
        }
        if (!isRecordValue(payload) || typeof payload.updatedAt !== "string" || !Array.isArray(payload.events)) {
          throw new Error("The dashboard preferences service returned an invalid save confirmation.");
        }
        const events = payload.events.filter((entry): entry is DashboardActivityEvent =>
          isRecordValue(entry) &&
          typeof entry.timestamp === "string" &&
          typeof entry.category === "string" &&
          typeof entry.description === "string",
        );
        if (events.length !== payload.events.length) {
          throw new Error("The dashboard preferences service returned invalid activity entries.");
        }
        setActivityEvents(events);
        setPreferencesSavedAt(payload.updatedAt);
        setPreferencesError(null);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Could not save dashboard preferences.";
        console.error("Could not save dashboard preferences to the local file.", error);
        setPreferencesError(message);
      });
  }, [dashboardPreferences, preferencesReady]);

  const changeWidgetLayout = React.useCallback((id: DashboardWidgetId, next: WidgetLayout) => {
    setLayout((current) => ({ ...current, [id]: { ...current[id], ...next } }));
  }, []);
  const reorderWidget = React.useCallback((sourceId: DashboardWidgetId, targetId: DashboardWidgetId, before: boolean) => {
    setLayout((current) => {
      const ordered = [...dashboardWidgetIds].sort((left, right) => current[left].order - current[right].order);
      const sourceIndex = ordered.indexOf(sourceId);
      const targetIndex = ordered.indexOf(targetId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceId === targetId) return current;
      ordered.splice(sourceIndex, 1);
      const adjustedTargetIndex = ordered.indexOf(targetId);
      ordered.splice(adjustedTargetIndex + (before ? 0 : 1), 0, sourceId);
      const next = { ...current };
      ordered.forEach((widgetId, order) => { next[widgetId] = { ...current[widgetId], order }; });
      return next;
    });
    setWidgetMoveAnnouncement(`${widgetTitles[sourceId]} moved ${before ? "before" : "after"} ${widgetTitles[targetId]}.`);
  }, []);
  const moveWidgetBy = React.useCallback((id: DashboardWidgetId, offset: number) => {
    setWidgetMoveAnnouncement(`${widgetTitles[id]} moved ${offset < 0 ? "earlier" : "later"}.`);
    setLayout((current) => {
      const ordered = [...dashboardWidgetIds].sort((left, right) => current[left].order - current[right].order);
      const from = ordered.indexOf(id);
      const to = Math.min(ordered.length - 1, Math.max(0, from + offset));
      if (from < 0 || from === to) return current;
      ordered.splice(from, 1);
      ordered.splice(to, 0, id);
      const next = { ...current };
      ordered.forEach((widgetId, order) => { next[widgetId] = { ...current[widgetId], order }; });
      return next;
    });
  }, []);
  const setWidgetVisibility = React.useCallback((id: DashboardWidgetId, status: DashboardWidgetStatus) => {
    setWidgetVisibilityState((current) => ({ ...current, [id]: status }));
  }, []);
  const updateComparisonPreferences = React.useCallback((
    panel: keyof ComparisonPreferencesByPanel,
    preferences: PeriodComparisonPreferences,
  ) => {
    setComparisonPreferences((current) => ({ ...current, [panel]: preferences }));
  }, []);
  const updateEngageDailyPreferences = React.useCallback((preferences: EngageDailyPreferences) => {
    setEngageDailyPreferences(preferences);
  }, []);
  const widgetVisibilityContext = React.useMemo(
    () => ({
      visibility: widgetVisibility,
      setVisibility: setWidgetVisibility,
      moveWidget: reorderWidget,
      moveWidgetBy,
      announceMove: setWidgetMoveAnnouncement,
    }),
    [moveWidgetBy, reorderWidget, setWidgetVisibility, widgetVisibility],
  );

  const resetLayout = () => {
    setLayout(initialLayout);
    try {
      window.localStorage.removeItem(layoutStorageKey);
    } catch (error) {
      console.warn("Could not clear the saved dashboard layout.", error);
    }
  };

  const updateDateRange = (range: ComparisonRange) => {
    setPeriod(range.from <= range.to ? range : { from: range.to, to: range.from });
  };

  const openWidgetDetails = React.useCallback((id: DashboardWidgetId) => {
    const url = new URL(window.location.href);
    url.searchParams.set("detail", id);
    window.history.pushState({ detailWidget: id }, "", url);
    setDetailWidget(id);
  }, []);

  const returnToDashboard = React.useCallback(() => {
    const url = new URL("/", window.location.origin);
    url.searchParams.delete("detail");
    window.history.pushState({}, "", url);
    setDetailWidget(null);
    setShowTerminal(false);
  }, []);

  const openTerminalPage = React.useCallback(() => {
    const url = new URL("/terminal", window.location.origin);
    window.history.pushState({ page: "terminal" }, "", url);
    setDetailWidget(null);
    setShowTerminal(true);
  }, []);

  const startZeptoLogin = React.useCallback(async () => {
    setLoginStarting(true);
    setLoginError(null);
    setLoginNotice(null);
    try {
      const response = await fetch("/api/terminal/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login" }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "Could not start Zepto login.";
        throw new Error(message);
      }
      const startedRun = payload && typeof payload === "object" && "run" in payload ? payload.run : null;
      const startedAt = startedRun && typeof startedRun === "object" && "startedAt" in startedRun && typeof startedRun.startedAt === "string"
        ? startedRun.startedAt
        : null;
      if (!startedAt) throw new Error("The login task did not start correctly.");

      for (let attempt = 0; attempt < 240; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        const stateResponse = await fetch("/api/terminal/state", { cache: "no-store" });
        if (!stateResponse.ok) throw new Error("Could not check the Zepto login status.");
        const statePayload: unknown = await stateResponse.json();
        const currentRun = statePayload && typeof statePayload === "object" && "run" in statePayload ? statePayload.run : null;
        if (!currentRun || typeof currentRun !== "object" || !("startedAt" in currentRun) || currentRun.startedAt !== startedAt) continue;
        const currentStatus = "status" in currentRun && typeof currentRun.status === "string" ? currentRun.status : null;
        if (currentStatus === "completed") {
          setLoginNotice({ status: "success", message: "Zepto login successful. Campaign links will use this authenticated session." });
          return;
        }
        if (currentStatus === "failed" || currentStatus === "cancelled") {
          throw new Error(currentStatus === "cancelled" ? "Zepto login was stopped." : "Zepto login failed. Check the local login settings and try again.");
        }
      }
      throw new Error("Zepto login timed out while waiting for the Outlook OTP.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not start Zepto login.";
      setLoginError(message);
      setLoginNotice({ status: "error", message });
    } finally {
      setLoginStarting(false);
    }
  }, []);

  const toggleColorMode = React.useCallback(() => {
    setColorMode((mode) => mode === "dark" ? "light" : "dark");
  }, []);

  const filterOptions = React.useMemo(() => {
    const fieldByDimension = {
      brand: "brand",
      category: "category",
      city: "city",
      bcg: "bcg",
    } as const;
    const optionsFor = (ignore: "brand" | "category" | "city" | "bcg") => {
      const matches = metrics.filter((row) =>
        row.date >= period.from &&
        row.date <= period.to &&
        (selectedType === "All" || row.adType === selectedType) &&
        (ignore === "brand" || selectedBrand === null || selectedBrand.includes(row.brand)) &&
        (ignore === "category" || selectedCategory === null || selectedCategory.includes(row.category)) &&
        (ignore === "city" || selectedCity === null || selectedCity.includes(row.city)) &&
        (ignore === "bcg" || selectedBcg === null || selectedBcg.includes(row.bcg)),
      );
      const field = fieldByDimension[ignore];
      return [...new Set(matches.map((row) => row[field]))].sort((a, b) => a.localeCompare(b));
    };
    return {
      brands: optionsFor("brand"),
      categories: optionsFor("category"),
      cities: optionsFor("city"),
      bcgs: optionsFor("bcg"),
    };
  }, [metrics, period, selectedBrand, selectedCategory, selectedCity, selectedBcg, selectedType]);

  React.useEffect(() => {
    const retainAvailable = (
      selected: string[] | null,
      available: string[],
      update: React.Dispatch<React.SetStateAction<string[] | null>>,
    ) => {
      if (selected === null || selected.length === 0 || available.length === 0) return;
      const retained = selected.filter((item) => available.includes(item));
      if (retained.length !== selected.length) update(retained.length > 0 ? retained : null);
    };
    retainAvailable(selectedBrand, filterOptions.brands, setSelectedBrand);
    retainAvailable(selectedCategory, filterOptions.categories, setSelectedCategory);
    retainAvailable(selectedCity, filterOptions.cities, setSelectedCity);
    retainAvailable(selectedBcg, filterOptions.bcgs, setSelectedBcg);
  }, [filterOptions, selectedBrand, selectedCategory, selectedCity, selectedBcg]);

  React.useEffect(() => {
    if (selectedCategory === null || selectedCategory.length === 0 || filterOptions.categories.length > 0) return;
    setSelectedCategory(null);
  }, [filterOptions.categories, selectedCategory]);

  const dateBounds = React.useMemo(() => {
    const dates = metrics.map((row) => row.date).sort();
    return { min: dates[0] ?? initialRange.from, max: dates[dates.length - 1] ?? initialRange.to };
  }, [metrics]);

  const applyMtyReferenceScope = React.useCallback(() => {
    if (!dateBounds.max) return;
    const month = dateBounds.max.slice(0, 7);
    const referencePeriod = { from: `${month}-01`, to: dateBounds.max };
    setSelectedBrand(MTY_REFERENCE_BRANDS);
    setSelectedCategory(null);
    setSelectedCity(null);
    setSelectedBcg(null);
    setSelectedType("All");
    setPeriod(referencePeriod);
    setComparisonPeriodB(previousDateRange(referencePeriod));
    setEngageDailyPreferences((current) => ({
      ...current,
      selectedDate: null,
      selectedYear: dateBounds.max.slice(0, 4),
      selectedMonth: month,
    }));
  }, [dateBounds.max]);

  React.useEffect(() => {
    if (!period.from || !period.to || comparisonPeriodB.from || !dateBounds.min) return;
    const periodStart = dateFromInput(period.from);
    const periodEnd = dateFromInput(period.to);
    const duration = Math.round((periodEnd.getTime() - periodStart.getTime()) / 86_400_000) + 1;
    const compareEnd = new Date(periodStart);
    compareEnd.setDate(compareEnd.getDate() - 1);
    const compareStart = new Date(compareEnd);
    compareStart.setDate(compareStart.getDate() - duration + 1);
    const earliestAvailable = dateFromInput(dateBounds.min);
    const boundedStart = compareStart < earliestAvailable ? earliestAvailable : compareStart;
    const boundedEnd = compareEnd < earliestAvailable ? earliestAvailable : compareEnd;
    setComparisonPeriodB({
      from: dateToInput(boundedStart),
      to: dateToInput(boundedEnd),
    });
  }, [comparisonPeriodB.from, dateBounds.min, period.from, period.to]);

  const formatMetrics = React.useMemo(() => metrics.filter((row) =>
    (selectedBrand === null || selectedBrand.includes(row.brand)) &&
    (selectedCategory === null || selectedCategory.includes(row.category)) &&
    (selectedCity === null || selectedCity.includes(row.city)) &&
    (selectedBcg === null || selectedBcg.includes(row.bcg)) &&
    row.date >= period.from &&
    row.date <= period.to,
  ), [metrics, period, selectedBrand, selectedCategory, selectedCity, selectedBcg]);

  const filteredMetrics = React.useMemo(
    () => selectedType === "All"
      ? formatMetrics
      : formatMetrics.filter((row) => row.adType === selectedType),
    [formatMetrics, selectedType],
  );

  const comparisonRows = React.useMemo(() => {
    return metrics.filter((row) =>
      (selectedBrand === null || selectedBrand.includes(row.brand)) &&
      (selectedCategory === null || selectedCategory.includes(row.category)) &&
      (selectedCity === null || selectedCity.includes(row.city)) &&
      (selectedBcg === null || selectedBcg.includes(row.bcg)) &&
      (selectedType === "All" || row.adType === selectedType),
    );
  }, [metrics, selectedBrand, selectedCategory, selectedCity, selectedBcg, selectedType]);

  const filteredCampaignRows = React.useMemo(() => campaignRows.filter((row) =>
    row.date >= period.from &&
    row.date <= period.to &&
    (selectedBrand === null || selectedBrand.includes(row.brand)) &&
    (selectedCategory === null || selectedCategory.includes(row.category)) &&
    (selectedCity === null || selectedCity.includes(row.city)) &&
    (selectedBcg === null || selectedBcg.includes(row.bcg)) &&
    (selectedType === "All" || row.adType === selectedType),
  ), [campaignRows, period, selectedBrand, selectedCategory, selectedCity, selectedBcg, selectedType]);

  const latestCampaignDate = React.useMemo(
    () => filteredCampaignRows.reduce<string | null>((latest, row) => latest === null || row.date > latest ? row.date : latest, null),
    [filteredCampaignRows],
  );

  React.useEffect(() => {
    if (!campaignDataLoaded) return;
    const validCampaignIds = new Set(campaignRows.map((row) => row.id));
    setCampaignConfirmations((current) => {
      const retained = Object.fromEntries(
        Object.entries(current).filter(([id]) => validCampaignIds.has(id)),
      );
      return Object.keys(retained).length === Object.keys(current).length ? current : retained;
    });
  }, [campaignDataLoaded, campaignRows]);

  const toggleCampaignConfirmation = React.useCallback((campaign: CampaignRawRecord, confirmed: boolean) => {
    setCampaignConfirmations((current) => {
      const next = { ...current };
      if (confirmed) next[campaign.id] = new Date().toISOString();
      else delete next[campaign.id];
      return next;
    });
  }, []);

  const totals = React.useMemo(() => sumMetrics(filteredMetrics), [filteredMetrics]);
  const formatTotals = React.useMemo(
    () => types.map((adType) => ({ adType, totals: sumMetrics(formatMetrics.filter((row) => row.adType === adType)) })),
    [formatMetrics],
  );
  const formatSpend = React.useMemo(
    () => formatTotals.reduce((total, { totals: value }) => total + value.spend, 0),
    [formatTotals],
  );
  const dailyTotals = React.useMemo(() => {
    const buckets = new Map<string, Totals>();
    for (const row of filteredMetrics) {
      const previous = buckets.get(row.date) ?? {
        campaigns: 0, spend: 0, revenue: 0, orders: 0, clicks: 0, impressions: 0,
        sameSkuOrders: 0, otherSkuOrders: 0,
      };
      buckets.set(row.date, {
        campaigns: previous.campaigns + row.campaigns,
        spend: previous.spend + row.spend,
        revenue: previous.revenue + row.revenue,
        orders: previous.orders + row.orders,
        sameSkuOrders: previous.sameSkuOrders + row.sameSkuOrders,
        otherSkuOrders: previous.otherSkuOrders + row.otherSkuOrders,
        clicks: previous.clicks + row.clicks,
        impressions: previous.impressions + row.impressions,
      });
    }
    const points: ChartPoint[] = [];
    const cursor = new Date(`${period.from}T00:00:00`);
    const end = new Date(`${period.to}T00:00:00`);
    while (cursor <= end && points.length <= 366) {
      const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      points.push({
        date,
        totals: buckets.get(date) ?? {
          campaigns: 0, spend: 0, revenue: 0, orders: 0, sameSkuOrders: 0, otherSkuOrders: 0, clicks: 0, impressions: 0,
        },
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return points;
  }, [filteredMetrics, period.from, period.to]);
  const engageAvailableMonths = React.useMemo(
    () => [...new Set(comparisonRows.map(({ date }) => date.slice(0, 7)))].sort(),
    [comparisonRows],
  );
  const engageDailyTotals = React.useMemo(() => {
    const buckets = new Map<string, Totals>();
    for (const row of comparisonRows) {
      const previous = buckets.get(row.date) ?? {
        campaigns: 0, spend: 0, revenue: 0, orders: 0, clicks: 0, impressions: 0,
        sameSkuOrders: 0, otherSkuOrders: 0,
      };
      buckets.set(row.date, {
        campaigns: previous.campaigns + row.campaigns,
        spend: previous.spend + row.spend,
        revenue: previous.revenue + row.revenue,
        orders: previous.orders + row.orders,
        sameSkuOrders: previous.sameSkuOrders + row.sameSkuOrders,
        otherSkuOrders: previous.otherSkuOrders + row.otherSkuOrders,
        clicks: previous.clicks + row.clicks,
        impressions: previous.impressions + row.impressions,
      });
    }
    const dates = [...buckets.keys()].sort();
    if (dates.length === 0) return [];

    const points: ChartPoint[] = [];
    const cursor = new Date(`${dates[0]}T00:00:00`);
    const end = new Date(`${dates[dates.length - 1]}T00:00:00`);
    while (cursor <= end) {
      const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      points.push({
        date,
        totals: buckets.get(date) ?? {
          campaigns: 0, spend: 0, revenue: 0, orders: 0, sameSkuOrders: 0,
          otherSkuOrders: 0, clicks: 0, impressions: 0,
        },
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return points;
  }, [comparisonRows]);
  const maxRevenue = Math.max(1, ...dailyTotals.map((point) => point.totals.revenue));
  const maxSpend = Math.max(1, ...dailyTotals.map((point) => point.totals.spend));
  const roas = totals.spend > 0 ? totals.revenue / totals.spend : null;
  const acos = totals.revenue > 0 ? totals.spend / totals.revenue : null;
  const roasLabel = roas === null ? "—" : `${roas.toFixed(2)}×`;
  const acosLabel = acos === null ? "—" : `${(acos * 100).toFixed(2)}%`;
  const knownBrandCount = filterOptions.brands.filter((brand) => brand !== "Unmapped").length;
  const engageWidgetTitle = [
    "Scrum",
    selectedBrand !== null && `Brand: ${summarizeSelections(selectedBrand, "All brands")}`,
    selectedCategory !== null && `Category: ${summarizeSelections(selectedCategory, "All categories")}`,
    selectedCity !== null && `City: ${summarizeSelections(selectedCity, "All cities")}`,
    selectedBcg !== null && `BCG: ${summarizeSelections(selectedBcg, "All BCG")}`,
    selectedType !== "All" && `Ad format: ${typeNames[selectedType]}`,
  ].filter(Boolean).join(" · ");
  const comparisonFilterContext = [
    selectedBrand !== null && `Brand ${summarizeSelections(selectedBrand, "All brands")}`,
    selectedCategory !== null && `Category ${summarizeSelections(selectedCategory, "All categories")}`,
    selectedCity !== null && `City ${summarizeSelections(selectedCity, "All cities")}`,
    selectedBcg !== null && `BCG ${summarizeSelections(selectedBcg, "All BCG")}`,
    selectedType !== "All" && `Ad format ${typeNames[selectedType]}`,
  ].filter(Boolean).join(" · ") || "All campaign filters";
  const formatFilterContext = [
    selectedBrand !== null && `Brand ${summarizeSelections(selectedBrand, "All brands")}`,
    selectedCategory !== null && `Category ${summarizeSelections(selectedCategory, "All categories")}`,
    selectedCity !== null && `City ${summarizeSelections(selectedCity, "All cities")}`,
    selectedBcg !== null && `BCG ${summarizeSelections(selectedBcg, "All BCG")}`,
  ].filter(Boolean).join(" · ") || "All brands, categories, cities, and BCG";

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <IconLayoutDashboard size={17} /> },
    { id: "brands", label: "Brands", icon: <IconShoppingBag size={17} /> },
    { id: "formats", label: "Ad formats", icon: <IconTargetArrow size={17} /> },
    { id: "product-report", label: "Product Report", icon: reportIcons.product },
    { id: "keyword-report", label: "Keyword Report", icon: reportIcons.keyword },
    { id: "month-on-month", label: "Month on Month", icon: <IconChartLine size={17} /> },
  ];
  const dashboardDestinations: Array<{
    label: string;
    description: string;
    elementId?: string;
    tab?: DashboardTab;
    detail?: DashboardWidgetId;
  }> = [
    { label: "Overview", description: "Dashboard overview", elementId: "overview", tab: "overview" },
    { label: "Brand workspace", description: "Browse brand campaigns", elementId: "brands", tab: "overview" },
    { label: "Category workspace", description: "Focus campaign data by category", elementId: "categories", tab: "overview" },
    { label: "Performance snapshot", description: "Choose an ad format", elementId: "pulse", tab: "overview" },
    { label: "Power insights", description: "Revenue, delivery, category, and seasonal analytics", elementId: "analytics-insights", tab: "overview" },
    { label: "Campaign trend", description: "View daily, monthly, or Period A vs Period B metrics", elementId: "hover-trace", tab: "overview" },
    { label: "Compare periods", description: "Compare Period A with Period B", elementId: "homepage-period-comparison", tab: "overview" },
    { label: "Revenue performance", description: "Revenue and order metrics", elementId: "revenue", tab: "overview" },
    { label: "Spend performance", description: "Spend and delivery metrics", elementId: "spend", tab: "overview" },
    { label: "Brand performance", description: "Brand performance breakdown", elementId: "brand-performance", tab: "brands" },
    { label: "Ad formats", description: "Ad format performance", elementId: "formats", tab: "formats" },
    { label: "Scrum", description: "Daily Excel-style table", elementId: "engage-daily", tab: "overview" },
    { label: "Campaign Report", description: "Open the campaign report with period comparison and raw campaign data", detail: "spend" },
    { label: "Spend raw data", description: "Open the raw campaign data page", detail: "spend" },
    { label: "Revenue raw data", description: "Open revenue campaign data", detail: "revenue" },
    { label: "Product Report", description: "Open the product-level report", tab: "product-report" },
    { label: "Keyword Report", description: "Open the keyword-level report", tab: "keyword-report" },
    { label: "Month on Month", description: "Explore monthly product and keyword performance", tab: "month-on-month" },
  ];
  const matchingDestinations = dashboardDestinations
    .filter(({ label, description }) =>
      `${label} ${description}`.toLocaleLowerCase().includes(navigationQuery.trim().toLocaleLowerCase()),
    )
    .slice(0, 6);
  const navigateToDestination = (destination: typeof dashboardDestinations[number]) => {
    setNavigationQuery("");
    if (destination.detail) {
      openWidgetDetails(destination.detail);
      return;
    }
    if (destination.tab) {
      setActiveTab(destination.tab);
      if (destination.tab === "product-report" || destination.tab === "keyword-report") {
        setReportView(destination.tab === "product-report" ? "product" : "keyword");
        return;
      }
      if (destination.tab === "month-on-month") {
        setReportView(null);
        return;
      }
    }
    if (destination.elementId) {
      document.getElementById(destination.elementId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (showTerminal) {
    return (
      <>
        <TaskClockWidget />
        <TerminalPage
          colorMode={colorMode}
          onToggleColorMode={toggleColorMode}
          onBack={returnToDashboard}
        />
      </>
    );
  }

  if (activeTab === "month-on-month") {
    return (
      <>
        <TaskClockWidget />
        <MonthOnMonthReport onBack={() => setActiveTab("overview")} />
      </>
    );
  }

  if (reportView) {
    return (
      <>
        <TaskClockWidget />
        <ProductKeywordReport
          kind={reportView}
          period={period}
          comparisonPeriod={comparisonPeriodB}
          selectedBrand={selectedBrand}
          selectedCategory={selectedCategory}
          selectedCity={selectedCity}
          selectedBcg={selectedBcg}
          selectedType={selectedType}
          onBack={() => {
            setReportView(null);
            setActiveTab("overview");
          }}
          controls={
            <>
              <div className="dashboard-report-filter-rail">
                <CampaignFilters
                  selectedBrand={selectedBrand}
                  selectedCategory={selectedCategory}
                  selectedCity={selectedCity}
                  selectedBcg={selectedBcg}
                  selectedType={selectedType}
                  options={filterOptions}
                  onBrandChange={setSelectedBrand}
                  onCategoryChange={setSelectedCategory}
                  onCityChange={setSelectedCity}
                  onBcgChange={setSelectedBcg}
                  onTypeChange={setSelectedType}
                />
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <ComparisonRangePicker
                  label="Period A · Base"
                  range={period}
                  dateBounds={{ from: dateBounds.min, to: dateBounds.max }}
                  open={reportPeriodAOpen}
                  onOpenChange={setReportPeriodAOpen}
                  onChange={updateDateRange}
                />
                <ComparisonRangePicker
                  label="Period B · Compare"
                  range={comparisonPeriodB}
                  dateBounds={{ from: dateBounds.min, to: dateBounds.max }}
                  open={reportPeriodBOpen}
                  onOpenChange={setReportPeriodBOpen}
                  onChange={(range) => setComparisonPeriodB(range)}
                />
              </div>
            </>
          }
        />
      </>
    );
  }

  if (detailWidget) {
    return (
      <>
        <TaskClockWidget />
        <div className="dashboard-shell min-h-screen px-4 py-6 text-[var(--text-primary)] sm:px-7 sm:py-8 lg:px-10">
          <div className="dashboard-detail-shell mx-auto max-w-[1440px]">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--text-primary)]">
              <img className="app-logo app-logo-sm" src="/logo.svg" alt="" aria-hidden="true" />
              <span>Zepto · Campaign intelligence</span>
            </div>
            <ColorModeButton mode={colorMode} onToggle={toggleColorMode} />
          </header>
          <WidgetDetailPage
            id={detailWidget}
            rows={filteredMetrics}
            comparisonRows={comparisonRows}
            campaignRows={filteredCampaignRows}
            allCampaignRows={campaignRows}
            totals={totals}
            period={period}
            initialComparisonPeriodB={comparisonPeriodB}
            openDateRangePicker={openDateRangePicker}
            onDateRangePickerOpenChange={setOpenDateRangePicker}
            onDateRangeChange={updateDateRange}
            dateBounds={{ from: dateBounds.min, to: dateBounds.max }}
            latestCampaignDate={latestCampaignDate}
            campaignDataError={campaignDataError ?? (campaignDataLoaded ? null : "Loading campaign-level data…")}
            campaignConfirmations={campaignConfirmations}
            selectedBrand={selectedBrand}
            selectedCategory={selectedCategory}
            selectedCity={selectedCity}
            selectedBcg={selectedBcg}
            selectedType={selectedType}
            filterOptions={filterOptions}
            onBrandChange={setSelectedBrand}
            onCategoryChange={setSelectedCategory}
            onCityChange={setSelectedCity}
            onBcgChange={setSelectedBcg}
            onAdTypeChange={setSelectedType}
            onToggleCampaignConfirmation={toggleCampaignConfirmation}
            onStartZeptoLogin={() => void startZeptoLogin()}
            loginStarting={loginStarting}
            loginError={loginError}
            loginNotice={loginNotice}
            onDismissLoginNotice={() => setLoginNotice(null)}
            onBack={returnToDashboard}
          />
        </div>
      </div>
      </>
    );
  }

  return (
    <>
    <TaskClockWidget />
    <div className="dashboard-shell min-h-screen px-4 py-6 text-[var(--text-primary)] sm:px-7 sm:py-8 lg:px-10">
      <DashboardWidgetVisibilityContext.Provider value={widgetVisibilityContext}>
      <div className="mx-auto max-w-[1440px]">
        <header className="dashboard-hero mb-7">
          <div className="dashboard-hero-copy">
            <div className="hero-brandline">
              <img className="app-logo app-logo-md" src="/logo.svg" alt="" aria-hidden="true" />
              <span>Zepto · Campaign intelligence</span>
            </div>
            <span className="hero-eyebrow">Campaign pacing · Zepto</span>
            <h1 className="dashboard-title max-w-3xl text-[clamp(2.5rem,4.6vw,4.4rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
              Scale campaigns<br />with clarity.
            </h1>
            <p className="hero-description">
              Compare daily set DRR with spend, then follow revenue and orders across your Zepto campaigns.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openTerminalPage}
                className="hero-task-button inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <IconTerminal2 size={15} />
                Campaign terminal
              </button>
            </div>
          </div>

          <div className="dashboard-hero-controls">
            <ColorModeButton mode={colorMode} onToggle={toggleColorMode} />
            <div className="comparison-range-controls">
              <ComparisonRangePicker
                label="Date range"
                range={period}
                dateBounds={{ from: dateBounds.min, to: dateBounds.max }}
                open={openDateRangePicker}
                onOpenChange={setOpenDateRangePicker}
                onChange={updateDateRange}
              />
            </div>
            <button
              type="button"
              onClick={() => setActivityLogOpen(true)}
              title="View saved dashboard activity"
              className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
            >
              <IconHistory size={15} />
              Activity log
            </button>
            <button
              type="button"
              onClick={resetLayout}
              title="Restore the default widget sizes"
              className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--surface-selected)] hover:text-[var(--text-primary)]"
            >
              <IconRefresh size={15} />
              Reset layout
            </button>
          </div>
        </header>

        {preferencesError && (
          <p role="alert" className="motion-slide-down mb-4 rounded-xl border border-[var(--accent-error)]/50 bg-[var(--surface)] px-4 py-3 text-xs text-[var(--accent-error)]">
            Dashboard settings could not be loaded or saved on this device: {preferencesError}
          </p>
        )}

        <main className="dashboard-main">
          <section className="panel campaign-filters-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Campaign filters</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Filter by brand, category, campaign type, city, and BCG.</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Reference scope: Engage, Fiama, Nimyle, and Savlon; excludes Dermafique and unmapped rows.
                </p>
              </div>
              <button
                type="button"
                onClick={applyMtyReferenceScope}
                disabled={!campaignDataLoaded || !dateBounds.max}
                className="rounded-xl border border-[var(--accent-primary)] bg-[var(--surface-selected)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Match MTY reference
              </button>
            </div>
            <CampaignFilters
              className="mt-4"
              selectedBrand={selectedBrand}
              selectedCategory={selectedCategory}
              selectedCity={selectedCity}
              selectedBcg={selectedBcg}
              selectedType={selectedType}
              options={filterOptions}
              onBrandChange={setSelectedBrand}
              onCategoryChange={setSelectedCategory}
              onCityChange={setSelectedCity}
              onBcgChange={setSelectedBcg}
              onTypeChange={setSelectedType}
            />
          </section>

          <section>
            <nav aria-label="Dashboard navigation" className="panel relative z-30 flex flex-wrap items-center justify-between gap-3 !py-3">
              <div className="flex flex-wrap items-center gap-1">
                {navItems.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      if (item.id === "product-report" || item.id === "keyword-report") {
                        setReportView(item.id === "product-report" ? "product" : "keyword");
                        return;
                      }
                      if (item.id === "month-on-month") {
                        setReportView(null);
                        return;
                      }
                      const targetId = item.id === "brands"
                        ? "brand-performance"
                        : item.id === "formats"
                          ? "formats"
                          : "overview";
                      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]",
                      activeTab === item.id && "bg-[var(--surface-selected)] text-[var(--text-primary)]",
                    )}
                  >
                    {item.icon}{item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => openWidgetDetails("spend")}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
                >
                  <IconChartLine size={17} />
                  Campaign Report
                </button>
              </div>
              <div className="relative min-w-[min(100%,18rem)] flex-1 sm:max-w-[24rem]">
                <label htmlFor="dashboard-destination-search" className="sr-only">Find a dashboard feature</label>
                <input
                  id="dashboard-destination-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Go to a feature: compare periods, raw data…"
                  value={navigationQuery}
                  onChange={(event) => setNavigationQuery(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && matchingDestinations[0]) {
                      event.preventDefault();
                      navigateToDestination(matchingDestinations[0]);
                    }
                    if (event.key === "Escape") setNavigationQuery("");
                  }}
                  className="h-10 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)]"
                />
                {navigationQuery.trim() && (
                  <div
                    className="absolute inset-x-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-1.5 shadow-xl"
                    role="group"
                    aria-label="Matching dashboard destinations"
                  >
                    {matchingDestinations.length > 0 ? matchingDestinations.map((destination) => (
                      <button
                        key={destination.label}
                        type="button"
                        onClick={() => navigateToDestination(destination)}
                        className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-[var(--surface-selected)]"
                      >
                        <span className="text-xs font-semibold text-[var(--text-primary)]">{destination.label}</span>
                        <span className="mt-0.5 text-[10px] text-[var(--text-secondary)]">{destination.description}</span>
                      </button>
                    )) : (
                      <p className="px-3 py-3 text-xs text-[var(--text-secondary)]">No matching dashboard features.</p>
                    )}
                  </div>
                )}
              </div>
              <p className="w-full text-[10px] text-[var(--text-secondary)] sm:w-auto">Search to jump to dashboard sections or open raw data.</p>
            </nav>
          </section>

          <section id="homepage-period-comparison" aria-labelledby="homepage-period-comparison-title" className="scroll-mt-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Compare periods</p>
                <h2 id="homepage-period-comparison-title" className="mt-1 text-xl font-bold tracking-tight">
                  Campaign comparison
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Period A follows the homepage date range; select Period B to compare another window.
                </p>
              </div>
              <ComparisonRangePicker
                label="Period B · Compare"
                range={comparisonPeriodB}
                dateBounds={{ from: dateBounds.min, to: dateBounds.max }}
                open={openComparisonDateRangePicker}
                onOpenChange={setOpenComparisonDateRangePicker}
                onChange={(range) => setComparisonPeriodB(
                  range.from <= range.to ? range : { from: range.to, to: range.from },
                )}
              />
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <PeriodComparisonMatrix
                title="Spend & delivery"
                description={`Period A · ${formatComparisonRange(period)}  vs  Period B · ${formatComparisonRange(comparisonPeriodB)} · Filters: ${comparisonFilterContext}`}
                rows={comparisonRows}
                metrics={spendDeliveryComparisonMetrics}
                periodA={period}
                periodB={comparisonPeriodB}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                formatCurrency={(value) => formatCurrency(value)}
                formatNumber={formatNumber}
                preferences={comparisonPreferences.spendDelivery}
                onPreferencesChange={(preferences) => updateComparisonPreferences("spendDelivery", preferences)}
              />
              <PeriodComparisonMatrix
                title="Revenue & orders"
                description={`Period A · ${formatComparisonRange(period)}  vs  Period B · ${formatComparisonRange(comparisonPeriodB)} · Filters: ${comparisonFilterContext}`}
                rows={comparisonRows}
                metrics={revenueOrderComparisonMetrics}
                periodA={period}
                periodB={comparisonPeriodB}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                formatCurrency={(value) => formatCurrency(value)}
                formatNumber={formatNumber}
                preferences={comparisonPreferences.revenueOrders}
                onPreferencesChange={(preferences) => updateComparisonPreferences("revenueOrders", preferences)}
              />
            </div>
          </section>

          <section id="overview" className="widget-grid">
            <p id="widget-move-help" className="sr-only">
              Drag a widget handle onto another widget to reposition it. For keyboard movement, focus a handle, press Enter, use the arrow keys, then press Enter to finish or Escape to cancel.
            </p>
            <p className="sr-only" role="status" aria-live="polite">{widgetMoveAnnouncement}</p>
            <ResizableWidget
              id="hover-trace"
              title="Campaign trend"
              layout={layout["hover-trace"]}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel"
            >
              <HoverTraceBarChart
                periodAData={filteredMetrics}
                allFilteredData={comparisonRows}
                periodA={period}
                periodB={comparisonPeriodB}
                filterContext={[
                  `Brand: ${summarizeSelections(selectedBrand, "All brands")}`,
                  `Category: ${summarizeSelections(selectedCategory, "All categories")}`,
                  `City: ${summarizeSelections(selectedCity, "All cities")}`,
                  `BCG: ${summarizeSelections(selectedBcg, "All BCG")}`,
                  `Ad format: ${selectedType === "All" ? "All formats" : typeNames[selectedType]}`,
                ].join(" · ")}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                formatCurrency={formatCurrency}
                formatNumber={formatNumber}
              />
            </ResizableWidget>
            <ResizableWidget
              id="brands"
              title="Brand selector"
              layout={layout.brands}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel flex min-h-0 flex-col"
            >
              <div>
                <p className="eyebrow">The campaign workspace</p>
                <h2 className="mt-3 max-w-sm text-[22px] font-bold leading-tight tracking-[-0.03em]">
                  ITC brands, all in one place.
                </h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-[var(--text-secondary)]">
                  Follow campaign investment and sales across your Zepto portfolio. Select one or more brands to focus every view.
                </p>
              </div>

              <div className="brand-selector-grid my-auto grid grid-cols-3 gap-2.5 py-8">
                {filterOptions.brands.filter((brand) => brand !== "Unmapped").map((brand) => {
                  const selected = selectedBrand?.includes(brand) ?? false;
                  return (
                    <button
                      type="button"
                      key={brand}
                      aria-pressed={selected}
                      onClick={() => setSelectedBrand((current) => {
                        const next = current === null
                          ? [brand]
                          : selected
                            ? current.filter((value) => value !== brand)
                            : [...current, brand];
                        return next.length === filterOptions.brands.length ? null : next;
                      })}
                      title={`Filter by ${brand}`}
                      className={cn(
                        "brand-selector-button group flex items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-2 text-sm font-semibold text-[var(--text-primary)] transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]",
                        selected && "border-[var(--accent-primary)] bg-[var(--surface-selected)]",
                      )}
                    >
                      <span className="max-w-full truncate">{brand}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border-color)] pt-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {selectedBrand === null
                      ? `${knownBrandCount} ITC ${knownBrandCount === 1 ? "brand" : "brands"}${filterOptions.brands.includes("Unmapped") ? " · unmapped included" : ""}`
                      : selectedBrand.length === 0 ? "No brands selected"
                        : selectedBrand.length === 1 ? selectedBrand[0] : `${selectedBrand.length} brands selected`}
                  </p>
                  <p className="mt-1 max-w-[230px] truncate text-[10px] text-[var(--text-secondary)]">
                    Campaign portfolio · Zepto
                  </p>
                </div>
                <span className="grid size-8 place-items-center rounded-full bg-[var(--surface-selected)] text-[var(--accent-highlight)]">
                  <IconCircleCheck size={17} />
                </span>
              </div>
            </ResizableWidget>

            <ResizableWidget
              id="categories"
              title="Category workspace"
              layout={layout.categories}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel flex min-h-0 flex-col"
            >
              <CategoryWorkspace
                categories={filterOptions.categories}
                selectedCategory={selectedCategory}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                onCategoryChange={setSelectedCategory}
              />
            </ResizableWidget>

            <ResizableWidget
              id="pulse"
              title="Campaign pulse"
              layout={layout.pulse}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel min-h-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">Performance snapshot</p>
                  <h2 className="mt-2 text-lg font-bold tracking-[-0.02em]">Campaign pulse</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Investment by ad format · all formats shown
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                    {formatFilterContext} · {formatComparisonRange(period)}
                  </p>
                </div>
                <span className="grid size-9 place-items-center rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] text-[var(--text-primary)]">
                  <IconSparkles size={17} />
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {formatTotals.map(({ adType, totals: value }) => {
                  const progress = formatSpend ? Math.max(3, (value.spend / formatSpend) * 100) : 0;
                  const ratio = value.spend > 0 ? value.revenue / value.spend : null;
                  const acosRatio = value.revenue > 0 ? value.spend / value.revenue : null;
                  return (
                    <button
                      type="button"
                      key={adType}
                      onClick={() => setSelectedType(selectedType === adType ? "All" : adType)}
                      className={cn(
                        "w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--border-strong)]",
                        selectedType === adType && "border-[var(--accent-primary)] bg-[var(--surface-hover)]",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="size-2 rounded-full" style={{ backgroundColor: typeColors[adType] }} />
                          <span className="text-xs font-semibold text-[var(--text-primary)]">{typeNames[adType]}</span>
                        </div>
                        <span className="text-[10px] text-[var(--text-secondary)]">{formatNumber(value.campaigns)} rows</span>
                      </div>
                      <div className="mt-3 flex items-end justify-between">
                        <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">{formatCurrency(value.spend, true)}</span>
                        <span className="text-[10px] font-medium text-[var(--text-secondary)]">
                          {ratio === null ? "—" : `${ratio.toFixed(2)}×`} ROAS · {acosRatio === null ? "—" : `${(acosRatio * 100).toFixed(2)}%`} ACOS
                        </span>
                      </div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--border-color)]">
                        <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: typeColors[adType] }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-color)] pt-4 text-xs">
                <span className="text-[var(--text-secondary)]">Orders attributed</span>
                <span className="font-semibold text-[var(--text-primary)]">{formatNumber(totals.orders)}</span>
              </div>
            </ResizableWidget>

            <ResizableWidget
              id="revenue"
              title="Revenue performance"
              layout={layout.revenue}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel flex min-h-0 flex-col"
            >
              <div className="chart-widget-header mb-4 flex min-w-0 items-start justify-between gap-2">
                <div className="chart-widget-title min-w-0 flex-1">
                  <p className="eyebrow">Revenue performance</p>
                  <h2 className="mt-2 text-[30px] font-extrabold leading-none tracking-[-0.045em]">
                    {formatCurrency(totals.revenue, true)}
                  </h2>
                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">Daily revenue · selected date range</p>
                </div>
                <span className="chart-widget-badge flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--text-primary)] px-2.5 py-1 text-[10px] font-bold text-[var(--surface)]">
                  <IconArrowUpRight size={13} />
                  {roasLabel} ROAS · {acosLabel} ACOS
                </span>
              </div>

              <DailyComparisonChart
                data={dailyTotals}
                maxValue={maxRevenue}
                from={period.from}
                to={period.to}
                metric="revenue"
                metricLabel="revenue"
                gradientId="revenueFade"
              />

              <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border-color)] pt-3">
                <div>
                  <p className="text-[10px] text-[var(--text-secondary)]">Total ad spend</p>
                  <p className="mt-1 text-sm font-bold">{formatCurrency(totals.spend, true)}</p>
                </div>
                <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)]">
                  <IconChartLine size={15} />
                  {formatNumber(totals.clicks)} clicks
                </span>
              </div>
            </ResizableWidget>

            <ResizableWidget
              id="spend"
              title="Spend performance"
              layout={layout.spend}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel flex min-h-0 flex-col"
            >
              <div className="chart-widget-header mb-4 flex min-w-0 items-start justify-between gap-2">
                <div className="chart-widget-title min-w-0 flex-1">
                  <p className="eyebrow">Investment performance</p>
                  <h2 className="mt-2 text-[30px] font-extrabold leading-none tracking-[-0.045em]">
                    {formatCurrency(totals.spend, true)}
                  </h2>
                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">Daily spend · selected date range</p>
                </div>
                <span className="chart-widget-badge flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--surface-selected)]/50 bg-[var(--surface-selected)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent-highlight)]">
                  {formatNumber(totals.campaigns)} rows
                </span>
              </div>

              <DailyComparisonChart
                data={dailyTotals}
                maxValue={maxSpend}
                from={period.from}
                to={period.to}
                metric="spend"
                metricLabel="spend"
                gradientId="spendFade"
              />

              <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border-color)] pt-3">
                <div>
                  <p className="text-[10px] text-[var(--text-secondary)]">Attributed revenue</p>
                  <p className="mt-1 text-sm font-bold">{formatCurrency(totals.revenue, true)}</p>
                </div>
                <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)]">
                  <IconChartLine size={15} />
                  {roasLabel} ROAS · {acosLabel} ACOS
                </span>
              </div>
            </ResizableWidget>
            <ResizableWidget
              id="brand-performance"
              title="Portfolio performance"
              layout={layout["brand-performance"]}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel min-h-0"
            >
              <div>
                <p className="eyebrow">Portfolio view</p>
                <h2 className="mt-2 text-lg font-bold tracking-tight">Campaign performance</h2>
                <p className="mt-1 text-[10px] text-[var(--text-secondary)]">Selected date range · current filters</p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: "Spend", value: formatCurrency(totals.spend, true), color: "var(--accent-primary)" },
                  { label: "Revenue", value: formatCurrency(totals.revenue, true), color: "var(--accent-highlight)" },
                  { label: "ROAS", value: roasLabel, color: "var(--accent-primary)" },
                  { label: "ACOS", value: acosLabel, color: "var(--accent-highlight)" },
                  { label: "Impressions", value: formatNumber(totals.impressions), color: "var(--accent-highlight)" },
                  { label: "Clicks", value: formatNumber(totals.clicks), color: "var(--text-secondary)" },
                  { label: "Same SKU orders", value: formatNumber(totals.sameSkuOrders), color: "var(--surface-selected)" },
                  { label: "Other SKU orders", value: formatNumber(totals.otherSkuOrders), color: "var(--text-secondary)" },
                  { label: "Total orders", value: formatNumber(totals.orders), color: "var(--text-primary)" },
                ].map((metric) => (
                  <div key={metric.label} className="min-w-0 rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-3 py-3">
                    <p className="flex items-center gap-2 truncate text-[10px] font-medium text-[var(--text-secondary)]">
                      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: metric.color }} />
                      {metric.label}
                    </p>
                    <p className="mt-2 truncate text-sm font-bold tabular-nums text-[var(--text-primary)] sm:text-base">{metric.value}</p>
                  </div>
                ))}
              </div>
            </ResizableWidget>

            <ResizableWidget
              id="formats"
              title="Ad formats"
              layout={layout.formats}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel min-h-0"
            >
              <div>
                <p className="eyebrow">Channel breakdown</p>
                <h2 className="mt-2 text-lg font-bold tracking-tight">Ad formats</h2>
              </div>
              <div className="mt-5 space-y-4">
                {formatTotals.map(({ adType, totals: value }) => {
                  const share = formatSpend ? value.spend / formatSpend : 0;
                  const formatRoas = value.spend > 0 ? value.revenue / value.spend : null;
                  const formatAcos = value.revenue > 0 ? value.spend / value.revenue : null;
                  return (
                    <div key={adType}>
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                          <span className="size-2 rounded-full" style={{ backgroundColor: typeColors[adType] }} />
                          {typeNames[adType]}
                        </span>
                        <span className="text-xs tabular-nums text-[var(--text-secondary)]">{formatCurrency(value.spend, true)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--border-color)]">
                        <div className="h-full rounded-full" style={{ width: `${share * 100}%`, backgroundColor: typeColors[adType] }} />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[10px] text-[var(--text-secondary)]">
                        <span>{formatNumber(value.campaigns)} campaign rows</span>
                        <span>
                          {formatRoas === null ? "—" : `${formatRoas.toFixed(2)}×`} ROAS · {formatAcos === null ? "—" : `${(formatAcos * 100).toFixed(2)}%`} ACOS
                        </span>
                      </div>
                      {activityLogOpen && createPortal(
                        <div
                          className="dashboard-activity-backdrop"
                          onMouseDown={(event) => {
                            if (event.target === event.currentTarget) setActivityLogOpen(false);
                          }}
                        >
                          <section
                            className="dashboard-activity-panel"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="dashboard-activity-title"
                          >
                            <header className="dashboard-activity-header">
                              <div>
                                <p className="eyebrow">Saved on this device</p>
                                <h2 id="dashboard-activity-title" className="mt-1 text-lg font-bold">Dashboard activity</h2>
                                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                                  Your selections and widget layout are restored when you return.
                                </p>
                              </div>
                              <button
                                type="button"
                                aria-label="Close activity log"
                                onClick={() => setActivityLogOpen(false)}
                                className="grid size-9 place-items-center rounded-full border border-[var(--border-color)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                <IconX size={17} />
                              </button>
                            </header>
                            <p className="mb-3 break-all rounded-lg bg-[var(--surface-raised)] px-3 py-2 text-[10px] text-[var(--text-secondary)]">
                              %LOCALAPPDATA%\Dentsu\Zepto\dashboard-preferences.json
                            </p>
                            {activityEvents.length === 0 ? (
                              <p className="rounded-xl border border-[var(--border-color)] p-5 text-center text-sm text-[var(--text-secondary)]">
                                No changes logged yet. Dashboard changes will appear here automatically.
                              </p>
                            ) : (
                              <ol className="dashboard-activity-list" aria-label="Recent dashboard changes">
                                {[...activityEvents].reverse().map((entry, index) => (
                                  <li key={`${entry.timestamp}-${index}`} className="dashboard-activity-entry">
                                    <time dateTime={entry.timestamp}>
                                      {new Intl.DateTimeFormat("en-IN", {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                      }).format(new Date(entry.timestamp))}
                                    </time>
                                    <p>{entry.description}</p>
                                  </li>
                                ))}
                              </ol>
                            )}
                            <p className="mt-4 text-[10px] text-[var(--text-secondary)]">
                              {preferencesSavedAt
                                ? `Last saved ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(preferencesSavedAt))}`
                                : "Saving your latest dashboard state…"}
                            </p>
                          </section>
                        </div>,
                        document.body,
                      )}
                    </div>
                  );
                })}
              </div>
            </ResizableWidget>
            <ResizableWidget
              id="engage-daily"
              title={engageWidgetTitle}
              layout={layout["engage-daily"]}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel"
            >
              <EngageDailyTable
                data={engageDailyTotals}
                availableMonths={engageAvailableMonths}
                dashboardRange={period}
                preferences={engageDailyPreferences}
                onPreferencesChange={updateEngageDailyPreferences}
                brandLabel={
                  selectedBrand === null
                    ? "All brands"
                    : selectedBrand.length === 0
                      ? "No brands selected"
                      : selectedBrand.length === 1
                        ? selectedBrand[0]
                        : `Multiple brands (${selectedBrand.length})`
                }
                categoryLabel={
                  selectedCategory === null
                    ? "All categories"
                    : selectedCategory.length === 0
                      ? "No categories selected"
                      : selectedCategory.length === 1
                        ? selectedCategory[0]
                        : `Multiple categories (${selectedCategory.length})`
                }
                adTypeLabel={selectedType === "All" ? "All ad types" : typeNames[selectedType]}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                formatCurrency={(value) => formatCurrency(value)}
                formatNumber={formatNumber}
              />
            </ResizableWidget>
            <ResizableWidget
              id="analytics-insights"
              title="Power insights"
              layout={layout["analytics-insights"]}
              onLayoutChange={changeWidgetLayout}
              onOpenDetails={openWidgetDetails}
              className="panel"
            >
              <AnalyticsBento
                data={filteredMetrics}
                history={comparisonRows}
                period={period}
                filterContext={[
                  `Brand: ${summarizeSelections(selectedBrand, "All brands")}`,
                  `Category: ${summarizeSelections(selectedCategory, "All categories")}`,
                  `City: ${summarizeSelections(selectedCity, "All cities")}`,
                  `BCG: ${summarizeSelections(selectedBcg, "All BCG")}`,
                  `Ad format: ${selectedType === "All" ? "All formats" : typeNames[selectedType]}`,
                ].join(" · ")}
                loading={!campaignDataLoaded}
                error={campaignDataError}
                formatCurrency={formatCurrency}
                formatNumber={formatNumber}
              />
            </ResizableWidget>
          </section>

          <section className="widget-dock panel" aria-labelledby="widget-dock-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Dashboard workspace</p>
                <h2 id="widget-dock-title" className="mt-1 text-base font-bold">Widgets</h2>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Drag a widget handle to reposition it. Resize with the corner handle; restore hidden widgets here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWidgetVisibilityState({ ...initialWidgetVisibility })}
                className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
              >
                Restore all widgets
              </button>
            </div>
            <div className="widget-dock-list">
              {dashboardWidgetIds.map((id) => {
                const status = widgetVisibility[id];
                return (
                  <div key={id} className="widget-dock-item">
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={status !== "closed"}
                        aria-label={`${status === "closed" ? "Add" : "Remove"} ${widgetTitles[id]} widget`}
                        onChange={(event) => setWidgetVisibility(id, event.currentTarget.checked ? "open" : "closed")}
                      />
                      <span className="truncate">{widgetTitles[id]}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (status !== "open") setWidgetVisibility(id, "open");
                        window.requestAnimationFrame(() => {
                          document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
                        });
                      }}
                      className="shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
                    >
                      {status === "closed" ? "Add" : status === "minimized" ? "Restore" : "Show"}
                    </button>
                    {status === "minimized" && <span className="widget-dock-status">Minimized</span>}
                    {status === "closed" && <span className="widget-dock-status">Closed</span>}
                  </div>
                );
              })}
            </div>
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-2 px-1 py-4 text-[10px] text-[var(--text-secondary)]">
            <span>ITC Zepto · Campaign Intelligence</span>
            <span>{formatNumber(totals.campaigns)} campaign rows · {formatNumber(totals.impressions)} impressions</span>
          </footer>
        </main>
      </div>
      </DashboardWidgetVisibilityContext.Provider>
    </div>
    </>
  );
}

function smoothLinePath(points: Array<{ x: number; y: number }>) {
  if (points.length === 0) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[Math.max(0, index - 1)];
    const start = points[index];
    const end = points[index + 1];
    const next = points[Math.min(points.length - 1, index + 2)];
    const firstControl = {
      x: start.x + (end.x - previous.x) / 6,
      y: start.y + (end.y - previous.y) / 6,
    };
    const secondControl = {
      x: end.x - (next.x - start.x) / 6,
      y: end.y - (next.y - start.y) / 6,
    };
    path += ` C ${firstControl.x} ${firstControl.y}, ${secondControl.x} ${secondControl.y}, ${end.x} ${end.y}`;
  }
  return path;
}

function DailyComparisonChart({
  data,
  maxValue,
  from,
  to,
  metric,
  metricLabel,
  gradientId,
}: {
  data: ChartPoint[];
  maxValue: number;
  from: string;
  to: string;
  metric: "revenue" | "spend";
  metricLabel: "revenue" | "spend";
  gradientId: string;
}) {
  const chartRef = React.useRef<SVGSVGElement>(null);
  const [dimensions, setDimensions] = React.useState({ width: 520, height: 220 });

  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setDimensions((current) => {
          const next = { width: Math.round(width), height: Math.round(height) };
          return current.width === next.width && current.height === next.height ? current : next;
        });
      }
    });
    observer.observe(chart);
    return () => observer.disconnect();
  }, []);

  const { width, height } = dimensions;
  const compact = width < 420;
  const left = compact ? 4 : 6;
  const right = compact ? 58 : 72;
  const axisFontSize = compact ? 9 : 11;
  const top = 18;
  const bottom = 30;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const points = data.map((point, index) => ({
    ...point,
    x: data.length === 1 ? left + chartWidth / 2 : left + (index * chartWidth) / Math.max(data.length - 1, 1),
    y: top + chartHeight - (point.totals[metric] / maxValue) * chartHeight,
  }));
  const line = smoothLinePath(points);
  const area = points.length ? `${line} L ${points[points.length - 1].x} ${top + chartHeight} L ${points[0].x} ${top + chartHeight} Z` : "";
  const startPoint = points.find((point) => point.date === from);
  const endPoint = points.find((point) => point.date === to);
  const minimumTickSpacing = compact ? 58 : 64;
  const tickCount = Math.min(points.length, Math.max(2, Math.floor(chartWidth / minimumTickSpacing)));
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const pointIndex = tickCount <= 1
      ? 0
      : Math.round((index * (points.length - 1)) / (tickCount - 1));
    return points[pointIndex];
  });
  const pointSpacing = points.length > 1 ? chartWidth / (points.length - 1) : 0;
  const showDailyMarkers = pointSpacing >= 9;

  return (
    <div className="comparison-chart mt-1 flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="comparison-summary mb-1.5 grid min-w-0 grid-cols-2 gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-1.5">
        <div className="min-w-0">
          <p className="truncate text-[9px] uppercase tracking-wide text-[var(--text-secondary)]">Start · {formatDay(from)}</p>
          <p className="mt-1 text-xs font-bold text-[var(--accent-primary)]">{formatCurrency(startPoint?.totals[metric] ?? 0)}</p>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[9px] uppercase tracking-wide text-[var(--text-secondary)]">End · {formatDay(to)}</p>
          <p className="mt-1 text-xs font-bold text-[var(--accent-highlight)]">{formatCurrency(endPoint?.totals[metric] ?? 0)}</p>
        </div>
      </div>
      <div className="mb-0.5 flex justify-end text-[9px] text-[var(--text-secondary)]">Daily {metricLabel} · INR</div>
      <svg
        ref={chartRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Daily ${metricLabel} comparison for the selected dates`}
        className="revenue-chart-svg"
      >
        {[0, 1, 2, 3].map((step) => {
          const y = top + (chartHeight * step) / 3;
          const value = maxValue * (1 - step / 3);
          return (
            <g key={step}>
              <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border-color)" strokeDasharray="3 5" />
              <text x={width - 5} y={y + 4} textAnchor="end" fill="var(--text-secondary)" fontSize={axisFontSize}>{formatCurrency(value, true)}</text>
            </g>
          );
        })}
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-highlight)" stopOpacity=".18" />
            <stop offset="100%" stopColor="var(--accent-highlight)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {points.length > 1 && <path d={area} fill={`url(#${gradientId})`} />}
        {points.length > 1 && <path d={line} fill="none" stroke="var(--text-primary)" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {startPoint && <line x1={startPoint.x} x2={startPoint.x} y1={top} y2={top + chartHeight} stroke="var(--accent-primary)" strokeOpacity=".55" strokeDasharray="3 5" />}
        {endPoint && endPoint.date !== startPoint?.date && <line x1={endPoint.x} x2={endPoint.x} y1={top} y2={top + chartHeight} stroke="var(--accent-highlight)" strokeOpacity=".55" strokeDasharray="3 5" />}
        {points.map((point) => (
          <g key={point.date}>
            <circle cx={point.x} cy={point.y} r="8" fill="transparent" pointerEvents="all">
              <title>{`${formatDay(point.date)} ${metricLabel}: ${formatCurrency(point.totals[metric])}`}</title>
            </circle>
            {showDailyMarkers && point.date !== from && point.date !== to && (
              <circle cx={point.x} cy={point.y} r="2.25" fill="var(--text-primary)" stroke="var(--surface)" strokeWidth="1" pointerEvents="none" />
            )}
            {point.date === from && <circle cx={point.x} cy={point.y} r="5" fill="var(--accent-primary)" stroke="var(--text-primary)" strokeWidth="2" />}
            {point.date === to && point.date !== from && <circle cx={point.x} cy={point.y} r="5" fill="var(--accent-highlight)" stroke="var(--text-primary)" strokeWidth="2" />}
          </g>
        ))}
        {ticks.map((point) => (
          <text
            key={`tick-${point.date}`}
            x={point.x}
            y={height - 7}
            textAnchor={point === ticks[0] ? "start" : point === ticks[ticks.length - 1] ? "end" : "middle"}
            fill="var(--text-secondary)"
            fontSize={axisFontSize}
          >
            {new Intl.DateTimeFormat("en", { day: "numeric", month: "short" }).format(new Date(`${point.date}T00:00:00`))}
          </text>
        ))}
      </svg>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--accent-primary)]" />Start date</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[var(--accent-highlight)]" />End date</span>
        <span className="ml-auto">Hover points for daily {metricLabel}</span>
      </div>
    </div>
  );
}

export default App;

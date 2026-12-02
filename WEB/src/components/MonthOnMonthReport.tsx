import * as React from "react";
import { IconArrowLeft, IconDownload, IconRefresh, IconSearch } from "@tabler/icons-react";

type MonthOnMonthRow = {
  month: string;
  monthKey: string;
  startDate: string;
  endDate: string;
  reportType: "Product" | "Keyword";
  adType: "SP" | "SB";
  brandName: string;
  category: string;
  city: string;
  bcg: string;
  itemName: string;
  campaignName: string;
  matchType: string;
  productId: string;
  campaignId: string;
  atc: number;
  impressions: number;
  clicks: number;
  orders: number;
  revenue: number;
  spend: number;
  sameSkuOrders: number;
  otherSkuOrders: number;
};

type RunnerRun = {
  action: string;
  status: "running" | "completed" | "failed" | "cancelled";
  startedAt: string;
  output: string;
  exitCode: number | null;
  awaitingOtp: boolean;
};

type DataStatus = {
  state: "checking" | "building" | "ready" | "error";
  version: string | null;
  error: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isMonthOnMonthRow(value: unknown): value is MonthOnMonthRow {
  if (!isRecord(value)) return false;
  const stringFields = [
    "month", "monthKey", "startDate", "endDate", "brandName", "category", "city", "bcg",
    "itemName", "campaignName", "matchType", "productId", "campaignId",
  ];
  const numericFields = [
    "atc", "impressions", "clicks", "orders", "revenue", "spend", "sameSkuOrders", "otherSkuOrders",
  ];
  return stringFields.every((field) => typeof value[field] === "string") &&
    numericFields.every((field) => typeof value[field] === "number" && Number.isFinite(value[field])) &&
    (value.reportType === "Product" || value.reportType === "Keyword") &&
    (value.adType === "SP" || value.adType === "SB");
}

function isRunnerRun(value: unknown): value is RunnerRun {
  return isRecord(value) &&
    typeof value.action === "string" &&
    (value.status === "running" || value.status === "completed" || value.status === "failed" || value.status === "cancelled") &&
    typeof value.startedAt === "string" &&
    typeof value.output === "string" &&
    (typeof value.exitCode === "number" || value.exitCode === null) &&
    typeof value.awaitingOtp === "boolean";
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

export default function MonthOnMonthReport({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = React.useState<MonthOnMonthRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dataError, setDataError] = React.useState<string | null>(null);
  const [runnerError, setRunnerError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [run, setRun] = React.useState<RunnerRun | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [otp, setOtp] = React.useState("");
  const [downloading, setDownloading] = React.useState(false);
  const [startMonth, setStartMonth] = React.useState("");
  const [selectedMonth, setSelectedMonth] = React.useState("all");
  const [selectedReport, setSelectedReport] = React.useState("all");
  const [selectedAdType, setSelectedAdType] = React.useState("all");
  const [selectedBrand, setSelectedBrand] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [visibleCount, setVisibleCount] = React.useState(200);
  const baselineVersionRef = React.useRef<string | null>(null);
  const previousRunRef = React.useRef<RunnerRun | null>(null);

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
  const brandOptions = React.useMemo(
    () => [...new Set(rows.map((row) => row.brandName))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  React.useEffect(() => {
    if (!startMonth && monthOptions.length) setStartMonth(monthOptions[0]);
  }, [monthOptions, startMonth]);

  const filteredRows = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return rows.filter((row) =>
      (selectedMonth === "all" || row.monthKey === selectedMonth) &&
      (selectedReport === "all" || row.reportType === selectedReport) &&
      (selectedAdType === "all" || row.adType === selectedAdType) &&
      (selectedBrand === "all" || row.brandName === selectedBrand) &&
      (!query || [
        row.month, row.brandName, row.adType, row.reportType, row.itemName, row.campaignName,
        row.category, row.city, row.bcg, row.matchType, row.productId,
      ].join(" ").toLocaleLowerCase().includes(query)),
    );
  }, [rows, search, selectedAdType, selectedBrand, selectedMonth, selectedReport]);

  React.useEffect(() => {
    setVisibleCount(200);
  }, [search, selectedAdType, selectedBrand, selectedMonth, selectedReport]);

  const totals = React.useMemo(
    () => filteredRows.reduce((result, row) => ({
      spend: result.spend + row.spend,
      revenue: result.revenue + row.revenue,
      orders: result.orders + row.orders,
    }), { spend: 0, revenue: 0, orders: 0 }),
    [filteredRows],
  );

  const startDownload = async () => {
    if (!startMonth) {
      setRunnerError("Choose a start month before running the monthly downloader.");
      return;
    }
    setBusy(true);
    setRunnerError(null);
    setNotice(null);
    try {
      const status = await readJson(await fetch("/api/dashboard/data-status", { cache: "no-store" }));
      if (!isDataStatus(status)) throw new Error("The dashboard data status response is invalid.");
      baselineVersionRef.current = status.version;
      const payload = await readJson(await fetch("/api/terminal/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mom", startMonth }),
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

  const shownRows = filteredRows.slice(0, visibleCount);
  const isRunning = run?.action === "mom" && run.status === "running";
  const anotherTaskIsRunning = run?.status === "running" && run.action !== "mom";

  return (
    <main className="min-h-screen bg-[var(--background)] px-4 py-6 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-[1600px] space-y-5">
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
                Product and keyword data from the MOM merged workbook.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void downloadWorkbook()}
              disabled={downloading}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm font-semibold transition hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconDownload size={17} />
              {downloading ? "Preparing workbook..." : "Download merged workbook"}
            </button>
          </div>
        </header>

        <section className="panel space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Refresh month-on-month data</h2>
              <p className="mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
                Runs the MOM downloader for all brands, ad types, and report types from the selected start month,
                then merges the results into the workbook used by this page.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
                Start month
                <input
                  type="month"
                  value={startMonth}
                  onChange={(event) => setStartMonth(event.currentTarget.value)}
                  className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  disabled={isRunning}
                />
              </label>
              {isRunning ? (
                <button
                  type="button"
                  onClick={() => void stopDownload()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-error)] px-3 py-2 text-sm font-semibold text-[var(--accent-error)] disabled:opacity-50"
                >
                  Stop downloader
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  disabled={busy || loading || !startMonth || anotherTaskIsRunning}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <IconRefresh size={17} />
                  {busy ? "Starting..." : anotherTaskIsRunning ? "Another task is running" : "Run MOM downloader"}
                </button>
              )}
            </div>
          </div>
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
                <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/5 p-3 text-xs text-[var(--text-secondary)]">
                  {run.output}
                </pre>
              )}
            </div>
          )}
          {runnerError && <p role="alert" className="text-sm text-[var(--accent-error)]">{runnerError}</p>}
          {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}
        </section>

        <section className="panel space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Monthly report rows</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {loading ? "Loading workbook data..." : `${formatCount(filteredRows.length)} matching rows`}
                {filteredRows.length > shownRows.length && ` - showing ${formatCount(shownRows.length)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadRows()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold transition hover:border-[var(--accent-primary)] disabled:opacity-50"
            >
              <IconRefresh size={15} />
              Reload data
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Spend", selectedReport === "all" ? "Select one report" : formatCurrency(totals.spend)],
              ["Revenue", selectedReport === "all" ? "Select one report" : formatCurrency(totals.revenue)],
              ["Orders", selectedReport === "all" ? "Select one report" : formatCount(totals.orders)],
              ["Rows", formatCount(filteredRows.length)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-3">
                <p className="text-xs text-[var(--text-secondary)]">{label}</p>
                <p className="mt-1 text-lg font-semibold">{value}</p>
              </div>
            ))}
          </div>
          {selectedReport === "all" && (
            <p className="text-xs text-[var(--text-secondary)]">
              Select Product or Keyword to show report-specific spend, revenue, and order totals.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Month
              <select value={selectedMonth} onChange={(event) => setSelectedMonth(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                <option value="all">All months</option>
                {monthOptions.map((month) => <option key={month} value={month}>{formatMonth(month)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Report
              <select value={selectedReport} onChange={(event) => setSelectedReport(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                <option value="all">Product and keyword</option>
                <option value="Product">Product</option>
                <option value="Keyword">Keyword</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Ad type
              <select value={selectedAdType} onChange={(event) => setSelectedAdType(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                <option value="all">SP and SB</option>
                <option value="SP">SP</option>
                <option value="SB">SB</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Brand
              <select value={selectedBrand} onChange={(event) => setSelectedBrand(event.currentTarget.value)} className="rounded-lg border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
                <option value="all">All brands</option>
                {brandOptions.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Search
              <span className="relative">
                <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder="Product, keyword, campaign..."
                  className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
                />
              </span>
            </label>
          </div>

          {dataError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-error)]/40 p-3 text-sm text-[var(--accent-error)]">
              <p>{dataError}</p>
              <button type="button" onClick={() => void loadRows()} className="font-semibold underline">Try again</button>
            </div>
          )}
          {!loading && !dataError && filteredRows.length === 0 && (
            <p className="rounded-xl border border-[var(--border-color)] p-6 text-center text-sm text-[var(--text-secondary)]">
              No rows match the selected filters.
            </p>
          )}
          {!dataError && filteredRows.length > 0 && (
            <div className="max-h-[38rem] overflow-auto rounded-xl border border-[var(--border-color)]">
              <table className="min-w-[1100px] w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                  <tr>
                    {["Month", "Report", "Ad type", "Brand", "Product / keyword", "Campaign", "Match type", "Spend", "Revenue", "Orders", "Clicks", "Impressions", "City", "BCG"].map((heading) => (
                      <th key={heading} className="whitespace-nowrap border-b border-[var(--border-color)] px-3 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownRows.map((row, index) => (
                    <tr key={`${row.monthKey}-${row.adType}-${row.reportType}-${row.campaignId}-${row.productId}-${index}`} className="border-b border-[var(--border-color)]/70 last:border-0 hover:bg-[var(--surface-selected)]">
                      <td className="whitespace-nowrap px-3 py-2">{row.month}</td>
                      <td className="px-3 py-2">{row.reportType}</td>
                      <td className="px-3 py-2">{row.adType}</td>
                      <td className="px-3 py-2">{row.brandName}</td>
                      <td className="max-w-64 truncate px-3 py-2" title={row.itemName}>{row.itemName || "Unmapped"}</td>
                      <td className="max-w-64 truncate px-3 py-2" title={row.campaignName}>{row.campaignName || "Unmapped"}</td>
                      <td className="px-3 py-2">{row.matchType || "-"}</td>
                      <td className="whitespace-nowrap px-3 py-2">{formatCurrency(row.spend)}</td>
                      <td className="whitespace-nowrap px-3 py-2">{formatCurrency(row.revenue)}</td>
                      <td className="px-3 py-2">{formatCount(row.orders)}</td>
                      <td className="px-3 py-2">{formatCount(row.clicks)}</td>
                      <td className="px-3 py-2">{formatCount(row.impressions)}</td>
                      <td className="px-3 py-2">{row.city}</td>
                      <td className="px-3 py-2">{row.bcg}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filteredRows.length > shownRows.length && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + 200)}
                className="rounded-xl border border-[var(--border-color)] px-4 py-2 text-xs font-semibold transition hover:border-[var(--accent-primary)]"
              >
                Show more rows
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

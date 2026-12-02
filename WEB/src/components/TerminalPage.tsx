import * as React from "react";
import { IconAlertCircle, IconArrowLeft, IconCircleCheck, IconDatabasePlus, IconTerminal2, IconX } from "@tabler/icons-react";

type TerminalAction = "download" | "merge" | "retry" | "productKeyword" | "keywordMerge" | "lookupMerge" | "login" | "mom";
type RunStatus = "running" | "completed" | "failed" | "cancelled";
type TerminalRun = {
  action: TerminalAction;
  status: RunStatus;
  output: string;
  startedAt: string;
  finishedAt?: string;
  exitCode: number | null;
  awaitingOtp: boolean;
  awaitingInput: boolean;
  awaitingRows: boolean;
  elapsedMs: number;
  averageDurationMs: number | null;
  queuedCount: number | null;
  processedCount: number;
};
type TerminalApiResponse = {
  run?: TerminalRun | null;
  unmapped?: UnmappedCampaign[];
  options?: LookupOptions;
  fixedStart?: string;
  refreshDays?: number;
  message?: string;
  error?: string;
};
type CompletionNotification = {
  key: string;
  title: string;
  message: string;
  tone?: "success" | "error";
};
type LookupForm = {
  campaign: string;
  category: string;
  city: string;
  bcg: string;
  matchType: string;
  pca: string;
};
type UnmappedCampaign = {
  campaign: string;
  brand: string;
  adTypes: string[];
  unmappedFields: string[];
};
type LookupOptionField = "category" | "city" | "bcg" | "matchType" | "pca";
type LookupOptions = Record<LookupOptionField, string[]>;
const pendingLookupStorageKey = "itc-zepto-pending-campaign-lookups-v1";

function readPendingLookupCampaigns(): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(pendingLookupStorageKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((campaign): campaign is string => typeof campaign === "string") : [];
  } catch {
    return [];
  }
}

function isApiResponse(value: unknown): value is TerminalApiResponse {
  return Boolean(value) && typeof value === "object";
}

async function readApiResponse(response: Response): Promise<TerminalApiResponse> {
  const payload: unknown = await response.json();
  if (!isApiResponse(payload)) throw new Error("The local runner returned an invalid response.");
  if (!response.ok) throw new Error(payload.error ?? `The local runner returned ${response.status}.`);
  return payload;
}

function statusLabel(status: RunStatus | "ready"): string {
  if (status === "running") return "Running";
  if (status === "completed") return "Completed";
  if (status === "failed") return "Failed";
  if (status === "cancelled") return "Stopped";
  return "Ready";
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`
    : `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function actionLabel(action: TerminalAction): string {
  if (action === "login") return "Zepto login";
  if (action === "download") return "Download reports";
  if (action === "merge") return "Merge workbooks";
  if (action === "retry") return "Retry missing data";
  if (action === "productKeyword") return "Download product & keyword data";
  if (action === "mom") return "Download month-on-month data";
  if (action === "lookupMerge") return "Update lookup & rebuild campaign report";
  return "Merge product & keyword data";
}

const timedTaskActions: TerminalAction[] = ["download", "merge", "retry", "productKeyword", "keywordMerge", "mom"];

export default function TerminalPage({
  colorMode,
  onToggleColorMode,
  onBack,
}: {
  colorMode: "dark" | "light";
  onToggleColorMode: () => void;
  onBack: () => void;
}) {
  const [run, setRun] = React.useState<TerminalRun | null>(null);
  const [otp, setOtp] = React.useState("");
  const [terminalInput, setTerminalInput] = React.useState("");
  const [retryRows, setRetryRows] = React.useState("");
  const [productKeywordStartDate, setProductKeywordStartDate] = React.useState("");
  const [runnerError, setRunnerError] = React.useState<string | null>(null);
  const [fixedStart, setFixedStart] = React.useState("");
  const [fixedStartLoading, setFixedStartLoading] = React.useState(true);
  const [fixedStartSaving, setFixedStartSaving] = React.useState(false);
  const [fixedStartMessage, setFixedStartMessage] = React.useState<string | null>(null);
  const [fixedStartError, setFixedStartError] = React.useState<string | null>(null);
  const [refreshDays, setRefreshDays] = React.useState("");
  const [refreshDaysLoading, setRefreshDaysLoading] = React.useState(true);
  const [refreshDaysSaving, setRefreshDaysSaving] = React.useState(false);
  const [refreshDaysMessage, setRefreshDaysMessage] = React.useState<string | null>(null);
  const [refreshDaysError, setRefreshDaysError] = React.useState<string | null>(null);
  const [workbookOpening, setWorkbookOpening] = React.useState(false);
  const [workbookMessage, setWorkbookMessage] = React.useState<string | null>(null);
  const [workbookError, setWorkbookError] = React.useState<string | null>(null);
  const [keywordWorkbookOpening, setKeywordWorkbookOpening] = React.useState(false);
  const [keywordWorkbookMessage, setKeywordWorkbookMessage] = React.useState<string | null>(null);
  const [keywordWorkbookError, setKeywordWorkbookError] = React.useState<string | null>(null);
  const [lookupModalOpen, setLookupModalOpen] = React.useState(false);
  const [lookupForm, setLookupForm] = React.useState<LookupForm>({ campaign: "", category: "", city: "", bcg: "", matchType: "Exact", pca: "" });
  const [lookupSaving, setLookupSaving] = React.useState(false);
  const [lookupMessage, setLookupMessage] = React.useState<string | null>(null);
  const [lookupError, setLookupError] = React.useState<string | null>(null);
  const [unmappedCampaigns, setUnmappedCampaigns] = React.useState<UnmappedCampaign[]>([]);
  const [unmappedLoading, setUnmappedLoading] = React.useState(false);
  const [lookupOptions, setLookupOptions] = React.useState<LookupOptions>({ category: [], city: [], bcg: [], matchType: [], pca: [] });
  const [pendingLookupCampaigns, setPendingLookupCampaigns] = React.useState<string[]>(readPendingLookupCampaigns);
  const [customLookupFields, setCustomLookupFields] = React.useState<Record<LookupOptionField, boolean>>({ category: false, city: false, bcg: false, matchType: false, pca: false });
  const [busyAction, setBusyAction] = React.useState<TerminalAction | "stop" | "otp" | "input" | null>(null);
  const [completionNotification, setCompletionNotification] = React.useState<CompletionNotification | null>(null);
  const outputRef = React.useRef<HTMLPreElement>(null);
  const previousRunRef = React.useRef<TerminalRun | null>(null);
  const notifiedCompletionRef = React.useRef<string | null>(null);
  const lookupMergeStartedAtRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    try {
      if (pendingLookupCampaigns.length) {
        window.localStorage.setItem(pendingLookupStorageKey, JSON.stringify(pendingLookupCampaigns));
      } else {
        window.localStorage.removeItem(pendingLookupStorageKey);
      }
    } catch (error) {
      console.warn("Could not save the pending campaign lookup list.", error);
    }
  }, [pendingLookupCampaigns]);

  const notifyCompletion = React.useCallback((completedRun: TerminalRun) => {
    const isTimedTask = timedTaskActions.includes(completedRun.action);
    if (completedRun.status !== "completed" && !(completedRun.status === "failed" && isTimedTask)) return;
    const key = `${completedRun.action}:${completedRun.startedAt}`;
    if (notifiedCompletionRef.current === key) return;
    notifiedCompletionRef.current = key;
    const completedSuccessfully = completedRun.status === "completed";
    setCompletionNotification({
      key,
      tone: completedSuccessfully ? "success" : "error",
      title: isTimedTask
        ? completedRun.action === "mom"
          ? `Month-on-month download ${completedRun.status === "completed" ? "finished" : "failed"}`
          : `Task ${completedRun.action === "download" ? "01" : completedRun.action === "merge" ? "02" : completedRun.action === "retry" ? "03" : completedRun.action === "productKeyword" ? "04" : "05"} ${completedRun.status === "completed" ? "finished" : "failed"}`
        : completedRun.action === "login"
        ? "Zepto login complete"
        : completedRun.action === "lookupMerge"
          ? "Lookup update complete"
          : `Task ${completedRun.action === "download" ? "1" : completedRun.action === "merge" ? "2" : completedRun.action === "productKeyword" ? "4" : "5"} complete`,
      message: isTimedTask
        ? `${completedRun.status === "completed" ? "Finished" : "Stopped after failure"} in ${formatDuration(completedRun.elapsedMs)}. Avg run: ${completedRun.averageDurationMs === null ? "collecting first completed run" : formatDuration(completedRun.averageDurationMs)}.${completedRun.queuedCount === null ? "" : ` ${completedRun.processedCount} of ${completedRun.queuedCount} queued items started.`}`
        : completedRun.action === "login"
        ? "Chrome is logged in and ready for the campaign tasks."
        : completedRun.action === "download"
        ? "Reports downloaded. You can continue with Task 2: Merge workbooks."
        : completedRun.action === "merge"
          ? "The merged report is updated and ready to use."
        : completedRun.action === "lookupMerge"
          ? "Campaign workbook rebuilt from the updated lookup."
          : completedRun.action === "productKeyword"
            ? "Product and keyword reports downloaded. You can continue with Task 5."
            : "The product and keyword workbook and campaign links are updated.",
    });
  }, []);

  React.useEffect(() => {
    let active = true;
    const loadFixedStart = async () => {
      try {
        const response = await fetch("/api/terminal/fixed-start", { cache: "no-store" });
        const payload = await readApiResponse(response);
        if (typeof payload.fixedStart !== "string") {
          throw new Error("The local runner did not return the configured start date.");
        }
        if (active) setFixedStart(payload.fixedStart);
      } catch (error) {
        if (active) {
          setFixedStartError(error instanceof Error ? error.message : "Could not load the download start date.");
        }
      } finally {
        if (active) setFixedStartLoading(false);
      }
    };
    void loadFixedStart();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const loadRefreshDays = async () => {
      try {
        const response = await fetch("/api/terminal/refresh-days", { cache: "no-store" });
        const payload = await readApiResponse(response);
        if (typeof payload.refreshDays !== "number") {
          throw new Error("The local runner did not return the configured refresh period.");
        }
        if (active) setRefreshDays(String(payload.refreshDays));
      } catch (error) {
        if (active) {
          setRefreshDaysError(error instanceof Error ? error.message : "Could not load the refresh period.");
        }
      } finally {
        if (active) setRefreshDaysLoading(false);
      }
    };
    void loadRefreshDays();
    return () => {
      active = false;
    };
  }, []);

  const refreshRun = React.useCallback(async () => {
    const response = await fetch("/api/terminal/state", { cache: "no-store" });
    const payload = await readApiResponse(response);
    setRun(payload.run ?? null);
    setRunnerError(null);
  }, []);

  React.useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch("/api/terminal/state", { cache: "no-store" });
        const payload = await readApiResponse(response);
        if (active) {
          setRun(payload.run ?? null);
          setRunnerError(null);
        }
      } catch (error) {
        if (active) {
          setRunnerError(error instanceof Error ? error.message : "Could not connect to the local runner.");
        }
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 900);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  React.useEffect(() => {
    const previousRun = previousRunRef.current;
    if (
      previousRun?.status === "running" &&
      (run?.status === "completed" || (run?.status === "failed" && timedTaskActions.includes(run.action))) &&
      previousRun.action === run.action &&
      previousRun.startedAt === run.startedAt
    ) {
      notifyCompletion(run);
    }
    previousRunRef.current = run;
  }, [run, notifyCompletion]);

  React.useEffect(() => {
    const output = outputRef.current;
    if (output) output.scrollTo({ top: output.scrollHeight, behavior: "smooth" });
  }, [run?.output]);

  const startRun = async (action: TerminalAction) => {
    setBusyAction(action);
    setRunnerError(null);
    try {
      const response = await fetch("/api/terminal/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "retry"
          ? { action, rows: retryRows }
          : action === "productKeyword"
            ? { action, startDate: productKeywordStartDate || fixedStart }
            : { action }),
      });
      const payload = await readApiResponse(response);
      if (action === "lookupMerge") {
        lookupMergeStartedAtRef.current = payload.run?.startedAt ?? null;
      }
      if (payload.run?.status === "completed") notifyCompletion(payload.run);
      setRun(payload.run ?? null);
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not start the campaign task.");
      await refreshRun().catch(() => undefined);
    } finally {
      setBusyAction(null);
    }
  };

  const submitOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusyAction("otp");
    setRunnerError(null);
    try {
      const response = await fetch("/api/terminal/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(run?.awaitingRows ? { rows: retryRows } : { otp }),
      });
      const payload = await readApiResponse(response);
      setRun(payload.run ?? null);
      if (run?.awaitingRows) setRetryRows("");
      else setOtp("");
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not submit the OTP.");
    } finally {
      setBusyAction(null);
    }
  };

  const submitTerminalInput = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = terminalInput.trim();
    if (!input || input.length > 500) {
      setRunnerError("Enter a response of up to 500 characters.");
      return;
    }
    setBusyAction("input");
    setRunnerError(null);
    try {
      const response = await fetch("/api/terminal/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      });
      const payload = await readApiResponse(response);
      setRun(payload.run ?? null);
      setTerminalInput("");
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not send input to the task.");
    } finally {
      setBusyAction(null);
    }
  };

  const stopRun = async () => {
    setBusyAction("stop");
    setRunnerError(null);
    try {
      const response = await fetch("/api/terminal/stop", { method: "POST" });
      const payload = await readApiResponse(response);
      setRun(payload.run ?? null);
    } catch (error) {
      setRunnerError(error instanceof Error ? error.message : "Could not stop the campaign task.");
    } finally {
      setBusyAction(null);
    }
  };

  const saveFixedStart = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFixedStartSaving(true);
    setFixedStartError(null);
    setFixedStartMessage(null);
    try {
      const response = await fetch("/api/terminal/fixed-start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fixedStart }),
      });
      const payload = await readApiResponse(response);
      if (typeof payload.fixedStart !== "string") {
        throw new Error("The local runner did not confirm the saved start date.");
      }
      setFixedStart(payload.fixedStart);
      setFixedStartMessage("Start date saved to Test_3.py.");
    } catch (error) {
      setFixedStartError(error instanceof Error ? error.message : "Could not save the download start date.");
    } finally {
      setFixedStartSaving(false);
    }
  };

  const saveRefreshDays = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRefreshDaysSaving(true);
    setRefreshDaysError(null);
    setRefreshDaysMessage(null);
    try {
      const response = await fetch("/api/terminal/refresh-days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshDays: Number(refreshDays) }),
      });
      const payload = await readApiResponse(response);
      if (typeof payload.refreshDays !== "number") {
        throw new Error("The local runner did not confirm the saved refresh period.");
      }
      setRefreshDays(String(payload.refreshDays));
      setRefreshDaysMessage("Refresh period saved to Test_3.py.");
    } catch (error) {
      setRefreshDaysError(error instanceof Error ? error.message : "Could not save the refresh period.");
    } finally {
      setRefreshDaysSaving(false);
    }
  };

  const openMergedWorkbook = async () => {
    setWorkbookOpening(true);
    setWorkbookMessage(null);
    setWorkbookError(null);
    try {
      const response = await fetch("/api/terminal/open-workbook", { method: "POST" });
      const payload = await readApiResponse(response);
      setWorkbookMessage(payload.message ?? "Opened the merged workbook in your default spreadsheet app.");
    } catch (error) {
      setWorkbookError(error instanceof Error ? error.message : "Could not open the merged workbook.");
    } finally {
      setWorkbookOpening(false);
    }
  };

  const openKeywordWorkbook = async () => {
    setKeywordWorkbookOpening(true);
    setKeywordWorkbookMessage(null);
    setKeywordWorkbookError(null);
    try {
      const response = await fetch("/api/terminal/open-keyword-workbook", { method: "POST" });
      const payload = await readApiResponse(response);
      setKeywordWorkbookMessage(payload.message ?? "Opened the product and keyword workbook in your default spreadsheet app.");
    } catch (error) {
      setKeywordWorkbookError(error instanceof Error ? error.message : "Could not open the product and keyword workbook.");
    } finally {
      setKeywordWorkbookOpening(false);
    }
  };

  const saveLookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLookupSaving(true);
    setLookupError(null);
    setLookupMessage(null);
    try {
      const response = await fetch("/api/terminal/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lookupForm),
      });
      const payload = await readApiResponse(response);
      setLookupForm({ campaign: "", category: "", city: "", bcg: "", matchType: "Exact", pca: "" });
      setCustomLookupFields({ category: false, city: false, bcg: false, matchType: false, pca: false });
      const campaignName = lookupForm.campaign.trim();
      setPendingLookupCampaigns((current) => current.some((campaign) => campaign.toLocaleLowerCase() === campaignName.toLocaleLowerCase())
        ? current
        : [...current, campaignName]);
      setLookupOptions((current) => ({
        category: lookupForm.category && !current.category.includes(lookupForm.category) ? [...current.category, lookupForm.category] : current.category,
        city: lookupForm.city && !current.city.includes(lookupForm.city) ? [...current.city, lookupForm.city] : current.city,
        bcg: lookupForm.bcg && !current.bcg.includes(lookupForm.bcg) ? [...current.bcg, lookupForm.bcg] : current.bcg,
        matchType: lookupForm.matchType && !current.matchType.includes(lookupForm.matchType) ? [...current.matchType, lookupForm.matchType] : current.matchType,
        pca: lookupForm.pca && !current.pca.includes(lookupForm.pca) ? [...current.pca, lookupForm.pca] : current.pca,
      }));
      setLookupMessage(payload.message ?? "Lookup saved. Add any remaining mappings, then apply them together.");
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : "Could not save the lookup.");
    } finally {
      setLookupSaving(false);
    }
  };

  const scanLookup = async () => {
    setUnmappedLoading(true);
    setLookupError(null);
    try {
      const response = await fetch("/api/terminal/unmapped", { cache: "no-store" });
      const payload = await readApiResponse(response);
      setUnmappedCampaigns(payload.unmapped ?? []);
      if (payload.options) setLookupOptions(payload.options);
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : "Could not scan the merged workbook.");
    } finally {
      setUnmappedLoading(false);
    }
  };

  React.useEffect(() => {
    void scanLookup();
  }, []);

  React.useEffect(() => {
    if (
      run?.action === "lookupMerge" &&
      run.status === "completed" &&
      run.startedAt === lookupMergeStartedAtRef.current
    ) {
      lookupMergeStartedAtRef.current = null;
      setPendingLookupCampaigns([]);
      void scanLookup();
    }
  }, [run?.action, run?.status, run?.finishedAt, run?.startedAt]);

  const visibleUnmappedCampaigns = unmappedCampaigns.filter((campaign) =>
    !pendingLookupCampaigns.some((pending) => pending.trim().toLocaleLowerCase() === campaign.campaign.trim().toLocaleLowerCase()),
  );

  const applySavedLookups = async () => {
    if (!pendingLookupCampaigns.length || run?.status === "running" || busyAction !== null) return;
    setLookupModalOpen(false);
    await startRun("lookupMerge");
  };

  const running = run?.status === "running";
  const missingLoginSetup =
    run?.action === "retry" && /LOGIN_(?:EMAIL|PASSWORD) is missing or invalid/i.test(run.output);

  return (
    <div className="terminal-page dashboard-shell min-h-screen px-4 py-6 text-[var(--text-primary)] sm:px-7 sm:py-8 lg:px-10">
      {completionNotification && (
        <div className="terminal-completion-layer">
          <section
            key={completionNotification.key}
            className={`terminal-completion-toast${completionNotification.tone === "error" ? " is-error" : ""}`}
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="terminal-completion-icon" aria-hidden="true">
              {completionNotification.tone === "error" ? <IconAlertCircle size={20} /> : <IconCircleCheck size={20} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="terminal-completion-title">{completionNotification.title}</p>
              <p className="terminal-completion-message">{completionNotification.message}</p>
            </div>
            <button
              type="button"
              className="terminal-completion-dismiss"
              aria-label="Dismiss task completion notification"
              onClick={() => setCompletionNotification(null)}
            >
              <IconX size={17} />
            </button>
          </section>
        </div>
      )}
      {lookupModalOpen && (
        <div className="lookup-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !lookupSaving) setLookupModalOpen(false);
        }}>
          <section className="lookup-modal" role="dialog" aria-modal="true" aria-labelledby="lookup-modal-title">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Task 06</p>
                <h2 id="lookup-modal-title" className="mt-2 text-xl font-bold">Add campaign lookup</h2>
                <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">Save each campaign mapping first. When you have finished the list, apply all saved mappings to the campaign report once.</p>
              </div>
              <button type="button" aria-label="Close lookup dialog" className="lookup-modal-close" onClick={() => setLookupModalOpen(false)} disabled={lookupSaving}><IconX size={18} /></button>
            </div>
            <div className="lookup-unmapped-list mt-5">
              <div className="flex items-center justify-between gap-3">
                <p className="eyebrow">Unmapped campaigns {visibleUnmappedCampaigns.length ? `(${visibleUnmappedCampaigns.length} remaining)` : ""}{pendingLookupCampaigns.length ? ` · ${pendingLookupCampaigns.length} saved` : ""}</p>
                <button type="button" className="lookup-secondary-button h-8 px-3 text-[11px]" onClick={() => void scanLookup()} disabled={unmappedLoading}>
                  {unmappedLoading ? "Scanning…" : "Scan again"}
                </button>
              </div>
              <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {!unmappedLoading && !visibleUnmappedCampaigns.length && !pendingLookupCampaigns.length && <p className="rounded-xl border border-[var(--border-color)] px-3 py-3 text-xs text-[var(--text-secondary)]">No unmapped campaigns found.</p>}
                {!unmappedLoading && !visibleUnmappedCampaigns.length && pendingLookupCampaigns.length > 0 && <p className="rounded-xl border border-[var(--border-color)] px-3 py-3 text-xs text-[var(--text-secondary)]">All currently listed campaigns have been saved. Apply them when you are ready.</p>}
                {visibleUnmappedCampaigns.map((item) => (
                  <button
                    type="button"
                    key={item.campaign}
                    className="lookup-unmapped-item"
                    onClick={() => setLookupForm((current) => ({ ...current, campaign: item.campaign }))}
                  >
                    <span className="min-w-0 flex-1 truncate text-left">{item.campaign}</span>
                    <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">{item.adTypes.join(" / ")} · {item.unmappedFields.join(", ")}</span>
                  </button>
                ))}
              </div>
            </div>
            {pendingLookupCampaigns.length > 0 && (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                {pendingLookupCampaigns.length} mapping{pendingLookupCampaigns.length === 1 ? "" : "s"} saved. You can continue mapping campaigns, or apply them together.
              </p>
            )}
            <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void saveLookup(event)}>
              {(["campaign", "category", "city", "bcg", "matchType", "pca"] as const).map((field) => {
                const label = field === "campaign" ? "Campaign name" : field === "matchType" ? "Match type" : field.toUpperCase();
                const required = field === "campaign";
                if (field !== "campaign") {
                  const optionField = field as LookupOptionField;
                  const custom = customLookupFields[optionField];
                  return (
                    <label key={field} className="block text-xs font-semibold text-[var(--text-primary)]">
                      {label}
                      <select
                        value={custom ? "__custom__" : lookupForm[field]}
                        onChange={(event) => {
                          const value = event.target.value;
                          setCustomLookupFields((current) => ({ ...current, [optionField]: value === "__custom__" }));
                          setLookupForm((current) => ({ ...current, [field]: value === "__custom__" ? "" : value }));
                        }}
                        className="mt-1.5 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2.5 text-sm font-normal text-[var(--text-primary)] outline-none transition focus:border-[var(--accent-primary)]"
                      >
                        <option value="">Select {label.toLowerCase()}</option>
                        {lookupOptions[optionField].map((option) => <option key={option} value={option}>{option}</option>)}
                        <option value="__custom__">Type a new value…</option>
                      </select>
                      {custom && (
                        <input
                          value={lookupForm[field]}
                          onChange={(event) => setLookupForm((current) => ({ ...current, [field]: event.target.value }))}
                          placeholder={`Type new ${label.toLowerCase()}`}
                          className="mt-1.5 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2.5 text-sm font-normal text-[var(--text-primary)] outline-none transition focus:border-[var(--accent-primary)]"
                        />
                      )}
                    </label>
                  );
                }
                return (
                  <label key={field} className="block text-xs font-semibold text-[var(--text-primary)]">
                    {label}
                    <input
                      required={required}
                      value={lookupForm[field]}
                      onChange={(event) => setLookupForm((current) => ({ ...current, [field]: event.target.value }))}
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2.5 text-sm font-normal text-[var(--text-primary)] outline-none transition focus:border-[var(--accent-primary)]"
                    />
                  </label>
                );
              })}
              {lookupError && <p role="alert" className="sm:col-span-2 text-xs text-[var(--accent-highlight)]">{lookupError}</p>}
              {lookupMessage && <p role="status" className="sm:col-span-2 text-xs text-[var(--text-secondary)]">{lookupMessage}</p>}
              <div className="sm:col-span-2 mt-2 flex justify-end gap-2">
                <button type="button" className="lookup-secondary-button" onClick={() => setLookupModalOpen(false)} disabled={lookupSaving}>Cancel</button>
                <button
                  type="button"
                  className="lookup-secondary-button border-[var(--accent-primary)] px-3"
                  onClick={() => void applySavedLookups()}
                  disabled={!pendingLookupCampaigns.length || Boolean(running) || busyAction !== null || lookupSaving}
                >
                  Apply {pendingLookupCampaigns.length || "saved"} mapping{pendingLookupCampaigns.length === 1 ? "" : "s"}
                </button>
                <button type="submit" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50" disabled={lookupSaving}>
                  <IconDatabasePlus size={15} />
                  {lookupSaving ? "Saving…" : "Save mapping"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      <div className="mx-auto max-w-[1100px]">
        <header
          className="motion-fade mb-7 flex flex-wrap items-center justify-between gap-4"
          style={{ "--motion-delay": "0ms" } as React.CSSProperties}
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em]">
            <img className="app-logo app-logo-md" src="/logo.svg" alt="" aria-hidden="true" />
            <span>Zepto · Campaign intelligence</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold transition hover:border-[var(--accent-primary)]"
            >
              <IconArrowLeft size={15} />
              Dashboard
            </button>
            <button
              type="button"
              onClick={onToggleColorMode}
              className="h-10 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 text-xs font-semibold transition hover:border-[var(--accent-primary)]"
            >
              {colorMode === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </header>

        <main>
          <section
            className="terminal-page-hero motion-rise mb-6"
            style={{ "--motion-delay": "80ms" } as React.CSSProperties}
          >
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[var(--accent-primary)] text-[var(--palette-seashell)]">
                <IconTerminal2 size={22} />
              </span>
              <div>
                <p className="eyebrow">Local task runner</p>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Campaign terminal</h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              Run the report downloader, retry missing campaign data, or merge workbooks and follow each script’s live output here.
            </p>
          </section>

          <section
            className="panel motion-rise mb-5 grid gap-5 md:grid-cols-2"
            style={{ "--motion-delay": "160ms" } as React.CSSProperties}
          >
            <form onSubmit={(event) => void saveFixedStart(event)}>
              <label htmlFor="fixed-start-date" className="eyebrow block">Download start date</label>
              <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
                The downloader ignores dates before this value. Saving updates FIXED_START in Test_3.py.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  id="fixed-start-date"
                  type="date"
                  required
                  value={fixedStart}
                  disabled={fixedStartLoading || fixedStartSaving}
                  onChange={(event) => {
                    setFixedStart(event.target.value);
                    setFixedStartMessage(null);
                    setFixedStartError(null);
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={fixedStartLoading || fixedStartSaving || !fixedStart || (running && run.action === "download")}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {fixedStartLoading ? "Loading…" : fixedStartSaving ? "Saving…" : "Save start date"}
                </button>
                {fixedStartMessage && <span role="status" className="text-xs text-[var(--text-secondary)]">{fixedStartMessage}</span>}
                {fixedStartError && <span role="alert" className="text-xs text-[var(--accent-highlight)]">{fixedStartError}</span>}
              </div>
            </form>

            <form onSubmit={(event) => void saveRefreshDays(event)}>
              <label htmlFor="refresh-days" className="eyebrow block">Refresh recent data</label>
              <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">
                Choose how many recent days the downloader refreshes. Saving updates REFRESH_DAYS in Test_3.py.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select
                  id="refresh-days"
                  required
                  value={refreshDays}
                  disabled={refreshDaysLoading || refreshDaysSaving}
                  onChange={(event) => {
                    setRefreshDays(event.target.value);
                    setRefreshDaysMessage(null);
                    setRefreshDaysError(null);
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {[1, 2, 3, 5, 7].map((days) => (
                    <option key={days} value={days}>{days} {days === 1 ? "day" : "days"}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={refreshDaysLoading || refreshDaysSaving || !refreshDays || (running && run.action === "download")}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {refreshDaysLoading ? "Loading…" : refreshDaysSaving ? "Saving…" : "Save refresh period"}
                </button>
                {refreshDaysMessage && <span role="status" className="text-xs text-[var(--text-secondary)]">{refreshDaysMessage}</span>}
                {refreshDaysError && <span role="alert" className="text-xs text-[var(--accent-highlight)]">{refreshDaysError}</span>}
              </div>
            </form>
          </section>

          <section className="mb-5 grid gap-4 md:grid-cols-3">
            <form
              className="panel is-interactive motion-rise"
              style={{ "--motion-delay": "240ms" } as React.CSSProperties}
              onSubmit={(event) => {
                event.preventDefault();
                void startRun("download");
              }}
            >
              <p className="eyebrow">Task 01</p>
              <h2 className="mt-2 text-lg font-bold">Download reports</h2>
              <p className="mt-1 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">
                Download the latest Zepto campaign reports. Login details are read from this computer’s local configuration.
              </p>
              <button
                type="submit"
                disabled={Boolean(running) || busyAction !== null}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconTerminal2 size={15} />
                {busyAction === "download" ? "Starting…" : "Run download"}
              </button>
            </form>

            <section
              className="panel is-interactive motion-rise"
              style={{ "--motion-delay": "320ms" } as React.CSSProperties}
            >
              <p className="eyebrow">Task 02</p>
              <h2 className="mt-2 text-lg font-bold">Merge workbooks</h2>
              <p className="mt-1 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">
                Combine the downloaded campaign workbooks into the shared report file.
              </p>
              <button
                type="button"
                disabled={Boolean(running) || busyAction !== null}
                onClick={() => void startRun("merge")}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconTerminal2 size={15} />
                {busyAction === "merge" ? "Starting…" : "Run merge"}
              </button>
            </section>

            <section
              className="panel is-interactive motion-rise"
              style={{ "--motion-delay": "400ms" } as React.CSSProperties}
            >
              <p className="eyebrow">Task 03</p>
              <h2 className="mt-2 text-lg font-bold">Retry missing data</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                Paste the missing rows you want to retry. Leave this blank to run a full scan. Rows are sent to the script when it asks for input.
              </p>
              <label htmlFor="retry-rows-before-run" className="sr-only">Missing report rows to retry</label>
              <textarea
                id="retry-rows-before-run"
                rows={4}
                value={retryRows}
                onChange={(event) => setRetryRows(event.target.value)}
                disabled={Boolean(running) || busyAction !== null}
                className="mt-3 min-h-24 w-full rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                placeholder={"Savlon | SD | 2026-11-10\n(or: Vivel SP 2026-11-11)"}
              />
              <button
                type="button"
                disabled={Boolean(running) || busyAction !== null}
                onClick={() => void startRun("retry")}
                className="mt-3 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconTerminal2 size={15} />
                {busyAction === "retry" ? "Starting…" : retryRows.trim() ? "Retry selected rows" : "Run full scan"}
              </button>
            </section>

            <section
              className="panel is-interactive motion-rise"
              style={{ "--motion-delay": "480ms" } as React.CSSProperties}
            >
              <p className="eyebrow">Task 04</p>
              <h2 className="mt-2 text-lg font-bold">Download product &amp; keyword data</h2>
              <p className="mt-1 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">
                Download product and keyword reports from the campaign files. The script uses its configured start date and may ask for an OTP.
              </p>
              <label htmlFor="product-keyword-start-date" className="mt-3 block text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Start date
              </label>
              <input
                id="product-keyword-start-date"
                type="date"
                required
                value={productKeywordStartDate || fixedStart}
                onChange={(event) => setProductKeywordStartDate(event.target.value)}
                disabled={Boolean(running) || busyAction !== null || fixedStartLoading}
                className="mt-1 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              />
              <button
                type="button"
                disabled={Boolean(running) || busyAction !== null || (!productKeywordStartDate && !fixedStart)}
                onClick={() => void startRun("productKeyword")}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconTerminal2 size={15} />
                {busyAction === "productKeyword" ? "Startingâ€¦" : "Run download"}
              </button>
            </section>

            <section
              className="panel is-interactive motion-rise"
              style={{ "--motion-delay": "560ms" } as React.CSSProperties}
            >
              <p className="eyebrow">Task 05</p>
              <h2 className="mt-2 text-lg font-bold">Merge product &amp; keyword data</h2>
              <p className="mt-1 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">
                Merge the downloaded product and keyword workbooks and build the campaign links workbook.
              </p>
              <button
                type="button"
                disabled={Boolean(running) || busyAction !== null}
                onClick={() => void startRun("keywordMerge")}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconTerminal2 size={15} />
                {busyAction === "keywordMerge" ? "Startingâ€¦" : "Run merge"}
              </button>
            </section>

            <section
              className="lookup-task-card panel is-interactive motion-rise"
              style={{ "--motion-delay": "640ms" } as React.CSSProperties}
            >
              <p className="eyebrow">Task 06</p>
              <h2 className="mt-2 text-lg font-bold">Update campaign lookup</h2>
              <p className="mt-1 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">
                Save mappings for all unmapped campaigns, then apply them together with one campaign report rebuild.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setLookupError(null); setLookupMessage(null); setLookupModalOpen(true); void scanLookup(); }}
                  disabled={Boolean(running) || busyAction !== null || unmappedLoading || !visibleUnmappedCampaigns.length}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <IconDatabasePlus size={15} />
                  {unmappedLoading ? "Scanning…" : visibleUnmappedCampaigns.length ? `Add mapping (${visibleUnmappedCampaigns.length})` : "No unmapped campaigns"}
                </button>
                <button
                  type="button"
                  onClick={() => void applySavedLookups()}
                  disabled={!pendingLookupCampaigns.length || Boolean(running) || busyAction !== null}
                  className="lookup-secondary-button h-10 px-4 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <IconTerminal2 size={15} />
                  {busyAction === "lookupMerge" || (running && run?.action === "lookupMerge") ? "Applying…" : `Apply saved (${pendingLookupCampaigns.length})`}
                </button>
              </div>
              {pendingLookupCampaigns.length > 0 && (
                <p className="lookup-task-message mt-2 text-xs text-[var(--text-secondary)]">
                  {pendingLookupCampaigns.length} saved mapping{pendingLookupCampaigns.length === 1 ? "" : "s"} ready to apply.
                </p>
              )}
              {lookupMessage && <p role="status" className="lookup-task-message mt-3 text-xs text-[var(--text-secondary)]">{lookupMessage}</p>}
            </section>
          </section>

          <section
            className="panel is-interactive motion-rise mb-5 flex flex-wrap items-center justify-between gap-4"
            style={{ "--motion-delay": "480ms" } as React.CSSProperties}
          >
            <div>
              <p className="eyebrow">Campaign workbook</p>
              <h2 className="mt-2 text-lg font-bold">Merged PLA / PCA / SD report</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                Open Merged_PLA_PCA_SD.xlsx on this computer in its default spreadsheet app.
              </p>
              {(workbookMessage || workbookError) && (
                <p role={workbookError ? "alert" : "status"} className={`mt-2 text-xs ${workbookError ? "text-[var(--accent-highlight)]" : "text-[var(--text-secondary)]"}`}>
                  {workbookError ?? workbookMessage}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void openMergedWorkbook()}
              disabled={workbookOpening}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconTerminal2 size={15} />
              {workbookOpening ? "Opening…" : "Open merged workbook"}
            </button>
          </section>

          <section
            className="panel is-interactive motion-rise mb-5 flex flex-wrap items-center justify-between gap-4"
            style={{ "--motion-delay": "520ms" } as React.CSSProperties}
          >
            <div>
              <p className="eyebrow">Product &amp; keyword workbook</p>
              <h2 className="mt-2 text-lg font-bold">Merged product / keyword report</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                Open Merged_PK_SP_SB.xlsx on this computer in its default spreadsheet app.
              </p>
              {(keywordWorkbookMessage || keywordWorkbookError) && (
                <p role={keywordWorkbookError ? "alert" : "status"} className={`mt-2 text-xs ${keywordWorkbookError ? "text-[var(--accent-highlight)]" : "text-[var(--text-secondary)]"}`}>
                  {keywordWorkbookError ?? keywordWorkbookMessage}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void openKeywordWorkbook()}
              disabled={keywordWorkbookOpening}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-bold text-[var(--palette-seashell)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconTerminal2 size={15} />
              {keywordWorkbookOpening ? "Opening…" : "Open merged workbook"}
            </button>
          </section>

          {runnerError && (
            <p role="alert" className="motion-slide-down mb-4 rounded-xl border border-[var(--accent-highlight)]/50 bg-[var(--surface)] px-4 py-3 text-sm text-[var(--accent-highlight)]">
              {runnerError}
            </p>
          )}

          {missingLoginSetup && (
            <p role="alert" className="motion-slide-down mb-4 rounded-xl border border-[var(--accent-highlight)]/50 bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text-primary)]">
              Task 03 could not start because the local Zepto login settings are missing or invalid. Configure the login settings used by local_credentials.py, then run the retry again. Your pasted rows are still here.
            </p>
          )}

          <section
            className="terminal-window motion-rise"
            style={{ "--motion-delay": "560ms" } as React.CSSProperties}
            aria-label="Campaign task output"
          >
            <header className="terminal-window-header">
              <div className="flex items-center gap-2">
                <span className={`terminal-status-dot${running ? " is-running" : run?.status === "failed" ? " is-error" : ""}`} />
                <span className="text-xs font-semibold">{run ? statusLabel(run.status) : "Ready"}</span>
                {run && <span className="terminal-task-name">· {actionLabel(run.action)}</span>}
              </div>
              {running && (
                <button
                  type="button"
                  onClick={() => void stopRun()}
                  disabled={busyAction !== null}
                  className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-highlight)] hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  {busyAction === "stop" ? "Stopping…" : "Stop task"}
                </button>
              )}
            </header>
            <pre ref={outputRef} role="log" aria-live="polite" className="terminal-output">
              {run?.output || "Choose a task above to start. Its output will appear here."}
            </pre>
            {run?.awaitingOtp && running && (
              <form className="terminal-input-row" onSubmit={(event) => void submitOtp(event)}>
                <label htmlFor="campaign-otp" className="text-xs font-semibold">The script is waiting for an OTP</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="campaign-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{4,8}"
                    maxLength={8}
                    required
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))}
                    className="terminal-otp-input"
                    placeholder="4–8 digit code"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--palette-seashell)] disabled:opacity-50"
                  >
                    {busyAction === "otp" ? "Sending…" : "Submit OTP"}
                  </button>
                </div>
              </form>
            )}
            {run?.awaitingRows && running && (
              <form className="terminal-input-row" onSubmit={(event) => void submitOtp(event)}>
                <label htmlFor="retry-rows" className="text-xs font-semibold">
                  Paste missing-data rows to retry, or leave blank for a full scan
                </label>
                <div className="flex flex-wrap gap-2">
                  <textarea
                    id="retry-rows"
                    rows={4}
                    value={retryRows}
                    onChange={(event) => setRetryRows(event.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    placeholder={"Savlon | SD | 2026-11-10 (or: Savlon SD 2026-11-10)"}
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="self-end rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--palette-seashell)] disabled:opacity-50"
                  >
                    {busyAction === "otp" ? "Sending…" : "Submit rows"}
                  </button>
                </div>
              </form>
            )}
            {run?.awaitingInput && running && (
              <form className="terminal-input-row" onSubmit={(event) => void submitTerminalInput(event)}>
                <label htmlFor="terminal-script-input" className="text-xs font-semibold">
                  The script is waiting for input
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="terminal-script-input"
                    type="text"
                    maxLength={500}
                    autoComplete="off"
                    value={terminalInput}
                    onChange={(event) => setTerminalInput(event.currentTarget.value)}
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    placeholder="Enter the response shown in the output"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || !terminalInput.trim()}
                    className="self-end rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--palette-seashell)] disabled:opacity-50"
                  >
                    {busyAction === "input" ? "Sending…" : "Send input"}
                  </button>
                </div>
              </form>
            )}
            {run && !running && (
              <p className="terminal-exit-status">
                {run.status === "completed"
                  ? `Finished successfully${run.finishedAt ? ` at ${new Date(run.finishedAt).toLocaleTimeString()}` : ""}.`
                  : run.status === "cancelled"
                    ? "The task was stopped."
                    : `The task exited with code ${run.exitCode ?? "unknown"}. See the output above for details.`}
              </p>
            )}
          </section>

          <p className="mt-3 text-[10px] leading-5 text-[var(--text-secondary)]">
            Tasks run only on this computer. The dashboard does not collect or transmit your account password.
          </p>
        </main>
      </div>
    </div>
  );
}

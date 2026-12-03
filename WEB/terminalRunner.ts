import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";

type RunAction = "download" | "merge" | "retry" | "productKeyword" | "keywordMerge" | "lookupMerge" | "login" | "mom";
type RunStatus = "running" | "completed" | "failed" | "cancelled";
type RunState = {
  action: RunAction;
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
  averageItemDurationMs: number | null;
  averageItemDurationCount: number;
  estimatedRemainingMs: number | null;
  queuedCount: number | null;
  processedCount: number;
  completedCount: number;
  downloadedCount: number;
};

const scriptDirectory = fileURLToPath(new URL("../ITC_Zepto_test_1/Z_Test_3/", import.meta.url));
const scriptByAction: Record<RunAction, string> = {
  download: "Test_3.py",
  merge: "mearging_code_test3.py",
  retry: "Missing_test_3.py",
  productKeyword: "Product_KW_3.py",
  keywordMerge: "mearge_PD_KW.py",
  lookupMerge: "mearging_code_test3.py",
  login: "Missing_test_3.py",
  mom: "MOM/zepto_mom.py",
};
const monthOnMonthBrandCodes = new Set(["ALL", "S", "V", "E", "F", "N", "D"]);
const monthOnMonthAdTypeCodes = new Set(["ALL", "SP", "SB", "SD"]);
const monthOnMonthDataTypeCodes = new Set(["ALL", "BOTH", "PRODUCT", "KEYWORD", "CAMPAIGN"]);
const fixedStartScript = `${scriptDirectory}${scriptByAction.download}`;
const mergedWorkbookPath = `${scriptDirectory}Merged_PLA_PCA_SD.xlsx`;
const keywordWorkbookPath = `${scriptDirectory}Merged_PK_SP_SB.xlsx`;
const keywordProductWorkbookPath = keywordWorkbookPath;
const monthOnMonthWorkbookPath = fileURLToPath(new URL("../ITC_Zepto_test_1/Z_Test_3/MOM/Merged_PK_SP_SB.xlsx", import.meta.url));
const monthOnMonthScriptPath = join(scriptDirectory, scriptByAction.mom);
const monthOnMonthScriptArgument = scriptByAction.mom;
const zeptoProfileDirectory = join(homedir(), "zepto-dashboard-profile");
const displayWorkbookPath = fileURLToPath(new URL("../ITC_Zepto_test_1/Merged_PLA_PCA_SD.xlsx", import.meta.url));
const dashboardProjectDirectory = fileURLToPath(new URL(".", import.meta.url));
const dashboardDataScript = fileURLToPath(new URL("./scripts/build_dashboard_data.py", import.meta.url));
const lookupUpdateScript = fileURLToPath(new URL("../ITC_Zepto_test_1/Z_Test_3/update_lookup.py", import.meta.url));
const unmappedScanScript = fileURLToPath(new URL("../ITC_Zepto_test_1/Z_Test_3/scan_unmapped.py", import.meta.url));
const dashboardMetricsPath = fileURLToPath(new URL("./public/data/metrics.json", import.meta.url));
const dashboardCampaignsPath = fileURLToPath(new URL("./public/data/campaigns.json", import.meta.url));
const dashboardProductReportPath = fileURLToPath(new URL("./public/data/product-report.json", import.meta.url));
const dashboardKeywordReportPath = fileURLToPath(new URL("./public/data/keyword-report.json", import.meta.url));
const dashboardMonthOnMonthPath = fileURLToPath(new URL("./public/data/month-on-month.json", import.meta.url));
const campaignConfirmationsPath = `${scriptDirectory}campaign-confirmations.txt`;
const localDataDirectory = join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "Dentsu", "Zepto");
const dashboardPreferencesPath = join(localDataDirectory, "dashboard-preferences.json");
const taskDurationHistoryPath = join(localDataDirectory, "task-duration-history.json");
const maximumOutputLength = 100_000;
const maximumDataBuildOutputLength = 20_000;
const fixedStartAssignment = /^([ \t]*FIXED_START[ \t]*=[ \t]*date\()(\d{4}),[ \t]*(\d{1,2}),[ \t]*(\d{1,2})(\)[^\r\n]*)$/gm;
const refreshDaysAssignment = /^([ \t]*REFRESH_DAYS[ \t]*=[ \t]*)(\d+)([^\r\n]*)$/gm;
const allowedRefreshDays = [1, 2, 3, 5, 7] as const;
const timedTaskActions: RunAction[] = ["download", "merge", "retry", "productKeyword", "keywordMerge", "mom"];

type TaskDurationRecord = {
  action: RunAction;
  durationMs: number;
  completedAt: string;
  queuedCount: number | null;
  completedCount?: number;
  downloadedCount?: number;
  itemDurationsMs?: number[];
  status?: RunStatus;
};

async function readTaskDurationHistory(): Promise<TaskDurationRecord[]> {
  try {
    const parsed: unknown = JSON.parse(await readFile(taskDurationHistoryPath, "utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is TaskDurationRecord =>
      isRecord(entry) &&
      typeof entry.action === "string" && timedTaskActions.includes(entry.action as RunAction) &&
      typeof entry.durationMs === "number" && Number.isFinite(entry.durationMs) &&
      typeof entry.completedAt === "string" &&
      (entry.queuedCount === null || typeof entry.queuedCount === "number"),
    );
  } catch {
    return [];
  }
}

async function averageTaskDuration(action: RunAction): Promise<number | null> {
  if (!timedTaskActions.includes(action)) return null;
  const history = (await readTaskDurationHistory())
    .filter((entry) => entry.action === action && (entry.status === undefined || entry.status === "completed"))
    .slice(-30);
  if (!history.length) return null;
  return Math.round(history.reduce((total, entry) => total + entry.durationMs, 0) / history.length);
}

async function averageTaskItemDuration(action: RunAction): Promise<{ averageMs: number | null; count: number }> {
  if (!["download", "productKeyword", "retry", "mom"].includes(action)) return { averageMs: null, count: 0 };
  const records = (await readTaskDurationHistory()).filter((entry) => entry.action === action).slice(-30);
  const samples = records.flatMap((entry) => {
    const measured = entry.itemDurationsMs?.filter((value) => Number.isFinite(value) && value >= 0) ?? [];
    if (measured.length) return measured;
    const divisor = entry.downloadedCount && entry.downloadedCount > 0
      ? entry.downloadedCount
      : entry.queuedCount;
    return divisor && divisor > 0 ? [entry.durationMs / divisor] : [];
  });
  if (!samples.length) return { averageMs: null, count: 0 };
  return {
    averageMs: Math.round(samples.reduce((total, value) => total + value, 0) / samples.length),
    count: samples.length,
  };
}

async function recordTaskDuration(record: TaskDurationRecord): Promise<number> {
  const history = await readTaskDurationHistory();
  const updated = [...history, record].slice(-300);
  await mkdir(localDataDirectory, { recursive: true });
  const temporaryPath = `${taskDurationHistoryPath}.${process.pid}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(updated, null, 2)}\n`, "utf8");
  await rename(temporaryPath, taskDurationHistoryPath);
  const average = await averageTaskDuration(record.action);
  return average ?? record.durationMs;
}

function findChromeExecutable(): string | null {
  const candidates = [
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe") : null,
    process.env.ProgramFiles ? join(process.env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe") : null,
    process.env["ProgramFiles(x86)"] ? join(process.env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe") : null,
  ];
  return candidates.find((candidate): candidate is string => candidate !== null && existsSync(candidate)) ?? null;
}

function runPowerShell(script: string, environment: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
        env: environment,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      reject(error);
      return;
    }

    let output = "";
    let errorOutput = "";
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("Timed out while replacing the previous MOM process."));
    }, 15_000);
    child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
    child.stderr?.on("data", (chunk: Buffer) => { errorOutput += chunk.toString("utf8"); });
    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    child.once("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (code === 0) resolve(output);
      else reject(new Error(errorOutput.trim() || `PowerShell exited with code ${code}.`));
    });
  });
}

async function stopMonthOnMonthProcessTrees(rootProcessId?: number): Promise<number[]> {
  if (process.platform !== "win32") {
    throw new Error("Replacing a MOM run is only supported on Windows.");
  }

  const script = String.raw`
$allProcesses = @(Get-CimInstance -ClassName Win32_Process)
$scriptPath = [System.IO.Path]::GetFullPath($env:ZEPTO_MOM_SCRIPT_PATH)
$escapedScriptPath = [regex]::Escape($scriptPath)
$escapedRelativeScriptPath = [regex]::Escape($env:ZEPTO_MOM_RELATIVE_SCRIPT_PATH) -replace '/', '[\\/]'
$scriptPattern = '(?i)(?:(?:"' + $escapedScriptPath + '"|' + $escapedScriptPath + ')(?=\s|$)|(?:^|\s)(?:"' + $escapedRelativeScriptPath + '"|' + $escapedRelativeScriptPath + ')(?=\s|$))'
$isMomProcess = {
    param($candidate)
    $candidate.Name -match '^(python|pythonw)\.exe$' -and
        $candidate.CommandLine -and
        [regex]::IsMatch($candidate.CommandLine, $scriptPattern)
}

if ($env:ZEPTO_MOM_ROOT_PID) {
    $requestedRootId = [int]$env:ZEPTO_MOM_ROOT_PID
    $requestedRoot = $allProcesses | Where-Object { $_.ProcessId -eq $requestedRootId } | Select-Object -First 1
    if ($requestedRoot -and -not (& $isMomProcess $requestedRoot)) {
        [Console]::Error.WriteLine("The selected process is not running the MOM downloader.")
        exit 2
    }
    $roots = if ($requestedRoot) { @($requestedRoot) } else { @() }
} else {
    $roots = @($allProcesses | Where-Object { & $isMomProcess $_ })
}

if ($roots.Count -eq 0) { exit 0 }

$stoppedProcessIds = New-Object 'System.Collections.Generic.List[int]'
foreach ($root in $roots) {
    $targetIds = @{}
    $targetIds[[string]$root.ProcessId] = $true
    $changed = $true
    while ($changed) {
        $changed = $false
        foreach ($candidate in $allProcesses) {
            $candidateId = [string]$candidate.ProcessId
            $parentId = [string]$candidate.ParentProcessId
            if ($targetIds.ContainsKey($parentId) -and -not $targetIds.ContainsKey($candidateId)) {
                $targetIds[$candidateId] = $true
                $changed = $true
            }
        }
    }
    $tree = @(
        $allProcesses |
            Where-Object { $targetIds.ContainsKey([string]$_.ProcessId) } |
            Sort-Object CreationDate -Descending
    )
    foreach ($target in $tree) {
        $targetId = [int]$target.ProcessId
        Stop-Process -Id $targetId -Force -ErrorAction SilentlyContinue
        if (-not $stoppedProcessIds.Contains($targetId)) {
            [void]$stoppedProcessIds.Add($targetId)
        }
    }
}

Start-Sleep -Milliseconds 250
$remainingProcesses = @(Get-CimInstance -ClassName Win32_Process | Where-Object {
    if ($env:ZEPTO_MOM_ROOT_PID) {
        $_.ProcessId -eq [int]$env:ZEPTO_MOM_ROOT_PID -and (& $isMomProcess $_)
    } else {
        & $isMomProcess $_
    }
})
if ($remainingProcesses.Count -gt 0) {
    $remainingIds = ($remainingProcesses | ForEach-Object { $_.ProcessId }) -join ', '
    [Console]::Error.WriteLine("Could not stop MOM process(es): $remainingIds")
    exit 1
}

$stoppedProcessIds | Sort-Object -Unique | ForEach-Object { [Console]::WriteLine([string]$_) }
`;
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    ZEPTO_MOM_SCRIPT_PATH: monthOnMonthScriptPath,
    ZEPTO_MOM_RELATIVE_SCRIPT_PATH: monthOnMonthScriptArgument,
    ZEPTO_MOM_ROOT_PID: rootProcessId === undefined ? "" : String(rootProcessId),
  };
  const output = await runPowerShell(script, environment);
  const processIds = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^\d+$/.test(line))
    .map(Number)
    .filter((processId) => Number.isSafeInteger(processId) && processId > 0);
  return [...new Set(processIds)];
}

function waitForChildClose(child: ChildProcessWithoutNullStreams, timeoutMs = 15_000): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onClose = () => {
      clearTimeout(timeout);
      resolve();
    };
    const timeout = setTimeout(() => {
      child.removeListener("close", onClose);
      reject(new Error("The previous MOM process did not finish shutting down."));
    }, timeoutMs);
    child.once("close", onClose);
  });
}

function focusAuthenticatedChromeWindow(): void {
  const focusScript = [
    "$processes = Get-CimInstance Win32_Process -Filter \"Name = 'chrome.exe'\" | Where-Object { $_.CommandLine -like '*zepto-dashboard-profile*' }",
    "$type = 'using System; using System.Runtime.InteropServices; public static class ZeptoWindow { [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow); [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr hWnd); }'; Add-Type -TypeDefinition $type",
    "foreach ($item in $processes) { $window = Get-Process -Id $item.ProcessId -ErrorAction SilentlyContinue; if ($window -and $window.MainWindowHandle -ne 0) { [ZeptoWindow]::ShowWindow($window.MainWindowHandle, 5) | Out-Null; [ZeptoWindow]::SetForegroundWindow($window.MainWindowHandle) | Out-Null; break } }",
  ].join("; ");
  const focuser = spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", focusScript], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  focuser.unref();
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= daysInMonth[month - 1];
}

function isValidYearMonth(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
}

function formatPythonDate(year: string, month: string, day: string): string {
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

async function readFixedStart(): Promise<string> {
  const source = await readFile(fixedStartScript, "utf8");
  const assignments = [...source.matchAll(fixedStartAssignment)];
  if (assignments.length !== 1) {
    throw new Error("Expected exactly one FIXED_START date in Test_3.py.");
  }

  const [, , year, month, day] = assignments[0];
  const value = formatPythonDate(year, month, day);
  if (!isValidIsoDate(value)) {
    throw new Error("Test_3.py contains an invalid FIXED_START date.");
  }
  return value;
}

async function writeFixedStart(value: string): Promise<void> {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match || !isValidIsoDate(value)) {
    throw new Error("Enter a valid date.");
  }

  const source = await readFile(fixedStartScript, "utf8");
  const assignments = [...source.matchAll(fixedStartAssignment)];
  if (assignments.length !== 1) {
    throw new Error("Expected exactly one FIXED_START date in Test_3.py.");
  }

  const updatedSource = source.replace(
    fixedStartAssignment,
    (_line, prefix: string, _year: string, _month: string, _day: string, end: string) =>
      `${prefix}${Number(match[1])}, ${Number(match[2])}, ${Number(match[3])}${end}`,
  );
  await writeFile(fixedStartScript, updatedSource, "utf8");
}

async function readRefreshDays(): Promise<number> {
  const source = await readFile(fixedStartScript, "utf8");
  const assignments = [...source.matchAll(refreshDaysAssignment)];
  if (assignments.length !== 1) {
    throw new Error("Expected exactly one REFRESH_DAYS setting in Test_3.py.");
  }

  const value = Number(assignments[0][2]);
  if (!allowedRefreshDays.some((days) => days === value)) {
    throw new Error("Test_3.py contains an unsupported REFRESH_DAYS value.");
  }
  return value;
}

async function writeRefreshDays(value: number): Promise<void> {
  if (!allowedRefreshDays.some((days) => days === value)) {
    throw new Error("Choose a refresh period of 1, 2, 3, 5, or 7 days.");
  }

  const source = await readFile(fixedStartScript, "utf8");
  const assignments = [...source.matchAll(refreshDaysAssignment)];
  if (assignments.length !== 1) {
    throw new Error("Expected exactly one REFRESH_DAYS setting in Test_3.py.");
  }

  const updatedSource = source.replace(
    refreshDaysAssignment,
    (_line, prefix: string, _previousValue: string, suffix: string) => `${prefix}${value}${suffix}`,
  );
  await writeFile(fixedStartScript, updatedSource, "utf8");
}

function isLoopbackAddress(address: string | undefined): boolean {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

function isLocalHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  try {
    const hostname = new URL(`http://${hostHeader}`).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
  } catch {
    return false;
  }
}

function isLocalOrigin(origin: string): boolean {
  try {
    return isLocalHost(new URL(origin).host);
  } catch {
    return false;
  }
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(value));
}

function readJsonBody(request: IncomingMessage, maximumSize = 4096): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
      if (body.length > maximumSize) {
        request.destroy();
        reject(new Error("Request body is too large."));
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

type DashboardPreferenceEvent = { timestamp: string; category: string; description: string };
type SavedDashboardState = {
  version: 1;
  updatedAt: string;
  preferences: Record<string, unknown>;
  events: DashboardPreferenceEvent[];
};

async function readDashboardState(): Promise<SavedDashboardState | null> {
  let contents: string;
  try {
    contents = await readFile(dashboardPreferencesPath, "utf8");
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }

  const parsed: unknown = JSON.parse(contents);
  if (
    !isRecord(parsed) ||
    parsed.version !== 1 ||
    typeof parsed.updatedAt !== "string" ||
    !isRecord(parsed.preferences) ||
    !Array.isArray(parsed.events) ||
    !parsed.events.every((event) =>
      isRecord(event) &&
      typeof event.timestamp === "string" &&
      !Number.isNaN(Date.parse(event.timestamp)) &&
      typeof event.category === "string" &&
      event.category.length <= 80 &&
      typeof event.description === "string" &&
      event.description.length <= 500,
    )
  ) {
    throw new Error("The saved dashboard preferences file has an invalid format.");
  }
  return parsed as SavedDashboardState;
}

async function writeDashboardState(
  preferences: Record<string, unknown>,
  event?: { category: string; description: string },
): Promise<SavedDashboardState> {
  const serializedPreferences = JSON.stringify(preferences);
  if (serializedPreferences.length > 500_000) {
    throw new Error("Dashboard preferences are too large to save.");
  }
  const previous = await readDashboardState();
  const events = previous?.events ?? [];
  if (event) {
    events.push({ timestamp: new Date().toISOString(), ...event });
  }
  const next: SavedDashboardState = {
    version: 1,
    updatedAt: new Date().toISOString(),
    preferences,
    events: events.slice(-500),
  };
  await mkdir(dirname(dashboardPreferencesPath), { recursive: true });
  const temporaryPath = `${dashboardPreferencesPath}.${process.pid}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await rename(temporaryPath, dashboardPreferencesPath);
  return next;
}

export function terminalRunnerPlugin(): Plugin {
  let runState: RunState | null = null;
  let childProcess: ChildProcessWithoutNullStreams | null = null;
  let stopRequested = false;
  let runStartInProgress = false;
  let pendingRetryRows: string | null = null;
  let dashboardDataStatus: { state: "checking" | "building" | "ready" | "error"; version: string | null; error: string | null } = {
    state: "checking",
    version: null,
    error: null,
  };
  let lastWorkbookFingerprint: string | null = null;
  let dataBuildInProgress = false;
  let dataCheckTimer: NodeJS.Timeout | null = null;
  let preferenceWriteQueue: Promise<void> = Promise.resolve();

  const rebuildDashboardData = async (): Promise<string> => new Promise((resolve, reject) => {
    let output = "";
    const append = (chunk: Buffer) => {
      output = (output + chunk.toString("utf8")).slice(-maximumDataBuildOutputLength);
    };
    let builder: ChildProcessWithoutNullStreams;
    try {
      builder = spawn(process.env.PYTHON || "python", ["-u", dashboardDataScript], {
        cwd: dashboardProjectDirectory,
        env: process.env,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      builder.stdin.end();
    } catch (error) {
      reject(error);
      return;
    }
    builder.stdout.on("data", append);
    builder.stderr.on("data", append);
    builder.once("error", reject);
    builder.once("close", (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`Dashboard data generation exited with code ${code}.${output ? `\n${output}` : ""}`));
    });
  });

  const updateLookup = async (values: Record<string, string>): Promise<string> => new Promise((resolve, reject) => {
    const args = [
      "-u", lookupUpdateScript,
      "--campaign", values.campaign,
      "--category", values.category,
      "--city", values.city,
      "--bcg", values.bcg,
      "--match-type", values.matchType,
      "--pca", values.pca,
    ];
    let output = "";
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(process.env.PYTHON || "python", args, {
        cwd: scriptDirectory,
        env: process.env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      reject(error);
      return;
    }
    child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
    child.stderr?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve(output.trim() || "Lookup saved.");
      else reject(new Error(output.trim() || `Lookup update exited with code ${code}.`));
    });
  });

  const scanUnmapped = async (): Promise<unknown> => new Promise((resolve, reject) => {
    let output = "";
    const child = spawn(process.env.PYTHON || "python", ["-u", unmappedScanScript], {
      cwd: scriptDirectory,
      env: process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
    child.stderr?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) {
        reject(new Error(output.trim() || `Unmapped scan exited with code ${code}.`));
        return;
      }
      try {
        const parsed: unknown = JSON.parse(output);
        if (!isRecord(parsed) || !Array.isArray(parsed.unmapped) || !isRecord(parsed.options)) {
          throw new Error("The unmapped scan returned an invalid result.");
        }
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    });
  });

  const refreshDashboardData = async (logger?: { error: (message: string) => void }): Promise<void> => {
    if (dataBuildInProgress) return;
    dataBuildInProgress = true;
    try {
      const [workbook, displayWorkbook, keywordProductWorkbook, monthOnMonthWorkbook] = await Promise.all([
        stat(mergedWorkbookPath),
        stat(displayWorkbookPath),
        stat(keywordProductWorkbookPath),
        stat(monthOnMonthWorkbookPath),
      ]);
      const sourceTimestamp = Math.max(
        workbook.mtimeMs,
        displayWorkbook.mtimeMs,
        keywordProductWorkbook.mtimeMs,
        monthOnMonthWorkbook.mtimeMs,
      );
      const fingerprint = `${workbook.size}:${workbook.mtimeMs}|${displayWorkbook.size}:${displayWorkbook.mtimeMs}|${keywordProductWorkbook.size}:${keywordProductWorkbook.mtimeMs}|${monthOnMonthWorkbook.size}:${monthOnMonthWorkbook.mtimeMs}`;
      if (fingerprint === lastWorkbookFingerprint && dashboardDataStatus.state === "ready") return;
      lastWorkbookFingerprint = fingerprint;

      const generatedFiles = await Promise.all([
        stat(dashboardMetricsPath),
        stat(dashboardCampaignsPath),
        stat(dashboardProductReportPath),
        stat(dashboardKeywordReportPath),
        stat(dashboardMonthOnMonthPath),
      ]);
      if (generatedFiles.every((file) => file.mtimeMs >= sourceTimestamp)) {
        dashboardDataStatus = { state: "ready", version: fingerprint, error: null };
        return;
      }

      dashboardDataStatus = { state: "building", version: dashboardDataStatus.version, error: null };
      await rebuildDashboardData();
      const [latestWorkbook, latestDisplayWorkbook, latestKeywordProductWorkbook, latestMonthOnMonthWorkbook] = await Promise.all([
        stat(mergedWorkbookPath),
        stat(displayWorkbookPath),
        stat(keywordProductWorkbookPath),
        stat(monthOnMonthWorkbookPath),
      ]);
      if (
        latestWorkbook.size !== workbook.size ||
        latestWorkbook.mtimeMs !== workbook.mtimeMs ||
        latestDisplayWorkbook.size !== displayWorkbook.size ||
        latestDisplayWorkbook.mtimeMs !== displayWorkbook.mtimeMs ||
        latestKeywordProductWorkbook.size !== keywordProductWorkbook.size ||
        latestKeywordProductWorkbook.mtimeMs !== keywordProductWorkbook.mtimeMs ||
        latestMonthOnMonthWorkbook.size !== monthOnMonthWorkbook.size ||
        latestMonthOnMonthWorkbook.mtimeMs !== monthOnMonthWorkbook.mtimeMs
      ) {
        lastWorkbookFingerprint = null;
        dashboardDataStatus = { state: "checking", version: dashboardDataStatus.version, error: null };
        return;
      }
      const refreshedFiles = await Promise.all([
        stat(dashboardMetricsPath),
        stat(dashboardCampaignsPath),
        stat(dashboardProductReportPath),
        stat(dashboardKeywordReportPath),
        stat(dashboardMonthOnMonthPath),
      ]);
      const latestSourceTimestamp = Math.max(
        latestWorkbook.mtimeMs,
        latestDisplayWorkbook.mtimeMs,
        latestKeywordProductWorkbook.mtimeMs,
        latestMonthOnMonthWorkbook.mtimeMs,
      );
      if (refreshedFiles.some((file) => file.mtimeMs < latestSourceTimestamp)) {
        throw new Error("Generated dashboard data is older than a source workbook.");
      }
      dashboardDataStatus = { state: "ready", version: fingerprint, error: null };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not generate dashboard data.";
      dashboardDataStatus = { state: "error", version: dashboardDataStatus.version, error: message };
      logger?.error(`Could not sync dashboard data from the merged workbook: ${message}`);
    } finally {
      dataBuildInProgress = false;
    }
  };

  const appendOutput = (text: string) => {
    if (!runState) return;
    runState.output = (runState.output + text).slice(-maximumOutputLength);
    runState.output = runState.output.replace(/(OTP\s+(?:selected(?:\s+at\s+timeout)?|code)\s*[:=]\s*)\d{4,8}/gi, "$1[redacted]");
    const queued = runState.output.match(/Pre-Flight Complete:\s*(\d+)\s+items? queued|Pre-flight complete:\s*(\d+)\s+Product\/Keyword item\(s\) queued|Successfully parsed\s+(\d+)\s+targeted job\(s\)|Pre-flight complete:\s*(\d+)\s+monthly report\(s\) queued/i);
    if (queued) runState.queuedCount = Number(queued[1] ?? queued[2] ?? queued[3] ?? queued[4]);
    const fetchingLines = runState.output.match(/^.*\bFetching\b.*$/gm);
    if (fetchingLines?.length) {
      runState.processedCount = runState.queuedCount === null
        ? fetchingLines.length
        : Math.min(fetchingLines.length, runState.queuedCount);
    }
    const savedLines = runState.output.match(/Successfully Saved:/gi)?.length ?? 0;
    const downloadedSummary = runState.output.match(/Downloaded\s*:\s*(\d+)/i);
    runState.completedCount = savedLines;
    runState.downloadedCount = downloadedSummary ? Number(downloadedSummary[1]) : savedLines;
    const measuredItems = runState.downloadedCount > 0 ? runState.downloadedCount : runState.processedCount;
    if (measuredItems > 0) {
      const elapsedMs = Math.max(0, Date.now() - Date.parse(runState.startedAt));
      runState.averageItemDurationMs = Math.round(elapsedMs / measuredItems);
      runState.estimatedRemainingMs = runState.queuedCount === null
        ? null
        : Math.max(0, (runState.queuedCount - runState.downloadedCount) * runState.averageItemDurationMs);
    }
    const lastOtpPrompt = Math.max(
      runState.output.lastIndexOf("[ACTION REQUIRED] Enter the OTP"),
      runState.output.lastIndexOf("Re-enter OTP"),
    );
    runState.awaitingOtp = lastOtpPrompt > runState.output.lastIndexOf("[OTP submitted]");
    const lastInputPrompt = Math.max(
      runState.output.lastIndexOf("Enter START year (for example 2026):"),
      runState.output.lastIndexOf("Enter START month number 1-12 (for example 4 for April):"),
      runState.output.lastIndexOf("Enter number:"),
    );
    runState.awaitingInput =
      runState.action === "mom" &&
      !runState.awaitingOtp &&
      lastInputPrompt > runState.output.lastIndexOf("[Input submitted]");
    runState.awaitingRows =
      runState.action === "retry" &&
      runState.output.lastIndexOf("PASTE TERMINAL LOG ROWS BELOW") >
        runState.output.lastIndexOf("[CONFIRMATION]");

    if (runState.awaitingRows && pendingRetryRows !== null && childProcess?.stdin.writable) {
      childProcess.stdin.write(`${pendingRetryRows.replace(/\r\n/g, "\n").replace(/\n+$/, "")}\n\n`);
      pendingRetryRows = null;
      runState.awaitingRows = false;
      runState.output = (runState.output + "[Retry rows submitted]\n").slice(-maximumOutputLength);
    }
  };

  const handleRequest = async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const requestUrl = new URL(request.url ?? "/", "http://localhost");
    const isDashboardDataStatusRequest = requestUrl.pathname === "/api/dashboard/data-status";
    const isDashboardPreferencesRequest = requestUrl.pathname === "/api/dashboard/preferences";
    const isMonthOnMonthDownloadRequest = requestUrl.pathname === "/api/mom/download";
    if (
      !requestUrl.pathname.startsWith("/api/terminal") &&
      !isDashboardDataStatusRequest &&
      !isDashboardPreferencesRequest &&
      !isMonthOnMonthDownloadRequest
    ) {
      next();
      return;
    }

    if (
      !isDashboardDataStatusRequest &&
      (!isLoopbackAddress(request.socket.remoteAddress) || !isLocalHost(request.headers.host))
    ) {
      sendJson(response, 403, { error: "The local terminal is available only from this computer." });
      return;
    }
    const origin = request.headers.origin;
    if (!isDashboardDataStatusRequest && origin && !isLocalOrigin(origin)) {
      sendJson(response, 403, { error: "Cross-origin terminal requests are not allowed." });
      return;
    }

    if (isDashboardDataStatusRequest && request.method === "GET") {
      sendJson(response, 200, dashboardDataStatus);
      return;
    }

    if (isDashboardPreferencesRequest && request.method === "GET") {
      try {
        const state = await readDashboardState();
        sendJson(response, 200, state ?? { version: 1, updatedAt: null, preferences: null, events: [] });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not read dashboard preferences: ${error.message}` : "Could not read dashboard preferences.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/state" && request.method === "GET") {
      sendJson(response, 200, { run: runState });
      return;
    }

    if (requestUrl.pathname === "/api/terminal/fixed-start" && request.method === "GET") {
      try {
        sendJson(response, 200, { fixedStart: await readFixedStart() });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : "Could not read FIXED_START from Test_3.py.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/refresh-days" && request.method === "GET") {
      try {
        sendJson(response, 200, { refreshDays: await readRefreshDays() });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : "Could not read REFRESH_DAYS from Test_3.py.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/unmapped" && request.method === "GET") {
      try {
        sendJson(response, 200, await scanUnmapped());
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not scan unmapped campaigns: ${error.message}` : "Could not scan unmapped campaigns.",
        });
      }
      return;
    }

    if (isMonthOnMonthDownloadRequest && request.method === "GET") {
      try {
        const workbook = await readFile(monthOnMonthWorkbookPath);
        response.writeHead(200, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="Merged_PK_SP_SB.xlsx"',
          "Content-Length": workbook.byteLength,
          "Cache-Control": "no-store",
        });
        response.end(workbook);
      } catch (error) {
        const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
        sendJson(response, missing ? 404 : 500, {
          error: missing
            ? `Month-on-month workbook not found: ${monthOnMonthWorkbookPath}`
            : `Could not read the month-on-month workbook: ${error instanceof Error ? error.message : "unknown error"}`,
        });
      }
      return;
    }

    if (request.method !== "POST") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }

    let body: unknown;
    try {
      body = await readJsonBody(request, isDashboardPreferencesRequest ? 600_000 : 4096);
    } catch (error) {
      if (!response.destroyed) {
        sendJson(response, 400, { error: error instanceof Error ? error.message : "Could not read request body." });
      }
      return;
    }

    if (isDashboardPreferencesRequest) {
      if (
        !isRecord(body) ||
        !isRecord(body.preferences) ||
        (body.event !== undefined && (
          !isRecord(body.event) ||
          typeof body.event.category !== "string" ||
          body.event.category.length > 80 ||
          typeof body.event.description !== "string" ||
          body.event.description.length > 500
        ))
      ) {
        sendJson(response, 400, { error: "Dashboard preferences or activity details are invalid." });
        return;
      }
      try {
        const pendingWrite = preferenceWriteQueue.then(() => writeDashboardState(
          body.preferences as Record<string, unknown>,
          body.event as { category: string; description: string } | undefined,
        ));
        preferenceWriteQueue = pendingWrite.then(() => undefined, () => undefined);
        const state = await pendingWrite;
        sendJson(response, 200, { updatedAt: state.updatedAt, events: state.events });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not save dashboard preferences: ${error.message}` : "Could not save dashboard preferences.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/fixed-start") {
      if (!isRecord(body) || typeof body.fixedStart !== "string" || !isValidIsoDate(body.fixedStart)) {
        sendJson(response, 400, { error: "Enter a valid date in YYYY-MM-DD format." });
        return;
      }
      if (runState?.action === "download" && runState.status === "running") {
        sendJson(response, 409, { error: "Stop the download task before changing its start date." });
        return;
      }

      try {
        await writeFixedStart(body.fixedStart);
        sendJson(response, 200, { fixedStart: body.fixedStart });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : "Could not save FIXED_START to Test_3.py.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/refresh-days") {
      if (
        !isRecord(body) ||
        typeof body.refreshDays !== "number" ||
        !allowedRefreshDays.some((days) => days === body.refreshDays)
      ) {
        sendJson(response, 400, { error: "Choose a refresh period of 1, 2, 3, 5, or 7 days." });
        return;
      }
      if (runState?.action === "download" && runState.status === "running") {
        sendJson(response, 409, { error: "Stop the download task before changing its refresh period." });
        return;
      }

      try {
        await writeRefreshDays(body.refreshDays);
        sendJson(response, 200, { refreshDays: body.refreshDays });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : "Could not save REFRESH_DAYS to Test_3.py.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/open-workbook") {
      if (!existsSync(mergedWorkbookPath)) {
        sendJson(response, 404, { error: "The merged workbook was not found in the campaign folder." });
        return;
      }

      try {
        const opener = spawn("explorer.exe", [mergedWorkbookPath], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        opener.once("error", (error) => {
          if (!response.headersSent) {
            sendJson(response, 500, { error: `Could not open the workbook: ${error.message}` });
          }
        });
        opener.once("spawn", () => {
          opener.unref();
          setTimeout(focusAuthenticatedChromeWindow, 700);
          if (!response.headersSent) {
            sendJson(response, 200, { message: "Opened the merged workbook in your default spreadsheet app." });
          }
        });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not open the workbook: ${error.message}` : "Could not open the workbook.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/open-keyword-workbook") {
      if (!existsSync(keywordWorkbookPath)) {
        sendJson(response, 404, { error: "The product and keyword workbook was not found in the campaign folder." });
        return;
      }

      try {
        const opener = spawn("explorer.exe", [keywordWorkbookPath], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        opener.once("error", (error) => {
          if (!response.headersSent) {
            sendJson(response, 500, { error: `Could not open the product and keyword workbook: ${error.message}` });
          }
        });
        opener.once("spawn", () => {
          opener.unref();
          if (!response.headersSent) {
            sendJson(response, 200, { message: "Opened the product and keyword workbook in your default spreadsheet app." });
          }
        });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not open the product and keyword workbook: ${error.message}` : "Could not open the product and keyword workbook.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/open-campaign") {
      if (!isRecord(body) || typeof body.url !== "string") {
        sendJson(response, 400, { error: "A campaign URL is required." });
        return;
      }

      let campaignUrl: URL;
      try {
        campaignUrl = new URL(body.url);
      } catch {
        sendJson(response, 400, { error: "The campaign URL is invalid." });
        return;
      }
      if (
        campaignUrl.origin !== "https://brands.zepto.co.in" ||
        !campaignUrl.pathname.startsWith("/ads/campaign-management/edit/")
      ) {
        sendJson(response, 400, { error: "Only Zepto campaign edit links can be opened." });
        return;
      }

      const chromeExecutable = findChromeExecutable();
      if (!chromeExecutable) {
        sendJson(response, 500, { error: "Google Chrome could not be found on this computer." });
        return;
      }

      try {
        const opener = spawn(chromeExecutable, [
          `--user-data-dir=${zeptoProfileDirectory}`,
          "--new-window",
          "--start-maximized",
          campaignUrl.toString(),
        ], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        opener.once("error", (error) => {
          if (!response.headersSent) {
            sendJson(response, 500, { error: `Could not open the campaign in Chrome: ${error.message}` });
          }
        });
        opener.once("spawn", () => {
          opener.unref();
          if (!response.headersSent) {
            sendJson(response, 200, { message: "Opened the campaign in the authenticated Zepto Chrome profile." });
          }
        });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not open the campaign: ${error.message}` : "Could not open the campaign.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/campaign-confirmations") {
      if (!isRecord(body) || !isRecord(body.confirmations)) {
        sendJson(response, 400, { error: "Campaign confirmation data must be an object." });
        return;
      }

      const entries = Object.entries(body.confirmations);
      if (
        entries.length > 10_000 ||
        entries.some(([id, savedAt]) =>
          id.length > 500 ||
          typeof savedAt !== "string" ||
          Number.isNaN(Date.parse(savedAt)),
        )
      ) {
        sendJson(response, 400, { error: "Campaign confirmation data contains invalid entries." });
        return;
      }

      const log = [
        "ITC Zepto campaign confirmation log",
        `Generated: ${new Date().toISOString()}`,
        "",
        entries
          .sort(([leftId], [rightId]) => leftId.localeCompare(rightId))
          .map(([id, savedAt]) => `${new Date(savedAt as string).toISOString()} | ${id}`)
          .join("\n") || "No confirmations recorded yet.",
        "",
      ].join("\n");

      try {
        await writeFile(campaignConfirmationsPath, log, "utf8");
        sendJson(response, 200, { savedAt: new Date().toISOString() });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not save campaign confirmation log: ${error.message}` : "Could not save campaign confirmation log.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/lookup" && request.method === "POST") {
      if (!isRecord(body)) {
        sendJson(response, 400, { error: "Lookup data must be an object." });
        return;
      }
      const fields = ["campaign", "category", "city", "bcg", "matchType", "pca"] as const;
      const values = Object.fromEntries(fields.map((field) => [field, body[field] === undefined ? "" : body[field]]));
      if (fields.some((field) => typeof values[field] !== "string" || values[field].length > 500)) {
        sendJson(response, 400, { error: "Lookup fields must be text no longer than 500 characters." });
        return;
      }
      const textValues = values as Record<string, string>;
      if (!textValues.campaign.trim()) {
        sendJson(response, 400, { error: "Campaign name is required." });
        return;
      }
      try {
        const message = await updateLookup(textValues);
        sendJson(response, 200, {
          message: `${message} Apply saved mappings from Task 06 when you are ready to rebuild the campaign report.`,
        });
      } catch (error) {
        sendJson(response, 500, {
          error: error instanceof Error ? `Could not save the lookup: ${error.message}` : "Could not save the lookup.",
        });
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/run") {
      if (!isRecord(body) || !(
        body.action === "download" ||
        body.action === "merge" ||
        body.action === "retry" ||
        body.action === "productKeyword" ||
        body.action === "keywordMerge" ||
        body.action === "lookupMerge" ||
        body.action === "login" ||
        body.action === "mom"
      )) {
        sendJson(response, 400, { error: "Choose an available campaign task." });
        return;
      }
      const action = body.action;
      if (action === "retry" && body.rows !== undefined && (typeof body.rows !== "string" || body.rows.length > 20_000)) {
        sendJson(response, 400, { error: "Retry input must be text no longer than 20,000 characters." });
        return;
      }
      if (
        action === "productKeyword" &&
        body.startDate !== undefined &&
        (typeof body.startDate !== "string" || !isValidIsoDate(body.startDate))
      ) {
        sendJson(response, 400, { error: "Enter a valid product and keyword start date in YYYY-MM-DD format." });
        return;
      }
      if (action === "mom" && (typeof body.startMonth !== "string" || !isValidYearMonth(body.startMonth))) {
        sendJson(response, 400, { error: "Enter a valid month-on-month start month in YYYY-MM format." });
        return;
      }
      if (
        action === "mom" &&
        body.brand !== undefined &&
        (typeof body.brand !== "string" || !monthOnMonthBrandCodes.has(body.brand))
      ) {
        sendJson(response, 400, { error: "Choose a valid month-on-month brand." });
        return;
      }
      if (
        action === "mom" &&
        body.adType !== undefined &&
        (typeof body.adType !== "string" || !monthOnMonthAdTypeCodes.has(body.adType))
      ) {
        sendJson(response, 400, { error: "Choose a valid month-on-month ad format." });
        return;
      }
      if (
        action === "mom" &&
        body.dataType !== undefined &&
        (typeof body.dataType !== "string" || !monthOnMonthDataTypeCodes.has(body.dataType))
      ) {
        sendJson(response, 400, { error: "Choose a valid month-on-month report scope." });
        return;
      }
      if (
        action === "mom" &&
        body.adType === "SD" &&
        typeof body.dataType === "string" &&
        body.dataType !== "ALL" &&
        body.dataType !== "CAMPAIGN"
      ) {
        sendJson(response, 400, { error: "Sponsored Display is only supported for Campaign or All reports." });
        return;
      }
      if (runStartInProgress) {
        sendJson(response, 409, { error: "Another campaign task is already being started." });
        return;
      }
      if (runState?.status === "running") {
        sendJson(response, 409, { error: "A campaign task is already running." });
        return;
      }

      const scriptPath = join(scriptDirectory, scriptByAction[action]);
      if (!existsSync(scriptPath)) {
        sendJson(response, 500, { error: `Could not find the campaign script: ${scriptByAction[action]}` });
        return;
      }

      runStartInProgress = true;
      try {
        const stoppedMonthOnMonthPids = action === "mom"
          ? await stopMonthOnMonthProcessTrees()
          : [];
        stopRequested = false;
        pendingRetryRows = action === "retry" && typeof body.rows === "string" ? body.rows : null;
        const productKeywordStartDate = action === "productKeyword" && typeof body.startDate === "string"
          ? body.startDate
          : null;
        const monthOnMonthStartMonth = action === "mom" && typeof body.startMonth === "string"
          ? body.startMonth
          : null;
        const monthOnMonthBrand = action === "mom" && typeof body.brand === "string" ? body.brand : "ALL";
        const monthOnMonthAdType = action === "mom" && typeof body.adType === "string" ? body.adType : "ALL";
        const monthOnMonthDataType = action === "mom" && typeof body.dataType === "string" ? body.dataType : "ALL";
        const averageItemDuration = await averageTaskItemDuration(action);
        const scriptArguments = monthOnMonthStartMonth
          ? [monthOnMonthStartMonth, monthOnMonthBrand, monthOnMonthAdType, monthOnMonthDataType]
          : productKeywordStartDate
            ? [productKeywordStartDate]
            : action === "login"
              ? ["--login-only"]
              : [];
        const replacementOutput = stoppedMonthOnMonthPids.length
          ? `[Stopped previous MOM run process tree: ${stoppedMonthOnMonthPids.join(", ")}]\n`
          : "";
        runState = {
          action,
          status: "running",
          output: `$ python -u ${scriptByAction[action]}${scriptArguments.length ? ` ${scriptArguments.join(" ")}` : ""}\n${replacementOutput}`,
          startedAt: new Date().toISOString(),
          exitCode: null,
          awaitingOtp: false,
          awaitingInput: false,
          awaitingRows: false,
          elapsedMs: 0,
          averageDurationMs: await averageTaskDuration(action),
          averageItemDurationMs: averageItemDuration.averageMs,
          averageItemDurationCount: averageItemDuration.count,
          estimatedRemainingMs: null,
          queuedCount: null,
          processedCount: 0,
          completedCount: 0,
          downloadedCount: 0,
        };

        try {
          childProcess = spawn(
            process.env.PYTHON || "python",
            ["-u", scriptPath, ...scriptArguments],
            {
              cwd: scriptDirectory,
              env: process.env,
              windowsHide: true,
              stdio: ["pipe", "pipe", "pipe"],
            },
          );
        } catch (error) {
          runState.status = "failed";
          runState.finishedAt = new Date().toISOString();
          appendOutput(`Could not start Python: ${error instanceof Error ? error.message : "unknown error"}\n`);
          sendJson(response, 500, { error: "Could not start the campaign task. Check that Python is installed." });
          return;
        }

        childProcess.stdout.on("data", (chunk: Buffer) => appendOutput(chunk.toString("utf8")));
        childProcess.stderr.on("data", (chunk: Buffer) => appendOutput(chunk.toString("utf8")));
        childProcess.once("error", (error) => {
          appendOutput(`Could not start Python: ${error.message}\n`);
        });
        childProcess.once("close", (code) => {
          if (!runState) return;
          void (async () => {
            const finishedAt = new Date();
            const durationMs = Math.max(0, finishedAt.getTime() - Date.parse(runState!.startedAt));
            const finalStatus: RunStatus = stopRequested ? "cancelled" : code === 0 ? "completed" : "failed";
            runState!.elapsedMs = durationMs;
            if (timedTaskActions.includes(runState!.action)) {
              appendOutput(`\n[Timing] Elapsed: ${(durationMs / 1000).toFixed(1)} seconds.\n`);
              if (finalStatus === "completed") {
                try {
                  runState!.averageDurationMs = await recordTaskDuration({
                    action: runState!.action,
                    durationMs,
                    completedAt: finishedAt.toISOString(),
                    queuedCount: runState!.queuedCount,
                    completedCount: runState!.completedCount,
                    downloadedCount: runState!.downloadedCount,
                    itemDurationsMs: runState!.downloadedCount > 0
                      ? [durationMs / runState!.downloadedCount]
                      : undefined,
                  });
                  appendOutput(`[Timing] Average for this task type (last 30 completed runs): ${(runState!.averageDurationMs / 1000).toFixed(1)} seconds.\n`);
                } catch (error) {
                  appendOutput(`[Timing] Could not save duration history: ${error instanceof Error ? error.message : "unknown error"}\n`);
                }
              } else if (runState!.averageDurationMs !== null) {
                appendOutput(`[Timing] Previous average: ${(runState!.averageDurationMs / 1000).toFixed(1)} seconds.\n`);
              }
            }
            runState!.status = finalStatus;
            runState!.exitCode = code;
            runState!.finishedAt = finishedAt.toISOString();
            runState!.awaitingOtp = false;
            runState!.awaitingInput = false;
            runState!.awaitingRows = false;
            childProcess = null;
          })();
        });
        sendJson(response, 202, { run: runState });
      } catch (error) {
        sendJson(response, 500, {
          error: `Could not replace the previous MOM run: ${error instanceof Error ? error.message : "unknown error"}`,
        });
      } finally {
        runStartInProgress = false;
      }
      return;
    }

    if (requestUrl.pathname === "/api/terminal/input") {
      if (
        !runState ||
        runState.action === "merge" ||
        runState.action === "keywordMerge" ||
        runState.action === "lookupMerge" ||
        runState.status !== "running" ||
        typeof body !== "object" ||
        !isRecord(body)
      ) {
        sendJson(response, 400, { error: "The active task is not waiting for input." });
        return;
      }
      if (!childProcess?.stdin.writable) {
        sendJson(response, 409, { error: "The task is no longer accepting input." });
        return;
      }
      if (runState.awaitingOtp && typeof body.otp === "string" && /^\d{4,8}$/.test(body.otp)) {
        childProcess.stdin.write(`${body.otp}\n`);
        appendOutput("[OTP submitted]\n");
      } else if (runState.awaitingRows && typeof body.rows === "string" && body.rows.length <= 20_000) {
        const rows = body.rows.replace(/\r\n/g, "\n").replace(/\n+$/, "");
        childProcess.stdin.write(`${rows}\n\n`);
        appendOutput("[Retry rows submitted]\n");
        runState.awaitingRows = false;
      } else if (
        runState.action === "mom" &&
        runState.awaitingInput &&
        typeof body.input === "string" &&
        body.input.trim().length > 0 &&
        body.input.length <= 500 &&
        !/[\r\n]/.test(body.input)
      ) {
        childProcess.stdin.write(`${body.input.trim()}\n`);
        runState.awaitingInput = false;
        appendOutput("[Input submitted]\n");
      } else {
        sendJson(response, 400, {
          error: runState.awaitingOtp
            ? "Enter a 4–8 digit OTP only when the task asks for it."
            : runState.awaitingRows
              ? "Paste retry rows only when the missing-data task asks for them."
              : runState.awaitingInput
                ? "Enter one line of text (up to 500 characters) only when the MOM script asks for it."
                : "The active task is not waiting for input.",
        });
        return;
      }
      sendJson(response, 200, { run: runState });
      return;
    }

    if (requestUrl.pathname === "/api/terminal/stop") {
      if (!runState || runState.status !== "running" || !childProcess) {
        sendJson(response, 409, { error: "There is no running campaign task to stop." });
        return;
      }
      stopRequested = true;
      if (runState.action === "mom" && typeof childProcess.pid === "number") {
        const activeRun = runState;
        const activeChild = childProcess;
        appendOutput("\n[Stop] Stopping the MOM process and its Chrome subprocesses.\n");
        try {
          const closePromise = waitForChildClose(activeChild);
          const stoppedPids = await stopMonthOnMonthProcessTrees(activeChild.pid);
          await closePromise;
          if (runState === activeRun && runState.status === "running") {
            runState.status = "cancelled";
            runState.finishedAt = new Date().toISOString();
            runState.exitCode = activeChild.exitCode;
            runState.awaitingOtp = false;
            runState.awaitingInput = false;
            runState.awaitingRows = false;
            childProcess = null;
          }
          if (stoppedPids.length) {
            appendOutput(`[Stop] Stopped process tree: ${stoppedPids.join(", ")}\n`);
          }
        } catch (error) {
          stopRequested = false;
          sendJson(response, 500, {
            error: `Could not stop the MOM downloader: ${error instanceof Error ? error.message : "unknown error"}`,
          });
          return;
        }
        sendJson(response, 200, { run: runState });
        return;
      }
      childProcess.kill();
      sendJson(response, 200, { run: runState });
      return;
    }

    sendJson(response, 404, { error: "Terminal endpoint not found." });
  };

  return {
    name: "local-campaign-terminal",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        void handleRequest(request, response, next);
      });
      void refreshDashboardData(server.config.logger);
      dataCheckTimer = setInterval(() => void refreshDashboardData(server.config.logger), 3_000);
      server.httpServer?.once("close", () => {
        if (dataCheckTimer) clearInterval(dataCheckTimer);
        dataCheckTimer = null;
      });
    },
  };
}

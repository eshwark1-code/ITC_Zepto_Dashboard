$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $repoRoot

$lastStatus = ""
while ($true) {
  Start-Sleep -Seconds 10
  $status = (git status --porcelain | Out-String).Trim()
  if (-not $status) {
    $lastStatus = ""
    continue
  }
  if ($status -ne $lastStatus) {
    $lastStatus = $status
    continue
  }
  git add -A
  if (-not (git diff --cached --quiet)) {
    git commit -m "Auto-sync project changes"
    git push origin main
  }
  $lastStatus = ""
}

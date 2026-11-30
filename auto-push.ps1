$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $repoRoot

$watcher = New-Object IO.FileSystemWatcher
$watcher.Path = $repoRoot
$watcher.IncludeSubdirectories = $true
$watcher.NotifyFilter = [IO.NotifyFilters]::LastWrite, [IO.NotifyFilters]::FileName, [IO.NotifyFilters]::DirectoryName
$watcher.EnableRaisingEvents = $true

$pending = $false
$lastChange = [datetime]::MinValue
$action = {
  $script:pending = $true
  $script:lastChange = [datetime]::UtcNow
}

Register-ObjectEvent $watcher Changed -Action $action | Out-Null
Register-ObjectEvent $watcher Created -Action $action | Out-Null
Register-ObjectEvent $watcher Deleted -Action $action | Out-Null
Register-ObjectEvent $watcher Renamed -Action $action | Out-Null

while ($true) {
  Start-Sleep -Seconds 5
  if (-not $pending -or (([datetime]::UtcNow - $lastChange).TotalSeconds -lt 5)) { continue }
  $pending = $false
  git add -A
  if (-not (git diff --cached --quiet)) {
    git commit -m "Auto-sync project changes"
    git push origin main
  }
}

[CmdletBinding()]
param(
    [switch]$Quiet
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $repoRoot

function Invoke-Git {
    param([Parameter(Mandatory)][string[]]$Arguments)

    & git -C $repoRoot @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "git $($Arguments -join ' ') failed with exit code $LASTEXITCODE."
    }
}

$status = (& git -C $repoRoot status --porcelain=v1 | Out-String).Trim()
if (-not $status) {
    if (-not $Quiet) { Write-Host "No changes to push." }
    exit 0
}

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
Invoke-Git -Arguments @("add", "--all")

& git -C $repoRoot diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    if (-not $Quiet) { Write-Host "No staged changes to push." }
    exit 0
}

Invoke-Git -Arguments @(
    "-c", "user.name=ITC Zepto Auto Sync",
    "-c", "user.email=itc-zepto-auto-sync@users.noreply.github.com",
    "commit", "-m", "Auto-sync project changes ($timestamp)"
)
Invoke-Git -Arguments @("push", "origin", "HEAD")

if (-not $Quiet) { Write-Host "Changes committed and pushed at $timestamp." }

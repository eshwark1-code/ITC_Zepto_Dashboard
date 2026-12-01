[CmdletBinding()]
param(
    [switch]$Production
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$appRoot = Join-Path $repoRoot "ITC_Zepto_test_1\Z_Test_3\WEB"

if (-not (Test-Path -LiteralPath (Join-Path $appRoot "package.json"))) {
    throw "Vercel app root was not found: $appRoot"
}

Set-Location -LiteralPath $appRoot
if ($Production) {
    & vercel --prod
} else {
    & vercel
}

if ($LASTEXITCODE -ne 0) {
    throw "Vercel deployment failed with exit code $LASTEXITCODE."
}

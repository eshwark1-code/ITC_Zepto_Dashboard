param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectDirectory,

  [Parameter(Mandatory = $true)]
  [ValidateRange(1, 65535)]
  [int]$Port
)

$viteScript = Join-Path $ProjectDirectory "node_modules\vite\bin\vite.js"
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$logName = "ITC_Zepto_Dashboard_{0}_{1}" -f $Port, (Get-Date -Format "yyyyMMdd-HHmmss")
$stdoutLog = Join-Path $env:TEMP "$logName.log"
$stderrLog = Join-Path $env:TEMP "$logName-error.log"
$arguments = @(
  "`"$viteScript`"",
  "--host",
  "0.0.0.0",
  "--port",
  "$Port",
  "--strictPort"
)

Start-Process `
  -FilePath $nodePath `
  -ArgumentList $arguments `
  -WorkingDirectory $ProjectDirectory `
  -WindowStyle Hidden `
  -RedirectStandardOutput $stdoutLog `
  -RedirectStandardError $stderrLog `
  -ErrorAction Stop | Out-Null

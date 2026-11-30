@echo off
setlocal EnableExtensions EnableDelayedExpansion

for %%I in ("%~dp0..\..\WEB") do set "WEB_DIR=%%~fI"
set "DASHBOARD_PORT=5173"

:find_free_port
netstat -ano | findstr ":%DASHBOARD_PORT% " >nul 2>&1
if not errorlevel 1 (
  set /a DASHBOARD_PORT+=1
  if %DASHBOARD_PORT% GTR 5199 (
    echo No free local port was found between 5173 and 5199.
    echo Close another app using those ports, then run this file again.
    pause
    exit /b 1
  )
  goto find_free_port
)

set "DASHBOARD_URL=http://127.0.0.1:%DASHBOARD_PORT%/"
set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
set "DASHBOARD_PROFILE=%USERPROFILE%\zepto-dashboard-profile"
set "REMOTE_DEBUG_PORT=9222"
set "LOADING_PAGE=%~dp0Dashboard Loading.html"
set "LOADING_OPENED=0"

if not exist "%WEB_DIR%\package.json" (
  echo Could not find the WEB project:
  echo "%WEB_DIR%"
  pause
  exit /b 1
)

if not exist "%WEB_DIR%\node_modules\vite\bin\vite.js" (
  echo Website dependencies are not installed.
  echo Open a terminal in "%WEB_DIR%" and run: npm install
  pause
  exit /b 1
)

where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is required to start the dashboard. Install Node.js, then try again.
  pause
  exit /b 1
)

if not exist "%CHROME_EXE%" set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME_EXE%" set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"

rem ---- Open the firewall port for private networks (needs Administrator) ----
netsh advfirewall firewall show rule name="ITC Zepto Dashboard %DASHBOARD_PORT%" >nul 2>&1
if errorlevel 1 (
  netsh advfirewall firewall add rule name="ITC Zepto Dashboard %DASHBOARD_PORT%" dir=in action=allow protocol=TCP localport=%DASHBOARD_PORT% profile=private >nul 2>&1
  if errorlevel 1 (
    echo Note: could not add the firewall rule. Run this file as Administrator once,
    echo or phone access may be blocked by Windows Firewall.
  ) else (
    echo Firewall rule added for port %DASHBOARD_PORT% on private networks.
  )
)

rem ---- Start the dev server if it is not already running ----
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$r=Invoke-WebRequest -UseBasicParsing -Uri '%DASHBOARD_URL%' -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content.Contains('ITC Zepto | Campaign overview')) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
  if exist "%CHROME_EXE%" (
    start "" "%CHROME_EXE%" --user-data-dir="%DASHBOARD_PROFILE%" --remote-debugging-port=%REMOTE_DEBUG_PORT% --no-first-run --no-default-browser-check --new-window "file:///%LOADING_PAGE:\=/%?target=%DASHBOARD_URL%"
    set "LOADING_OPENED=1"
  )
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start Dashboard Server.ps1" -ProjectDirectory "%WEB_DIR%" -Port %DASHBOARD_PORT%
  if errorlevel 1 (
    echo Could not start the dashboard in the background.
    pause
    exit /b 1
  )
)

echo Waiting for the dashboard to be ready...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$deadline=(Get-Date).AddSeconds(60); do { try { $r=Invoke-WebRequest -UseBasicParsing -Uri '%DASHBOARD_URL%' -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content.Contains('ITC Zepto | Campaign overview')) { exit 0 } } catch { }; Start-Sleep -Milliseconds 500 } while ((Get-Date) -lt $deadline); exit 1"
if errorlevel 1 (
  echo The dashboard did not start on port %DASHBOARD_PORT%.
  echo If that port is already in use by another app, close it and run this file again.
  pause
  exit /b 1
)

rem ---- Find the PC's Wi-Fi/LAN IPv4 address for other devices ----
set "LAN_IP="
for /f "usebackq delims=" %%A in (`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress"`) do set "LAN_IP=%%A"

echo.
echo ============================================================
echo Dashboard on this PC:      %DASHBOARD_URL%
if defined LAN_IP (
  echo Dashboard on phone/other:  http://!LAN_IP!:%DASHBOARD_PORT%/
  echo ^(Devices must be on the same Wi-Fi network.^)
) else (
  echo Could not detect the LAN IP. Run "ipconfig" and use the IPv4 Address.
)
echo ============================================================
echo.

if "%LOADING_OPENED%"=="1" exit /b 0
if exist "%CHROME_EXE%" (
  echo Opening the dashboard in its shared automation browser profile...
  start "" "%CHROME_EXE%" --user-data-dir="%DASHBOARD_PROFILE%" --remote-debugging-port=%REMOTE_DEBUG_PORT% --no-first-run --no-default-browser-check --new-window "%DASHBOARD_URL%"
) else (
  echo Chrome was not found at its standard install location; opening your default browser.
  start "" "%DASHBOARD_URL%"
)

echo Dashboard opened at %DASHBOARD_URL%
exit /b 0

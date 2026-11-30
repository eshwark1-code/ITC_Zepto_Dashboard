$bat = Join-Path $PSScriptRoot "Start Dashboard.bat"
Start-Process -FilePath "cmd.exe" -ArgumentList @('/d', '/c', "`"$bat`"") -WorkingDirectory $PSScriptRoot -WindowStyle Hidden

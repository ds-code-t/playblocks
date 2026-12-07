# PlayBlocks machine installer (Windows). Run once, as the test user, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File install-machine.ps1 -RunnerToken <token>
# The runner token comes from: gh api -X POST repos/example/example/actions/runners/registration-token --jq .token
# Nothing here runs as an administrator: the server and the runner have the test user's rights.
param([string]$RunnerToken = "", [string]$Name = 'loop-vdi')
$ErrorActionPreference = "Stop"
if (-not $Name) { $Name = $env:COMPUTERNAME }
$Home2 = Join-Path $env:USERPROFILE ".playblocks"
$Dir = Join-Path $Home2 "machine-app"
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 22.18 or later is needed: https://nodejs.org" }
Push-Location $Dir
if (-not (Test-Path package.json)) { npm init -y | Out-Null }
# The exact PlayBlocks version the initiators use (the server refuses another), with its Playwright.
npm install --no-audit --no-fund playblocks@0.0.0
npx playwright install chrome msedge 2>$null
Pop-Location
# The machine server, started at logon in the user's own session (it can reach the desktop).
$Cmd = "cd /d `"$Dir`" && set PLAYBLOCKS_MACHINE_NAME=$Name && npx --no-install playblocks machine.serve --port 4471 --allow 127.0.0.1 --org example --name loop-vdi"
$Action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c $Cmd"
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "PlayBlocks machine server" -Action $Action -Trigger $Trigger -Settings $Settings -RunLevel Limited -Force | Out-Null
Start-ScheduledTask -TaskName "PlayBlocks machine server"
Write-Host "PlayBlocks machine server: port 4471. Its certificate's fingerprint: npx --no-install playblocks machine.status (in $Dir)"
# The GitHub self-hosted runner for whole-run mode, labelled playblocks,windows,loop-vdi.
if ($RunnerToken) {
  $Runner = Join-Path $Home2 "actions-runner"
  New-Item -ItemType Directory -Force -Path $Runner | Out-Null
  Push-Location $Runner
  if (-not (Test-Path config.cmd)) {
    $Rel = Invoke-RestMethod https://api.github.com/repos/actions/runner/releases/latest
    $Asset = $Rel.assets | Where-Object { $_.name -like "actions-runner-win-x64-*.zip" } | Select-Object -First 1
    Invoke-WebRequest $Asset.browser_download_url -OutFile runner.zip
    Expand-Archive runner.zip -DestinationPath . -Force
  }
  .\config.cmd --unattended --replace --url https://github.com/example/example --token $RunnerToken --name $Name --labels "playblocks,windows,loop-vdi" --work _work
  # Started at logon like the server, as the test user (a Windows service could not reach the desktop).
  $RAction = New-ScheduledTaskAction -Execute (Join-Path $Runner "run.cmd") -WorkingDirectory $Runner
  Register-ScheduledTask -TaskName "PlayBlocks runner" -Action $RAction -Trigger $Trigger -Settings $Settings -RunLevel Limited -Force | Out-Null
  Start-ScheduledTask -TaskName "PlayBlocks runner"
  Pop-Location
} else { Write-Host "No -RunnerToken: the runner for whole-run mode was not set up." }

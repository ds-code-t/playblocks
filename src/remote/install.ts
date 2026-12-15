// The installer for a machine (design part 7). It sets up PlayBlocks and the machine server, started
// in the test user's own session at logon (Windows: a scheduled task for that user; Linux: a systemd
// user service; Mac: a launch agent), never as an administrator, so it has the test user's rights and
// can reach that user's desktop.
import { PbError } from '../registry/index.ts';
import { DEFAULT_MACHINE_PORT } from './server.ts';

export interface InstallOptions {
  /** The machine's name (default: its host name at install time). */
  name?: string;
  /** The PlayBlocks version both sides use (the server refuses another). */
  version: string;
  port?: number;
  /** Addresses or subnets allowed to connect. */
  allow: string[];
  /** The GitHub organisation (and team) whose members may connect. */
  org: string;
  team?: string;
  slots?: number;
  tags?: string[];
  /** A Selenium Grid on the machine whose sessions count as the desktop taken. */
  grid?: string;
  /** host:port of a relay, where no port may be opened. */
  relay?: string;
}

const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const sh = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;

function serveArgs(o: InstallOptions): string[] {
  if (!o.allow.length) throw new PbError('E_INPUT', 'the installer needs --allow (addresses or subnets)');
  const a = [
    'machine.serve',
    '--port',
    String(o.port ?? DEFAULT_MACHINE_PORT),
    '--allow',
    o.allow.join(','),
    '--org',
    o.org,
  ];
  if (o.team) a.push('--team', o.team);
  if (o.name) a.push('--name', o.name);
  if (o.slots) a.push('--slots', String(o.slots));
  if (o.tags?.length) a.push('--tags', o.tags.join(','));
  if (o.grid) a.push('--grid', o.grid);
  if (o.relay) a.push('--relay', o.relay, '--relay-only');
  return a;
}

/** The Windows installer (PowerShell, run once as the test user). */
export function installerPs1(o: InstallOptions): string {
  const args = serveArgs(o)
    .map((x) => (/^[\w.,:/-]+$/.test(x) ? x : `"${x.replaceAll('"', '`"')}"`))
    .join(' ');
  return `# PlayBlocks machine installer (Windows). Run once, as the test user, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File install-machine.ps1
# Nothing here runs as an administrator: the server has the test user's rights.
param([string]$Name = ${q(o.name ?? '')})
$ErrorActionPreference = "Stop"
if (-not $Name) { $Name = $env:COMPUTERNAME }
$Home2 = Join-Path $env:USERPROFILE ".playblocks"
$Dir = Join-Path $Home2 "machine-app"
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 22.18 or later is needed: https://nodejs.org" }
Push-Location $Dir
if (-not (Test-Path package.json)) { npm init -y | Out-Null }
# The exact PlayBlocks version the initiators use (the server refuses another), with its Playwright.
npm install --no-audit --no-fund playblocks@${o.version}
npx playwright install chrome msedge 2>$null
Pop-Location
# The machine server, started at logon in the user's own session (it can reach the desktop).
$Cmd = "cd /d \`"$Dir\`" && set PLAYBLOCKS_MACHINE_NAME=$Name && npx --no-install playblocks ${args}"
$Action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c $Cmd"
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "PlayBlocks machine server" -Action $Action -Trigger $Trigger -Settings $Settings -RunLevel Limited -Force | Out-Null
Start-ScheduledTask -TaskName "PlayBlocks machine server"
Write-Host "PlayBlocks machine server: port ${o.port ?? DEFAULT_MACHINE_PORT}. Its certificate's fingerprint: npx --no-install playblocks machine.status (in $Dir)"
`;
}

/** The Linux and Mac installer (POSIX shell, run once as the test user). */
export function installerSh(o: InstallOptions): string {
  const args = serveArgs(o).map(sh).join(' ');
  return `#!/bin/sh
# PlayBlocks machine installer (Linux and Mac). Run once, as the test user:
#   sh install-machine.sh
# Nothing here runs as root: the server has the test user's rights.
set -e
NAME=${sh(o.name ?? '')}
[ -n "$NAME" ] || NAME="$(hostname)"
DIR="$HOME/.playblocks/machine-app"
mkdir -p "$DIR"
command -v node >/dev/null || { echo "Node.js 22.18 or later is needed: https://nodejs.org" >&2; exit 1; }
cd "$DIR"
[ -f package.json ] || npm init -y >/dev/null
# The exact PlayBlocks version the initiators use (the server refuses another), with its Playwright.
npm install --no-audit --no-fund playblocks@${o.version}
npx playwright install chrome || true
case "$(uname)" in Darwin) OS_LABEL=mac ;; *) OS_LABEL=linux ;; esac
if [ "$OS_LABEL" = mac ]; then
  PLIST="$HOME/Library/LaunchAgents/dev.playblocks.machine.plist"
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dev.playblocks.machine</string>
<key>WorkingDirectory</key><string>$DIR</string>
<key>EnvironmentVariables</key><dict><key>PLAYBLOCKS_MACHINE_NAME</key><string>$NAME</string><key>PATH</key><string>$PATH</string></dict>
<key>ProgramArguments</key><array><string>/bin/sh</string><string>-c</string><string>npx --no-install playblocks ${args.replaceAll("'", '')}</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
</dict></plist>
PL
  launchctl unload "$PLIST" 2>/dev/null || true
  launchctl load "$PLIST"
else
  UNIT="$HOME/.config/systemd/user/playblocks-machine.service"
  mkdir -p "$(dirname "$UNIT")"
  cat > "$UNIT" <<UN
[Unit]
Description=PlayBlocks machine server
[Service]
WorkingDirectory=$DIR
Environment=PLAYBLOCKS_MACHINE_NAME=$NAME
Environment=PATH=$PATH
Environment=DISPLAY=\${DISPLAY:-:0}
ExecStart=/bin/sh -c "npx --no-install playblocks ${args.replaceAll("'", '')}"
Restart=always
RestartSec=10
[Install]
WantedBy=default.target
UN
  systemctl --user daemon-reload
  systemctl --user enable --now playblocks-machine.service
fi
echo "PlayBlocks machine server: port ${o.port ?? DEFAULT_MACHINE_PORT}. Its certificate's fingerprint: (cd $DIR && npx --no-install playblocks machine.status)"
`;
}

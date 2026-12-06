// The installer for a machine and the workflow template (Dan, 2026-12-06, design part 7: "one
// installer sets up both"). The installer script sets up:
// - the machine server, started in the test user's own session at logon (Windows: a scheduled task
//   for that user; Linux: a systemd user service; Mac: a launch agent), never as an administrator,
//   so it has the test user's rights and can reach that user's desktop;
// - a GitHub self-hosted runner labelled with the machine's name, "playblocks" and its OS, for
//   whole-run mode (the runner pulls the branch or commit and runs everything there).
// The workflow template runs a branch's tests on a labelled machine, with the run map held by the
// initiator when it serves it (`playblocks machines run`), else by the machine's server.
import { PbError } from '../registry/index.ts';
import { DEFAULT_MACHINE_PORT } from './server.ts';

export interface InstallOptions {
  /** The machine's name (default: its host name at install time). */
  name?: string;
  /** owner/repo of the project whose tests it runs (for the runner). */
  repo: string;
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
  /** Skip the runner (remote mode only). */
  noRunner?: boolean;
}

const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const sh = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;

function serveArgs(o: InstallOptions): string[] {
  if (!o.allow.length) throw new PbError('E_INPUT', 'the installer needs --allow (addresses or subnets)');
  if (!/^[\w.-]+\/[\w.-]+$/.test(o.repo)) throw new PbError('E_INPUT', `"${o.repo}" is not owner/repo`);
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
  const labels = ['playblocks', 'windows', ...(o.name ? [o.name] : []), ...(o.tags ?? [])].join(',');
  return `# PlayBlocks machine installer (Windows). Run once, as the test user, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File install-machine.ps1 -RunnerToken <token>
# The runner token comes from: gh api -X POST repos/${o.repo}/actions/runners/registration-token --jq .token
# Nothing here runs as an administrator: the server and the runner have the test user's rights.
param([string]$RunnerToken = "", [string]$Name = ${q(o.name ?? '')})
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
${
  o.noRunner
    ? '# No runner: remote mode only.'
    : `# The GitHub self-hosted runner for whole-run mode, labelled ${labels}.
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
  .\\config.cmd --unattended --replace --url https://github.com/${o.repo} --token $RunnerToken --name $Name --labels "${labels}" --work _work
  # Started at logon like the server, as the test user (a Windows service could not reach the desktop).
  $RAction = New-ScheduledTaskAction -Execute (Join-Path $Runner "run.cmd") -WorkingDirectory $Runner
  Register-ScheduledTask -TaskName "PlayBlocks runner" -Action $RAction -Trigger $Trigger -Settings $Settings -RunLevel Limited -Force | Out-Null
  Start-ScheduledTask -TaskName "PlayBlocks runner"
  Pop-Location
} else { Write-Host "No -RunnerToken: the runner for whole-run mode was not set up." }`
}
`;
}

/** The Linux and Mac installer (POSIX shell, run once as the test user). */
export function installerSh(o: InstallOptions): string {
  const args = serveArgs(o).map(sh).join(' ');
  const labels = ['playblocks', '$OS_LABEL', ...(o.name ? [o.name] : []), ...(o.tags ?? [])].join(',');
  return `#!/bin/sh
# PlayBlocks machine installer (Linux and Mac). Run once, as the test user:
#   sh install-machine.sh <runner token>
# The runner token comes from: gh api -X POST repos/${o.repo}/actions/runners/registration-token --jq .token
# Nothing here runs as root: the server and the runner have the test user's rights.
set -e
RUNNER_TOKEN="\${1:-}"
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
${
  o.noRunner
    ? '# No runner: remote mode only.'
    : `# The GitHub self-hosted runner for whole-run mode.
if [ -n "$RUNNER_TOKEN" ]; then
  RUNNER="$HOME/.playblocks/actions-runner"
  mkdir -p "$RUNNER"
  cd "$RUNNER"
  if [ ! -f config.sh ]; then
    case "$(uname)-$(uname -m)" in
      Darwin-arm64) PAT=osx-arm64 ;; Darwin-*) PAT=osx-x64 ;; *-aarch64) PAT=linux-arm64 ;; *) PAT=linux-x64 ;;
    esac
    URL="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | grep -o "https://[^\\"]*actions-runner-$PAT-[0-9.]*\\.tar\\.gz" | head -1)"
    curl -fsSL "$URL" -o runner.tgz && tar xzf runner.tgz
  fi
  ./config.sh --unattended --replace --url https://github.com/${o.repo} --token "$RUNNER_TOKEN" --name "$NAME" --labels "${labels}" --work _work
  # As the test user, so it can reach the desktop: started like the server.
  nohup ./run.sh >/dev/null 2>&1 &
else
  echo "No runner token: the runner for whole-run mode was not set up."
fi`
}
`;
}

/** The workflow that runs a branch's tests on a labelled machine (whole-run mode). */
export function workflowYaml(o: { port?: number } = {}): string {
  return `# PlayBlocks whole-run mode: run a branch's tests on a labelled machine (a self-hosted runner
# the PlayBlocks machine installer set up). Start it from GitHub, or with
#   npx playblocks machines.run <machine> --ref <branch>
# which also holds the run map for the run (otherwise the machine's server holds it).
name: PlayBlocks on a machine
on:
  workflow_dispatch:
    inputs:
      ref:
        description: Branch or commit to run
        required: true
        default: main
      machine:
        description: Machine label (its name, or a tag such as windows)
        required: true
      run:
        description: Run id (given by playblocks machines.run; leave empty otherwise)
        required: false
        default: ""
      grep:
        description: Only tests whose title matches
        required: false
        default: ""
jobs:
  tests:
    runs-on: [self-hosted, playblocks, "\${{ inputs.machine }}"]
    timeout-minutes: 360
    env:
      PLAYBLOCKS_MACHINE_LOCAL: "1"
      PLAYBLOCKS_MACHINE_PORT: "${o.port ?? DEFAULT_MACHINE_PORT}"
      PLAYBLOCKS_RUN_ID: \${{ inputs.run }}
      PLAYBLOCKS_TRIGGER: whole-run
    steps:
      - uses: actions/checkout@v4
        with:
          ref: \${{ inputs.ref }}
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - name: Run the tests on this machine
        run: npx playblocks test \${{ inputs.grep && format('--grep "{0}"', inputs.grep) || '' }}
      - name: Keep the run records
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: playblocks-results-\${{ inputs.machine }}-\${{ github.run_id }}
          path: playblocks-results
          retention-days: 14
`;
}

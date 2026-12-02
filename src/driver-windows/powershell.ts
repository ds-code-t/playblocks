// Windows backend: a long-lived PowerShell process using System.Windows.Automation for
// the tree and patterns, and user32 input (SetCursorPos, mouse_event, SendKeys) for
// human-tier input. JSON lines over stdio.
//
// Verification status: written against the documented .NET UI Automation API but not
// yet run on Windows (the build machine is Linux). See docs/plan.md, Phase 8.
import {
  type ChildProcessWithoutNullStreams,
  type SpawnOptionsWithoutStdio,
  spawn,
} from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PbError } from '../registry/index.ts';
import type { MouseButton, UiaBackend, WindowTarget } from './backend.ts';
import type { UiaNode } from './uia.ts';

export const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class PbInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  // Bring a window to the front. Windows refuses SetForegroundWindow from a background process,
  // so the helper briefly joins the input of the window that has the focus now.
  public static bool Front(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    IntPtr fg = GetForegroundWindow();
    if (fg == h) return true;
    uint pid; uint fgThread = GetWindowThreadProcessId(fg, out pid);
    uint me = GetCurrentThreadId();
    bool joined = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (joined) AttachThreadInput(me, fgThread, false);
    return GetForegroundWindow() == h;
  }
}
"@
# PowerShell names are not case-sensitive: this must not be called $A, or $a = $q.args below replaces it.
$AE = [System.Windows.Automation.AutomationElement]
$TopCond = [System.Windows.Automation.Condition]::TrueCondition
$TopScope = [System.Windows.Automation.TreeScope]::Children
function ProcName($id) { try { (Get-Process -Id $id -ErrorAction Stop).ProcessName } catch { '' } }
$cache = @{}
function Rid($e) { ($e.GetRuntimeId() -join '.') }
function Pat($e, $p) { $o = $null; if ($e.TryGetCurrentPattern($p, [ref]$o)) { return $o }; return $null }
function Dump($e, $depth) {
  $c = $e.Current
  $n = [ordered]@{ type = ($c.ControlType.ProgrammaticName -replace '^ControlType\.', ''); name = $c.Name; automationId = $c.AutomationId; className = $c.ClassName; enabled = $c.IsEnabled; offscreen = $c.IsOffscreen; focused = $c.HasKeyboardFocus; password = $c.IsPassword; runtimeId = (Rid $e) }
  $r = $c.BoundingRectangle
  if (-not $r.IsEmpty) { $n.rect = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }
  $p = Pat $e ([System.Windows.Automation.TogglePattern]::Pattern); if ($p) { $n.toggle = "$($p.Current.ToggleState)" }
  $p = Pat $e ([System.Windows.Automation.ExpandCollapsePattern]::Pattern); if ($p) { $n.expand = "$($p.Current.ExpandCollapseState)" }
  $p = Pat $e ([System.Windows.Automation.ValuePattern]::Pattern); if ($p -and -not $c.IsPassword) { $n.value = $p.Current.Value }
  $p = Pat $e ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($p) { $n.selected = $p.Current.IsSelected }
  $p = Pat $e ([System.Windows.Automation.ScrollPattern]::Pattern); if ($p) { $n.scroll = @{ h = $p.Current.HorizontalScrollPercent; v = $p.Current.VerticalScrollPercent; hView = $p.Current.HorizontalViewSize; vView = $p.Current.VerticalViewSize } }
  $cache[$n.runtimeId] = $e
  if ($depth -lt 40) {
    $kids = New-Object System.Collections.ArrayList
    $w = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $ch = $w.GetFirstChild($e)
    while ($ch -ne $null -and $kids.Count -lt 2000) { [void]$kids.Add((Dump $ch ($depth + 1))); $ch = $w.GetNextSibling($ch) }
    if ($kids.Count) { $n.children = $kids }
  }
  return $n
}
$RootH = [IntPtr]::Zero; $RootPid = 0
# Input goes to the session's window only: bring it to the front first, and refuse a point that
# another program's window covers (a click there would land in that program).
function Front {
  if ($RootH -eq [IntPtr]::Zero) { return }
  # One of the program's own popups (an open menu) in front counts: activating the main window would close it.
  if ([PbInput]::PidOf([PbInput]::GetForegroundWindow()) -eq $RootPid) { return }
  for ($i = 0; $i -lt 10; $i++) { if ([PbInput]::Front($RootH)) { return }; Start-Sleep -Milliseconds 50 }
  $fg = [PbInput]::GetForegroundWindow()
  throw "Windows did not bring the session's window to the front (process $([PbInput]::PidOf($fg)) has it); click the window once and retry"
}
function Hit($x, $y) {
  if ($RootH -eq [IntPtr]::Zero) { return }
  $pt = New-Object PbInput+POINT; $pt.X = [int]$x; $pt.Y = [int]$y
  $h = [PbInput]::GetAncestor([PbInput]::WindowFromPoint($pt), 2)
  if ($h -eq $RootH) { return }
  $p = [PbInput]::PidOf($h)
  if ($p -eq $RootPid) { return } # the program's own menus and popups
  throw "point $x,$y is covered by another program's window (process $p, $(ProcName $p))"
}
function Mouse($flags, $data) { [PbInput]::mouse_event([uint32]$flags, 0, 0, [int]$data, [UIntPtr]::Zero) }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $q = $line | ConvertFrom-Json
  $res = [ordered]@{ id = $q.id; ok = $true }
  try {
    $a = $q.args
    switch ($q.cmd) {
      'attach' {
        $el = $null; $procId = 0
        if ($a.app) {
          $base = [System.IO.Path]::GetFileNameWithoutExtension($a.app)
          $before = @{}
          foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) { $before[(Rid $w)] = 1 }
          $p = Start-Process -FilePath $a.app -PassThru
          for ($i = 0; $i -lt 100; $i++) {
            $p.Refresh()
            if ($p.HasExited -or $p.MainWindowHandle -ne 0) { break }
            Start-Sleep -Milliseconds 100
          }
          if (-not $p.HasExited -and $p.MainWindowHandle -ne 0) {
            $el = $AE::FromHandle($p.MainWindowHandle); $procId = $p.Id
          } else {
            # Packaged apps (Windows 11 Notepad) hand the start to another process, or open a tab in a
            # window that is already open: take a new window of that program, else its open one.
            for ($i = 0; $i -lt 50 -and -not $el; $i++) {
              $old = $null
              foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) {
                if ((ProcName $w.Current.ProcessId) -ne $base) { continue }
                if (-not $before.ContainsKey((Rid $w))) { $el = $w; break }
                if (-not $old) { $old = $w }
              }
              if (-not $el -and $i -ge 10 -and $old) { $el = $old }
              if (-not $el) { Start-Sleep -Milliseconds 100 }
            }
            if ($el) { $procId = $el.Current.ProcessId }
          }
        } else {
          foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) {
            if (($a.window -and $w.Current.Name -like "$($a.window)*") -or ($a.pid -and $w.Current.ProcessId -eq $a.pid)) { $el = $w; break }
          }
          if ($el) { $procId = $el.Current.ProcessId }
        }
        if (-not $el) { throw 'window not found' }
        $script:RootH = [IntPtr]$el.Current.NativeWindowHandle; $script:RootPid = $procId
        [void][PbInput]::Front($RootH)
        $rid = Rid $el; $cache[$rid] = $el
        $res.result = @{ pid = $procId; root = $rid }
      }
      'tree' { $res.result = Dump $cache[$a.root] 0 }
      'click' {
        Front; Hit $a.x $a.y
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        $down = 2; $up = 4; if ($a.button -eq 'right') { $down = 8; $up = 16 }
        for ($i = 0; $i -lt [Math]::Max(1, [int]$a.count); $i++) { Mouse $down 0; Mouse $up 0 }
      }
      'move' { Front; Hit $a.x $a.y; [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null }
      'wheel' {
        Front; Hit $a.x $a.y
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        if ($a.dy) { Mouse 0x800 (-[int]($a.dy * 1.2)) }
        if ($a.dx) { Mouse 0x1000 ([int]($a.dx * 1.2)) }
      }
      'keys' { Front; [System.Windows.Forms.SendKeys]::SendWait($a.keys) }
      'setValue' { (Pat $cache[$a.id] ([System.Windows.Automation.ValuePattern]::Pattern)).SetValue($a.value) }
      'focus' { $cache[$a.id].SetFocus() }
      'resize' {
        $e = $cache[$a.root]; $r = $e.Current.BoundingRectangle
        [PbInput]::MoveWindow([IntPtr]$e.Current.NativeWindowHandle, [int]$r.X, [int]$r.Y, [int]$a.width, [int]$a.height, $true) | Out-Null
      }
      'screenshot' {
        Front
        $bmp = New-Object System.Drawing.Bitmap ([int]$a.w), ([int]$a.h)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen([int]$a.x, [int]$a.y, 0, 0, $bmp.Size)
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $res.result = [Convert]::ToBase64String($ms.ToArray())
      }
      'close' { (Pat $cache[$a.root] ([System.Windows.Automation.WindowPattern]::Pattern)).Close() }
      default { throw "unknown command $($q.cmd)" }
    }
  } catch { $res.ok = $false; $res.error = "$_" }
  [Console]::Out.WriteLine(($res | ConvertTo-Json -Depth 64 -Compress))
}
`;

/** Text for SendKeys: special characters wrapped in braces. */
export function sendKeysText(text: string): string {
  return text.replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`).replace(/\n/g, '{ENTER}');
}

const KEY_NAMES: Record<string, string> = {
  enter: '{ENTER}',
  return: '{ENTER}',
  escape: '{ESC}',
  esc: '{ESC}',
  tab: '{TAB}',
  backspace: '{BACKSPACE}',
  delete: '{DELETE}',
  home: '{HOME}',
  end: '{END}',
  pageup: '{PGUP}',
  pagedown: '{PGDN}',
  arrowup: '{UP}',
  arrowdown: '{DOWN}',
  arrowleft: '{LEFT}',
  arrowright: '{RIGHT}',
  up: '{UP}',
  down: '{DOWN}',
  left: '{LEFT}',
  right: '{RIGHT}',
  space: ' ',
  insert: '{INSERT}',
};

/** "Control+Shift+S" -> "^+s", "Enter" -> "{ENTER}", "F5" -> "{F5}". */
export function sendKeysChord(chord: string): string {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const mods = parts
    .map((m) => ({ control: '^', ctrl: '^', shift: '+', alt: '%' })[m.toLowerCase()] ?? '')
    .join('');
  const k =
    KEY_NAMES[key.toLowerCase()] ??
    (/^f\d{1,2}$/i.test(key) ? `{${key.toUpperCase()}}` : sendKeysText(key.toLowerCase()));
  return mods + k;
}

/**
 * Where the helper script lives: one fixed folder per user (%LOCALAPPDATA%\playblocks\uia), named
 * by the script's hash. A fixed place (not a fresh temp folder each time) lets a security product
 * be told to trust it once, and it is written only when the script changes.
 */
export function uiaScriptPath(env: NodeJS.ProcessEnv = process.env): string {
  const hash = createHash('sha256').update(SCRIPT).digest('hex').slice(0, 12);
  return join(env.LOCALAPPDATA ?? tmpdir(), 'playblocks', 'uia', `uia-${hash}.ps1`);
}

function writeScript(): string {
  const file = uiaScriptPath();
  if (!existsSync(file)) {
    mkdirSync(join(file, '..'), { recursive: true });
    const part = `${file}.${process.pid}.tmp`;
    writeFileSync(part, SCRIPT);
    renameSync(part, file); // other processes see the whole script or none
  }
  return file;
}

/** Arguments of the long-lived PowerShell UI Automation helper. */
export function uiaHelperArgs(script: string): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script];
}

/** The helper talks JSON lines over stdio and never shows a console window. */
export function uiaSpawnOptions(): SpawnOptionsWithoutStdio {
  return { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true };
}

export class PowerShellUiaBackend implements UiaBackend {
  readonly name = 'powershell';
  #proc?: ChildProcessWithoutNullStreams;
  #id = 0;
  #waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();

  #start(): ChildProcessWithoutNullStreams {
    if (this.#proc) return this.#proc;
    if (process.platform !== 'win32') throw new PbError('E_UNSUPPORTED', 'the Windows driver needs Windows');
    const file = writeScript();
    const proc = spawn('powershell.exe', uiaHelperArgs(file), uiaSpawnOptions());
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m: { id: number; ok: boolean; result?: unknown; error?: string };
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      const w = this.#waiting.get(m.id);
      this.#waiting.delete(m.id);
      if (!w) return;
      if (m.ok) w.res(m.result);
      else w.rej(new PbError('E_STATE', `UI Automation: ${m.error}`));
    });
    proc.on('exit', () => {
      for (const w of this.#waiting.values()) w.rej(new PbError('E_IO', 'UI Automation helper exited'));
      this.#waiting.clear();
      this.#proc = undefined;
    });
    this.#proc = proc;
    return proc;
  }

  request<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    const proc = this.#start();
    const id = ++this.#id;
    return new Promise<T>((res, rej) => {
      this.#waiting.set(id, { res: res as (v: unknown) => void, rej });
      proc.stdin.write(JSON.stringify({ id, cmd, args }) + '\n');
    });
  }

  attach(t: WindowTarget) {
    return this.request<{ pid: number; root: string }>('attach', { ...t });
  }
  tree(root: string) {
    return this.request<UiaNode>('tree', { root });
  }
  async click(x: number, y: number, o: { button?: MouseButton; count?: number } = {}) {
    await this.request('click', { x, y, button: o.button ?? 'left', count: o.count ?? 1 });
  }
  async move(x: number, y: number) {
    await this.request('move', { x, y });
  }
  async wheel(x: number, y: number, dx: number, dy: number) {
    await this.request('wheel', { x, y, dx, dy });
  }
  async type(text: string) {
    await this.request('keys', { keys: sendKeysText(text) });
  }
  async keys(chord: string) {
    await this.request('keys', { keys: sendKeysChord(chord) });
  }
  async setValue(id: string, value: string) {
    await this.request('setValue', { id, value });
  }
  async focus(id: string) {
    await this.request('focus', { id });
  }
  async resize(root: string, width: number, height: number) {
    await this.request('resize', { root, width, height });
  }
  async screenshot(r: [number, number, number, number]) {
    return Buffer.from(
      await this.request<string>('screenshot', { x: r[0], y: r[1], w: r[2], h: r[3] }),
      'base64',
    );
  }
  async close(root: string) {
    await this.request('close', { root }).catch(() => {});
    this.#proc?.stdin.end();
  }
}

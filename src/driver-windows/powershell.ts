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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
}
"@
$A = [System.Windows.Automation.AutomationElement]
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
          $p = Start-Process -FilePath $a.app -PassThru
          for ($i = 0; $i -lt 100 -and $p.MainWindowHandle -eq 0; $i++) { Start-Sleep -Milliseconds 100; $p.Refresh() }
          $el = $A::FromHandle($p.MainWindowHandle); $procId = $p.Id
        } else {
          $cond = [System.Windows.Automation.Condition]::TrueCondition
          foreach ($w in $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)) {
            if (($a.window -and $w.Current.Name -like "$($a.window)*") -or ($a.pid -and $w.Current.ProcessId -eq $a.pid)) { $el = $w; break }
          }
          if ($el) { $procId = $el.Current.ProcessId }
        }
        if (-not $el) { throw 'window not found' }
        [PbInput]::SetForegroundWindow([IntPtr]$el.Current.NativeWindowHandle) | Out-Null
        $rid = Rid $el; $cache[$rid] = $el
        $res.result = @{ pid = $procId; root = $rid }
      }
      'tree' { $res.result = Dump $cache[$a.root] 0 }
      'click' {
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        $down = 2; $up = 4; if ($a.button -eq 'right') { $down = 8; $up = 16 }
        for ($i = 0; $i -lt [Math]::Max(1, [int]$a.count); $i++) { Mouse $down 0; Mouse $up 0 }
      }
      'move' { [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null }
      'wheel' {
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        if ($a.dy) { Mouse 0x800 (-[int]($a.dy * 1.2)) }
        if ($a.dx) { Mouse 0x1000 ([int]($a.dx * 1.2)) }
      }
      'keys' { [System.Windows.Forms.SendKeys]::SendWait($a.keys) }
      'setValue' { (Pat $cache[$a.id] ([System.Windows.Automation.ValuePattern]::Pattern)).SetValue($a.value) }
      'focus' { $cache[$a.id].SetFocus() }
      'resize' {
        $e = $cache[$a.root]; $r = $e.Current.BoundingRectangle
        [PbInput]::MoveWindow([IntPtr]$e.Current.NativeWindowHandle, [int]$r.X, [int]$r.Y, [int]$a.width, [int]$a.height, $true) | Out-Null
      }
      'screenshot' {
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
    const file = join(mkdtempSync(join(tmpdir(), 'pb-uia-')), 'uia.ps1');
    writeFileSync(file, SCRIPT);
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
      rmSync(dirname(file), { recursive: true, force: true }); // the pb-uia-* folder holds only the script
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

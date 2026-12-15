// Windows backend: a long-lived PowerShell process using System.Windows.Automation for
// the tree and patterns, and user32 input (SetCursorPos, mouse_event, SendInput for text,
// SendKeys for chords) for human-tier input. JSON lines over stdio.
//
// Verification: first run on a real Windows 11 PC on 2026-12-02 (docs/regression/hcr.md,
// section 3b). Antivirus behaviour checks may flag the helper script (it compiles C# that
// moves the mouse and sends keys); it lives in %LOCALAPPDATA%\playblocks\uia so it can be
// excluded once.
import {
  type ChildProcessWithoutNullStreams,
  type SpawnOptionsWithoutStdio,
  spawn,
  spawnSync,
} from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PbError } from '../registry/index.ts';
import type { MouseButton, OverlayShape, UiaBackend, WindowInfo, WindowTarget } from './backend.ts';
import type { UiaNode } from './uia.ts';

/** A word read by OCR: its text, its line, and its box in screen pixels. */
export interface OcrWord {
  text: string;
  line: string;
  rect: [number, number, number, number];
}

export const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
# Win32 and Windows Forms controls (buttons, edits, combo boxes of classic apps) get their real
# UI Automation types from the client-side providers; without them every one is a Pane (R14-5).
# The registration throws on some PCs (Casita PC, 2026-12-05: "Object reference not set"); the
# reason is kept and reported with each tree, and MSAA roles stand in (below).
$ProvidersNote = 'loaded'
try {
  Add-Type -AssemblyName UIAutomationClientsideProviders
  # The provider table first (the documented call); the assembly name as a second way.
  try {
    [System.Windows.Automation.ClientSettings]::RegisterClientSideProviders([UIAutomationClientsideProviders.UIAutomationClientSideProviders]::ClientSideProviderDescriptionTable)
  } catch {
    [System.Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly([UIAutomationClientsideProviders.UIAutomationClientSideProviders].Assembly.GetName())
  }
} catch { $ProvidersNote = "not loaded: $($_.Exception.Message)" }
# MSAA (oleacc) roles of a control's own window: a second opinion for controls UI Automation only
# calls a Pane (Windows Forms check boxes and radio buttons read as 44 and 45 there).
$MsaaOk = $true
try {
  Add-Type -ReferencedAssemblies Accessibility @"
using System; using System.Runtime.InteropServices; using Accessibility;
public static class PbMsaa {
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out object acc);
  public static int Role(IntPtr h) {
    if (h == IntPtr.Zero) return 0;
    try {
      Guid g = new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); object o;
      if (AccessibleObjectFromWindow(h, 0xFFFFFFFC, ref g, out o) != 0 || o == null) return 0;
      object r = ((IAccessible)o).get_accRole(0);
      return r is int ? (int)r : 0;
    } catch { return 0; }
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, System.Text.StringBuilder l, uint flags, uint ms, out IntPtr result);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr result);
  // A window's own text (WM_GETTEXT): a WinForms label's caption when its accessible name is set
  // to something else ("Status" names it; "Ready" is what it shows).
  public static string Text(IntPtr h) {
    if (h == IntPtr.Zero) return null;
    try {
      IntPtr len;
      if (SendMessageTimeout(h, 0x000E, IntPtr.Zero, IntPtr.Zero, 2, 200, out len) == IntPtr.Zero) return null;
      int n = (int)len; if (n <= 0 || n > 4000) return null;
      var sb = new System.Text.StringBuilder(n + 1); IntPtr got;
      if (SendMessageTimeout(h, 0x000D, (IntPtr)(n + 1), sb, 2, 200, out got) == IntPtr.Zero) return null;
      return sb.ToString();
    } catch { return null; }
  }
}
"@
} catch { $MsaaOk = $false }
function WinText($h) { if (-not $MsaaOk) { return $null }; try { return [PbMsaa]::Text([IntPtr][int64]$h) } catch { return $null } }
function MsaaRole($h) { if (-not $MsaaOk) { return 0 }; try { return [PbMsaa]::Role([IntPtr][int64]$h) } catch { return 0 } }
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
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public INPUTUNION u; }
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  static INPUT Key(ushort vk, ushort scan, uint flags) {
    INPUT i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = flags; return i;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern short VkKeyScanEx(char ch, IntPtr hkl);
  [DllImport("user32.dll")] public static extern IntPtr GetKeyboardLayout(uint thread);
  [DllImport("user32.dll")] public static extern uint MapVirtualKeyEx(uint code, uint mapType, IntPtr hkl);
  [DllImport("user32.dll")] public static extern short GetKeyState(int vk);
  // Windows drops input to a window of a higher integrity level (an app run as administrator)
  // and SendInput then reports that nothing was sent: say so instead of reporting ok.
  static void Send(System.Collections.Generic.List<INPUT> list, int batch, int gap) {
    int size = Marshal.SizeOf(typeof(INPUT));
    for (int k = 0; k < list.Count; k += batch) {
      INPUT[] chunk = list.GetRange(k, Math.Min(batch, list.Count - k)).ToArray();
      uint sent = SendInput((uint)chunk.Length, chunk, size);
      if (sent == 0 && chunk.Length > 0) { list.Clear(); throw new Exception("Windows blocked the input (the window may run as administrator; run PlayBlocks as administrator too)"); }
      if (gap > 0) System.Threading.Thread.Sleep(gap);
    }
    list.Clear();
  }
  // Mouse input through SendInput too, so a blocked click is reported like blocked keys.
  public static void MouseInput(uint flags, int data) {
    INPUT i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = (uint)data;
    var list = new System.Collections.Generic.List<INPUT>(); list.Add(i); Send(list, 1, 0);
  }
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
  // One injection of the whole gesture. A single button-down waits until a WinForms DoDragDrop
  // returns, which is never, because the release has not been sent yet. Inserting the press, the
  // moves and the release together lets the drag see the release.
  public static void DragGesture(int x1, int y1, int x2, int y2, bool down, bool up) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    if (vw <= 0 || vh <= 0) { vx = 0; vy = 0; vw = GetSystemMetrics(0); vh = GetSystemMetrics(1); }
    var list = new System.Collections.Generic.List<INPUT>();
    for (int s = 0; s <= 13; s++) {
      INPUT i = new INPUT(); i.type = 0;
      int x = s == 0 ? x1 : x1 + (x2 - x1) * s / 13;
      int y = s == 0 ? y1 : y1 + (y2 - y1) * s / 13;
      i.u.mi.dx = (x - vx) * 65535 / vw;
      i.u.mi.dy = (y - vy) * 65535 / vh;
      // Move, absolute, and scaled to the whole virtual desktop (VIRTUALDESK): without that flag
      // Windows maps the points onto the primary monitor, and a window on another monitor is missed.
      uint f = 0xC001;
      if (s == 0 && down) f |= 2; else if (s == 13 && up) f |= 4;
      i.u.mi.dwFlags = f;
      list.Add(i);
    }
    Send(list, list.Count, 0);
  }
  [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
  [DllImport("advapi32.dll")] public static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr token);
  [DllImport("advapi32.dll")] public static extern bool GetTokenInformation(IntPtr token, int cls, out int info, int len, out int ret);
  [DllImport("kernel32.dll")] public static extern IntPtr GetCurrentProcess();
  static int Elevation(IntPtr proc) {
    IntPtr tok; if (!OpenProcessToken(proc, 8, out tok)) return -1;
    int e, r; bool ok = GetTokenInformation(tok, 20, out e, 4, out r); CloseHandle(tok);
    return ok ? e : -1;
  }
  // True when the window's process runs elevated and this helper does not (its input would be dropped).
  public static bool Elevated(uint pid) {
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return false; // unknown: the SendInput check still catches dropped input
    int them = Elevation(p); CloseHandle(p);
    int me = Elevation(GetCurrentProcess());
    return them == 1 && me != 1;
  }
  [DllImport("user32.dll")] public static extern uint WaitForInputIdle(IntPtr process, uint ms);
  // Wait (at most ms milliseconds) until the app has taken in the input sent so far and waits for more.
  static void Idle(IntPtr proc, int ms) {
    if (proc != IntPtr.Zero) WaitForInputIdle(proc, (uint)ms);
  }
  // Type text as real key presses in the target window's keyboard layout. A character the layout
  // has no plain key for (CJK, emoji, AltGr or dead-key characters) goes as Unicode packets.
  // Windows keeps the character of a packet in one place per app until the app reads it, so two
  // packets in the queue at once both read as the second one. A busy app read "abc def ghi" as
  // "abc iiiiiii", and the two halves of an emoji as two low halves, which no Backspace
  // fixes. So each UTF-16 unit goes as its own packet, and before and after each one the
  // helper waits until the app has taken in what was sent (WaitForInputIdle), with a short pause
  // as a floor. Shift is pressed and released on its own with pauses around the key, because an
  // app that is behind may read the Shift state when it gets to the key, not when the key was
  // sent. "slow" (0 to 3) spaces the keys further; the driver raises it after a mismatch.
  public static void TypeText(string s, IntPtr target, int slow) {
    uint pid; IntPtr hkl = GetKeyboardLayout(GetWindowThreadProcessId(target, out pid));
    IntPtr proc = OpenProcess(0x00100000 | 0x0400, false, pid);
    try {
      bool caps = (GetKeyState(0x14) & 1) != 0;
      int batch = slow == 0 ? 16 : 2, gap = slow == 0 ? 1 : 2 * slow, shiftGap = 3 + 8 * slow;
      var list = new System.Collections.Generic.List<INPUT>();
      ushort ssc = (ushort)MapVirtualKeyEx(0x10, 0, hkl);
      // Shift stays down across a run of shifted characters ("ABC", "!?"), with a pause after
      // pressing and before releasing it, so an app that is behind still sees it for each key.
      bool held = false;
      for (int k = 0; k < s.Length; k++) {
        char c = s[k];
        if (c == '\r') continue;
        bool plainKey = c == '\n' || c == '\t' || c == '\b';
        short r = plainKey || char.IsSurrogate(c) ? (short)-1 : VkKeyScanEx(c, hkl);
        int vk = r & 0xff, mods = (r >> 8) & 0xff;
        bool dead = r != -1 && (MapVirtualKeyEx((uint)vk, 2, hkl) & 0x80000000) != 0;
        bool keyed = r != -1 && (mods & 6) == 0 && !dead;
        bool shift = keyed && (mods & 1) != 0;
        if (keyed && caps && char.IsLetter(c)) shift = !shift;
        if (held && !shift) {
          Send(list, batch, gap); Idle(proc, 100); System.Threading.Thread.Sleep(shiftGap);
          list.Add(Key(0x10, ssc, 2)); Send(list, 1, gap); held = false;
        }
        if (plainKey) {
          ushort key = c == '\n' ? (ushort)0x0D : c == '\t' ? (ushort)0x09 : (ushort)0x08;
          list.Add(Key(key, 0, 0)); list.Add(Key(key, 0, 2)); continue;
        }
        if (keyed) {
          if (shift && !held) {
            Send(list, batch, gap); Idle(proc, 100);
            list.Add(Key(0x10, ssc, 0)); Send(list, 1, shiftGap); held = true;
          }
          ushort sc = (ushort)MapVirtualKeyEx((uint)vk, 0, hkl);
          list.Add(Key((ushort)vk, sc, 0)); list.Add(Key((ushort)vk, sc, 2));
          continue;
        }
        // A packet: the keys before it are taken in first (round 6: plain keys right before a
        // packet were overtaken), then one UTF-16 unit at a time.
        Send(list, batch, gap); Idle(proc, 250);
        int n = char.IsHighSurrogate(c) && k + 1 < s.Length && char.IsLowSurrogate(s[k + 1]) ? 2 : 1;
        for (int j = 0; j < n; j++) {
          list.Add(Key(0, s[k + j], 4)); list.Add(Key(0, s[k + j], 4 | 2)); Send(list, 2, 0);
          Idle(proc, 250);
          System.Threading.Thread.Sleep(6 + 10 * slow);
        }
        k += n - 1;
      }
      if (held) { Send(list, batch, gap); Idle(proc, 100); System.Threading.Thread.Sleep(shiftGap); list.Add(Key(0x10, ssc, 2)); }
      Send(list, batch, gap);
    } finally {
      if (proc != IntPtr.Zero) CloseHandle(proc);
    }
  }
  // Press and release one virtual key (Caps Lock, Num Lock, Scroll Lock: SendKeys puts these back).
  public static void Tap(ushort vk) {
    var list = new System.Collections.Generic.List<INPUT>();
    list.Add(Key(vk, 0, 0)); list.Add(Key(vk, 0, 2)); Send(list, 2, 0);
  }
  public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  // Bring a window to the front (Dan, 2026-12-06 12:21, locked: item 8, "j2"). Windows gives the
  // front only to the process that sent the last input, so the helper sends its own input first: a
  // mouse move of zero distance (the pointer does not move, no key is pressed), then the call, then
  // a check. Grok's Casita run (casita-foreground-2026-12.md): 300 of 300 behind six kinds of app,
  // the typed character landing 300 of 300, median 7 ms, no taskbar flash, also from a windowless
  // process. It replaces the three tiers (Alt tap, minimize and restore).
  public static bool Front(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    if (GetForegroundWindow() == h) return true;
    INPUT i = new INPUT(); i.type = 0; i.u.mi.dx = 0; i.u.mi.dy = 0; i.u.mi.dwFlags = 0x0001;
    SendInput(1, new INPUT[] { i }, Marshal.SizeOf(typeof(INPUT)));
    SetForegroundWindow(h);
    return GetForegroundWindow() == h;
  }
  // The fallback when j2's check fails (Dan, 2026-12-06 12:23: j2 is untested over RDP, on a locked
  // session, with elevated or full-screen windows): the earlier tiers. 1: join the focused window's
  // input and call; 2: with an Alt tap first; 3: a minimize and restore (it flickers).
  public static bool FrontTier(IntPtr h, int tier) {
    if (IsIconic(h)) ShowWindow(h, 9);
    IntPtr fg = GetForegroundWindow();
    if (fg == h) return true;
    uint pid; uint fgThread = GetWindowThreadProcessId(fg, out pid);
    uint me = GetCurrentThreadId();
    bool joined = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (joined) AttachThreadInput(me, fgThread, false);
    if (GetForegroundWindow() == h || tier < 2) return GetForegroundWindow() == h;
    keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h);
    System.Threading.Thread.Sleep(50);
    if (GetForegroundWindow() == h || tier < 3) return GetForegroundWindow() == h;
    ShowWindow(h, 6); ShowWindow(h, 9); SetForegroundWindow(h);
    System.Threading.Thread.Sleep(100);
    return GetForegroundWindow() == h;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
  public static string ClassOf(IntPtr h) { var b = new System.Text.StringBuilder(256); GetClassName(h, b, 256); return b.ToString(); }
  // The window that has the keyboard focus inside the window in front (0 when none).
  [StructLayout(LayoutKind.Sequential)] public struct GUITHREADINFO { public int cbSize; public int flags; public IntPtr hwndActive; public IntPtr hwndFocus; public IntPtr hwndCapture; public IntPtr hwndMenuOwner; public IntPtr hwndMoveSize; public IntPtr hwndCaret; public int caretLeft; public int caretTop; public int caretRight; public int caretBottom; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);
  [DllImport("user32.dll")] public static extern bool IsChild(IntPtr parent, IntPtr h);
  public static IntPtr FocusOf(IntPtr h) {
    uint pid; uint t = GetWindowThreadProcessId(h, out pid);
    var g = new GUITHREADINFO(); g.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
    return GetGUIThreadInfo(t, ref g) ? g.hwndFocus : IntPtr.Zero;
  }
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  // A process's main window, or zero: read once, as the process may end between two reads (Casita
  // retest 3: "Cannot convert argument hwnd, with value ''" once, after a killed helper).
  public static IntPtr MainWindow(System.Diagnostics.Process p) {
    try { p.Refresh(); return p.HasExited ? IntPtr.Zero : p.MainWindowHandle; } catch { return IntPtr.Zero; }
  }
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
}
"@
# Trial switch (Casita retest 2026-12-05: on a scaled screen, paint~ matched 7 to 10 buttons, not
# one): with PLAYBLOCKS_DPI_AWARE=1 the helper is per-monitor DPI aware, so UI Automation boxes,
# the mouse and the window picture all use the screen's real pixels.
if ($env:PLAYBLOCKS_DPI_AWARE -eq '1') { try { [void][PbInput]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch { } }
# The window's own picture, its DPI and the program's main window (Grok's Casita retest, round 3).
# Kept apart from PbInput, so an older Windows without these calls loses only them.
$WinOk = $true
try {
  Add-Type -ReferencedAssemblies System.Drawing @"
using System; using System.Runtime.InteropServices;
public static class PbWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetDpiForSystem();
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
  [DllImport("user32.dll")] static extern IntPtr GetThreadDpiAwarenessContext();
  [DllImport("user32.dll")] static extern int GetAwarenessFromDpiAwarenessContext(IntPtr ctx);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  // How this helper measures: 0 unaware (scaled pixels), 1 system aware, 2 per-monitor aware.
  public static int Awareness() { try { return GetAwarenessFromDpiAwarenessContext(GetThreadDpiAwarenessContext()); } catch { return -1; } }
  public static uint Dpi(IntPtr h) { try { uint d = GetDpiForWindow(h); return d == 0 ? 96 : d; } catch { return 96; } }
  public static uint SystemDpi() { try { uint d = GetDpiForSystem(); return d == 0 ? 96 : d; } catch { return 96; } }
  // The largest visible top-level window of a process: for a program whose main window is not set yet.
  public static IntPtr LargestOf(uint pid) {
    IntPtr best = IntPtr.Zero; long area = 0;
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || !IsWindowVisible(h)) return true;
      RECT r; if (GetWindowRect(h, out r)) { long a = (long)(r.R - r.L) * (r.B - r.T); if (a > area) { area = a; best = h; } }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  // The window's own picture: PrintWindow with PW_RENDERFULLCONTENT (2) in a per-monitor DPI aware
  // context, so it is drawn at its real pixels even when covered or partly off the screen; then
  // scaled to w x h, the pixels the boxes are in. Null when the window could not be drawn.
  public static System.Drawing.Bitmap Shot(IntPtr h, int w, int hh) {
    IntPtr old = IntPtr.Zero;
    try { old = SetThreadDpiAwarenessContext((IntPtr)(-4)); } catch { }
    try {
      RECT r; if (!GetWindowRect(h, out r)) return null;
      int pw = r.R - r.L, ph = r.B - r.T; if (pw <= 0 || ph <= 0) return null;
      var full = new System.Drawing.Bitmap(pw, ph);
      bool ok;
      using (var g = System.Drawing.Graphics.FromImage(full)) {
        IntPtr dc = g.GetHdc();
        try { ok = PrintWindow(h, dc, 2); } finally { g.ReleaseHdc(dc); }
      }
      if (!ok) { full.Dispose(); return null; }
      if (w <= 0 || hh <= 0 || (pw == w && ph == hh)) return full;
      var outp = new System.Drawing.Bitmap(w, hh);
      using (var g = System.Drawing.Graphics.FromImage(outp)) {
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        g.DrawImage(full, 0, 0, w, hh);
      }
      full.Dispose();
      return outp;
    } finally { if (old != IntPtr.Zero) { try { SetThreadDpiAwarenessContext(old); } catch { } } }
  }
}
"@
} catch { $WinOk = $false }
# Batch 13, G154: the overlay over the app. A see-through window (one colour is the transparency
# key), always on top, that lets every click through (WS_EX_TRANSPARENT, HTTRANSPARENT) and never
# takes the focus (WS_EX_NOACTIVATE, MA_NOACTIVATE, shown without activation), lined up with the
# app's window and following it every 100 ms (hidden while the app is minimized). It runs its own
# message loop on a thread of its own, so the helper's request loop never waits on it. Shapes come
# as lines of tab-separated fields: kind, x, y, w, h (relative to the window; -1 with no box), text.
# Drawn without smoothing, so no edge pixels blend into the key colour. Kept apart, so a Windows
# where it does not compile loses only the overlay.
$OverlayOk = $true
try {
  Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing @"
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Drawing2D;
using System.Drawing.Text; using System.Runtime.InteropServices; using System.Threading; using System.Windows.Forms;
public class PbOverlayForm : Form {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  public static readonly Color Key = Color.FromArgb(255, 1, 254, 1);
  public IntPtr Target;
  public List<string[]> Shapes = new List<string[]>();
  System.Windows.Forms.Timer timer;
  public PbOverlayForm() {
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; TopMost = true;
    StartPosition = FormStartPosition.Manual; BackColor = Key; TransparencyKey = Key;
    DoubleBuffered = true; Text = "PlayBlocks overlay"; Location = new Point(-32000, -32000); Size = new Size(1, 1);
    timer = new System.Windows.Forms.Timer(); timer.Interval = 100; timer.Tick += delegate { Follow(); }; timer.Start();
  }
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get {
    CreateParams cp = base.CreateParams;
    cp.ExStyle |= 0x80000 | 0x20 | 0x8 | 0x8000000 | 0x80;
    return cp;
  } }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x21) { m.Result = (IntPtr)3; return; }
    if (m.Msg == 0x84) { m.Result = (IntPtr)(-1); return; }
    base.WndProc(ref m);
  }
  public void Follow() {
    if (Target == IntPtr.Zero || !IsWindow(Target) || IsIconic(Target) || !IsWindowVisible(Target) || Shapes.Count == 0) {
      if (Visible) Hide(); return;
    }
    RECT r; if (!GetWindowRect(Target, out r)) return;
    if (!Visible) Show();
    if (Left != r.L || Top != r.T || Width != r.R - r.L || Height != r.B - r.T)
      SetWindowPos(Handle, new IntPtr(-1), r.L, r.T, r.R - r.L, r.B - r.T, 0x10);
    else SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x1 | 0x2 | 0x10);
  }
  static int N(string v) { int n; return int.TryParse(v, out n) ? n : -1; }
  protected override void OnPaint(PaintEventArgs e) {
    Graphics g = e.Graphics; g.SmoothingMode = SmoothingMode.None; g.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;
    Color accent = Color.FromArgb(255, 255, 122, 0), ink = Color.FromArgb(255, 31, 41, 55);
    using (Font font = new Font("Segoe UI", 9f, FontStyle.Bold))
    using (Pen pen = new Pen(accent, 3f)) using (Brush back = new SolidBrush(ink)) using (Brush white = new SolidBrush(Color.White))
    using (Brush card = new SolidBrush(Color.FromArgb(255, 255, 251, 235))) using (Brush acc = new SolidBrush(accent)) {
      foreach (string[] s in Shapes) {
        string kind = s[0]; string text = s.Length > 5 ? s[5] : "";
        bool has = N(s[3]) > 0 && N(s[4]) > 0;
        Rectangle b = has ? new Rectangle(N(s[1]), N(s[2]), N(s[3]), N(s[4])) : new Rectangle(Width - 24, 24, 0, 0);
        if (kind == "highlight" || kind == "border" || kind == "spotlight" || kind == "magnifier" || kind == "cursor" || kind == "caret") {
          if (has) { Rectangle o = b; o.Inflate(4, 4); g.DrawRectangle(pen, o); }
        } else if (kind == "arrow") {
          if (has) {
            Point tip = new Point(b.Left - 2, b.Top + b.Height / 2), tail = new Point(Math.Max(4, tip.X - 70), Math.Max(4, tip.Y - 50));
            g.DrawLine(pen, tail, tip);
            g.FillPolygon(acc, new Point[] { tip, new Point(tip.X - 14, tip.Y - 2), new Point(tip.X - 6, tip.Y - 13) });
          }
        } else if (kind == "badge") {
          Rectangle c = new Rectangle(b.Left - 10, b.Top - 10, 22, 22); g.FillEllipse(acc, c);
          g.DrawString(text, font, white, c, new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center });
        } else {
          // label, comment: a dark tag above the element; question cards and checklists: a light card.
          bool light = kind == "question" || kind == "checklist" || kind == "comment";
          SizeF sz = g.MeasureString(text, font, 280);
          int w = (int)sz.Width + 16, h = (int)sz.Height + 12;
          int x = has ? b.Left : b.Left - w, y = has ? b.Top - h - 6 : b.Top;
          if (light && has) { x = b.Right + 10; y = b.Top; }
          if (x + w > Width) x = Math.Max(0, Width - w - 4); if (y < 0) y = has ? b.Bottom + 6 : 4;
          Rectangle t = new Rectangle(x, y, w, h);
          g.FillRectangle(light ? card : back, t);
          if (light) g.DrawRectangle(pen, t);
          g.DrawString(text, font, light ? back : white, new RectangleF(x + 8, y + 6, w - 12, h - 8));
        }
      }
    }
  }
}
public static class PbOverlay {
  static PbOverlayForm form;
  public static void Set(IntPtr target, string spec) {
    if (form == null || form.IsDisposed) {
      ManualResetEvent ready = new ManualResetEvent(false);
      Thread t = new Thread(delegate () {
        PbOverlayForm f = new PbOverlayForm(); IntPtr h = f.Handle; form = f; ready.Set(); Application.Run(f);
      });
      t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start();
      if (!ready.WaitOne(5000)) throw new Exception("the overlay window did not start");
    }
    List<string[]> shapes = new List<string[]>();
    foreach (string line in (spec ?? "").Split('\n')) if (line.Length > 0) shapes.Add(line.Split('\t'));
    PbOverlayForm fm = form;
    fm.Invoke((MethodInvoker)delegate { fm.Target = target; fm.Shapes = shapes; fm.Follow(); fm.Invalidate(); });
  }
  public static void Close() {
    PbOverlayForm fm = form; form = null;
    if (fm != null && !fm.IsDisposed) fm.BeginInvoke((MethodInvoker)delegate { fm.Close(); });
  }
}
"@
} catch { $OverlayOk = $false; $OverlayNote = "$_" }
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
  $n = [ordered]@{ type = ($c.ControlType.ProgrammaticName -replace '^ControlType\.', ''); name = $c.Name; automationId = $c.AutomationId; className = $c.ClassName; localType = $c.LocalizedControlType; enabled = $c.IsEnabled; offscreen = $c.IsOffscreen; focused = $c.HasKeyboardFocus; password = $c.IsPassword; runtimeId = (Rid $e) }
  $r = $c.BoundingRectangle
  if (-not $r.IsEmpty) { $n.rect = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }
  if ($n.type -eq 'Pane' -and $c.NativeWindowHandle) { $m = MsaaRole $c.NativeWindowHandle; if ($m) { $n.msaaRole = $m } }
  if ($n.type -eq 'Text' -and $c.NativeWindowHandle) { $t = WinText $c.NativeWindowHandle; if ($t -and $t -ne $c.Name) { $n.winText = $t } }
  $p = Pat $e ([System.Windows.Automation.TogglePattern]::Pattern); if ($p) { $n.toggle = "$($p.Current.ToggleState)" }
  $p = Pat $e ([System.Windows.Automation.ExpandCollapsePattern]::Pattern); if ($p) { $n.expand = "$($p.Current.ExpandCollapseState)" }
  $p = Pat $e ([System.Windows.Automation.WindowPattern]::Pattern); if ($p) { $n.winState = "$($p.Current.WindowVisualState)" }
  $p = Pat $e ([System.Windows.Automation.ValuePattern]::Pattern); if ($p -and -not $c.IsPassword) { $n.value = $p.Current.Value }
  $p = Pat $e ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($p) { $n.selected = $p.Current.IsSelected }
  $p = Pat $e ([System.Windows.Automation.ScrollPattern]::Pattern); if ($p) { $n.scroll = @{ h = $p.Current.HorizontalScrollPercent; v = $p.Current.VerticalScrollPercent; hView = $p.Current.HorizontalViewSize; vView = $p.Current.VerticalViewSize } }
  $cache[$n.runtimeId] = $e
  if ($depth -lt 40) {
    $kids = New-Object System.Collections.ArrayList
    $w = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $ch = $w.GetFirstChild($e)
    while ($ch -ne $null -and $kids.Count -lt 2000) { [void]$kids.Add((Dump $ch ($depth + 1))); $ch = $w.GetNextSibling($ch) }
    if ($ch -ne $null) { $n.cut = 'children' }
    if ($kids.Count) { $n.children = $kids }
  } elseif ([System.Windows.Automation.TreeWalker]::ControlViewWalker.GetFirstChild($e) -ne $null) { $n.cut = 'children' }
  return $n
}
# Bulk fetching (composite rebuild C5): one cache request brings every property of every element
# in the subtree in one cross-process call, instead of about 15 calls per element. Elements stay
# live (Full mode), so actions still work on them. Any failure falls back to the walk above.
$CpValue = [System.Windows.Automation.ValuePattern]::ValueProperty
$CpToggle = [System.Windows.Automation.TogglePattern]::ToggleStateProperty
$CpExpand = [System.Windows.Automation.ExpandCollapsePattern]::ExpandCollapseStateProperty
$CpSelected = [System.Windows.Automation.SelectionItemPattern]::IsSelectedProperty
$CpWin = [System.Windows.Automation.WindowPattern]::WindowVisualStateProperty
$CpHScroll = [System.Windows.Automation.ScrollPattern]::HorizontalScrollPercentProperty
$CpVScroll = [System.Windows.Automation.ScrollPattern]::VerticalScrollPercentProperty
$CpHView = [System.Windows.Automation.ScrollPattern]::HorizontalViewSizeProperty
$CpVView = [System.Windows.Automation.ScrollPattern]::VerticalViewSizeProperty
function NewCacheRequest {
  $cr = New-Object System.Windows.Automation.CacheRequest
  foreach ($prop in @($AE::ControlTypeProperty, $AE::NameProperty, $AE::AutomationIdProperty, $AE::ClassNameProperty, $AE::LocalizedControlTypeProperty, $AE::IsEnabledProperty, $AE::IsOffscreenProperty, $AE::HasKeyboardFocusProperty, $AE::IsPasswordProperty, $AE::BoundingRectangleProperty, $AE::RuntimeIdProperty, $AE::NativeWindowHandleProperty, $CpValue, $CpToggle, $CpExpand, $CpWin, $CpSelected, $CpHScroll, $CpVScroll, $CpHView, $CpVView)) { $cr.Add($prop) }
  # The patterns too: without them their properties come back unsupported (the walk marked the
  # selected tab and list items; the cache did not, Casita PC 2026-12-05).
  foreach ($pat in @([System.Windows.Automation.TogglePattern]::Pattern, [System.Windows.Automation.ExpandCollapsePattern]::Pattern, [System.Windows.Automation.ValuePattern]::Pattern, [System.Windows.Automation.SelectionItemPattern]::Pattern, [System.Windows.Automation.ScrollPattern]::Pattern, [System.Windows.Automation.WindowPattern]::Pattern)) { $cr.Add($pat) }
  $cr.TreeScope = [System.Windows.Automation.TreeScope]::Subtree
  $cr.TreeFilter = [System.Windows.Automation.Automation]::ControlViewCondition
  $cr.AutomationElementMode = [System.Windows.Automation.AutomationElementMode]::Full
  return $cr
}
function RidC($e) { (($e.GetCachedPropertyValue($AE::RuntimeIdProperty)) -join '.') }
function CachedVal($e, $prop) { $v = $e.GetCachedPropertyValue($prop, $true); if ($v -eq $AE::NotSupported) { return $null }; return $v }
function DumpCached($e, $depth) {
  $c = $e.Cached
  $n = [ordered]@{ type = ($c.ControlType.ProgrammaticName -replace '^ControlType\.', ''); name = $c.Name; automationId = $c.AutomationId; className = $c.ClassName; localType = $c.LocalizedControlType; enabled = $c.IsEnabled; offscreen = $c.IsOffscreen; focused = $c.HasKeyboardFocus; password = $c.IsPassword; runtimeId = (RidC $e) }
  $r = $c.BoundingRectangle
  if (-not $r.IsEmpty) { $n.rect = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }
  if ($n.type -eq 'Pane' -and $c.NativeWindowHandle) { $m = MsaaRole $c.NativeWindowHandle; if ($m) { $n.msaaRole = $m } }
  # A label's caption when its accessible name says something else (Casita retest 2026-12-05).
  if ($n.type -eq 'Text' -and $c.NativeWindowHandle) { $t = WinText $c.NativeWindowHandle; if ($t -and $t -ne $c.Name) { $n.winText = $t } }
  $v = CachedVal $e $CpToggle; if ($v -ne $null) { $n.toggle = "$v" }
  $v = CachedVal $e $CpExpand; if ($v -ne $null) { $n.expand = "$v" }
  $v = CachedVal $e $CpWin; if ($v -ne $null) { $n.winState = "$v" }
  if (-not $c.IsPassword) { $v = CachedVal $e $CpValue; if ($v -ne $null) { $n.value = [string]$v } }
  $v = CachedVal $e $CpSelected; if ($v -ne $null) { $n.selected = [bool]$v }
  # The cache still leaves out selected = true on the selected tab or radio (Casita retest,
  # 2026-12-05): for the kinds that can be selected, ask the live element (one call each).
  if (-not $n.selected -and $n.type -in @('TabItem', 'RadioButton', 'ListItem', 'TreeItem', 'DataItem')) { try { $p = Pat $e ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($p) { $n.selected = $p.Current.IsSelected } } catch { } }
  $v = CachedVal $e $CpVScroll; if ($v -ne $null) { $n.scroll = @{ h = (CachedVal $e $CpHScroll); v = $v; hView = (CachedVal $e $CpHView); vView = (CachedVal $e $CpVView) } }
  $cache[$n.runtimeId] = $e
  if ($depth -lt 40) {
    $kids = New-Object System.Collections.ArrayList
    foreach ($ch in $e.CachedChildren) { if ($kids.Count -ge 2000) { $n.cut = 'children'; break }; [void]$kids.Add((DumpCached $ch ($depth + 1))) }
    if ($kids.Count) { $n.children = $kids }
  } elseif ($e.CachedChildren.Count) { $n.cut = 'children' }
  return $n
}
function DumpBulk($root) {
  if ($env:PLAYBLOCKS_UIA_CACHE -eq '0') { $t = Dump $root 0; $t.bulk = 'walk'; $t.providers = $ProvidersNote; return $t }
  try {
    $cr = NewCacheRequest
    $ctx = $cr.Activate()
    try { $got = $root.GetUpdatedCache($cr) } finally { $ctx.Dispose() }
    $t = DumpCached $got 0; $t.bulk = 'cache'; $t.providers = $ProvidersNote; return $t
  } catch {
    $t = Dump $root 0; $t.bulk = "walk ($($_.Exception.Message))"; $t.providers = $ProvidersNote; return $t
  }
}
# OCR through WinRT from Windows PowerShell 5.1 (composite rebuild C10): load the types, then wait
# on WinRT's async calls through .NET's AsTask.
function OcrAwait($op, [Type]$t) {
  $m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' } | Select-Object -First 1
  $task = $m.MakeGenericMethod($t).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  return $task.Result
}
function OcrWords([byte[]]$bytes, [int]$ox, [int]$oy) {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if (-not $engine) { throw 'Windows OCR is not available here (no OCR language installed)' }
  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $writer = New-Object Windows.Storage.Streams.DataWriter($stream)
  $writer.WriteBytes($bytes)
  $null = OcrAwait ($writer.StoreAsync()) ([UInt32])
  $stream.Seek(0)
  $decoder = OcrAwait ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = OcrAwait ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = OcrAwait ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $words = New-Object System.Collections.ArrayList
  foreach ($line in $result.Lines) {
    foreach ($w in $line.Words) {
      $r = $w.BoundingRect
      [void]$words.Add([ordered]@{ text = $w.Text; line = $line.Text; rect = @([int]($r.X + $ox), [int]($r.Y + $oy), [int]$r.Width, [int]$r.Height) })
    }
  }
  return $words
}
$RootH = [IntPtr]::Zero; $RootPid = 0; $RootId = ''; $Elevated = $false
# Input goes to the session's window only. A helper with no window (it restarted) refuses input
# instead of sending it to whatever window is in front (C1).
function Need {
  if ($RootH -eq [IntPtr]::Zero) { throw 'no window is attached (the desktop helper restarted); start the session again' }
  if ($Elevated) { throw 'the window runs as administrator, so Windows drops input from PlayBlocks; run PlayBlocks as administrator too' }
}
# Bring the window to the front first, and refuse a point that another program's window covers
# (a click there would land in that program).
function Front {
  Need
  # Windows 11 Notepad stays the foreground window after Minimize and parks itself at -32000.
  # The same-process check below would then return and leave it there, so a Close click has no
  # on-screen point. Restore first, as resize does, and give the window a moment to lay out.
  if ([PbInput]::IsIconic($RootH)) { [PbInput]::ShowWindow($RootH, 9) | Out-Null; Start-Sleep -Milliseconds 250 }
  # One of the program's own popups (an open menu) in front counts: activating the main window would close it.
  if ([PbInput]::PidOf([PbInput]::GetForegroundWindow()) -eq $RootPid) { return }
  # One method, no ladder (item 8, "j2"): own input, the call, a check; a few tries 50 ms apart.
  for ($i = 0; $i -lt 3; $i++) { if ([PbInput]::Front($RootH)) { return }; Start-Sleep -Milliseconds 50 }
  # j2's check failed: the earlier tiers, as a fallback (Dan, 2026-12-06 12:23).
  foreach ($tier in 1, 2, 2, 3) { if ([PbInput]::FrontTier($RootH, $tier)) { return }; Start-Sleep -Milliseconds 50 }
  $fg = [PbInput]::GetForegroundWindow(); $fp = [PbInput]::PidOf($fg)
  throw "Windows did not bring the session's window to the front: $(ProcName $fp) (process $fp, window class $([PbInput]::ClassOf($fg))) has it; click the window once and retry"
}
function Hit($x, $y) {
  Need
  $pt = New-Object PbInput+POINT; $pt.X = [int]$x; $pt.Y = [int]$y
  $h = [PbInput]::GetAncestor([PbInput]::WindowFromPoint($pt), 2)
  if ($h -eq $RootH) { return }
  $p = [PbInput]::PidOf($h)
  if ($p -eq $RootPid) { return } # the program's own menus and popups
  throw "point $x,$y is covered by another program's window (process $p, $(ProcName $p))"
}
function ValueOf($e) {
  if (-not $e) { return $null }
  $p = Pat $e ([System.Windows.Automation.ValuePattern]::Pattern)
  if ($p) { return [string]$p.Current.Value }
  return $null
}
function Mouse($flags, $data) { [PbInput]::MouseInput([uint32]$flags, [int]$data) }
# Paste as a person does: keep the person's clipboard (every format it holds: text, an image, a
# file list), put the text there and press Ctrl+V. The clipboard is given back by a second request
# once the driver has seen the text arrive in the field (pasteDone), not after a fixed pause.
$SavedClip = $null
function SaveClipboard {
  $copy = New-Object System.Windows.Forms.DataObject
  $any = $false
  try {
    $d = [System.Windows.Forms.Clipboard]::GetDataObject()
    if ($d) {
      foreach ($f in $d.GetFormats($false)) {
        try { $v = $d.GetData($f, $false); if ($v -ne $null) { $copy.SetData($f, $false, $v); $any = $true } } catch {}
      }
    }
  } catch {}
  if ($any) { return $copy } else { return $null }
}
function Paste($text) {
  $script:SavedClip = SaveClipboard
  [System.Windows.Forms.Clipboard]::SetText($text)
  [System.Windows.Forms.SendKeys]::SendWait('^v')
}
function PasteDone {
  try {
    if ($script:SavedClip -ne $null) { [System.Windows.Forms.Clipboard]::SetDataObject($script:SavedClip, $true, 5, 100) }
    else { [System.Windows.Forms.Clipboard]::Clear() }
  } catch {}
  $script:SavedClip = $null
}
# Requests and replies are UTF-8 both ways. [Console]::In used the OEM code page, so "café" arrived
# as "cafÃ©" (R1d); the requests also carry non-ASCII as \u escapes, which any code page reads.
$Utf8 = New-Object System.Text.UTF8Encoding $false
$PbIn = New-Object System.IO.StreamReader -ArgumentList ([Console]::OpenStandardInput()), $Utf8
$PbOut = New-Object System.IO.StreamWriter -ArgumentList ([Console]::OpenStandardOutput()), $Utf8
$PbOut.AutoFlush = $true
while ($true) {
  $line = $PbIn.ReadLine()
  if ($line -eq $null) { break }
  $q = $line | ConvertFrom-Json
  $res = [ordered]@{ id = $q.id; ok = $true }
  try {
    $a = $q.args
    switch ($q.cmd) {
      'attach' {
        $el = $null; $procId = 0; $found = $null; $openMs = $null
        if ($a.app) {
          $base = [System.IO.Path]::GetFileNameWithoutExtension($a.app)
          # Close may only target this program (or a Store app's frame). Set before the
          # window is chosen, so a window found by mistake is not closed with the session.
          $script:ExpectProc = $base
          $before = @{}
          foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) { $before[(Rid $w)] = 1 }
          # A URI (ms-settings:, a protocol handler) has no program to start: Explorer opens it and
          # exits, and the window is then looked for as for any app that hands its start on
          # (Casita retest 2026-12-05: Start-Process could not start ms-settings: itself).
          $isUri = $a.app -match '^[A-Za-z][A-Za-z0-9+.-]+:'
          $fgBefore = [PbInput]::GetForegroundWindow()
          # The embedded web graft (C11): the launched app's own arguments and environment (a
          # DevTools port for an Electron or WebView2 app), for this child only.
          $envKept = @{}
          if ($a.env) { foreach ($k in $a.env.PSObject.Properties.Name) { $envKept[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, [string]$a.env.$k) } }
          try {
            if ($isUri) { $p = Start-Process -FilePath 'explorer.exe' -ArgumentList $a.app -PassThru }
            elseif ($a.args -and @($a.args).Count) { $p = Start-Process -FilePath $a.app -ArgumentList @($a.args) -PassThru }
            else { $p = Start-Process -FilePath $a.app -PassThru }
          } finally {
            foreach ($k in $envKept.Keys) { [Environment]::SetEnvironmentVariable($k, $envKept[$k]) }
          }
          # One deadline for opening an app (R13-3), well under a test's own limit, and one loop
          # that takes whichever shows first: the started process's main window (the only thing
          # looked for in the first 2 s while it runs); else (packaged
          # apps such as Windows 11 Notepad hand the start to another process, or open a tab in a
          # window already open) a new window of that program; after 3 s a new
          # ApplicationFrameHost window (Store apps such as Calculator). Another program's
          # window is not taken: a save dialog was adopted as the app and then closed.
          # After 5 s, the program's window that was already open. Which one it was is reported.
          $limit = if ($a.deadlineMs) { [int]$a.deadlineMs } else { 15000 }
          $sw = [System.Diagnostics.Stopwatch]::StartNew()
          while (-not $el -and $sw.ElapsedMilliseconds -lt $limit) {
            $mh = [PbInput]::MainWindow($p)
            if ($mh -ne [IntPtr]::Zero) {
              try { $el = $AE::FromHandle($mh); $procId = $p.Id; $found = 'its main window'; break } catch { $el = $null }
            }
            # A program that keeps running gets a moment to show its own main window first (R14-5:
            # a WinForms window seen before it is shown can be replaced by the one it shows); a
            # program that handed its start on (exited) is looked for at once.
            if (-not $p.HasExited -and $sw.ElapsedMilliseconds -lt 2000) { Start-Sleep -Milliseconds 50; continue }
            $old = $null; $fresh = $null
            foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) {
              # Only windows a person could see: shown, on screen, with a size.
              try { if ($w.Current.IsOffscreen -or $w.Current.BoundingRectangle.IsEmpty) { continue } } catch { continue }
              $isNew = -not $before.ContainsKey((Rid $w))
              if ((ProcName $w.Current.ProcessId) -eq $base) {
                if ($isNew) { $el = $w; $found = "a new window of $base"; break }
                if (-not $old) { $old = $w }
              } elseif ($isNew -and -not $fresh -and $w.Current.Name -and (ProcName $w.Current.ProcessId) -eq 'ApplicationFrameHost') { $fresh = $w }
            }
            # A URI names no program: the window it opens (or brings back, when the app was open
            # already) comes to the front (Casita retest 2: Settings was open, nothing was found).
            if (-not $el -and $isUri -and $sw.ElapsedMilliseconds -ge 1000) {
              $fg = [PbInput]::GetForegroundWindow()
              if ($fg -ne [IntPtr]::Zero -and $fg -ne $fgBefore) {
                try { $w = $AE::FromHandle($fg); if ($w.Current.Name -and $w.Current.ClassName -ne 'Shell_TrayWnd') { $el = $w; $found = 'the window that came to the front' } } catch {}
              } elseif ($fg -ne [IntPtr]::Zero -and $sw.ElapsedMilliseconds -ge 2000) {
                # The app was open and already in front (Casita retest 3: Settings, 3 of 3 timed
                # out): a Store app's frame in front is the window the link went to. A desktop
                # program in front (a terminal, an editor) is never taken this way.
                try { $w = $AE::FromHandle($fg); if ($w.Current.Name -and $w.Current.ClassName -eq 'ApplicationFrameWindow') { $el = $w; $found = 'the Store app already in front' } } catch {}
              }
            }
            if (-not $el -and $fresh -and $sw.ElapsedMilliseconds -ge 3000) { $el = $fresh; $found = 'a new named window' }
            if (-not $el -and $old -and $sw.ElapsedMilliseconds -ge 5000) { $el = $old; $found = "the open window of $base" }
            if (-not $el) { Start-Sleep -Milliseconds 50 }
          }
          # The window found may be shown before its controls are (or replaced by the one the
          # program goes on to show): wait, within the deadline and for at most 3 s, until it has
          # controls; a window that went away is taken again from the program's main window (R14-5).
          if ($el) {
            $settle = [System.Diagnostics.Stopwatch]::StartNew()
            while ($settle.ElapsedMilliseconds -lt 3000 -and $sw.ElapsedMilliseconds -lt $limit) {
              try {
                if ($el.FindFirst([System.Windows.Automation.TreeScope]::Children, $TopCond)) { break }
              } catch {
                $mh = [PbInput]::MainWindow($p)
                if ($mh -ne [IntPtr]::Zero) { try { $el = $AE::FromHandle($mh); $procId = $p.Id; $found = "$found, then its main window" } catch {} }
              }
              Start-Sleep -Milliseconds 100
            }
            # The program's own main window, once it has one, wins over a window found another way.
            try {
              $mh = [PbInput]::MainWindow($p)
              if ($mh -ne [IntPtr]::Zero) {
                $h = 0; try { $h = $el.Current.NativeWindowHandle } catch {}
                if ([IntPtr]$h -ne $mh) { $el = $AE::FromHandle($mh); $procId = $p.Id; $found = "$found, then its main window" }
              }
            } catch {}
          }
          if ($el) { if (-not $procId) { $procId = $el.Current.ProcessId } }
          else {
            if (-not $p.HasExited) { try { $p.Kill() } catch {} }
            throw "$($a.app) started but showed no window in $([math]::Round($limit / 1000)) s (looked for: its main window, a new window of $base, a new named window, an open window of $base)"
          }
          $openMs = $sw.ElapsedMilliseconds
        } elseif ($a.desktop) {
          # The desktop: the taskbar window (Start, the search box, pinned and running apps).
          $c = New-Object System.Windows.Automation.PropertyCondition ([System.Windows.Automation.AutomationElement]::ClassNameProperty), 'Shell_TrayWnd'
          $el = $AE::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $c)
          if ($el) { $procId = $el.Current.ProcessId }
        } else {
          $script:ExpectProc = ''
          foreach ($w in $AE::RootElement.FindAll($TopScope, $TopCond)) {
            if (($a.window -and $w.Current.Name -like "$($a.window)*") -or ($a.pid -and $w.Current.ProcessId -eq $a.pid)) { $el = $w; break }
          }
          if ($el) { $procId = $el.Current.ProcessId }
        }
        if (-not $el) { throw 'window not found' }
        $script:RootH = [IntPtr]$el.Current.NativeWindowHandle; $script:RootPid = $procId
        $script:Elevated = [PbInput]::Elevated([uint32]$procId)
        [void][PbInput]::Front($RootH)
        $rid = Rid $el; $cache[$rid] = $el; $script:RootId = $rid
        # A window that was open before the start (Windows 11 Notepad opens a tab in it) is not
        # this session's: it must never be closed with the session (G206).
        $pre = [bool]($a.app -and $before -and $before.ContainsKey($rid))
        $res.result = @{ pid = $procId; root = $rid; found = $found; ms = $openMs; preexisting = $pre }
      }
      'tree' {
        # Keep only the root and the latest dump's elements (C9: the cache grew without bound).
        $root = $cache[$a.root]; if (-not $root) { throw 'no window is attached (the desktop helper restarted); start the session again' }
        $script:cache = @{}; $cache[$RootId] = $root; $cache[$a.root] = $root
        $res.result = DumpBulk $root
      }
      'click' {
        Front; Hit $a.x $a.y
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        $down = 2; $up = 4; if ($a.button -eq 'right') { $down = 8; $up = 16 }
        for ($i = 0; $i -lt [Math]::Max(1, [int]$a.count); $i++) { Mouse $down 0; Mouse $up 0 }
      }
      'move' { Front; Hit $a.x $a.y; [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null }
      'drag' {
        # Press, move and release as one injection. A lone button-down waits inside a WinForms
        # DoDragDrop, which does not return until the release, so the release was never sent.
        # A corner (G151) keeps the button down across both straight legs.
        Front; Hit $a.x1 $a.y1
        if ($null -ne $a.cx) {
          [PbInput]::DragGesture([int]$a.x1, [int]$a.y1, [int]$a.cx, [int]$a.cy, $true, $false)
          [PbInput]::DragGesture([int]$a.cx, [int]$a.cy, [int]$a.x2, [int]$a.y2, $false, $true)
        } else {
          [PbInput]::DragGesture([int]$a.x1, [int]$a.y1, [int]$a.x2, [int]$a.y2, $true, $true)
        }
      }
      'wheel' {
        Front; Hit $a.x $a.y
        [PbInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
        if ($a.dy) { Mouse 0x800 (-[int]($a.dy * 1.2)) }
        if ($a.dx) { Mouse 0x1000 ([int]($a.dx * 1.2)) }
      }
      'keys' { Front; [System.Windows.Forms.SendKeys]::SendWait($a.keys) }
      'text' {
        Front
        # Typing goes where the keyboard focus is: check it is inside the session's window first
        # (Grok's foreground run: a window in front whose focus was nowhere lost the characters).
        $fh = [PbInput]::FocusOf($RootH)
        # (A Store app's content sits in a child window of another process: a child counts as inside.)
        if ($fh -ne [IntPtr]::Zero -and $fh -ne $RootH -and -not [PbInput]::IsChild($RootH, $fh) -and [PbInput]::PidOf($fh) -ne $RootPid) { throw "the keyboard focus is in another program ($(ProcName ([PbInput]::PidOf($fh)))), so typed text would go there; click the field first" }
        [PbInput]::TypeText([string]$a.text, $RootH, [int]$a.slow)
      }
      'value' { $res.result = ValueOf $cache[$a.id] }
      'paste' { Front; Paste ([string]$a.text) }
      'pasteDone' { PasteDone }
      'front' { Front }
      'tap' { Front; [PbInput]::Tap([uint16]$a.vk) }
      'hasFocus' { $res.result = [bool]$cache[$a.id].Current.HasKeyboardFocus }
      'setValue' { (Pat $cache[$a.id] ([System.Windows.Automation.ValuePattern]::Pattern)).SetValue($a.value) }
      'focus' { $cache[$a.id].SetFocus() }
      'resize' {
        $e = $cache[$a.root]; $h = [IntPtr]$e.Current.NativeWindowHandle
        # A minimized window has no rectangle (Infinity): restore it first, as a person would.
        if ([PbInput]::IsIconic($h)) { [PbInput]::ShowWindow($h, 9) | Out-Null; Start-Sleep -Milliseconds 250 }
        Front
        $r = $e.Current.BoundingRectangle
        if ($r.IsEmpty -or [double]::IsInfinity($r.X) -or [double]::IsInfinity($r.Y)) { throw 'the window has no position on screen' }
        [PbInput]::MoveWindow($h, [int]$r.X, [int]$r.Y, [int]$a.width, [int]$a.height, $true) | Out-Null
      }
      'ocr' {
        # Windows' own OCR (composite rebuild C10; best effort, never required: Microsoft supports it
        # only for apps with package identity). Words with their boxes, in screen pixels.
        Need
        $bmp = New-Object System.Drawing.Bitmap ([int]$a.w), ([int]$a.h)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen([int]$a.x, [int]$a.y, 0, 0, $bmp.Size)
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp)
        $res.result = OcrWords $ms.ToArray() ([int]$a.x) ([int]$a.y)
      }
      'ocrfile' {
        # The same engine, over a picture file rather than the screen. A box crops before the read.
        if (-not (Test-Path -LiteralPath ([string]$a.file))) { throw "no picture file $($a.file)" }
        $bytes = [System.IO.File]::ReadAllBytes([string]$a.file)
        $ox = 0; $oy = 0
        if ($null -ne $a.w) {
          $src = [System.Drawing.Bitmap]::FromStream((New-Object System.IO.MemoryStream (, $bytes)))
          $bmp = New-Object System.Drawing.Bitmap ([int]$a.w), ([int]$a.h)
          $g = [System.Drawing.Graphics]::FromImage($bmp)
          $dest = New-Object System.Drawing.Rectangle 0, 0, ([int]$a.w), ([int]$a.h)
          $srcRect = New-Object System.Drawing.Rectangle ([int]$a.x), ([int]$a.y), ([int]$a.w), ([int]$a.h)
          $g.DrawImage($src, $dest, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
          $ms = New-Object System.IO.MemoryStream
          $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp)
          $bytes = $ms.ToArray()
          $ox = [int]$a.x; $oy = [int]$a.y
          $g.Dispose(); $bmp.Dispose(); $src.Dispose()
        }
        $res.result = OcrWords $bytes $ox $oy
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
      'mainwindow' {
        Need
        $mh = [IntPtr]::Zero
        try { $mh = [PbInput]::MainWindow((Get-Process -Id $RootPid -ErrorAction Stop)) } catch {}
        if ($mh -eq [IntPtr]::Zero -and $WinOk) { $mh = [PbWin]::LargestOf([uint32]$RootPid) }
        $changed = $false
        if ($mh -ne [IntPtr]::Zero -and $mh -ne $RootH) {
          $el = $AE::FromHandle($mh)
          $script:RootH = $mh
          $rid = Rid $el; $cache[$rid] = $el; $script:RootId = $rid; $changed = $true
        }
        $res.result = @{ root = $RootId; changed = $changed }
      }
      'windowinfo' {
        Need
        $info = [ordered]@{ dpi = 96; aware = -1 }
        if ($WinOk) { $info.dpi = [int][PbWin]::Dpi($RootH); $info.aware = [PbWin]::Awareness(); $info.systemDpi = [int][PbWin]::SystemDpi() }
        try { $wa = [System.Windows.Forms.Screen]::FromHandle($RootH).WorkingArea; $info.screen = @([int]$wa.X, [int]$wa.Y, [int]$wa.Width, [int]$wa.Height) } catch {}
        $res.result = $info
      }
      'windowshot' {
        Need
        if (-not $WinOk) { throw 'PrintWindow is not available here' }
        $bmp = [PbWin]::Shot($RootH, [int]$a.w, [int]$a.h)
        if (-not $bmp) { throw 'PrintWindow did not draw the window' }
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
        $res.result = [Convert]::ToBase64String($ms.ToArray())
      }
      'overlay' {
        if (-not $OverlayOk) { throw "the overlay window could not be built here: $OverlayNote" }
        if ([string]$a.spec) {
          if ($RootH -eq [IntPtr]::Zero) { throw 'no window is attached (the desktop helper restarted); start the session again' }
          [PbOverlay]::Set($RootH, [string]$a.spec)
        } else { [PbOverlay]::Close() }
      }
      'close' {
        if ($OverlayOk) { [PbOverlay]::Close() }
        $e = $cache[$a.root]
        $pn = ProcName $RootPid
        # The program this session launched, or a Store app's frame. Nothing else:
        # a save dialog adopted by mistake must not be closed.
        if ($e -and $pn -and (($pn -eq $script:ExpectProc) -or ($pn -eq 'ApplicationFrameHost'))) {
          (Pat $e ([System.Windows.Automation.WindowPattern]::Pattern)).Close()
        }
      }
      default { throw "unknown command $($q.cmd)" }
    }
  } catch { $res.ok = $false; $res.error = "$_" }
  # Each tree level is two JSON levels (the node, its children list): 40 levels need 82 (C8).
  $PbOut.WriteLine(($res | ConvertTo-Json -Depth 100 -Compress))
}
`;

/**
 * The overlay's shapes for the helper: one line each, tab-separated kind, x, y, w, h (-1 with no
 * box) and text (tabs and line breaks in the text become spaces).
 */
export function overlaySpec(shapes: OverlayShape[]): string {
  const clean = (t: string) => t.replace(/[\t\r\n]+/g, ' ').trim();
  return shapes
    .map((s) =>
      [
        clean(s.kind),
        ...(s.box ?? [-1, -1, 0, 0]).map((n) => String(Math.round(n))),
        clean(s.text ?? ''),
      ].join('\t'),
    )
    .join('\n');
}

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
  printscreen: '{PRTSC}',
  pause: '{BREAK}',
  pgup: '{PGUP}',
  pgdn: '{PGDN}',
  del: '{DELETE}',
};

const LOCK_KEYS: Record<string, number> = { capslock: 0x14, numlock: 0x90, scrolllock: 0x91 };

/** "Control+Shift+S" -> "^+s", "Enter" -> "{ENTER}", "F5" -> "{F5}". */
export function sendKeysChord(chord: string): string {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const mods = parts
    .map((m) => ({ control: '^', ctrl: '^', shift: '+', alt: '%' })[m.toLowerCase()] ?? '')
    .join('');
  const named =
    KEY_NAMES[key.toLowerCase()] ?? (/^f\d{1,2}$/i.test(key) ? `{${key.toUpperCase()}}` : undefined);
  // A one-character key types that character; an unknown key name is an error (CapsLock used to be
  // typed as the letters "capslock").
  if (!named && [...key].length !== 1)
    throw new PbError('E_INPUT', `unknown key "${key}"`, {
      candidates: [...Object.keys(KEY_NAMES), ...Object.keys(LOCK_KEYS), 'F1-F24', 'a single character'],
    });
  const k = named ?? sendKeysText(key.toLowerCase());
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

function writeScriptFor(platform: string): string {
  return platform === 'win32' && process.platform === 'win32' ? writeScript() : 'uia.ps1';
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

/** JSON with every non-ASCII character as a \\u escape, so the helper reads it whatever its code page. */
export function asciiJson(v: unknown): string {
  return JSON.stringify(v).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** Arguments of the long-lived PowerShell UI Automation helper. */
export function uiaHelperArgs(script: string): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script];
}

/** The helper talks JSON lines over stdio and never shows a console window. */
export function uiaSpawnOptions(): SpawnOptionsWithoutStdio {
  return { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true };
}

/** How the backend starts the helper; tests pass a fake that speaks the same JSON lines. */
export type HelperSpawn = (
  cmd: string,
  args: string[],
  opts: SpawnOptionsWithoutStdio,
) => ChildProcessWithoutNullStreams;

/** Per-command time limits in ms: long enough for a slow app, short enough not to hang a session. */
export function requestTimeout(cmd: string, args: Record<string, unknown> = {}): number {
  if (cmd === 'attach' || cmd === 'tree') return 120_000;
  if (cmd === 'ocr' || cmd === 'ocrfile') return 60_000;
  if (cmd === 'text' || cmd === 'paste') return 30_000 + 200 * String(args.text ?? '').length;
  return 30_000;
}

export class PowerShellUiaBackend implements UiaBackend {
  readonly name = 'powershell';
  #proc?: ChildProcessWithoutNullStreams;
  #id = 0;
  #waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void; timer: NodeJS.Timeout }>();
  #spawn: HelperSpawn;
  #platform: string;
  #timeout: typeof requestTimeout;
  /** Set once a window is attached: a helper that dies after that cannot carry on. */
  #attached = false;
  #dead?: PbError;
  /** The attached window's process, to close a launched window when the helper is gone. */
  #pid?: number;
  #closePid: (pid: number) => void;

  constructor(
    opts: {
      spawn?: HelperSpawn;
      platform?: string;
      timeout?: typeof requestTimeout;
      closePid?: (pid: number) => void;
    } = {},
  ) {
    this.#spawn = opts.spawn ?? ((c, a, o) => spawn(c, a, o));
    // Without /F: the program is asked to close its windows, as clicking X would.
    this.#closePid =
      opts.closePid ??
      ((pid) => {
        spawnSync('taskkill.exe', ['/PID', String(pid)], { windowsHide: true, timeout: 5000 });
      });
    this.#platform = opts.platform ?? process.platform;
    this.#timeout = opts.timeout ?? requestTimeout;
  }

  #fail(e: PbError): void {
    for (const w of this.#waiting.values()) {
      clearTimeout(w.timer);
      w.rej(e);
    }
    this.#waiting.clear();
  }

  /** The helper is gone: every waiting call fails, and an attached session is dead. */
  #lost(e: PbError, proc: ChildProcessWithoutNullStreams): void {
    if (this.#proc !== proc) return;
    this.#proc = undefined;
    if (this.#attached)
      this.#dead = new PbError('E_STATE', 'the desktop helper stopped; start the session again', {
        possibleCause:
          'the helper may have crashed or been ended (session stop, then session start; input never goes to an unchecked window)',
      });
    this.#fail(e);
  }

  #start(): ChildProcessWithoutNullStreams {
    if (this.#proc) return this.#proc;
    if (this.#platform !== 'win32') throw new PbError('E_UNSUPPORTED', 'the Windows driver needs Windows');
    const file = writeScriptFor(this.#platform);
    const proc = this.#spawn('powershell.exe', uiaHelperArgs(file), uiaSpawnOptions());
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
      clearTimeout(w.timer);
      if (m.ok) w.res(m.result);
      else w.rej(new PbError('E_STATE', `UI Automation: ${m.error}`));
    });
    proc.on('error', (e: NodeJS.ErrnoException) =>
      this.#lost(
        e.code === 'ENOENT'
          ? new PbError('E_UNSUPPORTED', 'powershell.exe could not be started', {
              possibleCause: 'Windows PowerShell may be missing or blocked on this machine',
            })
          : new PbError('E_IO', `UI Automation helper: ${e.message}`),
        proc,
      ),
    );
    proc.stdin.on('error', (e) =>
      this.#lost(new PbError('E_IO', `UI Automation helper: ${e.message}`), proc),
    );
    proc.on('exit', () => this.#lost(new PbError('E_IO', 'UI Automation helper exited'), proc));
    this.#proc = proc;
    return proc;
  }

  request<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    if (this.#dead) return Promise.reject(this.#dead);
    let proc: ChildProcessWithoutNullStreams;
    try {
      proc = this.#start();
    } catch (e) {
      return Promise.reject(e);
    }
    const id = ++this.#id;
    return new Promise<T>((res, rej) => {
      // A UI Automation call that never returns (a modal owned by another thread) would hang
      // every later call: kill the helper and fail them all with the command's name.
      const timer = setTimeout(
        () => {
          this.#lost(
            new PbError('E_TIMEOUT', `UI Automation "${cmd}" did not answer; the helper was stopped`),
            proc,
          );
          proc.kill();
        },
        this.#timeout(cmd, args),
      );
      this.#waiting.set(id, { res: res as (v: unknown) => void, rej, timer });
      proc.stdin.write(`${asciiJson({ id, cmd, args })}\n`);
    });
  }

  async attach(t: WindowTarget) {
    const r = await this.request<{ pid: number; root: string; found?: string; ms?: number }>('attach', {
      ...t,
    });
    this.#attached = true;
    this.#pid = r?.pid || undefined;
    return r;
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
  async drag(x1: number, y1: number, x2: number, y2: number, corner?: { x: number; y: number }) {
    await this.request('drag', { x1, y1, x2, y2, ...(corner ? { cx: corner.x, cy: corner.y } : {}) });
  }
  async wheel(x: number, y: number, dx: number, dy: number) {
    await this.request('wheel', { x, y, dx, dy });
  }
  async type(text: string, opts: { slow?: number } = {}) {
    await this.request('text', { text, slow: opts.slow ?? 0 });
  }
  async value(id: string) {
    return this.request<string | null>('value', { id });
  }
  async hasFocus(id: string) {
    return this.request<boolean>('hasFocus', { id });
  }
  async front() {
    await this.request('front', {});
  }
  async keys(chord: string) {
    // The lock keys go as real key presses: SendKeys restores their state after sending.
    const lock = LOCK_KEYS[chord.trim().toLowerCase()];
    if (lock) await this.request('tap', { vk: lock });
    else await this.request('keys', { keys: sendKeysChord(chord) });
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
  /** Words read from the screen by Windows' own OCR, best effort. */
  async ocr(r: [number, number, number, number]): Promise<OcrWord[]> {
    return this.request<OcrWord[]>('ocr', { x: r[0], y: r[1], w: r[2], h: r[3] });
  }
  /** Words in a picture file. A box is x,y,w,h inside the picture. No window is attached. */
  async ocrFile(file: string, box?: [number, number, number, number]): Promise<OcrWord[]> {
    return this.request<OcrWord[]>('ocrfile', {
      file,
      ...(box ? { x: box[0], y: box[1], w: box[2], h: box[3] } : {}),
    });
  }
  async screenshot(r: [number, number, number, number]) {
    return Buffer.from(
      await this.request<string>('screenshot', { x: r[0], y: r[1], w: r[2], h: r[3] }),
      'base64',
    );
  }
  /** Re-read the program's main window (Casita retest, round 3: a fresh Notepad's first window was replaced). */
  async mainWindow() {
    return this.request<{ root: string; changed: boolean }>('mainwindow', {});
  }
  async windowInfo() {
    return this.request<WindowInfo>('windowinfo', {});
  }
  /** Batch 13, G154: draw the overlay over the window, or (no shapes) take it away. */
  async overlay(shapes: OverlayShape[]) {
    await this.request('overlay', { spec: overlaySpec(shapes) });
  }
  async windowShot(w: number, h: number) {
    return Buffer.from(await this.request<string>('windowshot', { w, h }), 'base64');
  }
  async paste(text: string, landed?: () => Promise<void>) {
    await this.request('paste', { text });
    try {
      await landed?.();
    } finally {
      // The person's clipboard comes back once the text has landed (or the paste failed).
      await this.request('pasteDone', {}).catch(() => {});
    }
  }
  /** Close the window only when the session launched it; always end the helper, killing a stuck one. */
  /** Stop a helper that never attached to a window (a one-shot picture read). */
  end(): void {
    const proc = this.#proc;
    this.#proc = undefined;
    proc?.kill();
  }

  async close(root: string, opts: { launched?: boolean } = {}) {
    const proc = this.#proc;
    if (opts.launched && proc && !this.#dead) {
      const timer = new Promise((r) => setTimeout(r, 5000).unref?.());
      await Promise.race([this.request('close', { root }).catch(() => {}), timer]);
    } else if (opts.launched && this.#pid && (this.#dead || !proc)) {
      // The helper is gone: close the window the session launched through its process.
      try {
        this.#closePid(this.#pid);
      } catch {
        // already gone
      }
    }
    this.#attached = false;
    this.#dead = undefined;
    this.#pid = undefined;
    if (!proc) return;
    proc.stdin.end();
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    const t = setTimeout(() => proc.kill(), 2000);
    t.unref?.();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 2500).unref?.())]);
    clearTimeout(t);
    if (this.#proc === proc) this.#proc = undefined;
  }
}

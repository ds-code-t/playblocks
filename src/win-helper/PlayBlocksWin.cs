// The PlayBlocks Windows helper: one small program, built from this file, that does everything
// PlayBlocks needs from Windows itself (UI Automation, MSAA, input, window pictures, OCR, the
// overlay, the clipboard, screens, the proxy settings and the login start of a machine server).
// Node starts it directly and talks to it in JSON lines over stdin and stdout, one request per
// line, one reply per line, in order; it ends when stdin closes. It runs as the user, with no
// script host, no compiler and nothing written to disk.
//
// Written in C# 5 for .NET Framework 4.8 (part of Windows 10 and 11), so Windows' own compiler
// (csc.exe in the .NET Framework folder) builds it as well as the .NET SDK does.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using Accessibility;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

[assembly: AssemblyTitle("PlayBlocks Windows helper")]
[assembly: AssemblyDescription("Reads and drives Windows apps for PlayBlocks tests through UI Automation")]
[assembly: AssemblyCompany("PlayBlocks")]
[assembly: AssemblyProduct("PlayBlocks")]
[assembly: AssemblyCopyright("PlayBlocks contributors")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace PlayBlocks.Win {

  // MSAA (oleacc) roles and a window's own text (WM_GETTEXT): second opinions for controls UI
  // Automation only calls a Pane (Windows Forms check boxes and radio buttons read as 44 and 45
  // there), and a WinForms label's caption when its accessible name says something else.
  static class Msaa {
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out object acc);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, StringBuilder l, uint flags, uint ms, out IntPtr result);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr result);
    public static int Role(IntPtr h) {
      if (h == IntPtr.Zero) return 0;
      try {
        Guid g = new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); object o;
        if (AccessibleObjectFromWindow(h, 0xFFFFFFFC, ref g, out o) != 0 || o == null) return 0;
        object r = ((IAccessible)o).get_accRole(0);
        return r is int ? (int)r : 0;
      } catch { return 0; }
    }
    public static string Text(IntPtr h) {
      if (h == IntPtr.Zero) return null;
      try {
        IntPtr len;
        if (SendMessageTimeout(h, 0x000E, IntPtr.Zero, IntPtr.Zero, 2, 200, out len) == IntPtr.Zero) return null;
        int n = (int)len; if (n <= 0 || n > 4000) return null;
        StringBuilder sb = new StringBuilder(n + 1); IntPtr got;
        if (SendMessageTimeout(h, 0x000D, (IntPtr)(n + 1), sb, 2, 200, out got) == IntPtr.Zero) return null;
        return sb.ToString();
      } catch { return null; }
    }
  }

  // Human-tier input and the window in front.
  static class Input {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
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
    static void Send(List<INPUT> list, int batch, int gap) {
      int size = Marshal.SizeOf(typeof(INPUT));
      for (int k = 0; k < list.Count; k += batch) {
        INPUT[] chunk = list.GetRange(k, Math.Min(batch, list.Count - k)).ToArray();
        uint sent = SendInput((uint)chunk.Length, chunk, size);
        if (sent == 0 && chunk.Length > 0) { list.Clear(); throw new Exception("Windows blocked the input (the window may run as administrator; run PlayBlocks as administrator too)"); }
        if (gap > 0) Thread.Sleep(gap);
      }
      list.Clear();
    }
    // Mouse input through SendInput too, so a blocked click is reported like blocked keys.
    public static void MouseInput(uint flags, int data) {
      INPUT i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = (uint)data;
      List<INPUT> list = new List<INPUT>(); list.Add(i); Send(list, 1, 0);
    }
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
    // One injection of the whole gesture. A single button-down waits until a WinForms DoDragDrop
    // returns, which is never, because the release has not been sent yet. Inserting the press, the
    // moves and the release together lets the drag see the release.
    public static void DragGesture(int x1, int y1, int x2, int y2, bool down, bool up) {
      int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
      if (vw <= 0 || vh <= 0) { vx = 0; vy = 0; vw = GetSystemMetrics(0); vh = GetSystemMetrics(1); }
      List<INPUT> list = new List<INPUT>();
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
    [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr token);
    [DllImport("advapi32.dll")] static extern bool GetTokenInformation(IntPtr token, int cls, out int info, int len, out int ret);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    // TokenElevation of a process: 1 elevated, 0 not, -1 unknown (TOKEN_QUERY only).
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
    [DllImport("user32.dll")] static extern uint WaitForInputIdle(IntPtr process, uint ms);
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
        List<INPUT> list = new List<INPUT>();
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
            Send(list, batch, gap); Idle(proc, 100); Thread.Sleep(shiftGap);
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
          // A packet: the keys before it are taken in first (plain keys right before a packet were
          // overtaken), then one UTF-16 unit at a time.
          Send(list, batch, gap); Idle(proc, 250);
          int n = char.IsHighSurrogate(c) && k + 1 < s.Length && char.IsLowSurrogate(s[k + 1]) ? 2 : 1;
          for (int j = 0; j < n; j++) {
            list.Add(Key(0, s[k + j], 4)); list.Add(Key(0, s[k + j], 4 | 2)); Send(list, 2, 0);
            Idle(proc, 250);
            Thread.Sleep(6 + 10 * slow);
          }
          k += n - 1;
        }
        if (held) { Send(list, batch, gap); Idle(proc, 100); Thread.Sleep(shiftGap); list.Add(Key(0x10, ssc, 2)); }
        Send(list, batch, gap);
      } finally {
        if (proc != IntPtr.Zero) CloseHandle(proc);
      }
    }
    // Press and release one virtual key (Caps Lock, Num Lock, Scroll Lock: SendKeys puts these back).
    public static void Tap(ushort vk) {
      List<INPUT> list = new List<INPUT>();
      list.Add(Key(vk, 0, 0)); list.Add(Key(vk, 0, 2)); Send(list, 2, 0);
    }
    public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
    // Bring a window to the front. Windows gives the front only to the process that sent the last
    // input, so the helper sends its own input first: a mouse move of zero distance (the pointer
    // does not move, no key is pressed), then the call, then a check.
    public static bool Front(IntPtr h) {
      if (IsIconic(h)) ShowWindow(h, 9);
      if (GetForegroundWindow() == h) return true;
      INPUT i = new INPUT(); i.type = 0; i.u.mi.dx = 0; i.u.mi.dy = 0; i.u.mi.dwFlags = 0x0001;
      SendInput(1, new INPUT[] { i }, Marshal.SizeOf(typeof(INPUT)));
      SetForegroundWindow(h);
      return GetForegroundWindow() == h;
    }
    // The fallback when that check fails (untested over RDP, on a locked session, with elevated or
    // full-screen windows). 1: join the focused window's input and call; 2: with an Alt tap first;
    // 3: a minimize and restore (it flickers).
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
      Thread.Sleep(50);
      if (GetForegroundWindow() == h || tier < 3) return GetForegroundWindow() == h;
      ShowWindow(h, 6); ShowWindow(h, 9); SetForegroundWindow(h);
      Thread.Sleep(100);
      return GetForegroundWindow() == h;
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    public static string ClassOf(IntPtr h) { StringBuilder b = new StringBuilder(256); GetClassName(h, b, 256); return b.ToString(); }
    // The window that has the keyboard focus inside the window in front (0 when none).
    [StructLayout(LayoutKind.Sequential)] public struct GUITHREADINFO { public int cbSize; public int flags; public IntPtr hwndActive; public IntPtr hwndFocus; public IntPtr hwndCapture; public IntPtr hwndMenuOwner; public IntPtr hwndMoveSize; public IntPtr hwndCaret; public int caretLeft; public int caretTop; public int caretRight; public int caretBottom; }
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);
    [DllImport("user32.dll")] public static extern bool IsChild(IntPtr parent, IntPtr h);
    public static IntPtr FocusOf(IntPtr h) {
      uint pid; uint t = GetWindowThreadProcessId(h, out pid);
      GUITHREADINFO g = new GUITHREADINFO(); g.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
      return GetGUIThreadInfo(t, ref g) ? g.hwndFocus : IntPtr.Zero;
    }
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    // A process's main window, or zero: read once, as the process may end between two reads.
    public static IntPtr MainWindow(Process p) {
      if (p == null) return IntPtr.Zero;
      try { p.Refresh(); return p.HasExited ? IntPtr.Zero : p.MainWindowHandle; } catch { return IntPtr.Zero; }
    }
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
  }

  // The window's own picture, its DPI and the program's main window. Kept apart, so an older
  // Windows without these calls loses only them.
  static class Win {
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
    public static Bitmap Shot(IntPtr h, int w, int hh) {
      IntPtr old = IntPtr.Zero;
      try { old = SetThreadDpiAwarenessContext((IntPtr)(-4)); } catch { }
      try {
        RECT r; if (!GetWindowRect(h, out r)) return null;
        int pw = r.R - r.L, ph = r.B - r.T; if (pw <= 0 || ph <= 0) return null;
        Bitmap full = new Bitmap(pw, ph);
        bool ok;
        using (Graphics g = Graphics.FromImage(full)) {
          IntPtr dc = g.GetHdc();
          try { ok = PrintWindow(h, dc, 2); } finally { g.ReleaseHdc(dc); }
        }
        if (!ok) { full.Dispose(); return null; }
        if (w <= 0 || hh <= 0 || (pw == w && ph == hh)) return full;
        Bitmap outp = new Bitmap(w, hh);
        using (Graphics g = Graphics.FromImage(outp)) {
          g.InterpolationMode = InterpolationMode.HighQualityBicubic;
          g.DrawImage(full, 0, 0, w, hh);
        }
        full.Dispose();
        return outp;
      } finally { if (old != IntPtr.Zero) { try { SetThreadDpiAwarenessContext(old); } catch { } } }
    }
  }

  // The overlay over the app. A see-through window (one colour is the transparency key), always on
  // top, that lets every click through (WS_EX_TRANSPARENT, HTTRANSPARENT) and never takes the focus
  // (WS_EX_NOACTIVATE, MA_NOACTIVATE, shown without activation), lined up with the app's window and
  // following it every 100 ms (hidden while the app is minimized). It runs its own message loop on
  // a thread of its own, so the request loop never waits on it. Shapes come as lines of
  // tab-separated fields: kind, x, y, w, h (relative to the window; -1 with no box), text. Drawn
  // without smoothing, so no edge pixels blend into the key colour.
  class OverlayForm : Forms.Form {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
    public static readonly Color KeyColour = Color.FromArgb(255, 1, 254, 1);
    public IntPtr Target;
    public List<string[]> Shapes = new List<string[]>();
    Forms.Timer timer;
    public OverlayForm() {
      FormBorderStyle = Forms.FormBorderStyle.None; ShowInTaskbar = false; TopMost = true;
      StartPosition = Forms.FormStartPosition.Manual; BackColor = KeyColour; TransparencyKey = KeyColour;
      DoubleBuffered = true; Text = "PlayBlocks overlay"; Location = new Point(-32000, -32000); Size = new Size(1, 1);
      timer = new Forms.Timer(); timer.Interval = 100; timer.Tick += delegate { Follow(); }; timer.Start();
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override Forms.CreateParams CreateParams { get {
      Forms.CreateParams cp = base.CreateParams;
      cp.ExStyle |= 0x80000 | 0x20 | 0x8 | 0x8000000 | 0x80;
      return cp;
    } }
    protected override void WndProc(ref Forms.Message m) {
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
    protected override void OnPaint(Forms.PaintEventArgs e) {
      Graphics g = e.Graphics; g.SmoothingMode = SmoothingMode.None; g.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;
      Color accent = Color.FromArgb(255, 255, 122, 0), ink = Color.FromArgb(255, 31, 41, 55);
      using (Font font = new Font("Segoe UI", 9f, FontStyle.Bold))
      using (Pen pen = new Pen(accent, 3f)) using (Brush back = new SolidBrush(ink)) using (Brush white = new SolidBrush(Color.White))
      using (Brush card = new SolidBrush(Color.FromArgb(255, 255, 251, 235))) using (Brush acc = new SolidBrush(accent)) {
        foreach (string[] s in Shapes) {
          string kind = s[0]; string text = s.Length > 5 ? s[5] : "";
          bool has = s.Length > 4 && N(s[3]) > 0 && N(s[4]) > 0;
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
            StringFormat sf = new StringFormat(); sf.Alignment = StringAlignment.Center; sf.LineAlignment = StringAlignment.Center;
            g.DrawString(text, font, white, c, sf);
          } else {
            // label, comment: a dark tag above the element; question cards and checklists: a light card.
            bool light = kind == "question" || kind == "checklist" || kind == "comment";
            SizeF sz = g.MeasureString(text, font, 280);
            int w = (int)sz.Width + 16, h = (int)sz.Height + 12;
            int x = has ? b.Left : b.Left - w, y = has ? b.Top - h - 6 : b.Top;
            if (light && has) { x = b.Right + 10; y = b.Top; }
            if (x + w > Width) x = Math.Max(0, Width - w - 4);
            if (y < 0) y = has ? b.Bottom + 6 : 4;
            Rectangle t = new Rectangle(x, y, w, h);
            g.FillRectangle(light ? card : back, t);
            if (light) g.DrawRectangle(pen, t);
            g.DrawString(text, font, light ? back : white, new RectangleF(x + 8, y + 6, w - 12, h - 8));
          }
        }
      }
    }
  }

  static class Overlay {
    static OverlayForm form;
    public static void Set(IntPtr target, string spec) {
      if (form == null || form.IsDisposed) {
        ManualResetEvent ready = new ManualResetEvent(false);
        Thread t = new Thread(delegate () {
          OverlayForm f = new OverlayForm(); IntPtr h = f.Handle; form = f; ready.Set(); Forms.Application.Run(f);
        });
        t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start();
        if (!ready.WaitOne(5000)) throw new Exception("the overlay window did not start");
      }
      List<string[]> shapes = new List<string[]>();
      foreach (string line in (spec ?? "").Split('\n')) if (line.Length > 0) shapes.Add(line.Split('\t'));
      OverlayForm fm = form;
      fm.Invoke((Forms.MethodInvoker)delegate { fm.Target = target; fm.Shapes = shapes; fm.Follow(); fm.Invalidate(); });
    }
    public static void Close() {
      OverlayForm fm = form; form = null;
      if (fm != null && !fm.IsDisposed) fm.BeginInvoke((Forms.MethodInvoker)delegate { fm.Close(); });
    }
  }

  // Windows' own OCR (best effort, never required). The WinRT types are reached by name, as the
  // .NET Framework projects them, so building needs no Windows SDK metadata.
  static class Ocr {
    static Type T(string name, string asm) {
      Type t = Type.GetType(name + ", " + asm + ", ContentType=WindowsRuntime");
      if (t == null) throw new Exception("Windows OCR is not available here (" + name + " is missing)");
      return t;
    }
    static MethodInfo asTask;
    // Wait on a WinRT IAsyncOperation<T> through .NET's AsTask.
    static object Await(object op, Type result) {
      if (asTask == null) {
        Type ext = Type.GetType("System.WindowsRuntimeSystemExtensions, System.Runtime.WindowsRuntime, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089", true);
        foreach (MethodInfo m in ext.GetMethods()) {
          ParameterInfo[] ps = m.GetParameters();
          if (m.Name == "AsTask" && ps.Length == 1 && ps[0].ParameterType.Name.StartsWith("IAsyncOperation`")) { asTask = m; break; }
        }
        if (asTask == null) throw new Exception("Windows OCR is not available here (no AsTask)");
      }
      Task task = (Task)asTask.MakeGenericMethod(result).Invoke(null, new object[] { op });
      task.Wait(-1);
      return task.GetType().GetProperty("Result").GetValue(task, null);
    }
    static object Call(object target, string name, params object[] args) {
      Type t = target as Type ?? target.GetType();
      foreach (MethodInfo m in t.GetMethods()) {
        if (m.Name == name && m.GetParameters().Length == args.Length) return m.Invoke(target is Type ? null : target, args);
      }
      throw new Exception("Windows OCR: no method " + name);
    }
    static object Get(object target, string name) { return target.GetType().GetProperty(name).GetValue(target, null); }
    public static List<object> Words(byte[] bytes, int ox, int oy) {
      Type engineT = T("Windows.Media.Ocr.OcrEngine", "Windows.Foundation");
      Type decoderT = T("Windows.Graphics.Imaging.BitmapDecoder", "Windows.Graphics");
      Type bitmapT = T("Windows.Graphics.Imaging.SoftwareBitmap", "Windows.Graphics");
      Type streamT = T("Windows.Storage.Streams.InMemoryRandomAccessStream", "Windows.Storage.Streams");
      Type writerT = T("Windows.Storage.Streams.DataWriter", "Windows.Storage.Streams");
      Type resultT = T("Windows.Media.Ocr.OcrResult", "Windows.Foundation");
      object engine = Call(engineT, "TryCreateFromUserProfileLanguages");
      if (engine == null) throw new Exception("Windows OCR is not available here (no OCR language installed)");
      object stream = Activator.CreateInstance(streamT);
      object writer = Activator.CreateInstance(writerT, new object[] { stream });
      Call(writer, "WriteBytes", new object[] { bytes });
      Await(Call(writer, "StoreAsync"), typeof(uint));
      Call(stream, "Seek", (ulong)0);
      object decoder = Await(Call(decoderT, "CreateAsync", stream), decoderT);
      object bitmap = Await(Call(decoder, "GetSoftwareBitmapAsync"), bitmapT);
      object result = Await(Call(engine, "RecognizeAsync", bitmap), resultT);
      List<object> words = new List<object>();
      foreach (object line in (IEnumerable)Get(result, "Lines")) {
        string lineText = (string)Get(line, "Text");
        foreach (object w in (IEnumerable)Get(line, "Words")) {
          object r = Get(w, "BoundingRect");
          Dictionary<string, object> d = new Dictionary<string, object>();
          d["text"] = (string)Get(w, "Text");
          d["line"] = lineText;
          d["rect"] = new int[] {
            Program.Int(Convert.ToDouble(Get(r, "X")) + ox), Program.Int(Convert.ToDouble(Get(r, "Y")) + oy),
            Program.Int(Convert.ToDouble(Get(r, "Width"))), Program.Int(Convert.ToDouble(Get(r, "Height"))) };
          words.Add(d);
        }
      }
      return words;
    }
  }

  // Machine facts and settings that need no window.
  static class Machine {
    // Every screen: its bounds, whether it is the primary one, and the user's scaling (AppliedDPI).
    public static List<object> Screens() {
      int dpi = 96;
      try {
        object v = Registry.GetValue(@"HKEY_CURRENT_USER\Control Panel\Desktop\WindowMetrics", "AppliedDPI", null);
        if (v is int && (int)v > 0) dpi = (int)v;
      } catch { }
      List<object> list = new List<object>();
      foreach (Forms.Screen s in Forms.Screen.AllScreens) {
        Dictionary<string, object> d = new Dictionary<string, object>();
        d["width"] = s.Bounds.Width; d["height"] = s.Bounds.Height; d["x"] = s.Bounds.X; d["y"] = s.Bounds.Y;
        d["primary"] = s.Primary; d["dpi"] = dpi;
        list.Add(d);
      }
      return list;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WINHTTP_PROXY_INFO { public int dwAccessType; public IntPtr lpszProxy; public IntPtr lpszProxyBypass; }
    [DllImport("winhttp.dll", SetLastError = true)] static extern bool WinHttpGetDefaultProxyConfiguration(ref WINHTTP_PROXY_INFO info);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr h);
    static string Take(IntPtr p) { if (p == IntPtr.Zero) return null; string s = Marshal.PtrToStringUni(p); GlobalFree(p); return s; }

    // The proxy settings as Windows keeps them: the user's Internet Options, then WinHTTP's own.
    public static Dictionary<string, object> Proxy() {
      Dictionary<string, object> d = new Dictionary<string, object>();
      using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Internet Settings")) {
        if (k != null) {
          object en = k.GetValue("ProxyEnable");
          d["enabled"] = en is int && (int)en == 1;
          string server = k.GetValue("ProxyServer") as string, over = k.GetValue("ProxyOverride") as string, pac = k.GetValue("AutoConfigURL") as string;
          if (!string.IsNullOrEmpty(server)) d["server"] = server;
          if (!string.IsNullOrEmpty(over)) d["override"] = over;
          if (!string.IsNullOrEmpty(pac)) d["pac"] = pac;
        } else d["enabled"] = false;
      }
      WINHTTP_PROXY_INFO info = new WINHTTP_PROXY_INFO();
      if (WinHttpGetDefaultProxyConfiguration(ref info)) {
        string proxy = Take(info.lpszProxy), bypass = Take(info.lpszProxyBypass);
        // 3: WINHTTP_ACCESS_TYPE_NAMED_PROXY; anything else goes direct.
        if (info.dwAccessType == 3 && !string.IsNullOrEmpty(proxy)) {
          d["winhttpServer"] = proxy;
          if (!string.IsNullOrEmpty(bypass)) d["winhttpBypass"] = bypass;
        }
      }
      return d;
    }

    // The machine server started at the user's logon: a task in the user's own Task Scheduler
    // folder, run as that user with the least privilege, restarted when it stops. No administrator
    // rights are asked for; Windows refuses the task if its policy does not allow one.
    public static Dictionary<string, object> Autostart(string name, string program, string arguments, string dir, bool remove) {
      Type t = Type.GetTypeFromProgID("Schedule.Service", true);
      object svc = Activator.CreateInstance(t);
      try {
        Invoke(svc, "Connect");
        object folder = Invoke(svc, "GetFolder", @"\");
        Dictionary<string, object> d = new Dictionary<string, object>();
        if (remove) {
          try { Invoke(folder, "DeleteTask", name, 0); d["removed"] = true; } catch { d["removed"] = false; }
          return d;
        }
        string user = Environment.UserDomainName + "\\" + Environment.UserName;
        string xml = "<?xml version=\"1.0\" encoding=\"UTF-16\"?>" +
          "<Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">" +
          "<RegistrationInfo><Description>PlayBlocks machine server for this user</Description></RegistrationInfo>" +
          "<Triggers><LogonTrigger><Enabled>true</Enabled><UserId>" + Esc(user) + "</UserId></LogonTrigger></Triggers>" +
          "<Principals><Principal id=\"Author\"><UserId>" + Esc(user) + "</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>" +
          "<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>" +
          "<StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit>" +
          "<RestartOnFailure><Interval>PT1M</Interval><Count>999</Count></RestartOnFailure><Enabled>true</Enabled></Settings>" +
          "<Actions Context=\"Author\"><Exec><Command>" + Esc(program) + "</Command><Arguments>" + Esc(arguments) + "</Arguments>" +
          "<WorkingDirectory>" + Esc(dir) + "</WorkingDirectory></Exec></Actions></Task>";
        // 6: create or update; 3: run with the user's interactive token (no password stored).
        object task = Invoke(folder, "RegisterTask", name, xml, 6, null, null, 3, null);
        try { Invoke(task, "Run", (object)null); d["started"] = true; } catch (Exception e) { d["started"] = false; d["why"] = Program.Why(e); }
        d["task"] = name;
        return d;
      } finally { Marshal.FinalReleaseComObject(svc); }
    }
    static string Esc(string s) { return System.Security.SecurityElement.Escape(s ?? ""); }
    static object Invoke(object o, string name, params object[] args) {
      return o.GetType().InvokeMember(name, BindingFlags.InvokeMethod, null, o, args);
    }
  }

  static class Program {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static Dictionary<string, AutomationElement> cache = new Dictionary<string, AutomationElement>();
    static IntPtr RootH = IntPtr.Zero;
    static int RootPid = 0;
    static string RootId = "";
    static bool Elevated = false;
    static string ExpectProc = "";
    static object SavedClip = null;
    static string ProvidersNote = "loaded";
    static Dictionary<string, object> a;
    // What a command without a result returns (a result of null is still sent, as "result": null).
    static readonly object None = new object();

    public static int Int(double v) {
      // Rounds half to even, as PlayBlocks has always rounded boxes.
      return Convert.ToInt32(v);
    }
    public static string Why(Exception e) {
      while ((e is TargetInvocationException || e is AggregateException) && e.InnerException != null) e = e.InnerException;
      return e.Message;
    }

    // ---- request arguments ----
    static object Arg(string k) { object v; return a != null && a.TryGetValue(k, out v) ? v : null; }
    static string S(string k) { object v = Arg(k); return v == null ? null : Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture); }
    static double D(string k) { object v = Arg(k); return v == null ? 0 : Convert.ToDouble(v, System.Globalization.CultureInfo.InvariantCulture); }
    static int I(string k) { return Int(D(k)); }
    static bool Has(string k) { return Arg(k) != null; }

    // ---- UI Automation ----
    static string ProcName(int id) { try { return Process.GetProcessById(id).ProcessName; } catch { return ""; } }
    static bool Same(string x, string y) { return string.Equals(x ?? "", y ?? "", StringComparison.OrdinalIgnoreCase); }
    static string Rid(AutomationElement e) { return string.Join(".", e.GetRuntimeId()); }
    static object Pat(AutomationElement e, AutomationPattern p) { object o; return e.TryGetCurrentPattern(p, out o) ? o : null; }
    static string TypeName(ControlType t) { return Regex.Replace(t.ProgrammaticName, "^ControlType\\.", ""); }
    static object Finite(double v) { return double.IsNaN(v) || double.IsInfinity(v) ? null : (object)v; }
    static void Box(Dictionary<string, object> n, System.Windows.Rect r) {
      if (r.IsEmpty || double.IsInfinity(r.X) || double.IsInfinity(r.Y) || double.IsNaN(r.Width)) return;
      n["rect"] = new int[] { Int(r.X), Int(r.Y), Int(r.Width), Int(r.Height) };
    }
    static void Seconds(Dictionary<string, object> n, string type, int hwnd, string name) {
      if (hwnd == 0) return;
      if (type == "Pane") { int m = Msaa.Role(new IntPtr(hwnd)); if (m != 0) n["msaaRole"] = m; }
      if (type == "Text") { string t = Msaa.Text(new IntPtr(hwnd)); if (!string.IsNullOrEmpty(t) && !Same(t, name)) n["winText"] = t; }
    }

    // A list of thousands gives the first of its elements, and past them those that stand in it on the screen: a
    // person sees and presses these, and a picture of the window shows them.
    const int FirstOf = 2000, MostOf = 4000;
    static bool InSight(AutomationElement.AutomationElementInformation c, System.Windows.Rect list) {
      System.Windows.Rect r = c.BoundingRectangle;
      return !c.IsOffscreen && !r.IsEmpty && r.Width > 0 && r.Height > 0 && !list.IsEmpty && r.IntersectsWith(list);
    }
    static void PastFirst(AutomationElement e, System.Windows.Rect list, List<object> kids, int depth) {
      HashSet<string> had = new HashSet<string>();
      foreach (object k in kids) had.Add((string)((Dictionary<string, object>)k)["runtimeId"]);
      Condition shows = new AndCondition(Automation.ControlViewCondition, new PropertyCondition(AutomationElement.IsOffscreenProperty, false));
      foreach (AutomationElement ch in e.FindAll(TreeScope.Children, shows)) {
        if (kids.Count >= MostOf) return;
        if (!had.Contains(Rid(ch)) && InSight(ch.Current, list)) kids.Add(Dump(ch, depth));
      }
    }

    static Dictionary<string, object> Dump(AutomationElement e, int depth) {
      AutomationElement.AutomationElementInformation c = e.Current;
      Dictionary<string, object> n = new Dictionary<string, object>();
      n["type"] = TypeName(c.ControlType); n["name"] = c.Name; n["automationId"] = c.AutomationId; n["className"] = c.ClassName;
      n["localType"] = c.LocalizedControlType; n["enabled"] = c.IsEnabled; n["offscreen"] = c.IsOffscreen; n["focused"] = c.HasKeyboardFocus;
      n["password"] = c.IsPassword; n["runtimeId"] = Rid(e);
      Box(n, c.BoundingRectangle);
      Seconds(n, (string)n["type"], c.NativeWindowHandle, c.Name);
      object p = Pat(e, TogglePattern.Pattern); if (p != null) n["toggle"] = ((TogglePattern)p).Current.ToggleState.ToString();
      p = Pat(e, ExpandCollapsePattern.Pattern); if (p != null) n["expand"] = ((ExpandCollapsePattern)p).Current.ExpandCollapseState.ToString();
      p = Pat(e, WindowPattern.Pattern); if (p != null) n["winState"] = ((WindowPattern)p).Current.WindowVisualState.ToString();
      p = Pat(e, ValuePattern.Pattern); if (p != null && !c.IsPassword) n["value"] = ((ValuePattern)p).Current.Value;
      p = Pat(e, SelectionItemPattern.Pattern); if (p != null) n["selected"] = ((SelectionItemPattern)p).Current.IsSelected;
      p = Pat(e, ScrollPattern.Pattern);
      if (p != null) {
        ScrollPattern.ScrollPatternInformation s = ((ScrollPattern)p).Current;
        Dictionary<string, object> sc = new Dictionary<string, object>();
        sc["h"] = Finite(s.HorizontalScrollPercent); sc["v"] = Finite(s.VerticalScrollPercent);
        sc["hView"] = Finite(s.HorizontalViewSize); sc["vView"] = Finite(s.VerticalViewSize);
        n["scroll"] = sc;
      }
      cache[(string)n["runtimeId"]] = e;
      TreeWalker w = TreeWalker.ControlViewWalker;
      if (depth < 40) {
        List<object> kids = new List<object>();
        AutomationElement ch = w.GetFirstChild(e);
        while (ch != null && kids.Count < FirstOf) { kids.Add(Dump(ch, depth + 1)); ch = w.GetNextSibling(ch); }
        if (ch != null) { n["cut"] = "children"; PastFirst(e, c.BoundingRectangle, kids, depth + 1); }
        if (kids.Count > 0) n["children"] = kids;
      } else if (w.GetFirstChild(e) != null) n["cut"] = "children";
      return n;
    }

    // Bulk fetching: one cache request brings every property of every element in the subtree in
    // one cross-process call, instead of about 15 calls per element. Elements stay live (Full
    // mode), so actions still work on them. Any failure falls back to the walk above.
    static readonly AutomationProperty[] CacheProps = new AutomationProperty[] {
      AutomationElement.ControlTypeProperty, AutomationElement.NameProperty, AutomationElement.AutomationIdProperty,
      AutomationElement.ClassNameProperty, AutomationElement.LocalizedControlTypeProperty, AutomationElement.IsEnabledProperty,
      AutomationElement.IsOffscreenProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.IsPasswordProperty,
      AutomationElement.BoundingRectangleProperty, AutomationElement.RuntimeIdProperty, AutomationElement.NativeWindowHandleProperty,
      ValuePattern.ValueProperty, TogglePattern.ToggleStateProperty, ExpandCollapsePattern.ExpandCollapseStateProperty,
      WindowPattern.WindowVisualStateProperty, SelectionItemPattern.IsSelectedProperty,
      ScrollPattern.HorizontalScrollPercentProperty, ScrollPattern.VerticalScrollPercentProperty,
      ScrollPattern.HorizontalViewSizeProperty, ScrollPattern.VerticalViewSizeProperty };
    static CacheRequest NewCacheRequest() {
      CacheRequest cr = new CacheRequest();
      foreach (AutomationProperty prop in CacheProps) cr.Add(prop);
      // The patterns too: without them their properties come back unsupported.
      cr.Add(TogglePattern.Pattern); cr.Add(ExpandCollapsePattern.Pattern); cr.Add(ValuePattern.Pattern);
      cr.Add(SelectionItemPattern.Pattern); cr.Add(ScrollPattern.Pattern); cr.Add(WindowPattern.Pattern);
      cr.TreeScope = TreeScope.Subtree;
      cr.TreeFilter = Automation.ControlViewCondition;
      cr.AutomationElementMode = AutomationElementMode.Full;
      return cr;
    }
    static object CachedVal(AutomationElement e, AutomationProperty prop) {
      object v = e.GetCachedPropertyValue(prop, true);
      return v == AutomationElement.NotSupported ? null : v;
    }
    static readonly string[] Selectable = new string[] { "TabItem", "RadioButton", "ListItem", "TreeItem", "DataItem" };
    static Dictionary<string, object> DumpCached(AutomationElement e, int depth) {
      AutomationElement.AutomationElementInformation c = e.Cached;
      Dictionary<string, object> n = new Dictionary<string, object>();
      n["type"] = TypeName(c.ControlType); n["name"] = c.Name; n["automationId"] = c.AutomationId; n["className"] = c.ClassName;
      n["localType"] = c.LocalizedControlType; n["enabled"] = c.IsEnabled; n["offscreen"] = c.IsOffscreen; n["focused"] = c.HasKeyboardFocus;
      n["password"] = c.IsPassword; n["runtimeId"] = string.Join(".", (int[])e.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty));
      Box(n, c.BoundingRectangle);
      Seconds(n, (string)n["type"], c.NativeWindowHandle, c.Name);
      object v = CachedVal(e, TogglePattern.ToggleStateProperty); if (v != null) n["toggle"] = v.ToString();
      v = CachedVal(e, ExpandCollapsePattern.ExpandCollapseStateProperty); if (v != null) n["expand"] = v.ToString();
      v = CachedVal(e, WindowPattern.WindowVisualStateProperty); if (v != null) n["winState"] = v.ToString();
      if (!c.IsPassword) { v = CachedVal(e, ValuePattern.ValueProperty); if (v != null) n["value"] = v.ToString(); }
      v = CachedVal(e, SelectionItemPattern.IsSelectedProperty); if (v != null) n["selected"] = (bool)v;
      // The cache still leaves out selected = true on the selected tab or radio: for the kinds
      // that can be selected, ask the live element (one call each).
      if (!(n.ContainsKey("selected") && (bool)n["selected"]) && Array.IndexOf(Selectable, (string)n["type"]) >= 0) {
        try { object p = Pat(e, SelectionItemPattern.Pattern); if (p != null) n["selected"] = ((SelectionItemPattern)p).Current.IsSelected; } catch { }
      }
      v = CachedVal(e, ScrollPattern.VerticalScrollPercentProperty);
      if (v != null) {
        Dictionary<string, object> sc = new Dictionary<string, object>();
        object h = CachedVal(e, ScrollPattern.HorizontalScrollPercentProperty), hv = CachedVal(e, ScrollPattern.HorizontalViewSizeProperty), vv = CachedVal(e, ScrollPattern.VerticalViewSizeProperty);
        sc["h"] = h == null ? null : Finite(Convert.ToDouble(h)); sc["v"] = Finite(Convert.ToDouble(v));
        sc["hView"] = hv == null ? null : Finite(Convert.ToDouble(hv)); sc["vView"] = vv == null ? null : Finite(Convert.ToDouble(vv));
        n["scroll"] = sc;
      }
      cache[(string)n["runtimeId"]] = e;
      AutomationElementCollection children = e.CachedChildren;
      if (depth < 40) {
        List<object> kids = new List<object>();
        foreach (AutomationElement ch in children) {
          if (kids.Count >= FirstOf) n["cut"] = "children";
          if (kids.Count >= MostOf) break;
          if (kids.Count < FirstOf || InSight(ch.Cached, c.BoundingRectangle)) kids.Add(DumpCached(ch, depth + 1));
        }
        if (kids.Count > 0) n["children"] = kids;
      } else if (children.Count > 0) n["cut"] = "children";
      return n;
    }
    static Dictionary<string, object> DumpBulk(AutomationElement root) {
      Dictionary<string, object> t;
      if (Environment.GetEnvironmentVariable("PLAYBLOCKS_UIA_CACHE") == "0") {
        t = Dump(root, 0); t["bulk"] = "walk"; t["providers"] = ProvidersNote; return t;
      }
      try {
        CacheRequest cr = NewCacheRequest();
        AutomationElement got;
        using (cr.Activate()) { got = root.GetUpdatedCache(cr); }
        t = DumpCached(got, 0); t["bulk"] = "cache"; t["providers"] = ProvidersNote; return t;
      } catch (Exception e) {
        t = Dump(root, 0); t["bulk"] = "walk (" + Why(e) + ")"; t["providers"] = ProvidersNote; return t;
      }
    }

    // Input goes to the session's window only. A helper with no window (it restarted) refuses
    // input instead of sending it to whatever window is in front.
    static void Need() {
      if (RootH == IntPtr.Zero) throw new Exception("no window is attached (the desktop helper restarted); start the session again");
      if (Elevated) throw new Exception("the window runs as administrator, so Windows drops input from PlayBlocks; run PlayBlocks as administrator too");
    }
    // Bring the window to the front first, and refuse a point that another program's window
    // covers (a click there would land in that program).
    static void Front() {
      Need();
      // Windows 11 Notepad stays the foreground window after Minimize and parks itself at -32000:
      // restore first, as resize does, and give the window a moment to lay out.
      if (Input.IsIconic(RootH)) { Input.ShowWindow(RootH, 9); Thread.Sleep(250); }
      // One of the program's own popups (an open menu) in front counts: activating the main window would close it.
      if (Input.PidOf(Input.GetForegroundWindow()) == RootPid) return;
      for (int i = 0; i < 3; i++) { if (Input.Front(RootH)) return; Thread.Sleep(50); }
      foreach (int tier in new int[] { 1, 2, 2, 3 }) { if (Input.FrontTier(RootH, tier)) return; Thread.Sleep(50); }
      IntPtr fg = Input.GetForegroundWindow(); int fp = (int)Input.PidOf(fg);
      throw new Exception(string.Format("Windows did not bring the session's window to the front: {0} (process {1}, window class {2}) has it; click the window once and retry", ProcName(fp), fp, Input.ClassOf(fg)));
    }
    static void Hit(int x, int y) {
      Need();
      Input.POINT pt = new Input.POINT(); pt.X = x; pt.Y = y;
      IntPtr h = Input.GetAncestor(Input.WindowFromPoint(pt), 2);
      if (h == RootH) return;
      int p = (int)Input.PidOf(h);
      if (p == RootPid) return; // the program's own menus and popups
      throw new Exception(string.Format("point {0},{1} is covered by another program's window (process {2}, {3})", x, y, p, ProcName(p)));
    }
    static AutomationElement El(string id) { AutomationElement e; return id != null && cache.TryGetValue(id, out e) ? e : null; }
    static AutomationElement Must(string id) {
      AutomationElement e = El(id);
      if (e == null) throw new Exception("no element " + id + " in the latest tree; read the window again");
      return e;
    }
    static string ValueOf(AutomationElement e) {
      if (e == null) return null;
      object p = Pat(e, ValuePattern.Pattern);
      return p != null ? ((ValuePattern)p).Current.Value : null;
    }

    // Paste as a person does: keep the person's clipboard (every format it holds: text, an image,
    // a file list), put the text there and press Ctrl+V. The clipboard is given back by a second
    // request once the driver has seen the text arrive in the field (pasteDone).
    static object SaveClipboard() {
      Forms.DataObject copy = new Forms.DataObject();
      bool any = false;
      try {
        Forms.IDataObject d = Forms.Clipboard.GetDataObject();
        if (d != null) {
          foreach (string f in d.GetFormats(false)) {
            try { object v = d.GetData(f, false); if (v != null) { copy.SetData(f, false, v); any = true; } } catch { }
          }
        }
      } catch { }
      return any ? copy : null;
    }
    static void Paste(string text) {
      SavedClip = SaveClipboard();
      Forms.Clipboard.SetText(text);
      Forms.SendKeys.SendWait("^v");
    }
    static void PasteDone() {
      try {
        if (SavedClip != null) Forms.Clipboard.SetDataObject(SavedClip, true, 5, 100);
        else Forms.Clipboard.Clear();
      } catch { }
      SavedClip = null;
    }

    static byte[] Capture(int x, int y, int w, int h, ImageFormat format) {
      using (Bitmap bmp = new Bitmap(w, h)) {
        using (Graphics g = Graphics.FromImage(bmp)) g.CopyFromScreen(x, y, 0, 0, bmp.Size);
        using (MemoryStream ms = new MemoryStream()) { bmp.Save(ms, format); return ms.ToArray(); }
      }
    }

    // One argument for a command line: quoted when it holds a space, a tab or a quote.
    static string Quote(string s) {
      if (s.Length > 0 && s.IndexOfAny(new char[] { ' ', '\t', '"' }) < 0) return s;
      StringBuilder b = new StringBuilder("\"");
      int slashes = 0;
      foreach (char ch in s) {
        if (ch == '\\') { slashes++; continue; }
        if (ch == '"') { b.Append('\\', slashes * 2 + 1); b.Append('"'); }
        else { b.Append('\\', slashes); b.Append(ch); }
        slashes = 0;
      }
      b.Append('\\', slashes * 2); b.Append('"');
      return b.ToString();
    }
    // A window title against a pattern with * and ? (and [abc]), ignoring case.
    static bool Like(string text, string pattern) {
      StringBuilder rx = new StringBuilder("^");
      for (int i = 0; i < pattern.Length; i++) {
        char ch = pattern[i];
        if (ch == '*') rx.Append(".*");
        else if (ch == '?') rx.Append('.');
        else if (ch == '[') { int end = pattern.IndexOf(']', i + 1); if (end > i) { rx.Append('[').Append(pattern.Substring(i + 1, end - i - 1).Replace("\\", "\\\\")).Append(']'); i = end; } else rx.Append("\\["); }
        else rx.Append(Regex.Escape(ch.ToString()));
      }
      rx.Append('$');
      try { return Regex.IsMatch(text ?? "", rx.ToString(), RegexOptions.IgnoreCase | RegexOptions.Singleline); } catch { return false; }
    }
    static AutomationElementCollection TopWindows() { return AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition); }
    static bool Exited(Process p) { try { return p == null || p.HasExited; } catch { return false; } }

    static Dictionary<string, object> Attach() {
      AutomationElement el = null; int procId = 0; string found = null; object openMs = null;
      HashSet<string> before = null;
      string app = S("app");
      if (!string.IsNullOrEmpty(app)) {
        string bas = Path.GetFileNameWithoutExtension(app);
        // Close may only target this program (or a Store app's frame). Set before the window is
        // chosen, so a window found by mistake is not closed with the session.
        ExpectProc = bas;
        before = new HashSet<string>();
        foreach (AutomationElement w in TopWindows()) before.Add(Rid(w));
        // A URI (ms-settings:, a protocol handler) has no program to start: Explorer opens it and
        // exits, and the window is then looked for as for any app that hands its start on.
        bool isUri = Regex.IsMatch(app, "^[A-Za-z][A-Za-z0-9+.-]+:");
        IntPtr fgBefore = Input.GetForegroundWindow();
        // The embedded web graft: the launched app's own arguments and environment (a DevTools
        // port for an Electron or WebView2 app), for this child only.
        Dictionary<string, string> envKept = new Dictionary<string, string>();
        Dictionary<string, object> env = Arg("env") as Dictionary<string, object>;
        Process p;
        if (env != null) foreach (KeyValuePair<string, object> kv in env) { envKept[kv.Key] = Environment.GetEnvironmentVariable(kv.Key); Environment.SetEnvironmentVariable(kv.Key, Convert.ToString(kv.Value)); }
        try {
          ProcessStartInfo psi = new ProcessStartInfo();
          psi.UseShellExecute = true;
          if (isUri) { psi.FileName = "explorer.exe"; psi.Arguments = app; }
          else {
            psi.FileName = app;
            IEnumerable args = Arg("args") as IEnumerable;
            if (args != null && !(args is string)) {
              List<string> parts = new List<string>();
              foreach (object x in args) parts.Add(Quote(Convert.ToString(x)));
              psi.Arguments = string.Join(" ", parts.ToArray());
            }
          }
          p = Process.Start(psi);
        } finally {
          foreach (KeyValuePair<string, string> kv in envKept) Environment.SetEnvironmentVariable(kv.Key, kv.Value);
        }
        // One deadline for opening an app, well under a test's own limit, and one loop that takes
        // whichever shows first: the started process's main window (the only thing looked for in
        // the first 2 s while it runs); else (packaged apps such as Windows 11 Notepad hand the
        // start to another process, or open a tab in a window already open) a new window of that
        // program; after 3 s a new ApplicationFrameHost window (Store apps such as Calculator).
        // Another program's window is not taken: a save dialog was adopted as the app and then
        // closed. After 5 s, the program's window that was already open. Which one it was is reported.
        int limit = Has("deadlineMs") ? I("deadlineMs") : 15000;
        Stopwatch sw = Stopwatch.StartNew();
        while (el == null && sw.ElapsedMilliseconds < limit) {
          IntPtr mh = Input.MainWindow(p);
          if (mh != IntPtr.Zero) {
            try { el = AutomationElement.FromHandle(mh); procId = p.Id; found = "its main window"; break; } catch { el = null; }
          }
          // A program that keeps running gets a moment to show its own main window first; a
          // program that handed its start on (exited) is looked for at once.
          if (!Exited(p) && sw.ElapsedMilliseconds < 2000) { Thread.Sleep(50); continue; }
          AutomationElement old = null, fresh = null;
          foreach (AutomationElement w in TopWindows()) {
            // Only windows a person could see: shown, on screen, with a size.
            string wname; int wpid;
            try { if (w.Current.IsOffscreen || w.Current.BoundingRectangle.IsEmpty) continue; wname = w.Current.Name; wpid = w.Current.ProcessId; } catch { continue; }
            bool isNew = !before.Contains(Rid(w));
            string pn = ProcName(wpid);
            if (Same(pn, bas)) {
              if (isNew) { el = w; found = "a new window of " + bas; break; }
              if (old == null) old = w;
            } else if (isNew && fresh == null && !string.IsNullOrEmpty(wname) && Same(pn, "ApplicationFrameHost")) fresh = w;
          }
          // A URI names no program: the window it opens (or brings back, when the app was open
          // already) comes to the front.
          if (el == null && isUri && sw.ElapsedMilliseconds >= 1000) {
            IntPtr fg = Input.GetForegroundWindow();
            if (fg != IntPtr.Zero && fg != fgBefore) {
              try { AutomationElement w = AutomationElement.FromHandle(fg); if (!string.IsNullOrEmpty(w.Current.Name) && !Same(w.Current.ClassName, "Shell_TrayWnd")) { el = w; found = "the window that came to the front"; } } catch { }
            } else if (fg != IntPtr.Zero && sw.ElapsedMilliseconds >= 2000) {
              // The app was open and already in front: a Store app's frame in front is the window
              // the link went to. A desktop program in front (a terminal, an editor) is never taken.
              try { AutomationElement w = AutomationElement.FromHandle(fg); if (!string.IsNullOrEmpty(w.Current.Name) && Same(w.Current.ClassName, "ApplicationFrameWindow")) { el = w; found = "the Store app already in front"; } } catch { }
            }
          }
          if (el == null && fresh != null && sw.ElapsedMilliseconds >= 3000) { el = fresh; found = "a new named window"; }
          if (el == null && old != null && sw.ElapsedMilliseconds >= 5000) { el = old; found = "the open window of " + bas; }
          if (el == null) Thread.Sleep(50);
        }
        // The window found may be shown before its controls are (or replaced by the one the
        // program goes on to show): wait, within the deadline and for at most 3 s, until it has
        // controls; a window that went away is taken again from the program's main window.
        if (el != null) {
          Stopwatch settle = Stopwatch.StartNew();
          while (settle.ElapsedMilliseconds < 3000 && sw.ElapsedMilliseconds < limit) {
            try {
              if (el.FindFirst(TreeScope.Children, Condition.TrueCondition) != null) break;
            } catch {
              IntPtr mh = Input.MainWindow(p);
              if (mh != IntPtr.Zero) { try { el = AutomationElement.FromHandle(mh); procId = p.Id; found = found + ", then its main window"; } catch { } }
            }
            Thread.Sleep(100);
          }
          // The program's own main window, once it has one, wins over a window found another way.
          try {
            IntPtr mh = Input.MainWindow(p);
            if (mh != IntPtr.Zero) {
              int h = 0; try { h = el.Current.NativeWindowHandle; } catch { }
              if (new IntPtr(h) != mh) { el = AutomationElement.FromHandle(mh); procId = p.Id; found = found + ", then its main window"; }
            }
          } catch { }
        }
        if (el != null) { if (procId == 0) procId = el.Current.ProcessId; }
        else {
          if (!Exited(p)) { try { p.Kill(); } catch { } }
          throw new Exception(string.Format("{0} started but showed no window in {1} s (looked for: its main window, a new window of {2}, a new named window, an open window of {2})", app, Math.Round(limit / 1000.0), bas));
        }
        openMs = sw.ElapsedMilliseconds;
      } else if (Has("desktop") && Convert.ToBoolean(Arg("desktop"))) {
        // The desktop: the taskbar window (Start, the search box, pinned and running apps).
        el = AutomationElement.RootElement.FindFirst(TreeScope.Children, new PropertyCondition(AutomationElement.ClassNameProperty, "Shell_TrayWnd"));
        if (el != null) procId = el.Current.ProcessId;
      } else {
        ExpectProc = "";
        string window = S("window"); int pid = Has("pid") ? I("pid") : 0;
        foreach (AutomationElement w in TopWindows()) {
          if ((!string.IsNullOrEmpty(window) && Like(w.Current.Name, window + "*")) || (pid != 0 && w.Current.ProcessId == pid)) { el = w; break; }
        }
        if (el != null) procId = el.Current.ProcessId;
      }
      if (el == null) throw new Exception("window not found");
      RootH = new IntPtr(el.Current.NativeWindowHandle); RootPid = procId;
      Elevated = Input.Elevated((uint)procId);
      Input.Front(RootH);
      string rid = Rid(el); cache[rid] = el; RootId = rid;
      // A window that was open before the start (Windows 11 Notepad opens a tab in it) is not
      // this session's: it must never be closed with the session.
      bool pre = before != null && before.Contains(rid);
      Dictionary<string, object> r = new Dictionary<string, object>();
      r["pid"] = procId; r["root"] = rid; r["found"] = found; r["ms"] = openMs; r["preexisting"] = pre;
      return r;
    }

    static object Run(string cmd) {
      switch (cmd) {
        case "attach": return Attach();
        case "tree": {
          // Keep only the root and the latest dump's elements (the cache would grow without bound).
          AutomationElement root = El(S("root"));
          if (root == null) throw new Exception("no window is attached (the desktop helper restarted); start the session again");
          cache = new Dictionary<string, AutomationElement>(); cache[RootId] = root; cache[S("root")] = root;
          return DumpBulk(root);
        }
        case "click": {
          Front(); Hit(I("x"), I("y"));
          Input.SetCursorPos(I("x"), I("y"));
          uint down = 2, up = 4; if (S("button") == "right") { down = 8; up = 16; }
          for (int i = 0; i < Math.Max(1, I("count")); i++) { Input.MouseInput(down, 0); Input.MouseInput(up, 0); }
          return None;
        }
        case "move": Front(); Hit(I("x"), I("y")); Input.SetCursorPos(I("x"), I("y")); return None;
        case "drag":
          // Press, move and release as one injection. A corner keeps the button down across both legs.
          Front(); Hit(I("x1"), I("y1"));
          if (Has("cx")) {
            Input.DragGesture(I("x1"), I("y1"), I("cx"), I("cy"), true, false);
            Input.DragGesture(I("cx"), I("cy"), I("x2"), I("y2"), false, true);
          } else Input.DragGesture(I("x1"), I("y1"), I("x2"), I("y2"), true, true);
          return None;
        case "wheel":
          Front(); Hit(I("x"), I("y"));
          Input.SetCursorPos(I("x"), I("y"));
          if (D("dy") != 0) Input.MouseInput(0x800, -Int(D("dy") * 1.2));
          if (D("dx") != 0) Input.MouseInput(0x1000, Int(D("dx") * 1.2));
          return None;
        case "keys": Front(); Forms.SendKeys.SendWait(S("keys")); return None;
        case "text": {
          Front();
          // Typing goes where the keyboard focus is: check it is inside the session's window first.
          // (A Store app's content sits in a child window of another process: a child counts as inside.)
          IntPtr fh = Input.FocusOf(RootH);
          if (fh != IntPtr.Zero && fh != RootH && !Input.IsChild(RootH, fh) && (int)Input.PidOf(fh) != RootPid)
            throw new Exception("the keyboard focus is in another program (" + ProcName((int)Input.PidOf(fh)) + "), so typed text would go there; click the field first");
          Input.TypeText(S("text") ?? "", RootH, I("slow"));
          return None;
        }
        case "value": return ValueOf(El(S("id")));
        case "paste": Front(); Paste(S("text") ?? ""); return None;
        case "pasteDone": PasteDone(); return None;
        case "front": Front(); return None;
        case "tap": Front(); Input.Tap((ushort)I("vk")); return None;
        case "hasFocus": { AutomationElement e = El(S("id")); return e != null && e.Current.HasKeyboardFocus; }
        case "setValue": {
          object p = Pat(Must(S("id")), ValuePattern.Pattern);
          if (p == null) throw new Exception("the element takes no value (it has no Value pattern)");
          ((ValuePattern)p).SetValue(S("value") ?? ""); return None;
        }
        case "focus": Must(S("id")).SetFocus(); return None;
        case "resize": {
          AutomationElement e = Must(S("root")); IntPtr h = new IntPtr(e.Current.NativeWindowHandle);
          // A minimized window has no rectangle: restore it first, as a person would.
          if (Input.IsIconic(h)) { Input.ShowWindow(h, 9); Thread.Sleep(250); }
          Front();
          System.Windows.Rect r = e.Current.BoundingRectangle;
          if (r.IsEmpty || double.IsInfinity(r.X) || double.IsInfinity(r.Y)) throw new Exception("the window has no position on screen");
          Input.MoveWindow(h, Int(r.X), Int(r.Y), I("width"), I("height"), true);
          return None;
        }
        case "ocr":
          // Words with their boxes, in screen pixels (best effort, never required).
          Need();
          return Ocr.Words(Capture(I("x"), I("y"), I("w"), I("h"), ImageFormat.Bmp), I("x"), I("y"));
        case "ocrfile": {
          // The same engine, over a picture file rather than the screen. A box crops before the read.
          string file = S("file");
          if (string.IsNullOrEmpty(file) || !File.Exists(file)) throw new Exception("no picture file " + file);
          byte[] bytes = File.ReadAllBytes(file);
          int ox = 0, oy = 0;
          if (Has("w")) {
            using (MemoryStream src = new MemoryStream(bytes))
            using (Bitmap from = new Bitmap(src))
            using (Bitmap bmp = new Bitmap(I("w"), I("h"))) {
              using (Graphics g = Graphics.FromImage(bmp))
                g.DrawImage(from, new Rectangle(0, 0, I("w"), I("h")), new Rectangle(I("x"), I("y"), I("w"), I("h")), GraphicsUnit.Pixel);
              using (MemoryStream ms = new MemoryStream()) { bmp.Save(ms, ImageFormat.Bmp); bytes = ms.ToArray(); }
            }
            ox = I("x"); oy = I("y");
          }
          return Ocr.Words(bytes, ox, oy);
        }
        case "screenshot":
          Front();
          return Convert.ToBase64String(Capture(I("x"), I("y"), I("w"), I("h"), ImageFormat.Png));
        case "mainwindow": {
          Need();
          IntPtr mh = IntPtr.Zero;
          try { mh = Input.MainWindow(Process.GetProcessById(RootPid)); } catch { }
          if (mh == IntPtr.Zero) { try { mh = Win.LargestOf((uint)RootPid); } catch { } }
          bool changed = false;
          if (mh != IntPtr.Zero && mh != RootH) {
            AutomationElement el = AutomationElement.FromHandle(mh);
            RootH = mh;
            string rid = Rid(el); cache[rid] = el; RootId = rid; changed = true;
          }
          Dictionary<string, object> r = new Dictionary<string, object>();
          r["root"] = RootId; r["changed"] = changed;
          return r;
        }
        case "windowinfo": {
          Need();
          Dictionary<string, object> info = new Dictionary<string, object>();
          info["dpi"] = 96; info["aware"] = -1;
          try { info["dpi"] = (int)Win.Dpi(RootH); info["aware"] = Win.Awareness(); info["systemDpi"] = (int)Win.SystemDpi(); } catch { }
          try { Rectangle wa = Forms.Screen.FromHandle(RootH).WorkingArea; info["screen"] = new int[] { wa.X, wa.Y, wa.Width, wa.Height }; } catch { }
          return info;
        }
        case "windowshot": {
          Need();
          Bitmap bmp = Win.Shot(RootH, I("w"), I("h"));
          if (bmp == null) throw new Exception("PrintWindow did not draw the window");
          using (bmp) using (MemoryStream ms = new MemoryStream()) { bmp.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); }
        }
        case "overlay":
          if (!string.IsNullOrEmpty(S("spec"))) {
            if (RootH == IntPtr.Zero) throw new Exception("no window is attached (the desktop helper restarted); start the session again");
            Overlay.Set(RootH, S("spec"));
          } else Overlay.Close();
          return None;
        case "close": {
          Overlay.Close();
          AutomationElement e = El(S("root"));
          string pn = ProcName(RootPid);
          // The program this session launched, or a Store app's frame. Nothing else: a save dialog
          // adopted by mistake must not be closed.
          if (e != null && pn != "" && (Same(pn, ExpectProc) || Same(pn, "ApplicationFrameHost"))) {
            object p = Pat(e, WindowPattern.Pattern);
            if (p != null) ((WindowPattern)p).Close();
          }
          return None;
        }
        // Machine facts and settings: no window needed.
        case "screens": return Machine.Screens();
        case "proxy": return Machine.Proxy();
        case "autostart": return Machine.Autostart(S("name"), S("program"), S("args") ?? "", S("dir") ?? "", Has("remove") && Convert.ToBoolean(Arg("remove")));
        default: throw new Exception("unknown command " + cmd);
      }
    }

    // Win32 and Windows Forms controls (buttons, edits, combo boxes of classic apps) get their real
    // UI Automation types from the client-side providers; without them every one is a Pane. The
    // registration throws on some PCs; the reason is kept and reported with each tree.
    static void RegisterProviders() {
      try {
        Assembly asm = Assembly.Load("UIAutomationClientsideProviders, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35");
        Type t = asm.GetType("UIAutomationClientsideProviders.UIAutomationClientSideProviders", true);
        try {
          FieldInfo f = t.GetField("ClientSideProviderDescriptionTable", BindingFlags.Public | BindingFlags.Static);
          object table = f != null ? f.GetValue(null) : t.GetProperty("ClientSideProviderDescriptionTable", BindingFlags.Public | BindingFlags.Static).GetValue(null, null);
          ClientSettings.RegisterClientSideProviders((ClientSideProviderDescription[])table);
        } catch {
          ClientSettings.RegisterClientSideProviderAssembly(asm.GetName());
        }
      } catch (Exception e) { ProvidersNote = "not loaded: " + Why(e); }
    }

    [STAThread]
    static int Main(string[] argv) {
      // Per-monitor DPI aware: UI Automation boxes, the mouse and the window picture all use the
      // screen's real pixels, on every monitor. `windowinfo` reports it and the driver scales by it.
      try { Input.SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
      Json.MaxJsonLength = int.MaxValue;
      Json.RecursionLimit = 1000;
      bool providers = false;
      // Requests and replies are UTF-8 both ways; requests also carry non-ASCII as \u escapes.
      UTF8Encoding utf8 = new UTF8Encoding(false);
      StreamReader input = new StreamReader(Console.OpenStandardInput(), utf8);
      StreamWriter output = new StreamWriter(Console.OpenStandardOutput(), utf8);
      output.AutoFlush = true;
      string line;
      while ((line = input.ReadLine()) != null) {
        if (line.Trim().Length == 0) continue;
        Dictionary<string, object> res = new Dictionary<string, object>();
        try {
          Dictionary<string, object> q = Json.Deserialize<Dictionary<string, object>>(line);
          object id; q.TryGetValue("id", out id); res["id"] = id; res["ok"] = true;
          object args; q.TryGetValue("args", out args);
          a = args as Dictionary<string, object> ?? new Dictionary<string, object>();
          string cmd = Convert.ToString(q["cmd"]);
          // The providers load on the first UI Automation request, not for machine facts.
          if (!providers && cmd != "screens" && cmd != "proxy" && cmd != "autostart") { RegisterProviders(); providers = true; }
          object result = Run(cmd);
          if (result != None) res["result"] = result;
        } catch (Exception e) { res["ok"] = false; res["error"] = Why(e); }
        output.WriteLine(Json.Serialize(res));
      }
      Overlay.Close();
      return 0;
    }
  }
}

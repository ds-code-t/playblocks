// fgh.exe <wins.txt> <out.csv> <pass> <waitMs> <runs> <cases> <methods>
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Linq; using System.Threading; using System.Windows.Automation;
public static class Fgh {
  static IntPtr T; static AutomationElement ed; static string dir;
  static readonly IntPtr TOP = (IntPtr)(-1), NOTOP = (IntPtr)(-2);
  static string Val() {
    for (int k = 0; k < 2; k++) try {
      if (ed == null) ed = AutomationElement.FromHandle(T).FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ClassNameProperty, "RichEditD2DPT"));
      object p; if (ed.TryGetCurrentPattern(ValuePattern.Pattern, out p)) return ((ValuePattern)p).Current.Value;
      return ((TextPattern)ed.GetCurrentPattern(TextPattern.Pattern)).DocumentRange.GetText(-1);
    } catch { ed = null; }
    return "(unreadable)"; }
  static bool WaitFg(int ms, out long t, Stopwatch sw) { while (sw.ElapsedMilliseconds < ms) { if (W.GetForegroundWindow() == T) { t = sw.ElapsedMilliseconds; return true; } Thread.Sleep(5); } t = -1; return false; }
  static void Sfw() { W.SetForegroundWindow(T); }
  static string note = "";
  static void Method(string m) {
    switch (m) {
      case "a": Sfw(); break;
      case "b": W.AllowSetForegroundWindow(-1); Sfw(); break;
      case "c": { uint fgT = W.Tid(W.GetForegroundWindow()), me = W.GetCurrentThreadId(); bool j = fgT != 0 && fgT != me && W.AttachThreadInput(me, fgT, true); Sfw(); if (j) W.AttachThreadInput(me, fgT, false); note += "attached=" + j + ";"; break; }
      case "d": W.AltTap(); Sfw(); break;
      case "c2": { uint fgT = W.Tid(W.GetForegroundWindow()), me = W.GetCurrentThreadId(); bool j = fgT != 0 && fgT != me && W.AttachThreadInput(me, fgT, true); W.BringWindowToTop(T); Sfw(); if (j) W.AttachThreadInput(me, fgT, false); note += "attached=" + j + ";"; break; }
      case "c3": W.BringWindowToTop(T); Sfw(); break;
      case "d2": W.AltTap(); Thread.Sleep(50); Sfw(); break;
      case "e": W.ShowWindow(T, 6); W.ShowWindow(T, 9); break;
      case "f": W.SwitchToThisWindow(T, true); break;
      case "g": W.SetWindowPos(T, TOP, 0, 0, 0, 0, 3); W.SetWindowPos(T, NOTOP, 0, 0, 0, 0, 3); Sfw(); break;
      case "h": AutomationElement.FromHandle(T).SetFocus(); break;
      case "i": { RECT r; W.GetWindowRect(T, out r); var p = new POINT { x = r.l + 450, y = r.t + 16 };
        IntPtr hit = W.GetAncestor(W.WindowFromPoint(p), 2);
        if (hit != T) { note += "covered-by=" + W.Proc(hit) + ";"; break; }
        POINT old; W.GetCursorPos(out old); W.SetCursorPos(p.x, p.y);
        W.Send(W.Mouse(0, 0, 2), W.Mouse(0, 0, 4)); Thread.Sleep(30); W.SetCursorPos(old.x, old.y); break; }
      case "j1": { // PlayBlocks main 326cfc7 Front loop and PbInput.Front, copied
        for (int i = 0; i < 10; i++) { int tier = i < 4 ? 0 : i < 9 ? 1 : 2; if (PbFront(T, tier)) { note += "pbTry=" + (i + 1) + ";"; return; } Thread.Sleep(50); }
        note += "pbThrow;"; break; }
      case "j2": W.Send(W.Mouse(0, 0, 1)); Sfw(); break;
      case "j3": W.keybd_event(0x12, 0, 0, UIntPtr.Zero); W.keybd_event(0x12, 0, 2, UIntPtr.Zero); Sfw(); break;
      case "k0": { uint old = W.LockTimeout(); W.SPISet(0x2001, 0, IntPtr.Zero, 0); Sfw(); W.SPISet(0x2001, 0, (IntPtr)old, 0); note += "lock " + old + "->0->" + W.LockTimeout() + ";"; break; }
    } }
  static bool PbFront(IntPtr h, int tier) {
    if (W.IsIconic(h)) W.ShowWindow(h, 9);
    IntPtr fg = W.GetForegroundWindow(); if (fg == h) return true;
    uint pid; uint fgThread = W.GetWindowThreadProcessId(fg, out pid); uint me = W.GetCurrentThreadId();
    bool joined = fgThread != 0 && fgThread != me && W.AttachThreadInput(me, fgThread, true);
    W.BringWindowToTop(h); W.SetForegroundWindow(h);
    if (joined) W.AttachThreadInput(me, fgThread, false);
    if (W.GetForegroundWindow() == h || tier < 1) return W.GetForegroundWindow() == h;
    W.keybd_event(0x12, 0, 0, UIntPtr.Zero); W.keybd_event(0x12, 0, 2, UIntPtr.Zero);
    W.SetForegroundWindow(h); Thread.Sleep(50);
    if (W.GetForegroundWindow() == h || tier < 2) return W.GetForegroundWindow() == h;
    W.ShowWindow(h, 6); W.ShowWindow(h, 9); W.SetForegroundWindow(h); Thread.Sleep(100);
    return W.GetForegroundWindow() == h; }
  static int SetFront(IntPtr o) { var p = Process.Start(new ProcessStartInfo(Path.Combine(dir, Environment.GetEnvironmentVariable("FGSET") ?? "fgset.exe"), ((long)o).ToString()) { UseShellExecute = false, CreateNoWindow = true }); p.WaitForExit(5000); return p.HasExited ? p.ExitCode : 9; }
  public static int Main(string[] a) {
    dir = Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);
    var wins = File.ReadAllLines(a[0]).Where(l => l.Contains("=")).ToDictionary(l => l.Split('=')[0].Trim(), l => (IntPtr)long.Parse(l.Split('=')[1].Trim()));
    T = wins["target"]; string pass = a[2]; int waitMs = int.Parse(a[3]), runs = int.Parse(a[4]);
    bool newFile = !File.Exists(a[1]);
    using (var o = new StreamWriter(a[1], true)) {
      o.AutoFlush = true;
      if (newFile) o.WriteLine("pass,case,method,run,tickStart,tickEnd,setup,preFg,idleMs,lockTimeout,callMs,fg,tFgMs,typed,value,totalMs,obstRectChanged,obstIconic,targetRectChanged,obstGuiFlagsAfter,finalFg,note");
      Console.WriteLine("harness pid=" + Process.GetCurrentProcess().Id + " consoleWindow=" + W.GetConsoleWindow() + " visible=" + W.IsWindowVisible(W.GetConsoleWindow()) + " lock=" + W.LockTimeout());
      foreach (var c in a[5].Split(',')) foreach (var m in a[6].Split(',')) for (int r = 1; r <= runs; r++) {
        IntPtr O = wins[c]; note = "";
        if (!W.IsWindow(T)) { Console.WriteLine("target gone"); return 2; }
        if (W.IsIconic(T)) W.ShowWindow(T, 9);
        W.SetWindowPos(T, NOTOP, 0, 0, 0, 0, 0x13);
        int setup = SetFront(O);
        Thread.Sleep(waitMs);
        string preFg = W.Proc(W.GetForegroundWindow()); uint idle = W.IdleMs(), lk = W.LockTimeout();
        RECT or0, tr0, or1, tr1; W.GetWindowRect(O, out or0); W.GetWindowRect(T, out tr0);
        int t0 = Environment.TickCount; var sw = Stopwatch.StartNew(); string typed = "NOT_TRIED", val = "";
        if (setup == 0) {
          try { Method(m); } catch (Exception e) { note += "EXC " + e.GetType().Name + ":" + e.Message.Replace(",", ";").Replace("\n", " ") + ";"; }
        } else note += "SETUP_FAIL;";
        long call = sw.ElapsedMilliseconds, tfg = -1; bool fg = setup == 0 && WaitFg(1000 + (int)call, out tfg, sw); if (!fg) tfg = -1;
        int gf = W.GuiFlags(O);
        if (fg && W.GetForegroundWindow() == T) { Thread.Sleep(Environment.GetEnvironmentVariable("FGPRE") != null ? int.Parse(Environment.GetEnvironmentVariable("FGPRE")) : 0); { var gi = new GUITHREADINFO(); gi.cbSize = System.Runtime.InteropServices.Marshal.SizeOf(gi); W.GetGUIThreadInfo(W.Tid(T), ref gi); note += "tgtGui=0x" + gi.flags.ToString("x") + " focus=" + W.Cls(gi.hwndFocus) + " menuOwner=" + gi.hwndMenuOwner + ";"; }
          W.Send(W.Key(0, 'q', 4), W.Key(0, 'q', 6));
          var s2 = Stopwatch.StartNew(); do { val = Val(); if (val == "q") break; Thread.Sleep(10); } while (s2.ElapsedMilliseconds < 1000);
          typed = val == "q" ? "OK" : "FAIL";
          if (val.Length > 0 && W.GetForegroundWindow() == T) { W.Send(W.Key(8, 0, 0), W.Key(8, 0, 2)); s2.Restart(); while (Val().Length > 0 && s2.ElapsedMilliseconds < 1000) Thread.Sleep(10); }
          string v2 = Val(); if (v2.Length > 0) note += "LEFTOVER=" + v2.Length + ";";
        }
        long total = sw.ElapsedMilliseconds;
        W.GetWindowRect(O, out or1); W.GetWindowRect(T, out tr1);
        o.WriteLine(string.Join(",", pass, c, m, r, t0, Environment.TickCount, setup, preFg, idle, lk, call, fg ? "YES" : "no", tfg, typed, val.Replace(",", ";").Replace("\r", "\\r").Replace("\n", "\\n"), total,
          or0.ToString() != or1.ToString() ? or0 + "->" + or1 : "", W.IsIconic(O), tr0.ToString() != tr1.ToString() ? tr0 + "->" + tr1 : "", "0x" + gf.ToString("x"), W.Proc(W.GetForegroundWindow()), note));
        Thread.Sleep(150);
      } }
    return 0; } }





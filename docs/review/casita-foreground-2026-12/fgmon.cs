// fgmon.exe <log> <stopfile>: logs low-level input (physical or injected) and shell flash/activate events, with TickCount.
using System; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms;
public delegate IntPtr HookProc(int c, IntPtr w, IntPtr l);
public class Mon : NativeWindow {
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, HookProc p, IntPtr mod, uint tid);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int c, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool RegisterShellHookWindow(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint RegisterWindowMessage(string s);
  [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string n);
  static StreamWriter log; static uint shellMsg; static HookProc kp, mp; static IntPtr kh, mh;
  static void L(string s) { log.WriteLine(Environment.TickCount + "," + s); }
  public static int Main(string[] a) {
    log = new StreamWriter(a[0], true); log.AutoFlush = true;
    var m = new Mon(); m.CreateHandle(new CreateParams());
    shellMsg = RegisterWindowMessage("SHELLHOOK"); L("start,shellhook=" + RegisterShellHookWindow(m.Handle));
    kp = (c, w, l) => { if (c >= 0) { int vk = Marshal.ReadInt32(l); int fl = Marshal.ReadInt32(l, 8); L("key," + ((fl & 0x10) != 0 ? "injected" : "PHYSICAL") + "," + vk + "," + w); } return CallNextHookEx(kh, c, w, l); };
    mp = (c, w, l) => { if (c >= 0) { int fl = Marshal.ReadInt32(l, 12); int msg = (int)w; if (msg != 0x200 || (fl & 1) == 0) L("mouse," + ((fl & 1) != 0 ? "injected" : "PHYSICAL") + "," + msg); } return CallNextHookEx(mh, c, w, l); };
    IntPtr mod = GetModuleHandle(null);
    kh = SetWindowsHookEx(13, kp, mod, 0); mh = SetWindowsHookEx(14, mp, mod, 0); L("hooks," + kh + "," + mh);
    var t = new Timer(); t.Interval = 500; t.Tick += (s, e) => { if (File.Exists(a[1])) { L("stop"); Application.Exit(); } }; t.Start();
    Application.Run(); return 0; }
  protected override void WndProc(ref Message msg) {
    if (msg.Msg == shellMsg) { int code = msg.WParam.ToInt32(); if (code == 0x8006) L("FLASH," + msg.LParam); else if (code == 4 || code == 0x8004) L("activated," + msg.LParam); }
    base.WndProc(ref msg); } }

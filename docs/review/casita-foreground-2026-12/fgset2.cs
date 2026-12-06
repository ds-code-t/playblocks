// fgset2.exe <hwnd>: like fgset.exe, but its own input is a zero mouse move instead of an Alt tap (no key reaches any window).
public static class FgSet2 { public static int Main(string[] a) {
  var h = (System.IntPtr)long.Parse(a[0]);
  for (int t = 0; t < 3; t++) {
    W.Send(W.Mouse(0, 0, 1)); W.SetForegroundWindow(h);
    for (int i = 0; i < 50; i++) { if (W.GetForegroundWindow() == h) return 0; System.Threading.Thread.Sleep(10); }
  }
  return 1; } }

// fgset.exe <hwnd>: a separate process that puts a window in front (its own Alt tap makes it the last-input process).
public static class FgSet { public static int Main(string[] a) {
  var h = (System.IntPtr)long.Parse(a[0]);
  for (int t = 0; t < 3; t++) {
    W.AltTap(); W.SetForegroundWindow(h);
    for (int i = 0; i < 50; i++) { if (W.GetForegroundWindow() == h) return 0; System.Threading.Thread.Sleep(10); }
  }
  return 1; } }

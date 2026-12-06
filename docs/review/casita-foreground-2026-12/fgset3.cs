// fgset3.exe <hwnd>: fgset2, then a synthetic left click (SendInput) inside the window's body, from this separate process.
public static class FgSet3 { public static int Main(string[] a) {
  var h = (System.IntPtr)long.Parse(a[0]); bool front = false;
  for (int t = 0; t < 3 && !front; t++) {
    W.Send(W.Mouse(0, 0, 1)); W.SetForegroundWindow(h);
    for (int i = 0; i < 50; i++) { if (W.GetForegroundWindow() == h) { front = true; break; } System.Threading.Thread.Sleep(10); }
  }
  if (!front) return 1;
  RECT r; W.GetWindowRect(h, out r); var p = new POINT { x = r.l + 450, y = r.t + 300 };
  if (W.GetAncestor(W.WindowFromPoint(p), 2) != h) return 3;
  POINT old; W.GetCursorPos(out old); W.SetCursorPos(p.x, p.y);
  W.Send(W.Mouse(0, 0, 2), W.Mouse(0, 0, 4)); System.Threading.Thread.Sleep(50); W.SetCursorPos(old.x, old.y);
  return W.GetForegroundWindow() == h ? 0 : 4; } }

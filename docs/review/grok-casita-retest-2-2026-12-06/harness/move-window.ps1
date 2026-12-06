# Move one top-level window of a pid this run started. Does not look up windows by image name.
param(
  [Parameter(Mandatory = $true)][int]$ProcessId
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class PbMoveOneWindow {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lp, int n);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  static EnumProc keep;
  public static List<string> Move(uint pid, int x, int y) {
    var hits = new List<string>();
    keep = (h, l) => {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner != pid || !IsWindowVisible(h)) return true;
      int len = GetWindowTextLength(h);
      if (len <= 0) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      int w = r.Right - r.Left;
      int hgt = r.Bottom - r.Top;
      if (w < 200 || hgt < 200) return true;
      var sb = new StringBuilder(len + 1);
      GetWindowText(h, sb, sb.Capacity);
      bool ok = SetWindowPos(h, IntPtr.Zero, x, y, 0, 0, 0x0001 | 0x0004 | 0x0010);
      RECT n;
      GetWindowRect(h, out n);
      hits.Add("hwnd=" + h.ToInt64()
        + " title=" + sb.ToString()
        + " before=" + r.Left + "," + r.Top + " " + w + "x" + hgt
        + " after=" + n.Left + "," + n.Top + " " + (n.Right - n.Left) + "x" + (n.Bottom - n.Top)
        + " ok=" + ok);
      return true;
    };
    EnumWindows(keep, IntPtr.Zero);
    return hits;
  }
}
"@

$left = $null
foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {
  $b = $s.Bounds
  Write-Output ("screen primary=" + $s.Primary + " bounds=" + $b.X + "," + $b.Y + " " + $b.Width + "x" + $b.Height)
  if ($null -eq $left -or $b.X -lt $left.X) { $left = $b }
}
$x = $left.X + 100
$y = $left.Y + 80
Write-Output ("place x=" + $x + " y=" + $y + " pid=" + $ProcessId)
$hits = [PbMoveOneWindow]::Move([uint32]$ProcessId, $x, $y)
if ($hits.Count -eq 0) {
  Write-Output "NO WINDOW FOR PID"
  exit 2
}
foreach ($line in $hits) { Write-Output $line }

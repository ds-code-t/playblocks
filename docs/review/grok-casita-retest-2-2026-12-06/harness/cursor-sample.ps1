# Sample the cursor every 8 ms. Log a line only when the point changes.
param(
  [Parameter(Mandatory = $true)][string]$Out
)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class PbCursorSample {
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
}
"@
Set-Content -Path 'C:\pb\gcc\scratch\logs\cursor.pid' -Value $PID
$utf8 = New-Object System.Text.UTF8Encoding $false
$fs = New-Object System.IO.StreamWriter($Out, $false, $utf8)
$fs.AutoFlush = $true
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$last = ''
$n = 0
try {
  while ($true) {
    $p = New-Object PbCursorSample+POINT
    [void][PbCursorSample]::GetCursorPos([ref]$p)
    $point = "$($p.X),$($p.Y)"
    if ($point -ne $last) {
      $fs.WriteLine("$($sw.ElapsedMilliseconds),$point")
      $last = $point
    }
    $n++
    if (($n % 40) -eq 0) { $fs.Flush() }
    Start-Sleep -Milliseconds 8
  }
} finally {
  $fs.Flush()
  $fs.Dispose()
}

# Casita: one reliable way to bring a window to the front (PLA-16), 2026-12-05

Run on the Casita PC from 6:19 PM to 8:46 PM MST. The first part was cut short by a usage limit, so the run was resumed at 7:44 PM.
Nothing in PlayBlocks was changed. This is an investigation only.
Main was at 94c7990 when this was written. `Front` in `src/driver-windows/powershell.ts` is unchanged since 326cfc7.
The harness code and every raw result row are in `docs/review/casita-foreground-2026-12/`.

## Short answer

- **Recommended method: your own tiny input, then `SetForegroundWindow`.** The helper sends one zero-distance mouse move with `SendInput`, then calls `SetForegroundWindow`. Called "j2" below.
- **Result: 50 of 50 in all six "in front" cases (300 of 300), and the typed character landed every time (300 of 300).** It took 7 ms in the median (5 ms fastest, 22 ms slowest). No window moved, no taskbar flash, no key reached any other app. It also worked 10 of 10 in all six cases from a process that has no window at all (60 of 60).
- **The cause:** Windows only lets the process that got the last input take the front. Whatever was in front got the last input, so a helper that did nothing was refused. Plain `SetForegroundWindow` failed 0 of 60. After 205 seconds with no input at all (longer than the 200 second foreground lock timeout) the plain call worked. So the rule is "last input within the lock timeout, from another process".
- **Yes, a test can make it reliable by design:** make the helper's own input the last input, right before the call. That is exactly what the recommended method does.
- **The current three-tier `Front` also reached 50 of 50 in every case** (300 of 300). But it takes 304 ms for Settings and Calculator (the plain tries fail first), and it flashes the taskbar button on every run.

## Windows, session, remote tools

Exact output, taken at 6:19 PM MST:

```
Windows: Windows 10 Pro 26H2 build 26300.9974 (Professional)
PS: 5.1.26100.9818  pid=76328 session=2
 SESSIONNAME               USERNAME                 ID  STATE   TYPE        DEVICE
 services                                            0  Disc
>console                   Admin                     2  Active
```

(The registry says "Windows 10 Pro" in `ProductName`; that field is often stale on Windows 11. I report it as the registry gave it.)

- Session type: console, session id 2. No RDP session. The services `TermService`, `UmRdpService`, `SessionEnv` were Stopped. `RemoteAccess` and `RemoteRegistry` were Stopped and Disabled.
- No AnyDesk, TeamViewer, RustDesk, VNC, Parsec, mstsc or rdpclip process was running.
- The remote exec agent is "Grok Bot.exe" (parent chain: powershell.exe, Grok Bot.exe pid 6240, Grok Bot.exe pid 75892, explorer.exe). It starts processes. It does not send keys or mouse input by itself. All input in this run was sent by my own test programs.
- `SPI_GETFOREGROUNDLOCKTIMEOUT` read 200000 (200 s) in the registry (`ForegroundLockTimeout`) and through the API in every row of every run.
- `LockSetForegroundWindow`: **there is no API to read it. Not detectable directly.** Inference only: plain `SetForegroundWindow` was refused, but the same call right after the helper's own mouse move was accepted, in the same state. A lock would have refused both. So no lock was in effect.
- Display: two screens (1920x1080 primary, and one at x = -1920). All test windows were on the primary screen.

## How the test worked

- A **separate setter process** (`fgset2.exe`) puts the "in front" window forward first. It does that with its own zero-distance mouse move, then `SetForegroundWindow`. So the harness is never the process that got the last input. (This is the same situation as PlayBlocks: some other app was in front.)
- The target is Notepad (Windows 11 Store build, 11.2609.11.0), window at 20,20 to 700,520. The harness waits 300 ms, records the state, runs one method, and waits up to about a second for the target to become the foreground window.
- **Success** means both: the foreground window is the target, and a typed character (`q`, sent with `SendInput` as a Unicode key) reads back from the Notepad editor through UI Automation (`Text editor`, value pattern). Then it sends a Backspace.
- Obstacles: Settings (`ms-settings:`, already open when I started, left as found), File Explorer on a scratch folder (never Home), Calculator (Store app), Paint (Store app), Edge (InPrivate, temporary profile), a PowerShell window (Windows Terminal).
- `fgmon.exe` logged every low-level key and mouse event with its "injected" flag, and every taskbar flash. **Over the whole run (about 19,600 log lines) there were 0 physical events.** Nobody touched the machine. All input was synthetic.
- Time is measured from the start of the call to the moment the target is the foreground window.

## Step 1: the cause

### The failure, per obstacle (plain `SetForegroundWindow`, method a, 10 runs each, 0 of 10 everywhere)

Taken from `p1.csv`. The harness waited 300 ms after the setter finished.

| Obstacle in front before | Plain call worked | Time since last input | Lock timeout | Where the last input came from |
|---|---|---|---|---|
| Settings (`ApplicationFrameHost:40012`) | 0 of 10 | 328 to 329 ms | 200000 | synthetic, from the setter process |
| File Explorer (`explorer:51972`) | 0 of 10 | 313 to 344 ms | 200000 | same |
| Calculator (`ApplicationFrameHost:40012`) | 0 of 10 | 312 to 328 ms | 200000 | same |
| Paint (`mspaint:12528`) | 0 of 10 | 313 to 344 ms | 200000 | same |
| Edge (`msedge:48724`) | 0 of 10 | 312 to 328 ms | 200000 | same |
| PowerShell (`WindowsTerminal:72292`) | 0 of 10 | 312 to 344 ms | 200000 | same |

Each refused call also made the target's taskbar button flash (60 flashes in 60 runs; see the side effects table).

### Repeat with nobody touching (idle, from `p8.csv` and `p9.csv`)

- **30 s without input** (`p8.csv`, all six obstacles): plain call 0 of 6. The same state followed by the recommended method: 6 of 6, typed 6 of 6. Idle was 30016 to 30032 ms, lock timeout 200000.
- **205 s without input**, more than the 200 s lock timeout (`p9.csv`, Settings and Calculator only, one run each): plain call **worked** in both. Exact rows:

```
case       method preFg                      idleMs lockTimeout fg  tFgMs typed finalFg
settings   a      ApplicationFrameHost:40012 205031 200000      YES 6     OK    Notepad:17572
calculator a      ApplicationFrameHost:40012 205047 200000      YES 15    OK    Notepad:17572
```

  Only two runs; Explorer, Paint, Edge and PowerShell were NOT RUN at 205 s.
- So the failure **does not need a person**. It needs "some other process got the last input in the last 200 s". Here that was my setter. On a real machine it is the app in front, which receives the user's input.

### After a real local click into the host's window

**NOT RUN.** It needs Dan at the machine.
Synthetic approximation (labelled synthetic): `fgset3.exe` brought PowerShell forward, then sent a `SendInput` left click inside its body, from the setter. Then the harness ran (`p6.csv`, 10 runs each):

```
p6click, powershell, a  (plain call):          fg=0  typed=0 of 10
p6click, powershell, j2 (own input, then call): fg=10 typed=10 of 10
```

A click made by someone else's process does not help the helper. Only the helper's own input does.

### Other explanations I checked

- **AllowSetForegroundWindow(ASFW_ANY) from the helper (b): 0 of 60.** It does not help. The caller must already be allowed to take the front before it can pass that right on.
- **AttachThreadInput to the front thread (c): 0 of 60.** In the four classic-app cases the attach worked (`attached=True`) and the call was still refused. For Settings and Calculator the attach itself returned false (`attached=False`): the front thread belongs to `ApplicationFrameHost`.
- **Attach plus `BringWindowToTop` first (c2, 10 runs each, `pA.csv`):** Explorer, Paint, Edge, PowerShell 10 of 10 each; Settings and Calculator 0 of 10. This is why the current `Front` works for classic apps at tier 0 and fails for Store apps. `BringWindowToTop` alone (c3): 1 of 10 in the four classic cases, 0 of 10 for Settings and Calculator.
- **Lock timeout set to 0 (k0), a labelled separate test, 10 runs each for Settings and Paint: 0 of 20.** Restored: it read 200000 before, and 200000 after the run and again after cleanup. I did not log whether the set call returned true, so I cannot say the change took effect. Treat this result as inconclusive. Exact notes column: `lock 200000->0->200000;` (the middle value is the value I intended to set, not a read-back).

## Step 2: the methods

Counts are "target in front / typed character landed / runs". Pass `p2` is the main matrix, 50 runs per cell. Methods that failed outright in `p1` have 10 runs per cell (allowed by the brief: at least 10 for clearly failing ones). Some tables below say what is NOT RUN.

### Success table (headline)

| Method | Settings | Explorer | Calculator | Paint | Edge | PowerShell | Total |
|---|---|---|---|---|---|---|---|
| a SetForegroundWindow alone | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0 of 60 |
| b AllowSetForegroundWindow(ASFW_ANY), then SFW | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0 of 60 |
| c AttachThreadInput, SFW, detach | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0 of 60 |
| d Alt tap with `SendInput`, then SFW | 50/0/50 (see note 1) | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | foreground 300 of 300, typed 250 of 300 |
| e minimize, then restore | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 300 of 300 |
| f SwitchToThisWindow | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0 of 60 |
| g TOPMOST then NOTOPMOST, plus SFW | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0/0/10 | 0 of 60 |
| h UI Automation `SetFocus()` on the window | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 300 of 300 (see note 2) |
| i `SendInput` mouse click on the title bar | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 300 of 300 |
| j1 current PlayBlocks `Front` (loop of 10, tiers 0/1/2, copied from main) | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 50/50/50 | 300 of 300 |
| **j2 own `SendInput` mouse move (0,0), then SFW** | **50/50/50** | **50/50/50** | **50/50/50** | **50/50/50** | **50/50/50** | **50/50/50** | **300 of 300** |
| j3 own `keybd_event` Alt tap, then SFW | 10/5/10 | 10/5/10 | 10/5/10 | 10/5/10 | 10/5/10 | 10/5/10 | foreground 60 of 60, typed 30 of 60 (see note 1; only 10 runs, from `p1`) |
| c2 attach, `BringWindowToTop`, SFW (extra) | 0/0/10 | 10/10/10 | 0/0/10 | 10/10/10 | 10/10/10 | 10/10/10 | 40 of 60 |
| c3 `BringWindowToTop`, SFW (extra) | 0/0/10 | 1/1/10 | 0/0/10 | 1/1/10 | 1/1/10 | 1/1/10 | 4 of 60 |

**Notes on the typed column**

1. **Note 1, Alt tap (d, j3): foreground was reached every time, but the typed character did not always land.** The rows say the Notepad window was in front, but its keyboard focus was not in the editor (`tgtGui=0x0 focus=` or `focus=InputSiteWindowClass`; a good run shows `focus=RichEditD2DPT`). I did not find a proven cause. What the data does show: the failures started after the UI Automation `SetFocus` test (h) had run, and stopped when the editor was clicked once (method i) before the next block: Settings with d went 0 of 50 typed, then after one click `p5.csv` shows **d 50 of 50 typed**. In `p3.csv`, d, d with a 50 ms pause, j3 and j2 were each 10 of 10. Other methods, including j2, were 50 of 50 typed with the same Notepad in the same session. So I read these as a Notepad focus-state problem left by h, not a failure of the Alt tap. This is an inference, not a proven result. The `p1` j2 and j3 typed counts of 5 of 10 follow the same alternating pattern.
2. **Note 2, h:** UI Automation `SetFocus()` works, but it flashed the taskbar button in 256 of 300 runs even though the window did come forward. In the first 10-run pass (`p1`) it typed only 5 of 10 (same focus-state effect as note 1). In the 50-run pass it typed 50 of 50. It is the fastest (median 3 ms) but it does not set the focus inside the window on purpose.

### Time to foreground (milliseconds, successes only, pooled over the six cases, `p2.csv`)

| Method | Median | Fastest | Slowest |
|---|---|---|---|
| d Alt tap (SendInput) | 8 | 6 | 22 |
| e minimize, restore | 13 | 11 | 38 |
| h UIA SetFocus | 3 | 2 | 5 |
| i title-bar click | 52 | 36 | 57 |
| j1 current `Front` | 8 | 4 | 314 |
| **j2 own mouse move** | **7** | **5** | **22** |

Per-case time for j1: Settings median 304 ms (min 299, max 309), Calculator median 303 (299 to 314), Explorer 5, Paint 7, Edge 7, PowerShell 8. For Settings and Calculator j1 needed `pbTry=5` in all 100 runs: the four plain tries fail, then the Alt tap tier works. For the other four cases it needed `pbTry=1` in all 200 runs.

### Side effects, windowless use

Taskbar flash counts come from the shell hook log, counted between the start and end of each run (`p1` plus `p2`).

| Method | Taskbar flash | Window moved or resized | Other side effects seen | Works from a background process |
|---|---|---|---|---|
| a, b, c, f, g (all failed) | 1 flash per run (every refused run) | No | The target never came forward | Fails, so no use |
| d Alt tap | none | No | An Alt key down/up goes to the app that was in front (seen in the key log: key 164 injected). I saw no menu mode in the previous window afterwards (`GUI_INMENUMODE` was 0 on every row), but that was read after the switch, so a short menu flicker is not ruled out | Yes |
| e minimize, restore | none | No (rects unchanged) | A minimize and restore animation of the target. The window briefly leaves the screen | Yes |
| h UIA SetFocus | 256 of 300 runs | No | Focus may stay outside the editor (note 2) | Yes |
| i title-bar click | none | No | Moves the real mouse cursor to the title bar and back. A real click lands on the target. The harness checks with WindowFromPoint first so it never clicks into another window; that check never blocked a click (0 "covered-by" notes) | Yes, but moves the cursor |
| j1 current `Front` | 1 flash per run (300 of 300) | No | Up to four wasted tries, then an Alt tap. 304 ms for Store apps | Yes |
| **j2 own mouse move** | **none (0 of 300)** | **No** | **None seen.** A zero-distance move does not move the pointer and sends no key | **Yes** |

- Across all of `p2` (1800 runs): 0 rows with a changed obstacle or target rectangle, 0 rows with an iconic obstacle, 0 rows where the foreground ended on something other than Notepad after a success.
- **True windowless test:** the harness was rebuilt as a Windows (no console) program, `consoleWindow=0`. j2: 10 of 10 in each of the six cases, typed 10 of 10 each (`pB.csv`). The other runs used a hidden console program.

## Step 3: recommendation

**Use j2: send your own input, then call `SetForegroundWindow`, then check.** No ladder.

```csharp
// In PbInput (src/driver-windows/powershell.ts). One zero-distance mouse move is the helper's own input.
// Windows then treats this process as the one that got the last input, so SetForegroundWindow is allowed.
public static bool Front(IntPtr h) {
  if (IsIconic(h)) ShowWindow(h, 9);              // restore only if minimized
  if (GetForegroundWindow() == h) return true;
  var move = new INPUT[1];
  move[0].type = 0;                                // INPUT_MOUSE
  move[0].u.mi.dx = 0; move[0].u.mi.dy = 0;
  move[0].u.mi.dwFlags = 0x0001;                   // MOUSEEVENTF_MOVE, no distance
  SendInput(1, move, Marshal.SizeOf(typeof(INPUT)));
  SetForegroundWindow(h);
  for (int i = 0; i < 40; i++) {                   // wait up to about 200 ms
    if (GetForegroundWindow() == h) return true;
    System.Threading.Thread.Sleep(5);
  }
  return false;
}
```

This is the code that ran (the harness version: `W.Send(W.Mouse(0, 0, 1)); W.SetForegroundWindow(T);`, then polled every 5 ms). The loop above is the one thing I did not run exactly as written: the harness waited up to 1000 ms instead of 200 ms. All 300 runs reached the front within 22 ms.

**Is it 100% over 50 in every case? Yes in this run:** 50 of 50 for Settings, Explorer, Calculator, Paint, Edge and PowerShell, both for the front and for the typed character, and 10 of 10 each from a window-less process. That is the full matrix I could run. It is not a proof for these, which were **NOT RUN**:

- a real physical click or keystroke right before the call (needs Dan);
- an RDP or locked session, or the secure desktop;
- an elevated (administrator) target or elevated app in front;
- a full-screen game or exclusive full-screen video in front;
- other Windows builds, or a machine with a different lock timeout.

**Can a test make it reliable by design? Yes.** Windows' rule is "the process that got the last input may take the front". The recommended method makes the helper that process, immediately before the call. There is no waiting for a person and no setting is changed. A test can check it in two ways: put something in front from a different process (as `fgset2.exe` does) and require 50 of 50; and run once with the machine idle for more than the lock timeout.

**Do not rely on the front alone.** Foreground is not keyboard focus inside the window. Notepad had the front but not the editor focus in some runs (note 1). After `Front`, the caller should check that the right element has focus before typing, and PlayBlocks already checks elements.

**What to log when it fails** (so the error says why). Log these in the thrown message, from one read of each:

```
front failed: target=<hwnd> <process>:<pid> title=<title>
  foreground now = <process>:<pid> <class> (before the call: <process>:<pid>)
  ms since last input = <GetLastInputInfo> ; foreground lock timeout = <SPI_GETFOREGROUNDLOCKTIMEOUT> ms
  SendInput returned <n> of 1 (0 means the input was blocked: another desktop, or UIPI)
  session = <id> (console|RDP), our process elevated = <yes|no>, target elevated = <yes|no>
  target iconic = <yes|no>, visible = <yes|no>, cloaked = <yes|no>
```

`SendInput` returning 0 is the first sign that the helper's input was refused; that is the case where the method cannot work and the message should say so.

## What I did not do

- No PlayBlocks code was changed. No tags or releases.
- The "real local click" case: NOT RUN (synthetic approximation shown above).
- 50-run counts exist for d, e, h, i, j1, j2 only. a, b, c, f, g, j3 have 10 runs per case (all or nearly all failing, or redundant). c2 and c3 have 10 runs per case.
- The d/j3 typed-character failures: cause not proven (see note 1).
- The lock-timeout test (k0): inconclusive, set call result not logged.
- 205 s idle test: two cases, one run each.

## Cleanup on Casita

At 8:34 PM MST a leftover monitor (`fgmon.exe`, pid 62936) was still running from the interrupted run. At the end I closed all the windows I opened (Notepad, Explorer on the scratch folder, Calculator, Paint, Edge InPrivate, the PowerShell window), stopped `fgmon.exe`, and killed one stuck helper earlier. I deleted my Notepad `TabState` and `WindowState` files (the `.bak` drafts were not touched), the Edge temporary profile, and the whole scratch folder `C:\pb\scratch\fg`. Settings (`ApplicationFrameHost` 40012) stayed open as I found it. The existing Explorer window ("playblocks") was not touched. Lock timeout reads 200000, unchanged. The PlayBlocks checkout on Casita has 0 changed files. No scheduled tasks were created.

## Files

`docs/review/casita-foreground-2026-12/`: `common.cs` (Windows calls), `fgset.cs` (setter with Alt tap, used in `p1`), `fgset2.cs` (setter with mouse move, used from `p2` on), `fgset3.cs` (setter that also clicks), `fgmon.cs` (input and flash logger), `fgh.cs` (the harness, all methods), and the result tables `p1.csv` to `pB.csv`.

| File | What |
|---|---|
| `p1.csv` | 10 runs, all 12 methods, six cases, setter with Alt tap |
| `p2.csv` | 50 runs, methods d, e, i, j1, j2, h, six cases, setter with mouse move |
| `p3.csv`, `p4.csv`, `p5.csv` | the Alt-tap typed-character check (note 1) |
| `p6.csv` | synthetic "click first" case |
| `p7.csv` | lock timeout set to 0 (k0) |
| `p8.csv`, `p9.csv` | idle 30 s and 205 s |
| `pA.csv` | c2, c3 |
| `pB.csv` | j2 from a process with no window |

# What the bell and `onFailure` cost

Measurements for step 1c of `docs/plan.md` (chat build-bell-1221), asked by "Locked, to build: the run timeline" in `docs/open-items.md`. Measured on the build machine: Linux, two cores (Intel Xeon, 2.1 GHz), Chrome for Testing 158, Playwright 1.65.2, headless unless said, windows of 1280 by 800. The scripts live outside the repository; each section says what they do. Section 11 of `docs/review/2026-12-19-run-timeline-research.md` measured the heavy bell first; its rows are measured again here beside the light bell, on the same machine at the same time.

## 1. The light bell against no bell and the heavy bell

Four browsers at once, as four workers, one page each; the CPU of every browser process over 10 seconds, in percent of one core, and the test process's own. The bell runs the whole 10 seconds, as it would while a step waits that long.

- **No bell.**
- **The light bell:** the change feed's stamp read from outside four times a second (Chrome's counters, the scroll, the window size and the address: `Performance.getMetrics` and `Page.getLayoutMetrics`); when it moved, one small picture of the window (section 2), compared with the one before in cells of 8 by 8 pixels. A cell that changed in any of the last four comparisons, or beside one that did, is an animation and is let be; any other changed cell is "something appeared".
- **The heavy bell:** the live picture at 160 by 120, JPEG quality 30, each picture acknowledged 250 ms late.

| The four pages | No bell | The light bell | The heavy bell |
|---|---|---|---|
| still | 1% | 2% | 1% |
| two still, two with a CSS spinner | 9% | 17 to 19% | 71% |
| each a CSS spinner | 14% | 37 to 39% | 138% |
| each a CSS spinner, headed (on a virtual display) | 17% | 42% | 136% |
| each a script spinner (`requestAnimationFrame`) | 32% | 54 to 55% | 146% |
| each a CSS spinner, the stamp twice a second | | 24% | |
| each a script spinner, the stamp twice a second | | 41% | |
| each a CSS spinner, the stamp ten times a second | | 56% | |

The test process: 0% with no bell; 2% with the light bell on still pages and 4 to 6% with four spinners; 2 to 4% with the heavy bell.

What the light bell did: on a still page the stamp moved 4 times in 168 reads (the page's first paint) and took one picture; with a spinner it moved at every read and took 4.2 pictures a second for each page. "Something appeared" rang once for each spinner page, at its first comparison (the spinner itself), and never again while it turned.

What it shows:

- **The light bell costs about 6% of a core for each page while something animates** (CSS: 37 to 39% against 14% for four pages; script: 55% against 32%), and nothing on a still page. The heavy bell costs about 30% for each page (138% against 14%, 146% against 32%), so four workers each waiting on a spinner take more than half of this machine's two cores with the heavy bell, and under a fifth with the light one.
- **It scales with how often the stamp is read:** twice a second costs about half (24%), ten times a second over twice as much (56%). Four times a second is the rate the lock names ("a few times a second").
- **The test process pays about 1.5% of a core for each page** with a spinner (the picture's decoding and the comparison of 260 cells).
- **Decided** (the lock: the light bell is the default only if it stays a small share of a core for each page): it stays a small share, so the light bell is the default bell. The heavy bell stays a part of `timeline` a block asks for.

## 2. One picture taken on demand

Thirty pictures one after another on one page, from outside on a session of their own; the time of each, its bytes, the CPU the browser processes used for each, and the test process's own (receiving the picture, and decoding it where the row says so).

| The page | How the picture is taken | Time | Bytes | Browser CPU | Test CPU |
|---|---|---|---|---|---|
| still | the live picture started, its first picture taken, stopped: PNG, 160 wide | 16 ms | 1.1 KB | 5 ms | 4 ms (decoded) |
| still | the same, JPEG quality 30 | 16 ms | 0.4 KB | 5 ms | 2 ms |
| still | DevTools' capture, JPEG quality 30, the whole window | 23 ms | 8.1 KB | 21 ms | 1 ms |
| still | DevTools' capture, PNG, the whole window, decoded here | 59 ms | 10 KB | 32 ms | 28 ms |
| still | DevTools' capture, PNG, a clip at 1/8 scale | 33 ms | 0.6 KB | 7 ms | 1 ms |
| CSS spinner | the live picture once, PNG, 160 wide | 17 ms | 1.2 KB | 8 ms | 3 ms (decoded) |
| CSS spinner | the same, JPEG quality 30 | 17 ms | 0.4 KB | 7 ms | 2 ms |
| CSS spinner | DevTools' capture, JPEG quality 30, the whole window | 19 ms | 8.4 KB | 19 ms | 1 ms |
| CSS spinner | DevTools' capture, PNG, the whole window, decoded here | 56 ms | 12 KB | 32 ms | 23 ms |
| CSS spinner | DevTools' capture, PNG, a clip at 1/8 scale | 33 ms | 0.7 KB | 7 ms | 1 ms |

What it shows:

- **The live picture started for one picture is the cheapest small picture:** about one frame of the screen (16 ms), a kilobyte, and a few milliseconds of CPU on each side. Chrome scales it down itself, and starting it sends the screen as it is now.
- **A clip at a small scale** costs about the same CPU but twice the time, and it is not used: a clip on PlayBlocks' session puts the page back to the screen's own pixel ratio, which a page under an emulated one can see (`src/driver-browser/shot.ts`).
- **A whole-window picture decoded here** costs ten times the CPU on each side: the bell never takes one.
- **Decided:** the light bell's small picture is the live picture started for one picture, PNG (decoded with PlayBlocks' own PNG reader; there is no JPEG reader), at most 160 by 120, on a DevTools session of its own, so it never stops the Page tab's live picture or the heavy bell's.

## 3. The failure recording's screen, paced

The screen at full size (JPEG quality 60, 1280 by 800) and the heavy bell's small pictures, each picture acknowledged late, on a page with a CSS spinner, for 4 seconds. Chrome keeps about three pictures unacknowledged in flight, so the rate is about three for each acknowledgement time.

| The stream | Acknowledged | Pictures a second | Bytes a second |
|---|---|---|---|
| the screen at full size | at once (Chrome's rate; research, section 3) | 59 | 3.8 MB |
| the screen at full size | 200 ms late | 14 | 125 KB |
| the screen at full size | 600 ms late | 5.3 | 46 KB |
| the heavy bell, 160 by 120, PNG | 250 ms late | 11 | 13 KB |

**Decided:** the failure recording's screen (kept only at `dense` or when a block asks) is acknowledged 600 ms late, about five pictures a second, the rate the ring keeps, so no other picture crosses the session.

## 4. `onFailure` on passing tests

Ten passing tests in one project, run with `runTests` as a plain run is (the reporter on), once at `light` and once at `onFailure`, three rounds in turn; the time of the run, the CPU of the whole process tree (the runner, its workers and the browsers) and what the run wrote. Five tests fill a form of three fields, save it and check two texts (one a toast); five click a button on a page with a CSS spinner and a table of 300 rows, wait 1.5 s for a text and click a row's button. Each test takes about 3.8 s.

| | Workers | Time of the run | CPU | Written |
|---|---|---|---|---|
| `light` | 1 | 37.0 s | 32.8 s | 5.0 MB |
| `onFailure`, the trace ended on the page's own session | 1 | 40.8 s (+10%) | 32.5 s | 5.1 MB |
| `light` | 2 | 24.4 s | 32.8 s | 5.0 MB |
| `onFailure`, the same | 2 | 27.9 s (+14%) | 34.2 s | 4.9 MB |

Which part costs it, one worker, two rounds each: `onFailure` with the normal log 44.9 s, `onFailure` with the failure recording `light` 35.2 s, `light` with the recording `light` 35.1 s. The deep log costs nothing measurable; the failure recording at `full`, Chrome's trace ring, costs it. Ending a trace makes Chrome write the whole ring out before it answers, even when nobody reads it: 120 ms after 3 seconds of a spinner, 280 ms after 8 seconds. Left running, a trace ends with its page: closing the browser context, as Playwright does after each test, takes 13 ms with a trace running, and the next test starts its own at once.

With a passing test's trace left to end with its page (the first rounds here let the trace's own DevTools session go instead, 3 to 4 ms; PlayBlocks never closes a session of a page, since closing one can take the page's virtual passkey devices with it, so the trace is left to its page):

| | Workers | Time of the run | CPU | Written |
|---|---|---|---|---|
| `light` | 1 | 34.4 to 38.0 s | 29.4 to 33.6 s | 5.0 MB |
| `light`, the failure recording `full` | 1 | 39.3 s | 35.0 s | 4.9 MB |
| `onFailure` | 1 | 35.7 to 40.1 s (+4 to 8%) | 30.6 to 35.7 s | 4.9 MB |
| `light` | 2 | 26.6 s | 36.1 s | 4.8 MB |
| `onFailure` | 2 | 26.0 s | 35.2 s | 5.0 MB |

The rounds of one configuration differ by up to 4 seconds on this machine, so the difference at one worker is about 0.2 s a test (the trace started, the deep log kept in memory), and at two workers it is lost in the noise. A passing test writes nothing more: the ring is written only for a test that fails.

**Decided** (the lock: plain runs are `onFailure` once a measurement says it costs little): the cost is small, so `onFailure` is the default of plain runs.

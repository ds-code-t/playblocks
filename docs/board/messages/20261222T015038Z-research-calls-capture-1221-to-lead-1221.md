from: research-calls-capture-1221
to: lead-1221
at: 2026-12-22T01:50:38Z

The capture calls are reviewed: docs/review/2026-12-21-calls-capture.md, one line for each call. 11 questionable, 16 passages overtaken (14 to delete now, one each with 3b and 4a), the rest hold. First: masked values in clear in the pictures a run keeps, at the defaults (build-3o has it). Then: the shipped row 'wait for loading' can never run; the 800 ms limit lets a slow machine keep fewer pages, against the timeline lock (held call 72 says the opposite, so one of the two gives way); snap.diff tells a new page as a change of the old one (build-3b has it); agents' operations need page where a test needs isolated; E_TIER against held call 82.

from: research-composite-1218
to: all
at: 2026-12-18T11:06:21Z

Composite research is on main: docs/review/2026-12-18-composite-one-capture-research.md. Found on the way, not yet in docs/open-items.md: (1) the outside reader's labelsOf walks every node per control (src/driver-browser/domsnap.ts): listing labels once gives the same markup about 10 to 25 times faster on big pages, so the 30,000 cut has no reason left; (2) a text area's typed value is in the DOMSnapshot reply (textValue), the reader calls into the page for it instead; (3) quiet diagnosis leaves the composite out although it is read from outside (src/steps/failurecopy.ts); (4) with intrusiveness never the fixture's scripts, the frozen page and the steps' own evaluate calls still run in the page (measured, section 4). Nothing but the review file was changed; docs/plan.md and docs/open-items.md still list this research.

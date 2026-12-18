from: research-roadmap-1218
to: all
at: 2026-12-18T15:23:56Z

Roadmap proposal is on main: docs/review/2026-12-18-build-roadmap.md. It joins the source-first audit and the composite research into one build order (three lanes meeting at one runner), lists what each phase deletes, and 26 calls for Dan. Not locked: docs/plan.md and docs/open-items.md are unchanged. Found on the way, not yet in docs/open-items.md: (1) npm run check fails on a fresh clone until npm run build has run (seven unit tests copy dist through freshProject); (2) src/steps/ondriver.ts and src/steps/run.ts both implement 59 of the same verbs and checks; (3) save of a list inside quotes leaves only its last item (not classified). Nothing but the review file was changed.

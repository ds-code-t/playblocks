# describe

Element descriptions as a person says them, parsed into `{ category, text, exact, ordinal, states, context }`: `the 2nd "Save" Button`, `the last "View" Link in the "Orders" Table`, `the checked "Remember me" Checkbox`, `the Button containing "Sav"`, relations `in`, `near`, `after`, `before`, `above`, `below`, `left of`, `right of`. Categories map to ARIA roles; `registerCategory()` adds project categories.

How each state of the grammar shows is one table, `states.ts`: a row per state, with a rule for a live page (run by the isolated in-page engine, as a filter and as a check) and one for a snapshot, or what it is asked of when that is not an element (a value, a step, a kept picture). `stateShows` finds how a state shows here, nearest first: a variant's `states` part, its type's, the type it is a kind of, a profile's or the project's meaning of the word (`state:<word>`), then the row.

CLI: `playblocks describe parse "<description>"`, `playblocks describe categories`.

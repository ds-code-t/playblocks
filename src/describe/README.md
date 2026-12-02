# describe

Element descriptions as a person says them, parsed into `{ category, text, exact, ordinal, states, context }`: `the 2nd "Save" Button`, `the last "View" Link in the "Orders" Table`, `the checked "Remember me" Checkbox`, `the Button containing "Sav"`, relations `in`, `near`, `after`, `before`, `above`, `below`, `left of`, `right of`. Categories map to ARIA roles; `registerCategory()` adds project categories.

CLI: `playblocks describe parse "<description>"`, `playblocks describe categories`.

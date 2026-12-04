# Designing tests that stay readable and easy to change

- One idea per test, named for what it proves ("a guest can pay by card"), not for the steps.
- Sentences describe what a person sees and does. Prefer `the "Pay" Button` to CSS; if an element has no good name, give the app a label or add a category (`categories_set`) rather than a brittle selector.
- Reuse through flows, not copy-paste: a flow per business step ("Log in", "Checkout"), with defaults and named sets (`admin`, `guest`). Keep flows small enough that a failure names the part that broke.
- Data lives in `data/` files (users, orders, expected values), referenced by key, not inline in sentences. Tables drive repeated cases (`eachRow`, `repeat for every row`).
- Every test starts clean: no saved login or state from another test unless it asks by name (`reuse: 'run'`).
- Save values on purpose and name them for what they are (`orderId`, not `x`); read them with `{{...}}`.
- Checks: `ensure` stops the test, `verify` records and goes on. Check what matters to the person, once, at the right moment.
- Use code only where a sentence can't say it; keep it short and in a flow, so the blocks stay readable.
- Leave the project as you found it: no stray files, data or Workbench-only items saved into tests.

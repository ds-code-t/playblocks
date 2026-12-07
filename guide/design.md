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
- Element types for one app or platform go in a profile folder, `profiles/<Name>/` (its `*.selectors.yaml` types, flows, settings), put in force by the `profile` setting on the master block or any block below. A profile includes other folders or shipped packs on its settings block, `profiles/<Name>/profile.yaml` (`includes: [Pega, pack:pega]`); its own definitions win. Two includes defining one type fail until settled there (`winners: { Field: Pega }` or `ordered: true`): `profile_list`, `profile_show <name>`, `profile_settle <name> --type Field --winner Pega`, `profile_include <name> <from> [--copy] [--version x.y.z]`. A type's variants may do a verb their own way (`verbs: { select: 'click it, then click the "{{value}}" Option' }`), the rest do the usual.

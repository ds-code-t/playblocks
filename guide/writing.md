# Writing tests

```ts
import { test, pb, flow, log, repeat, settings } from 'playblocks';

test('checkout', async ({ page }) => {
  await pb('navigate to the "Shop" Page');
  await pb('enter "{{user.email}}" into the "Email" Textbox, then click the "Sign in" Button');
  await pb('ensure the "Terms" Checkbox is checked, the "Pay" Button is enabled');
  await pb('save the "Order ID" Text as "orderId" to the test');
});
```

- Elements: `the "Name" Category` (Button, Link, Textbox, Checkbox, Dropdown, Heading, Text, Row, ...), `the 2nd ...`, `in the "Orders" Table, ...`, `under the "Ads" Heading, ...`. Quotes set how text matches: `"x"` normal, `'x'` any case, `` `x` `` exact, `~x~` letters only.
- A comma ends a phrase; a phrase with no verb takes the one before. Lists go in parentheses: `click (the "Save" Button, or the "OK" Button)`.
- Values: `{{name}}` (data files under `data/`, saved values, named steps' records) or JSONata (`{{orders[status="open"].id}}`). Reserved objects are capitals: `{{$SYSTEM.os.name}}`, `{{$BROWSER.tab.title}}`.
- Only a real template counts: `{{` and `}}` with no whitespace just inside either brace and no line break inside (`{{price * 2}}` is a template; `{{ price }}` is plain text). A map or list is raw JSONata: `{{({"name": "Ada"})}}`, `{{[1, 2]}}`. A template still unfilled when it is used (typed, sent, any action, a health check) fails at that step (setting `unresolved`); a saved value keeps its templates until read. Saved keys are trimmed.
- Conditions and loops: `... if visible`, `if <condition>, ...`, `else ...`, `repeat for every {{rows}}: ...`, `repeat(n, fn)`; `softly ...` and `try to ...` change what a failure does; `end this flow`, `end the test ...`.
- Saving: `save "{{x}}" as "k"`, `as a single value`, `as a constant`, `as a secret`, `keeping the last 3`, `requiring non-blank`.
- Named steps (`pb(sentence, { name: 'Pay' })`) have a record: `{{Pay.$status}}`, `$passed`, `$RETURN`, `$error.kind`.
- Flows (`flows/`, `flow('Checkout', fn, { defaults, sets })`) are called by name: `run "Checkout" with "admin"`. One run step runs anything: a flow by name or path, a test by path (its own run), a call kept as data (`run "data/calls/getPrice.yaml" with {{({"item": "pen"})}}`). `targets` lists what can be run, read from the folders. An app is a folder, `apps/<Name>/`: its values (`.yaml`/`.json`, plus what a flow named `values` works out) are `{{Name.url}}` everywhere, and `log in to the "Name" App` runs its `log in` flow. Named selectors can be small flows: `selector('checkout.save', () => 'role=button[name="Save"]')`, used as `@checkout.save`.
- Settings cascade (the master block `pb_settings/master.ts`, then the launch block: `PLAYBLOCKS_` variables such as `PLAYBLOCKS_DIALOG_WAIT=5000`, then the Workbench's own choices; then a test's `settings({...})`, a flow, any block, one step): pauses, wait time, focus rules, `hooks`, `diagnosis`, `audit`. `settings_show` lists them with help.
- Hooks: `settings({ hooks: { afterPhrase: { screenshot: { when: { position: 'last' } } }, afterStep: { onFail: { step: 'log "failed"', if: '{{$HOOK.failed}}' } } } })`. By name; `name: 'off'` switches one off; `inherit: false` empties a moment; `{{$HOOK}}` says where it runs. Never put work the test depends on into a Workbench-only item.
- Browsers and apps are contexts: `open a new Browser as "Admin"`, `switch to the 2nd Browser`, `click ... in Alice's Browser`. Desktop apps (Windows; Linux on X11; Mac built, not yet run on a real Mac) work the same way: `open the "Calculator" App` (a built-in name, or `data/apps/<name>.yaml` with `program:` and `window:`), `switch to the "Untitled - Notepad" App` (found by its window's title when the test did not open it), `in the "Calculator" App, click the "7" Button, ...` (for the rest of the sentence), `... in the "Calculator" App` (one phrase), `on the desktop, click the "Start" Button` (the taskbar), `close the App`. Inside an app: `drag ... to ...`, `switch to the "Notes" Tab`, `close the Tab`, `accept the next Dialog`. `{{$APPS}}` and `{{$APP}}` mirror `$BROWSERS` and `$BROWSER`. Desktop steps take turns, one at a time per machine, and wait while the person is using the machine; browser steps stay parallel. A failed phrase in an app attaches the app's outline and a picture of its window.
- Check before running: `parse "<sentence>"`, `check` (every sentence and template in the project; `check <file>` for one spec), `phrases` (every form with an example).
- Data keys: `keys_list`, `keys_show`, `keys_where` (where a key is used), `keys_explain`, `keys_write`, `keys_rename`; `resolve "<template>"` shows what a `{{...}}` gives.
- Change referenced data just here, without touching the original: `delta_make` gives `{"$delta": "<reference>", "changes": [...]}` (set, delete, blank, required, link; named sets from `data/deltas/` with `use`), which can stand anywhere a value can and is worked out when used. It records the original's Git commit and hash; `delta_status` says whether the original changed since and which changes no longer fit, `delta_adapt` re-pins it, `delta_original` shows the old text. To edit an original JSON, YAML or XML body, `payload_tree` reads it as one tree (XML: `@attr`, `#text`, `_comment`, `_cdata`, `_pi`, `_declaration`) and `payload_patch` changes only what you touch.
- Hints: `hints` (the steps in order) returns the same hints the Workbench shows (a `repeat for every` with no count check before it, with the check to add; a plain plural, which needs two or more); `parse` includes them for one sentence.
- Playwright's config: `pwconfig_show` lists its settings (plain values, or the code that works them out); `pwconfig_set` changes one plain value in place, keeping the file's layout.
- While a test is paused: `pause_values` lists the value maps (names only, or the keys you ask for, masked ones masked); `pause_resume` with `edits` saves changes into the current step.
- Bookmarks: `bookmark` writes a permanent id on a step, so its saved values and record can be reached by that id.

## Clips

A clip is a stretch of an earlier run kept as plain data in `clips/<name>/` (its pictures, the page it ended on, what was entered and changed): `playblocks clip make <run> --name "Checkout" --from 2 --to 4`, then the step `check the clip "Checkout" at least 80% alike` compares the screen by structure and by picture and says how alike, in parts. `clip list` lists them.

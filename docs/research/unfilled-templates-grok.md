# Unfilled templates: can tracking stay simple?

Written 2026-12-05. The question is in `docs/design.md` (Templating, "A missing reference") and `docs/plan.md` (Tech debt: tracking which templates are real). The rule is locked. This note asks whether the tracking can survive save, join, flow parameters and read-back without getting too complicated, and recommends a design to build against.

The claims here were checked against the code on main and against the design and plan. Where an earlier draft was wrong, this note uses the corrected reading.

## What the code does today

PlayBlocks does not track which `{{...}}` spans were parsed from a step. There is no taint or provenance on a resolved value. The `unresolved` setting, the "is fully resolved" check phrase, and the typo hint are not built yet.

`scan()` in `src/template/parse.ts` splits any string it is given into text parts and reference parts. `\{{` becomes literal braces in a text part. `resolve()` in `src/template/resolve.ts` fills those references. A whole-value missing reference is `null`. A missing reference inside text is replaced with a blank: `Hello {{missing}}!` becomes `Hello !` (`src/template/template.test.ts`). The locked design wants that mixed case to stay as written. That change is still to be built.

Saved values are ordinary strings and objects. `save` in `src/steps/run.ts` calls `resolve` first, then `saveIt`. Lookup in `src/data/scope.ts` returns what was stored. It does not re-scan braces inside a saved string. Data-tree files are the exception: `resolveData` resolves templates in them when the data is used.

The helper `text()` in `src/steps/run.ts` is what typing, filling, navigating and several other leave-PlayBlocks actions use. If the whole slot is one template and the result is `null`, it already throws. A blanked mixed template is typed or opened as that blank. Service calls use `resolveRequest` and `bindSql` in `src/calls/call.ts` with no unfilled check. Flow input is `resolve(a.input)` once, then each entry is copied into the flow's sealed scope with `sealed.set` in `src/data/context.ts`.

The process mask map (`addSecret`, `maskMap` in `src/template/resolve.ts`) redacts secret *values* wherever they appear. A key's `ValueMeta` in `src/data/scope.ts` holds a stable id and string attributes such as "masked in logs". Those are related but not the same thing, and neither is used for unfilled templates today.

## Prior art

None of the systems below keep a durable "this was a real unfilled template" mark that both survives ordinary string operations and ignores coincidental braces. Marks collapse to plain strings. That is the pattern to design around, not against.

**Handlebars and Mustache.** A missing path or helper renders as an empty string by default. `strict: true` throws at render time. `{{ }}` escapes HTML; `{{{ }}}` is raw. `\{{` writes literal braces. The output is a plain string. Feeding it back in as a template re-parses every pair of braces. There is no leftover mark.

**Jinja 2.** The default `Undefined` is falsey and stringifies to `""`. `StrictUndefined` raises on almost every use, including turning the value into text. `DebugUndefined` prints as `{{ name }}`, which is the closest analogue to "stay as written", but `foo + 42` and many other operations still raise, and `ChainableUndefined` only delays that. Once `str()` has run, the result is a plain string and the type is gone. Nunjucks is the same idea: empty text, or an optional throw.

**JSONata 1.8.7** (already used inside PlayBlocks `{{ }}`). A missing path is an empty sequence (undefined). `$exists` can tell. Stringifying or concatenating undefined yields empty, not a marked hole. After resolution there is no way to tell an unfilled result from the literal string `"{{x}}"`. PlayBlocks' whole-value `null` is already an overlay on this.

**Postman variables.** An unresolved `{{var}}` is usually left as written in the request. Send is not blocked. There is no persistent mark. Braces in a response body are not treated as variables later. The default is "allow unresolved."

**Cucumber and Gherkin.** Scenario Outline placeholders (`<name>`) are substituted from the Examples table before step matching. An unmatched placeholder stays as literal text and often becomes an undefined-step error. It is one-shot expansion, not a runtime mark on a value that is later saved or joined.

## Can tracking stay simple?

Yes, for the paths that matter. It does not need a new string type, interval annotations, or a full provenance system.

The check should use a list of real unfilled names that travels with the value, not a re-scan of every `{{` in the final text. Re-scanning the output would flag braces that arrived inside a filled value (a page, a payload, a file). That breaks the locked rule.

Do not attach that list to a JavaScript string instance. Strings are primitives, so they cannot be WeakMap keys, and a map keyed by the *content* of the string would mix a real leftover with page text that happens to spell the same. Collect the list as a side channel from `resolve` (the same idea as today's `onResolve`), take it in the same turn, and persist it on the *key* when the value is saved.

"Built and saved now, filled in later" needs one more rule: a later lookup of a marked key re-resolves that stored string, so a name that has since been saved can fill the hole. An unmarked string is never re-resolved, even if it contains braces.

## The simplest design that works

1. In `resolveTemplate`, a missing reference that is the whole value stays `null`, as today. A missing reference inside text stays as written (`{{raw}}`) instead of becoming a blank.

2. When `scan` parses a string that came from a step slot, a PlayBlocks data-tree file, or a call definition, every reference it finds and does not fill is recorded in a holes list for that result. If a reference is filled from a saved key that itself still has holes, those holes are added too. `\{{` is already a text part and never enters the list. This list is read immediately after `resolve`, `resolveDeep` or `resolveData` returns, through a side channel, not by tagging the string.

3. At every leave-PlayBlocks point (`text()` for type, fill, select and navigate; `resolveRequest` / `bindSql` for service calls), if the holes list is not empty and the block's `unresolved` setting is `error` (the default), fail and name each remaining template. `unresolved: allow` skips the check for that block. The check phrase "is fully resolved" and the typo hint can use the same list. Do not re-scan the output string for braces. The holes list is the source of truth, so braces that arrived inside a filled value are left alone.

4. On save, store the remaining hole names on that key's `ValueMeta` in `src/data/scope.ts`. This should be a small new field, not a reuse of the string `attrs` list and not an entry in the mask map. A later save of the same key replaces the list to match the latest value (the same way a plain read already returns the latest).

5. On lookup of a marked key, re-resolve the stored string. Holes that are now filled drop off. Holes that are still open stay, and are stored again if the result is saved under a new name. Lookup of an unmarked key returns the value as literal text.

6. When a flow copies its input map into the sealed scope (`sealed.set` in `src/data/context.ts`), copy any holes that arrived with those values onto the new keys. `resolve(a.input)` must hand the caller the holes in the same turn, including per-property holes when the input is a map. This path matters; without it, a greeting saved as `Hi {{name}}` would lose its mark as soon as it was passed into a flow.

7. A nested reference inside a path (`{{orders[{{index}}].id}}`) is not in-text. If the inner value is missing, treat it as `null` and let the outer lookup go missing, as today. Do not insert the letters `{{index}}` into a JSONata path.

8. Joins that happen inside `resolve` (for example `"{{a}} {{b}}"`) union the holes lists. PlayBlocks has no general string-concat step today. Do not try to intercept `slice`, `replace` or other string methods.

Templates in PlayBlocks data-tree files are real templates: `resolveData` already resolves them when the data is used, and they should get a holes list too. The locked rule's "data, a payload or page text" means values that *arrived* (JSON, Angular, Handlebars, a page or a file), not references written in `data/`.

This is enough to type, navigate, call, save, fill later, pass through a flow, and ignore coincidental braces. It reuses `scan`, `resolve`, `onResolve`-style reporting, and `ValueMeta`. It does not invent a tagged string.

## Alternatives

These were considered and are weaker for PlayBlocks.

- **Re-scan the final string, with no tracking.** The simplest idea, and it breaks the locked rule. It would flag JSON, Angular, Handlebars and page text.
- **Check only the current step's slots, and persist nothing.** Simple, and it would cover a direct type or call. It cannot do "save now, fill later," and it would drop the mark at a flow boundary.
- **A Jinja-style wrapper object that stringifies to `{{name}}`.** Prior art shows it dies on the first conversion to text, on JSON, on save, and on typing. Fragile exactly where we need it.
- **Rewrite unfilled holes to a private token** (in the spirit of today's `preResolve` `__pbN` names). The visible text would no longer be `{{name}}`, which conflicts with "stays as written." Tokens can leak into logs.
- **Interval or span annotations on the string.** This would survive more mutations and would avoid the same-name collision below. It is heavier than the paths that matter need at first.
- **A boolean "has holes" flag only, or only `$required` and "is fully resolved".** The design wants an automatic named error at leave points. A boolean plus a re-scan would again risk flagging coincidental braces.

## Cases

- **Save and reload of a string that still contains a real unfilled `{{name}}`.** The holes list is stored on the key. A later lookup re-resolves. If `name` has since been saved, the hole fills. If not, a later type or call fails and names it. This is the point of tracking.
- **Save and reload of a string that came from a page, a file or a payload and only looks like `{{name}}`.** No holes list is attached. The string is literal. It is not flagged and not re-resolved. Matches the locked rule.
- **`type "Hi {{name}}"` (or navigate, or a service call) with `name` missing.** The holes list comes from that slot's own `scan`. The step fails and names `name`, unless the block says `allow`. Already locked; not an open question.
- **Joining two marked values inside a template** (`"{{a}} {{b}}"`).** The lists are unioned. Correct.
- **Joining a marked string with unmarked text that happens to contain the same `{{name}}`, then re-resolving by name.** The later fill would also rewrite the unmarked copy of `{{name}}`. This is the main residual failure. It should be documented. Span annotations would fix it; they are not worth it until this case shows up in real tests.
- **Substring, slice or replace that splits a `{{...}}` span.** The list can get out of date with the text. Do not intercept these. Documented limitation.
- **Passing the value as a flow parameter and back out.** Works if holes are copied at `sealed.set` and on save from the flow, as in the design above. If that copy is skipped, the mark is lost at the flow boundary. That would be a bug in the build, not an acceptable gap.
- **Round trip through a page or a file** (type it, read it back, save it).** The value has left PlayBlocks. What comes back is unmarked external text. If `unresolved` was `error`, the first type already failed. If the block said `allow`, the read-back is literal, which is right.
- **JSON, Angular or Handlebars text that contains double braces.** No holes list, so not flagged. The line in the design that "valid JSON never contains `{{`" is not strictly true: braces inside a JSON *string* are legal. The rule still holds, because those braces did not come from a step parse.
- **`\{{` mixed with real templates.** Only the real templates enter the holes list. Correct.
- **A whole-value missing reference (`null`) later placed into text.** That interpolation inserts nothing and adds no hole. Correct. (A missing *in-text* reference stays as written and *is* a hole.)
- **`resolveDeep` on a request body that mixes real templates with braces that arrived in data.** Only holes from real parses and marked keys are flagged. The data braces are ignored. Correct, because the check does not re-scan the output.
- **`unresolved: allow` on one block, then the value used in another block that is still `error`.** The setting is read at the leave point of the block that is about to send or type. The later block still flags remaining holes unless it also says `allow`. That matches "per block" and "the rare case that means to send the braces."

## What is still for Dan

Two points only. Everything else can be built from the design above.

- Is the same-name collision after an unmarked join acceptable as a documented limitation, or should the first build already keep spans?
- Should a data-tree file that *contains* a literal payload with braces (not written as a PlayBlocks reference) be treated as unmarked data, even though `resolveData` today would re-scan every string in that file? Today's `resolveData` already treats those braces as templates. Changing that is a separate, smaller question, and it is not required to start the `unresolved` check.

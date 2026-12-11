# Investigation 2: `label` and `name`: do we need both?

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md: name match (11:15), `labelled`, the 16:01 hold (name slot is plain text; text words read the label); item 8.

## The question

(Dan, voice, 2026-12-11 11:12)
- **Today:** both are members. On the web, `name` would be the accessible name and `label` the visible label text. For most DOM elements the accessible name is what a person reads (a button's text, a link's text, an input's label; never a URL), so the two usually give the same thing.
- **Option to weigh:** keep both, with `name` defaulting to `label` and either one overridable per type or profile. Since 11:22 the name match and `labelled` read `label`, so the question is whether `name` earns a place of its own.
- **Also to settle — which members every type must have, and whether each must have a value.** The four with defaults on every type are `original`, `text`, `content` and `value`. `original` cannot be overridden, and `value` falls back to `original`. `label`, `name` and `attribute` are optional members a type defines when it has them.
- **Related:** a name in front of a type (`"Save" Button`) matches the type's name sources (label, accessible name, visible text …), while `contains`, `starting with` and `ending with` read the text member. Since 11:15 that comparison is the "name match" definition block (`docs/design.md`); making it ignore case is an override of that block. Whether an inline form is also wanted is still open.

## Changed since it was written

Since 16:01 the name slot and the text words (matching, containing, starting with, ending with) read the label. Item 8 proposes that only `original` is stored and text/value/content are conversions; settle `label` and `name` inside that model.

## Output

A recommendation: keep or drop `name`, and the final list of members every type has, consistent with item 8. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

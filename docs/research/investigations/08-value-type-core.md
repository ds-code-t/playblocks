# Investigation 8: A small core for value types

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md held entries of 2026-12-11 15:44 and batch 37; items 2, 4 and 5.

## The question

(Dan, voice, 2026-12-11 15:44: "hold it and put it in an investigation"). The proposal to test: The only stored member is `original` (what came in). `text` is the simplest conversion of it. `value` and `content` are ordinary value types that default to text. Every other type, member and conversion is up to definition, at PlayBlocks' default level or the project's. Real members are only a type's own parts (zip, area code, label). Where a member and a type share a name (`text`, `content`), the member **is** the conversion: one definition, two ways to reach it, so `x text` means the same read either way and no dot or naming convention is needed. Chained type words (batch 36) stay: each is worked out lazily from the original, so chaining stores nothing. Optional: a small tag with the original type's name, so a value knows what it was. To check: that `value` and `content` work as value types on their own (if not, they stay members); that no type needs a member and a conversion of the same name to differ (if one does, the rule says the member is the conversion, so the override covers both); what this removes from the members held earlier (batch 37); how it fits items 4 and 5. Also part of the elegance review (item 1 and the rule at the top): judge it on whether the whole stays small and cohesive (Dan, 15:44: "and elegance").

## Output

Yes or no on the core, with what it removes or changes in the held members, and any type that breaks it. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

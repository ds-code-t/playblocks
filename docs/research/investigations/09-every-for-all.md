# Investigation 9: Quantifiers: `every` in place of `all`

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md held entries of 2026-12-11 15:46, 15:56 and 16:14; docs/research/grammar-model.md; sandbox/grammar/checks/locked.mjs.

## The question

(Dan, voice, 2026-12-11 15:56, held and put into the elegance checks). The hold: `every` replaces `all` everywhere: claims, filters, actions and the plural quantifier drop-down (every, some/any, no, counts). One rule for the empty set: `every` assumes at least one and fails on none; `any` is the forgiving one and does nothing on none; `no` passes on none. The scope comes from where the word sits: `click every Button` applies that one phrase to each, `for every Button:` carries the whole nested block for each. `for every`, `for any`, `for no` are single loop tokens (under the hood: `for` plus a quantifier). Position patterns fill the quantifier slot: `every 2nd Row`, `every 3rd`, `every 2nd from last` (`ensure every 2nd Row is checked`, `for every 2nd Row:`), counting restarting within the set given. A count straight after `for` is left out (unclear which members to run on); counts inside the query stay (`for every Row with at least 3 Cells`). Since 16:14 `for every` warns on none instead of failing: check whether `every` in a claim on an empty set should fail, pass or warn, so the word stays consistent. To check: every place `all` appears today (grammar model, sandbox, locked sentences, lexicon) and that each reads well with `every`; the singular verb after `every` (`every Row is checked`); `some` against `any` in claims; that nothing else depended on the old split.

## Output

A list of every place `all` appears and its `every` form; the empty-set rule for `every` in claims; anything that breaks. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

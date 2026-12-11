# Investigation 7: Chaining: can every step chain?

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md: `then` as a stored keyword (15:26), every step can nest (09:51), wrapping vs chaining (16:14); docs/research/grammar-model.md section 7.

## The question

(Dan, voice, 2026-12-11 15:23). Chaining is not free-for-all today: a phrase joins another only where the grammar gives a connection. Starting idea to investigate: every step can chain after `then` (after a break, or after a condition that is running), and a step chained after a condition runs only if the condition holds and is skipped when it is false, the same as nested steps. `then` is now a stored keyword (held 15:26), so the remaining questions are: which connections exist today, and whether any step still cannot chain. `run flow` and `run test` follow whatever the general rule is, with no ban of their own.

## Changed since it was written

Since 16:14: a whole unit can be wrapped (not chained) inside ensure / verify / try / if.

## Output

Which steps can chain to which, written as one rule, with any exceptions justified. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

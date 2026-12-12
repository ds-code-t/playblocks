# Investigation 7: Chaining: can every step chain?

Status: findings written 2026-12-11 17:05 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md: `then` as a stored keyword (15:26), every step can nest (09:51), wrapping vs chaining (16:14); docs/research/grammar-model.md section 7.

## The question

(Dan, voice, 2026-12-11 15:23). Chaining is not free-for-all today: a phrase joins another only where the grammar gives a connection. Starting idea to investigate: every step can chain after `then` (after a break, or after a condition that is running), and a step chained after a condition runs only if the condition holds and is skipped when it is false, the same as nested steps. `then` is now a stored keyword (held 15:26), so the remaining questions are: which connections exist today, and whether any step still cannot chain. `run flow` and `run test` follow whatever the general rule is, with no ban of their own.

## Changed since it was written

Since 16:14: a whole unit can be wrapped (not chained) inside ensure / verify / try / if.

## Output

Which steps can chain to which, written as one rule, with any exceptions justified. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 17:05 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and the sandbox was opened read-only, not changed.

### Short answer

- **Yes, every step can chain, and one rule says what a chain means.** A line is shorthand for the nested form.
- **Today the sandbox already lets almost anything follow anything.** A read-only test of the page tried every step block after every other: 18 of the 21 step blocks can start a chain and join one, and all 324 pairs are accepted. The other three (log, container, the clean-up blocks) cannot chain at all, for no stated reason.
- **Four exceptions remain, each with a reason** (section 3). Two of them are in the documents but not enforced by the sandbox.
- **Dan's 15:23 idea holds and needs nothing extra:** a step chained after a condition runs only when the condition holds, because it *is* nested under the condition, written on one line.

### 1. The rule

**Two kinds of phrase.**
- A **step** does something or checks something, and gives a result: an action, `ensure`, `verify`, `wait`, `save`, `get`, `run flow`, `run test`, a one-line log.
- An **opener** decides how what follows runs:
  - whether: `if`, `if verified`, `if able to`;
  - how often: `for every` / `for any` / `for no` / `for the only`, `repeat`;
  - where: a context (`in the Table`, `near …`, `before …`);
  - how failures count: `verify:` and `try:` over several steps;
  - grouping: a container, a log that holds steps, and the clean-up words (`always on`, `on fail` …).

**One rule.** An opener takes the rest of its sentence as its body, exactly as if those phrases were nested under it. A step just runs next. So any phrase may follow any phrase, and a chain always has one nested reading:

| On one line | Means |
| --- | --- |
| `click the Button, click the Link` | two steps, one after the other |
| `if the Dialog is visible then click the Button, click the Link` | `if the Dialog is visible then:` with both clicks nested under it |
| `in the Table, for every Row, if it is checked then click it` | three openers, each nested in the one before, and the click innermost |
| `click the Button, if the Dialog is visible then click the Link` | the first click always; the second click nested under the if |

The second and fourth rows are what Dan described: a step after a condition runs only when the condition holds and is skipped when it is false, the same as nested steps. The same sentence covers loops (the rest runs once per member), contexts (the rest looks only there) and `try:` (errors in the rest are swallowed).

**What ends a body.**

| Mark | After a step | After an opener |
| --- | --- | --- |
| `,` | the next phrase, same sentence (the normal joiner) | the body begins |
| `;` | the same, with no pause and focus kept | (not used) |
| `then` | the same as a comma (batch 31) | closes a condition, and the body begins (the 15:26 hold) |
| `:` | the steps nested below, with this step's subject handed down | the steps nested below are the body, or more of it |
| `.` or the end of a line with no colon | ends the sentence: every opener on the line is closed and `it` starts again | the same |
| `else`, `else if` | closes the then-part of the nearest open `if` on the line and starts its other part | |

Every row but the `then` hold is already locked (batch 31: no starter-only words; contexts chain; the body of an inline if runs to `else` or a period; a colon nests under whatever is still open). The rule adds nothing; it states them as one thing.

**It also settles the two questions left by the 15:26 hold:**
- *Which steps may chain after `then`?* Any. After `then` comes the body, and a body is any phrases.
- *`run flow` and `run test`?* They are steps (the 15:20 hold), so they chain like any step and need no rule of their own.

**And it agrees with "wrapping is not chaining" (16:14).** Dropping a whole line with its body into `ensure`, `verify`, `try` or `if` makes one closed unit in the blocks. On a line, `try:` followed by phrases is the same thing written out: the rest of the sentence is the unit.

### 2. Which connections exist today

From the sandbox page as it is on main (a read-only script, nothing saved):

- **18 step blocks chain both ways:** the check block, `if`, `else`, `if able to`, the `verify:` / `try:` wrap, `for`, `repeat`, the context block, and the ten action blocks (`run flow` / `run scenario` and `where` among them). All 18 × 18 = 324 pairs connect.
- **3 blocks do not chain at all:** log, container, and the clean-up block (`always on`, `on pass`, `on fail` …). They have no place for a next phrase and cannot be made into one.
- **In the 680 examples on the page,** 85 phrases are chained onto another, in 34 different kinds of pair: step after step, step after opener, opener after opener, opener after step.
- **Two checks decide a drop:** a line with steps or else-sections nested under it takes nothing more; and `else` is offered in the menus only where an `if` comes earlier in the sentence.
- **The reading matches the rule above.** The page says so itself: "Inline if: then closes the condition; the rest of the line is the body, up to a period", and "A context on the line covers the rest of the line".

### 3. The exceptions, each with its reason

1. **A line with nested steps ends at its colon.** Once steps hang under a line, no further phrase can be added to it (built 08:55). Reason: a body is written in one place. With a phrase after the colon and steps below it, nobody could tell which runs first.
2. **`else` and `else if` need an open `if` earlier in the same sentence.** Reason: the word means "the other part of that if". This is less an exception than what the word needs, the way a relation needs its object.
3. **The arrow `->` joins actions on the page only** (locked: one unbroken gesture, nothing in between). Reason: a check, a condition or a loop inside a gesture would break it.
4. **`where` is not in the run order.** It holds definitions for the step it follows or is nested under, and never runs by itself (batch 17). It can sit at the end of a line or below it; nothing runs "after" it. Reason: definitions are worked out only when used, so it has no moment of its own.

**Not exceptions, only unbuilt:** log, container and the clean-up words. By the rule a one-line log is a step, and a container, a log that holds steps and `always on` are openers (their body runs as a named group, or only on the failure walk). Nothing in their meaning stops `click the Button, log "clicked"`. If Dan wants them kept off a line, that is a fifth exception and needs its reason written down.

### 4. Found on the way

- **Exception 2 is enforced only in the menus.** A drop accepts `click the Button, else click the Link` and the page then flags it. Principle 24 says a sentence that breaks the grammar cannot be built, and the grammar model's own rule is that menus and drops ask the same question.
- **Exception 3 is not enforced at all.** The page builds `ensure the Button is visible -> click the Link` and `click the Button -> if the Dialog is visible then click the Link`, and flags neither.
- **The step level becomes a table.** The grammar model lists this as its open limit: "the rules for whole steps on a line … are few but still written as code". With the rule, each step word needs one fact (step, opener, or definition) and each end mark one row of the table above. A new verb or control word is then one row, which closes the gap item 1 found for flow words.
- **`then` reads two ways by position:** it closes a condition, and after a plain step it is a comma. Both are locked or held; it is only worth knowing that typed text can contain either.

### 5. For Dan to decide

1. **The rule in section 1** as the one statement of chaining: an opener takes the rest of its sentence as its body. Recommended. It changes no meaning that is locked or held.
2. **Log, container and the clean-up words:** follow the rule like everything else (recommended), or stay off a line as a named exception.
3. **Enforce exceptions 2 and 3 where the blocks connect,** not only in a menu or not at all, so the sandbox follows principle 24. Small; a build item for the sandbox.
4. **Several ifs on one line:** `else` belongs to the nearest open one. This is how the page reads it; it has not been said in a hold.

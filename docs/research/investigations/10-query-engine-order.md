# Investigation 10: Query engine: evaluation order over the composite snapshot

Status: findings written 2026-12-11 17:20 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md, "The composite from a clean sheet"; the snapshot and query code.

## The question

(Dan, voice, 2026-12-11 16:01). The text of a query fixes what it means, not the order the engine works in. Queries already read only the composite's facts (design.md, "The composite from a clean sheet"), so the engine can plan over the snapshot like a database: start from the most selective part and work inside out, e.g. `Row with a Cell matching X`: find text matches in one pass (a text index over the snapshot's labels and text), keep the Cells, walk up to the Rows. The answer must be the same whatever order is chosen. To work out: which indexes the snapshot keeps (text, label, role, type), how the planner picks a start, cost with live pages and lazy facts ("can't tell yet"), and checks that compare a planned run with the plain left-to-right reading.

## Output

A plan for indexes and evaluation order, with a check that planned and left-to-right runs give the same answer. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 17:20 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and no code was changed. A prototype planner was written outside the repository and run against PlayBlocks' own parser and evaluator (`src/lexicon`), which stand for the plain left-to-right reading.

### Short answer

- **A planned run can give the same answer, and a check exists for it.** The prototype ran 9,677 random queries on 40 random pages, 2,599 of them inside out; the plain reading ran the same queries; every one gave the same nodes in the same order (0 differences).
- **One rule that is already held makes it safe** (09:22): filters on one thing are joined by `and`, so their order does not change the result; only picks depend on placement. The engine may reorder work between picks and has to put the candidates back in page order before each one.
- **The saving is large.** On a page of 24,002 nodes, `Row with a Cell containing "Needle"` took the plain reading 22,001 questions to the page and the planned run 2 passes over an index (section 6).
- **One fault in today's engine needs no planner to fix.** The thing a relation points at is found again for every candidate: `Cell in the Row containing "Needle"` asked 40 million questions (section 1).
- **Three guard rails** keep the answer the same in the cases that are not plain facts: references that do something when read, definitions a project has overridden, and facts that are "can't tell yet" (section 4).

### 1. What the plain reading does today

`Evaluator.nodes` (`src/lexicon/evaluate.ts`) reads a description in the order of the grammar model:

1. find every element of the head's type (and name) in scope;
2. keep those in the front states;
3. take the `#` pick, if any;
4. for each filter in turn, ask every remaining candidate;
5. take the position (`2nd`, `last`, every Nth).

Step 4 is where the cost is:
- **`with` / `containing` a thing** searches inside each candidate separately: one search for each Row.
- **Any other relation** (`in`, `of`, `near`, `before` …) finds the thing it points at again for every candidate. It is the same search with the same answer each time. Finding it once for the query changes no order and no meaning.

On a live page each of these questions is a call into the browser (`src/steps/lexrun.ts`).

### 2. What may change order, and what may not

| Piece | Order | Why |
| --- | --- | --- |
| the type, the name, front states | free among themselves | each is a yes or no about one element |
| filters on one thing (states after, text words, relations) | free among themselves | joined by `and` (the 09:22 hold) |
| the direction of a relation | free: from the outer thing inwards, or from the inner thing outwards | "this Row has such a Cell" and "such a Cell is in this Row" are one fact |
| a `#` pick; a position (`2nd`, `last`, a range, every Nth) | fixed: what is before it runs before it | it counts in page order (grammar model, section 3) |
| a count or quantity on an inner thing (`with 3 Cells`, `with no Cells checked`, `with every Cell checked`) | free, but it needs the tally for each candidate | it is a yes or no about one candidate, once its inner things are counted |
| the claim | last | the model says so |
| the results | always page order | the plain reading returns page order, and picks depend on it |

The planner works inside one description only. It never changes which steps run or in what order, so batch 29's principle ("the order and efficiency of the work is the writer's choice, never re-planned by the engine") is not touched: that is about steps, which act; a description only reads.

### 3. Indexes

The snapshot is fixed once taken, so anything worked out from it can be kept for as long as the snapshot lives.

| Index | Today | Used for |
| --- | --- | --- |
| by role | kept (`Snapshot.index.role`) | the shipped element types |
| by element type | not kept: a type is a definition | every head. Worked out once per snapshot for each type that a query names, then kept |
| by name (the whole label) | kept (`index.name`), one name for each node | the name in front of a type. Item 2 would have it hold every name a type answers to |
| by whole text | kept (`index.text`) | `equals` |
| part of a text (`containing`, `starting with`, `ending with`, `matching`) | not kept | **one pass**, kept per search text. Measured: 6 ms for 100,000 nodes; a word index costs 52 ms to build. So a pass is enough, and a word index can wait until a real page shows a need |
| by id, by section | kept | finding an element again; Sections |
| parent, depth, page order | kept on each node | walking up from a Cell to its Row |
| the end of each node's subtree | not kept | "is this inside that" as one comparison of two numbers |
| states, boxes | kept on each node | asked per candidate; no index at first |

Nothing in this list is new kinds of data. It is the snapshot's own facts arranged for lookup, so a new source changes none of it (the clean-sheet rule: queries read only the facts, never a source).

### 4. How the planner picks a start, and the guard rails

**Picking a start.** A description can be entered several ways, and each has a size that an index gives without searching:
- by its type (how many Rows);
- by its name (how many things are called "Save");
- through a `with` or `containing` filter, inside out: find the inner things once for the page, walk up to the candidates, and tally per candidate. This is Dan's example: text matches in one pass, keep the Cells, walk up to the Rows;
- through `in`: find the outer thing once and take what is inside it.

The planner takes the smallest, applies the other filters cheapest first (each source already declares its cost as cheap, medium or heavy, `src/snapshot/sources.ts`), sorts by page order, and then applies picks and positions as written.

**When an inner thing can be found once for the whole page.** When its answer for one candidate does not depend on where the search started: it has no pick, position or range of its own, and no relation to something found elsewhere. `a Cell containing "A"` qualifies; `the 2nd Cell` does not (the 2nd in this Row is not the 2nd on the page), so that one stays a search per candidate. The prototype follows this rule, and the cases that stay per candidate still give the same answer.

**Guard rail 1: references that do something.** A `{{reference}}` backed by a definition can make a new value or call a service each time it is read, and principle 23 says nothing resolves until the piece using it runs. If a filter empties the set, the plain reading never reaches the next filter's reference; a planner that started from that next filter would. Rule: literal values and plain saved values are free; a filter whose value comes from a definition is treated like a pick, with the plain order kept around it.

**Guard rail 2: overridden definitions.** Every type, state and relation is a definition a project can replace, and a replacement may call anything (principle 22). The planner uses an index only for the shipped definition. A replaced one is asked candidate by candidate, in the plain order, unless it declares itself a plain reading of the facts.

**Guard rail 3: "can't tell yet".** A fact that was not captured gives a third answer. "No" together with "can't tell" is "no" in whatever order they are asked, so which candidates end as yes, no or can't tell is the same for every plan. Two rules follow: a costly fact (pixels, a hit test) is fetched only for candidates the cheap filters left standing; and only a "can't tell" that decides the final answer is reported.

**The explanation stays in reading order.** When nothing is found, the step says which filter emptied the set. That sentence is about the order as written, so on an empty result the engine runs the plain reading once more to produce it. Failures are rare, and that is where the detail is wanted.

**A live page.** The plan runs over the snapshot. Before acting, the few elements it found are checked again on the page, as today. A planned run and a plain run over the same snapshot give the same elements to check.

### 5. The check

1. **A comparison test, in `npm run check`.** Random descriptions are written as text and read by the real parser; random pages are generated, and the repository's snapshot fixtures are added; each description runs both ways; the two answers must be the same nodes in the same order. The seed is printed, so a failure can be repeated. This is what the prototype did (it skipped 323 generated texts that the parser did not read).
2. **Fall back when unsure.** Whatever the planner does not cover runs the plain reading. Coverage can then grow one piece at a time with the test watching.
3. **A shadow setting for field trials.** Both runs on real steps, with any difference flagged in the record.
4. **The plan is shown** where a query is explained (`select --explain`, `find.explain`), so a person or an agent can see where it started.

**What the prototype covered:** type, name, front states, the `#` pick, `2nd` and `last`, the text filters, `with` and `containing` a thing with `a`, `no`, `every` and counts (nested too), `in`, and `not`. **Not covered** (these would fall back): references, lists of values, ranges and every Nth, the placement words, an ordinal inside a quantifier, type words.

### 6. Measured

One table of 2,000 Rows of 10 Cells (24,002 nodes), in memory. "Questions" are calls to the adapter; on a live page each is a call into the browser.

| Description | Plain reading | Planned | Found |
| --- | --- | --- | --- |
| `Row with a Cell containing "Needle"` | 22,001 questions, 1,167 ms | 2 passes, 16 ms | 2 |
| `Row with a Cell with a Link equaling "Needle"` | 24,001 questions, 4,566 ms | 3 passes, 4 ms | 1 |
| `Cell in the Row containing "Needle"` | 40,059,991 questions, 57 s | 2 passes, 18 ms | 20 |
| `Row with every Cell checked` | 4,361 questions, 775 ms | 2 passes, 4 ms | 40 |
| `Row with no Cells checked and containing "r5c"` | 23,601 questions, 793 ms | 2 passes, 5 ms | 1 |
| `the 2nd Row with a checked Cell` | 22,001 questions, 790 ms | 2 passes, 1 ms | 1 |

The third row is the fault from section 1: 20,000 Cells, and for each one the 2,000 Rows are found and read again.

### 7. For Dan to decide

1. **Plan inside a description,** on the rules of sections 2 and 4. It changes no meaning and no step order. Recommended.
2. **Find the thing a relation points at once per query.** A fix to today's engine that needs no planner. Recommended as a build item of its own, before the planner.
3. **Overridden definitions** (guard rail 2): asked candidate by candidate unless the project marks its definition as a plain reading of facts. Recommended.
4. **The comparison test as part of `npm run check`,** and the shadow setting for field trials. Recommended.

# Investigation 10: Query engine: evaluation order over the composite snapshot

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md, "The composite from a clean sheet"; the snapshot and query code.

## The question

(Dan, voice, 2026-12-11 16:01). The text of a query fixes what it means, not the order the engine works in. Queries already read only the composite's facts (design.md, "The composite from a clean sheet"), so the engine can plan over the snapshot like a database: start from the most selective part and work inside out, e.g. `Row with a Cell matching X`: find text matches in one pass (a text index over the snapshot's labels and text), keep the Cells, walk up to the Rows. The answer must be the same whatever order is chosen. To work out: which indexes the snapshot keeps (text, label, role, type), how the planner picks a start, cost with live pages and lazy facts ("can't tell yet"), and checks that compare a planned run with the plain left-to-right reading.

## Output

A plan for indexes and evaluation order, with a check that planned and left-to-right runs give the same answer. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

# Investigation 6: Memory and clean-up across blocks, steps and runs

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md, the 14:43 hold on memory, run store and archive; the record and dashboard code (log.jsonl, record.json, SQLite).

## The question

(Dan, voice, 2026-12-11 14:04; everything agreed in it held by Dan at 14:43, to be worked out in full by the investigation). Is clean-up automatic, given how dynamic everything is (blocks reference the code beneath them; going back, undo, re-runs)?
- **What JavaScript does by itself:** the engine frees an object once nothing refers to it. This is not instant, but our code needs no step for it.
- **What we must get right: our own structures must not hold references by accident.**
  - A per-value cache kept as a `WeakMap` keyed by the value object dies with the value. A shared `Map` keyed by an ID string does not, so it would need its own clean-up.
  - The run report holds its results on purpose, because the report is the script object. Values stay alive for the run by design, and how much the report keeps (deep logs, snapshots) is a setting.
  - Editor undo history holds references by design, bounded by its length.
  - Step maps go when their block ends.
- **Keeping things across runs** ("what a member returned last month") is saved storage, not memory. It is explicit, with a retention default that can be overridden.
- **What a step holds after it ran** (Dan, 14:05: "does the step have reference to all the value types in it?"). The current rules do not say. What is settled:
  - The step map holds what `as` names, for the step and its nested steps.
  - A saved or named element stores its description, its trusted key and a snapshot of its values.
  - The run record captures what each step did (phrases, screenshots, calls, logs, flags).
  - **Proposal to weigh:** the executed step keeps the values it used and produced as recorded data (a snapshot) for the report, branching and replay, not the live value instances. Live instances and their caches stay alive only through names. This keeps the report complete without keeping every cache in memory.
  - **Dan's direction (14:07):** every step always records the values it used in the run record, whatever else happens. That record lives outside the Node.js memory, on disk: today `log.jsonl` and `record.json` per test attempt, and the dashboard's SQLite file. So it stays readable after the run without keeping anything alive in memory. To settle: which values each step writes, in what form (with masking applied), and how a later run or the editor reads them back.
- **The run store** (new, 2026-12-11; settled by Dan at 14:40, replacing the earlier wording of 14:08 to 14:34):
  - **It holds only what the test saves.** When a step saves something to the run map, a step map or a global and the thing is large (an XML response, a big object, a screenshot, any binary or media), the map holds a small reference in memory and the content goes to the run store. Small saved values stay in memory as before.
  - **Nothing unsaved goes into it.** Replay and reports come from the run record and the logs, which existed before and keep their own settings.
  - **It is on disk, wherever the script runs** (local machine or VDI). It can be read during the run, and it is cleaned up after the run.
  - Each parallel scenario has its own run store.
  - **A safety valve for memory** (Dan, voice, 14:41): Node reports its own heap use. When it nears the limit, the largest saved values can be moved out to the run store, leaving references in the maps, like a computer swapping to disk. Steps see no difference except a slower read. The threshold is a setting.
  - **One file, many destinations** (Dan, 14:41): a screenshot or other heavy file is written once, named by the hash of its bytes, and every destination points to that one copy: the run store, PlayBlocks' own reports and logs, ReportPortal and other reporters. Each destination's form (resized, another format, embedded) is made from it when needed and can itself be kept by hash. The records already store step screenshots this way (`shots/<id>.png`, one copy per launch, no repeat attachments); the run store and the reporters should share that one store, not keep copies of their own.
- **Rule: screenshots and other heavy things in memory are explicit** (Dan, 14:10, as a rule, not to build now).
  - Screenshots are captured by policy (after interactions, on failure, on demand) and written to disk.
  - Holding one in memory is something a step asks for explicitly: it passes it into a snapshot, or keeps it to restore later.
  - Nothing heavy is kept in memory by default.
- **Three words, used exactly** (Dan, voice, 2026-12-11 14:12 to 14:34):
  - **memory** is Node.js RAM, inside the running process;
  - **run store** is the disk storage for the length of a run, readable during it;
  - **archive** is what retention keeps after the run.
- **What goes where** (Dan, 14:20 to 14:34; direction, not built):
  - **Named things live in memory:** the run map, step maps, globals and everything explicitly saved, because they are part of the test.
  - **Unnamed values are not kept in the run store** (14:40): a step's own results reach the record and logs, as before.
  - **Heavy things that are saved** (binary files, images, any media, large payloads) live in the run store. Saving one puts only a handle (a file name) in memory, and the file is loaded when a step reads it.
  - **Logging and the run store are separate** (Dan, 14:38; settles the question of 14:34, no conflict):
    - **Logging and reporting** keep their own rules. The locked screenshot after each page interaction is logging: its intensity and repetition can be set to anything, down to on failure only or none, so runs stay light across many VDIs.
    - **The run store holds only what the test itself needs** (values steps produce and use). Nothing is captured into it "by default"; what goes there follows from the steps. Heavy media enters it when a step asks for it.
    - "Default" is not the word for what a test needs, since a step must always be able to rely on it.
  - **The run store lives with the script, not with the browser** (14:42). If the whole script runs on the VDI, its run store is on the VDI. If the script runs locally and only the driver layer is remote (like Selenium's remote WebDriver), the run store stays local and the VDI only performs actions and returns results, screenshots included. Nothing ever reaches back into a run store. Sharing a saved value between machines would be an explicit hand-off.
- **The output:** a short list of every place PlayBlocks holds values (step maps, flow map, caches, the report, the editor, saved storage), who owns each, when it is released, and which should be weak references.

## Output

The list of every place PlayBlocks holds values, its owner, when it is released, and which should be weak references. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)

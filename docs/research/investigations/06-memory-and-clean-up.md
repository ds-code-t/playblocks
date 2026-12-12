# Investigation 6: Memory and clean-up across blocks, steps and runs

Status: findings written 2026-12-11 17:00 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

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

Written 2026-12-11 17:00 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and no code was changed. The code was read, and three small read-only experiments were run.

### Short answer

- **Clean-up is mostly automatic already.** Step, test and flow maps hang off the test through weak references, and nothing holds a finished step's map. The reporter writes each step's values to disk as they happen and keeps nothing for the length of the run.
- **Dan's 14:07 direction is already built** (data-model decision 12): every reference a step resolves and every value it saves is written to the record on disk, masked, with its step. What is missing is small (section 3).
- **Four places hold values with no owner and no release** (section 2). One of them also breaks principle 15: a named step's saved values can be read by a later test.
- **"Run store" is already the name of something else in the code,** and that thing works differently from the 14:40 hold in three ways (section 4). This is the main point for Dan.
- **Two limits on the held ideas:** a `WeakMap` cannot be keyed by a plain text or number, and the heap figure Node reports does not include screenshots.

### 1. Every place values are held

**In memory (Node RAM)**

| Place | What it holds | Owner | Released | Verdict |
| --- | --- | --- | --- | --- |
| Step map | names given with `as`, saves to the step, and every earlier save to each name | the step | when its block ends: only the child points to the parent, never the other way | fine |
| Test map | saves to the test | the test | when the test ends (a `WeakMap` keyed by Playwright's test object) | fine |
| Flow map | the values passed in and saved inside | the flow call | when the call ends | fine |
| Save history | every value ever saved under one name, oldest first (data-model decision 9) | the map the name is in | with that map | grows; see section 2 |
| Named or saved element | its description, its key and a frozen copy of its values; no live handle | the name's map | with that map | fine, and as the question describes it |
| Definitions (`defineValue`, `where` blocks) | the last value made and when | the definition | step-level: with the step (weak). Project-level: when the worker ends | fine |
| An element held on a big page | one handle | the step | when the step ends | fine |
| Per-page watchers, hooks, overlays | 67 weak structures in `src/steps`, keyed by the page or context | the page | with the page | fine |
| Data files as read | parsed YAML and JSON, by file | the worker | never; re-read when a file changes | fine: bounded by the project's files |
| Reporter (main process) | each attempt's step list until that test ends; the spec text of each file | the reporter | the attempt at test end; the rest at run end | fine |
| **Finished named steps** | the saved values and status of every named step, and of every step with an id | nobody (a map at the top of `src/data/layers.ts`) | **never** (only a test-only reset) | section 2 |
| **Mask store** | the hidden text behind each `mask` key | nobody (`src/template/tagged.ts`) | **never** (only a test-only reset) | section 2 |
| **Compiled expressions** | one compiled form for each distinct `{{ }}` text | nobody (`src/template/query.ts`) | **never** | section 2 |

**On disk during the run**

| Place | What it holds | Released |
| --- | --- | --- |
| The events file of each attempt | every resolved reference, fill, save, definition use and service call, masked, with its step; a value longer than 2,000 characters is cut, with its full size noted | folded into `record.json` and `log.jsonl` when the test ends |
| Step pictures | one file for each distinct picture in a launch, named by the hash of its bytes (`shots/<hash>.png`) | with the launch |
| The run map's file (`.run-store/store.json`) | everything saved "to the run", shared by all workers | deleted when the next run starts |

**After the run (the archive)**

| Place | What it holds | Released |
| --- | --- | --- |
| `playblocks-results/<launch>/` | records, logs, pictures | after 3 days or past 2 GB, oldest first; pinned launches stay (locked 2026-12-05, settings `keepRunsDays` and `keepRunsSize`) |
| The dashboard's file and a published dashboard | an index built from the records | its own retention |
| The project library (optional) | history of runs and files | explicit |

**In the browser (the Workbench editor):** the undo history, bounded by its length. It is in the page, not in Node.

### 2. The four places with no owner

1. **Finished named steps outlive their test.** Experiment: a step named `placeOrder` saves an id; a fresh test map created afterwards reads `{{placeOrder.id}}` and gets the first test's value. So on the same worker a later test can see an earlier test's values, and which tests share a worker is not fixed. Principle 15 says nothing carries over unless a test opts in by name. Memory grows the same way, for as long as the worker lives. A fix would tie these values to the test that ran the step, keeping only the ones shared on purpose (`reuse: 'run'`).
2. **Save history is unbounded.** Experiment: 200 saves of a 1 MB text under one name keep 200 entries and 200 MB. This is the locked rule (a loop that saves several times loses nothing), and `keeping the last 3` exists, so nothing is wrong; but it is where memory goes first. The held rule for large values solves it if it applies to every entry of the history, not only the latest.
3. **The mask store never lets go.** Each distinct masked text is put in a map under its own key, and only a test helper clears it. The other mask list (values under secret keys) is already dropped when its test ends. Secrets should not stay in memory longer than the test that made them.
4. **The compiled-expression cache has no limit.** Normally small, but a template that splices a changing value into an expression (`{{orders[{{index}}].id}}`) makes a new entry on every pass of a loop. A cap (keep the most recent few hundred) is enough.

Items 3 and 4 are small judgment calls. Item 1 needs Dan, because it changes what a test can see.

### 3. What a step records, and what is still to settle

Built today, for every step, written to disk at once:
- **Each reference it resolved:** the reference, where the value came from, the value (masked; cut at 2,000 characters with the full size noted), and the names an expression read.
- **Each sentence before and after filling.**
- **Each save:** the name, where it went, the value (masked, cut the same way).
- **Each use of a definition,** and whether it gave its last value or a new one.
- **Each service call,** request and response.
- **Each check:** the sentence and whether it passed.

Still to settle:
- **A cut value cannot be read back whole.** A later run or the editor gets the first 2,000 characters and the size. Where the full content is kept as a file (section 4), the record should carry that file's name next to the cut text.
- **A check does not record what it read.** It records pass or fail, not the text or number found on the page. For a report, a branch or a replay that is the most useful value of all. Recommended: record it, masked and cut like the rest.
- **Reading back:** the record tools and the dashboard's index already read these entries; nothing new is needed.

### 4. The run store: a name clash and three differences

**The name is taken.** Since 2026-12-02 ("new call 5") the code and its comments call the run map's file "the run store": one global store for the whole run, shared by all tests and all workers, a file with a lock (`src/data/runstore.ts`). The 14:40 hold uses "run store" for something else: a place on disk for the heavy content of saved values.

**They differ in three ways:**

| | The built run store (the run map's file) | The 14:40 hold |
| --- | --- | --- |
| What goes in | every value saved "to the run", small or large, written inside one JSON file that is rewritten on each save | only heavy content; the map keeps a small reference |
| Who shares it | all tests and all workers | "each parallel scenario has its own" |
| Across machines | in whole-run mode the map is held by the initiator and each machine calls back to it (2026-12-06, design part 7) | "nothing ever reaches back into a run store" |

**A way to make them one design:**
- **Two words for two things.** The **run map** is what exists: names, small values and references, shared by the workers. The **run store** is the new part: content files named by the hash of their bytes. It is the same store the step pictures already use, which is what the 14:41 "one file, many destinations" asks for.
- **One content folder per run, on the machine where the script runs.** Files are named by hash, so two workers writing at once never clash, and the same content saved twice is one file. A worker has to be able to read a file that another worker saved to the run, so the folder cannot be private to one scenario. What is private is the reference: a value saved to a step or a test is reachable only through that step's or test's map.
- **Clean-up needs no counting.** At the end of the run, the files the records point at are kept by the archive's retention, and everything else is deleted. The folder is also emptied when the next run starts, as today, so a crashed run leaves nothing behind.
- **The one case this does not cover:** a heavy value saved to the run while several machines share one run map. The reference would reach the other machines and the file would not. Either such a save sends its content to the initiator with the reference (the "explicit hand-off", done for the writer), or it is refused with a clear message.

### 5. Two limits on what was held

- **Weak references need an object.** A `WeakMap` cannot use a text or a number as its key, so "a cache keyed by the value" works only for values wrapped in an object. Item 4's finding removes the need: a plain value cannot change, so it needs no cache with a lifetime. The weak structures that matter are the ones keyed by a step, a test or a page, and those are already weak (9 in `src/data`, 67 in `src/steps`).
- **The heap figure misses binary data.** Experiment: holding a 50 MB buffer raises Node's "external" memory by 50 MB and its heap by nothing. Screenshots and files are buffers. A safety valve that watches only the heap would not see the heaviest things, so it has to watch both figures. With large values going to disk when they are saved, the valve is a second line of defence for very many medium-sized values.

### 6. Which should be weak references

- **Already weak, and right:** anything keyed by a step, a test, a flow or a page.
- **Must not be weak:** the maps that own names (the step, test, flow and run maps) and anything on disk. They are the owners.
- **Should get an owner instead of living forever:** finished named steps (the test), the mask store (the test or the map the masked value is saved in), the compiled-expression cache (a size limit).

### 7. For Dan to decide

1. **The words:** "run map" for what exists and "run store" for the content files, or another word for the new part. The code and the 2026-12-02 documents would be brought into line either way.
2. **Heavy values saved to the run** (section 4): one content folder per run that workers share, and what happens across machines (send the content with the reference, or refuse).
3. **Finished named steps** (section 2, item 1): scope them to their test, so principle 15 holds. This changes behaviour: a test that reads another test's named step today would stop working unless the step is shared on purpose.
4. **What "large" means:** always for pictures, files and other binary content; for text and objects, a size set by a setting. A default is needed (1 MB is suggested).
5. **Large values in the save history** go to the run store entry by entry (section 2, item 2). Recommended.
6. **Record what a check read,** and carry the content file's name with a cut value (section 3). Recommended.
7. **The safety valve watches both memory figures** (section 5). Recommended.
8. **Small, no decision needed unless Dan objects:** release the mask store with its test; cap the compiled-expression cache.

### Dan's answers (2026-12-11, walk-through)

- **Decisions 1 and 2 (the run store):** simpler than proposed here. The run store stays exactly what it is and keeps its name. Large values are plain files named by a fingerprint of their content, with a reference in RAM (and in the run store when saved to the run). Binary files always; text and parsed data over 1 MB, an ordinary setting. One file serves the log, a step's value and uploads; identical screenshots are one file. A remote machine sends the fingerprint first and the file only when it is missing (voice, 17:45 to 17:58).
- **Decision 3 (finished named steps):** fix it; a named step's values belong to its test (voice, about 18:03).
- **Decision 4 (what "large" means):** as above, 1 MB.
- The other points are still to go through. Recorded as held in `docs/design.md`.

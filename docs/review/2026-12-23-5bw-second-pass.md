# Step 5bw: the second pass

Chat `pass-5cn-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bw (secrets that are names, cut in a value or by Playwright, in boxes of a page, and in what a paused run writes) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `ea9f6711`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 4 were run again at `288b3706` (steps 6d-3, 5cf, 6b-7 and 5cb in it) and stand. "Older" means that the tree before the step (`1cc5adf5`) does the same: it was built and run beside it for 1, 4 and the apostrophe of 2, and is told from the code for the rest. No finding is new with the step. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the 14 files and `check:boundaries` pass. Each put-back fails its guard, for its own reason, but half of one: `fieldsTogether` that takes a value which **ends** inside a field is noticed by none |
| (2) names: seven shapes of key, known first and last, at any depth, in some 40 places | holds: no name of an entry is left in what is saved, given, returned, sent, answered, logged, attached or kept for the run, in another worker neither, nor in a live session's replies |
| (2) across each place Playwright cuts: 112 tests, each cut at many offsets | no beginning of a key is left at a cut but one written with `+` (finding 1). **Not clean where a sign of the key is written another way: findings 1 and 2** |
| (2) boxes: 17 ways | holds for every key the test typed, in files and pictures. **A key the test knows and did not type is told a group at a time (finding 3)** |
| (3) records, the dashboard's index and a rerun with the secrets `steps`, `value`, `title` | 25 operations answer as they do with another secret. **A rerun fails where the record holds uncommitted changes (finding 5)** |
| (4) no message lost what it needs | holds, as the calls say |
| (5) a click recorded on a long text | holds: 12 of 14 texts are found again and clicked. The two that begin alike stop the test with `resolved to 2 elements`, so nothing wrong is clicked |

The line cannot be struck yet. **To fix first: 1 and 2, ordinary secrets left whole in the record and the reports.** Mends of 1 to 4 were tried together, and leave nothing of these.

## Findings, most important first

### 1. A secret of several words stays in an address as a form writes it (older)

A page's form sends `Hjelqvist mandolin 4471 zephyrwick`, and the browser goes to:

```
https://shop.test/find?q=Hjelqvist+mandolin+4471+zephyrwick
```

| Known | Where it stands whole |
| --- | --- |
| at the test's end alone | `record.json`, `deep.jsonl.gz`, `library.db` and the events file: 133 times in one test that opens such an address a few times |
| from the first line on | what Playwright itself says of an address: `page.goto: … at http://…?q=…`, in `record.json`, `log.jsonl`, `error-context.md`, `own.json`, `junit.xml` and the HTML report |

A cut inside it stays too: `waiting for request "https://shop.test/…?q=Zebru+qvil…"`.

The cause: the test's own mask knows `+` for a space, the reporter's does not (`maskIn` in `src/records/told.ts`), and neither does a cut in an address (`asAddressed` in `src/template/masking.ts`).

Tried: a word of a text with `%` or `+` in it is asked once more with each `+` as a space, for a secret of several words too. It has to go word by word (`/\S+/g`): with a pattern that looks for the sign itself, `runnercut.e2e.ts` took 367 s in place of 85.

### 2. A secret with `&`, `'`, `"` or a backslash stays where that sign is written another way (older)

Known first or last alike:

| Secret | Written | Where it stands |
| --- | --- | --- |
| `Fjordkelp&Vexquill99` | `Fjordkelp&amp;Vexquill99`, in markup a test attaches (`await page.content()`) | whole, in the record's copy, `junit.xml`, `library.db` and the HTML report |
| `Mjolqrit'Vexbrand77` | `getByText('Mjolqrit\'******')`, a locator in Playwright's message or a step's title | what stands in front of the `'`, in `record.json`, `log.jsonl` and the HTML report |
| `Grzwolfin"Quopstaj55` | `data-props="{&quot;key&quot;:&quot;Grzwolfin\&quot;Quopstaj55&quot;}"`, JSON in an attribute | whole, in the kept page |
| one with `"` or `\` | JSON a page shows, as `error-context.md` quotes it (`\\\"`) | in pieces |

The first two and the last are the reporter's: it is told a value as it is and as JSON writes it (`toldOf` in `src/records/events.ts`). The third is the test's own mask (`NAMED` in `src/template/masking.ts`), which knows `\"` and `&quot;` and not the two together.

Tried: the reporter is told a value also as markup, as a locator in quotes and as JSON in JSON writes it, and `NAMED` has `\&quot;`. Then none of the four is left in any file.

### 3. A key in boxes that the test did not type is told a group at a time (left)

The test keeps a licence key secret, and the page shows it in three boxes, as after a key was made for the customer:

```
ensure the "Part 2" Textbox is "wrong"
Textbox "Part 2" is "Q9ZK", not "wrong"
```

- **In a test** the reports and the record say `******`. `diagnosis.md` and `investigate.json` in the test's folder under `test-results` say `Q9ZK`.
- **On a live session** the reply says it, and so do `save the "P1" Textbox value as "p"`, `log "{{p}}"`, `eval` of what the fields hold, and the file `ax.query` writes.

The pages and pictures are covered. The call says that a group of three letters or more is masked by itself, which is so for a key the test typed alone (`fieldsHold` in `src/template/typed.ts` asks `typedSecrets`).

Tried: it asks every secret known then. After that both are clean.

### 4. The watch cuts between two words and does not say so (older)

A mask knows a cut by its `…`. What the page's observer tells of a field's value (200 letters), of an element's words (60) and of where something changed (80) is cut without one, so the first words of a secret of several stay:

```
{"kind":"input","sub":"change","target":"input \"T\" #t","value":"word word … Zebru qvilt 48"}
"where":["pre \"{ \"******\": 1, \"by\": { \"of Zebru\" #o"]
```

They stand in `watch.ndjson` in the test's folder (the record's copy is masked word by word), and on a live session in the reply of `watch` and its file.

The cause: `nameOf`, `where` and `row.value` in `src/watch/observer.ts`. `check:boundaries` passes with `nameOf(el).slice(0, 80)` there, since it asks for a text by its name.

Tried: each puts `…` after what it cuts, and the second cut at 80 goes. Then nothing is left.

### 5. A rerun of uncommitted changes runs without the secret's word, or not at all (older)

The changes a run was made with are kept masked (`changes.diff`), and `records.rerun` applies them as they are.

| Where the secret's word stands | What the rerun does |
| --- | --- |
| in a line beside the change (a secret `value`, `title` or `steps` is in most code) | `could not apply recorded changes: error: patch failed: t.spec.ts:4` |
| in an added line alone | runs the test with `******` in it, and fails with another error: `expected "******" to be "******"` |

Without uncommitted changes the rerun is right for all of them. My recommendation: where the kept changes hold a mask, the rerun says so and stops, since what ran cannot be had again. Not tried.

### 6. Small points

- **A map kept secret tells the names in it:** after `save {{m}} kept secret as "s"`, `log "{{s}}"` says `{"4929187655283071":5,"name":"******"}`. Its values are secrets, its names are not (`addSecret` in `src/template/resolve.ts`). My recommendation: a name that is no plain word (a number, a sign in it) is one of the secrets; `name` and `id` are not.
- **The words a record is told apart by are masked** (older), where its names stay: with a secret `passed`, a test that passed has the status `******` and `dashboard.query --status passed` finds none; with `step`, `dashboard.steps` is empty; with `save`, the log view shows no saves.
- **A secret of several lines in a field of one line** stays between its lines (older): the browser takes the line break out, so the field holds `…xumbrmwqornz…`, in the kept page, the message and the diagnosis.
- **JSON in an address** (older): a secret with `"`, a backslash or a line break in a cookie that holds JSON (`%5C%22`) is whole in the reply of `cdp Network.getCookies`.
- **A key glued to other letters over two lines** (older): `+   "preVqltz ******` where `expect` compares a key of two lines with `pre` in front of it.
- **An annotation's type** is told as it is (older): `annotations.push({ type: key })`. Its description is masked.
- **Boxes with something of their own in them:** `LIC-TR4V` in the first box, or a numbered field between two boxes, and the groups stand in the kept page, the pictures and the diagnosis. The call takes fields that hold the key's letters and nothing else.
- **What no guard notices:** a value that ends inside a field in `fieldsTogether` (`pieces.test.ts` asks one that begins inside one: `xtr4v`; it wants `2mw7x` too), and `original`, `params`, `query`, `headers` and `rows` in `HELD` (`src/records/masked.ts`), taken out together: `namesecret.e2e.ts` sends a map as a body alone.

## What was run

- (1) Every guard of the line once, each alone. The 26 put-backs, and 23 beside them. Those of `WHITE` and `WORD` for Playwright's `↵` and `⇆` pass the unit tests and were not tried against `runnercut.e2e.ts`.
- (2) Names: the keys were a plain word, four words, signs (`Ibqx'41+hz&vj/rqonk?63"\zw<wdgfk>`), digits first, a card's number, two lines, and letters with accents. The map had the key as a name at five depths, inside another name, and twice in one map. 58 tests, and 14 that keep and read it for the run in other workers, with the reports `json`, `junit`, `html`, `blob`, `list`, `line` and `github`; every file was searched for any four letters of a key's words in a row, packed ones opened. Left out: Playwright's trace, and what step 5cd has (the output of `console.log`, the blob report).
- (2) Cuts: strict lists of fifteen elements, attributes at ten offsets, values, titles, addresses in strings and patterns, a reply at eight offsets, 15 comparisons, and 11 lines of PlayBlocks'. Four everyday secrets by themselves, on main and with the mends.
- (2) A live session at `dense`: 51 calls for each key, their replies and the files left.
- (2) Boxes: groups and letters, typed and not, read-only, disabled, areas, drop-downs, passwords, in a frame, in shadow roots, in another order on the screen, editable parts. The keys were red, and each picture was searched for red.
- (3) Each secret first and last, against a run with a secret that is no word of the record's: the names in each reply and how many rows it has (some have a row or two more or less from run to run, as the machine is slow or not). The dashboard's page itself was not opened. `save`, `step`, `passed`, `text` and `name` beside the three of the line.
- (4) By functions alone: 17 values past 2,000 letters, some 40 near names, Japanese and Chinese among them. On a page: quantity fields of one digit beside the secret `1234` (each message tells its digit), of three beside `120450`, typed (`120` is masked in the whole test, as the call says). The mask of 1 MB takes 0.7 s with one secret and 4 s with 300, twice that in colours.
- The mends of 1 to 4 together: the unit tests of the modules they touch, `runnercut`, `saidagain`, `cutsecret`, `namesecret`, `typedsecret`, `fieldsecret`, `feed` and `livesecret` pass on Chrome.

# Instructions for a consumer project's agent: making a PlayBlocks coverage report

Draft (Dan, voice, 2026-12-07 01:08; named 01:12): text for the AI agent in a consumer project. Once the design is locked it ships as the "Coverage report" page of the agents' guide (`guide/`), with the `report coverage` operation gathering the structured part, so "make a PlayBlocks coverage report" is all a person says. Until then, hand this file to the agent. Background: `docs/research/coverage-reports.md`.

---

## Your task

Write a coverage report for the PlayBlocks maintainers about how PlayBlocks' built-in element types, platform packs and finding rules worked on this project's application, so they can improve PlayBlocks' defaults. The report is posted publicly on GitHub. Write it so that it could not harm, embarrass or expose the company that owns this application, even if read by an attacker.

## The rule: technical problems in isolation, never the application

Describe each problem as a generic pattern that could occur on any website, rebuilt with invented names. Never describe this application.

Write like this:

> When a field's label is in a cross-origin frame and the field is in the parent page, the default Text box type finds no label. Needed: a route that pairs labels across a frame boundary by position.

> Some row cells are custom elements with no role and no table markup; the header cells are plain divs in the first row. The default Cell type matched header cells as values. Needed: the column-band rule to skip a first row whose cells share one style.

Not like this:

> On the claims page of the underwriting portal, the "Policy number" field...

### Never include

- **Identity:** company, brand, product, application, module, team or person names; customer or partner names; anything that hints at the industry or business process (claims, loans, patients, orders) beyond what a generic example needs.
- **Locations:** host names, URLs, paths, routes, ports, IP addresses, e-mail addresses, file paths, environment names (dev, QA, prod hosts).
- **Content:** any text the application shows or stores (labels, headings, values, messages, table contents, tooltips), typed values, test data, screenshots, page copies, recordings, logs with content.
- **Security-relevant facts:** login and session flows, roles and permissions, security headers or policies, tokens, cookies, API or endpoint names, request or response shapes, error messages from servers, server, framework or platform **versions**, build numbers, third-party services used, anything about the network or infrastructure.
- **A map of the application:** page lists, navigation structure, how many screens or steps a process has, what leads to what.
- **HTML, markup or code taken, trimmed or adapted from the application,** in any amount.
- **Proprietary details:** the application's own class names, ids, attribute values, component names or code. Replace each with an invented placeholder (`w1`, `w2`, `x-widget`) unless it is a public platform or library prefix PlayBlocks already knows (`px`, `py`, `pz`, `slds`, `mat`, `mdc`, `ag`, `k`, `dx`, `ant`, `Mui`, `oj`, `sap`).

### You may include

- The public UI platform or library family the page is built on (Pega, Salesforce Lightning, Angular Material, ...) **without versions**, since PlayBlocks' platform packs depend on it. If even that is sensitive for this company, write "an enterprise UI platform".
- Generic technical facts: frames (same-origin or cross-origin), shadow roots (open or closed), canvas, virtual scrolling, custom elements, ARIA use or its absence, how labels sit relative to controls.
- Counts as rough ranges only ("1k to 10k elements", "tens of frames"), never exact counts per page.
- **A generic skeleton, at most:** a few lines of HTML showing a textbook version of the pattern, the kind found on countless websites, written from scratch with generic words (Label, Field, Row 1). It must not be an example of this application: not derived from it, not shaped after it, nothing in it particular to it. If you cannot write it that way, use words only. People are rightly wary; avoid even the impression of copying.
- PlayBlocks' own output about its own behaviour: which built-in type matched or missed, which route was used, PlayBlocks timings in ranges.

## What to write

Two files.

**`coverage-report.yaml`:**

```yaml
playblocks: <version>
date: <yyyy-mm-dd>
platforms: [<public platform family or "enterprise UI platform">]   # no versions
browsers: [chromium, firefox]
environment:
  frames: <none | same-origin | cross-origin | both>
  shadowRoots: <none | open | closed | both>
  canvas: <yes | no>
  virtualScrolling: <yes | no>
  pageSize: <"under 1k" | "1k to 10k" | "10k to 100k" | "over 100k"> elements
coverage:            # one line per PlayBlocks built-in type you met
  - type: Text box
    result: <default worked | needed override | unsure | not present>
    problem: <number of a problem below, if any>
overrides:           # each as a generic type definition with placeholders
  - type: Cell
    extends: Cell
    change: <what differs, in generic terms>
    evidence: <"checked on many pages, no wrong matches" or similar, no counts per page>
newTypes:
  - name: <generic name, such as "Status pill">
    builtOn: Badge
    definition: <generic terms>
icons:
  - fingerprint: <PlayBlocks icon fingerprint>
    meaning: <Delete | Close | ...>
problems:
  - id: 1
    summary: <one line, generic>
    note: 1
```

**`notes.md`:** one numbered section per problem, in plain words, with a generic skeleton only where it truly helps (see above): what the pattern is, what PlayBlocks did, what it should do.

## Before you finish

1. Read both files as if you were an outsider trying to learn who wrote them or how to attack the application. Remove anything that helps.
2. Search both files for: any word that appears in the application's interface; anything that looks like a host, URL, path, e-mail, id, number with more than four digits, version number or date other than the report date; the company's and product's names (ask the person for a list of names to check against).
3. Give the person a short summary of what you left out and why, and ask them to read both files themselves.
4. Do not upload anything. The person posts the files to a "Coverage report" issue on the PlayBlocks GitHub repository themselves.

# Coverage reports: what consumer projects send back (research for items 10 and 14)

Dan, voice, 2026-12-07 01:03 to 01:04: when consumer projects run PlayBlocks (and its profile builder) on their own applications, they should produce a standard report, structured plus free text, that Dan can hand to Claude to improve PlayBlocks' defaults (the type catalog, platform packs, icon name maps). The report must not reveal the company, the application or anything secret. And: is there a known way to submit these, such as GitHub?

Research. Held, not locked: the name **coverage report** (Dan, 01:12; first called "field report"), and that it ships with PlayBlocks like everything else (Dan, 01:11): a page in the agents' guide, plus an operation that gathers the structured part (`playblocks report coverage`, MCP `report_coverage`), so the person only says "make a PlayBlocks coverage report" and the agent finds the rest. Not `playblocks coverage`: that name is taken by PlayBlocks' own test-coverage map (Phase 62).

## Rule one: nothing that identifies the company or the app

A coverage report carries **structure and patterns only**. Never in a report:

- company, product, application, team or person names; host names, URLs, IP addresses, e-mail addresses, file paths from the user's machine;
- any text the application shows or holds (labels, values, headings, messages, table contents), and any typed or saved value;
- screenshots, page copies, recordings, cookies, tokens, secrets, certificates;
- the application's own words inside attributes (in `acmeClaimGrid`, both "acme" and "Claim" become placeholders: `<w1><w2>Grid`), except words that belong to a platform or library (`px`, `pz`, `slds`, `mat`, `ag`) and the catalog's own vocabulary (grid, row, button, error).

Text is described by its shape, never its content: "a label of 1 to 3 words, a value that looks like a date", "a heading, then 4 fields".

How it is enforced: the report is made by the operation (`playblocks report coverage`), not by hand, from the profile builder's results; a scrubber replaces every app word with numbered placeholders; a check refuses the report if it still holds anything that looks like a URL, an e-mail, a long number, a word from the project's own deny list (where the project lists its company and product names), or any word seen as page text during the run. The person (and their agent) reads the final file before anything leaves the machine, and the file opens with a summary of what was removed.

## The report: one structured file plus notes

`coverage-report.yaml` (structured), with the PlayBlocks version and date at the top:

- **Platforms:** the packs that switched on, with how many of each marker were seen (`pega: data-node-id 412, pz-prefix 1,903`), and any platform-like markers no pack knows (`a custom-element prefix x-, 38 tags`).
- **Environment:** browsers used; frames (how many, same-origin or cross-origin, inside tab panels or not); shadow roots (open, closed, nesting depth); canvas areas; virtual grids (rows drawn against rows declared); page sizes (element counts, median and largest); timings (capture, finding, per step).
- **Catalog coverage, one line per built-in type:** found and right with the default; found and overridden; found but unsure; not present; with counts (pages seen, elements seen, default hits, misses, wrong hits).
- **Overrides:** each as an anonymised type definition (what it is, its name routes, its comparison meanings, what it extends), with evidence counts ("checked on 12 pages, 140 elements, 0 wrong"), never examples of content.
- **New types:** types the app has and the catalog lacks, each built on the nearest built-in, with its definition and evidence.
- **Names in attributes:** platform prefixes found, noise words found, and how often each cleaning rule helped.
- **Icons:** path fingerprints with the meaning the profile gave them ("fingerprint 9f3a…: Delete, 31 uses"), icon-set names seen (`pi-trash`, `fa-xmark`); no pictures.
- **Problems:** a numbered list of what did not work, each pointing to a note.
- **A generic skeleton only, never the application's** (Dan, 01:08 to 01:09, held): a problem may come with a small HTML skeleton only if it is a generalised, textbook version of a pattern that exists on countless sites (a label in one frame and its field in another; a grid of divs with no roles), written from scratch with generic words. Never derived, trimmed or copied from the application, never shaped after it, and nothing in it particular to it. When in doubt, words only. The aim is to avoid even the impression of impropriety.

`notes.md` (free text, same rules; a generic skeleton at most): the nuanced cases a structure cannot hold well: a cross-origin frame that only some users get, a closed shadow root inside a frame inside a tab, a grid that re-renders on hover, why an override was needed. Each note is numbered to match a problem in the YAML.

## Submitting: GitHub issue forms

GitHub's issue forms fit this well. A repository defines a form as a YAML file in `.github/ISSUE_TEMPLATE`; a filled-in form becomes the issue's Markdown body. Two details make it work for files: text-area fields accept file attachments, and each field's `id` can be pre-filled through URL query parameters (GitHub Docs, "Syntax for issue forms" and "Syntax for GitHub's form schema"; the forms are in public preview).

So PlayBlocks would ship:

1. **A "Coverage report" issue form** in its repository: dropdowns for the PlayBlocks version and the platforms detected, a short summary field, and a text area where `coverage-report.yaml` and `notes.md` are attached, with a checkbox "I have read this report and it holds nothing that identifies my company or application."
2. **`playblocks report coverage --submit`:** after the review step, opens the new-issue page with the short fields pre-filled from the report (URL prefill) and tells the person to attach the two files; or, where the GitHub CLI is installed and signed in, creates the issue with `gh issue create` and the files' content.

Caveats:

- An issue on a public repository is public. Some companies will not allow even an anonymised report there; for them, the same files go by e-mail or to a private intake repository Dan names, or stay inside the company for its own use.
- Who submitted is visible (their GitHub account). A company that wants no link at all can submit through a neutral account; PlayBlocks cannot hide that.
- Dan chooses the label (`coverage-report`) and where the reports are read; Claude reads them from the issues (or from files Dan hands over) and turns them into catalog, pack and icon-map changes, each traced to the reports that support it.

## Dan's answer on where reports go (01:06, held, not locked)

Public issues on the PlayBlocks repository. The flow: in a consumer project on the company network, the agent there generates the report files (following the agents' guide shipped in `guide/`, which gets a "Making a coverage report" page); the person reads them and uploads them to a "Coverage report" issue on the PlayBlocks repository by hand. `playblocks report submit` is a convenience, not a requirement. A private route is not planned.

# Making a PlayBlocks coverage report

When the person says "make a PlayBlocks coverage report", write one for the PlayBlocks maintainers about how PlayBlocks' built-in element types, built-in profiles and finding rules worked on this project's application, so they can improve PlayBlocks' defaults. The person posts it **publicly** on GitHub. Write it so that it could not harm, embarrass or expose the company that owns the application, even if an attacker read it.

## Steps

1. Map the catalog onto each app, if not done yet: snapshots of its main screens (`snap` in a session saves them), then `profile_map <App> <snapshot files...>` (it writes `profiles/<App>/catalog-map.ts`; per type: default worked, overridden with evidence, not present; proposed new types).
2. Ask the person for the names to keep out (company, products, applications, teams, customers) and pass them as `--deny`, or put them one per line in `coverage-deny.txt` (never commit that file to a public place).
3. `report_coverage` (CLI `npx playblocks report coverage`). It gathers the structured part, replaces every word of the app's own (class names, ids, attribute values) with placeholders `w1`, `w2`, … and **refuses** to write while anything looks like a URL, host name, e-mail, IP address, file path, a number of five digits or more, a denied name, or a word seen as page text. Fix what it names and run it again.
4. Fill in `coverage-report/notes.md`: one numbered section per problem, in plain words, generic.
5. Read both files as an outsider trying to learn who wrote them or how to attack the application; remove anything that helps. Give the person a short summary of what you left out and why, and ask them to read both files themselves.
6. Do not upload anything. The person opens a "Coverage report" issue on the PlayBlocks repository and attaches the two files by hand.

## The rule: technical problems in isolation, never the application

Describe each problem as a generic pattern that could occur on any website, rebuilt with invented names. Never describe this application.

Write like this: "When a field's label is in a cross-origin frame and the field is in the parent page, the default Textbox type finds no label. Needed: a route that pairs labels across a frame boundary by position."

Not like this: "On the claims page of the underwriting portal, the Policy number field…"

**Never include:** company, brand, product, application, module, team, person, customer or partner names, or hints of the industry or business process; host names, URLs, paths, routes, ports, IP addresses, e-mail addresses, file paths, environment names; any text the application shows or stores, typed values, test data, screenshots, page copies, recordings, logs with content; login and session flows, roles, security headers, tokens, cookies, API or endpoint names, request or response shapes, server messages, server, framework or platform **versions**, build numbers, third-party services, network facts; a map of the application (page lists, navigation, how many screens or steps); HTML, markup or code taken, trimmed or adapted from the application in any amount; the application's own class names, ids, attribute values or component names (use invented placeholders) unless they are public platform prefixes PlayBlocks knows (`px`, `py`, `pz`, `slds`, `mat`, `mdc`, `ag`, `k`, `dx`, `ant`, `Mui`, `oj`, `sap`).

**You may include:** the public UI platform or library family without versions (or "an enterprise UI platform"); generic technical facts (frames, shadow roots, canvas, virtual scrolling, custom elements, ARIA use, how labels sit by controls); counts as rough ranges only; **a generic skeleton at most**: a few lines of textbook HTML written from scratch with generic words (Label, Field, Row 1), not derived from or shaped after the application, or words only when in doubt; PlayBlocks' own output about its own behaviour (which type matched or missed, which route, timings in ranges).

## The files

`coverage-report.yaml` (made by `report_coverage`): `playblocks`, `date`, `platforms`, `browsers`, `environment` (frames, shadow roots, canvas, virtual scrolling, page size as a range), `coverage` (one line per built-in type met: default worked, needed override, unsure), `notPresent`, `overrides` (each as a scrubbed definition built on the built-in reference, with evidence), `newTypes` (each built on the nearest built-in), `icons` (fingerprints and meanings), `problems` (numbered, each pointing to a note). Its first lines say what was removed.

`notes.md`: the nuanced cases a structure cannot hold, numbered to match the problems.

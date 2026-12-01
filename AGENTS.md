# PlayBlocks Agent Contract

This repository is the source of truth for PlayBlocks. Read this file first.

There is no product implementation in this repository yet. Do not invent architecture. Describe only what is currently in the repository. The guiding principles below were agreed with Dan and govern every design decision.

## What PlayBlocks is

PlayBlocks is a Node.js project with two parts:

- **Library.** Utilities that consumer repositories import into their `@playwright/test` suites: reusable steps, mapping and templating, and data sharing scoped to a run, a test, or a step.
- **Workbench.** A separate application where humans and AI agents build, debug, investigate, collaborate on, and teach tests. Agents can drive browsers, read page structure, take screenshots, and control desktops.

Composite snapshots (browser pages, page structure, and desktops in one format) are shared by both parts and are optional.

## Guiding principles

1. **Modular, decoupled components everywhere.** This is the top principle, and it covers every component, not only the Library/Workbench split. Each component works on its own, can be replaced, and connects to others only through small, explicit interfaces. Decouple as far as is practical without losing functionality or efficiency.
2. **Turnkey first.** Adopting PlayBlocks in a Playwright repository takes about one dependency and no ceremony.
3. **Finished Playwright tests are the product.** They run with `@playwright/test` and the Library alone. They never need the Workbench to run.
4. **The Workbench only produces finished tests.** It is for building, debugging, investigating, collaborating, and teaching. Everything it creates runs without it.
5. **Human mode is the best-effort default, not a fence.** Human mode means seeing only what a person could see or reach, and acting only as a person could (real clicks, typing, keys, scrolling). Reusable steps default to it. A finished test is still an ordinary Playwright test and may use anything, including network mocking, in-page scripts, or CDP, when the test needs it.
6. **Full access lives outside the scripts.** The Workbench, AI agents, and consumer projects may use CDP, BiDi, devtools, logs, and every other low-level capability for meta-testing: investigating and experimenting in order to build a test. Agents have more capabilities than scripts. Human mode is a subset of full access. Nothing is withheld from agents because it is tagged human.
7. **Composite snapshots are shared but optional.**
8. **Pickleball is a reference for concepts only.** Take only the concepts Dan names. Do not copy its internals or structure. Dependencies point one way: the Workbench depends on the Library, never the reverse.
9. **CLI first, per component.** Every component accepts input and returns output through its own CLI commands, so it can be tested in isolation. MCP tools and the Workbench GUI are thin layers that forward to the same operations. Anything a human can do in the GUI, an agent can do through the CLI or MCP. Playwright tests call the Library directly in code; CLI-first applies to how components are built and tested, not to every script interaction.
10. **Built for agent efficiency.** Fast, responsive, and conservative with tokens and context, both for agents building PlayBlocks and for agents in consumer projects.

## Operation tagging

Each operation is defined once in one registry and carries tags on four axes. An operation lists every tag that applies to it.

- **Input tier:** how it acts. `human` (as a person would) or `control` (CDP, BiDi, in-page scripts, network, files).
- **View:** what it sees. `human` (only what a person could see or reach) or `full` (everything).
- **Availability:** who can call it. Any combination of `library`, `cli`, `mcp`, and `gui`.
- **Side effects:** `read` (only reads) or `write` (changes something).

Tiers are nested. A `human` tag means "allowed in human mode", not "humans only". Every wider mode includes it.

Each surface is a filter over the registry. An agent surface takes everything. A human-mode surface takes only operations tagged `human`. Tests get only operations tagged `library`. The filter also fixes the mode, so a human-mode caller cannot widen its view. An operation that works in both modes is one operation with a mode setting, not two. A separate operation exists only when the behavior is truly different.

## Component reference

The component reference is the pickleball branch `3.0.0` at commit `7f2abc073b84444c5acd98492a1937e558eceef2`:
https://github.com/ds-code-t/pickleball/tree/3.0.0

Do not copy pickleball into this repository unless Dan asks.

## Version control

- The default branch is `main`.
- Never force-push the default branch.
- Do not create tags or publish to GitHub or npm unless Dan explicitly authorizes that exact action.
- Fetch before pushing.

# The composite, from a clean sheet: one platform-neutral snapshot

Dan, 2026-12-05, voice, 20:26 to 20:31. "Is it worth doing a fresh-eyes approach?" Start from scratch with everything the research taught. Use PlayBlocks' modularity, and design a composite whose nature never changes, only how much it knows.

The guiding principle, in Dan's words: "an agnostic data snapshot that can take from everything". It covers a browser alone, a desktop app on Windows, Mac or Linux, later a phone or tablet, or several of these combined. It is as light or as heavy as needed, and the data structure and the query syntax are the same everywhere.

Status: research. Nothing here is locked or built. It builds on everything in `composite-compendium.md`. The parts already locked that it must respect:
- principle 19 (tiers);
- the frame of reference (C2);
- scored identity (C9);
- the graft (C11);
- the complete copy (G37);
- failure explanation (G38).

## 1. What "agnostic" has to mean

Today the snapshot has a `kind` of `browser` or `desktop`, and each driver converts its own tree into canonical markup. That works, but the surface is baked into the snapshot. An agnostic snapshot must:

1. **Not depend on where it came from.** A Windows window, a web page, an Android screen and a web page grafted into a desktop app are all the same kind of thing: nodes in spaces.
2. **Accept any number of sources, and any subset.** A plain run on WebKit has few sources; an agent on Chrome has many. The snapshot's shape is the same; it just holds more or fewer facts.
3. **Say "unknown" honestly.** A missing source means unknown, never false. "Not in the accessibility tree because there is no accessibility tree here" is different from "not in it because it is hidden".
4. **Answer the same queries everywhere:** CSS, XPath, role and name, descriptions, and the human levels. Queries work over what is known, and say when the answer depends on something unknown.
5. **Grow lazily.** A question pulls in only the sources it needs, cheapest first, within a budget, at the allowed tier.

6. **Stay open to inputs nobody has thought of yet (a guiding principle, Dan, 20:37).** The design must take any future input, such as a new OS accessibility API, a new device, a vision model or a new protocol, without being redesigned. A new input only declares what it can tell (fields, spaces), what it costs, its tier and where it is available, and then plugs in as a source (section 3). Queries, views, levels and identity read only the facts, never a source directly, so they never change when a source is added. A design choice that would tie the model to one known input is wrong by this principle.

## 2. The model

Five ideas carry everything.

### 2.1 Spaces: where things are

A **space** is a coordinate system with a parent and a transform into it. The spaces form one tree:

```
screen (a monitor, or a phone's display)
  └ window or app            (desktop)          ── or: the device's app (mobile)
      └ viewport / document  (browser or web view)
          └ frame            (iframe, cross-origin too)
              └ scroll box / shadow root / transformed layer
```

Every box in the snapshot is in a named space, and any box can be mapped to any other space. This generalizes today's frame of reference (C2) and nested frames:
- A web page grafted into a desktop app (C11) is a viewport space inside a window space.
- A phone screen is a screen space with an app space inside.
- An offline copy is a twin space linked to the live one.
- A lens, such as a phone-sized render, is a variant space.

Every space also records its scale (device pixels), its scroll, and when it was read.

### 2.2 Nodes: what things are

A **node** is one thing a person could point at. It has:
- **one snapshot id**, stable within the snapshot (`n42`);
- **native ids**, one per source that knows it: a DevTools `backendNodeId`, a UI Automation runtime id, an AX element path, an Android resource id or an iOS accessibility identifier;
- **a parent and children** (the main tree), plus **relations**: labelled by, described by, controls, owns, the top-layer order, and the hit order at a point;
- **facts** (next section).

### 2.3 Facts with evidence: what we know about each node

Each field of a node is not one value but a small set of **claims**: a value, the source that said it, when, and how sure. The fields are:
- **Identity and meaning:** role, name, description, value.
- **States:** checked, selected, expanded, disabled, focused, busy, invalid, required.
- **Text:** text, and the text read from pixels.
- **Geometry:** box(es) in its space, clip, paint order.
- **Visibility facts:** has a box, on screen, painted, ink colour against its background, covered by, inert, hidden by style, hidden from assistive technology.
- **Behaviour:** listeners, clickable, cursor, effects observed in a probe.
- **Data:** which network response it came from.
- **Component:** a framework component name, a profile element type.

The **resolved** value of each field is computed by a per-field rule; today's policy table (C4) is that rule. The claims stay underneath. So provenance is built in: today's `data-pb-from` becomes the claims themselves. Disagreements are visible, not hidden: the evidence vector of `own-experiments-2026-12-05.md` theory point 2 is simply the set of claims.

### 2.4 Levels, derived

A node's human level is not stored by a source. It is **derived** from its facts, the same way on every surface. These levels are ordered:
- exists;
- rendered;
- on screen;
- painted;
- reachable;
- visible.

Two other outcomes sit beside them: **covered** (on screen, under something) and **hidden**. Each is proved by some facts and ruled out by others (theory point 5). The level carries its reason: "covered by the cookie banner", "off screen, reachable by scrolling the Orders box", "hidden from assistive technology", "a virtual row not drawn". With a missing source, a level can also be **undetermined**, with what would settle it, for example "painted? needs a screenshot".

### 2.5 One role vocabulary

Every surface's roles map onto one vocabulary, and the obvious backbone is the one the platforms already share. The W3C's Core Accessibility API Mappings specify how ARIA roles, states and properties are exposed through each platform's accessibility API (UI Automation, the macOS AX API, ATK and AT-SPI, MSAA and IAccessible2), so a role like `button` or `checkbox` already has an agreed meaning on every desktop. For mobile, Appium's `universal-xml` plugin already does the same job: it renames iOS and Android node types to common names (for example, `XCUIElementTypeButton` and `android.widget.Button` both become `Button`). PlayBlocks' element types (Button, Textbox, Dialog, Alert, Loading and the rest) sit on top as the person's words, and profiles can add their own.

## 3. Sources as plugins

Every input is a **source** with a small, uniform contract. That covers DOMSnapshot, BiDi, the in-page walk, UI Automation, AX, AT-SPI, screenshots, OCR, hit tests, network data, framework internals, a future Android or iOS dump, and every lens and probe.

| A source declares | For example (DOMSnapshot on Chrome) |
| --- | --- |
| The spaces it can read | viewport, frames in its process |
| The fields it fills, and how well | role (weak), name (partial), text, boxes, paint order, values, states (some), listeners (`isClickable`) |
| Its granularity | the whole document at once (no viewport filter) |
| Its tier (principle 19) | out |
| Its cost model | about 0.1 ms per node, plus round trip |
| Whether it is here | Chromium only, needs a DevTools session |
| What it cannot see | the backdrop, canvas text, cross-process frames |

The engine never calls a surface-specific path directly. It asks: "to answer this query, which fields are needed, for which nodes, in which spaces?" Then it picks the cheapest available sources allowed at the current tier, stops as soon as the answer can't change, and marks what it could not learn. Adding a new surface, such as Android, means adding sources and a role mapping. The model, the levels, the queries and the views do not change.

Chromium's own accessibility layer is the precedent for this split. `AXNodeData` is described in its source as "a compact representation of the accessibility information for a single web object, in a form that can be serialized and sent from one process to another", and the `AXTree` built from such updates "is designed to be subclassed to implement support for native accessibility APIs on a specific platform". So one neutral tree has platform adapters on top. Our composite would be the same shape, with more kinds of evidence than accessibility alone.

## 4. Views and the query language

The data stays one structure; everything people and agents see is a **view** computed from it, on request:

- **The markup view:** canonical HTML-like markup, one element per node, attributes for resolved facts. This is today's stored form, kept as a view so CSS and XPath keep working unchanged on every surface. A tag can be the role (`<button>`), and `data-pb-*` attributes carry levels, sources and reasons.
- **The human view:** only what a person can see or reach now, with reveal actions.
- **The full view:** everything, including under the hood.
- **The agent view:** a compact outline with refs, levels, reasons and "new since the last look" marks.
- **The picture view:** the screenshot with boxes, numbered marks and colours by source.
- **The evidence view:** per node, every claim and every disagreement. It is what failure explanation reads.

Queries (CSS, XPath, role and name, descriptions) run on the markup view, filtered by level for human mode. A query can also ask for evidence ("covered", "from: pixels", "unknown painted"), as filters on the same view.

## 5. Kinds of composite are recipes, not different structures

The situational composites of the re-review are just recipes: which sources, which lenses, what budget, which tier. They are:
- step;
- failure;
- agent;
- big-page;
- component;
- responsive;
- archival.

They all produce the same structure. A failure composite is a step composite with more claims added. A recipe is a setting like any other (principle 18), with inheritance scope.

**The copy and the lenses are spaces.** The complete copy is a twin of the live viewport space; a phone-width render is a variant space; a lifted frame is its own space. A link maps nodes between them (identity, C9). Facts learned in the copy are claims on the live node, marked with where they came from: "visible at 1280 wide" is a claim from the variant space.

## 6. Laziness and budgets

- Nothing is computed until a query or a view asks for it. Every field of every node can be "not asked yet".
- A **change gate** tells whether the last answer still holds. That is the node count and height, DOM events after the pull, or a frozen screenshot hash; UIA, AX and AT-SPI events on the desktop.
- **Budgets per source and per query.** A cut (too many children, out of time) is a mark on the node, not a silent gap, and a query can ask to deepen it.
- Expensive sources (the full accessibility tree, print to PDF, effect maps) are never on the default path. They are there when a recipe or a query needs them.

## 7. Mobile, later, as a test of the design

Mobile is not in scope now, but the design should take it without change. Appium's drivers show the shape of what a phone gives:
- **iOS:** each element has a `type` such as `XCUIElementTypeButton`, which corresponds to XCTest's `elementType`.
- **Android:** UiAutomator2 reads the screen through Google's UiAutomator framework.

The page source comes as XML (or JSON). Some attributes are left out by default for speed: on iOS, `hittable` is excluded from the page source "due to performance reasons" unless a setting adds it.

Under this design, a phone needs:
- a screen space and an app space;
- a source for the platform's tree;
- a role mapping into the shared vocabulary;
- a screenshot source;
- web views grafted as viewport spaces, exactly as WebView2 is today (C11).

Hittable and visibility become claims like any other. The levels, views, queries and identity stay as they are.

## 8. What survives from today

Most of what is built fits this design, as parts:

| Built today | In the clean-sheet design |
| --- | --- |
| Canonical markup with `data-pb-*` attributes (the stored tree) | The markup view, generated from the model; no longer the storage |
| Provenance per field (`data-pb-from`), the source registry, source reports (C3) | The claims and the source contract |
| The policy table and the merge engine (C4) | Per-field resolution rules |
| The frame of reference and nested frames (C2) | Spaces |
| Levels (visible, reachable, hidden) with reveal actions | Derived levels, more of them, with reasons and "undetermined" |
| Scored identity (C9) | Unchanged; native ids per source become its strongest features |
| The graft (C11) | A viewport space inside a window space |
| The complete copy and failure explanation (G37, G38) | A twin space and the failure recipe |
| Browser and desktop drivers' tree conversion | Sources |
| Overrides (`role=override`) | Claims from the project, the strongest source |

What changes:
- the markup stops being the storage;
- `kind: browser | desktop` becomes spaces;
- one winning value per field becomes claims plus a rule;
- sources gain a declared contract (tier, cost, fields, availability);
- levels are derived from evidence with reasons, with "unknown" as a real answer.

## 9. A path that doesn't break anything

Because the markup becomes a view, the change can be made in steps, each shippable on its own, with today's tests as the safety net:

1. **Claims beside values.** Store each source's claims next to today's resolved attributes; the markup view stays byte-for-byte the same.
2. **Spaces.** Wrap today's frame of reference and nested frames as spaces; the graft and the copy use them.
3. **The source contract.** Each existing source declares fields, tier, cost and availability. The engine starts choosing by query and tier. That is where DOMSnapshot-first on Chromium and BiDi for closed shadows on Firefox plug in.
4. **Derived levels with reasons and "undetermined".**
5. **Recipes:** step, failure, agent and the rest, as settings.
6. **The evidence view** for failure explanation and agents.
7. **Later surfaces** (mobile) as new sources only.

## 10. Open questions for Dan

1. Is this the right level of ambition: one model with spaces, nodes, claims and derived levels, with today's markup becoming a view?
2. The role backbone: ARIA's roles (shared by the platform accessibility APIs) under PlayBlocks' own element types. Agree, or a vocabulary of our own?
3. Should "undetermined" be visible to test writers (a step fails with "can't tell if painted: no screenshot source here"), or only to agents and the Workbench?
4. Order of the path in section 9: start with claims (the evidence view and failure explanation sooner), or with the source contract (the capture-base change sooner)?

## Sources

- W3C, [Core Accessibility API Mappings 1.2](https://www.w3.org/TR/2023/CRD-core-aam-1.2-20230817/): ARIA roles, states and properties mapped to UIA, AX API, ATK and AT-SPI, MSAA and IAccessible2.
- Appium, [`@appium/universal-xml-plugin`](https://www.npmjs.com/package/@appium/universal-xml-plugin): one naming for iOS and Android page sources.
- Appium XCUITest driver, [element attributes](https://appium.github.io/appium-xcuitest-driver/11.2/reference/element-attributes/) and [settings](https://appium.github.io/appium-xcuitest-driver/11.0/reference/settings/): element types, attributes left out of the page source for speed.
- Appium UiAutomator2 driver, [README](https://raw.githubusercontent.com/appium/appium-uiautomator2-driver/master/README.md): built on Google's UiAutomator.
- Chromium, [`ax_node_data.h`](https://android.googlesource.com/platform/external/chromium_org/+/63baaa1/ui/accessibility/ax_node_data.h) and [`ax_tree.h`](https://sources.debian.org/src/chromium/139.0.7258.127-2/ui/accessibility/ax_tree.h): a serializable, platform-neutral node and a tree subclassed per platform.
- Everything else: `composite-compendium.md`, `composite-findings-ledger.md`, `own-experiments-2026-12-05.md`, `compositing-principles.md`.

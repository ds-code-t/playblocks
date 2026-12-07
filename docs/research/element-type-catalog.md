# A default element-type catalog (first pass, research for item 14)

Dan, voice, 2026-12-07 00:54: review typical element types and propose a default set for PlayBlocks, covering what each one locates (not how pickleball's XPaths did it), with aliases, plurals and families such as table headers and header filters, toggles, icons (error, info), and error, info and warning banners. A quick first pass; item 14 stays open.

Sources: PlayBlocks' built-ins (`src/describe/categories.ts`, 48 names), pickleball 3.0.0's 31 types (`DefinitionContext.java`; it has no banners, severity icons, header filters, sort or paging types), WAI-ARIA roles, and the patterns of the common design systems (Material, Bootstrap, Salesforce Lightning, Pega).

How every type is defined (from the item 14 talk): what it is (a role, a tag, or a short route), how its quoted words name it (its name routes: on it, linked label, placeholder, shared box, flat run, column band, row band, value beside), what "contains", "starts with" and the rest mean for it, its aliases and plurals, and the type it extends. A project's own type overrides any of these.

Legend for "Today": **PB** built into PlayBlocks; **pb** in pickleball only; **new** in neither.

## 1. Actions

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Button | | role button, `button`, `input` of type button or submit | own text, `aria-label`, an image's `alt`, `title` | PB, pb |
| Icon button | | a Button with no words of its own | `aria-label`, `title`, its tooltip, the icon's own name | new (pb folds it into Button) |
| Submit button | | a form's submit control | as Button | pb |
| Close button | close icon, X button | a Button whose name or icon means close (close, dismiss, ×, ✕) | as Button; with no words, "the Close button" of the context (dialog, banner, tab) | pb |
| Link | | role link, `a[href]` | own text, `aria-label` (never the URL) | PB, pb |
| Menu item | | role menuitem (and checkbox and radio forms) | own text | PB, pb (joined with Menu) |
| Tab | | role tab | own text | PB, pb |
| Toggle | switch | a switch, a checkbox styled as one, a pressed button (`aria-pressed`) | linked label, shared box | PB, pb |
| Expander | expand icon, chevron, disclosure, collapse icon | a control with `aria-expanded`, `summary` | own words, `aria-label`, else the header it sits in | new (pb Expandable Icon) |

## 2. Inputs and Fields

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Text box | textbox, input | single-line text entry | linked label, placeholder, shared box, flat run | PB, pb |
| Text area | textarea | multi-line text entry | as Text box | PB, pb |
| Number field | spinbutton | number entry | as Text box | PB |
| Search box | | role searchbox, `input[type=search]` | as Text box | PB |
| Password box | | `input[type=password]` | as Text box | new (pb inside Textbox) |
| Date box | date picker, date textbox | a date entry: `input[type=date]`, or a text box whose name, attributes or neighbouring calendar button say date | as Text box | new (pb Date Textbox) |
| Dropdown | select, combobox | `select`, role combobox or listbox | as Text box; "with "x" selected" reads its chosen option | PB, pb |
| Option | | an option of a dropdown or listbox | own text | PB, pb |
| Checkbox | | role checkbox | linked label, shared box, flat run (control first) | PB, pb |
| Radio button | radio | role radio | as Checkbox, within its group | PB, pb |
| Slider | | role slider | as Text box | PB |
| File upload | file input | `input[type=file]` and drop zones that wrap one | as Text box, and the drop zone's words | new |
| Field | | a value named by its label: a control by its label; a read-only value right of or below its label; a table cell under its column header | linked label, shared box (one control), value beside, column band | PB (inputs only), pb |

## 3. Tables, grids and lists

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Table | grid, data grid | role table, grid or treegrid, `table`, custom tags ending in table or grid | caption, `aria-label`, a heading or the words just before it | PB, pb |
| Row | | role row, `tr`, `*-row` tags; never the header row | its row header if marked (header cell, row header role, `aria-label`, numbering, or a consistent distinct style); else its whole text ("contains" for any text in it) | PB, pb |
| Header row | | the row of column headers | its words | pb |
| Column header | header, table header | role columnheader, `th` in the header row, `*-header-cell` | own text, `aria-label`, `title` | PB, pb |
| Row header | | role rowheader, `th scope=row`, a marked label column | own text | new |
| Cell | | a value cell only (headers are their own types) | its column header (column band) in its row (row band), or its own text | PB (headers included), pb |
| Column | | the value cells under one column header | the column header's words | new (pb through Cell) |
| Header filter | column filter, filter | a filter control inside or just under a column header (a text box, dropdown or funnel button) | its column header | new |
| Sort control | sort button | the control that sorts a column (`aria-sort` on the header, or a sort button or arrow in it) | its column header | new |
| Pagination | pager | the page controls of a table or list | "Next", "Previous", "First", "Last", page numbers as Buttons inside it | new |
| List | | role list | heading or label before it | PB |
| List item | item | role listitem (and option, menuitem, treeitem as Item) | own text | PB |
| Tree, Tree item | | role tree, treeitem | own text | PB |

## 4. Containers

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Section | | a landmark or region, or the label rule (CS 34) | its heading or label | PB, pb |
| Expandable section | accordion, collapsible | `details`, or a region controlled by an Expander | its header's words | new (pb) |
| Expandable header | accordion header | the clickable header of an Expandable section | own text | new (pb) |
| Card | tile | a repeated bordered block in a list or grid of like blocks | its heading or first line | new |
| Tab panel | | role tabpanel | its tab's words | PB, pb |
| Dialog | modal, popup window | role dialog or alertdialog, an open modal `dialog` | title (`aria-labelledby`, its heading) | PB, pb |
| Popup | | dialog, menu, listbox or tooltip that floats | as Dialog | PB |
| Menu | | role menu or menubar | its button's words | PB, pb |
| Toolbar | | role toolbar | `aria-label` | new |
| Form | | role form, `form` | heading or `aria-label` | PB |
| Navigation, Region, Group, Pane, Window, Frame | | as today | as today | PB |

## 5. Messages and status

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Error, Warning, Info | error message, validation message | a marker tied to a field, by link or by place (CS 25) | its own words; "the Error of the "Email" Text box" | PB (as a state; CS 25 names them as types) |
| Error banner, Warning banner, Info banner, Success banner | alert, notification, message bar | a page-level message: role alert or status, or a box whose severity shows (see below), usually near the top of the page or a form | its words ("contains" for part of them) | new |
| Toast | snackbar | a short-lived message that floats over the page, found anywhere | its words | new |
| Tooltip | | role tooltip, or the hover text a control points to (`aria-describedby`) | its words; "the Tooltip of the "Help" Icon" | new (in Popup) |
| Badge | status badge, chip, pill, tag | a small labelled marker (a count, "Approved", "New") | own text | new |
| Loading | spinner | as today (busy, progress bars, spinner and loading classes), anywhere | | PB, pb |
| Progress bar | | role progressbar | label | PB |

**Severity, one shared rule for markers, banners, toasts and icons,** strongest clue first: explicit roles and states (`role=alert`, `aria-invalid` for a field's error); the words of the element's class, id or `data-` attributes (error, danger, invalid, critical; warning, warn, caution; info, information, notice; success, ok, done); the name of the icon inside it (`aria-label`, `title`, or an icon font's name, such as Material's "error", "warning", "info"); a leading word in its text ("Error:", "Warning:"). Colour (red, amber, blue, green families) is evidence only, never alone, since themes differ. A project's type overrides the rule.

## 6. Pictures and icons

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Image | picture | role img, `img`, `svg` with a title | `alt`, `aria-label`, `title`, caption | PB, pb (as Icon) |
| Icon | | a small image or icon-font glyph | as Image; icon-font name | PB (alias of Image), pb |
| Error icon, Warning icon, Info icon, Help icon, Success icon | | an Icon whose severity (rule above) or meaning (help: "?", "help") shows | as Icon; "the Info icon of the "Fee" Field" | new |
| Avatar | | a person's picture or initials | `alt`, the person's name | new |

## 7. Text

| Type | Aliases | What it is | Named by | Today |
| --- | --- | --- | --- | --- |
| Text | | any visible run of words | its words | PB, pb |
| Heading | title | role heading | own text | PB |
| Label | | `label`, and words that name a control by the label rules | own text | PB |

## What this would add

About 30 new built-in names: Icon button, Close button, Expander, Password box, Date box, File upload, Row header, Column, Header row, Header filter, Sort control, Pagination, Expandable section and header, Card, Toolbar, the four banners, Toast, Tooltip, Badge, the five severity icons, Avatar. Three changes to today's: Cell drops header cells (they become Column header and Row header, as discussed), Field takes in read-only values and table cells, and Error, Warning and Info become types (CS 25 already says so).

## Buttons a person names by their look

Dan, voice, 00:56: many buttons have no words; people call them by how they look ("the hamburger button"). These types knowingly break the loose "visible words only" rule: to find them, they may read hidden names and attributes (`aria-label`, `title`, `id`, `name`, `class`, `data-testid`, an SVG's `<title>` or `<use href="#icon-menu">`, an icon font's name). They are the declared exception the design already allows (an element type may allow hidden names, `hiddenNames`; design: "an icon button with only a hidden label is not the Settings Button in human mode unless a profile says so"), and the run log says what named them ("found by its class `menu-toggle`, not by visible words").

Each is found, strongest clue first, by: (1) the drawn glyph, when it is text (`☰`, `⋮`); (2) the icon's own name (icon font or SVG symbol: Material, Font Awesome, Bootstrap Icons, Lucide, Salesforce); (3) its hidden name or attributes; (4) optionally, a picture match against a small set of reference glyphs shipped with PlayBlocks; (5) its usual place, as evidence only. Imperfect by nature; a profile corrects them per app.

| Type | Aliases | Looks like | Glyphs and icon names | Usual place |
| --- | --- | --- | --- | --- |
| Hamburger button | menu button, nav toggle | three stacked bars | ☰ ≡; menu, bars, list, hamburger | top left of a header |
| More button | kebab, three dots, overflow, ellipsis, meatball | three dots, upright or flat | ⋮ ⋯ …; more_vert, more_horiz, ellipsis-v, ellipsis-h, three-dots | end of a row, card or toolbar |
| Close button | X button, dismiss | an X | × ✕ ✖; close, x, xmark, times | top right of a dialog, banner or tab |
| Expander | chevron, caret, collapse button, expand button | an arrowhead that turns | ▸ ▾ ⌄ › ˅; expand_more, chevron-down, caret-right | left of a header or tree item |
| Back button | | a left arrow | ← ‹; arrow_back, chevron-left | top left |
| Add button | plus button | a plus | + ＋; add, plus | toolbar, end of a list |
| Remove button | minus button | a minus | − ➖; remove, minus | beside an item |
| Edit button | pencil | a pencil | ✎ ✏; edit, pencil, pen | end of a row |
| Delete button | trash, bin | a bin | 🗑; delete, trash | end of a row |
| Search button | magnifier | a magnifying glass | 🔍; search, magnifying-glass | in or beside a search box |
| Filter button | funnel | a funnel | filter_list, funnel, filter | column header, toolbar |
| Sort button | sort arrows | up and down arrows | ↑↓ ⇅; sort, arrow_upward, sort-up | column header |
| Settings button | gear, cog | a gear | ⚙; settings, gear, cog | header, toolbar |
| Refresh button | reload | a circular arrow | ⟳ ↻; refresh, sync, rotate | toolbar |
| Download button, Upload button | | an arrow into or out of a tray | download, upload, file_download | toolbar, file rows |
| Share button, Print button, Copy button | | the common share, printer and two-sheets glyphs | share, print, content_copy, copy | toolbar |
| Info button, Help button | i icon, question mark | an i or a ? in a circle | ⓘ ?; info, help, circle-question | beside a field or title |
| Notifications button | bell | a bell | 🔔; notifications, bell | header, top right |
| User menu | avatar, profile button | a person or initials in a circle | person, account_circle, user | header, top right |
| Home button | | a house | home, house | header |
| Calendar button | date picker button | a calendar | calendar_today, event, calendar | inside a Date box |
| Show password button | eye | an eye, struck through or not | visibility, eye, eye-slash | inside a Password box |
| Favourite button | star, heart | a star or heart | ★ ☆ ♥; star, favorite, heart | on a card |
| Drag handle | grip | six dots or bars | ⠿ ⋮⋮; drag_indicator, grip-vertical | start of a row or card |
| Play, Pause, Stop buttons | | the media glyphs | ▶ ⏸ ⏹; play_arrow, pause, stop | media controls |
| Maximize, Minimize buttons | | a box, a bar | maximize, minimize, fullscreen | top right of a panel or window |

Open for the talk: whether the picture match (clue 4) ships by default (it costs a screenshot and a small match per candidate, so it would run only when clues 1 to 3 find nothing), and whether these may be used in human mode by default or only when the step names the type explicitly (a person does say "click the hamburger").

## Frames and containers named from elsewhere

Dan, voice, 00:57: a frame or container is often named by something that is not next to it: the tab that shows it, a heading above it, or only its own attributes; or it is picked by position.

- **Frame** (alias iframe): named by `title`, `name` or `id` (attribute names, see below), by the tab or heading that controls it, or by position (`the 2nd Frame`, `the last Frame`). Today PlayBlocks matches only `title` and `name`.
- **Linked names, a route of their own:** the name sits on another element that is tied to this one, not beside it. Ties, strongest first: `aria-controls` / `aria-labelledby` (a tab names its panel); a frame or container inside a tab panel takes the panel's tab name; tabs paired with panels by order (W27, CS 53); a heading that is the first thing inside or just before the container. The composite records each tie as a link between the two nodes, so the route is a lookup, not a climb. Works the same for frames, tab panels, dialogs and Sections.
- **Position** works on any type, frames included, by the usual ordinals in page order.

## Names inside attributes

Dan, voice, 00:57: names in `id`, `name`, `title`, `href`, `src` and the like are often coded. Pega's carry lowercase prefixes (`px`, `py`, `pz`, and project ones such as `cx`, `cy`): `pyCaseHeader`, `pxWorkArea`. Pickleball lower-cased the words, stripped every non-letter, and tried the value with and without `py` in front (`ExecutionDictionary.java`, `htmlMatchBuilder`).

A cleaner rule for every attribute route (the types that may read attributes, above):

1. **Split into words:** at camelCase humps, `-`, `_`, `.`, `/` and digits (`pyCaseHeader` → "py case header"; `btn-save_primary` → "btn save primary").
2. **Drop noise words:** a leading platform prefix (`px`, `py`, `pz`, and a project's own list, set in its profile), and common markup words (`btn`, `icon`, `ico`, `img`, `lbl`, `txt`, `div`, `container`, `wrapper`). The lists are settings, overridable per app.
3. **For `href` and `src`:** keep only the last path part, without its extension, query or hash (`/assets/icons/menu-open.svg?v=3` → "menu open"); for `#fragment` links, the fragment.
4. **Compare** the remaining words with the quoted words, by the quote rules (normal, any case, letters).

The run log says when a name came from an attribute and what it was cleaned to.

## SVG icons

Dan, voice, 00:57: most icons today are inline SVG, which has no text. An SVG icon's name comes from, strongest first: its `<title>` or `aria-label`; a `<use href="#icon-menu">` symbol id or sprite file name (cleaned as above); its class names (`icon-trash`, `lucide-x`, `bi-gear`); the button or link around it. Beyond names, two cheap identity checks need no pictures: a **path fingerprint** (a hash of the normalised `d` attributes) recognises the same icon wherever it is reused on a page and across pages, so a profile can say "this fingerprint is the app's Delete icon"; and the shipped reference glyphs (the optional picture match above) cover icons with no name at all. A built-in Icon type covers `svg` with a title or role img, and decorative SVGs (`aria-hidden`, no title) are only ever named through the control around them.

## The profile builder maps the catalog onto each app

Dan, voice, 00:55: the agents' tool that studies an app before tests are written (the profile builder, design "The profile builder also learns structure"; the profile cluster is item 10) should go through every built-in type and find its equivalent in the app. A sketch:

- **For each built-in type, on the app's pages:** find the elements a person would call by that type name (by role, look, position and words, with the agent's own judgment), run the default definition, and compare: what it finds rightly, what it misses, what it finds wrongly.
- **Where the default fits,** nothing is written. **Where it does not,** the profile gets the app's own definition of that type: it extends the built-in and overrides only the routes that differ (for example, "this app's Error banner is the `.pzError` box"; "its rows are named by the first cell"), with the pages and elements it was checked on as evidence.
- **A coverage table per app,** one line per built-in type: found and matched by the default, found and overridden, or not present in this app. The upgrade check (principle 20) reruns the table when PlayBlocks ships new built-in types or changes one.
- **New types the app has and the catalog lacks** (a "case header", a "work queue row") are proposed as the app's own types, built on the nearest built-in.

## Questions for Dan

1. Ship all of these built in, or a smaller core with the rest as an optional pack?
2. Should severity ever be decided by colour alone (a red box with no other clue)? Suggested: no, evidence only.
3. Card is a guess by pattern (repeated like blocks). Keep it built in, or leave it to projects?
4. Pickleball's Submit button: keep it as its own type, or let "the Submit Button" be an ordinary Button named Submit?

# Element names, tables and fields: what pickleball does (research for item 14)

Dan, voice, 2026-12-06 23:18: before anything is built for item 14 (where an element's name comes from), look at how pickleball's element types find their labels, above all grids, rows, columns, cells and fields, for the concepts only (its XPaths are not to be reused). Source: pickleball branch `3.0.0` at `7f2abc0`, `DefinitionContext.java`, `ExecutionDictionary.java`, `TableColumnByHeaderXPath.java`, `XPathyUtils.java`.

Item 14 is still open: nothing here is held or locked.

## The shape: a type is a base plus label strategies

Every pickleball type is a base (what the element is) joined with one or more named label strategies (how quoted words name it). The strategies are themselves categories, shared between types:

| Strategy | What it matches the quoted words against |
| --- | --- |
| `CONTAINS_TEXT` | Any visible text inside the element. |
| HTML name attributes | `name`, `id`, `aria-label`, `title` and the like. |
| `placeholderLabel` | The `placeholder` attribute. |
| `forLabel` | In order of strength: a `label[for]` pointing at the element's `id`; `aria-labelledby`; a table cell's `headers` attribute; the previous sibling of the element or one of its first 7 ancestors, when that sibling holds the words and no control; and "colocated": the nearest ancestor holding exactly one piece of text. |
| `genericLabel` | Up to 5 ancestors: a container holding exactly one (visible) input, whose previous sibling holds the words and almost no other text. The label above or to the left in a shared box. |
| `cellLabel` | The header of the cell's column (see below). |

Types pick their strategies: a Textbox uses `forLabel`, the name attributes, `genericLabel` and `placeholderLabel`; a Checkbox or Radio button drops the placeholder; a Link, Tab, Row or Header uses `CONTAINS_TEXT`; a Table is named by the text just before it (within the 20 preceding text nodes, with no other table between) or by `forLabel`.

This is Dan's idea of a type routing each comparison itself, already in use: the type lists its name sources, and each source is a small reusable piece.

## Tables

- **Table:** `table`, `role=table` or a custom element whose tag ends in `-table`; innermost table only; named by the text before it.
- **Row:** `tr`, `role=row` or a `*-row` custom element, not a header row; named by any text in it (`CONTAINS_TEXT`), not by its first cell.
- **Header row:** `thead`, or a row of `th` or `columnheader`/`rowheader` cells.
- **Header:** `th`, `role=columnheader` or `rowheader`, or a `*-header` element.
- **Cell:** `td`, `role=cell` or `gridcell`, or a `*-cell` element, never a header; named by its column's header (`cellLabel`) or its own text.
- **Column:** the cells under a header; named only through `cellLabel`.
- **How a cell finds its header:** the header row is the table's `thead` first row, else its first row; the header cell is the one whose text, `aria-label`, `title`, `data-label`, `data-column-name` or `data-field` matches; the cell is the one at the same position in its row; the header row itself and nested tables are left out.
- **Custom elements:** every table type also accepts tags by suffix (`mat-cell`, `my-grid-row`), which covers Angular Material and similar React/Angular grids that use no roles.

## Field

`Field` is not an input in pickleball. It is a value named by its label, in two forms:

1. **A read-only label and value pair** (`DataAttribute`): an enterprise app's display field (a `div` marked as a field, with its label in a `dataLabelForRead` span). Pega-specific in its markup; the concept is general: a label and the value beside it, with no control.
2. **A cell named by its column header** (`cellLabel`).

So `the "Due date" Field` reads the due date wherever it is shown: a read-only pair on a form, or a table column.

## What PlayBlocks has today

- `table`, `grid`, `row`, `cell` and `column header` are roles only. There is no Column type, no cell named by its header, no row header, no custom-element suffixes.
- A Row is named by all its text (G31, item 13).
- `field` means the text-entry roles (textbox, searchbox, combobox, spinbutton): editable only.
- Names come from Playwright's accessible name (label, `aria-label`, `aria-labelledby`, own text), plus label and placeholder for text boxes; there is no "label above in a shared box" rule and no "colocated" rule.

## Cases pickleball does not cover (for the design talk)

- **Rows named by a label cell:** the first cell, or a `rowheader` cell, as the row's name (item 13). Pickleball names rows only by any text in them.
- **Vertical (key and value) tables:** a two-column grid where the left cell is the label of the right one. The same rule as a row header: the cell is named by its row's label cell.
- **Headers spanning columns** (`colspan`), several header rows, and grids built of `div`s with no roles and no telling tag suffix, where the header row is only "the first row that looks different".
- **Virtualized grids** (only the visible rows exist in the page), common in the enterprise apps the torture page models.

## How it fits the text-first route discussed for item 14

Dan's route (find the quoted text first, climb to an element of the type, drop climbs whose shared container holds another element of that type, look harder only on a tie) gives each pickleball strategy a cheap form:

- `CONTAINS_TEXT`, name attributes, placeholder: the text hit is on or inside the element.
- `forLabel` with `for`/`aria-labelledby`/`headers`: follow the link from the hit, no climbing.
- `genericLabel` and "colocated": the climb, stopping at the first container that holds exactly one control of the type.
- `cellLabel`: the hit is a header cell; take its position and pick the cells at that position in the other rows (or, for a row header, the cells in its row).
- Read-only fields: the hit is a label with a value beside it and no control: the value is the Field.

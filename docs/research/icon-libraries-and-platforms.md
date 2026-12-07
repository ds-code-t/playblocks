# Icon libraries and platform packs (research for item 14)

Dan, voice, 2026-12-07 01:00 to 01:02: ship the picture match for unnamed icons on by default, using the common icon libraries (Google's and the others); look at all the major libraries and platforms (Pega and the like) for things specific to them; and if the page shows it runs on Pega (or another platform), load what to look for automatically. Item 14 stays open; this is research.

## Licences: what PlayBlocks may ship

PlayBlocks ships only MIT, Apache-2.0, BSD, ISC, BlueOak-1.0.0 and 0BSD material, plus exceptions Dan approves by name (`scripts/check-licenses.ts`).

| Library | Licence of the icons | Ship pictures? | Notes |
| --- | --- | --- | --- |
| Google Material Symbols and Material Icons | Apache-2.0 | yes | Over 2,500 glyphs; names in a codepoints index (Google Fonts docs). |
| Microsoft Fluent UI System Icons | MIT | yes | System icons are MIT (Fluent 2 site). |
| IBM Carbon icons | Apache-2.0 | yes | `@carbon/icons`. |
| Lucide | ISC (Feather-derived icons MIT) | yes | Keep both notices. |
| Tabler, Bootstrap Icons, Heroicons, Phosphor | MIT | yes | |
| Font Awesome Free | icons CC BY 4.0 (SVG/JS); fonts SIL OFL 1.1; code MIT | names only, unless Dan approves CC BY as an exception | Attribution is required; the files carry it. |
| Remix Icon | changed in January 2026 to its own "Remix Icon License v1.0" | names only | Fedora flagged the new licence as unclear; older releases were Apache-2.0. |
| Salesforce Lightning Design System icons | CC BY-ND 4.0 | names only | No derivatives; the SLDS code is BSD. |
| Pega UI-Kit / Cosmos icon font (`py-icons`, classes `pi pi-<name>`) | Pega's own | names only | Class names are documented by Pega; the font ships with the platform. |

Names (class names, symbol ids, font ligature words) are what a page shows anyway, so name lists can be shipped for every library; pictures only for the permissive ones. For the rest, the profile builder captures the actual pictures from the user's own app into the app's profile (nothing licensed is redistributed).

## What to ship by default

- **Reference glyphs:** a small set, not whole libraries: the 40 to 60 meanings in the catalog ("Buttons a person names by their look": menu, more, close, chevron, back, add, remove, edit, delete, search, filter, sort, settings, refresh, download, upload, share, print, copy, info, help, warning, error, success, bell, user, home, calendar, eye, star, heart, drag, play, pause, maximize, minimize), each drawn by two or three permissive libraries (Material, Fluent, Lucide or Tabler), so a match does not depend on one style. A few hundred small pictures; tens of kilobytes.
- **Name maps:** for each meaning, the names each library uses (Material `more_vert`, Font Awesome `fa-ellipsis-vertical`, Bootstrap `bi-three-dots-vertical`, Lucide `ellipsis-vertical`, Pega `pi-more`, SLDS `utility:threedots_vertical`). Names are clue 2 in the catalog's order, before attributes and pictures.
- **On by default,** as Dan said: the picture match runs only when glyph, icon name and attributes found nothing, and only on the candidates left.

## Platform packs, switched on by what the page shows

A pack is a set of type definitions, name prefixes and icon names for one platform, built on the catalog. A page is recognised by markers in its markup (to confirm on real pages; Pega's are from pickleball, which ran on Pega):

| Platform | Markers (any two) | What its pack adds |
| --- | --- | --- |
| Pega (UI-Kit, Cosmos) | `data-node-id`, `node_name`, `string_type="field"`, `pz`/`py`/`px` class and id prefixes, the `pi` icon font | prefixes `px py pz` dropped from names; read-only fields (`dataLabelForRead`); its layouts as Sections; `pi-*` icons |
| Pega Constellation | Constellation's own custom elements and its design-system classes (to collect) | its components as types |
| Salesforce Lightning | `slds-` classes, `lightning-*` custom elements | `slds-` names; `utility:` icon names; record fields as Fields |
| Angular Material | `mat-` and `mdc-` tags and classes | `mat-cell`, `mat-row`, `mat-select` as types (the catalog's custom-tag rule) |
| MUI (React Material) | `Mui` class prefixes | its DataGrid as a Table |
| Ant Design | `ant-` classes | `ant-table`, `ant-select` |
| SAP UI5 / Fiori | `sapM`, `sapUi` classes, `data-sap-ui` | its tables and value help |
| ServiceNow (Next Experience) | `now-` custom elements | its lists and forms |
| Oracle JET | `oj-` custom elements | its tables and inputs |
| Microsoft Dynamics 365 / Power Apps | Fluent classes, `data-id` attributes | its grids and forms |
| Workday | `data-automation-id` | names from `data-automation-id` |
| AG Grid, Kendo UI, DevExpress | `ag-`, `k-`, `dx-` classes | their grids' header filters, sort and paging as the catalog's types |
| Bootstrap | `btn`, `navbar`, `form-control`, `alert-danger` / `-warning` / `-info` | banners' severity from `alert-*` |

How it is used: the check runs once per page (a few class and tag lookups), the run log says which packs it switched on, a project can pin packs on or off on the master block, and a pack is an ordinary set of definitions (overridable, removable, resettable like everything else). This is the automatic start of an app's profile (item 10): the profile builder begins from the packs the page matches, and records only what the app does differently.

## Sources

- Material Symbols guide, Google for Developers (Apache-2.0).
- Font Awesome Free licence (fontawesome.com/license/free).
- Salesforce Lightning Design System, `LICENSE-icons-images.txt` (CC BY-ND 4.0).
- Remix Icon package notes and Fedora bug 2390280 (licence change, January 2026).
- Fluent 2 iconography (system icons MIT); `@carbon/icons` on npm (Apache-2.0); Lucide licence (ISC).
- Pega Academy, "Adding a new icon font" and Pega docs "Adding an icon to a control" (`py-icons`, `pi pi-<name>`).

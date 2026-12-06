# search-core

The search core, decoupled (Dan, 2026-12-06 14:46). It knows nothing about snapshots, logs or
screens. Four generic inputs, each item with its own pointer:

- text: lines (`searchText`);
- tree: nodes with text, attributes and children (`searchTree`, `treeItems`);
- sequence: timestamped entries, for timelines and ranges (`searchSequence`, `range`);
- image: pixels with optional regions (`findInImage`, `cropImg`).

Queries: plain words match a flat view (lower case, accents and punctuation folded, as a
substring: `error` finds `TimeoutError`); `"double quotes"` keep case; `'single quotes'` ignore case;
`/regex/` runs on the raw text. Hits are coarse (pointer, kind, a few words), the same context in a
row folded. Adapters in `src/search` (and the log tools in `src/record-tools`) turn each source into
these inputs.

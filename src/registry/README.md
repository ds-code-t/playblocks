# registry

Every operation is defined once (`defineOp`) with a parameter schema and tags on four axes (input tier, view, availability, side effects). Surfaces (`SURFACES`, `surface()`) filter the registry; human-mode surfaces fix the mode. `invoke` validates input and returns the reply envelope `{ ok, op, ms, items, next, trunc, err }` and applies `fields`, `where`, `limit`/`next`, and `budget`.

`definitions.ts` holds the shape of the one registry of definitions: an entry is a key, a kind, what it is (`about`), an example and where it is defined; `DEF_KINDS` lists the kinds with their own explanation, `opEntry` makes an operation's entry (its summary, and its example or its call shape), and `unexplained` lists shipped entries missing either. The steps module gathers the entries (`src/steps/defs.ts`).

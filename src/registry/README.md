# registry

Every operation is defined once (`defineOp`) with a parameter schema and tags on four axes (input tier, view, availability, side effects). Surfaces (`SURFACES`, `surface()`) filter the registry; human-mode surfaces fix the mode. `invoke` validates input and returns the reply envelope `{ ok, op, ms, items, next, trunc, err }` and applies `fields`, `where`, `limit`/`next`, and `budget`.

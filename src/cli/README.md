# cli

The `playblocks` command. Operation `a.b` runs as `playblocks a b`; flags map to parameters. Every reply is one JSON envelope line (`--pretty` to indent).

Global flags: `--surface` (or `PLAYBLOCKS_SURFACE`), `--mode human|full`, `--verbose`, `--fields a,b`, `--where k=v,k~text`, `--limit n`, `--next cursor`, `--budget chars`, `--input <json>`.

Ops: `ops [prefix] [--for surface]`, `run <op> --input <json>`, `doctor`.

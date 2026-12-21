# cli

The `playblocks` command. Operation `x.y` runs as `playblocks x y`; flags map to parameters. Every reply is one JSON envelope line (`--pretty` to indent).

Global flags: `--surface` (or `PLAYBLOCKS_SURFACE`), `--mode human|full`, `--verbose`, `--fields a,b`, `--where k=v,k~text`, `--limit n`, `--next cursor`, `--budget chars`, `--input <json>`, `--as person|agent` (who is calling). Where an operation has a parameter of the same name, that flag is the operation's (`shots get img:<id> --as file`, `audit --mode snapshot`, `watch --limit 5`): `ops <operation>` lists its parameters. The switches (`--verbose`, `--pretty`, `--lines`, `--progress`) are always the command line's. `run` and `batch` call an operation as its own name does, in the mode the caller asked for.

Ops: `ops [prefix] [--for surface]`, `run <op> --input <json>`, `doctor`.

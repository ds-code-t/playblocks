# mcp

`playblocks mcp [--human]` runs an MCP server on stdio (JSON-RPC 2.0, no SDK). Tools are the registry filtered by the MCP surface (`mcp` or `mcp-human`); tool names replace dots with underscores (`session_start`, `snap`, `act`). Parameters are JSON Schema; read options (`fields`, `where`, `limit`, `next`, `budget`) are accepted as extra arguments. Every result is the JSON envelope. `tools/call` accepts an optional `encoding: "lines"` argument (documented once on `tools/list`, not on each tool) that returns the envelope in the CLI's key=value form. JSON stays the default. Sessions live in the MCP process.

Client config example: `{ "command": "npx", "args": ["playblocks", "mcp"] }`.

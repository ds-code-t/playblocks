# mcp

`playblocks mcp [--human]` runs an MCP server on stdio (JSON-RPC 2.0, no SDK). Tools are the registry filtered by the MCP surface (`mcp` or `mcp-human`); tool names replace dots with underscores (`session_start`, `snap`, `act`). Parameters are JSON Schema; read options (`fields`, `where`, `limit`, `next`, `budget`) are accepted as extra arguments. Every result is the JSON envelope. Sessions live inside the MCP process.

Client config example: `{ "command": "npx", "args": ["playblocks", "mcp"] }`.

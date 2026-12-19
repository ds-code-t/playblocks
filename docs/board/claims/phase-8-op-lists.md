chat: build-c-1219
since: 2026-12-19T06:50:58Z
touches: phase 8's first part: the lists of operation names in src/mcp/server.ts (CORE_TOOLS, PERSON_TOOLS, the core-tools line of MCP_INSTRUCTIONS) and src/cli/ops.ts (OP_GROUPS) come from each operation's own definition (src/registry defineOp tags); every module's defineOp calls gain their group

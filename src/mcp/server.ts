// MCP server over stdio (JSON-RPC 2.0, one message per line). A thin surface:
// tools are registry operations filtered by the MCP surface; replies are envelopes.
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import {
  type Envelope,
  invoke,
  type OpDef,
  type Params,
  type Registry,
  SURFACES,
  type Surface,
  tagString,
} from '../registry/index.ts';

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export const toolName = (op: string) => op.replace(/\./g, '_');

/** JSON Schema for an op's parameters. */
export function inputSchema(params: Params = {}): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [k, p] of Object.entries(params)) {
    const base =
      p.type === 'strings'
        ? { type: 'array', items: { type: 'string' } }
        : p.type === 'json'
          ? {}
          : { type: p.type === 'number' ? 'number' : p.type === 'boolean' ? 'boolean' : 'string' };
    properties[k] = {
      ...base,
      ...(p.desc ? { description: p.desc } : {}),
      ...(p.enum ? { enum: p.enum } : {}),
    };
    if (p.required) required.push(k);
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}) };
}

export function toolList(
  reg: Registry,
  s: Surface,
): { name: string; description: string; inputSchema: Record<string, unknown> }[] {
  return reg.list(s).map((op: OpDef) => ({
    name: toolName(op.name),
    description: `${op.summary} [${tagString(op)}]`,
    inputSchema: inputSchema(op.params),
    annotations: { readOnlyHint: op.tags.effect === 'read' },
  }));
}

const READ_OPTS = ['fields', 'where', 'limit', 'next', 'budget'] as const;

export interface McpOptions {
  registry: Registry;
  human?: boolean;
  cwd?: string;
  services?: Record<string, unknown>;
  input?: Readable;
  output?: Writable;
  /** Run session ops in another process (the local hub) instead of here. */
  forward?: (op: string, input: Record<string, unknown>, opts: Record<string, unknown>) => Promise<Envelope>;
}

/** Serve MCP on stdin/stdout until stdin closes. */
export async function serveMcp(o: McpOptions): Promise<void> {
  const surface = o.human ? SURFACES.mcpHuman : SURFACES.mcp;
  const out = o.output ?? process.stdout;
  const send = (msg: unknown) => out.write(JSON.stringify(msg) + '\n');
  const byTool = new Map(o.registry.list(surface).map((op) => [toolName(op.name), op.name]));
  const rl = createInterface({ input: o.input ?? process.stdin });
  const pending: Promise<void>[] = [];
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg: { id?: number | string; method?: string; params?: Record<string, any> };
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
      continue;
    }
    const reply = (result: unknown) => send({ jsonrpc: '2.0', id: msg.id, result });
    const fail = (code: number, message: string) =>
      send({ jsonrpc: '2.0', id: msg.id, error: { code, message } });
    switch (msg.method) {
      case 'initialize': {
        const asked = msg.params?.protocolVersion;
        reply({
          protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'playblocks', version: '0.0.0' },
          instructions:
            'PlayBlocks tools. Start with session_start or open, then snap for an outline with refs (n12). find/act/reveal accept refs or descriptions like the "Save" Button. Replies are JSON envelopes {ok, items, err}.',
        });
        break;
      }
      case 'ping':
        reply({});
        break;
      case 'tools/list':
        reply({ tools: toolList(o.registry, surface) });
        break;
      case 'tools/call': {
        const name = String(msg.params?.name ?? '');
        const op = byTool.get(name);
        const args = { ...(msg.params?.arguments ?? {}) } as Record<string, unknown>;
        const readOpts: Record<string, unknown> = {};
        for (const k of READ_OPTS) {
          if (k in args && !(o.registry.has(op ?? '') && k in (o.registry.get(op!).params ?? {}))) {
            readOpts[k] = args[k];
            delete args[k];
          }
        }
        const run = (async () => {
          const env = op
            ? o.forward && o.registry.get(op).host === 'session'
              ? await o.forward(op, args, { ...readOpts, surface: surface.name })
              : await invoke(o.registry, op, args, {
                  ...readOpts,
                  surface,
                  cwd: o.cwd ?? process.cwd(),
                  services: { ...o.services, registry: o.registry, surface },
                })
            : {
                ok: false,
                op: name,
                ms: 0,
                err: { code: 'E_UNKNOWN_OP', msg: `unknown tool ${name}`, retry: false },
              };
          reply({ content: [{ type: 'text', text: JSON.stringify(env) }], isError: !env.ok });
        })();
        pending.push(run);
        break;
      }
      default:
        if (msg.id !== undefined) fail(-32601, `method not found: ${msg.method}`);
    }
  }
  await Promise.all(pending);
}

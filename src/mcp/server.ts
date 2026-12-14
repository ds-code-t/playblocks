// MCP server over stdio (JSON-RPC 2.0, one message per line). A thin surface:
// tools are registry operations filtered by the MCP surface; replies are envelopes.
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import {
  asLines,
  type Envelope,
  invoke,
  noteTrialCall,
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

/**
 * The tools listed by default (Dan, 2026-12-03, locked: an efficient listing for agents): the
 * ones an agent working in a project uses most, about a quarter of the catalog and of its tokens.
 * Every other operation is still there: `ops` lists them (by prefix, with params when verbose) and
 * `op` runs any of them by name. PLAYBLOCKS_MCP_TOOLS=all lists every operation as its own tool.
 */
export const CORE_TOOLS = new Set([
  // the page
  'session.start',
  'session.list',
  'session.stop',
  'open',
  'snap',
  'snap.diff',
  'find',
  'act',
  'reveal',
  'step',
  'wait',
  'screenshot',
  // what happened
  'watch',
  'network',
  'logs',
  'diagnose',
  'vitals',
  'cdp',
  'eval',
  // looking: cut the log down first (G89), one search, three tiers, then the log ladder
  'log.cut',
  'search.find',
  'search.narrow',
  'search.exact',
  'runs.summary',
  'runs.cause',
  'log.find',
  'log.get',
  'log.patterns',
  'runs.diff',
  // tests and runs
  'test',
  'runs.log',
  'records.errors',
  'check',
  'parse',
  'resolve',
  'fields.suggest',
  'frozen.steps',
  // the project
  'spec.list',
  'spec.open',
  'spec.save',
  'flows.map',
  'data.tree',
  'keys.list',
  'phrases',
  'doctor',
  'agents.guide',
  // talking with the person
  'chat.send',
  'chat.wait',
  'chat.read',
  'ask',
  // ask's answer and every other hand-off arrive as events (round 8, R8-14)
  'events.wait',
  'point',
  'guide.place',
  'guide.walkthrough',
  'wb.open',
  'wb.state',
  // the catalog
  'ops',
  'batch',
]);

/** The generic tool: run any operation by name. */
const OP_TOOL = {
  name: 'op',
  description:
    'Run any PlayBlocks operation by name, including ones not listed as tools: {"name": "keys.rename", "input": {...}}. Find them with the ops tool (a prefix narrows it; verbose adds params).',
  inputSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'the operation, e.g. records.open' },
      input: { type: 'object', description: "the operation's input" },
    },
    required: ['name'],
  },
  annotations: { readOnlyHint: false },
};

export function toolList(
  reg: Registry,
  s: Surface,
  mode: 'core' | 'all' = 'all',
): { name: string; description: string; inputSchema: Record<string, unknown> }[] {
  const ops = reg.list(s).filter((op) => mode === 'all' || CORE_TOOLS.has(op.name));
  const tools = ops.map((op: OpDef) => ({
    name: toolName(op.name),
    description: `${op.summary} [${tagString(op)}]`,
    inputSchema: inputSchema(op.params),
    annotations: { readOnlyHint: op.tags.effect === 'read' },
  }));
  return mode === 'core' ? [...tools, OP_TOOL] : tools;
}

const READ_OPTS = ['fields', 'where', 'limit', 'next', 'budget'] as const;

export interface McpOptions {
  registry: Registry;
  human?: boolean;
  /** An agent playing the person: human-mode tools, and its input counts as the person's. */
  person?: boolean;
  cwd?: string;
  services?: Record<string, unknown>;
  input?: Readable;
  output?: Writable;
  /** core (default): the most used tools plus `op`; all: every operation as its own tool. */
  tools?: 'core' | 'all';
  /** Run session ops in another process (the local hub) instead of here. */
  forward?: (op: string, input: Record<string, unknown>, opts: Record<string, unknown>) => Promise<Envelope>;
}

/** What an agent reads first: how to work, in the fewest words that get it right. */
export const MCP_INSTRUCTIONS = [
  'PlayBlocks: Playwright tests written as plain sentences (pb("click the \\"Save\\" Button")), with a Workbench for people.',
  'Page: open (or session_start) a URL, then snap for an outline with refs (n12); find, act and reveal take a ref or a description like the "Save" Button; step runs a whole sentence.',
  'What happened: watch (console, network, errors, page issues such as CORS, dialogs, DOM mutations and input as one stream), network, logs, diagnose; vitals for load timings and Web Vitals; audit for a Lighthouse report (scores and what to fix; 10 to 30 s); cdp and eval for anything lower level.',
  'How to look: start with search_find "<words>" (every log, deep log, what was on screen, snapshot and picture text at once; counts and pointers), then search_narrow inside a pointer, then search_exact with the source\'s own matcher. For a failed test, runs_summary then its next: line. Never read raw files first; use your own tools only after a pointer has isolated something.',
  'Tests: test runs specs (rows, project, headed); runs_log shows each step with resolved values; records_errors lists failures with kinds (not-found, not-visible, not-enabled, covered, timed-out).',
  'Project: spec_list/spec_open/spec_save read and write specs; parse checks a sentence; phrases lists the grammar; flows_map shows tests and flows; data_tree and keys_list the data; doctor checks the setup.',
  'The person: chat_send/chat_wait/chat_read talk in the Workbench chat; ask asks a question with choices; point and guide_walkthrough show them where on the page; wb_open and wb_state open and read the Workbench.',
  'New here? agents_guide gives the first page (what PlayBlocks is, the Workbench boundary, the first tool for each task); agents_guide <chapter> gives a chapter.',
  'More: ops lists every operation (ops with a prefix, verbose for params); op runs any of them by name. Replies are JSON envelopes {ok, items, err: {code, msg, cause}}; read err.cause first.',
  'Compact replies: tools/call may pass encoding "lines" (the same key=value form as the CLI --lines). JSON is the default. tools/list documents that argument once.',
].join('\n');

/** Serve MCP on stdin/stdout until stdin closes. */
export async function serveMcp(o: McpOptions): Promise<void> {
  // --person: an agent playing the person in a trial (human-mode tools, its input the person's).
  const surface = o.human || o.person ? SURFACES.mcpHuman : SURFACES.mcp;
  const out = o.output ?? process.stdout;
  const send = (msg: unknown) => out.write(JSON.stringify(msg) + '\n');
  const byTool = new Map(o.registry.list(surface).map((op) => [toolName(op.name), op.name]));
  // Every operation by tool name, to tell "not in this tier" from "no such tool" (R8-14).
  const anyTool = new Map(o.registry.list().map((op) => [toolName(op.name), op.name]));
  const mode = (o.tools ?? process.env.PLAYBLOCKS_MCP_TOOLS) === 'all' ? 'all' : 'core';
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
          instructions: MCP_INSTRUCTIONS,
        });
        break;
      }
      case 'ping':
        reply({});
        break;
      case 'tools/list':
        reply({
          tools: toolList(o.registry, surface, mode),
          // Once, not on each tool (A7): encoding "lines" on tools/call returns key=value lines.
          encoding:
            'Optional on tools/call: encoding "lines" returns the envelope as key=value lines (the CLI --lines form). JSON is the default.',
        });
        break;
      case 'tools/call': {
        let name = String(msg.params?.name ?? '');
        let args = { ...(msg.params?.arguments ?? {}) } as Record<string, unknown>;
        const encoding = msg.params?.encoding ?? args.encoding;
        if (encoding !== undefined && encoding !== 'json' && encoding !== 'lines') {
          fail(-32602, 'encoding must be "json" or "lines"');
          break;
        }
        delete args.encoding;
        // The generic tool runs an operation by its name (dots or underscores).
        if (name === 'op') {
          const n = String(args.name ?? '');
          name = byTool.has(n) ? n : toolName(n);
          args = { ...((args.input as Record<string, unknown>) ?? {}) };
        }
        const op = byTool.get(name);
        const readOpts: Record<string, unknown> = {};
        for (const k of READ_OPTS) {
          if (k in args && !(o.registry.has(op ?? '') && k in (o.registry.get(op!).params ?? {}))) {
            readOpts[k] = args[k];
            delete args[k];
          }
        }
        const t0 = Date.now();
        const run = (async () => {
          const env = op
            ? o.forward && o.registry.get(op).host === 'session'
              ? await o.forward(op, args, {
                  ...readOpts,
                  surface: surface.name,
                  ...(o.person ? { actor: 'person' } : {}),
                })
              : await invoke(o.registry, op, args, {
                  ...readOpts,
                  ...(o.person ? { actor: 'person' as const } : {}),
                  surface,
                  cwd: o.cwd ?? process.cwd(),
                  services: { ...o.services, registry: o.registry, surface },
                })
            : anyTool.has(name)
              ? {
                  ok: false,
                  op: anyTool.get(name)!,
                  ms: 0,
                  err: {
                    code: 'E_TIER',
                    msg: `${anyTool.get(name)} is not one of the ${surface.mode}-mode tools`,
                    cause: 'a person cannot do this; the agent can, through the MCP server without --human',
                    retry: false,
                  },
                }
              : {
                  ok: false,
                  op: name,
                  ms: 0,
                  err: { code: 'E_UNKNOWN_OP', msg: `unknown tool ${name}`, retry: false },
                };
          const text = encoding === 'lines' ? asLines(env as Envelope) : JSON.stringify(env);
          reply({ content: [{ type: 'text', text }], isError: !env.ok });
          // An agent field trial in this project logs every call (Phase 63).
          noteTrialCall(o.cwd ?? process.cwd(), {
            at: t0,
            op: env.op,
            surface: surface.name,
            actor: o.person ? 'person' : 'agent',
            ms: Date.now() - t0,
            bytes: text.length,
            ok: env.ok,
            ...(env.err ? { err: { code: env.err.code, msg: env.err.msg } } : {}),
            call: `${name} ${JSON.stringify(args)}`,
          });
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

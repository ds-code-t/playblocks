// MCP server over stdio (JSON-RPC 2.0, one message per line). A thin surface:
// tools are registry operations filtered by the MCP surface; replies are envelopes.
import { request } from 'node:http';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { attachAttention } from '../agent/index.ts';
import {
  asLines,
  type Envelope,
  inHost,
  invoke,
  noteTrialCall,
  type OpDef,
  type Params,
  type ProgressNote,
  type Registry,
  SURFACES,
  type Surface,
  tagString,
  toErrorInfo,
} from '../registry/index.ts';

export const PROTOCOL_VERSIONS = ['2026-07-28', '2025-06-18', '2025-03-26', '2024-11-05'];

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
 * The tools listed by default are the operations that say so (`listed` in their definition): the few an
 * agent uses on almost every task, and on the human-mode surface (`mcp --human`, an agent in the
 * person's place) also what `ask` needs, since its answer arrives as an event. The tool list stays in
 * the agent's context for the whole session, so it is kept short; every other operation is one lookup
 * away. The initialize instructions say how: `ops` lists the groups (sent with them), `ops <group>`
 * one group's operations, `ops <operation>` its parameters, and `op` runs it.
 * PLAYBLOCKS_MCP_TOOLS=all lists every operation as its own tool.
 */
const listedHere = (op: OpDef, person: boolean): boolean =>
  op.listed?.on === 'core' || (person && op.listed?.on === 'person');

/** The generic tool: run any operation by name. */
const OP_TOOL = {
  name: 'op',
  description:
    'Run any PlayBlocks operation by name, including ones not listed as tools: {"name": "keys.rename", "input": {...}}. Find it first: ops <group> lists a group (the groups are in the instructions), ops <operation> shows its parameters.',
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
  const person = s.name === SURFACES.mcpHuman.name;
  const ops = reg.list(s).filter((op) => mode === 'all' || listedHere(op, person));
  const tools = ops.map((op: OpDef) => ({
    name: toolName(op.name),
    description: `${op.summary} [${tagString(op)}]`,
    inputSchema: inputSchema(op.params),
    annotations: { readOnlyHint: op.tags.effect === 'read' },
  }));
  return mode === 'core' ? [...tools, OP_TOOL] : tools;
}

const READ_OPTS = ['fields', 'where', 'limit', 'next', 'budget'] as const;

interface McpOptions {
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
  forward?: (
    op: string,
    input: Record<string, unknown>,
    opts: Record<string, unknown>,
    extra?: { signal?: AbortSignal; onProgress?: (note: ProgressNote) => void },
  ) => Promise<Envelope>;
}

interface ListenFilter {
  topics?: string[];
  types?: string[];
  run?: string;
  session?: string;
}

const stringsOf = (v: unknown): string[] | undefined => {
  if (v === undefined || v === null) return undefined;
  const xs = (Array.isArray(v) ? v : [v]).map(String).filter(Boolean);
  return xs.length ? xs : undefined;
};

/**
 * What an agent reads first: how to work, in the fewest words that get it right. `@core` is the line
 * that names the core tools, each with its own clause from its definition (`listed.says`).
 */
const MCP_INSTRUCTIONS = [
  'PlayBlocks: Playwright tests written as plain sentences (pb("click the \\"Save\\" Button")), with a Workbench for people.',
  '@core',
  'Everything else is one lookup away, in groups (below): call ops <group> to list that group\'s operations, ops <operation> for its parameters, then op {"name": "...", "input": {...}} to run it. Look up before guessing a name. New here? op agents.guide gives the first page.',
  'Smaller replies: snap --under <ref, fp:... or a thing like the "Orders" Table> or --roles button,link returns only that part of the page, --fp none leaves the fingerprints off.',
  'Replies are JSON envelopes {ok, items, err: {code, msg, cause}}; read err.cause first. tools/call may pass encoding "lines" for the key=value form. A long call can include _meta.progressToken; notifications/cancelled stops it and leaves the session open; subscriptions/listen opts this connection in to hub events; if one is missed, watch --since (the page) or events_wait (the person, with the Workbench) reads it.',
];

/** The core tools' line: each core tool that has a clause, in its rank. */
function coreLine(reg: Registry, s: Surface): string {
  const core = reg
    .list(s)
    .filter((op) => op.listed?.on === 'core' && op.listed.says)
    .sort((a, b) => (a.listed!.rank ?? 0) - (b.listed!.rank ?? 0))
    .map((op) => `${toolName(op.name)} ${op.listed!.says}`);
  return `Core tools (listed): ${core.join(', ')}.`;
}

const instructions = (reg: Registry, s: Surface): string =>
  MCP_INSTRUCTIONS.map((l) => (l === '@core' ? coreLine(reg, s) : l)).join('\n');

/** The instructions sent at initialize: the text above and the group index, from the `ops` operation. */
async function connectInstructions(reg: Registry, s: Surface): Promise<string> {
  const first = instructions(reg, s);
  if (!reg.has('ops')) return first;
  const env = await invoke(reg, 'ops', {}, { surface: s, cwd: process.cwd() }).catch(() => undefined);
  const groups = (env?.items ?? []) as { group?: string; summary?: string; count?: number }[];
  const lines = groups
    .filter((g) => g.group)
    .map((g) => `- ${g.group} (${g.count ?? '?'}): ${g.summary ?? ''}`);
  // The grammar's version code: read grammar_card once, keep it, and read it
  // again only when this code changes.
  let grammar = '';
  if (reg.has('grammar.card')) {
    const card = await invoke(reg, 'grammar.card', { since: '-' }, { surface: s, cwd: process.cwd() }).catch(
      () => undefined,
    );
    const v = (card?.items as { version?: string }[] | undefined)?.[0]?.version;
    if (v)
      grammar = `\nGrammar: version ${v}. grammar_card gives the whole step language; keep it and read it again only when this version changes. grammar_suggest turns rough words into the exact ones.`;
  }
  // What the person sees: the window's snapshot, for when it matters, not by default.
  if (reg.has('wb.snap'))
    grammar += `\nWhat the person sees: wb_snap gives the Workbench window in tagged parts, for when it matters exactly what they see (above all when you and they are confused about a screen), for debugging PlayBlocks, or when they ask; not for routine reads (wb_state). Read its counter first: wb_snap --since <counter> says "same" in a few bytes.`;
  return lines.length ? `${first}${grammar}\nGroups:\n${lines.join('\n')}` : `${first}${grammar}`;
}

/** Serve MCP on stdin/stdout until stdin closes. */
export async function serveMcp(o: McpOptions): Promise<void> {
  // --person: an agent playing the person in a trial (human-mode tools, its input the person's).
  const surface = o.human || o.person ? SURFACES.mcpHuman : SURFACES.mcp;
  const out = o.output ?? process.stdout;
  let gone = false;
  const send = (msg: unknown) => {
    if (!gone) out.write(JSON.stringify(msg) + '\n');
  };
  const byTool = new Map(o.registry.list(surface).map((op) => [toolName(op.name), op.name]));
  // Every operation by tool name, to tell "not in this tier" from "no such tool".
  const anyTool = new Map(o.registry.list().map((op) => [toolName(op.name), op.name]));
  const mode = (o.tools ?? process.env.PLAYBLOCKS_MCP_TOOLS) === 'all' ? 'all' : 'core';
  const rl = createInterface({ input: o.input ?? process.stdin });
  const pending: Promise<void>[] = [];
  const inflight = new Map<number | string, { ac: AbortController; done: boolean; last: number }>();
  // The client went away before a reply reached it: nobody is left to answer, so what still runs is
  // stopped, and the session ends as it does when the client closes its input.
  out.on('error', () => {
    gone = true;
    for (const f of inflight.values()) f.ac.abort();
    rl.close();
  });
  let filter: ListenFilter | null = null;
  let protocol = '';
  let specListen: number | string | undefined;
  let cursor = 0;
  let stopHub: (() => void) | undefined;
  let sse: { destroy(): void } | undefined;
  const matchEvent = (e: { topic?: unknown; type?: unknown; run?: unknown; session?: unknown }) => {
    if (!filter) return false;
    if (filter.topics?.length && !filter.topics.includes(String(e.topic))) return false;
    if (filter.types?.length && !filter.types.includes(String(e.type))) return false;
    if (filter.run !== undefined && e.run !== filter.run) return false;
    if (filter.session !== undefined && e.session !== filter.session) return false;
    return true;
  };
  const deliver = (e: Record<string, unknown>) => {
    if (typeof e.seq === 'number') cursor = Math.max(cursor, e.seq);
    if (!matchEvent(e)) return;
    send({
      jsonrpc: '2.0',
      method: 'notifications/playblocks/event',
      params:
        specListen === undefined
          ? e
          : { ...e, _meta: { 'io.modelcontextprotocol/subscriptionId': specListen } },
    });
  };
  const attach = (): number => {
    if (stopHub || sse) return cursor;
    const hub = o.services?.hub as
      | { cursor: number; listen(fn: (e: Record<string, unknown>) => void): () => void }
      | undefined;
    if (hub) {
      cursor = hub.cursor;
      stopHub = hub.listen(deliver);
      return cursor;
    }
    const info = o.services?.hostInfo as { port: number; token: string } | undefined;
    if (!info) return cursor;
    const req = request(
      { host: '127.0.0.1', port: info.port, path: '/events', headers: { 'x-pb-token': info.token } },
      (resp) => {
        let buf = '';
        resp.on('data', (c) => {
          buf += c;
          let i = buf.indexOf('\n\n');
          while (i >= 0) {
            const frame = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const data = frame
              .split('\n')
              .filter((l) => l.startsWith('data:'))
              .map((l) => l.slice(5).trim())
              .join('\n');
            if (data)
              try {
                deliver(JSON.parse(data) as Record<string, unknown>);
              } catch {
                /* a frame that is not JSON is not an event */
              }
            i = buf.indexOf('\n\n');
          }
        });
      },
    );
    req.on('error', () => {});
    req.end();
    sse = req;
    return cursor;
  };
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
        protocol = PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
        reply({
          protocolVersion: protocol,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'playblocks', version: '0.0.0' },
          instructions: await connectInstructions(o.registry, surface),
        });
        break;
      }
      case 'ping':
        reply({});
        break;
      case 'tools/list':
        reply({
          tools: toolList(o.registry, surface, mode),
          // Once, not on each tool: encoding "lines" on tools/call returns key=value lines.
          encoding:
            'Optional on tools/call: encoding "lines" returns the envelope as key=value lines (the CLI --lines form). JSON is the default.',
        });
        break;
      case 'tools/call': {
        if (msg.id === undefined) {
          fail(-32600, 'tools/call needs an id');
          break;
        }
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
        const rawToken = msg.params?._meta?.progressToken;
        const token = typeof rawToken === 'string' || typeof rawToken === 'number' ? rawToken : undefined;
        const ac = new AbortController();
        const flight = { ac, done: false, last: 0 };
        const id = msg.id;
        inflight.set(id, flight);
        const onProgress =
          token === undefined
            ? undefined
            : (p: ProgressNote) => {
                if (flight.done) return;
                const progress = p.progress > flight.last ? p.progress : flight.last + 1;
                flight.last = progress;
                send({
                  jsonrpc: '2.0',
                  method: 'notifications/progress',
                  params: {
                    progressToken: token,
                    progress,
                    ...(p.total !== undefined ? { total: p.total } : {}),
                    ...(p.message ? { message: p.message } : {}),
                  },
                });
              };
        const t0 = Date.now();
        const run = (async () => {
          let env: Envelope;
          try {
            env = op
              ? o.forward && inHost(o.registry.get(op), args)
                ? await o.forward(
                    op,
                    args,
                    {
                      ...readOpts,
                      surface: surface.name,
                      ...(o.person ? { actor: 'person' } : {}),
                    },
                    { signal: ac.signal, onProgress },
                  )
                : await invoke(o.registry, op, args, {
                    ...readOpts,
                    ...(o.person ? { actor: 'person' as const } : {}),
                    surface,
                    cwd: o.cwd ?? process.cwd(),
                    services: { ...o.services, registry: o.registry, surface },
                    signal: ac.signal,
                    progress: onProgress,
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
          } catch (e) {
            env = { ok: false, op: op ?? name, ms: 0, err: toErrorInfo(e) };
          }
          // The host attaches breadcrumbs when the call was forwarded. A local session call does it here.
          if (op && o.services && !(o.forward && inHost(o.registry.get(op), args)))
            attachAttention(env, o.services, { ...readOpts, cwd: o.cwd }, args);
          // A cancelled request gets no response (the notification already stopped it).
          if (flight.done || ac.signal.aborted) return;
          const text = encoding === 'lines' ? asLines(env) : JSON.stringify(env);
          reply({ content: [{ type: 'text', text }], isError: !env.ok });
          // An agent field trial in this project logs every call.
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
        })().finally(() => {
          flight.done = true;
          inflight.delete(id);
        });
        pending.push(run);
        break;
      }
      case 'notifications/cancelled': {
        const requestId = msg.params?.requestId as number | string | undefined;
        const flight = requestId === undefined ? undefined : inflight.get(requestId);
        if (flight) {
          flight.done = true;
          flight.ac.abort();
        }
        break;
      }
      case 'subscriptions/listen': {
        filter = {
          topics: stringsOf(msg.params?.topics ?? msg.params?.topic),
          types: stringsOf(msg.params?.types ?? msg.params?.type),
          ...(msg.params?.run !== undefined ? { run: String(msg.params.run) } : {}),
          ...(msg.params?.session !== undefined ? { session: String(msg.params.session) } : {}),
        };
        const notes = msg.params?.notifications;
        // In this protocol version the filter is acknowledged first, and the request is answered when
        // the stream ends.
        if (protocol === '2026-07-28' && notes && typeof notes === 'object' && msg.id !== undefined) {
          const askedNotes = notes as Record<string, unknown>;
          const honoured: Record<string, unknown> = {};
          if (askedNotes.toolsListChanged === true) honoured.toolsListChanged = true;
          specListen = msg.id;
          send({
            jsonrpc: '2.0',
            method: 'notifications/subscriptions/acknowledged',
            params: {
              _meta: { 'io.modelcontextprotocol/subscriptionId': msg.id },
              notifications: honoured,
            },
          });
          if (filter.topics?.length || filter.types?.length) attach();
          break;
        }
        reply({ cursor: attach() });
        break;
      }
      case 'subscriptions/unlisten':
        filter = null;
        reply({ listening: false });
        break;
      default:
        if (msg.id !== undefined) fail(-32601, `method not found: ${msg.method}`);
    }
  }
  if (specListen !== undefined)
    send({
      jsonrpc: '2.0',
      id: specListen,
      result: {
        resultType: 'complete',
        _meta: { 'io.modelcontextprotocol/subscriptionId': specListen },
      },
    });
  stopHub?.();
  sse?.destroy();
  await Promise.all(pending);
}

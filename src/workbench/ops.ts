// Workbench operations: spec files as blocks, and collaboration tools. Every tool is a
// registry operation, so agents reach it through the CLI and MCP and the person through
// the GUI. None of them is available to finished tests (no "library" tag).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { locate, revealNode, type Session, type SessionManager, sessionsOf } from '../agent/index.ts';
import { defineOp, type OpContext, type OpDef, type OpTags, PbError } from '../registry/index.ts';
import { CATALOG, type Collab, type Placement, type PlacementKind } from './collab.ts';
import { blockLabel, emitSpec, parseSpec, type SpecModel } from './spec.ts';

const SPEC_READ: OpTags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' };
const SPEC_WRITE: OpTags = { ...SPEC_READ, effect: 'write' };
// Collaboration tools talk to the person; they do not act on the page as the agent,
// so human-mode agents may use them.
const COLLAB: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'write',
};
const COLLAB_READ: OpTags = { ...COLLAB, effect: 'read' };
const sessionParam = { session: { type: 'string', desc: 'session id (default: current)' } } as const;

export function collabOf(ctx: OpContext): Collab {
  const c = ctx.services.collab as Collab | undefined;
  if (!c)
    throw new PbError('E_STATE', 'collaboration tools need the Workbench', {
      fix: 'start it with: npx playblocks workbench',
    });
  return c;
}

function specFiles(dir: string, out: string[] = [], root = dir): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.') || n === 'playblocks-results' || n === 'dist') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) specFiles(p, out, root);
    // `/` on every OS, like record paths; spec open|save accept it on Windows too.
    else if (/\.(spec|test)\.[cm]?[jt]s$/.test(n)) out.push(relative(root, p).replaceAll(sep, '/'));
  }
  return out.sort();
}

/** Whether `p` is `root` or inside it. A plain prefix test would also accept a sibling such as `root-other`. */
export function isInside(root: string, p: string): boolean {
  const rel = relative(resolve(root), resolve(p));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function safePath(cwd: string, file: string): string {
  const p = resolve(cwd, file);
  if (!isInside(cwd, p)) throw new PbError('E_INPUT', 'file must be inside the project');
  return p;
}

export const specList = defineOp({
  name: 'spec.list',
  summary: 'List spec files in the project',
  tags: SPEC_READ,
  run: (_i, ctx) => specFiles(ctx.cwd),
});

export const specOpen = defineOp({
  name: 'spec.open',
  summary: 'Open a spec file as blocks (code outside the PlayBlocks shape stays as code blocks)',
  tags: SPEC_READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    outline: { type: 'boolean', desc: 'labels only' },
  },
  run(i: { file: string; outline?: boolean }, ctx) {
    const model = parseSpec(readFileSync(safePath(ctx.cwd, i.file), 'utf8'));
    if (!i.outline) return model;
    const lines: string[] = [];
    const walk = (bs: SpecModel['blocks'], d: number) => {
      for (const b of bs) {
        lines.push(`${'  '.repeat(d)}${b.kind}: ${blockLabel(b)}`);
        if ('body' in b) walk(b.body, d + 1);
        if (b.kind === 'if' && b.else) {
          lines.push(`${'  '.repeat(d)}else`);
          walk(b.else, d + 1);
        }
      }
    };
    walk(model.blocks, 0);
    return lines;
  },
});

export const specSave = defineOp({
  name: 'spec.save',
  summary: 'Save blocks back to the spec file (unchanged blocks keep their exact text)',
  tags: SPEC_WRITE,
  params: { file: { type: 'string', required: true, pos: 0 }, model: { type: 'json', required: true } },
  run(i: { file: string; model: SpecModel }, ctx) {
    const text = emitSpec(i.model);
    const p = safePath(ctx.cwd, i.file);
    const before = existsSync(p) ? readFileSync(p, 'utf8') : '';
    writeFileSync(p, text);
    return { file: i.file, changed: before !== text, bytes: text.length };
  },
});

export const specEmit = defineOp({
  name: 'spec.emit',
  summary: 'Turn blocks into spec text without saving',
  tags: SPEC_READ,
  params: { model: { type: 'json', required: true } },
  run: (i: { model: SpecModel }) => ({ text: emitSpec(i.model) }),
});

export const specParse = defineOp({
  name: 'spec.parse',
  summary: 'Turn spec text into blocks',
  tags: SPEC_READ,
  params: { text: { type: 'string', required: true } },
  run: (i: { text: string }) => parseSpec(i.text),
});

async function sessionWithOverlay(
  ctx: OpContext,
  id?: string,
): Promise<{ s: Session; c: Collab; m: SessionManager }> {
  const m = sessionsOf(ctx);
  const c = collabOf(ctx);
  const s = m.get(id);
  if (s.page) await c.attach(s);
  return { s, c, m };
}

export const overlayInject = defineOp({
  name: 'overlay.inject',
  summary: 'Inject the in-page editor overlay (chat, steps, pointing, recording) into the session page',
  tags: { ...SPEC_WRITE, input: ['control'] },
  host: 'session',
  params: { ...sessionParam, open: { type: 'boolean', desc: 'open the panel' } },
  async run(i: { session?: string; open?: boolean }, ctx) {
    const { s, c } = await sessionWithOverlay(ctx, i.session);
    if (i.open) await c.toPage(s, { type: 'open' });
    return { session: s.id, overlay: true };
  },
});

export const chatSend = defineOp({
  name: 'chat.send',
  summary: 'Send the person a chat message (in the page, or the Workbench chat window)',
  tags: COLLAB,
  host: 'session',
  params: {
    text: { type: 'string', required: true, pos: 0 },
    file: { type: 'string', desc: 'attach a file for the person' },
    ...sessionParam,
  },
  async run(i: { text: string; file?: string; session?: string }, ctx) {
    const c = collabOf(ctx);
    const m = sessionsOf(ctx);
    if (m.sessions.size) {
      const s = m.get(i.session);
      if (s.page) await c.attach(s);
    }
    const msg = await c.say('agent', i.text, i.file ? resolve(ctx.cwd, i.file) : undefined);
    return { id: msg.id };
  },
});

export const chatWait = defineOp({
  name: 'chat.wait',
  summary: "Wait for the person's next reply (other operations keep working meanwhile)",
  tags: COLLAB_READ,
  host: 'session',
  params: { timeout: { type: 'number', default: 300_000, desc: 'ms' } },
  async run(i: { timeout: number }, ctx) {
    const c = collabOf(ctx);
    const replies = await c.waitReply(i.timeout);
    return replies.map((r) => ({ id: r.id, text: r.text }));
  },
});

export const chatRead = defineOp({
  name: 'chat.read',
  summary: 'Chat history with read receipts (--unread for person messages not yet seen by the agent)',
  tags: COLLAB_READ,
  host: 'session',
  params: { since: { type: 'string', desc: 'message id to start after' } },
  run(i: { since?: string }, ctx) {
    const c = collabOf(ctx);
    const start = i.since ? c.messages.findIndex((m) => m.id === i.since) + 1 : 0;
    return c.messages.slice(start).map((m) => ({ id: m.id, from: m.from, text: m.text, read: m.read }));
  },
});

export const ask = defineOp({
  name: 'ask',
  summary: 'Ask the person a question (choices, a text answer, or a file) and wait for the answer',
  tags: COLLAB,
  host: 'session',
  params: {
    text: { type: 'string', required: true, pos: 0 },
    choices: { type: 'strings' },
    input: { type: 'string', enum: ['text', 'file'] },
    timeout: { type: 'number', default: 300_000 },
    ...sessionParam,
  },
  async run(
    i: { text: string; choices?: string[]; input?: 'text' | 'file'; timeout: number; session?: string },
    ctx,
  ) {
    const c = collabOf(ctx);
    const m = sessionsOf(ctx);
    const s = m.sessions.size ? m.get(i.session) : undefined;
    if (s?.page) await c.attach(s);
    const answer = await c.ask(s, i.text, {
      choices: i.choices,
      input: i.input ?? (i.choices ? undefined : 'text'),
      timeout: i.timeout,
    });
    return { answer };
  },
});

export const guideCatalog = defineOp({
  name: 'guide.catalog',
  summary: 'Every page tool with its options',
  tags: COLLAB_READ,
  run: () => CATALOG,
});

interface PlaceInput {
  kind: PlacementKind;
  target?: string;
  text?: string;
  n?: number;
  items?: string[];
}

async function resolvePlacements(
  ctx: OpContext,
  s: Session,
  m: SessionManager,
  c: Collab,
  items: PlaceInput[],
): Promise<Placement[]> {
  const out: Placement[] = [];
  for (const it of items) {
    const p: Placement = { id: c.id('p'), kind: it.kind, text: it.text, n: it.n };
    if (it.items) p.items = it.items.map((t) => ({ text: t }));
    if (it.target) {
      const { snap, node } = await locate(m, s, it.target, ctx.mode);
      p.ref = node.level === 'visible' ? node.ref : (await revealNode(m, s, snap, node)).node.ref;
    }
    out.push(p);
  }
  return out;
}

export const guidePlace = defineOp({
  name: 'guide.place',
  summary:
    'Place highlights, borders, labels, arrows, spotlights, magnifiers, badges, comments, or a checklist (batch)',
  tags: COLLAB,
  host: 'session',
  params: {
    items: { type: 'json', required: true, desc: '[{kind, target?, text?, n?, items?}]' },
    replace: { type: 'boolean', desc: 'clear existing placements first' },
    ...sessionParam,
  },
  async run(i: { items: PlaceInput[] | PlaceInput; replace?: boolean; session?: string }, ctx) {
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const list = Array.isArray(i.items) ? i.items : [i.items];
    for (const it of list) {
      if (!CATALOG.some((k) => k.kind === it.kind))
        throw new PbError('E_INPUT', `unknown placement "${it.kind}"`, {
          candidates: CATALOG.map((k) => k.kind),
        });
    }
    const placed = await c.place(s, await resolvePlacements(ctx, s, m, c, list), !!i.replace);
    return placed.map((p) => ({ id: p.id, kind: p.kind, ref: p.ref, ...(p.lost ? { lost: true } : {}) }));
  },
});

export const guideClear = defineOp({
  name: 'guide.clear',
  summary: 'Remove every placement',
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const { s, c } = await sessionWithOverlay(ctx, i.session);
    await c.place(s, [], true);
    return { cleared: true };
  },
});

export const guideList = defineOp({
  name: 'guide.list',
  summary: 'List the current placements; lost: true marks one whose element left the page',
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const { c } = await sessionWithOverlay(ctx, i.session);
    return c.placements.map((p) => ({
      id: p.id,
      kind: p.kind,
      ref: p.ref,
      ...(p.lost ? { lost: true } : {}),
    }));
  },
});

export const walkthrough = defineOp({
  name: 'guide.walkthrough',
  summary:
    'Guide the person one step at a time: spotlight and comment each target, wait until they act on it',
  tags: COLLAB,
  host: 'session',
  params: {
    steps: { type: 'json', required: true, desc: '[{target, text}]' },
    timeout: { type: 'number', default: 300_000, desc: 'ms per step' },
    ...sessionParam,
  },
  async run(i: { steps: { target: string; text: string }[]; timeout: number; session?: string }, ctx) {
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const done: { n: number; target: string }[] = [];
    try {
      for (const [k, st] of i.steps.entries()) {
        const placed = await resolvePlacements(ctx, s, m, c, [
          { kind: 'spotlight', target: st.target },
          { kind: 'badge', target: st.target, n: k + 1 },
          { kind: 'comment', target: st.target, text: st.text },
        ]);
        await c.place(s, placed, true);
        await c.toPage(s, { type: 'walk', ref: placed[0].ref });
        await c.waitDid(i.timeout);
        done.push({ n: k + 1, target: st.target });
      }
    } finally {
      await c.toPage(s, { type: 'walk', ref: '' });
      await c.place(s, [], true);
    }
    return done;
  },
});

export const point = defineOp({
  name: 'point',
  summary: 'Ask the person to click an element; returns its ref, role, name, and identity',
  tags: COLLAB,
  host: 'session',
  params: {
    prompt: { type: 'string', pos: 0 },
    timeout: { type: 'number', default: 300_000 },
    ...sessionParam,
  },
  async run(i: { prompt?: string; timeout: number; session?: string }, ctx) {
    const { s, c } = await sessionWithOverlay(ctx, i.session);
    if (i.prompt) await c.say('agent', i.prompt);
    const wait = c.waitPoint(i.timeout);
    await c.toPage(s, { type: 'point' });
    return wait;
  },
});

export const demo = defineOp({
  name: 'demo',
  summary: 'Demonstrate actions visibly, step by step (highlight, label, then act)',
  tags: { ...COLLAB, input: ['human', 'control'] },
  host: 'session',
  params: {
    steps: { type: 'json', required: true, desc: '[{action, target, text?, label?}]' },
    pause: { type: 'number', default: 700, desc: 'ms to show each step before acting' },
    ...sessionParam,
  },
  async run(
    i: {
      steps: { action: string; target: string; text?: string; label?: string }[];
      pause: number;
      session?: string;
    },
    ctx,
  ) {
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const before = c.control;
    c.control = 'agent';
    await c.push(s);
    const done: string[] = [];
    try {
      for (const st of i.steps) {
        const label = st.label ?? `${st.action} ${st.target}${st.text ? ` "${st.text}"` : ''}`;
        const [hl] = await resolvePlacements(ctx, s, m, c, [{ kind: 'highlight', target: st.target }]);
        await c.place(s, [hl, { id: c.id('p'), kind: 'label', ref: hl.ref, text: label }], true);
        await new Promise((r) => setTimeout(r, i.pause));
        await m.input(s, () => s.driver.act(hl.ref!, { name: st.action as never, text: st.text }));
        done.push(label);
      }
    } finally {
      await c.place(s, [], true);
      c.control = before;
      await c.push(s);
    }
    return done;
  },
});

export const controlTake = defineOp({
  name: 'control.take',
  summary: 'Take input control (agent or person); the other watches until it is handed back',
  tags: COLLAB,
  host: 'session',
  params: { who: { type: 'string', enum: ['agent', 'person'], default: 'agent' } },
  async run(i: { who: 'agent' | 'person' }, ctx) {
    const c = collabOf(ctx);
    if (i.who === 'agent' && c.control === 'person')
      throw new PbError('E_STATE', 'the person has control', { fix: 'ask them to hand it back' });
    c.control = i.who;
    await c.push();
    return { control: c.control };
  },
});

export const controlRelease = defineOp({
  name: 'control.release',
  summary: 'Hand input control back (nobody claims it)',
  tags: COLLAB,
  host: 'session',
  async run(_i, ctx) {
    const c = collabOf(ctx);
    c.control = '';
    await c.push();
    return { control: '' };
  },
});

export const controlStatus = defineOp({
  name: 'control.status',
  summary: 'Who drives input now',
  tags: COLLAB_READ,
  host: 'session',
  run: (_i, ctx) => ({ control: collabOf(ctx).control || 'nobody' }),
});

export const recordStart = defineOp({
  name: 'record.start',
  summary:
    "Record the person's actions as reusable step sentences (or Playwright code when no sentence fits)",
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const { c } = await sessionWithOverlay(ctx, i.session);
    c.recorded.length = 0;
    c.recording = true;
    await c.push();
    return { recording: true };
  },
});

export const recordStop = defineOp({
  name: 'record.stop',
  summary: 'Stop recording and return the recorded steps',
  tags: COLLAB,
  host: 'session',
  async run(_i, ctx) {
    const c = collabOf(ctx);
    c.recording = false;
    await c.push();
    return c.recorded.map((r) => r.sentence ?? r.code);
  },
});

const GUI_ONLY: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['gui'],
  effect: 'write',
};

export const chatPerson = defineOp({
  name: 'chat.person',
  summary: 'The person sends a chat message (Workbench GUI and chat window)',
  tags: GUI_ONLY,
  host: 'session',
  params: { text: { type: 'string', required: true } },
  async run(i: { text: string }, ctx) {
    return { id: (await collabOf(ctx).say('person', i.text)).id };
  },
});

export const chatAnswer = defineOp({
  name: 'chat.answer',
  summary: 'The person answers a question card',
  tags: GUI_ONLY,
  host: 'session',
  params: { qid: { type: 'string', required: true }, value: { type: 'json', required: true } },
  async run(i: { qid: string; value: unknown }, ctx) {
    await collabOf(ctx).answer(i.qid, i.value);
    return { answered: i.qid };
  },
});

export const chatMarkRead = defineOp({
  name: 'chat.seen',
  summary: 'The person has seen these messages (read receipts)',
  tags: GUI_ONLY,
  host: 'session',
  params: { ids: { type: 'strings', required: true } },
  run(i: { ids: string[] }, ctx) {
    collabOf(ctx).markRead(i.ids);
    return { read: i.ids.length };
  },
});

export const questionsOpen = defineOp({
  name: 'chat.questions',
  summary: 'Open question cards waiting for the person',
  tags: { ...GUI_ONLY, effect: 'read' },
  host: 'session',
  run: (_i, ctx) =>
    [...collabOf(ctx).questions.values()].map(({ id, text, choices, input }) => ({
      id,
      text,
      choices,
      input,
    })),
});

export const recorded = defineOp({
  name: 'record.list',
  summary: 'Steps recorded so far',
  tags: COLLAB_READ,
  host: 'session',
  run: (_i, ctx) => collabOf(ctx).recorded,
});

export const ops: OpDef[] = [
  chatPerson,
  chatAnswer,
  chatMarkRead,
  questionsOpen,
  recorded,
  specList,
  specOpen,
  specSave,
  specEmit,
  specParse,
  overlayInject,
  chatSend,
  chatWait,
  chatRead,
  ask,
  guideCatalog,
  guidePlace,
  guideClear,
  guideList,
  walkthrough,
  point,
  demo,
  controlTake,
  controlRelease,
  controlStatus,
  recordStart,
  recordStop,
];

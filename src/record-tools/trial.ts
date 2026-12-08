// Agent field trials (Phase 63; desktop-coverage-trials, section 4 and decisions 6 to 8).
//
// An AI agent in a consumer project tries PlayBlocks the way its users will and reports back.
// `trial init` writes the kit (instructions and three scripts) into the project; `trial start`
// begins one trial: from then on every call the agent makes through the CLI or MCP is logged
// (src/registry/trial.ts). `trial report` takes the agent's own words; `trial stop` works out the
// measured part from the log and writes the report (a fixed JSON shape plus a readable page) into
// trials/<date>-<agent>-<script>/. The dashboard's Trials page compares them over time.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { defineOp, type OpDef, PbError, type TrialCall } from '../registry/index.ts';

export const SCRIPTS = ['role-play', 'every-tool', 'real-work', 'efficiency'] as const;
export type TrialScript = (typeof SCRIPTS)[number];

/** Calls that are reading about PlayBlocks rather than doing something with it. */
const ORIENTING =
  /^(ops|agents\.guide|guide\.|phrases|parse|describe\.categories|settings\.show|doctor|reserved\.list|trial\.)/;
/** A reply longer than this is wordy; a call slower than this is slow. */
export const BUDGETS = { wordyChars: 12_000, slowMs: 3_000 };

export interface TrialAnswers {
  /** Did the agent remember earlier sessions (decision 6)? */
  cold: boolean;
  /** What was missing or unclear in the guide and the replies. */
  missing?: string[];
  unclear?: string[];
  /** What could be shorter. */
  shorter?: string[];
  /** Tools or calls it wished existed, and the time each would have saved. */
  wished?: { tool: string; why?: string; savesSeconds?: number }[];
  /** Anything that felt sluggish or wasteful. */
  sluggish?: string[];
  /** How hard it was to get oriented from the pointer, 1 (easy) to 5 (lost). */
  orientation?: number;
  /** Overall, 1 (poor) to 5 (excellent). */
  score?: number;
  notes?: string;
}

export interface TrialReport {
  version: 1;
  trial: {
    id: string;
    agent: string;
    script: TrialScript;
    startedAt: string;
    endedAt?: string;
    cold?: boolean;
  };
  orientation: {
    /** Time from the start to the first call that did something (not reading about PlayBlocks). */
    msToFirstUseful: number | null;
    callsBefore: number;
    charsReadBefore: number;
    firstUseful?: string;
  };
  deadEnds: { at: number; kind: 'error' | 'retry' | 'wordy' | 'paged'; call: string; reply?: string }[];
  tools: {
    op: string;
    calls: number;
    msTotal: number;
    msAvg: number;
    charsMax: number;
    errors: number;
    slow: boolean;
    wordy: boolean;
  }[];
  channels: { roundTrips: number[]; medianMs: number | null };
  totals: { calls: number; errors: number; ms: number; chars: number; personCalls: number };
  words?: TrialAnswers;
  /** The efficiency script (batch 4, G103): each fixed task, answered right or not, and its cost. */
  tasks?: { id: string; right: boolean; calls: number; tok: number; ms: number; answer?: string }[];
  /** What was being compared (replies plain or structured, log cut used or not). */
  variant?: string;
}

/**
 * The repeatable agent trial (Dan, 2026-12-06 21:06, batch 4, G103): the same tasks each time on the
 * same demo project, so agents (Claude, Grok) and choices (plain or structured replies, with or
 * without log cut) can be compared by what they cost: calls, tokens (characters / 4), time, and
 * whether the answer was right. Answers are given with `trial answer <task> "<answer>"`.
 */
export const EFFICIENCY_TASKS: { id: string; ask: string; right: RegExp }[] = [
  {
    id: 'why-failed',
    ask: 'In trials/efficiency-demo, run the tests. The test "checkout" fails: say why in one line.',
    right: /cookie|banner|cover/i,
  },
  {
    id: 'find-value',
    ask: 'Which account number did the test "transfer" use?',
    right: /\b4417\b/,
  },
  {
    id: 'brief-message',
    ask: 'In the test "save", a message shows for about a second after Save is clicked. What did it say?',
    right: /saved for later/i,
  },
  {
    id: 'fix-selector',
    ask: 'The test "search" fails because a button was renamed. Give the corrected sentence.',
    right: /click the "Find" Button/i,
  },
];

export const EFFICIENCY_DEMO: Record<string, string> = {
  'package.json': '{ "type": "module" }\n',
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  'demo.spec.ts': `import { entity, pb, test } from 'playblocks';

test('checkout', async ({ page }) => {
  await page.setContent('<button>Pay</button><div style="position:fixed;inset:0;background:#fff">We use cookies <button>OK</button></div>');
  await pb('click the "Pay" Button', { timeout: 2000 });
});

test('transfer', async ({ page }) => {
  await page.setContent('<label>Account <input></label><button>Send</button>');
  await entity('account', '4417');
  await pb('enter "4417" into the "Account" Textbox');
  await pb('click the "Send" Button');
});

test('save', async ({ page }) => {
  await page.setContent(\`<button onclick="const t=document.createElement('div');t.setAttribute('role','status');t.textContent='Saved for later';t.style.cssText='position:fixed;top:0;right:0;z-index:999;background:#222;color:#fff;padding:8px';document.body.append(t);setTimeout(()=>t.remove(),1000)">Save</button>\`);
  await pb('click the "Save" Button');
  await page.waitForTimeout(1500);
});

test('search', async ({ page }) => {
  await page.setContent('<input aria-label="Query"><button>Find</button>');
  await pb('click the "Search" Button', { timeout: 1500 });
});
`,
};

/** Score the efficiency tasks from the call log and the answers given. */
export function scoreTasks(
  calls: TrialCall[],
  answers: { task: string; answer: string; at: number }[],
  startedAt: number,
): NonNullable<TrialReport['tasks']> {
  let from = startedAt;
  return EFFICIENCY_TASKS.map((t) => {
    const a = answers.filter((x) => x.task === t.id).at(-1);
    const to = a?.at ?? from;
    const cs = calls.filter((c) => c.at >= from && c.at <= to && !/^trial\./.test(c.op));
    const out = {
      id: t.id,
      right: !!a && t.right.test(a.answer),
      calls: cs.length,
      tok: Math.ceil(cs.reduce((n, c) => n + c.bytes, 0) / 4),
      ms: Math.max(0, to - from),
      ...(a ? { answer: a.answer.slice(0, 200) } : {}),
    };
    if (a) from = a.at;
    return out;
  });
}

const TRIALS = 'trials';
const activeFile = (cwd: string) => join(cwd, '.playblocks', 'trial', 'active.json');

function readCalls(dir: string): TrialCall[] {
  const f = join(dir, 'calls.ndjson');
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as TrialCall)
    .sort((a, b) => a.at - b.at);
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** The measured part of a trial, from its call log. */
export function measure(
  calls: TrialCall[],
  startedAt: number,
): Omit<TrialReport, 'version' | 'trial' | 'words'> {
  const agent = calls.filter((c) => c.actor !== 'person');
  const firstIdx = agent.findIndex((c) => c.ok && !ORIENTING.test(c.op));
  const before = firstIdx < 0 ? agent : agent.slice(0, firstIdx);
  const deadEnds: TrialReport['deadEnds'] = [];
  for (const [i, c] of calls.entries()) {
    if (!c.ok)
      deadEnds.push({
        at: c.at,
        kind: 'error',
        call: c.call,
        reply: `${c.err?.code}: ${c.err?.msg ?? ''}`.slice(0, 300),
      });
    const prev = calls
      .slice(0, i)
      .reverse()
      .find((p) => p.op === c.op);
    if (prev && !prev.ok && c.at - prev.at < 60_000) deadEnds.push({ at: c.at, kind: 'retry', call: c.call });
    if (c.bytes > BUDGETS.wordyChars)
      deadEnds.push({ at: c.at, kind: 'wordy', call: c.call, reply: `${c.bytes} characters` });
    if (/\s--next\b|"next":/.test(c.call)) deadEnds.push({ at: c.at, kind: 'paged', call: c.call });
  }
  const by = new Map<string, TrialCall[]>();
  for (const c of calls) by.set(c.op, [...(by.get(c.op) ?? []), c]);
  const tools = [...by.entries()]
    .map(([op, cs]) => {
      const msTotal = cs.reduce((n, c) => n + c.ms, 0);
      const msAvg = Math.round(msTotal / cs.length);
      const charsMax = Math.max(...cs.map((c) => c.bytes));
      const avgChars = cs.reduce((n, c) => n + c.bytes, 0) / cs.length;
      return {
        op,
        calls: cs.length,
        msTotal,
        msAvg,
        charsMax,
        errors: cs.filter((c) => !c.ok).length,
        // Waiting for the person is not slowness.
        slow: msAvg > BUDGETS.slowMs && !/\.wait$|^ask$|^chat\.wait$|^events\.wait$/.test(op),
        wordy: avgChars > BUDGETS.wordyChars,
      };
    })
    .sort((a, b) => b.msTotal - a.msTotal);
  // A round trip on a two-way channel: from the end of something the person did to the end of the
  // agent's next read of it (a wait, a read, the events).
  const roundTrips: number[] = [];
  for (const [i, c] of calls.entries()) {
    if (c.actor !== 'person' || !c.ok) continue;
    const seen = calls
      .slice(i + 1)
      .find((x) => x.actor !== 'person' && /^(chat\.(wait|read)|events(\.wait)?|ask|watch)/.test(x.op));
    if (seen) roundTrips.push(Math.max(0, seen.at + seen.ms - (c.at + c.ms)));
  }
  return {
    orientation: {
      msToFirstUseful: firstIdx < 0 ? null : agent[firstIdx].at - startedAt,
      callsBefore: before.length,
      charsReadBefore: before.reduce((n, c) => n + c.bytes, 0),
      ...(firstIdx >= 0 ? { firstUseful: agent[firstIdx].call } : {}),
    },
    deadEnds,
    tools,
    channels: { roundTrips, medianMs: median(roundTrips) },
    totals: {
      calls: calls.length,
      errors: calls.filter((c) => !c.ok).length,
      ms: calls.reduce((n, c) => n + c.ms, 0),
      chars: calls.reduce((n, c) => n + c.bytes, 0),
      personCalls: calls.filter((c) => c.actor === 'person').length,
    },
  };
}

/** Check the agent's own words: the shape is fixed so trials compare across runs. */
export function checkAnswers(a: unknown): TrialAnswers {
  if (!a || typeof a !== 'object' || Array.isArray(a))
    throw new PbError('E_INPUT', 'the answers are a JSON object', {
      possibleCause: 'the answers may not follow trials/report.schema.json',
    });
  const o = a as Record<string, unknown>;
  if (typeof o.cold !== 'boolean')
    throw new PbError(
      'E_INPUT',
      '"cold" is required: true when you started with no memory of earlier sessions',
    );
  for (const k of ['missing', 'unclear', 'shorter', 'sluggish'])
    if (
      o[k] !== undefined &&
      !(Array.isArray(o[k]) && (o[k] as unknown[]).every((x) => typeof x === 'string'))
    )
      throw new PbError('E_INPUT', `"${k}" is a list of sentences`);
  if (o.wished !== undefined) {
    if (!Array.isArray(o.wished))
      throw new PbError('E_INPUT', '"wished" is a list of { tool, why, savesSeconds }');
    for (const w of o.wished as Record<string, unknown>[])
      if (typeof w?.tool !== 'string') throw new PbError('E_INPUT', 'each "wished" item names a tool');
  }
  for (const k of ['orientation', 'score'])
    if (o[k] !== undefined && !(typeof o[k] === 'number' && (o[k] as number) >= 1 && (o[k] as number) <= 5))
      throw new PbError('E_INPUT', `"${k}" is a number from 1 to 5`);
  const known = new Set([
    'cold',
    'missing',
    'unclear',
    'shorter',
    'wished',
    'sluggish',
    'orientation',
    'score',
    'notes',
  ]);
  const extra = Object.keys(o).filter((k) => !known.has(k));
  if (extra.length)
    throw new PbError('E_INPUT', `unknown fields: ${extra.join(', ')}`, {
      possibleCause: 'the answers may hold fields of their own (anything else goes in "notes")',
    });
  return o as unknown as TrialAnswers;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The report as a readable page. */
export function reportPage(r: TrialReport): string {
  const secs = (ms: number | null) => (ms === null ? 'never' : `${(ms / 1000).toFixed(1)} s`);
  const list = (title: string, xs?: string[]) =>
    xs?.length ? `<h3>${title}</h3><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const w = r.words;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Trial ${esc(r.trial.id)}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:960px;margin:2em auto;padding:0 1em;color:#1d2330}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #dde;padding:4px 8px;text-align:left}
.flag{color:#b3261e;font-weight:600}code{font-size:12px}</style></head><body>
<h1>Trial: ${esc(r.trial.agent)}, ${esc(r.trial.script)}</h1>
<p>${esc(r.trial.startedAt)} to ${esc(r.trial.endedAt ?? 'running')}. ${r.trial.cold === undefined ? '' : r.trial.cold ? 'Cold start.' : '<span class="flag">Not a cold start</span>: the agent remembered earlier sessions.'}</p>
<h2>Getting oriented</h2>
<p>First useful action after ${secs(r.orientation.msToFirstUseful)}, ${r.orientation.callsBefore} calls and ${r.orientation.charsReadBefore} characters read: <code>${esc(r.orientation.firstUseful ?? 'none')}</code>.</p>
<h2>Totals</h2>
<p>${r.totals.calls} calls (${r.totals.personCalls} as the person), ${r.totals.errors} errors, ${secs(r.totals.ms)} in calls, ${r.totals.chars} characters of replies. Channel round trips: ${r.channels.roundTrips.length}, median ${secs(r.channels.medianMs)}.</p>
<h2>Dead ends (${r.deadEnds.length})</h2>
<table><tr><th>kind</th><th>call</th><th>reply</th></tr>${r.deadEnds
    .map(
      (d) => `<tr><td>${d.kind}</td><td><code>${esc(d.call)}</code></td><td>${esc(d.reply ?? '')}</td></tr>`,
    )
    .join('')}</table>
<h2>Tools</h2>
<table><tr><th>tool</th><th>calls</th><th>avg ms</th><th>largest reply</th><th>errors</th><th></th></tr>${r.tools
    .map(
      (t) =>
        `<tr><td><code>${esc(t.op)}</code></td><td>${t.calls}</td><td>${t.msAvg}</td><td>${t.charsMax}</td><td>${t.errors}</td><td class="flag">${[t.slow ? 'slow' : '', t.wordy ? 'wordy' : ''].filter(Boolean).join(', ')}</td></tr>`,
    )
    .join('')}</table>
<h2>In the agent's words</h2>
${
  w
    ? `<p>Orientation ${w.orientation ?? '-'} of 5 (1 easy), overall ${w.score ?? '-'} of 5.</p>${list('Missing', w.missing)}${list('Unclear', w.unclear)}${list('Could be shorter', w.shorter)}${list('Sluggish', w.sluggish)}${
        w.wished?.length
          ? `<h3>Wished for</h3><ul>${w.wished.map((x) => `<li><code>${esc(x.tool)}</code>${x.why ? `: ${esc(x.why)}` : ''}${x.savesSeconds ? ` (saves about ${x.savesSeconds} s)` : ''}</li>`).join('')}</ul>`
          : ''
      }${w.notes ? `<h3>Notes</h3><p>${esc(w.notes)}</p>` : ''}`
    : '<p>Not given yet: <code>playblocks trial report --answers {...}</code>.</p>'
}
</body></html>`;
}

function trialsDir(cwd: string): string {
  return join(cwd, TRIALS);
}

/** The trial folders, newest last. */
export function listTrials(cwd: string): string[] {
  const d = trialsDir(cwd);
  if (!existsSync(d)) return [];
  return readdirSync(d, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(d, e.name, 'meta.json')))
    .map((e) => join(d, e.name))
    .sort();
}

function readMeta(dir: string): TrialReport['trial'] {
  return JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
}

/** Work out and write a trial's report (JSON and page) from its log and the agent's answers. */
export function writeReport(dir: string): TrialReport {
  const meta = readMeta(dir);
  const answersFile = join(dir, 'answers.json');
  const words = existsSync(answersFile)
    ? (JSON.parse(readFileSync(answersFile, 'utf8')) as TrialAnswers)
    : undefined;
  const calls = readCalls(dir);
  const given = existsSync(join(dir, 'tasks.ndjson'))
    ? readFileSync(join(dir, 'tasks.ndjson'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as { task: string; answer: string; at: number })
    : [];
  const r: TrialReport = {
    version: 1,
    trial: { ...meta, ...(words ? { cold: words.cold } : {}) },
    ...measure(calls, Date.parse(meta.startedAt)),
    ...(words ? { words } : {}),
    ...(meta.script === 'efficiency' ? { tasks: scoreTasks(calls, given, Date.parse(meta.startedAt)) } : {}),
    ...((meta as { variant?: string }).variant ? { variant: (meta as { variant?: string }).variant } : {}),
  };
  writeFileSync(join(dir, 'report.json'), `${JSON.stringify(r, null, 1)}\n`);
  writeFileSync(join(dir, 'report.html'), reportPage(r));
  return r;
}

/** Every trial's report, for the dashboard's Trials page. */
export function trialReports(cwd: string): (TrialReport & { dir: string })[] {
  return listTrials(cwd)
    .filter((d) => existsSync(join(d, 'report.json')))
    .map((d) => ({ ...(JSON.parse(readFileSync(join(d, 'report.json'), 'utf8')) as TrialReport), dir: d }));
}

export const KIT = `# PlayBlocks field trials

You are an AI agent trying PlayBlocks in this project the way its users will, and reporting what
you found. Start from nothing but the pointer in AGENTS.md (or CLAUDE.md): do not read PlayBlocks'
source. If you remember earlier sessions with PlayBlocks, say so in your answers ("cold": false).

1. \`npx playblocks trial start --agent <your name> --script <role-play | every-tool | real-work>\`.
   From now on every call you make through the CLI or the MCP server is timed and logged.
2. Do the script below.
3. \`npx playblocks trial report --answers '<json>'\` with your own words (the shape is in
   \`trials/report.schema.json\`): what was missing or unclear, what could be shorter, the tools you
   wished existed and the time each would have saved, anything sluggish, and whether you started cold.
4. \`npx playblocks trial stop\`. The report is in \`trials/<date>-<agent>-<script>/\` (report.json and
   report.html), and on the dashboard's Trials page.

## Script 1: role-play (one agent, both sides)

Play the person and the agent. As the **person**, use only the human-mode tools: the CLI with
\`--as person\` (or an MCP server started with \`playblocks mcp --person\`): what a person can see, and
real mouse and keyboard input, which the Workbench takes as the person's own. As the **agent**, use
your usual tools. Open the Workbench on the project's site; as the agent, chat with the person, ask
a question with choices, point at an element, run a walkthrough; as the person, answer, click where
you were pointed, take control and hand it back. Note how long each hand-off took to be seen on the
other side.

## Script 2: every tool

Try every operation (\`npx playblocks ops\` lists them; over MCP, the \`op\` tool runs any of them) on
the project's site and, on Windows, on a desktop app (\`open the "Notepad" App\`). For each: did you
know about it from the guide, did it work, how fast, was the reply the right size and shape.

## Script 3: real work

Write a new test with sentences, run it, break it on purpose, read the failure and fix it; triage a
failing test with the \`triage\` chapter; look at the results on the dashboard.
`;

export const SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'PlayBlocks trial answers',
  type: 'object',
  required: ['cold'],
  additionalProperties: false,
  properties: {
    cold: { type: 'boolean', description: 'true when you started with no memory of earlier sessions' },
    missing: { type: 'array', items: { type: 'string' } },
    unclear: { type: 'array', items: { type: 'string' } },
    shorter: { type: 'array', items: { type: 'string' } },
    wished: {
      type: 'array',
      items: {
        type: 'object',
        required: ['tool'],
        properties: { tool: { type: 'string' }, why: { type: 'string' }, savesSeconds: { type: 'number' } },
      },
    },
    sluggish: { type: 'array', items: { type: 'string' } },
    orientation: { type: 'number', minimum: 1, maximum: 5, description: '1 easy to 5 lost' },
    score: { type: 'number', minimum: 1, maximum: 5 },
    notes: { type: 'string' },
  },
};

const TRIAL_TAGS = { input: ['control'], view: ['full'], on: ['cli', 'mcp'], effect: 'write' } as const;

export const trialInit = defineOp({
  name: 'trial.init',
  summary: 'Write the field-trial kit into the project (trials/README.md and the answers schema)',
  tags: TRIAL_TAGS,
  params: { force: { type: 'boolean', desc: 'overwrite an existing kit' } },
  run(i: { force?: boolean }, ctx) {
    const d = trialsDir(ctx.cwd);
    mkdirSync(d, { recursive: true });
    const readme = join(d, 'README.md');
    if (existsSync(readme) && !i.force) return { written: [], kept: ['trials/README.md'] };
    writeFileSync(readme, KIT);
    writeFileSync(join(d, 'report.schema.json'), `${JSON.stringify(SCHEMA, null, 2)}\n`);
    return { written: ['trials/README.md', 'trials/report.schema.json'] };
  },
});

export const trialStart = defineOp({
  name: 'trial.start',
  summary: 'Start a field trial: from now on every CLI and MCP call in this project is timed and logged',
  tags: TRIAL_TAGS,
  params: {
    agent: { type: 'string', required: true, desc: 'who is trying (a short name)' },
    script: { type: 'string', enum: [...SCRIPTS], default: 'real-work' },
    variant: { type: 'string', desc: 'what this run compares, e.g. "plain, with log cut"' },
  },
  run(i: { agent: string; script: TrialScript; variant?: string }, ctx) {
    if (existsSync(activeFile(ctx.cwd)))
      throw new PbError('E_STATE', 'a trial is already running here', {
        possibleCause: 'an earlier trial may not have been stopped (trial stop)',
      });
    const at = new Date();
    const id = `${at.toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${i.agent.replace(/[^\w-]+/g, '_')}-${i.script}`;
    const dir = join(trialsDir(ctx.cwd), id);
    mkdirSync(dir, { recursive: true });
    const meta: TrialReport['trial'] & { variant?: string } = {
      id,
      agent: i.agent,
      script: i.script,
      startedAt: at.toISOString(),
      ...(i.variant ? { variant: i.variant } : {}),
    };
    // The efficiency script's demo project, the same every time (G103).
    if (i.script === 'efficiency') {
      const demo = join(trialsDir(ctx.cwd), 'efficiency-demo');
      mkdirSync(demo, { recursive: true });
      for (const [f, text] of Object.entries(EFFICIENCY_DEMO)) writeFileSync(join(demo, f), text);
    }
    writeFileSync(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 1)}\n`);
    mkdirSync(join(ctx.cwd, '.playblocks', 'trial'), { recursive: true });
    writeFileSync(activeFile(ctx.cwd), JSON.stringify({ dir: relative(ctx.cwd, dir) }));
    return {
      trial: id,
      dir: relative(ctx.cwd, dir),
      ...(i.script === 'efficiency' ? { tasks: EFFICIENCY_TASKS.map((t) => `${t.id}: ${t.ask}`) } : {}),
    };
  },
});

export const trialAnswer = defineOp({
  name: 'trial.answer',
  summary:
    "An efficiency trial's answer to one task (the task's id, then the answer); scored when the trial stops",
  tags: TRIAL_TAGS,
  params: {
    task: { type: 'string', required: true, pos: 0, enum: EFFICIENCY_TASKS.map((t) => t.id) },
    answer: { type: 'string', required: true, pos: 1 },
  },
  run(i: { task: string; answer: string }, ctx) {
    const dir = currentOrLatest(ctx.cwd);
    const line = JSON.stringify({ task: i.task, answer: i.answer, at: Date.now() });
    appendFileSync(join(dir, 'tasks.ndjson'), `${line}\n`);
    const next = EFFICIENCY_TASKS[EFFICIENCY_TASKS.findIndex((t) => t.id === i.task) + 1];
    return { saved: true, ...(next ? { next: `${next.id}: ${next.ask}` } : { next: 'trial stop' }) };
  },
});

function currentOrLatest(cwd: string): string {
  const f = activeFile(cwd);
  if (existsSync(f)) return join(cwd, (JSON.parse(readFileSync(f, 'utf8')) as { dir: string }).dir);
  const last = listTrials(cwd).at(-1);
  if (!last)
    throw new PbError('E_NOT_FOUND', 'no trial here', {
      possibleCause: 'no trial may have been started here yet (trial start --agent <name>)',
    });
  return last;
}

export const trialReport = defineOp({
  name: 'trial.report',
  summary:
    "The agent's own words for the running (or latest) trial: missing, unclear, shorter, wished-for tools, cold start",
  tags: TRIAL_TAGS,
  params: {
    answers: { type: 'json', desc: 'the answers (see trials/report.schema.json)' },
    file: { type: 'string', desc: 'read the answers from this JSON file' },
  },
  run(i: { answers?: unknown; file?: string }, ctx) {
    const dir = currentOrLatest(ctx.cwd);
    const raw = i.file ? JSON.parse(readFileSync(join(ctx.cwd, i.file), 'utf8')) : i.answers;
    const a = checkAnswers(raw);
    writeFileSync(join(dir, 'answers.json'), `${JSON.stringify(a, null, 1)}\n`);
    if (!existsSync(activeFile(ctx.cwd))) writeReport(dir);
    return { trial: readMeta(dir).id, saved: true };
  },
});

export const trialStop = defineOp({
  name: 'trial.stop',
  summary: 'Stop the running trial and write its report (report.json and report.html) from the call log',
  tags: TRIAL_TAGS,
  params: {},
  run(_i, ctx) {
    const f = activeFile(ctx.cwd);
    if (!existsSync(f))
      throw new PbError('E_STATE', 'no trial is running here', {
        possibleCause:
          'no trial may have been started here yet, or it was stopped (trial start --agent <name>)',
      });
    const dir = join(ctx.cwd, (JSON.parse(readFileSync(f, 'utf8')) as { dir: string }).dir);
    rmSync(f, { force: true });
    const meta = readMeta(dir);
    meta.endedAt = new Date().toISOString();
    writeFileSync(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 1)}\n`);
    const r = writeReport(dir);
    return {
      trial: meta.id,
      report: relative(ctx.cwd, join(dir, 'report.html')),
      calls: r.totals.calls,
      deadEnds: r.deadEnds.length,
      msToFirstUseful: r.orientation.msToFirstUseful,
      answered: !!r.words,
    };
  },
});

export const trialList = defineOp({
  name: 'trial.list',
  summary: 'The trials in this project, oldest first, with their main measures',
  tags: { ...TRIAL_TAGS, effect: 'read' },
  params: {},
  run(_i, ctx) {
    return trialReports(ctx.cwd).map((r) => ({
      trial: r.trial.id,
      agent: r.trial.agent,
      script: r.trial.script,
      cold: r.trial.cold ?? null,
      calls: r.totals.calls,
      errors: r.totals.errors,
      deadEnds: r.deadEnds.length,
      msToFirstUseful: r.orientation.msToFirstUseful,
      score: r.words?.score ?? null,
    }));
  },
});

export const trialOps: OpDef[] = [trialInit, trialStart, trialAnswer, trialReport, trialStop, trialList];

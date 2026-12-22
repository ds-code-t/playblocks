// What an agent pays for a whole task, with no model: five tasks, each a real pattern in miniature
// on a small page of its own (scripts/agent-tasks/) or in a failed run's record, and for each way of
// seeing a fixed sequence of calls through the CLI, the calls an agent seeing that way would make.
// It sums the tokens an agent reads (a reply's bytes / 4, a picture by its pixels), the calls and the
// time. A failed run is also asked for its own account, the calls the guide names first. A way of
// seeing scores only when its replies held the task's answer; screenshots are costed, not judged.
// scripts/agent-metrics.ts measures single calls; this measures tasks.
// The baseline lives in docs/regression/agent-tasks-baseline.json; src/agent/taskcost.e2e.ts fails
// when a later change makes a task noticeably dearer or loses its answer, and so does this script.
// Run after `npm run build` (the record's test runs with the built package):
//   node scripts/agent-tasks.ts [--write] [--json out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';

/**
 * How an agent looks at the page, or, for a run that is over, takes the run's own account of it (what
 * the guide says to call first). Each task gives each way that it has its own sequence of calls.
 */
type Way = 'screenshots' | 'outline' | 'glance' | 'account';
const LOOKS = ['screenshots', 'outline', 'glance'] as const;
const WAYS: readonly Way[] = [...LOOKS, 'account'];

/** One call's reply, as the agent reads it. */
export interface Reply {
  argv: string[];
  /** The JSON envelope, as the agent reads it. */
  text: string;
  ok: boolean;
  ms: number;
  /** A picture the agent looks at after the call. */
  picture?: { width: number; height: number; bytes: number };
}

/** A call's words: fixed, or read off the replies so far. Nothing means the replies gave nothing to go on. */
type Argv = string[] | ((replies: Reply[]) => string[] | undefined);
interface Call {
  argv: Argv;
  /** The reply names a picture file, and the agent looks at it. */
  picture?: boolean;
}

export interface Task {
  name: string;
  /** What the agent is asked. */
  ask: string;
  /** The answer, in words, for the report. */
  answer: string;
  /** A live page the task opens, or the failed run's record. */
  on: 'page' | 'record';
  /** Whether the replies held the answer. */
  held: (replies: Reply[]) => boolean;
  ways: Partial<Record<Way, Call[]>>;
}

/** A way's sequence on one task: what it cost and whether it scored. */
interface Tally {
  task: string;
  way: Way;
  calls: number;
  tokens: number;
  pictureTokens: number;
  ms: number;
  /** The answer was in the replies, it was not, or the way is costed only. */
  score: 'held' | 'missed' | 'costed';
  /** The sequence stopped before its end: the replies gave nothing to go on. */
  stopped?: string;
  errors: string[];
  /** Each call made: its words, the tokens its reply cost, its time. */
  steps: { call: string; tokens: number; ms: number }[];
}

// ---------- reading replies ----------

/** A reply's lines as an agent reads them: each outline line, each item, each error message. */
export function linesOf(r: Reply): string[] {
  let env: { items?: unknown[]; err?: { msg?: string; cause?: string } };
  try {
    env = JSON.parse(r.text);
  } catch {
    return r.text.split('\n');
  }
  const out: string[] = [];
  for (const it of env.items ?? [])
    out.push(...(typeof it === 'string' ? it.split('\n') : [JSON.stringify(it)]));
  if (env.err) out.push(...[env.err.msg, env.err.cause].filter((x): x is string => !!x));
  return out;
}

const allLines = (rs: Reply[]): string[] => rs.flatMap(linesOf);
const has = (rs: Reply[], re: RegExp): boolean => allLines(rs).some((l) => re.test(l));

/** An outline line's ref and role, and its name when it has one. */
const LINE = /^(n\d+) ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?/;
/** Roles a person acts on: a line of one with no name is a control with no name. */
const CONTROLS = new Set(['button', 'link', 'menuitem', 'tab', 'checkbox', 'radio', 'switch', 'clickable']);

const guessed = (l: string): boolean => / \((?:no name; )?guessed from /.test(l);

/**
 * The ref of the control with no name that belongs to a text: the one whose guessed name is that text
 * (a glance lists the controls alone), else one with no name, or a guessed one, inside the part of
 * the outline that the text starts, before the next text.
 */
export function namelessControlOf(lines: string[], text: string): string | undefined {
  const read = lines.flatMap((l) => {
    const m = LINE.exec(l);
    return m ? [{ ref: m[1], role: m[2], name: m[3], guess: guessed(l) }] : [];
  });
  const named = read.find((n) => CONTROLS.has(n.role) && n.guess && n.name === text);
  if (named) return named.ref;
  const start = read.findIndex((n) => n.role === 'text' && n.name === text);
  if (start < 0) return undefined;
  for (const n of read.slice(start + 1)) {
    if (n.role === 'text') return undefined;
    if (CONTROLS.has(n.role) && (!n.name || n.guess)) return n.ref;
  }
  return undefined;
}

/** A row whose cells hold both texts: one line with both, or a cell line and, a few lines on, the other's. */
export function sameRow(lines: string[], a: string, b: string): boolean {
  const cell = (l: string, t: string) => new RegExp(`(^|[\\s"])${t}($|[\\s"])`).test(l);
  return lines.some(
    (l, i) => (cell(l, a) && cell(l, b)) || (cell(l, a) && lines.slice(i + 1, i + 5).some((m) => cell(m, b))),
  );
}

// ---------- the cost of a picture ----------

/** A picture's size from its PNG header. */
export function pngSize(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG picture');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * What a picture costs a model, in tokens: its pixels / 750, after it is scaled down to at most
 * 1568 pixels on the long side and about 1.15 megapixels, as a vision model reads it. A picture's
 * bytes say nothing of what the model pays.
 */
export function pictureTokens(width: number, height: number): number {
  const scale = Math.min(1, 1568 / Math.max(width, height), Math.sqrt(1_150_000 / (width * height)));
  return Math.round((Math.round(width * scale) * Math.round(height * scale)) / 750);
}

// ---------- scoring ----------

/** What the picture a reply names costs, when the agent looks at it. */
const pictureCost = (r: Reply): number => (r.picture ? pictureTokens(r.picture.width, r.picture.height) : 0);
/** A reply's cost in tokens: its bytes / 4, and its picture. */
const tokensOf = (r: Reply): number => Math.round(r.text.length / 4) + pictureCost(r);

/** A call's words for the report, with the page's server and the record's id left out. */
const label = (argv: string[]): string =>
  argv
    .map((a) => (/[\s"{]/.test(a) ? `'${a}'` : a))
    .join(' ')
    .replace(/http:\/\/127\.0\.0\.1:\d+\//g, '')
    .replace(/\d{8}-\d{6}-[0-9a-f]+\/[\w-]+/g, '<record>')
    .replace(/img:[0-9a-f]+/g, 'img:<last>')
    .replace(/(?<=^|\s|snap:)r[0-9a-f]{4,}(?=\s|$|\.failure)/g, '<run>');

/** What one way's sequence on one task cost, and whether it scored. */
export function tally(task: Task, way: Way, replies: Reply[], stopped?: string): Tally {
  return {
    task: task.name,
    way,
    calls: replies.length,
    tokens: replies.reduce((n, r) => n + tokensOf(r), 0),
    pictureTokens: replies.reduce((n, r) => n + pictureCost(r), 0),
    ms: Math.round(replies.reduce((n, r) => n + r.ms, 0)),
    score: way === 'screenshots' ? 'costed' : task.held(replies) ? 'held' : 'missed',
    ...(stopped ? { stopped } : {}),
    errors: replies
      .filter((r) => !r.ok)
      .map((r) => `${r.argv.slice(0, 2).join(' ')}: ${linesOf(r)[0] ?? ''}`),
    steps: replies.map((r) => ({ call: label(r.argv), tokens: tokensOf(r), ms: Math.round(r.ms) })),
  };
}

// ---------- the baseline ----------

const BASELINE = resolve(import.meta.dirname, '../docs/regression/agent-tasks-baseline.json');

/** What one way paid for one task when the baseline was written. Times vary by machine, so it keeps none. */
interface Paid {
  answer: Tally['score'];
  tokens: number;
  /** Each call's words and the tokens of its reply, to tell which one grew. */
  calls: [call: string, tokens: number][];
}
interface Baseline {
  note: string;
  tasks: Record<string, Partial<Record<Way, Paid>>>;
}

export const readBaseline = (): Baseline => JSON.parse(readFileSync(BASELINE, 'utf8'));

export function baselineOf(ts: Tally[]): Baseline {
  const out: Baseline = { note: 'written by node scripts/agent-tasks.ts --write', tasks: {} };
  for (const t of ts) {
    out.tasks[t.task] ??= {};
    out.tasks[t.task][t.way] = {
      answer: t.score,
      tokens: t.tokens,
      calls: t.steps.map((c) => [c.call, c.tokens]),
    };
  }
  return out;
}

/**
 * What a task may cost more than its baseline before it is noticeably dearer: a tenth, and never less
 * than a line of a reply, so that a counter with one digit more is none.
 */
const slack = (tokens: number): number => Math.max(15, tokens / 10);

/** What got worse since the baseline, one line each: a task dearer, or one whose answer is lost. */
export function worse(now: Tally[], base: Baseline): string[] {
  const out: string[] = [];
  for (const t of now) {
    const what = `${t.task}, ${t.way}`;
    const was = base.tasks[t.task]?.[t.way];
    if (!was) {
      out.push(`${what}: no baseline (node scripts/agent-tasks.ts --write)`);
      continue;
    }
    const why = [t.stopped && `stopped ${t.stopped}`, ...t.errors].filter(Boolean).join('; ');
    if (t.score === 'missed' && was.answer === 'held')
      out.push(`${what}: the replies no longer hold the answer${why ? ` (${why})` : ''}`);
    // Nothing judges a way that is only costed, so a call of it that fails must not pass as a saving.
    else if (t.score === 'costed' && why) out.push(`${what}: ${why}`);
    if (t.tokens <= was.tokens + slack(was.tokens)) continue;
    const grew = t.steps.flatMap((c, i) => {
      const before = was.calls[i]?.[1] ?? 0;
      return c.tokens > before ? [`\`${c.call}\` ${before} to ${c.tokens}`] : [];
    });
    out.push(`${what}: ${t.tokens} tokens, baseline ${was.tokens} (${grew.join(', ')})`);
  }
  return out;
}

// ---------- the five tasks ----------

const call = (argv: Argv): Call => ({ argv });
const picture = (argv: Argv): Call => ({ argv, picture: true });
type Look = (typeof LOOKS)[number];
const look: Record<Look, Call> = {
  screenshots: picture(['screenshot']),
  outline: call(['snap']),
  glance: call(['glance']),
};
/**
 * The page opened for a way of seeing. The glance's way has the settings as they ship; the others have
 * no glance on the replies, so that each sees the page by its own look alone.
 */
const start = (way: Look, url: string): Call =>
  call(['session', 'start', url, ...(way === 'glance' ? [] : ['--profile', '{"glance":"off"}'])]);
/** A way's look after a step: the glance is in the step's own reply, so nothing more is called. */
const after = (way: Look): Call[] => (way === 'glance' ? [] : [look[way]]);
/** The same steps for every way, with the way's look before and after. */
const around = (url: string, steps: Call[]) =>
  Object.fromEntries(LOOKS.map((w) => [w, [start(w, url), look[w], ...steps, ...after(w)]])) as Record<
    Look,
    Call[]
  >;

/** The lines of the last look at the page (an outline, or a glance that was asked for). */
const lastLook = (rs: Reply[]): string[] =>
  linesOf(
    [...rs].reverse().find((r) => r.argv[0] === 'snap' || r.argv[0] === 'glance') ?? {
      argv: [],
      text: '{}',
      ok: true,
      ms: 0,
    },
  );
/** A word of the replies that a pattern picks out: its first group, from the last reply that has one. */
const pick = (rs: Reply[], re: RegExp): string | undefined => {
  for (const l of allLines(rs).reverse()) {
    const m = re.exec(l);
    if (m) return m[1];
  }
  return undefined;
};

/** The tasks; a page task's address is where the script serves its page. */
export function tasks(page: (file: string) => string): Task[] {
  const drafts = page('drafts.html');
  const orders = page('orders.html');
  const actOnBin = call((rs) => {
    const ref = namelessControlOf(lastLook(rs), 'Quarterly report');
    return ref ? ['act', 'click', ref] : undefined;
  });
  const record = (rest: Call[]): Call[] => [call(['runs.summary']), ...rest];
  /** A call on the failed run, by the pointer the launch's summary gives. */
  const onRun =
    (argv: (run: string) => string[]): Argv =>
    (rs) => {
      const run = pick(rs, /FAIL (r[0-9a-f]+) /);
      return run ? argv(run) : undefined;
    };
  return [
    {
      name: 'an error that is only red text',
      ask: 'sign up with the email "ada@" and say what went wrong',
      answer: 'Email is invalid',
      on: 'page',
      held: (rs) => has(rs, /Email is invalid/),
      ways: around(page('form.html'), [
        call(['step', 'enter "ada@" into the "Email" Textbox']),
        call(['step', 'click the "Sign up" Button']),
      ]),
    },
    {
      name: 'a button under a cookie banner',
      ask: 'subscribe to the newsletter',
      answer: 'the banner covers Subscribe: accept the cookies first, then "You are subscribed"',
      on: 'page',
      held: (rs) =>
        // A glance lists what lies over the page and counts what is behind it.
        has(
          rs,
          /^n\d+ button "Subscribe" .*~dismiss|"Subscribe".* is covered by |^\d+ more controls? behind it/,
        ) && has(rs, /You are subscribed/),
      ways: around(page('banner.html'), [
        call(['step', 'click the "Accept all" Button']),
        call(['step', 'click the "Subscribe" Button']),
      ]),
    },
    {
      name: 'order 1042 among 500 rows',
      ask: 'what is the status of order 1042?',
      answer: 'On hold',
      on: 'page',
      held: (rs) => sameRow(allLines(rs), '1042', 'On hold'),
      ways: {
        // The row is below the fold: a picture agent scrolls a screen down and looks again.
        screenshots: [
          start('screenshots', orders),
          look.screenshots,
          call(['act', 'scroll', 'page', '--dy', '640']),
          look.screenshots,
        ],
        outline: [start('outline', orders), look.outline],
        // The glance tells of no row: the row is asked for.
        glance: [start('glance', orders), look.glance, call(['find', 'the Row containing "1042"'])],
      },
    },
    {
      name: 'an icon-only button with no name',
      ask: 'delete the draft "Quarterly report"',
      answer: 'the icon at its right deletes it: "Quarterly report deleted"',
      on: 'page',
      held: (rs) => has(rs, /Quarterly report deleted/),
      ways: {
        // A picture agent clicks where it sees the icon (the page puts it at 414, 100).
        screenshots: [
          start('screenshots', drafts),
          look.screenshots,
          call(['act', 'click', 'page', '--x', '414', '--y', '100']),
          look.screenshots,
        ],
        outline: [start('outline', drafts), look.outline, actOnBin, ...after('outline')],
        glance: [start('glance', drafts), look.glance, actOnBin, ...after('glance')],
      },
    },
    {
      name: 'why a failed run failed',
      ask: 'why did the newest run fail?',
      answer: 'the page said "Card declined", so "Order placed" never showed',
      on: 'record',
      held: (rs) => has(rs, /Card declined/),
      ways: {
        // The summary names the page the run left: its picture, its outline, and a glance at it.
        screenshots: record([picture(onRun((r) => ['shots', 'get', `snap:${r}.failure`, '--as', 'file']))]),
        outline: record([call(onRun((r) => ['snapshot.outline', `snap:${r}.failure`]))]),
        glance: record([call(onRun((r) => ['glance', '--run', r]))]),
        account: record([
          call(onRun((r) => ['runs.summary', '--run', r])),
          call(onRun((r) => ['runs.cause', r])),
        ]),
      },
    },
  ];
}

// ---------- running ----------

/** The picture file a reply names: a screenshot's file, or the path shots.get gives. */
function pictureFile(text: string, cwd: string): string | undefined {
  const first = (JSON.parse(text) as { items?: unknown[] }).items?.[0];
  const f = typeof first === 'string' ? first : (first as { file?: string } | undefined)?.file;
  return f ? resolve(cwd, f) : undefined;
}

type Cli = (argv: string[], cwd: string) => Promise<unknown>;

async function runWay(cli: Cli, task: Task, way: Way, cwd: string): Promise<Tally> {
  const replies: Reply[] = [];
  let stopped: string | undefined;
  for (const c of task.ways[way] ?? []) {
    const argv = typeof c.argv === 'function' ? c.argv(replies) : c.argv;
    if (!argv) {
      stopped = `after ${replies.length} calls: the replies gave nothing to act on`;
      break;
    }
    const t0 = performance.now();
    const env = await cli(argv, cwd);
    const ms = performance.now() - t0;
    const text = JSON.stringify(env);
    const r: Reply = { argv, text, ok: (env as { ok?: boolean }).ok === true, ms };
    if (c.picture && r.ok) {
      const file = pictureFile(text, cwd);
      if (file) {
        const buf = readFileSync(file);
        r.picture = { ...pngSize(buf), bytes: buf.length };
      }
    }
    replies.push(r);
  }
  if (task.on === 'page') await cli(['session', 'stop', '--all'], cwd);
  return tally(task, way, replies, stopped);
}

/** The failing test of the record task: a card the bank declines, and a check for the order. */
const checkoutSpec = (url: string) => `import { pb, test } from 'playblocks';

test('pay for the order', async ({ page }) => {
  await page.goto(${JSON.stringify(url)});
  await pb('enter "4000 0000 0000 0002" into the "Card number" Textbox');
  await pb('click the "Pay" Button');
  await pb('ensure the "Order placed" Text is visible');
});
`;

function markdown(ts: Tally[]): string {
  const calls = ts.map(
    (t) =>
      `- ${t.task}, ${t.way}: ${t.steps.map((c) => `\`${c.call}\` ${c.tokens}`).join(', ')}${t.stopped ? '; stopped' : ''}`,
  );
  const rows = ts.map(
    (t) =>
      `| ${t.task} | ${t.way} | ${t.calls} | ${t.tokens} | ${t.pictureTokens || ''} | ${t.ms} | ${t.score}${t.stopped ? ` (stopped ${t.stopped})` : ''}${t.errors.length ? `; errors: ${t.errors.join('; ').slice(0, 160)}` : ''} |`,
  );
  // The looks alone are asked of every task, so only theirs can be told as one sum.
  const sums = LOOKS.map((way) => {
    const all = ts.filter((t) => t.way === way);
    const sum = (of: (t: Tally) => number) => all.reduce((n, t) => n + of(t), 0);
    const held = all.filter((t) => t.score === 'held').length;
    return `| all of them | ${way} | ${sum((t) => t.calls)} | ${sum((t) => t.tokens)} | ${sum((t) => t.pictureTokens) || ''} | ${sum((t) => t.ms)} | ${way === 'screenshots' ? 'costed' : `${held} of ${all.length} held`} |`;
  });
  return [
    '| Task | Way of seeing | Calls | Tokens | Of them, pictures | ms | Answer |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    ...sums,
    '',
    'Each call, with the tokens of its reply (a picture included):',
    '',
    ...calls,
  ].join('\n');
}

/** What every way of seeing pays for every task, on this machine's Chrome with the built package. */
export async function measure(): Promise<Tally[]> {
  const { main } = await import('../src/cli/index.ts');
  const { runTests } = await import('../src/config/index.ts');
  const { freshProject, tempDir } = await import('./testkit.ts');
  const pages = join(import.meta.dirname, 'agent-tasks');
  const server = createServer((req, res) => {
    let body: Buffer;
    try {
      body = readFileSync(join(pages, (req.url ?? '/').replace(/^\/+/, '').replace(/[^\w.-]/g, '')));
    } catch {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const cleanups: (() => unknown)[] = [];
  const t = { after: (f: () => unknown) => cleanups.push(f) };
  const cli: Cli = (argv, cwd) => main(argv, { out: () => {}, cwd, env: {} });
  const pageDir = tempDir(t, 'pb-tasks-');
  // The failed run whose record the last task reads: set up once, not counted.
  const project = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    // How fast this machine is is no part of what a reply costs: nothing is told of PlayBlocks' own work.
    'profiles/default/profile.ts':
      "import { profile } from 'playblocks';\n\nexport default profile({ signals: { 'playblocks-slow': 'off' } });\n",
    'tests/checkout.spec.ts': checkoutSpec(`${base}/checkout.html`),
  });
  const results: Tally[] = [];
  try {
    await runTests(project, {}, process.env).then(
      () => {
        throw new Error('the checkout test passed; the record task needs it to fail');
      },
      () => {},
    );
    // A first session starts the browser and the host's caches; the tasks are measured warm.
    for (const cwd of [pageDir, project]) {
      await cli(['session', 'start'], cwd);
      await cli(['session', 'stop', '--all'], cwd);
    }
    for (const task of tasks((f) => `${base}/${f}`))
      for (const way of WAYS.filter((w) => task.ways[w]))
        results.push(await runWay(cli, task, way, task.on === 'page' ? pageDir : project));
  } finally {
    for (const cwd of [pageDir, project]) {
      await cli(['session', 'stop', '--all'], cwd).catch(() => {});
      await cli(['host', 'stop'], cwd).catch(() => {});
    }
    for (const f of cleanups.reverse()) await f();
    server.close();
  }
  return results;
}

if (import.meta.main) {
  const results = await measure();
  const out = process.argv.indexOf('--json');
  if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify(results, null, 1));
  console.log(markdown(results));
  if (process.argv.includes('--write')) {
    writeFileSync(BASELINE, `${JSON.stringify(baselineOf(results), null, 1)}\n`);
    console.log('\nwrote docs/regression/agent-tasks-baseline.json');
    process.exit(0);
  }
  const problems = worse(results, readBaseline());
  for (const p of problems) console.log(`\n${p}`);
  process.exit(problems.length ? 1 : 0);
}

// The log view's marks on a line with branches: each `if` and each `else` shows its own answer, the ones the
// run never asked are passed over with what they cover, and a loop shows all its passes. Lines made at
// random are run, and what the blocks show is held against what each of their phrases did.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** A phrase of a line, and how often it ran; an if, how often it was asked and held. */
interface Phrase {
  text: string;
  ran: number;
  held?: number;
}
type Run = (loop: number) => void;

/** The same numbers each time, so a line that fails fails again. */
function dice(seed: number): (n: number) => number {
  let x = seed;
  return (n) => {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((x / 0x7fffffff) * n) % n;
  };
}

/** A line made at random: its phrases, and a run of it that counts what each does. */
function made(seed: number): { phrases: Phrase[]; run: () => void } {
  const roll = dice(seed);
  const phrases: Phrase[] = [];
  const add = (text: string, held?: number): Phrase => {
    const p: Phrase = { text, ran: 0, ...(held === undefined ? {} : { held }) };
    phrases.push(p);
    return p;
  };
  /** The words of one condition are often all in another's: what tells them apart is where they stand. */
  const condition = () => `"${['1', '{{$loop}}'][roll(2)]}" is${['', ' not'][roll(2)]} "${1 + roll(2)}"`;
  const holds = (c: string, loop: number) =>
    c.endsWith(`"${c.startsWith('"1"') ? 1 : loop}"`) !== c.includes(' not ');
  /** What follows a comma: steps, then perhaps a loop or an if that covers the rest. `closed`: an else stands after it. */
  const rest = (depth: number, closed: boolean, afterElse = false): Run => {
    const steps: Run[] = [];
    const kind = depth ? roll(4) : 3;
    for (let k = roll(2) + (kind === 3 || (afterElse && kind < 2) ? 1 : 0); k > 0; k--) {
      const p = add(`log "${phrases.length}"`);
      steps.push(() => void p.ran++);
    }
    if (kind === 2) {
      const p = add('2 times');
      const inner = rest(depth - 1, closed);
      steps.push(() => {
        p.ran++;
        for (const loop of [1, 2]) inner(loop);
      });
    } else if (kind < 2) steps.push(choice(depth, closed));
    return (loop) => {
      for (const s of steps) s(loop);
    };
  };
  /** An if with its branches: `else if` goes on with it, and an else ends it. */
  const choice = (depth: number, closed: boolean): Run => {
    const branches: { c?: string; ask: Phrase; also?: Phrase; run: Run }[] = [];
    const more = roll(3);
    const last = closed || roll(2) === 0;
    for (let k = 0; k <= more; k++) {
      const c = condition();
      const also = k ? add('else') : undefined;
      const ask = add(`if ${c}`, 0);
      branches.push({ c, ask, ...(also ? { also } : {}), run: rest(depth - 1, k < more || last) });
    }
    if (last) {
      const ask = add('else');
      branches.push({ ask, run: rest(depth - 1, closed, true) });
    }
    return (loop) => {
      for (const b of branches) {
        b.ask.ran++;
        if (b.also) b.also.ran++;
        if (b.c !== undefined && !holds(b.c, loop)) continue;
        if (b.ask.held !== undefined) b.ask.held++;
        return b.run(loop);
      }
    };
  };
  const all = rest(3, false);
  return { phrases, run: () => all(0) };
}

/** A line as it is written: a comma between its phrases, none after an else. */
const written = (ps: Phrase[]) =>
  ps.map((p, i) => (i ? (ps[i - 1]!.text === 'else' ? ' ' : ', ') : '') + p.text).join('');

/** What a phrase shows after a run. A loop logs nothing of its own. */
const shows = (p: Phrase): string => {
  if (!p.ran) return 'passed over';
  if (p.text === '2 times') return '';
  return p.held === undefined ? `ran ${p.ran}` : `held ${p.held} of ${p.ran}`;
};

const OWN: [string, string[]][] = [
  [
    'if "1" is "2", if "2" is "2", save "a" as "v", else save "b" as "v", else save "c" as "v"',
    ['held 0 of 1', 'passed over', 'passed over', 'passed over', 'passed over', 'ran 1', 'ran 1'],
  ],
  [
    'if "1" is "2", save "a" as "v", else if "3" is "3", save "b" as "v", else save "c" as "v"',
    ['held 0 of 1', 'passed over', 'ran 1', 'held 1 of 1', 'ran 1', 'passed over', 'passed over'],
  ],
  [
    'for every Row, if the 1st Cell is "Bo", save "a" as "v", else in the 1st Cell, log "x"',
    ['', 'held 1 of 3', 'ran 1', 'ran 2', 'ran 2', 'ran 2'],
  ],
  [
    'if able to click the "Nope" Button, log "x", else log "y"',
    ['held 0 of 1', 'passed over', 'ran 1', 'ran 1'],
  ],
  ['log "same", log "other", then log "same" 2 times', ['ran 1', 'ran 1', 'ran 2']],
  // A check of one thing or another ran once, and holds by the second; a step tried went wrong, and no test did.
  ['ensure the "Nope" Cell exists, or the "Bo" Cell exists', ['ran 1']],
  ['try click the "Nope" Cell, then log "z"', ['ran 1, went on', 'ran 1']],
  // In a gesture each phrase is done as often as it says.
  ['click the 1st Cell -> click the 2nd Cell 2 times -> press "x"', ['ran 1', 'ran 2', 'ran 1']],
  [
    'for every Row, if the 1st Cell is "Ada", log "a", if the 1st Cell is not "Ada", log "b"',
    ['', 'held 1 of 3', 'ran 1', 'held 0 of 1', 'passed over'],
  ],
];

test('each branch of a line shows its own answer in the log view, in every pass of a loop', async (t) => {
  const lines = new Map<string, string[]>(OWN);
  for (let seed = 1; lines.size < 70; seed++) {
    const { phrases, run } = made(seed);
    run();
    if (phrases.length > 2 && phrases.length < 16) lines.set(written(phrases), phrases.map(shows));
  }
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'lines.spec.ts': `import { pb, test } from 'playblocks';

test('lines', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setContent('<table><tr><td>Ada</td></tr><tr><td>Bo</td></tr><tr><td>Cy</td></tr></table>');
${[...lines.keys()].map((l) => `  await pb('${l}');`).join('\n')}
});
`,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0, JSON.stringify(s.failures, null, 1));
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=lines.spec.ts`);
  await page.waitForSelector('body[data-opened="lines.spec.ts"]', { timeout: 90_000 });
  await page.selectOption('#last-run', 'template');
  await page.waitForFunction((n) => document.querySelectorAll('.pb-log-ok').length >= n, lines.size);
  const seen = await page.evaluate(() => {
    const out: [string, string[]][] = [];
    for (const b of (window as any).pbWorkspace.getAllBlocks(true)) {
      if (b.type !== 'pb_line') continue;
      const marks: string[] = [];
      for (let k = 0; b.getInput(`P${k}`); k++) {
        const p = b.getInputTargetBlock(`P${k}`);
        const m = p?.runMark_;
        if (p)
          marks.push(
            !m
              ? ''
              : m.status === 'skipped'
                ? 'passed over'
                : m.held === undefined
                  ? `ran ${m.count}${m.status === 'ok' ? '' : m.status === 'soft' ? ', went on' : `, ${m.status}`}`
                  : `held ${m.held} of ${m.count}`,
          );
      }
      out.push([b.sentence_(), marks]);
    }
    return out;
  });
  assert.equal(seen.length, lines.size);
  const wrong = seen.filter(([l, marks]) => JSON.stringify(lines.get(l)) !== JSON.stringify(marks));
  assert.deepEqual(
    wrong.map(([line, marks]) => ({ line, shows: marks, not: lines.get(line) })),
    [],
  );
  // What is drawn says so in words.
  const badges = await page.evaluate(() =>
    [...document.querySelectorAll('.sb-badge text')].map((x) => x.textContent),
  );
  for (const said of ['held', 'not held', 'held 1 of 3', '×2']) assert.ok(badges.includes(said), said);
});

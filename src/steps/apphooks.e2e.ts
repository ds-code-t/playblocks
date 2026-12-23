// What is kept, pictured and run beside a phrase is of the place it is done in: in an app its window,
// though a page is open behind it, and on that page again once the steps are back there. So is what a
// whenever line does, and what the run keeps of a check that fails softly. The app is a recorded window (a
// tree of UI Automation), so this runs on every machine.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { type Entry, momentAt, momentsOf, readLog } from '../records/index.ts';
import type { Envelope } from '../registry/index.ts';
import { readFrame, Snapshot } from '../snapshot/index.ts';

/** A form named Orders, as Windows' accessibility tree has it: Ada is in its Name box. */
const WINDOW = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
/** The page behind it. */
const PAGE = `<title>Web</title><h1>Web</h1><label>Name <input value="Bo"></label>
  <button>Elsewhere</button> <button>Two</button>`;

/** Each line, with the tab or app its phrase is done in and what it acts on there. */
const LINES: [line: string, tab: string, acts?: string][] = [
  ['click the "Elsewhere" Button', 't1', 'Elsewhere'],
  ['open the "Orders" App', 'a1'],
  ['enter "x" into the "Note" Textbox', 'a1', 'Note'],
  ['click the "Save" Button', 'a1', 'Save'],
  ['save the "Cancel" Button as "c"', 'a1'],
  ['switch to the 1st Browser', 't1'],
  ['click the "Two" Button', 't1', 'Two'],
  ['click the "Save" Button in the "Orders" App', 'a1', 'Save'],
  ['in the "Orders" App, click the "Cancel" Button', 'a1', 'Cancel'],
  ['in the "Lines" Group in the "Orders" App, click the "Edit" Button', 'a1', 'Edit'],
  ['click every "Open" Button in the "Orders" App', 'a1', 'Open'],
  ['click {{c}}', 'a1', 'Cancel'],
  // A key goes to the window, whatever it finds there.
  ['in the "Orders" App, press "Enter"', 'a1', 'nothing'],
  ['click the "Elsewhere" Button', 't1', 'Elsewhere'],
];

const SPEC = `import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';
const web = (page) => page.setContent(${JSON.stringify(PAGE)});
test('one after the other', async ({ page }) => {
  await web(page);
  for (const line of ${JSON.stringify(LINES.map(([line]) => line))}) await pb(line);
});
test('no browser', async () => {
  await pb('open the "Orders" App');
  await pb('click the "Save" Button');
  await pb('take a screenshot of the "Lines" Group');
});
test('two apps', async () => {
  await pb('open the "Orders" App');
  await pb('open the "Stock" App');
  for (const app of ['Orders', 'Stock', 'Stock', 'Orders']) await pb('click the "Save" Button in the "' + app + '" App');
});
const seen = async (line, is) => {
  await pb(line);
  profile({ whenever: { [SEES]: 'off', [BEFORE]: 'off' } });
  await pb('ensure "{{seen}}" is "' + is + '"');
  await pb('ensure "{{before}}" is "' + is + '"');
  profile({ whenever: { [SEES]: 'on', [BEFORE]: 'on' } });
};
const SEES = 'whenever a phrase ends, save the "Name" Textbox value as "seen"';
const BEFORE = 'whenever a phrase starts, save the "Name" Textbox value as "before"';
test('a whenever line on a phrase', async ({ page }) => {
  await web(page);
  await pb(BEFORE);
  await pb(SEES, async () => {
    await seen('click the "Two" Button', 'Bo');
    // The app is an open window no line has named yet.
    await seen('click the "Save" Button in the "Orders" App', 'Ada');
    await seen('click the "Two" Button', 'Bo');
    await pb('switch to the "Orders" App');
    await seen('click the "Save" Button', 'Ada');
    await seen('click the "Two" Button in the 1st Browser', 'Bo');
    await pb('in the "Orders" App:', async () => {
      await seen('click the "Cancel" Button', 'Ada');
      await pb('switch to the 1st Browser');
      await seen('click the "Two" Button', 'Bo');
      await seen('click the "Cancel" Button in the "Orders" App', 'Ada');
    });
  });
});
test('a whenever line on what happens', async ({ page }) => {
  await web(page);
  await pb('whenever every 50 milliseconds, save the title as "now"');
  await pb('whenever the address changes, save the title as "moved"', async () => {
    await pb('ensure the "Two" Button is visible');
    await page.evaluate(() => { location.hash = 'two'; });
    // The timer goes with the steps; the address that changed is the page's.
    await pb('in the "Orders" App, wait for 200 milliseconds, then ensure "{{now}}" is "Orders"');
    await pb('ensure "{{moved}}" is "Web"');
  });
});
test('a whenever line on a signal', async ({ page }) => {
  await web(page);
  await pb('switch to the "Orders" App');
  await pb('whenever the "told" signal shows, save the title as "at"', async () => {
    await pb('log "told"');
    // No page said so: it is of where the steps are.
    await pb('ensure "{{at}}" is "Orders"');
  });
});
test('a secret in the window', async ({ page }) => {
  await web(page);
  await pb('switch to the "Orders" App');
  await pb('click the "Save" Button');
  await pb("log {{$mask('2026-03-01')}}");
  await pb('click the "Cancel" Button');
});
test('soft', async ({ page }) => {
  await web(page);
  await pb('open the "Orders" App');
  await pb('switch to the 1st Browser');
  await pb('verify the "Name" Textbox in the "Orders" App is "Zed"', { timeout: 300 });
});
`;

const env = { ...process.env, PLAYBLOCKS_UIA_FIXTURE: WINDOW };

test('beside a phrase in an app is its window, not the page behind it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'profiles/default/profile.ts': `import { profile } from 'playblocks';
export default profile({ signals: { told: { about: 'x', on: { log: { kind: 'log', text: '"told"' } } } } });
`,
    'hooks.spec.ts': SPEC,
  });
  // The soft failure is one, and nothing else fails.
  await assert.rejects(runTests(dir, {}, env), /^\w*:? ?1 failed, 7 passed/);
  const cli = async (...argv: string[]): Promise<string[]> => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as string[];
  };
  const results = join(dir, 'playblocks-results');
  const records = (await cli('records', 'list')) as unknown as { id: string; title: string }[];
  const run = (title: string) => {
    const { id } = records.find((x) => x.title === title) ?? assert.fail(`no run of "${title}"`);
    const entries = readLog(join(results, id));
    const page = (e: Entry) =>
      readFrame(join(results, dirname(id), 'frames', `${e.ref![0]!.replace('frame:', '')}.json.gz`));
    return { id, entries, page };
  };
  const tabOf = (e: Entry) => (e.d as { tab?: string } | undefined)?.tab;

  /** What each step of a run kept and pictured, in turn, and where its last phrase was. */
  const keptBy = (title: string) => {
    const { entries, page } = run(title);
    return entries
      .filter((e) => e.k === 'step')
      .map(({ st, msg }) => {
        const own = entries.filter((e) => e.st === st);
        const said = own.flatMap((e) => {
          if (e.k === 'shot') return [`picture ${tabOf(e)}`];
          if (e.k !== 'frame') return [];
          const { kind, ...file } = page(e);
          const { acted } = e.d as { acted?: string };
          const what = acted
            ? new Snapshot({ kind, ...file }).byRef.get(acted)?.name.split(' ')[0]
            : 'nothing';
          return [`kept ${tabOf(e)} ${kind} ${what}`];
        });
        return [msg, tabOf(own.filter((e) => e.k === 'phrase').at(-1)!), ...said.sort()];
      });
  };
  assert.deepEqual(
    keptBy('one after the other'),
    LINES.map(([line, tab, acts]) => [
      line,
      tab,
      ...(acts ? [`kept ${tab} ${tab === 'a1' ? 'desktop' : 'browser'} ${acts}`, `picture ${tab}`] : []),
    ]),
  );
  assert.deepEqual(keptBy('no browser'), [
    ['open the "Orders" App', 'a1'],
    ['click the "Save" Button', 'a1', 'kept a1 desktop Save', 'picture a1'],
    ['take a screenshot of the "Lines" Group', 'a1', 'picture a1'],
  ]);
  // The flip book shows on no picture of the page what was pressed in the app, nor the other way round.
  const m = momentsOf(run('one after the other').entries);
  const presses = m.pictures.map((p) => [
    p.tab,
    ...new Set(momentAt(m, p.t).marks.flatMap((x) => (x.sub === 'press' ? ['app'] : []))),
  ]);
  assert.deepEqual(presses, [['t1'], ['a1', 'app'], ['t1'], ['a1', 'app'], ['t1']]);

  // Every picture of the recorded window has the same bytes: one of another app is no repeat for that.
  assert.deepEqual(
    run('two apps').entries.flatMap((e) => {
      const { chg, same } = (e.d ?? {}) as { chg?: number; same?: true };
      return e.k === 'shot' ? [[tabOf(e), chg, !!same]] : [];
    }),
    [
      ['a1', 1, false],
      ['a2', 1, false],
      ['a2', 0, true],
      ['a1', 0, true],
    ],
  );

  // A secret the window shows is in nothing that is kept of it, from before it was one too.
  const secret = run('a secret in the window');
  const windows = secret.entries.filter((e) => e.k === 'frame');
  assert.equal(windows.length, 2);
  for (const e of windows) assert.doesNotMatch(JSON.stringify(secret.page(e)), /2026-03-01/);
  const pictured = secret.entries.filter((e) => e.k === 'shot');
  assert.deepEqual(
    pictured.map((e) => [tabOf(e), !!(e.d as { masked?: true }).masked]),
    [
      ['a1', false],
      ['a1', true],
    ],
  );

  // The window alone is kept of the check, and the page as one the step was not on.
  const soft = run('soft');
  const step = soft.entries.find((e) => e.k === 'step' && e.msg.startsWith('verify'))!;
  assert.deepEqual(
    soft.entries.filter((e) => e.k === 'frame' && e.st === step.st).map((e) => `${tabOf(e)} ${e.msg}`),
    ['a1 Orders: the window at the failure', 't1 a page the step was not on, at the failure'],
  );
  const glance = (await cli('glance', '--run', soft.id)).join('\n');
  assert.match(glance, /^page: .*Orders.*, step 3 verify the "Name" Textbox in the "Orders" App/);
  assert.match(glance, /"Ada"/);
  assert.doesNotMatch(glance, /Elsewhere/);
});

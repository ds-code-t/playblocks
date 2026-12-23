// Blocks of two profiles at once: what each profile brings (which fields hold a secret, what corrects a page's
// tree, what an icon means) is that of the block that reads it, however long it waited beside the other.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, filesLeft, freshProject, REPO, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { pageBefore, pagesOf } from '../record-tools/index.ts';
import { listRecords, resultsDir } from '../records/index.ts';
import { loadSnapshot } from '../snapshot/index.ts';

const HEAD = `import type { Page } from '@playwright/test';
import { expect, log, pb, test, usePage } from 'playblocks';

const open = async (page: Page, body: string) => {
  await page.goto('about:blank');
  await page.setContent('<!doctype html><title>Shop</title><body style="font:20px sans-serif">' + body);
};
/** A block under a profile, on a page of its own. */
const block = (name: string, page: Page, profile: string | undefined, fn: () => Promise<unknown>) =>
  log(name, async () => { usePage(page); await fn(); }, { type: 'container', ...(profile ? { profile } : {}) });
`;
const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1 });
`;

const SECRETS = `${HEAD}
const FIELDS = ['Maincode', 'Shopcode', 'Tillcode'].map((f) => '<label>' + f + ' <input name=' + f.toLowerCase() + '></label>').join('');
const types = (field: string, key: string) => async () => {
  for (let i = 0; i < 3; i++)
    await pb('enter "{{codes.' + key + '[' + i + ']}}" into the "' + field + '" Textbox, then wait for 20 milliseconds');
};
for (const n of [1, 2, 3])
  test('each types into its own secret field ' + n, async ({ page, context }) => {
    const [second, third] = [await context.newPage(), await context.newPage()];
    for (const p of [page, second, third]) await open(p, FIELDS);
    await Promise.all([
      block('main', page, undefined, types('Maincode', 'main')),
      block('shop', second, 'Shop', types('Shopcode', 'shop')),
      block('till', third, 'Shop/Till', types('Tillcode', 'till')),
    ]);
  });

const FILLS = '<label>Maincode <input name=maincode></label><label>Shopcode <input name=shopcode></label><button>Fill</button><button>Other</button><script>' +
  'document.querySelector("button").onclick = () => { for (const f of document.querySelectorAll("input")) { f.focus();' +
  'f.value = ["Kv7", f.name, "qZ9x"].join(""); for (const e of ["input", "change"]) f.dispatchEvent(new Event(e, { bubbles: true })); } };</script>';
test('a page that fills one of each by itself, once blocks of both are on it', async ({ page }) => {
  await open(page, FILLS);
  await pb('click the "Other" Button');
  await Promise.all([
    block('shop', page, 'Shop', async () => {
      await pb('click the "Fill" Button, then wait for 200 milliseconds');
      await page.evaluate(() => document.querySelectorAll('input').forEach((f) => f.remove()));
    }),
    block('main', page, undefined, () => pb('wait for 1 millisecond, then wait for 1 millisecond')),
  ]);
});
`;

/** What each profile's field is given: in the data, so that no line holds it. */
const codes = (who: string) => [1, 2, 3].map((n) => ['Kv7', who, n, 'qZ9x'].join(''));

test('a secret field of one profile is one beside a block of another', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'tests/secrets.spec.ts': SECRETS,
    'data/codes.yaml': `main: ${JSON.stringify(codes('main'))}\nshop: ${JSON.stringify(codes('shop'))}\ntill: ${JSON.stringify(codes('till'))}\n`,
  });
  defineIn(dir, 'secret field', 'code', { words: ['maincode'] });
  defineIn(dir, 'secret field', 'code', { words: ['shopcode'] }, 'Shop');
  defineIn(dir, 'secret field', 'code', { words: ['tillcode'] }, 'Shop/Till');
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 4 });
  const files = filesLeft(dir).filter(([p]) => !p.startsWith('data/'));
  assert.deepEqual(standsIn(files, /Kv7\w+qZ9x/g), []);
});

const TREE = `${HEAD}
/** A page that is never still, and long enough that reading it takes a while. */
const SAVE = '<div id=s style="padding:4px">Save it</div><p id=n>0</p>' +
  Array.from({ length: 300 }, (_, i) => '<p>Row ' + i + '</p>').join('') +
  '<script>let i = 0; setInterval(() => { n.textContent = ++i; }, 15);' +
  's.onclick = () => { document.title += "s"; };</script>';
/** What a block asks of its page while another block's lines put another profile in force again and again. */
const asks = (is: string, isNot: string, page: Page) => async () => {
  for (let i = 0; i < 4; i++) {
    expect(await pb.test('ensure the "Save it" ' + is + ' exists')).toBe(true);
    expect(await pb.test('ensure no "Save it" ' + isNot + ' exists')).toBe(true);
    await pb('click the "Save it" ' + is);
  }
  expect(await page.title()).toBe('Shopssss');
  await pb('press "Tab"');
};
test('each has its own corrections', async ({ page, context }) => {
  const second = await context.newPage();
  for (const p of [page, second]) await open(p, SAVE);
  await Promise.all([
    block('main', page, undefined, asks('Link', 'Button', page)),
    block('shop', second, 'Shop', asks('Button', 'Link', second)),
  ]);
});
`;

test("a page is corrected as its own block's profile says", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'tests/tree.spec.ts': TREE,
  });
  defineIn(dir, 'tree correction', 'save', { find: 'css=#s', role: 'link', name: 'Save it' });
  defineIn(dir, 'tree correction', 'save', { find: 'css=#s', role: 'button', name: 'Save it' }, 'Shop');
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 1 });
  // A page nothing was looked for on is written as the test ends: as it was corrected where it was read.
  const results = resultsDir(dir);
  const [run] = listRecords(results);
  const pages = pagesOf(results, run);
  const roles = [...pages.steps].flatMap(([step, e]) => {
    const kept = /^press "Tab"/.test(e.msg) && pageBefore(pages, step);
    return kept ? [loadSnapshot(kept.file, dir).nodes.find((n) => n.name === 'Save it')?.role] : [];
  });
  assert.deepEqual(roles.sort(), ['button', 'link']);
});

const PLACES = `${HEAD}
const MARK = '<p class=ours>Ours</p><p id=n>0</p><script>let i = 0; setInterval(() => { n.textContent = ++i; }, 15);</script>';
test('a page beside an app', async ({ page }) => {
  await open(page, MARK);
  await pb('open the "Orders" App, then switch to the 1st Browser');
  let looking = true;
  await Promise.all([
    block('page', page, 'Web', async () => {
      try {
        for (let i = 0; i < 8; i++) await pb('ensure the Buy Mark text is "Ours"', { timeout: 1000 });
      } finally {
        looking = false;
      }
    }),
    log('app', async () => {
      await pb('switch to the "Orders" App');
      while (looking) await pb('ensure the Loaf is visible');
    }, { type: 'container', profile: 'Desk' }),
  ]);
});
test('an app in front of a phrase, from a page', async ({ page }) => {
  await open(page, MARK);
  await pb('open the "Orders" App, then switch to the 1st Browser');
  await block('page', page, 'Desk', () => pb('in the "Orders" App, ensure the Loaf is visible'));
});
`;

test('a profile for pages alone is in force on a page, and one for apps alone in an app, at once', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'tests/places.spec.ts': PLACES,
    'profiles/Web/profile.ts':
      "import { profile } from 'playblocks';\nexport default profile({ under: 'browser' });\n",
    'profiles/Desk/profile.ts':
      "import { profile } from 'playblocks';\nexport default profile({ under: 'desktop' });\n",
  });
  defineIn(dir, 'type', 'Buy Mark', { css: '.ours' }, 'Web');
  defineIn(dir, 'type', 'Loaf', { query: 'text=Bread' }, 'Desk');
  // The app is a recorded window, so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const { failures, passed } = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual({ failures, passed }, { failures: [], passed: 2 });
});

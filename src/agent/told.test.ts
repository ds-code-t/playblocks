// What a live session tells and keeps holds no known secret, and what PlayBlocks points with stays.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, tempDir } from '../../scripts/testkit.ts';
import type { Driver } from '../driver/index.ts';
import { decodePng, encodePng } from '../select/index.ts';
import { loadSnapshot, outlineLines, type SnapshotFile } from '../snapshot/index.ts';
import { toldPage } from '../steps/index.ts';
import { addSecret, typed } from '../template/index.ts';
import { heapWords } from './livepage.ts';
import { SessionManager } from './sessions.ts';
import { told, toldAnswer, toldValue } from './told.ts';

test('a reply holds no known secret, in a text, a list, a map or the name of an entry; its pointers stay', () => {
  addSecret('4821');
  const at = new Date(0);
  assert.deepEqual(
    told({
      line: 'n4821 textbox "Pin" ="4821" [4821,4821,30,20] fp:4821abc4821a',
      next: 4821,
      file: '.playblocks/snapshots/s1/frames/4821abc4821a.json.gz',
      ptr: 'watch:4821',
      'pin 4821': ['a 4821 b', { said: 'order n48210 of f4821n4821' }],
      by: { '-4821': 1, ' 4821': 2, '-******': 3 },
      at,
    }),
    {
      line: 'n4821 textbox "Pin" ="******" [4821,4821,30,20] fp:4821abc4821a',
      next: 4821,
      file: '.playblocks/snapshots/s1/frames/4821abc4821a.json.gz',
      ptr: 'watch:4821',
      'pin ******': ['a ****** b', { said: 'order n48210 of f4821n4821' }],
      by: { '-******': 1, ' ******': 2, '-****** 2': 3 },
      at,
    },
  );
});

test("while a page may still tell how a secret begins, PlayBlocks' own words that begin like it are left to be read, and a page's are not", async () => {
  const act = 'actZq9kk2S';
  addSecret(act);
  const reply = {
    action: 'type',
    lines: [
      'page: Contact act, acted on n2 [46,80,185,21]',
      '+ new n14 text "You typed actZ, an action" since last step',
      'http://x.test/actions?q=actZq&then=Actual',
      '<b>act</b>Zq is redacted',
    ],
    url: 'actZq9kk2S',
  };
  await typed(act, async () => {
    assert.deepEqual(told(reply), {
      action: 'type',
      lines: [
        // A word that says no more than how it begins may be the page's telling.
        'page: Contact ******, acted on n2 [46,80,185,21]',
        '+ new n14 text "You typed ******, an ******ion" since last step',
        'http://x.test/actions?q=******&then=Actual',
        '<b>******</b> is redacted',
      ],
      url: '******',
    });
    // In what a script or DevTools read, every name and text may be the page's.
    assert.deepEqual(toldValue({ action: 'an action' }), { '******ion': 'an ******ion' });
    assert.deepEqual(toldAnswer({ action: 'an action', act: 1 }), { action: 'an ******ion', '******': 1 });
  });
  addSecret('ageZq9kk2S');
  await typed('ageZq9kk2S', async () => {
    assert.equal(told('page: Ages, acted on n2'), 'page: Ages, acted on n2');
    assert.equal(told('page: for ageZ'), 'page: for ******');
  });
});

test('a heap snapshot loses a secret in its texts, wherever its pieces are cut, and keeps its numbers', () => {
  addSecret('60317');
  // Its last letter is the one that ends a text in JSON.
  addSecret('Lovelace"');
  const whole = `{"nodes":[60317,1,2\n,3,60317],\n"strings":["<dummy>",\n"pin 60317",\n"a \\"60317\\" b",\n"60",\n"by Lovelace\\"",\n"by Lovelace"]}`;
  const want = `{"nodes":[60317,1,2\n,3,60317],\n"strings":["<dummy>",\n"pin ******",\n"a \\"******\\" b",\n"60",\n"by ******",\n"by Lovelace"]}`;
  for (const size of [1, 3, 7, 40, 1000]) {
    const words = heapWords();
    let out = '';
    for (let i = 0; i < whole.length; i += size) out += words(whole.slice(i, i + size));
    assert.equal(out + words(), want, `pieces of ${size}`);
  }
});

/** A window of an app that shows a value, in a picture of its own green where the value stands. */
function app(says: () => string): Driver {
  const html = () =>
    `<pb-window data-pb-id="n1" data-pb-box="0,0,40,30"><pb-text data-pb-id="n75310" data-pb-box="10,10,20,10">${says()}</pb-text><pb-text data-pb-id="n3" data-pb-box="0,20,10,10">SAVE ${'all '.repeat(80)}</pb-text></pb-window>`;
  return {
    kind: 'desktop',
    snapshot: async (): Promise<SnapshotFile> => ({
      v: 1,
      kind: 'desktop',
      viewport: { width: 40, height: 30 },
      html: html(),
      meta: { title: `Window ${says()}` },
    }),
    screenshot: async () => {
      const data = new Uint8Array(40 * 30 * 4).fill(255);
      for (let y = 10; y < 20; y++)
        for (let x = 10; x < 30; x++) data.set([0, 200, 0, 255], (y * 40 + x) * 4);
      return encodePng({ width: 40, height: 30, data });
    },
    close: async () => {},
  } as unknown as Driver;
}

const greens = (png: Buffer) => {
  const { data } = decodePng(png);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] === 0 && data[i + 1] === 200) n++;
  return n;
};

test('a value found to be a secret after pages of it were kept is masked in those too, and in a picture of an app', async (t) => {
  const cwd = tempDir(t, 'pb-told-');
  const m = new SessionManager(cwd);
  let shows = 'nothing';
  const s = m.adopt(app(() => shows));
  await m.snap(s);
  shows = 'pin 75310';
  await m.snap(s);
  await m.snap(s);
  shows = 'done';
  await m.snap(s);
  const held = () =>
    filesLeft(cwd).filter(([, text]) => text.includes('pin 75310') || text.includes('Window pin 7'));
  assert.ok(held().length, 'nothing says yet that it is a secret');
  const page = await m.snap(s);
  assert.equal(toldPage(page), page, 'a page that holds no secret is told as it was read');

  addSecret('75310');
  m.maskAgain();
  assert.deepEqual(held(), []);
  const lines = (id: string) => outlineLines(loadSnapshot(id, cwd), { fp: false }).join('\n');
  assert.match(lines('s1-1'), /nothing/);
  assert.match(lines('s1-2'), /n75310 .*pin \*{6}/, 'its ref is the same element still');
  assert.equal(lines('s1-3'), lines('s1-2'));
  assert.match(lines('s1-5'), /done/);
  assert.equal(readdirSync(join(cwd, '.playblocks/snapshots/s1/frames')).length, 3);
  assert.equal(
    JSON.parse(readFileSync(join(cwd, '.playblocks/snapshots/s1/snapshots.json'), 'utf8')).length,
    5,
  );

  // The next page is kept against the last one, as it is now.
  shows = 'pin 75310';
  const read = await m.snap(s);
  assert.match(read.node('n75310').text, /75310/, 'a step finds and checks in the page as it is');
  const seen = await m.look(s);
  assert.equal(seen.node('n75310').text, 'pin ******');
  assert.equal(seen.file.meta?.title, 'Window pin ******');
  assert.equal(seen.node('n3').text, (await m.snap(s)).node('n3').text, 'the rest is told as it was read');
  assert.match(lines(s.lastId!), /pin \*{6}/);
  assert.deepEqual(held(), []);
  assert.equal(greens(await m.picture(s)), 0);
  shows = 'done';
  assert.equal(greens(await m.picture(s)), 200);
});

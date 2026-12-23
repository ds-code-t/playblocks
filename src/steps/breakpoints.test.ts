import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { tempDir } from '../../scripts/testkit.ts';
import { data, withScope } from '../data/index.ts';
import { addSecret, MASK } from '../template/index.ts';
import { maybePause, noteStep } from './breakpoints.ts';

const KEY = 'Quokka-99-wombat-77';

test('what is written of a paused run and of its trail holds no secret, in an address, a line or a name either', async (t) => {
  const [cwd, kind] = [process.cwd(), process.env.PLAYBLOCKS_RUN_KIND];
  const dir = tempDir(t, 'pb-paused-');
  process.chdir(dir);
  process.env.PLAYBLOCKS_RUN_KIND = 'workbench';
  t.after(() => {
    process.chdir(cwd);
    if (kind === undefined) delete process.env.PLAYBLOCKS_RUN_KIND;
    else process.env.PLAYBLOCKS_RUN_KIND = kind;
  });
  addSecret(KEY);
  const file = (name: string) => join(dir, '.playblocks', name);
  const page = { url: () => `https://shop.test/in?token=${KEY}` } as Page;
  const line = `log "${KEY}"`;
  noteStep(line, undefined);
  await withScope('test', 't', async () => {
    data.set('totals', { [KEY]: 1 });
    const paused = maybePause(line, undefined, page, true);
    while (!existsSync(file('paused.json'))) await new Promise((r) => setTimeout(r, 10));
    const said = JSON.parse(readFileSync(file('paused.json'), 'utf8'));
    assert.equal(said.url, `https://shop.test/in?token=${MASK}`);
    assert.equal(said.sentence, `log "${MASK}"`);
    assert.deepEqual(said.values[0].values[0].value, { [MASK]: 1 });
    writeFileSync(file('resume.json'), JSON.stringify({ action: 'continue' }));
    await paused;
  });
  assert.equal(JSON.parse(readFileSync(file('trail.json'), 'utf8')).trail[0].sentence, `log "${MASK}"`);
});

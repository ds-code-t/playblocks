// A wait for a value (`wait for "{{run: token}}"`), in real runs: one that another worker saves meanwhile,
// one that never comes, a run in the background that ends with it, without it and with a failure, a saved
// length of time, and what the record keeps of all the looking.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SAVES = `import { pb, test } from 'playblocks';
test('saves for the others, one after another', async () => {
  await pb('wait for 2 seconds, then save "T-1" to the run as "token"');
  await pb('save "2026-03-07" to the run as "due", then save "S3cret-9" kept secret to the run as "key"');
  await pb('save "{}" to the run as "order"');
  await pb('wait for 1 second, then save "O-1" to the run as "order.id"');
});
`;

const WAITS = `import { expect } from '@playwright/test';
import { flow, pb, profile, resolve, test } from 'playblocks';

const took = async (fn) => {
  const from = Date.now();
  await fn();
  return Date.now() - from;
};
const PAGE = '<label>Code <input></label><p>Done</p>';

test('one another worker saves', async ({ page }) => {
  await page.setContent(PAGE);
  const ms = await took(() => pb('wait for "{{run: token}}", then enter it into the "Code" Textbox'));
  expect(ms).toBeGreaterThan(300);
  await expect(page.getByLabel('Code')).toHaveValue('T-1');
  expect(await pb('wait for "{{token}}"')).toBe('T-1');
  await pb('wait for "{{run: token}}" as "t", then ensure "{{t}}" is "T-1"');
  expect(await pb('wait for "{{run: token}}" or 1 second')).toBe('T-1');
  await pb('wait for "{{run: due}}" date, then save it as "due day"');
  expect(resolve('{{due day.month}}')).toBe(3);
  // A part of what is saved is waited for as the whole is.
  expect(await pb('wait for "{{run: order.id}}"')).toBe('O-1');
  await pb('wait for "{{run: key}}", then log "it is {{it}}"');
});

test('one that never comes', async () => {
  profile({ waitTime: 700 });
  const never = await took(() =>
    expect(pb('wait for "{{run: never}}"')).rejects.toThrow(
      /\\{\\{run: never\\}\\} has no value yet: timed out after 700 ms.*comes later: the tests of one file/s,
    ),
  );
  expect(never).toBeGreaterThan(600);
  expect(never).toBeLessThan(3000);
  const quiet = await took(async () =>
    expect(await pb('wait for "{{run: never}}" or 1 second')).toBe(false),
  );
  expect(quiet).toBeGreaterThan(900);
  await pb('wait for "{{run: never}}" or 1 second, then save "went on" as "after"');
  expect(resolve('{{after}}')).toBe('went on');
  expect(await took(() => pb('try wait for "{{never}}"'))).toBeGreaterThan(600);
  profile({ waitTime: 5000 });
  expect(await took(() => pb('try immediately wait for "{{run: never}}"'))).toBeLessThan(4000);
});

test('as a condition: the value that came, and no where the time ran out', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('save "no" as "flag", then save "400 milliseconds" as "pause"');
  const takes = async (wait) => pb('if ' + wait + ', return "yes", else return "no"');
  for (const able of ['', 'able to ']) {
    expect(await takes(able + 'wait for "{{run: never}}" or 400 milliseconds'), able).toBe('no');
    expect(await takes(able + 'wait for the "Nope" Text or 400 milliseconds'), able).toBe('no');
    expect(await takes(able + 'wait for the "Nope" Text or {{pause}} duration'), able).toBe('no');
    expect(await takes(able + 'wait for the "Done" Text or 400 milliseconds'), able).toBe('yes');
    expect(await takes(able + 'wait for "{{run: token}}" or 5 seconds'), able).toBe('yes');
  }
  // It goes by the value where one came; to be able to wait for it is that it came.
  expect(await takes('wait for "{{flag}}" or 400 milliseconds')).toBe('no');
  expect(await takes('able to wait for "{{flag}}" or 400 milliseconds')).toBe('yes');
  // Nothing, saved, came too: a part of an answer that holds none.
  await pb('save {{({"reply": null})}} as "answer"');
  expect(await takes('wait for "{{answer.reply}}" or 400 milliseconds')).toBe('no');
  expect(await takes('able to wait for "{{answer.reply}}" or 400 milliseconds')).toBe('yes');
  // With no time beside it, one that does not come fails the test, as any step does.
  await expect(pb('if wait for "{{run: never}}", log "x"', { timeout: 300 })).rejects.toThrow(/has no value yet/);
});

test('a value of this test alone is given by no other', async () => {
  await pb('save "1" to the run as "shared"');
  await expect(pb('wait for "{{test: shared}}"', { timeout: 300 })).rejects.toThrow(
    /a value of this test alone.*in the background.*is read as \\{\\{run: shared\\}\\}/s,
  );
});

test('a bare name that holds nothing names no thing to wait for', async ({ page }) => {
  await page.setContent(PAGE);
  for (const line of ['wait for {{run: never}}', 'wait for {{run: never}} or 5 seconds']) {
    const ms = await took(() =>
      expect(pb(line)).rejects.toThrow(/names no thing to wait for.*in quotes.*wait for "\\{\\{run: never\\}\\}"/s),
    );
    expect(ms).toBeLessThan(3000);
  }
  await pb('save "Done" as "word", then wait for {{word}}');
  // Beside a thing it is a thing that was kept: any other is refused before the page is looked at.
  await pb('save "2 seconds" as "pause", then save the "Done" Text as "done"');
  await pb('wait for the "Nope" Text or {{done}}');
  await expect(pb('wait for the "Done" Text or {{pause}}')).rejects.toThrow(
    /holds "2 seconds", which is no thing to wait for.*said to be one \\(\\{\\{pause\\}\\} duration\\)/s,
  );
  await expect(pb('wait for {{pause}}', { timeout: 300 })).rejects.toThrow(/timed out after 300 ms.*said to be one/s);
});

test('what a run in the background gives', async () => {
  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  flow('Upload', async () => {
    await later(800);
    await pb('save "U-1" as "id"');
    return 'done';
  });
  await pb('run "Upload" in the background as "upload", then wait for "{{upload.$RETURN}}", then save it as "gave"');
  expect(resolve('{{gave}} {{upload.id}}')).toBe('done U-1');
  flow('Break', async () => {
    await later(300);
    throw new Error('the disk is full');
  });
  // The failure is told where it is waited for, long before the time is out.
  const failed = await took(() =>
    expect(pb('run "Break" in the background as "broken", then wait for "{{broken.id}}"')).rejects.toThrow(/disk is full/),
  );
  expect(failed).toBeLessThan(5000);
  flow('Empty', async () => later(300));
  const empty = await took(() =>
    expect(pb('run "Empty" in the background as "empty", then wait for "{{empty.id}}"')).rejects.toThrow(
      /"empty" ended \\(passed\\), and \\{\\{empty\\.id\\}\\} has no value/,
    ),
  );
  expect(empty).toBeLessThan(5000);
  expect(await pb('run "Empty" in the background as "none", then wait for "{{none.id}}" or 20 seconds')).toBe(
    false,
  );
  // One with no key is read by no name, and the wait says what to write.
  await expect(pb('run "Upload" in the background, then wait for "{{Upload.$RETURN}}"')).rejects.toThrow(
    /"Upload" ran with no key.*run "Upload" as "upload"/s,
  );
});

test('a saved length of time', async ({ page }) => {
  await pb('save "600 milliseconds" as "pause", then save "5" as "bare", then save "soon" as "soon"');
  expect(await took(() => pb('wait for {{pause}} duration'))).toBeGreaterThan(580);
  await pb('save "2 minutes" duration as "long"');
  await expect(pb('wait for {{bare}} duration')).rejects.toThrow(/no length of time.*unit is missing \\(5 seconds\\)/s);
  await expect(pb('wait for {{soon}} duration')).rejects.toThrow(/holds "soon", which is no length of time/);
  await expect(pb('wait for {{nothing}} duration')).rejects.toThrow(/found nothing/);
  await page.setContent(PAGE);
  profile({ level: 'page' });
  await pb('set the Clock to "2026-03-07 10:00"');
  await pb('advance the Clock by {{long}} duration');
  expect(await page.evaluate(() => new Date().getMinutes())).toBe(2);
});
`;

interface Told {
  test: { title: string };
  events: Record<string, unknown>[];
}

function recordsOf(dir: string): Told[] {
  const results = join(dir, 'playblocks-results');
  const launch = join(results, readdirSync(results).find((d) => !d.startsWith('.'))!);
  return readdirSync(launch)
    .map((d) => join(launch, d, 'record.json'))
    .filter((file) => existsSync(file))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as Told);
}

test('a wait for a value, with two workers', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n",
    'saves.spec.ts': SAVES,
    'waits.spec.ts': WAITS,
  });
  const s = await runTests(dir, {}).catch((e) => {
    console.log((e as Error).message);
    throw e;
  });
  assert.equal(s.failed, 0);
  const told = recordsOf(dir).find((r) => r.test.title === 'one another worker saves')!;
  // Each wait looked many times, and only the look that found the value is told.
  const looks = told.events.filter((e) => e.type === 'resolve' && e.ref === 'run: token');
  assert.deepEqual(
    looks.map((e) => e.value),
    ['T-1', 'T-1', 'T-1'],
  );
  assert.ok(!told.events.some((e) => e.type === 'resolve' && e.missing));
  assert.doesNotMatch(JSON.stringify(told), /S3cret-9/);
});

test('with one worker, a wait that fails says that no other test can run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'alone.spec.ts': `import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';
test('alone', async () => {
  profile({ waitTime: 300 });
  await expect(pb('wait for "{{run: token}}"')).rejects.toThrow(/one worker: no other test runs while this one waits/);
});
`,
  });
  assert.equal((await runTests(dir, {})).failed, 0);
});

test('a wait its test did not wait for ends with the test, and says whose it was', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'left.spec.ts': `import { pb, test } from 'playblocks';
test('leaves a wait', async () => {
  void pb('wait for "{{run: never}}"');
  await pb('wait for 1 second');
});
test('the next one', async () => {
  await pb('wait for 3 seconds');
});
`,
  });
  await assert.rejects(
    runTests(dir, {}),
    /the rest of the wait at left\.spec\.ts:\d+ did not run: its test "leaves a wait" was over/,
  );
});

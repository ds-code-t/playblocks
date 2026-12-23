// A step taken out of a place that holds several, by the keys or by the mouse, is saved so: gone where it
// was, once where it went, and everything beside it as it is written.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const FILE = 'tests/p.spec.ts';
const FLOWS = '../flows/pay.ts';
/** Three steps of a place, the second with a comment and a blank line above it. */
const three = (name: string, ind: string) =>
  [
    `${ind}await pb("click the '${name} one' Button");`,
    '',
    `${ind}// About ${name} two.`,
    `${ind}await pb('click the "${name} two" Button');`,
    `${ind}await pb('click the "${name} three" Button');`,
  ].join('\n');
const SPEC = `import { attempt, isTrue, log, pb, repeat, step, test } from 'playblocks';
import { pay } from '${FLOWS}';

test('p', async () => {
  await pb( 'click the "Top" Button', async () => { // as it is written
${three('Line', '    ')}
  });
  await pb('run "tests/pay.spec.ts > Pays"', async () => {
${three('Run', '    ')}
  });

  await step('g', async () => {
${three('Group', '    ')}
  });
  if (isTrue(admin)) {
${three('Yes', '    ')}
  } else {
${three('No', '    ')}
  }
  if (isTrue(admin)) {
    await pb('click the "First" Button');
  } else if (isTrue(guest)) {
${three('Other', '    ')}
  }
  // Asked once.
  if (await attempt( 'q', async () => { // why
    await pay( 'x' );
${three('Asked', '    ')}
  })) {
    await pb('click the "Works" Button');
  }
  for (const user of users) {
${three('Loop', '    ')}
  }
  await repeat(3, async () => {
${three('Again', '    ')}
  });
  await log( 'm', async () => {
${three('Log', '    ')}
  }, { screenshot: { of: 'the "Total" Section', around: 20 } } );
  await log( 'n', async () => {
    await pb('click the "Ends" Button');
  }, { done: async () => {
${three('Done', '    ')}
  } });
  await pb('click the "End" Button');
});
`;
const PLACES = ['Line', 'Run', 'Group', 'Yes', 'No', 'Other', 'Asked', 'Loop', 'Again', 'Log', 'Done'];

async function open(t: { after(fn: () => unknown): void }, spec: string) {
  const dir = freshProject(t as never, {
    'package.json': '{ "type": "module" }\n',
    'flows/pay.ts': `import { flow, pb } from 'playblocks';\n\nexport const pay = flow('Pay', async (what: string) => {\n  await pb('log "paid"');\n});\n`,
    [FILE]: spec,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=${encodeURIComponent(FILE)}`);
  await page.waitForSelector(`body[data-ready][data-opened="${FILE}"]`);
  await page.evaluate(() => {
    const w = window as any;
    /** The block of the step that says a text. */
    w.stepOf = (text: string) =>
      w.pbWorkspace.getAllBlocks(true).find((b: any) => b.sentence_?.().includes(text));
  });
  /** Saved by the button: what the Workbench says of it, and the file as it is now. */
  const save = async () => {
    await page.evaluate(() => {
      document.querySelector('#status')!.textContent = '';
    });
    await page.click('#save');
    await page.waitForFunction(() =>
      /^(Saved|No changes)/.test(document.querySelector('#status')!.textContent ?? ''),
    );
    return { said: await page.textContent('#status'), text: readFileSync(join(dir, FILE), 'utf8') };
  };
  return { page, save };
}

/** A step deleted as a person does it: a click on its block, then the Delete key. */
async function remove(page: Page, says: string) {
  await page.evaluate(`window.Blockly.getFocusManager().focusNode(stepOf('${says}'))`);
  await page.keyboard.press('Delete');
  await page.waitForFunction(`!stepOf('${says}')`);
}

test('a step deleted from among several is gone from the file, wherever it stood, and nothing else changes', async (t) => {
  const { page, save } = await open(t, SPEC);
  assert.deepEqual(
    await save(),
    { said: 'No changes', text: SPEC },
    'opened and saved, the file is as it was',
  );
  let want = SPEC;
  for (const place of PLACES)
    for (const nth of ['two', 'three']) {
      await remove(page, `${place} ${nth}`);
      // The comment and the blank line above it go with it.
      want = want.replace(
        new RegExp(
          `(\\n\\n *// About ${place} two\\.)?\\n *await pb\\('click the "${place} ${nth}" Button'\\);`,
        ),
        '',
      );
      // The line that asks is written from the steps it asks with.
      if (place === 'Asked') want = want.replace("attempt( 'q'", "attempt('q'");
      const { said, text } = await save();
      assert.match(said ?? '', /^Saved/, `${place} ${nth}`);
      assert.equal(text, want, `${place} ${nth}`);
    }
});

test('a step dragged to another place is saved once, where it went, at the indent of its new place', async (t) => {
  const spec = `import { pb, step, test } from 'playblocks';

test('p', async () => {
    await pb('click the "Top" Button', async () => {
${three('Line', '        ')}
    });
    await step('g', async () => {
${three('Group', '        ')}
    });
    await pb('click the "Middle" Button');
    await pb('click the "End" Button');
});
`;
  const { page, save } = await open(t, spec);
  /** Its block taken by its edge, and let go where the other step's block begins: it stands before it. */
  const drag = async (says: string, before: string) => {
    const [x, y] = (await page.evaluate(`(() => {
      const r = stepOf('${says}').getSvgRoot().getBoundingClientRect();
      return [r.x + 4, r.y + 8];
    })()`)) as [number, number];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 450, y + 30, { steps: 8 });
    // The place it stood in closes once it is away, a moment after.
    await page.waitForTimeout(300);
    const [dx, dy] = (await page.evaluate(`(() => {
      const [p, q] = ['${says}', '${before}'].map((t) => stepOf(t).getRelativeToSurfaceXY());
      return [(q.x - p.x) * pbWorkspace.scale, (q.y - p.y) * pbWorkspace.scale];
    })()`)) as [number, number];
    await page.mouse.move(x + 450 + dx + 4, y + 30 + dy + 4, { steps: 12 });
    await page.mouse.up();
  };
  const step = (says: string, ind: string) => `${ind}await pb('click the "${says}" Button');\n`;
  let want = spec;
  for (const [says, from, before, to] of [
    // Out from under the line, to the end of the test.
    ['Line three', '        ', 'End', '    '],
    // Under the line, from the group.
    ['Group three', '        ', 'Line one', '        '],
    // Among the steps of its own group.
    ['Group two', '        ', 'Group one', '        '],
  ] as const) {
    await drag(says, before);
    const { said, text } = await save();
    assert.match(said ?? '', /^Saved/, says);
    const over = says === 'Group two' ? '\n        // About Group two.\n' : '';
    want = want.replace(over + step(says, from), '');
    want = want.replace(new RegExp(` *await pb\\(.click the .${before}`), (at) => over + step(says, to) + at);
    assert.equal(text, want, says);
  }
});

test('what comes loose is not lost: a thing goes to the slot left free, a phrase is a line, and a save says what it leaves out', async (t) => {
  const lines = (...said: string[]) =>
    `import { pb, test } from 'playblocks';\n\ntest('p', async () => {\n${said.map((l) => `  await pb('${l}');\n`).join('')}});\n`;
  const { page, save } = await open(
    t,
    lines('enter "Ada" into the "Name" Textbox, then click the "Save" Button', 'click the "Go" Button'),
  );
  const slot = (says: string, phrase: number, k: number) =>
    `stepOf('${says}').getInputTargetBlock('P${phrase}').getInputTargetBlock('X${k}')`;
  const [from, by] = (await page.evaluate(`(() => {
    const [a, b] = [${slot('"Save"', 1, 0)}, ${slot('"Go"', 0, 0)}].map((x) => x.getSvgRoot().getBoundingClientRect());
    return [[a.x + a.width - 12, a.y + 4], [b.x - a.x + 3, b.y - a.y + 3]];
  })()`)) as [[number, number], [number, number]];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 15, from[1] + 5, { steps: 4 });
  await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const swapped = [
    'enter "Ada" into the "Name" Textbox, then click the "Go" Button',
    'click the "Save" Button',
  ];
  assert.deepEqual(await save(), { said: `Saved ${FILE}`, text: lines(...swapped) });
  /** Copied and pasted, as a person does it with a block selected. */
  const paste = async (find: string) => {
    await page.evaluate(`window.Blockly.getFocusManager().focusNode(${find})`);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await page.waitForTimeout(500);
  };
  // A thing lives in a slot alone, so one that lies in none is not in the file, and that is said.
  await paste(slot('"Ada"', 1, 0));
  assert.deepEqual(await save(), {
    said: 'No changes; left out, in no slot: the "Go" Button',
    text: lines(...swapped),
  });
  await paste(`stepOf('"Ada"').getInputTargetBlock('P1')`);
  const { said, text } = await save();
  assert.equal(said, `Saved ${FILE}`);
  assert.equal(text.split(`click the "Go" Button`).length, 3, text);
  assert.ok(!text.includes(`pb('')`), text);
});

test('a name that code cannot have is refused as the test is saved, and the file stays as it is', async (t) => {
  const spec = `import { pb, test } from 'playblocks';\n\ntest('p', async () => {\n  const total = await pb('run "tests/pay.spec.ts > Pays"');\n});\n`;
  const { page, save } = await open(t, spec);
  const call = (to: string) =>
    page.evaluate(
      `window.pbWorkspace.getAllBlocks(true).find((b) => b.type === 'pb_run').setFieldValue('${to}', 'SAVEAS')`,
    );
  for (const name of ['two words', 'new', '1st']) {
    await call(name);
    await page.click('#save');
    await page.waitForFunction(
      `document.querySelector('#status').textContent.includes('"${name}" is no name in code')`,
    );
  }
  await call('sum');
  assert.equal((await save()).text, spec.replace('total', 'sum'));
});

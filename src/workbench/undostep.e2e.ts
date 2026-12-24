// An edit of a step undone is the step as it was, and done again it is the step as it became: every
// phrase and value, the joins, the colon, the steps nested under it. What one act changes is one step to
// undo, and the file is saved as the blocks stand.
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
const SPEC = `import { pb, test } from 'playblocks';

test('p', async () => {
  await pb('click the "Save" Button with the "x" Text');
  await pb('enter "Ada" into the "Name" Textbox, then ensure the "Total" Text is visible');
  await pb('click the "Top" Button', async () => {
    await pb('click the "Under" Button');
  });
  await pb('if the "Total" Text is visible then click the "A" Button');
  await pb('run "tests/pay.spec.ts > Pays" as "paid"', async () => {
    await pb('click the "Paid" Button');
  });
});
`;

type Line = { sentence: string; body?: Line[] };

async function open(
  t: { after(fn: () => unknown): void },
  spec = SPEC,
): Promise<{ page: Page; dir: string }> {
  const dir = freshProject(t as never, { 'package.json': '{ "type": "module" }\n', [FILE]: spec });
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
    /** What stands in a slot of a step's phrase. */
    w.slotOf = (text: string, phrase: number, slot: number) =>
      w.stepOf(text).getInputTargetBlock(`P${phrase}`).getInputTargetBlock(`X${slot}`);
  });
  return { page, dir };
}

/** The steps as a save would write them, those under a step in it. */
const steps = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    const said = (list: any[] = []): any[] =>
      list.flatMap((b) =>
        b.kind === 'step'
          ? [{ sentence: b.sentence, ...(b.body ? { body: said(b.body) } : {}) }]
          : said(b.body),
      );
    return said(w.pbBlocks.save(w.pbWorkspace, '').blocks);
  }) as Promise<Line[]>;
/** Let what an edit brings about happen: the line is read again a moment after it changes, on a busy machine a longer one. */
async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(600);
  let was: string | undefined;
  for (;;) {
    const now = JSON.stringify(await steps(page));
    if (now === was) return;
    was = now;
    await page.waitForTimeout(200);
  }
}
const undone = (page: Page) => page.evaluate(() => (window as any).pbWorkspace.getUndoStack().length);

/** Each act in turn: what it makes of the steps, one undo that takes all of it back, and one redo that brings it again. */
async function eachWay(page: Page, acts: [name: string, act: () => Promise<unknown>, says: RegExp][]) {
  for (const [name, act, says] of acts) {
    const was = await steps(page);
    const from = await undone(page);
    await act();
    await settle(page);
    const now = await steps(page);
    assert.match(JSON.stringify(now), says, name);
    await page.keyboard.press('Control+z');
    await settle(page);
    assert.deepEqual(await steps(page), was, `${name}: undone`);
    assert.equal(await undone(page), from, `${name}: one step`);
    await page.keyboard.press('Control+Shift+z');
    await settle(page);
    assert.deepEqual(await steps(page), now, `${name}: done again`);
    await page.keyboard.press('Control+z');
    await settle(page);
    assert.deepEqual(await steps(page), was, `${name}: undone again`);
  }
}
/** Focus a block, as a click on it does. */
const focus = (page: Page, find: string) =>
  page.evaluate(`window.Blockly.getFocusManager().focusNode(${find})`);
/** What is drawn at a point taken there and let go so far from it, the way a mouse does it. */
async function carry(page: Page, from: [number, number], x: number, y: number) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 20, from[1] + 5, { steps: 4 });
  await page.mouse.move(from[0] + x, from[1] + y, { steps: 10 });
  await page.mouse.up();
}
/** Something drawn taken by its middle. */
const drop = async (page: Page, find: string, x: number, y: number) =>
  carry(
    page,
    (await page.evaluate(
      `(() => { const r = ${find}.getSvgRoot().getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
    )) as [number, number],
    x,
    y,
  );
async function save(page: Page): Promise<string> {
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page.waitForFunction(() =>
    /^(Saved|No changes)/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  return (await page.textContent('#status')) ?? '';
}

test('a line changed, undone and done again', async (t) => {
  const { page, dir } = await open(t);
  const run = (code: string) => page.evaluate(`(async () => { const S = window.pbSentence; ${code} })()`);
  const claim = (says: string) =>
    `const p = stepOf('"Ada"').getInputTargetBlock('P1'); p.setFieldValue('${says}', 'W' + p.tpl_.findIndex((x) => x.joint));`;
  await focus(page, `stepOf('"Save"')`);
  await eachWay(page, [
    [
      'a part clipped on',
      () => run(`await S.relayLine(stepOf('"Save"'), 'click the 2nd "Save" Button with the "x" Text');`),
      /click the 2nd \\"Save\\" Button with the \\"x\\" Text/,
    ],
    [
      'a part taken off',
      () => run(`await S.relayLine(stepOf('"Save"'), 'click the "Save" Button');`),
      /Save\\" Button"/,
    ],
    [
      'a phrase after it',
      () => run(`await S.appendPhrase(stepOf('"Save"'), 'click the "B" Button');`),
      /Text, then click the \\"B\\" Button/,
    ],
    [
      'an if after it, which brings a colon and a place for steps',
      () => run(`await S.appendPhrase(stepOf('"Save"'), 'if the "B" Button is visible');`),
      /Text, then if the \\"B\\" Button is visible then:/,
    ],
    ['a claim that takes a value', () => run(claim(' equals ')), /Total\\" Text equals \\"…\\"/],
    [
      'a value read as a kind',
      async () => {
        await run(
          `Blockly.ContextMenuRegistry.registry.getItem('sb_v_kinds').callback({ block: slotOf('"Ada"', 0, 0) });`,
        );
        await page.locator('.sb-kinds-menu button', { hasText: 'lowercase' }).first().click();
      },
      /enter \\"Ada\\" lowercase into/,
    ],
    [
      'a phrase deleted',
      async () => {
        await focus(page, `stepOf('"Ada"').getInputTargetBlock('P1')`);
        await page.keyboard.press('Delete');
      },
      /"enter \\"Ada\\" into the \\"Name\\" Textbox"/,
    ],
    [
      'the first phrase deleted',
      async () => {
        await focus(page, `stepOf('"Ada"').getInputTargetBlock('P0')`);
        await page.keyboard.press('Delete');
      },
      /"ensure the \\"Total\\" Text is visible"/,
    ],
    [
      'a phrase dropped loose, a line of its own',
      () => drop(page, `stepOf('"Ada"').getInputTargetBlock('P1').getField('W0')`, 300, 400),
      /"enter \\"Ada\\" into the \\"Name\\" Textbox".*"ensure the/,
    ],
    [
      'a line deleted with the steps under it',
      async () => {
        await focus(page, `stepOf('"Top"')`);
        await page.keyboard.press('Delete');
      },
      /^(?!.*Under)/,
    ],
    [
      'the only step under a line deleted',
      async () => {
        await focus(page, `stepOf('"Under"')`);
        await page.keyboard.press('Delete');
      },
      /"click the \\"Top\\" Button"\}/,
    ],
    [
      'a run block deleted with the steps under it',
      async () => {
        await focus(page, `stepOf('pay.spec')`);
        await page.keyboard.press('Delete');
      },
      /^(?!.*Paid)/,
    ],
    ['an else', () => run(`S.addElse(stepOf('"A"'));`), /"else:"/],
    [
      'a line shown as text, the steps under it kept',
      () => run(`await pbToggleText(stepOf('"Top"'));`),
      /Top\\" Button","body":\[\{"sentence":"click the \\"Under/,
    ],
    [
      'a step picked from the list',
      async () => {
        await run(`pbOpenPicker({ after: stepOf('"Save"') });`);
        await page.waitForTimeout(400);
        await page.keyboard.type('click the "New" Button');
        await page.waitForTimeout(600);
        await page.keyboard.press('Enter');
      },
      /"x\\" Text"\},\{"sentence":"click the \\"New\\" Button"/,
    ],
  ]);
  assert.match(await save(page), /^No changes/);
  assert.equal(readFileSync(join(dir, FILE), 'utf8'), SPEC, 'all of it taken back, the file stays as it was');
});

test('a verb changed before a claim stays when the claim is undone; what is done again is saved', async (t) => {
  const { page, dir } = await open(t);
  const said = () => page.evaluate(() => (window as any).stepOf('"Ada"').sentence_());
  await page.evaluate(() =>
    (window as any).stepOf('"Ada"').getInputTargetBlock('P0').setFieldValue('paste ', 'W0'),
  );
  await settle(page);
  const typed = await said();
  assert.match(typed, /^paste "Ada"/);
  await page.evaluate(() => {
    const p = (window as any).stepOf('"Ada"').getInputTargetBlock('P1');
    p.setFieldValue(' equals ', `W${p.tpl_.findIndex((x: any) => x.joint)}`);
  });
  await settle(page);
  await focus(page, `stepOf('"Ada"')`);
  await page.keyboard.press('Control+z');
  await settle(page);
  assert.equal(await said(), typed);
  await page.keyboard.press('Control+Shift+z');
  await settle(page);
  // The step under a line, the only one, is gone from the file too.
  await focus(page, `stepOf('"Under"')`);
  await page.keyboard.press('Delete');
  await settle(page);
  await page.keyboard.press('Control+z');
  await settle(page);
  await page.keyboard.press('Control+Shift+z');
  await settle(page);
  assert.match(await save(page), /^Saved/);
  assert.equal(
    readFileSync(join(dir, FILE), 'utf8'),
    SPEC.replace('enter "Ada"', 'paste "Ada"')
      .replace(
        'Text is visible\');\n  await pb(\'click the "Top"',
        'Text equals "…"\');\n  await pb(\'click the "Top"',
      )
      .replace(`, async () => {\n    await pb('click the "Under" Button');\n  });`, ');'),
  );
});

test('a phrase, the steps under a line and a value are each one act, by the mouse and the keys', async (t) => {
  // With a run line that holds no steps: it gets a place for some while something is dragged.
  const spec = SPEC.replace(
    `async () => {\n`,
    `async () => {\n  await pb('run "tests/pay.spec.ts > Pays"');\n`,
  )
    .replace(
      /\}\);\n$/,
      `  await pb('click the "One" Button, then click the "Two" Button, then click the "Three" Button');\n});\n`,
    )
    .replace(
      `    await pb('click the "Under" Button');\n`,
      `    await pb('click the "Under" Button');\n    await pb('click the "Lower" Button');\n`,
    );
  const { page, dir } = await open(t, spec);
  /** Where a block or a field is drawn. */
  const at = (find: string) =>
    page.evaluate(
      `(() => { const r = ${find}.getSvgRoot().getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`,
    ) as Promise<{ x: number; y: number; w: number; h: number }>;
  const phrase = (says: string, k: number) => `stepOf('${says}').getInputTargetBlock('P${k}')`;
  /** A line taken by its edge, with those below it, and let go so far from there. */
  const pull = async (says: string, x: number, y: number) => {
    const r = await at(`stepOf('${says}')`);
    await carry(page, [r.x + 5, r.y + 8], x, y);
  };
  /** From one block's corner to another's. */
  const between = async (one: string, other: string) => {
    const [a, b] = [await at(one), await at(other)];
    return [b.x - a.x + 2, b.y - a.y - 2] as const;
  };
  /** How far the lines below the run line stand down while it has a place for steps. */
  const DOWN = 24;
  await focus(page, `stepOf('"Save"')`);
  await eachWay(page, [
    [
      'a phrase dropped in front of the first one of its line',
      async () => {
        const [x, y] = await between(phrase('"Ada"', 1), phrase('"Ada"', 0));
        await drop(page, `${phrase('"Ada"', 1)}.getField('W0')`, x, y + DOWN);
      },
      /"ensure the \\"Total\\" Text is visible, then enter \\"Ada\\" into the \\"Name\\" Textbox"/,
    ],
    [
      'the last of three phrases dropped in front of the first',
      async () => {
        const [x, y] = await between(phrase('"One"', 2), phrase('"One"', 0));
        await drop(page, `${phrase('"One"', 2)}.getField('W0')`, x, y + DOWN);
      },
      /"click the \\"Three\\" Button, then click the \\"One\\" Button, then click the \\"Two\\" Button"/,
    ],
    [
      'a phrase let go on the run line, a line of its own after it',
      async () => {
        const [x, y] = await between(phrase('"Ada"', 1), `stepOf('pay.spec')`);
        await drop(page, `${phrase('"Ada"', 1)}.getField('W0')`, x + 14, y + 30);
      },
      /Pays\\""\},\{"sentence":"ensure the \\"Total\\" Text is visible"\},\{"sentence":"click the \\"Save\\"/,
    ],
    [
      'the only phrase of a line dropped into another: the line goes',
      async () => {
        const [x, y] = await between(phrase('"Save"', 0), phrase('"Ada"', 0));
        await drop(page, `${phrase('"Save"', 0)}.getField('W0')`, x, y + DOWN);
      },
      /Pays\\""\},\{"sentence":"click the \\"Save\\" Button with the \\"x\\" Text, then enter \\"Ada\\"/,
    ],
    [
      'all steps under a line dragged off, loose',
      () => pull('"Under"', 500, 300),
      /"click the \\"Top\\" Button"\}.*\{"sentence":"click the \\"Under\\" Button"\},\{"sentence":"click the \\"Lower\\" Button"\}\]$/,
    ],
    [
      'all steps under a line dragged two lines up',
      async () => {
        const [x, y] = await between(`stepOf('"Under"')`, `stepOf('"Ada"')`);
        await pull('"Under"', x, y + DOWN);
      },
      /with the \\"x\\" Text"\},\{"sentence":"click the \\"Under\\" Button"\},\{"sentence":"click the \\"Lower\\" Button"\},\{"sentence":"enter/,
    ],
    [
      'a value typed in a slot',
      async () => {
        const f = await at(`slotOf('"Ada"', 0, 0).getField('T0')`);
        await page.mouse.click(f.x + f.w / 2, f.y + f.h / 2);
        await page.keyboard.press('Control+a');
        await page.keyboard.type('Bob');
        await page.keyboard.press('Enter');
      },
      /enter \\"Bob\\" into/,
    ],
  ]);
  assert.match(await save(page), /^No changes/);
  assert.equal(readFileSync(join(dir, FILE), 'utf8'), spec, 'all of it taken back, the file stays as it was');
});

test('the only step under a line dragged off by its phrase beside a run line is one act', async (t) => {
  const lines = (over: string) => `import { pb, test } from 'playblocks';

test('p', async () => {
  await pb('${over}', async () => {
    await pb('click the "E" Button');
  });
  await pb('run "tests/x.spec.ts > X"');
});
`;
  // Under a line of phrases, under a typed step and under a run line.
  for (const over of ['click the "D" Button', 'clack the "D" Butt on', 'run "tests/y.spec.ts > Y"']) {
    const { page, dir } = await open(t, lines(over));
    await focus(page, `stepOf('X')`);
    await eachWay(page, [
      [
        over,
        () => drop(page, `stepOf('"E"').getInputTargetBlock('P0').getField('W0')`, 400, 300),
        /X\\""\},\{"sentence":"click the \\"E\\" Button"\}\]$/,
      ],
    ]);
    assert.match(await save(page), /^No changes/);
    assert.equal(readFileSync(join(dir, FILE), 'utf8'), lines(over));
  }
});

test('a line taken back to what the file says is drawn as it was, without being read again', async (t) => {
  const { page } = await open(t);
  const quiet = () =>
    page.evaluate(`!!stepOf('"Save"').getInputTargetBlock('P0').getSvgRoot().closest('.sb-r-rest')`);
  assert.equal(await quiet(), false);
  await page.evaluate(`stepOf('"Save"').getInputTargetBlock('P0').setFieldValue('get ', 'W0')`);
  await page.waitForFunction(
    `!!stepOf('"Save"').getInputTargetBlock('P0').getSvgRoot().closest('.sb-r-rest')`,
  );
  await focus(page, `stepOf('"Save"')`);
  await page.keyboard.press('Control+z');
  await settle(page);
  assert.match(JSON.stringify(await steps(page)), /"click the \\"Save\\"/);
  assert.equal(await quiet(), false);
});

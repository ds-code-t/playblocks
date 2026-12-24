// What the Workbench writes is what it shows: every kind of block with every option it has is saved as it
// was opened, and is itself again once it was taken out and brought back, or copied; what a menu, a
// drop-down or a dialog changes on a block is undone on it and in the file alike; and nothing let go
// beside the open test gets into the file outside of it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { STRUCTURES } from './structures.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const FILE = 'tests/p.spec.ts';
const NAMES =
  'attempt, flow, hasValue, inBackground, isTrue, lock, log, pb, repeat, screen, step, table, test, verify, works, yaml';
const spec = (steps: string[], outside = '') =>
  `import { ${NAMES} } from 'playblocks';\n${outside}\ntest('p', async ({ page }) => {\n${steps.map((s) => `  ${s}\n`).join('')}});\n`;

async function open(
  t: { after(fn: () => unknown): void },
  src: string,
  view = 'p',
): Promise<{ page: Page; text: () => string }> {
  const dir = freshProject(t as never, {
    'package.json': '{ "type": "module" }\n',
    'data/users.yaml': '- name: Ada\n',
    [FILE]: src,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=${encodeURIComponent(FILE)}`);
  await page.waitForSelector(`body[data-ready][data-opened="${FILE}"]`);
  await page.evaluate(() => {
    const w = window as any;
    w.steps = () => {
      const out = [];
      for (let b = w.pbBlocks.rootOf(w.pbWorkspace).getInputTargetBlock('BODY'); b; b = b.getNextBlock())
        out.push(b);
      return out;
    };
    w.stepOf = (text: string) =>
      w.pbWorkspace.getAllBlocks(true).find((b: any) => b.sentence_?.().includes(text));
    /** Whether a block stands in a folded one. */
    const within = (b: any): boolean => {
      const up = b.getSurroundParent();
      return !!up && (up.isCollapsed() || within(up));
    };
    /** What the blocks show, and what a save would write. */
    w.now = async () => {
      const shown = w.pbWorkspace
        .getTopBlocks(true)
        .flatMap((x: any) => x.getDescendants(true))
        .filter((b: any) => !within(b))
        .map((b: any) => {
          const rows = b.inputList.filter((i: any) => i.isVisible() && !b.isCollapsed());
          const said = rows.map((i: any) => [
            i.name,
            ...i.fieldRow.filter((f: any) => f.isVisible()).map((f: any) => f.getText()),
          ]);
          return [b.type, b.isEnabled(), ...said];
        });
      const [{ text }] = await w.pbApi.call('spec.emit', { model: w.pbApp.currentModel() });
      return { shown: JSON.stringify(shown, null, 1), text, acts: w.pbWorkspace.getUndoStack().length };
    };
  });
  await page.evaluate(([file, view]) => (window as any).pbApp.open(file, true, view), [FILE, view]);
  await page.waitForTimeout(300);
  return { page, text: () => readFileSync(join(dir, FILE), 'utf8') };
}

type Now = { shown: string; text: string; acts: number };
/** What there is once an act and what it brings about are over. */
async function now(page: Page, wait = 120): Promise<Now> {
  await page.waitForTimeout(wait);
  return (await page.evaluate('now()')) as Now;
}
const focus = (page: Page, find: string) =>
  page.evaluate(`window.Blockly.getFocusManager().focusNode(${find})`);
async function save(page: Page): Promise<string> {
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#status')!.textContent);
  return (await page.textContent('#status')) ?? '';
}

const press = (name: string, more = '') => `await pb('click the "${name}" Button'${more});`;
const held = (name: string) => `async () => {\n    ${press(name)}\n  }`;
const PROFILE = `profile: { humanMode: 'full' }`;
const TABLE = 'table: table([["a"], [1]])';

/** Each kind of block with each option it has, as a test holds them. */
const STEPS = [
  `const r1 = await pb('try click the "A" Button with the "x" Text', { timeout: 300, ${PROFILE}, ${TABLE}, skip: true }, ${held('B')});`,
  press('One', `, { ${PROFILE} }`),
  `await pb('given "n" is "5"');`,
  `await pb('whenever the page loads, log "loaded"');\n  await pb('whenever a step takes over 30 seconds, log "slow"', ${held('C')});`,
  `await pb('whenever the page loads, log "off"', { skip: true });\n  const r4 = await pb('whenever a step ends, log "off"', { ${PROFILE}, skip: true }, ${held('BB')});`,
  `const r2 = await pb('verify run "tests/pay.spec.ts > Pays" as "paid"', ${held('D')});`,
  `const r3 = await pb('clack the "A" Butt on', { timeout: 5 }, ${held('E')});`,
  `await step('g', ${held('F')}, { box: true, skip: true });`,
  `const l1 = await log('Part', ${held('G')}, { type: 'container', done: 'ok', failed: async () => {\n    await pb('log "f"');\n  }, ifItFails: 'soft', name: 'n', screenshot: true, ${PROFILE}, ${TABLE}, skip: true });`,
  `await log('Admin part', ${held('H')}, { type: 'container', profile: 'admin' });`,
  `await log('using the "admin" Profile', ${held('I')}, { type: 'container', profile: 'admin', skip: true });`,
  `await verify('v', ${held('J')});`,
  `const l2 = await repeat({ while: isTrue(x), max: 50, counter: 'n', ${PROFILE}, skip: true }, async ({ n }) => {\n    ${press('K')}\n  });`,
  `await repeat({ until: 'the "Next" Button is hidden', check: 'bottom' }, ${held('L')});`,
  `await repeat({ forEvery: 'the "Order" Rows', context: true }, ${held('M')});`,
  `await repeat({ forEveryRow: table([["a", "b"], [1, 2]]) }, ${held('N')});`,
  `await repeat({ forEveryRow: 'users' }, ${held('O')});`,
  `await repeat(3, ${held('P')});`,
  `const l3 = await lock({ key: 'k', slots: 2, gap: 5, weight: 1 }, ${held('Q')});`,
  `const l4 = await screen('Open account', ${held('R')}, { look: 'looks' });`,
  `if (isTrue( x )) {\n    ${press('S')}\n  } else {\n    ${press('T')}\n  }`,
  `if (await works(() => x)) {\n    ${press('U')}\n  }`,
  `if (x > 3) {\n    ${press('V')}\n  }`,
  `if (await attempt('q', ${held('W')})) {\n    ${press('X')}\n  } else if (await verify('q', ${held('Y')})) {\n    ${press('Z')}\n  }`,
  `for (const a of [1]) {\n    ${press('AA')}\n  }`,
  `await pb('save "{{table}}" to the test as "t"', {\n    with: {\n      table: table([\n        ["a"],\n        [1],\n      ], { header: 'side' }),\n    },\n  });`,
  `const d1 = {\n    "a": 1\n  };`,
  'const d2 = yaml`\na: 1\n`;',
  'const d3 = `<a>1</a>`;',
  `const n1 = 1;`,
  `const c1 = await many({ size: 'L', name: 'x' }, { as: 'first' });`,
  `await many({});`,
  `await one(page, 3);`,
  `inBackground('bg', () => many({ size: 'L' }));`,
];
const FLOWS = `
export const many = flow('Many', { inputs: { name: { kind: 'text' }, size: { kind: 'text', default: 'M' } }, box: true, sets: { ada: { name: 'Ada' } }, test: true }, async () => {
  await pb('log "m"');
});

const one = flow('One', async (page, n) => {
  await pb('log "o"');
});
`;

test('every kind of block, with each option it has, is saved as it was opened, and comes back as it was', async (t) => {
  // A kind of block added to the program, or an option of one, stands in these lists too.
  const said = [...STEPS, FLOWS].join('\n');
  for (const s of STRUCTURES)
    for (const p of s.parts)
      if (p.option) assert.match(said, new RegExp(`\\b${p.option}: `), `${s.name}: ${p.option}`);
  const src = spec(STEPS, FLOWS);
  for (const view of ['p', 'setup']) {
    const { page, text } = await open(t, src, view);
    if (view === 'p') {
      const types = await page.evaluate(() =>
        (window as any).pbWorkspace.getAllBlocks(false).map((b: any) => b.type),
      );
      for (const s of STRUCTURES)
        if (s.block && !['pb_flow', 'pb_describe'].includes(s.block))
          assert.ok(types.includes(s.block), `${s.name} is among them`);
    }
    const was = await now(page);
    assert.equal(was.text, src);
    const count = (await page.evaluate('steps().length')) as number;
    for (let k = 0; k < count; k++) {
      const [name, own] = (await page.evaluate(
        `[steps()[${k}].type + ': ' + steps()[${k}], steps()[${k}].isDeletable()]`,
      )) as [string, boolean];
      if (!own) continue;
      await focus(page, `steps()[${k}]`);
      await page.keyboard.press('Delete');
      assert.notEqual((await now(page)).text, src, name);
      await page.keyboard.press('Control+z');
      assert.deepEqual(await now(page), was, `${name}: taken out and brought back`);
      // A copy lies loose; put behind the last one it says the same, with a name of its own in code.
      await focus(page, `steps()[${k}]`);
      await page.keyboard.press('Control+c');
      await page.keyboard.press('Control+v');
      await now(page);
      const pair = (await page.evaluate(`(() => {
        const [copy, ...more] = pbBlocks.looseOf(pbWorkspace);
        if (!copy || more.length) return [];
        const bare = ({ raw, sig, ...b }) => b;
        const said = (b) => JSON.stringify(bare(pbBlocks.toModel(b)), (key, v) => (Array.isArray(v) && v[0]?.kind ? v.map(bare) : v));
        return [said(steps()[${k}]), said(copy)];
      })()`)) as string[];
      assert.equal(pair[1]?.replace(/("(?:name|saveAs)":"\w*?\d?)2"/, '$1"'), pair[0], `${name}: copied`);
      await page.keyboard.press('Control+z');
      const back = await now(page);
      assert.deepEqual([back.text, back.acts], [src, was.acts], `${name}: the copy undone, in one act`);
    }
    assert.match(await save(page), /^No changes/);
    assert.equal(text(), src);
  }
});

test('what a menu, a drop-down or a dialog changes is undone on the block and in the file alike', async (t) => {
  const src = spec([
    press('A'),
    `if (isTrue(x)) {\n    ${press('B')}\n  }`,
    `const n1 = 1;`,
    `await log('L', ${held('C')}, { done: 'ok' });`,
    `await repeat({ while: 'the "Next" Button is enabled' }, ${held('D')});`,
    `await pb('save "{{table}}" as "t"', {\n    with: {\n      table: table([\n        ["a"],\n        [1],\n      ]),\n    },\n  });`,
    `const d1 = {\n    "a": 1\n  };`,
    `await pb('whenever the page loads, log "loaded"');`,
  ]);
  const { page } = await open(t, src);
  const pick = (k: number, item: string) =>
    page.evaluate(
      ([k, item]) => {
        const w = window as any;
        const block = w.steps()[k];
        const scope = { block, focusedNode: block };
        const own: any[] = [];
        block.customContextMenu?.(own);
        const all = [
          ...w.Blockly.ContextMenuRegistry.registry.getContextMenuOptions(scope, new Event('x')),
          ...own,
        ];
        const o = all.find((x: any) => String(x.text) === item && x.enabled);
        if (!o) throw new Error(`no "${item}" among ${all.map((x: any) => x.text).join(', ')}`);
        return o.callback(scope, new Event('x'), new Event('x'), { x: 0, y: 0 });
      },
      [k, item] as const,
    );
  const set = (k: number, field: string, value: string) =>
    page.evaluate(`steps()[${k}].setFieldValue('${value}', '${field}')`);
  /** The dialog filled in by what a person types, and OK. */
  const cell = async (r: number, c: number, value: string) => {
    await page.fill(`#table-grid input[data-r="${r}"][data-c="${c}"]`, value);
    await page.click('#table-dialog button[value="ok"]');
  };
  const acts: [string, () => Promise<unknown>, RegExp, RegExp?][] = [
    [
      'If it fails',
      () => pick(0, 'If it fails: ignore it (true or false)'),
      /try click the "A"/,
      /if it fails: ignore/,
    ],
    ['Audit', () => pick(0, 'Audit this block (on / off)'), /audit: 'on'/],
    [
      'a table of its own',
      async () => {
        await pick(0, 'Table…');
        await cell(0, 0, 'who');
      },
      /table\(\[\["who"\], \[""\]\]\)/,
      /table: who · 1 row/,
    ],
    ['shown as text', () => pick(0, 'Show as text'), /click the "A"/, /"pb_step"/],
    ['True when', () => pick(1, 'True when: has a value'), /hasValue\(x\)/, /true when: has a value/],
    ['an else', () => pick(1, 'Add an else'), /\} else \{/, /"ELSE"/],
    [
      'an if that asks with steps',
      () => set(1, 'FORM', 'try'),
      /if \(await attempt\('the steps work'/,
      /"QUESTION"/,
    ],
    [
      'code',
      async () => {
        await page.evaluate(`document.querySelector('#blockly') && pbWorkspace && (() => {
        const g = steps()[2].getSvgRoot();
        g.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      })()`);
        await page.waitForSelector('.code-inline');
        await page.evaluate(() => {
          document.querySelector<HTMLTextAreaElement>('.code-inline textarea')!.value = 'const n1 = 5;';
        });
        await page.keyboard.press('Escape');
      },
      /const n1 = 5;/,
    ],
    [
      'steps when done',
      () => page.evaluate(`steps()[3].addHeld_('DONE')`),
      /done: async \(\) => \{/,
      /"DONE_STEPS"/,
    ],
    [
      'a repeat of another kind',
      () => set(4, 'MODE', 'rows'),
      /repeat\(\{ forEveryRow: /,
      /for every row of/,
    ],
    ['a repeat checked at the bottom', () => set(4, 'AT', 'bottom'), /check: 'bottom'/, /repeat again/],
    [
      'the cells of a table',
      async () => {
        await pick(5, 'Edit table…');
        await cell(1, 0, 'Bo');
      },
      /\["Bo"\]/,
    ],
    [
      'the text of a value',
      async () => {
        await pick(6, 'Edit text…');
        await page.evaluate(() => {
          (document.querySelector('#editor-text') as HTMLTextAreaElement).value = '{ "a": 2 }';
        });
        await page.click('#editor button[value="ok"]');
      },
      /"a": 2/,
    ],
    ['a whenever row', () => pick(7, 'Add a whenever row'), /loaded.*\n.*loaded/, /"ROW_1"/],
  ];
  const was = await now(page);
  assert.equal(was.text, src);
  for (const [name, act, writes, shows] of acts) {
    await act();
    const done = await now(page, 250);
    assert.match(done.text, writes, name);
    if (shows) assert.match(done.shown, shows, `${name}: on the block`);
    await focus(page, 'steps()[0]');
    await page.keyboard.press('Control+z');
    assert.deepEqual(await now(page, 250), was, `${name}: undone, in one act`);
    await page.keyboard.press('Control+Shift+z');
    const again = await now(page, 250);
    assert.deepEqual([again.text, again.shown], [done.text, done.shown], `${name}: done again`);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await now(page, 250), was, `${name}: undone again`);
  }
  assert.match(await save(page), /^No changes/);
});

test('a line let go around the open test lies loose, and stays out of the file outside the test', async (t) => {
  const src = `import { pb, test } from 'playblocks';

test('p', async () => {
  ${press('A')}
  ${press('B')}
});

test.describe('G', () => {
  test('q', async () => {
    ${press('A')}
    ${press('B')}
  });
});
`;
  for (const view of ['p', 'G › q']) {
    const { page } = await open(t, src, view);
    const at = (await page.evaluate(`(() => {
      let b = pbBlocks.rootOf(pbWorkspace);
      const out = [];
      for (; b; b = b.getParent()) {
        const r = b.getSvgRoot().querySelector(':scope > .blocklyPath').getBoundingClientRect();
        out.push([r.x, r.top], [r.x, r.bottom]);
      }
      return out;
    })()`)) as [number, number][];
    for (const [i, [x, edge]] of at.entries())
      for (const far of [4, 12, 20, 30, 40]) {
        const y = i % 2 ? edge + far : edge - far;
        const b = (await page.evaluate(
          `(() => { const r = stepOf('"B"').getSvgRoot().getBoundingClientRect(); return [r.x + 5, r.y + 8]; })()`,
        )) as [number, number];
        await page.mouse.move(...b);
        await page.mouse.down();
        await page.mouse.move(b[0] + 20, b[1] + 5, { steps: 4 });
        await page.mouse.move(x + 5, y + 8, { steps: 8 });
        await page.mouse.up();
        await now(page);
        // In the test it left, or parked: no statement of the file, nor of the group.
        const holds = await page.evaluate(() =>
          (window as any).pbApp
            .currentModel()
            .blocks.filter((b: any) => b.kind !== 'parked')
            .map((b: any) =>
              [b.kind, ...(b.kind === 'describe' ? b.body.map((x: any) => x.kind) : [])].join(' '),
            ),
        );
        assert.deepEqual(holds, ['code', 'test', 'describe test'], `${view}: ${y - edge} px`);
        await page.keyboard.press('Control+z');
        assert.equal((await now(page)).text, src, `${view}: ${y - edge} px, undone`);
      }
  }
});

test('two things of one name stop a save, a copy has a name of its own, and what stops a run is said', async (t) => {
  const src = spec([`const a = await pb('get the "Total" Text');`, press('A', `, ${held('B')}`)]);
  const { page, text } = await open(t, src);
  /** The copy put behind the last step. */
  const behind = `(() => { const b = steps().at(-1); b.nextConnection.connect(pbBlocks.looseOf(pbWorkspace)[0].previousConnection); })()`;
  await focus(page, 'steps()[0]');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  const { shown } = await now(page);
  assert.match(shown, /"→ a2"/, 'the copy shows its own name');
  await page.evaluate(behind);
  const copied = src.replace(/\}\);\n$/, `  const a2 = await pb('get the "Total" Text');\n});\n`);
  assert.equal((await now(page)).text, copied);
  // Given the first one's name by hand, no test of the file would load.
  await page.evaluate(`pbBlocks.setData(steps()[2], { ...pbBlocks.getData(steps()[2]), saveAs: 'a' })`);
  assert.match(await save(page), /^"a" is the name of two things in one place/);
  assert.equal(text(), src, 'nothing is written');
  await focus(page, 'steps()[2]');
  await page.keyboard.press('Control+z');
  assert.match(await save(page), /^Saved [^;]*$/);
  assert.equal(text(), copied);
  // The only phrase of a line that holds steps is taken out: the line stays, and says nothing.
  await focus(page, `stepOf('"A"').getInputTargetBlock('P0')`);
  await page.keyboard.press('Delete');
  await now(page);
  assert.match(
    await save(page),
    /^Saved .*; a step that says nothing stops the run: the one around click the "B" Button$/,
  );
});

test('code typed in the Code view is the file, whichever test is open', async (t) => {
  const two = (a: string, b: string) => `import { pb, test } from 'playblocks';

test('one', async () => {
  ${press(a)}
});

test('p', async () => {
  ${press(b)}
}); // the last
`;
  const { page, text } = await open(t, two('A', 'B'));
  await page.click('#code');
  await page.waitForSelector('#code-view:not([hidden])');
  await page.evaluate(
    (to) => {
      (document.querySelector('#code-text') as HTMLTextAreaElement).value = to;
    },
    two('C', 'D'),
  );
  await page.click('#code-apply');
  const applied = await now(page, 400);
  assert.equal(applied.text, two('C', 'D'));
  assert.match(
    applied.shown,
    /"pb_test"[\s\S]*"pb_line"[\s\S]*"D"/,
    'the test that was open, its steps read',
  );
  assert.match(await save(page), /^Saved/);
  assert.equal(text(), two('C', 'D'));
});

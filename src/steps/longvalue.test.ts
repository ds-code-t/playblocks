// What a failed check says of a long value: how it begins (or ends, where that was asked) and how long it is,
// where two that begin the same part, and which of many values decided it, never the whole of a reply a test
// holds against a word.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { currentScope, withScope } from '../data/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const WINDOW = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');
const ROW = '{"id":41}, word ';
const reply = ROW.repeat(20_000);

type Said = (line: string) => Promise<string>;
/** Run lines on the recorded window, its elements changed (by automation id or name), with values saved: what each failure says. */
async function onWindow(
  t: TestContext,
  saved: Record<string, unknown>,
  body: (said: Said) => Promise<void>,
  changes: Record<string, Record<string, unknown>> = {},
): Promise<void> {
  const file = join(tempDir(t, 'pb-long-'), 'orders.uia.json');
  const changed = JSON.parse(readFileSync(WINDOW, 'utf8'), (_, x) =>
    x?.runtimeId ? { ...x, ...(changes[x.automationId ?? x.name] ?? {}) } : x,
  );
  writeFileSync(file, JSON.stringify(changed));
  const d = await new WindowsDriver(RecordedUiaBackend.fromFile(file), { app: 'orders.exe' }).attach();
  await withScope('test', 'long values', async () => {
    for (const [name, value] of Object.entries(saved)) currentScope().set(name, value);
    await body(async (line) => {
      const e = await runOnDriver(driverHost(d), line, { timeout: 0 }).then(
        () => assert.fail(line),
        (x: Error) => x,
      );
      assert.ok(e.message.length < 2000, `${line}: ${e.message.length} letters`);
      assert.ok(!e.message.includes('\n'), `${line}: ${e.message}`);
      return e.message;
    });
  });
}

const BEGINS = /"(?:\{\\"id\\":41\}, word ?)+…" \(320000 letters\)/.source;

test('a failed check says how a long value begins and how long it is', async (t) => {
  const saved = {
    reply,
    other: `${reply.slice(0, 9000)}else ${reply.slice(9005)}`,
    // Two spaces more, and a capital, which `loosely` passes over.
    laid: `${reply.slice(0, 96).replace('word', 'Word')}  ${reply.slice(96, 9000)}else ${reply.slice(9005)}`,
    ids: Array.from({ length: 5000 }, (_, i) => `n${i}`),
    rows: Array.from({ length: 5000 }, (_, id) => ({ id })),
    note: { note: reply },
  };
  await onWindow(t, saved, async (said) => {
    assert.match(await said('ensure "{{reply}}" is "x"'), new RegExp(`^expected ${BEGINS} to be "x"$`));
    assert.match(
      await said('ensure "{{reply}}" contains "zz"'),
      new RegExp(`^expected ${BEGINS} to contain "zz"$`),
    );
    assert.match(
      await said('ensure "{{reply}}" is "{{other}}"'),
      new RegExp(`^expected ${BEGINS} to be ${BEGINS} \\(they differ from letter 9001 on\\)$`),
    );
    assert.match(
      await said('ensure "{{reply}}" is loosely "{{laid}}"'),
      /\(they differ from letter 9001 of the first and 9003 of the second on\)$/,
    );
    assert.match(await said('ensure "{{reply}}" is not "{{reply}}"'), /letters\)$/);
    assert.match(
      await said('ensure "{{other}}" does not contain "else"'),
      /letters\) not to contain "else" \(it is there from letter 9001 on\)$/,
    );
    assert.match(
      await said('ensure "{{reply}}" ends with "gone"'),
      /^expected "…(?:.*word)+" \(320000 letters\) to end with "gone"$/,
    );
    assert.match(await said('ensure {{rows}} is 5'), /^expected \[ \{ "id": 0 \}, .*… \(5000 items\) to be /);
    assert.match(await said('ensure {{note}} is "5"'), /^expected \{ "note": ".*… \(1 key\) to be "5"/);
    assert.match(await said('ensure "{{reply}}" is empty'), new RegExp(`; it is ${BEGINS}$`));
    assert.match(await said('get "{{reply}}" money'), /^"\{\\"id\\":41\}.*…" cannot be read as money/);
    // A short one is said whole.
    assert.match(await said('ensure "Ada" is "Bo"'), /^expected "Ada" to be "Bo"$/);
    // A margin is a part of what was expected.
    assert.match(await said('ensure 5 is 9 within 1'), /^expected "5" to be "9" within 1$/);
    assert.match(
      await said('ensure 5 does not equal 6 within 2'),
      /^expected "5" not to equal "6" within 2$/,
    );
  });
});

test('of many values, a failed check names those that decided it', async (t) => {
  const ids = Array.from({ length: 32 }, (_, i) => `n${i}`);
  const saved = {
    ids,
    most: ids.filter((x) => x !== 'n20').join(' '),
    few: ids.filter((x) => !/[0-4]$/.test(x)).join(' '),
  };
  await onWindow(t, saved, async (said) => {
    const list = /\("n0", .*"n9", … 32 items\)/.source;
    for (const [line, end] of [
      [
        'ensure "{{most}}" contains all of ({{ids}})',
        `to contain all of ${list}; it does not hold for "n20"`,
      ],
      [
        'ensure "{{few}}" contains all of ({{ids}})',
        `to contain all of ${list}; it does not hold for "n0", "n3", "n4" and 12 more`,
      ],
      ['ensure "n30" is none of ({{ids}})', `to be none of ${list}; it holds for "n30"`],
      [
        'ensure "n3 n14 n15" contains exactly 3 of ({{ids}})',
        `to contain exactly 3 of ${list}; it holds for "n1", "n3", "n14" and 1 more`,
      ],
      // None of them was met: there is none to name.
      ['ensure "b" is any of ({{ids}})', `to be any of ${list}`],
      // All of them are said.
      ['ensure "Ada" contains all of ("Ada" and "Bo")', 'to contain all of \\("Ada", "Bo"\\)'],
    ])
      assert.match(await said(line!), new RegExp(`${end}$`), line);
  });
});

test('a check of what values are says where two part and what decided it, as a check of their words does', async (t) => {
  const rows = (at: number) =>
    JSON.stringify({ rows: Array.from({ length: 300 }, (_, i) => ({ id: i === at ? 'x' : i })) }, null, 1);
  const ids = Array.from({ length: 12 }, (_, i) => `n${i}`);
  const many = Array.from({ length: 5000 }, (_, i) => `n${i}`);
  await onWindow(
    t,
    { a: rows(-1), b: rows(200), reply: `${reply}zebra`, ids, many },
    async (said) => {
      const field = 'the "Note" Textbox';
      for (const [line, end] of [
        ['ensure "{{a}}" json is "{{b}}" json', '(they differ in "rows", from item 201 on)'],
        [`ensure ${field} text is "{{reply}}"`, '(they differ from letter 320004 on)'],
        [`ensure ${field} is loosely "{{reply}}"`, '(they differ from letter 320004 on)'],
        [`ensure ${field} text does not contain "zebu"`, '(it is there from letter 320001 on)'],
        [`ensure ${field} contains all of ({{ids}})`, 'it does not hold for "n0", "n1", "n2" and 9 more'],
        ['ensure {{many}} does not contain "n3210"', '(it is there in item 3211)'],
        ['ensure {{ids}} contains none of ("zed" and "n7")', 'to contain none of ("zed", "n7")'],
      ])
        assert.equal((await said(line!)).slice(-end!.length), end, line);
    },
    { NoteBox: { value: `${reply}zebu` } },
  );
});

test('a text stays on one line of the message, and a name too long to look for is refused', async (t) => {
  await onWindow(
    t,
    { reply, zeros: '0'.repeat(5000) },
    async (said) => {
      assert.equal(
        await said('ensure the "Name" Textbox contains "x"'),
        'Textbox "Name" holds "Log\\nline two"; expected it to contain "x"',
      );
      assert.match(
        await said('ensure the "Name" Textbox does not exist'),
        /, but it holds "Log\\nline two"$/,
      );
      // A field of an app is read whole, and told as any long value is.
      assert.match(
        await said('ensure the "Note" Textbox does not contain "zebra"'),
        new RegExp(
          `^Textbox "Note" holds ${BEGINS.replace('320000', '320005')}; expected it not to contain "zebra" \\(it is there from letter 320001 on\\)$`,
        ),
      );
      assert.match(await said('ensure {{zeros}}'), /: it is "…" \(5000 letters\), which is not true$/);
      for (const line of [
        'click the "{{reply}}" Button',
        'in the "{{reply}}" Section, click the "Save" Button',
      ])
        assert.equal(await said(line), 'nothing is found by a name of 320000 letters: 10000 is the most');
    },
    { NameBox: { value: 'Log\nline two' }, NoteBox: { value: `${reply}zebra` } },
  );
});

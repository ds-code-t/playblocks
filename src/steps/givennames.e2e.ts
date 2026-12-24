// The names of given lines, read as the thing's own words would be: however deep in a phrase one stands, in a
// condition or a check on what is not there, and in a wait for what comes later. On a page and on a live
// session alike.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(async () => {
  clearLooseFlags();
  await browser?.close();
});

const press = (what: string) => `onclick="pressed.value += '${what} '"`;
const ROWS = `<output id="pressed"></output><button ${press('go')}>Go</button>
  <table><tr><th>Who</th><th></th></tr>${['Ada', 'Bo', 'Cy']
    .map((n) => `<tr><td>${n}</td><td><button ${press(n)}>Pick</button></td></tr>`)
    .join('')}</table>`;

const ASKS = `<output id="pressed"></output><button ${press('go')}>Go</button><button ${press('ask')}>Ask</button>
  <button onclick="pressed.value = prompt('Who?')">Prompt</button>
  <button onclick="document.body.insertAdjacentHTML('afterbegin', '<button>New</button>')">Move</button><table><tr><td>Ada</td></tr></table>`;
const FALSE_WORDS = '<button>Off</button><button>No</button><button>0</button>';

type Run = (line: string, timeout?: number) => Promise<unknown>;
/** A test of lines, each on a page of its own, from both sides. */
function both(
  title: string,
  html: string,
  fn: (run: Run, fresh: () => Promise<void>, side: 'page' | 'session') => Promise<void>,
) {
  for (const side of ['page', 'session'] as const)
    test(`${title} (${side})`, () =>
      withScope('test', 'given', async () => {
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        const run: Run = (line, timeout = 600) =>
          side === 'page' ? runSentence(page, line, { timeout }) : runOnDriver(host, line, { timeout });
        const fresh = () => page.setContent(html);
        await fresh();
        await fn(run, fresh, side);
      }));
}
const pressed = async () => ((await page.textContent('#pressed')) ?? '').trim();
const saved = (name: string) => String(resolve(`{{${name}}}`));

both('a name is worked out however deep in a phrase it stands', ROWS, async (run, fresh) => {
  for (const given of ['the 1st Cell in the 3rd Row', 'the 1st Cell text in the 3rd Row', '"Bo"']) {
    const named = async (line: string) => {
      await fresh();
      await run(`given "who" is ${given}`);
      await run(line);
      return pressed();
    };
    const there = 'the "Pick" Button in the Row containing {{who}}';
    assert.equal(await named(`click ${there}`), 'Bo');
    assert.equal(await named(`ensure ${there} is visible`), '');
    assert.equal(await named(`click ${there} and the "Go" Button`), 'Bo go');
    assert.equal(await named(`if ${there} is visible then click ${there}, else click the "Go" Button`), 'Bo');
    assert.equal(await named(`if able to click ${there} then log "yes", else click the "Go" Button`), 'Bo');
  }
});

both(
  'a name is worked out for a step that is a condition, a gesture and an answer',
  ASKS,
  async (run, fresh, side) => {
    const named = async (line: string) => {
      await fresh();
      await run('given "b" is the 2nd Button');
      await run('given "who" is the 1st Cell text');
      await run(line);
      return pressed();
    };
    assert.equal(await named('if click {{b}} then click the "Go" Button'), 'ask go');
    assert.equal(await named('if able to click {{b}} then click the "Go" Button'), 'ask go');
    assert.equal(await named('hover over the "Go" Button -> click {{b}}'), 'ask');
    // It is worked out before the gesture begins: nothing is looked for between its parts.
    assert.equal(await named('click the "Move" Button -> click {{b}}'), 'ask');
    // A driver by itself answers no dialog of its page.
    if (side === 'page')
      assert.equal(await named('click the "Prompt" Button, then answer {{who}} to the Dialog'), 'Ada');
  },
);

both('a condition on what is not there is told as in its own words', ROWS, async (run, fresh) => {
  const took = async (given: string, claim: string) => {
    await fresh();
    await run(`given "z" is ${given}`);
    await run(`if ${claim} then save "then" as "took", else save "else" as "took"`);
    return saved('took');
  };
  // A thing is not there, whatever is asked of it; that it is not so either.
  for (const given of ['the "Nope" Button', 'every "Nope" Button', 'any "Nope" Button', 'the "Nope" Buttons'])
    for (const claim of ['exists', 'is visible', 'is "Go"', 'is not "Go"', 'contains "o"', ''])
      assert.equal(await took(given, `{{z}} ${claim}`.trim()), 'else', `${given} ${claim}`);
  for (const given of ['the "Nope" Button', 'every "Nope" Button', 'any "Nope" Button'])
    assert.equal(await took(given, '{{z}} does not exist'), 'then');
  assert.equal(await took('(the "Go" Button and the "Nope" Button)', '{{z}} does not exist'), 'else');
  assert.equal(await took('the "Nope" Button', 'the "Go" Button and {{z}} are visible'), 'else');
  assert.equal(await took('(the "Go" Button and the "Nope" Button)', '{{z}} exists'), 'else');
  assert.equal(await took('(the "Go" Button and the "Nope" Button)', '{{z}}'), 'else');
  assert.equal(await took('the "Go" Button', '{{z}} is visible'), 'then');
  // A value that nothing gives is no answer: the step stops, so a misspelt name does not go unnoticed.
  for (const [given, claim] of [
    ['the "Nope" Cell text', 'is "Go"'],
    ['the "Nope" Cell money', 'is greater than "$100" money'],
    [`the "Nope" Button's label`, 'is not "Go"'],
    ['the "Nope" Button', `'s label is "Go"`],
    ['the first number in the "Nope" Section', 'is 5'],
    ['the first 2 "Nope" Buttons', 'are visible'],
  ] as const) {
    const line = claim.startsWith("'s") ? `{{z}}${claim}` : `{{z}} ${claim}`;
    await assert.rejects(took(given, line), { code: 'E_NOT_FOUND' }, `${given} ${claim}`);
  }
});

both(
  'a name on its own asks whether its thing is there, whatever the thing says',
  FALSE_WORDS,
  async (run) => {
    for (const what of ['the "Off" Button', 'the "No" Button', 'the "0" Button']) {
      await run(`given "z" is ${what}`);
      await run('if {{z}} then save "there" as "is", else save "gone" as "is"');
      assert.equal(saved('is'), 'there', what);
      await run('ensure {{z}}');
      await run('if {{z}} and {{z}} is visible then save "both" as "is", else save "gone" as "is"');
      assert.equal(saved('is'), 'both', what);
    }
    // A value is asked for its truth.
    await run('given "z" is the "Off" Button text');
    await run('if {{z}} then save "true" as "is", else save "false" as "is"');
    assert.equal(saved('is'), 'false');
  },
);

both('a check of none of any is a check of nothing', ROWS, async (run) => {
  await run('given "z" is any "Nope" Button');
  for (const claim of ['exists', 'is visible', 'is "Go"', 'is not "Go"', 'does not contain "Go"', 'is empty'])
    await assert.rejects(run(`ensure {{z}} ${claim}`, 200), claim);
  // It allows none where it is gone through.
  await run('for any of {{z}} as "b", click {{b}}');
  assert.equal(await pressed(), '');
});

const LATE = `<output id="pressed"></output><button ${press('go')}>Go</button><div id="d"></div>
  <section id="s" aria-label="Contact"><h2>Contact</h2><p></p></section><script>const come = () => setTimeout(() => {
    for (const n of [1, 2]) d.insertAdjacentHTML('beforeend', '<button onclick="pressed.value += ' + n + '">Late</button>');
    s.querySelector('p').textContent = 'ada@x.com';
  }, 300)</script>`;

both('a wait for a name sees what it names come, whatever that is', LATE, async (run, fresh) => {
  const waits = async (given: string, then = '') => {
    await fresh();
    await run(`given "z" is ${given}`);
    await assert.rejects(run('wait for {{z}}', 100), given);
    // One that was said not to be there is looked for anew.
    if (/^(?:every|any|the "Late")/.test(given)) await run('ensure {{z}} does not exist');
    await page.evaluate('come()');
    await run(`wait for {{z}}${then}`, 3000);
    return pressed();
  };
  const each = ', then for all of {{z}} as "b", click {{b}}';
  assert.equal(await waits('the 1st "Late" Button', ', then click {{z}}'), '1');
  for (const given of ['every "Late" Button', 'the "Late" Buttons', 'any "Late" Button'])
    assert.equal(await waits(given, each), '12', given);
  assert.equal(await waits('(the 2nd "Late" Button and the "Go" Button)', each), '2go');
  assert.equal(await waits('(the "Nope" Button or the 2nd "Late" Button)', ', then click {{z}}'), '2');
  await waits(`the 1st "Late" Button's label`, ', then save {{z}} as "label"');
  assert.equal(saved('label'), 'Late');
  await waits('the first email in the "Contact" Section', ', then save {{z}} as "mail"');
  assert.equal(saved('mail'), 'ada@x.com');
  // With a time beside it, one that never comes gives no.
  await fresh();
  await run('given "z" is every "Nope" Button');
  await run('if wait for {{z}} or 1 second then save "came" as "how", else save "never" as "how"');
  assert.equal(saved('how'), 'never');
});

both('a name that a line gives is changed and forgotten, read before or not', ROWS, async (run, fresh) => {
  const given = async (what: string, read: boolean, line: string) => {
    await fresh();
    await run(`given "x" is ${what}`);
    if (read) await run('get {{x}}');
    await run(line);
  };
  for (const read of [false, true]) {
    await given('every Button text in the Table', read, 'insert "c" into "x"');
    await run('save {{x}} as "now"');
    assert.deepEqual(resolve('{{$all(now)}}'), ['Pick', 'Pick', 'Pick', 'c'], `read before: ${read}`);
    await run('forget "now"');
    await given('the 1st Cell text in the 3rd Row', read, 'set "x" to "c"');
    await run('ensure {{x}} is "c"');
    // Forgotten, it is not worked out again.
    for (const what of [
      'the 1st Cell text in the 3rd Row',
      'the 3rd Row',
      'the 2nd number in "4 and 7"',
      '"Bo"',
    ]) {
      await given(what, read, 'forget "x"');
      await run('ensure {{x}} does not exist', 100);
    }
  }
});

both('a name given a map or a list by a reference is that map or list', ROWS, async (run, fresh) => {
  await run('save {{["Ada", "Cy"]}} as "two"');
  await run('set "users.ada.name" to "Ada"');
  await run('set "users.ada.age" to 36');
  for (const read of [false, true]) {
    await run('given "buyer" is {{users.ada}}');
    if (read) await run('get {{buyer}}');
    await run('ensure {{buyer.name}} is "Ada"');
    await run('set "buyer.name" to "Bo"');
    await run('save {{buyer}} as "now"');
    assert.deepEqual(resolve('{{now}}'), { name: 'Bo', age: 36 });
    // What it was given from stays as it was saved.
    assert.equal(saved('users.ada.name'), 'Ada');
  }
  for (const list of ['{{["Ada", "Cy"]}}', '{{$all(two)}}']) {
    await fresh();
    await run(`given "who" is ${list}`);
    await run('for all of {{who}} as "one", click the "Pick" Button in the Row containing {{one}}');
    assert.equal(await pressed(), 'Ada Cy', list);
  }
});

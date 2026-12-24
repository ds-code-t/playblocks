// `it` as a value, on a page, on a live session and in the steps of a test: what a phrase read, or what
// the thing it was on says, goes into the phrase after it; a get keeps nothing; a value slot that names a
// part of a thing gets what it says; and what runs beside a line never changes what `it` is there.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { resolve } from '../template/index.ts';
import { closeTestApps, openApp, setDesktopDriverFactory } from './apps.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(() => browser?.close());

const SHOP = `<title>Shop</title><h1>Shop</h1>
<label>Name <input id="name" value="Ada"></label>
<label>Amount <input id="amount"></label>
<label>Colour <select id="colour"><option>Red</option><option>Blue</option></select></label>
<table aria-label="Orders">
  <tr><td>A-1</td><td>$40.00</td></tr>
  <tr><td>A-2</td><td>$7.00</td></tr>
</table>
<button onclick="this.textContent = 'Saved'">Save</button>
<button id="gone" onclick="this.remove()">Remove</button>
<img alt="" id="logo" src="data:," width="9" height="9">`;

for (const how of ['page', 'session'] as const) {
  /** Lines of one test, and what each field holds after them. */
  const lines = (fn: (run: (s: string) => Promise<unknown>) => Promise<void>) =>
    withScope('test', 'it', async () => {
      await page.setContent(SHOP);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      await fn((s) =>
        how === 'page'
          ? runSentence(page, s, { timeout: 800 })
          : runOnDriver(host, s, { timeout: 800, scope: currentScope() }),
      );
    });
  const amount = () => page.locator('#amount').inputValue();

  test(`what a get read goes into the phrase after it, and is kept nowhere (${how})`, () =>
    lines(async (run) => {
      await run('get the 1st Cell in the "Orders" Table, then enter it into the "Amount" Textbox');
      assert.equal(await amount(), 'A-1');
      await run('get the "Name" Textbox, then set "x" to it');
      assert.equal(resolve('{{x}}'), 'Ada');
      await run('get "Blue", then select it from the "Colour" Dropdown');
      assert.equal(await page.locator('#colour').inputValue(), 'Blue');
      // It is the thing too, for a phrase that asks for one.
      await run('get the "Name" Textbox, then clear it');
      assert.equal(await page.locator('#name').inputValue(), '');
      // Told by what it holds, too.
      await run(
        'get the Row containing /A-2/ that contains "$7.00", then hover over it, then ensure it contains "A-2"',
      );
      await run('get every Row, then save them as "rows"');
      assert.equal(resolve('{{$count(rows)}}'), 2);
      assert.equal(resolve('{{rows[0].type}}'), 'Row');
      await run('get "{{x}}" as "y", then save "{{y}}!" as "z"');
      assert.equal(resolve('{{z}}'), 'Ada!');
    }));

  test(`of one thing or another it is the first there is, as an action takes it (${how})`, () =>
    lines(async (run) => {
      await page.evaluate(`document.body.insertAdjacentHTML('beforeend', '<button>Archive</button><button>Delete</button>');
        window.did = []; document.addEventListener('click', (e) => did.push(e.target.textContent));`);
      const did = async (line: string): Promise<unknown> => {
        await page.evaluate('did.length = 0');
        await run(line);
        return page.evaluate('did');
      };
      const either = 'the "Archive" Button or the "Delete" Button';
      assert.deepEqual(await did(`click ${either}`), ['Archive']);
      assert.deepEqual(await did(`get ${either}, then click it`), ['Archive']);
      assert.deepEqual(await did(`save ${either} as "b", then click it`), ['Archive']);
      assert.deepEqual(await did('save "b" as "c", then click {{b}}'), ['Archive']);
      assert.deepEqual(await did('get the "Nope" Button or the "Delete" Button, then click it'), ['Delete']);
      // As many as the one that is there says, and each only where one is meant.
      assert.deepEqual(await did('get every "Nope" Button or every Cell, then click them'), [
        'A-1',
        '$40.00',
        'A-2',
        '$7.00',
      ]);
      await assert.rejects(run('get the Cell or the "Delete" Button'), /4 elements match Cell/);
      // A value in front is no thing to click.
      await assert.rejects(run('get "x" or the 1st Cell, then click it'), /"it" has nothing to refer to/);
      const both = 'the "Archive" Button and the "Delete" Button';
      assert.deepEqual(await did(`get ${both}, then click them`), ['Archive', 'Delete']);
      assert.deepEqual(await did(`save ${either} as "b"`), []);
      assert.equal(resolve('{{b.text}}'), 'Archive', 'it is kept as the thing it is');
      // Both of them are waited for, and nothing is read of one alone.
      await assert.rejects(
        run('get the "Archive" Button and the "Nope" Button, then click them'),
        /no Button "Nope" was found/,
      );
      await page.evaluate(
        `setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<button>Late</button>'), 200)`,
      );
      assert.deepEqual(await did('get the "Later" Button or the "Late" Button, then click it'), ['Late']);
      // Where only a part of the first is there, the next is taken.
      const group = '((the "Archive" Button and the "Nope" Button) or the "Delete" Button)';
      assert.deepEqual(await did(`get ${group}, then click it`), ['Delete']);
      // The first is a list where it says so, of values too; and a name that nothing was saved as is none.
      await run(`get every number in "a 12" or "lit", then save "{{$type(it)}}" as "t"`);
      assert.equal(resolve('{{t}}'), 'array');
      await run('get {{nickname}} or "none" as "nick", then save {{nick}} as "called"');
      assert.equal(resolve('{{called}}'), 'none');
      assert.deepEqual(await did('save {{nickname}} or the "Delete" Button as "b", then click it'), [
        'Delete',
      ]);
      await run('save "Al" as "nickname", then save {{nickname}} or "none" as "called"');
      assert.equal(resolve('{{called}}'), 'Al');
      // One in every row is one of each.
      await run('save the 1st Cell in every Row as "firsts"');
      assert.deepEqual(resolve('{{$all(firsts).text}}'), ['A-1', 'A-2']);
    }));

  test(`what a thing says is it after a phrase on the thing (${how})`, () =>
    lines(async (run) => {
      // As it is when it is asked for: the press changed it.
      await run('click the "Save" Button, then enter it into the "Amount" Textbox');
      assert.equal(await amount(), 'Saved');
      await run('click the "Saved" Button, then set the "Amount" Textbox to "<{{it}}>"');
      assert.equal(await amount(), '<Saved>');
      await run('ensure the Cells are visible, then save them as "all"');
      assert.deepEqual(resolve('{{$all(all).text}}'), ['A-1', '$40.00', 'A-2', '$7.00']);
      await run('enter "Bo" into the "Amount" Textbox, then save it as "typed"');
      assert.equal(resolve('{{typed.value}}'), '<Saved>Bo');
      await run('if the "Name" Textbox is visible, set the "Amount" Textbox to it');
      assert.equal(await amount(), 'Ada');
      // A condition on a value is about no thing, and a context only says where to look.
      await run('get "7", then in the "Orders" Table, if "1" is "1", save it as "still"');
      assert.equal(resolve('{{still}}'), '7');
      await run('try click the "Nope" Button, then save it as "worked"');
      assert.equal(resolve('{{worked}}'), false);
    }));

  test(`a value that was given is compared as a value (${how})`, () =>
    lines(async (run) => {
      await run('get "$40" money, then ensure it is greater than "$7" money');
      await run('get "$40" money, then ensure it is "$40.00" money');
      await run('get "Ada", then ensure it contains "d", then ensure the "Name" Textbox is "Ada"');
      await run('get "Ada", then ensure the "Name" Textbox is it');
      await run('get "Ada", then ensure "Ada" equals it');
      // Where only a thing can stand it is still the thing before.
      await run(
        'hover over the 2nd Row, then get "5", then ensure it is visible, then save the 1st Cell in it as "id"',
      );
      assert.equal(resolve('{{id}}'), 'A-2');
      await assert.rejects(run('get "Ada", then ensure it is "Bo"'), /expected "Ada" to be "Bo"/);
      await assert.rejects(run('get "Bo", then ensure the "Name" Textbox is it'), /holds for 0 of 1/);
    }));

  test(`a value slot gets what a part of a thing says (${how})`, () =>
    lines(async (run) => {
      await run('set the "Amount" Textbox to the "Name" Textbox\'s label');
      assert.equal(await amount(), 'Name');
      await run('set the "Amount" Textbox to the "Name" Textbox value');
      assert.equal(await amount(), 'Ada');
      await run('click the "Name" Textbox, then set the "Amount" Textbox to its label');
      assert.equal(await amount(), 'Name');
      await run('set the "Amount" Textbox to 2 megabytes');
      assert.equal(await amount(), '2 megabytes');
      await run('set "rows" to the Rows\' count');
      assert.equal(resolve('{{rows}}'), 2);
    }));

  test(`what gives nothing leaves nothing to use, and says so (${how})`, () =>
    lines(async (run) => {
      const enter = 'enter it into the "Amount" Textbox';
      await assert.rejects(run(`log "hello", then ${enter}`), /returned nothing/);
      await assert.rejects(
        run(`click the "Save" Button, then wait for 1 millisecond, then ${enter}`),
        /returned nothing/,
      );
      await assert.rejects(run('set the "Amount" Textbox to the "Nope" Textbox value'), /nothing was found/);
      // So does a reference that finds nothing: what is told names the phrase that read it, and `{{it}}` is typed nowhere.
      for (const [line, before] of [
        [`get "{{nope}}", then ${enter}`, 'get "{{nope}}"'],
        ['get "{{nope}}", then set the "Amount" Textbox to it', 'get "{{nope}}"'],
        [`save "{{nope}}" as "y", then ${enter}`, 'save "{{nope}}" as "y"'],
        ['get "{{nope}}", then save it as "z"', 'get "{{nope}}"'],
      ] as const)
        await assert.rejects(run(line), (e: Error) => {
          assert.ok(e.message.includes(`the phrase before (${before}) returned nothing`), e.message);
          return true;
        });
      assert.equal(await amount(), '');
      // An empty text is a value.
      await run('set the "Amount" Textbox to "x", then get "", then set the "Amount" Textbox to it');
      assert.equal(await amount(), '');
    }));

  test(`a check of an it that is nothing is refused, whichever way it would go (${how})`, () =>
    lines(async (run) => {
      for (const line of [
        'ensure it is visible',
        'ensure it is not visible',
        'ensure it is "Ada"',
        'if it is visible, log "x"',
        // A place says where to look, and is no thing a phrase was on.
        'in the 2nd Row, if it contains "A-2", log "x"',
        'click it',
      ])
        await assert.rejects(run(line), /"it" has nothing to refer to/, line);
      // One that was there and went is not visible, and is no nothing.
      await run('hover over the "Remove" Button, then click it, then ensure it is not visible');
    }));
}

test('it is carried from a page into an app, and back', async (t) => {
  process.env.PLAYBLOCKS_DESKTOP_DIR = tempDir(t, 'pb-desktop-');
  const fixture = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'notepad.uia.json');
  const app = RecordedUiaBackend.fromFile(fixture);
  setDesktopDriverFactory((of) => new WindowsDriver(app, of).attach());
  t.after(async () => {
    await closeTestApps(undefined);
    setDesktopDriverFactory(undefined);
  });
  await page.setContent(SHOP);
  await openApp(undefined, { name: 'Notepad', by: 'me', cwd: process.cwd() });
  const run = (s: string) => runSentence(page, s, { timeout: 1500 });
  const type = 'in the "Notepad" App, enter it into the "Text Editor" Textbox';
  await withScope('test', 'apps', async () => {
    await run(`in the 1st Browser, get the "Name" Textbox, then ${type}`);
    assert.deepEqual(app.calls.at(-1), { fn: 'type', args: ['Ada'] });
    // The thing the phrase was on is over there, and what it says is read there.
    await run(`in the 1st Browser, click the "Save" Button, then ${type}`);
    assert.deepEqual(app.calls.at(-1), { fn: 'type', args: ['Saved'] });
    await run(
      'in the "Notepad" App, click the "File" Menu Item, then in the 1st Browser, set the "Amount" Textbox to it',
    );
    assert.equal(await page.locator('#amount').inputValue(), 'File');
    await run('in the "Notepad" App, enter "hello" into the "Text Editor" Textbox, then save it as "typed"');
    assert.equal(resolve('{{typed}}'), 'hello');
  });
});

test('what a line reads off the page is read anew in each pass of its loop', () =>
  withScope('test', 'passes', async () => {
    await page.setContent('<button onclick="this.textContent += 1">Add</button>');
    const names = '{{page: $join(elements[role=\\"button\\"].name)}}';
    await runSentence(page, `3 times, click the Button, then save "${names}" as "n"`, { timeout: 1500 });
    assert.deepEqual(resolve('{{$all(n)}}'), ['Add1', 'Add11', 'Add111']);
  }));

test('it goes with the line and the steps nested under it, whatever runs beside them', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';\nexport default defineConfig({ testDir: 'tests', use: { channel: 'chrome' } });\n`,
    'tests/it.spec.ts': `import { expect } from '@playwright/test';
import { data, flow, pb, repeat, resolve, test, trackedValues } from 'playblocks';

flow('Tick', async () => {
  for (let i = 0; i < 12; i++) await pb('get "tick", then wait for 40 milliseconds');
});

test.beforeEach(({ page }) => page.setContent(${JSON.stringify(SHOP)}));
const amount = (page) => page.locator('#amount').inputValue();

test('a run in the background and lines at once each have their own', async ({ page }) => {
  await pb('run "Tick" in the background');
  for (const who of ['one', 'two', 'three']) {
    await pb('get "' + who + '", then hover over the "Save" Button, then get "' + who + '", if the "Save" Button is visible, save "x" as "x", then get "' + who + '" as "n", then set the "Amount" Textbox to it');
    expect(await amount(page)).toBe(who);
  }
  await Promise.all(['a', 'b', 'c'].map((x) => pb('get "' + x + '", then save it as "' + x + '"')));
  expect(resolve('{{a}}{{b}}{{c}}')).toBe('abc');
  await pb('wait for the "Tick" Step');
});

test('each step nested under a line has what the line gave', async ({ page }) => {
  await pb('get the "Name" Textbox as "n":', async () => {
    await pb('click the "Save" Button');
    await pb('set the "Amount" Textbox to it');
    expect(await amount(page)).toBe('Ada');
    await pb('set the "Amount" Textbox to "{{n}}!"');
  });
  expect(await amount(page)).toBe('Ada!');
  const seen = [];
  await pb('for every Row in the "Orders" Table:', async () => {
    await pb('click the 2nd Cell');
    await pb('save it to the test as "row"');
    seen.push(String(data.get('row')));
  });
  expect(seen).toEqual(['A-1 $40.00', 'A-2 $7.00']);
  data.set('names', ['x', 'y']);
  await pb('for every Data in {{names}}:', async () => {
    await pb('log "beside"');
    await pb('save it to the test as "name"');
  });
  expect(resolve('{{$all(name)}}')).toEqual(['x', 'y']);
});

test('a flow has none of its caller\\'s, and hands back its own', async () => {
  flow('Alone', async () => {
    await expect(pb('save it as "x"')).rejects.toThrow(/returned nothing/);
    return 'from the flow';
  });
  await pb('get "outside", then run "Alone", then save it as "back"');
  expect(resolve('{{back}}')).toBe('from the flow');
  flow('Greet', { inputs: { name: { kind: 'text' } } }, async ({ name }) => 'Hello ' + name);
  data.set('buyer', { name: 'Ada' });
  await pb('get "{{buyer}}", then run "Greet" passing it, then save it as "said"');
  expect(resolve('{{said}}')).toBe('Hello Ada');
  await pb('get "Eve", then run "Greet" passing "name" set to it, then save it as "said"');
  expect(resolve('{{said}}')).toBe('Hello Eve');
});

test('a flow has none of the element its caller stands in, and its lines have what its lines gave', async ({ page }) => {
  flow('Look', async () => {
    await pb('get "5"');
    await pb('save it to the test as "got"');
  });
  flow('Take it', async () => void (await pb('save it to the test as "taken"')));
  flow('Press it', async () => void (await pb('click it')));
  flow('Inside', async () => {
    await pb('in the 1st Cell:', async () => pb('save it to the test as "cell"'));
  });
  const row = 'the 2nd Row in the "Orders" Table';
  for (const line of ['run "Look"', 'in ' + row + ', run "Look"', 'for every Row in the "Orders" Table, run "Look"']) {
    data.set('got', '');
    await pb(line);
    expect(resolve('{{got}}'), line).toBe('5');
  }
  for (const run of ['in ' + row + ', run', 'for every Row in the "Orders" Table, run']) {
    await expect(pb(run + ' "Take it"')).rejects.toThrow(/returned nothing/);
    await expect(pb(run + ' "Press it"', { timeout: 500 })).rejects.toThrow(/nothing to refer to/);
  }
  // Called from code under a colon, too; there the steps of the caller have it, and those of a colon of the flow's own.
  await pb('in ' + row + ':', async () => {
    await expect(pb('run "Take it"')).rejects.toThrow(/returned nothing/);
    await pb('run "Inside"');
    await pb('save it to the test as "row"');
  });
  expect(resolve('{{cell}}')).toBe('A-2');
  expect(resolve('{{row}}')).toBe('A-2 $7.00');
});

test('each step of a loop in code starts with the element of its pass, whatever the one above it gave', async () => {
  await repeat({ forEvery: 'Row in the "Orders" Table', context: true }, async () => {
    await pb('get "5"');
    await pb('save it to the test as "member"');
  });
  expect(resolve('{{$all(member)}}').map(String)).toEqual(['A-1 $40.00', 'A-2 $7.00']);
});

test('a loop over it goes over what the phrase before gave, and says so of what is no list', async () => {
  const over = async (first) => {
    data.set('seen', 'none');
    await pb(first + ', then for every Data in it as "d", save "{{d}}" as "seen"');
    return resolve('{{seen}}');
  };
  expect(await over('click the "Save" Button')).toBe('Saved');
  expect(await over('ensure the "Name" Textbox is visible')).toBe('Ada');
  expect(await over('get every Cell')).toBe('$7.00');
  data.set('names', ['x', 'y']);
  expect(await over('get "{{names}}"')).toBe('y');
  await pb('get "{{names}}"');
  const gone = [];
  await repeat({ forEvery: 'Data in it' }, async ({ item }) => void gone.push(item));
  expect(gone).toEqual(['x', 'y']);
  await expect(over('get "abc"')).rejects.toThrow(/this is a text, and no list or map to look in/);
  await expect(over('get 5')).rejects.toThrow(/this is a number, and no list or map to look in/);
  await expect(over('wait for 1 millisecond')).rejects.toThrow(/the phrase before \\(wait for 1 millisecond\\) returned nothing/);
  await expect(pb('for every Data in "x" as "d", log "{{d}}"')).rejects.toThrow(/this is a text/);
});

test('an input set to it is the thing the phrase before was on', async ({ page }) => {
  flow('Press', { inputs: { button: { kind: 'Button' } } }, async () => pb('click {{button}}, then get its label'));
  await pb('hover over the "Save" Button, then run "Press" passing "button" set to it, then save it as "pressed"');
  expect(resolve('{{pressed}}')).toBe('Saved');
  await pb('get the "Name" Textbox, then run "Greet" passing "name" set to it, then save it as "said"');
  expect(resolve('{{said}}')).toBe('Hello Ada');
});

test('a get keeps nothing past its line', async () => {
  await pb('get the "Name" Textbox as "n", then log "{{n}}"');
  expect(resolve('{{$default(n, "none")}}')).toBe('none');
});

test('what a value slot names is read in the browser it says, and used where the line is', async () => {
  const at = (who) => 'data:text/html,' + encodeURIComponent('<title>' + who + '</title><table><tr><td>' + who + '-1</td></tr></table><label>Name <input></label>');
  for (const who of ['Alice', 'Bob']) await pb('open a new Browser as "' + who + '", then navigate to "' + at(who) + '"');
  const typed = async (who) => {
    await pb('in the "' + who + '" Browser, save the "Name" Textbox value as "typed"');
    return resolve('{{typed}}');
  };
  await pb('enter the 1st Cell text in the "Alice" Browser into the "Name" Textbox');
  expect([await typed('Alice'), await typed('Bob')]).toEqual(['', 'Alice-1']);
  await pb('set the "Name" Textbox to the 1st Cell text');
  expect(await typed('Bob')).toBe('Bob-1');
  await pb('in the "Alice" Browser, save the 1st Cell as "cell"');
  await pb('set the "Name" Textbox to "", then enter the {{cell}} text into the "Name" Textbox');
  expect([await typed('Alice'), await typed('Bob')]).toEqual(['', 'Alice-1']);
  await pb('in the "Alice" Browser, save the "Name" Textbox as "field"');
  await expect(pb('enter the 1st Cell text into {{field}}')).rejects.toThrow(/kept in another browser/);
  await pb('enter the 1st Cell text in the "Bob" Browser into {{field}}');
  expect(await typed('Alice')).toBe('Bob-1');
  await pb('track the title under "page"');
  await pb('track the 1st Cell text in the "Alice" Browser under "page"');
  expect(trackedValues('page').map((x) => x.value)).toEqual(['Bob', 'Alice-1']);
});
`,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed], [9, 0], JSON.stringify(s).slice(0, 3000));
});

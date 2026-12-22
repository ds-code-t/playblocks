// A built-in profile switches itself on in a test, by what each page shows, and a name given to an
// element keeps what the frame has: a page that watches its own world sees nothing of either.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** The page counts what reads it in its own world. */
const WATCHED = `<script>
window.__reads = [];
const told = (on, name) => {
  const own = Object.getOwnPropertyDescriptor(on, name);
  const wrap = (f) => function (...a) { window.__reads.push(name); return f.apply(this, a); };
  Object.defineProperty(on, name, own.get ? { ...own, get: wrap(own.get) } : { ...own, value: wrap(own.value) });
};
for (const n of ['getAttribute', 'querySelectorAll', 'attributes', 'textContent']) told(n === 'textContent' ? Node.prototype : Element.prototype, n);
told(Document.prototype, 'querySelectorAll');
told(HTMLInputElement.prototype, 'value');
told(HTMLInputElement.prototype, 'checked');
told(window, 'getComputedStyle');
</script>`;

const GRID = `<!doctype html><title>Grid</title>${WATCHED}
<div class="MuiDataGrid-root"><div class="MuiDataGrid-row"><b class="MuiDataGrid-cell">Ada</b></div>
<div class="MuiDataGrid-row"><b class="MuiDataGrid-cell">Bo</b></div></div>
<label>Name <input value="Ada"></label><label><input type="checkbox" checked>Agree</label>
<button onclick="this.remove()">Go</button><a href="https://grid.test/plain">Leave</a>`;
const PLAIN = '<!doctype html><title>Plain</title><div class="grid">Ada</div><div class="ag-row">Bo</div>';

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, profile, test, trackedValues } from 'playblocks';

const serve = (page) => page.route('https://grid.test/**', (r) =>
  r.fulfill({ contentType: 'text/html', body: r.request().url().endsWith('/plain') ? ${JSON.stringify(PLAIN)} : ${JSON.stringify(GRID)} }));

test('auto', async ({ page }) => {
  await serve(page);
  await pb('navigate to "https://grid.test/"');
  await pb('ensure exactly 2 Rows are visible');
  await pb('ensure the 2nd Cell is "Bo"');
  await pb('in the 2nd Row, ensure exactly 1 Cell is visible');
  await pb('ensure the "Name" Textbox is visible as "name", then track "{{name}}" under "kept"');
  await pb('ensure the "Agree" Checkbox is visible as "agree", then track "{{agree}}" under "kept"');
  await pb('click the "Go" Button as "go", then track "{{go}}" under "kept"');
  const reads = await page.evaluate('[...window.__reads]');
  const watched = await page.evaluate("document.querySelector('a').getAttribute('href') && window.__reads.length");
  await pb('click the "Leave" Link as "leave", then track "{{leave}}" under "kept"');
  await pb('ensure no Row is visible');
  writeFileSync('auto.json', JSON.stringify({ reads, watched, kept: trackedValues('kept').map((v) => v.value) }));
});

test('pinned off', async ({ page }) => {
  profile({ builtInProfiles: { mui: 'off' } });
  await serve(page);
  await pb('navigate to "https://grid.test/"');
  await pb('ensure no Row is visible');
});
`;

test('built-in profiles switch on by the frame, names are read from it, and the page sees no read', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'grid.spec.ts': SPEC,
  });
  const r = await runTests(dir, {});
  assert.equal(r.failed, 0, JSON.stringify(r).slice(0, 2000));
  const seen = JSON.parse(readFileSync(join(dir, 'auto.json'), 'utf8'));
  assert.deepEqual(seen.reads, [], 'nothing was read in the page');
  assert.equal(seen.watched, 1, 'and a read there would have been told');
  assert.deepEqual(seen.kept, ['Ada', 'true', 'Go', 'Leave'], 'what a click took away keeps what it showed');
  const logs = readdirSync(join(dir, 'playblocks-results'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .map(
      (f) =>
        readFileSync(join(dir, 'playblocks-results', f), 'utf8').match(/built-in profiles: [^"\\]*/g) ?? [],
    );
  assert.deepEqual(
    logs.toSorted((a, b) => a.length - b.length),
    [[], ['built-in profiles: the page: mui (Mui classes 5, MuiDataGrid 1)', 'built-in profiles: none']],
  );
});

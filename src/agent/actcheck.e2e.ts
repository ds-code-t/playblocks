// `act check` and `act uncheck` leave a box as they say, however old the snapshot its ref is from: each
// asks the page how the box is now, and presses only where that differs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><title>Boxes</title><h1>Total</h1>
<label><input type="checkbox" id="box" onclick="presses++"> Agree</label>
<div role="checkbox" aria-checked="mixed" tabindex="0" id="all" onclick="turn(this)">All rows</div>
<script>
let presses = 0;
// One ticked in part is ticked by a press, and each press after it turns it.
function turn(e) { e.setAttribute('aria-checked', String(e.getAttribute('aria-checked') !== 'true')); presses++; }
</script>`;

test('a box is checked or not as said, twice in a row too, from a ref of an old snapshot', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const cwd = tempDir(t, 'pb-actcheck-');
  const cli = async (...argv: string[]): Promise<Envelope> => {
    const r = await main(argv, { out: () => {}, cwd, env: {} });
    assert.ok(r.ok, `${argv.join(' ')}: ${JSON.stringify(r.err)}`);
    return r;
  };
  t.after(async () => {
    await main(['session', 'stop', '--all'], { out: () => {}, cwd, env: {} });
    await main(['host', 'stop'], { out: () => {}, cwd, env: {} });
    server.close();
  });
  await cli('session', 'start', `http://127.0.0.1:${(server.address() as { port: number }).port}/`);
  const lines = ((await cli('snap')).items ?? []).map(String);
  const refOf = (name: string) =>
    lines
      .find((l) => l.includes(`checkbox "${name}"`))!
      .trim()
      .split(' ')[0];
  const [box, all] = [refOf('Agree'), refOf('All rows')];
  /** Whether a box is ticked, and how often the boxes were pressed, as the page says. */
  const now = async (js: string) =>
    (await cli('eval', `(${js}) + ' ' + presses`, '--mode', 'full'))
      .items!.map((x) => JSON.stringify(x))
      .join();
  const ticked = () => now("document.getElementById('box').checked");
  for (const [word, is] of [
    ['check', 'true 1'],
    ['check', 'true 1'],
    ['uncheck', 'false 2'],
    ['uncheck', 'false 2'],
  ]) {
    await cli('act', word, box);
    assert.match(await ticked(), new RegExp(is), word);
  }
  // Ticked by the page since the snapshot: nothing to press.
  await cli('eval', "document.getElementById('box').checked = true", '--mode', 'full');
  await cli('act', 'check', box);
  assert.match(await ticked(), /true 2/);
  // One ticked in part is not unticked: pressed, and once more where the press ticked it.
  await cli('act', 'uncheck', all);
  assert.match(await now("document.getElementById('all').getAttribute('aria-checked')"), /false 4/);
  await cli(
    'eval',
    "Object.assign(document.getElementById('box'), { checked: false, indeterminate: true })",
    '--mode',
    'full',
  );
  await cli('act', 'uncheck', box);
  assert.match(
    await now("[document.getElementById('box').checked, document.getElementById('box').indeterminate]"),
    /false,false 6/,
  );
  // What is no box is refused, and not pressed.
  const text = await main(['act', 'check', 'the "Total" Heading'], { out: () => {}, cwd, env: {} });
  assert.match(String(text.err?.msg), /heading "Total" is no box that is checked or not/);
});

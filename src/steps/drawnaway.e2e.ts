// What a page draws away while it is given its input: a field filled in part and drawn anew holds the whole text in
// the end, once, a box of tags and a scanner's field have what they were given once, and what is dragged is dropped,
// on a page and on a live session alike, each of several in a list that is loaded once more after each drop too. One
// the page draws anew at each letter says so.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/**
 * A form written as markup from what its script knows, drawn anew once, as `when` (an event) comes for the `nth`
 * time: what is in a field by then is kept, and the focus and the letters after it are not. Two of its fields take a
 * paste themselves, as they hear of it or of the input it is about to be.
 */
const form = (when: string, nth: number) => `<div id="t"></div><script>
const st = { note: '', remark: 'old text', tag: '', tags: [], scan: '', scans: [], code: '', codes: [], due: '', order: ['A', 'B', 'C'], times: 0 };
const field = (label, key, type, more, on) => '<p><label>' + label + ' <input type="' + type + '" value="' + st[key] + '" oninput="st.' + key + ' = this.value; ' + (more || '') + '"' + (on || '') + '></label></p>';
const pasted = (e) => { if (e.inputType && e.inputType !== 'insertFromPaste') return; e.preventDefault(); st.code = e.clipboardData?.getData('text') ?? e.data; taken('code', 'codes'); };
const taken = (key, all) => { st[all].push(st[key]); st[key] = ''; draw(); };
let held;
function draw() {
  t.innerHTML = field('Note', 'note', 'text') + field('Remark', 'remark', 'text') + field('Due', 'due', 'date')
    + field('Tags', 'tag', 'text', "if (/,$/.test(st.tag)) taken('tag', 'tags')")
    + field('Scan', 'scan', 'text', "if (st.scan.length > 3) taken('scan', 'scans')")
    + field('Code', 'code', 'text', '', ' onpaste="pasted(event)"') + field('Stamp', 'code', 'text', '', ' onbeforeinput="pasted(event)"')
    + st.order.map((n) => '<p class="it" style="margin: 0; padding: 10px; width: 200px"><button class="drag-handle" data-n="' + n + '">Move ' + n + '</button></p>').join('');
  for (const h of t.querySelectorAll('.drag-handle')) h.onpointerdown = () => { held = h; };
}
addEventListener('pointerup', (e) => {
  const at = document.elementFromPoint(e.clientX, e.clientY)?.closest('.it')?.firstChild.dataset.n;
  if (held?.isConnected && at) { st.order = st.order.filter((n) => n !== held.dataset.n); st.order.splice(2, 0, held.dataset.n); draw(); }
  held = undefined;
});
addEventListener('${when}', (e) => { if (e.target.closest?.('#t') && (++st.times === ${nth} || ${nth} < 0)) draw(); });
draw();
</script>`;

/** A line, and what the page knows in the end. */
const LINES: [line: string, know: string, want: string][] = [
  ['enter "hello there" into the "Note" Textbox', 'note', 'hello there'],
  ['paste "hello there" into the "Note" Textbox', 'note', 'hello there'],
  ['enter " and more" into the "Remark" Textbox', 'remark', 'old text and more'],
  ['set the "Remark" Textbox to "hello there"', 'remark', 'hello there'],
  ['clear the "Remark" Textbox', 'remark', ''],
  ['set the "Due" Date Box to "2026-12-24"', 'due', '2026-12-24'],
  ['enter "red," into the "Tags" Textbox', 'tags', 'red,'],
  ['enter "4711" into the "Scan" Textbox', 'scans', '4711'],
  ['paste "4711" into the "Scan" Textbox', 'scans', '4711'],
  ['paste "4711" into the "Code" Textbox', 'codes', '4711'],
  ['paste "4711" into the "Stamp" Textbox', 'codes', '4711'],
];
const DRAG: (typeof LINES)[number] = [
  'drag the "Move A" Drag Handle to the "Move C" Drag Handle',
  'order',
  'B,C,A',
];

/** A list that saves a field as it is left and is drawn anew then: the press on the next field draws that one away. */
const list = `<ul id="t"></ul><script>
const st = { lines: ['a', 'b', 'c'] };
const draw = () => { t.innerHTML = st.lines.map((v, i) => '<li>Line ' + (i + 1) + ' <input value="' + v + '" onchange="st.lines[' + i + '] = this.value; draw()"></li>').join(''); };
draw();
</script>`;
const EACH: [line: string, want: string][] = [
  ['set every Textbox to "y"', 'y,y,y'],
  ['enter "y" into every Textbox', 'ay,by,cy'],
  ['paste "y" into every Textbox', 'ay,by,cy'],
  ['clear every Textbox', ',,'],
  ['for every List Item, set the Textbox in it to "y"', 'y,y,y'],
];

/**
 * Rows that are dropped in a bin one by one, their list loaded once more after each drop, as the mouse comes to the
 * next one, presses it or carries it (`when`), and away for `back`: dragged by its own script, or as Chrome drags.
 */
const reloaded = (native: boolean, when: string, back: number) => `<table><tbody id="t"></tbody></table>
<section id="bin" aria-label="Bin" style="position: absolute; left: 400px; top: 20px; width: 200px; height: 200px"></section><script>
const st = { log: [] };
let rows = ['Ann', 'Bob', 'Cid', 'Dee'], held, due = false;
const draw = () => { t.innerHTML = rows.map((n) => '<tr draggable="${native}" data-n="' + n + '" style="height: 30px"><td style="width: 150px">' + n + '</td></tr>').join(''); };
const drop = (n) => { st.log.push(n); bin.textContent = st.log.length; rows = rows.filter((x) => x !== n); due = true; };
addEventListener('${when}', (e) => {
  if (!due || ('${when}' === 'pointermove' && !e.buttons) || (e.type === 'pointerover' && !e.target.closest?.('tr'))) return;
  due = false;
  t.innerHTML = '';
  ${back ? `setTimeout(draw, ${back})` : 'draw()'};
}, true);
${
  native
    ? `t.ondragstart = (e) => e.dataTransfer.setData('text', e.target.closest('tr').dataset.n);
bin.ondragover = (e) => e.preventDefault();
bin.ondrop = (e) => { e.preventDefault(); drop(e.dataTransfer.getData('text')); };`
    : `t.onpointerdown = (e) => { held = e.target.closest('tr'); e.preventDefault(); };
addEventListener('pointerup', (e) => { if (held?.isConnected && document.elementFromPoint(e.clientX, e.clientY) === bin) drop(held.dataset.n); held = undefined; });`
}
draw();
</script>`;

for (const how of ['page', 'session'] as const)
  test(`what is drawn away while it is given its input has it in the end, once (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const run = async (html: string, line: string) => {
      await page.goto('about:blank');
      await page.setContent(html);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      await withScope('test', 'away', () =>
        how === 'page'
          ? runSentence(page, line, { timeout: 2000 })
          : runOnDriver(host, line, { timeout: 2000 }),
      );
    };
    const wrong: string[] = [];
    const tried = async (when: string, nth: number, [line, know, want]: (typeof LINES)[number]) => {
      const said = await run(form(when, nth), line).then(
        () => '',
        (e: Error) => ` ${e.message}`,
      );
      const is = String(await page.evaluate(`st.${know}`));
      if (is !== want || said) wrong.push(`${line} (${when} ${nth}): ${is}${said}`);
    };
    for (const l of LINES)
      for (const [when, nth] of [
        ['none', 1],
        ['pointerover', 1],
        ['pointerdown', 1],
        ['click', 1],
        ['keydown', 1],
        ['input', 1],
        ['input', 3],
      ] as const)
        await tried(when, nth, l);
    for (const when of ['none', 'pointerdown', 'pointermove'])
      for (const nth of [1, 2]) await tried(when, nth, DRAG);
    for (const [line, want] of EACH) {
      const said = await run(list, line).then(
        () => '',
        (e: Error) => ` ${e.message}`,
      );
      const is = await page.evaluate("[...document.querySelectorAll('input')].map((i) => i.value).join()");
      if (is !== want || said) wrong.push(`${line}: ${is}${said}`);
    }
    for (const native of [false, true])
      for (const when of ['pointerover', 'pointerdown', native ? 'dragover' : 'pointermove'])
        for (const back of [0, 150]) {
          const said = await run(reloaded(native, when, back), 'drag every Row to the "Bin" Section').then(
            () => '',
            (e: Error) => ` ${e.message}`,
          );
          const is = String(await page.evaluate('st.log'));
          if (is !== 'Ann,Bob,Cid,Dee' || said)
            wrong.push(`dragged ${native ? 'by Chrome' : 'by a script'}, ${when} ${back}: ${is}${said}`);
        }
    assert.deepEqual(wrong, []);
    await assert.rejects(
      run(form('input', -1), 'enter "hello there" into the "Note" Textbox'),
      /drew the field anew while the text went in; it holds "h"/,
    );
  });

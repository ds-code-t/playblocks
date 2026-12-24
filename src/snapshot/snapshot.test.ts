import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import {
  parseMarkup,
  agentFacts,
  contrastRatio,
  identityOf,
  loadSnapshot,
  lineOf,
  markersIn,
  outline,
  query,
  queryOne,
  replay,
  Snapshot,
  type SnapshotFile,
  xpath,
} from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const fx = join(import.meta.dirname, 'fixtures');
const shopFile = JSON.parse(readFileSync(join(fx, 'shop.json'), 'utf8')) as SnapshotFile;
const shop = new Snapshot(shopFile);
const notepad = loadSnapshot(join(fx, 'notepad.json'));
const byName = (s: Snapshot, role: string, name: string) =>
  s.nodes.filter((n) => n.role === role && n.name === name);

function desk(html: string): Snapshot {
  return new Snapshot({ v: 1, kind: 'desktop', viewport: { width: 800, height: 600 }, html });
}

test('agent facts name a parked window and count the controls that can be acted on', () => {
  const open = desk(
    '<pb-window aria-label="PlayBlocks Test App" data-pb-box="0,0,800,600"><button data-pb-box="10,10,80,30">Go</button><p data-pb-box="10,50,40,16">Hi</p></pb-window>',
  );
  assert.equal(agentFacts(open).window, 'normal');
  assert.equal(agentFacts(open).targets, 1);
  const first = (sn: Snapshot) => outline(sn).split('\n')[0]!;
  assert.doesNotMatch(first(open), / window /);
  const parked = desk(
    '<pb-window aria-label="PlayBlocks Test App" data-minimized data-pb-display="none"><button data-pb-box="10,10,80,30">Go</button></pb-window>',
  );
  assert.equal(agentFacts(parked).window, 'minimized');
  assert.equal(agentFacts(parked).targets, 0);
  assert.match(first(parked), /^n\d+ window "PlayBlocks Test App" \[minimized\] fp:[0-9a-f]{12}$/);
  const wide = desk('<pb-window aria-label="Chat" data-maximized data-pb-box="0,0,800,600"></pb-window>');
  assert.equal(agentFacts(wide).window, 'maximized');
  assert.match(first(wide), /\[maximized\] fp:[0-9a-f]{12}$/);
  const page = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<button data-pb-box="10,10,40,20">Go</button><a href="#m" data-pb-box="60,10,40,20">More</a>',
  });
  assert.equal(agentFacts(page).window, undefined);
  assert.equal(agentFacts(page).targets, 2);
});

test('levels: visible, reachable, hidden', () => {
  const lvl = (q: string) => queryOne(shop, q, { mode: 'full' }).level;
  assert.equal(lvl('the "Home" Link'), 'visible');
  assert.equal(lvl('the "Checkout" Heading'), 'visible');
  assert.equal(lvl('the "Footer note" Text'), 'reachable');
  assert.equal(lvl('text=Internal note'), 'hidden'); // display:none, no controller
  assert.equal(lvl('text=Invisible text'), 'hidden'); // no contrast
  assert.equal(lvl('text=zero size'), 'hidden');
  assert.equal(lvl('the "Clipped" Link'), 'hidden'); // overflow hidden
  assert.equal(shop.nodes.find((n) => n.tag === 'script')?.level, 'hidden');
  assert.equal(shop.nodes.find((n) => n.el.getAttribute('type') === 'hidden')?.level, 'hidden');
  const c = shop.levelCounts();
  assert.ok(c.visible > 10 && c.reachable > 5 && c.hidden > 5);
});

test('reveal actions', () => {
  const rev = (q: string) => queryOne(shop, q).reveal;
  assert.deepEqual(rev('the "Footer note" Text'), [{ action: 'scroll', target: 'page', dx: 0, dy: 1210 }]);
  const later = queryOne(shop, 'the "Open later" Link');
  const list = shop.nodes.find((n) => n.el.getAttribute('class') === 'list')!;
  assert.deepEqual(later.reveal, [{ action: 'scroll', target: list.ref, dx: 0, dy: 350 }]);
  const summary = byName(shop, 'button', 'More options')[0];
  assert.deepEqual(rev('text=Gift wrap'), [{ action: 'expand', target: summary.ref }]);
  const controller = byName(shop, 'button', 'Show panel')[0];
  assert.deepEqual(rev('the "Panel link" Link'), [{ action: 'expand', target: controller.ref }]);
  const select = byName(shop, 'combobox', 'Color')[0];
  assert.deepEqual(rev('the "Blue" Option'), [{ action: 'open', target: select.ref }]);
  assert.deepEqual(rev('text=Far away'), [{ action: 'resize', target: 'window', width: 800, height: 3020 }]);
  assert.deepEqual(rev('the 2nd "Save" Button'), [{ action: 'dismiss', target: 'promo' }]);
});

test('human mode hides under-the-hood nodes; full mode sees them', () => {
  assert.equal(query(shop, 'text=Internal note').length, 0);
  assert.equal(query(shop, 'text=Internal note', { mode: 'full' }).length, 1);
  assert.throws(
    () => queryOne(shop, 'text=Internal note'),
    (e: { possibleCause: string }) => /not visible or reachable/.test(e.possibleCause),
  );
  assert.equal(query(shop, 'css=input[type=hidden]').length, 0);
  assert.equal(query(shop, 'css=input[type=hidden]', { mode: 'full' }).length, 1);
  assert.equal(query(shop, 'role=link', { level: 'reachable' }).length, 4);
});

test('a control is called by its own label, else by the words near it', () => {
  const email = shop.nodes.find((n) => n.el.getAttribute('id') === 'email')!;
  assert.equal(email.name, 'Email');
  assert.deepEqual([email.label?.near, email.label?.text], [true, 'Email']);
  const name = shop.nodes.find((n) => n.el.getAttribute('id') === 'name')!;
  assert.deepEqual([name.label?.near, name.label?.text], [undefined, 'Name']);
  assert.equal(queryOne(shop, 'the "Email" Textbox').ref, email.ref);
  assert.equal(queryOne(shop, 'the checked "Remember me" Checkbox').role, 'checkbox');
  assert.equal(query(shop, 'the unchecked Checkbox').length, 0);
  // An option of the list before it is that list's, and names no other.
  const lists = new Snapshot({
    ...shopFile,
    html: '<select><option>Red</option><option>Blue</option></select><select id="b"><option>Small</option></select>',
  });
  assert.equal(lists.nodes.find((n) => n.el.getAttribute('id') === 'b')!.name, '');
});

test('with no boxes, the words near a control are told by the order of the page', () => {
  const s = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<table><tr><td>Phone</td><td><input></td></tr></table>',
  });
  assert.equal(queryOne(s, 'the "Phone" Textbox').role, 'textbox');
});

test('queries: css, xpath, role, text, refs', () => {
  assert.equal(query(shop, 'css=nav a').length, 2);
  assert.equal(query(shop, '//nav/a[2]')[0].name, 'Orders');
  assert.equal(query(shop, "//a[normalize-space()='View']").length, 2);
  assert.equal(query(shop, "(//a[contains(@href,'/o/')])[last()]")[0].name, 'Open later');
  assert.equal(query(shop, "//form//button[@data-testid='save-main']").length, 1);
  assert.equal(query(shop, "//td[text()='A1']/../td[2]/a")[0].name, 'View');
  assert.equal(query(shop, '//input[not(@type)] | //select').length, 2);
  assert.equal(query(shop, 'role=button[name="Save"]').length, 2);
  assert.equal(query(shop, 'role=link[name*="open"]').length, 2);
  assert.equal(query(shop, 'text="Footer note"').length, 1);
  assert.equal(query(shop, 'text=footer').length, 1);
  const home = queryOne(shop, 'the "Home" Link');
  assert.equal(query(shop, home.ref)[0].name, 'Home');
  assert.equal(xpath(shop.doc, '/html/body/header/nav/a').length, 2);
});

test('element descriptions: ordinals and context', () => {
  const views = query(shop, 'the "View" Link');
  assert.equal(views.length, 2);
  const last = queryOne(shop, 'the last "View" Link in the "Orders" Table');
  assert.equal(last.ref, views[1].ref);
  assert.equal(queryOne(shop, 'the 1st "View" Link').ref, views[0].ref);
  assert.equal(queryOne(shop, 'the "View" Link near the "B2" Element').ref, views[1].ref);
  assert.equal(queryOne(shop, 'the 1st "Save" Button after the "Remember me" Element').level, 'visible');
  assert.equal(query(shop, 'the Textbox in the "Billing" Form').length, 2);
  assert.equal(queryOne(shop, 'the Link right of the "Home" Element').name, 'Orders');
  assert.equal(queryOne(shop, 'the Button containing "Sho"').name, 'Show panel');
  assert.throws(
    () => queryOne(shop, 'the "Save" Button'),
    (e: { code: string; candidates: string[] }) => {
      assert.equal(e.code, 'E_AMBIGUOUS');
      assert.equal(e.candidates.length, 2);
      return true;
    },
  );
  assert.throws(() => queryOne(shop, 'the "Nope" Button'), /nothing matches/);
});

test('sections and colors', () => {
  assert.deepEqual(
    ['banner', 'Main', 'Checkout', 'Billing', 'Promo'].filter(
      (s) => !shop.nodes.some((n) => n.section === s),
    ),
    [],
  );
  assert.equal(shop.byRef.get(queryOne(shop, 'the "Email" Textbox').ref)!.section, 'Billing');
  assert.equal(contrastRatio([0, 0, 0], [255, 255, 255]), 21);
  assert.equal(contrastRatio([255, 255, 255], [255, 255, 255]), 1);
});

test('identity replay: a lookalike in every row is found by its row, not its place (deep test)', () => {
  const rows = (names: string[]) =>
    new Snapshot({
      ...shopFile,
      html: `<table>${names
        .map(
          (n, i) =>
            `<tr data-pb-box="0,${i * 30},300,30"><td data-pb-box="0,${i * 30},100,30">${n}</td><td><button data-pb-box="200,${i * 30 + 5},60,20">Delete</button></td></tr>`,
        )
        .join('')}</table>`,
    });
  const before = rows(['Ann', 'Bob', 'Cy']);
  const id = identityOf(before, queryOne(before, 'the "Delete" Button in the Row containing "Bob"').ref);
  assert.equal(id.fingerprint?.context, 'Bob');
  const rowOf = (snap: Snapshot, ref: string) =>
    snap.ancestors(snap.node(ref)).find((a) => a.role === 'row')?.name;
  const inserted = rows(['Zed', 'Ann', 'Bob', 'Cy']);
  assert.equal(rowOf(inserted, replay(inserted, id).ref), 'Bob Delete');
  const gone = rows(['Ann', 'Cy']);
  assert.throws(
    () => replay(gone, id),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('identity replay: a renamed row stays its row by its key; with no key a changed row is not it', () => {
  const rows = (names: string[], keys = false) =>
    new Snapshot({
      ...shopFile,
      html: `<table>${names
        .map(
          (n, i) =>
            `<tr${keys ? ` data-key="k${n.length}${i}"` : ''} data-pb-box="0,${i * 30},300,30"><td data-pb-box="0,${i * 30},100,30">${n}</td><td><button data-pb-box="200,${i * 30 + 5},60,20">Delete</button></td></tr>`,
        )
        .join('')}</table>`,
    });
  const rowOf = (snap: Snapshot, ref: string) =>
    snap.ancestors(snap.node(ref)).find((a) => a.role === 'row')?.name;
  const before = rows(['Ann', 'Bob', 'Cy', 'Di']);
  const id = identityOf(before, queryOne(before, 'the "Delete" Button in the Row containing "Bob"').ref);
  // Renamed, with no id or key anywhere: the row it was in is gone, and nothing is guessed (the
  // closest is named in the failure).
  const renamed = rows(['Ann', 'Robert', 'Cy', 'Di']);
  assert.throws(
    () => replay(renamed, id),
    (e: { code: string; possibleCause?: string }) =>
      e.code === 'E_STALE_REF' && /closest now is/.test(e.possibleCause ?? ''),
  );
  // With row keys, its Delete is found by its row's key whatever the row is called now.
  const keyedRows = (names: string[]) =>
    new Snapshot({
      ...shopFile,
      html: `<table>${names
        .map(
          (n, i) =>
            `<tr data-id="${n === 'Robert' ? 'Bob' : n}" data-pb-box="0,${i * 30},300,30"><td data-pb-box="0,${i * 30},100,30">${n}</td><td><button data-pb-box="200,${i * 30 + 5},60,20">Delete</button></td></tr>`,
        )
        .join('')}</table>`,
    });
  const kb = keyedRows(['Ann', 'Bob', 'Cy']);
  const kdel = identityOf(kb, queryOne(kb, 'the "Delete" Button in the Row containing "Bob"').ref);
  const later = keyedRows(['Ann', 'Robert', 'Di']);
  const found = replay(later, kdel);
  assert.equal(found.by, 'key');
  assert.equal(rowOf(later, found.ref), 'Robert Delete');
  // A stable key keeps the row whatever its text and place.
  const keyed = rows(['Ann', 'Bob', 'Cy'], true);
  const kid = identityOf(keyed, queryOne(keyed, 'the Row containing "Bob"').ref);
  assert.equal(kid.fingerprint?.key, 'data-key=k31');
  const keyedLater = new Snapshot({
    ...shopFile,
    html: '<table><tr data-key="k31" data-pb-box="0,0,300,30"><td data-pb-box="0,0,100,30">Zoe</td></tr><tr data-key="k00" data-pb-box="0,30,300,30"><td data-pb-box="0,30,100,30">Ann</td></tr></table>',
  });
  assert.equal(keyedLater.node(replay(keyedLater, kid).ref).name, 'Zoe');
  // The same live element comes first, as long as its row's key agrees (a virtual list reuses one).
  const live = identityOf(kb, queryOne(kb, 'the "Delete" Button in the Row containing "Bob"').ref, {
    live: '77',
  });
  const liveRef = queryOne(later, 'the "Delete" Button in the Row containing "Robert"').ref;
  assert.equal(replay(later, live, { liveOf: (r) => (r === liveRef ? '77' : undefined) }).by, 'live');
  const reused = queryOne(later, 'the "Delete" Button in the Row containing "Di"').ref;
  assert.equal(replay(later, live, { liveOf: (r) => (r === reused ? '77' : undefined) }).ref, liveRef);
});

test('identity replay: each strategy, and stale refs', () => {
  const moved = new Snapshot({
    ...shopFile,
    html: shopFile.html
      .replace(/ data-pb-id="[^"]*"/g, '')
      .replace(
        '<h1 data-pb-box="10,70,300,40">Checkout</h1>',
        '<div><h1 data-pb-box="10,90,300,40">Checkout</h1></div>',
      )
      .replace('Remember me</label>', 'Remember me</label><span>new</span>'),
  });
  const saveMain = queryOne(shop, 'css=[data-testid=save-main]');
  assert.deepEqual(replay(moved, identityOf(shop, saveMain.ref)).by, 'key');
  const heading = queryOne(shop, 'the "Checkout" Heading');
  // Without a unique stable id, its text keys find it: its text, which no other heading shares.
  const r = replay(moved, identityOf(shop, heading.ref));
  assert.equal(r.by, 'text');
  assert.equal(moved.node(r.ref).name, 'Checkout');
  // Two "View" links share role and name; position tells them apart.
  const view2 = query(shop, 'the "View" Link')[1];
  const v = replay(moved, identityOf(shop, view2.ref));
  assert.equal(moved.node(v.ref).el.getAttribute('href'), '/b2');
  const gone = new Snapshot({ ...shopFile, html: '<p>empty</p>' });
  assert.throws(
    () => replay(gone, identityOf(shop, heading.ref)),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
  assert.throws(
    () => shop.node('n9999'),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('desktop markup: same roles, queries, levels, and identity by AutomationId', () => {
  assert.equal(queryOne(notepad, 'the "File" Menu Item').role, 'menuitem');
  const editor = queryOne(notepad, 'the "Text Editor" Textbox');
  assert.equal(notepad.node(editor.ref).value, 'hello');
  assert.equal(queryOne(notepad, 'the "Close" Button').level, 'visible');
  assert.equal(query(notepad, 'css=[automationid="15"]').length, 1);
  assert.equal(notepad.node(editor.ref).section, 'Untitled - Notepad');
  const id = identityOf(notepad, editor.ref);
  assert.deepEqual(id.strategies[0], { kind: 'attr', css: '[automationid="15"]' });
  assert.ok(id.strategies.some((s) => s.kind === 'native'));
  // Renamed, its AutomationId kept: found by it (the desktop's first trusted attribute).
  const renamed = new Snapshot({
    ...(JSON.parse(readFileSync(join(fx, 'notepad.json'), 'utf8')) as SnapshotFile),
    html: notepad.file.html.replace(/aria-label="Text Editor" /, ''),
  });
  const r = replay(renamed, id);
  assert.equal(r.by, 'key');
  assert.equal(r.via, 'automationid');
  // Its AutomationId and its name both gone, and no text of its own: still the only text box of
  // its window, the window found again by its own keys.
  const bareHtml = notepad.file.html
    .replace(/automationid="15" /, '')
    .replace(/aria-label="Text Editor" /, '');
  const bare = new Snapshot({
    ...(JSON.parse(readFileSync(join(fx, 'notepad.json'), 'utf8')) as SnapshotFile),
    html: bareHtml,
  });
  assert.equal(replay(bare, id).via, 'only');
  // A second text box in the window: nothing says which is the same one.
  const two = new Snapshot({
    ...(JSON.parse(readFileSync(join(fx, 'notepad.json'), 'utf8')) as SnapshotFile),
    html: bareHtml.replace(
      /(<textarea [^>]*><\/textarea>)/,
      '$1<textarea data-pb-box="0,60,800,20"></textarea>',
    ),
  });
  assert.throws(
    () => replay(two, id),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
  assert.match(outline(notepad), /menuitem "File"/);
});

test('outline is compact and marks reachable nodes', () => {
  const o = outline(shop);
  assert.match(o, /^# Main$/m);
  assert.match(o, /textbox "Email" \(label n\d+\)/);
  assert.match(o, /text "Footer note" ~scroll page dy=1210/);
  assert.ok(!o.includes('Internal note'));
  assert.ok(outline(shop, { mode: 'full' }).includes('"Internal note" !hidden'));
  assert.ok(o.length < 3000);
});

test('CLI ops on saved snapshots', async (t) => {
  const cwd = tempDir(t, 'pb-snap-');
  writeFileSync(join(cwd, 's.json'), JSON.stringify(shopFile));
  const io = { out: () => {}, cwd, env: {} };
  const q = await main(['snapshot', 'query', 's.json', 'the', 'last', '"View"', 'Link'], io);
  assert.equal((q.items as { name: string }[])[0].name, 'View');
  const hidden = await main(
    ['snapshot', 'query', 's.json', 'text=Internal note', '--surface', 'agent-human'],
    io,
  );
  assert.deepEqual(hidden.items, []);
  const full = await main(['snapshot', 'query', 's.json', 'text=Internal note', '--mode', 'full'], io);
  assert.equal(full.items?.length, 1);
  const o = await main(['snapshot', 'outline', 's.json'], io);
  assert.match((o.items as string[]).join('\n'), /Checkout/);
  const ref = (q.items as { ref: string }[])[0].ref;
  const node = await main(['snapshot', 'node', 's.json', ref], io);
  assert.equal((node.items![0] as { role: string }).role, 'link');
  const rp = await main(['snapshot', 'replay', 's.json', ref, 's.json'], io);
  assert.equal((rp.items![0] as { ref: string }).ref, ref);
});

test('select on snapshots: AND, OR, NOT, >>, colour, explain', async () => {
  const { select, explainText } = await import('../select/index.ts');
  const { snapshotBackend, deltaE, parseColor } = await import('./index.ts');
  const b = snapshotBackend(shop, { mode: 'full' });
  const names = (q: string) => select(b, q).nodes.map((n) => `${n.role}:${n.name}`);
  assert.deepEqual(names('role=button[name="Save"] AND css=[data-testid]'), ['button:Save']);
  assert.equal(names('role=button[name="Save"] AND NOT css=[data-testid]').length, 1);
  assert.deepEqual(names('the "Orders" Table >> role=link'), ['link:View', 'link:View']);
  assert.deepEqual(names('role=link[name="Home"] OR role=link[name="Orders"]'), ['link:Home', 'link:Orders']);
  assert.deepEqual(
    select(b, 'text=Invisible AND fg~white<2 AND bg~#fff').nodes.map((n) => n.text),
    ['Invisible text'],
  );
  const r = select(b, 'text=Invisible AND fg~black');
  assert.ok(explainText(r).includes('fg distance'));
  assert.ok(deltaE(parseColor('#d32f2f'), parseColor('#d32f2f')) < 0.001);
  assert.ok(deltaE(parseColor('red'), parseColor('blue')) > 40);
  // query() routes queries with operators through select
  assert.equal(query(shop, 'role=link[name="Home"] OR role=link[name="Orders"]').length, 2);
});

test('XPath 3 is picked by syntax or forced; XPath 1 stays homemade', async () => {
  const { select } = await import('../select/index.ts');
  const { snapshotBackend, xpathEngine } = await import('./index.ts');
  assert.equal(xpathEngine("//a[matches(., '^Op')]")?.engine, 'xpath3');
  assert.equal(xpathEngine('//a[contains(., "Op")]')?.engine, 'xpath1');
  assert.equal(xpathEngine('xpath3=//a')?.engine, 'xpath3');
  const b = snapshotBackend(shop, { mode: 'full' });
  const r = select(b, "xpath=//a[matches(string(.), '^Open')]");
  assert.deepEqual(
    r.nodes.map((n) => n.name),
    ['Open', 'Open later'],
  );
  assert.equal(r.stages[0].engine, 'xpath3');
  assert.equal(select(b, 'xpath3=//a[@href="/"]').nodes.length, 1);
  assert.equal(select(b, '//a[@href="/"]').stages[0].engine, 'xpath1');
  // A query() call with XPath 3 syntax goes through the same engine.
  assert.equal(query(shop, "//a[ends-with(@href, '/a1')]", { mode: 'full' }).length, 1);
});

test('XPath engine choice ignores words inside string literals', async () => {
  const { xpathEngine } = await import('./index.ts');
  assert.equal(xpathEngine("//a[contains(., 'let $x or map {')]")?.engine, 'xpath1');
  assert.equal(xpathEngine('(//li)[2]')?.engine, 'xpath1');
  assert.equal(xpathEngine("//a[matches(@href, 'x')]")?.engine, 'xpath3');
});

test('scrolling never needs a negative range: a page a scrollbar narrower than the window', async () => {
  const { scrollDelta } = await import('./snapshot.ts');
  // 1265 px of page in a 1280 px window: the sideways range is 0, not -15, and nothing moves.
  assert.equal(
    scrollDelta({ x: 10, y: 2200, w: 80, h: 30 }, { x: 0, y: 0, w: 1280, h: 800 }, 'x', 0, 1265 - 1280),
    0,
  );
  assert.equal(
    scrollDelta({ x: 10, y: 2200, w: 80, h: 30 }, { x: 0, y: 0, w: 1280, h: 800 }, 'y', 0, 2267 - 785),
    1482,
  );
  // As a person scrolls: to the middle, or as far as the page goes, and nothing where it is in view.
  const clip = { x: 0, y: 0, w: 1280, h: 800 };
  const at = (y: number, h = 30) => scrollDelta({ x: 10, y, w: 80, h }, clip, 'y', -500, 3000);
  assert.deepEqual([at(700), at(2200), at(-100), at(-700), at(900, 1000)], [0, 1815, -485, undefined, 900]);
  // What the range does not bring in whole is seen where more than a strip of it shows at its end.
  const off = (x: number, w: number, max = 0) => scrollDelta({ x, y: 0, w, h: 20 }, clip, 'x', 0, max);
  assert.deepEqual([off(-12, 1304), off(-12, 40), off(-32, 40), off(-33, 40)], [0, 0, 0, undefined]);
  assert.deepEqual([off(1270, 100), off(1290, 100), off(1290, 100, 60), off(-3, 6)], [0, undefined, 60, 0]);
});

/** A page 800 by 600 of this markup. */
const pageOf = (html: string) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-box="0,0,800,2000" data-pb-page-scroll="0,0,800,2000,800,600"><body data-pb-box="0,0,800,2000">${html}</body></html>`,
  });

test('what stands beyond a frame is reached by scrolling the frame, as far as its page goes, unless it does not scroll', () => {
  const frame = (box: string, how = '', page = '') =>
    pageOf(`<iframe data-pb-id="n9" data-pb-box="${box}" data-pb-ov="clip" ${how}><pb-frame data-pb-box="0,100,300,900" data-pb-page-scroll="0,0,300,900,300,100" ${page}>
      <b data-pb-box="0,110,50,20">In sight</b><b data-pb-box="0,700,50,20">Further down</b><b data-pb-box="0,1500,50,20">Beyond its page</b></pb-frame></iframe>`);
  const steps = (s: Snapshot) =>
    s.nodes.filter((n) => n.tag === 'b').map((n) => [n.level, n.reveal ?? n.why]);
  const down = { action: 'scroll', target: 'n9', dx: 0, dy: 560 };
  const beyond = ['hidden', 'out of reach in n9'];
  assert.deepEqual(steps(frame('0,100,300,100')), [['visible', undefined], ['reachable', [down]], beyond]);
  const cut = ['hidden', 'outside the clipping box n9'];
  for (const still of [
    frame('0,100,300,100', 'scrolling="no"'),
    frame('0,100,300,100', '', 'data-pb-ov="hidden"'),
  ])
    assert.deepEqual(steps(still), [['visible', undefined], cut, cut]);
  // A frame further down the page: the page is scrolled first, once, for the element itself.
  const low = pageOf(
    `<iframe data-pb-id="n9" data-pb-box="0,900,300,100" data-pb-ov="clip"><pb-frame data-pb-box="0,900,300,900" data-pb-page-scroll="0,0,300,900,300,100"><b data-pb-box="0,1500,50,20">Further down</b></pb-frame></iframe>`,
  );
  assert.deepEqual(steps(low), [['reachable', [{ action: 'scroll', target: 'page', dx: 0, dy: 650 }, down]]]);
});

test('a box cuts off what is placed in it, not what is placed against something round it', () => {
  const at = (against: string) =>
    pageOf(`<div data-pb-id="n1" data-pb-box="0,0,800,300"><div data-pb-id="n2" data-pb-box="0,0,800,30" data-pb-ov="hidden">
      <b data-pb-box="0,100,50,20" ${against}><i data-pb-box="0,100,50,20">Item</i></b></div></div>`)
      .nodes.filter((n) => /^[bi]$/.test(n.tag))
      .map((n) => n.level);
  assert.deepEqual(at(''), ['hidden', 'hidden']);
  assert.deepEqual(at('data-pb-against="n2"'), ['hidden', 'hidden']);
  assert.deepEqual(at('data-pb-against="n1"'), ['visible', 'visible']);
  assert.deepEqual(at('data-pb-against=""'), ['visible', 'visible']);
});

test('behind a bar that stays in place an element is scrolled clear of it; behind what covers the window it is not', () => {
  const under = (stays: string, cover = 'bar', more = '') =>
    pageOf(
      `<b data-pb-box="10,570,50,20" data-pb-hit="0" data-pb-cover="${cover}">Low</b>${stays}${more}`,
    ).nodes.find((n) => n.tag === 'b')!;
  const footer =
    '<div data-pb-id="bar" data-pb-box="0,540,800,60" data-pb-stays="fixed"><i data-pb-id="words" data-pb-box="0,540,800,60">We use cookies</i></div>';
  const scroll = (dy: number) => [{ action: 'scroll', target: 'page', dx: 0, dy }];
  assert.deepEqual(under(footer).reveal, scroll(280));
  assert.deepEqual(under(footer, 'words').reveal, scroll(280));
  // Something that moves with the page is closed, and so is a panel with a sheet over the whole window.
  assert.deepEqual(under(footer.replace(' data-pb-stays="fixed"', '')).reveal, [
    { action: 'dismiss', target: 'bar' },
  ]);
  const sheet = '<div data-pb-id="sheet" data-pb-box="0,0,800,600" data-pb-stays="fixed"></div>';
  assert.deepEqual(under(footer, 'bar', sheet).reveal, [{ action: 'dismiss', target: 'bar' }]);
  // A picture behind the page is as large, and the page shows in front of it.
  const seen = '<p data-pb-box="10,10,50,20" data-pb-hit="5">Seen</p>';
  assert.deepEqual(under(footer, 'bar', sheet + seen).reveal, scroll(280));
  // In a panel that stays too, what scrolls is the list in it, not the page.
  const list = (inside: string) =>
    pageOf(`<div data-pb-box="0,100,300,200" data-pb-stays="fixed"><div data-pb-id="list" data-pb-box="0,100,300,200" data-pb-ov="auto" data-pb-scroll="0,50,300,900,300,200">
      <div data-pb-id="head" data-pb-box="0,100,300,30" data-pb-stays="sticky">Name</div><b data-pb-box="10,105,50,20" data-pb-hit="0" data-pb-cover="head">Row</b></div>${inside}</div>`).nodes.find(
      (n) => n.tag === 'b',
    )!.reveal;
  assert.deepEqual(list(''), [{ action: 'scroll', target: 'list', dx: 0, dy: -50 }]);
  // One wider than what a column that stays leaves free begins right behind it, from the right where the
  // words do; what a border shows beside the column is no place.
  const wide = (dir: string, x: number, bar: number) =>
    pageOf(`<div data-pb-id="list" dir="${dir}" data-pb-box="0,0,242,100" data-pb-ov="auto" data-pb-scroll="200,0,742,100,242,100">
      <i data-pb-id="bar" data-pb-box="${bar},40,120,20" data-pb-stays="sticky" data-pb-hit="5">Ada</i><b data-pb-box="${x},40,300,20" data-pb-hit="1" data-pb-veil="1" data-pb-cover="bar">500</b></div>`).nodes.find(
      (n) => n.tag === 'b',
    )!.reveal;
  assert.deepEqual(wide('ltr', -20, 1), [{ action: 'scroll', target: 'list', dx: -142, dy: 0 }]);
  assert.deepEqual(wide('rtl', -80, 121), [{ action: 'scroll', target: 'list', dx: 100, dy: 0 }]);
});

test('what lies over an element hides it by how much of it shows through, and a click is told apart from that', () => {
  const under = (facts: string, tag = 'b', thresholds = {}) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      thresholds,
      html: `<${tag} data-pb-id="it" data-pb-box="10,10,50,20" ${facts}>Low</${tag}><i data-pb-id="sheet" data-pb-box="0,0,300,100">Sheet</i>`,
    }).node('it');
  const shut = [{ action: 'dismiss', target: 'sheet' }];
  const seen = under('data-pb-hit="0" data-pb-veil="0" data-pb-taker="sheet"');
  assert.deepEqual([seen.level, seen.cover, seen.taker], ['visible', undefined, 'sheet']);
  const hid = under('data-pb-hit="0" data-pb-veil="1" data-pb-cover="sheet"');
  assert.deepEqual([hid.reveal, hid.cover, hid.taker], [shut, 'sheet', undefined]);
  // Its box shows beside the sheet and a click lands there; its words do not show.
  assert.deepEqual(under('data-pb-hit="3" data-pb-veil="1" data-pb-cover="sheet"').reveal, shut);
  // A page dimmed behind a dialog is held back, a tint for the mouse over it is not, and a picture under a scrim is a picture.
  const tint = (veil: number) => `data-pb-hit="0" data-pb-veil="${veil}" data-pb-cover="sheet"`;
  assert.deepEqual(under(tint(0.4)).reveal, shut);
  assert.deepEqual([under(tint(0.1)).level, under(tint(0.1)).taker], ['visible', 'sheet']);
  assert.equal(under(tint(0.4), 'img alt="Low"').level, 'visible');
  assert.deepEqual(under(tint(1), 'img alt="Low"').reveal, shut);
  // The cut-off is a setting.
  assert.equal(under(tint(0.4), 'b', { veil: 0.5 }).level, 'visible');
});

test('a control seen through a clear sheet has a line that says where a click lands', () => {
  const s =
    pageOf(`<div data-pb-id="all" data-pb-box="0,0,800,600"><button data-pb-id="save" data-pb-box="10,10,50,20" data-pb-hit="0" data-pb-veil="0" data-pb-taker="sheet">Save</button>
    <button data-pb-id="next" data-pb-box="80,10,50,20" data-pb-hit="0" data-pb-veil="0" data-pb-taker="all">Next</button><h2 data-pb-id="title" data-pb-box="150,10,50,20" data-pb-hit="0" data-pb-veil="0" data-pb-taker="sheet">Title</h2></div><div data-pb-id="sheet" data-pb-box="0,0,800,600"></div>`);
  const line = (ref: string) => lineOf(s, s.node(ref), { fp: false });
  assert.equal(line('save'), 'save button "Save" ~a click lands on sheet');
  assert.equal(line('next'), 'next button "Next" ~takes no click');
  // Only what a person clicks has it.
  assert.equal(line('title'), 'title heading "Title"');
});

test('what is called by the words in it is seen where they are, unless a picture in it shows', () => {
  const level = (html: string) =>
    pageOf(`<div data-pb-id="bar" data-pb-box="0,0,300,100">Bar</div>${html}`).node('it').level;
  const hid = 'data-pb-box="10,10,50,20" data-pb-hit="0" data-pb-veil="1" data-pb-cover="bar"';
  const link = `<a href="#x" ${hid}>Title</a>`;
  const more = '<a href="#y" data-pb-box="400,10,50,20" data-pb-hit="5">More</a>';
  const h2 = (inside: string) => `<h2 data-pb-id="it" data-pb-box="0,0,800,40">${inside}</h2>`;
  assert.equal(level(h2(link)), 'reachable');
  assert.equal(level(h2(link + more)), 'visible');
  assert.equal(level(h2(`${link}<img alt="Logo" data-pb-box="400,10,50,20" data-pb-hit="5">`)), 'visible');
  assert.equal(
    level(
      `<table><tr data-pb-id="it" data-pb-box="0,0,800,40"><td data-pb-box="0,0,800,40">${link}</td></tr></table>`,
    ),
    'reachable',
  );
  // A box is no word: the section round them shows.
  assert.equal(level(`<section data-pb-id="it" data-pb-box="0,0,800,400">${link}</section>`), 'visible');
});

test('what stands out of the window is reached by scrolling only where a person can scroll', () => {
  const low = (ov: string, place = '10,1500,50,20', more = '', stays = '') =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: `<html data-pb-page-scroll="0,0,1400,2000,800,600"${ov && ` data-pb-ov="${ov}"`}><body data-pb-box="0,0,800,2000"><b data-pb-id="it" data-pb-box="${place}"${stays && ` data-pb-stays="${stays}"`}>Low</b>${more}</body></html>`,
    }).node('it');
  const scroll = (dx: number, dy: number) => ({ action: 'scroll', target: 'page', dx, dy });
  const right = '1000,10,50,20';
  assert.deepEqual(low('').reveal, [scroll(0, 1210)]);
  assert.deepEqual(
    [low('hidden').level, low('hidden').why],
    ['hidden', 'out of the window, and the page does not scroll'],
  );
  // One way and not the other: a page that hides what stands beside it still scrolls down.
  assert.deepEqual(low('hidden auto').reveal, [scroll(0, 1210)]);
  assert.deepEqual(low('', right).reveal, [scroll(600, 0)]);
  // A window on a regular monitor would show it.
  assert.deepEqual(low('hidden auto', right).reveal, [
    { action: 'resize', target: 'window', width: 1050, height: 600 },
  ]);
  // An open dialog holds the page still: closed first, then scrolled.
  const dialog = '<div role="dialog" data-pb-id="ask" data-pb-box="200,100,300,200">Sure?</div>';
  assert.deepEqual(low('hidden', undefined, dialog).reveal, [
    { action: 'dismiss', target: 'ask' },
    scroll(0, 1210),
  ]);
  // What is fixed to the window goes nowhere with the page: a sheet put away under its lower edge.
  assert.deepEqual(
    [low('', '0,620,800,300', '', 'fixed').level, low('', '0,620,800,300', '', 'fixed').why],
    ['hidden', 'off the page'],
  );
  assert.deepEqual(low('', '10,1500,50,20', '', 'sticky').reveal, [scroll(0, 1210)]);
});

test('in a list, a strip of an element at the edge is out of sight, and a list that scrolls one way is scrolled that way', () => {
  const inList = (place: string, ov = 'auto') =>
    pageOf(
      `<div data-pb-id="list" data-pb-box="0,100,300,200" data-pb-ov="${ov}" data-pb-scroll="0,0,900,900,300,200"><b data-pb-id="it" data-pb-box="${place}">Row</b></div>`,
    ).node('it');
  assert.equal(inList('10,150,50,20').level, 'visible');
  assert.deepEqual(inList('10,297,50,20').reveal, [{ action: 'scroll', target: 'list', dx: 0, dy: 107 }]);
  assert.deepEqual(inList('600,150,50,20').reveal, [{ action: 'scroll', target: 'list', dx: 475, dy: 0 }]);
  assert.equal(inList('600,150,50,20', 'hidden auto').why, 'out of reach in list');
});

test('an element in no row is found again inside its group, the box around it found by its own keys', async () => {
  const { reanchor } = await import('./index.ts');
  const card = (key: string, title: string, y: number) =>
    `<section data-key="${key}" data-pb-box="0,${y},300,60"><div><div><h3 data-pb-box="0,${y},200,20">${title}</h3><button data-pb-box="200,${y + 30},60,20">Delete</button></div></div></section>`;
  const page = (cards: string) => new Snapshot({ ...shopFile, html: `<main id="app">${cards}</main>` });
  const before = page(card('c1', 'Alpha', 0) + card('c2', 'Beta', 70));
  const del = queryOne(before, 'the 1st "Delete" Button').ref;
  // Its group is the section around it, found again by its key first, then by its heading.
  const id = identityOf(before, del);
  assert.equal(id.fingerprint.group?.tag, 'section');
  assert.deepEqual(id.fingerprint.group?.keys[0], 'i:data-key=c1');
  // The same card moved down (its key kept): still the same element, inside its section.
  const moved = page(card('c2', 'Beta', 0) + card('c1', 'Alpha', 70));
  const again = moved.node(replay(moved, id).ref);
  assert.equal(again.el.closest('section')?.getAttribute('data-key'), 'c1');
  // Its key gone, the next of the section's keys decides: its heading, still "Alpha".
  const rekeyed = page(card('c9', 'Alpha', 0) + card('c2', 'Beta', 70));
  assert.equal(rekeyed.node(replay(rekeyed, id).ref).el.closest('section')?.getAttribute('data-key'), 'c9');
  // Key and heading both gone: nothing says which section it was in.
  const gone = page(card('c9', 'Gamma', 0) + card('c2', 'Beta', 70));
  assert.throws(
    () => replay(gone, id),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
  // Taken again where it is now (after a step on it), it is found there.
  const after = reanchor(gone, id, queryOne(gone, 'the 1st "Delete" Button').ref);
  assert.equal(after.fingerprint.group?.keys[0], 'i:data-key=c9');
  assert.ok(replay(gone, after));
});

test('the focus mode: a mini composite of an element or region, linked to its parent, refs kept', async (t) => {
  const { focusOf } = await import('./index.ts');
  const { focusOp } = await import('./ops.ts');
  assert.equal(focusOp.name, 'snapshot.focus');
  const parent = new Snapshot({
    ...shopFile,
    html: `<main data-pb-id="n0" data-pb-box="0,0,800,600"><nav data-pb-id="n1" data-pb-box="0,0,800,40"><a data-pb-id="n2" data-pb-box="10,10,60,20">Home</a></nav>
      <section data-pb-id="n3" data-pb-box="0,100,400,300"><h2 data-pb-id="n4" data-pb-box="10,110,200,30">Orders</h2><button data-pb-id="n5" data-pb-box="10,150,80,30">Pay</button></section>
      <div data-pb-id="n6" data-pb-box="380,350,100,40">Badge</div><footer data-pb-id="n7" data-pb-box="0,560,800,40">Footer</footer></main>`,
  });
  const f = focusOf(parent, { ref: 'n3' });
  const mini = new Snapshot(f);
  // The element whole, plus what is drawn over its box (the badge), and nothing else.
  assert.deepEqual(
    mini.nodes.filter((n) => !['html', 'body', 'main'].includes(n.tag)).map((n) => n.ref),
    ['n3', 'n4', 'n5', 'n6'],
  );
  assert.deepEqual(f.focus.box, { x: 0, y: 100, w: 400, h: 300 });
  assert.equal(f.focus.ref, 'n3');
  // Found in the mini composite, it is the same node of the parent (same ref and box).
  const pay = queryOne(mini, 'the "Pay" Button');
  assert.equal(pay.ref, 'n5');
  assert.deepEqual(pay.box, parent.node('n5').box);
  // A region: everything drawn in it, ancestors kept as the path.
  const r = new Snapshot(focusOf(parent, { box: { x: 0, y: 550, w: 50, h: 50 } }));
  assert.deepEqual(
    r.nodes.filter((n) => !['html', 'body'].includes(n.tag)).map((n) => n.ref),
    ['n0', 'n7'],
  );
  // The operation saves it beside the parent and answers with its outline.
  const dir = tempDir(t, 'pb-focus-');
  writeFileSync(join(dir, 'p.json'), JSON.stringify(parent.file));
  const out = (await focusOp.run({ file: 'p.json', ref: 'n3', margin: 0 }, {
    cwd: dir,
    mode: 'full',
  } as never)) as {
    file: string;
    focus: { nodes: number; of: number };
    outline: string[];
  };
  assert.equal(out.file, 'p.focus-n3.json');
  assert.ok(out.outline.some((l) => l.includes('Pay')));
  assert.ok(out.focus.nodes < out.focus.of);
});

test('a missing control always has a possible cause: what the page has of that type, or none', () => {
  const page = (html: string) =>
    new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
  const two = page(
    '<button data-pb-box="10,10,40,20">Save</button><button data-pb-box="60,10,40,20">Cancel</button>',
  );
  assert.throws(
    () => queryOne(two, 'the "Missing" Button'),
    (e: { code: string; possibleCause: string }) =>
      e.code === 'E_NOT_FOUND' && /the page has 2 \("Save", "Cancel"\)/.test(e.possibleCause),
  );
  const none = page('<p data-pb-box="10,10,40,20">Hi</p>');
  assert.throws(
    () => queryOne(none, 'the "Missing" Button'),
    (e: { possibleCause: string }) => /nothing of that type is on it now/.test(e.possibleCause),
  );
  const behind = page(
    '<div role="dialog" aria-label="Sign in" data-pb-box="100,100,300,200"><button data-pb-box="110,110,40,20">OK</button></div>',
  );
  assert.throws(
    () => queryOne(behind, 'the "Missing" Link'),
    (e: { possibleCause: string }) => /a dialog "Sign in" is open/.test(e.possibleCause),
  );
});

test('an element stands in the markup where it stands in the page, whatever a parser would close for it', () => {
  // The tags a parser ends where another begins; a page has the one in the other by a script, a field in a button by its markup alone.
  const pairs = [
    ...['input', 'button', 'select'].flatMap((tag) => [
      ['button', tag],
      ['select', tag],
      ['option', tag],
    ]),
    ...['p', 'div', 'ul', 'form', 'h1', 'table', 'section', 'hr'].map((tag) => ['p', tag]),
    ...['li', 'td', 'tr', 'dd', 'option', 'optgroup', 'tbody'].map((tag) => [tag, tag]),
  ] as [string, string][];
  for (const [around, tag] of pairs) {
    const inner = `<${tag} id="in">${/^(?:input|hr)$/.test(tag) ? '' : `x</${tag}>`}`;
    const doc = parseMarkup(
      `<html><body><div><${around} id="round"><i></i>${inner}y</${around}><b id="after"></b></div></body></html>`,
    );
    const at = (id: string) => doc.getElementById(id)!.parentElement;
    assert.equal(at('in'), doc.getElementById('round'), `<${tag}> in a <${around}>`);
    assert.equal(at('after')!.localName, 'div', `after a <${around}> with a <${tag}>`);
  }
  // Whoever parses a page's own source beside it has the parser as it is.
  const { parseHTML } = createRequire(import.meta.url)('linkedom') as typeof import('linkedom');
  const { document } = parseHTML('<p>a<div>b</div></p>');
  assert.equal(document.querySelector('p > div'), null);
});

test('a marker whose look is no selector stops, with none on the page too', () => {
  const html = '<label>Mail <input id="mail"></label>';
  const snap = new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
  const mail = snap.nodes.find((n) => n.tag === 'input')!;
  assert.deepEqual(markersIn(snap, mail, 'error').words, []);
  assert.throws(() => markersIn(snap, mail, 'error', '.wrong['), { message: /^bad CSS selector: / });
  // One that names its message is asked for no other.
  const told = new Snapshot({
    ...snap.file,
    html: '<input id="mail" aria-errormessage="e"><p id="e">Bad</p>',
  });
  const named = told.nodes.find((n) => n.tag === 'input')!;
  assert.deepEqual(markersIn(told, named, 'error').words, ['Bad']);
  assert.throws(() => markersIn(told, named, 'error', '.wrong['), { message: /^bad CSS selector: / });
});

test('a tree parsed for a snapshot keeps no listeners; what is made after it does', () => {
  const doc = parseMarkup('<html><body><p id="a">x</p></body></html>');
  const p = doc.querySelector('p')!;
  assert.throws(() => p.addEventListener('click', () => {}), 'the parsed paragraph has no map of listeners');
  let heard = 0;
  const made = doc.createElement('p');
  made.addEventListener('ping', () => heard++);
  made.dispatchEvent(new (doc.defaultView as unknown as { Event: typeof Event }).Event('ping'));
  assert.equal(heard, 1);
  assert.equal(p.textContent, 'x');
});

test('a page of thousands of fields is built in proportion to its size', () => {
  let id = 0;
  const n = () => ` data-pb-id="n${++id}"`;
  const page = (rows: number) => {
    id = 0;
    const lines = Array.from({ length: rows }, (_, i) => {
      const box = (x: number, w: number) => ` data-pb-box="${x},${i * 24},${w},20"`;
      return `<div${n()}${box(0, 600)}><label${n()}${box(0, 100)} for="i${i}">Field ${i}</label><input${n()}${box(110, 200)} id="i${i}"><span${n()}${box(320, 100)}>Note ${i}:</span><input${n()}${box(430, 100)} type="checkbox"></div>`;
    }).join('');
    return `<html${n()} data-pb-page-scroll="0,0,1280,${rows * 24},1265,720"><body${n()} data-pb-box="0,0,1265,${rows * 24}">${lines}</body></html>`;
  };
  const build = (html: string) => {
    const t0 = performance.now();
    const snap = new Snapshot({ v: 1, kind: 'browser', viewport: { width: 1280, height: 720 }, html });
    return { snap, ms: performance.now() - t0 };
  };
  const few = page(100);
  const many = page(1600);
  for (let i = 0; i < 3; i++) build(few);
  const small = Math.min(...[1, 2, 3].map(() => build(few).ms));
  const { snap, ms } = build(many);
  // Sixteen times the fields: about sixteen times the work, where a search of the page for each
  // field would take over two hundred.
  assert.ok(ms < small * 80, `100 rows ${small.toFixed(1)} ms, 1600 rows ${ms.toFixed(1)} ms`);
  const last = snap.nodes.filter((x) => x.role === 'checkbox').at(-1)!;
  assert.equal(last.label?.text, 'Note 1599');
  assert.equal(snap.nodes.filter((x) => x.role === 'textbox').at(-1)!.name, 'Field 1599');
});

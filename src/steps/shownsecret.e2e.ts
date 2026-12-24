// A secret nobody knew for one when it showed: a page makes a key and shows it, and only a later line
// says that it is a secret. What was kept of the page until then (its pictures, the page itself, what
// they are called) is written once the test knows all its secrets, so no file of the run holds it, in
// Playwright's own reports either. Nor does any hold a password written in the line that types it, whose
// title a report gets before the field is found.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { filesLeft, freshProject, picturesLeft } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { decodePng } from '../select/index.ts';
import { frameFile, readFrame } from '../snapshot/index.ts';

/** Every report Playwright has that writes files, the one a run on several machines is merged from among them. */
const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }],
  ['html', { open: 'never', outputFolder: 'html' }], ['blob', { outputDir: 'blob' }]] });
`;

/** What every spec here begins with: a page of the shop, and its key, which stands whole in no file of the project. */
const HEAD = `import { afterTest, checkPage, expect, pb, profile, screen, test } from 'playblocks';
const keyOf = (name) => ['Kv7', name, 'qZ9x'].join('-');
const open = async (page, body, at = 'https://shop.test/') => {
  await page.route(at + '**', (r) => r.fulfill({ contentType: 'text/html',
    body: '<!doctype html><title>Shop</title><body style="font:20px sans-serif">' + body }));
  await page.goto(at);
};
/** A page whose button makes a key after a while and shows it: by itself, and beside signs and words. */
const make = (name, wait = 0, then = '') => '<button id="make">Make</button><label>Note <input></label><script>' +
  'make.onclick = () => setTimeout(() => { const key = ' + JSON.stringify(name.split('')) + '.join("");' +
  'const k = ["Kv7", key, "qZ9x"].join("-");' +
  'document.body.insertAdjacentHTML("beforeend", "<p role=status>Your key <b style=color:#f00>" + k + "</b>.</p>' +
  '<table><tr><th>Key</th><td style=color:#f00>" + k + "</td></tr></table>' +
  '<p style=color:#f00>Code" + k + "! (key=" + k + "&page=2)</p>");' +
  'console.log("made Code" + k + "."); ' + then + ' }, ' + wait + ');</script>';
/** A part of a page that shows a key from the start. */
const cell = (name) => '<table><tr><th>Key</th><td style=color:#f00 class=k></td></tr></table>' +
  '<script>document.querySelector(".k").textContent = ' + shown(name) + '</script>';
const shown = (name) => '["Kv7","' + name + '","qZ9x"].join("-")';
const inFrame = (name) => '<h1>Shop</h1><button>Go</button><iframe id=f style="width:500px;height:120px"></iframe>' +
  '<script>f.srcdoc = \`<body style="font:20px sans-serif"><table><tr><th>Key</th><td style=color:#f00>\${' +
  shown(name) + '}</td></tr></table>\`</script>';
const KEEP = 'save the "Key" Cell kept secret as "key"';
`;

const keyOf = (name: string) => ['Kv7', name, 'qZ9x'].join('-');

/** A project's files after its run but its spec and the record's copy of it, where a line may say a value. */
function ran(dir: string): [name: string, text: string][] {
  return filesLeft(dir).filter(([p]) => !/(^|[/!])spec\.ts$/.test(p) && !p.startsWith('data/'));
}

/** The files that hold a text, by their names or in them, and where. */
const holding = (files: [string, string][], value: string): string[] =>
  files.flatMap(([p, text]) => {
    const at = text.indexOf(value);
    return p.includes(value) ? [p] : at < 0 ? [] : [`${p}: …${text.slice(Math.max(0, at - 60), at + 40)}…`];
  });

/** How many of a picture's pixels are the red that the pages here draw nothing but a key in. */
function redIn(png: Buffer): number {
  const { data } = decodePng(png);
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 90 && data[i + 2] < 90) red++;
  return red;
}

/** Run a spec, and check that none of its keys is in a file or a picture of the run. */
async function leavesNone(t: TestContext, spec: string, keys: string[], end: RegExp): Promise<string> {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': HEAD + spec });
  const said = await runTests(dir, {}).then(
    () => 'passed',
    (e: Error) => e.message,
  );
  assert.match(said, end);
  const files = ran(dir);
  for (const name of keys) assert.deepEqual(holding(files, keyOf(name)), [], name);
  const pictures = picturesLeft(dir);
  assert.ok(pictures.length > keys.length, 'the run keeps pictures');
  assert.deepEqual(
    pictures.filter(([, png]) => redIn(png)).map(([p]) => p),
    [],
  );
  return dir;
}

/** How much of a picture is painted over. */
function darkIn(png: Buffer): number {
  const { data } = decodePng(png);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i] === 38 && data[i + 1] === 38 && data[i + 2] === 38) dark++;
  return (dark * 4) / data.length;
}

test('a key the page showed before a line kept it secret is in no file of the run', async (t) => {
  const dir = await leavesNone(
    t,
    `
test('made', async ({ page }) => {
  await open(page, make('made'));
  await pb('click the "Make" Button');
  await page.waitForTimeout(700);
  await pb('enter "x" into the "Note" Textbox');
  await pb(KEEP);
  await pb('ensure the "Key" Cell is "{{key}}"');
});
test('slow', async ({ page }) => {
  await open(page, make('slow', 300));
  await pb('click the "Make" Button');
  await page.waitForTimeout(1000);
  await pb(KEEP);
  await pb('click the "Make" Button');
});
test('field', async ({ page }) => {
  await open(page, '<button>Go</button><label>Key <input readonly id=k style="color:#f00;width:300px"></label>' +
    '<script>k.value = ' + shown('field') + '</script>');
  await pb('click the "Go" Button');
  await pb('save the "Key" Textbox value kept secret as "key"');
});
test('captioned', async ({ page }) => {
  await open(page, '<button>Go</button>' + cell('captioned'));
  await pb('take a screenshot as "all"');
  await pb('take a screenshot of the "Key" Cell as "part"');
  await pb(KEEP);
});
// What a test saves in the project goes into its Git.
test('saved', async ({ page }) => {
  await open(page, '<button>Go</button>' + cell('saved'));
  await checkPage('Shop');
  await screen('Shop', async () => { await pb('click the "Go" Button'); });
  await pb(KEEP);
});
// A token longer than any text a log keeps.
test('long', async ({ page }) => {
  await open(page, '<button id=b>Go</button><table><tr><th>Key</th><td class=k></td></tr></table><script>' +
    'const key = ' + shown('long') + ' + "x".repeat(400); b.onclick = () => {' +
    'document.body.insertAdjacentHTML("beforeend", "<p role=status style=color:#f00;word-break:break-all>" + key + "</p>");' +
    'console.log(key); setTimeout(() => { document.querySelector(".k").textContent = key;' +
    'document.querySelector(".k").style.color = "#f00"; }, 600); }</script>');
  await pb('click the "Go" Button');
  await page.waitForTimeout(1000);
  await pb(KEEP);
});
`,
    ['made', 'slow', 'field', 'captioned', 'saved', 'long'],
    /^passed$/,
  );
  // What tells of the page stays: each picture is covered where the key stood, and one from before it not at all.
  const dark = Object.fromEntries(
    picturesLeft(dir)
      .map(([p, png]) => [/^test-results\/t-(\w+)\/pb-shots\/(.+)$/.exec(p), png] as const)
      .flatMap(([m, png]) => (m ? [[`${m[1]} ${m[2]}`, darkIn(png)]] : [])),
  );
  const of = (name: string) =>
    Object.entries(dark).flatMap(([p, n]) => (p.startsWith(`${name} `) ? [n] : []));
  for (const name of ['made', 'field'])
    for (const part of of(name)) assert.ok(part > 0.001 && part < 0.1, JSON.stringify(dark));
  assert.ok(of('slow')[0]! < 0.0001, JSON.stringify(dark));
  // The log calls each picture and page by its bytes as they are now.
  const files = filesLeft(dir).map(([p]) => p);
  const ids = new Set(
    picturesLeft(dir).map(([, png]) => createHash('sha256').update(png).digest('hex').slice(0, 12)),
  );
  const logs = filesLeft(dir).filter(([p]) => p.endsWith('/log.jsonl'));
  assert.equal(logs.length, 6);
  for (const [p, text] of logs)
    for (const [, kind, id] of text.matchAll(/"(img|frame):([0-9a-f]{12})"/g))
      assert.ok(
        kind === 'img' ? ids.has(id!) : files.some((f) => f.includes(`/frames/${id}.`)),
        `${p} ${kind}:${id}`,
      );
  assert.ok(
    files.includes('screens/Shop/screen.png') && files.some((p) => p.startsWith('frozen/Shop/frames/')),
  );
  // It is called by what else it says.
  const own = filesLeft(dir).find(([p]) => p === 'own.json')![1];
  assert.ok(own.includes('"name": "appeared: status \\"Your key ******.\\""'));
});

test('nor where it stands in a frame, moves, goes away, or is on a page that is gone', async (t) => {
  await leavesNone(
    t,
    `
test('framed', async ({ page }) => {
  await open(page, inFrame('framed'));
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
  await pb(KEEP);
});
// In a frame in pieces: of a word, and in boxes with a part in each.
const pieces = { parted: '<b style=color:#f00>" + k.map((l) => "<i>" + l + "</i>").join("-") + "</b>',
  boxed: '" + k.map((l) => "<input style=color:#f00;width:90px value=" + l + ">").join("") + "' };
for (const [name, body] of Object.entries(pieces)) test(name, async ({ page }) => {
  await open(page, '<h1>Shop</h1><button>Go</button><iframe id=f style="width:500px;height:120px"></iframe>' +
    '<script>{ const k = ["Kv7", "' + name + '", "qZ9x"]; f.srcdoc = "' + body + '" }</script>');
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
  await pb('save "' + keyOf(name) + '" kept secret as "key"');
});
test('elsewhere', async ({ page }) => {
  await page.route('https://bank.test/**', (r) => r.fulfill({ contentType: 'text/html',
    body: '<!doctype html><body style="font:20px sans-serif">' + cell('elsewhere') }));
  await open(page, '<h1>Shop</h1><button>Go</button><iframe src="https://bank.test/" style="width:500px;height:120px"></iframe>');
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
  await pb(KEEP);
});
test('moved', async ({ page }) => {
  await open(page, '<button onclick="for (let i = 0; i < 3; i++) setTimeout(() => ' +
    'document.body.insertAdjacentHTML(\\'afterbegin\\', \\'<p>News</p>\\'), i * 40)">Go</button>' + cell('moved'));
  await pb('click the "Go" Button');
  await page.waitForTimeout(400);
  await pb('click the "Go" Button');
  await pb(KEEP);
});
test('turning', async ({ page }) => {
  await open(page, '<style>@keyframes t { to { transform: translateY(200px) } }</style><button>Go</button>' +
    '<div style="animation: t 1s infinite alternate">' + cell('turning') + '</div>');
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
  await pb(KEEP);
});
test('gone', async ({ page }) => {
  await open(page, '<button id=b>Go</button><script>b.onclick = () => { const p = document.createElement("p");' +
    'p.setAttribute("role", "status"); p.style.color = "#f00"; p.textContent = ' + shown('gone') +
    '; document.body.append(p); setTimeout(() => p.remove(), 900); }</script>');
  await pb('click the "Go" Button');
  await page.waitForTimeout(1500);
  await pb('click the "Go" Button');
  await page.waitForTimeout(1500);
  await pb('save "' + keyOf('gone') + '" kept secret as "key"');
});
test('popup', async ({ page, context }) => {
  await context.route('https://pop.test/**', (r) => r.fulfill({ contentType: 'text/html',
    body: '<!doctype html><title>Pop</title><body style="font:20px sans-serif"><button>Ok</button>' + cell('popup') }));
  await open(page, '<button onclick="window.open(\\'https://pop.test/\\')">Go</button>');
  await pb('click the "Go" Button');
  await page.waitForTimeout(500);
  await pb('switch to the "Pop" Tab');
  await pb('click the "Ok" Button');
  await context.pages()[1].close();
  await pb('save "' + keyOf('popup') + '" kept secret as "key"');
});
test('rooted', async ({ page }) => {
  await open(page, '<div id=host></div><button>Go</button><script>host.attachShadow({ mode: "open" }).innerHTML =' +
    '"<table><tr><th>Key</th><td style=color:#f00>" + ' + shown('rooted') + ' + "</td></tr></table>"</script>');
  await pb('click the "Go" Button');
  await pb(KEEP);
});
// More of a page than a test holds unwritten: its first ones are written before the key is a secret.
test('big', async ({ page }) => {
  await open(page, '<button onclick="n.textContent++">Go</button><b id=n>0</b>' + cell('big') +
    '<script>for (let i = 0; i < 4500; i++) document.body.insertAdjacentHTML("beforeend", "<div><i>row " + i + "</i></div>")</script>');
  for (let i = 0; i < 6; i++) await pb('click the "Go" Button');
  await pb(KEEP);
  await pb('click the "Go" Button');
});
`,
    ['framed', 'parted', 'boxed', 'elsewhere', 'moved', 'turning', 'gone', 'popup', 'rooted', 'big'],
    /^passed$/,
  );
});

test('nor where a style or a script moves it there and back between two looks, picture after picture', async (t) => {
  // Each is at one of two places, eight times a second: a look before a picture and the one after it
  // often find it at one place, and the picture has it at the other.
  const dir = await leavesNone(
    t,
    `
const JUMP = '@keyframes go { 0%,49.9% { transform: none } 50%,100% { transform: translateY(200px) } } ';
const goes = (name, css, body, key = keyOf(name)) => test(name, async ({ page }) => {
  await open(page, '<style>' + css + '</style><button>Go</button>' + body);
  for (let i = 0; i < 8; i++) await pb('click the "Go" Button');
  await pb('save "' + key + '" kept secret as "key"');
});
const moving = (name) => '<div class=m>' + cell(name) + '</div>';
const within = (mode, name) => '<div id=h></div><script>h.attachShadow({ mode: "' + mode + '" }).innerHTML = "<style>' + JUMP +
  '.m { animation: go 240ms infinite }</style><table class=m><tr><th>Key</th><td style=color:#f00>" + ' + shown(name) + ' + "</td></tr></table>"</script>';
goes('jumping', JUMP + '.m { animation: go 240ms infinite }', moving('jumping'));
goes('pushed', '@keyframes open { 0%,49.9% { height: 0 } 50%,100% { height: 200px } } .p { animation: open 240ms infinite }',
  '<div class=p></div>' + cell('pushed'));
goes('lettered', JUMP + '.k i { display: inline-block; animation: go 240ms infinite }', cell('lettered') +
  '<script>{ const k = document.querySelector(".k"); k.innerHTML = [...k.textContent].map((l) => "<i>" + l + "</i>").join("") }</script>');
goes('passing', '@keyframes go { from { transform: translateX(1300px) } to { transform: translateX(-600px) } } .m { animation: go .5s linear infinite }',
  moving('passing'));
goes('rooted', '', within('open', 'rooted'));
goes('closed', '', within('closed', 'closed'));
const every = (does) => '<script>{ let n = 0; setInterval(() => { const on = n++ % 2; ' + does + ' }, 120) }</script>';
goes('written', '', '<div id=m>' + cell('written') + '</div>' + every('m.style.transform = on ? "" : "translateY(200px)"'));
goes('classed', '.on { position: relative; top: 200px }', '<div id=m>' + cell('classed') + '</div>' + every('m.className = on ? "" : "on"'));
goes('scrolled', '#l { height: 120px; overflow: auto }', '<div id=l><p>One</p><p>Two</p>' + cell('scrolled') +
  '<div style="height:900px"></div></div>' + every('l.scrollTop = on ? 0 : 60'));
// What a style moves by a property of the page's own, what it writes itself or draws in capitals, a part in each
// of several fields, what stands in a slot; a drawing's own move, a marquee, and a picture of how the page was.
const jumps = (body, css = '') => [JUMP + '.m { animation: go 240ms infinite } ' + css, '<div class=m>' + body + '</div>'];
goes('owned', '@keyframes own { 0%,49.9% { --y: 0px } 50%,100% { --y: 200px } } .p { animation: own 240ms infinite } .p i { display: block; height: var(--y) }',
  '<div class=p><i></i></div>' + cell('owned'));
goes('styled', ...jumps('<p id=w style=color:#f00></p><script>w.dataset.key = ' + shown('styled') + '</script>', '#w::before { content: attr(data-key) }'));
goes('capitals', ...jumps('<p id=c style="color:#f00;text-transform:uppercase"></p><script>c.textContent = ' + shown('capitals') +
  '.toLowerCase()</script>'), keyOf('capitals').toUpperCase());
goes('boxes', ...jumps(['Kv7', 'boxes', 'qZ9x'].map((part) => '<input style="color:#f00;width:90px" value=' + part + '>').join('')));
goes('slotted', '', '<div id=h>' + cell('slotted') + '</div><script>h.attachShadow({ mode: "open" }).innerHTML = "<style>' + JUMP +
  'section { animation: go 240ms infinite }</style><section><slot></slot></section>"</script>');
goes('drawn', '', '<svg width=600 height=300><g><text y=30 fill="#f00" id=t></text><animateTransform attributeName=transform type=translate ' +
  'calcMode=discrete values="0 0;0 200" dur=240ms repeatCount=indefinite /></g></svg><script>t.textContent = ' + shown('drawn') + '</script>');
goes('marquee', '', '<marquee scrollamount=150 scrolldelay=60 truespeed><b style=color:#f00 id=t></b></marquee><script>t.textContent = ' +
  shown('marquee') + '</script>');
goes('transition', '', '<div id=m>' + cell('transition') + '</div><script>{ let on; const go = () => document.startViewTransition(() => {' +
  'on = !on; m.style.marginTop = on ? "200px" : "" }).finished.then(() => setTimeout(go, 60)); go() }</script>');
// One that stands still beside something that turns.
goes('beside', '@keyframes go { to { opacity: .3 } } .s { animation: go .2s infinite alternate }', '<p class=s>Live</p>' + cell('beside'));
`,
    [
      ...['jumping', 'pushed', 'lettered', 'passing', 'rooted', 'closed', 'written', 'classed', 'scrolled'],
      ...['owned', 'styled', 'capitals', 'boxes', 'slotted', 'drawn', 'marquee', 'transition'],
      'beside',
    ],
    /^passed$/,
  );
  const dark = picturesLeft(dir).flatMap(([p, png]) =>
    p.startsWith('test-results/t-beside/pb-shots/') ? [darkIn(png)] : [],
  );
  assert.ok(dark.filter((part) => part > 0.001 && part < 0.1).length > dark.length / 2, dark.join(' '));
});

test('nor how one begins that the page writes letter by letter, known beforehand or only later', async (t) => {
  // From three letters on, in a file and in a picture: what each held before that was found out too.
  const dir = await leavesNone(
    t,
    `
const letters = (name, over) => '<script>{ const p = document.querySelector(".k"); const k = [...' + shown(name) + ']; let n = 0;' +
  'const go = setInterval(() => { n++; p.textContent = k.slice(0, n).join(""); if (n % 5 === 4) console.log("so far " + p.textContent);' +
  'if (n > k.length + 3) { ' + (over ? 'n = 0' : 'clearInterval(go)') + ' } }, 30) }</script>';
const writes = (name, over, first) => test(name, async ({ page }) => {
  const keep = () => pb('save "' + keyOf(name) + '" kept secret as "key"');
  if (first) await keep();
  await open(page, '<button>Go</button><p role=status class=k style=color:#f00></p>' + letters(name, over));
  for (let i = 0; i < 6; i++) await pb('click the "Go" Button');
  if (!first) await keep();
  await pb('click the "Go" Button');
  await page.waitForTimeout(600);
});
writes('again', true, true);
writes('once', false, true);
writes('later', true, false);
`,
    ['again', 'once', 'later'],
    /^passed$/,
  );
  const files = ran(dir);
  for (const name of ['again', 'once', 'later'])
    assert.deepEqual(holding(files, keyOf(name).slice(0, 5)), [], name);
});

test('nor where the test fails, before or after that line, or a cleanup says it', async (t) => {
  const dir = await leavesNone(
    t,
    `
const nope = (word) => pb(word + ' the "Nope" Button' + (word === 'verify' ? ' is visible' : ''), { timeout: 300 });
const made = async (page, name) => {
  await open(page, make(name));
  await pb('click the "Make" Button');
  await page.waitForTimeout(700);
};
test('fails', async ({ page }) => {
  await made(page, 'fails');
  await pb('enter "x" into the "Note" Textbox');
  await pb(KEEP);
  await nope('click');
});
test('soft', async ({ page }) => {
  await made(page, 'soft');
  await nope('verify');
  await pb('enter "x" into the "Note" Textbox');
  await pb(KEEP);
});
test('softframe', async ({ page }) => {
  await open(page, inFrame('softframe'));
  await pb('click the "Go" Button');
  await nope('verify');
  await pb(KEEP);
});
test('cleanup', async ({ page }) => {
  afterTest('keeps the key', async () => { await pb(KEEP); });
  await made(page, 'cleanup');
  await nope('click');
});
test('dense', async ({ page }) => {
  profile({ timeline: 'dense' });
  await made(page, 'dense');
  await pb('enter "x" into the "Note" Textbox');
  await pb(KEEP);
  await nope('click');
});
// A secret the test alone knows, beside signs, in all that Playwright's own reports quote.
test('plain', async ({ page }) => {
  const key = keyOf('plain');
  await pb("log {{$mask('" + key + "')}}");
  await open(page, '<p style=color:#f00></p>');
  await test.step('sent ' + key + '.', async () => {});
  await test.info().attach('for ' + key + '!', { body: 'ID-' + key + '%', contentType: 'text/plain' });
  test.info().annotations.push({ type: 'key', description: '(' + key + ')' });
  await page.locator('p').evaluate((p, k) => { p.innerHTML = 'Your code is ' + k + '.'; }, key);
  await expect.soft(page.locator('p')).toHaveText('Hello', { timeout: 300 });
  await expect(page.locator('p')).toHaveText('Welcome', { timeout: 300 });
});
`,
    ['fails', 'soft', 'softframe', 'cleanup', 'dense', 'plain'],
    /^6 failed, 0 passed/,
  );
  // Chrome's own pictures of the screen from before the key was one, which nothing here can draw in.
  const screen = join(dir, 'test-results/t-dense/diagnosis/screen');
  for (const f of readdirSync(screen))
    if (f.endsWith('.jpg')) assert.equal(readFileSync(join(screen, f))[0], 0x89, f);
  // The page at the failure is told by the name it is kept under.
  const of = (end: RegExp) => filesLeft(dir).find(([p]) => end.test(p))?.[1] ?? '';
  const [, id] = /kept as frame ([0-9a-f]{12})/.exec(of(/^test-results\/t-cleanup\/diagnosis\.md$/)) ?? [];
  assert.ok(of(new RegExp(`/frames/${id}\\.json\\.gz$`)), `frame ${id}`);
  const [, soft] = /kept as frame ([0-9a-f]{12})/.exec(of(/\/soft-\w+-r0\/log\.jsonl$/)) ?? [];
  assert.ok(of(new RegExp(`/frames/${soft}\\.json\\.gz$`)), `frame ${soft}`);
});

test('a password written in the line that types it is in no report, whether its field is found or not', async (t) => {
  const LINES = {
    entered: 'enter "V" into the "Password" Textbox',
    pasted: 'paste "V" into the "Password" Textbox',
    put: 'set the "Password" Textbox to "V"',
    inside: 'in the "Password" Textbox, enter "V"',
    tried: 'try enter "V" into the "PIN" Textbox',
    misspelt: 'enter "V" into the "Passwort" Textbox',
    absent: 'enter "V" into the "PIN" Textbox',
    asked: 'ensure the "Password" Textbox is "V"',
    unlike: 'enter "V" into the "Pw" Textbox',
    referred: 'enter "{{referred.it}}" into the "PIN" Textbox',
  };
  const typed = (name: string) => `${name}qq${name.length}z`;
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'data/referred.json': JSON.stringify({ it: typed('referred') }),
    't.spec.ts': `${HEAD}
for (const [name, line] of Object.entries(${JSON.stringify(LINES)}))
  test(name, async ({ page }) => {
    await open(page, '<label>Password <input type="password"></label><label>Name <input></label>');
    await pb(line.replace('V', name + 'qq' + name.length + 'z'), { timeout: 400 });
  });
test('another field', async ({ page }) => {
  await open(page, '<label>Password <input type="password"></label><label>Name <input></label>');
  await pb('enter "plainly" into the "Nmae" Textbox', { timeout: 400 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /6 failed, 5 passed/);
  const files = ran(dir);
  for (const name of Object.keys(LINES)) assert.deepEqual(holding(files, typed(name)), [], name);
  // A text for a field that holds none is told as it is, where its name is misspelt too.
  assert.ok(holding(files, 'plainly').some((p) => p.startsWith('own.json')));
});

test('a word of a line that only a later line keeps secret is in no name of a picture', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD}
const run = async (page, name) => {
  profile({ timeline: 'dense' });
  const key = keyOf(name);
  await open(page, '<button>' + key + '</button><button>Go</button>');
  await pb('click the "' + key + '" Button');
  await pb('take a screenshot as "all ' + key + '"');
  await pb('take a screenshot of the "Go" Button as "part ' + key + '"');
  return key;
};
test('called', async ({ page }) => {
  await pb('save "' + (await run(page, 'called')) + '" kept secret as "key"');
});
test('unmet', async ({ page }) => {
  const key = await run(page, 'unmet');
  await pb('verify the "' + key + '" Link is visible', { timeout: 300 });
  await pb('save "' + key + '" kept secret as "key"');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed, 1 passed/);
  const files = ran(dir);
  for (const name of ['called', 'unmet']) assert.deepEqual(holding(files, keyOf(name)), [], name);
  // Each is told in the reports by the name it has without the key, and stands where they say.
  const own = files.find(([p]) => p === 'own.json')![1];
  for (const said of [
    'after: click the \\"******\\" Button',
    'screenshot: all ******',
    'screenshot: part ******',
  ])
    assert.equal(own.split(`"name": "${said}"`).length, 3, said);
  const at = [...own.matchAll(/"path": (".*")/g)].map(([, path]) => JSON.parse(path!) as string);
  assert.ok(at.length > 6 && at.every((path) => existsSync(path)), at.join('\n'));
});

test('nor is a secret in the name of a file a test attaches itself, known by then or only later', async (t) => {
  const SIGNS = 'Xumbat+31 dzyngo/58';
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'note.txt': 'a note',
    't.spec.ts': `${HEAD}
test('mine', async () => {
  const signs = ${JSON.stringify([...SIGNS])}.join('');
  await pb('save "' + signs + '" kept secret as "signs"');
  for (const name of ['known ' + signs, 'late ' + keyOf('mine'), 'no secret'])
    await test.info().attach(name, { path: 'note.txt' });
  await pb('save "' + keyOf('mine') + '" kept secret as "key"');
});
`,
  });
  await runTests(dir, {});
  const files = ran(dir);
  for (const value of [keyOf('mine'), SIGNS, SIGNS.replace(/[^\w-]/g, '-')])
    assert.deepEqual(holding(files, value), [], value);
  const own = files.find(([p]) => p === 'own.json')![1];
  const at = [...own.matchAll(/"path": (".*")/g)].map(([, path]) => JSON.parse(path!) as string);
  assert.ok(at.length === 3 && at.every((path) => readFileSync(path, 'utf8') === 'a note'), at.join('\n'));
  // The report that several machines' runs are merged from holds each, though it was told its place as it came.
  const held = files.filter(([p, text]) => p.startsWith('blob/report.zip!resources/') && text === 'a note');
  assert.equal(held.length, 3);
  for (const name of ['known-', 'late-', 'no-secret-'])
    assert.ok(
      files.some(
        ([p, text]) => p.startsWith('playblocks-results/') && p.includes(`-${name}`) && text === 'a note',
      ),
      name,
    );
});

test('files attached under names that differ in a secret alone stay as many, and a long name is no failure', async (t) => {
  const dir = freshProject(t, {
    't.spec.ts': `import { writeFileSync } from 'node:fs';
${HEAD}
test('codes', async ({}, info) => {
  const path = info.outputPath('code.txt');
  const attach = async (name, text) => { writeFileSync(path, text); await info.attach(name, { path }); };
  await pb('save "' + keyOf('one') + '" kept secret as "one"');
  await attach('code ' + keyOf('one'), 'first');
  await attach('code ' + keyOf('two'), 'second');
  await attach('code ' + keyOf('two'), 'second');
  await attach('\u6f22'.repeat(70), 'long');
  await pb('save "' + keyOf('two') + '" kept secret as "two"');
});
`,
  });
  // With the report that is told where each file is as it comes, and without it.
  for (const config of [CONFIG, CONFIG.replace(", ['blob', { outputDir: 'blob' }]", '')]) {
    writeFileSync(join(dir, 'playwright.config.ts'), config);
    await runTests(dir, {});
    const files = ran(dir);
    for (const name of ['one', 'two']) assert.deepEqual(holding(files, keyOf(name)), [], name);
    const own = files.find(([p]) => p === 'own.json')![1];
    const at = [...own.matchAll(/"path": (".*")/g)].map(([, path]) => JSON.parse(path!) as string);
    const want = ['first', 'second', 'second', 'long'];
    assert.deepEqual(
      at.map((path) => readFileSync(path, 'utf8')),
      want,
    );
    const [record] = files.filter(([p]) => p.endsWith('/record.json')).at(-1)!;
    const kept = files.filter(([p]) => p.startsWith(record.replace(/record\.json$/, 'attachments/')));
    assert.deepEqual(kept.map(([, text]) => text).sort(), [...want].sort());
  }
});

test('what only a second try, or a later test, says is a secret is in no text of the tries before it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG.replace('workers: 1', 'workers: 1, retries: 1'),
    'note.txt': 'a file',
    't.spec.ts': `${HEAD}
const made = async (page, name) => {
  await open(page, make(name));
  await pb('click the "Make" Button');
  await expect(page.locator('td')).toBeVisible();
  return await page.locator('td').textContent();
};
test('twice', async ({ page }) => {
  const key = await made(page, 'twice');
  await pb('enter "' + key + '" into the "Note" Textbox');
  console.log('it is ' + key);
  await test.info().attach('key ' + key, { body: 'a note of ' + key, contentType: 'text/plain' });
  await test.info().attach('file ' + key, { path: 'note.txt' });
  if (!test.info().retry) await pb('ensure the "Key" Cell is "x"', { timeout: 300 });
  await pb(KEEP);
});
test('shows', async ({ page }) => {
  await pb('ensure the "Key" Cell contains "' + await made(page, 'told') + '"');
});
test('tells', async ({ page }) => {
  await made(page, 'told');
  await pb(KEEP);
});
`,
  });
  await runTests(dir, {});
  // The project's library is among them: what a commit of its history once held is there for good.
  const files = ran(dir);
  assert.ok(files.some(([p, text]) => p === '.playblocks/library.db' && text.includes('"titlePath"')));
  // The shards' report holds each page as bytes.
  const shards = files.find(([p]) => p === 'blob/report.zip!report.jsonl')![1];
  const pages = [...shards.matchAll(/"name":"frame: [^}]*?"base64":"([^"]+)"/g)].map(
    ([, bytes], i): [string, string] => [
      `page ${i} of the shards`,
      gunzipSync(Buffer.from(bytes!, 'base64')).toString('utf8'),
    ],
  );
  assert.ok(pages.length > 4, `${pages.length}`);
  for (const name of ['twice', 'told'])
    for (const key of [keyOf(name), keyOf(name).toLowerCase()])
      assert.deepEqual(holding([...files, ...pages], key), [], key);
  // A file attached under its name is where every report says it is, the shards' too.
  const own = files.find(([p]) => p === 'own.json')![1];
  const at = [...own.matchAll(/"path": (".*")/g)].map(([, path]) => JSON.parse(path!) as string);
  assert.ok(
    at.every((path) => existsSync(path)),
    at.join('\n'),
  );
  assert.equal(at.filter((path) => readFileSync(path, 'utf8') === 'a file').length, 2);
  assert.ok(files.some(([p, text]) => p.startsWith('blob/report.zip!resources/') && text === 'a file'));
  // Each record says where the parts of its log stand now, and its pages are read as they were.
  const results = join(dir, 'playblocks-results');
  const launch = join(results, readdirSync(results)[0]!);
  const tries = readdirSync(launch).filter((d) => existsSync(join(launch, d, 'record.json')));
  assert.equal(tries.length, 4);
  for (const d of tries) {
    const record = JSON.parse(readFileSync(join(launch, d, 'record.json'), 'utf8'));
    for (const a of record.attachments) assert.ok(!a.file || existsSync(join(launch, d, a.file)), a.file);
    const log = readFileSync(join(launch, d, 'log.jsonl'));
    for (const [id, at] of record.files.log.offsets)
      assert.equal(JSON.parse(log.subarray(at, log.indexOf(10, at)).toString('utf8')).id, id);
    const frames = [...log.toString('utf8').matchAll(/"frame:([0-9a-f]{12})"/g)].map(([, id]) => id!);
    assert.ok(frames.length > 0, d);
    assert.ok(
      frames.some((id) => readFrame(frameFile(launch, id)).html.includes('Your key')),
      d,
    );
  }
});

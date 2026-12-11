// nesting check: every tree of nested filters (up to 3 things deep, up to 2 filters on each) must print a text no other tree prints
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1200);
const withStates = process.argv[3] === 'states';
const r = await p.evaluate(async (withStates) => {
  const s = window.pbSandbox, ws = s.ws, { H, Va, St, Cp, row, act, chk } = s.B; ws.MAX_UNDO = 0;
  const NOUN = ['Row', 'Cell', 'Link'];
  const MAXD = withStates ? 1 : 2, LEAF = withStates ? ['v', 's'] : ['v'];
  const trees = d => { const objs = d < MAXD ? [...LEAF, ...trees(d + 1)] : [...LEAF]; const out = [{ f: [] }]; for (const a of objs) out.push({ f: [a] }); for (const a of objs) for (const c of objs) out.push({ f: [a, c] }); return out; };
  const all = trees(0).filter(t => t.f.length);
  const build = (t, d, ctr) => row(H(NOUN[d]), ...t.f.map(o => o === 's' ? St('checked') : Cp('containing', o === 'v' ? Va(String.fromCharCode(65 + ctr.n++)) : build(o, d + 1, ctr))));
  const sig = (t, d) => NOUN[d] + '[' + t.f.map(o => typeof o === 'string' ? o : sig(o, d + 1)).join(',') + ']';
  const res = { action: new Map(), claim: new Map() }; let parens = 0, thats = 0, n = 0;
  for (const host of ['action', 'claim']) for (const t of all) {
    ws.clear(); const q = build(t, 0, { n: 0 });
    try { Blockly.serialization.blocks.append(host === 'action' ? act('click', q) : chk('ensure', H('Table'), Cp('containing', q)), ws); } catch (e) { continue; }
    s.look(); await new Promise(r => setTimeout(r, 0));
    const txt = [...document.querySelectorAll('#reading .read .s')].map(e => e.textContent).join(' / ');
    n++; if (/\(/.test(txt)) parens++; if (/ that /.test(txt)) thats++;
    const m = res[host]; if (!m.has(txt)) m.set(txt, new Set()); m.get(txt).add(sig(t, 0)); }
  const dup = []; for (const host of ['action', 'claim']) for (const [t, g] of res[host]) if (g.size > 1) dup.push([host, t, [...g]]);
  return { n, parens, thats, dup, sample: [...res.action.keys()].filter(t => /that|\(/.test(t)).slice(0, 6) };
}, withStates);
console.log('trees printed', r.n, '| with parentheses', r.parens, '| with a that-clause', r.thats, '| two trees, one text:', r.dup.length);
for (const d of r.dup.slice(0, 12)) console.log('  ', d[0], '"' + d[1] + '"\n      ' + d[2].join('\n      '));
for (const t of r.sample) console.log('   e.g.', t);
console.log(errs.slice(0, 3)); await b.close();

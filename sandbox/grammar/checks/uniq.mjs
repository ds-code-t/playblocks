// one block structure, one text: enumerate small structures the grammar accepts and find two different structures that print the same text
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
const host = process.argv[3] || 'check';
// a 4th argument "quant" runs the how-many words instead: every / some / any / no, the only, a counted group (held 2026-12-11)
const quant = process.argv[4] === 'quant';
const all = new Map(); let tried = 0, legal = 0;
for (let part = 0; part < 8; part++) {
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1200);
  const r = await p.evaluate(async ([host, part, quant]) => {
  const s = window.pbSandbox, ws = s.ws, B = s.B; const { H, Va, St, Cn, Pk, Vt, Cp, Pos, Q, Grp, Of, J } = B; ws.MAX_UNDO = 0;
  const attach = (a, x) => a.inputs && a.inputs.R ? { ...a, inputs: { ...a.inputs, R: { block: attach(a.inputs.R.block, x) } } } : { ...a, inputs: { ...(a.inputs || {}), R: { block: x } } };
  const L = [['Row', H('Row')], ['Rows', H('Row', true)], ['"A"', Va('A')], ['5', Va('5', 'number')], ['{{x}}', Va('x', 'ref')], ['3#', Cn(3)], ['checked', St('checked')], ['#2', Pk(2)], ['number', Vt('number')], ['content', Vt('content')], ['within', J('pb_within', { N: 1 })]];
  const inner = [['Row', H('Row')], ['Rows', H('Row', true)], ['"A"', Va('A')], ['Cell', H('Cell')],
    ['Row checked', attach(H('Row'), St('checked'))], ['checked Row', attach(St('checked'), H('Row'))], ['3# Rows', attach(Cn(3), H('Row', true))], ['Row containing("A")', attach(H('Row'), Cp('containing', Va('A')))],
    ['Row #2', attach(H('Row'), Pk(2))], ['Row content', attach(H('Row'), Vt('content'))], ['"A" Row', attach(Va('A'), H('Row'))], ['Row , Cell', attach(H('Row'), H('Cell'))]];
  const cplOf = i => [['containing', 'containing'], ['with', 'with'], ['in', 'in'], ['equals', 'equals']].map(([n, w]) => [n + '(' + i[0] + ')', Cp(w, i[1])]);
  const wrapOf = i => [['pos(' + i[0] + ')', Pos(i[1], 2)], ['every(' + i[0] + ')', Q('every', i[1])], ['count of(' + i[0] + ')', Of('count', i[1])], ['grp(' + i[0] + ')', Grp(i[1])]];
  const quantOf = i => [...['every', 'some', 'any', 'no'].map(q => [q + '(' + i[0] + ')', Q(q, i[1])]), ['none of(' + i[0] + ')', J('pb_group', { OPEN: 'no' }, { E: { block: i[1] } })], ['2 of(' + i[0] + ')', J('pb_group', { OPEN: 'exactly', GN: 2 }, { E: { block: i[1] } })], ['every(pos(' + i[0] + '))', Q('every', Pos(i[1], 2))]];
  if (quant) L.push(['only3#', Cn(3, 'only')], ['only1#', Cn(1, 'only')], ['atleast2#', Cn(2, 'at least')]);
  const items = quant ? [...L, ...inner.flatMap(quantOf)] : [...L, ...inner.slice(0, 4).flatMap(cplOf), ...inner.flatMap(wrapOf)];
  const chains = [];
  for (const a of items) { chains.push([a[0], a[1]]); for (const c of items) chains.push([a[0] + ' + ' + c[0], attach(a[1], c[1])]); }
  if (!quant) for (const a of L) for (const c of L) for (const d of L) chains.push([a[0] + ' + ' + c[0] + ' + ' + d[0], attach(attach(a[1], c[1]), d[1])]);
  const mk = host === 'check' ? q => ({ type: 'st_check', fields: { VERB: 'ensure' }, inputs: { Q: { block: q } } }) : host === 'action' ? q => ({ type: 'act_one', fields: { V: 'click' }, inputs: { Q: { block: q } } }) : host === 'claim' ? q => ({ type: 'st_check', fields: { VERB: 'ensure' }, inputs: { Q: { block: H('Table') }, C: { block: q } } }) : host === 'object' ? q => ({ type: 'st_check', fields: { VERB: 'ensure' }, inputs: { Q: { block: H('Table') }, C: { block: Cp('containing', q) } } }) : q => q;
  const out = []; let tried = 0, legal = 0;
  for (let i = part; i < chains.length; i += 8) { const [name, q] = chains[i];
    tried++; ws.clear();
    try { Blockly.serialization.blocks.append(mk(q), ws); } catch (e) { continue; }
    legal++; s.look(); await new Promise(r => setTimeout(r, 0));
    const txt = [...document.querySelectorAll('#reading .read .s')].map(e => e.textContent).join(' / ');
    const er = document.querySelectorAll('#reading .err').length;
    const sig = x => { if (!x) return ''; const f = ['HEAD','V','VT','S','NEG','OP','T','Q','N','CW','MODE','TO','END','OPEN','GN','TOL'].map(n => x.getField(n) ? x.getFieldValue(n) : '').join(','); const e = x.getInputTargetBlock('E'), r = x.getInputTargetBlock('R'); return x.type.replace('pb_','') + '[' + f.replace(/,+$/,'') + ']' + (e ? '{' + sig(e) + '}' : '') + (r ? ' ' + sig(r) : ''); };
    const top = ws.getTopBlocks(false)[0]; const qb = (host === 'object' || host === 'claim') ? top.getInputTargetBlock('C') : (top.getInputTargetBlock ? top.getInputTargetBlock('Q') || top : top);
    out.push([txt, sig(qb) + (er ? ' [flagged]' : '')]); }
  return { tried, legal, out }; }, [host, part, quant]);
  tried += r.tried; legal += r.legal; for (const [t, n] of r.out) { if (!all.has(t)) all.set(t, new Set()); all.get(t).add(n); }
}
const r = { tried, legal, texts: all.size, dup: [...all.entries()].filter(([t, n]) => n.size > 1).map(([t, n]) => [t, [...n]]) };
console.log('host', host, 'tried', r.tried, 'legal', r.legal, 'distinct texts', r.texts, 'collisions', r.dup.length);
for (const [t, n] of r.dup) console.log('  "' + t + '"\n     ' + n.join('\n     '));
console.log(errs.slice(0, 3));
await b.close();

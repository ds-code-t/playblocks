// mechanism test: add sections with the vertical plus, detach the if (body + sections travel), re-attach elsewhere, undo
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1300);
const T = () => p.evaluate(() => [...document.querySelectorAll('#reading .read .s')].map(e => e.textContent).join(' / '));
const tick = ms => p.waitForTimeout(ms || 200);
await p.evaluate(() => { const s = window.pbSandbox, { act, NM, J, H, St, line } = s.B; s.ws.clear();
  const a = Blockly.serialization.blocks.append(line(act('click', NM('Save', 'Button'), { end: ',' }), J('ctx_if', { END: ':' }, { Q: { block: H('Dialog') }, C: { block: St('visible') }, DO: { block: act('click', NM('OK', 'Button')) } })), s.ws); a.moveBy(30, 30);
  const c = Blockly.serialization.blocks.append(act('click', NM('Next', 'Link')), s.ws); c.moveBy(30, 330); s.look(); });
await tick(); console.log('1 start      ', await T());
// add else if and else with the vertical plus
await p.evaluate(() => { const s = window.pbSandbox; const h = s.ws.getTopBlocks(true)[0]; h.getField('VP').setValue('elseif'); }); await tick(300);
await p.evaluate(() => { const s = window.pbSandbox; const h = s.ws.getTopBlocks(true)[0]; h.getField('VP').setValue('else'); }); await tick(300);
console.log('2 sections   ', await T());
await p.evaluate(() => { const s = window.pbSandbox, { act, NM, H, St } = s.B; const h = s.ws.getTopBlocks(true)[0];
  const q = Blockly.serialization.blocks.append(H('Toast'), s.ws); h.getInput('EQ0').connection.connect(q.outputConnection);
  const c = Blockly.serialization.blocks.append(St('visible'), s.ws); h.getInput('EC0').connection.connect(c.outputConnection);
  const d = Blockly.serialization.blocks.append(act('click', NM('Dismiss', 'Button')), s.ws); h.getInput('ED1').connection.connect(d.previousConnection); s.look(); });
await tick(300); console.log('3 filled     ', await T());
await p.screenshot({ path: '/home/claude/scripts/d1.png' });
// drag the if away with the mouse
const box = await p.evaluate(() => { const s = window.pbSandbox; const iff = s.ws.getAllBlocks(false).find(x => x.type === 'ctx_if' && x.isPhrase); const r = iff.getSvgRoot().getBoundingClientRect(); return { x: r.left + 8, y: r.top + 10 }; });
await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x + 40, box.y + 200, { steps: 8 }); await p.mouse.move(box.x + 60, box.y + 380, { steps: 8 });
await p.waitForTimeout(400);console.log('MID', await p.evaluate(() => { const s = window.pbSandbox; const iff = s.ws.getAllBlocks(false).find(x => x.type === 'ctx_if' && x.isPhrase); return iff.inputList.map(i => i.name + ':' + i.isVisible() + ':' + (i.connection && i.connection.targetBlock() ? i.connection.targetBlock().type : '')).join(' ') + ' | sec ' + JSON.stringify(iff.pbSec); }));
await p.screenshot({ path: '/home/claude/scripts/d2.png' });
await p.mouse.up(); await tick(500);
console.log('4 dragged off', await T());
await p.screenshot({ path: '/home/claude/scripts/d3.png' });
// attach the if to the end of the "Next" line
await p.evaluate(() => { const s = window.pbSandbox; const iff = s.ws.getAllBlocks(false).find(x => x.type === 'ctx_if' && x.isPhrase); const nx = s.ws.getAllBlocks(false).find(x => x.type === 'act_one' && JSON.stringify(Blockly.serialization.blocks.save(x)).includes('Next'));
  Blockly.Events.setGroup(true); nx.setFieldValue(',', 'END'); nx.getInput('NP').connection.connect(iff.outputConnection); Blockly.Events.setGroup(false); });
await tick(600); console.log('5 attached   ', await T());
await p.screenshot({ path: '/home/claude/scripts/d4.png' });
console.log(await p.evaluate(() => window.pbSandbox.ws.getUndoStack().slice(-14).map(e => e.type + ':' + (e.group||'').slice(0,4) + (e.element ? '/' + e.element : '') + (e.newInputName ? '>' + e.newInputName : '') + (e.oldInputName ? '<' + e.oldInputName : '')).join(' ')));
for (let i = 1; i <= 3; i++) { await p.evaluate(() => window.pbSandbox.ws.undo(false)); await tick(400); console.log('6 undo ' + i + '     ', await T()); }
// remove a section with its ×
await p.evaluate(() => { const s = window.pbSandbox; const h = s.ws.getAllBlocks(false).find(x => (x.pbSec || []).length); if (h) { h.getField('EX0').clickHandler(h.getField('EX0')); } }); await tick(400);
console.log('7 × on 1st   ', await T());
await p.evaluate(() => window.pbSandbox.ws.undo(false)); await tick(400); console.log('8 undo ×     ', await T());
// save and load
const js = await p.evaluate(() => JSON.stringify(Blockly.serialization.workspaces.save(window.pbSandbox.ws)));
await p.evaluate(j => { const s = window.pbSandbox; s.ws.clear(); Blockly.serialization.workspaces.load(JSON.parse(j), s.ws); s.look(); }, js); await tick(400);
console.log('9 reloaded   ', await T());
console.log(errs.slice(0, 5)); await b.close();

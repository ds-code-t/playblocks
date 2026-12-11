// q.mjs <index.html> <file with JS returning [[name, json], …] using B>: prints the text each structure reads as
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1200);
const src = fs.readFileSync(process.argv[3], 'utf8');
const r = await p.evaluate(async (src) => {
  const s = window.pbSandbox, ws = s.ws; const list = new Function('B', 'with(B){' + src + '}')(s.B); const out = [];
  for (const [name, j] of list) { ws.clear(); try { Blockly.serialization.blocks.append(j, ws); } catch (e) { out.push([name, 'REFUSED: ' + String(e.message).slice(0, 90)]); continue; }
    s.look(); await new Promise(r => setTimeout(r, 20));
    const txt = [...document.querySelectorAll('#reading .read .s')].map(e => e.textContent).join(' / ');
    const er = [...document.querySelectorAll('#reading .err')].map(e => e.textContent.slice(0, 110)).join(' | ');
    out.push([name, txt + (er ? '   [ERR ' + er + ']' : '')]); }
  return out; }, src);
for (const [n, t] of r) console.log((n + '').padEnd(34), t);
if (errs.length) console.log(errs.slice(0, 3));
await b.close();

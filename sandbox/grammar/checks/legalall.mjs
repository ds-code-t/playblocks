import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1500);
const res=await p.evaluate(()=>{const s=window.pbSandbox,ws=s.ws;const out=[];
 const cards=[...document.querySelectorAll('.card')].map(c=>({t:c.querySelector('b').textContent,j:JSON.parse(c.dataset.json)}));
 for(const c of cards){ws.clear();let top;try{top=Blockly.serialization.blocks.append(c.j,ws)}catch(e){out.push(c.t+': load error '+e.message);continue}
  for(const blk of ws.getAllBlocks(false)){const t=blk.outputConnection&&blk.outputConnection.targetConnection;if(!t)continue;const par=t.getSourceBlock(),inp=t.getParentInput();if(!inp)continue;
   if(!blk.type.startsWith('pb_'))continue;let ok;try{ok=s.legal(par,inp.name,blk)}catch(e){ok='err '+e.message}
   if(ok!==true)out.push(`${c.t}: ${blk.type} in ${par.type}.${inp.name} refused`)}}
 return {n:cards.length,out}});
console.log('cards',res.n);console.log(res.out.join('\n'));console.log(errs.slice(0,3));await b.close();

import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1500);
const r=await p.evaluate(()=>{const s=window.pbSandbox,ws=s.ws;ws.clear();const add=j=>Blockly.serialization.blocks.append(j,ws);
 const H=h=>({type:'pb_head',fields:{HEAD:h}});
 const st=add({type:'st_check',fields:{VERB:'ensure'},inputs:{Q:{block:{...H('Row'),inputs:{R:{block:{type:'pb_state',fields:{S:'checked',NEG:'no'}}}}}},C:{block:{type:'pb_cpl',fields:{OP:'containing',NEG:'no'}}}}});
 const ac=add({type:'act_into',fields:{V:'enter'},inputs:{Q:{block:H('Textbox')}}});
 const pos=add({type:'pb_pos',fields:{N:2,MODE:'one',END:'start',TO:'none'},inputs:{E:{block:H('Row')}}});
 const val=add({type:'pb_val',fields:{V:'x',VT:'text'}});
 s.look();
 const bad=[];const probe=(host,name,json,label)=>{let t;try{t=Blockly.serialization.blocks.append(json,ws)}catch(e){bad.push(label+': cannot build');return}const ok=s.legal(host,name,t);t.dispose();if(!ok)bad.push(label)};
 const sides=[[st,'slot:Q','Q'],[st,'slot:C','C'],[ac,'slot:TV','TV'],[ac,'slot:Q','Q'],[pos,'inside','E'],[val,'right','R'],[st.getInputTargetBlock('Q'),'right','R'],[st.getInputTargetBlock('C'),'right','R'],[st.getInputTargetBlock('Q').getInputTargetBlock('R'),'right','R']];
 const counts=[];
 for(const [blk,side,name] of sides){const os=s.options(blk,side);counts.push(blk.type+' '+side+': '+os.length);for(const o of os){if(!o.json)continue;probe(side==='right'?blk:blk,name,o.json,`${blk.type} ${side} → ${o.label}`)}}
 return {counts,bad}});
console.log(r.counts.join('\n'));console.log('REFUSED BUT OFFERED:',r.bad.length);console.log(r.bad.slice(0,40).join('\n'));console.log(errs);await b.close();

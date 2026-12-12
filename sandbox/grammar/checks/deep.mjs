import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1500);
const r=await p.evaluate(async()=>{const s=window.pbSandbox,ws=s.ws;const out={};
 // B. coverage: every dropdown option of every block is used by some example
 const used=new Set();const walk=j=>{if(!j||typeof j!=='object')return;if(j.type){for(const [f,v] of Object.entries(j.fields||{}))used.add(j.type+'.'+f+'='+v);used.add(j.type)}for(const v of Object.values(j.inputs||{})){walk(v.block);walk(v.shadow)}if(j.next)walk(j.next.block)};
 for(const c of document.querySelectorAll('.card'))walk(JSON.parse(c.dataset.json));
 const w=new Blockly.Workspace();const missing=[];const types=Object.keys(Blockly.Blocks).filter(t=>/^(pb_|st_|ctx_|act_|cl_)/.test(t));
 const DEF={};
 for(const t of types){const blk=w.newBlock(t);if(!used.has(t))missing.push(t+' (no example at all)');
  for(const inp of blk.inputList)for(const f of inp.fieldRow){if(!(f instanceof Blockly.FieldDropdown)||!f.name||['END','J','FJ','QA','PQ','SRC'].includes(f.name))continue;let o=[];try{o=f.getOptions(false).map(x=>x[1])}catch(e){}
   const def=f.getValue();DEF[t+'.'+f.name]=def;for(const v of o){if(v===def)continue;if(!used.has(t+'.'+f.name+'='+v))missing.push(t+'.'+f.name+'='+v)}}}
 out.missing=missing;
 // C. every option reads as text with no stray words
 const bad=[];
 for(const t of types.filter(t=>!t.startsWith('pb_')&&t!=='cl_and')){const probe=w.newBlock(t);const fields=[];for(const inp of probe.inputList)for(const f of inp.fieldRow)if(f instanceof Blockly.FieldDropdown&&f.name&&!['END','J','FJ','QA'].includes(f.name)){let o=[];try{o=f.getOptions(false).map(x=>x[1])}catch(e){}fields.push([f.name,o])}
  const combos=fields.length?fields.flatMap(([n,o])=>o.map(v=>({[n]:v}))):[{}];
  for(const c of combos){ws.clear();try{Blockly.serialization.blocks.append({type:t,fields:c},ws)}catch(e){bad.push(t+JSON.stringify(c)+' LOAD '+e.message);continue}s.look();await new Promise(r=>setTimeout(r,25));
   const txt=[...document.querySelectorAll('#reading .read .s')].map(e=>e.textContent).join(' / ');if(!txt||/undefined|null|NaN|\[object|  /.test(txt))bad.push(t+JSON.stringify(c)+' → '+txt)}}
 out.bad=bad;
 // A. completeness: anything legal in a slot is offered by its menu (by block type and main field)
 ws.clear();const add=j=>Blockly.serialization.blocks.append(j,ws);const H=h=>({type:'pb_head',fields:{HEAD:h}});
 const st=add({type:'st_check',fields:{VERB:'ensure'},inputs:{Q:{block:{...H('Row'),inputs:{R:{block:{type:'pb_state',fields:{S:'checked',NEG:'no'}}}}}},C:{block:{type:'pb_cpl',fields:{OP:'containing',NEG:'no'}}}}});
 const ac=add({type:'act_into',fields:{V:'enter'},inputs:{Q:{block:H('Textbox')}}});const pos=add({type:'pb_pos',fields:{N:2,MODE:'one',END:'start',TO:'none'}});const val=add({type:'pb_val',fields:{V:'x',VT:'text'}});
 const cnt=add({type:'pb_count',fields:{N:3,CW:'exactly'},inputs:{R:{block:H('Row|pl')}}});
 s.look();
 const samples=[];for(const t of types.filter(t=>t.startsWith('pb_'))){const blk=w.newBlock(t);const main={pb_head:'HEAD',pb_val:'VT',pb_state:'S',pb_cpl:'OP',pb_vt:'T',pb_q:'Q',pb_of:'T',pb_count:'CW',pb_pos:'MODE'}[t];if(main){for(const o of blk.getField(main).getOptions(false).map(x=>x[1]))samples.push({type:t,fields:{[main]:o}})}else samples.push({type:t})}
 const sides=[[st,'slot:Q','Q'],[st,'slot:C','C'],[ac,'slot:TV','TV'],[pos,'inside','E'],[val,'right','R'],[st.getInputTargetBlock('Q'),'right','R'],[st.getInputTargetBlock('C'),'right','R'],[cnt.getInputTargetBlock('R'),'right','R']];
 const notOffered=[];
 for(const [blk,side,name] of sides){const offered=new Set(s.options(blk,side).filter(o=>o.json).map(o=>o.json.type));
  for(const sj of samples){let t;try{t=Blockly.serialization.blocks.append(sj,ws)}catch(e){continue}const ok=s.legal(blk,name,t);t.dispose();if(ok&&!offered.has(sj.type))notOffered.push(`${blk.type} ${side}: ${sj.type} is legal but its kind is not in the menu`)}}
 out.notOffered=[...new Set(notOffered)];
 return out});
console.log('NO EXAMPLE FOR ('+r.missing.length+'):\n  '+r.missing.join('\n  '));console.log('ODD READINGS ('+r.bad.length+'):\n  '+r.bad.join('\n  '));console.log('LEGAL BUT NOT OFFERED ('+r.notOffered.length+'):\n  '+r.notOffered.join('\n  '));console.log(errs);await b.close();

import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e)));
await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1500);
const res=await p.evaluate(async()=>{const s=window.pbSandbox,ws=s.ws;const {H,Va,St,Cn,Pk,Vt,Cp,Pos,Q,Grp,Of,chk,act,row,stack,line,J,NM,IF,FOR,REP,CTX,withDo,PH,SV,XV,ELSE,WR,AO,E}=s.B;
 const ref=n=>Va(n,'ref');const cpl=(op,obj,f)=>J('pb_cpl',{OP:op,NEG:'no',...(f||{})},obj?{E:{block:obj}}:null);
 const X=[
 // [source, expected text (first lines joined by ' / '), json]
 ['b31 inline if, period','if the Dialog is visible then click the "OK" Button, click the "Next" Button / click the "Done" Button',stack(line(J('ctx_if',null,{Q:{block:H('Dialog')},C:{block:St('visible')}}),act('click',NM('OK','Button'),{end:','}),act('click',NM('Next','Button'))),act('click',NM('Done','Button')))],
 ['b31 contexts chain','in the Table, in the Row, click the Cell',line(J('ctx_in',{W:'in'},{Q:{block:H('Table')}}),J('ctx_in',{W:'in'},{Q:{block:H('Row')}}),act('click',H('Cell')))],
 ['b31 colon under an open if','if {{A}} equals {{B}} then in the Row: /     click the Cell',line(J('ctx_if',null,{Q:{block:ref('A')},C:{block:cpl('equals',ref('B'))}}),withDo(J('ctx_in',{W:'in'},{Q:{block:H('Row')}}),act('click',H('Cell'))))],
 ['b31 check then action','click the Button, verify the Dialog is visible, click the "OK" Button',line(act('click',H('Button'),{end:','}),chk('verify',H('Dialog'),St('visible'),','),act('click',NM('OK','Button')))],
 ['b31 try inline','try click the "Save" Button',act('click',NM('Save','Button'),{tr:true})],
 ['b31 try as','try as "login": /     click the "Sign in" Button',J('st_wrap',{W:'try',AS:'login'},{DO:{block:act('click',NM('Sign in','Button'))}})],
 ['b31 if login false','if {{login}} is false then: /     press Escape',IF(ref('login'),St('false'),J('act_key',{K:'Escape'}))],
 ['b31 if verified','if verified the Cell is red then: /     click it',IF(H('Cell'),St('red'),act('click',H('it')),null,{VERB:'if verified'})],
 ['b31 if able to','if able to click the "Save" Button then: /     click the "Close" Button / else: /     press Escape',J('ctx_ifable',{END:':'},{TRYP:{block:PH(act('click',NM('Save','Button')))},DO:{block:act('click',NM('Close','Button'))},ELSE:{block:J('act_key',{K:'Escape'})}})],
 ['b31 quantifier in an action','click all Links',act('click',Q('all',H('Link',true)))],
 ['b31 check names the set','ensure all Rows are disabled, / click them',stack(chk('ensure',Q('all',H('Row',true)),St('disabled'),','),act('click',H('them')))],
 ['b31 for after a context','in the Table, for every Row, click the Link',line(J('ctx_in',{W:'in'},{Q:{block:H('Table')}}),J('ctx_for',{QF:'every'},{Q:{block:H('Row')}}),act('click',H('Link')))],
 ['b31 wait nests','wait for the Popup: /     click "OK" in it',withDo(chk('wait for',H('Popup')),act('click',row(Va('OK'),cpl('in',H('it')))))],
 ['b31 limits','repeat until the Case ID is visible or 3 minutes or 5 tries: /     click the "Search" Button',REP({MODE:'until',L1:'3 minutes',L2:'5 tries'},H('Case ID'),St('visible'),act('click',NM('Search','Button')))],
 ['b31 times modifier','click the Button 3 times',act('click',H('Button'),{times:'3'})],
 ['b31 new check takes a comma','ensure the Row contains a Link, and the Button in it is visible',{...chk('ensure',H('Row'),cpl('containing',H('Link'))),inputs:{...chk('ensure',H('Row'),cpl('containing',H('Link'))).inputs,C2:{block:J('cl_and',{J:'and'},{Q:{block:row(H('Button'),cpl('in',H('it')))},C:{block:St('visible')}})}}}],
 ['b31 or between filters','click the Row containing "A" or containing "B"',act('click',row(H('Row'),cpl('containing',Va('A')),cpl('containing',Va('B'),{FJ:'or'})))],
 ['b31 printed order','click the 2nd checked "Save" Button',act('click',Pos(row(St('checked'),Va('Save'),H('Button')),2))],
 ['b31 pick then filter','click the Button #2 that is checked',act('click',row(H('Button'),Pk(2),St('checked')))],
 ['b31 not over or','click the Row not containing "A" or "B"',act('click',row(H('Row'),J('pb_cpl',{OP:'containing',NEG:'yes'},{E:{block:row(Va('A'),J('pb_val',{V:'B',VT:'text',J:'or'}))}})))],
 ['b31 as on a context','in the "Orders" Table as "t": /     click the Cell',J('ctx_in',{W:'in',AS:'t',END:':'},{Q:{block:NM('Orders','Table')},DO:{block:act('click',H('Cell'))}})],
 ['b31 requery','click {{order.requery}}',act('click',ref('order.requery'))],
 ['b31 count in an action','click 3 Buttons',act('click',row(Cn(3),H('Button',true)))],
 ['b31 immediately','ensure the Label is immediately below the "Email" Textbox',chk('ensure',H('Label'),J('pb_cpl',{OP:'below',IM:'yes',NEG:'no'},{E:{block:NM('Email','Textbox')}}))],
 ['b30 enter default','enter "invoice 42"',J('act_into',{V:'enter'},{TV:{block:Va('invoice 42')}})],
 ['b29 some in a filter','click the Row with some Cells containing "A"',act('click',row(H('Row'),cpl('with',Q('some',row(H('Cell',true),cpl('containing',Va('A')))))))],
 ['b29 no in a check','ensure no Checkbox is checked',chk('ensure',Q('no',H('Checkbox')),St('checked'))],
 ['b28 quantified drag','drag all Cards to the "Archive" Panel',J('act_drag',null,{Q:{block:Q('all',H('Card',true))},Q2:{block:NM('Archive','Panel')}})],
 ['b28 no with an action','click no Button',act('click',Q('no',H('Button')))],
 ['b27 every Nth in a range','for every 4th Cell in the 5th to last Cells: /     click it',J('ctx_for',{QF:'every'},{Q:{block:Pos(row(H('Cell'),cpl('in',Pos(H('Cell',true),5,{to:1,end2:'last'}))),4)},DO:{block:act('click',H('it'))}})],
 ['b27 every Nth','for every 2nd Cell: /     click it',J('ctx_for',{QF:'every'},{Q:{block:Pos(H('Cell'),2)},DO:{block:act('click',H('it'))}})],
 ['b27 every Nth from the end','for every 2nd from last Cell: /     click it',J('ctx_for',{QF:'every'},{Q:{block:Pos(H('Cell'),2,{end:'last'})},DO:{block:act('click',H('it'))}})],
 ['b19 pick first','verify the Row #3 contains "Done"',chk('verify',row(H('Row'),J('pb_pick',{N:3})),cpl('containing',Va('Done')))],
 ['b19 ordinal wraps all','click the 2nd Row containing a "Save" Button and containing a checked Box',act('click',Pos(row(H('Row'),cpl('containing',row(Va('Save'),H('Button'))),cpl('containing',row(St('checked'),H('Box')))),2))],
 ['b19 pick result in a group','click (the 2nd Row) containing "A"',act('click',row(Grp(Pos(H('Row'),2)),cpl('containing',Va('A'))))],
 ['b31 all in every claim block','repeat until all Rows are checked: /     click the "Next" Button',J('ctx_repeat',{MODE:'until'},{Q:{block:H('Row',true)},C:{block:St('checked')},DO:{block:act('click',row(Va('Next'),H('Button')))}})],
 ['b17 key','save "order" key as "k"',J('act_save',{K:'k'},{Q:{block:Va('order','key')}})],
 ['b28 times','verify {{n}} times equals 3 times',chk('verify',row(Va('n','ref'),Vt('times')),cpl('equals',Va('3','times')))],
 ['b36 variant word','save {{c}} hex as "h"',J('act_save',{K:'h'},{Q:{block:row(Va('c','ref'),Vt('hex'))}})],
 ['b37 element','click {{row}} element',act('click',Va('row','element'))],
 ['model: nested double','click the Row with a Cell that contains "A" and that contains "B"',act('click',row(H('Row'),cpl('with',row(H('Cell'),cpl('containing',Va('A')),cpl('containing',Va('B'))))))],
 ['model: head double','click the Row with a Cell containing "A" and containing "B"',act('click',row(H('Row'),cpl('with',row(H('Cell'),cpl('containing',Va('A')))),cpl('containing',Va('B'))))],
 ['model: claim object','ensure the Table contains a Row containing "A" and containing "B"',chk('ensure',H('Table'),cpl('containing',row(H('Row'),cpl('containing',Va('A')),cpl('containing',Va('B')))))],
 ['model: pick from last','click the Row #2 from last containing "A"',act('click',row(H('Row'),J('pb_pick',{N:2,END:'last'}),cpl('containing',Va('A'))))],
 ['model: all in a clause','if the Dialog is visible, and all Rows are checked then: /     click the "OK" Button',J('ctx_if',{VERB:'if',END:':'},{Q:{block:H('Dialog')},C:{block:St('visible')},C2:{block:J('cl_and',{J:'and'},{Q:{block:H('Row',true)},C:{block:St('checked')}})},DO:{block:act('click',row(Va('OK'),H('Button')))}})],
 ['model: else lines','if the Dialog is visible then: /     press Enter / else if the Toast is visible then: /     press Tab / else: /     press Escape',J('ctx_if',{VERB:'if',END:':'},{Q:{block:H('Dialog')},C:{block:St('visible')},DO:{block:J('act_key',{K:'Enter'})}},{next:{block:J('ctx_if',{VERB:'else if',END:':'},{Q:{block:H('Toast')},C:{block:St('visible')},DO:{block:J('act_key',{K:'Tab'})}},{next:{block:J('ctx_else',{END:':'},{DO:{block:J('act_key',{K:'Escape'})}})}})}})],
 ['model: count is one value','verify the Rows count equals 5',chk('verify',row(H('Row',true),Vt('count')),cpl('equals',Va('5','number')))],
 ['b31 as on a step','run flow "login" as "session": /     click the "Account" Link',J('act_run',{V:'run flow',N:'login',AS:'session',END:':'},{DO:{block:act('click',row(Va('Account'),H('Link')))}})],
 ['b27 range','click the 1st to 3rd Rows',act('click',Pos(H('Row',true),1,{to:3}))],
 ['b27 between','click the Paragraph between \'"A" Heading\' and \'"B" Heading\'',act('click',row(H('Paragraph'),cpl('between',row(NM('A','Heading'),NM('B','Heading')))))],
 ['b26 counts after filters','click the Row with 3 checked Cells',act('click',row(H('Row'),cpl('with',row(Cn(3),St('checked'),H('Cell',true)))))],
 ['b26 only three all checked','click the Row with \'3 Cells\' and \'no unchecked Cell\'',act('click',row(H('Row'),cpl('with',row(Cn(3),H('Cell',true),Q('no',row(St('unchecked'),H('Cell')))))))],
 ['b24 state on a value','verify {{name}} is blank',chk('verify',ref('name'),St('blank'))],
 ['b21 loop name','for every Row as "order": /     click the Link in {{order}}',FOR('every',H('Row'),act('click',row(H('Link'),cpl('in',ref('order')))),'order')],
 ['b21 convert outside the braces','verify {{order}} number is greater than 5',chk('verify',row(ref('order'),Vt('number')),cpl('greater than',Va('5','number')))],
 ['b18 count reads its left','save the Rows count as "total"',J('act_save',{K:'total'},{Q:{block:row(H('Row',true),Vt('count'))}})],
 ['b18 of form','save the count of the Rows as "total"',J('act_save',{K:'total'},{Q:{block:Of('count',H('Row',true))}})],
 ['b18 matches of','save the matches of /\\d+/ in the Price content as "numbers"',J('act_save',{K:'numbers'},{Q:{block:J('pb_of',{T:'matches',PAT:'\\d+'},{E:{block:row(H('Price'),Vt('content'))}})}})],
 ['b18 belonging','click the Label of the Textbox',act('click',row(H('Label'),cpl('of',H('Textbox'))))],
 ['b18 counts with words','click the Row with at least 2 Cells',act('click',row(H('Row'),cpl('with',row(Cn(2,'at least'),H('Cell',true)))))],
 ['b33 has no value','verify {{flag}} has no value',chk('verify',ref('flag'),St('a value',true))],
 ['b33 type word','save "5" number as "n"',J('act_save',{K:'n'},{Q:{block:row(Va('5'),Vt('number'))}})],
 ['b33 5 text','save 5 text as "t"',J('act_save',{K:'t'},{Q:{block:row(Va('5','number'),Vt('text'))}})],
 ['b33 element as number','verify the Price number is greater than 9',chk('verify',row(H('Price'),Vt('number')),cpl('greater than',Va('9','number')))],
 ['b36 exactly','verify the Badge color equals exactly #ff0000',chk('verify',row(H('Badge'),Vt('color')),cpl('equals',J('pb_val',{V:'#ff0000',VT:'hex',TOL:'exactly'})))],
 ['b36 within','verify {{x}} equals 5 within 0.1',chk('verify',ref('x'),cpl('equals',J('pb_val',{V:'5',VT:'number',TOL:'within',WN:0.1})))],
 ['b36 about a count','verify the Table has about 3 Rows',chk('verify',H('Table'),cpl('with',row(Cn(3,'about'),H('Row',true))))],
 ['b36 count margin','verify the Table has 3 Rows within 1',chk('verify',H('Table'),cpl('with',row(Cn(3),H('Row',true),J('pb_within',{N:1}))))],
 ['b36 conversions chain','save {{x}} date text as "d"',J('act_save',{K:'d'},{Q:{block:row(ref('x'),Vt('date'),Vt('text'))}})],
 ['b37 saved query','save the 3rd Row with a red Cell as query "x"',J('act_save',{K:'x',AS2:'query'},{Q:{block:Pos(row(H('Row'),cpl('with',row(St('red'),H('Cell')))),3)}})],
 ['b37 containment','verify the Row contains a Cell',chk('verify',H('Row'),cpl('containing',H('Cell')))],
 ['b37 text contains','verify the Row contains "Total"',chk('verify',H('Row'),cpl('containing',Va('Total')))],
 ['b32 truthy placeholder','ensure the Banner',chk('ensure',H('Banner'))],
 ['b32 claims chain','ensure the Row containing "Dan" contains "Dan", and is enabled',chk('ensure',row(H('Row'),cpl('containing',Va('Dan'))),row(cpl('containing',Va('Dan')),St('enabled')))],
 ['b16 save as mask','save {{pw}} as "secret" as mask',J('act_save',{K:'secret',AS2:'mask'},{Q:{block:ref('pw')}})],
 ['b31 get','get the "Total" Cell content, / enter it in the "Amount" Textbox',stack(E(J('act_save',{SV:'get'},{Q:{block:row(NM('Total','Cell'),Vt('content'))}}),','),J('act_into',{V:'enter'},{TV:{block:H('it')},Q:{block:NM('Amount','Textbox')}}))],
 ['b31 actor','User Alice clicks the Button',J('act_one',{V:'click',ACTOR:'User Alice'},{Q:{block:H('Button')}})],
 ['b31 always on','click the "Submit" Button / always on: /     close',stack(act('click',NM('Submit','Button')),AO('always on',J('act_plain',{V:'close'})))],
 ['b31 arrow','click the "File" Menu -> / click the "Save" Item',stack(E(act('click',NM('File','Menu')),'->'),act('click',NM('Save','Item')))],
 ];
 const out=[];
 for(const [src,want,js] of X){ws.clear();let ok=true,why='';try{Blockly.serialization.blocks.append(js,ws)}catch(e){out.push([src,'LOAD ERROR '+e.message]);continue}
  s.look();await new Promise(r=>setTimeout(r,60));
  for(const blk of ws.getAllBlocks(false)){const t=blk.outputConnection&&blk.outputConnection.targetConnection;if(!t||!blk.type.startsWith('pb_')||blk.isShadow())continue;const par=t.getSourceBlock(),inp=t.getParentInput();if(inp&&s.legal(par,inp.name,blk)!==true){ok=false;why+=` [${blk.type} refused in ${par.type}.${inp.name}]`}}
  const got=[...document.querySelectorAll('#reading .read .s')].map(e=>e.textContent).join(' / ').replace(/\n/g,' / ');
  const errsN=[...document.querySelectorAll('#reading .read.err')].map(e=>e.textContent.slice(0,90)).join(' | ');
  if(got!==want||!ok||errsN)out.push([src,'want: '+want+'\n     got:  '+got+why+(errsN?'\n     ERR: '+errsN:'')])}
 return {n:X.length,out}});
console.log('examples',res.n,'mismatches',res.out.length);for(const [a,b] of res.out)console.log('- '+a+'\n     '+b);console.log(errs);await b.close();

/* the example profiles, shared by the profile editor and the project views */
const EXAMPLE=()=>({v:38,profiles:[
 {id:'pb',name:'PlayBlocks built-in',parent:null,tags:['Text input','Pick list','Clickable','DOM','Windows','metadata'],hidden:['metadata'],locked:['metadata'],tagsRemove:[],defs:[
  {kind:'type',name:'Button',tags:['Clickable'],slots:{find:'role=button, button, input[type=submit]',contains:'its visible text'},allows:{}},
  {kind:'type',name:'Textbox',tags:['Text input'],slots:{find:'role=textbox, input, textarea',contains:'its value or placeholder',empty:'no value'},allows:{},
   variants:[{name:'Date textbox',slots:{find:'input[type=date], [placeholder*=MM]',entry:'us-date (an HTML date input takes iso-date)',enter:'converts the value to its entry, then types it'}}]},
  {kind:'type',name:'Checkbox',tags:['Clickable'],slots:{find:'role=checkbox, input[type=checkbox]',checked:'aria-checked or :checked'},allows:{}},
  {kind:'type',name:'Dropdown',tags:['Pick list'],slots:{find:'(each variant has its own)',contains:'an option with this text',selected:'the chosen option',select:'pick an option'},allows:{},
   variants:[{name:'native select',slots:{find:'select',select:'choose the option'}},{name:'ARIA combobox',slots:{find:'[role=combobox]',select:'open it, then click the option'}}]},
  {kind:'type',name:'Combo box',tags:['Text input','Pick list','Windows'],slots:{find:'Windows ComboBox control',select:'type, then pick'},allows:{}},
  {kind:'state',name:'checked',slots:{means:'the element is ticked'},allows:{Textbox:false,Button:false}},
  {kind:'state',name:'visible',slots:{means:'on screen and not hidden'},allows:{}},
  {kind:'op',name:'contains',slots:{owner:'the left side (it owns the word)',input:'the right side, converted only if the branch wants a value','two elements':'the input sits inside the owner','a value':'the owner\'s text contains it'}},
  {kind:'op',name:'equals',slots:{owner:'the left side',input:'converted to the owner\'s type first','a value':'equal within the type\'s tolerance'}},
  {kind:'vtype',name:'colour',tags:[],slots:{recognise:'#rgb, #rrggbb, rgb(…), hsl(…) or a web colour name','stored form':'red, green, blue and transparency',text:'#rrggbb',value:'(default: the original)',tolerance:'Delta E 2 (looks the same)',about:'Delta E around 15','default unit':'one Delta E','format for comparison':'OKLab (as people see colour)',order:'none, so greater than is not offered',entry:'a swatch: pick a name or set the colour',default:'#000000',description:'a colour on screen',examples:'#1e3a8a, navy, rgb(30, 58, 138)'},
   variants:[{name:'hex',slots:{recognise:'#rrggbb','to colour':'exact','from colour':'exact'}},{name:'rgb',slots:{recognise:'rgb(r, g, b)','to colour':'exact','from colour':'exact'}},{name:'named',slots:{recognise:'the standard web list (about 150 names)','to colour':'the name\'s colour','from colour':'the nearest name, always'}}]},
  {kind:'vtype',name:'boolean',tags:[],slots:{recognise:'true or false',tolerance:'zero',order:'none',entry:'a true / false switch',default:'true',description:'true or false'},variants:[{name:'on-off',slots:{recognise:'on or off','to boolean':'on means true, off means false','from boolean':'true is on, false is off'}}]},
  {kind:'vtype',name:'date',tags:[],slots:{recognise:'any of its variants',tolerance:'one day','default unit':'days',entry:'a date picker',description:'a calendar day',examples:'2026-12-10'},variants:[{name:'iso-date',slots:{recognise:'yyyy-mm-dd','to date':'exact','from date':'exact'}},{name:'us-date',slots:{recognise:'mm/dd/yyyy','to date':'exact','from date':'exact'}}]},
  {kind:'vtype',name:'number',tags:[],slots:{recognise:'digits, a sign, a decimal point',tolerance:'zero',order:'smaller to larger',entry:'a number field',default:'0'}},
  {kind:'vtype',name:'key',tags:['metadata'],slots:{recognise:'a name given with "as"',value:'trimmed (so \' order \' and \'order\' are one key)',description:'a variant of text: the name of a saved value'}},
  {kind:'vtype',name:'query',tags:[],slots:{recognise:'a search saved with "as query"',value:'searches fresh each time it is used',description:'a saved search, not a found element'}}]},
 {id:'web',name:'Web pages',parent:'pb',tags:[],tagsRemove:[],defs:[
  {kind:'type',name:'Dropdown',variants:[{name:'React list',slots:{find:'[class*=Select__control]',select:'click it, then click the option'}}]},
  {kind:'vtype',name:'date',slots:{tolerance:'one minute (pages show times)'}}]},
 {id:'desk',name:'Desktop apps',parent:'pb',tags:['UIA'],tagsRemove:[],defs:[
  {kind:'type',name:'Textbox',slots:{find:'UIA Edit control'}}]},
 {id:'checkout',name:'Checkout app',parent:'web',tags:['Address'],tagsRemove:['Windows'],defs:[
  {kind:'type',name:'Country picker',tags:['Pick list','Address'],slots:{find:'#country',contains:'→ Dropdown: contains',select:'type the country, then press Enter'},allows:{}},
  {kind:'type',name:'Dropdown',allows:{expanded:false}},
  {kind:'op',name:'contains',slots:{'Data Table override':'searches its cells, not its header'}}]}]});

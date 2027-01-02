// Receipts: a PDF, a pasted text or the photo reader's answer becomes one list to check, then pantry and spending in one step.
(function(){'use strict';
const {h,icon,sheet,run,toast,Views,go}=App;
const {btn,txt,ib,row,panel,field,input,choice,amount,warn}=P;

// ---- the private reader page: its address is a setting of this device, never part of the code or the backup ----
const LINK='kogsnutrition-reader';
function cleanLink(t){
  try{const u=new URL(t.trim());return u.protocol==='https:'&&u.hostname==='claude.ai'&&!u.port&&!u.username&&u.pathname.length>1?u.href:null}catch{return null}
}
const readerLink=()=>{try{return cleanLink(localStorage.getItem(LINK)||'')}catch{return null}};
function setReaderLink(v){try{if(v)localStorage.setItem(LINK,v);else localStorage.removeItem(LINK);return true}catch{return false}}

// ---- one file or text at a time ----
let queue=[],total=0,done=0,busy=false,said=[],cur=null,typed='';
// held: photos on a phone that this copy cannot read; they wait for the text and are kept with that receipt
let held=[];const drop1=i=>{URL.revokeObjectURL(held[i].url);held.splice(i,1)};
const attachmentRetries=new Map();
const releasePreviews=receipt=>{for(const url of receipt?.previewUrls||[])URL.revokeObjectURL(url)};
function hold(list){said=[];for(const file of list){if(held.length>=SHOTS){said=[`At most ${SHOTS} photos can be kept with one receipt.`];break}held.push({file,url:URL.createObjectURL(file)})}show()}
// cur: {p (as parsed), rid, rows, store, d, lines (unreadable), again}
const MAX=20*1024*1024;
let lib=null;
const pdfjs=()=>lib||=(window.HOST?HOST.load('pdf',true).then(()=>globalThis.pdfjsLib):import(new URL('../pdfjs/pdf.min.mjs',document.baseURI).href).then(m=>{
  m.GlobalWorkerOptions.workerSrc=new URL('../pdfjs/pdf.worker.min.mjs',document.baseURI).href;return m})).catch(e=>{lib=null;e.load=true;throw e});
const bad=text=>Object.assign(new Error(text),{say:text});

async function pdfText(file){
  if(file.size>MAX)throw bad('This file is larger than 20 MB, so it is hardly a receipt.');
  const data=new Uint8Array(await file.arrayBuffer());
  if(!String.fromCharCode(...data.subarray(0,1024)).includes('%PDF-'))throw bad('This is not a PDF. For a photo, use the photo reader below.');
  let m;try{m=await pdfjs()}catch{throw bad('The PDF reader could not load. Check the connection and try again.')}
  const task=m.getDocument({data,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,verbosity:0}),out=[];
  try{
    const doc=await task.promise;
    for(let i=1;i<=Math.min(doc.numPages,20);i++)out.push(...Receipt.linesFromItems((await(await doc.getPage(i)).getTextContent()).items));
  }catch(e){
    throw bad(e?.name==='PasswordException'?'This PDF is protected with a password. Open it, save it without the password, and choose it again.':'This PDF is damaged and could not be read.');
  }finally{task.destroy().catch(()=>{})}
  if(!out.join('').trim())throw bad('This PDF is only a picture, without any text to read. Take a screenshot of it and use the photo reader below.');
  return out.join('\n');
}
function take(text){
  let p;
  try{p=Receipt.parse(text,{today:App.today()})}
  catch(e){if(e.code!=='bad_input')console.error(e);throw bad(/^\s*KN1/.test(text)?'The copied text is not complete. Copy it again in the photo reader.':'This text could not be read.')}
  if(!p.items.length&&!p.warnings.length)throw bad('No items were found in it.');
  const rid=Receipt.rid(p),known=KN.standards(P.st());
  // what the list knows about a thing is better than a guess from the printed name
  const byList=r=>{const i=P.st().shop[r.itemId],dept=i&&P.deptOf(i);return i?{stock:true,...(r.listed&&dept&&{loc:Depts.place(dept)})}:null};
  const rows=Receipt.propose(P.st(),p).map((r,i)=>mk({...r,...byList(r),n:i,std:known.some(s=>r.foodId&&s.foodId===r.foodId||KN.normName(s.name)===KN.normName(r.name))}));
  cur={p,rid,rows,store:p.store||'',d:p.d||App.today(),noDate:!p.d,lines:[...p.warnings],again:!!rid&&KN.hasReceipt(P.st(),rid)};
}
// "group" is where a row stood when the list was built, so ticking never moves it
const mk=r=>({...r,q:r.amount?.q??r.count??1,u:r.amount?.u||'pc',date:{kind:'unknown',d:null},group:r.stock?r.loc:'no'});
async function next(){
  if(busy)return;busy=true;cur=null;show();
  while(queue.length&&!cur){
    const x=queue.shift();done++;
    try{take(x.file?await pdfText(x.file):x.text);
      // the pictures of this receipt wait in memory; they are stored only once the receipt is confirmed
      cur.files=[...(x.files||[x.file]),...held.map(p=>p.file)].filter(Boolean);
      cur.source=x.file?(/pdf/i.test(x.file.type)||/\.pdf$/i.test(x.file.name)?'pdf':'photo'):cur.files.length?'photo':'text';
      cur.previewUrls=cur.files.map(file=>URL.createObjectURL(file));
      cur.acceptDifference=false;
      while(held.length)drop1(0)}
    catch(e){if(!e.say)console.error(e);said.push((x.file&&total>1?x.file.name+': ':'')+(e.say||'This could not be read.'))}
  }
  busy=false;if(!cur)total=done=0;
  if(quick&&cur){
    const x=sides();
    if(!doubt()&&!x.only.length&&!x.more.length&&!x.gone.length)return void save();
    App.redraw();if(App.loc.hash.startsWith('#shopping'))compare();else toast('The receipt is read.',{open:['Finish shopping','#shopping']});
    return;
  }
  if(App.loc.hash.startsWith('#receipt')){show();scrollTo(0,0)}
  // read while another page was open: it waits, and says so
  else{App.refresh(null,true);if(cur)toast('The receipt is read and waits for your check.',{open:['Check it','#receipt']});else if(said.length)toast(said[0])}
}
const show=()=>{if(quick&&App.loc.hash.startsWith('#shopping'))return App.redraw();if(App.loc.hash.startsWith('#receipt')){App.redraw();document.querySelector(cur?'.review':'.ways')?.focus?.({preventScroll:true})}};
// ---- from the shopping list: the photo of the receipt does the rest, unless something does not add up ----
let quick=false;
function doubt(){
  const today=App.today(),{p,rows,d}=cur;
  if(!isBuy())return 'The photo shows groceries and no receipt, so please check the list.';
  if(cur.again)return 'This receipt is already in the app.';
  if(cur.noDate||d>today||d<KN.addDays(today,-14))return 'Please check the date.';
  if(cur.lines.length)return 'Some lines could not be read.';
  if(rows.some(r=>r.cents==null))return 'Some prices could not be read.';
  if(p.total==null)return 'No total could be read, so please check the prices.';
  if(p.total!==sumOf())return 'The prices do not add up to the total.';
  return '';
}
async function fromList(l){
  if(asking||busy||cur)return go('#receipt');
  l=[...l];quick=App.wide();said=[];skip.clear();if(!quick)go('#receipt');
  const pdf=l.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  if(pdf.length)await read(pdf.map(file=>({file})));
  else{shots=[];await addShots(l);if(shots.length)await readShots()}
  if(said.length&&!cur&&!App.loc.hash.startsWith('#receipt'))go('#receipt');
}
// the button for it; where Claude cannot read photos it leads to the page with the other ways
function listBtn(main){
  const cls='btn'+(main?' main':''),on=asking||busy;
  if(cur)return btn('Finish with the receipt',compare,main?'main':'',{key:'rc'});
  if(!window.HOST?.photos)return h('a',{class:cls,href:'#receipt',key:'rc'},icon('receipt'),'Add the receipt');
  const file=h('input',{class:'vh',type:'file',accept:'image/*,application/pdf',multiple:true,disabled:on,key:'rc',onchange:()=>{const l=[...file.files];file.value='';if(l.length)fromList(l)}});
  return h('label',{class:cls+(on?' off':'')},icon('camera'),h('span',{'aria-live':'polite'},on?'Reading the receipt…':'Photo of the receipt'),file);
}
// ---- the receipt beside the ticks: what agrees needs no word, only the differences are asked ----
const ticked=()=>Buying.shown(Object.values(P.st().shop)).filter(i=>i.checked);
const skip=new Set(); // ticked, not on the receipt, and it shall not move
function sides(){
  const shop=P.st().shop,on=r=>shop[r.itemId]&&!shop[r.itemId].bought?shop[r.itemId]:null,ids=new Set(cur.rows.map(r=>r.itemId));
  return{both:cur.rows.filter(r=>on(r)?.checked),only:cur.rows.filter(r=>on(r)&&!on(r).checked),
    // bags and deposits are only paid for
    more:cur.rows.filter(r=>!on(r)&&(r.stock||r.asked)),gone:ticked().filter(i=>!ids.has(i.id))};
}
let cmp=null;
function compare(){
  if(!cur)return;
  const why=doubt(),s=sheet({title:isBuy()?[cur.store||'Receipt',P.eur(cur.p.total??sumOf())].join(', '):'Groceries in the photo',sub:isBuy()?P.dweek(cur.d):null,tall:true});
  const ask=(name,sub,on,set,edit)=>{const c=h('input',{type:'checkbox',checked:on,'aria-label':`Move ${name} to the pantry`,onchange:()=>{set(c.checked);foot()}});
    return h('div',{class:'row'},h('label',{class:'tick'},c),edit?h('button',{type:'button',class:'tap flush','aria-label':'Change '+name,onclick:edit},h('span',{class:'rt'},h('b',null,name),sub&&h('small',null,sub))):h('div',{class:'still'},h('span',{class:'rt'},h('b',null,name),sub&&h('small',null,sub))))};
  const part=(title,note,rows)=>rows.length>0&&h('section',{class:'cmp'},h('h3',null,title),h('p',{class:'note'},note),h('div',{class:'rows'},rows));
  const row=(r,mine)=>ask(r.name,[r.printed!==r.name&&r.printed,P.qty(r.q,r.u),r.cents!=null&&euro(r.cents)].filter(Boolean).join(', '),mine?!r.leave:r.stock,v=>{r.asked=true;r.leave=!v;r.stock=v},
    ()=>itemSheet(r));
  function foot(){const {both,only,more,gone}=sides(),n=[...both,...only,...more].filter(r=>r.stock).length+gone.filter(i=>!skip.has(i.id)).length;
    s.foot(btn(cur.again?'Add it a second time':n?`Move ${n} to Pantry`:'Finish shopping',()=>{if(finish())s.close()},'main',{'data-once':true,key:'fin'}))}
  cmp=()=>{const {both,only,more,gone}=sides();
    s.body(h('div',{class:'stack'},why&&warn(why),
      both.length>0&&h('p',{class:'agree'},icon('check'),h('span',null,h('b',null,`${both.length} ticked and on the receipt`),h('small',null,P.list(both.map(r=>r.name))))),
      part('Ticked, but not on the receipt','Still move? Without the tick it stays on your list.',gone.map(i=>ask(i.name,i.q?P.qty(i.q,i.u):null,!skip.has(i.id),v=>v?skip.delete(i.id):skip.add(i.id)))),
      part('On the receipt, but not ticked','It is on your list. Without the tick it stays there.',only.map(x=>row(x,true))),
      part('Not on your list','Tap a name to change it or to say what it is on your list.',more.map(x=>row(x))),
      h('div',{class:'btns'},txt('Check every item and price',()=>{s.close();go('#receipt')}))));foot()};
  cmp();
}
function finish(){
  const {only,gone}=sides();
  // not wanted after all: it is paid for, and the list keeps it
  const keep=new Set(only.filter(r=>r.leave));
  return save(keep,gone.map(i=>skip.has(i.id)?{t:'shop.check',itemId:i.id,checked:false}:{...Buying.buyOp(i),d:cur.d,store:cur.store||null}));
}
function read(list){if(busy||!list.length)return;said=[];queue=list;total=list.length;done=0;return next()}
const files=l=>{quick=false;
  l=[...l];const pdf=l.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  const img=l.filter(f=>f.type.startsWith('image/'));
  if(!pdf.length&&img.length&&window.HOST?.photos)return addShots(img);
  if(!pdf.length&&img.length&&!App.wide())return hold(img);
  if(!pdf.length){said=[img.length?'This is a picture. Use the photo reader for it.':'Only PDF files can be read here.'];return show()}
  read(pdf.map(file=>({file})));
};

// ---- three ways in ----
function ways(){
  const file=h('input',{type:'file',accept:'application/pdf,.pdf',multiple:true,disabled:busy,'aria-label':'Choose PDF receipts',onchange:()=>{const l=[...file.files];file.value='';if(l.length)files(l)}});
  const area=h('textarea',{class:'in',rows:3,placeholder:'Paste the text here','aria-label':'Text of the receipt',autocapitalize:'off',spellcheck:'false',oninput:()=>{typed=area.value;use.disabled=!typed.trim()}});area.value=typed;
  const text=t=>{typed='';read([{text:t}])};
  const paste=btn('Paste copied list',async()=>{
    let t='';try{t=await navigator.clipboard.readText()}catch{}
    if(t.trim())text(t);else{area.focus();toast('Hold the field and choose Paste')}
  },'main',{disabled:busy});
  const use=btn('Read this text',()=>text(area.value),'',{disabled:busy||!typed.trim()});
  const link=window.HOST?null:readerLink();
  return h('div',{class:'stack ways',tabindex:'-1'},said.map(t=>warn(t)),
    h('div',{class:'btns'},btn('Receipt history',()=>go('#receipt/history'))),
    h('div',{class:'cols c2'},
      h('div',{class:'stack'},
        panel({title:'Receipt as a PDF'},h('div',{class:'pbody stack'},h('p',null,'From the app or your account at the shop. The file stays on this device.'),
          h('div',{class:'btns'},h('label',{class:'btn main'+(busy?' off':'')},busy?(total>1?`Reading ${done} of ${total}…`:'Reading…'):'Choose PDF files',file)),h('p',{class:'note onlywide'},'You can also drop files anywhere on this page.'))),
        window.HOST?photoPanel():panel(null,row({title:'Take a photo of a receipt or groceries',lead:icon('camera'),key:'reader',
          sub:link?'Opens your receipt reader in Claude. The list then comes here for you to check.':'Needs the link to your receipt reader in Claude. Tap to enter it.',
          ...(link?{href:link}:{href:'#more/reader'})}))),
      panel({title:'Receipt as text'},h('div',{class:'pbody stack'},h('p',null,window.HOST?'From an e-mail, or the text your iPhone finds in a photo.':'From the photo reader, an e-mail, or the text your iPhone finds in a photo.'),area,h('div',{class:'btns'},use,paste)))));
}

// inside Morrow the photos are read right here: Morrow asks Claude and hands back the same list as the reader page
let shots=[],asking=false;
const SHOTS=4,SIDE=2000;
async function smaller(file){ // smaller, upright, and without the camera's hidden data
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();
    const k=Math.min(1,SIDE/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas'),x=c.getContext('2d');
    c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));if(!blob)throw 0;return{blob,url:c.toDataURL('image/jpeg',.6),file:new File([blob],'receipt.jpg',{type:'image/jpeg'})};
  }finally{URL.revokeObjectURL(url)}
}
async function addShots(list){
  said=[];
  for(const f of list){if(shots.length>=SHOTS){said=[`At most ${SHOTS} photos can be read at once.`];break}
    try{shots.push(await smaller(f))}catch{said=['One file could not be opened as a photo.']}}
  show();
}
async function readShots(){
  if(asking||busy)return;asking=true;said=[];show();
  let text='',files=shots.map(s=>s.file);
  try{text=await HOST.ask('photos',{blobs:shots.map(s=>s.blob),list:Object.values(P.st().shop).filter(i=>!i.bought).map(i=>i.name)});shots=[]}
  catch(e){said=[e.message&&e.message!==e.code?e.message:'The photo could not be read. It stays here, so try again.']}
  asking=false;if(text)await read([{text,files}]);else show();
}
function photoPanel(){
  const file=h('input',{type:'file',accept:'image/*',multiple:true,disabled:asking,'aria-label':'Choose photos',onchange:()=>{const l=[...file.files];file.value='';quick=false;if(l.length)addShots(l)}}),n=shots.length;
  return panel({title:'Photo of a receipt or groceries'},h('div',{class:'pbody stack'},
    h('p',null,HOST.photos?'Claude reads the photos and the list comes here for you to check. A long receipt can be several photos.':'Claude cannot read photos in this view. Open Morrow in the Claude app.'),
    n>0&&h('div',{class:'shots'},shots.map((s,i)=>h('span',null,h('img',{src:s.url,alt:'Photo '+(i+1)}),h('button',{type:'button',class:'ib','aria-label':'Remove photo '+(i+1),disabled:asking,onclick:()=>{shots.splice(i,1);show()}},icon('close'))))),
    HOST.photos&&h('div',{class:'btns'},n>0&&btn(asking?'Reading…':n>1?`Read these ${n} photos`:'Read this photo',readShots,'main',{disabled:asking}),
      h('label',{class:'btn'+(n?'':' main')+(asking?' off':'')},n?'Add another photo':'Choose photos',file))));
}

// ---- the list to check ----
const sumOf=()=>cur.rows.reduce((a,r)=>a+(r.cents||0),0);
const isBuy=()=>cur.p.kind!=='haul';
function facts(){
  const {p}=cur,n=cur.rows.filter(r=>r.cents==null).length;
  if(!isBuy())return{title:'Groceries in the photo',sub:'Goes into the pantry only, not into the spending'};
  const diff=n||p.total==null?null:p.total-sumOf();
  const check=p.total==null?'No printed total':n?`${n} ${P.plural(n,'price')} missing · known lines ${P.eur(sumOf())}`:diff?`${P.eur(Math.abs(diff))} ${diff>0?'not explained':'too much'}, please check`:'Adds up to the total';
  return{title:cur.store||'Shop not given',ok:diff===0,sub:h('span',null,P.dweek(cur.d)+(p.time?`, ${p.time}`:'')+(cur.noDate?' (no date on it)':''),h('br'),
    h('span',{class:'st'+(diff===0?'':' check')},icon(diff===0?'check':'alert'),check)),fig:P.fig(P.eur(p.total??sumOf()))};
}
const euro=c=>c==null?'':c<0?'−'+P.eur(-c):P.eur(c);
const needsPriceCheck=()=>isBuy()&&(cur.p.total==null||cur.rows.some(r=>r.cents==null||r.unitWarning)||cur.p.total!==sumOf());
function priceCheck(){
  if(!needsPriceCheck())return null;
  const c=h('input',{type:'checkbox',checked:!!cur.acceptDifference,onchange:()=>{cur.acceptDifference=c.checked;App.redraw()}});
  return h('label',{class:'checkline'},c,h('span',null,'I checked the lines; save despite a missing price or unit, or a total that does not match.'));
}
// ---- the original, shown in a sheet: inside Morrow the app is in a frame that may open no tab, and a browser opens no data: address ----
const bytesOf=async x=>x instanceof Blob?new Uint8Array(await x.arrayBuffer()):Uint8Array.from(atob(x.slice(x.indexOf(',')+1)),c=>c.charCodeAt(0));
async function pagesOf(source){
  const m=await pdfjs(),task=m.getDocument({data:await bytesOf(source),useWorkerFetch:false,verbosity:0}),out=[];
  try{
    const doc=await task.promise;
    for(let i=1;i<=Math.min(doc.numPages,20);i++){
      const page=await doc.getPage(i),view=page.getViewport({scale:Math.min(3,1400/page.getViewport({scale:1}).width)}),c=h('canvas',{class:'rcp-page',width:Math.ceil(view.width),height:Math.ceil(view.height),role:'img','aria-label':`Page ${i} of ${doc.numPages}`});
      await page.render({canvasContext:c.getContext('2d'),viewport:view}).promise;out.push(c);
    }
    return out;
  }finally{task.destroy().catch(()=>{})}
}
// get: the file or the kept data: address; nothing means that this device does not have it
function showOriginal(name,get){
  const s=sheet({title:'Original receipt',sub:name,tall:true});let turn=0;
  const say=(text,again)=>s.body(h('div',{class:'stack'},h('p',{class:again?'note':'soft',role:again?'alert':'status'},text),again&&btn('Try again',open)));
  async function open(){
    const mine=++turn,late=()=>!s.open||mine!==turn;
    say('Opening…');
    try{
      const x=await get();if(late())return;
      if(!x)return say('The original is not available on this device.',true);
      const pdf=x instanceof Blob?x.type==='application/pdf':x.startsWith('data:application/pdf');let shown;
      if(pdf)shown=await pagesOf(x);
      else{const url=x instanceof Blob?URL.createObjectURL(x):x,img=h('img',{class:'rcp-page',src:url,alt:`Original receipt ${name}`});try{await img.decode()}finally{if(x instanceof Blob)URL.revokeObjectURL(url)}shown=[img]}
      if(!late())s.body(h('div',{class:'stack'},shown));
    }catch(e){console.warn('original',e);if(!late())say('The original could not be opened. Check the connection and try again.',true)}
  }
  open();
}
function originalFiles(){
  if(!cur.files?.length)return null;
  return panel({title:'Original receipt'},h('div',{class:'pbody stack'},cur.files.map((file,i)=>{
    const url=cur.previewUrls?.[i];
    return h('div',{class:'stack'},file.type.startsWith('image/')&&h('img',{class:'rcp-original',src:url,alt:`Original receipt photo ${i+1}`}),
      btn(`Open original ${file.name||`file ${i+1}`}`,()=>showOriginal(file.name||`file ${i+1}`,async()=>file),'rcp-open',{key:'original-'+i}));
  })));
}
function itemRow(r){
  const t=h('input',{type:'checkbox',checked:r.stock,'aria-label':`${r.name} into the pantry`,key:'rt-'+r.n,onchange:()=>{r.stock=t.checked;say();count()}});
  const vals=r.food?[r.food.name!==r.name&&r.food.name,P.track()!=='none'&&r.food.n.kcal!=null&&`${P.nval('kcal',r.food.n.kcal)} kcal/100 ${r.food.per}`].filter(Boolean).join(', '):'';
  // what will happen to a row that was ticked or unticked by hand; same line, so nothing moves
  const why=r.group!=='no'?'':Receipt.isDeposit(r.printed||r.name)?'deposit':Receipt.isKept(r.printed||r.name)?'':'only paid for',info=h('small');
  const say=()=>{info.textContent=[P.qty(r.q,r.u)+(r.unitFrom==='guess'&&r.stock&&['pc','pack'].includes(r.u)?' (guess)':''),r.group==='no'?r.stock?'into the '+P.LOC[r.loc].toLowerCase():why:!r.stock&&'not added',
    r.date.d&&(r.date.kind==='use_by'?'use by ':'best before ')+P.dshort(r.date.d),r.std&&'standard item',r.itemId&&'on your list'].filter(Boolean).join(', ')};say();
  return h('div',{class:'row'},h('label',{class:'tick'},t),h('button',{type:'button',class:'tap flush',key:'rr-'+r.n,'aria-label':'Change '+r.name,onclick:()=>itemSheet(r)},
    h('span',{class:'rt'},h('b',null,r.name),info,r.printed!==r.name&&h('small',null,'On receipt: '+r.printed),r.unitWarning&&h('small',{class:'st check'},r.unitWarning),vals&&h('small',null,vals)),
    r.cents!=null?P.fig(euro(r.cents)):isBuy()&&h('span',{class:'fig soft'},'no price')));
}
let count=()=>{};
function review(){
  join();
  const f=facts(),buy=isBuy();
  const main=btn('',()=>save(),'main',{key:'save',disabled:needsPriceCheck()&&!cur.acceptDifference}),groups=[['fridge','Goes into the fridge'],['freezer','Goes into the freezer'],['pantry','Goes into the cupboard'],['no','Not added to the pantry']];
  count=()=>{const n=cur.rows.filter(r=>r.stock).length;
    main.textContent=cur.again?'Add it a second time':n?`Add ${n} ${P.plural(n,'item')} to the pantry`:buy?'Save only what I spent':'Nothing is ticked';
    main.disabled=(!n&&!buy||!cur.rows.length)||(needsPriceCheck()&&!cur.acceptDifference)};count();
  const cards=groups.map(([k,t])=>[t,cur.rows.filter(r=>r.group===k)]).filter(x=>x[1].length).map(([t,l])=>panel({title:t},l[0].group==='no'&&h('p',{class:'pbody note'},(buy?'Counted in what you spent, nothing else. ':'')+'Tick an item if it should go into the pantry after all.'),l.map(itemRow)));
  return h('div',{class:'stack review',tabindex:'-1'},said.map(t=>warn(t)),
    h('div',{class:'cols c12'},
      h('div',{class:'stack'},
        cur.again&&warn('This receipt is already in the app. Adding it again counts everything twice.'),
        panel(null,row({title:f.title,sub:f.sub,fig:f.fig,...(buy&&{onclick:headSheet,key:'rhead',label:'Change shop and day'})})),
        originalFiles(),
        cur.lines.length>0&&panel({title:'Lines that could not be read'},cur.lines.map((l,i)=>{
          const unitRow=cur.rows.find(r=>r.unitWarning&&l.includes(r.unitWarning));
          return h('div',{class:'row'},h('div',{class:'still'},h('span',{class:'raw'},lineText(l))),
            h('button',{type:'button',class:'txt',key:'ln-'+i,'aria-label':unitRow?'Change unit for '+unitRow.name:'Add as an item: '+lineText(l),onclick:()=>unitRow?itemSheet(unitRow):byHand(l)},unitRow?'Change unit':'Add as an item'));
        })),
        buy&&priceCheck(),
        buy&&h('p',{class:'note inset'},'Ticked items go into the pantry. Every item counts in what you spent, ticked or not.')),
      h('div',{class:'stack'},h('div',{class:cards.length>1?'cols c2 stack2':'stack'},cards),h('div',{class:'btns'},btn('Add a missing item',()=>byHand(null))),
        buy&&h('p',{class:'note inset'},`Also saves ${P.eur(Math.abs(sumOf()))} as spent${cur.store?' at '+cur.store:''}.`),!Syncing.on()&&h('p',{class:'note inset'},window.HOST?'Saved in Morrow on this device only, because no Google Sheet is connected.':'Saved in this copy of the app only. Your other devices see it once Sync is on here (More, Sync).'),h('div',{class:'savebar'},main))));
}
const lineText=l=>l.replace(/^[^:]*:\s*/,''); // the part after “Line not read:”
function headSheet(){
  const s=sheet({title:'Receipt'}),mine=Array.isArray(P.prof().stores)?P.prof().stores:[];
  const names=[...new Set([cur.store,...mine,...Object.values(P.st().buys).map(b=>b.store)].filter(Boolean))].slice(0,8);
  const shop=input({value:cur.store,autocapitalize:'words',maxlength:60}),d=input({type:'date',value:cur.d});
  const quick=names.length>1&&choice({label:'Shops so far',hide:true,options:names.map(x=>[x,x]),value:cur.store,onchange:v=>{shop.value=v}});
  s.body(h('div',{class:'stack'},field('Shop',shop),quick&&quick.el,field('Day',d)));
  s.foot(btn('Save shop and day',()=>{if(!d.value)return s.error('Choose the day.');cur.store=shop.value.trim();cur.d=d.value;cur.noDate=false;s.close();App.redraw()},'main'));
}
function byHand(line){
  const t=line?lineText(line):'',m=t.match(/(\d+)[.,](\d\d)\s*[A-D*]?$/);
  itemSheet(mk({n:Math.max(-1,...cur.rows.map(r=>r.n))+1,name:(m?t.slice(0,m.index):t).trim(),count:1,cents:m?m[1]*100+ +m[2]:null,food:null,foodId:null,stock:true,loc:'pantry',itemId:null,amount:{q:1,u:line?Depts.unit((m?t.slice(0,m.index):t).trim()):'pack'}}),line||true);
}
// A linked food gives the size of one pack when the receipt only counted pieces.
function sized(r,f){
  const n=r.count||1,one=f.pack?.q>0?f.pack:null;
  return ['pc','pack'].includes(r.u)&&one&&one.u!=='pc'?{q:+(n*one.q).toFixed(3),u:one.u}:{q:r.q,u:r.u};
}
function itemSheet(r,fresh){
  const s=sheet({title:fresh?'Add an item':r.name,sub:fresh?null:r.food&&r.food.name!==r.name?r.food.name:null}),name=input({value:r.name,autocapitalize:'sentences',maxlength:80});
  let f=r.food;
  const make=(q,u)=>{const units=f?P.unitsFor(f,{stock:true}):P.unitsFor(null);
    return amount({food:f,units:units.some(x=>x[0]===u)?units:[...units,[u,u]],q,u,result:(q,u)=>{if(q===null)return 'Enter an amount.';
      const b=f&&KN.toBase(f,q,u);return b&&b.u!==u?`${P.qty(q,u)} = ${P.qty(b.q,b.u)}`:P.qty(q,u)+(['pc','pack'].includes(u)&&!f?', counted without a weight':'')}})};
  let a=make(r.q,r.u);const abox=h('div',null,a.el);
  const price=P.numIn(r.cents==null?null:r.cents/100,'€',{'aria-label':'Price in euros',inputmode:r.cents<0?'text':'decimal'});
  const loc=P.place(r.loc),date=P.dateForm(r.date),fbox=h('div',{class:'rows sep'});
  const drawFood=()=>fbox.replaceChildren(row({title:f?f.name:'Add nutrition values',sub:f?[P.foodSub(f),f.n.kcal!=null&&`${P.nval('kcal',f.n.kcal)} kcal/100 ${f.per}`].filter(Boolean).join(', '):'Choose the matching food once. The next receipt knows it.',lead:icon(f?'check':'search'),
    onclick:()=>Food.pickFood(`Which food is “${name.value.trim()||r.name}”?`,x=>{f=P.food(x.id)||x;const g=a.get(),z=sized(g?{...r,...g}:r,f);a=make(z.q,z.u);abox.replaceChildren(a.el);drawFood()})}));
  drawFood();
  const open=Object.values(P.st().shop).filter(i=>!i.bought&&(i.id===r.itemId||!cur.rows.some(x=>x.itemId===i.id))),want=h('select',{class:'in'},[['','Not on the list'],...open.map(i=>[i.id,i.name])].map(([v,l])=>h('option',{value:v},l)));want.value=open.some(i=>i.id===r.itemId)?r.itemId:'';
  const guess=r.unitFrom==='guess'&&['pc','pack'].includes(r.u)&&h('p',{class:'note'},`Guessed “${r.u==='pack'?'pack':'piece'}” from the name. Change it here and it is remembered for the next receipt.`);
  const buy=isBuy(),hand=buy&&!fresh&&(r.buy?P.st().buys[r.buy]:r.apart&&Receipt.handBuys(P.st(),[{...r,apart:false}],cur.d)[0]);
  const same=hand&&choice({label:`Moved to Pantry by hand ${P.dnear(hand.d)}`,cls:'tabs',options:[['same','Same purchase'],['again','Bought again']],value:r.apart?'again':'same'});
  s.body(h('div',{class:'stack'},same&&same.el,field('Name',name),abox,guess,buy&&field('Price',price,'for all of it'),loc.el,open.length>0&&field('On your shopping list',want),fbox,date.el,
    !fresh&&h('div',{class:'btns'},btn('Remove from this receipt',()=>{cur.rows=cur.rows.filter(x=>x!==r);s.close();App.redraw();if(quick&&!App.loc.hash.startsWith('#receipt'))cmp?.()},'red'))));
  s.foot(btn(fresh?'Add item':'Save changes',()=>{
    const g=a.get(),nm=name.value.trim(),t=price.input.value.trim(),neg=/^[-−–]/.test(t),v=t?KN.parseNum(t.replace(/^[-−–]\s*/,'')):null;
    if(!nm){name.focus();return s.error('Enter a name.')}
    if(!g){a.input.focus();return s.error('Enter an amount above 0.')}
    if(t&&v===null){price.input.focus();return s.error('Enter the price like 2,49, or leave it empty.')}
    if(!date.ok())return s.error('Choose the date, or “No date”.');
    const moved=loc.value!==r.loc;
    if(g.u!==r.u||fresh)r.unitFrom='me';
    if(!['pc','pack'].includes(g.u)&&(g.u!==r.u||g.q!==r.q))r.sizeFrom=f&&f!==r.food?'scan':'me';
    if(r.unitWarning){cur.lines=cur.lines.filter(l=>!l.includes(r.unitWarning));r.unitWarning=null}
    cur.acceptDifference=false;
    Object.assign(r,{name:nm,q:g.q,u:g.u,cents:v===null?null:Math.round(v*100)*(neg?-1:1),loc:loc.value,date:date.get(),food:f,foodId:f?.id||null,itemId:want.value||null});if(cmp)r.asked=true;if(same)r.apart=same.value==='again';
    if(moved&&r.group!=='no'||fresh)r.group=r.loc;
    if(fresh){cur.rows.push(r);cur.lines=cur.lines.filter(l=>l!==fresh)}
    s.close();App.redraw();if(quick&&!App.loc.hash.startsWith('#receipt'))cmp?.();
  },'main'));
}
// Morrow Ledger is not built yet: this plain object is what it will be told about a purchase (money in cents).
const ledgerEntry=()=>isBuy()?{date:cur.d,shop:cur.store||null,total:cur.p.total??sumOf(),lines:cur.rows.map(r=>({name:r.name,q:r.q,u:r.u,cents:r.cents}))}:null;
async function keepFiles(files,receiptId,shop,d){
  const base='receipt:'+(receiptId||App.uid()),ids=[];let saved=true;
  for(const [i,file] of files.entries())
    try{ids.push(await Photos.add({kind:'receipt',ref:receiptId,file,title:shop||'Receipt',d,id:i?`${base}:${i+1}`:base}))}catch(e){saved=false;console.error(e)}
  return{saved,ids};
}
// Lines already moved to Pantry by hand are joined consistently on phone and desktop.
function join(){const l=isBuy()?Receipt.handBuys(P.st(),cur.rows,cur.d):[];cur.rows.forEach((r,i)=>r.buy=l[i]?.id||null)}
function save(keep=new Set(),also=[]){
  if(needsPriceCheck()&&!cur.acceptDifference){toast('Check the missing prices or confirm the total difference first.');return false}
  join();
  const {rows,p,rid}=cur,buy=isBuy(),n=rows.filter(r=>r.stock&&!r.buy).length,existing=rid&&KN.hasReceipt(P.st(),rid);
  const receiptId=buy?(!existing&&!cur.again?rid:`${rid||'receipt'}:${App.uid()}`):null;
  const op={id:App.uid(),t:'receipt.add',rid,receiptId,kind:p.kind,store:cur.store||null,d:cur.d,source:cur.source||'text',total:p.total,time:p.time,
    attachment:cur.files?.length?'pending':'none',...(cur.again&&{again:true}),
    rows:rows.map(r=>({name:r.name,...(r.printed&&{printed:r.printed}),...(r.unitWarning&&{unitWarning:r.unitWarning}),cents:r.cents,count:r.count||1,unitFrom:r.unitFrom||'me',sizeFrom:r.sizeFrom||null,q:r.q,u:r.u,stock:r.stock,foodId:r.foodId||null,loc:r.loc,...(r.stock&&{date:r.date}),itemId:!r.buy&&!keep.has(r)&&P.st().shop[r.itemId]?.bought===false?r.itemId:null,...(r.buy&&{buyId:r.buy})}))};
  const more=queue.length,off=op.rows.filter(r=>r.itemId).length+also.filter(o=>o.t==='shop.buy').length,all=n+also.filter(o=>o.stock).length;
  const before=Store.fresh(),entry=ledgerEntry();
  if(!run([op,...also])){
    if(!cur.again&&rid&&KN.hasReceipt(P.st(),rid)){cur.again=true;App.redraw()}
    return false;
  }
  const after=Store.state,files=[...(cur.files||[])],kept=files.length?keepFiles(files,receiptId,cur.store,cur.d):Promise.resolve(true);
  if(files.length)attachmentRetries.set(receiptId,files);
  kept.then(result=>{
    const saved=typeof result==='boolean'?result:result.saved;
    if(Object.values(P.st().buys).some(b=>(b.receiptId||b.rid)===receiptId))
      run({t:'receipt.attachment',receiptId,status:saved?'saved':'failed'},{undo:false});
    if(saved)attachmentRetries.delete(receiptId);
  });
  // not Store.undo: keeping the picture is a later change of its own, and Undo has to mean the receipt
  const undo=()=> {
    const now=Store.fresh();Store.replace(Sync.revert(now,KN.withoutChange(now,before,after),Date.now()));toast('Undone');
    kept.then(result=>(result.ids||[]).forEach(Photos.remove));
  };
  releasePreviews(cur);
  toast([all&&`${all} ${P.plural(all,'item')} in the pantry`,off&&`${off} off your list`,buy&&(rows.some(r=>r.cents==null)?`Known prices ${P.eur(sumOf())}`:P.eur(Math.abs(sumOf()))+' spent')].filter(Boolean).join(', ')||'Saved',
    {undo,open:buy?['View receipt','#receipt/history/'+encodeURIComponent(receiptId)]:null});
  if(entry)window.LedgerHook?.(entry);
  cur=null;said=[];
  if(more){next();return true}
  total=done=0;if(!quick){go(n?'#pantry':App.wide()?'#week':'#shopping');return true}
  quick=false;if(App.loc.hash.startsWith('#receipt'))go('#shopping');else App.redraw();
  return true;
}
function discard(){while(held.length)drop1(0);if(queue.length)next();else{releasePreviews(cur);cur=null;quick=false;said=[];total=done=0;App.redraw();scrollTo(0,0)}}

// ---- the phone: take or choose, then one page that says what agrees and one button ----
const pick=(text,cls,accept,p={})=>{const i=h('input',{class:'vh',type:'file',accept,...p,disabled:asking||busy,onchange:()=>{const l=[...i.files];i.value='';if(l.length){quick=false;files(l)}}});
  return h('label',{class:'btn '+cls+(asking||busy?' off':''),key:'pick-'+text},text,i)};
const thumbs=(list,remove)=>h('div',{class:'shots'},list.map((s,i)=>h('span',null,h('img',{src:s.url,alt:'Photo '+(i+1)}),h('button',{type:'button',class:'ib','aria-label':'Remove photo '+(i+1),disabled:asking,onclick:()=>{remove(i);show()}},icon('close')))));
function phoneWays(){
  const can=!!window.HOST?.photos,link=window.HOST?null:readerLink(),n=shots.length,waiting=n||held.length;
  const area=h('textarea',{class:'in',rows:3,placeholder:'Paste the text here','aria-label':'Text of the receipt',autocapitalize:'off',spellcheck:'false',oninput:()=>{typed=area.value;use.disabled=!typed.trim()}});area.value=typed;
  const text=t=>{typed='';read([{text:t}])};
  const use=btn('Read this text',()=>text(area.value),'',{disabled:busy||!typed.trim()});
  const paste=btn('Paste copied list',async()=>{let t='';try{t=await navigator.clipboard.readText()}catch{}if(t.trim())text(t);else{area.focus();toast('Hold the field and choose Paste')}},'',{disabled:busy,key:'paste'});
  return h('div',{class:'stack ways rcp',tabindex:'-1'},said.map(t=>warn(t)),
    h('div',{class:'btns'},btn('Receipt history',()=>go('#receipt/history'))),
    busy&&h('p',{class:'soft',role:'status'},total>1?`Reading ${done} of ${total}…`:'Reading the receipt…'),
    n>0&&panel({title:'Your photos'},h('div',{class:'pbody stack'},thumbs(shots,i=>shots.splice(i,1)),
      btn(asking?'Claude is reading…':n>1?`Let Claude read these ${n} photos`:'Let Claude read this photo',readShots,'main',{disabled:asking||busy,key:'claude'}))),
    held.length>0&&panel({title:'Photo kept for this receipt'},h('div',{class:'pbody stack'},thumbs(held,drop1),
      h('p',{class:'soft'},'This copy of the app cannot read photos. Get the text from your reader page or your iPhone and paste it below. The photo is saved with the receipt.'))),
    panel(null,h('div',{class:'pbody stack'},pick(waiting?'Take another photo':'Take photo',waiting?'':'main','image/*',{capture:'environment'}),
      h('div',{class:'rcp-two'},pick('Choose photo','','image/*',{multiple:true}),pick('PDF','','application/pdf,.pdf',{multiple:true,'aria-label':'Choose PDF receipts'})),
      window.HOST&&!can&&h('p',{class:'note'},'Claude cannot read photos in this view. A PDF or pasted text works.'))),
    !window.HOST&&panel(null,row({title:'Photo reader in Claude',lead:icon('camera'),key:'reader',sub:link?'Reads a photo, then the list comes back here.':'Enter the link to your reader once.',...(link?{href:link}:{href:'#more/reader'})})),
    panel({title:'Receipt as text'},h('div',{class:'pbody stack'},area,h('div',{class:'rcp-two'},paste,use))));
}
const LOCWORD={fridge:'fridge',freezer:'freezer',pantry:'cupboard'};
function phoneRow(r){
  const item=P.st().shop[r.itemId],open=item&&!item.bought,b=r.buy&&P.st().buys[r.buy];
  const t=h('input',{type:'checkbox',checked:r.stock,'aria-label':`${r.name} into the pantry`,key:'rt-'+r.n,onchange:()=>{r.stock=t.checked;r.asked=true;App.redraw()}});
  const sub=[P.qty(r.q,r.u)+(r.unitFrom==='guess'&&r.stock&&!b&&['pc','pack'].includes(r.u)?' (guess)':''),
    b?`moved to Pantry by hand ${P.dnear(b.d)}, only the price is added`:r.stock?LOCWORD[r.loc]:'not into the pantry',
    open&&KN.normName(item.name)!==KN.normName(r.name)&&'for '+item.name,r.cents==null&&isBuy()&&'no price',r.unitWarning].filter(Boolean).join(', ');
  return h('div',{class:'row'},b?h('span',{class:'tick rcp-done','aria-hidden':'true'},icon('check')):h('label',{class:'tick'},t),
    h('button',{type:'button',class:'tap flush',key:'rr-'+r.n,'aria-label':'Change '+r.name,onclick:()=>itemSheet(r)},h('span',{class:'rt'},h('b',null,r.name),h('small',null,sub),r.unitWarning&&h('small',{class:'st check'},r.unitWarning)),r.cents!=null&&P.fig(euro(r.cents))));
}
function phoneReview(){
  join();
  const buy=isBuy(),shop=P.st().shop,ids=new Set(cur.rows.map(r=>r.itemId));
  const on=r=>!!r.buy||!!(shop[r.itemId]&&!shop[r.itemId].bought),paid=r=>!r.stock&&!on(r)&&!Receipt.isKept(r.printed||r.name);
  const both=cur.rows.filter(on),more=cur.rows.filter(r=>!on(r)&&!paid(r)),only=cur.rows.filter(paid);
  const gone=ticked().filter(i=>!ids.has(i.id)),missing=Object.values(shop).filter(i=>!i.bought&&!i.checked&&!ids.has(i.id));
  const moved=gone.filter(i=>!skip.has(i.id)),n=cur.rows.filter(r=>r.stock&&!r.buy).length+moved.length,off=both.filter(r=>!r.buy).length+moved.length;
  const missingPrices=cur.rows.filter(r=>r.cents==null).length,spent=cur.p.total??sumOf(),f=facts(),why=doubt().replace('The prices do not add up to the total.','');
  const shownTotal=cur.p.total!=null?`${P.eur(spent)} total`:missingPrices?`${P.eur(sumOf())} known; ${missingPrices} ${P.plural(missingPrices,'price')} missing`:'No printed total';
  const part=(title,rows,note)=>rows.length>0&&panel({title,fig:h('span',{class:'soft'},String(rows.length))},note&&h('p',{class:'pbody note'},note),h('div',{class:'rows'},rows));
  const main=btn(cur.again?'Add it a second time':n?`Move ${n} to Pantry`:buy?`Save ${P.eur(Math.abs(sumOf()))} spent`:'Nothing is ticked',
    ()=>save(new Set(),gone.map(i=>skip.has(i.id)?{t:'shop.check',itemId:i.id,checked:false}:{...Buying.buyOp(i),d:cur.d,store:cur.store||null})),'main',{'data-once':true,key:'save',disabled:(!n&&(!buy||!cur.rows.length))||(needsPriceCheck()&&!cur.acceptDifference)});
  return h('div',{class:'stack review rcp',tabindex:'-1'},said.map(t=>warn(t)),
    h('section',{class:'panel rcp-sum'},
      h('p',{class:'rcp-line'},`${both.length} matching, ${more.length} additional, ${missing.length} still missing`+(buy?`, ${shownTotal}`:'')),
      buy?h('button',{type:'button',class:'rcp-head',key:'rhead','aria-label':'Change shop and day',onclick:headSheet},h('b',null,f.title),h('span',null,P.dweek(cur.d)+(cur.noDate?' (no date on it)':'')),icon('right'))
        :h('p',{class:'soft'},'Groceries in the photo, nothing is added to the spending.')),
    why&&warn(why),
    originalFiles(),
    buy&&cur.p.total!=null&&!missingPrices&&cur.p.total!==sumOf()&&warn(`The lines add up to ${P.eur(sumOf())}, the receipt says ${P.eur(cur.p.total)}.`),
    buy&&priceCheck(),
    cur.lines.length>0&&panel({title:'Lines that could not be read'},cur.lines.map((l,i)=>h('div',{class:'row'},h('div',{class:'still'},h('span',{class:'raw'},lineText(l))),
      h('button',{type:'button',class:'txt',key:'ln-'+i,'aria-label':'Add as an item: '+lineText(l),onclick:()=>byHand(l)},'Add')))),
    part('On your list',both.map(phoneRow)),
    part('Additional',more.map(phoneRow)),
    part('Only paid for',only.map(phoneRow)),
    part('Ticked, not on the receipt',gone.map(i=>{const c=h('input',{type:'checkbox',checked:!skip.has(i.id),'aria-label':`Move ${i.name} to the pantry`,key:'g-'+i.id,onchange:()=>{c.checked?skip.delete(i.id):skip.add(i.id);App.redraw()}});
      return h('div',{class:'row'},h('label',{class:'tick'},c),h('div',{class:'still rcp-still'},h('span',{class:'rt'},h('b',null,i.name),h('small',null,[i.q&&P.qty(i.q,i.u),skip.has(i.id)?'stays on your list':'moves to Pantry too'].filter(Boolean).join(', ')))))})),
    missing.length>0&&panel({title:'Still missing',fig:h('span',{class:'soft'},String(missing.length))},h('p',{class:'pbody soft'},P.list(missing.map(i=>i.name))+'. '+(missing.length>1?'They stay':'It stays')+' on your list.')),
    h('div',{class:'btns'},btn('Add a missing line',()=>byHand(null),'',{key:'add'})),
    h('p',{class:'note inset'},[off&&`Ticks off ${off} on your list.`,buy&&(missingPrices?`Known prices: ${P.eur(sumOf())}; ${missingPrices} missing.`:`Records ${P.eur(Math.abs(sumOf()))} as spent.`),cur.files?.length&&'The receipt is kept privately.'].filter(Boolean).join(' ')),
    h('div',{class:'savebar'},main));
}
function phonePage(){
  const t=cur?(isBuy()?'Check the receipt':'Check the list'):'Add a receipt';
  return{title:t,plain:true,head:[h('a',{class:'ib rcp-back',href:'#scan','aria-label':'Back to Scan'},icon('left')),...Phone.head(t)],
    actions:cur?[txt(queue.length?'Skip':'Discard',discard,{key:'discard'})]:[],body:cur?phoneReview():phoneWays()};
}

let historyQuery='';
const historyGroups=()=> {
  const groups=new Map();
  for(const buy of Object.values(P.st().buys)){
    const id=buy.receiptId||buy.rid;if(!id)continue;
    const group=groups.get(id)||{id,rows:[]};group.rows.push(buy);groups.set(id,group);
  }
  return[...groups.values()].map(g=>({...g,rows:g.rows.sort((a,b)=>a.at-b.at),first:g.rows[0],
    date:g.rows[0].d,store:g.rows[0].store||'Shop not given',
    total:g.rows[0].receiptTotal??(g.rows.every(b=>b.cents!==null)?g.rows.reduce((s,b)=>s+b.cents,0):null),
    reversed:g.rows.every(b=>b.reversed),missing:g.rows.filter(b=>b.cents===null&&!b.excluded&&!b.reversed).length,
    attachment:g.rows.find(b=>b.attachment)?.attachment||'none'}))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.first.at-a.first.at);
};
const mediaFor=g=>Photos.list('receipt',m=>m.ref===g.id||m.id==='receipt:'+g.id||m.id==='receipt:'+g.first.rid);
function originalButton(m,i,all){
  const name=all.length>1?`${i+1} of ${all.length}`:'';
  return btn('Open original'+(name&&' '+name),()=>showOriginal(name||P.dshort(m.d),()=>Photos.full(m.id)),'rcp-open',{key:'original-'+m.id});
}
const retrying=new Set();
async function retryAttachment(id){
  const files=attachmentRetries.get(id);
  if(!files?.length)return toast('The original file is not retained. This is a text import with no image.');
  const g=historyGroups().find(x=>x.id===id);if(!g||retrying.has(id))return;
  retrying.add(id);App.redraw();
  const result=await keepFiles(files,id,g.store,g.date);retrying.delete(id);
  if(result.saved){attachmentRetries.delete(id);run({t:'receipt.attachment',receiptId:id,status:'saved'},{undo:false});toast('Attachment saved.')}
  else{run({t:'receipt.attachment',receiptId:id,status:'failed'},{undo:false});toast('Purchase saved · attachment failed.')}
  App.redraw();
}
function reverseSheet(g){
  const effects=g.rows.map(b=>({buy:b,lot:b.lotId&&P.st().lots[b.lotId]})).filter(x=>x.lot);
  const s=sheet({title:'Reverse this receipt?',tall:true});
  s.body(h('div',{class:'stack'},h('p',null,'This removes the receipt from spending, removes only the stock still in its linked pantry lots, and keeps any past use and the receipt history. The reversal is recorded and cannot be applied twice.'),
    effects.length?h('div',{class:'rows'},effects.map(({buy,lot})=>row({title:buy.name,sub:`${P.qty(KN.lotQty(P.st(),lot.id),lot.unit)} still in ${P.LOC[lot.loc].toLowerCase()} will be removed`}))):h('p',{class:'note'},'No linked stock remains to remove.'),
    h('p',{class:'note'},'Any shopping-list changes made after this receipt are left alone.')));
  s.foot(btn('Reverse import',()=>{if(run({t:'receipt.reverse',receiptId:g.id},{say:'Receipt reversed',undo:false,sheet:s})){s.close();App.redraw()}},'red'));
}
function correctionSheet(buy){
  const s=sheet({title:'Correct receipt line',sub:buy.name,tall:true}),food=P.food(buy.foodId),units=food?P.unitsFor(food,{stock:true}):P.unitsFor(null);
  const available=units.some(x=>x[0]===buy.u)?units:[...units,[buy.u,buy.u]];
  const a=amount({food,units:available,q:buy.q,u:buy.u,result:(q,u)=>q===null?'Enter an amount above 0.':P.qty(q,u)});
  const price=P.numIn(buy.cents==null?null:buy.cents/100,'€',{'aria-label':'Price in euros',inputmode:buy.cents<0?'text':'decimal'});
  const lot=buy.lotId&&P.st().lots[buy.lotId],item=buy.itemId&&P.st().shop[buy.itemId],preview=h('p',{class:'note'});
  const stockAmount=(q,u)=>{
    if(!lot)return null;
    if(u===lot.unit)return q;
    const base=food&&KN.toBase(food,q,u);
    return base?.u===lot.unit?base.q:null;
  };
  const updatePreview=()=>{
    const next=a.get(),old=stockAmount(buy.q,buy.u),fresh=next&&stockAmount(next.q,next.u);
    if(!lot)preview.textContent='No pantry lot is linked to this line; quantity changes cannot adjust stock.';
    else if(old===null||fresh===null)preview.textContent=`Current stock: ${P.qty(KN.lotQty(P.st(),lot.id),lot.unit)}. These units do not fit the linked lot.`;
    else{
      const delta=fresh-old,remaining=KN.lotQty(P.st(),lot.id);
      preview.textContent=delta>0?`Stock will increase by ${P.qty(delta,lot.unit)}.`
        :delta<0?remaining>=-delta?`Stock will decrease by ${P.qty(-delta,lot.unit)}; ${P.qty(remaining,lot.unit)} is there now.`:`Only ${P.qty(remaining,lot.unit)} remains, so the ${P.qty(-delta,lot.unit)} reduction needs a pantry correction first.`
          :'Stock will stay the same.';
    }
    if(item)preview.textContent+=' The linked shopping-list amount will be updated.';
  };
  a.input.addEventListener('input',updatePreview);updatePreview();
  s.body(h('div',{class:'stack'},a.el,field('Price',price,'for all of it'),lot&&preview,
    h('p',{class:'note'},'Changing the price alone does not change quantity or stock.'),
    btn('Remove from spending only',()=>{if(run({t:'buy.del',buyId:buy.id},{say:'Removed from spending only',undo:false,sheet:s})){s.close();App.redraw()}},'red')));
  s.foot(btn('Save corrected line',()=>{
    const q=a.get(),t=price.input.value.trim(),neg=/^[-−–]/.test(t),v=t?KN.parseNum(t.replace(/^[-−–]\s*/,'')):null;
    if(!q)return s.error('Enter an amount above 0.');
    if(t&&v===null)return s.error('Enter the price like 2,49, or leave it empty.');
    if(run({t:'buy.correct',buyId:buy.id,q:q.q,u:q.u,cents:v===null?null:Math.round(v*100)*(neg?-1:1)},{say:'Receipt line corrected',undo:false,sheet:s})){s.close();App.redraw()}
  },'main'));
}
function historyDetail(id){
  const g=historyGroups().find(x=>x.id===id);
  if(!g)return{title:'Receipts',body:h('p',{class:'soft'},'This receipt is no longer available.')};
  const media=mediaFor(g),attachment=g.attachment==='saved'||media.length;
  const retry=attachmentRetries.has(g.id);
  const status=attachment?'Original kept privately':g.attachment==='failed'?retry?'Purchase saved · attachment failed':'Text import · no image':g.first.source==='pdf'?'PDF · no image attached':g.first.source==='photo'?'Photo · no image attached':'Text import · no image';
  return{title:g.store,head:[h('a',{class:'ib',href:'#receipt/history','aria-label':'Back to receipts'},icon('left')),h('h1',null,g.store)],
    body:h('div',{class:'stack'},h('div',{class:'panel pbody stack'},
      row({title:'Date',fig:P.dshort(g.date)}),row({title:'Paid total',fig:g.total===null?h('span',{class:'fig soft'},'Unknown'):P.fig(P.eur(g.total))}),
      row({title:'Source',fig:h('span',{class:'soft'},g.first.source||'Earlier import')}),row({title:'Attachment',fig:h('span',{class:'soft'},status)}),
      media.map(originalButton),g.attachment==='failed'&&btn(retrying.has(g.id)?'Saving the attachment…':'Retry attachment',()=>retryAttachment(g.id),'',{disabled:!retry||retrying.has(g.id),key:'retry-attachment'}),
      g.missing>0&&btn(`${g.missing} prices missing · correct first line`,()=>correctionSheet(g.rows.find(b=>b.cents===null&&!b.excluded&&!b.reversed)))),
      h('section',{class:'panel'},h('h2',{class:'phead'},'Receipt lines'),h('div',{class:'rows'},g.rows.map(b=>row({
        title:b.name,sub:b.q?P.qty(b.q,b.u):null,
        fig:b.reversed?h('span',{class:'fig soft'},'reversed'):b.excluded?h('span',{class:'fig soft'},'not in spending'):b.cents===null?h('span',{class:'fig soft'},'no price'):P.fig(P.eur(b.cents)),
        onclick:b.reversed?null:()=>correctionSheet(b),key:'receipt-line-'+b.id
      })))),
      g.rows.filter(b=>b.excluded&&!b.reversed).map(b=>btn(`Restore ${b.name} to spending`,()=>{if(run({t:'buy.restore',buyId:b.id},{say:'Purchase restored to spending',undo:false}))App.redraw()})),
      !g.reversed&&btn('Reverse import',()=>reverseSheet(g),'red'))};
}
function historyPage(id){
  if(id)return historyDetail(id);
  const groups=historyGroups(),q=input({value:historyQuery,placeholder:'Date, shop, amount or product','aria-label':'Search receipts',oninput:()=>{historyQuery=q.value;App.redraw()}});
  const term=KN.normName(historyQuery),found=groups.filter(g=>!term||KN.normName([g.date,g.store,g.total===null?'unknown':P.eur(g.total),...g.rows.flatMap(b=>[b.name,b.printed])].join(' ')).includes(term));
  const list=found.length?h('div',{class:'rows'},found.map(g=>{
    const meta=[P.dshort(g.date),g.first.receiptTime,g.rows.length+' '+P.plural(g.rows.length,'line'),g.reversed?'reversed':g.missing?`${g.missing} prices missing`:null].filter(Boolean).join(' · ');
    return h('a',{class:'row',href:'#receipt/history/'+encodeURIComponent(g.id),key:'receipt-'+g.id},
      h('span',{class:'rt'},h('b',null,g.store),h('small',null,meta)),
      g.total===null?h('span',{class:'fig soft'},'Unknown'):P.fig(P.eur(g.total)));
  })):null;
  return{title:'Receipts',head:[h('a',{class:'ib',href:'#receipt','aria-label':'Add a receipt'},icon('plus')),h('h1',null,'Receipts')],
    body:h('div',{class:'stack'},q,found.length?list:h('p',{class:'soft'},groups.length?'No receipt matches that search.':'No receipts saved yet.'))};
}

const over=e=>{if([...e.dataTransfer?.types||[]].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
const drop=e=>{if(!e.dataTransfer?.files.length)return;e.preventDefault();if(cur||App.sheets)toast('Finish this receipt first');else files(e.dataTransfer.files)};
Views.receipt={
  render(section,id){
    if(section==='history')return historyPage(id);
    if(!App.wide())return phonePage();
    const back=h('a',{class:'ib',href:'#pantry','aria-label':'Back to the pantry'},icon('left')),t=cur?(isBuy()?'Check the receipt':'Check the list'):'Add a receipt';
    return{title:t,plain:true,head:[back,h('h1',null,t,cur&&total>1&&h('small',{class:'soft'},` ${done} of ${total}`))],
      actions:cur?[txt(queue.length?'Skip receipt':'Discard',discard,{key:'discard'})]:[],body:cur?review():ways()};
  },
  enter(handed){
    // the photo reader can hand its list over in the address; it is taken out of there at once, and nothing is saved before the check
    if(handed?.startsWith('KN1 ')){
      App.swap('#receipt');
      if(cur||busy)toast('Finish this receipt first, then read the photo list again');else read([{text:handed}]);
    }
    document.addEventListener('dragover',over);document.addEventListener('drop',drop);
  },
  update(){if(cur&&cur.rid&&!cur.again)cur.again=KN.hasReceipt(P.st(),cur.rid);App.redraw()},
  // reading goes on when the page is left; a receipt that was not saved yet waits here (until the app is closed)
    leave(){document.removeEventListener('dragover',over);document.removeEventListener('drop',drop);said=[]}
};
// take: the Scan page of the phone hands over what was photographed or chosen; this page does the rest
window.ReceiptUI={readerLink,setReaderLink,cleanLink,waiting:()=>!!cur,listBtn,take:l=>{quick=false;files(l);go('#receipt')}};
})();

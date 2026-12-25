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
  const rows=Receipt.propose(P.st(),p).map((r,i)=>mk({...r,n:i,std:known.some(s=>r.foodId&&s.foodId===r.foodId||KN.normName(s.name)===KN.normName(r.name))}));
  cur={p,rid,rows,store:p.store||'',d:p.d||App.today(),noDate:!p.d,lines:[...p.warnings],again:!!rid&&KN.hasReceipt(P.st(),rid)};
}
// "group" is where a row stood when the list was built, so ticking never moves it
const mk=r=>({...r,q:r.amount?.q??r.count??1,u:r.amount?.u||'pc',date:{kind:'unknown',d:null},group:r.stock?r.loc:'no'});
async function next(){
  if(busy)return;busy=true;cur=null;show();
  while(queue.length&&!cur){
    const x=queue.shift();done++;
    try{take(x.file?await pdfText(x.file):x.text)}
    catch(e){if(!e.say)console.error(e);said.push((x.file&&total>1?x.file.name+': ':'')+(e.say||'This could not be read.'))}
  }
  busy=false;if(!cur)total=done=0;
  if(App.loc.hash.startsWith('#receipt')){show();scrollTo(0,0)}
  // read while another page was open: it waits, and says so
  else{App.refresh(null,true);if(cur)toast('The receipt is read and waits for your check.',{open:['Check it','#receipt']});else if(said.length)toast(said[0])}
}
const show=()=>{if(App.loc.hash.startsWith('#receipt')){App.redraw();document.querySelector(cur?'.review':'.ways')?.focus?.({preventScroll:true})}};
function read(list){if(busy||!list.length)return;said=[];queue=list;total=list.length;done=0;next()}
const files=l=>{
  l=[...l];const pdf=l.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  const img=l.filter(f=>f.type.startsWith('image/'));
  if(!pdf.length&&img.length&&window.HOST?.photos)return addShots(img);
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
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));if(!blob)throw 0;return{blob,url:c.toDataURL('image/jpeg',.6)};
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
  let text='';
  try{text=await HOST.ask('photos',shots.map(s=>s.blob));shots=[]}
  catch(e){said=[e.message&&e.message!==e.code?e.message:'The photo could not be read. It stays here, so try again.']}
  asking=false;if(text)read([{text}]);else show();
}
function photoPanel(){
  const file=h('input',{type:'file',accept:'image/*',multiple:true,disabled:asking,'aria-label':'Choose photos',onchange:()=>{const l=[...file.files];file.value='';if(l.length)addShots(l)}}),n=shots.length;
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
  const diff=p.total==null?null:p.total-sumOf();
  const check=diff===null?'No total on it, so please check the prices':diff?`${P.eur(Math.abs(diff))} ${diff>0?'not explained':'too much'}, please check`:'Adds up to the total';
  return{title:cur.store||'Shop not given',ok:diff===0,sub:h('span',null,P.dweek(cur.d)+(p.time?`, ${p.time}`:'')+(cur.noDate?' (no date on it)':''),h('br'),
    h('span',{class:'st'+(diff===0?'':' check')},icon(diff===0?'check':'alert'),check+(n&&diff?`. ${n} ${P.plural(n,'item')} without a price`:''))),fig:P.fig(P.eur(p.total??sumOf()))};
}
const euro=c=>c==null?'':c<0?'−'+P.eur(-c):P.eur(c);
function itemRow(r){
  const t=h('input',{type:'checkbox',checked:r.stock,'aria-label':`${r.name} into the pantry`,key:'rt-'+r.n,onchange:()=>{r.stock=t.checked;say();count()}});
  const vals=r.food?[r.food.name!==r.name&&r.food.name,P.track()!=='none'&&r.food.n.kcal!=null&&`${P.nval('kcal',r.food.n.kcal)} kcal/100 ${r.food.per}`].filter(Boolean).join(', '):'';
  // what will happen to a row that was ticked or unticked by hand; same line, so nothing moves
  const why=r.group!=='no'?'':Receipt.isDeposit(r.printed||r.name)?'deposit':Receipt.isFood(r.printed||r.name)?'':'not food',info=h('small');
  const say=()=>{info.textContent=[P.qty(r.q,r.u)+(r.unitFrom==='guess'&&r.stock&&['pc','pack'].includes(r.u)?' (guess)':''),r.group==='no'?r.stock?'into the '+P.LOC[r.loc].toLowerCase():why:!r.stock&&'not added',
    r.date.d&&(r.date.kind==='use_by'?'use by ':'best before ')+P.dshort(r.date.d),r.std&&'standard item'].filter(Boolean).join(', ')};say();
  return h('div',{class:'row'},h('label',{class:'tick'},t),h('button',{type:'button',class:'tap flush',key:'rr-'+r.n,'aria-label':'Change '+r.name,onclick:()=>itemSheet(r)},
    h('span',{class:'rt'},h('b',null,r.name),info,vals&&h('small',null,vals)),
    r.cents!=null&&P.fig(euro(r.cents))));
}
let count=()=>{};
function review(){
  const f=facts(),buy=isBuy();
  const main=btn('',save,'main',{key:'save'}),groups=[['fridge','Goes into the fridge'],['freezer','Goes into the freezer'],['pantry','Goes into the cupboard'],['no','Not added to the pantry']];
  count=()=>{const n=cur.rows.filter(r=>r.stock).length;
    main.textContent=cur.again?'Add it a second time':n?`Add ${n} ${P.plural(n,'item')} to the pantry`:buy?'Save only what I spent':'Nothing is ticked';main.disabled=!n&&!buy||!cur.rows.length};count();
  const cards=groups.map(([k,t])=>[t,cur.rows.filter(r=>r.group===k)]).filter(x=>x[1].length).map(([t,l])=>panel({title:t},l[0].group==='no'&&h('p',{class:'pbody note'},(buy?'Counted in what you spent, nothing else. ':'')+'Tick an item if it should go into the pantry after all.'),l.map(itemRow)));
  return h('div',{class:'stack review',tabindex:'-1'},said.map(t=>warn(t)),
    h('div',{class:'cols c12'},
      h('div',{class:'stack'},
        cur.again&&warn('This receipt is already in the app. Adding it again counts everything twice.'),
        panel(null,row({title:f.title,sub:f.sub,fig:f.fig,...(buy&&{onclick:headSheet,key:'rhead',label:'Change shop and day'})})),
        cur.lines.length>0&&panel({title:'Lines that could not be read'},cur.lines.map((l,i)=>h('div',{class:'row'},h('div',{class:'still'},h('span',{class:'raw'},lineText(l))),
          h('button',{type:'button',class:'txt',key:'ln-'+i,'aria-label':'Add as an item: '+lineText(l),onclick:()=>byHand(l)},'Add as an item')))),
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
  const guess=r.unitFrom==='guess'&&['pc','pack'].includes(r.u)&&h('p',{class:'note'},`Guessed “${r.u==='pack'?'pack':'piece'}” from the name. Change it here and it is remembered for the next receipt.`);
  const buy=isBuy();
  s.body(h('div',{class:'stack'},field('Name',name),abox,guess,buy&&field('Price',price,'for all of it'),loc.el,fbox,date.el,
    !fresh&&h('div',{class:'btns'},btn('Remove from this receipt',()=>{cur.rows=cur.rows.filter(x=>x!==r);s.close();App.redraw()},'red'))));
  s.foot(btn(fresh?'Add item':'Save changes',()=>{
    const g=a.get(),nm=name.value.trim(),t=price.input.value.trim(),neg=/^[-−–]/.test(t),v=t?KN.parseNum(t.replace(/^[-−–]\s*/,'')):null;
    if(!nm){name.focus();return s.error('Enter a name.')}
    if(!g){a.input.focus();return s.error('Enter an amount above 0.')}
    if(t&&v===null){price.input.focus();return s.error('Enter the price like 2,49, or leave it empty.')}
    if(!date.ok())return s.error('Choose the date, or “No date”.');
    const moved=loc.value!==r.loc;
    if(g.u!==r.u||fresh)r.unitFrom='me';
    if(!['pc','pack'].includes(g.u)&&(g.u!==r.u||g.q!==r.q))r.sizeFrom=f&&f!==r.food?'scan':'me';
    Object.assign(r,{name:nm,q:g.q,u:g.u,cents:v===null?null:Math.round(v*100)*(neg?-1:1),loc:loc.value,date:date.get(),food:f,foodId:f?.id||null});
    if(moved&&r.group!=='no'||fresh)r.group=r.loc;
    if(fresh){cur.rows.push(r);cur.lines=cur.lines.filter(l=>l!==fresh)}
    s.close();App.redraw();
  },'main'));
}
function save(){
  const {rows,p,rid}=cur,buy=isBuy(),n=rows.filter(r=>r.stock).length;
  const op={t:'receipt.add',rid,kind:p.kind,store:cur.store||null,d:cur.d,...(cur.again&&{again:true}),
    rows:rows.map(r=>({name:r.name,...(r.printed&&{printed:r.printed}),cents:r.cents,count:r.count||1,unitFrom:r.unitFrom||'me',sizeFrom:r.sizeFrom||null,q:r.q,u:r.u,stock:r.stock,foodId:r.foodId||null,loc:r.loc,...(r.stock&&{date:r.date}),itemId:r.itemId||null}))};
  const more=queue.length;
  if(!run(op,{say:[n&&`${n} ${P.plural(n,'item')} in the pantry`,buy&&P.eur(Math.abs(sumOf()))+' spent'].filter(Boolean).join(', ')})){
    if(!cur.again&&rid&&KN.hasReceipt(P.st(),rid)){cur.again=true;App.redraw()}
    return;
  }
  cur=null;said=[];
  if(more)next();else{total=done=0;go(n?'#pantry':'#week')}
}
function discard(){if(queue.length)next();else{cur=null;said=[];total=done=0;App.redraw();scrollTo(0,0)}}

const over=e=>{if([...e.dataTransfer?.types||[]].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
const drop=e=>{if(!e.dataTransfer?.files.length)return;e.preventDefault();if(cur||App.sheets)toast('Finish this receipt first');else files(e.dataTransfer.files)};
Views.receipt={
  render(){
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
window.ReceiptUI={readerLink,setReaderLink,cleanLink,waiting:()=>!!cur};
})();

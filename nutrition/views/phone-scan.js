// Scan on a phone: one screen. The camera has one size and place; what is scanned, typed or read lives in the dock under it or in a sheet.
// Another page opens it for a purpose with App.scanFor = {mode:'barcode'|'receipt'|'food', goal:'pantry'|'tick', d, meal, label, back, recipe, pick, tab}.
(function(){'use strict';
const {h,icon,sheet,run,toast,go}=App;
const {btn,txt,ib,row,field,choice,warn}=P;
const MODES=[['barcode','Barcode'],['receipt','Receipt'],['food','Food']];
let el=null,cam=null,ctx={},mode='barcode',single=false,shot=null,looking=new Set();

// ---- the collection: products scanned one after another. It survives a reload. ----
// {code, n, foodId, food (read from Open Food Facts, not saved yet), state: 'ok'|'look'|'unknown'|'offline', loc, date, itemId (line of the list, '' for none)}
let kept=null;
const items=()=>kept||=(App.saved('scan-items')||[]);
const keep=()=>App.save('scan-items',items().length?items():null);
const foodOf=x=>P.food(x.foodId)||P.foodByCode(x.code)||x.food||null;
const nameOf=x=>foodOf(x)?.name||(x.state==='look'?'Looking up '+x.code:'Unknown product '+x.code);
const known=()=>items().filter(foodOf);
const drop=list=>{kept=items().filter(x=>!list.includes(x));keep();draw()};
// takes these out, and Undo (of the stored change, if there was one) puts them back where they were
function take(list,text,stored){
  const before=items().slice();drop(list);
  toast(text,{undo:()=>{if(stored&&!Store.undo())return toast('Something changed since, so this can no longer be undone');
    const have=new Set(items().map(x=>x.code));kept=[...before.filter(x=>list.includes(x)&&!have.has(x.code)),...items()];keep();draw();toast('Undone')}});
}
async function lookup(x){
  if(looking.has(x.code))return;looking.add(x.code);
  const r=await App.off.lookup(x.code).catch(()=>({kind:'offline'}));looking.delete(x.code);
  const now=items().find(y=>y.code===x.code);if(!now)return;
  now.state=r.kind==='found'?'ok':['not_found','invalid'].includes(r.kind)?'unknown':'offline';
  if(r.kind==='found'){now.food=r.food;now.warn=r.warnings?.length?r.warnings:undefined}
  keep();draw();reviewDraw?.();
}
function onCode(raw){
  if(single)return void Food.openCode(raw,ctx);
  const c=KN.checkCode(raw);if(!c.ok)return toast(c.reason);
  const have=items().find(x=>KN.sameCode(x.code,c.code));
  if(have){ // only the plus button adds another of the same
    kept=[...items().filter(x=>x!==have),have];keep();draw();flash();return toast('Already scanned. Use + to add one more.');
  }
  const food=P.foodByCode(c.code),x={code:c.code,n:1,foodId:food?.id||null,state:food?'ok':c.internal?'unknown':'look'};
  items().push(x);keep();draw();flash();
  if(x.state==='look')lookup(x);
}
const flash=()=>{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;el?.card.firstElementChild?.animate?.([{background:'var(--green-wash)'},{}],{duration:180})};

// ---- the last product: the quick ways without any sheet ----
// the amount that was logged last, as often as was scanned; from the pantry when enough of it is there
function portion(f,n){
  const u=Food.lastUsed(f),q=+(u.q*n).toFixed(3);
  const lot=KN.available(P.st(),{foodId:f.id,name:f.name},App.today()).lots.find(x=>{if(x.lot.kind!=='food')return false;const v=Food.conv(f,q,u.u,x.lot.unit);return v!==null&&v<=x.q+.001});
  return{q,u:u.u,lot};
}
function logIt(x){
  const f=P.food(foodOf(x).id),p=portion(f,x.n),m=P.mealNow();
  if(run({t:'diary.add',d:App.today(),meal:m,foodId:f.id,q:p.q,u:p.u,...(p.lot&&{lotId:p.lot.lot.id})}))take([x],`${P.qty(p.q,p.u,true)} added to ${P.MEAL[m].toLowerCase()}`,true);
}
function listIt(x){
  const f=P.food(foodOf(x).id);
  if(run({t:'shop.add',items:[{name:f.name,foodId:f.id,q:x.n,u:'pack',aisle:Depts.of(f.aisle,f.name,f.de),need:[],src:'me'}]}))take([x],'Added to the shopping list',true);
}
function openItem(x){
  const f=foodOf(x);
  // a product seen for the first time is compared with the pack once, as always
  if(!f||!P.food(f.id))return void Food.openCode(x.code,{...ctx,after:()=>drop([x])});
  Food.openFood(P.food(f.id),{...ctx,after:()=>drop([x])});
}
const count=(x,after)=>h('div',{class:'scn-count',role:'group','aria-label':'Packs'},ib('minus','One less',()=>{x.n=Math.max(1,x.n-1);keep();after()},{disabled:x.n<=1,key:'less-'+x.code}),
  h('output',{'aria-live':'polite'},String(x.n)),ib('plus','One more',()=>{x.n=Math.min(99,x.n+1);keep();after()},{key:'more-'+x.code}));
function card(){
  const x=items().at(-1);
  if(!x)return h('div',{class:'scn-card scn-hint'},h('p',null,ctx.goal==='tick'?'Scan what you put in the basket, one after another.':'Scan one product after another. They collect here.'));
  const f=foodOf(x),saved=f&&P.food(f.id),p=saved&&portion(saved,x.n);
  const sub=f?[P.foodSub(f),!saved&&'new, not compared yet'].filter(Boolean).join(', '):x.state==='look'?'One moment':x.state==='offline'?'No connection, it is looked up later':'Not in Open Food Facts';
  return h('div',{class:'scn-card'},
    h('div',{class:'scn-line'},h('button',{type:'button',class:'scn-name',key:'last',onclick:()=>openItem(x)},h('b',null,nameOf(x)),h('small',null,sub)),count(x,draw)),
    h('div',{class:'scn-two'},saved?[btn('Log '+P.qty(p.q,p.u,true),()=>logIt(x),'',{key:'log','data-once':true}),btn('Add to list',()=>listIt(x),'',{key:'list','data-once':true})]
      :f?btn('Compare with the pack',()=>openItem(x),'',{key:'compare'}):x.state==='look'?h('p',{class:'soft',role:'status'},'Looking it up…')
      :[btn('Name it',()=>nameIt(x),'',{key:'name'}),btn('Remove',()=>take([x],'Removed'),'',{key:'remove'})]));
}
function nameIt(x){
  if(x.state==='offline')lookup(x);
  Food.openForm({code:x.code,ctx:{pick:f=>{x.foodId=f.id;x.state='ok';keep();draw();reviewDraw?.()}}});
}

// ---- review: amounts, place and date, then one step ----
let reviewDraw=null;
// the line of the shopping list this product answers, unless it was chosen by hand
function lineFor(x,used){
  const open=Object.values(P.st().shop).filter(i=>!i.bought&&!used.has(i.id)),f=foodOf(x);
  if(!f)return null;
  if(x.itemId!==undefined)return open.find(i=>i.id===x.itemId)||null;
  const marks=Object.values(P.st().marks||{}).filter(m=>m.foodId===f.id).map(m=>KN.normName(m.as||m.name)),name=KN.normName(f.name);
  return open.find(i=>i.foodId===f.id)||open.find(i=>KN.normName(i.name)===name||marks.includes(KN.normName(i.name)))||open.find(i=>Receipt.like(f.name,i.name))||null;
}
const lines=list=>{const used=new Set();return new Map(list.map(x=>{const i=lineFor(x,used);if(i)used.add(i.id);return[x,i]}))};
const placeOf=x=>{const f=foodOf(x),last=f&&Object.values(P.st().lots).filter(l=>l.foodId===f.id).sort((a,b)=>b.at-a.at)[0];return x.loc||last?.loc||Depts.place(Depts.of(f?.aisle||'',f?.name||'',f?.de))};
function move(list){
  const on=lines(list),ops=[],today=App.today();
  for(const x of list){
    let f=foodOf(x),id=P.food(f.id)?f.id:null;
    if(!id){id=f.id||App.uid();ops.push({t:'food.save',food:{...f,id}})}
    const stock={loc:placeOf(x),date:x.date||{kind:'unknown',d:null}},line=on.get(x);
    // bought for the list, or at the shelf right now: a purchase, so that the receipt later only adds its price
    ops.push(line||ctx.goal==='tick'?{t:'shop.buy',itemId:line?.id||null,name:f.name,foodId:id,q:x.n,u:'pack',cents:null,store:null,d:today,stock}
      :{t:'lot.add',foodId:id,q:x.n,u:'pack',...stock,bought:today});
  }
  if(!run(ops))return false;
  const off=[...on.values()].filter(Boolean).length,left=items().length-list.length;
  take(list,[`${list.length} moved to Pantry`,off&&`${off} off your list`,left&&`${left} still unknown`].filter(Boolean).join(', '),true);return true;
}
function tick(list){
  const on=lines(list),done=list.filter(x=>on.get(x));
  if(!done.length)return toast('None of these is on your shopping list.'),false;
  if(!run(done.map(x=>({t:'shop.check',itemId:on.get(x).id,checked:true}))))return false;
  const left=list.length-done.length;
  take(done,[`${done.length} ticked on the list`,left&&`${left} not on it, still here`].filter(Boolean).join(', '),true);return true;
}
function review(){
  const s=sheet({title:'Scanned',tall:true,onclose:()=>{reviewDraw=null}});
  for(const x of items())if(['look','offline'].includes(x.state)&&!foodOf(x))lookup(x);
  reviewDraw=()=>{
    const list=items(),ok=known(),unknown=list.filter(x=>!foodOf(x)),on=lines(ok);
    if(!list.length)return s.close();
    s.title(`${list.length} scanned`);
    const main=ctx.goal==='tick'?'tick':'move',at=s.box.querySelector('.sbody').scrollTop;
    s.body(h('div',{class:'stack scn-review'},
      unknown.length>0&&warn(`${unknown.length} unknown ${P.plural(unknown.length,'product')} (${P.list(unknown.map(x=>x.code))}) ${unknown.length>1?'stay':'stays'} here until you name ${unknown.length>1?'them':'it'}.`),
      h('div',{class:'rows'},[...list].reverse().map(x=>{const f=foodOf(x),line=on.get(x),date=x.date?.d&&(x.date.kind==='use_by'?'use by ':'best before ')+P.dshort(x.date.d);
        return h('div',{class:'scn-item'},h('button',{type:'button',class:'scn-name',key:'it-'+x.code,onclick:()=>f?edit(x):nameIt(x)},h('b',null,nameOf(x)),
            h('small',null,f?[P.LOC[placeOf(x)],date||'no date',line&&'on your list: '+line.name,!P.food(f.id)&&'new, check the values'].filter(Boolean).join(', '):'Tap to name it')),
          count(x,reviewDraw),ib('close','Remove '+nameOf(x),()=>{take([x],'Removed');reviewDraw?.()},{key:'rm-'+x.code}))}))));
    s.box.querySelector('.sbody').scrollTop=at;
    const b={move:p=>btn(`Move ${ok.length} to Pantry`,()=>{if(move(ok))s.close()},p,{disabled:!ok.length,key:'move','data-once':true}),
      tick:p=>btn('Tick on the list',()=>{if(tick(ok))s.close()},p,{disabled:![...on.values()].some(Boolean),key:'tick','data-once':true})};
    s.foot(h('div',{class:'scn-foot'},b[main]('main'),b[main==='move'?'tick':'move']('')));
  };
  reviewDraw();
}
function edit(x){
  const f=foodOf(x),s=sheet({title:f.name,sub:P.foodSub(f),tall:true});
  const where=P.place(placeOf(x)),date=P.dateForm(x.date||null);
  const open=Object.values(P.st().shop).filter(i=>!i.bought),want=h('select',{class:'in'},[['','Not on the list'],...open.map(i=>[i.id,i.name])].map(([v,l])=>h('option',{value:v},l)));
  want.value=lines(known()).get(x)?.id||'';const was=want.value;
  s.body(h('div',{class:'stack'},where.el,date.el,open.length>0&&field('On your shopping list',want),
    h('div',{class:'btns'},btn('Values and other actions',()=>{s.close();openItem(x)}))));
  s.foot(btn('Save',()=>{if(!date.ok())return s.error('Choose the date, or “No date”.');
    x.loc=where.value;x.date=date.get();if(want.value!==was)x.itemId=want.value;keep();s.close();draw();reviewDraw?.()},'main'));
}

// ---- enter a number or a name ----
function type(){
  const s=sheet({title:'Type number or name',tall:true});
  const c={...ctx,after:()=>{ctx.after?.()}};
  const find=Food.finder({ctx:c,placeholder:'Barcode number or name',pick:f=>Food.openFood(f,c),start:()=>{
    const l=Food.recent(8);
    return l.length?h('div',{class:'rows'},l.map(f=>row({title:f.name,sub:P.foodSub(f),onclick:()=>Food.openFood(f,c),key:'f-'+f.id})))
      :h('p',{class:'soft'},'Scanned products are listed here, so the next time takes one tap.')}});
  // a number typed while collecting is collected like a scanned one
  if(!single)find.form.addEventListener('submit',e=>{const t=find.input.value.trim();if(/^[\d\s-]{8,}$/.test(t)){e.stopImmediatePropagation();e.preventDefault();s.close();onCode(t.replace(/\D/g,''))}},true);
  s.body(h('div',{class:'stack finder'},find.form,find.out));
}

// ---- a meal in a photo: only looked at when the button that says so is pressed ----
let reading=false;
const clearShot=()=>{if(shot){URL.revokeObjectURL(shot.url);shot=null}};
async function smaller(file){
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('photo')),'image/jpeg',.85));
  }finally{URL.revokeObjectURL(url)}
}
async function choose(file){
  try{const blob=await smaller(file);clearShot();shot={blob,url:URL.createObjectURL(blob)}}catch{toast('That file could not be opened as a photo.')}
  draw();
}
async function recognise(){
  if(reading||!shot)return;reading=true;draw();
  let found=null,why='';
  try{
    const p=Receipt.parse(await HOST.ask('photos',{blobs:[shot.blob],list:[]}),{today:App.today()});
    if(p.kind==='receipt')why='That looks like a receipt. Use “Receipt” for it.';
    else if(!p.items.length)why='No food was found in the photo.';
    else found=p.items;
  }catch(e){why=e.message&&e.message!==e.code&&e.code!=='bad_input'?e.message:'The photo could not be read. It stays here, so try again.'}
  reading=false;draw();
  if(why)toast(why);else if(el)estimate(found);
}
// what was seen, as a proposal: amounts to correct, nothing counted before the button
function estimate(found){
  const s=sheet({title:'Check the estimate',sub:'From the photo. Names and amounts may be wrong.',tall:true});
  const d=ctx.d||App.today();
  let rows=found.filter(i=>i.food!==false).map((i,n)=>{const name=i.plain||i.name,f=KN.searchLocal(P.st(),name,1)[0]||null,count=i.count||1;
    // pieces stay pieces when the food knows what one weighs; else the weight is left open rather than made up
    const size=i.u==='g'||i.u==='ml',u=size?i.u:f?.piece?'pc':f?f.per:'g',q=size&&i.q?i.q*count:u==='pc'?count*(i.q||1):null;return{n,name,f,q,u,seen:count>1?count:0}});
  const meal=choice({label:'Meal'+(d===App.today()?'':', '+P.dweek(d)),options:Object.entries(P.MEAL),value:ctx.meal||P.mealNow()});
  const list=h('div',{class:'rows'});
  const paint=()=>{list.replaceChildren(...rows.map(r=>{
    const note=h('small'),say=()=>{const k=r.f&&r.q>0?KN.nutrients(r.f,r.q,r.u).kcal:null;note.textContent=['Estimate',r.seen&&r.u!=='pc'&&r.seen+' seen',k!==null?'about '+P.nval('kcal',k)+' kcal':'energy not known',r.f&&KN.normName(r.f.name)!==KN.normName(r.name)&&'values of '+r.f.name].filter(Boolean).join(', ')};say();
    const input=h('input',{class:'in',inputmode:'decimal',value:r.q==null?'':KN.fmt(r.q,0),placeholder:'?','aria-label':`Amount of ${r.name} in ${r.u}`,oninput:()=>{const v=KN.parseNum(input.value);r.q=v>0?v:null;say()}});
    return h('div',{class:'scn-item'},h('button',{type:'button',class:'scn-name','aria-label':'Change food for '+r.name,key:'es-'+r.n,onclick:()=>Food.pickFood(`Which food is “${r.name}”?`,f=>{r.f=f;r.name=f.name;r.u=f.per;paint()})},h('b',null,r.name),note),
      h('label',{class:'scn-amount'},input,h('span',null,r.u)),ib('close','Remove '+r.name,()=>{rows=rows.filter(x=>x!==r);if(rows.length)paint();else s.close()}))}));
    main.textContent=`Log ${rows.length} as eaten`};
  const main=btn('',()=>{
    const ops=rows.map(r=>r.f&&r.q?{t:'diary.add',d,meal:meal.value,foodId:r.f.id,q:r.q,u:r.u,note:'Estimate from a photo'}:{t:'diary.add',d,meal:meal.value,name:r.name,n:{},note:'Estimate from a photo'});
    if(run(ops,{say:`Added to ${P.MEAL[meal.value].toLowerCase()} as an estimate`,sheet:s})){s.close();clearShot();draw();if(ctx.back)go(ctx.back)}},'main',{'data-once':true});
  paint();
  s.body(h('div',{class:'stack scn-review'},list,h('p',{class:'note'},'Without an amount or values, a food is logged with unknown energy, not with 0.'),meal.el));
  s.foot(main);
}

// ---- the page ----
const file=(text,cls,accept,on,p={})=>{const i=h('input',{class:'vh',type:'file',accept,...p,onchange:()=>{const l=[...i.files];i.value='';if(l.length)on(l)}});
  return h('label',{class:'btn '+cls,key:'f-'+text},text,i)};
const manual=()=>Diary.addSheet(ctx.d||App.today(),ctx.meal||P.mealNow());
function dock(){
  if(mode==='receipt'){
    const waiting=window.ReceiptUI.waiting(),hand=l=>ReceiptUI.take(l);
    return[waiting?h('a',{class:'btn main',href:'#receipt',key:'waiting'},'Check the waiting receipt'):file('Take photo of receipt','main','image/*',hand,{capture:'environment'}),
      h('div',{class:'scn-two'},file('Choose photo','','image/*',hand,{multiple:true}),file('PDF','','application/pdf,.pdf',hand,{multiple:true,'aria-label':'Choose PDF receipts'})),
      h('a',{class:'txt',href:'#receipt',key:'text'},'Paste text instead')];
  }
  if(mode==='food'){
    const can=!!window.HOST?.photos,pickOne=l=>choose(l[0]);
    if(!can)return[h('p',{class:'soft scn-say'},'This copy of the app cannot recognise food in a photo. Find it by name or type the values.'),btn('Log food by name',manual,'main',{key:'manual'})];
    return shot?[btn(reading?'Claude is looking…':'Let Claude look at this photo',recognise,'main',{disabled:reading,key:'claude'}),
        h('div',{class:'scn-two'},btn('Remove photo',()=>{clearShot();draw()},'',{disabled:reading,key:'unshot'}),btn('Log by name',manual,'',{key:'manual'}))]
      :[file('Take photo of the meal','main','image/*',pickOne,{capture:'environment'}),h('div',{class:'scn-two'},file('Choose photo','','image/*',pickOne),btn('Log by name',manual,'',{key:'manual'}))];
  }
  const n=items().length;
  return[el.card,h('div',{class:'scn-two'},btn('Type number or name',type,n?'':'scn-wide',{key:'type'}),!single&&n>0&&btn(`${n} scanned, review`,review,'main',{key:'review'}))];
}
function guide(){
  if(mode==='food'&&shot)return[h('img',{src:shot.url,alt:'Your photo of the meal'})];
  const t=mode==='receipt'?['receipt','The whole receipt, flat and sharp.',window.HOST?.photos?'A long one can be several photos.':'A PDF from the shop’s app is read right here.']
    :['pot','A meal or a single food.',window.HOST?.photos?'Claude only looks when you ask. The result is an estimate that you check.':'Logging works by name.'];
  return[h('div',{class:'scn-guide'},icon(t[0]),h('p',null,t[1]),h('p',{class:'scn-small'},t[2]))];
}
function draw(){
  if(!el)return;
  const f=el.root.contains(document.activeElement)&&document.activeElement.closest('[data-k]')?.dataset.k;
  if(mode==='barcode'){const c=single?h('div',{class:'scn-card scn-hint'},h('p',null,'Hold the barcode inside the frame.')):card();el.card.replaceChildren(c)}
  el.dock.replaceChildren(...dock().filter(Boolean));
  el.guide.hidden=mode==='barcode';el.stage.hidden=mode!=='barcode';
  if(mode!=='barcode')el.guide.replaceChildren(...guide());
  if(f)el.root.querySelector(`[data-k="${CSS.escape(f)}"]`)?.focus({preventScroll:true});
}
function setMode(m,byHand){
  mode=m;if(byHand)App.save('scan',m);
  el.msg.hidden=true;
  if(m==='barcode')cam.start(true);else cam.stop();
  draw();
}
function build(){
  ctx=App.scanFor?{...App.scanFor}:{};App.scanFor=null;
  const back=ctx.back;
  ctx.after=()=>{if(back)go(back)};
  if(ctx.recipe){const add=ctx.recipe;ctx.recipe=(...a)=>{go(back);add(...a)}}
  single=!!(ctx.recipe||ctx.meal||ctx.d||ctx.pick||ctx.tab)&&!ctx.goal;
  if(single&&!ctx.tab&&!ctx.recipe)ctx.tab='eat';
  const stored=App.saved('scan');
  mode=ctx.mode||(back||ctx.goal||single?'barcode':MODES.some(m=>m[0]===stored)?stored:'barcode');
  const stage=h('section',{class:'stage','aria-label':'Camera'}),guideBox=h('div',{class:'scn-guidebox',hidden:true}),msg=h('button',{type:'button',class:'scn-msg',role:'alert',hidden:true,onclick:()=>{msg.hidden=true}});
  const modes=choice({label:'What to scan',hide:true,cls:'scn-modes',options:MODES,value:mode,onchange:v=>setMode(v,true)});
  const label=ctx.label&&h('div',{class:'scn-for'},h('span',null,ctx.label),txt('Cancel',()=>go(back||'#today'),{key:'cancel'}));
  const dockBox=h('div',{class:'scn-dock'}),cardBox=h('div',{class:'scn-slot','aria-live':'polite'});
  el={stage,guide:guideBox,msg,dock:dockBox,card:cardBox,root:h('div',{class:'scn'},label,h('div',{class:'scn-cam'},stage,guideBox,msg,modes.el),dockBox)};
  cam=Scanner.mount(stage,{busy:()=>App.sheets>0||mode!=='barcode',onCode,
    onMessage:t=>{msg.hidden=!t;msg.textContent=t}});
}
window.PhoneScan={
  render(){if(!el)build();draw();return{title:'Scan',head:Phone.head('Scan'),body:el.root,fit:true}},
  enter(){if(mode==='barcode')cam.start(true);for(const x of items())if(['look','offline'].includes(x.state)&&!foodOf(x))lookup(x)},
  update(){draw();reviewDraw?.()},
  leave(){if(!el)return;cam.destroy();cam=null;el=null;reviewDraw=null;clearShot()}
};
})();

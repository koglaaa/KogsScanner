// Pantry: what is there, where, and until when.
(function(){'use strict';
const {h,icon,sheet,run,closeAll,Views,go}=App;
const {btn,txt,ib,row,panel,field,input,choice,amount}=P;
let filter='all',query='',dept='',list=null;
// another choice begins at the top of the list; the bar above it never moves
const show=()=>{list.replaceChildren(groups());App.paneTop('pantry')};

const row1=(s,find)=>row({title:P.mark(s.lot.name,find),lead:s.lot.kind==='batch'?P.disc('lunch','m'):P.deptDisc(P.deptOf(s.lot)),sub:h('span',null,find&&!find.test(s.lot.name)?[s.food?.brand,s.food?.de].filter(Boolean).map(t=>[P.mark(t,find),', ']):'',filter==='dates'?P.LOC[s.lot.loc]+(P.eaten(s.lot)?', ':''):'',(P.eaten(s.lot)||s.lot.date.d)&&P.status(s)),fig:P.qfig(s.q,P.lotUnit(s.lot)),onclick:()=>lotSheet(s.lot.id),key:'l-'+s.lot.id});
function groups(){
  const all=KN.stock(P.st(),App.today()),find=query?KN.matcher(query):null,line=s=>row1(s,find);
  const found=find?all.filter(s=>find.test(s.lot.name,s.food?.brand,s.food?.de)):all,hit=found.filter(s=>!dept||s.lot.kind!=='batch'&&(P.deptOf(s.lot)||'Other')===dept);
  if(!all.length)return h('div',{class:'cols c2'},panel(null,P.empty('Nothing in the pantry yet. One receipt fills it: the PDF from the shop’s app, or a photo of the receipt or of your groceries.',h('a',{class:'btn main wide',href:'#receipt'},icon('receipt'),'Add a receipt'),h('a',{class:'btn',href:'#scan'},icon('scan'),'Scan a barcode'),btn('Search by name',add))));
  // a search that finds nothing always says where else it is, or how to go on
  const none=()=>find?panel(null,found.length?P.empty(`Nothing in this part of the pantry matches “${query}”.`,btn(`Show ${found.length} in the whole pantry`,()=>{filter='all';dept='';App.redraw()},'main'))
    :P.empty(`Nothing in the pantry matches “${query}”.`,btn(`Put “${query}” in the pantry`,()=>add(query),'main'),btn(`Put “${query}” on the shopping list`,()=>run({t:'shop.add',items:[{name:query,foodId:null,q:null,u:null,aisle:'',need:[],src:'me'}]},{say:query+' is on the shopping list'})))):null;
  if(!hit.length)return none()||h('p',{class:'soft'},'Nothing here.');
  if(filter==='dates'){
    const d=hit.filter(s=>['blocked','check','soon'].includes(s.state)),rest=hit.filter(s=>s.state==='nodate'&&P.eaten(s.lot));
    if(find&&!d.length&&!rest.length)return none();
    return h('div',{class:'cols '+(rest.length?'c2':'whole')},d.length?panel({title:'Expired or expiring soon'},d.map(line)):panel(null,h('div',{class:'pbody'},h('p',{class:'soft'},'No date is close or has passed.'))),rest.length>0&&panel({title:'No date entered'},rest.map(line)));
  }
  const batch=hit.filter(s=>s.lot.kind==='batch'&&(filter==='all'||s.lot.loc===filter)),food=l=>hit.filter(s=>s.lot.kind!=='batch'&&s.lot.loc===l);
  const cooked=batch.length&&panel({title:'Cooked portions'},batch.map(line));
  const locs=(filter==='all'?['fridge','freezer','pantry']:[filter]).map(l=>[l,food(l)]).filter(x=>x[1].length).map(([l,x])=>panel({title:P.LOC[l]},x.map(line)));
  if(!cooked&&!locs.length)return none()||h('p',{class:'soft'},`Nothing in the ${P.LOC[filter].toLowerCase()}.`);
  const col=[cooked,...locs].filter(Boolean);
  return h('div',{class:'cols '+(col.length>2?'c3':col.length>1?'c2':'whole')},col.length>3?[h('div',{class:'stack'},col[0],col[1]),...col.slice(2)]:col);
}
const add=text=>Food.pickFood('Put in the pantry',f=>Food.openFood(f,{tab:'pantry'}),{text:typeof text==='string'?text:''});
Views.pantry={
  render(arg){
    if(!App.wide())return PhonePantry.render(arg);
    if(arg==='dates'){filter='dates';Stock.show(KN.stock(P.st(),App.today()).some(s=>s.state==='soon')?'soon':'old');App.swap('#pantry')}
    if(App.wide()&&KN.stock(P.st(),App.today()).length)return Stock.render();
    list=h('div',{class:'pane','data-pane':'pantry'});
    const depts=[...new Set(KN.stock(P.st(),App.today()).filter(s=>s.lot.kind!=='batch').map(s=>P.deptOf(s.lot)||'Other'))].sort(Depts.order);if(!depts.includes(dept))dept='';
    const cats=depts.length>1&&h('div',{class:'cats',role:'group','aria-label':'Departments'},depts.map(d=>{const b=h('button',{type:'button',class:'cat','aria-pressed':String(dept===d),key:'d-'+d,onclick:()=>{
      dept=dept===d?'':d;cats.querySelectorAll('.cat').forEach(x=>x.setAttribute('aria-pressed',String(x===b&&!!dept)));show()}},P.deptDisc(d),h('span',null,d));return b}));
    const q=input({type:'search',placeholder:'Search the pantry','aria-label':'Search the pantry',value:query,key:'q',oninput:()=>{query=q.value.trim();show()}});
    const c=choice({label:'Show',hide:true,cls:'tabs onpanel',value:filter,options:[['all','All'],['fridge','Fridge'],['freezer','Freezer'],['pantry','Cupboard'],['dates','Expiring soon']],onchange:v=>{filter=v;show()}});
    list.append(groups());
    return{title:'Pantry',stands:true,actions:[!window.HOST&&KN.stock(P.st(),App.today()).length>0&&h('a',{class:'txt',href:'#receipt',key:'receipt'},icon('receipt'),'Add a receipt'),ib('plus','Put something in the pantry',add,{key:'add'})].filter(Boolean),body:h('div',{class:'stack side'},h('div',{class:'cols c2'},P.search(q),c.el),cats,list)};
  },
  enter(){if(!App.wide())PhonePantry.enter()},
  leave(){PhonePantry.leave();query='';filter='all';dept='';Stock.leave()}
};

// ---- one item ----
const find=id=>KN.stock(P.st(),App.today()).find(s=>s.lot.id===id);
window.Pantry={open:id=>App.wide()?lotSheet(id):PhonePantry.open(id),details:id=>lotSheet(id),add:t=>add(t),part:(s,what)=>part(s,what),dates:s=>dates(s)};
function units(s){const l=s.lot,f=s.food;return [[l.unit,P.isPack(l)?'pack':({pc:'piece',portion:'portion'})[l.unit]||l.unit],...(f&&l.kind==='food'?P.unitsFor(f).filter(u=>u[0]!==l.unit&&u[0]!==P.lotUnit(l)&&Food.conv(f,1,u[0],l.unit)!==null):[])]}
function lotSheet(id){
  let s=find(id);if(!s)return;
  const sh=sheet({title:s.lot.name,sub:s.food&&P.foodSub(s.food)});
  const off=Store.on(()=>{s=find(id);if(!sh.open)return off();if(s)show();else{off();sh.close()}});
  function show(){
    const l=s.lot,open=l.opened,eat=P.eaten(l);
    const fact=(t,v,b,fn,sub)=>row({title:t,sub,fig:h('span',{class:'factv'},v),after:h('button',{type:'button',class:'txt',onclick:fn,'aria-label':`${b}: ${t}`},b)});
    sh.body(h('div',{class:'stack'},s.state==='blocked'&&P.warn('The use-by date has passed. It is left out of suggestions and cannot be eaten or cooked from here. If the date is wrong, change it.'),
      h('div',{class:'rows'},
        fact('Left',P.lotQty(s.q,l),'Correct amount',()=>part(s,'count')),
        l.kind==='food'&&l.unit==='pc'&&fact('Counted in',P.isPack(l)?'Packs':'Pieces','Change',()=>unitSheet(s),P.guessed(l)?'Guess, size not known':'Size not known'),
        fact('Place',P.LOC[l.loc],'Move',()=>part(s,'move')),
        (eat||l.date.d)&&fact('Date',P.status(s),'Change',()=>dates(s)),
        l.kind==='batch'?row({title:'Cooked',fig:h('span',null,l.cooked?P.dweek(l.cooked):'')})
          :fact('Opened',open?P.dshort(open):'No',open?'Mark as closed':'Mark as opened',()=>run({t:'lot.edit',lotId:l.id,opened:open?null:App.today()},{say:open?'Marked as not opened':'Marked as opened today'})),
        l.bought&&row({title:'Bought',fig:h('span',null,P.dweek(l.bought))}),
        l.frozen&&row({title:'Frozen',fig:h('span',null,P.dweek(l.frozen))})),
      l.kind==='batch'&&P.track()!=='none'&&l.partial&&h('div',{class:'sect'},h('h3',null,'Values'),P.label([{head:'per portion',sum:l.partial}],{keys:P.track()==='all'?KN.NKEYS:P.MACROS,unknown:'Not known'}),h('p',{class:'note'},P.gaps(l.partial,'ingredient'))),
      l.kind==='food'&&eat&&!s.food&&h('div',{class:'btns'},btn('Add nutrition values',()=>Food.pickFood(`Which food is “${l.name}”?`,f=>run({t:'mark.link',name:l.name,foodId:f.id},{say:'Linked. The values are now stored for good.'}))))));
    sh.foot(h('div',{class:'btns'},btn('Throw away',()=>part(s,'waste')),btn('Take out',()=>part(s,'use')),
      eat&&s.state!=='blocked'&&btn('Log as eaten',()=>s.food&&l.kind==='food'?Food.openFood(s.food,{lotId:l.id}):Diary.batchSheet(s),'main')));
  }
  show();
}
// piece or pack, and what one holds; remembered for this product and used at the next purchase
function unitSheet(s){
  const l=s.lot,f=s.food,p=KN.product(P.st(),l.name,l.foodId),sh=sheet({title:'Piece or pack',sub:l.name});
  const c=choice({label:`${l.name} comes as`,options:[['pack','Pack'],['pc','Piece']],value:P.lotUnit(l)}),size=input({placeholder:'150 g',autocapitalize:'off'});
  const from=p.names.filter(n=>n.shops.length).map(n=>`${n.name} (${n.shops.join(', ')})`);
  sh.body(h('div',{class:'stack'},P.guessed(l)&&h('p',{class:'soft'},'Guessed from the name. Your choice is remembered for the next receipt.'),c.el,
    field('One holds',size,'optional, from the label'),h('p',{class:'note'},'With the size, the pantry counts in g or ml. Scanning the pack fills it in as well.'),
    btn([icon('scan'),'Scan the pack'],()=>Food.pickFood(`Scan “${l.name}”`,x=>{if(run({t:'mark.link',name:l.name,foodId:x.id},{say:'Linked. Pack size and values are now stored for good.'}))sh.close()},{scan:true}),'',{hidden:!!f}),
    from.length>0&&h('p',{class:'note'},'Known from receipts as '+P.list(from)+'.')));
  sh.foot(btn('Save and remember',()=>{
    const t=size.value.trim(),one=t?KN.parseQty(t):null;
    if(t&&!one)return sh.error('Write the size like “150 g”, “1 l” or “6 pieces”.');
    if(run({t:'unit.set',lotId:l.id,pack:c.value==='pack',one},{say:'Saved and remembered',sheet:sh}))sh.close();
  },'main'));
}
const WHAT={use:['Take out','Take out','For cooking or for someone else. Nothing is written to the diary.'],count:['Correct amount','Save new amount','How much is really left?'],waste:['Throw away','Throw away','Counted under “Thrown away” in the week.'],move:['Move','Move',null]};
function part(s,what){
  const l=s.lot,[title,go,note]=WHAT[what],sh=sheet({title,sub:l.name});
  const a=amount({food:s.food,units:units(s),q:s.q,u:l.unit,label:what==='count'?'Left now':'How much',result:(q,u)=>{
    const x=q===null?null:Food.conv(s.food,q,u,l.unit);if(x===null)return 'Enter an amount.';
    if(what==='count')return `Before: ${P.lotQty(s.q,l)}`;
    return x>s.q+.001?`Only ${P.lotQty(s.q,l)} there.`:x>=s.q-.001?'All of it':`${P.lotQty(Math.round((s.q-x)*100)/100,l)} stays`}});
  if(what==='use'&&s.q>1&&!['g','ml'].includes(l.unit))a.set(1,l.unit);
  const loc=what==='move'&&P.place(l.loc==='freezer'?'fridge':'freezer',null,'Where to'),date=what==='move'&&P.dateForm(l.date);
  sh.body(h('div',{class:'stack'},note&&h('p',{class:'soft'},note),a.el,loc&&loc.el,date&&date.el));
  sh.foot(btn(go,()=>{
    const zero=what==='count'&&KN.parseNum(a.input.value)===0,g=a.get();
    if(!g&&!zero)return sh.error('Enter an amount above 0.');
    const x=zero?0:Food.conv(s.food,g.q,g.u,l.unit);
    if(what!=='count'&&x>s.q+.001)return sh.error(`Only ${P.lotQty(s.q,l)} there.`);
    const left=Math.max(0,Math.round((s.q-x)*1000)/1000),t=P.lotQty(zero?0:g.q,l,zero?l.unit:g.u);
    let op,say;
    if(what==='count')[op,say]=[{t:'lot.set',lotId:l.id,q:x,why:'correct'},`Now ${t}`];
    if(what==='use')[op,say]=[{t:'lot.set',lotId:l.id,q:left,why:'correct'},`Took out ${t}`];
    if(what==='waste')[op,say]=[{t:'lot.set',lotId:l.id,q:left,why:'waste'},`Threw away ${t}`];
    if(what==='move'){
      if(!date.ok())return sh.error('Choose the date, or “No date”.');
      say=`Moved ${t} to ${P.LOC[loc.value].toLowerCase()}`;
      if(left&&loc.value===l.loc)return sh.error('Choose another place.');
      op=left?{t:'lot.split',lotId:l.id,q:x,loc:loc.value,date:date.get()}:{t:'lot.edit',lotId:l.id,loc:loc.value,date:date.get()};
    }
    if(run(op,{say,sheet:sh}))sh.close();
  },'main'));
}
function dates(s){
  const sh=sheet({title:'Date',sub:s.lot.name}),d=P.dateForm(s.lot.date);
  sh.body(d.el);sh.foot(btn('Save date',()=>{if(!d.ok())return sh.error('Choose the date, or “No date”.');if(run({t:'lot.edit',lotId:s.lot.id,date:d.get()},{say:'Date saved',sheet:sh}))sh.close()},'main'));
}
})();

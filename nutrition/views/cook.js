// Cook: recipes ranked by what is at home, one recipe, and its editor.
(function(){'use strict';
const {h,icon,sheet,run,closeAll,Views,go,uid}=App;
const {btn,txt,ib,row,panel,field,input,choice,stepper,label}=P;
const enc=encodeURIComponent;
let maxMin,portions={},draft=null,query='';
const DRAFT='kogsnutrition-recipe-draft';
const UNITS=[['g','g'],['kg','kg'],['ml','ml'],['l','l'],['pc','pc'],['pack','pack'],['tbsp','tbsp'],['tsp','tsp']];

const short=r=>r.missing.filter(m=>['none','part'].includes(m.status)).length;
function stateWord(r){
  if(!r.missing.length)return '';
  const n=short(r),u=r.missing.filter(m=>m.status==='unknown').length;
  return n?`${n} missing`:u?`${u} to check`:'all there';
}
// Without a photo a recipe shows what it mainly is. Where no icon fits (poultry, yoghurt) a neutral bowl, never a wrong animal.
const POULTRY=/chicken|h(u|ü)hn|hendl|\bpute|truthahn|turkey|\bente\b|\bduck\b|gefl(u|ü)gel|poultry/i;
function mainIcon(r){
  const l=r.ing.map(i=>[P.deptOf(i),i.n]),has=d=>l.some(x=>x[0]===d),named=re=>re.test(r.name)||l.some(x=>re.test(x[1]));
  if(has('Fish'))return 'fish';
  const meat=l.filter(x=>x[0]==='Meat & sausage');
  if(meat.length)return meat.some(x=>!POULTRY.test(x[1]))&&!POULTRY.test(r.name)?'meat':'';
  if(named(POULTRY))return '';
  if(named(/pasta|nudel|spaghetti|penne|lasagne|gnocchi/i))return 'pasta';
  if(named(/\beggs?\b|\beier?\b|omelett?e?/i))return 'dairy';
  if(has('Pasta, rice & grains'))return 'pasta';
  return has('Dairy & eggs')?'':has('Fruit & vegetables')?'fruit':has('Cans & jars')?'cans':'';
}
const recipeDisc=r=>{const k=mainIcon(r);return k?P.disc(k):P.disc('lunch','m')};
function samples(){
  // only what is not here: a sample that was changed since stays as it is
  const have=P.st(),foods=Samples.foods().filter(f=>!have.foods[f.id]),list=Samples.recipes().filter(r=>!have.recipes[r.id]);
  run([...list.map(recipe=>({t:'recipe.save',recipe})),...foods.map(food=>({t:'food.save',food}))],{say:`${list.length} ${P.plural(list.length,'recipe')} added`});
}
// ---- pictures: kept apart from the recipe (pictures.js) ----
const face=(r,alt)=>{const d=Pictures.get(r.id);return d?h('span',{class:'disc pic'},h('img',{src:d,alt,decoding:'async'})):recipeDisc(r)};
const PICERR={unreadable:'This picture could not be read. Try another one, best a photo or a JPEG.',full:'The storage of this device is full, so the picture was not saved.',blocked:'This browser does not allow saving pictures.'};
const picFail=e=>{if(!PICERR[e.code])console.error(e);App.toast(PICERR[e.code]||'That did not work. The picture was not saved.',{ms:7000})};
// no `capture`: so the iPhone asks whether to take a photo or to choose one
const picInput=(text,use,key)=>{const i=h('input',{type:'file',accept:'image/*',key,onchange:async()=>{
  const f=i.files[0];i.value='';if(!f)return;const l=i.closest('label');l?.classList.add('busy');
  try{await use(await Pictures.shrink(f))}catch(e){picFail(e)}finally{l?.classList.remove('busy')}}});return h('label',{class:'btn small'},icon('camera'),text,i)};
async function setPic(id,data){
  try{const back=await Pictures.set(id,data);
    App.toast(data?Syncing.on()?'Picture saved. Your other devices get it with sync.':'Picture saved on this device':'Picture removed',{undo:()=>back().then(()=>App.toast('Undone'),picFail)});return true}
  catch(e){picFail(e);return false}
}
function picture(r){
  const d=Pictures.get(r.id);
  return h('div',{class:'photo'},d?h('button',{type:'button',class:'whole','aria-label':'Show the whole picture',key:'pic-whole',onclick:()=>sheet({title:r.name,body:h('img',{class:'wholepic',src:Pictures.get(r.id),alt:'Picture of '+r.name})})},h('img',{src:d,alt:'Picture of '+r.name})):recipeDisc(r),
    h('div',{class:'picbtns'},picInput(d?'Change picture':'Take or choose a picture',x=>setPic(r.id,x),'pic-set'),d&&btn('Remove picture',()=>setPic(r.id,null),'small',{key:'pic-del'})));
}
const time=r=>r.total?r.total>=60?`${Math.floor(r.total/60)} h${r.total%60?` ${r.total%60} min`:''}`:`${r.total} min`:null;
function listPanels(on){
  const all=Object.values(P.st().recipes);
  if(!all.length)return {bar:[],box:panel(null,P.empty('No recipes yet. Start with ten high-protein recipes made with products from Hofer, or write your own.',btn('Add 10 sample recipes',samples,'main wide',{key:'samples'}),h('a',{class:'btn',href:'#cook/new'},'Write a recipe'),h('a',{class:'btn',href:'#more/recipes'},'Import recipes from a file')))};
  const rec=(r,find)=>{const x=r.recipe,by=find&&!find.test(x.name)?x.ing.map(i=>i.n).filter(n=>find.words.some(w=>KN.normName(n).includes(w))).slice(0,3):[],n=KN.recipeN(P.st(),x).perPortion,fit=P.track()!=='none'&&[n.kcal.v!==null&&P.nval('kcal',n.kcal.v)+' kcal',n.protein.v!==null&&Math.round(n.protein.v)+' g protein'].filter(Boolean).join(', '),least=fit&&(P.partial(n.kcal)||P.partial(n.protein));
    const pic=face(x,'');if(stateWord(r))pic.append(h('span',{class:'tag'},stateWord(r)));
    return h('a',{class:'card',href:'#cook/'+enc(x.id),key:'r-'+x.id,'aria-current':on===x.id?'page':null},pic,h('b',null,P.mark(x.name,find)),by.length>0&&h('small',null,'with ',by.map((n,i)=>[i?', ':'',P.mark(n,find)])),h('small',null,[time(x)||P.qty(x.serves,'portion'),r.soon?'uses what should go soon':null].filter(Boolean).join(', ')),fit&&h('small',{class:'fit'},least&&[h('span',{class:'vh'},'at least '),h('span',{'aria-hidden':'true'},'≥\u202f')],fit))};
  const ok=KN.suggest(P.st(),App.today(),{}),box=h('div',{class:'stack'}),draw=()=>box.replaceChildren(...results().filter(Boolean));
  const q=input({type:'search',placeholder:'Search recipes and ingredients','aria-label':'Search recipes and ingredients',value:query,key:'q',oninput:()=>{query=q.value.trim();draw();App.paneTop('recipes')}});
  const c=choice({label:'Time',hide:true,cls:'tabs onpanel',value:maxMin,options:[[0,'Any time'],[20,'20 min'],[30,'30 min'],[45,'45 min'],[60,'1 hour']],onchange:v=>{maxMin=v;App.paneTop('recipes');App.redraw()}});
  function results(){
  const find=query?KN.matcher(query):null,hit=r=>!find||find.test(r.name,...r.ing.map(i=>i.n),...r.tags||[]),fits=ok.filter(r=>hit(r.recipe)),show=fits.filter(r=>!maxMin||r.recipe.total&&r.recipe.total<=maxMin),slow=fits.length-show.length;
  const out=all.filter(r=>hit(r)&&!ok.some(x=>x.recipe.id===r.id));
  const any=()=>btn('Show any time',()=>{maxMin=0;App.redraw()},'main');
  return [show.length?h('div',{class:'cards'},show.map(r=>rec(r,find))):out.length&&!slow?null:panel(null,slow?P.empty(find?`No recipe that matches “${query}” fits this time.`:'No recipe fits this time.',any())
      :P.empty(`No recipe matches “${query}”.`,btn('Clear the search',()=>{query='';App.redraw();document.querySelector('#main [data-k=q]')?.focus()},'main'),h('a',{class:'btn',href:'#cook/new'},'Write a recipe'))),slow>0&&h('p',{class:'note inset'},`${slow} ${P.plural(slow,'recipe')} longer or without a time`),
    out.length>0&&panel({title:'Not suggested to you'},out.map(r=>row({title:r.name,sub:'Contains something you avoid',href:'#cook/'+enc(r.id),key:'r-'+r.id})))];
  }
  draw();return {bar:[P.search(q),c.el],box};
}
const MARK={have:['check','At home'],part:['minus','Not enough'],none:['close','Missing'],unknown:['minus','Not clear']};
function detail(r,title,action){
  const n=portions[r.id]??r.serves,today=App.today(),miss=KN.missing(P.st(),r,n,today),val=KN.recipeN(P.st(),r).perPortion;
  // what an earlier tap already put on the list for this recipe is not added a second time
  const mine=Object.values(P.st().shop).filter(i=>!i.bought&&i.need.includes(r.name)),lack=miss.filter(m=>m.short||m.status==='none').map(m=>{
    const want=m.short||m.need,food=P.food(m.ing.foodId),on=mine.filter(i=>m.ing.foodId&&i.foodId?i.foodId===m.ing.foodId:KN.normName(i.name)===KN.normName(m.ing.n));
    if(!on.length)return{ing:m.ing,q:want?.q??null,u:want?.u||'pc'};
    const sum=want?on.map(i=>i.q==null?null:Food.conv(food,i.q,i.u,want.u)):[null];
    return{ing:m.ing,u:want?.u||'pc',q:sum.includes(null)?0:Math.max(0,+(want.q-sum.reduce((a,b)=>a+b,0)).toFixed(3))}}),todo=lack.filter(m=>m.q!==0);
  const sp=stepper({value:n,label:'portions',onchange:v=>{portions[r.id]=v;App.redraw()}});
  sp.el.querySelectorAll('button').forEach((b,i)=>b.dataset.k='pn'+i);
  const sub=m=>m.status==='have'?`At home: ${P.qty(m.have.q,m.have.u)}`:m.status==='part'?`At home: ${P.qty(m.have.q,m.have.u)}, ${P.qty(m.short.q,m.short.u)} missing`:m.status==='none'?'Not at home':m.need?'At home, but counted in another unit, please check':'No amount given';
  const rated=KN.suggest(P.st(),today,{}).find(x=>x.recipe.id===r.id);
  const avoid=(P.prof().avoid||[]).length;
  // in a wide window no large empty picture area: a small tile beside the title, the button among the others
  const bare=App.wide()&&title&&!Pictures.get(r.id),none=App.wide()&&KN.NKEYS.every(k=>val[k].v===null);
  return [
    panel(title&&{title,action,lead:bare?recipeDisc(r):null},bare?null:picture(r),P.track()!=='none'&&!none&&r.ing.some(i=>i.foodId)&&h('div',{class:'per'},h('p',{class:'soft'},P.MACROS.some(k=>P.partial(val[k]))?'Per portion, at least':'Per portion'),P.strip(val,true)),h('div',{class:'pbody stack'},
      h('div',{class:'metal'},h('p',null,[r.total&&time(r)+' in total',r.active&&r.active+' min of work',r.keeps&&`keeps ${r.keeps} ${P.plural(r.keeps,'day')}`].filter(Boolean).join(', ')||'No time given'),h('div',{class:'metal'},h('span',null,'Portions'),sp.el)),
      avoid&&!rated?P.warn('Contains something on your avoid list.'):rated?.note?h('p',{class:'note'},rated.note):null,
      h('div',{class:'btns'},h('a',{class:'btn main',href:`#cook/${enc(r.id)}/go`},'Start cooking'),btn('Log a portion as eaten',()=>Diary.recipeSheet(r)),bare&&picInput('Take or choose a picture',x=>setPic(r.id,x),'pic-set'),
        btn(todo.length?`Put ${todo.length} missing ${P.plural(todo.length,'item')} on the shopping list`:lack.length?`Missing ${P.plural(lack.length,'item')} on the shopping list`:'Nothing is missing',()=>run({t:'shop.add',items:todo.map(m=>({name:m.ing.n,foodId:m.ing.foodId,q:m.q,u:m.u,aisle:P.deptOf(m.ing),need:[r.name],src:'recipe'}))},{say:`${todo.length} on the shopping list`}),'',{disabled:!todo.length})))),
    panel({title:`Ingredients for ${KN.fmt(n)}`},miss.map(m=>{const odd=m.status==='unknown'&&m.need,i=icon(odd?'alert':MARK[m.status][0]);i.classList.add(m.status==='have'?'yes':odd?'check':'soft');
      return row({title:m.ing.n,sub:sub(m),lead:i,fig:m.need?P.qfig(m.need.q,m.need.u):null})})),
    P.track()!=='none'&&r.ing.length>0&&none&&panel(null,h('p',{class:'nonut'},h('b',null,'Values per portion'),h('span',{class:'soft'},'Not known yet. Add values to the ingredients under Edit.'))),
    P.track()!=='none'&&r.ing.length>0&&!none&&panel({title:'Values per portion'},h('div',{class:'pbody'},label([{sum:val}],{keys:P.track()==='all'?KN.NKEYS:P.MACROS,unknown:'Not known'}),h('p',{class:'note'},P.gaps(val,'ingredient')))),
    r.steps.length>0&&panel({title:'Steps'},h('ol',{class:'pbody steps'},r.steps.map((t,i)=>h('li',null,h('b',null,i+1),h('span',null,t))))),
    r.note&&panel({title:'Note'},h('div',{class:'pbody'},h('p',null,r.note)))].filter(Boolean);
}
// the list beside a recipe stays the same element while recipes are opened, so nothing in it moves or loads again
let side=null;
function sideList(on,fresh){
  if(!side||fresh){const {bar,box}=listPanels(on);box.dataset.pane='recipes';box.classList.add('pane');side=h('div',{class:'side'},bar,box)}
  for(const a of side.querySelectorAll('.card,a.row,.row a')){if(a.dataset.k==='r-'+on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  return side;
}
Views.cook={
  samples,disc:recipeDisc,
  render(id,mode){
    maxMin??=P.num(P.prof().maxMin)||0;if(![0,20,30,45,60].includes(maxMin))maxMin=[20,30,45,60].find(m=>m>=maxMin)||0;
    if(id==='new'||mode==='edit')return editor(id);
    const all=P.st().recipes,r=id?all[id]:null;
    const plus=h('a',{class:'ib',href:'#cook/new','aria-label':'New recipe'},icon('plus'));
    const best=()=>KN.suggest(P.st(),App.today(),{maxMin:maxMin||undefined})[0]?.recipe;
    if(App.wide()&&Object.keys(all).length){
      const x=r||(id?null:best()),pane=h('div',{class:'pane stack','data-pane':'recipe '+(x?.id||'')},id&&!r&&P.warn('This recipe is not in Morrow Table. It may have been deleted.'),
        x&&detail(x,x.name,[ib('star',x.fav?'Remove from favourites':'Add to favourites',()=>run({t:'recipe.save',recipe:{...x,fav:!x.fav}}),{key:'fav','aria-pressed':String(x.fav)}),h('a',{class:'txt',href:`#cook/${enc(x.id)}/edit`,key:'edit'},'Edit')]));
      return{title:r?r.name:'Recipes',stands:true,head:[h('h1',null,'Recipes')],actions:[h('a',{class:'txt',href:'#cook/new',key:'new'},'New recipe')],body:h('div',{class:'cols c12 fill'},sideList(x?.id,!this.kept),pane)};
    }
    if(!r){
      const first=id?null:best();
      return{title:'Cook',actions:[plus],body:h('div',{class:'cols c12'},h('div',{class:'stack'},id?P.warn('This recipe is not in Morrow Table. It may have been deleted. Your other recipes are below.'):null,Object.values(listPanels()).flat()),first&&h('div',{class:'stack onlywide'},detail(first,first.name)))};
    }
    return{title:r.name,plain:true,head:[h('a',{class:'ib',href:'#cook','aria-label':'Back to the recipes'},icon('left')),h('h1',null,r.name)],
      actions:[ib('star',r.fav?'Remove from favourites':'Add to favourites',()=>run({t:'recipe.save',recipe:{...r,fav:!r.fav}}),{key:'fav','aria-pressed':String(r.fav)}),h('a',{class:'txt',href:`#cook/${enc(r.id)}/edit`},'Edit')],
      body:h('div',{class:'cols c12'},h('div',{class:'stack onlywide'},Object.values(listPanels(r.id)).flat()),h('div',{class:'stack'},detail(r)))};
  },
  enter(id,mode){if(mode==='go'&&P.st().recipes[id])Cooking.start(P.st().recipes[id],portions[id]??P.st().recipes[id].serves);else Cooking.stop()},
  update(){if(!document.querySelector('.editor'))App.redraw()},
  leave(next){Cooking.stop();if(next!=='cook'){query='';side=null}}
};

// ---- editor: the draft survives a trip to the scanner and a reload ----
const keep=()=>{try{sessionStorage.setItem(DRAFT,JSON.stringify(draft))}catch{}};
const drop=()=>{draft=null;try{sessionStorage.removeItem(DRAFT)}catch{}};
function editor(id){
  const src=P.st().recipes[id];
  if(!draft)try{draft=JSON.parse(sessionStorage.getItem(DRAFT))}catch{}
  if(!draft||draft.key!==id){
    const def=P.num(P.prof().batch)||P.num(P.prof().household)||2;
    draft={key:id,r:src?structuredClone(src):{name:'',serves:def,active:null,total:null,keeps:null,tags:[],ing:[],steps:[],fav:false,note:''}};
  }
  const r=draft.r,back=src?'#cook/'+enc(id):'#cook';
  const err=h('p',{class:'bad',role:'alert'});
  const numField=(k,t,unit)=>{const x=P.numIn(r[k],unit,{oninput:e=>{r[k]=KN.parseNum(e.target.value);keep()}});return field(t,x,k==='serves'?'':'optional')};
  const name=input({value:r.name,autocapitalize:'sentences',oninput:()=>{r.name=name.value;keep()}});
  const ings=h('div',{class:'ings'});
  const push=i=>{r.ing.push(i);keep();drawIng()};
  const fromFood=(f,q=null,u=null)=>({n:f.name,q,u:u==='portion'?f.per:u||f.per,aisle:f.aisle||'',foodId:f.id});
  function drawIng(focus){
    ings.replaceChildren(...r.ing.map((i,x)=>{
      const f=P.food(i.foodId),nm=input({value:i.n,placeholder:'Ingredient','aria-label':`Ingredient ${x+1}`,oninput:()=>{i.n=nm.value;keep()}});
      const q=input({class:'in num',inputmode:'decimal',value:i.q==null?'':KN.fmt(i.q,3),placeholder:'–','aria-label':'Amount of '+(i.n||'ingredient '+(x+1)),oninput:()=>{i.q=KN.parseNum(q.value);keep()}});
      const u=h('select',{class:'in','aria-label':'Unit',onchange:()=>{i.u=u.value;keep()}},(UNITS.some(y=>y[0]===i.u)||!i.u?UNITS:[...UNITS,[i.u,i.u]]).map(([v,t])=>h('option',{value:v},t)));u.value=i.u||(i.u='pc');
      return h('div',{class:'ing'},nm,ib('close','Remove '+(i.n||'ingredient'),()=>{r.ing.splice(x,1);keep();drawIng()}),h('div',{class:'ingq'},q,u,
        h('button',{type:'button',class:'txt',onclick:()=>Food.pickFood('Link “'+(i.n||'ingredient')+'” to a food',f=>{i.foodId=f.id;if(!i.n)i.n=f.name;if(!i.aisle)i.aisle=f.aisle||'';keep();drawIng()})},f?h('span',{class:'linked'},'Values: '+f.name):'Add values')));
    }));
    if(focus)ings.lastElementChild?.querySelector('input')?.focus();
  }
  drawIng();
  // the picture waits in the draft and is saved with the recipe; draft.pic: undefined = as it was, null = removed
  const shot=h('div',{class:'photo'});
  function drawPic(){
    const d=draft.pic===undefined?Pictures.get(id):draft.pic,set=x=>{draft.pic=x;keep();drawPic()};
    shot.replaceChildren(d?h('img',{src:d,alt:'Picture of the recipe'}):recipeDisc(r),h('div',{class:'picbtns'},picInput(d?'Change picture':'Take or choose a picture',set),d?btn('Remove picture',()=>set(null),'small'):''));
  }
  drawPic();
  // for which meals Meal planning may take it; other tags stay as they are. Without one it is a lunch or dinner
  const good=h('div',{class:'chips goodfor',role:'group','aria-label':'Good for'},KN.MEALS.map(m=>{
    const on=()=>r.tags.some(t=>t.toLowerCase()===m),b=h('button',{type:'button',class:'btn small chip','aria-pressed':String(on()),onclick:()=>{r.tags=on()?r.tags.filter(t=>t.toLowerCase()!==m):[...r.tags,m];keep();b.setAttribute('aria-pressed',String(on()))}},h('span',null,P.MEAL[m]));return b}));
  const steps=h('textarea',{class:'in',rows:7,oninput:()=>{r.steps=steps.value.split('\n').map(s=>s.trim()).filter(Boolean);keep()}});steps.value=r.steps.join('\n');
  const note=h('textarea',{class:'in',rows:2,oninput:()=>{r.note=note.value;keep()}});note.value=r.note||'';
  const save=()=>{
    if(!r.name.trim()){err.textContent='Enter a name.';name.focus();return}
    if(!(r.serves>0)){err.textContent='Enter how many portions the recipe makes.';return}
    const x=run({t:'recipe.save',recipe:{...r,ing:r.ing.filter(i=>i.n.trim())}},{say:'Recipe saved'});
    if(x){const pic=draft.pic;drop();if(pic!==undefined)Pictures.set(x.id,pic).catch(picFail);go('#cook/'+enc(x.id))}
  };
  return{title:src?'Edit recipe':'New recipe',plain:true,head:[h('button',{type:'button',class:'ib','aria-label':'Leave without saving',onclick:()=>{drop();go(back)}},icon('left')),h('h1',null,src?'Edit recipe':'New recipe')],
    actions:[btn('Save recipe',save,'main small')],
    body:h('div',{class:'cols c2 editor'},
      h('div',{class:'stack'},err,panel(null,shot,h('div',{class:'pbody stack'},field('Name',name),h('div',{class:'field'},h('span',null,'Good for',h('em',null,' none chosen: lunch and dinner')),good),h('div',{class:'two'},numField('serves','Makes','portions'),numField('total','Total time','min'),numField('active','Hands-on time','min'),numField('keeps','Keeps in the fridge','days')))),
        panel({title:'Ingredients'},h('div',{class:'pbody stack'},ings,h('div',{class:'btns three'},btn('Type a name',()=>{push({n:'',q:null,u:'g',aisle:'',foodId:null});drawIng(true)}),btn('Search foods',()=>Food.pickFood('Add an ingredient',f=>push(fromFood(f)))),
          h('button',{type:'button',class:'btn',onclick:()=>{App.scanFor={label:'Adding to '+(r.name||'the recipe'),back:App.loc.hash,recipe:(f,q,u)=>{r.ing.push(fromFood(f,q,u));keep();App.redraw()}};go('#scan')}},'Scan barcode'))))),
      h('div',{class:'stack'},panel(null,h('div',{class:'pbody stack'},field('Steps',steps,'one per line; “15 min” becomes a timer'),field('Note',note,'optional'))),
        src&&h('div',{class:'btns'},btn('Delete this recipe',()=>{if(run({t:'recipe.del',recipeId:id},{say:r.name+' deleted'})){drop();go('#cook')}},'red'))))};
}
})();

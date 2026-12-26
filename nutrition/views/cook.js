// Cook: recipes ranked by what is at home, one recipe, and its editor.
(function(){'use strict';
const {h,icon,run,Views,go}=App;
const {btn,ib,panel,field,input}=P;
const enc=encodeURIComponent;
let portions={},draft=null;
const DRAFT='kogsnutrition-recipe-draft';
const UNITS=[['g','g'],['kg','kg'],['ml','ml'],['l','l'],['pc','pc'],['pack','pack'],['tbsp','tbsp'],['tsp','tsp']];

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
// ---- the picture of a recipe in the editor: it waits in the draft ----
const PICERR={unreadable:'This picture could not be read. Try another one, best a photo or a JPEG.',full:'The storage of this device is full, so the picture was not saved.',blocked:'This browser does not allow saving pictures.'};
const picFail=e=>{if(!PICERR[e.code])console.error(e);App.toast(PICERR[e.code]||'That did not work. The picture was not saved.',{ms:7000})};
// no `capture`: so the iPhone asks whether to take a photo or to choose one
const picInput=(text,use,key)=>{const i=h('input',{type:'file',accept:'image/*',key,onchange:async()=>{
  const f=i.files[0];i.value='';if(!f)return;const l=i.closest('label');l?.classList.add('busy');
  try{await use(await Pictures.shrink(f))}catch(e){picFail(e)}finally{l?.classList.remove('busy')}}});return h('label',{class:'btn small'},icon('camera'),text,i)};
const emptyBook=()=>panel(null,P.empty('No recipes yet. Start with ten high-protein recipes made with products from Hofer, or write your own.',btn('Add 10 sample recipes',samples,'main wide',{key:'samples'}),h('a',{class:'btn',href:'#cook/new'},'Write a recipe'),h('a',{class:'btn',href:'#more/recipes'},'Import recipes from a file')));
Views.cook={
  samples,disc:recipeDisc,
  render(id,mode){
    if(id==='new'||mode==='edit')return editor(id);
    if(!App.wide())return PhoneCook.render(id,portions);
    if(Object.keys(P.st().recipes).length)return Recipes.render(id,portions,this.kept);
    return{title:'Cook',actions:[h('a',{class:'ib',href:'#cook/new','aria-label':'New recipe'},icon('plus'))],
      body:h('div',{class:'cols c12'},h('div',{class:'stack'},id?P.warn('This recipe is not in Morrow Table. It may have been deleted.'):null,emptyBook()))};
  },
  enter(id,mode){
    const r=mode==='go'&&P.st().recipes[id];
    if(!r){Cooking.stop();PhoneCooking.close();return}
    if(App.wide())Cooking.start(r,portions[id]??r.serves);else PhoneCooking.start(r,portions[id]);
  },
  update(){if(!document.querySelector('.editor'))App.redraw()},
  leave(next){Cooking.stop();PhoneCooking.close();PhoneCook.leave();if(next!=='cook')Recipes.leave()}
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
  drawPic();PhotoSheet.drop(shot,f=>Pictures.shrink(f).then(x=>{draft.pic=x;keep();drawPic()},picFail));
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

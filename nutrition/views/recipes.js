// Recipes in a wide window: cards on the left, one recipe on the right. Each side scrolls on its own.
(function(){'use strict';
const {h,icon,run}=App;
const {btn,txt,ib,input,stepper}=P;
const enc=encodeURIComponent;
const QUICK=20,PROTEIN=40;
const FILTERS=[['all','All','Every recipe'],['fav','Favourites','Your favourites'],['now','Available','Everything it needs is at home'],['quick','Quick',`Up to ${QUICK} minutes`],['protein','High protein',`At least ${PROTEIN} g protein in a portion`]];
let filter='all',max=null,query='',cur='';
const time=m=>m>=60?`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`:`${m} min`;
const facts=new Map(); // what a card needs, counted once a drawing
const short=x=>x.missing.filter(m=>['none','part'].includes(m.status)).length;
const protein=r=>KN.recipeN(P.st(),r).perPortion.protein.v;

// ---- a small menu: closes on a choice, on Escape and on a click elsewhere ----
function menu(label,items){
  const d=h('details',{class:'menu'},h('summary',{class:'ib','aria-label':label,title:label},h('span',{'aria-hidden':'true'},'⋯')),h('div',{class:'mopts'},items.filter(Boolean)));
  d.addEventListener('click',e=>{if(e.target.closest('.mopts')&&!e.target.closest('label'))d.open=false});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.open){e.stopPropagation();d.open=false;d.firstChild.focus()}});
  d.addEventListener('toggle',()=>{if(d.open)document.addEventListener('pointerdown',function out(e){if(!d.contains(e.target)){d.open=false;document.removeEventListener('pointerdown',out)}else if(!d.open)document.removeEventListener('pointerdown',out)})});
  return d;
}
const mi=(text,onclick,cls='')=>h('button',{type:'button',class:'mi '+cls,onclick},text);

// ---- several photos at once: a file belongs to the recipe that has its name ----
const nameKey=s=>KN.normName(s.normalize('NFC').replace(/\.[a-z0-9]+$/i,'').replace(/[_]+/g,' ')).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
async function photos(files){
  const by=new Map(Object.values(P.st().recipes).map(r=>[nameKey(r.name),r])),left=[];let n=0;
  for(const f of files){
    const r=by.get(nameKey(f.name));
    if(!r){left.push(f.name);continue}
    try{await Pictures.set(r.id,await Pictures.shrink(f));n++}catch(e){console.error(e);left.push(f.name)}
  }
  const said=n?`${n} ${P.plural(n,'photo')} added.`:'No photo was added.';
  App.toast(left.length?`${said} No recipe is called ${P.list(left.slice(0,3).map(x=>'“'+x.replace(/\.[a-z0-9]+$/i,'')+'”'))}${left.length>3?` and ${left.length-3} more`:''}.`:said,{ms:left.length?9000:4000});
  App.redraw();
}
const photoIn=()=>h('label',{class:'txt',title:'Choose photos that are named like your recipes'},'Add photos',h('input',{class:'vh',type:'file',accept:'image/*',multiple:true,onchange:e=>{const l=[...e.target.files];e.target.value='';if(l.length)photos(l)}}));

// ---- the list ----
function list(){
  const ok=KN.suggest(P.st(),App.today(),{}),avoid=Object.values(P.st().recipes).filter(r=>!ok.some(x=>x.recipe.id===r.id)).map(recipe=>({recipe,missing:KN.missing(P.st(),recipe,recipe.serves,App.today()),avoid:true})),all=[...ok,...avoid];
  let shown=[];
  const box=h('div',{class:'pane','data-pane':'recipes'}),draw=()=>{box.replaceChildren(...results());App.paneTop('recipes')};
  // a filter that leaves out the open recipe opens the first one that fits
  const choose=()=>{draw();if(shown.length&&!shown.includes(cur))App.go('#cook/'+enc(shown[0]))};
  const test={all:()=>true,fav:x=>x.recipe.fav,now:x=>!x.missing.some(m=>m.status!=='have'),quick:x=>x.recipe.total&&x.recipe.total<=QUICK,protein:x=>protein(x.recipe)>=PROTEIN};
  function results(){
    const find=query?KN.matcher(query):null,show=all.filter(x=>test[filter](x)&&(!max||x.recipe.total&&x.recipe.total<=max)&&(!find||find.test(x.recipe.name,...x.recipe.ing.map(i=>i.n),...x.recipe.tags||[])));
    shown=show.map(x=>x.recipe.id);const c=document.querySelector('#head .hcount');if(c)c.textContent=show.length===all.length?all.length:`${show.length} of ${all.length}`;
    if(show.length)return[h('div',{class:'rgrid'},show.map(x=>card(x,find,cur)))];
    const why=query?`No recipe matches “${query}”${filter!=='all'||max?' with these filters':''}.`:filter==='fav'&&!max?'No favourites yet. Tap the star on a recipe to keep it here.':'No recipe fits these filters.';
    return[h('div',{class:'nothing'},h('p',null,why),btn('Show all recipes',()=>{query='';filter='all';max=0;App.redraw()},'main'))];
  }
  const q=input({type:'search',placeholder:'Search recipes and ingredients','aria-label':'Search recipes and ingredients',value:query,key:'q',oninput:()=>{query=q.value.trim();draw()}});
  const t=h('select',{class:'in','aria-label':'Longest time',key:'rt',onchange:()=>{max=+t.value;choose()}},[[0,'Any time'],[20,'Up to 20 min'],[30,'Up to 30 min'],[45,'Up to 45 min'],[60,'Up to 1 hour']].map(([v,l])=>h('option',{value:v},l)));t.value=String(max);
  const chips=h('div',{class:'fchips',role:'group','aria-label':'Show'},FILTERS.map(([v,l,title])=>h('button',{type:'button',class:'fchip',title,'aria-pressed':String(filter===v),key:'f-'+v,onclick:e=>{filter=v;for(const b of chips.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));choose()}},l)));
  box.replaceChildren(...results());
  return h('div',{class:'side rside'},h('div',{class:'rbar'},P.search(q),t),chips,box);
}
const star=(r,cls,key)=>h('button',{type:'button',class:cls,'aria-label':(r.fav?'Remove from favourites: ':'Add to favourites: ')+r.name,'aria-pressed':String(!!r.fav),key,onclick:()=>run({t:'recipe.save',recipe:{...r,fav:!r.fav}})},icon('star'));
function card(x,find,on){
  const r=x.recipe,n=short(x),look=x.missing.some(m=>m.status==='unknown');
  const by=find&&!find.test(r.name)?r.ing.map(i=>i.n).filter(i=>find.words.some(w=>KN.normName(i).includes(w))).slice(0,2):[];
  return h('div',{class:'rc'},h('a',{class:'rcard',href:'#cook/'+enc(r.id),key:'r-'+r.id,'aria-current':on===r.id?'page':null},P.dish(r),x.soon>0&&h('span',{class:'soonb'},'Use soon'),
    h('b',null,P.mark(r.name,find)),
    h('small',null,by.length?['with ',by.map((i,k)=>[k?', ':'',P.mark(i,find)])]:[r.total?time(r.total):P.qty(r.serves,'portion'),' · ',x.avoid?h('em',{class:'miss'},'On your avoid list'):n?h('em',{class:'miss'},`${n} missing`):look?'Check at home':h('em',{class:'ok'},'All at home')])),star(r,'cstar','cs-'+r.id));
}

// ---- delete from the recipe itself: the bin, or Backspace / Delete on the keyboard; one question, and Undo after it ----
function askDelete(r){
  const yes=btn('Delete',()=>{
    const ids=[...document.querySelectorAll('.rcard')].map(a=>a.dataset.k.slice(2)),i=ids.indexOf(r.id),next=ids[i+1]||ids[i-1];
    s.close();side=null;
    if(run({t:'recipe.del',recipeId:r.id},{say:r.name+' deleted'}))App.go(next?'#cook/'+enc(next):'#cook');
  },'red',{'data-yes':''});
  const s=App.sheet({title:'Delete recipe?',body:h('p',null,`“${r.name}” is removed from your recipes.`),foot:h('div',{class:'btns'},btn('Keep',()=>s.close()),yes),focus:'[data-yes]'});
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Backspace'&&e.key!=='Delete'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||App.sheets||e.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  const r=document.querySelector('.rpane')&&P.st().recipes[cur];
  if(r){e.preventDefault();askDelete(r)}
});

// ---- one recipe ----
function detail(r,portions){
  const n=portions[r.id]??r.serves,x=P.lack(r,n),val=KN.recipeN(P.st(),r),sum=val.perPortion,known=['kcal','protein'].some(k=>sum[k].v!==null),avoid=!KN.suggest(P.st(),App.today(),{}).some(y=>y.recipe.id===r.id);
  const sp=stepper({value:n,label:'portions',onchange:v=>{portions[r.id]=v;App.redraw()}});sp.el.querySelectorAll('button').forEach((b,i)=>b.dataset.k='pn'+i);
  const start=cls=>h('a',{class:'btn main '+cls,href:`#cook/${enc(r.id)}/go`},'Start cooking');
  const has=!!Pictures.get(r.id),photo=()=>PhotoSheet.open({kind:'cover',ref:r.id,title:r.name,has});
  const more=menu('More for this recipe',[h('a',{class:'mi',href:`#cook/${enc(r.id)}/edit`},'Edit recipe'),mi('Log a portion as eaten',()=>Diary.recipeSheet(r)),mi(has?'Change photo':'Add a photo',photo),has&&mi('Show the whole picture',()=>App.sheet({title:r.name,body:h('img',{class:'wholepic',src:Pictures.get(r.id),alt:'Picture of '+r.name})}))]);
  const add=()=>run({t:'shop.add',items:P.lackItems(x.todo,[r.name])},{say:`${x.todo.length} on the shopping list`});
  const state=x.todo.length?btn(`Add ${x.todo.length} missing to Shopping`,add,'small',{key:'rl'}):x.list.length?h('a',{class:'rstate',href:'#shopping'},icon('basket'),x.list.length===1?'The missing item is on your list':`All ${x.list.length} missing are on your list`):x.miss.some(m=>m.status==='unknown')?h('span',{class:'rstate soft'},'Please check what is marked'):r.ing.length?h('span',{class:'rstate ok'},icon('check'),'Everything is at home'):null;
  const lacks=new Map(x.list.map(l=>[l.ing,l]));
  const ing=m=>{const l=lacks.get(m.ing),kind=m.status==='have'?'ok':m.status==='unknown'?'look':'miss';
    const at=m.have?.q>0?`${P.qty(m.have.q,m.have.u)} at home`:'Not at home';
    const word=kind==='ok'?at:kind==='look'?(m.need?'At home, amount to check':'Check at home'):l?.basket?at+', in the basket':l&&l.todo===0?at+', on your list':at;
    return h('li',{class:kind},h('i',{'aria-hidden':'true'}),h('b',null,m.ing.n),h('span',{class:'at'},word),h('span',{class:'need'},m.need?P.qty(m.need.q,m.need.u):''))};
  const bar=h('div',{class:'rstick'},h('div',null,P.dish(r,'s'),h('b',null,r.name),start('small')));
  const pane=h('div',{class:'pane rpane','data-pane':'recipe '+r.id},bar,
    h('div',{class:'rtop'},P.dish(r,'rpic','Picture of '+r.name),h('div',{class:'rtext'},
      h('div',{class:'rhead'},h('h2',null,r.name),star(r,'ib fstar','fav'),h('button',{type:'button',class:'ib','aria-label':'Delete recipe',title:'Delete recipe (Backspace)',key:'rdel',onclick:()=>askDelete(r)},icon('bin')),more),
      h('dl',{class:'rfacts'},[[r.total&&r.active&&r.total>r.active?'Total':'Time',r.total?time(r.total):'–'],r.active&&r.total>r.active&&['Hands-on',time(r.active)],r.keeps&&['Keeps',`${r.keeps} ${P.plural(r.keeps,'day')}`]].filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
      h('div',{class:'rport'},h('span',null,'Portions'),sp.el),
      h('div',{class:'rgo'},start('')))),
    avoid&&P.warn('Contains something on your avoid list.'),
    h('section',null,h('div',{class:'rsec'},h('h3',null,'Ingredients',h('small',null,`for ${KN.fmt(n)} ${P.plural(n,'portion')}`)),state),r.ing.length?h('ul',{class:'ringr'},x.miss.map(ing)):h('p',{class:'soft'},'No ingredients entered.')),
    P.track()!=='none'&&h('section',null,h('div',{class:'rsec'},h('h3',null,'Nutrition',h('small',null,'per portion')),known&&h('span',{class:'soft'},val.est?'Estimate':P.MACROS.some(k=>P.partial(sum[k]))?'At least, some values are missing':'From your foods')),
      known?h('dl',{class:'rnut'},P.MACROS.map(k=>h('div',null,h('dd',null,sum[k].v===null?'–':P.nval(k,sum[k].v),k!=='kcal'&&sum[k].v!==null&&h('small',null,' g')),h('dt',null,k==='kcal'?'kcal':P.SHORT[k])))):h('p',{class:'soft'},'Not known yet. Link the ingredients to foods under Edit recipe.')),
    r.steps.length>0&&h('section',null,h('div',{class:'rsec'},h('h3',null,'Steps')),h('ol',{class:'rsteps'},r.steps.map((t,i)=>h('li',null,h('b',null,i+1),h('span',null,t))))),
    r.note&&h('section',null,h('div',{class:'rsec'},h('h3',null,'Note')),h('p',null,r.note)));
  // a picture can also be dropped onto the one that is there
  PhotoSheet.drop(pane.querySelector('.rpic'),f=>PhotoSheet.keep(f,{kind:'cover',ref:r.id,title:r.name}));
  // the short head appears once the title has left the window
  const stick=()=>{const on=pane.scrollTop>150;if(on!==bar.classList.contains('on')){bar.classList.toggle('on',on);bar.inert=!on}};
  bar.inert=true;pane.addEventListener('scroll',stick,{passive:true});requestAnimationFrame(stick);
  return pane;
}
let side=null;
window.Recipes={
  menu,
  render(id,portions,kept){
    max??=[20,30,45,60].find(m=>m>=(P.num(P.prof().maxMin)||0))&&P.num(P.prof().maxMin)?[20,30,45,60].find(m=>m>=P.num(P.prof().maxMin)):0;
    const all=P.st().recipes,x=all[id]||(id?null:KN.suggest(P.st(),App.today(),{maxMin:max||undefined})[0]?.recipe||Object.values(all)[0]);
    cur=x?.id||'';if(!side||!kept)side=list();
    for(const a of side.querySelectorAll('.rcard')){if(a.dataset.k==='r-'+x?.id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
    const total=Object.keys(all).length,n=side.querySelectorAll('.rcard').length,count=n===total?total:`${n} of ${total}`;
    return{title:x&&id?x.name:'Recipes',stands:true,head:[h('h1',null,'Recipes',h('small',{class:'hcount'},count))],actions:[photoIn(),h('a',{class:'btn small',href:'#cook/new',key:'new'},'New recipe')],
      body:h('div',{class:'rcols'},side,x?h('section',{class:'panel rdet','aria-label':x.name},detail(x,portions)):h('section',{class:'panel rdet'},P.empty('This recipe is not in Morrow Table. It may have been deleted.',h('a',{class:'btn main',href:'#cook'},'Show the recipes'))))};
  },
  leave(){query='';filter='all';side=null}
};
})();

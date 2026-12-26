// "Plan my meals" on the phone: what to suggest for the meals that were chosen. Pure functions on a draft, nothing is saved here.
// draft: {week (monday), sel:[slot], ask:{time, ahead, vary, use:[name]}, meals:{slot: meal}, seed}. slot = "<day>.<meal>"
// meal: {kind, name, recipeId, from?, batch?, cook?, keep?, why}
//   kind: cook, left (from = the slot of the draft it is cooked for; or batch + cook = portions that are in the pantry already), quick, out, none
(function(root){'use strict';
const KN=root.KN||require('./core.js');
const ASK={time:'any',ahead:'lunch',vary:'some',use:[]};
// the same single foods as Meal planning on the computer. [name, what it needs]
const FOODS=[['Apple',[['Apples',1,'pc']]],['Banana',[['Bananas',1,'pc']]],['Berries',[['Berries',125,'g']]],['Cottage cheese and berries',[['Cottage cheese',200,'g'],['Berries',100,'g']]],
  ['Skyr',[['Skyr',200,'g']]],['Yoghurt',[['Yoghurt',180,'g']]],['Protein shake',[['Protein powder',30,'g'],['Milk',300,'ml']]],['Protein bar',[['Protein bars',1,'pc']]],['Nuts',[['Nuts',30,'g']]],
  ['Carrots and hummus',[['Carrots',2,'pc'],['Hummus',50,'g']]]].map(([name,ing])=>({name,serves:1,ing:ing.map(([n,q,u])=>({n,q,u,foodId:null}))}));
const dayOf=k=>k.slice(0,10),mealOf=k=>k.slice(11);
const order=(a,b)=>dayOf(a).localeCompare(dayOf(b))||KN.MEALS.indexOf(mealOf(a))-KN.MEALS.indexOf(mealOf(b));
const cooked=k=>/lunch|dinner/.test(mealOf(k));
const has=(r,re)=>re.test([r.name,...r.tags||[]].join(' | ').toLowerCase());
// what a recipe is for: breakfast, cooked (lunch and dinner), snack
function cats(r){
  const out=[];
  if(has(r,/breakfast|frühstück|porridge|overnight oats|m[uü]e?sli|granola|pancake|scrambled egg|skyr bowl|yogh?urt bowl/))out.push('breakfast');
  if(has(r,/snack|shake|smoothie|protein bar|riegel/))out.push('snack');
  if(!out.length||has(r,/\| (lunch|dinner|mittag|abend)/))out.push('cooked');
  return out;
}
const fits=(r,meal)=>cats(r).includes(meal==='breakfast'||meal==='snack'?meal:'cooked');
const main=r=>r.ing.map(i=>i.n.toLowerCase()).find(n=>/chicken|hähnchen|huhn|beef|rind|pork|schwein|turkey|pute|mince|faschiert|salmon|lachs|fish|fisch|tuna|tofu|egg|cheese|käse|pasta|lentil/.test(n))||r.ing[0]?.n.toLowerCase()||'';
const reach=r=>Math.min(4,r.keeps??1); // days a dish keeps; never said: the next day
const gap=(a,b)=>Math.round((Date.parse(dayOf(b))-Date.parse(dayOf(a)))/864e5);
// the same small number for the same draft, so that a redraw never changes a suggestion
const dice=t=>{let h=7;for(const c of t)h=(h*31+c.charCodeAt(0))>>>0;return h%1000/1000};
const late=(cal,k)=>mealOf(k)==='dinner'&&(cal?.[dayOf(k)]||[]).find(e=>e.t>='17:00'&&e.t<'22:00');

// the best dish for one meal. info: {today, list: KN.suggest(), recent:Set of recipe ids, cal:{day:[{t,name}]}}
function best(draft,info,k,{not=[]}={}){
  const ask={...ASK,...draft.ask},meal=mealOf(k),busy=late(info.cal,k),others=Object.entries(draft.meals).filter(([x,m])=>x!==k&&m.kind==='cook');
  const rows=info.list.filter(x=>fits(x.recipe,meal)&&!not.includes(x.recipe.id)).map(x=>{
    const r=x.recipe,used=others.filter(([,m])=>m.recipeId===r.id).length,why=[],min=r.total;let p=dice(k+r.id+draft.seed)*2.2;
    const use=ask.use.filter(n=>r.ing.some(i=>KN.normName(i.n).includes(KN.normName(n))||KN.normName(n).includes(KN.normName(i.n))));
    const lack=x.missing.filter(m=>m.short||m.status==='none').length;
    if(use.length){p+=5*use.length;why.push('Uses '+use.slice(0,2).join(' and '))}
    else if(x.soon&&gap(info.today+'.x',k)<=3){p+=2.5;why.push('Uses what has to be eaten soon')}
    if(x.all){p+=1.5;why.push('Everything at home')}else p-=Math.min(2,lack*.25);
    if(r.fav){p+=2;why.push('A favourite')}
    if(info.recent.has(r.id))p-=2.5;
    if(cooked(k)){
      p-=used*7;
      if((busy||ask.time==='quick')&&min>25){p-=busy?6:4}
      else if(busy&&min){p+=2;why.unshift(`${min} min, because of ${busy.name} at ${busy.t}`)}
      else if(ask.time==='quick'&&min)why.push(`Ready in ${min} min`);
      if(!busy&&ask.time==='time'&&min>=35)p+=1.5;
      if(others.some(([x_,m])=>cooked(x_)&&Math.abs(gap(x_,k))<=1&&info.by[m.recipeId]&&main(info.by[m.recipeId])===main(r)))p-=2;
    }else p-=used*({same:-3,some:used>1?4:.5,much:5}[ask.vary]);
    return{r,p,why:why[0]||(min?`${min} min`:'')};
  }).sort((a,b)=>b.p-a.p);
  return rows[0]?{kind:'cook',recipeId:rows[0].r.id,name:rows[0].r.name,why:rows[0].why}:null;
}
// leftovers of an earlier meal of the draft that can cover k: [[slot, meal]], nearest first
const sources=(draft,info,k)=>Object.entries(draft.meals).filter(([x,m])=>m.kind==='cook'&&cooked(x)&&order(x,k)<0&&info.by[m.recipeId]&&gap(x,k)<=reach(info.by[m.recipeId])).sort((a,b)=>order(b[0],a[0]));
const left=(from,m)=>({kind:'left',recipeId:m.recipeId,name:m.name,from,why:'Cooked once, eaten twice'});
// fills every chosen meal that is empty; what is there stays
function fill(draft,info){
  const d={...draft,meals:{...draft.meals}},ask={...ASK,...d.ask},open=[...d.sel].sort(order).filter(k=>!d.meals[k]);
  for(const k of open){
    const near=ask.ahead!=='no'&&cooked(k)?sources(d,info,k).filter(([x])=>!Object.values(d.meals).some(m=>m.from===x)&&gap(x,k)>0):[];
    if(near.length&&(mealOf(k)==='lunch'||ask.ahead==='much'||late(info.cal,k)))d.meals[k]=left(...near[0]);
    else{const m=best(d,info,k);if(m)d.meals[k]=m}
  }
  return tidy(d,info);
}
// leftovers follow the dish they come from; without it, or before it is cooked, the meal is open again
function tidy(draft,info){
  const meals={};
  for(const [k,m] of Object.entries(draft.meals)){
    if(!draft.sel.includes(k))continue;
    if(m.kind!=='left'||!m.from){meals[k]=m;continue}
    const src=draft.meals[m.from],r=info.by[src?.recipeId];
    if(src?.kind==='cook'&&draft.sel.includes(m.from)&&order(m.from,k)<0&&r&&gap(m.from,k)<=reach(r))meals[k]={...m,recipeId:src.recipeId,name:src.name};
  }
  return{...draft,meals};
}
// the operations that put the draft into the plan; dishes before the leftovers that need them
function ops(draft,people,id){
  const rows=Object.entries(draft.meals).sort((a,b)=>(a[1].kind==='left')-(b[1].kind==='left')||order(a[0],b[0]));
  const batch=k=>`kn-${k.replace('.','-')}-${id}`.replace(/[^\w-]/g,'-');
  return rows.map(([k,m])=>({t:'plan.set',d:dayOf(k),meal:mealOf(k),kind:m.kind,name:m.name,recipeId:m.recipeId||null,
    ...(m.kind==='cook'&&{portions:portions(draft,k,people),batch:batch(k)}),
    ...(m.kind==='left'&&{portions:people,batch:m.from?batch(m.from):m.batch,cook:m.from?dayOf(m.from):m.cook})}));
}
const portions=(draft,k,people)=>people*(1+Object.values(draft.meals).filter(m=>m.from===k).length);
// what is cooked and what the single foods need: [{r, n}] for P.together
const needs=(draft,info,people)=>Object.entries(draft.meals).flatMap(([k,m])=>{
  const r=m.kind==='cook'?info.by[m.recipeId]:m.kind==='quick'?FOODS.find(f=>f.name===m.name):null;
  return r?[{r,n:m.kind==='cook'?portions(draft,k,people):people}]:[]});
const MealPlan={ASK,FOODS,dayOf,mealOf,order,cats,fits,best,sources,left,fill,tidy,ops,portions,needs,late,reach};
if(typeof module!=='undefined'&&module.exports)module.exports=MealPlan;else root.MealPlan=MealPlan;
})(typeof self!=='undefined'?self:this);

// The meal plan and water, the same on every device. The pages read them from the shared data only.
// Inside Morrow this file is also the bridge: Meal planning and the water of Morrow Today live in Morrow, which says here what
// it has; what was changed on another device is handed to Morrow, and Morrow's answer closes the matter.
(function(){'use strict';
const HOST=window.HOST,KEY='kogsnutrition-bridge';
const st=()=>Store.state;
const TARGET=2000;
const Plan={
  // planned meals as [{d, meal, slot, kind, name, recipeId, portions, batch, cook, t, ok, done}], without skipped ones
  list:()=>KN.plan(st()).filter(x=>x.kind!=='none'),
  at:(d,meal)=>st().plan?.[`slot~${d}.${meal}`]||null, // also skipped (kind none)
  day:d=>st().plan?.[`day~${d}`]||null, // {cover: how breakfast, lunch and dinner are covered, cal: [{t, name}]}
  prep:()=>Object.values(st().plan||{}).filter(x=>x.id.startsWith('prep~')&&x.d>=App.today()).sort((a,b)=>(a.d+a.from).localeCompare(b.d+b.from))[0]||null,
  set:(d,meal,{t,...x},say)=>App.run({t:'plan.set',d,meal,...x,time:t},{say}),
  move:(from,to,say)=>App.run({t:'plan.move',from,to},{say}),
  water:d=>({...KN.water(st(),d),target:st().profile.waterTarget||TARGET,glasses:[st().profile.glassS||250,st().profile.glassL||500]}),
  drink:(d,ml,say)=>App.run({t:'water.add',d,ml},{say}),
  undoWater(d){const last=KN.water(st(),d).list.at(-1);return last&&App.run({t:'water.del',waterId:last.id},{undo:false})},
};
window.Plan=Plan;
if(!HOST)return;

let asked=new Set(),told=(()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return{}}})(),queue=Promise.resolve(),fresh=false;
const keep=()=>localStorage.setItem(KEY,JSON.stringify(told));
// told as 'plan': Morrow itself has said it, so it need not hear it back
const quiet=(...ops)=>{try{Store.quiet(ops.map(o=>({id:App.uid(),...o})),'plan')}catch(e){console.error(e)}};
const once=(key,f)=>{if(asked.has(key))return;asked.add(key);queue=queue.then(f).catch(e=>{console.warn('Morrow',e.code);asked.delete(key)})};
// what Morrow says → shared data
let later=0;
function hear(){
  const {plan,more}=HOST;if(!more.days||more.wait)return; // an older Morrow, or one that has only what it remembers from last time
  // an app that still waits for its first data must stay empty, or it would take itself for filled
  if(Syncing.waiting()){clearTimeout(later);later=setTimeout(Plan.said,1000);return}
  const rows=plan.filter(x=>x.slot&&!x.slot.includes('#')).map(x=>({id:'slot~'+x.slot,d:x.d,meal:x.meal,slot:x.slot,kind:x.kind,name:x.name,recipeId:x.recipeId||null,portions:x.portions||null,batch:x.batch||null,cook:x.cook||null,...(x.t&&{t:x.t}),...(x.ok&&{ok:true}),...(x.done&&{done:true})}));
  for(const [d,x] of Object.entries(more.days))rows.push({id:'day~'+d,d,kind:'day',cover:x.cover||[],cal:x.cal||[]});
  if(more.prep)rows.push({id:'prep~0',d:more.prep.d,kind:'prep',from:more.prep.from,to:more.prep.to,what:more.prep.what});
  const span=Object.keys(more.days).sort();
  if(span.length)quiet({t:'plan.sync',rows,from:span[0],to:span.at(-1)});
  const w=more.water;if(!w)return;
  const ops=[],today=App.today();
  for(const x of w.list)if(!st().water[x.id]&&!st().tomb[x.id])ops.push({t:'water.add',glass:x.id,d:today,ml:x.ml,at:x.at});
  // only what was taken back there goes; a glass that is merely not in the list says nothing
  for(const id of w.gone||[])if(st().water[id])ops.push({t:'water.del',waterId:id});
  // the target: whoever changed it since the last time
  if(w.target!==told.target){if(told.target!==undefined||!st().profile.waterTarget)ops.push({t:'profile.save',profile:{waterTarget:w.target}});told.target=w.target;keep()}
  if(ops.length)quiet(...ops);
}
// shared data → Morrow. Dishes go before leftovers: a portion of a dish that Morrow does not know yet would count as cooked
function hand(){
  const {more}=HOST;if(!more.days||more.wait)return;
  if(Object.keys(more.days).length)for(const x of Object.values(st().plan).sort((a,b)=>(a.kind==='left')-(b.kind==='left')))if(x.want)once('plan'+x.id+x.up,async()=>{
    const {want,at,up,id,...row}=x;
    try{await HOST.ask('plan',{...row,up})}catch(e){if(e.code!=='refused')throw e;App.toast(e.say||'Meal planning did not take this change over.');quiet({t:'plan.drop',planId:id});hear()}
  });
  const w=more.water;if(!w)return;
  for(const x of w.list)if(st().tomb[x.id]&&!st().water[x.id])once('drop'+x.id,()=>HOST.ask('water',{drop:x.id}));
  const old=KN.addDays(App.today(),-31);
  for(const x of Object.values(st().water))if(!x.m&&x.d>=old)once('glass'+x.id,async()=>{await HOST.ask('water',{id:x.id,d:x.d,at:x.at,ml:x.ml});quiet({t:'water.known',ids:[x.id]})});
  const t=st().profile.waterTarget;if(t&&t!==w.target&&told.target===w.target)once('target'+t,async()=>{await HOST.ask('water',{target:t})});
}
Plan.start=()=>{hear();hand();Store.on(hand)};
Plan.said=()=>{hear();hand()};
})();

// Week: plain facts about what was logged, cooked, spent and thrown away.
(function(){'use strict';
const {h,sheet,run,Views,go}=App;
const {btn,ib,row,panel,label,field,input}=P;
let mon=null;
// nothing recorded is not the same as zero
const NOREC=()=>h('span',{class:'fig soft'},'nothing recorded');
Views.week={
  render(){
    const m=mon||KN.monday(App.today()),now=KN.monday(App.today()),end=KN.addDays(m,6),w=KN.week(P.st(),m),days=KN.days(P.st(),m,end),pr=P.prof();
    const go=n=>{mon=KN.addDays(m,n);App.redraw()};
    const near=m===now?'This week':m===KN.addDays(now,-7)?'Last week':null;
    const range=`${P.D(m,{day:'numeric',month:m.slice(5,7)===end.slice(5,7)?undefined:'short'})}–${P.dshort(end)}`;
    const max=Math.max(1,...days.map(x=>x.sum.kcal.v||0)),show=P.track()!=='none';
    const bars=h('div',{class:'days'},days.map(x=>{
      const v=x.sum.kcal.v,i=h('i',{class:P.partial(x.sum.kcal)?'part':null});if(v)i.style.height=Math.round(v/max*100)+'%';
      return h('a',{href:'#today','aria-label':`${P.dweek(x.d)}: ${x.logged?v===null?'logged, values unknown':(P.partial(x.sum.kcal)?'at least ':'')+P.nval('kcal',v)+' kcal':'nothing logged'}`,onclick:()=>{App.date=x.d===App.today()?null:x.d}},
        show&&h('b',null,v?P.nval('kcal',v):'–'),show&&h('span',{class:'bar'},v?i:null),h('small',null,P.D(x.d,{weekday:'short'}),!show&&h('br'),!show&&(x.logged?'logged':'–')))}));
    const buys=Object.values(P.st().buys).filter(b=>b.d>=m&&b.d<=end&&!b.reversed&&!b.excluded),daysShopped=new Set(buys.map(b=>b.d)).size;
    const receipts=new Set(buys.filter(b=>b.receiptId||b.rid).map(b=>b.receiptId||b.rid)).size,manual=buys.filter(b=>!b.receiptId&&!b.rid).length;
    const goal=P.num(pr.cookPerWeek),budget=P.num(pr.budget),plan=P.num(pr.trips),anyPart=days.some(x=>P.partial(x.sum.kcal));
    const byShop=new Map();for(const b of buys){const g=byShop.get(b.store||'Shop not given')||{cents:0,priced:0,missing:0};if(b.cents===null)g.missing++;else{g.cents+=b.cents;g.priced++}byShop.set(b.store||'Shop not given',g)}
    const priced=buys.filter(b=>b.cents!==null).length;
    const keys=P.track()==='all'?KN.NKEYS:P.MACROS,f=(v,u)=>P.fig(v,u);
    return{title:'Week',body:[h('div',{class:'weeksw'},ib('left','Week before',()=>go(-7),{key:'wp'}),h('h2',null,near?`${near}, `:'',range),ib('right','Week after',()=>go(7),{key:'wn',disabled:m>=now})),
      h('div',{class:'cols c3'},
        h('div',{class:'stack'},panel({title:show?'kcal per day':'Logged days'},bars,anyPart&&show&&h('p',{class:'pfoot'},'Striped: at least this much, some values are unknown.')),
          ),
        w.loggedDays&&show?panel({title:`Average of ${w.loggedDays} logged ${P.plural(w.loggedDays,'day')}`},h('div',{class:'pbody'},label([{sum:w.avg}],{keys,unknown:'–',targets:pr.targets}),h('p',{class:'note'},P.gaps(w.avg,'entry')))):panel({title:'Average'},h('div',{class:'pbody'},h('p',{class:'soft'},w.loggedDays?`${w.loggedDays} ${P.plural(w.loggedDays,'day')} logged`:'Nothing logged this week'))),
        h('div',{class:'stack'},
          panel({title:'Cooking and shopping'},
            row({title:'Cooked',sub:goal?`Your own number is ${goal}`:null,fig:w.cooked?f(w.cooked,P.plural(w.cooked,'time')):NOREC()}),
            row({title:'Spent',sub:[budget&&`Your budget is ${P.eur(budget*100)}`,w.buysWithoutPrice&&priced?`Known spend; ${w.buysWithoutPrice} ${P.plural(w.buysWithoutPrice,'price')} missing`:w.buysWithoutPrice&&`${w.buysWithoutPrice} ${P.plural(w.buysWithoutPrice,'price')} missing`].filter(Boolean).join('. ')||null,
              fig:!buys.length?NOREC():priced?P.fig(P.eur(w.spentCents)):h('span',{class:'fig soft'},'Unknown'),
              ...(buys.length&&{onclick:()=>buysSheet(m,end),key:'spent'})}),
            w.buysWithoutPrice>0&&row({title:'Prices missing',fig:f(w.buysWithoutPrice,P.plural(w.buysWithoutPrice,'purchase')),
              onclick:()=>buysSheet(m,end,null,true),key:'missing-prices'}),
            byShop.size>1&&[...byShop].map(([k,g])=>row({title:k,sub:g.missing&&`${g.missing} ${P.plural(g.missing,'price')} missing`,
              fig:g.priced?P.fig(P.eur(g.cents)):h('span',{class:'fig soft'},'Unknown'),onclick:()=>buysSheet(m,end,k),key:'shop-'+k})),
            row({title:'Days shopped',sub:plan?`Your own number is ${plan}`:null,fig:daysShopped?f(daysShopped,P.plural(daysShopped,'day')):NOREC()}),
            row({title:'Receipts',sub:manual?`${manual} manual ${P.plural(manual,'purchase')} without a receipt ID`:null,fig:receipts?f(receipts,P.plural(receipts,'receipt')):NOREC(),
              ...(receipts&&{onclick:()=>go('#receipt/history'),key:'receipts'})}),
            manual>0&&row({title:'Manual purchases · not in receipts',fig:f(manual,P.plural(manual,'purchase')),onclick:()=>buysSheet(m,end,null,false,true),key:'manual-buys'})),
          panel({title:'Thrown away'},w.wasted.length?w.wasted.map(x=>row({title:x.name,sub:P.dweek(x.d),fig:P.qfig(x.q,x.u)})):h('div',{class:'pbody'},h('p',{class:'soft'},'Nothing recorded'))))) ]};
  },
  leave(){mon=null}
};
// ---- purchases: only the spending is corrected here, the stock is corrected in the pantry ----
const NONE='Shop not given';
function buysSheet(from,to,shop,missingOnly=false,manualOnly=false){
  const s=sheet({title:shop||'Spent',tall:true});
  const list=()=>Object.values(P.st().buys).filter(b=>b.d>=from&&b.d<=to&&!b.reversed&&!b.excluded&&(!shop||(b.store||NONE)===shop)
    &&(!missingOnly||b.cents===null)&&(!manualOnly||!b.receiptId&&!b.rid));
  const off=Store.on(()=>{if(!s.open)return off();if(list().length)show();else{off();s.close()}});
  function show(){
    const rows=list().sort((a,b)=>b.d.localeCompare(a.d)||a.at-b.at),receipts=new Map(),manual=[];
    for(const b of rows){const id=b.receiptId||b.rid;if(!id){manual.push(b);continue}receipts.set(id,[...(receipts.get(id)||[]),b])}
    const y=s.box.querySelector('.sbody').scrollTop;
    const total=rows.filter(b=>b.cents!==null).reduce((a,b)=>a+b.cents,0),missing=rows.filter(b=>b.cents===null).length;
    s.title(shop||'Spent',rows.some(b=>b.cents!==null)?`Known ${P.eur(total)}${missing?` · ${missing} prices missing`:''}`:rows.length?'Unknown':'');
    s.body(h('div',{class:'stack'},[...receipts].map(([id,l])=>h('section',{class:'sect'},
      h('h3',null,`${P.dweek(l[0].d)}, ${l[0].store||NONE}`),
      h('div',{class:'rows'},l.map(b=>row({title:b.name,sub:b.q?P.qty(b.q,b.u):null,fig:b.cents==null?h('span',{class:'fig soft'},'no price'):P.fig(P.eur(b.cents)),onclick:()=>buySheet(b.id),key:'b-'+b.id}))))),
      manual.length&&h('section',{class:'sect'},h('h3',null,'Manual purchases · not in receipts'),
        h('div',{class:'rows'},manual.map(b=>row({title:b.name,sub:[P.dweek(b.d),b.q&&P.qty(b.q,b.u)].filter(Boolean).join(' · '),
          fig:b.cents==null?h('span',{class:'fig soft'},'no price'):P.fig(P.eur(b.cents)),onclick:()=>buySheet(b.id),key:'b-'+b.id}))))));
    s.box.querySelector('.sbody').scrollTop=y;
  }
  show();
}
function buySheet(id){
  const b=P.st().buys[id];if(!b)return;
  const s=sheet({title:'Purchase',sub:b.q?P.qty(b.q,b.u):null}),name=input({value:b.name}),shop=input({value:b.store||'',autocapitalize:'words'}),day=input({type:'date',value:b.d});
  const price=P.numIn(b.cents==null?null:b.cents/100,'€',{'aria-label':'Price in euros',inputmode:b.cents<0?'text':'decimal'});
  s.body(h('div',{class:'stack'},field('Name',name),h('div',{class:'two'},field('Price',price),field('Day',day)),field('Shop',shop),
    h('p',{class:'note'},'This changes spending only. The pantry amount stays as it is.'),
    h('div',{class:'btns'},btn('Remove from spending only',()=>{if(run({t:'buy.del',buyId:id},{say:b.name+' removed from spending only',sheet:s}))s.close()},'red'))));
  s.foot(btn('Save changes',()=>{
    const t=price.input.value.trim(),neg=/^[-−–]/.test(t),v=t?KN.parseNum(t.replace(/^[-−–]\s*/,'')):null;
    if(!name.value.trim())return s.error('Enter a name.');
    if(t&&v===null)return s.error('Enter the price like 2,49, or leave it empty.');
    if(!day.value)return s.error('Choose the day.');
    if(run({t:'buy.edit',buyId:id,name:name.value.trim(),store:shop.value.trim()||null,d:day.value,cents:v===null?null:Math.round(v*100)*(neg?-1:1)},{say:'Saved',sheet:s}))s.close();
  },'main'));
}
})();

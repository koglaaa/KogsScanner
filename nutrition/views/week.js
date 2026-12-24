// Week: plain facts about what was logged, cooked, spent and thrown away.
(function(){'use strict';
const {h,Views}=App;
const {ib,row,panel,label}=P;
let mon=null;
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
    const buys=Object.values(P.st().buys).filter(b=>b.d>=m&&b.d<=end),trips=new Set(buys.map(b=>b.d)).size;
    const goal=P.num(pr.cookPerWeek),budget=P.num(pr.budget),plan=P.num(pr.trips),anyPart=days.some(x=>P.partial(x.sum.kcal));
    const byShop=new Map();for(const b of buys)byShop.set(b.store||'Shop not given',(byShop.get(b.store||'Shop not given')||0)+(b.cents||0));
    const keys=P.track()==='all'?KN.NKEYS:P.MACROS,f=(v,u)=>P.fig(v,u);
    return{title:'Week',body:[h('div',{class:'weeksw'},ib('left','Week before',()=>go(-7),{key:'wp'}),h('h2',null,near?`${near}, `:'',range),ib('right','Week after',()=>go(7),{key:'wn',disabled:m>=now})),
      h('div',{class:'cols c3'},
        h('div',{class:'stack'},panel({title:show?'kcal per day':'Logged days'},bars,anyPart&&show&&h('p',{class:'pfoot'},'Striped: at least this much, some values are unknown.')),
          ),
        w.loggedDays&&show?panel({title:`Average of ${w.loggedDays} logged ${P.plural(w.loggedDays,'day')}`},h('div',{class:'pbody'},label([{sum:w.avg}],{keys,unknown:'–',targets:pr.targets}),h('p',{class:'note'},P.gaps(w.avg,'entry')))):panel({title:'Average'},h('div',{class:'pbody'},h('p',{class:'soft'},w.loggedDays?`${w.loggedDays} ${P.plural(w.loggedDays,'day')} logged`:'Nothing logged this week'))),
        h('div',{class:'stack'},
          panel({title:'Kitchen and shop'},
            row({title:'Cooked',sub:goal?`Your own number is ${goal}`:null,fig:f(w.cooked,P.plural(w.cooked,'time'))}),
            row({title:'Spent',sub:[budget&&`Your budget is ${P.eur(budget*100)}`,w.buysWithoutPrice&&`${w.buysWithoutPrice} ${P.plural(w.buysWithoutPrice,'purchase')} without a price`].filter(Boolean).join('. ')||null,fig:P.fig(P.eur(w.spentCents))}),
            byShop.size>1&&[...byShop].map(([k,c])=>row({title:k,fig:P.fig(P.eur(c))})),
            row({title:'Shopping trips',sub:plan?`Your own number is ${plan}`:null,fig:f(trips,P.plural(trips,'day'))})),
          panel({title:'Thrown away'},w.wasted.length?w.wasted.map(x=>row({title:x.name,sub:P.dweek(x.d),fig:P.qfig(x.q,x.u)})):h('div',{class:'pbody'},h('p',{class:'soft'},'Nothing recorded'))))) ]};
  },
  leave(){mon=null}
};
})();

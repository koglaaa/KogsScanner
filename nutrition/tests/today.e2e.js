// Today and the week on the phone. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/today.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world}=require('./devices.js');
const LONG='Scrambled eggs, chicken ham, cottage cheese and toast with extra chives and roasted tomatoes';
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  const ok=t=>console.log('ok   '+t);
  const fits=async(p,what)=>{const r=await p.evaluate(()=>{const b=document.querySelector('.pt'),m=[...document.querySelectorAll('.pt-meal')],nav=document.querySelector('#nav').getBoundingClientRect();
    return{over:b.scrollHeight-b.clientHeight,page:document.documentElement.scrollHeight-innerHeight,low:m.at(-1).getBoundingClientRect().bottom-nav.top,h:m.map(x=>Math.round(x.getBoundingClientRect().height))}});
    assert.ok(r.over<=1&&r.page<=1&&r.low<=0&&r.h.length===4&&Math.min(...r.h)>=47.5,what+' '+JSON.stringify(r))};
  const clean=async(p,what)=>assert.deepEqual(await p.faults(),[],what);
  const key=(p,k)=>p.click(`[data-k="${k}"]`);
  // an action stands in the first list or behind "More options", whichever fits the meal
  const act=async(p,k)=>{if(!await p.locator(`.sheet [data-k="${k}"]`).count())await key(p,'pt-more');await key(p,k)};
  const sheetText=p=>p.locator('.sheet').last().innerText();
  const closeSheet=p=>p.keyboard.press('Escape');
  const slot=(p,d,m)=>p.evaluate(([d,m])=>Plan.at(d,m),[d,m]);
  try{
    const p=await w.device('phone',{width:393,height:670,example:true});
    const today=await p.evaluate(()=>App.today()),next=await p.evaluate(()=>KN.addDays(App.today(),1));
    // all four planned, with a long name: the hardest case
    await p.evaluate(LONG=>{const d=App.today(),r=Object.values(Store.state.recipes);
      for(const e of Object.values(Store.state.diary).filter(e=>e.d===d))App.run({t:'diary.del',entryId:e.id});
      App.run({t:'recipe.save',recipe:{...Store.state.recipes['pv-pancakes'],name:LONG}});
      App.run({t:'plan.set',d,meal:'breakfast',kind:'cook',recipeId:'pv-pancakes',portions:1,time:'08:00'});
      App.run({t:'plan.set',d,meal:'lunch',kind:'left',recipeId:'pv-chilli',name:'Turkey chilli con carne',portions:1,time:'12:30'});
      App.run({t:'plan.set',d,meal:'snack',kind:'cook',recipeId:'pv-shake',portions:1,time:'16:00'})},LONG);
    await p.waitForTimeout(7100);assert.equal((await slot(p,today,'snack')).t,'16:00');await p.shot('today');
    await fits(p,'393×670 planned');await clean(p,'today');ok('393×670 with the note bar fits, four meals planned');
    for(const [width,height] of [[375,667],[390,844],[430,932]]){await p.setViewportSize({width,height});await p.waitForTimeout(100);await fits(p,`${width}×${height}`);await clean(p,`${width}`);await p.shot(`today-${width}`)}
    await p.setViewportSize({width:393,height:670});ok('fits 375×667, 390×844, 430×932');

    // water
    const ml=()=>p.evaluate(()=>Plan.water(App.today()).ml),before=await ml();
    await key(p,'pt-w-s');assert.equal(await ml(),before+250);await key(p,'pt-w-l');assert.equal(await ml(),before+750);await key(p,'pt-undo');assert.equal(await ml(),before+250);
    await key(p,'pt-w-other');await p.locator('.sheet .pt-own input').fill('330');await key(p,'pt-ownadd');assert.equal(await ml(),before+580);await p.shot('water-sheet');
    await p.locator('.sheet .pt-set input').nth(1).fill('200');await key(p,'pt-savew');assert.equal(await p.evaluate(()=>Store.state.profile.glassS),200);ok('water: glasses, undo, own amount, glass size');

    await key(p,'pt-nut');assert.match(await sheetText(p),/Planned/);await p.shot('nutrition-sheet');await clean(p,'nutrition sheet');await closeSheet(p);
    if(await p.locator('[data-k="pt-notes"]').count()){await key(p,'pt-notes');await p.shot('notes');await closeSheet(p)}ok('nutrition and notes sheets');

    // missing ingredients go to Shopping once
    const shop=()=>p.evaluate(()=>Object.values(Store.state.shop).filter(i=>!i.bought).length);
    await key(p,'m-dinner');await p.shot('dinner-actions');await clean(p,'actions');await closeSheet(p);
    if(await p.locator('[data-k="m-dinner-miss"]').count()){await key(p,'m-dinner-miss');await p.shot('missing');const n=await shop();
      if(await p.locator('.sheet button[data-k="pt-shop"]').count()){await key(p,'pt-shop');assert.ok(await shop()>n)}else await closeSheet(p)}
    ok('missing ingredients');

    // leftovers logged once, one portion from the pantry
    const stock=()=>p.evaluate(()=>KN.stock(Store.state,App.today()).filter(s=>s.lot.recipeId==='pv-chilli').reduce((a,s)=>a+s.q,0)),had=await stock();
    await key(p,'m-lunch');await key(p,'pt-first');assert.equal(await stock(),had-1);
    assert.equal(await p.evaluate(d=>KN.day(Store.state,d).meals.lunch.length,today),1);assert.equal(await p.locator('.pt-meal.s-eaten').count()>0,true);ok('log as eaten takes one cooked portion');

    // two entries in one meal stay reachable
    await p.evaluate(d=>App.run({t:'diary.add',d,meal:'lunch',name:'Coffee',n:{kcal:5}}),today);await key(p,'m-lunch');assert.match(await sheetText(p),/Coffee/);await p.shot('many');await closeSheet(p);ok('several entries in a sheet');

    // skip and back, eating out
    await key(p,'m-snack');await key(p,'pt-more');await p.shot('more');await key(p,'pt-skip');assert.equal((await slot(p,today,'snack')).kind,'none');
    await p.shot('skipped');await fits(p,'skipped');await key(p,'m-snack');await key(p,'pt-first');assert.equal((await slot(p,today,'snack')).kind,'empty');
    await key(p,'m-snack');await key(p,'pt-out');await p.locator('.sheet input').fill('Café by the lake');await p.locator('.sheet .sfoot .btn').click();assert.equal((await slot(p,today,'snack')).kind,'out');assert.equal((await slot(p,today,'snack')).t,'16:00');ok('skip, undo skip, eating out');
    await fits(p,'after changes');await p.shot('today-after');

    // another day
    await key(p,'next');assert.equal(await p.locator('.pt-water').count(),0);assert.equal(await p.locator('.pt-prep').count(),1);await fits(p,'tomorrow');await clean(p,'tomorrow');await p.shot('tomorrow');
    await key(p,'prev');await key(p,'prev');await fits(p,'yesterday');await clean(p,'yesterday');await p.shot('yesterday');await key(p,'next');ok('tomorrow without water, yesterday as logged');

    // the week
    await key(p,'week');await p.waitForSelector('.pw-day');assert.equal(await p.locator('.pw-day').count(),7);await clean(p,'week');await p.shot('week');
    await p.screenshot({path:process.argv[2]?process.argv[2]+'/week-full.png':'/tmp/week-full.png',fullPage:true});
    const d2=await p.evaluate(()=>KN.addDays(App.today(),2)),dinner=await slot(p,next,'dinner'),other=await slot(p,d2,'dinner');
    await key(p,`pw-${next}-dinner`);await act(p,'pt-move');await key(p,`pt-to-${d2}`);await p.shot('move');await key(p,'pt-domove');
    assert.equal((await slot(p,d2,'dinner')).name,dinner.name);assert.equal((await slot(p,next,'dinner')).name,other.name);ok('move swaps two meals');
    await key(p,`pw-${next}-dinner`);await key(p,'pt-replace');await p.locator('.sheet input[type=search]').fill('salmon');await p.shot('picker');await clean(p,'picker');
    await p.locator('.sheet .rows .tap').first().click();assert.match((await slot(p,next,'dinner')).name,/salmon/i);ok('replace with a searched recipe');
    await key(p,`pw-${next}-dinner`);await act(p,'pt-portions');
    await p.locator('.sheet .stepper button').last().click();const n=(await slot(p,next,'dinner')).portions;await p.locator('.sheet .sfoot .btn').click();assert.equal((await slot(p,next,'dinner')).portions,n+1);ok('change portions');
    await key(p,`pw-${next}-lunch`);await act(p,'pt-left');
    await p.shot('leftovers');await p.locator('.sheet .rows .tap').first().click();assert.equal((await slot(p,next,'lunch')).kind,'left');ok('leftovers assigned');
    await key(p,'pw-prep');await p.shot('prep');await closeSheet(p);
    if(await p.locator('[data-k="pw-add"]').count()){const s=await shop();await key(p,'pw-add');assert.ok(await shop()>=s);assert.equal(await p.locator('[data-k="pw-add"]').count(),0)}ok('preparation and shopping for the week');
    await key(p,'pw-back');await p.waitForSelector('.pt');assert.deepEqual(p.errors,[]);

    const e=await w.device('empty',{width:393,height:670,sync:false,sheet:false});await fits(e,'empty');await clean(e,'empty');await e.shot('today');
    await e.go('#today/week');await e.waitForSelector('.pw-day');await clean(e,'empty week');await e.shot('week');assert.deepEqual(e.errors,[]);ok('empty');
    const dk=await w.device('dark',{width:393,height:670,example:true,dark:true});await fits(dk,'dark');await dk.shot('today');await dk.go('#today/week');await dk.waitForSelector('.pw-day');await dk.shot('week');assert.deepEqual(dk.errors,[]);ok('dark');
    const desk=await w.device('desk',{width:1280,height:800,example:true});assert.equal(await desk.locator('.ov').count(),1);assert.equal(await desk.locator('.pt').count(),0);assert.deepEqual(desk.errors,[]);ok('wide window keeps the overview');
  }catch(err){code=1;console.log('FAIL',err.message)}
  await w.close();process.exit(code);
})();

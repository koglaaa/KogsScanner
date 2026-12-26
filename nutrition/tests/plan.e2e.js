// "Plan my meals" on the phone. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/plan.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;const ok=t=>console.log('ok   '+t);
  const key=(p,k)=>p.click(`[data-k="${k}"]`),clean=async(p,what)=>assert.deepEqual(await p.faults(),[],what);
  try{
    const p=await w.device('plan',{width:393,height:760,example:true}),planned=()=>p.evaluate(()=>Object.values(Store.state.plan).filter(x=>x.want&&x.kind!=='empty').map(x=>[x.slot,x.kind,x.portions,x.batch,x.name]));
    // a free week to plan: the example has one until Sunday only
    await p.evaluate(()=>{const from=KN.addDays(KN.monday(App.today()),7);App.run(Object.values(Store.state.plan).filter(x=>x.meal&&x.d>=from&&!(x.d===from&&x.meal==='breakfast')).map(x=>({t:'plan.set',d:x.d,meal:x.meal,kind:'empty'})))});
    const base=(await planned()).length,mon=await p.evaluate(()=>KN.addDays(KN.monday(App.today()),7));
    await p.go('#today/week');await key(p,'pw-plan');if(await p.locator(`[data-k="pl-w-${mon}"]`).count())await key(p,'pl-w-'+mon);
    await p.shot('1-pick');await clean(p,'pick');
    await key(p,'pl-auto');assert.match(await p.locator('#toast').innerText(),/first/);
    await key(p,'pl-m-dinner');await key(p,'pl-m-lunch');await key(p,'pl-m-breakfast');await p.shot('1-picked');
    const chosen=await p.evaluate(()=>+document.querySelector('.pl-hint p').textContent.match(/\d+/)[0]);assert.ok(chosen>=20,'chosen '+chosen);
    await key(p,'pl-auto');await p.shot('2-draft');await clean(p,'draft');assert.match(await p.locator('.pl-bar').innerText(),new RegExp(`${chosen} of ${chosen}`));assert.equal((await planned()).length,base);ok('Plan for me fills every chosen meal and saves nothing');

    // change one, undo, redo, keep and suggest again
    const slot=mon+'.dinner',name=k=>p.locator(`[data-k="pl-s-${k}"] b`).innerText(),was=await name(slot);
    await key(p,'pl-s-'+slot);await p.shot('2-menu');await clean(p,'menu');await key(p,'pl-other');const now=await name(slot);assert.notEqual(now,was);
    await key(p,'pl-undo');assert.equal(await name(slot),was);await key(p,'pl-redo');assert.equal(await name(slot),now);
    await key(p,'pl-k-'+slot);await key(p,'pl-again');assert.equal(await name(slot),now);ok('another suggestion, undo, redo, keep');
    const wed=await p.evaluate(m=>KN.addDays(m,2),mon);
    await key(p,'pl-s-'+wed+'.lunch');await key(p,'pl-choose');await p.shot('2-choose');await clean(p,'choose');await key(p,'pl-given');assert.equal(await name(wed+'.lunch'),'Food provided');
    await key(p,'pl-s-'+wed+'.breakfast');await key(p,'pl-choose');await p.fill('[data-k="pl-search"]','banana');await key(p,'pl-q-Banana');assert.equal(await name(wed+'.breakfast'),'Banana');
    await key(p,'pl-s-'+wed+'.dinner');await key(p,'pl-move');await p.shot('2-swap');await p.keyboard.press('Escape');
    await key(p,'pl-s-'+wed+'.dinner');await key(p,'pl-clear');assert.match(await p.locator('.pl-bar').innerText(),new RegExp(`${chosen}`));ok('food provided, single food, leave open');

    // the draft survives leaving the page
    await p.go('#today');await p.go('#today/plan');assert.equal(await name(slot),now);
    await key(p,'pl-review');await p.shot('3-review');await clean(p,'review');const shop=()=>p.evaluate(()=>Object.values(Store.state.shop).filter(i=>!i.bought).length),had=await shop();
    await key(p,'pl-save');const saved=await planned();assert.ok(saved.length>=base+chosen-3,'saved '+saved.length);assert.ok(await shop()>had);
    const left=saved.find(x=>x[1]==='left'&&/^kn-/.test(x[3])),cook=saved.find(x=>x[1]==='cook'&&x[3]===left[3]);assert.ok(cook[2]>=2,'portions '+cook);
    await p.shot('4-saved');await clean(p,'saved');ok('saved in the plan with leftovers in one batch, missing on Shopping');
    await p.click('#toast button');assert.equal((await planned()).length,base);assert.equal(await shop(),had);ok('taken back in one step');

    // guided and by hand
    await p.evaluate(()=>{location.hash='#today/plan'});await key(p,'pl-back');await key(p,'pl-none');await key(p,'pl-m-dinner');await key(p,'pl-guided');
    await p.shot('5-question');await key(p,'pl-o-quick');await key(p,'pl-next');await key(p,'pl-o-much');await key(p,'pl-next');await key(p,'pl-next');await p.shot('5-use');await clean(p,'question');await key(p,'pl-next');
    assert.match(await p.locator('.pl-bar').innerText(),/7 of 7/);assert.ok(await p.evaluate(()=>/Leftovers from/.test(document.querySelector('#main').innerText)));ok('Plan with me');
    await key(p,'pl-back');await key(p,'pl-none');await key(p,'pl-c-'+slot);await key(p,'pl-self');await key(p,'pl-a-'+slot);await p.locator('.sheet [data-k^="pl-r-"]').first().click();assert.match(await p.locator('.pl-bar').innerText(),/1 of 1/);ok('I’ll plan myself');
    await p.setViewportSize({width:360,height:640});await clean(p,'360');await p.shot('6-small');
    assert.deepEqual(p.errors,[]);
  }catch(e){code=1;console.log('FAIL',e.message.split('\n').slice(0,6).join('\n'));for(const c of w.browser.contexts())for(const p of c.pages())await p.screenshot({path:'/tmp/s/fail.png'}),console.log(p.errors)}
  await w.close();process.exit(code);
})();

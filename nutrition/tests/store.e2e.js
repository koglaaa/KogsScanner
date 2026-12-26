// Shopping and Pantry on the phone. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/store.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world,until}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  const step=t=>console.log('ok   '+t),faults=async(p,where)=>assert.deepEqual(await p.faults(),[],where);
  const lines=p=>p.evaluate(()=>Object.values(Store.state.shop).filter(i=>!i.bought).map(i=>`${i.name}|${i.q}|${i.u}`));
  const add=async(p,text)=>{await p.fill('.ps-add input',text);await p.press('.ps-add input','Enter')};
  try{
    const p=await w.device('demo',{example:true,width:393,height:670,hash:'#shopping'});
    await p.waitForSelector('.ps-row');await faults(p,'shopping');await p.shot('shopping');
    await add(p,'2l Buttermilk, 6 Eier, 2x Mozzarella, 1 Packung Küchenrolle');
    let l=await lines(p);for(const x of ['Buttermilk|2|l','Eier|6|pc','Mozzarella|2|pc','Küchenrolle|1|pack'])assert.ok(l.includes(x),x+' in '+l);
    const n=l.length;await add(p,'6 Eier');l=await lines(p);assert.equal(l.length,n);assert.ok(l.includes('Eier|12|pc'));step('quick add, several at once, the same again raises the amount');
    await p.fill('.ps-add input','500g Sal');await p.waitForSelector('.ps-sugg button');await p.shot('suggest');await faults(p,'suggestions');
    await p.click('.ps-sugg button >> text=Salmon');assert.ok((await lines(p)).includes('Salmon|1.1|kg')||(await lines(p)).includes('Salmon|1100|g'),'raised salmon '+await lines(p));
    assert.equal(await p.inputValue('.ps-add input'),'');step('a suggestion takes the typed amount');
    // many ticks on a list of 60
    await p.evaluate(()=>{const n=60-Object.values(Store.state.shop).filter(i=>!i.bought).length;if(n>0)App.run({t:'shop.add',items:Array.from({length:n},(_,i)=>({name:'Extra thing '+i,q:1,u:'pc'}))},{})});
    assert.equal(await p.locator('.ps-row').count(),60);
    await p.evaluate(()=>scrollTo(0,500));await p.waitForTimeout(100);
    const before=await p.evaluate(()=>{window.kept=[...document.querySelectorAll('.ps-row')];return scrollY});
    const ms=await p.evaluate(async()=>{const out=[],boxes=[...document.querySelectorAll('.ps-row:not(.done) input')].slice(5,17);
      for(const c of boxes){const t=performance.now();c.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));out.push(performance.now()-t)}return out});
    ms.sort((a,b)=>a-b);assert.equal(await p.evaluate(()=>scrollY),before);
    assert.ok(await p.evaluate(()=>window.kept.every((r,i)=>document.querySelectorAll('.ps-row')[i]===r)),'no row was rebuilt or moved');
    assert.ok(ms.at(-1)<100,'slowest '+ms.at(-1));step(`12 ticks on 60 items, to the next frame: median ${Math.round(ms[6])} ms, slowest ${Math.round(ms.at(-1))} ms`);
    await p.waitForTimeout(3100);assert.equal(await p.evaluate(()=>scrollY),before);step('ticked rows sink after a moment, the page keeps its place');
    await p.shot('ticked');await faults(p,'ticked');
    await p.evaluate(()=>scrollTo(0,9e6));await p.waitForTimeout(150);await p.shot('bottom');
    const clear=await p.evaluate(()=>{const last=[...document.querySelector('#main .stack').querySelectorAll('.panel')].at(-1).getBoundingClientRect(),bar=document.querySelector('.ps-bar').getBoundingClientRect(),scan=document.querySelector('#nav a.scan .ico').getBoundingClientRect();return{last:bar.top-last.bottom,scan:scan.top-5-bar.bottom}});
    assert.ok(clear.last>=0&&clear.scan>=0,JSON.stringify(clear));step('the bar covers neither the last row nor the Scan button');
    await p.evaluate(()=>scrollTo(0,0));await p.click('[data-k=f-own]');await p.shot('manual');await p.click('[data-k=f-today]');await p.shot('today');await p.click('[data-k=f-all]');
    await p.click('.ps-name >> text=Spinach');await p.waitForSelector('.ps-facts');await p.shot('detail');await faults(p,'detail');await p.click('.sheet [aria-label=Close]');
    // finish: actual amount and a price, then everything is in the pantry
    const count=await p.evaluate(()=>[Object.values(Store.state.shop).filter(i=>i.checked&&!i.bought).length,Object.keys(Store.state.lots).length,Object.keys(Store.state.buys).length]);
    await p.click('.ps-bar');await p.waitForSelector('.ps-buy');await p.shot('finish');await faults(p,'finish');
    await p.locator('.ps-buy input').nth(1).fill('2,49');await p.click('[data-k=mv]');
    const after=await p.evaluate(()=>[Object.values(Store.state.shop).filter(i=>i.checked&&!i.bought).length,Object.keys(Store.state.lots).length,Object.keys(Store.state.buys).length,Object.values(Store.state.buys).some(b=>b.cents===249)]);
    assert.deepEqual(after,[0,count[1]+count[0],count[2]+count[0],true]);assert.ok(await p.locator('.ps-bar').isHidden());await p.shot('bought');step(`finish shopping moved ${count[0]} to the pantry with a price`);
    // shopping mode survives a reload
    await p.click('[data-k=mode]');await p.waitForSelector('.ps-mode .ps-row');await p.shot('mode');await faults(p,'mode');
    const cat=p.locator('.ps-mode .ps-group').first(),boxes=cat.locator('input');for(let i=0,k=await boxes.count();i<k;i++)await boxes.nth(i).click();
    await until(async()=>await cat.locator('.ps-cat').getAttribute('aria-expanded')==='false','a finished category closes');await p.shot('mode-closed');
    await p.evaluate(()=>{App.save('shop-mode',{on:true,closed:{}})});
    await p.click('[data-k=m-x]');assert.equal(await p.locator('.ps-mode').count(),0);step('shopping mode: large rows, a finished category closes, one tap to leave');

    // ---- pantry ----
    await p.go('#pantry');await p.waitForSelector('.pp-row');await p.shot('pantry');await faults(p,'pantry');
    const n4=await p.$$eval('.pp-tile b',l=>l.map(e=>+e.textContent));assert.ok(n4[0]>20&&n4[1]>0&&n4[3]>0,'counters '+n4);
    await p.click('.pp-tile.t-soon');assert.equal(await p.locator('.pp-row').count(),n4[1]);await p.shot('soon');await faults(p,'soon');
    await p.click('[data-k^=a-]');await p.shot('assign');await p.click('.sheet .act >> nth=3');step('use it up: a recipe goes into the plan');
    await p.click('.pp-open >> text=Cream cheese');await p.click('[data-k=find]');await p.waitForSelector('.pp-found .pp-recipe');await p.shot('product-recipes');await faults(p,'recipes of a product');await p.click('.sheet [aria-label=Close]');step('a product finds its recipes');
    await p.click('.pp-tile.t-low');assert.equal(await p.locator('.pp-row').count(),n4[3]);await p.shot('low');await faults(p,'low');
    const had=(await lines(p)).length;await p.click('[data-k=review]');await p.shot('low-review');await p.click('.sheet [data-k=add]');
    const now=(await lines(p)).length;assert.ok(now>had);assert.equal(await p.locator('[data-k=review]').count(),0);assert.equal(await p.locator('.pp-row .btn').count(),0);step('running low goes to Shopping once');
    await p.click('.pp-tile.t-all');await p.click('.pp-places input >> nth=2');await p.shot('freezer');await p.click('.pp-places input >> nth=0');
    await p.fill('[data-k=q]','spina');await p.click('.pp-open >> nth=0');await p.waitForSelector('.pp-facts');await p.shot('product');await faults(p,'product');
    const id=await p.evaluate(()=>Stock.data().find(s=>/spinach/i.test(s.lot.name)).lot.id);
    
    await p.click('[data-k=all]');assert.equal(await p.evaluate(id=>KN.lotQty(Store.state,id),id),0);await p.click('.toast button');assert.ok(await p.evaluate(id=>KN.lotQty(Store.state,id),id)>0);step('use all, and Undo');
    assert.equal(await p.inputValue('[data-k=q]'),'spina');
    assert.deepEqual(p.errors,[]);

    for(const [width,height] of [[375,667],[390,844],[430,932]]){
      const d=await w.device('s'+width,{example:true,width,height,hash:'#shopping'});await d.waitForSelector('.ps-row');await d.shot('shopping');await faults(d,width+' shopping');
      await d.go('#pantry');await d.waitForSelector('.pp-row');await d.shot('pantry');await faults(d,width+' pantry');assert.deepEqual(d.errors,[])}
    const empty=await w.device('empty',{width:393,height:670,sync:false,sheet:false,hash:'#shopping'});await empty.shot('shopping');await faults(empty,'empty shopping');await empty.go('#pantry');await empty.shot('pantry');await faults(empty,'empty pantry');assert.deepEqual(empty.errors,[]);
    const dark=await w.device('dark',{example:true,dark:true,width:393,height:670,hash:'#shopping'});await dark.waitForSelector('.ps-row');await dark.locator('.ps-tick input').first().click();await dark.shot('shopping');await dark.go('#pantry');await dark.waitForSelector('.pp-row');await dark.shot('pantry');assert.deepEqual(dark.errors,[]);
    // two devices: what comes from the other one changes rows in place and leaves filter, scroll and typing alone
    const a1=await w.device('one',{width:375,height:667,hash:'#shopping'}),b1=await w.device('two',{width:375,height:667,hash:'#shopping'});
    for(const d of [a1,b1])await until(()=>d.evaluate(()=>Syncing.state().s==='ok'),'synced');
    await a1.evaluate(()=>App.run({t:'shop.add',items:Array.from({length:30},(_,i)=>({name:'Thing '+i,q:1,u:'pc'}))},{}));
    await b1.waitForFunction(()=>document.querySelectorAll('.ps-row').length===30);
    await b1.click('[data-k=f-own]');await b1.evaluate(()=>{scrollTo(0,400);window.first=document.querySelector('.ps-row')});
    await a1.evaluate(()=>App.run({t:'shop.check',itemId:Object.values(Store.state.shop).find(i=>i.name==='Thing 20').id,checked:true},{}));
    await b1.waitForSelector('.ps-row.done');
    assert.deepEqual(await b1.evaluate(()=>[scrollY,document.querySelector('.ps-row')===window.first,document.querySelector('[data-k=f-own]').getAttribute('aria-pressed')]),[400,true,'true']);
    await b1.fill('.ps-add input','Half typ');await add(a1,'Lemons');await until(()=>b1.evaluate(()=>Object.values(Store.state.shop).some(i=>i.name==='Lemons')),'arrives');
    assert.equal(await b1.inputValue('.ps-add input'),'Half typ');await a1.shot('header');await b1.shot('remote');await faults(b1,'synced');
    // the basket sheet on one while the other takes something back: it can not be bought by mistake
    await b1.fill('.ps-add input','');await b1.click('.ps-bar');await b1.waitForSelector('.ps-buy');
    await a1.evaluate(()=>App.run({t:'shop.check',itemId:Object.values(Store.state.shop).find(i=>i.name==='Thing 20').id,checked:false},{}));
    await until(async()=>await b1.locator('.ps-buy').count()===0,'the sheet follows');
    // several lines pasted at once
    await a1.evaluate(()=>{const d=new DataTransfer();d.setData('text','Kiwi\nMango');document.querySelector('.ps-add input').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))});
    assert.equal(await a1.inputValue('.ps-add input'),'Kiwi, Mango');assert.deepEqual([...a1.errors,...b1.errors],[]);step('changes from another device keep filter, scroll, rows and what is typed');
    const desk=await w.device('desk',{width:1280,height:800,example:true,hash:'#shopping'});await desk.waitForSelector('.brow');await desk.locator('.brow input').first().click();await desk.waitForSelector('.blist li');await desk.go('#pantry');await desk.waitForSelector('.srow');assert.deepEqual(desk.errors,[]);step('the wide pages are still the wide pages');
  }catch(e){code=1;console.log('FAIL',e)}
  await w.close();process.exit(code);
})();

// Deleting a recipe from its own page. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/delete.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  const step=t=>console.log('ok   '+t);
  try{
    const p=await w.device('demo',{example:true,width:1280,height:800,hash:'#cook'});
    const count=()=>p.evaluate(()=>Object.keys(Store.state.recipes).length),name=()=>p.textContent('.rhead h2'),sheet=p.locator('.sheet');
    await p.waitForSelector('.rhead');const n=await count(),first=await name();await p.shot('recipe');
    await p.click('.rhead [aria-label="Delete recipe"]');await sheet.waitFor();await p.shot('ask');
    await p.click('.sheet >> text=Keep');assert.equal(await count(),n);step('the bin asks first, Keep keeps');
    await p.click('.rcard[aria-current=page]');await p.waitForFunction(()=>location.hash.startsWith('#cook/'));await p.waitForTimeout(100);await p.keyboard.press('Backspace');await sheet.waitFor();
    await p.keyboard.press('Escape');assert.equal(await count(),n);step('Backspace asks, Escape keeps');
    await p.keyboard.press('Backspace');await sheet.waitFor();await p.keyboard.press('Enter');
    await p.waitForFunction(x=>document.querySelector('.rhead h2')?.textContent!==x,first);
    assert.equal(await count(),n-1);assert.equal(await p.locator('.rcard').count(),n-1);step('Enter deletes, the next recipe opens, the list follows');
    await p.click('.toast >> text=Undo');await p.waitForFunction(x=>Object.keys(Store.state.recipes).length===x,n);step('Undo brings it back');
    await p.fill('input[type=search]','a');await p.press('input[type=search]','Backspace');assert.equal(await sheet.count(),0);step('Backspace in the search box only edits the text');
  }catch(e){console.error(e);code=1}
  await w.close();process.exit(code);
})();

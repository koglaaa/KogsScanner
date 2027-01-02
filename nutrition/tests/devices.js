// Real browsers that share one stand-in for Firebase and one for the script of the Google Sheet. Nothing leaves this computer.
//   const w=await world({shots}); const phone=await w.device('phone',{width:393,height:852}); …; await w.close()
// device() → Playwright page with .errors, .state(), .shot(name), .offline(on), .go(hash). options: example, live, sheet (all but example on)
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const {start}=require('./live-server.js'),{server:google}=require('../../sync/fake-google.js');
const ROOT=path.resolve(__dirname,'../..'),SCRIPT='https://script.google.com/macros/s/TEST/exec';
const MIME={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',webp:'image/webp',woff2:'font/woff2',webmanifest:'application/manifest+json'};
async function world({shots,args=[]}={}){
  const files=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
    r.writeHead(200,{'content-type':MIME[path.extname(f).slice(1)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
  await new Promise(ok=>files.listen(0,'localhost',ok));
  const url=`http://localhost:${files.address().port}/nutrition/`,live=await start(),script=google();
  const browser=await chromium.launch({...(process.env.MORROW_BROWSER ? {channel:process.env.MORROW_BROWSER} : {executablePath:'/usr/bin/google-chrome'}),args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',...args]}),open=[];
  const w={url,live,script,browser,googleDown:false,
    async device(name,{width=393,height=852,example=false,sync=true,sheet=true,profile={setup:'skip'},hash='#today',dark=false,sw=false}={}){
      const phone=width<700,ctx=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,bypassCSP:true,serviceWorkers:sw?'allow':'block',reducedMotion:'reduce',colorScheme:dark?'dark':'light',permissions:['camera','clipboard-read','clipboard-write'],timezoneId:'Europe/Vienna',acceptDownloads:true});
      await ctx.route(/openfoodfacts\.org/,r=>r.fulfill({status:404,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"status":"failure","hits":[],"result":{"id":"product_not_found"}}'}));
      await ctx.route('https://script.google.com/**',r=>w.googleDown?r.abort():r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(script.post(JSON.parse(r.request().postData())))}));
      const set={};if(example)set['kogsnutrition-example']='on';else{
        if(profile)set['kogsnutrition-v1']=JSON.stringify({v:1,rev:1,profile,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},hints:{},tomb:{},marks:{},done:[]});
        if(sync)set['kogsnutrition-live']=JSON.stringify({apiKey:'k',url:live.url,uid:'person',email:'me@example.com',refresh:'refresh-1',api:{auth:live.url+'/auth',token:live.url+'/token'}});
        if(sheet)set['kogsnutrition-sync']=JSON.stringify({url:SCRIPT,key:script.key,rev:0,at:null})}
      const page=await ctx.newPage();page.setDefaultTimeout(8000);page.errors=[];page.name=name;
      page.on('pageerror',e=>page.errors.push('page: '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|status of/.test(m.text()))page.errors.push('console: '+m.text())});
      await page.goto(url+'manifest.webmanifest');await page.evaluate(s=>{for(const [k,v] of Object.entries(s))localStorage.setItem(k,v)},set);
      page.state=()=>page.evaluate(()=>Store.state);page.go=h=>page.evaluate(h=>{location.hash=h},h);
      page.shot=async n=>{if(shots){fs.mkdirSync(shots,{recursive:true});await page.waitForTimeout(150);await page.screenshot({path:path.join(shots,`${name}-${n}.png`)})}};
      page.offline=on=>ctx.setOffline(on);
      // nothing wider than the screen, no text under a button, targets big enough: what every screen is checked for
      page.faults=()=>page.evaluate(()=>{const W=document.documentElement.clientWidth,out=[];
        if(document.documentElement.scrollWidth>W)out.push('page scrolls sideways: '+document.documentElement.scrollWidth);
        for(const e of document.querySelectorAll('button,a[href],input,select,label.btn')){if(e.closest('[inert],[hidden]'))continue;const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).opacity==='0')continue;
          if(r.right>W+1&&!e.closest('[data-side]'))out.push(`too wide: ${e.className} ${e.textContent.slice(0,30)}`);
          if((r.height<40||r.width<32)&&!e.matches('input[type=checkbox],input[type=radio],.vh')&&!e.closest('label'))out.push(`small ${Math.round(r.width)}×${Math.round(r.height)}: ${e.className} ${(e.getAttribute('aria-label')||e.textContent).slice(0,30)}`)}
        return out});
      await page.goto(url+hash);await page.waitForFunction(()=>window.Store&&document.querySelector('#main')?.childElementCount);open.push(ctx);return page},
    async close(){await browser.close();live.stop();files.close()}};
  return w;
}
const until=async(f,what,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await new Promise(r=>setTimeout(r,20))}throw new Error('did not happen: '+what)};
module.exports={world,until};

// The real Code.gs against a made-up sheet and Drive, for the tests. Nothing here reaches Google.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
function server(){
  const tabs={};
  const sheet=c=>({c,getLastRow(){let i=c.length;while(i&&!c[i-1])i--;return i},getMaxRows:()=>1000,
    getRange(a,b,rows){
      if(a==='B1')return{getValue:()=>c.key||''};
      if(a==='A1:B1')return{setValues:v=>{c.key=v[0][1]}};
      return{getValues:()=>Array.from({length:rows},(_,i)=>[c[i]||'']),setValues:v=>v.forEach((r,i)=>{assert.ok(r[0].length<=50000);assert.ok(!/^[=+]/.test(r[0]));c[i]=r[0]})}}});
  // Drive: only what Code.gs uses
  const files=new Map(),props={};let no=0;
  const Drive={Files:{
    create(meta,blob){const id='drive-file-'+String(++no).padStart(6,'0');files.set(id,{id,trashed:false,...meta,parents:meta.parents||['root'],bytes:blob?blob.bytes:null});return{id}},
    get(id){if(!files.has(id))throw Error('File not found');return files.get(id)},
    list({q}){const v=/value='([^']+)'/.exec(q)[1];return{files:[...files.values()].filter(f=>!f.trashed&&f.appProperties?.morrow===v).map(f=>({id:f.id}))}}}};
  const g={Drive,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v}})},ScriptApp:{getOAuthToken:()=>'token'},
    UrlFetchApp:{fetch(u){const f=files.get(/files\/([^?]+)/.exec(u)[1]);return{getResponseCode:()=>f&&!f.trashed?200:404,getBlob:()=>({getContentType:()=>f.mimeType,getBytes:()=>f.bytes})}}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{getUuid:()=>'12345678-1234-1234-1234-123456789012',newBlob:(bytes,type,name)=>({bytes,type,name}),base64Decode:t=>Buffer.from(t,'base64'),base64Encode:b=>Buffer.from(b).toString('base64'),
      DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},computeDigest:(_,t)=>[...crypto.createHash('sha256').update(t).digest()].map(b=>b>127?b-256:b)},
    ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType:()=>t})},
    SpreadsheetApp:{flush(){},getActiveSpreadsheet:()=>({getSheetByName:x=>tabs[x]&&sheet(tabs[x]),insertSheet:x=>sheet(tabs[x]=[])})}};
  vm.createContext(g);vm.runInContext(fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8'),g);g.setup();
  return{tabs,files,props,post:q=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(q)}})),key:tabs.Key.key,fetch:async(u,q)=>{const t=g.doPost({postData:{contents:q.body}});return{json:async()=>JSON.parse(t)}}};
}
module.exports={server};

// A stand-in for Firebase in tests: sign-in, and as much of the Realtime Database as live.js uses. In memory only.
// LIVE_DB=http://127.0.0.1:9000 uses the official database emulator instead of this one for the data.
'use strict';
const http=require('http');
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function start(){
  const data=new Map(),lines=new Set(); // record key → {s, j}
  let clock=0,down=false;const count={patch:0,stream:0,bytes:0};
  const api={};
  const server=http.createServer((q,r)=>{
    const u=new URL(q.url,'http://x');r.setHeader('access-control-allow-origin','*');r.setHeader('access-control-allow-headers','content-type');r.setHeader('access-control-allow-methods','*');
    if(q.method==='OPTIONS'){r.writeHead(204);return r.end()}
    if(down){q.socket.destroy();return}
    let text='';q.on('data',c=>text+=c);q.on('end',()=>{
      const json=(status,x)=>{r.writeHead(status,{'content-type':'application/json'});r.end(x===undefined?'':JSON.stringify(x))};
      if(u.pathname==='/auth')return JSON.parse(text).password==='right-password'?json(200,{localId:'person',refreshToken:'refresh-1'}):json(400,{error:{message:'INVALID_LOGIN_CREDENTIALS'}});
      if(u.pathname==='/token')return new URLSearchParams(text).get('refresh_token')==='refresh-1'?json(200,{id_token:`${b64({alg:'none',typ:'JWT'})}.${b64({sub:'person',uid:'person',user_id:'person',iat:Math.floor(Date.now()/1000)-5,exp:Math.floor(Date.now()/1000)+3600})}.`,refresh_token:'refresh-1',expires_in:'3600'}):json(400,{});
      if(u.pathname!=='/u/person/r.json')return json(401,{error:'Permission denied'});
      if(q.method==='PATCH'){
        if(api.refuse?.test(text))return json(401,{error:'Permission denied'}); // as when one record breaks a rule
        count.patch++;count.bytes+=text.length;clock=Math.max(clock+1,Date.now());const now={};
        for(const [k,v] of Object.entries(JSON.parse(text))){const x={s:clock,j:v.j};data.set(k,x);now[k]=x}
        for(const l of lines)l.write(`event: patch\ndata: ${JSON.stringify({path:'/',data:now})}\n\n`);
        r.writeHead(204);return r.end();
      }
      count.stream++;const from=+u.searchParams.get('startAt')||0,first=Object.fromEntries([...data].filter(([,v])=>v.s>=from));
      r.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});r.write(`event: put\ndata: ${JSON.stringify({path:'/',data:Object.keys(first).length?first:null})}\n\n`);
      lines.add(r);r.on('close',()=>lines.delete(r));
    });
  });
  return new Promise(ok=>server.listen(0,'127.0.0.1',()=>ok(Object.assign(api,{url:`http://127.0.0.1:${server.address().port}`,data,count,
    cut(){down=true;for(const l of lines)l.destroy()},back(){down=false},stop(){for(const l of lines)l.destroy();server.close()}}))));
}
module.exports={start};
if(require.main===module)start().then(s=>console.log(s.url));

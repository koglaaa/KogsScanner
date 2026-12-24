// Barcode reading with the camera or from a photo. Same behaviour as ../index.html, packed as a component.
// Scanner.mount(box, {onCode(text), onMessage(text), busy()}) -> {start, stop, destroy}. While busy() is true nothing is read.
(function(){'use strict';
const FORMATS=['EAN13','EAN8','UPCA']; // UPC-E is left out: rare in Europe and easy to misread from part of another code
const LIVE='barcode-live-blocked-v1', WEEK=7*864e5;
const INTRO={live:'Point the camera at the barcode.',photo:'Take a photo of the barcode. Tap "Use Photo" and the product appears here.'};
// On its own web address the camera starts by itself, also when the person comes back to the page.
const OWN=/(^|\.)github\.io$|^localhost$/.test(location.hostname);
const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});

// The reader is 1.3 MB, so it is only loaded when the scanner is opened for the first time.
let ready=null;
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('load'))};document.head.append(s)});
function load(){
  return ready||=(async()=>{
    if(window.HOST&&typeof ZXingWASM==='undefined')await HOST.load('barcode');
    if(typeof ZXING_WASM_B64==='undefined')await script('../zxing-wasm-data.js');
    if(typeof ZXingWASM==='undefined')await script('../zxing-reader.js');
    await ZXingWASM.prepareZXingModule({overrides:{wasmBinary:Uint8Array.from(atob(ZXING_WASM_B64),c=>c.charCodeAt(0)).buffer},fireImmediately:true});
  })().catch(e=>{ready=null;throw e});
}
async function read(){
  await load();
  const r=await ZXingWASM.readBarcodesFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height),{formats:FORMATS,maxNumberOfSymbols:1,tryHarder:true});
  const x=r.find(x=>x.isValid&&/^\d+$/.test(x.text));
  // a 13-digit code that starts with 0 is a UPC-A code: keep the 12 digits printed on the pack
  return x&&(x.text.length===13&&x.text[0]==='0'?x.text.slice(1):x.text);
}

function mount(box,{onCode,onMessage,busy=()=>false}){
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
  const say=t=>onMessage(t||'');
  const video=el('video');video.playsInline=true;video.muted=true;video.autoplay=true;video.hidden=true;
  const live=el('div','live'),aim=el('div','aim'),hint=el('p','hint','Hold the barcode inside the frame'),tools=el('div','tools');
  const zoom=el('button','','2× zoom'),torch=el('button','','Light'),stopB=el('button','','Stop');
  for(const b of [zoom,torch,stopB])b.type='button';
  tools.append(zoom,torch,stopB);live.append(aim,hint,tools);live.hidden=true;
  const idle=el('div','idle'),intro=el('p','',INTRO.live),acts=el('div','acts');
  const startB=el('button','btn main','Start camera');startB.type='button';
  const photoL=el('label','btn'),photoT=el('span','','Take a photo'),photo=el('input');
  photo.type='file';photo.accept='image/*';photo.setAttribute('capture','environment');
  photoL.append(photoT,photo);acts.append(startB,photoL);idle.append(intro,acts);
  box.replaceChildren(video,live,idle);

  let stream=null,session=0,pending='',armed='',seen=0,hitTimer=0,dead=false,resumeCam=false,photoOnly=false;
  const press=(b,on)=>b.setAttribute('aria-pressed',on),pressed=b=>b.getAttribute('aria-pressed')==='true';

  function found(code){
    aim.classList.add('hit');hint.textContent=code;
    clearTimeout(hitTimer);hitTimer=setTimeout(()=>{aim.classList.remove('hit');hint.textContent='Hold the barcode inside the frame'},1500);
    try{navigator.vibrate?.(60)}catch{}
    onCode(code);
  }
  function grabFrame(){ // only the part of the video inside the frame, plus a margin
    const vw=video.videoWidth,vh=video.videoHeight;if(!vw)return false;
    const V=video.getBoundingClientRect(),A=aim.getBoundingClientRect(),k=Math.max(V.width/vw,V.height/vh);
    const m=16,w=Math.min(vw,(A.width+2*m)/k),h=Math.min(vh,(A.height+2*m)/k);
    const x=Math.min(vw-w,Math.max(0,vw/2+(A.left+A.width/2-V.left-V.width/2)/k-w/2)),y=Math.min(vh-h,Math.max(0,vh/2+(A.top+A.height/2-V.top-V.height/2)/k-h/2));
    const s=Math.min(1,1280/w);
    canvas.width=Math.round(w*s);canvas.height=Math.round(h*s);
    ctx.drawImage(video,x,y,w,h,0,0,canvas.width,canvas.height);return true;
  }
  async function loop(id){
    while(id===session){
      try{
        if(busy())seen=Date.now();
        else if(grabFrame()){
          const r=await read();if(id!==session)return;
          if(busy()){/* a sheet was opened meanwhile */}
          else if(r){
            // two equal reads in a row before a code counts; the same code counts again only after it left the frame
            if(r===pending&&r!==armed){armed=r;found(r)}
            pending=r;seen=Date.now();
          }else if(Date.now()-seen>1500){pending='';armed=''}
        }
      }catch{if(id===session){stop();say('The barcode reader could not load. Check the connection and start the camera again, or type the number.')}return}
      await new Promise(r=>setTimeout(r,90));
    }
  }

  // Some in-app browsers block live video at once, with no question. There this becomes a photo scanner, and stays one for a week.
  function photoMode(){photoOnly=true;idle.classList.add('photo');photoT.textContent='Scan with a photo';intro.textContent=INTRO.photo}
  if(window.HOST)photoMode();else try{if(Date.now()-localStorage.getItem(LIVE)<WEEK)photoMode()}catch{}

  async function start(auto){
    if(dead||stream)return;
    if(auto===true&&(!OWN||photoOnly||document.hidden))return;
    say('');const id=++session,asked=performance.now();startB.disabled=true;startB.textContent='Starting…';
    let s=null;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new DOMException('','NotAllowedError');
      s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
      if(id!==session){s.getTracks().forEach(t=>t.stop());return}
      stream=s;video.srcObject=s;video.hidden=false;idle.hidden=true;live.hidden=false;
      await video.play();
      if(id!==session)return;
      const track=s.getVideoTracks()[0];track.addEventListener('ended',()=>{if(stream===s)stop()});
      const cap=track.getCapabilities?.()||{};
      torch.hidden=!cap.torch;press(torch,false);
      zoom.hidden=!(cap.zoom&&cap.zoom.max>=2);press(zoom,false);
      if(!zoom.hidden)await setZoom(true); // lets the phone stay far enough away to focus
      pending=armed='';loop(id);
    }catch(e){
      s?.getTracks().forEach(t=>t.stop());
      if(id!==session)return;
      stop();
      if(auto===true)return; // nobody tapped yet: just show the buttons
      if(e.name==='NotAllowedError'&&performance.now()-asked<700){ // faster than a person can answer: blocked by the app
        photoMode();try{localStorage.setItem(LIVE,Date.now())}catch{}
        photo.click();return; // opens the iPhone's camera with the same tap
      }
      say(e.name==='NotFoundError'?'No camera was found on this device.':e.name==='NotReadableError'?'Another app is using the camera. Close it and try again.':'The camera was not allowed. Allow it for this page and try again, or take a photo.');
    }finally{if(id===session||!stream){startB.disabled=false;startB.textContent='Start camera'}}
  }
  function stop(){
    session++;stream?.getTracks().forEach(t=>t.stop());stream=null;
    video.srcObject=null;video.hidden=true;live.hidden=true;idle.hidden=false;
    startB.disabled=false;startB.textContent='Start camera';
  }
  const constrain=c=>stream.getVideoTracks()[0].applyConstraints({advanced:[c]});
  async function setZoom(on){try{await constrain({zoom:on?2:1});press(zoom,on)}catch{}}
  zoom.addEventListener('click',()=>setZoom(!pressed(zoom)));
  torch.addEventListener('click',async()=>{const on=!pressed(torch);try{await constrain({torch:on});press(torch,on)}catch{}});
  startB.addEventListener('click',()=>start());stopB.addEventListener('click',stop);
  const onVisible=()=>{
    if(document.hidden){if(stream){resumeCam=OWN;stop()}}
    else if(resumeCam&&!stream){resumeCam=false;start(true)}
  };
  document.addEventListener('visibilitychange',onVisible);

  photo.addEventListener('change',async()=>{
    const f=photo.files[0];photo.value='';if(!f)return;
    say('');intro.textContent='Reading the photo…';
    const url=URL.createObjectURL(f);let code;
    try{
      const img=new Image();img.src=url;await img.decode();
      for(const max of [2400,1200]){
        const s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
        canvas.width=Math.round(img.naturalWidth*s);canvas.height=Math.round(img.naturalHeight*s);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        if(code=await read())break;
      }
      if(!code&&!dead)say('No barcode found in that photo. Fill the picture with the barcode and keep it sharp.');
    }catch(e){if(!dead)say(e.message==='load'?'The barcode reader could not load. Check the connection, or type the number.':'That photo could not be read. Try another one.')}
    finally{URL.revokeObjectURL(url);intro.textContent=INTRO[photoOnly?'photo':'live']}
    if(code&&!dead)found(code);
  });
  return{start,stop,
    destroy(){dead=true;stop();clearTimeout(hitTimer);document.removeEventListener('visibilitychange',onVisible);box.replaceChildren()}};
}
window.Scanner={mount};
})();

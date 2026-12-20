// Riconoscimento della mano (motore di Aura/Starblade: MediaPipe, calibrazione, controllo della webcam)
// più un riconoscitore di COLPI basato sul movimento: pugno, palmo, fendente, montante, gancio, martello.
import {clamp,lerp,$} from './util.js?v=202612201317';
import {sfx} from './audio.js?v=202612201317';
import {store} from './stato.js?v=202612201317';

// librerie MediaPipe: nella cartella del gioco, oppure quelle già pubblicate con Aura sullo stesso sito
const VENDORS=[window.IMPATTO_VENDOR,new URL('vendor/mediapipe',location.href).href,new URL('../aura/vendor/mediapipe',location.href).href,'https://frankmaso.github.io/aura/vendor/mediapipe','https://frankmaso.github.io/starblade/vendor/mediapipe'].filter(Boolean);
// MediaPipe invierebbe statistiche d'uso a Google: le fermiamo
{const f=window.fetch.bind(window);window.fetch=(u,o)=>{try{if(new URL(u instanceof Request?u.url:String(u),location.href).hostname==='odml.pa.googleapis.com')return Promise.resolve(new Response(null,{status:204}))}catch(e){/* indirizzo non valido */}return f(u,o)}}

export const video=$('#vid');
const camc=$('#camc'),camg=camc.getContext('2d');
let landmarker=null,lastVT=-1;
const HC=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

/* ---------- analisi di una mano ---------- */
function analyze(lm,wl,asp){
  const P=i=>[(1-lm[i].x)*asp,lm[i].y],dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const w=P(0);let ext=0;for(const [t,p] of [[8,6],[12,10],[16,14],[20,18]])if(dd(P(t),w)>dd(P(p),w)*1.1)ext++;
  const size=(dd(w,P(9))+dd(P(5),P(17)))/2;
  let cx=0,cy=0;for(const i of [0,5,9,13,17]){cx+=1-lm[i].x;cy+=lm[i].y}cx/=5;cy/=5;
  const Q=wl?(i=>[wl[i].x,wl[i].y,wl[i].z]):(i=>[P(i)[0],P(i)[1],0]),d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),W=Q(0);
  // piegatura 3D per dito (punta-polso / nocca-polso): non dipende da come è girata la mano
  const fc=[[8,5],[12,9],[16,13],[20,17]].map(([t,m])=>d3(Q(t),W)/(d3(Q(m),W)||1));
  const cr=(fc[0]+fc[1]+fc[2]+fc[3])/4;
  const gap=d3(Q(4),Q(8))/(d3(W,Q(9))||1);
  // normale del palmo: |nz| alto = palmo (o dorso) verso la webcam, basso = mano di taglio
  const a=Q(5),b=Q(17),ax=a[0]-W[0],ay=a[1]-W[1],az=a[2]-W[2],bx=b[0]-W[0],by=b[1]-W[1],bz=b[2]-W[2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,nl=Math.hypot(nx,ny,nz)||1;
  const tip=[1-lm[8].x,lm[8].y];
  return{ext,size,cx,cy,cr,fc,gap,nz:Math.abs(nz/nl),tip,asp}}

/* ---------- calibrazione: pugno, mano aperta, mano a coppa (condivisa con Aura e Starblade) ---------- */
const CAL0={cf:.95,cg:1.45,co:1.95,gf:.35,gg:.75};
let CAL=store.get('calib',null)||store.other('calib');
export let TH;
function setTH(){const c=CAL||CAL0;TH={t1:(c.cf+c.cg)/2,t2:(c.cg+c.co)/2,g:(c.gf+c.gg)/2}}setTH();
export const hasCal=()=>!!CAL;
export function resetCal(){CAL=null;store.set('calib',null);setTH()}
function handState(h){if(h.cr>=TH.t2||h.ext>=4&&h.cr>TH.t1)return'open';if(h.cr>TH.t1)return h.gap>TH.g?'grip':'mid';return'fist'}
export const Calib={active:false,step:0,n:0,S:[[],[],[]],done:null,
  steps:[['fist','Chiudi il pugno','Tienilo fermo davanti alla webcam'],['open','Apri la mano','Dita ben distese, palmo verso la webcam'],['grip','Mano a coppa','Dita piegate insieme, pollice staccato']],
  start(done){this.active=true;this.step=0;this.n=0;this.S=[[],[],[]];this.done=done;$('#calib').classList.add('on');this.show()},
  show(){const st=this.steps[this.step];$('#calTxt').textContent=st[1];$('#calSub').textContent=st[2];$('#calBar').style.width='0%';
    [...$('#calSteps').children].forEach((e,i)=>{e.className=i<this.step?'ok':i===this.step?'on':''})},
  feed(hs){if(!this.active||!hs.length)return;const k=this.steps[this.step][0];
    let h=hs.reduce((a,b)=>b.size>a.size?b:a);
    if(k==='fist'){h=hs.find(x=>x.ext<=1);if(!h)return}else if(k==='open'){h=hs.find(x=>x.ext>=4);if(!h)return}
    this.S[this.step].push({cr:h.cr,gap:h.gap});this.n++;$('#calBar').style.width=Math.min(100,this.n/24*100)+'%';
    if(this.n>=24){sfx.beep(1200+this.step*300);this.step++;this.n=0;if(this.step>=3)this.finish();else this.show()}},
  finish(){const med=(a,f)=>{const v=a.map(f).sort((x,y)=>x-y);return v[v.length>>1]};
    const c={cf:med(this.S[0],x=>x.cr),co:med(this.S[1],x=>x.cr),cg:med(this.S[2],x=>x.cr),gf:med(this.S[0],x=>x.gap),gg:med(this.S[2],x=>x.gap)};
    const ok=c.cf<c.cg-.08&&c.cg<c.co-.08&&c.gg>c.gf+.08;
    if(ok){CAL=c;store.set('calib',c)}
    setTH();this.end(ok?'Calibrazione completata':'Gesti poco distinti: uso i valori standard')},
  end(msg){this.active=false;$('#calib').classList.remove('on');const d=this.done;this.done=null;if(d)d(msg)}};

/* ---------- riconoscitore dei colpi ----------
   Ogni mano ha una breve storia (posizione, grandezza apparente, forma). Un colpo scatta quando la mano
   accelera oltre una soglia:  verso la webcam (cresce di grandezza)  → pugno (chiusa) o palmo (aperta)
                               di lato / in diagonale a mano aperta  → fendente (taglio di mano)
                               a pugno verso l'alto / il basso / di lato → montante / martello / gancio
   Due palmi insieme = doppio palmo · due martelli insieme = terremoto · due pugni vicini al viso = guardia */
export const I={seen:false,n:0,hands:[],events:[],guard:false,gc:0,status:'—',last:-9,
  slots:[{x:.3,hist:[],st:'none',pend:'none',pc:0,cd:0,armed:true,seen:-9,v:0},{x:.7,hist:[],st:'none',pend:'none',pc:0,cd:0,armed:true,seen:-9,v:0}],held:[]};
export const sens={v:store.get('sens',1)};
// mappa la posizione nella webcam sullo schermo (con un po' di guadagno per arrivare ai bordi)
export const toScreen=(cx,cy)=>{const k=1.2+sens.v*.15;return{x:clamp(.5+(cx-.5)*k,0,1),y:clamp(.5+(cy-.52)*k,0,1)}};
function emit(ev,now){
  // palmo e martello aspettano un attimo l'altra mano: se arriva insieme diventano doppio palmo / terremoto
  if(ev.t==='palmo'||ev.t==='martello'){const o=I.held.find(h=>h.ev.h!==ev.h&&h.ev.t===ev.t&&now-h.t<.2);
    if(o){I.held.splice(I.held.indexOf(o),1);I.events.push({...ev,t:ev.t==='palmo'?'doppio':'terremoto',x:(ev.x+o.ev.x)/2,y:(ev.y+o.ev.y)/2,pow:Math.max(ev.pow,o.ev.pow)});return}
    I.held.push({ev,t:now});return}
  I.events.push(ev)}
function flushHeld(now){for(let i=I.held.length-1;i>=0;i--)if(now-I.held[i].t>.12){I.events.push(I.held[i].ev);I.held.splice(i,1)}}
function strikes(h,sl,k,now){
  const H=sl.hist,lp=H[H.length-1];
  // salto impossibile (il tracciamento ha scambiato le mani): si riparte da zero
  if(lp&&(Math.hypot(h.cx*h.asp-lp.x,h.cy-lp.y)/h.size>3||Math.abs(Math.log(h.size/lp.s))>.5)){H.length=0;sl.armed=false}
  H.push({t:now,x:h.cx*h.asp,y:h.cy,s:h.size,st:h.st});while(H.length&&now-H[0].t>.35)H.shift();
  sl.cd=Math.max(0,sl.cd-(now-(sl.tPrev||now)));sl.tPrev=now;
  // campione di riferimento ~0.1 s prima
  let r=null;for(const e of H)if(now-e.t<=.14&&now-e.t>=.045){r=e;break}
  if(!r){sl.v=0;return}
  const dt=now-r.t,sz=(h.size+r.s)/2,vx=(h.cx*h.asp-r.x)/sz/dt,vy=(h.cy-r.y)/sz/dt,fwd=Math.log(h.size/r.s)/dt,sp=Math.hypot(vx,vy);
  const TS=13/sens.v,TF=2.1/sens.v,ss=sp/TS,fs=fwd/TF;sl.v=Math.max(ss,fs);
  if(!sl.armed){if(ss<.45&&fs<.45)sl.armed=true;return}
  if(sl.cd>0||(ss<1&&fs<1))return;
  // forma: la più frequente negli ultimi istanti (durante lo scatto il riconoscimento è meno preciso)
  const cnt={fist:0,open:0,grip:0,mid:0};for(const e of H)if(now-e.t<.3)cnt[e.st]=(cnt[e.st]||0)+1;
  const closed=cnt.fist+cnt.mid*.6>cnt.open+cnt.grip*.5,P=toScreen(h.cx,h.cy);
  let t;const pow=clamp(Math.max(ss,fs),1,2.2);
  if(fs>=1&&fs>=ss*.55)t=closed?'pugno':'palmo';
  else if(closed){if(vy<0&&-vy>Math.abs(vx)*1.1)t='montante';else if(vy>0&&vy>Math.abs(vx)*1.1)t='martello';else t='gancio'}
  else t='fendente';
  sl.cd=.26;sl.armed=false;
  emit({t,x:P.x,y:P.y,dx:vx/(sp||1),dy:vy/(sp||1),h:k,pow},now)}
function processHands(res){
  const lms=res.landmarks||[],wls=res.worldLandmarks||[],now=performance.now()/1000;
  if(!lms.length){if(now-I.last>.35){I.seen=false;I.n=0;I.hands=[];I.guard=false;I.status='mano non vista'}flushHeld(now);return}
  const asp=(video.videoWidth||640)/(video.videoHeight||480);
  const hs=lms.map((lm,i)=>analyze(lm,wls[i],asp)).slice(0,2);
  if(Calib.active){Calib.feed(hs);I.status='calibrazione';return}
  for(const h of hs)h.st=handState(h);
  hs.sort((a,b)=>a.cx-b.cx);
  I.last=now;I.seen=true;I.n=hs.length;I.hands=hs;
  const ass=hs.length===2?[0,1]:[Math.abs(hs[0].cx-I.slots[0].x)<Math.abs(hs[0].cx-I.slots[1].x)?0:1];
  hs.forEach((h,k)=>{const sl=I.slots[ass[k]];if(now-sl.seen>.3)sl.hist.length=0;sl.x=h.cx;sl.seen=now;h.slot=ass[k];
    if(h.st===sl.pend)sl.pc++;else{sl.pend=h.st;sl.pc=1}if(sl.pc>=2)sl.st=h.st;
    strikes(h,sl,ass[k],now)});
  flushHeld(now);
  // guardia: due pugni vicini, alti, quasi fermi
  let g=false;if(hs.length===2){const [a,b]=hs,s=(a.size+b.size)/2,d=Math.hypot((a.cx-b.cx)*a.asp,a.cy-b.cy)/s;
    g=d<3.2&&a.st!=='open'&&b.st!=='open'&&a.cy<.62&&b.cy<.62&&I.slots[0].v<.5&&I.slots[1].v<.5}
  I.gc=g?I.gc+1:0;I.guard=I.gc>=3||(I.guard&&g);
  chips(hs);
  I.status=I.guard?'guardia':hs.map(h=>({fist:'pugno',open:'aperta',grip:'coppa',mid:'—'})[h.st]).join(' · ')}

/* etichette vicino alle mani */
const hcEl=[$('#hc0'),$('#hc1')];let chipsOn=true;
export function showChips(v){chipsOn=v;if(!v)hcEl.forEach(e=>e.style.display='none')}
function chips(hs){hcEl.forEach((el,i)=>{const h=hs[i];if(!h||!chipsOn){el.style.display='none';return}
    const t=I.guard?'Guardia':{fist:'Pugno',open:'Aperta',grip:'Coppa',mid:'—'}[h.st],P=toScreen(h.cx,h.cy);
    el.style.display='block';el.textContent=t;el.className='hc '+(I.guard?'guardia':h.st);el.style.left=(P.x*innerWidth)+'px';el.style.top=(P.y*innerHeight)+'px'})}
function drawPreview(res){
  const w=camc.width,h=camc.height;camg.save();camg.translate(w,0);camg.scale(-1,1);camg.drawImage(video,0,0,w,h);camg.restore();
  camg.fillStyle='rgba(30,10,0,.3)';camg.fillRect(0,0,w,h);
  (res&&res.landmarks||[]).forEach(lm=>{camg.strokeStyle='rgba(255,200,120,.9)';camg.lineWidth=2;camg.beginPath();
    for(const [a,b] of HC){camg.moveTo((1-lm[a].x)*w,lm[a].y*h);camg.lineTo((1-lm[b].x)*w,lm[b].y*h)}camg.stroke();
    camg.fillStyle='#fff';for(const p of lm){camg.fillRect((1-p.x)*w-1.5,p.y*h-1.5,3,3)}});
  $('#camstat').textContent='Mani: '+I.status}

/* ---------- webcam: avvio, controllo blocchi e riavvio (come Starblade) ---------- */
let camOK=0,camErr=0,landMake=null,landRebuilding=false,camFrames=0,camSeen=0,lmTs=0;
export const cam={restarting:false,restarts:0,age:()=>performance.now()-camOK,lm:()=>landmarker,setLm:l=>{landmarker=l}};
const RVFC='requestVideoFrameCallback' in HTMLVideoElement.prototype;
if(RVFC){const onF=()=>{camFrames++;camOK=performance.now();video.requestVideoFrameCallback(onF)};video.requestVideoFrameCallback(onF)}
let camTick=0,camMiss=0,camLastF=0;
export function camWatch(active){if(!active||!video.srcObject||document.hidden||cam.restarting)return;const t=performance.now();
  if(t-camTick>400){camOK=Math.max(camOK,t-300);camMiss=0}camTick=t;
  if(camFrames!==camLastF||!RVFC&&video.currentTime!==lastVT){camLastF=camFrames;camMiss=0}else camMiss++;
  const stale=t-camOK;if(stale>700&&video.paused)video.play().catch(()=>{});
  const tr=video.srcObject.getVideoTracks()[0];if((stale>2500&&camMiss>40)||!tr||tr.readyState==='ended')restartCam()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){camOK=performance.now();if(video.srcObject&&video.paused)video.play().catch(()=>{})}});
export async function restartCam(){if(cam.restarting)return;cam.restarting=true;
  try{const old=video.srcObject;if(old)old.getTracks().forEach(t=>t.stop());
    const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
    st.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>restartCam()));video.srcObject=st;await video.play();lastVT=-1;cam.restarts++}
  catch(e){console.warn('Webcam non riavviata',e)}
  camOK=performance.now();cam.restarting=false}
async function rebuildLandmarker(){if(!landMake||landRebuilding)return;landRebuilding=true;try{const l=await landMake();if(l){try{landmarker&&landmarker.close&&landmarker.close()}catch(e){/* già chiuso */}landmarker=l;lmTs=0}}catch(e){console.warn(e)}camErr=0;landRebuilding=false}
export function detect(){
  if(!landmarker||video.readyState<2)return;if(RVFC){if(camFrames===camSeen)return;camSeen=camFrames}else{if(video.currentTime===lastVT)return;lastVT=video.currentTime;camOK=performance.now()}
  let res=null;const ts=lmTs=Math.max(lmTs+1,performance.now());try{res=landmarker.detectForVideo(video,ts);camErr=0}catch(e){if(++camErr>30)rebuildLandmarker();return}
  processHands(res);drawPreview(res)}
export {processHands};
async function loadModel(base,onProg){
  for(const url of [base+'/hand_landmarker.task',...VENDORS.map(v=>v+'/hand_landmarker.task')]){try{const r=await fetch(url);if(!r.ok)continue;
      const total=+r.headers.get('content-length')||7800000,rd=r.body.getReader(),chunks=[];let got=0;
      for(;;){const {done,value}=await rd.read();if(done)break;chunks.push(value);got+=value.length;onProg(got,total)}
      const buf=new Uint8Array(got);let o=0;for(const c of chunks){buf.set(c,o);o+=c.length}if(got>100000)return buf}catch(e){/* provo il prossimo */}}
  throw new Error('modello della mano non scaricato')}
export async function startHand(ui){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Object.assign(new Error('nomedia'),{name:'NoMedia'});
  ui('Avvio la webcam…',5);
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
  stream.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>restartCam()));video.srcObject=stream;await video.play();camOK=performance.now();
  ui('Carico il riconoscimento della mano…',15);
  let vision=null,base=null;for(const v of VENDORS){try{vision=await import(v+'/vision_bundle.mjs');base=v;break}catch(e){/* provo la prossima */}}
  if(!vision)throw new Error('librerie del riconoscimento non raggiungibili');
  const files=await vision.FilesetResolver.forVisionTasks(base+'/wasm');
  ui('Scarico il modello della mano…',30);
  const buf=await loadModel(base,(got,total)=>ui(null,30+60*Math.min(1,got/total),`${(got/1048576).toFixed(1)} di ${(total/1048576).toFixed(1)} MB`));
  ui('Preparo il tracciamento…',95);
  const opts=d=>({baseOptions:{modelAssetBuffer:buf,delegate:d},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.5,minTrackingConfidence:.5});
  landMake=async()=>{try{return await vision.HandLandmarker.createFromOptions(files,opts('GPU'))}catch(e){return await vision.HandLandmarker.createFromOptions(files,opts('CPU'))}};
  landmarker=await landMake();camOK=performance.now()}

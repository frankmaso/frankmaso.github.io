// Impatto: flusso di gioco, modalità, HUD, input mouse/tastiera/tocco e ciclo principale
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {clamp,lerp,rand,pick,V,$} from './util.js?v=202612211412';
import {sfx} from './audio.js?v=202612211412';
import {G,store} from './stato.js?v=202612211412';
import {Fisica} from './fisica.js?v=202612211412';
import {Scena,B} from './scena.js?v=202612211412';
import {FX} from './fx.js?v=202612211412';
import {Braccia} from './braccia.js?v=202612211412';
import {Colpi,COLPI} from './colpi.js?v=202612211412';
import {Automa,TIPI} from './nemici.js?v=202612211412';
import * as Mano from './mano.js?v=202612211412';
const VERSIONE='1.1.0';
const isTouch=matchMedia('(pointer:coarse)').matches;

/* ---------------- renderer ---------------- */
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isTouch,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,isTouch?1.25:1.5));
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(70,1,.03,1500);scene.add(camera);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.55,.5,1.05);composer.addPass(bloom);composer.addPass(new OutputPass());
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);composer.setSize(w,h);camera.aspect=w/h;camera.fov=w/h<1.1?86:70;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize();

/* ---------------- mondo ---------------- */
const fx=new FX(scene,camera);
let S=null,F=null;
const COLORS=[['Fuoco','#ff8a3a'],['Azzurro','#49b8ff'],['Oro','#ffd23a'],['Giada','#4dffb0']];
let color=store.get('color','#ff8a3a');document.documentElement.style.setProperty('--acc',color);
const arms=new Braccia(camera);arms.setColor(color);
const P={hp:100,ki:100,combo:0,comboT:0,fury:0,score:0,guard:false,infinite:false,used:new Set(),hurtT:0};
const CAM=V(0,1.62,0),camT=V(0,1.62,0);
let foes=[];
function newWorld(){if(F)F.dispose();if(S)S.dispose();fx.clear();for(const e of foes)e.alive&&e.dispose();foes=[];
  S=new Scena(scene);F=new Fisica(scene);
  F.onBreak=(p,wp,pow)=>{const M=p.M;fx.dust(wp,Math.min(.6,p.r*.6),M.dust,M.soft?3:5);fx.bitsBurst(wp,V(0,1,0),M.dust,M.soft?14:6,M.soft)};
  F.onImpact=(b,v)=>{const p=b.ps[0];if(!p)return;const big=b.m>4;const d=b.pos.distanceTo(camera.position);sfx.hit(p.M.snd,clamp(v/8,.15,1)*clamp(5/(d+1),.2,1)*(big?1.4:.8));
    if(big){fx.dust(b.pos.clone().setY(.2),Math.min(1.2,b.r*.5),p.M.dust,8);G.shake=Math.max(G.shake,clamp(b.m/40,0,.5)*clamp(6/(d+2),0,1))}};
  F.onCollapse=n=>{if(n>6)sfx.crumble(clamp(n/30,.3,1.2))}}
const col=()=>color;

/* ---------------- colpi ---------------- */
const colpi=new Colpi({cam:camera,get F(){return F},foes:()=>foes,fx,color:col,power:()=>P.fury>0?1.45:1,shake:v=>{G.shake=Math.max(G.shake,v)}});
// Allenamento libero: valuta la tecnica riconosciuta anche se il bersaglio è già distrutto.
const drillSteps=['guardia','pugno','gancio','montante','martello','palmo','fendente','guardia'];
let drillIndex=-1,errors=0;
function coach(move){
  if(drillIndex<0 || drillIndex>=drillSteps.length)return;
  let note='';
  if(move===drillSteps[drillIndex])drillIndex++;
  else if(move && move!=='guardia'){
    errors++;
    note='Rilevato '+COLPI[move].nome.toLowerCase()+'. Riprova. ';
  }else if(move)return;
  const next=COLPI[drillSteps[drillIndex]];
  $('#coach').innerHTML=next?
    '<b>'+(drillIndex+1)+' / '+drillSteps.length+' · '+next.nome+'</b>'+note+next.gesto:
    '<b>Serie completata</b>6 colpi e 2 guardie · Altri colpi rilevati '+errors;
  if(!next)$('#drill').textContent='Ripeti la serie';
}
function setDrill(active){
  drillIndex=active?0:-1;errors=0;
  $('#coach').hidden=!active;
  $('#drill').setAttribute('aria-pressed',String(active));
  $('#drill').textContent=active?'Termina serie':'Allenamento guidato';
  if(active)coach(Mano.I.guard?'guardia':null);
}
$('#drill').onclick=()=>setDrill(drillIndex<0||drillIndex===drillSteps.length);
const pend=[];
function doStrike(ev){if(G.state!=='play'||G.paused)return;
  if((ev.t==='doppio'||ev.t==='terremoto')&&!P.infinite){if(P.ki<35){ev.t=ev.t==='doppio'?'palmo':'martello';toast('Energia insufficiente: colpisci per ricaricarla','#ffb0a0')}else P.ki-=35}
  if(P.guard)return;
  if(ev.webcam)coach(ev.t);
  if(ev.t==='doppio'||ev.t==='terremoto'){arms.strike(0,ev);arms.strike(1,ev)}else arms.strike(ev.h??1,ev);
  pend.push({t:ev.t==='fendente'?.05:.08,ev})}
function resolve(ev){const r=colpi.run(ev);P.used.add(ev.t);lastKind=ev.t;lastKindT=.6;
  if(r.hit){P.combo=P.comboT>0?P.combo+1:1;P.comboT=1.7;P.ki=Math.min(100,P.ki+3+r.n*.3);P.score+=Math.round(r.n*10+(r.dmg||0)*5)*(P.fury>0?2:1);
    G.hitStop=Math.max(G.hitStop,clamp(.03+r.n*.004+(r.enemy?.04:0),0,.11));G.shake=Math.max(G.shake,clamp(.12+r.n*.02,0,.6));
    if(P.combo>=4)sfx.combo(Math.min(P.combo,20));
    if(P.combo===15&&P.fury<=0){P.fury=9;banner('FURIA','Colpi più potenti per qualche secondo',2,color);sfx.shock(.8)}
    if(G.mode&&G.mode.onHit)G.mode.onHit(r)}
  return r}

/* ---------------- HUD ---------------- */
let msgT=0,hurtA=0,lastKind=null,lastKindT=0,warnT=0;
let toastT=0;function toast(t,c=''){const e=$('#toast');e.textContent=t;e.style.color=c;e.style.opacity=1;toastT=1.6}
function banner(t,sub='',dur=2,c=''){const m=$('#msg');m.textContent='';m.append(t);if(sub){const s=document.createElement('small');s.textContent=sub;m.append(s)}m.style.color=c;m.style.opacity=1;msgT=dur}
const ICON={
  pugno:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="6" y="13" width="15" height="14" rx="4" stroke="#f1e0d0"/><path d="M24 20h12M30 15l6 5-6 5" stroke="var(--acc)"/></svg>',
  palmo:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><path d="M8 30V16M12 30V10M16 30V9M20 30V11M8 30h12" stroke="#f1e0d0"/><path d="M26 12a10 10 0 0 1 0 16M31 9a14 14 0 0 1 0 22" stroke="var(--acc)"/></svg>',
  fendente:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><path d="M6 32L32 8" stroke="var(--acc)" stroke-width="3"/><path d="M8 18h8M24 30h8" stroke="#f1e0d0"/></svg>',
  montante:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="13" y="22" width="14" height="13" rx="4" stroke="#f1e0d0"/><path d="M20 18V5M14 11l6-6 6 6" stroke="var(--acc)"/></svg>',
  gancio:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="4" y="14" width="13" height="12" rx="4" stroke="#f1e0d0"/><path d="M20 26c6 0 13-4 14-12M30 12l4 2 1-5" stroke="var(--acc)"/></svg>',
  martello:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="13" y="4" width="14" height="13" rx="4" stroke="#f1e0d0"/><path d="M20 20v9M6 34h28M10 30l-3 4M30 30l3 4" stroke="var(--acc)"/></svg>',
  doppio:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><path d="M5 30V14M9 30V10M13 30V12M17 30V10M21 30V14" stroke="#f1e0d0"/><path d="M26 8a14 14 0 0 1 0 24M31 5a18 18 0 0 1 0 30M36 8a14 14 0 0 1 0 24" stroke="var(--acc)"/></svg>',
  terremoto:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="5" y="4" width="11" height="11" rx="3" stroke="#f1e0d0"/><rect x="24" y="4" width="11" height="11" rx="3" stroke="#f1e0d0"/><path d="M4 33h32M12 33l4-6 4 6 4-6 4 6" stroke="var(--acc)"/></svg>',
  guardia:'<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-width="2.2"><rect x="7" y="12" width="11" height="14" rx="4" stroke="#f1e0d0"/><rect x="22" y="12" width="11" height="14" rx="4" stroke="#f1e0d0"/><path d="M4 8a18 18 0 0 1 32 0" stroke="#7dffb0"/></svg>'};
const ORDER=['pugno','palmo','fendente','montante','gancio','martello','doppio','terremoto','guardia'];
const TOUCH={pugno:'Tocca',palmo:'Tieni premuto e rilascia',fendente:'Scorri di lato o in diagonale',montante:'Scorri in su',gancio:'—',martello:'Scorri in giù',doppio:'Tocca con due dita',terremoto:'Pulsante Terremoto',guardia:'Tieni premuto Guardia'};
function fillHow(){$('#how').innerHTML=ORDER.map(k=>`<div>${ICON[k]}<b>${COLPI[k].nome}</b><span>${COLPI[k].gesto}</span><em>${isTouch?TOUCH[k]:COLPI[k].mouse}</em></div>`).join('')}
fillHow();if(isTouch)$('#bMouse').textContent='Gioca toccando lo schermo';
$('#gest').innerHTML=ORDER.map(k=>`<div data-k="${k}">${ICON[k]}<span>${COLPI[k].nome}</span></div>`).join('');
const gEls=Object.fromEntries([...$('#gest').children].map(e=>[e.dataset.k,e]));
const mk=[$('#mk0'),$('#mk1')];
function updHud(dt,inp){
  $('#hpb').style.width=P.hp+'%';$('#hpt').textContent=Math.ceil(P.hp);$('#hpb').style.background=P.hp<30?'#ff5a46':'#6be39a';
  $('#kib').style.width=P.ki+'%';$('#kit').textContent=P.infinite?'∞':Math.floor(P.ki);
  if(msgT>0){msgT-=dt;if(msgT<=0)$('#msg').style.opacity=0}if(toastT>0){toastT-=dt;if(toastT<=0)$('#toast').style.opacity=0}
  hurtA=Math.max(0,hurtA-dt*1.6);$('#hurt').style.opacity=hurtA;$('#flash').style.opacity=fx.flashA*.6;
  const cb=$('#combo');if(P.combo>=2&&P.comboT>0){cb.classList.add('on');$('#cbn').textContent=P.combo;$('#cbb').style.width=(P.comboT/1.7*100)+'%'}else cb.classList.remove('on');
  $('#fury').classList.toggle('on',P.fury>0);
  $('#score').textContent=P.score.toLocaleString('it-IT');
  lastKindT=Math.max(0,lastKindT-dt);
  for(const k of ORDER){gEls[k].classList.toggle('act',(k===lastKind&&lastKindT>0)||(k==='guardia'&&P.guard));gEls[k].classList.toggle('ok',P.used.has(k)||(k==='guardia'&&P.usedG))}
  // segnalini delle mani (dove arriverà il colpo)
  const hs=inp.marks||[];mk.forEach((m,i)=>{const h=hs[i];const on=G.state==='play'&&!G.paused&&!!h;m.classList.toggle('on',on);if(on){m.style.left=(h.x*innerWidth)+'px';m.style.top=(h.y*innerHeight)+'px';m.classList.toggle('open',!!h.open)}});
  // avviso del prossimo attacco
  const w=$('#tgt');const att=foes.filter(e=>e.alive&&e.state==='windup').sort((a,b)=>b.st/b.T.carica-a.st/a.T.carica)[0];
  if(att&&G.state==='play'){const v=att.center().project(camera);let x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;if(v.z>1){x=innerWidth-x;y=innerHeight*.5}x=clamp(x,40,innerWidth-40);y=clamp(y,90,innerHeight-60);w.style.display='block';w.style.left=x+'px';w.style.top=y+'px';
    w.style.setProperty('--k',clamp(att.st/att.T.carica,0,1))}else w.style.display='none';
  if(warnT>0){warnT-=dt;if(warnT<=0)$('#warn').classList.remove('on')}
  $('#guardV').style.opacity=P.guard?1:0}
function warn(t,d=1.4){$('#warn').textContent=t;$('#warn').classList.add('on');warnT=d}

/* ---------------- input mouse / tastiera / tocco ---------------- */
const M={x:.5,y:.5,keys:{},down:null,hand:1,ev:[],touches:new Map()};
const evPos=e=>({x:e.clientX/innerWidth,y:e.clientY/innerHeight});
canvas.addEventListener('pointermove',e=>{const p=evPos(e);M.x=p.x;M.y=p.y;const d=M.down;if(!d||d.fired||d.id!==e.pointerId)return;
  const dx=(p.x-d.x)*innerWidth/innerHeight,dy=p.y-d.y,l=Math.hypot(dx,dy),el=performance.now()-d.t;
  if(l>.07&&el<450){d.fired=true;const ux=dx/l,uy=dy/l;let t='fendente';if(d.btn===2)t=uy<-.7?'montante':uy>.7?'martello':'gancio';else if(e.pointerType==='touch'&&Math.abs(uy)>.88)t=uy<0?'montante':'martello';
    M.ev.push({t,x:(d.x+p.x)/2,y:(d.y+p.y)/2,dx:ux,dy:uy,h:ux<0?0:1,pow:clamp(l/.18/(el/250),1,1.8)})}});
canvas.addEventListener('pointerdown',e=>{sfx.init();const p=evPos(e);M.x=p.x;M.y=p.y;if(e.pointerType==='touch'){M.touches.set(e.pointerId,{...p,t:performance.now()});if(M.touches.size===2){M.ev.push({t:'doppio',x:.5,y:.5,h:1,pow:1.2});M.down=null;return}}
  if(e.button===2)e.preventDefault();M.down={...p,t:performance.now(),btn:e.button,id:e.pointerId,fired:false}});
addEventListener('pointerup',e=>{M.touches.delete(e.pointerId);const d=M.down;if(!d||d.id!==e.pointerId)return;M.down=null;if(d.fired||G.state!=='play')return;
  const long=performance.now()-d.t>380;let t=d.btn===2||(e.pointerType==='touch'&&long)?'palmo':'pugno';M.hand=t==='pugno'?1-M.hand:1;M.ev.push({t,x:d.x,y:d.y,dx:0,dy:0,h:M.hand,pow:1.15})});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.repeat){if(e.code==='Space')e.preventDefault();return}M.keys[e.code]=true;
  if(e.code==='Space')e.preventDefault();
  if((e.code==='Escape'||e.code==='KeyP')&&G.state==='play')setPause(!G.paused);
  if(G.state!=='play'||G.paused)return;
  const at={x:M.x,y:M.y,dx:0,dy:0,pow:1.15};
  if(e.code==='KeyQ')M.ev.push({...at,t:'doppio',h:1});if(e.code==='KeyR')M.ev.push({...at,t:'terremoto',h:1});
  if(e.code==='KeyE')M.ev.push({...at,t:'montante',dy:-1,h:1});if(e.code==='KeyF')M.ev.push({...at,t:'martello',dy:1,h:0})});
addEventListener('keyup',e=>{M.keys[e.code]=false});
function mouseIntent(){const m=G.input==='mouse'&&!isTouch?[{x:M.x,y:M.y,open:M.down&&M.down.btn===2}]:[];
  return{events:M.ev.splice(0),guard:!!M.keys.Space,arms:[null,null],marks:m}}
function handIntent(){const I=Mano.I,seen=I.seen&&performance.now()/1000-I.last<.5;const a=[null,null],marks=[];
  if(seen)for(const h of I.hands){const p=Mano.toScreen(h.x,h.y),o={x:p.x,y:p.y,open:h.st==='open',shape:h.shape};a[h.slot??0]=o;marks.push(o)}
  const ev=I.events.splice(0).concat(M.ev.splice(0));return{events:ev,guard:seen&&I.guard||!!M.keys.Space,arms:a,marks}}

/* ---------------- avversari ---------------- */
const ectx={scene,get F(){return F},fx,camPos:()=>camera.position.clone(),aggr:1,
  canAttack:e=>foes.filter(f=>f.alive&&f!==e&&(f.state==='windup'||f.state==='strike')).length<2,
  hurtPlayer:(n,e)=>{if(G.state!=='play')return;if(P.guard){sfx.guard();e.state='blocked';e.st=0;P.usedG=true;P.ki=Math.min(100,P.ki+6);fx.impact(camera.position.clone().add(V(0,-.15,-.5).applyQuaternion(camera.quaternion)),.35,'#7dffb0');G.shake=Math.max(G.shake,.25);return}
    P.hp=Math.max(0,P.hp-n);sfx.hurt();hurtA=.85;G.shake=Math.max(G.shake,.7);P.combo=0},
  onWarn:e=>{sfx.warn()},
  onKill:(e,kind)=>{P.score+=e.T.hp*20*(P.fury>0?2:1);G.stats.ko=(G.stats.ko||0)+1;G.hitStop=Math.max(G.hitStop,.12);if(G.mode&&G.mode.onKill)G.mode.onKill(e)},
  onSmash:(list,c)=>{if(Math.random()<.5)sfx.hit(list[0].M.snd,.7);fx.dust(c,.4,list[0].M.dust,4)}};
function spawn(tipo,pos){const e=new Automa(ectx,tipo,pos);foes.push(e);return e}

/* ---------------- modalità ---------------- */
// cortile libero
function buildDojo(){newWorld();S.backdrop(0,-6,24);
  B.makiwara(F,-1.05,-2.1);B.manichino(F,1.25,-2.5,.3);B.vaso(F,-2.25,-2.7,1.1);B.vaso(F,-2.75,-3.35,.9);B.barile(F,-3.1,-2.2);
  B.pila(F,2.75,-3.1,3,.58);
  B.mattoni(F,0,-4.9,0,6.4,2.25);
  B.intonaco(F,-4.3,-5.2,Math.PI/2,7.6,3);B.intonaco(F,4.3,-5.2,Math.PI/2,7.6,3);
  B.lanterna(F,S,-2.1,-6.6);B.lanterna(F,S,2.1,-6.6);B.paravento(F,.4,-6.4,.25,2,1.8);
  B.albero(F,-3.2,-8.3,4.8,'susino');B.albero(F,3.3,-8.8,5.2,'pino');B.bambu(F,-1.2,-8.6,5);
  B.portico(F,1.4,-9.6,2.4,2.6,'legno');
  B.pietra(F,0,-12,0,10,3.2);B.albero(F,-2,-13.8,5.5,'susino')}
// sfondamento: sezioni di un vicolo, ognuna chiusa da un muro da abbattere
const SEZ=[
  {nome:'Il vicolo',foes:['legno'],build:(z)=>{B.pila(F,1.7,z-2.7,3,.56);B.vaso(F,-1.9,z-2.3);B.vaso(F,-2.4,z-3.1,.8);B.makiwara(F,-.9,z-2.6);B.mattoni(F,0,z-6.6,0,6.4,2.6,{tag:'fine0'})}},
  {nome:'Il canneto',foes:['legno','lesto'],build:(z)=>{B.bambu(F,-1.7,z-3,5);B.bambu(F,1.8,z-3.8,5);B.albero(F,.2,z-5,4.2,'susino');B.intonaco(F,0,z-6.6,0,6.4,2.6,{tag:'fine1',col:new THREE.Color().setHSL(.07,.4,.7)})}},
  {nome:'Le lanterne',foes:['pietra'],build:(z)=>{B.lanterna(F,S,-1.9,z-2.4);B.lanterna(F,S,1.9,z-2.4);B.portico(F,0,z-4.3,2.4,2.6,'legno');B.vaso(F,-.8,z-3);B.pietra(F,0,z-6.6,0,6.4,2.7,{tag:'fine2'})}},
  {nome:'Il giardino',foes:['legno','legno','lesto'],build:(z)=>{B.albero(F,-1.9,z-3.6,4.6,'pino');B.albero(F,2,z-4.3,4.4,'susino');B.paravento(F,-.2,z-2.5,-.1,1.8);B.barile(F,2.3,z-2.2);B.barile(F,2.6,z-2.8);B.mattoni(F,0,z-6.6,0,6.4,2.8,{tag:'fine3',spessore:.45})}},
  {nome:'Il portone',foes:['pietra','lesto','legno'],build:(z)=>{B.colonna(F,-1.6,z-3,2.5,.26);B.colonna(F,1.6,z-3,2.5,.26);B.pila(F,-2.2,z-4.6,2,.55);B.pila(F,2.2,z-4.4,2,.55);
    B.portone(F,0,z-6.6,2.8,2.9,{tag:'fine4'});B.pietra(F,-2.6,z-6.6,0,1.2,3.4);B.pietra(F,2.6,z-6.6,0,1.2,3.4)}}];
function buildPercorso(){newWorld();S.backdrop(0,-24,26,Math.PI*1.4);
  SEZ.forEach((s,k)=>{const z=-k*9;s.build(z);B.intonaco(F,-3.4,z-4.1,Math.PI/2,9,3.1,{col:new THREE.Color().setHSL(.08,.3,k%2?.74:.68)});B.intonaco(F,3.4,z-4.1,Math.PI/2,9,3.1,{col:new THREE.Color().setHSL(.08,.3,k%2?.68:.74)})});
  B.pietra(F,0,-50,0,8,4)}
const breachN=k=>{let n=0;for(const p of F.statics)if(p.tag==='fine'+k&&Math.abs(p.pos.x)<1.05&&p.pos.y<1.95)n++;return n};
// assedio: cortile circolare, ondate di automi che sfondano le mura
const ONDATE=[['legno','legno'],['legno','lesto','legno'],['lesto','lesto','legno','legno'],['pietra','legno','legno'],['pietra','pietra','lesto','lesto']];
function buildArena(){newWorld();S.backdrop(0,0,22,Math.PI*1.3);
  const R=8.6,segs=7;for(let i=0;i<segs;i++){const a=-1+i*(2/(segs-1)),x=Math.sin(a)*R,z=-Math.cos(a)*R,ry=-a;const t=i%3;
    if(t===0)B.mattoni(F,x,z,ry,3.4,2.4);else if(t===1)B.pietra(F,x,z,ry,3.4,2.6);else B.intonaco(F,x,z,ry,3.4,2.8)}
  for(const a of[-1.15,-.55,0,.55,1.15]){const r=R+1.6;B.albero(F,Math.sin(a)*r,-Math.cos(a)*r,rand(4.6,5.6),pick(['susino','pino']))}
  B.lanterna(F,S,-2.6,-4.4);B.lanterna(F,S,2.6,-4.4);B.makiwara(F,-1.2,-2.3);B.manichino(F,1.4,-2.8,.2);B.pila(F,-3.2,-3.2,2,.56);B.vaso(F,3.1,-3);B.vaso(F,3.5,-3.6,.8);
  B.colonna(F,-4.6,-6,2.6);B.colonna(F,4.6,-6,2.6);B.bambu(F,-5.6,-3.2,4);B.bambu(F,5.6,-3.4,4)}

const best=store.get('best',{});
const MODES={
  dojo:{key:'dojo',name:'Cortile libero',
    start(){$('#drill').hidden=G.input!=='hand';buildDojo();P.infinite=infOn;$('#side').classList.add('on');$('#hpbar').style.visibility='hidden';
      G.timers.push({t:.3,fn:()=>banner('Cortile libero',G.input==='hand'?'Pugni verso la webcam, palmi aperti, fendenti di taglio':'Clic: pugno · destro: palmo · trascina: fendente',3.5)})},
    update(dt){fx.petals(V(0,0,-6),dt);$('#mstat').textContent=`Distruzione ${Math.round(F.pct()*100)}% · colpi ${ORDER.filter(k=>P.used.has(k)||(k==='guardia'&&P.usedG)).length}/${ORDER.length}`;
      const p=Math.round(F.pct()*100);if(p>=(this.next||25)&&p<100){toast(p+'% del cortile distrutto','#ffd27a');this.next=(this.next||25)+25}},
    end(){setDrill(false);$('#side').classList.remove('on');$('#hpbar').style.visibility='';this.next=0}},
  percorso:{key:'percorso',name:'Sfondamento',
    start(){buildPercorso();P.infinite=false;this.k=0;this.walk=0;this.n0=SEZ.map((s,k)=>breachN(k));this.enter(0)},
    enter(k){this.k=k;this.open=false;this.spawned=false;const s=SEZ[k];banner(`${k+1}/${SEZ.length} · ${s.nome}`,k===0?'Abbatti chi ti sbarra la strada, poi sfonda il muro':'Sfonda il muro per passare',2.4,'#ffd8b8');
      G.timers.push({t:1.2,fn:()=>{s.foes.forEach((t,i)=>G.timers.push({t:i*1.1,fn:()=>spawn(t,V(rand(-1.6,1.6),0,-k*9-5.2))}));this.spawned=true}})},
    update(dt){const k=this.k,alive=foes.filter(e=>e.alive).length,left=breachN(k),need=Math.ceil(this.n0[k]*.3);
      $('#mstat').textContent=`Sezione ${k+1}/${SEZ.length} · avversari ${alive} · muro ${left<=need?'aperto':Math.round((1-(left-need)/(this.n0[k]-need))*100)+'%'} · ${Math.round(G.time-G.stats.t0)} s`;
      if(this.walk>0){this.walk-=dt;camT.z=lerp(-(k-1)*9,-k*9,1-clamp(this.walk/1.8,0,1));if(this.walk<=0)camT.z=-k*9;return}
      if(!this.open&&this.spawned&&alive===0&&left<=need){this.open=true;
        if(k===SEZ.length-1){G.timers.push({t:1.2,fn:()=>endMode(true)});banner('Portone abbattuto!','',2.4,'#ffe2a0');sfx.win()}
        else{banner('Varco aperto!','Avanti',1.4,'#ffe2a0');P.hp=Math.min(100,P.hp+15);G.timers.push({t:1,fn:()=>{this.walk=1.8;this.enter(k+1)}})}}
      else if(!this.open&&this.spawned&&alive===0&&!this.hinted){this.hinted=true;banner('Ora il muro','Sfondalo al centro: palmo e doppio palmo lo scagliano via',2.2)}
      if(P.hp<=0)endMode(false)},
    onKill(){this.hinted=false},
    end(){this.walk=0;camT.z=0}},
  assedio:{key:'assedio',name:'Assedio',
    start(){buildArena();P.infinite=false;this.w=-1;this.next=1.5;this.pending=0;this.wait=false;ectx.aggr=1},
    update(dt){const alive=foes.filter(e=>e.alive).length+this.pending;$('#mstat').textContent=`Ondata ${Math.max(1,this.w+1)}/${ONDATE.length} · avversari ${alive} · ${Math.round(G.time-G.stats.t0)} s`;
      if(alive===0&&this.next<=0&&!this.wait){if(this.w>=ONDATE.length-1){endMode(true);sfx.win();return}this.wait=true;G.timers.push({t:2.2,fn:()=>{this.wave();this.wait=false}});if(this.w>=0){toast('Ondata superata','#bfffd8');P.hp=Math.min(100,P.hp+10)}}
      this.next-=dt;if(P.hp<=0)endMode(false)},
    wave(){this.w++;const L=ONDATE[this.w];ectx.aggr=1+this.w*.12;banner(`Ondata ${this.w+1}`,L.map(t=>TIPI[t].nome).filter((v,i,a)=>a.indexOf(v)===i).join(' · '),2.2,'#ffd8b8');
      this.pending=L.length;L.forEach((t,i)=>G.timers.push({t:.6+i*1.3,fn:()=>{this.pending--;const a=rand(-.75,.75),r=rand(11.5,13);spawn(t,V(Math.sin(a)*r,0,-Math.cos(a)*r))}}))},
    end(){ectx.aggr=1}}};
let infOn=true,lastKey='dojo';
function startMode(k){sfx.init();cleanup();lastKey=k;G.mode=MODES[k];G.state='play';G.stats={t0:G.time};G.timers=[];
  Object.assign(P,{hp:100,ki:100,combo:0,comboT:0,fury:0,score:0,guard:false,used:new Set(),usedG:false});camT.set(0,1.62,0);CAM.copy(camT);
  $('#mname').textContent=G.mode.name;['menu','over','start'].forEach(s=>$('#'+s).classList.remove('on'));$('#hud').classList.add('on');$('#gest').classList.add('on');$('#btnbar').classList.add('on');$('#tbtn').classList.toggle('on',isTouch&&G.input!=='hand');
  Mano.resetMotion();G.mode.start();Mano.showChips(true);arms.show(true)}
function cleanup(){if(G.mode&&G.mode.end)G.mode.end();G.mode=null;pend.length=0;for(const e of foes)if(e.alive)e.dispose();foes=[];$('#warn').classList.remove('on')}
function endMode(win){if(G.state!=='play')return;const m=G.mode;G.state='result';
  const t=Math.round(G.time-G.stats.t0),k=m.key;const rec=best[k];let isBest=false;if(win&&(rec==null||P.score>rec.score)){best[k]={score:P.score,t};store.set('best',best);isBest=true}
  $('#otitle').textContent=win?'Vittoria':'Sei a terra';$('#otitle').style.color=win?'#ffe2a0':'#ffb0a6';
  const st=[['Punti',P.score.toLocaleString('it-IT')],['Tempo',t+' s'],['Avversari a terra',G.stats.ko||0],['Distruzione',Math.round(F.pct()*100)+'%']];
  $('#ostats').innerHTML='';for(const [a,v] of st){const d=document.createElement('div'),b=document.createElement('b'),s=document.createElement('span');b.textContent=v;s.textContent=a;d.append(b,s);$('#ostats').append(d)}
  $('#obest').textContent=isBest?'Nuovo record!':rec?`Record: ${rec.score.toLocaleString('it-IT')} punti`:'';
  setTimeout(()=>$('#over').classList.add('on'),win?600:1200);if(!win)banner('Sei a terra','',2,'#ff8a7a')}
function goMenu(){cleanup();setPause(false);G.state='menu';$('#hud').classList.remove('on');$('#gest').classList.remove('on');$('#btnbar').classList.remove('on');$('#tbtn').classList.remove('on');$('#over').classList.remove('on');$('#side').classList.remove('on');
  $('#menu').classList.add('on');for(const k of['percorso','assedio']){const r=best[k];$('#rec_'+k).textContent=r?`Record ${r.score.toLocaleString('it-IT')} punti`:''}
  $('#menuNote').textContent=G.input==='hand'?'Punta una voce con la mano e tienila ferma per un secondo, oppure cliccala.':'';
  if(!F||G.menuWorld!=='dojo'){buildDojo();G.menuWorld='dojo'}}
function setPause(on){on=!!on&&G.state==='play';if(on===!!G.paused)return;G.paused=on;Mano.resetMotion();$('#pause').classList.toggle('on',on)}
$('#infBtn').onclick=()=>{infOn=!infOn;P.infinite=infOn;$('#infBtn').textContent='Energia infinita: '+(infOn?'sì':'no');$('#infBtn').setAttribute('aria-pressed',String(infOn))};
$('#foeBtn').onclick=()=>{sfx.ui();spawn(pick(['legno','legno','lesto','pietra']),V(rand(-1.5,1.5),0,-7.5))};
$('#mBack').onclick=()=>{$('#menu').classList.remove('on');$('#start').classList.add('on');G.state='start'};
$('#bMenu').onclick=goMenu;
{const g=$('#gBtn');g.addEventListener('pointerdown',e=>{e.preventDefault();M.keys.Space=true});for(const x of['pointerup','pointercancel','pointerleave'])g.addEventListener(x,()=>{M.keys.Space=false});
 $('#tBtn').addEventListener('pointerdown',e=>{e.preventDefault();M.ev.push({t:'terremoto',x:.5,y:.6,dx:0,dy:1,h:1,pow:1.2})})}$('#pauseBtn').onclick=()=>setPause(true);$('#resumeBtn').onclick=()=>setPause(false);$('#pmenuBtn').onclick=()=>goMenu();$('#menuBtn').onclick=goMenu;
const go=k=>{G.menuWorld=null;startMode(k)};
$('#mDojo').onclick=()=>go('dojo');$('#mPerc').onclick=()=>go('percorso');$('#mAss').onclick=()=>go('assedio');
$('#bRetry').onclick=()=>go(lastKey);$('#resetBtn').onclick=()=>{sfx.ui();go('dojo')};

/* ---------------- opzioni e avvio ---------------- */
{const w=$('#colors');for(const [n,c] of COLORS){const b=document.createElement('button');b.type='button';b.title=n;b.setAttribute('aria-label','Colore dei colpi: '+n);b.style.background=c;b.style.color=c;b.setAttribute('aria-pressed',String(c===color));
  b.onclick=()=>{color=c;store.set('color',c);arms.setColor(c);document.documentElement.style.setProperty('--acc',c);w.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))};w.append(b)}
 const s=$('#sens');s.value=Mano.sens.v;s.oninput=()=>{Mano.sens.v=+s.value;store.set('sens',Mano.sens.v)};
 $('#recal').onclick=()=>{Mano.resetCal();$('#recal').textContent='Calibrazione azzerata: si rifà al prossimo avvio'}}
$('#bMouse').onclick=()=>{sfx.init();G.input='mouse';fillHow();$('#start').classList.remove('on');goMenu()};
$('#bHand').onclick=async()=>{sfx.init();$('#err').textContent='';const L=$('#loading');L.classList.add('on');
  try{await Mano.startHand((t,p,sub)=>{if(t)$('#ltxt').textContent=t;if(p!=null)$('#lbar').style.width=p+'%';$('#lsub').textContent=sub||''});
    L.classList.remove('on');$('#start').classList.remove('on');$('#cam').classList.add('on');G.input='hand';fillHow();
    if(!Mano.hasCal())Mano.Calib.start(msg=>{goMenu();banner(msg,'',2.4)});else goMenu()}
  catch(e){L.classList.remove('on');console.warn(e);const blocked=e&&(e.name==='NotAllowedError'||e.name==='SecurityError'||e.name==='NoMedia');
    $('#err').textContent=blocked?'La webcam è bloccata in questa pagina. Se la stai guardando dentro Claude, apri il gioco dal tuo sito (dove gira anche Aura) e consenti la fotocamera. Intanto puoi giocare con mouse e tastiera.'
      :e&&e.name==='NotFoundError'?'Nessuna webcam trovata. Puoi giocare con mouse e tastiera.':'Non sono riuscito ad avviare il riconoscimento delle mani ('+(e&&e.message||e)+'). Riprova dal tuo sito o gioca con mouse e tastiera.'}};
$('#calSkip').onclick=()=>Mano.Calib.end('Calibrazione saltata');

/* menu con la mano: si punta e si tiene fermo un secondo */
let dwEl=null,dwT=0;
function handCursor(dt){const cur=$('#cur'),I=Mano.I,active=G.input==='hand'&&(G.state!=='play'||G.paused)&&I.seen&&I.hands.length;
  cur.classList.toggle('on',!!active);if(!active){if(dwEl){dwEl.querySelector('.dw')?.remove();dwEl=null}return}
  const h=I.hands.reduce((a,b)=>b.size>a.size?b:a),p=Mano.toScreen(h.cx,h.cy),x=p.x*innerWidth,y=p.y*innerHeight;cur.style.left=x+'px';cur.style.top=y+'px';
  const el=document.elementFromPoint(x,y),b=el&&el.closest('button.dwell');
  if(b!==dwEl){if(dwEl)dwEl.querySelector('.dw')?.remove();dwEl=b;dwT=0;if(b){const s=document.createElement('span');s.className='dw';b.append(s)}}
  if(b&&b.offsetParent){dwT+=dt;b.querySelector('.dw').style.width=Math.min(100,dwT/1.1*100)+'%';if(dwT>1.1){dwT=-9;sfx.ui();b.querySelector('.dw')?.remove();dwEl=null;b.click()}}}

/* ---------------- ciclo ---------------- */
let last=performance.now();G.timers=[];
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;step(dt);composer.render();requestAnimationFrame(frame)}
function step(dt){G.time+=dt;
  if(G.input==='hand'){Mano.detect();Mano.camWatch(true)}
  const inp=G.input==='hand'?handIntent():mouseIntent();
  handCursor(dt);
  const play=G.state==='play'&&!G.paused;
  G.hitStop=Math.max(0,G.hitStop-dt);const gdt=play?(G.hitStop>0?dt*.12:dt):(G.state==='menu'||G.state==='start'||G.state==='result'?dt:0);
  if(play){if(Mano.I.guard&&!P.guard)coach('guardia');P.guard=inp.guard;for(const ev of inp.events)doStrike(ev);
    for(let i=pend.length-1;i>=0;i--){pend[i].t-=dt;if(pend[i].t<=0){const e=pend.splice(i,1)[0].ev;resolve(e)}}
    P.comboT=Math.max(0,P.comboT-dt);if(P.comboT<=0)P.combo=0;P.fury=Math.max(0,P.fury-dt);
    if(!P.infinite)P.ki=Math.min(100,P.ki+dt*2.5);else P.ki=100}
  else inp.events.length=0;
  const tdt=play?gdt:0;for(let i=G.timers.length-1;i>=0;i--){const t=G.timers[i];t.t-=tdt;if(t.t<=0){G.timers.splice(i,1);t.fn()}}
  if(play){for(const e of foes)e.update(gdt,foes);foes=foes.filter(e=>e.alive);G.mode.update(dt)}
  if(F)F.update(gdt);fx.update(gdt);if(S){S.sky.u.uTime.value+=dt;S.follow(V(CAM.x,0,CAM.z-6))}
  arms.update(dt,window.__manoProva||{hands:G.state==='play'&&!G.paused?inp.arms:[null,null],guard:play&&P.guard,fury:P.fury>0?1:0});arms.show(G.state==='play');
  // camera: passo in avanti tra le sezioni, piccolo ondeggiamento e tremore
  CAM.lerp(camT,1-Math.exp(-dt*6));G.shake=Math.max(0,G.shake-dt*2.2);const sh=G.shake*G.shake*.06,walk=G.mode&&G.mode.walk>0?Math.sin(G.time*9)*.03:0;
  camera.position.set(CAM.x+rand(-1,1)*sh,CAM.y+rand(-1,1)*sh+walk,CAM.z);
  const m=inp.marks&&inp.marks[0];const ax=G.state==='play'&&m?(m.x-.5):0,ay=G.state==='play'&&m?(.5-m.y):0;
  camera.rotation.set(-.06+ay*.04+rand(-1,1)*sh*.2,-ax*.05+(G.state==='menu'||G.state==='start'?Math.sin(G.time*.12)*.18:0),rand(-1,1)*sh*.12);
  updHud(dt,inp)}
buildDojo();G.menuWorld='dojo';
requestAnimationFrame(frame);
window.__I={Mano,fx,sim:(sec,dt=1/30)=>{for(let t=0;t<sec;t+=dt)step(dt)},G,P,I:Mano.I,get F(){return F},foes:()=>foes,go,goMenu,setPause,camera,scene,M,doStrike,VERSIONE,colpi,arms,spawn};

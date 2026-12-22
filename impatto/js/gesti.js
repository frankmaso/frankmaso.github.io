// Riconoscitore dei colpi dalla webcam.
// Coordinate specchiate in unità di altezza del fotogramma. Tempi in secondi.
//
// Come funziona (versione 1.2, più tollerante):
// - la mano non deve fermarsi in una posa precisa: basta un attimo di quiete, anche un solo fotogramma;
// - il colpo si misura in modo CUMULATIVO dall'inizio dello scatto: quanto è cresciuta la mano
//   (= si è avvicinata alla webcam) e quanto si è spostata, non solo la velocità fra due fotogrammi;
// - un pugno vero va verso il centro e un po' in alto: lo spostamento laterale non lo annulla più,
//   conta come pugno se la crescita è chiara;
// - se la webcam perde la mano a metà colpo (immagine mossa) il colpo parte lo stesso
//   con quello che si era misurato fino a lì.

const out=[];
// colpi completati fuori da sample() (mano persa durante lo scatto)
export function drain(){return out.splice(0)}

export function slot(i){
  return {i,x:i?.7:.3,y:.5,size:.1,seen:-10,vx:0,vy:0,label:null,hist:[],poses:[],v:0,
    ready:true,until:0,onset:null,base:null,pose:null,G:0,L:0,dx:0,dy:0,vmax:0,feedback:null,feedbackEnd:0};
}

// forma della mano per i colpi: tutto ciò che non è aperto conta come pugno
// (durante uno scatto il pugno viene spesso letto come "mezzo chiuso" o "coppa")
export function poseOf(h){
  if(h.st!=='open')return 'fist';
  return h.nz<.5?'taglio':'open';
}

// Confronta le due assegnazioni complete. Impara l'etichetta nella posizione
// iniziale per funzionare anche con webcam che invertono l'immagine.
export function assign(hands,slots,now){
  function cost(h,i){
    const s=slots[i],dt=now-s.seen;
    const match=h.label && h.label===s.label;
    const label=match?-.18:(h.label && s.label ? .14 : 0);
    if(dt>.32)return Math.abs(h.cx-(i?.7:.3))*.45+label+(slots[1-i].seen>now-.16 && !match ? .12 : 0);
    const t=Math.min(dt,.065);
    return Math.hypot((h.cx-s.x-s.vx*t)*h.asp,h.cy-s.y-s.vy*t)
      +.06*Math.abs(Math.log(h.size/s.size))+label;
  }
  const [a,b]=hands;
  const swap=cost(a,1)+(b?cost(b,0):0)<cost(a,0)+(b?cost(b,1):0);
  hands.forEach((h,j)=>{
    const i=swap?1-j:j,s=slots[i],dt=now-s.seen;
    h.slot=i;
    const lost=dt>.16||dt<=0||Math.hypot((h.cx-s.x)*h.asp,h.cy-s.y)>3*h.size
      ||Math.abs(Math.log(h.size/s.size))>.55;
    if(lost){
      // un colpo in corso non va perso: si chiude con le misure raccolte finora
      if(s.onset!=null && dt<=.3)finish(s,now,h);
      Object.assign(s,slot(i),{label:s.label,until:s.until,prev:s.prev,feedback:s.feedback,feedbackEnd:s.feedbackEnd});
    }
    const gain=lost?1:1-Math.exp(-dt*32);
    h.x=s.sx=lost?h.cx:s.sx+gain*(h.cx-s.sx);
    h.y=s.sy=lost?h.cy:s.sy+gain*(h.cy-s.sy);
    s.vx=lost?0:.35*s.vx+.65*(h.cx-s.x)/dt;
    s.vy=lost?0:.35*s.vy+.65*(h.cy-s.y)/dt;
    if(h.label && !s.label){
      s.votes=h.label===s.vote?s.votes+1:1;
      s.vote=h.label;
      if(s.votes>=3)s.label=h.label;
    }
    Object.assign(s,{x:h.cx,y:h.cy,size:h.size,seen:now});
  });
}

// la forma più frequente prima dello scatto (durante lo scatto la lettura è meno affidabile)
function strikePose(s){
  const t0=(s.onset??Infinity)+.02;
  let P=s.poses.filter(p=>p.t<=t0);if(!P.length)P=s.poses;
  const n={fist:0,open:0,taglio:0};for(const p of P)n[p.p]++;
  if(n.fist>=n.open+n.taglio)return 'fist';
  return n.taglio>n.open?'taglio':'open';
}

// G = quanto la mano si è avvicinata alla webcam, L = quanto si è spostata, entrambi in "unità colpo"
function classify(pose,G,L,dx,dy){
  if(G>=.7 && G>=.45*L)return pose==='fist'?'pugno':'palmo';
  if(L<.8)return null;
  if(pose!=='fist')return 'fendente';
  const x=Math.abs(dx),y=Math.abs(dy);
  if(y>1.15*x)return dy<0?'montante':'martello';
  return 'gancio';
}

function fire(s,now,G,L){
  const pose=strikePose(s);let t=classify(pose,G,L,s.dx,s.dy);
  const d=Math.hypot(s.dx,s.dy)||1,p=s.prev;
  s.onset=null;s.ready=false;s.until=now+.16;
  // ritorno in posizione dopo un colpo laterale (direzione opposta): non è un nuovo colpo
  if(t&&p&&now-p.t<.7&&t!=='pugno'&&t!=='palmo'&&(s.dx*p.dx+s.dy*p.dy)/d<-.35){s.prev=null;return}
  s.prev=t&&t!=='pugno'&&t!=='palmo'?{t:now,dx:s.dx/d,dy:s.dy/d}:null;
  s.feedback=t||'Gesto incerto';s.feedbackEnd=now+.35;
  if(!t)return;
  return {t,h:s.i,x:s.x,y:s.y,dx:s.dx/d,dy:s.dy/d,pow:Math.min(2.2,Math.max(1,s.vmax,G,L))};
}

// mano persa a metà colpo: parte il colpo se lo scatto era già ben avviato
function finish(s,now,h){
  if(h)measure(s,h,1);
  const m=Math.max(s.G,s.L);
  if(m<.3||(s.vmax<.6&&s.G<.35)){s.onset=null;return}
  const ev=fire(s,now,s.G/m,s.L/m);
  if(ev)out.push(ev);
}

// mani non più viste da qualche fotogramma mentre colpivano
export function expire(slots,now){
  for(const s of slots)if(s.onset!=null && now-s.seen>.18)finish(s,now,null);
  return drain();
}

function measure(s,h,sensitivity){
  const b=s.base;
  s.dx=(h.cx-b.cx)*h.asp/b.size;s.dy=(h.cy-b.cy)/b.size;
  s.G=Math.log(h.size/b.size)*sensitivity/.2;
  s.L=Math.hypot(s.dx,s.dy)*sensitivity/1.6;
}

export function sample(h,s,now,sensitivity){
  const pose=poseOf(h);
  s.poses.push({t:now,p:pose});
  while(now-s.poses[0].t>.4)s.poses.shift();
  // velocità istantanea su ~0.13 s (serve a capire quando parte lo scatto)
  const H=s.hist;
  H.push({t:now,x:h.cx*h.asp,y:h.cy,size:h.size,cx:h.cx,cy:h.cy});
  while(now-H[0].t>.135)H.shift();
  const r=H[0],dt=now-r.t;
  let side=0,forward=0;
  if(dt>=.03){
    const scale=(h.size+r.size)*.5*dt;
    side=Math.hypot((h.cx*h.asp-r.x)/scale,(h.cy-r.y)/scale)*sensitivity/11;
    forward=Math.log(h.size/r.size)*sensitivity/(dt*2.15);
  }
  s.v=Math.max(side,Math.abs(forward));
  // posa attuale (per le mani a schermo e la guardia): la più frequente negli ultimi istanti
  const n={fist:0,open:0,taglio:0};for(const p of s.poses)if(now-p.t<.16)n[p.p]++;
  s.pose=n.fist>=n.open+n.taglio?'fist':n.taglio>n.open?'taglio':'open';

  // dopo un attimo di vera quiete il colpo seguente non è più un "ritorno"
  if(s.v<.3){s.quiet??=now;if(s.prev&&now-s.quiet>.35)s.prev=null}else s.quiet=null;
  if(now<s.until)return;
  // anche una crescita già netta rispetto all'ultima quiete fa partire lo scatto
  // (a 15-24 fps il primo fotogramma del pugno può non superare la soglia di velocità)
  const grown=s.base&&now-s.base.t<.3&&Math.log(h.size/s.base.size)*sensitivity/.2>=.35;
  const still=s.v<.43&&!grown;
  if(!s.ready){
    // dopo un colpo si riarma appena la mano si ferma (anche un solo fotogramma) o dopo mezzo secondo
    if(s.v<.3||now-s.until>.5){s.ready=true;s.base=null}
    else return;
  }
  if(s.onset==null){
    // la base è l'ultima posizione davvero ferma
    if(still){if(s.v<.3)s.base={t:now,cx:h.cx,cy:h.cy,size:h.size};return}
    // inizio dello scatto: la base è l'ultima posizione tranquilla (o quella di ~0.13 s fa)
    if(!s.base||now-s.base.t>.2)s.base={t:r.t,cx:r.cx,cy:r.cy,size:r.size};
    s.onset=now;s.vmax=0;
  }
  measure(s,h,sensitivity);
  s.vmax=Math.max(s.vmax,s.v);
  const age=now-s.onset;
  // movimento lento (riposizionamento) o mano che torna indietro: nessun colpo
  if(age>.38||s.G<-.7){s.onset=null;s.ready=false;s.base=null;return}
  // la mano si è fermata: se lo scatto era quasi completo vale come colpo
  if(still && age>.06){
    const m=Math.max(s.G,s.L);
    if(m>=.7&&s.vmax>=.75)return fire(s,now,s.G/m,s.L/m);
    if(m<.6){s.onset=null;s.base={t:now,cx:h.cx,cy:h.cy,size:h.size};return}
  }
  // serve uno scatto vero: picco di velocità sopra la soglia
  if(Math.max(s.G,s.L)<1||s.vmax<.75)return;
  return fire(s,now,s.G,s.L);
}

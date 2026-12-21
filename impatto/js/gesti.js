// Coordinate specchiate in unità di altezza del fotogramma. Tempi in secondi.
export function slot(i){
  return {x:i?.7:.3,y:.5,seen:-10,vx:0,vy:0,label:null,hist:[],v:0,ready:false,until:0};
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
    if(lost)Object.assign(s,slot(i),{label:s.label,until:s.until,quiet:null,onset:null,pose:null,feedbackEnd:0});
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

function classify(pose,vx,vy,side,forward){
  // Zona neutra fra assi e fra profondità e traslazione.
  if(forward>=1 && forward>1.3*side)
    return pose==='fist'?'pugno':pose==='open'?'palmo':null;
  if(side<1 || side<=1.3*Math.abs(forward))return null;
  const x=Math.abs(vx),y=Math.abs(vy);
  if(pose==='taglio' && x>.55*y)return 'fendente';
  if(pose!=='fist')return null;
  if(x>1.32*y)return 'gancio';
  if(y>1.32*x)return vy<0?'montante':'martello';
  return null;
}

export function sample(h,s,now,sensitivity){
  const pose=h.st==='fist'?'fist':h.st!=='open'?null:
    h.nz<.42?'taglio':h.nz>.64?'open':null;
  const H=s.hist;
  H.push({t:now,x:h.cx*h.asp,y:h.cy,size:h.size});
  while(now-H[0].t>.135)H.shift();
  const r=H[0],dt=now-r.t;
  if(dt<.04)return;
  const scale=(h.size+r.size)*.5*dt;
  const vx=(h.cx*h.asp-r.x)/scale,vy=(h.cy-r.y)/scale;
  const speed=Math.hypot(vx,vy),side=speed*sensitivity/11;
  const forward=Math.log(h.size/r.size)*sensitivity/(dt*2.15);
  s.v=Math.max(side,Math.abs(forward));
  // Un singolo fotogramma mosso non cambia la posa preparata.
  if(pose===s.pose)s.confirmed=now;
  if(s.ready && pose!==s.pose && now-s.confirmed<.08 && s.v<.43)return;
  if(s.v<.43){
    if(s.ready && pose===s.pose && s.onset!=null && now-s.onset<.15){
      s.onset=null;s.quiet=now;return;
    }
    s.onset=null;
    if(!pose || pose!==s.candidate || s.quiet==null){
      s.candidate=pose;s.quiet=now;s.ready=false;
    }
    if(pose && now>=s.until && now-s.quiet>=.055){
      s.pose=pose;s.confirmed=now;s.ready=true;
    }
    return;
  }
  s.quiet=null;
  if(!s.ready)return;
  s.onset??=now;
  if(s.v<1){
    if(now-s.onset>.15)s.ready=false;
    return;
  }
  // Anche un gesto ambiguo va esaurito prima del riarmo.
  const t=classify(s.pose,vx,vy,side,forward);
  s.ready=false;s.onset=null;s.until=now+.19;
  s.feedback=t||'Gesto incerto';
  s.feedbackEnd=now+.32;
  if(!t)return;
  return {t,h:h.slot,dx:vx/(speed||1),dy:vy/(speed||1),pow:Math.min(2.2,s.v)};
}

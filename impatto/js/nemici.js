// Avversari: automi da combattimento fatti di pezzi. Avanzano sfondando ciò che trovano, caricano il colpo e
// quando cedono si smontano in pezzi che finiscono nella fisica della scena.
import * as THREE from 'three';
import {clamp,lerp,rand,V} from './util.js?v=202612211412';
import {sfx} from './audio.js?v=202612211412';

const hsl=(h,s,l)=>new THREE.Color().setHSL(h,s,l);
export const TIPI={
  legno:{nome:'Automa di legno',mk:'automa',col:hsl(.03,.55,.34),hp:45,vel:1.5,dmg:8,carica:.75,scala:1,res:{}},
  pietra:{nome:'Guardiano di pietra',mk:'pietra',col:hsl(.08,.08,.55),hp:110,vel:.85,dmg:15,carica:1.05,scala:1.22,res:{pugno:.55,gancio:.6,montante:.7,fendente:.75,palmo:1.25,doppio:1.3,martello:1.5,terremoto:1.4}},
  lesto:{nome:'Ombra di bambù',mk:'bambu',col:hsl(.2,.45,.4),hp:28,vel:2.7,dmg:6,carica:.45,scala:.94,res:{}}};

// distanza minima tra la semiretta (o,d) e il segmento a-b: restituisce {dist, t lungo il raggio}
function raySeg(o,d,a,b){const u=d,v=V().subVectors(b,a),w=V().subVectors(o,a);const A=1,Bb=u.dot(v),C=v.dot(v),D=u.dot(w),E=v.dot(w),den=A*C-Bb*Bb;
  let s=den>1e-6?(Bb*E-C*D)/den:0,t=den>1e-6?(A*E-Bb*D)/den:E/C;s=Math.max(0,s);t=clamp(t,0,1);
  const pc=V().copy(o).addScaledVector(u,s),qc=V().copy(a).addScaledVector(v,t);return{dist:pc.distanceTo(qc),t:s,q:qc}}

export class Automa{
  constructor(ctx,tipo,pos){this.ctx=ctx;const T=this.T=TIPI[tipo];this.tipo=tipo;this.hp=this.max=T.hp;this.alive=true;this.s=T.scala;
    this.pos=pos.clone();this.vel=V();this.ry=0;this.state='walk';this.st=0;this.cd=rand(.6,1.6);this.walkT=rand(0,6);this.flash=0;this.air=false;this.stun=0;
    const F=ctx.F,mat=F.mat(T.mk),g=this.g=new THREE.Group();ctx.scene.add(g);this.parts=[];
    const eyeM=this.eyeM=new THREE.MeshBasicMaterial({color:new THREE.Color(1,.55,.2).multiplyScalar(2)});
    const part=(parent,geo,size,pos,col)=>{const m=new THREE.Mesh(F.geo(geo),mat.clone());m.material.color.copy(col||T.col);m.scale.copy(size);m.position.copy(pos);m.castShadow=true;
      const holder=new THREE.Group();holder.add(m);parent.add(holder);this.parts.push({m,geo,size});return holder};
    const piv=(parent,x,y,z)=>{const p=new THREE.Group();p.position.set(x,y,z);parent.add(p);return p};
    const s=this.s,c2=T.col.clone().offsetHSL(0,0,-.08);
    this.hip=piv(g,0,.95*s,0);part(this.hip,'box',V(.34,.18,.22).multiplyScalar(s),V());
    this.torso=piv(this.hip,0,.08*s,0);part(this.torso,'box',V(.46,.5,.28).multiplyScalar(s),V(0,.3*s,0));
    part(this.torso,'box',V(.3,.12,.3).multiplyScalar(s),V(0,.6*s,0),c2);part(this.hip,'box',V(.38,.07,.26).multiplyScalar(s),V(0,.08*s,0),new THREE.Color(.12,.1,.1));
    this.core=new THREE.Mesh(new THREE.CylinderGeometry(.06*s,.06*s,.02,16).rotateX(Math.PI/2),eyeM);this.core.position.set(0,.36*s,-.145*s);this.torso.add(this.core);
    this.head=piv(this.torso,0,.72*s,0);part(this.head,'box',V(.24,.26,.24).multiplyScalar(s),V(0,.12*s,0));
    for(const x of[-.06,.06]){const e=new THREE.Mesh(new THREE.BoxGeometry(.05*s,.025*s,.02),eyeM);e.position.set(x*s,.14*s,-.125*s);this.head.add(e)}
    this.arm=[];this.leg=[];
    for(const sd of[-1,1]){const sh=piv(this.torso,sd*.3*s,.5*s,0);part(sh,'ball',V(.16,.16,.16).multiplyScalar(s),V(),c2);part(sh,'cyl',V(.11,.32,.11).multiplyScalar(s),V(0,-.18*s,0));
      const el=piv(sh,0,-.36*s,0);part(el,'cyl',V(.1,.3,.1).multiplyScalar(s),V(0,-.15*s,0));const fist=piv(el,0,-.34*s,0);part(fist,'box',V(.13,.13,.13).multiplyScalar(s),V(),c2);this.arm.push({sh,el,fist});
      const hp=piv(this.hip,sd*.11*s,-.06*s,0);part(hp,'cyl',V(.14,.42,.14).multiplyScalar(s),V(0,-.21*s,0));const kn=piv(hp,0,-.43*s,0);part(kn,'cyl',V(.12,.4,.12).multiplyScalar(s),V(0,-.2*s,0));
      part(kn,'box',V(.15,.08,.25).multiplyScalar(s),V(0,-.42*s,-.04*s),c2);this.leg.push({hp,kn})}
    this.r=.36*s;this.place()}
  place(){this.g.position.copy(this.pos);this.g.rotation.y=this.ry}
  center(){return this.pos.clone().setY(this.pos.y+1.1*this.s)}
  // test del raggio contro il corpo (capsula verticale)
  rayHit(o,d,max){const a=this.pos.clone().setY(this.pos.y+.3*this.s),b=this.pos.clone().setY(this.pos.y+1.75*this.s),r=raySeg(o,d,a,b);
    if(r.dist<this.r+.08&&r.t<max)return{t:Math.max(0,r.t-this.r*.6),p:o.clone().addScaledVector(d,Math.max(0,r.t-this.r*.6))};return null}
  hit(dmg,dir,kind,p,o={}){if(!this.alive)return;const T=this.T,res=T.res[kind]??1;dmg*=res;this.hp-=dmg;this.flash=1;
    const F=this.ctx.F,fl=V(dir.x,0,dir.z).normalize();
    // schegge
    for(let i=0;i<Math.min(6,2+dmg/8);i++)F.add('chip',T.mk,p.clone().add(V(rand(-.1,.1),rand(-.1,.1),rand(-.1,.1))),new THREE.Quaternion().random(),V(.05,.04,.05).multiplyScalar(rand(.8,1.6)),{loose:true,v:dir.clone().multiplyScalar(rand(2,5)).add(V(rand(-2,2),rand(0,3),rand(-2,2))),w:V(rand(-9,9),rand(-9,9),rand(-9,9)),col:T.col});
    sfx.hit('automa',clamp(dmg/25,.3,1.3));
    const kb={pugno:2.4,gancio:3,palmo:6.5,doppio:9,montante:2,martello:1,terremoto:1.5,fendente:2.5}[kind]??2;
    this.vel.addScaledVector(fl,kb*(res<1?.6:1)*(this.tipo==='pietra'?.55:1));
    if(kind==='montante'){this.vel.y=Math.max(this.vel.y,(this.tipo==='pietra'?4:7));this.air=true}
    if(kind==='doppio'||kind==='palmo'){this.vel.y=Math.max(this.vel.y,kind==='doppio'?3:1.5);this.air=true}
    if(kind==='martello'||kind==='terremoto'){this.state='down';this.st=0;this.vel.y=Math.max(this.vel.y,kind==='terremoto'?3.5:1.2);this.air=true}
    else if(this.state==='windup'||this.state==='walk'||this.state==='idle'){this.state='stagger';this.st=0}
    if(this.hp<=0)this.die(dir,kind,o);return dmg}
  die(dir,kind,o={}){if(!this.alive)return;this.alive=false;const F=this.ctx.F;this.g.updateMatrixWorld(true);const pieces=[];
    const base=this.vel.clone().add(dir.clone().multiplyScalar(kind==='doppio'||kind==='palmo'?7:4));
    for(const pt of this.parts){const wp=V(),wq=new THREE.Quaternion(),ws=V();pt.m.matrixWorld.decompose(wp,wq,ws);
      const v=base.clone().add(V(rand(-1.5,1.5),rand(.5,3.5),rand(-1.5,1.5))).add(V().subVectors(wp,this.center()).multiplyScalar(4));
      const p=F.add(pt.geo,this.T.mk,wp,wq,pt.size,{loose:true,v,w:V(rand(-7,7),rand(-7,7),rand(-7,7)),col:pt.m.material.color});if(p)pieces.push(p)}
    // ucciso da un fendente: i pezzi sul piano vengono tagliati in due
    if(o.plane)for(const p of pieces){const wp=F.wp(p);if(Math.abs(o.plane.n.dot(V().subVectors(wp,o.plane.o)))<p.r*.8)F.slice(p,o.plane.n,o.plane.o,2.2)}
    sfx.hit('automa',1.4);sfx.crumble(.6);this.ctx.fx.dust(this.center(),.5,[.5,.4,.32],10);
    this.dispose();if(this.ctx.onKill)this.ctx.onKill(this,kind)}
  dispose(){this.ctx.scene.remove(this.g);for(const p of this.parts)p.m.material.dispose()}
  update(dt,foes){if(!this.alive)return;const ctx=this.ctx,cam=ctx.camPos(),T=this.T;this.st+=dt;this.flash=Math.max(0,this.flash-dt*4);
    const to=V(cam.x-this.pos.x,0,cam.z-this.pos.z),dist=to.length();to.normalize();
    const wantRy=Math.atan2(-to.x,-to.z);this.ry+=((wantRy-this.ry+Math.PI*3)%(Math.PI*2)-Math.PI)*(1-Math.exp(-dt*6));
    // fisica semplice del corpo (spinte, salti, caduta)
    this.vel.y-=9.8*dt;this.pos.addScaledVector(this.vel,dt);
    if(this.pos.y<=0){if(this.air&&this.vel.y<-6){sfx.hit('automa',.6);ctx.fx.dust(this.pos.clone().setY(.2),.4,[.55,.45,.38],6);if(this.hp>0){this.hp-=4;if(this.hp<=0){this.die(V(0,1,0),'caduta');return}}}
      this.pos.y=0;this.vel.y=0;this.air=false;this.vel.x*=Math.exp(-dt*7);this.vel.z*=Math.exp(-dt*7)}
    else{this.vel.x*=Math.exp(-dt*.6);this.vel.z*=Math.exp(-dt*.6)}
    // scagliato contro le strutture: le sfonda
    const sp=Math.hypot(this.vel.x,this.vel.z);
    if(sp>3.5||this.state==='walk'){const c=this.center(),hit=ctx.F.near(c,this.r+.15).filter(p=>!p.body&&p.alive);
      if(hit.length){const dir=sp>3.5?V(this.vel.x,0,this.vel.z).normalize():to.clone();const k=sp>3.5?sp*.8:2.2;
        ctx.F.hint={p:c,dir,push:1,r:3};ctx.F.detach(hit,()=>dir.clone().multiplyScalar(k*rand(.6,1.1)).add(V(rand(-.8,.8),rand(.5,2),rand(-.8,.8))),false,4);
        if(ctx.onSmash)ctx.onSmash(hit,c);if(sp>3.5)this.vel.multiplyScalar(.7);else this.st=Math.min(this.st,.2)}}
    // distanza dagli altri
    for(const f of foes)if(f!==this&&f.alive){const d=V(this.pos.x-f.pos.x,0,this.pos.z-f.pos.z),l=d.length();if(l<.9&&l>1e-3)this.pos.addScaledVector(d,(.9-l)/l*.5)}
    const near=1.7*this.s;
    switch(this.state){
      case'walk':{if(dist>near){const v=T.vel*(dist>6?1.15:1);this.pos.addScaledVector(to,v*dt);this.walkT+=dt*v*3.2}else{this.state='idle';this.st=0}break}
      case'idle':{this.cd-=dt;if(dist>near+.4){this.state='walk';break}if(this.cd<=0&&ctx.canAttack(this)){this.state='windup';this.st=0;ctx.onWarn&&ctx.onWarn(this)}break}
      case'windup':{if(this.st>=T.carica){this.state='strike';this.st=0;this.pos.addScaledVector(to,.25)}break}
      case'strike':{if(this.st>=.12&&!this.done){this.done=true;if(dist<near+.6)ctx.hurtPlayer(T.dmg,this)}if(this.st>.45){this.state='recover';this.st=0;this.done=false}break}
      case'recover':{if(this.st>.55){this.state='idle';this.cd=rand(.9,2)/(ctx.aggr||1)}break}
      case'stagger':{if(this.st>.4){this.state='idle';this.cd=rand(.4,1)}break}
      case'down':{if(this.st>1.3&&!this.air){this.state='idle';this.cd=rand(.6,1.2)}break}
      case'blocked':{if(this.st>.7){this.state='idle';this.cd=rand(.8,1.4)}break}}
    this.anim(dt);this.place()}
  anim(dt){const s=this.state,k=this.st,w=this.walkT,A=this.arm,L=this.leg;
    let sw=s==='walk'?Math.sin(w):0;L[0].hp.rotation.x=sw*.6;L[1].hp.rotation.x=-sw*.6;L[0].kn.rotation.x=Math.max(0,-sw)*.8;L[1].kn.rotation.x=Math.max(0,sw)*.8;
    // guardia alta
    let a0=-.6-sw*.3,a1=-.6+sw*.3,e0=-1.4,e1=-1.4,tor=0,lean=0,hipY=.95*this.s;
    if(s==='windup'){const p=clamp(k/this.T.carica,0,1);a1=-.6+p*1.3;e1=-1.9;tor=p*.5;lean=-p*.1}
    if(s==='strike'){const p=clamp(k/.12,0,1);a1=lerp(.7,-1.6,p);e1=lerp(-1.9,-.05,p);tor=lerp(.5,-.35,p);lean=.18*p}
    if(s==='recover'){a1=-1.2;e1=-.8;tor=-.2}
    if(s==='stagger'){lean=-.35*Math.sin(Math.min(1,k/.4)*Math.PI);a0=a1=.2;e0=e1=-.4}
    if(s==='down'){lean=-1.2*Math.min(1,k*4);hipY=lerp(.95*this.s,.35*this.s,Math.min(1,k*4));if(k>1)hipY=lerp(.35*this.s,.95*this.s,Math.min(1,(k-1)/.3)),lean*=1-Math.min(1,(k-1)/.3)}
    if(s==='blocked'){lean=-.25;a1=.4;e1=-.3}
    A[0].sh.rotation.x=a0;A[1].sh.rotation.x=a1;A[0].el.rotation.x=e0;A[1].el.rotation.x=e1;A[0].sh.rotation.z=.15;A[1].sh.rotation.z=-.15;
    this.torso.rotation.y=tor;this.hip.rotation.x=lean;this.hip.position.y=hipY+(s==='walk'?Math.abs(Math.cos(w))*.04:0);
    // occhi: più accesi mentre carica; lampo bianco quando colpito
    const glow=s==='windup'?1.5+Math.sin(k*30)*.8:1;this.eyeM.color.setRGB(1*glow*2,.5*glow,.15*glow);
    if(this.flash>0)for(const p of this.parts)p.m.material.emissive.setRGB(this.flash*.6,this.flash*.5,this.flash*.4);else if(this._f){for(const p of this.parts)p.m.material.emissive.setRGB(0,0,0)}this._f=this.flash>0}
}

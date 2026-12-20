// Mani in prima persona (solo le mani, niente braccia): palmo, dita a tre falangi con unghie e pollice.
// Ogni dito ha le sue articolazioni, che si muovono verso la posa voluta: pugno, mano aperta, mano di taglio.
import * as THREE from 'three';
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js?v=202612201317';
import {clamp,lerp,V} from './util.js?v=202612201317';

const ease=t=>1-Math.pow(1-clamp(t,0,1),3);
// profilo di un colpo: 0 → 1 (estensione) → 0, con una breve tenuta
const prof=t=>t<.3?ease(t/.3):t<.5?1:1-ease((t-.5)/.5);

// pelle con un leggero colore di sottopelle sui bordi (luce che "passa" ai lati)
function skinMat(){const m=new THREE.MeshStandardMaterial({color:0xc9a18c,roughness:.55,metalness:0});
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));totalEmissiveRadiance+=vec3(.55,.16,.1)*pow(rim,2.5)*.35;')};return m}
const nailMat=new THREE.MeshStandardMaterial({color:0xe8cfc6,roughness:.3});

// dita (mano destra, dita lungo +y, dorso verso +z, pollice dal lato -x)
const FINGERS=[// x alla base, lunghezze delle falangi, raggio, inclinazione laterale a mano aperta
  {x:-.031,y:.045,L:[.044,.026,.021],r:.0098,spread:.1},
  {x:-.0105,y:.049,L:[.049,.029,.023],r:.0102,spread:.02},
  {x:.0105,y:.046,L:[.046,.027,.022],r:.0097,spread:-.06},
  {x:.03,y:.038,L:[.035,.021,.019],r:.0086,spread:-.16}];
// pose: piegatura delle tre articolazioni (radianti), apertura laterale, pollice [rotazione base x,y,z, piega 1, piega 2]
const POSE={
  open:{curl:[.06,.1,.06],spread:1,thumb:[.4,-.45,.42,.18,.12]},
  fist:{curl:[1.55,1.75,1.1],spread:0,thumb:[.75,-.2,-.95,.35,.45]},
  taglio:{curl:[.02,.04,.02],spread:-.25,thumb:[.55,-.3,.25,.5,.35]},
  guard:{curl:[1.45,1.7,1.05],spread:0,thumb:[.75,-.2,-.95,.35,.45]}};

const cap=(r,l)=>new THREE.CapsuleGeometry(r,Math.max(.001,l-2*r*.8),6,12);
function makeHand(side){const skin=skinMat(),root=new THREE.Group(),hand=new THREE.Group();root.add(hand);
  if(side<0)hand.scale.x=-1;// mano sinistra = speculare
  // palmo leggermente bombato sul dorso, più spesso verso il polso
  const palm=new THREE.Mesh(new RoundedBoxGeometry(.084,.094,.03,4,.012),skin);palm.position.set(0,0,0);hand.add(palm);
  const heel=new THREE.Mesh(new THREE.SphereGeometry(.03,20,14),skin);heel.scale.set(1.05,.7,.5);heel.position.set(-.014,-.032,-.004);hand.add(heel);
  const hyp=new THREE.Mesh(new THREE.SphereGeometry(.026,20,14),skin);hyp.scale.set(.85,1.3,.5);hyp.position.set(.022,-.018,-.004);hand.add(hyp);
  // polso corto e fisso (niente avambraccio)
  const wrist=new THREE.Mesh(new THREE.CylinderGeometry(.03,.027,.06,20,1,true),skin);wrist.scale.set(1.1,1,.62);wrist.position.set(0,-.066,.002);hand.add(wrist);
  const fingers=FINGERS.map(f=>{const base=new THREE.Group();base.position.set(f.x,f.y,0);hand.add(base);
    const knuckle=new THREE.Mesh(new THREE.SphereGeometry(f.r*1.25,14,10),skin);knuckle.scale.set(1,.8,1);knuckle.position.z=.004;base.add(knuckle);
    const joints=[];let parent=base;
    f.L.forEach((l,k)=>{const j=new THREE.Group();parent.add(j);if(k)j.position.y=f.L[k-1];const r=f.r*(1-k*.08);
      const m=new THREE.Mesh(cap(r,l+r*.6),skin);m.position.y=l/2;m.scale.z=.9;j.add(m);
      if(k===2){const n=new THREE.Mesh(new RoundedBoxGeometry(r*1.5,l*.55,r*.5,2,r*.22),nailMat);n.position.set(0,l*.62,r*.7);j.add(n)}
      joints.push(j);parent=j});
    return{base,joints,f}});
  // pollice: base nel palmo, due falangi
  const tb=new THREE.Group();tb.position.set(-.034,-.024,-.004);hand.add(tb);
  const t0=new THREE.Mesh(cap(.0135,.05),skin);t0.position.y=.022;tb.add(t0);
  const t1=new THREE.Group();t1.position.y=.044;tb.add(t1);const m1=new THREE.Mesh(cap(.0115,.034),skin);m1.position.y=.016;t1.add(m1);
  const t2=new THREE.Group();t2.position.y=.03;t1.add(t2);const m2=new THREE.Mesh(cap(.0105,.03),skin);m2.position.y=.013;t2.add(m2);
  const tn=new THREE.Mesh(new RoundedBoxGeometry(.015,.016,.005,2,.003),nailMat);tn.position.set(0,.017,.008);t2.add(tn);
  const glow=new THREE.PointLight(0xffffff,0,1.2,2);hand.add(glow);
  root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.renderOrder=40}});
  const cur={curl:[.06,.1,.06],spread:1,thumb:[...POSE.open.thumb]};
  return{root,hand,fingers,thumb:[tb,t1,t2],skin,glow,side,cur,pos:V(side*.2,-.2,-.45),q:new THREE.Quaternion(),anim:null}}

export class Braccia{
  constructor(camera){this.cam=camera;this.arms=[makeHand(-1),makeHand(1)];for(const a of this.arms)camera.add(a.root);this.col=new THREE.Color(0x49b8ff);this.fury=0;this.visible=true}
  setColor(c){this.col.set(c)}
  show(v){this.visible=v;for(const a of this.arms)a.root.visible=v}
  // punto in coordinate di camera da coordinate di schermo 0..1 a profondità d
  sp(x,y,d,out=V()){const t=Math.tan(THREE.MathUtils.degToRad(this.cam.fov/2));return out.set((x-.5)*2*t*this.cam.aspect*d,(.5-y)*2*t*d,-d)}
  strike(i,ev){const a=this.arms[i];a.anim={t:0,dur:ev.t==='fendente'?.32:ev.t==='doppio'||ev.t==='terremoto'?.42:.3,ev};a.flash=1}
  pose(a,name,dt){const P=POSE[name],c=a.cur,k=1-Math.exp(-dt*(a.anim?32:18));
    for(let j=0;j<3;j++)c.curl[j]=lerp(c.curl[j],P.curl[j],k);c.spread=lerp(c.spread,P.spread,k);for(let j=0;j<5;j++)c.thumb[j]=lerp(c.thumb[j],P.thumb[j],k);
    a.fingers.forEach((F,n)=>{// il mignolo si chiude un po' prima, l'indice un po' dopo: pugno più naturale
      const lag=1+(n-1.5)*.05;F.base.rotation.z=F.f.spread*c.spread;F.joints.forEach((jt,j)=>{jt.rotation.x=-c.curl[j]*lag})});
    const t=c.thumb;a.thumb[0].rotation.set(-t[0],t[1],t[2]);a.thumb[1].rotation.x=-t[3];a.thumb[2].rotation.x=-t[4]}
  update(dt,st){// st: {hands:[{x,y,shape}|null,null], guard, fury}
    this.fury=lerp(this.fury,st.fury||0,1-Math.exp(-dt*4));
    this.arms.forEach((a,i)=>{const h=st.hands[i],sd=i?1:-1;const rest=this.sp(i?.75:.25,.84,.48);
      let target=h?this.sp(lerp(.5,h.x,.92),Math.max(.42,h.y),.46):rest,shape=h?h.shape||'open':'fist';
      const e=new THREE.Euler();
      // a riposo: pugni in guardia bassa, nocche in avanti
      if(shape==='fist')e.set(-1.15,sd*-.25,sd*-.35);else if(shape==='taglio')e.set(-.2,sd*-1.05,sd*-.1);else e.set(-.15,sd*.1,sd*-.15);
      if(st.guard){target=this.sp(i?.58:.42,.66,.4);e.set(-.5,sd*.3,sd*-.2);shape='guard'}
      if(a.anim){const an=a.anim,ev=an.ev;an.t+=dt;const k=an.t/an.dur,p=prof(k);
        const tp=this.sp(ev.x,ev.y,.9),k2=ease(Math.min(1,k/.32));
        switch(ev.t){
          case'pugno':case'gancio':{const back=this.sp(lerp(ev.x,i?.7:.3,.5),.78,.4);target=back.lerp(tp,p);
            if(ev.t==='gancio'){target.x+=Math.sin(k*Math.PI)*(ev.dx<0?.1:-.1);e.set(-1.4,sd*-.2,sd*-1.4)}else e.set(-1.45,sd*-.15,sd*-.25);shape='fist';break}
          case'palmo':case'doppio':{const c=ev.t==='doppio'?this.sp(ev.x+sd*.07,ev.y,.8):tp;target=this.sp(i?.62:.38,.76,.4).lerp(c,p);
            e.set(-.05-p*.25,sd*.05,sd*-.12);shape='open';break}
          case'fendente':{const d=V(ev.dx,-ev.dy,0).normalize(),c=this.sp(ev.x,ev.y,.7),from=c.clone().addScaledVector(d,-.28),to=c.clone().addScaledVector(d,.28);
            target=from.lerp(to,k2);target.z+=-.1*Math.sin(Math.min(1,k/.4)*Math.PI);if(k>.45)target.lerp(rest,ease((k-.45)/.55));
            // dita nel verso del taglio, palmo di lato: colpisce il bordo della mano
            const ang=Math.atan2(d.y,d.x);e.set(-.3,sd*-1.05,ang-Math.PI/2);shape='taglio';break}
          case'montante':{target=this.sp(ev.x,Math.min(.95,ev.y+.25),.42).lerp(this.sp(ev.x,ev.y-.1,.75),p);e.set(-.35,sd*-.2,sd*-.2);shape='fist';break}
          case'martello':case'terremoto':{const ox=ev.t==='terremoto'?sd*.05:0;target=this.sp(ev.x+ox,Math.max(.2,ev.y-.3),.5).lerp(this.sp(ev.x+ox,ev.y+.12,.75),p);e.set(-1.3,sd*-1.2,sd*-1.5);shape='fist';break}}
        if(k>=1)a.anim=null}
      const q=new THREE.Quaternion().setFromEuler(e),kk=1-Math.exp(-dt*(a.anim?40:14));a.pos.lerp(target,kk);a.q.slerp(q,kk);
      a.root.position.copy(a.pos);a.root.quaternion.copy(a.q);this.pose(a,shape,dt);
      a.flash=Math.max(0,(a.flash||0)-dt*4);const em=this.col.clone().multiplyScalar(a.flash*.5+this.fury*.25*(.7+.3*Math.sin(performance.now()/90)));
      a.skin.emissive.copy(em);a.glow.color.copy(this.col);a.glow.intensity=a.flash*1.2+this.fury*.5})}
}

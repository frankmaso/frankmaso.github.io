// Braccia in prima persona: pugni fasciati e mani aperte che seguono le tue mani e animano ogni colpo
import * as THREE from 'three';
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js';
import {clamp,lerp,V} from './util.js';

const ease=t=>1-Math.pow(1-clamp(t,0,1),3);
// profilo di un colpo: 0 → 1 (estensione) → 0, con una breve tenuta
const prof=t=>t<.3?ease(t/.3):t<.5?1:1-ease((t-.5)/.5);
function skinMat(){return new THREE.MeshStandardMaterial({color:0xd9a07c,roughness:.6,emissive:new THREE.Color(0,0,0)})}
function tapeMat(){return new THREE.MeshStandardMaterial({color:0xe4d3bd,roughness:.9,emissive:new THREE.Color(0,0,0)})}

function makeArm(side){const g=new THREE.Group(),skin=skinMat(),tape=tapeMat();
  // pugno chiuso
  const fist=new THREE.Group();
  const fb=new THREE.Mesh(new RoundedBoxGeometry(.088,.078,.1,3,.022),tape);fist.add(fb);
  for(let i=0;i<4;i++){const k=new THREE.Mesh(new RoundedBoxGeometry(.021,.03,.03,2,.009),skin);k.position.set(-.032+i*.0215,.022-Math.abs(i-1.5)*.004,-.052);fist.add(k)}
  const th=new THREE.Mesh(new RoundedBoxGeometry(.05,.024,.026,2,.01),skin);th.position.set(-side*.012,-.03,-.035);th.rotation.y=side*.5;fist.add(th);
  // mano aperta (palmo verso -z, dita in su)
  const palm=new THREE.Group();
  const pb=new THREE.Mesh(new RoundedBoxGeometry(.088,.09,.03,2,.012),tape);pb.position.y=.0;palm.add(pb);
  for(let i=0;i<4;i++){const f=new THREE.Mesh(new RoundedBoxGeometry(.019,.075-Math.abs(i-1.4)*.01,.02,2,.008),skin);f.position.set(-.031+i*.0205,.078-Math.abs(i-1.4)*.005,0);palm.add(f)}
  const pt=new THREE.Mesh(new RoundedBoxGeometry(.022,.06,.022,2,.009),skin);pt.position.set(side*-.058,.01,-.004);pt.rotation.z=side*.7;palm.add(pt);
  const hand=new THREE.Group();hand.add(fist,palm);palm.visible=false;
  const fore=new THREE.Mesh(new THREE.CylinderGeometry(.036,.046,1,12),skin);
  const wrap=new THREE.Mesh(new THREE.CylinderGeometry(.038,.04,.08,12),tape);
  const glow=new THREE.PointLight(0xffffff,0,1.2,2);hand.add(glow);
  hand.scale.setScalar(.88);g.add(hand,fore,wrap);g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.renderOrder=40;o.material.depthTest=true}});
  return{g,hand,fist,palm,fore,wrap,glow,mats:[skin,tape],side,pos:V(side*.2,-.2,-.45),q:new THREE.Quaternion(),anim:null,open:0}}

export class Braccia{
  constructor(camera){this.cam=camera;this.arms=[makeArm(-1),makeArm(1)];for(const a of this.arms)camera.add(a.g);this.col=new THREE.Color(0x49b8ff);this.fury=0;this.visible=true}
  setColor(c){this.col.set(c)}
  show(v){this.visible=v;for(const a of this.arms)a.g.visible=v}
  // punto in coordinate di camera da coordinate di schermo 0..1 a profondità d
  sp(x,y,d,out=V()){const t=Math.tan(THREE.MathUtils.degToRad(this.cam.fov/2));return out.set((x-.5)*2*t*this.cam.aspect*d,(.5-y)*2*t*d,-d)}
  // avvia l'animazione di un colpo sul braccio i
  strike(i,ev){const a=this.arms[i];a.anim={t:0,dur:ev.t==='fendente'?.32:ev.t==='doppio'||ev.t==='terremoto'?.42:.3,ev};a.flash=1}
  update(dt,st){// st: {hands:[{x,y,open}|null,null], guard, aim:{x,y}}
    const T=this.cam.fov;this.fury=lerp(this.fury,st.fury||0,1-Math.exp(-dt*4));
    this.arms.forEach((a,i)=>{const h=st.hands[i];const rest=this.sp(i?.74:.26,.86,.5);
      let target=h?this.sp(lerp(.5,h.x,.9),Math.max(.45,h.y),.48):rest,open=h?h.open:0;
      const q=new THREE.Quaternion();let tilt=i?-.25:.25;
      if(st.guard){target=this.sp(i?.56:.44,.62,.3);q.setFromEuler(new THREE.Euler(.3,0,i?-.55:.55));open=0}
      else q.setFromEuler(new THREE.Euler(.15,0,tilt*.4));
      if(a.anim){const an=a.anim,e=an.ev;an.t+=dt;const k=an.t/an.dur,p=prof(k);
        const tp=this.sp(e.x,e.y,.95),k2=ease(Math.min(1,k/.32));
        switch(e.t){
          case'pugno':case'gancio':{const back=this.sp(e.x*.4+(i?.6:.4)*.6,.8,.42);target=back.lerp(tp,p);if(e.t==='gancio'){target.x+=Math.sin(k*Math.PI)*(i?.12:-.12)*(e.dx<0?1:-1)}q.setFromEuler(new THREE.Euler(.05,0,(i?-1:1)*(e.t==='gancio'?1.2:.15)));open=0;break}
          case'palmo':case'doppio':{const c=e.t==='doppio'?this.sp(e.x+(i?.06:-.06),e.y,.85):tp;target=this.sp(i?.62:.38,.78,.42).lerp(c,p);q.setFromEuler(new THREE.Euler(-.15,0,(i?-1:1)*.2));open=1;break}
          case'fendente':{const d=V(e.dx,-e.dy,0).normalize(),c=this.sp(e.x,e.y,.75),from=c.clone().addScaledVector(d,-.28),to=c.clone().addScaledVector(d,.28);
            target=from.lerp(to,k2);target.z+=-.1*Math.sin(Math.min(1,k/.4)*Math.PI);if(k>.45)target.lerp(rest,ease((k-.45)/.55));
            const ang=Math.atan2(d.y,d.x);q.setFromEuler(new THREE.Euler(-.2,0,ang+(d.x<0?Math.PI/2:-Math.PI/2)));open=1;break}
          case'montante':{target=this.sp(e.x,Math.min(.95,e.y+.25),.45).lerp(this.sp(e.x,e.y-.1,.8),p);q.setFromEuler(new THREE.Euler(-1.1,0,(i?-1:1)*.1));open=0;break}
          case'martello':case'terremoto':{target=this.sp(e.x+(e.t==='terremoto'?(i?.05:-.05):0),Math.max(.2,e.y-.3),.55).lerp(this.sp(e.x+(e.t==='terremoto'?(i?.05:-.05):0),e.y+.12,.8),p);q.setFromEuler(new THREE.Euler(1.2,0,(i?-1:1)*1.4));open=0;break}}
        if(k>=1)a.anim=null}
      const kk=1-Math.exp(-dt*(a.anim?40:14));a.pos.lerp(target,kk);a.q.slerp(q,kk);a.open=lerp(a.open,open,1-Math.exp(-dt*25));
      a.hand.position.copy(a.pos);a.hand.quaternion.copy(a.q);a.fist.visible=a.open<.5;a.palm.visible=!a.fist.visible;
      // avambraccio: dal polso al gomito (fuori campo, in basso di lato)
      const wrist=V(0,-.04,.045).applyQuaternion(a.q).add(a.pos),elbow=wrist.clone().addScaledVector(V(i?.42:-.42,-.78,.46).normalize(),.36);
      const d=V().subVectors(wrist,elbow),len=d.length();a.fore.position.copy(elbow).addScaledVector(d,.5);a.fore.scale.set(1,len,1);a.fore.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());
      a.wrap.position.copy(wrist).addScaledVector(d,-.03);a.wrap.quaternion.copy(a.fore.quaternion);
      a.flash=Math.max(0,(a.flash||0)-dt*4);const em=this.col.clone().multiplyScalar(a.flash*.9+this.fury*.35*(.7+.3*Math.sin(performance.now()/90)));
      for(const m of a.mats)m.emissive.copy(em);a.glow.color.copy(this.col);a.glow.intensity=a.flash*1.5+this.fury*.6})}
}

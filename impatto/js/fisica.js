// Fisica della distruzione: pezzi (mattoni, blocchi, tronchi, foglie…) disegnati con InstancedMesh.
// Un pezzo è "statico" finché fa parte di una struttura appoggiata a terra; quando si stacca entra in un corpo rigido
// (anche composto da più pezzi: un pezzo di muro, un albero tagliato) che cade, rimbalza e si rompe all'impatto.
import * as THREE from 'three';
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js?v=202612221222';
import {clamp,rand,V,mkCanvas,fbm2,noise2} from './util.js?v=202612221222';

/* ---------------- materiali ---------------- */
export const MAT={
  mattone:{tough:1,dens:1.8,snd:'mattone',dust:[.62,.4,.32],rough:.95},
  pietra:{tough:1.8,dens:2.5,snd:'pietra',dust:[.6,.58,.54],rough:.9},
  intonaco:{tough:.8,dens:1.5,snd:'intonaco',dust:[.86,.8,.72],rough:.95},
  legno:{tough:1.1,dens:.7,snd:'legno',dust:[.52,.38,.24],rough:.8},
  bambu:{tough:.55,dens:.5,snd:'bambu',dust:[.64,.66,.38],rough:.55},
  corteccia:{tough:1.3,dens:.8,snd:'legno',dust:[.42,.32,.24],rough:.95},
  foglie:{tough:.05,dens:.08,snd:'foglie',dust:[.95,.66,.74],rough:.9,soft:true},
  ceramica:{tough:.22,dens:1.3,snd:'ceramica',dust:[.92,.9,.88],rough:.25},
  carta:{tough:.05,dens:.15,snd:'carta',dust:[.96,.9,.78],rough:1,soft:true},
  paglia:{tough:.45,dens:.35,snd:'legno',dust:[.82,.7,.42],rough:1},
  automa:{tough:1,dens:.9,snd:'automa',dust:[.42,.3,.24],rough:.5},
  ferro:{tough:3,dens:4,snd:'pietra',dust:[.4,.4,.42],rough:.4}};

function noiseTex(fn,S=128){const c=mkCanvas(S,S),g=c.getContext('2d'),im=g.createImageData(S,S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const v=clamp(fn(x/S,y/S),0,1)*255|0,i=(y*S+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}
  g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const edge=(u,v,w)=>Math.min(1,Math.min(u,v,1-u,1-v)/w);
const TEX={
  mattone:()=>noiseTex((u,v)=>(.78+fbm2(u*14,v*14,3)*.35+(noise2(u*90,v*90)>.55?-.18:0))*(.72+.28*edge(u,v,.08))),
  pietra:()=>noiseTex((u,v)=>(.74+fbm2(u*6,v*6,4)*.5+noise2(u*60,v*60)*.12)*(.8+.2*edge(u,v,.06))),
  intonaco:()=>noiseTex((u,v)=>(.88+fbm2(u*4,v*4,4)*.16+(Math.abs(fbm2(u*2+9,v*2,4))<.008?-.12:0))*(.86+.14*edge(u,v,.03))),
  legno:()=>noiseTex((u,v)=>{const g=Math.sin((u*14+fbm2(u*1.5,v*3,3)*2.2)*Math.PI);return(.8+g*.045+fbm2(u*6,v*40,2)*.1)*(.8+.2*edge(u,v,.04))}),
  bambu:()=>noiseTex((u,v)=>{const n=Math.abs(v-.5)>.46?.62:1;return(.86+Math.sin(u*120)*.04+fbm2(u*4,v*20,2)*.1)*n}),
  corteccia:()=>noiseTex((u,v)=>.6+fbm2(u*24,v*4,4)*.6-Math.abs(Math.sin(u*40+fbm2(u*3,v*3,2)*5))*.25),
  foglie:()=>noiseTex((u,v)=>.7+fbm2(u*18,v*18,3)*.85+noise2(u*57,v*57)*.38),
  ceramica:()=>noiseTex((u,v)=>Math.abs(v-.3)<.05||Math.abs(v-.75)<.03?.35:.95),
  carta:()=>noiseTex((u,v)=>{const f=Math.min(Math.abs(u-.5),Math.abs(v-.33),Math.abs(v-.66));return f<.02||edge(u,v,.05)<.6?.45:.95+fbm2(u*20,v*20,2)*.08}),
  paglia:()=>noiseTex((u,v)=>.7+Math.sin(v*160+fbm2(u*3,v*3,2)*8)*.15+fbm2(u*30,v*4,2)*.2),
  automa:()=>noiseTex((u,v)=>(.8+fbm2(u*5,v*5,3)*.2)*(.75+.25*edge(u,v,.07))),
  ferro:()=>noiseTex((u,v)=>.7+fbm2(u*8,v*8,3)*.3)};

/* ---------------- geometrie ---------------- */
function jitter(geo,a,seed){const p=geo.attributes.position,v=V();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);v.multiplyScalar(1+noise2(v.x*3.1+seed,v.z*3.3+v.y*2.7)*a);p.setXYZ(i,v.x,v.y,v.z)}geo.computeVertexNormals();return geo}
const turned=profile=>()=>new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32);
const GEO={
  vase:turned([[0,-.5],[.31,-.5],[.32,-.44],[.45,-.18],[.5,.1],[.48,.24],[.4,.36],[.21,.48],[.21,.5],[0,.5]]),
  neck:turned([[.4,-.5],[.34,-.16],[.35,.24],[.49,.33],[.5,.47],[.46,.5],[.3,.5],[.27,.3],[.26,-.46],[0,-.46]]),
  box:()=>new RoundedBoxGeometry(1,1,1,2,.07),cyl:()=>new THREE.CylinderGeometry(.5,.5,1,14,1),cone:()=>new THREE.CylinderGeometry(.12,.5,1,8,1),
  leaf:()=>jitter(new THREE.IcosahedronGeometry(.5,1),.28,3),chip:()=>jitter(new THREE.DodecahedronGeometry(.5,0),.3,7),ball:()=>new THREE.SphereGeometry(.5,16,10)};
const ROUND={leaf:1,chip:1,ball:1};

const _m=new THREE.Matrix4(),_v=V(),_v2=V(),_v3=V(),_q=new THREE.Quaternion(),_s=V(),ZERO=new THREE.Matrix4().makeScale(0,0,0);
const CORN=[];for(const x of[-.5,.5])for(const y of[-.5,.5])for(const z of[-.5,.5])CORN.push(V(x,y,z));
const AX=[V(1,0,0),V(0,1,0),V(0,0,1)];

export class Fisica{
  constructor(scene){this.scene=scene;this.root=new THREE.Group();scene.add(this.root);
    this.geos={};this.mats={};this.bk=new Map();this.statics=new Set();this.bodies=[];this.grid=new Map();this.maxR=1;
    this.total=0;this.gone=0;this.dirty=false;this.hint=null;this.onBreak=null;this.onImpact=null;this.nDyn=0;this.cap=2600}
  geo(k){return this.geos[k]||(this.geos[k]=GEO[k]())}
  mat(k){if(this.mats[k])return this.mats[k];const M=MAT[k];
    const m=new THREE.MeshStandardMaterial({map:TEX[k](),roughness:M.rough,metalness:k==='ferro'?.6:0});
    const relief={mattone:.013,pietra:.022,intonaco:.006,legno:.009,corteccia:.025,paglia:.012};
    if(relief[k]){m.bumpMap=m.map;m.bumpScale=relief[k]}
    if(k==='carta'){m.emissive=new THREE.Color(1,.72,.4);m.emissiveIntensity=.25;m.emissiveMap=m.map}
    if(k==='foglie'){m.alphaMap=m.map;m.alphaTest=.44;m.side=THREE.DoubleSide;m.emissive=new THREE.Color(.25,.12,.14);m.emissiveIntensity=.6}
    return this.mats[k]=m}
  bucket(g,mk){const key=g+'|'+mk;let b=this.bk.get(key);if(b)return b;
    const cap=g==='chip'?1800:mk==='mattone'||mk==='intonaco'||mk==='pietra'?2200:900;
    const im=new THREE.InstancedMesh(this.geo(g),this.mat(mk),cap);im.count=0;im.frustumCulled=false;im.castShadow=true;im.receiveShadow=true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);im.setColorAt(0,new THREE.Color(1,1,1));
    this.root.add(im);b={im,free:[],n:0,cap,dirty:false};this.bk.set(key,b);return b}
  alloc(b){if(b.free.length)return b.free.pop();if(b.n>=b.cap)return-1;const i=b.n++;b.im.count=b.n;return i}

  /* ---- creazione ---- */
  // aggiunge un pezzo statico (o libero se o.loose)
  add(g,mk,pos,q,size,o={}){const b=this.bucket(g,mk),i=this.alloc(b);if(i<0)return null;
    const p={b,i,g,mk,M:MAT[mk],s:size.clone(),pos:pos.clone(),q:q?q.clone():new THREE.Quaternion(),body:null,alive:true,nb:[],anchor:o.anchor,tag:o.tag||null,col:new THREE.Color(o.col??0xffffff),
      r:size.length()/2,m:size.x*size.y*size.z*MAT[mk].dens*(['cyl','vase','neck'].includes(g)?.78:ROUND[g]?.52:1),own:o.own||null};
    b.im.setColorAt(i,p.col);b.im.instanceColor.needsUpdate=true;
    if(o.loose){p.loose=true;this.makeBody([p],o.v||V(),o.w||V())}else{this.statics.add(p);this.gAdd(p);this.total++;this.maxR=Math.max(this.maxR,p.r);this.draw(p)}
    return p}
  box(mk,x,y,z,sx,sy,sz,ry=0,o){return this.add('box',mk,V(x,y,z),new THREE.Quaternion().setFromAxisAngle(AX[1],ry),V(sx,sy,sz),o)}
  link(a,b){if(a&&b&&a!==b&&!a.nb.includes(b)){a.nb.push(b);b.nb.push(a)}}
  // collega i pezzi che si toccano (scatole orientate approssimate con i loro ingombri)
  autoLink(list,pad=.05){const bb=list.map(p=>this.aabb(p));
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=bb[i],b=bb[j];
      if(a[0]-pad<=b[3]&&a[3]+pad>=b[0]&&a[1]-pad<=b[4]&&a[4]+pad>=b[1]&&a[2]-pad<=b[5]&&a[5]+pad>=b[2])this.link(list[i],list[j])}
    for(const p of list)if(p.anchor===undefined)p.anchor=bb[list.indexOf(p)][1]<.08}
  aabb(p){const wq=this.wq(p),wp=this.wp(p);let a=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    for(const c of CORN){_v.copy(c).multiply(p.s).applyQuaternion(wq).add(wp);a[0]=Math.min(a[0],_v.x);a[1]=Math.min(a[1],_v.y);a[2]=Math.min(a[2],_v.z);a[3]=Math.max(a[3],_v.x);a[4]=Math.max(a[4],_v.y);a[5]=Math.max(a[5],_v.z)}return a}

  /* ---- trasformazioni ---- */
  wp(p,out=V()){return p.body?out.copy(p.pos).applyQuaternion(p.body.q).add(p.body.pos):out.copy(p.pos)}
  wq(p,out=new THREE.Quaternion()){return p.body?out.multiplyQuaternions(p.body.q,p.q):out.copy(p.q)}
  draw(p){const s=p.shrink??1;_m.compose(this.wp(p,_v2),this.wq(p,_q),_s.copy(p.s).multiplyScalar(s));p.b.im.setMatrixAt(p.i,_m);p.b.dirty=true}

  /* ---- griglia spaziale dei pezzi statici ---- */
  gk(x,z){return((Math.floor(x/1.5)+2000)*4096)+(Math.floor(z/1.5)+2000)}
  gAdd(p){const k=p.gk=this.gk(p.pos.x,p.pos.z);let c=this.grid.get(k);if(!c)this.grid.set(k,c=[]);c.push(p)}
  gDel(p){const c=this.grid.get(p.gk);if(c){const i=c.indexOf(p);if(i>=0)c.splice(i,1)}}
  // tutti i pezzi vivi entro r da c (statici e in movimento)
  near(c,r,out=[]){const R=r+this.maxR,x0=Math.floor((c.x-R)/1.5),x1=Math.floor((c.x+R)/1.5),z0=Math.floor((c.z-R)/1.5),z1=Math.floor((c.z+R)/1.5);
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const cell=this.grid.get((x+2000)*4096+z+2000);if(!cell)continue;for(const p of cell)if(p.pos.distanceTo(c)<r+p.r*.6)out.push(p)}
    for(const b of this.bodies)if(b.pos.distanceTo(c)<r+b.r)for(const p of b.ps)if(this.wp(p,_v).distanceTo(c)<r+p.r*.6)out.push(p);
    return out}

  /* ---- corpi rigidi ---- */
  makeBody(ps,v,w){const b={pos:V(),q:new THREE.Quaternion(),v:v.clone(),w:w.clone(),ps:[],m:0,invI:1,r:0,sleep:0,asleep:false,life:0,hard:0};
    const wps=ps.map(p=>this.wp(p,V())),wqs=ps.map(p=>this.wq(p));
    for(let i=0;i<ps.length;i++){b.pos.addScaledVector(wps[i],ps[i].m);b.m+=ps[i].m}b.pos.multiplyScalar(1/b.m);
    let I=0;for(let i=0;i<ps.length;i++){const p=ps[i];if(!p.body){this.statics.delete(p);this.gDel(p);if(!p.loose){p.loose=true;this.gone++}}
      p.body=b;p.pos.copy(wps[i]).sub(b.pos);p.q.copy(wqs[i]);b.ps.push(p);I+=p.m*(p.pos.lengthSq()*.9+p.s.lengthSq()/12);b.r=Math.max(b.r,p.pos.length()+p.r)}
    b.invI=1/Math.max(I,1e-4);b.invM=1/b.m;b.single=ps.length===1;this.bodies.push(b);this.nDyn+=ps.length;return b}
  // divide un corpo composto in corpi singoli (con la velocità che ogni pezzo aveva)
  shatterBody(b){if(b.ps.length<2)return;this.killBody(b);
    for(const p of b.ps){const r=_v3.copy(p.pos).applyQuaternion(b.q),v=V().crossVectors(b.w,r).add(b.v);const wp=r.clone().add(b.pos),wq=new THREE.Quaternion().multiplyQuaternions(b.q,p.q);
      p.body=null;p.pos.copy(wp);p.q.copy(wq);this.makeBody([p],v.add(V(rand(-1,1),rand(0,1),rand(-1,1))),b.w.clone().add(V(rand(-2,2),rand(-2,2),rand(-2,2))))}}
  killBody(b){const i=this.bodies.indexOf(b);if(i>=0)this.bodies.splice(i,1);this.nDyn-=b.ps.length}
  impulse(b,at,J){b.asleep=false;b.sleep=0;b.v.addScaledVector(J,b.invM);_v.subVectors(at,b.pos).cross(J).multiplyScalar(b.invI);b.w.add(_v)}
  wake(c,r,push=0){for(const b of this.bodies){const d=b.pos.distanceTo(c);if(d<r+b.r){b.asleep=false;b.sleep=0;if(push){const k=push*(1-d/(r+b.r));b.v.add(_v.subVectors(b.pos,c).setY(0).normalize().multiplyScalar(k).setY(k*.6))}}}}

  // stacca dei pezzi statici: vel(p,wp) restituisce la velocità; group = i pezzi collegati volano insieme
  detach(list,vel,group=false,spin=2){list=list.filter(p=>p.alive);if(!list.length)return[];const out=[];
    const st=list.filter(p=>!p.body),dyn=list.filter(p=>p.body);
    if(group&&st.length){const set=new Set(st),seen=new Set();for(const p of st){if(seen.has(p))continue;const comp=[],q=[p];seen.add(p);
        while(q.length){const a=q.pop();comp.push(a);for(const n of a.nb)if(set.has(n)&&!seen.has(n)){seen.add(n);q.push(n)}}
        const c=V();for(const a of comp)c.add(a.pos);c.multiplyScalar(1/comp.length);
        out.push(this.makeBody(comp,vel(comp[0],c),V(rand(-spin,spin),rand(-spin,spin),rand(-spin,spin)).multiplyScalar(1/Math.sqrt(comp.length))))}}
    else for(const p of st)out.push(this.makeBody([p],vel(p,p.pos.clone()),V(rand(-spin,spin),rand(-spin,spin),rand(-spin,spin))));
    for(const p of dyn){const b=p.body;if(b.ps.length>1)this.shatterBody(b);const v=vel(p,this.wp(p,V()));p.body.v.lerp(v,.8);p.body.asleep=false;p.body.sleep=0;out.push(p.body)}
    if(st.length)this.dirty=true;return out}
  // rimuove un pezzo e lo riduce in schegge
  destroy(p,from,power=1){if(!p.alive)return;const wp=this.wp(p,V()),wq=this.wq(p);let bv=V();
    if(p.body){const b=p.body;bv.copy(b.v);if(b.ps.length>1){this.shatterBody(b)}this.killBody(p.body);p.body=null}
    else{this.statics.delete(p);this.gDel(p);this.dirty=true;if(!p.loose){p.loose=true;this.gone++}}
    this.free(p);
    const vol=p.s.x*p.s.y*p.s.z,M=p.M;if(this.onBreak)this.onBreak(p,wp,power);
    if(M.soft)return;
    const n=clamp(Math.round(vol*90),2,9),cs=Math.cbrt(vol/n)*1.05,dir=_v3.subVectors(wp,from).normalize();
    for(let i=0;i<n;i++){const o=V(rand(-.5,.5)*p.s.x,rand(-.5,.5)*p.s.y,rand(-.5,.5)*p.s.z).applyQuaternion(wq).add(wp);
      const v=dir.clone().multiplyScalar(rand(2,7)*power).add(V(rand(-2.5,2.5),rand(0,4),rand(-2.5,2.5))).add(bv);
      this.add('chip',p.mk,o,new THREE.Quaternion().random(),V(cs*rand(.6,1.3),cs*rand(.5,1),cs*rand(.6,1.3)),{loose:true,v,w:V(rand(-9,9),rand(-9,9),rand(-9,9)),col:p.col})}}
  free(p){p.alive=false;p.b.im.setMatrixAt(p.i,ZERO);p.b.dirty=true;p.b.free.push(p.i)}
  // taglio netto: il pezzo diventa due metà separate dal piano (n, punto c)
  slice(p,n,c,sep=2){if(!p.alive)return null;const wp=this.wp(p,V()),wq=this.wq(p);
    if(ROUND[p.g]){this.destroy(p,c,.6);return null}
    const nl=n.clone().applyQuaternion(wq.clone().invert());let k=0;if(Math.abs(nl.y)>Math.abs(nl.getComponent(k)))k=1;if(Math.abs(nl.z)>Math.abs(nl.getComponent(k)))k=2;
    if(p.g==='cyl'&&k!==1&&p.s.y>p.s.x*1.5)k=1;
    const L=p.s.getComponent(k);if(L<.1){this.destroy(p,c,.6);return null}
    const ax=AX[k].clone().applyQuaternion(wq),den=n.dot(ax)||1e-3,t=clamp(-n.dot(_v.subVectors(wp,c))/den,-L*.32,L*.32);
    const wasStatic=!p.body,bv=p.body?p.body.v.clone():V(),bw=p.body?p.body.w.clone():V();
    if(p.body){const b=p.body;if(b.ps.length>1)this.shatterBody(b);this.killBody(p.body);p.body=null}else{this.statics.delete(p);this.gDel(p);this.total--}
    this.free(p);const halves=[];
    for(const sgn of[-1,1]){const len=sgn<0?L/2+t:L/2-t,mid=sgn<0?(-L/2+(L/2+t)/2):(t+(L/2-t)/2);const s=p.s.clone();s.setComponent(k,len);
      const pos=wp.clone().addScaledVector(ax,mid);const side=Math.sign(n.dot(_v.subVectors(pos,c)))||sgn;
      if(wasStatic){const h=this.add(p.g,p.mk,pos,wq,s,{col:p.col,tag:p.tag,anchor:false,own:p.own});if(!h)continue;h.side=side;h.cut=true;halves.push(h)}
      else{const h=this.add(p.g,p.mk,pos,wq,s,{col:p.col,loose:true,v:bv.clone().addScaledVector(n,side*sep),w:bw.clone().add(V(rand(-2,2),rand(-2,2),rand(-2,2))),own:p.own});if(h){h.loose=true;halves.push(h)}}}
    if(wasStatic){// i vicini restano attaccati alla metà dalla loro parte; l'ancoraggio a terra resta alla metà più bassa
      for(const nb of p.nb){const i=nb.nb.indexOf(p);if(i>=0)nb.nb.splice(i,1);if(!nb.alive)continue;const sd=Math.sign(n.dot(_v.subVectors(this.wp(nb),c)));const h=halves.find(x=>x.side===sd)||halves[0];if(h)this.link(nb,h)}
      if(p.anchor&&halves.length){const low=halves.reduce((a,b)=>a.pos.y<b.pos.y?a:b);low.anchor=true}
      this.dirty=true}
    return halves}

  /* ---- sostegno: ciò che non è più collegato a terra crolla (in blocchi) ---- */
  support(){if(!this.dirty)return;this.dirty=false;const ok=new Set(),q=[];
    for(const p of this.statics)if(p.anchor){ok.add(p);q.push(p)}
    while(q.length){const a=q.pop();for(const n of a.nb)if(n.alive&&!n.body&&!ok.has(n)){ok.add(n);q.push(n)}}
    const loose=[...this.statics].filter(p=>!ok.has(p));if(!loose.length){this.hint=null;return}
    const h=this.hint;
    this.detach(loose,(p,c)=>{if(!h)return V(rand(-.3,.3),0,rand(-.3,.3));const d=_v.subVectors(c,h.p),k=Math.max(0,1-d.length()/(h.r||6));
      return h.dir.clone().multiplyScalar((h.push||1.5)*(.3+k)).add(V(0,h.up||0,0))},true,.6)
      .forEach(b=>{if(h&&h.dir){// spinta in alto sul corpo che crolla: lo fa ribaltare nella direzione del colpo
        const top=b.pos.clone().add(V(0,b.r*.5,0));this.impulse(b,top,h.dir.clone().setY(0).multiplyScalar(b.m*(h.tip||1.2)))}});
    this.hint=null;if(this.onCollapse)this.onCollapse(loose.length)}

  /* ---- raggio contro i pezzi (scatole orientate o sfere) ---- */
  ray(o,d,max,filter){let best=null;const lo=V(),ld=V(),iq=new THREE.Quaternion();
    const test=p=>{if(filter&&!filter(p))return;const wp=this.wp(p,_v2);_v.subVectors(wp,o);const t0=_v.dot(d);if(t0<-p.r||t0>max+p.r)return;if(_v.lengthSq()-t0*t0>p.r*p.r)return;
      this.wq(p,iq).invert();lo.subVectors(o,wp).applyQuaternion(iq);ld.copy(d).applyQuaternion(iq);let tn=-1e9,tf=1e9,ax=0;
      const sh=ROUND[p.g]?.42:.5;
      for(let k=0;k<3;k++){const h=p.s.getComponent(k)*sh,oo=lo.getComponent(k),dd=ld.getComponent(k);
        if(Math.abs(dd)<1e-6){if(oo<-h||oo>h)return;continue}let a=(-h-oo)/dd,b=(h-oo)/dd;if(a>b){const x=a;a=b;b=x}if(a>tn){tn=a;ax=k}if(b<tf)tf=b;if(tn>tf)return}
      if(tf<0||tn>max)return;const t=Math.max(0,tn);if(!best||t<best.t)best={t,piece:p}};
    for(const p of this.statics)test(p);for(const b of this.bodies)for(const p of b.ps)test(p);
    if(best)best.p=o.clone().addScaledVector(d,best.t);return best}

  /* ---- passo di simulazione ---- */
  update(dt){this.support();const g=9.8;let impacts=0;
    for(let bi=this.bodies.length-1;bi>=0;bi--){const b=this.bodies[bi];if(!b)continue;b.life+=dt;
      if(b.asleep){if(b.fade!=null){b.fade-=dt;for(const p of b.ps){p.shrink=clamp(b.fade/.6,0,1);this.draw(p)}if(b.fade<=0){this.killBody(b);for(const p of b.ps)this.free(p)}}continue}
      b.v.y-=g*dt;b.v.multiplyScalar(Math.exp(-dt*.04));b.w.multiplyScalar(Math.exp(-dt*.35));
      b.pos.addScaledVector(b.v,dt);
      const wl=b.w.length();if(wl>1e-5){_q.setFromAxisAngle(_v.copy(b.w).multiplyScalar(1/wl),wl*dt);b.q.premultiply(_q).normalize()}
      // contatti con il terreno (y=0)
      let maxD=0,maxVn=0,touch=false;const pts=[];
      for(const p of b.ps){const wq=_q.multiplyQuaternions(b.q,p.q),c=_v2.copy(p.pos).applyQuaternion(b.q).add(b.pos);
        if(ROUND[p.g]){const r=Math.min(p.s.x,p.s.y,p.s.z)*.45;if(c.y-r<0){pts.push(V(c.x,c.y-r,c.z));}continue}
        if(c.y-p.r>0)continue;for(const k of CORN){_v.copy(k).multiply(p.s).applyQuaternion(wq).add(c);if(_v.y<0)pts.push(_v.clone())}}
      for(const pt of pts){const r=_v.subVectors(pt,b.pos),vp=_v3.crossVectors(b.w,r).add(b.v),vn=vp.y;maxD=Math.max(maxD,-pt.y);touch=true;
        if(vn>=0)continue;maxVn=Math.max(maxVn,-vn);
        const rn=V(r.z,0,-r.x),kn=b.invM+b.invI*rn.lengthSq(),j=-(1+(b.single?.25:.1))*vn/kn/Math.max(1,pts.length*.5);
        const J=V(0,j,0);const vt=V(vp.x,0,vp.z),vtl=vt.length();if(vtl>1e-4){const jt=Math.min(vtl/(b.invM+b.invI*r.lengthSq())/Math.max(1,pts.length*.5),j*.7);J.addScaledVector(vt,-jt/vtl)}
        b.v.addScaledVector(J,b.invM);b.w.add(_v3.crossVectors(r,J).multiplyScalar(b.invI))}
      if(maxD>0)b.pos.y+=maxD;
      if(touch&&b.ps.length>1&&maxVn>3.2){if(this.onImpact)this.onImpact(b,maxVn);impacts++;this.shatterBody(b);continue}
      if(touch&&b.single&&maxVn>7.5&&b.life>.15&&!ROUND[b.ps[0].g]&&b.ps[0].s.x*b.ps[0].s.y*b.ps[0].s.z>.008&&this.nDyn<this.cap*.8){const p=b.ps[0];if(this.onImpact)this.onImpact(b,maxVn);this.destroy(p,_v.copy(b.pos).setY(-1),.35);continue}
      if(touch&&maxVn>2.5&&this.onImpact&&b.life>.1)this.onImpact(b,maxVn);
      // pezzi pesanti in volo sfondano i pezzi statici che attraversano (effetto domino)
      const sp=b.v.length();if(sp>4&&b.m>.05){for(const p of b.ps){const c=this.wp(p,V());const hit=this.near(c,p.r*.5).filter(q=>!q.body&&q.alive);
          if(hit.length){const vel=b.v.clone();this.hint={p:c,dir:vel.clone().normalize(),push:1,r:3};this.detach(hit,()=>vel.clone().multiplyScalar(rand(.4,.7)).add(V(rand(-1,1),rand(0,1.5),rand(-1,1))),false,3);b.v.multiplyScalar(.85);if(this.onBreak)this.onBreak(hit[0],c,.4)}}}
      if(touch&&b.v.lengthSq()<.05&&b.w.lengthSq()<.08){b.sleep+=dt;if(b.sleep>.35){b.asleep=true;b.v.set(0,0,0);b.w.set(0,0,0)}}else b.sleep=0;
      if(b.pos.y<-30||b.life>40){this.killBody(b);for(const p of b.ps)this.free(p);continue}
      for(const p of b.ps)this.draw(p)}
    // troppi detriti: i più vecchi fermi svaniscono
    if(this.nDyn>this.cap){let n=this.nDyn-this.cap*.85;for(const b of this.bodies){if(n<=0)break;if(b.asleep&&b.fade==null&&b.single){b.fade=.6;n--}}}
    for(const b of this.bk.values())if(b.dirty){b.im.instanceMatrix.needsUpdate=true;b.dirty=false}
    return impacts}
  pct(){return this.total?clamp(this.gone/this.total,0,1):0}
  count(tag){let n=0;for(const p of this.statics)if(p.tag===tag)n++;return n}
  dispose(){this.scene.remove(this.root);for(const b of this.bk.values())b.im.dispose()}
}

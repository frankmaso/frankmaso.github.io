// Effetti: polvere, schegge, scintille, lampi d'impatto, onde d'aria, scie dei fendenti, onde a terra
import * as THREE from 'three';
import {clamp,rand,V,dotTex,smokeTex} from './util.js?v=202612221222';

class Cloud{
  constructor(scene,n,additive,texture){this.n=n;this.i=0;
    this.p=new Float32Array(n*3).fill(0);this.c=new Float32Array(n*3);this.s=new Float32Array(n);this.a=new Float32Array(n);this.r=new Float32Array(n);
    this.v=new Float32Array(n*3);this.life=new Float32Array(n);this.max=new Float32Array(n).fill(1);this.grow=new Float32Array(n);this.a0=new Float32Array(n);this.drag=new Float32Array(n);this.g=new Float32Array(n);this.c0=new Float32Array(n*3);this.cool=new Float32Array(n);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.p,3));geo.setAttribute('color',new THREE.BufferAttribute(this.c,3));
    geo.setAttribute('size',new THREE.BufferAttribute(this.s,1));geo.setAttribute('alpha',new THREE.BufferAttribute(this.a,1));geo.setAttribute('rot',new THREE.BufferAttribute(this.r,1));this.geo=geo;
    const mat=new THREE.ShaderMaterial({uniforms:{map:{value:texture},uScale:{value:600},fogColor:{value:new THREE.Color()},fogDensity:{value:0}},transparent:true,depthWrite:false,fog:true,
      blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
      vertexShader:`attribute float size,alpha,rot;attribute vec3 color;varying vec3 vC;varying float vA,vR,vFd;uniform float uScale;
        void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=min(900.,size*uScale/max(.1,-mv.z));vC=color;vA=alpha;vR=rot;vFd=-mv.z;}`,
      fragmentShader:`uniform sampler2D map;uniform vec3 fogColor;uniform float fogDensity;varying vec3 vC;varying float vA,vR,vFd;
        void main(){vec2 c=gl_PointCoord-.5;float cs=cos(vR),sn=sin(vR);c=mat2(cs,-sn,sn,cs)*c+.5;vec4 t=texture2D(map,c);
          float f=1.-exp(-fogDensity*fogDensity*vFd*vFd);vec3 col=mix(vC*t.rgb,fogColor,${additive?'0.':'f'});
          gl_FragColor=vec4(col${additive?'*(1.-f)':''},t.a*vA);}`});
    this.mat=mat;this.pts=new THREE.Points(geo,mat);this.pts.frustumCulled=false;this.pts.renderOrder=additive?6:5;scene.add(this.pts)}
  emit(pos,vel,size,grow,life,alpha,col,o={}){const i=this.i;this.i=(this.i+1)%this.n;
    this.p[i*3]=pos.x;this.p[i*3+1]=pos.y;this.p[i*3+2]=pos.z;this.v[i*3]=vel.x;this.v[i*3+1]=vel.y;this.v[i*3+2]=vel.z;
    this.s[i]=size;this.grow[i]=grow;this.life[i]=this.max[i]=life;this.a0[i]=alpha;this.r[i]=rand(0,6.3);this.drag[i]=o.drag??1.2;this.g[i]=o.g??0;this.cool[i]=o.cool||0;
    this.c0[i*3]=col.r;this.c0[i*3+1]=col.g;this.c0[i*3+2]=col.b}
  update(dt,scene){if(scene.fog){this.mat.uniforms.fogColor.value.copy(scene.fog.color);this.mat.uniforms.fogDensity.value=scene.fog.density}
    for(let i=0;i<this.n;i++){if(this.life[i]<=0){this.a[i]=0;continue}this.life[i]-=dt;const k=i*3,dr=Math.exp(-dt*this.drag[i]);
      this.v[k]*=dr;this.v[k+1]=this.v[k+1]*dr-this.g[i]*dt;this.v[k+2]*=dr;this.p[k]+=this.v[k]*dt;this.p[k+1]+=this.v[k+1]*dt;this.p[k+2]+=this.v[k+2]*dt;
      const t=1-this.life[i]/this.max[i];this.s[i]+=this.grow[i]*dt*(1-t*.6);this.r[i]+=dt*.15;
      this.a[i]=this.a0[i]*Math.min(1,t*12)*(1-t)*(1-t*.3);
      // fumo che nasce rovente e si raffredda
      const cl=this.cool[i]?Math.max(0,1-t/this.cool[i]):0;this.c[k]=this.c0[k]+cl*2.4;this.c[k+1]=this.c0[k+1]+cl*.9;this.c[k+2]=this.c0[k+2]+cl*.2}
    for(const n of ['position','color','size','alpha','rot'])this.geo.attributes[n].needsUpdate=true}}

/* ---------------- palla di fuoco ---------------- */

// stella di luce per l'impatto
const starTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.translate(64,64);
  const gr=g.createRadialGradient(0,0,0,0,0,64);gr.addColorStop(0,'#fff');gr.addColorStop(.18,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(-64,-64,128,128);
  g.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<8;i++){g.rotate(Math.PI/4);g.beginPath();g.moveTo(0,-3);g.lineTo(i%2?40:62,0);g.lineTo(0,3);g.fill()}return new THREE.CanvasTexture(c)})();
// anello d'urto (bordo morbido)
const ringTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,30,64,64,64);
  gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.7,'rgba(255,255,255,.9)');gr.addColorStop(.82,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
// crepe a terra
const crackTex=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.strokeStyle='rgba(20,12,8,.9)';g.lineCap='round';
  const br=(x,y,a,l,w)=>{if(l<6||w<.6)return;const x2=x+Math.cos(a)*l,y2=y+Math.sin(a)*l;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();br(x2,y2,a+rand(-.5,.5),l*.75,w*.75);if(Math.random()<.45)br(x2,y2,a+rand(-1.2,1.2),l*.55,w*.6)};
  for(let i=0;i<9;i++)br(128,128,i/9*6.28+rand(-.2,.2),rand(26,40),5);const gr=g.createRadialGradient(128,128,0,128,128,40);gr.addColorStop(0,'rgba(20,10,6,.6)');gr.addColorStop(1,'rgba(20,10,6,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);
  return new THREE.CanvasTexture(c)})();

export class FX{
  constructor(scene,camera){this.scene=scene;this.camera=camera;
    this.smoke=new Cloud(scene,2000,false,smokeTex);this.spark=new Cloud(scene,1400,true,dotTex);this.bits=new Cloud(scene,1600,false,dotTex);
    this.items=[];this.flashA=0;this.lights=[];for(let i=0;i<3;i++){const l=new THREE.PointLight(0xffc080,0,9,1.6);scene.add(l);this.lights.push(l)}this.li=0;
    this.decals=[]}
  light(p,col,int){const l=this.lights[this.li++%this.lights.length];l.position.copy(p);l.color.set(col);l.intensity=int}
  add(m,dur,fn){this.scene.add(m);this.items.push({m,t:0,dur,fn})}
  // lampo a stella e anello rivolto alla camera nel punto d'impatto
  impact(p,size,col){const c=new THREE.Color(col);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:starTex,color:c.clone().lerp(new THREE.Color(1,1,1),.5).multiplyScalar(2.2),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false}));
    s.position.copy(p);s.material.rotation=rand(0,6);this.add(s,.16,(k)=>{s.scale.setScalar(size*(1.2+k*1.6));s.material.opacity=1-k});
    const r=new THREE.Sprite(new THREE.SpriteMaterial({map:ringTex,color:c.clone().multiplyScalar(1.6),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));
    r.position.copy(p);this.add(r,.3,(k)=>{r.scale.setScalar(size*(.6+Math.pow(k,.5)*3.2));r.material.opacity=(1-k)*.9});
    this.light(p,c,size*14);
    for(let i=0;i<14*size;i++){const d=V(rand(-1,1),rand(-1,1),rand(-1,1)).normalize();this.spark.emit(p.clone(),d.multiplyScalar(rand(3,9)*size),rand(.04,.09),0,rand(.2,.45),1,c.clone().multiplyScalar(2),{drag:3,g:4})}}
  // onda d'aria che parte dal pugno (anche a vuoto)
  air(o,d,len,col){const g=new THREE.Group();const c=new THREE.Color(col);
    for(let i=0;i<3;i++){const r=new THREE.Sprite(new THREE.SpriteMaterial({map:ringTex,color:c.clone().multiplyScalar(.9),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));g.add(r);r.userData.i=i}
    this.add(g,.28,(k)=>{g.children.forEach(r=>{const kk=clamp(k*1.4-r.userData.i*.18,0,1);r.position.copy(o).addScaledVector(d,len*kk);r.scale.setScalar(.25+kk*.9);r.material.opacity=(1-kk)*.6*(kk>0?1:0)})})}
  // scia del fendente: arco luminoso sul piano del taglio
  slash(center,u,w,len,col){const n=24,pos=new Float32Array((n+1)*2*3),uv=new Float32Array((n+1)*2*2),idx=[];
    for(let i=0;i<=n;i++){uv[i*4]=i/n;uv[i*4+1]=0;uv[i*4+2]=i/n;uv[i*4+3]=1;if(i<n){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(idx);
    const mat=new THREE.ShaderMaterial({uniforms:{uC:{value:new THREE.Color(col).multiplyScalar(2.2)},uK:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
      vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 uC;uniform float uK;varying vec2 vU;void main(){float head=smoothstep(uK-.55,uK,vU.x)*step(vU.x,uK+.02);float e=1.-abs(vU.y-.5)*2.;float a=head*pow(e,1.2)*(1.-max(0.,uK-1.)*2.5);gl_FragColor=vec4(mix(uC*1.3,vec3(4.),pow(e,14.))*a,a);}`});
    const m=new THREE.Mesh(geo,mat);m.frustumCulled=false;m.renderOrder=8;
    // arco: da -len/2 a +len/2 lungo u, curvato verso w (lontano)
    const P=V(),wd=w.clone();
    this.add(m,.3,(k)=>{mat.uniforms.uK.value=Math.min(1.4,k*3);for(let i=0;i<=n;i++){const t=i/n-.5,bend=(1-4*t*t)*len*.18;P.copy(center).addScaledVector(u,t*len).addScaledVector(wd,bend);
      const th=.04+.16*(1-Math.abs(t)*1.7);const nrm=V().crossVectors(u,wd).normalize();pos.set([P.x-nrm.x*th,P.y-nrm.y*th,P.z-nrm.z*th],i*6);pos.set([P.x+nrm.x*th,P.y+nrm.y*th,P.z+nrm.z*th],i*6+3)}geo.attributes.position.needsUpdate=true})}
  // onda a terra (pugno a martello, terremoto) con crepe
  ground(p,r,col){const c=new THREE.Color(col);const g=new THREE.Mesh(new THREE.RingGeometry(.8,1,64).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:null,color:c.clone().multiplyScalar(1.8),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
    g.position.set(p.x,.05,p.z);this.add(g,.45,(k)=>{g.scale.setScalar(.3+r*Math.pow(k,.5));g.material.opacity=(1-k)});
    const d=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:crackTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));
    d.position.set(p.x,.02,p.z);d.rotation.y=rand(0,6);d.scale.setScalar(r*1.3);this.scene.add(d);this.decals.push(d);if(this.decals.length>14)this.scene.remove(this.decals.shift());
    const nd=Math.round(20+r*8);for(let i=0;i<nd;i++){const a=i/nd*6.28,v=r*rand(1.6,2.6);this.smoke.emit(V(p.x+Math.cos(a)*.4,.2,p.z+Math.sin(a)*.4),V(Math.cos(a)*v,rand(.3,1),Math.sin(a)*v),rand(.5,.9),.9,rand(1.5,3),.45,new THREE.Color(.62,.5,.42),{drag:1.8})}}
  // polvere e frammenti del materiale
  dust(p,r,rgb,n=8){const c=new THREE.Color(rgb[0],rgb[1],rgb[2]);for(let i=0;i<n;i++)this.smoke.emit(p.clone().add(V(rand(-r,r),rand(-r*.5,r*.5),rand(-r,r))),V(rand(-1.2,1.2),rand(0,1.4),rand(-1.2,1.2)),r*rand(.9,1.5),r*.7,rand(1.5,3.5),.42,c.clone().multiplyScalar(rand(.85,1.05)),{drag:1.4})}
  bitsBurst(p,dir,rgb,n,soft){const c=new THREE.Color(rgb[0],rgb[1],rgb[2]);for(let i=0;i<n;i++){const v=V(rand(-1,1),rand(-.2,1.2),rand(-1,1)).normalize().multiplyScalar(rand(1,soft?3:6)).addScaledVector(dir,rand(1,4));
    this.bits.emit(p.clone().add(V(rand(-.2,.2),rand(-.2,.2),rand(-.2,.2))),v,soft?rand(.06,.12):rand(.025,.05),0,soft?rand(1.6,3.2):rand(.6,1.3),1,c.clone().multiplyScalar(rand(.8,1.1)),{drag:soft?2.2:.6,g:soft?1.2:9.8})}}
  // petali che volano nell'aria del cortile
  petals(center,dt){if(Math.random()<dt*6){const p=center.clone().add(V(rand(-8,8),rand(2,5),rand(-12,2)));this.bits.emit(p,V(rand(.3,1),rand(-.3,-.1),rand(-.2,.3)),rand(.05,.08),0,rand(5,8),.9,new THREE.Color(1,.72,.8),{drag:.2,g:.15})}}
  update(dt){this.smoke.update(dt,this.scene);this.spark.update(dt,this.scene);this.bits.update(dt,this.scene);
    for(const l of this.lights)l.intensity*=Math.exp(-dt*14);
    for(let i=this.items.length-1;i>=0;i--){const it=this.items[i];it.t+=dt;const k=Math.min(1,it.t/it.dur);it.fn(k);if(k>=1){this.scene.remove(it.m);it.m.traverse(o=>{o.geometry&&o.geometry.dispose&&!o.isSprite&&o.geometry.dispose();o.material&&o.material.dispose()});this.items.splice(i,1)}}
    this.flashA=Math.max(0,this.flashA-dt*3)}
  clear(){for(const d of this.decals)this.scene.remove(d);this.decals=[]}}

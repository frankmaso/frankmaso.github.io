// L'ambiente: cielo al tramonto, cortile lastricato, sfondo, e i "costruttori" degli oggetti distruttibili
import * as THREE from 'three';
import {clamp,rand,pick,V,mkCanvas,fbm2,noise2} from './util.js?v=202612221222';

const Q=(ry=0,rx=0,rz=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ'));
const hsl=(h,s,l)=>new THREE.Color().setHSL(h,s,l);

/* ------------------------------ cielo ------------------------------ */
export const SUN=V(-.62,.42,.66).normalize();
function makeSky(){const u={uTime:{value:0},uSun:{value:SUN.clone()}};
  return{u,m:new THREE.Mesh(new THREE.SphereGeometry(900,40,20),new THREE.ShaderMaterial({uniforms:u,side:THREE.BackSide,depthWrite:false,fog:false,
    vertexShader:`varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uTime;uniform vec3 uSun;varying vec3 vD;
    float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p*=2.02;a*=.5;}return s;}
    void main(){vec3 d=normalize(vD);float h=d.y;float sd=max(dot(d,uSun),0.);
      vec3 zen=vec3(.16,.2,.42),mid=vec3(.62,.42,.52),hor=vec3(1.,.64,.4);
      vec3 col=mix(hor,mid,smoothstep(0.,.22,h));col=mix(col,zen,smoothstep(.2,.75,h));
      col=mix(col,vec3(.42,.3,.3),smoothstep(0.,-.12,h));
      col+=vec3(1.,.55,.25)*pow(sd,5.)*.45+vec3(1.,.85,.6)*pow(sd,90.)*.6;
      if(h>0.){vec2 p=d.xz/(h+.15)*1.3+vec2(uTime*.003,0.);float c=fbm(p*1.2)*.7+fbm(p*3.7)*.3;c=smoothstep(.52,.86,c)*smoothstep(0.,.3,h);
        vec3 cc=mix(vec3(.95,.62,.55),vec3(1.,.8,.5),pow(sd,2.));col=mix(col,cc,c*.7);}
      gl_FragColor=vec4(col,1.);}`}))}}

/* ------------------------------ terreno lastricato ------------------------------ */
function groundTex(){const S=512,c=mkCanvas(S,S),g=c.getContext('2d');g.fillStyle='#6b5a4c';g.fillRect(0,0,S,S);
  const im=g.getImageData(0,0,S,S);
  // lastre irregolari: celle con fughe scure
  const cells=[];for(let i=0;i<26;i++)cells.push([Math.random()*S,Math.random()*S,rand(.85,1.15)]);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){let d1=1e9,d2=1e9,ci=0;for(let k=0;k<cells.length;k++){for(const ox of[-S,0,S])for(const oy of[-S,0,S]){const dx=x-cells[k][0]-ox,dy=y-cells[k][1]-oy,d=dx*dx+dy*dy;if(d<d1){d2=d1;d1=d;ci=k}else if(d<d2)d2=d}}
    const e=Math.sqrt(d2)-Math.sqrt(d1),n=fbm2(x*.03,y*.03,4),i=(y*S+x)*4,b=(.43+.57*clamp((e-1+n*3)/5,0,1))*(.82+n*.39+rand(-.03,.03))*cells[ci][2];
    im.data[i]=150*b;im.data[i+1]=128*b;im.data[i+2]=108*b;im.data[i+3]=255}
  g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(36,36);t.anisotropy=8;return t}

export class Scena{
  constructor(scene){this.scene=scene;this.root=new THREE.Group();scene.add(this.root);
    this.sky=makeSky();this.root.add(this.sky.m);
    scene.fog=new THREE.FogExp2(0xd99a7a,.018);
    this.hemi=new THREE.HemisphereLight(0xdce9ff,0x926953,1.2);this.root.add(this.hemi);
    const sun=new THREE.DirectionalLight(0xffc89a,2.4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
    const sc=sun.shadow.camera;sc.left=-16;sc.right=16;sc.top=16;sc.bottom=-16;sc.near=1;sc.far=80;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
    this.root.add(sun,sun.target);this.sun=sun;this.follow(V(0,0,-6));
    const stone=groundTex();
    const gm=new THREE.Mesh(new THREE.PlaneGeometry(220,220),new THREE.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.035,roughness:.84}));gm.rotation.x=-Math.PI/2;gm.receiveShadow=true;this.root.add(gm);
    this.lamps=[];for(let i=0;i<4;i++){const l=new THREE.PointLight(0xffa860,0,7,1.6);this.root.add(l);this.lamps.push(l)}this.nl=0}
  follow(c){this.sun.position.copy(c).addScaledVector(SUN,40);this.sun.target.position.copy(c)}
  lamp(p){if(this.nl>=this.lamps.length)return;const l=this.lamps[this.nl++];l.position.copy(p);l.intensity=3}
  // edifici e colline lontani (non distruttibili) attorno all'area di gioco
  backdrop(cx,cz,R,arc=Math.PI*1.2){const g=new THREE.Group(),wall=new THREE.MeshStandardMaterial({color:0xcbb59c,roughness:1}),roof=new THREE.MeshStandardMaterial({color:0x3b3436,roughness:.8}),wood=new THREE.MeshStandardMaterial({color:0x5a3a28,roughness:.9});
    // Travi, sporti e finestre raggruppati in due sole chiamate di disegno.
    const beams=[],panes=[];
    const n=Math.round(arc*R/7);for(let i=0;i<n;i++){const a=-arc/2+(i+.5)/n*arc,r=R+rand(0,6),x=cx+Math.sin(a)*r,z=cz-Math.cos(a)*r,w=rand(5,9),h=rand(4,8),d=rand(5,8);
      const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),Math.random()<.3?wood:wall);b.position.set(x,h/2,z);b.rotation.y=-a;g.add(b);
      const detail=(list,u,y,zLocal,width,height,depth)=>{
        const local=new THREE.Matrix4().makeScale(width,height,depth);
        local.setPosition(u,y,zLocal);
        list.push(new THREE.Matrix4().makeRotationY(-a).setPosition(x,0,z).multiply(local));
      };
      detail(beams,0,h-.14,0,w+.72,.28,d+.72);
      detail(beams,0,h*.53,0,w+.24,.19,d+.24);
      for(let j=-2;j<=2;j++)detail(beams,j*w*.247,h/2,d/2,.16,h,.22);
      for(let j=-1;j<=1;j++){
        const u=j*w*.265,y=h*.76;
        detail(panes,u,y,d/2+.11,w*.18,h*.26,.08);
        for(let k=-1;k<=1;k++)detail(beams,u+k*w*.09,y,d/2+.17,.075,h*.28,.08);
        for(let k=-1;k<=1;k++)detail(beams,u,y+k*h*.13,d/2+.17,w*.19,.07,.08);
      }
      const rf=new THREE.Mesh(new THREE.CylinderGeometry(.01,(w+1)*.71,2.4,4,1),roof);rf.scale.set(1,1,(d+1)/(w+1));rf.position.set(x,h+1.2,z);rf.rotation.y=-a+Math.PI/4;g.add(rf);
      if(Math.random()<.4){const t=new THREE.Mesh(new THREE.BoxGeometry(w*.5,h*.6,d*.5),wall);t.position.set(x,h+2.2,z);t.rotation.y=-a;g.add(t)}}
    for(const [list,mat] of [[beams,wood],[panes,new THREE.MeshStandardMaterial({color:0xe9b77d,emissive:0x9b491f})]]){
      const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),mat,list.length);
      list.forEach((m,i)=>mesh.setMatrixAt(i,m));g.add(mesh);
    }
    for(let i=0;i<7;i++){const a=-1.2+i*.4,r=R+60,hill=new THREE.Mesh(new THREE.SphereGeometry(rand(30,50),18,10),new THREE.MeshStandardMaterial({color:hsl(.06,.25,rand(.22,.3)),roughness:1}));hill.scale.y=rand(.35,.55);hill.position.set(cx+Math.sin(a)*r,-4,cz-Math.cos(a)*r);g.add(hill)}
    g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true}});this.root.add(g);return g}
  dispose(){this.scene.remove(this.root)}
}

/* ------------------------------ costruttori ------------------------------ */
// direzione dell'asse locale x di un oggetto ruotato di ry attorno a y
const along=(x,z,ry,u,w=0)=>[x+Math.cos(ry)*u+Math.sin(ry)*w,z-Math.sin(ry)*u+Math.cos(ry)*w];
export const B={
  // muro di mattoni: file sfalsate, mattoni con piccola fuga
  mattoni(F,x,z,ry,w,h,o={}){const L=.5,H=.25,T=o.spessore||.28,out=[],rows=Math.round(h/H),base=o.col??hsl(.03,.5,.36);
    for(let r=0;r<rows;r++){const off=r%2?L/2:0;for(let u=-w/2-off;u<w/2-.05;u+=L){const a=Math.max(u,-w/2),b=Math.min(u+L,w/2);if(b-a<.08)continue;
      const c=(a+b)/2,[px,pz]=along(x,z,ry,c);const col=base.clone().offsetHSL(rand(-.015,.015),rand(-.06,.06),rand(-.07,.06));
      const p=F.box('mattone',px,r*H+H/2,pz,b-a-.022,H-.022,T,ry,{col,tag:o.tag});if(p)out.push(p)}}
    if(o.coping!==false){for(let u=-w/2;u<w/2-.05;u+=.6){const b=Math.min(u+.6,w/2),[px,pz]=along(x,z,ry,(u+b)/2);const p=F.box('pietra',px,rows*H+.06,pz,b-u-.02,.12,T+.1,ry,{col:hsl(.07,.08,rand(.5,.58)),tag:o.tag});if(p)out.push(p)}}
    F.autoLink(out);return out},
  // muro a grandi blocchi di pietra, file di altezza variabile
  pietra(F,x,z,ry,w,h,o={}){const T=o.spessore||.5,out=[];let y=0;
    while(y<h-.1){const H=Math.min(rand(.42,.56),h-y);let u=-w/2;while(u<w/2-.05){const L=Math.min(rand(.6,1.1),w/2-u);const [px,pz]=along(x,z,ry,u+L/2);
        const p=F.box('pietra',px,y+H/2,pz,L-.03,H-.03,T*rand(.94,1.04),ry,{col:hsl(rand(.06,.1),rand(.08,.16),rand(.48,.62)),tag:o.tag});if(p)out.push(p);u+=L}y+=H}
    F.autoLink(out);return out},
  // muro intonacato a grandi pannelli, con un bordo di tegole scure
  intonaco(F,x,z,ry,w,h,o={}){const T=o.spessore||.3,out=[],col=o.col??hsl(.09,.35,.78),rows=Math.max(1,Math.round(h/.75)),H=h/rows;
    for(let r=0;r<rows;r++){const off=r%2?.5:0;for(let u=-w/2-off;u<w/2-.05;u+=1){const a=Math.max(u,-w/2),b=Math.min(u+1,w/2);if(b-a<.1)continue;const [px,pz]=along(x,z,ry,(a+b)/2);
      const p=F.box('intonaco',px,r*H+H/2,pz,b-a-.015,H-.015,T,ry,{col:col.clone().offsetHSL(0,0,rand(-.04,.03)),tag:o.tag});if(p)out.push(p)}}
    for(let u=-w/2;u<w/2-.05;u+=.9){const b=Math.min(u+.9,w/2),[px,pz]=along(x,z,ry,(u+b)/2);const p=F.box('ceramica',px,h+.09,pz,b-u-.01,.18,T+.3,ry,{col:hsl(.98,.08,.22),tag:o.tag});if(p)out.push(p)}
    F.autoLink(out);return out},
  colonna(F,x,z,h,r=.28,mk='pietra',o={}){const out=[],col=mk==='legno'?hsl(.02,.55,.32):hsl(.08,.1,.6);
    out.push(F.box('pietra',x,.12,z,r*2.8,.24,r*2.8,0,{col:hsl(.08,.08,.5),tag:o.tag}));
    const n=Math.max(2,Math.round((h-.5)/.55)),sh=(h-.5)/n;for(let i=0;i<n;i++)out.push(F.add('cyl',mk,V(x,.24+sh*i+sh/2,z),Q(rand(0,6)),V(r*2,sh-.01,r*2),{col:col.clone().offsetHSL(0,0,rand(-.03,.03)),tag:o.tag}));
    out.push(F.box('pietra',x,h-.13,z,r*2.6,.26,r*2.6,0,{col:hsl(.08,.08,.52),tag:o.tag}));F.autoLink(out.filter(Boolean));return out},
  // trave appoggiata su due colonne
  portico(F,x,z,w,h,mk='legno',o={}){const a=B.colonna(F,x-w/2,z,h,.24,mk,o),b=B.colonna(F,x+w/2,z,h,.24,mk,o);
    const beam=[];const n=3;for(let i=0;i<n;i++){const u=-w/2-.4+(w+.8)*(i+.5)/n;beam.push(F.box(mk==='legno'?'legno':'pietra',x+u,h+.18,z,(w+.8)/n-.01,.36,.42,0,{col:mk==='legno'?hsl(.02,.6,.3):hsl(.08,.1,.55),tag:o.tag}))}
    const roof=[];for(let i=0;i<4;i++){const u=-w/2-.7+(w+1.4)*(i+.5)/4;roof.push(F.box('ceramica',x+u,h+.48,z,(w+1.4)/4-.01,.22,.9,0,{col:hsl(.98,.06,.2),tag:o.tag}))}
    F.autoLink([...a,...b,...beam,...roof].filter(Boolean));return[...a,...b,...beam,...roof]},
  // albero: tronco a segmenti, rami, chioma a ciuffi (fiori rosa o aghi verdi)
  albero(F,x,z,h=4.5,tipo='susino',o={}){const out=[],trunk=[];let px=x,pz=z,y=0,r=tipo==='pino'?.2:.17;const ht=h*(tipo==='pino'?.62:.5),n=Math.max(3,Math.round(ht/.5)),sh=ht/n;
    const lean=V(rand(-.12,.12),0,rand(-.12,.12));let prev=null;
    for(let i=0;i<n;i++){const p=F.add('cyl','corteccia',V(px,y+sh/2,pz),Q(rand(0,6),lean.z*1.2,-lean.x*1.2),V(r*2,sh+.03,r*2),{col:hsl(.06,.3,rand(.22,.28)),tag:o.tag});if(!p)break;
      trunk.push(p);if(prev)F.link(prev,p);else p.anchor=true;prev=p;px+=lean.x*sh;pz+=lean.z*sh;y+=sh;r*=.93}
    const top=V(px,y,pz),cl=tipo==='pino'?hsl(.28,.38,.26):hsl(.95,.62,.78);
    // rami
    const tips=[top.clone()];const nb=tipo==='pino'?2:3;
    for(let i=0;i<nb;i++){const a=i/nb*6.28+rand(-.4,.4),tilt=rand(.6,1),len=rand(.8,1.3),d=V(Math.sin(a)*Math.sin(tilt),Math.cos(tilt),Math.cos(a)*Math.sin(tilt));
      const c=top.clone().addScaledVector(d,len/2-.1),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);const p=F.add('cyl','corteccia',c,q,V(r*1.5,len,r*1.5),{col:hsl(.06,.3,.25),tag:o.tag});
      if(p){F.link(prev,p);out.push(p);tips.push(top.clone().addScaledVector(d,len*.9))}}
    // chioma
    const leaves=[];const nl=tipo==='pino'?14:22;
    for(let i=0;i<nl;i++){const t=pick(tips),s=rand(.5,.85)*(tipo==='pino'?1.2:1);const c=t.clone().add(V(rand(-.9,.9),rand(-.25,.75),rand(-.9,.9)));
      const p=F.add('leaf','foglie',c,new THREE.Quaternion().random(),V(s*rand(1,1.4),s*rand(.6,.9),s*rand(1,1.4)),{col:cl.clone().offsetHSL(rand(-.02,.02),0,rand(-.06,.06)),tag:o.tag});if(p)leaves.push(p)}
    for(const l of leaves){const near=[prev,...out].filter(Boolean).reduce((a,b)=>F.wp(a).distanceTo(F.wp(l))<F.wp(b).distanceTo(F.wp(l))?a:b);F.link(l,near)}
    F.autoLink(leaves,-.05);return[...trunk,...out,...leaves]},
  // ciuffo di bambù: canne sottili a segmenti con nodi
  bambu(F,x,z,n=5,o={}){const out=[];for(let k=0;k<n;k++){const bx=x+rand(-.6,.6),bz=z+rand(-.6,.6),h=rand(3.8,5.4),r=rand(.045,.065),segs=Math.round(h/.55),sh=h/segs,lean=V(rand(-.05,.05),0,rand(-.05,.05));
      let prev=null,px=bx,pz=bz;const col=hsl(rand(.17,.22),.45,rand(.38,.48));
      for(let i=0;i<segs;i++){const p=F.add('cyl','bambu',V(px,i*sh+sh/2,pz),Q(0,lean.z,-lean.x),V(r*2,sh-.012,r*2),{col:col.clone().offsetHSL(0,0,-i*.008),tag:o.tag});if(!p)break;if(prev)F.link(prev,p);else p.anchor=true;prev=p;out.push(p);px+=lean.x*sh;pz+=lean.z*sh}
      for(let i=0;i<3&&prev;i++){const l=F.add('leaf','foglie',V(px+rand(-.4,.4),h-rand(0,.6),pz+rand(-.4,.4)),new THREE.Quaternion().random(),V(rand(.4,.6),rand(.12,.2),rand(.4,.6)),{col:hsl(.26,.45,rand(.3,.4)),tag:o.tag});if(l){F.link(l,prev);out.push(l)}}}
    return out},
  cassa(F,x,y,z,s=.6,ry=0,o={}){return F.box('legno',x,y+s/2,z,s,s,s,ry,{col:hsl(.08,.45,rand(.42,.5)),tag:o.tag,anchor:y<.05?true:undefined})},
  pila(F,x,z,liv=3,s=.6,o={}){const out=[];for(let l=0;l<liv;l++){const k=liv-l;for(let i=0;i<k;i++){const p=B.cassa(F,x+(i-(k-1)/2)*(s+.02),l*s,z+rand(-.04,.04),s,rand(-.08,.08),o);if(p)out.push(p)}}F.autoLink(out,.04);return out},
  barile(F,x,z,o={}){const p=F.add('cyl','legno',V(x,.42,z),Q(rand(0,6)),V(.56,.84,.56),{col:hsl(.05,.5,.3),tag:o.tag});if(p)p.anchor=true;return[p]},
  vaso(F,x,z,s=1,o={}){const col=pick([hsl(.58,.35,.75),hsl(.4,.25,.62),hsl(.08,.5,.55),hsl(0,0,.88)]);const a=F.add('vase','ceramica',V(x,.3*s,z),Q(rand(0,6)),V(.46*s,.6*s,.46*s),{col,tag:o.tag}),b=F.add('neck','ceramica',V(x,.68*s,z),Q(),V(.24*s,.18*s,.24*s),{col,tag:o.tag});
    F.autoLink([a,b].filter(Boolean));return[a,b]},
  // lanterna di pietra con la luce di carta
  lanterna(F,S,x,z,o={}){const g=hsl(.08,.08,.5),out=[F.box('pietra',x,.14,z,.6,.28,.6,0,{col:g,tag:o.tag}),F.add('cyl','pietra',V(x,.65,z),Q(),V(.22,.74,.22),{col:g,tag:o.tag}),
      F.box('pietra',x,1.08,z,.62,.12,.62,0,{col:g,tag:o.tag}),F.box('carta',x,1.33,z,.4,.38,.4,0,{col:new THREE.Color(1,.95,.85),tag:o.tag}),
      F.add('cone','pietra',V(x,1.66,z),Q(Math.PI/4),V(.95,.28,.95),{col:g,tag:o.tag}),F.add('ball','pietra',V(x,1.87,z),Q(),V(.16,.16,.16),{col:g,tag:o.tag})].filter(Boolean);
    F.autoLink(out,.06);if(S&&o.luce!==false)S.lamp(V(x,1.35,z));return out},
  makiwara(F,x,z,o={}){const a=F.box('legno',x,.75,z,.14,1.5,.1,0,{col:hsl(.07,.4,.42),tag:o.tag}),b=F.box('paglia',x,1.18,z+.07,.18,.36,.08,0,{col:hsl(.12,.5,.6),tag:o.tag});F.autoLink([a,b].filter(Boolean));return[a,b]},
  // manichino di legno: tronco con tre bracci sporgenti
  manichino(F,x,z,ry=0,o={}){const c=hsl(.06,.5,.36),out=[F.add('cyl','legno',V(x,.35,z),Q(),V(.12,.7,.12),{col:c,tag:o.tag}),F.add('cyl','legno',V(x,1.15,z),Q(ry),V(.34,.9,.34),{col:c,tag:o.tag}),F.add('cyl','legno',V(x,1.75,z),Q(ry),V(.26,.3,.26),{col:c,tag:o.tag})];
    for(const [h,a,l] of[[1.38,-.5,.5],[1.38,.5,.5],[1.0,0,.55]]){const [px,pz]=along(x,z,ry+Math.PI/2,0,0);const d=V(Math.sin(ry+a),-.25,Math.cos(ry+a)).normalize();
      out.push(F.add('cyl','legno',V(x,h,z).addScaledVector(d,.17+l/2),new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d),V(.07,l,.07),{col:c,tag:o.tag}))}
    out.push(F.box('legno',x,.03,z,.7,.06,.7,ry,{col:hsl(.07,.4,.3),tag:o.tag}));
    F.autoLink(out.filter(Boolean),.04);return out},
  // paravento di carta con telaio di legno
  paravento(F,x,z,ry,w=1.8,h=1.8,o={}){const out=[],n=Math.max(1,Math.round(w/.9)),pw=w/n,fc=hsl(.06,.45,.3);
    for(let i=0;i<n;i++){const [px,pz]=along(x,z,ry,-w/2+pw*(i+.5));out.push(F.box('carta',px,h/2+.08,pz,pw-.06,h-.06,.03,ry,{col:new THREE.Color(1,.96,.88),tag:o.tag}))}
    for(let i=0;i<=n;i++){const [px,pz]=along(x,z,ry,-w/2+pw*i);out.push(F.box('legno',px,h/2+.05,pz,.05,h+.1,.06,ry,{col:fc,tag:o.tag}))}
    for(const y of[.06,h+.1]){const [px,pz]=along(x,z,ry,0);out.push(F.box('legno',px,y,pz,w+.05,.05,.06,ry,{col:fc,tag:o.tag}))}
    F.autoLink(out.filter(Boolean),.03);return out},
  // portone di legno a tavole tra due pilastri, con architrave
  portone(F,x,z,w=3,h=3,o={}){const out=[],c=hsl(.03,.55,.28);out.push(...B.colonna(F,x-w/2-.2,z,h+.3,.24,'legno',o),...B.colonna(F,x+w/2+.2,z,h+.3,.24,'legno',o));
    const n=Math.round(w/.3);for(let i=0;i<n;i++)out.push(F.box('legno',x-w/2+(i+.5)*w/n,h/2,z,w/n-.02,h,.12,0,{col:c.clone().offsetHSL(0,0,rand(-.04,.04)),tag:o.tag}));
    for(const y of[.6,h-.6])for(let i=0;i<2;i++)out.push(F.box('ferro',x-w/4+i*w/2,y,z+.08,w/2-.04,.12,.04,0,{col:hsl(0,0,.25),tag:o.tag}));
    out.push(F.box('legno',x,h+.5,z,w+1.4,.4,.5,0,{col:hsl(.02,.6,.3),tag:o.tag}));
    for(let i=0;i<4;i++)out.push(F.box('ceramica',x-w/2-.7+(w+1.4)*(i+.5)/4,h+.82,z,(w+1.4)/4-.01,.24,.8,0,{col:hsl(.98,.06,.2),tag:o.tag}));
    F.autoLink(out.filter(Boolean),.04);return out}};

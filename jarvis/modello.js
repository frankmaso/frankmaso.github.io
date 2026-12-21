import * as THREE from "three";
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
// Costruttore dei modelli a parti, lo stesso di Jarvis su Claude
export function buildModel2(spec){const num=v=>Number.isFinite(+v)?+v:0,cl=(v,a,b)=>Math.max(a,Math.min(b,v)),g=new THREE.Group();const parts=(spec.parti||[]).slice(0,25);
 const hex=c=>{try{return/^#[0-9a-f]{6}$/i.test(c)?new THREE.Color(c).getHex():0x62e3ff}catch(e){return 0x62e3ff}};
 const shape2=(pts)=>{const sh=new THREE.Shape();pts.forEach((p,i)=>{const x=cl(num(p[0]),-500,500),y=cl(num(p[1]),-500,500);i?sh.lineTo(x,y):sh.moveTo(x,y)});sh.closePath();return sh};
 parts.forEach((p,i)=>{const t=norm(p.tipo);let G=null;try{
  if(t.startsWith('riv')&&Array.isArray(p.profilo)&&p.profilo.length>=2){G=new THREE.LatheGeometry(p.profilo.map(q=>new THREE.Vector2(Math.max(0,Math.abs(num(q[0]))),num(q[1]))),56)}
  else if(t.startsWith('estr')&&Array.isArray(p.sagoma)&&p.sagoma.length>=3){const th=Math.max(.1,num(p.spessore)||1);G=new THREE.ExtrudeGeometry(shape2(p.sagoma),{depth:th,bevelEnabled:true,bevelThickness:Math.min(.4,th*.25),bevelSize:Math.min(.4,th*.25),bevelSegments:3,curveSegments:10});G.rotateX(Math.PI/2);G.translate(0,th,0)}
  else if(t.startsWith('prof')&&Array.isArray(p.sagoma)&&p.sagoma.length>=3){const wd=Math.max(.1,num(p.larghezza)||2);G=new THREE.ExtrudeGeometry(shape2(p.sagoma),{depth:wd,bevelEnabled:true,bevelThickness:Math.min(.6,wd*.2),bevelSize:Math.min(.6,wd*.2),bevelSegments:3,curveSegments:10});G.translate(0,0,-wd/2)}
  else if(t.startsWith('tub')&&Array.isArray(p.punti)&&p.punti.length>=2){const pts=p.punti.map(q=>new THREE.Vector3(num(q[0]),num(q[1]),num(q[2])));G=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),Math.max(16,pts.length*12),Math.max(.05,num(p.raggio)||.4),12,false)}
  else if(t.startsWith('box')){const d=(p.dim||[]).map(v=>Math.max(.05,Math.abs(num(v))||1)),r=Math.min(num(p.raggio_angoli)||0,Math.min(d[0],d[2])/2-.01);
   if(r>.05){const w=d[0],h=d[2],sh=new THREE.Shape();sh.moveTo(-w/2+r,-h/2);sh.lineTo(w/2-r,-h/2);sh.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);sh.lineTo(w/2,h/2-r);sh.quadraticCurveTo(w/2,h/2,w/2-r,h/2);sh.lineTo(-w/2+r,h/2);sh.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);sh.lineTo(-w/2,-h/2+r);sh.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);G=new THREE.ExtrudeGeometry(sh,{depth:d[1||0]||1,bevelEnabled:false,curveSegments:8});G.rotateX(-Math.PI/2);G.translate(0,-(d[1]||1)/2,0)}else G=new THREE.BoxGeometry(d[0],d[1]||d[0],d[2]||d[0])}
  else if(t.startsWith('cil')){const r=Math.max(.05,num(p.raggio)||1);G=new THREE.CylinderGeometry(Math.max(.02,num(p.raggio_sopra)||r),r,Math.max(.05,num(p.altezza)||r*2),40)}
  else if(t.startsWith('ell')||t.startsWith('sfer')){const rr=Array.isArray(p.raggi)?p.raggi.map(v=>Math.max(.05,Math.abs(num(v))||1)):[Math.max(.05,num(p.raggio)||1)];G=new THREE.SphereGeometry(1,32,22);G.scale(rr[0],rr[1]||rr[0],rr[2]||rr[0])}
  else if(t.startsWith('con')){const r=Math.max(.05,num(p.raggio)||1);G=new THREE.ConeGeometry(r,Math.max(.05,num(p.altezza)||r*2),40)}
  else if(t.startsWith('tor')){const r=Math.max(.05,num(p.raggio)||1);G=new THREE.TorusGeometry(r,Math.min(r,Math.max(.03,num(p.spessore)||r*.2)),16,48,cl(num(p.arco)||6.2832,.1,6.2832))}
  else if(t.startsWith('cap')&&THREE.CapsuleGeometry){const r=Math.max(.05,num(p.raggio)||.5);G=new THREE.CapsuleGeometry(r,Math.max(.05,num(p.lunghezza)||r*2),8,20)}
 }catch(e){G=null}
  if(!G)return;const col=hex(p.colore||spec.colore);const c3=new THREE.Color(col);
  const m=new THREE.Mesh(G,new THREE.MeshLambertMaterial({color:col,emissive:c3.clone().multiplyScalar(.28),transparent:true,opacity:.82,side:THREE.DoubleSide}));
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(G,28),new THREE.LineBasicMaterial({color:i%4?0x9ff0ff:0xffc070,transparent:true,opacity:.55})));
  const ps=(p.pos||[]).map(num),rr=(p.rot||[]).map(num);m.position.set(ps[0]||0,ps[1]||0,ps[2]||0);m.rotation.set(rr[0]||0,rr[1]||0,rr[2]||0);m.userData={s:1,d:i*6,nome:p.nome};m.scale.setScalar(.001);g.add(m)});
 if(!g.children.length)return null;
 // adatta le misure reali in cm alla scena: centrato, appoggiato sotto l'anello
 g.children.forEach(m=>m.scale.setScalar(1));const bb=new THREE.Box3().setFromObject(g),sz=bb.getSize(new THREE.Vector3()),k=52/Math.max(sz.x,sz.y,sz.z,1e-3);g.children.forEach(m=>m.scale.setScalar(.001));
 const wrap=new THREE.Group(),inner=new THREE.Group();g.children.slice().forEach(m=>inner.add(m));inner.scale.setScalar(k);const ctr=bb.getCenter(new THREE.Vector3());inner.position.set(-ctr.x*k,-ctr.y*k,-ctr.z*k);
 const holder=new THREE.Group();holder.add(inner);holder.userData.parts=inner.children;return holder}

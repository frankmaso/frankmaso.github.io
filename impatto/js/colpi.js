// Risoluzione dei colpi: dal gesto (o dal mouse) al punto colpito, e da lì a crolli, tagli, schegge e avversari
import * as THREE from 'three';
import {clamp,rand,V} from './util.js?v=202612201317';
import {sfx} from './audio.js?v=202612201317';

export const COLPI={
  pugno:{nome:'Pugno',gesto:'Pugno chiuso spinto di scatto verso la webcam',mouse:'Clic sinistro'},
  palmo:{nome:'Colpo di palmo',gesto:'Mano aperta, palmo avanti, spinta verso la webcam: scaglia via interi pezzi di muro',mouse:'Clic destro'},
  fendente:{nome:'Fendente',gesto:'Mano aperta di taglio, scatto laterale o in diagonale: taglia di netto tronchi, colonne e muri',mouse:'Trascina col tasto sinistro'},
  montante:{nome:'Montante',gesto:'Pugno che sale di scatto: scaglia in alto',mouse:'E (o trascina in su col destro)'},
  gancio:{nome:'Gancio',gesto:'Pugno che spazza di lato',mouse:'Trascina di lato col destro'},
  martello:{nome:'Pugno a martello',gesto:'Pugno che scende di scatto: onda a terra',mouse:'F (o trascina in giù col destro)'},
  doppio:{nome:'Doppio palmo',gesto:'Due palmi spinti insieme in avanti (costa energia)',mouse:'Q'},
  terremoto:{nome:'Terremoto',gesto:'Due pugni che scendono insieme (costa energia)',mouse:'R'},
  guardia:{nome:'Guardia',gesto:'Due pugni vicini davanti al viso: pari i colpi',mouse:'Spazio'}};

const UP=V(0,1,0);
export class Colpi{
  constructor(ctx){this.ctx=ctx}// ctx: {cam, F, foes(), fx, color(), power(), onHit(info), onMiss()}
  rayFrom(x,y){const c=this.ctx.cam,o=c.position.clone(),d=V(x*2-1,-(y*2-1),.5).unproject(c).sub(o).normalize();return{o,d}}
  first(o,d,max){const h=this.ctx.F.ray(o,d,max);let best=h?{t:h.t,p:h.p,piece:h.piece}:null;
    for(const e of this.ctx.foes()){if(!e.alive)continue;const r=e.rayHit(o,d,max);if(r&&(!best||r.t<best.t))best={t:r.t,p:r.p,enemy:e}}return best}
  basis(){const c=this.ctx.cam,r=V(1,0,0).applyQuaternion(c.quaternion),u=V(0,1,0).applyQuaternion(c.quaternion);return{r,u}}
  // pezzi vicino a p: distrugge i deboli, stacca gli altri con velocità vel(dir,k)
  smash(p,R,pow,dir,o={}){const F=this.ctx.F,fx=this.ctx.fx,list=F.near(p,R*1.8);let n=0,first=null;const det=[],kill=[];
    for(const q of list){const wp=F.wp(q),dist=wp.distanceTo(p),k=1-dist/(R*1.8),f=pow*k/q.M.tough,vol=q.s.x*q.s.y*q.s.z;
      if(!first||dist<first.d)first={q,d:dist};
      if(dist<R&&(q.M.soft||vol<.025||f>(o.crush||1.4)))kill.push(q);else if(f>.22)det.push([q,k])}
    if(o.hint!==false)F.hint={p,dir:o.tipDir||dir,push:o.push??1.6,r:R*3,tip:o.tip??1.2,up:o.up??0};
    for(const q of kill){F.destroy(q,p.clone().addScaledVector(dir,-.6),pow);n++}
    const m=new Map(det);F.detach(det.map(x=>x[0]),(q,c)=>{const k=m.get(q)??.5;return(o.vel?o.vel(k):dir.clone().multiplyScalar(5+7*k*pow)).add(V(rand(-1.5,1.5),rand(0,2),rand(-1.5,1.5)).multiplyScalar(k+.3))},!!o.group,o.spin??4);
    n+=det.length;F.wake(p,R*2,pow*2);
    if(first){const M=first.q.M;fx.dust(p,.25+R*.3,M.dust,Math.min(10,3+n));fx.bitsBurst(p,dir.clone().multiplyScalar(-.5),M.dust,Math.min(30,8+n*2),M.soft);sfx.hit(M.snd,clamp(.5+n*.08,.4,1.5)*pow*.8)}
    return n}
  // esegue un colpo; restituisce {hit, n (pezzi), enemy}
  run(ev){const ctx=this.ctx,F=ctx.F,fx=ctx.fx,col=ctx.color(),pw=(ev.pow||1)*ctx.power();const {o,d}=this.rayFrom(ev.x,ev.y);const B=this.basis();
    const out={hit:false,n:0,enemy:null,kind:ev.t};
    const hitEnemy=(e,dmg,kind,p,extra)=>{const dealt=e.hit(dmg*pw,d,kind,p,extra);out.enemy=e;out.hit=true;out.dmg=dealt;fx.impact(p,.55+pw*.15,col)};
    switch(ev.t){
      case'pugno':case'gancio':case'montante':{
        const reach=6+pw*1.5,h=this.first(o,d,reach);const side=V().addScaledVector(B.r,-(ev.dx||0)).addScaledVector(B.u,ev.dy||0);
        fx.air(o.clone().addScaledVector(d,.6),d,Math.min(h?h.t:3.5,3.5),col);sfx.whoosh(.8*pw,ev.t!=='pugno');
        if(!h)break;
        if(h.enemy){hitEnemy(h.enemy,ev.t==='montante'?20:18,ev.t,h.p);this.smash(h.p,.3,pw*.6,d,{hint:false});break}
        const dir=ev.t==='montante'?d.clone().multiplyScalar(.35).add(UP).normalize():ev.t==='gancio'?d.clone().multiplyScalar(.6).addScaledVector(side.setY(0).normalize(),.8).normalize():d;
        const R=(ev.t==='gancio'?.5:.38)+.2*pw;
        out.n=this.smash(h.p,R,pw,dir,{vel:ev.t==='montante'?k=>V(d.x*3,7+6*k*pw,d.z*3):null,tipDir:dir,up:ev.t==='montante'?3:0});
        fx.impact(h.p,.5+pw*.2,col);out.hit=out.n>0;break}
      case'palmo':case'doppio':{
        const big=ev.t==='doppio',reach=big?13:8.5,h=this.first(o,d,reach),p=h?h.p:o.clone().addScaledVector(d,big?6:4);
        fx.air(o.clone().addScaledVector(d,.5),d,big?7:4.5,col);if(big)fx.air(o.clone().addScaledVector(d,.4),d,9,col);sfx.shock(big?.9:.45);
        if(h&&h.enemy)hitEnemy(h.enemy,big?32:14,ev.t,h.p);
        // avversari nel cono
        for(const e of ctx.foes()){if(!e.alive||e===out.enemy)continue;const v=e.center().sub(o),l=v.length();if(l<reach&&v.normalize().dot(d)>Math.cos(big?.5:.3))hitEnemy(e,(big?24:8)*(1-l/reach*.5),ev.t,e.center())}
        const R=(big?1.35:.75)+.35*pw;
        if(h&&!h.enemy){// blocchi interi scagliati via insieme
          out.n=this.smash(h.p,R,pw*(big?1.5:1),d,{group:true,crush:big?1.2:2.5,spin:1.2,push:2.5,tip:1.6,vel:k=>d.clone().multiplyScalar((big?11:7)+4*k*pw).add(V(0,1.5+k*2,0))});
          fx.impact(h.p,big?1.4:.9,col)}
        // detriti già a terra nel cono
        for(const b of F.bodies){const v=V().subVectors(b.pos,o),l=v.length();if(l<reach&&v.normalize().dot(d)>Math.cos(big?.55:.35)){b.asleep=false;b.sleep=0;b.v.addScaledVector(d,(big?9:5)*(1-l/reach)).y+=1.5}}
        out.hit=out.hit||out.n>0;break}
      case'fendente':{
        const m=V().addScaledVector(B.r,ev.dx||1).addScaledVector(B.u,-(ev.dy||0)).normalize(),n=V().crossVectors(d,m).normalize(),reach=7.5+pw;
        fx.slash(o.clone().addScaledVector(d,1.5),m,d,2.4,col);sfx.slash(pw);
        // pezzi attraversati dal piano del taglio, entro la portata e il ventaglio del colpo
        const cut=[];const tmp=V();const all=[...F.statics];for(const b of F.bodies)for(const q of b.ps)all.push(q);
        for(const q of all){if(!q.alive||q.M===undefined||q.mk==='ferro')continue;const wp=F.wp(q,tmp),rel=V().subVectors(wp,o),dn=rel.dot(n);
          const ext=Math.min(.45,q.r*.75);if(Math.abs(dn)>ext+.04)continue;const dist=rel.length();if(dist>reach||dist<.4)continue;
          if(rel.clone().addScaledVector(n,-dn).normalize().dot(d)<Math.cos(.75))continue;cut.push([q,dist])}
        cut.sort((a,b)=>a[1]-b[1]);const lim=Math.round(30+pw*20);
        F.hint={p:o.clone().addScaledVector(d,3),dir:m.clone().setY(m.y*.3).normalize(),push:1.4,tip:1.6,up:.4,r:8};
        let sn=null;for(const [q] of cut.slice(0,lim)){if(!sn)sn=q;F.slice(q,n,o,1.2);out.n++}
        if(sn){const M=sn.M;sfx.hit(M.snd,1.1);fx.bitsBurst(F.wp(sn)||o.clone().addScaledVector(d,3),m,M.dust,20,M.soft)}
        // avversari sul piano
        for(const e of ctx.foes()){if(!e.alive)continue;const c=e.center(),rel=V().subVectors(c,o),dn=rel.dot(n);if(Math.abs(dn)<e.r+.25&&rel.length()<reach&&rel.clone().normalize().dot(d)>Math.cos(.8))hitEnemy(e,30,'fendente',c,{plane:{n,o}})}
        out.hit=out.hit||out.n>0;break}
      case'martello':case'terremoto':{
        const big=ev.t==='terremoto';let p;const h=this.first(o,d,8);
        if(h&&h.enemy){hitEnemy(h.enemy,big?28:16,ev.t,h.p);p=h.p.clone().setY(0)}
        else if(h&&h.piece&&F.wp(h.piece).y>.9){// colpo dall'alto su un oggetto: lo schiaccia
          out.n+=this.smash(h.p,.45+.2*pw,pw*1.2,V(0,-1,0),{vel:k=>V(rand(-2,2),-4-k*4,rand(-2,2)),crush:1.1});p=h.p.clone().setY(0)}
        else if(d.y<-.02){const t=Math.min(h?h.t:99,-o.y/d.y,7);p=o.clone().addScaledVector(d,t).setY(0)}else p=o.clone().addScaledVector(V(d.x,0,d.z).normalize(),3.5).setY(0);
        if(big)p=o.clone().setY(0).addScaledVector(V(d.x,0,d.z).normalize(),3);
        const R=big?5:1.5+.5*pw;fx.ground(p,R,col);sfx.shock(big?1:.6);ctx.shake&&ctx.shake(big?1:.5);
        const list=F.near(p.clone().setY(.6),R).filter(q=>{const w=F.wp(q),k=1-Math.hypot(w.x-p.x,w.z-p.z)/R;return w.y<(big?2.2:1.1)&&k*pw*(big?1.6:1)/q.M.tough>.25});
        F.hint={p,dir:V(d.x,0,d.z).normalize(),push:1,up:2,r:R};
        F.detach(list,(q,c)=>{const v=V().subVectors(c,p).setY(0),l=v.length(),k=1-l/R;return v.normalize().multiplyScalar(1.2+k*2).setY((big?3.5:2.5)+k*(big?4:3)*pw)},false,5);
        F.wake(p,R,0);for(const b of F.bodies){const l=b.pos.distanceTo(p);if(l<R){b.v.y+=(1-l/R)*(big?6:3.5)}}
        out.n+=list.length;
        for(const e of ctx.foes()){if(!e.alive||e===out.enemy)continue;const l=e.pos.distanceTo(p);if(l<R)hitEnemy(e,(big?22:12)*(1-l/R*.5),ev.t,e.center())}
        out.hit=out.hit||out.n>0;break}}
    return out}
}

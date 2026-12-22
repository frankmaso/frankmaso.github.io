// Prove sintetiche del riconoscitore dei colpi: node tests/gesti.mjs
import assert from 'node:assert/strict';
import {assign,sample,slot,expire} from '../js/gesti.js';

const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
// Simula una mano: path(t) → {x,y,z(log crescita),st,nz} o null (mano non vista)
function sim(fps,path,dur=1.6){
  const slots=[slot(0),slot(1)],hits=[];
  for(let i=0;i<dur*fps;i++){
    const t=i/fps,p=path(t);
    if(p){
      const h={cx:p.x,cy:p.y,size:.1*Math.exp(p.z||0),asp:4/3,st:p.st,nz:p.nz??.9,label:'Left'};
      assign([h],slots,t);
      for(const e of expire(slots,t))hits.push(e.t);
      const ev=sample(h,slots[h.slot],t,1);
      if(ev)hits.push(ev.t);
    }else for(const e of expire(slots,t))hits.push(e.t);
  }
  return hits;
}
// colpo: parte da (x0,y0) a t0, dura d secondi, arriva a +dx,+dy con crescita z, poi resta e torna indietro lentamente
function strike({x0=.3,y0=.55,dx=0,dy=0,z=0,d=.14,t0=.5,st='fist',stMove=st,nz=.9,lose=null,back=.35}){
  return t=>{
    const u=ease((t-t0)/d),w=t>t0+d+.25?ease((t-t0-d-.25)/back):0,k=u*(1-w);
    if(lose&&t>t0+d*lose[0]&&t<t0+d*lose[0]+lose[1])return null;
    const moving=t>t0&&t<t0+d;
    return {x:x0+dx*k,y:y0+dy*k,z:z*k,st:moving?stMove:st,nz};
  };
}

const casi=[
  // pugno diretto reale: verso il centro, un po' in alto, la mano cresce 1.6×, letta "mezzo chiusa" durante lo scatto
  ['pugno','pugno dalla guardia laterale',strike({dx:.14,dy:-.06,z:.47,stMove:'mid'})],
  ['pugno','pugno corto (1.3×)',strike({dx:.05,dy:-.02,z:.26,d:.18})],
  ['pugno','pugno con mano persa a metà',strike({dx:.12,dy:-.05,z:.5,lose:[.5,.2]})],
  ['pugno','pugno con mano persa e mai ritrovata',t=>t>.5+.07?null:strike({dx:.12,dy:-.05,z:.5})(t)],
  ['pugno','pugno letto come coppa',strike({dx:.1,z:.45,st:'grip'})],
  ['palmo','palmo aperto verso la webcam',strike({dx:.1,dy:-.03,z:.45,st:'open',nz:.9})],
  ['palmo','palmo con lettura di taglio incerta',strike({dx:.08,z:.45,st:'open',nz:.55})],
  ['fendente','fendente di taglio',strike({dx:.35,dy:.18,z:.05,st:'open',nz:.25})],
  ['fendente','fendente a mano piatta',strike({dx:.35,st:'open',nz:.9})],
  ['gancio','gancio',strike({dx:.32,dy:.03})],
  ['montante','montante',strike({dx:.04,dy:-.3})],
  ['martello','martello',strike({dx:-.03,dy:.3})],
  [null,'spostamento lento',strike({dx:.3,dy:.1,d:1,back:1})],
  [null,'tremolio',t=>({x:.3+.004*Math.sin(t*40),y:.55+.004*Math.cos(t*33),z:.02*Math.sin(t*25),st:'fist'})],
];
for(const fps of [15,24,30,60])for(const [exp,nome,path] of casi)
  assert.deepEqual(sim(fps,path),exp?[exp]:[],`${fps} fps: ${nome}`);

// due pugni di fila con una pausa breve: due colpi, il ritorno non conta
{
  const a=strike({dx:.12,dy:-.05,z:.47,t0:.3,back:.2}),b=strike({dx:.12,dy:-.05,z:.47,t0:1.1,back:.2});
  for(const fps of [24,30,60])assert.deepEqual(sim(fps,t=>t<1?a(t):b(t),2),['pugno','pugno'],fps+' fps: due pugni');
}

// montante e poi martello dopo una pausa vera: due colpi; ritorno subito dopo il gancio: uno solo
{
  const up=strike({dx:.03,dy:-.3,t0:.3,back:.2}),down=strike({x0:.33,y0:.25,dx:-.03,dy:.3,t0:1.4});
  for(const fps of [24,30,60]){
    assert.deepEqual(sim(fps,t=>t<1.3?up(t):t<1.4?{x:.33,y:.25,st:'fist'}:down(t),2.2),['montante','martello'],fps+' fps: montante poi martello');
    assert.deepEqual(sim(fps,strike({dx:.32,back:.15})),['gancio'],fps+' fps: gancio con ritorno rapido');
  }
}

// incrocio delle mani: l'identità resta
const slots=[slot(0),slot(1)];
for(let i=0;i<20;i++){
  const h={cx:.28+.024*i,cy:.4,size:.1,asp:1,label:'Left'};
  const other={...h,cx:1-h.cx,label:'Right'};
  assign(i===12?[h]:i%2?[h,other]:[other,h],slots,i/30);
  assert.equal(h.slot,0);
}
console.log(`OK: ${casi.length*4+9} traiettorie e incrocio delle mani`);

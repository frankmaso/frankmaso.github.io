import assert from 'node:assert/strict';
import {assign,sample,slot} from '../js/gesti.js';

function run(fps,st,nz,x,y,z,blur=false){
  const slots=[slot(0),slot(1)],hits=[];
  for(let i=0;i<fps;i++){
    const t=i/fps,phase=Math.max(0,1-Math.abs(t-.45)/.15);
    const h={cx:.35+x*phase,cy:.5+y*phase,size:.1*Math.exp(z*phase),
      asp:1,st:phase&&blur?'open':st,nz,label:'Left'};
    assign([h],slots,t);
    const ev=sample(h,slots[h.slot],t,1);
    if(ev)hits.push(ev.t);
  }
  return hits;
}

for(const fps of [15,24,30,60]){
  for(const [expected,...args] of [
    ['pugno','fist',.9,0,0,.49,true],
    ['palmo','open',.95,0,0,.49],
    ['fendente','open',.22,.25,-.13,0],
    ['gancio','fist',.8,.26,0,0],
    ['martello','fist',.8,0,.26,0],
    ['montante','fist',.8,0,-.26,0],
    [null,'fist',.8,.22,-.22,0],
    [null,'open',.9,.26,0,0],
    [null,'open',.54,.26,0,0],
    [null,'grip',.9,0,0,.49],
    [null,'fist',.8,.26,0,.47],
    [null,'fist',.8,.02,.02,.04],
  ])assert.deepEqual(run(fps,...args),expected?[expected]:[],fps+' fps '+args);
}
const slots=[slot(0),slot(1)];
for(let i=0;i<20;i++){
  const h={cx:.28+.024*i,cy:.4,size:.1,asp:1,label:'Left'};
  const other={...h,cx:1-h.cx,label:'Right'};
  assign(i===12?[h]:i%2?[h,other]:[other,h],slots,i/30);
  assert.equal(h.slot,0);
}
const h={cx:.7,cy:.4,size:.17,asp:1,label:'Left',st:'fist'};
assign([h],slots,1.3);
assert.equal(sample(h,slots[h.slot],1.3,1),undefined);
console.log('OK: 48 traiettorie, incrocio, perdita e riacquisizione');

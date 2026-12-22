// Suoni sintetizzati (nessun file audio): spostamento d'aria, impatti su legno, pietra, mattoni, ceramica, foglie
import {clamp,rand} from './util.js?v=202612221222';
export class Sfx{
  init(){
    if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume();return}
    try{const AC=window.AudioContext||window.webkitAudioContext;this.ctx=new AC()}catch(e){return}
    const c=this.ctx;this.out=c.createDynamicsCompressor();this.out.threshold.value=-14;this.out.ratio.value=5;this.out.connect(c.destination);
    this.master=c.createGain();this.master.gain.value=.75;this.master.connect(this.out);
    const len=c.sampleRate*2,buf=c.createBuffer(1,len,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;this.nbuf=buf;
    const bb=c.createBuffer(1,len,c.sampleRate),bd=bb.getChannelData(0);let l=0;for(let i=0;i<len;i++){l=(l+.02*(Math.random()*2-1))/1.02;bd[i]=l*3.5}this.bbuf=bb;
    // vento leggero di sottofondo
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=bb;s.loop=true;f.type='lowpass';f.frequency.value=420;g.gain.value=.04;s.connect(f);f.connect(g);g.connect(this.master);s.start();
    this.n=0}
  tone(type,f0,f1,dur,vol,delay=0){if(!this.ctx)return;const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(f1,1),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+dur+.05)}
  noise(dur,type,f0,f1,q,vol,delay=0,brown){if(!this.ctx)return;const c=this.ctx,t=c.currentTime+delay,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=brown?this.bbuf:this.nbuf;f.type=type;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(Math.max(f1,20),t+dur);f.Q.value=q;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(f);f.connect(g);g.connect(this.master);s.start(t,Math.random()*1.2);s.stop(t+dur+.05)}
  // limita i suoni sovrapposti nello stesso istante (crolli con molti pezzi)
  ok(){if(!this.ctx)return false;const t=this.ctx.currentTime;if(t-(this.tw||0)>.05){this.tw=t;this.n=0}return ++this.n<7}
  whoosh(p=1,low){this.noise(.16+p*.05,'bandpass',low?500:1400,low?180:350,1.4,.22*p)}
  slash(p=1){this.noise(.22,'bandpass',4200,900,2.2,.3*p);this.tone('sawtooth',1800,500,.12,.05*p)}
  thud(p=1){this.tone('sine',120,45,.22,.55*p);this.noise(.08,'lowpass',2200,300,.8,.5*p)}
  // impatto per materiale: v = intensità 0..1.5
  hit(mat,v=1,delay=0){if(!this.ok())return;v=clamp(v,.05,1.6);
    switch(mat){
      case'legno':this.tone('triangle',rand(170,240),rand(90,120),.12,.35*v,delay);this.noise(.09,'bandpass',rand(900,1500),500,2,.35*v,delay);break;
      case'bambu':this.tone('square',rand(420,560),rand(300,380),.07,.12*v,delay);this.noise(.06,'bandpass',2600,1500,3,.3*v,delay);break;
      case'pietra':this.noise(.25,'lowpass',1600,200,.7,.6*v,delay,true);this.noise(.1,'bandpass',3200,1200,1.2,.3*v,delay);this.tone('sine',90,40,.25,.4*v,delay);break;
      case'mattone':case'intonaco':this.noise(.2,'lowpass',2400,300,.8,.5*v,delay,true);this.noise(.12,'bandpass',2000,800,1.5,.35*v,delay);break;
      case'ceramica':for(let i=0;i<3;i++)this.tone('sine',rand(2200,4200),rand(1800,3200),.12+i*.04,.09*v,delay+i*.025);this.noise(.15,'highpass',5000,3000,1,.35*v,delay);break;
      case'carta':this.noise(.14,'highpass',3000,1200,.8,.25*v,delay);break;
      case'foglie':this.noise(.35,'bandpass',3500,1600,.6,.18*v,delay);break;
      case'automa':this.tone('square',rand(140,180),60,.15,.18*v,delay);this.noise(.1,'bandpass',1200,500,1.5,.45*v,delay);this.tone('sine',rand(700,900),300,.1,.1*v,delay);break;
      default:this.noise(.12,'lowpass',1500,300,.8,.4*v,delay)}}
  crumble(v=1){this.noise(.9,'lowpass',900,120,.6,.35*v,0,true);this.noise(.5,'bandpass',1800,500,.9,.18*v,.05)}
  shock(v=1){this.tone('sine',70,28,.6,.6*v);this.noise(.7,'lowpass',700,60,.7,.6*v,0,true);this.noise(.3,'bandpass',2500,500,1,.25*v)}
  guard(){this.tone('triangle',620,380,.18,.14);this.noise(.12,'highpass',3200,1600,1,.25)}
  hurt(){this.tone('square',170,60,.26,.18);this.noise(.22,'lowpass',900,200,1,.38)}
  warn(){this.tone('square',540,540,.08,.05)}
  combo(n){this.tone('triangle',500+n*40,900+n*60,.12,.08)}
  beep(f=1600){this.tone('sine',f,f*.98,.08,.07)}
  ui(){this.tone('triangle',900,1400,.12,.1)}
  win(){[0,4,7,12].forEach((s,i)=>this.tone('triangle',440*2**(s/12),440*2**(s/12),.3,.1,i*.1))}
}
export const sfx=new Sfx();

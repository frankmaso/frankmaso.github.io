// Salvataggi locali (prefisso proprio) e stato globale del gioco
const PREF='impatto.';
export const store={get(k,d){try{const v=localStorage.getItem(PREF+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem(PREF+k,JSON.stringify(v))}catch(e){/* spazio pieno o bloccato */}},
  // stesso sito di Aura e Starblade: se la mano è già stata calibrata lì, la riusiamo
  other(k){for(const p of ['aura.','lamaStellare.']){try{const v=localStorage.getItem(p+k);if(v!=null)return JSON.parse(v)}catch(e){/* bloccato */}}return null}};
export const G={state:'start',input:'mouse',time:0,paused:false,mode:null,shake:0,hitStop:0,stats:{}};

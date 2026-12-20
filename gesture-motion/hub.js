// Gesture Motion: hub dei giochi a gesti di Frank Maso.
// I giochi restano nei loro repository e sui loro percorsi GitHub Pages: l'hub li apre in un riquadro
// a schermo intero (stessa origine = un solo permesso della webcam) con un pulsante per tornare qui.

const ORIGINE = 'https://frankmaso.github.io';
// Sul sito vero si usano percorsi relativi all'origine; altrove (prova in locale) gli indirizzi completi.
const base = location.origin === ORIGINE ? '' : ORIGINE;

const GIOCHI = [
  {
    id: 'starblade',
    nome: 'Starblade',
    firma: "Frank Maso's",
    url: '/starblade/',
    img: 'img/starblade.webp',
    colore: '#62b0ff', colore2: '#ff4d5e',
    motto: 'Duelli con la spada di luce, guidati dalla tua mano.',
    descr: 'Impugna la lama davanti alla webcam, para i colpi dei droidi e sfida il Cavaliere Cremisi o Vhaar.',
    gesti: ['Pugno chiuso: accendi la lama', 'Mano aperta: spinta della Forza', 'Presa a pinza'],
    modi: 'Addestramento · Ondate · Duello',
  },
  {
    id: 'aura',
    nome: 'Aura',
    url: '/aura/',
    img: 'img/aura.webp',
    colore: '#ff9a45', colore2: '#ffd36b',
    motto: "Raccogli l'energia tra le mani e scatenala.",
    descr: 'Onde, colpi e sfere guidati dai gesti in due arene distruttibili: il Canyon e le Isole di Lyra.',
    gesti: ['Mani a coppa: Onda Primaria', 'Indice alzato: Disco Tagliente', 'Mani in alto: Sfera Titanica'],
    modi: 'Allenamento · Due combattimenti',
  },
  {
    id: 'leprechaun',
    nome: 'Leprechaun Saga',
    firma: 'Lancio del Magic',
    url: '/leprichaun_magic_3d_gesture/',
    img: 'img/leprechaun.webp',
    colore: '#e3c06a', colore2: '#7fe0a0',
    motto: 'Alza la mano. Lancia la magia.',
    descr: 'Accompagna il lepricauno Wis dalla radura alla Palude dei sussurri, fino al Guardiano antico.',
    gesti: ['Scudo', 'Telecinesi', 'Vista Arcana: indice e medio'],
    modi: 'Radura · Palude · Accademia di Magia',
  },
  {
    id: 'impatto',
    nome: 'Impatto',
    url: '/impatto/',
    img: 'img/impatto.webp',
    colore: '#ff7a3a', colore2: '#ffd27a',
    motto: 'Pugni, palmi e fendenti: tutto attorno a te si spacca.',
    descr: 'Sfonda muri di mattoni e pietra, taglia alberi e colonne, smonta gli automi che ti vengono addosso.',
    gesti: ['Pugno verso la webcam: colpo diretto', 'Palmo aperto in avanti: scaglia via il muro', 'Mano di taglio di lato: fendente'],
    modi: 'Cortile libero · Sfondamento · Assedio',
  },
];

const $ = (s) => document.querySelector(s);
const hub = $('#hub'), player = $('#player'), frame = $('#frame'), back = $('#back');
const loading = $('#loading'), loadingName = $('#loadingName');

// ---- schede ----
const games = $('#games');
for (const g of GIOCHI) {
  const a = document.createElement('a');
  a.className = 'card';
  a.href = '#' + g.id;
  a.dataset.id = g.id;
  a.style.setProperty('--c', g.colore);
  a.style.setProperty('--c2', g.colore2);
  a.innerHTML = `
    <div class="art"><img src="${g.img}" alt="" loading="eager" decoding="async"></div>
    <div class="body">
      ${g.firma ? `<p class="firma">${g.firma}</p>` : ''}
      <h2>${g.nome}</h2>
      <p class="motto">${g.motto}</p>
      <p class="descr">${g.descr}</p>
      <ul class="gesti">${g.gesti.map((t) => `<li>${t}</li>`).join('')}</ul>
      <div class="row">
        <span class="modi">${g.modi}</span>
        <span class="play">Gioca <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg></span>
      </div>
    </div>`;
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) { // nuova scheda: apri il gioco direttamente
      e.preventDefault(); window.open(base + g.url, '_blank'); return;
    }
    e.preventDefault();
    apri(g, true);
  });
  games.appendChild(a);
}

// ---- schermo intero e orientamento (dal clic dell'utente) ----
const mobile = matchMedia('(pointer:coarse)').matches;
async function schermoIntero() {
  if (!mobile || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* non permesso: il gioco chiede di ruotare */ }
}

// ---- apertura e chiusura del gioco ----
let corrente = null, timerBack = 0;

function apri(g, daClic) {
  if (corrente === g) return;
  corrente = g;
  document.title = g.nome + ' · Gesture Motion';
  if (daClic) schermoIntero();
  if (history.state?.gioco !== g.id) history.pushState({ gioco: g.id }, '', '#' + g.id);
  player.style.setProperty('--c', g.colore);
  loadingName.textContent = g.nome;
  loading.hidden = false;
  player.hidden = false;
  hub.inert = true;
  document.body.classList.add('giocando');
  frame.src = base + g.url;
  mostraBack();
}

function chiudi() {
  if (!corrente) return;
  corrente = null;
  frame.src = 'about:blank'; // ferma il gioco e spegne la webcam
  player.hidden = true;
  hub.inert = false;
  document.body.classList.remove('giocando');
  document.title = 'Frank Maso · Gesture Motion';
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  try { screen.orientation?.unlock?.(); } catch { /* niente */ }
}

frame.addEventListener('load', () => {
  if (frame.src === 'about:blank') return;
  loading.hidden = true;
  try { frame.contentWindow.focus(); } catch { /* altra origine */ }
});

back.addEventListener('click', () => {
  if (history.state?.gioco) history.back(); else chiudi();
});

// Indietro del browser (o gesto indietro su Android) chiude il gioco
addEventListener('popstate', () => {
  const daStato = GIOCHI.find((x) => x.id === history.state?.gioco);
  if (daStato) { apri(daStato, false); return; }
  const daIndirizzo = GIOCHI.find((x) => x.id === location.hash.slice(1));
  if (daIndirizzo && !corrente) { // #gioco scritto a mano: l'hub va sotto nella cronologia
    history.replaceState(null, '', location.pathname + location.search);
    apri(daIndirizzo, false);
  } else chiudi();
});

// Il pulsante per tornare resta discreto: pieno per qualche secondo, poi quasi trasparente.
function mostraBack() {
  back.classList.add('vivo');
  clearTimeout(timerBack);
  timerBack = setTimeout(() => back.classList.remove('vivo'), 3500);
}
player.addEventListener('pointermove', (e) => { if (e.clientX < 140 && e.clientY < 110) mostraBack(); });
back.addEventListener('pointerenter', mostraBack);

// ---- tastiera e telecomando (TV): frecce tra le schede ----
games.addEventListener('keydown', (e) => {
  const schede = [...games.querySelectorAll('.card')];
  const i = schede.indexOf(document.activeElement);
  if (i < 0) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { schede[(i + 1) % schede.length].focus(); e.preventDefault(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { schede[(i + schede.length - 1) % schede.length].focus(); e.preventDefault(); }
});

// ---- installazione come app ----
let richiesta = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); richiesta = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => {
  if (!richiesta) return;
  richiesta.prompt(); await richiesta.userChoice; richiesta = null; $('#install').hidden = true;
});

// Collegamento diretto a un gioco (es. .../#aura)
// L'hub resta sotto nella cronologia, così "indietro" torna qui e non esce dal sito.
const diretto = GIOCHI.find((x) => x.id === location.hash.slice(1));
if (diretto) { history.replaceState(null, '', location.pathname + location.search); apri(diretto, false); }

window.__HUB = { GIOCHI, apri: (id) => apri(GIOCHI.find((x) => x.id === id), true), chiudi };

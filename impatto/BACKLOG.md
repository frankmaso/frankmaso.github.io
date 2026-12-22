# Impatto: backlog

## Versione 1.2 · Colpi verso lo schermo più tolleranti (22/12/2026)

**Problema segnalato:** con la 1.1 il movimento verso lo schermo spesso non veniva letto.
Cause trovate in `js/gesti.js` (1.1): serviva una posa ferma e riconosciuta prima di ogni colpo
(un pugno letto "mezzo chiuso" o "coppa" non armava mai il colpo); un pugno che si sposta anche
di lato veniva scartato come "Gesto incerto"; se la webcam perdeva la mano a metà scatto il colpo
veniva cancellato; la misura usava solo la velocità su 0.13 s.

Cosa cambia nella 1.2:
- basta un attimo di quiete (anche un fotogramma) prima del colpo; qualsiasi mano non aperta conta come pugno;
- il colpo si misura in modo cumulativo dall'ultima posizione ferma: crescita della mano (avvicinamento) e spostamento;
- pugno/palmo vincono se la mano è cresciuta in modo chiaro, anche con deriva laterale;
- se la mano sparisce o salta a metà colpo, il colpo parte con le misure raccolte fino a lì;
- un colpo quasi completo vale anche se la mano si ferma prima della soglia;
- il ritorno in posizione dopo un colpo laterale non genera un colpo opposto (finché la mano non resta ferma 0.35 s);
- gesti diagonali a pugno non sono più scartati: diventano gancio o montante/martello secondo l'asse prevalente.

Prove: `node tests/gesti.mjs` (65 traiettorie a 15/24/30/60 fps, incluse mano persa, pugno corto, ritorni).
Da verificare con webcam reale: falsi colpi quando la mano esce dall'inquadratura o si riposiziona in fretta.

## Versione 1.1 · Allenamento con webcam

In Cortile libero, attivare Allenamento guidato. Partire con le mani sui rispettivi lati.
Attendere la posa indicata, eseguire un colpo e tornare in posizione. La serie valuta il
gesto riconosciuto anche quando il bersaglio è già distrutto. I gesti incerti vengono
scartati. Il conteggio degli altri colpi riguarda solo le tecniche riconosciute fuori sequenza.

Eseguire `node tests/gesti.mjs` dalla cartella impatto per le prove sintetiche.
Prima dello sparring, provare 20 ripetizioni per tecnica e lato con webcam reali,
contando separatamente colpi corretti, scambiati, ignorati e doppi. Verificare anche
guardia, mani incrociate, occlusioni e rientro. Poi introdurre bersagli a diverse altezze,
parate a tempo e contrattacchi su un avversario con attacchi anticipati da segnali visivi.

## Analisi storica precedente alla versione 1.1

**Problema segnalato (20/12/2026):** con il mouse il gioco è preciso e veloce. Con le mani si perdono i movimenti, i colpi si confondono tra loro e la mano destra viene scambiata con la sinistra.

### Cause probabili (dal codice attuale, `js/mano.js`)
- **Scambio destra/sinistra:** con due mani, le mani vengono ordinate solo per posizione orizzontale (`hs.sort` per `cx`). Se le mani si incrociano o si avvicinano, i due "slot" si scambiano. Con una mano sola, la mano viene assegnata allo slot più vicino all'ultima posizione nota, quindi passa facilmente all'altro lato.
  - Idea: usare l'etichetta Left/Right di MediaPipe (`handedness`) con un'isteresi, insieme alla continuità di posizione e grandezza. Si cambia slot solo se entrambe sono d'accordo per qualche fotogramma.
- **Movimenti persi:** un colpo veloce sfoca l'immagine e MediaPipe perde la mano proprio durante lo scatto. A 30 fps restano pochi campioni. In più c'è il controllo contro i salti impossibili (più di 3 grandezze-mano, oppure |log grandezza| > 0.5): azzera la storia e disarma, quindi taglia anche i colpi veri e rapidi.
  - Idee: riconoscere il colpo anche dalla *sparizione* della mano dopo un'accelerazione, cioè usare l'ultima velocità nota; abbassare o adattare le soglie TS/TF; ridurre il cooldown (.26 s) e la soglia di riarmo (.45); misurare gli fps reali della webcam e del riconoscimento e mostrarli in debug.
- **Colpi confusi:** la forma della mano (pugno, aperta, taglio) viene letta durante il movimento, quando il riconoscimento è meno preciso. Il colpo diretto (verso la webcam) e quello laterale si separano con un rapporto fisso (`fs >= ss*.55`).
  - Idee: congelare la forma letta *prima* dello scatto (ultimi fotogrammi stabili); rendere più netta la distinzione tra pugno diretto e gancio, e tra fendente e palmo; per il taglio la soglia `nz < .4` in `main.js` va verificata.
- **Latenza:** c'è un ritardo pending .08 s prima che il colpo agisca, più la latenza della webcam. Da misurare.

### Proposte originarie
1. Aggiungere una modalità debug a schermo con: fps di webcam e riconoscimento, slot e etichetta di ciascuna mano, velocità `ss`/`fs` rispetto alle soglie, ultimo colpo riconosciuto e motivo per cui un colpo è stato scartato (cooldown, disarmato, salto).
2. Registrare sessioni reali di landmark, cioè salvare i dati di MediaPipe in un JSON, e ripeterle offline per tarare le soglie senza webcam.
3. Rendere stabile l'identità delle mani (handedness + isteresi).
4. Recuperare i colpi persi per sfocatura (accelerazione seguita da mano persa = colpo).
5. Tarare le soglie su registrazioni vere; poi rivedere la calibrazione e il cursore di sensibilità.
6. Valutare un aiuto alla mira, per esempio un bersaglio agganciato vicino al punto colpito.

## Altre note
- Prima di ogni pubblicazione lanciare `versione.sh`, che evita la cache vecchia. L’importmap usa Three.js 0.180.0 su jsDelivr.
- Le mani in prima persona (`js/braccia.js`) sono a posto; da rivedere solo se cambia la classificazione delle forme.

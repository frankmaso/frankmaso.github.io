# frankmaso.github.io: Gesture Motion

L'hub **Gesture Motion** è in `gesture-motion/` (https://frankmaso.github.io/gesture-motion/; la pagina principale vi rimanda) e raccoglie i quattro giochi comandati con le mani:

| Gioco | Repository | Percorso |
|---|---|---|
| Starblade | [frankmaso/starblade](https://github.com/frankmaso/starblade) | `/starblade/` |
| Aura | [frankmaso/aura](https://github.com/frankmaso/aura) | `/aura/` |
| Leprechaun Saga | [frankmaso/leprichaun_magic_3d_gesture](https://github.com/frankmaso/leprichaun_magic_3d_gesture) | `/leprichaun_magic_3d_gesture/` |
| Impatto | questo repository, cartella `impatto/` (usa three.js e MediaPipe di Aura in `/aura/vendor/`) | `/impatto/` |

Starblade, Aura e Leprechaun Saga restano nei loro repository e si pubblicano da soli: l'hub non li copia. Li apre in un riquadro
a schermo intero sulla stessa origine, quindi il permesso della webcam vale per tutti.
Il pulsante "Hub" in alto a sinistra (o "indietro" del browser) torna alle schede e spegne il gioco.
Collegamenti diretti: `/gesture-motion/#starblade`, `#aura`, `#leprechaun`, `#impatto`.

Per aggiungere un gioco: una voce in `GIOCHI` dentro `gesture-motion/hub.js` e un'immagine in `gesture-motion/img/`.
Prova in locale: `python3 -m http.server` (in locale i giochi si caricano da frankmaso.github.io).

Font Oxanium (SIL OFL 1.1, vedi `fonts/LICENSE`). La vecchia pagina di prova è in `esempio.html`.

## Jarvis · Modalità gesti (`jarvis/`)

https://frankmaso.github.io/jarvis/ è il «visore a gesti» di Jarvis (l'assistente che gira su Claude). Su Jarvis si dice «modalità gesti»:
Jarvis prepara un link con l'ologramma o la galassia dei concetti aperti e, con un tocco, li apre qui, dove si manovrano con le mani
(stesso MediaPipe di Aura in `/aura/vendor/`). I dati viaggiano solo nel link dopo il `#` (`d=` JSON compresso deflate-raw, `j=` JSON semplice):
non arrivano al server e non stanno nel repository. Senza dati la pagina mostra una lampada di prova.

Gesti: 🤏 pizzica e muovi = ruota · 🤏🤏 = zoom · 👐 mani che si allargano = esplodi / entra nel nucleo · 🙌 mani che si avvicinano = ricomponi / torna su ·
✋ palmo fermo = vista iniziale. Voce (Chrome): «esplodi», «ricomponi», «torna a Jarvis». `jarvis/modello.js` è lo stesso costruttore di modelli di Jarvis.

### Controllo del tempo (`jarvis/tempo/`)

https://frankmaso.github.io/jarvis/tempo/ (anche `#s=fiore`, `#s=albero`, `#s=mela`, `#s=candela`): si chiude la mano come su una manopola e la si gira davanti
alla fotocamera. Orario = avanti nel tempo, antiorario = indietro; mano aperta = lasci la manopola. Quattro cicli: fiore (seme → fioritura → semi),
albero (seme → grande albero → autunno → legno secco), mela (frutticino → matura → marcescenza), candela (accesa → mozzicone → fumo).
Alternative: trascinare in cerchio, rotella, frecce, linea del tempo, «Scorri». Da Jarvis: «controllo del tempo» (anche «… su un albero»).


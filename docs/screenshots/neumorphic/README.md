# Banco di prova della variante neumorfica (N02)

Strumenti per vedere e confrontare l'app durante il piano [neumorphic-restyle-plan.md](../../neumorphic-restyle-plan.md). Tutto gira con `node` e con il Chrome installato, **senza npm e senza Playwright**: [cdp.mjs](cdp.mjs) guida Chrome tramite il protocollo DevTools (WebSocket e `fetch` globali di Node 22+). L'unica dipendenza è `sharp` del progetto, per i dati demo, il `.webp` e il confronto dei pixel.

| File | A cosa serve |
| --- | --- |
| [vite.skin.config.mjs](vite.skin.config.mjs) | Avvolge `vite.config.mjs` della copia servita con una `cacheDir` propria (per porta), `--host 127.0.0.1`, e `preserveSymlinks` per una `node_modules` collegata. Rifiuta la cartella `data/` vera |
| [serve.mjs](serve.mjs) | Avvia Vite con la configurazione qui sopra, togliendo dall'ambiente chiavi AI e `WARDROBE_*` |
| [seed.mjs](seed.mjs) | Archivio demo sintetico (sagome SVG, nessuna foto vera, nessuna AI). `--empty` archivio vuoto, `--many N` capi in più |
| [surfaces.mjs](surfaces.mjs) | Elenco delle superfici (nome, area, server, risposte finte), Travel compreso, e risposte finte per le API |
| [capture.mjs](capture.mjs) | Schermate: skin, modalità di accessibilità, filtro per area o superficie, 4 contesti in parallelo |
| [compare-default.mjs](compare-default.mjs) | Stile calcolato di ogni elemento tra due server (A e B), in una delle due skin e con animazioni ferme |
| [cdp.mjs](cdp.mjs) | Il driver: avvio di Chrome con profilo temporaneo, contesti isolati, click, tastiera, emulazione di telefono e media, intercettazione delle richieste, schermate. Il profilo `wardrobe-cdp-*` nella cartella temporanea si cancella alla chiusura, anche dopo un errore, SIGINT o un Chrome morto (non dopo un'uccisione forzata del processo Node); un caricamento che scade è un errore della sola superficie |
| [measure-client.mjs](measure-client.mjs) | Tempi del client (primo disegno, app pronta, task lunghi, script, memoria, byte, richieste ripetute) di un server o di due a coppie alternate |
| [image-fit.mjs](image-fit.mjs) | Pixel dell'immagine servita contro pixel mostrati, per ogni immagine di ogni superficie |
| [baseline/](baseline/) | Schermate di partenza dell'aspetto attuale, desktop e telefono |

## Avvio rapido

Da una shell Git Bash nella radice del worktree. Porte: 5500 + 2 × numero del passo per l'archivio demo, la successiva per quello vuoto (qui N02: 5504 e 5505). Mai 4173, 5173, 5183, 5191, 5192.

```bash
# 0. node_modules collegata a quella del clone (va tolta prima di cancellare il worktree)
#    PowerShell: New-Item -ItemType Junction -Path node_modules -Target Z:\Repo-personal\wardrobe\node_modules
B=docs/screenshots/neumorphic
T=$(node -p "require('os').tmpdir()")/wardrobe-n02      # cartella di lavoro propria, fuori dal repo

# 1. Dati: archivio demo e archivio vuoto (cartelle nuove o vuote)
node $B/seed.mjs $T/demo
node $B/seed.mjs $T/empty --empty

# 2. Due server (in due terminali, o in background); Ctrl+C li ferma
node $B/serve.mjs --port 5504 --data $T/demo
node $B/serve.mjs --port 5505 --data $T/empty

# 3. Schermate
node $B/capture.mjs --out $T/shots                                   # aspetto attuale, tutto
node $B/capture.mjs --out $T/neu --skin neumorphic --area wardrobe   # la variante, un'area
node $B/capture.mjs --out $T/a11y --skin neumorphic --area item --mode contrast,forced-colors
```

Senza `serve.mjs` il comando equivalente è quello del piano:

```bash
WARDROBE_DATA_DIR=$T/demo WARDROBE_CACHE_DIR=$T/cache-5504 \
  node node_modules/vite/bin/vite.js --config $B/vite.skin.config.mjs --host 127.0.0.1 --port 5504 --strictPort
```

(`serve.mjs` in più toglie dall'ambiente le chiavi dei provider: con una chiave nella shell e la configurazione a mano, una schermata che premesse "Generate" farebbe una chiamata vera. Il `.env` della copia servita viene comunque letto: i worktree del banco non ne hanno.)

## seed.mjs

```bash
node seed.mjs <cartella-vuota> [--many 300]
node seed.mjs <cartella-vuota> --empty
```

Archivio demo (id e date deterministici: due semine dello stesso commit danno lo stesso archivio, a parte le date relative a oggi):

- 16 capi in schema v2: bianchi (`White poplin shirt`, `White leather sneakers`, `Ivory silk camisole`), crema (`Cream knit sweater`, `Cream wide-leg trousers`), neri (`Black wool coat`, `Black turtleneck`, `Black tailored trousers`, `Black tote bag`) e colori. `Black wool coat` ha tre varianti; `White poplin shirt` e `Black wool coat` hanno la foto con modella (sagoma stilizzata, senza volto). `Navy oxford shirt` è venduta (`status: "sell"`).
- 6 outfit: `Weekend layers` flat-lay e **indossato oggi** (`wornToday`), `Gallery opening` **con foto** e descrizione, `Rainy commute` **in lavorazione**, `Dinner in black` **in errore**, `Office autumn` **"Out of date"** (contiene il capo venduto e ha la foto vecchia), `All white summer`.
- Storico di 16 giorni di "Wore it" e capi vecchi mai indossati: **Declutter sbloccato**, con capi messi da parte.
- 4 pin Inspo (**foto a pieno riquadro**), 3 capi in wishlist, 1 **cheat sheet salvata** (`Capsule week`) con versione AI.

"Superato" nel piano corrisponde a "Out of date": nel codice non esiste un altro stato superato per gli outfit.

`--many N` aggiunge N capi (`Bench piece 001`…) con forme e colori a rotazione, per N23 (300 capi in circa 3 s). `--empty` scrive un archivio vuoto con la procedura guidata già chiusa, per gli stati vuoti.

## capture.mjs

```bash
node capture.mjs --out <cartella> [--skin default|neumorphic] [--mode none,contrast,forced-colors,reduced-transparency,reduced-motion]
                 [--device desktop,phone,narrow] [--area <regex>] [--surface <regex>] [--fake <nome>,…]
                 [--parallel 4] [--webp [qualità]] [--settle 1.5] [--list]
```

- `--device narrow` è una finestra desktop stretta (1000×760), sopra la soglia del telefono.
- File: `<device>-<superficie>[-<modalità>].png` (o `.webp`), più `capture-report.json` con esito, attributo `data-skin` trovato nella pagina, richieste bloccate ed errori JavaScript.
- `--skin` imposta `?skin=` e `localStorage["wardrobe:skin"]` in un contesto isolato; prima di N01 non ha effetto. `capture-report.json` dice per ogni scatto quale skin la pagina aveva davvero.
- `--mode`: `contrast` = `prefers-contrast: more`; le altre sono le media query omonime. Uno scatto per modalità; `none` è lo scatto normale.
- `--area`: le aree dei passi (`wardrobe`, `item`, `color`, `declutter`, `import`, `mirror`, `outfits`, `picker`, `cheat`, `overview`, `inspo`, `settings`, `backup`, `onboarding`). `--list` stampa l'elenco.
- Desktop 1280×800; telefono 390×844, `mobile` e tocco. Solo l'area visibile.
- Ogni superficie apre soltanto: non conferma, non salva, non genera. Ogni richiesta non GET a `/api/` che una risposta finta non soddisfa viene rifiutata con 409 (salvo lo stato del browser) ed elencata nel rapporto.

Risposte finte (in [surfaces.mjs](surfaces.mjs), applicate dalle superfici che ne hanno bisogno o a tutte con `--fake`): `import-ready` (provider e foto di riferimento configurati), `has-key` (chiave senza foto), `color-profile` (profilo colore salvato), `suggestions` (tre suggerimenti costruiti con i capi demo al posto di `/api/suggestions/generate`), `import-review` e `import-review-queue` (lavori di import finti, costruiti con gli scontorni demo, al posto di `GET /api/import/jobs`: nessun upload, nessuna AI). Quelle di stato modificano la risposta vera, quindi seguono il formato attuale delle API.

### Superfici

| Area | Superfici |
| --- | --- |
| wardrobe | `wardrobe`, `wardrobe-empty`, `wardrobe-filter-tops`, `wardrobe-scrolled` |
| item | `item-viewer`, `item-viewer-modeled` (foto con modella e comandi), `item-viewer-variants`, `item-viewer-more-actions`, `item-viewer-confirm-delete` (secondo tocco di conferma, non premuto), `item-viewer-add-variant`, `item-viewer-colors` |
| color, declutter | `color-quiz`, `color-profile` (profilo salvato, risposta finta), `declutter` (sbloccato) |
| import, mirror | `import-setup-required`, `import-ready` (chip "Add clothes"), `import-review` (G3: i capi di una foto affiancati, due pronti e uno in lavorazione), `import-review-queue` (due foto, un ritaglio da scontornare, uno scontorno fallito, un nome lungo), `import-review-details` (il singolo capo aperto), `mirror` |
| outfits | `overview-outfits`, `-empty`, `-hover` (solo desktop), `outfit-viewer` (flat-lay), `-photo`, `-processing`, `-error`, `-out-of-date`, `suggest-outfit`, `suggest-deck` (mazzo con risposte finte) |
| picker | `outfit-new`, `outfit-new-selected` |
| cheat | `overview-cheat-sheets`, `-empty`, `cheat-sheet-new` (**l'editor**: capi scelti, Next, titolo scritto, anteprima composta), `cheat-sheet-view` (foglio salvato a schermo intero) |
| overview | `overview-pieces`, `-empty`, `-selection`, `-search` (fuoco, nessun risultato) |
| inspo | `inspo` (una pagina: look sopra, wishlist sotto), `inspo-empty`, `inspo-wishlist` (scorsa fino alla wishlist, ogni desiderio con la sua foto), `inspo-pin-viewer` (un look con i suoi tre capi), `inspo-pin-viewer-empty` (un look senza capi: Detect items), `inspo-wishlist-viewer` |
| travel | `travel`, `travel-empty`, `travel-new`, `travel-suitcase`, `travel-suitcase-packed`, `travel-suitcase-empty`, `travel-suitcase-actions`, `travel-suitcase-confirm-delete`, `travel-suitcase-picker`, `travel-suitcase-piece` |
| settings, backup | `settings-ai`, `settings-appearance`, `settings-local-backup`, `-notes` (Original photos scelto, le due note aperte), `-preview` (anteprima di un backup, risposta finta di stato), `-recovery` (`recovery_required`), `-managed` (app desktop) |
| onboarding | `onboarding-welcome`, `-provider`, `-keys`, `-photos` |

Non catturate: l'ultimo passo della procedura guidata (con chiave e foto la procedura non si apre), revisione di un import reale (le superfici `import-review*` usano lavori finti e non approvano), Mirror con risultato, generazioni in corso dal vivo, stati intermedi di animazioni e gesture, finestre di Settings che richiedono flussi reali (OAuth, test di connessione, anteprime di ripristino, import di un backup locale), manutenzione dell'archivio, offline, app desktop.

## compare-default.mjs

Confronta l'aspetto attuale tra due server: per ogni superficie apre A e B in due contesti, senza attributo `data-skin` (se la pagina ne ha uno la superficie fallisce), ferma animazioni e transizioni, poi confronta la struttura del DOM, **tutte** le proprietà calcolate di ogni elemento e dei suoi `::before`, `::after`, `::marker`, `::placeholder`, e il riquadro. Anche i pixel, che però fanno fallire solo con `--strict-pixels` (un'immagine che finisce di decodificarsi può cambiarne qualcuno).

```bash
node compare-default.mjs --a <urlA> --b <urlB> --out <cartella> [--a-empty <url> --b-empty <url>]
                         [--device …] [--area …] [--surface …] [--parallel 4] [--inject-b "<css>"] [--strict-pixels]
```

Uscita 0 = nessuna differenza; 1 = differenze o superfici non raggiunte. In `<out>`: `style-diff.tsv` (proprietà, elemento, da → a, superfici), `moved.tsv`, `report.json`, e per le superfici con pixel diversi `<superficie>.a.png`, `.b.png`, `.diff.png`. Senza `--a-empty`/`--b-empty` le superfici sull'archivio vuoto vengono saltate. Una pagina quasi vuota fa fallire la superficie invece di risultare identica: servono almeno 10 elementi dipinti e lo 0,5% di pixel diversi dallo sfondo (la schermata reale più vuota ne ha 23 e il 18%).

### A = commit di partenza, B = ramo

Il commit di partenza servito da un worktree temporaneo, sugli stessi dati demo (la configurazione del banco carica `vite.config.mjs` della copia servita, quindi funziona anche se lì questa cartella non c'è):

```bash
BASE=6b38805                                  # commit di partenza dell'onda
git worktree add --detach $T/wardrobe-base $BASE
# PowerShell: New-Item -ItemType Junction -Path <T>\wardrobe-base\node_modules -Target Z:\Repo-personal\wardrobe\node_modules
node $B/serve.mjs --root $T/wardrobe-base --port 5505 --data $T/demo   # A (al posto del server vuoto)
node $B/serve.mjs --port 5504 --data $T/demo                           # B, il ramo
node $B/compare-default.mjs --a http://127.0.0.1:5505/ --b http://127.0.0.1:5504/ --out $T/cmp

# Prova che trova una differenza introdotta apposta (deve uscire con 1)
node $B/compare-default.mjs --a http://127.0.0.1:5505/ --b http://127.0.0.1:5504/ --out $T/cmp-inject \
  --surface '^wardrobe$' --inject-b '.gallery-item__name { letter-spacing: .01em }'

# Pulizia: fermare i server, togliere il collegamento, poi il worktree
#   PowerShell: (Get-Item <T>\wardrobe-base\node_modules).Delete()
git worktree remove --force $T/wardrobe-base
```

Con tre porte libere si tengono anche i due server vuoti e si passano `--a-empty`/`--b-empty`.

### Confronto di due build di produzione

È il controllo da fare prima di integrare una modifica al client: **le due skin**, desktop e telefono, tutte le superfici, build contro build. A è il commit di partenza, B il ramo. Servono quattro porte e quattro archivi, perché ogni server vuole il suo.

```bash
B=docs/screenshots/neumorphic
npx vite build --outDir $T/dist-b --emptyOutDir          # B; per A lo stesso comando nel worktree del commit di partenza
for d in demoA demoB; do node $B/seed.mjs $T/$d; done
for d in emptyA emptyB; do node $B/seed.mjs $T/$d --empty; done

# --root sceglie anche il codice del server: senza, è quello di questo worktree
node $B/serve.mjs --port 5510 --data $T/demoA  --cache $T/c5510 --dist $T/dist-a --root <worktree di A>
node $B/serve.mjs --port 5511 --data $T/emptyA --cache $T/c5511 --dist $T/dist-a --root <worktree di A>
node $B/serve.mjs --port 5513 --data $T/demoB  --cache $T/c5513 --dist $T/dist-b
node $B/serve.mjs --port 5514 --data $T/emptyB --cache $T/c5514 --dist $T/dist-b

S="--a http://127.0.0.1:5510/ --b http://127.0.0.1:5513/ --a-empty http://127.0.0.1:5511/ --b-empty http://127.0.0.1:5514/ --parallel 6"
node $B/compare-default.mjs $S --skin neumorphic --out $T/cmp-neumorphic &
node $B/compare-default.mjs $S --skin default    --out $T/cmp-default &
wait
```

`--skin` scrive la skin chiesta e fa fallire la superficie se la pagina ne indossa un'altra; senza, confronta la classica. Le due esecuzioni insieme durano circa 4 minuti e danno 117 coppie ciascuna. Prova del 2026-12-30: base contro base 115 su 115 identiche in entrambe le skin; con `--inject-b` una spaziatura di 0,3 px viene trovata in entrambe.

Il banco tiene in memoria le immagini dell'archivio dopo la prima richiesta e spegne la cache HTTP di Chrome: misura l'aspetto, non i tempi. Per i tempi:

```bash
node $B/seed.mjs $T/manyA --many 300     # e manyB; --heavy usa foto grandi e con grana, come quelle vere
node $B/measure-client.mjs --url http://127.0.0.1:5516/ --against http://127.0.0.1:5512/ --runs 5 --cold --device phone
node $B/image-fit.mjs --url http://127.0.0.1:5516/ --out $T/fit.tsv --dpr 1 --device desktop
```

`measure-client.mjs` alterna i due server e stampa la mediana delle coppie: a macchina occupata le differenze piccole sono rumore. `ready` è il momento in cui la galleria ha i capi e la pagina risponde.

### Prova di accettazione (N02, 2026-12-29)

A = worktree temporaneo di `6b38805` (senza questa cartella) su 5505, B = ramo N02 su 5504, stessi dati demo, Chrome 1280×800 e 390×844:

| Prova | Esito |
| --- | --- |
| Tutte le superfici sull'archivio demo (91 coppie; le 10 sull'archivio vuoto saltate per mancanza di una terza porta) | **90 identiche, 0 differenze di stile, DOM o riquadro**; 1 non raggiunta per l'instabilità della hot card Declutter (vedi sotto), poi rifatta da sola: identica. Uscita 1 per quella sola superficie, 0 alla ripetizione |
| Pixel | diversi per pochi pixel su 10 superfici di telefono (fino a ~1400 su foto a pieno riquadro, decodifica delle immagini): segnalati, non fanno fallire |
| `--inject-b '.gallery-item__name { letter-spacing: .01em }'` su `wardrobe` desktop | **trovata**: `letter-spacing` su 15 `span.gallery-item__name`, uscita 1 |
| Modifica temporanea di `src/components/hot-cards.css` in B (`word-spacing: 1px` su `.hot-card`), poi annullata con `git checkout` | **trovata** su desktop e telefono: 22 proprietà su `.hot-card` e figli, uscita 1. Un primo tentativo con `border-top-left-radius` è risultato identico, correttamente: la stessa regola dichiara `border-radius` più sotto e lo annulla |

Prima di misurare, ogni pagina aspetta rete ferma, DOM stabile e immagini visibili caricate; una coppia diversa viene misurata una seconda volta e si riporta solo la differenza che si ripete. In una prova con A = B = stesso server, prima di queste attese, il rumore era: hot card arrivata tardi, foto in dissolvenza, banner in entrata.

**Difetto trovato (non del banco), corretto il 2026-12-30:** a `6b38805` la hot card Declutter, che i dati demo sbloccano sempre, compare solo in circa metà dei caricamenti, su desktop e telefono e su entrambi i server. `App.jsx` chiede `/api/preferences/wear` due volte all'avvio (`refreshWear` e il caricamento dell'archivio) e una risposta può andare persa. Il banco ricarica la pagina finché la card c'è (fino a 10 volte), altrimenti due caricamenti dello stesso commit differiscono.

## Schermate di partenza

[baseline/](baseline/) contiene l'aspetto attuale (skin predefinita) a `6b38805`, desktop e telefono, in `.webp` qualità 82, fatte con:

```bash
node capture.mjs --out baseline --webp
```

Rispetto a [../shadcn-baseline/](../shadcn-baseline/) (20 dicembre, prima di sidebar e testata) qui ci sono sidebar e testata attuali, i dati demo nuovi e `cheat-sheet-new` mostra l'editor.

## Note

- Chrome: `C:/Program Files/Google/Chrome/Application/chrome.exe`, oppure `CHROME_PATH`. Ogni esecuzione usa un profilo temporaneo, cancellato alla fine.
- La `cacheDir` di Vite è `<tmp>/wardrobe-vite-<porta>` (o `WARDROBE_VITE_CACHE`): agenti diversi su porte diverse non si pestano.
- Con una `node_modules` collegata, senza `preserveSymlinks` Vite risolverebbe i font al percorso reale, fuori dalla radice, e risponderebbe con `index.html`: l'app mostrerebbe i font di sistema e l'anteprima delle cheat sheet fallirebbe su `document.fonts.load`. La configurazione del banco lo evita.
- `--settle 1.5` se la macchina è lenta e qualche scatto arriva prima che il pannello sia aperto.

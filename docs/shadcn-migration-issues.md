# Registro problemi della migrazione a shadcn/ui

Registro tenuto durante l'esecuzione di [shadcn-migration-plan.md](shadcn-migration-plan.md). Raccoglie i rischi noti all'avvio (sezione 1) e ogni incompatibilità, compromesso o decisione tecnica emersa negli step (sezione 2). Una voce non si cancella: quando è risolta si aggiorna lo **stato** e si indica lo step e il commit che la chiudono.

Valori di stato: `aperto`, `in esame` (uno step ci sta lavorando), `risolto`, `accettato` (resta com'è per scelta, con il compromesso descritto), `rinviato` (fuori da questa migrazione, vedi S41).

## Come aggiungere una voce

Il CODER che incontra qualcosa che non si può portare su shadcn senza perdere funzioni o aspetto non lo forza e non lo elimina (regola comune 2): lascia l'implementazione attuale e aggiunge una voce in fondo alla sezione 2, con il numero successivo, in questo formato:

```markdown
### N<numero>. <titolo breve>

- **Cosa:** il comportamento o la parte di interfaccia coinvolta.
- **Dove:** file e righe (o componenti, classi CSS, hook).
- **Perché:** cosa impedisce la migrazione diretta (limite del componente shadcn o di Base UI, conflitto di stile, gesture, accessibilità…).
- **Compromesso:** cosa è stato fatto per ora (es. "resta il markup attuale con il CSS nel layer `legacy`").
- **Proposta:** come si potrebbe risolvere in seguito, e se serve una decisione dell'utente.
- **Step:** lo step che l'ha trovata · **Stato:** aperto
```

Se la voce richiede una scelta dell'utente, il COORDINATOR la riporta anche in "Decisioni prese" del piano come decisione aperta.

## 1. Rischi noti all'avvio

### R1. `ViewerPanel`: crescita dalla card e gesture del bottom sheet

- **Cosa:** il guscio di tutti i pannelli (drawer a destra su desktop, bottom sheet su telefono) cresce dalla card che lo ha aperto, ha una gesture di trascinamento con inerzia, resistenza e rilascio veloce, un'uscita animata e una istantanea con Escape, la chiusura con permesso asincrono (`onRequestClose`) e un focus trap opzionale.
- **Dove:** `src/components/ViewerPanel.jsx`, con `useSheetGesture`, `useExpandOrigin`, `useDismiss`; usato da 10 file.
- **Perché:** Dialog, Sheet e Drawer di shadcn non prevedono la crescita da un elemento di origine né una gesture con inerzia configurabile; il Drawer della CLI potrebbe essere basato su vaul e non su Base UI. Un errore qui si ripercuote su 10 superfici.
- **Step che lo risolve:** S20 (prova tecnica con tre strade e nota di decisione in questo registro), poi S21.
- **Stato:** aperto

### R2. Animazione chip → pannello di Import e Mirror

- **Cosa:** il pannello di Import e quello di Mirror si aprono crescendo dal chip che li attiva; è una delle animazioni firma dell'app.
- **Dove:** `src/import-flow.jsx`, `src/mirror.jsx`, hook `usePopoverOrigin`.
- **Perché:** il Popover di shadcn gestisce apertura, chiusura e focus ma non un'animazione di crescita dall'origine con le curve dell'app; sostituirlo rischia di perdere l'animazione.
- **Step che lo risolve:** S24 (si sostituisce solo la gestione di apertura, chiusura e focus se il primitivo lo consente senza perdere l'animazione; altrimenti si annota e si lascia).
- **Stato:** aperto

### R3. Settings: chiusura con permesso asincrono e controller sempre attivi

- **Cosa:** la finestra Settings è sempre montata perché possiede i controller di Google Drive e Cloudflare R2, che girano anche a finestra chiusa; i due pannelli provider restano montati anche se nascosti; Escape, pulsante e clic fuori passano da un `requestClose` asincrono (Drive può rifiutare o annullare prima un'anteprima); la finestra si riapre sulla scheda giusta dopo un ricaricamento causato da una scrittura di `.env` e può tornare alla procedura guidata.
- **Dove:** `src/settings-modal.jsx`, `src/settings-modal.css`, chiavi di `sessionStorage` lette in `src/App.jsx`.
- **Perché:** Dialog e Tabs di shadcn smontano per default il contenuto chiuso o non attivo e chiudono in modo sincrono su Escape e clic fuori.
- **Step che lo risolve:** S14 (ADVISOR prima).
- **Stato:** aperto

### R4. Preflight su CSS scritto contando sui default del browser

- **Cosa:** Preflight di Tailwind azzera margini di titoli e paragrafi, bordi e sfondi dei pulsanti, stili degli elenchi, display delle immagini.
- **Dove:** 21 file CSS, circa 8.800 righe (3.165 in `src/styles.css`).
- **Perché:** il CSS esistente non dichiara molte di queste proprietà e si appoggia ai default del browser; anche con il CSS vecchio nel layer `legacy` sopra `base`, ciò che non è dichiarato cambia.
- **Step che lo risolve:** S07 (ADVISOR prima): confronto con la baseline in `docs/screenshots/shadcn-baseline/` e sezione di compatibilità nel layer `legacy`; ripiego possibile: Preflight spento e reset minimo sui soli componenti con `data-slot`, da annotare qui.
- **Esito S07:** Preflight acceso, nessun ripiego. `src/index.css` importa `tailwindcss/preflight.css` in `layer(base)`; `src/legacy-compat.css` (un solo blocco `@layer legacy`, importato da `src/main.jsx` subito dopo `./index.css`, quindi prima di ogni altro CSS legacy) rimette i default del browser con `revert` dentro gli elementi con classe `legacy-ui`: selettori tutti `:where(.legacy-ui …)`, specificità zero, così qualunque regola legacy vince come prima; gli elementi con `data-slot` (componenti shadcn) restano fuori e tengono Preflight. La regola universale `margin/padding/border` rimette anche `outline-color`, in vista di S08 che mette `* { outline-color }` in `base`. Un'eccezione dichiarata: `.drive-account__title img` (`height: 24px`, perché `height: auto` di Preflight batte l'attributo `height` e `revert` lo scavalcherebbe a sua volta). La classe `legacy-ui` sta su 4 radici: `.app-shell` (`src/App.jsx`), `.viewer-overlay` di `ViewerPanel` e di `ItemViewer` (`src/components/ViewerPanel.jsx`, `src/item-editor.jsx`), `.add-variant-layer` (portale, `src/item-editor.jsx`). `data-slot="r2-backup"` (`src/cloudflare-r2-storage.jsx`) è diventato `data-r2-slot="backup"`, perché altrimenti sarebbe stato trattato come componente shadcn (nessun selettore lo usava). Verifica con `docs/screenshots/shadcn-baseline/preflight-ab.mjs` (stesso DOM con e senza Preflight e foglio di compatibilità, stile calcolato e box di ogni elemento più pixel) su 82 superfici in Chromium (le 31×2 della baseline, più superfici extra con impostazioni fittizie di Gemini, Drive e R2): nessuna differenza di stile o di box dentro `.legacy-ui` né fuori; cambiano solo `body` e `#root`, che non hanno contenuto proprio (`line-height`, `tab-size`, `-webkit-text-size-adjust`, `-webkit-tap-highlight-color`). 5 superfici telefono (`item-viewer-colors`, `onboarding-keys`, Settings AI/Drive/R2 con impostazioni fittizie) hanno 2–4 pixel sopra soglia, tutti sui bordi verticali delle schede (x = 21 e 368), con scarti di pochi livelli di colore e nessun elemento spostato: antialiasing della nuova rasterizzazione; con `CONTROL=1` (nessuno scambio) le stesse superfici sono identiche. Non raggiunta solo `onboarding-done` (vedi baseline; `desktop-declutter`, andata in timeout al primo giro, è identica alla ripetizione). Bundle: le regole legacy di prima sono identiche e nello stesso ordine, precedute dalle 20 nuove del foglio di compatibilità; Preflight occupa il layer `base`. Vedi N9–N11.
- **Stato:** risolto (S07)

### R5. Ordine in cascata implicito e `!important` dentro i layer

- **Cosa:** l'ordine con cui si applicano i 21 file CSS dipende oggi dall'ordine degli import nei `.jsx`; spostandoli nel layer `legacy` va riprodotto esattamente. I 10 `!important` esistenti, dentro i cascade layer, invertono la priorità tra layer.
- **Dove:** import CSS sparsi in `src/**/*.jsx`; i 10 `!important` nei CSS di `src/`.
- **Perché:** un ordine diverso o un `!important` che passa sopra le utility di Tailwind cambia la resa senza errori visibili in build.
- **Step che lo risolve:** S06 (ADVISOR prima).
- **Esito S06:** ognuno dei 25 file `src/**/*.css` (prototipi compresi) è avvolto sul posto in un unico blocco `@layer legacy { … }`, senza reindentare; in `src/styles.css` l'`@import` del font resta prima del blocco. Gli import nei `.jsx` non si spostano, quindi l'ordine è quello di prima per costruzione: nel bundle dell'app entrano 22 file (non 21: ci sono anche `prototypes/picker.css` e `prototypes/mirror/proto-mirror.css`, raggiunti da `?mirrorVariant=`), con `src/styles.css` ultimo in cascata. Confronto del CSS costruito prima e dopo (build non minificata): 1654 regole uguali, nello stesso ordine, tutte dentro `@layer legacy`; ordine dei layer `properties, theme, base, legacy, components, utilities`. I 10 `!important` (mobile-chrome.css:376,387,388; piece-picker.css:161; import-flow.css:239; mirror.css:408; onboarding.css:478,479; outfits.css:205,206) restano come sono: in S06 nessuno cambia esito, perché le utility in uso non toccano quelle proprietà. Da ricontrollare quando un componente nuovo usa utility sugli stessi elementi: un `!important` in `legacy` batte anche un `!important` delle utility. La guardia `test/css-layers.test.mjs` impedisce CSS fuori dal layer.
- **Stato:** risolto (S06)

### R6. Nomi di variabili in comune con il tema Tailwind

- **Cosa:** `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--ease-out` e `--ease-in-out` dell'app hanno lo stesso nome di variabili del tema Tailwind v4.
- **Dove:** `:root` in `src/styles.css` e i loro usi.
- **Perché:** senza una scelta esplicita le utility `shadow-sm`, `ease-out` ecc. userebbero i valori di Tailwind, oppure il tema sovrascriverebbe quelli dell'app.
- **Step che lo risolve:** S06 (decisione esplicita: i valori dell'app diventano quelli del tema, quindi ombre calde e curve dell'app anche per le utility).
- **Esito S06:** `src/index.css` ridichiara in `@theme` `--shadow-xs/sm/md/lg`, `--ease-out` e `--ease-in-out` con gli stessi valori di `:root` in `src/styles.css`; `test/css-layers.test.mjs` controlla che restino uguali. `--shadow-contact*` non va nel tema (sono `drop-shadow()` per `filter`, non `box-shadow`). Vedi N3 per le variabili Tailwind che restano fredde.
- **Stato:** risolto (S06)

### R7. Sidebar e rimontaggio di `.app-shell`

- **Cosa:** il contenitore `.app-shell` ha `key={archiveGeneration}` e si rimonta a ogni cambio di archivio; lo stato "ridotta/estesa" della sidebar (D4) andrebbe perso.
- **Dove:** `src/App.jsx`, futuri `AppShell` e `AppSidebar`.
- **Perché:** il `SidebarProvider` di shadcn tiene lo stato in React; se sta dentro l'elemento con la chiave si azzera.
- **Step che lo risolve:** S11 (provider fuori dall'elemento con la chiave, oppure stato persistito nel browser).
- **Stato:** aperto

### R8. Select nativo su telefono

- **Cosa:** sul telefono i campi a scelta oggi aprono il selettore nativo del sistema; il Select di shadcn lo sostituirebbe con un popup disegnato.
- **Dove:** i `<select>` nativi di oggi (`src/item-editor.jsx`, `src/import-flow.jsx`, `src/inspo.jsx`, `src/cheat-sheets.jsx`) e ogni campo a scelta che le Fasi 3 e 5 porteranno su Select.
- **Perché:** il selettore nativo è più comodo e accessibile su telefono; perderlo è una regressione di comportamento.
- **Step che lo risolve:** Fase 3 (S14–S19) e Fase 5 (S26–S38), caso per caso, valutando `native-select` al posto di Select.
- **Stato:** aperto

### R9. Punto di rottura 860px contro 768px

- **Cosa:** l'app passa al layout telefono sotto 860px (`useIsPhone` e media query nel CSS); shadcn (hook `useIsMobile`, Sidebar) usa 768px.
- **Dove:** `src/hooks/useIsPhone.js`, media query nei CSS di `src/`, futuri componenti `src/components/ui/`.
- **Perché:** tra 768 e 860px sidebar e `BottomNav` sarebbero visibili insieme o nessuna delle due.
- **Step che lo risolve:** S08 (impostazione) e S11 (sidebar da 861px in su, `BottomNav` sotto, come da D1).
- **Stato:** aperto

### R10. Prototipi che condividono `src/styles.css`

- **Cosa:** le pagine `prototype*.html` e `src/prototypes/` usano `src/styles.css` e i token `--accent`, `--accent-warm`, `--muted` (7 file).
- **Dove:** `src/prototypes/`, `prototype*.html` nella radice.
- **Perché:** sono fuori ambito e non vanno ridisegnati, ma la rinomina dei token, i layer e Preflight possono romperne la resa o il caricamento.
- **Step che lo risolve:** S05 (rinomina estesa ai prototipi), S06 e S07 (verifica che si carichino ancora).
- **Nota S06:** i 5 CSS dei prototipi hanno solo il blocco `@layer legacy`; le entry dei prototipi non importano `src/index.css` (niente Tailwind lì). `prototype*.html`, `prototypes-preview.html` e `/?mirrorVariant=` si caricano in dev come prima.
- **Verifica S07:** le entry dei prototipi non importano `src/index.css`, quindi non ricevono Preflight né `legacy-compat.css` (nessuna classe `legacy-ui` lì): `prototype.html`, `prototype-mobile.html`, `prototype-transitions.html` e `prototypes-preview.html` si caricano in dev senza errori e senza Preflight; `/?mirrorVariant=lede` passa dall'app (Preflight e radice `legacy-ui`) e la sua superficie è identica nel confronto A/B.
- **Stato:** risolto (S07)

## 2. Voci emerse durante la migrazione

### N1. Il CSS legacy non va mai importato nella radice Tailwind

- **Cosa:** `src/index.css` (radice Tailwind) non importa nessun CSS locale; i file legacy restano importati dai loro `.jsx`.
- **Dove:** `src/index.css`, `src/main.jsx` (la prima riga importa `./index.css`, poi tutto il resto).
- **Perché:** quello che passa dalla radice Tailwind viene riscritto da Lightning CSS solo in build (prefissi, sintassi abbassata, regole unite), quindi la build diverge dal dev server e dal CSS di oggi; il confronto delle regole prima/dopo non sarebbe più a zero differenze.
- **Compromesso:** due ingressi separati: Tailwind dichiara l'ordine dei layer e porta tema e utility, il CSS legacy arriva com'è nel layer `legacy`. `test/css-layers.test.mjs` fallisce se la radice importa un `./` o `../`, se un file legacy contiene sintassi Tailwind (`@apply`, `@theme`, `theme()`…, che farebbe ricompilare il file al plugin) o se `main.jsx` non importa `./index.css` per primo.
- **Proposta:** il CSS nuovo si scrive come classi Tailwind nei componenti (regola 4); il CSS del tema di S08/S10 va in `src/index.css` o in file importati da lì, mai in un file legacy.
- **Step:** S06 · **Stato:** accettato

### N2. `.sr-only` definita due volte

- **Cosa:** l'unica utility Tailwind già usata dal markup di oggi è `sr-only`; esiste anche una `.sr-only` scritta a mano.
- **Dove:** `src/suggestions.css:41-51` (layer `legacy`) e la utility generata nel layer `utilities`.
- **Perché:** le due regole sono equivalenti, quindi oggi non cambia nulla; ma la copia legacy resterebbe a fare da doppione, e una modifica a una sola delle due creerebbe una differenza invisibile.
- **Compromesso:** restano entrambe.
- **Proposta:** togliere la copia in `suggestions.css` quando quel file viene ripulito (S08 o lo step dei suggerimenti, S13 nel piano) e usare solo la utility.
- **Step:** S06 · **Stato:** aperto

### N3. Ombre e curve di Tailwind senza equivalente nell'app

- **Cosa:** `shadow-xl`, `shadow-2xl`, `ease-in` (e `ease-linear`) usano ancora i valori di Tailwind: ombre grigie fredde e curva standard.
- **Dove:** tema di `src/index.css`.
- **Perché:** l'app non ha token con quei nomi; S06 ha ridichiarato solo le variabili in conflitto.
- **Compromesso:** nessun uso oggi; non si aggiungono valori inventati in S06. `--ease-drawer` e `--ease-spring` non sono stati portati nel tema (facoltativi).
- **Proposta:** in S10 decidere se ridefinire `--shadow-xl`/`--shadow-2xl` con ombre calde e `--ease-in` con una curva dell'app, oppure azzerarle (`--shadow-xl: initial`) perché non si usino per sbaglio; eventualmente aggiungere `--ease-drawer` e `--ease-spring` come utility.
- **Step:** S06 · **Stato:** aperto (S10)

### N4. `@keyframes spin` condiviso con Tailwind

- **Cosa:** `src/styles.css` definisce `@keyframes spin`, usato da diversi file legacy; Tailwind genera `@keyframes spin` (e `ping`, `pulse`, `bounce`) quando si usano `animate-spin` ecc.
- **Dove:** `src/styles.css` (layer `legacy`), tema di `src/index.css`.
- **Perché:** i nomi dei keyframes non stanno nei layer: a parità di nome vince l'ultimo definito, a prescindere dal layer. Oggi le due `spin` sono equivalenti (rotazione a 360°), quindi nulla cambia.
- **Compromesso:** nessuno.
- **Proposta:** non creare keyframes `spin`, `ping`, `pulse` o `bounce` con un comportamento diverso da quello di Tailwind; per animazioni nuove usare nomi propri.
- **Step:** S06 · **Stato:** accettato

### N5. Build multi-pagina e ordine dei layer

- **Cosa:** l'ordine dei layer è dichiarato solo da `src/index.css`. Una pagina che carica CSS legacy senza importare prima `./index.css` (oggi le entry dei prototipi) ottiene un ordine diverso; se una pagina simile entra nella build di produzione come seconda entry, Vite può dividere o riordinare i CSS tra i chunk e la prima dichiarazione `@layer` letta dal browser decide l'ordine.
- **Dove:** `src/main.jsx`, entry `src/*-prototype-entry.jsx` / `prototype-entry.jsx`, futura pagina vetrina di S09.
- **Perché:** in un layer l'ordine si fissa alla prima comparsa del nome; un CSS legacy caricato prima della dichiarazione metterebbe `legacy` sotto `theme` e `base`.
- **Compromesso:** i prototipi restano solo in dev e senza Tailwind.
- **Proposta:** la pagina vetrina di S09 resta solo dev (come le `prototype*.html`) e la sua entry importa `./index.css` come prima riga, come `main.jsx`.
- **Step:** S06 · **Stato:** accettato

### N6. Browser minimo

- **Cosa:** `@layer` e Tailwind v4 (`@property`, `color-mix()`, variabili nel tema) richiedono browser recenti: Safari 16.4+, Chrome 111+, Firefox 128+.
- **Dove:** tutto il CSS dell'app.
- **Perché:** su browser più vecchi le regole dentro `@layer` vengono ignorate: l'app resterebbe senza stile.
- **Compromesso:** accettato: l'app gira in browser aggiornati e nella webview dell'app desktop (WebView2 su Windows, WebKit di macOS recenti).
- **Proposta:** se serve dichiararlo, aggiungere il requisito al README.
- **Step:** S06 · **Stato:** accettato

### N7. Preflight e `[hidden]` (per S07)

- **Cosa:** Preflight contiene `[hidden]:where(:not([hidden="until-found"])) { display: none !important; }` nel layer `base`.
- **Dove:** futuro import di Preflight in `src/index.css` (S07).
- **Perché:** dentro i layer un `!important` di un layer più basso batte qualsiasi dichiarazione normale e gli `!important` dei layer più alti: ogni elemento con l'attributo `hidden` a cui il CSS legacy dà un `display` esplicito verrà nascosto comunque.
- **Compromesso:** nessuno in S06 (Preflight non è incluso).
- **Proposta:** in S07 cercare gli elementi con `hidden` che il CSS legacy mostra con un `display` e verificarli uno per uno contro la baseline.
- **Esito S07:** nessun effetto. Le due regole legacy su `[hidden]` (`overview.css`, `piece-picker.css`) danno già `display: none`; nel confronto A/B di S07 nessun elemento cambia `display` o box tra con e senza Preflight. Resta valida per il futuro: un elemento con `hidden` non si può mostrare con un `display` legacy, va tolto l'attributo.
- **Step:** S06 · **Stato:** risolto (S07)

### N8. `src/index.css` è un file condiviso

- **Cosa:** `src/index.css` (radice Tailwind, ordine dei layer, `@theme`) è il CSS del tema ai sensi della regola comune 5.
- **Dove:** `src/index.css`; anche `vite.config.mjs` (plugin `tailwindcss()` in coda, fuori dalla lista di `scripts/api-plugins.mjs`, che `test/standalone-server.test.mjs` controlla).
- **Perché:** l'ordine dei layer e il tema valgono per tutte le superfici; una modifica da uno step parallelo cambierebbe la resa di tutte.
- **Compromesso:** si tocca solo negli step seriali.
- **Proposta:** il COORDINATOR aggiorni la regola 5 e il testo di S06 nel piano (lì si parla di "21 file": sono 25 in `src/`, 22 nel bundle dell'app).
- **Step:** S06 · **Stato:** accettato

### N9. Chi sostituisce una radice `legacy-ui` rimette la classe

- **Cosa:** `src/legacy-compat.css` ripristina i default del browser solo dentro un elemento con classe `legacy-ui`; fuori, il markup legacy riceve Preflight (margini a zero, pulsanti senza bordo e sfondo, elenchi senza puntini, immagini `block`).
- **Dove:** oggi 4 radici: `.app-shell` (`src/App.jsx`), `.viewer-overlay` (`src/components/ViewerPanel.jsx`, `src/item-editor.jsx` in `ItemViewer`), `.add-variant-layer` (portale in `src/item-editor.jsx`).
- **Perché:** un portale o un contenitore nuovo che prende il posto di una di queste radici porta il contenuto legacy fuori dalla classe, e la resa cambia senza errori.
- **Compromesso:** regola per gli step successivi: chi sostituisce una radice (S11 per `.app-shell`, S21 per `.viewer-overlay`, ogni Dialog/Sheet/Popover in portale che contiene ancora markup legacy) mette `legacy-ui` sul contenitore del contenuto legacy, non sul componente shadcn. Per controllare: `preflight-ab.mjs` elenca come `outside` gli elementi legacy fuori da una radice.
- **Proposta:** la classe e il file spariscono in S39, quando non resta markup legacy. Il COORDINATOR aggiunge `src/legacy-compat.css` ai file condivisi della regola 5.
- **Step:** S07 · **Stato:** accettato

### N10. Elementi nuovi senza `data-slot` dentro `.legacy-ui`

- **Cosa:** dentro una radice `legacy-ui` ogni elemento senza `data-slot` riceve i default del browser, non Preflight.
- **Dove:** `src/legacy-compat.css`; qualunque markup scritto a mano con classi Tailwind dentro una superficie non ancora migrata.
- **Perché:** i componenti shadcn hanno tutti `data-slot` e restano fuori dal ripristino; un `<div>`, `<button>` o `<ul>` scritto a mano con utility, invece, parte dai default del browser (margini dei titoli, bordo e sfondo grigio dei pulsanti, puntini degli elenchi). Le utility vincono comunque (layer `utilities` sopra `legacy`), ma solo sulle proprietà che dichiarano.
- **Compromesso:** nessuno: chi scrive markup nuovo dentro `.legacy-ui` dichiara con le utility ciò che gli serve, o usa un componente di `src/components/ui/`. Nessun altro attributo `data-slot` va usato per scopi diversi (vedi il rinomina in R4).
- **Proposta:** il problema scompare man mano che le radici si restringono e con S39.
- **Step:** S07 · **Stato:** accettato

### N11. Limiti della verifica di S07

- **Cosa:** il confronto A/B di S07 è stato fatto solo in Chromium (Playwright) e solo sulle superfici raggiungibili senza dati reali o azioni che scrivono.
- **Dove:** `docs/screenshots/shadcn-baseline/preflight-ab.mjs`.
- **Perché:** `revert` torna al foglio del browser, che cambia tra motori: in Chromium il risultato è identico per costruzione, in Safari/WKWebView (app desktop su macOS) e Firefox dipende dai loro default, che erano già quelli usati dall'app prima di Preflight. Gli stati non raggiungibili (import pronto e revisione, ultimo passo dell'onboarding, ripristini) usano lo stesso markup e lo stesso foglio, quindi sono coperti per costruzione ma non misurati.
- **Compromesso:** accettato.
- **Proposta:** un controllo a vista in Safari o nell'app desktop su macOS al primo checkpoint utente (S10); per S11 e S21 rilanciare `preflight-ab.mjs`.
- **Step:** S07 · **Stato:** accettato

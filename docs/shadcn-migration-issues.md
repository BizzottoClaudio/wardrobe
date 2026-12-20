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
- **Stato:** aperto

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
- **Stato:** aperto (resta la verifica di S07)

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
- **Step:** S06 · **Stato:** aperto (S07)

### N8. `src/index.css` è un file condiviso

- **Cosa:** `src/index.css` (radice Tailwind, ordine dei layer, `@theme`) è il CSS del tema ai sensi della regola comune 5.
- **Dove:** `src/index.css`; anche `vite.config.mjs` (plugin `tailwindcss()` in coda, fuori dalla lista di `scripts/api-plugins.mjs`, che `test/standalone-server.test.mjs` controlla).
- **Perché:** l'ordine dei layer e il tema valgono per tutte le superfici; una modifica da uno step parallelo cambierebbe la resa di tutte.
- **Compromesso:** si tocca solo negli step seriali.
- **Proposta:** il COORDINATOR aggiorni la regola 5 e il testo di S06 nel piano (lì si parla di "21 file": sono 25 in `src/`, 22 nel bundle dell'app).
- **Step:** S06 · **Stato:** accettato

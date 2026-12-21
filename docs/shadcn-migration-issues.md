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
- **Esito S11:** entrambe le cose. `AppShell` (`src/components/AppShell.jsx`) tiene il `SidebarProvider` controllato fuori dall'elemento con `key={archiveGeneration}`, e lo stato aperta/ridotta sta in `localStorage` (`wardrobe:sidebar-open`, letto nell'inizializzatore di `useState`), quindi sopravvive sia al cambio di archivio sia al ricaricamento. Fuori dalla chiave sono usciti anche `SettingsModal` e i controller Drive/R2 (richiesta dell'utente): vedi N21.
- **Stato:** risolto (S11)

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
- **Esito S08:** `md:` non è stato ridefinito: resta 48rem (768px), come `sm:` e `lg:` restano nella scala in rem di Tailwind che usano gli altri componenti. `src/index.css` aggiunge due varianti con la stessa soglia di `PHONE_QUERY` (`src/hooks/useIsPhone.js`): `phone:` = `@media (width <= 860px)` (stessa condizione di `max-width: 860px` del CSS legacy) e `desktop:` = `@media (width > 860px)`, complementari e senza buchi; in px come il resto dell'app (un `--breakpoint-md` in rem si sposterebbe da 860px se l'utente cambia la dimensione del carattere del browser, uno in px mescolerebbe le unità nella scala dei breakpoint; `861px` lascerebbe scoperta la fascia 860–861px che lo zoom del browser rende raggiungibile). Finché nessuna classe le usa non generano CSS: il legacy non cambia (bundle verificato). `test/css-layers.test.mjs` controlla che la soglia resti quella di `PHONE_QUERY`. **Per S11:** in `sidebar.jsx` della CLI le classi `md:` (es. `hidden md:block`, `md:flex`, `md:peer-data-[variant=inset]:…`, `md:opacity-0`, `md:after:hidden`) diventano `desktop:`, e il `SidebarProvider` deve decidere telefono/desktop con `useIsPhone` invece di `useIsMobile` di `src/hooks/use-mobile.js` (che la CLI crea con `MOBILE_BREAKPOINT = 768`): o si cambia l'import nel componente, o `use-mobile.js` riesporta `useIsPhone`. Con D1 sul telefono la sidebar non si mostra affatto (niente Sheet sotto 861px).
- **Esito S11:** `src/hooks/use-mobile.js` ora riesporta `useIsPhone` come `useIsMobile` (regge un `shadcn add sidebar --overwrite`), le classi `md:` di `sidebar.jsx` sono diventate `desktop:` e `AppShell` non monta `AppSidebar` quando `useIsPhone()` è vero. Verificato a 860 e 861px (Chromium): a 860 solo `BottomNav` (sidebar non montata), a 861 solo la sidebar; lo stesso a 390 e 1280.
- **Stato:** risolto (S11)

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
- **Esito S08:** la copia in `src/suggestions.css` è stata tolta; resta solo la utility, generata perché `sr-only` compare nel markup (`suggestions.jsx`, `cheat-sheets.jsx`, `overview-pieces.jsx`, `google-drive-storage.jsx`, `cloudflare-r2-storage.jsx`, `transfer-progress.jsx`). Stava già vincendo lei (layer `utilities` sopra `legacy`): la copia legacy aggiungeva solo `border-style`/`border-color` di un bordo largo 0. I prototipi, che non hanno Tailwind, non usano `sr-only`. Nel bundle è l'unica regola legacy tolta; nel confronto A/B nessuna differenza.
- **Step:** S06 · **Stato:** risolto (S08)

### N3. Ombre e curve di Tailwind senza equivalente nell'app

- **Cosa:** `shadow-xl`, `shadow-2xl`, `ease-in` (e `ease-linear`) usano ancora i valori di Tailwind: ombre grigie fredde e curva standard.
- **Dove:** tema di `src/index.css`.
- **Perché:** l'app non ha token con quei nomi; S06 ha ridichiarato solo le variabili in conflitto.
- **Compromesso:** nessun uso oggi; non si aggiungono valori inventati in S06. `--ease-drawer` e `--ease-spring` non sono stati portati nel tema (facoltativi).
- **Proposta:** in S10 decidere se ridefinire `--shadow-xl`/`--shadow-2xl` con ombre calde e `--ease-in` con una curva dell'app, oppure azzerarle (`--shadow-xl: initial`) perché non si usino per sbaglio; eventualmente aggiungere `--ease-drawer` e `--ease-spring` come utility.
- **Esito S10:** in un secondo blocco `@theme` di `src/index.css` `--shadow-xl` e `--shadow-2xl` continuano la scala calda di `--shadow-lg` (stesso `rgba(60, 47, 33)`, diffusione più ampia), e anche `shadow` senza suffisso (= `--shadow-sm`) e `shadow-2xs` (= contatto di `--shadow-xs`) sono calde: nessuna utility `shadow-*` dà più l'ombra grigia di Tailwind (la `shadow` nuda veniva generata dalla parola "shadow" nei commenti dei `.jsx`). `--ease-in: initial` toglie la utility `ease-in` (per l'app un'animazione d'interfaccia non parte mai lenta); `ease-linear` è statica e resta. `--ease-drawer` e `--ease-spring` sono nel primo `@theme` con gli stessi valori di `:root` (utility `ease-(--ease-drawer)`/`ease-drawer`), e `test/css-layers.test.mjs` ora controlla anche loro. Restano coi valori di Tailwind, perché nessun componente li usa: `inset-shadow-*`, `drop-shadow-*`, `text-shadow-*`.
- **Step:** S06 · **Stato:** risolto (S10)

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
- **Dove:** oggi 4 radici: `.app-shell` (`src/App.jsx`), `.viewer-overlay` (`src/components/ViewerPanel.jsx`, `src/item-editor.jsx` in `ItemViewer`), `.add-variant-layer` (portale in `src/item-editor.jsx`). Da S11 una quinta, senza box: `<div class="legacy-ui contents">` in `AppShell` (`src/components/AppShell.jsx`), che contiene `SettingsModal` fuori dalla chiave dell'archivio (avvisi offline e chip di attività R2 sono resi lì, non nel `ViewerPanel`).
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

### N12. `shadcn init` e la radice Tailwind divisa in tre import

- **Cosa:** la CLI (`shadcn@4.24.1`) accetta come file CSS di Tailwind v4 solo un file che contiene la stringa `@import "tailwindcss"` (o `@tailwind base`); `src/index.css` importa invece `tailwindcss/theme.css`, `preflight.css` e `utilities.css` in tre layer (S06/S07), quindi `init` si ferma con "No Tailwind CSS configuration found".
- **Dove:** `src/index.css`, `components.json` (`tailwind.css`).
- **Perché:** il controllo di `init` (`getProjectInfo` → ricerca del file CSS) è testuale. Un `@import "tailwindcss"` vero reintrodurrebbe Preflight e utility fuori dall'ordine dei layer.
- **Compromesso:** in S08 `init` è stato lanciato con un commento temporaneo `/* @import "tailwindcss" … */` in testa a `src/index.css`, poi tolto; quello che la CLI ha scritto è stato riordinato a mano (vedi N13). `shadcn add` non ha bisogno del segnaposto: legge `components.json`. Provato su una copia del progetto: `add button sidebar` scrive i componenti senza toccare `src/index.css` e senza sovrascrivere le variabili `--sidebar-*` già presenti in `:root`.
- **Proposta:** in S09 e dopo, a ogni `shadcn add` controllare con `git diff src/index.css` che non compaiano un blocco `.dark`, un secondo `:root` o un `@import "tailwindcss"` (il test `test/css-layers.test.mjs` fallisce sul `.dark` e sui nomi in conflitto). Se un giorno serve di nuovo `init` o `apply`, rimettere il segnaposto solo per quel comando. **Mai** `shadcn apply`/`init --force` senza ricontrollare `src/index.css`: riscrivono tema e font.
- **Step:** S08 · **Stato:** accettato

### N13. Cosa ha scritto `shadcn init` e cosa è stato cambiato

- **Cosa:** inizializzazione con primitivi **Base UI** e stile **Maia** (`components.json`: `"style": "base-maia"`, `"tsx": false`, `"iconLibrary": "phosphor"`, `"rtl": false`, alias `@/components`, `@/components/ui`, `@/lib`, `@/lib/utils`, `@/hooks`; `tailwind.css` = `src/index.css`, `cssVariables: true`). Comando: `npx shadcn@latest init -b base -p b7VDeZHmK -y`, dove `b7VDeZHmK` è il codice di preset (codificato con `encodePreset` del pacchetto `shadcn/preset`) per Maia + Phosphor + Instrument Sans + colore base `taupe` (il registro risponde 400 a `stone`; i colori della preset vengono comunque sostituiti dai token dell'app, restano solo i `--chart-*`).
- **Dove:** `components.json`, `jsconfig.json` (`@/*` → `./src/*`), `vite.config.mjs` (`resolve.alias` `@` → `src`), `src/lib/utils.js`, `src/index.css`, `package.json`.
- **Perché / scelte:**
  - Dipendenze aggiunte dalla CLI, fissate a versione esatta: `@base-ui/react` 1.10.0, `class-variance-authority` 0.7.1, `cn` 0.5.2, `shadcn` 4.24.1, `tw-animate-css` 1.5.0. Niente `clsx`/`tailwind-merge`: questa versione della CLI genera `export { cn } from "cn"` (pacchetto `cn` di shadcn-ui, sostituto compilato di clsx + tailwind-merge). `shadcn` sta in `dependencies` perché `src/index.css` importa `shadcn/tailwind.css` (varianti `data-open`, `data-checked`…, utility `no-scrollbar`, `scroll-fade`, `shimmer`): porta con sé la CLI e ~190 pacchetti nel lockfile, nessuno con script di installazione, uno solo con campo `os` (`systeminformation`, JavaScript puro). L'app desktop non ne risente: il sidecar installa solo i pacchetti nativi (`desktop/scripts/install-native.mjs`). Il lockfile alza anche `postcss` (8.5.17 → 8.5.35), `browserslist` (4.28.6 → 4.30.0) e alcuni `@babel/*`, richiesti dalle dipendenze di `shadcn`; i 112 pacchetti con binari per piattaforma di prima ci sono tutti.
  - In `src/index.css` la CLI aveva aggiunto `@import "@fontsource-variable/instrument-sans"`, `--font-sans: 'Instrument Sans Variable', sans-serif`, un `:root` con colori oklch, un blocco `.dark` e `@layer base { * { border-border outline-ring/50 } body { bg-background text-foreground } html { font-sans } }`. Restano: l'ordine dei layer e i tre import di S06/S07 in testa, `tw-animate-css` e `shadcn/tailwind.css` subito dopo, `@custom-variant dark (&:is(.dark *))` (senza, `dark:` dei componenti seguirebbe `prefers-color-scheme`; la classe `.dark` non si mette mai), `@theme inline` della CLI con `--font-sans` = la pila di `:root` in `src/styles.css` (`"Instrument Sans Variable", "Helvetica Neue", Arial, sans-serif`), il `@layer base` della CLI. Tolti: l'import del font (lo carica già `src/styles.css`; una seconda copia avrebbe duplicato le `@font-face` nel bundle), il blocco `.dark`. Il `:root` resta fuori da ogni layer, dove la CLI lo aggiorna, con i valori collegati ai token (N15).
  - Il `@layer base` della CLI tocca il markup legacy solo dove `src/legacy-compat.css` non lo riporta ai default: dentro `.legacy-ui` `border` e `outline-color` tornano al foglio del browser (la regola universale di S07 riporta già `outline-color` proprio per questo), `body` e `html` hanno sfondo, colore e font dichiarati dal legacy, che vince.
- **Compromesso:** nessuno sul legacy. La pagina vetrina di S09 deve caricare anche il font (`@fontsource-variable/instrument-sans` o `src/styles.css`), oltre a importare `./index.css` per primo (N5).
- **Verifica:** build non minificata prima/dopo: le 1981 regole legacy restanti identiche e nello stesso ordine (tolta solo `.sr-only`, N2); ordine dei layer invariato; in più nel bundle: le quattro regole del `@layer base` della CLI, il `:root` delle variabili, le `@property` di `tw-animate-css` e `shadcn/tailwind.css`, `--default-font-family` del tema = Instrument Sans, e le voci di N14. Confronto A/B sullo stesso DOM con una variante di `preflight-ab.mjs` (A = app servita a cui, nella pagina, si tolgono le regole aggiunte da S08: le quattro del `@layer base`, il `:root` delle variabili, `.shimmer`, `.paused`/`.running`; B = app servita), sulle 31×2 superfici della baseline più le 3 extra senza impostazioni fittizie, in Chromium: nessuna differenza di stile o di box dentro `.legacy-ui`, fuori, né su `body`/`#root`. Due superfici telefono (`item-viewer-colors`, `onboarding-keys`) hanno 4 e 2 pixel sopra soglia sui bordi verticali delle schede (x = 21 e 368), come in S07: con `CONTROL=1` sono identiche. Non raggiunte: `onboarding-done` (come in S07) e `phone-declutter` (oggi sul telefono la hot card Declutter non compare nell'archivio demo: dipende da dati e data, non dal CSS; `desktop-declutter` è identica alla ripetizione). Con `ALLPROPS=1` (tutte le proprietà calcolate) su 5 superfici per dispositivo (`wardrobe`, `item-viewer`, `overview-pieces-selection`, `settings-ai`, `onboarding-provider`) cambiano solo le variabili nuove, ereditate da ogni elemento, e `outline-color` di `body` e `#root`, che non hanno contorno né contenuto proprio; dentro `.legacy-ui` `outline-color` resta quella di prima grazie a `src/legacy-compat.css`.
- **Step:** S08 · **Stato:** accettato

### N14. Regole globali portate da `shadcn/tailwind.css` e `tw-animate-css`

- **Cosa:** i due fogli importati in `src/index.css` portano (a) `@property` globali (`--tw-enter-*`, `--tw-exit-*`, `--tw-animation-*`, `--scroll-fade-*`, `--shimmer-*`); (b) una regola **fuori da ogni layer** di `shadcn/tailwind.css`: `@media (prefers-reduced-motion: reduce) { .shimmer { animation: none; background-image: none; -webkit-text-fill-color: currentColor } }`; (c) utility con nomi di parole comuni, generate appena la parola compare in un file `.js`/`.jsx` di `src/` (`@source`): oggi `paused` e `running` (`animation-play-state`), perché compaiono come stringhe nei controller di Drive e R2.
- **Dove:** `node_modules/shadcn/dist/tailwind.css`, `node_modules/tw-animate-css/dist/tw-animate.css`, bundle CSS.
- **Perché:** le utility stanno nel layer `utilities`, sopra `legacy`; la regola `.shimmer` non ha layer e batte qualunque regola dell'app. Nessun elemento oggi ha classe `paused`, `running` o `shimmer` (le classi di stato dell'app sono `is-…`), e nessun keyframe dell'app ha i nomi di quelli dei due fogli (`enter`, `exit`, `accordion-*`, `collapsible-*`, `caret-blink`, `scroll-fade-reveal-*`, `tw-shimmer`), quindi oggi non cambia nulla.
- **Compromesso:** nessuno.
- **Proposta:** non dare a elementi legacy o nuovi classi scritte a mano che coincidono con utility di Tailwind, `tw-animate-css` o `shadcn/tailwind.css` (`paused`, `running`, `shimmer`, `no-scrollbar`, `scroll-fade…`, `animate-in`, `fade-in`, `zoom-in`…); come per N4, niente keyframes nuovi con quei nomi.
- **Step:** S08 · **Stato:** accettato

### N15. Mappa delle variabili shadcn: scelte da rivedere nel tema (S10)

- **Cosa:** in `:root` di `src/index.css` le variabili di shadcn puntano ai token dell'app: `--background` ← `--paper`; `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground` ← `--ink-soft`; `--card`, `--popover` ← `--paper-raised`; `--primary` ← `--brand` con `--primary-foreground` ← `--paper` (come `.primary-button`); `--secondary` ← `--surface-stage`; `--muted` ← `--wash-1`, `--accent` ← `--wash-2` (i due wash dei `:hover` dell'app), `--accent-foreground` ← `--ink`; `--muted-foreground` ← `--ink-muted`; `--destructive` ← `--error`; `--border`, `--input` ← `--line`; `--ring` ← `--brand-warm` (il colore di `--ring-focus`, che è `rgba(140, 68, 54, .12)`); `--radius` ← `--r-sm` (10px, lo stesso valore della preset: `rounded-sm` = 6px = `--r-xs`, `rounded-lg` = `--r-sm`, `rounded-xl` = 14px = `--r-md`); `--sidebar` ← `--paper-warm`, `--sidebar-foreground` ← `--ink-soft`, `--sidebar-primary` ← `--brand`, `--sidebar-primary-foreground` ← `--paper`, `--sidebar-accent` ← `--wash-2`, `--sidebar-accent-foreground` ← `--ink`, `--sidebar-border` ← `--line`, `--sidebar-ring` ← `--brand-warm`. I `--chart-*` restano quelli della preset (taupe): l'app non ha grafici né token per loro.
- **Dove:** `src/index.css`; `test/css-layers.test.mjs` controlla i collegamenti principali, che i token esistano in `src/styles.css` e che nessun file legacy dichiari uno di questi nomi.
- **Perché:** il piano dà la mappa di partenza; alcune scelte sono di tema e non di struttura.
- **Compromesso:** valori di partenza, nessun effetto sul legacy (nessun nome in comune).
- **Proposta (S10):** il fuoco dei componenti Maia è `focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50` (bordo `--brand-warm` pieno più anello al 50%), quello dell'app è un anello di 3px al 12% senza bordo: allinearlo nei componenti o con un token; in Maia l'hover dei pulsanti ghost e outline usa `bg-muted`/`bg-input/30`, mentre `--accent` colora le voci attive dei menu: decidere se tenere `--muted` su `--wash-1` e `--accent` su `--wash-2`; i pulsanti sono già a pillola (`rounded-4xl`); se `--input` deve essere più scuro di `--line` per i campi, i raggi (14–20px del piano: `--radius` su `--r-md` darebbe `rounded-lg` 14px e `rounded-xl` ~20px) e se la sidebar resta `--paper-warm` o diventa una superficie glass. Le varianti `dark:` dei componenti non si attivano mai (N13).
- **Esito S10:** `--muted` passa a `--wash-2` (con `--wash-1` piste, Skeleton e sfondo delle schede sparivano sulla carta); `--accent` resta `--wash-2` (voce evidenziata dei menu, hover); `--input` diventa `--wash-2`, il fondo "incavato" dei campi, che non hanno più bordo; `--radius` passa a `--r-md` (14px) e la scala `--radius-*` in `@theme inline` non è più calcolata: `rounded-sm` 6, `rounded-md` 10, `rounded-lg` 14, `rounded-xl` 20, `rounded-2xl` 28px (i cinque passi di `styles.css`); pulsanti, badge, interruttori e schede a pillola usano `rounded-full`. `--sidebar` è un tono a metà tra `--paper-warm` e `--surface-stage` (`color-mix`, Lightning CSS aggiunge il ripiego `--surface-stage`): la sidebar si stacca col tono, senza bordo; niente glass (le superfici glass restano personalizzate, regola 3). Anello di fuoco: vedi N20. `--ring` resta `--brand-warm`.
- **Step:** S08 · **Stato:** risolto (S10)

### N16. Sonner senza `next-themes`: toast sempre chiari

- **Cosa:** `shadcn add sonner` scrive `src/components/ui/sonner.jsx` con `useTheme()` di `next-themes` e aggiunge `next-themes` alle dipendenze. Senza un `ThemeProvider` il tema vale `"system"`: su un sistema in modalità scura i toast diventano neri.
- **Dove:** `src/components/ui/sonner.jsx`, `package.json`.
- **Perché:** l'app non ha tema scuro (piano, "Fuori ambito"; N13) e non ha motivo di montare un provider di temi.
- **Compromesso:** dopo l'`add` l'import di `next-themes` è stato tolto e il `Toaster` riceve `theme="light"` fisso (commento nel file); `next-themes` disinstallato, `sonner` fissato a `2.0.8`. Inoltre Sonner inietta al primo import un `<style>` **fuori da ogni layer** (selettori `[data-sonner-toaster]`, `[data-sonner-toast]`, più variabili `--toast-*` su `html[dir]`): batte le utility passate con `toastOptions.classNames` sulle proprietà che dichiara, e fissa `font-family: ui-sans-serif, system-ui…` sul contenitore, quindi i toast oggi non usano Instrument Sans. Nessun effetto sull'app: oggi nessun file dell'app importa `sonner`.
- **Proposta:** in S25 dare il font al `Toaster` (`style`/`className` con `font-sans`, o `--font-sans` nelle variabili `--normal-*`) e stilare i toast con le variabili `--normal-bg/text/border` e `--border-radius` già passate dal componente, non con utility in competizione con il CSS iniettato. Se un giorno si rilancia `shadcn add sonner --overwrite`, rifare questa modifica.
- **Esito S10:** il tema passa già da variabili e stili inline, che battono il foglio iniettato: `fontFamily: "inherit"` sul toaster (Instrument Sans dal `body`), `--normal-border` uguale allo sfondo (niente bordo), `--border-radius` = `--radius` (14px), e su ogni toast `boxShadow: var(--shadow-lg)`, padding 16×18px, `font-size: var(--text-sm)`. In S25 resta solo il montaggio del `Toaster` nella shell e la scelta dei messaggi. Attenzione: chi passa `toastOptions` al `Toaster` sostituisce anche questo `style`.
- **Step:** S09 · **Stato:** accettato

### N17. Sidebar di shadcn: punto di rottura, cookie, scorciatoia e tooltip

- **Cosa:** `src/components/ui/sidebar.jsx` e `src/hooks/use-mobile.js` come scritti dalla CLI: (a) `useIsMobile()` passa a Sheet sotto **768px**, non 860 (R9); (b) lo stato aperta/ridotta va in un cookie `sidebar_state` (7 giorni), non in `localStorage`; (c) **Ctrl/Cmd+B** globale apre e chiude la sidebar (nessun conflitto nell'app oggi); (d) `SidebarMenuButton` con `tooltip` monta sempre un Tooltip, anche a sidebar estesa o in Sheet, dove il contenuto è solo `hidden`: il tooltip si apre comunque al fuoco, e nella Sheet su telefono il **primo Escape chiude il tooltip invisibile** e lascia la Sheet aperta (serve un secondo Escape). Verificato nella vetrina a 390px.
- **Dove:** `src/components/ui/sidebar.jsx` (`SidebarProvider`, `Sidebar`, `SidebarMenuButton`), `src/hooks/use-mobile.js`.
- **Perché:** sono i default del registro shadcn; S09 aggiunge i componenti senza adattarli.
- **Compromesso:** file lasciati come li ha scritti la CLI. La vetrina usa la Sheet sotto 768px solo per mostrarla.
- **Proposta (S11):** per D1 la sidebar esiste solo da 861px: rendere il passaggio a 860 con `useIsPhone` (o non montare la sidebar sotto 861 e lasciare `BottomNav`), così la Sheet mobile non si usa; per D4 decidere se tenere il cookie o passare a `localStorage` con `open`/`onOpenChange` controllati (va comunque fuori dal `key={archiveGeneration}`, R7); passare `tooltip` solo a sidebar ridotta, o correggere `SidebarMenuButton`, perché Escape non venga assorbito da un tooltip invisibile; valutare se tenere Ctrl/Cmd+B.
- **Esito S11:** (a) 860px: vedi R9. (b) Cookie tolto da `SidebarProvider`; l'app passa `open`/`onOpenChange` da `AppShell`, che scrive `localStorage["wardrobe:sidebar-open"]` (non `browser-state.js`, che segue l'archivio). (c) Ctrl/Cmd+B tenuta, con guardie in `SidebarProvider`: ignorata se il tasto è già stato gestito (`defaultPrevented`), su telefono (`isMobile`), con il fuoco in un `input`/`textarea`/`select`/elemento modificabile (lì Ctrl+B è il grassetto; vale anche per checkbox e radio, per semplicità) e con un pannello aperto (`body.viewer-open`). (d) `SidebarMenuButton` monta il Tooltip con `disabled={state !== "collapsed" || isMobile}`: a sidebar estesa non si apre più, e un solo Escape chiude il pannello anche con il fuoco su una voce (verificato a sidebar estesa e ridotta con l'item viewer aperto). Un `shadcn add sidebar --overwrite` perde queste modifiche: rifarle (N20).
- **Step:** S09 · **Stato:** risolto (S11)

### N18. Il Drawer della CLI è su Base UI, non su vaul

- **Cosa:** con `style: base-maia` il Drawer (`src/components/ui/drawer.jsx`) usa `@base-ui/react/drawer`: swipe in quattro direzioni (`swipeDirection`), maniglia (`showSwipeHandle`), snap point, drawer annidati con effetto pila. Nessuna dipendenza da `vaul`.
- **Dove:** `src/components/ui/drawer.jsx`; vetrina, sezione "Dialogs and sheets".
- **Perché:** risponde alla domanda aperta di S20 ("verificare se la CLI offre un Drawer su Base UI o solo quello basato su vaul").
- **Compromesso:** nessuno. Le curve e le durate sono quelle del registro (`duration-450`, `cubic-bezier(0.22,1,0.36,1)`, backdrop `bg-black/80`), non le curve dell'app (`--ease-drawer`).
- **Proposta:** in S20 provare la strada (a) con questo Drawer (inerzia, rilascio veloce, resistenza) contro `useSheetGesture`; in S10 o S20 portare curve e velo sulle variabili dell'app.
- **Esito S10:** curve e velo portati sull'app: velo `--scrim` con sfocatura di 3px, curva `--ease-drawer` in `--dur-panel` (come `sheet-in` dei pannelli dell'app) per pannello, velo e contenuto; la durata dell'uscita dopo uno swipe resta quella di Base UI (`--drawer-swipe-strength` × 400ms). Con `prefers-reduced-motion` il pannello non scorre (`transition: none`: compare e sparisce subito, lo swipe segue comunque il dito), il velo sfuma. Resta per S20 il confronto della gesture.
- **Step:** S09 · **Stato:** aperto (S20)

### N19. Utility dei componenti `ui/` nel bundle dell'app e altri effetti di S09

- **Cosa:** (a) `@source "./**/*.{js,jsx}"` legge anche `src/components/ui/` e `src/showcase-entry.jsx`: il CSS dell'app passa da 229,6 a 327,4 kB (gzip 38,4 → 52,7 kB), circa 94 kB dai componenti e 4 kB dalla vetrina, anche se l'app non li usa ancora. Tra le aggiunte, `@keyframes spin` e `pulse` di Tailwind (Spinner, Skeleton): `spin` è identica a quella di `src/styles.css` (N4). (b) Dieci file scritti dalla CLI iniziano con `"use client"` (con `rsc: false` non dovrebbe; la CLI lo toglie in modo incostante): in Vite è un'espressione senza effetto, al più un avviso di Rollup quando entrano nel bundle. (c) `Spinner` ha `role="status"` e `aria-label="Loading"` fissi. (d) Con i colori di partenza (N15) lo `Skeleton` (`bg-muted` = `--wash-1`) si vede appena sulla carta.
- **Dove:** `src/index.css` (`@source`), `src/components/ui/*.jsx`, bundle CSS.
- **Perché:** effetti collaterali dell'aggiunta del set, nessuno tocca il markup legacy.
- **Compromesso / verifica:** nel bundle i due blocchi `@layer legacy` e il `@layer base` sono identici byte per byte a prima di S09 (confronto dei blocchi di primo livello della build minificata); nessuna delle 875 classi nuove compare come selettore in un file CSS legacy, né nel DOM dell'app servita (Chromium, 1280 e 390). Il JS dell'app è invariato (865,66 kB): nessun file dell'app importa `ui/`.
- **Proposta:** (a) accettato: le utility servono appena le schermate migrano; se il peso pesa prima, escludere la vetrina con `@source not "./showcase-entry.jsx"` (perdendo le sue classi di impaginazione in dev). (b) togliere `"use client"` quando si tocca il file. (c) S13 decide se lo Spinner dentro un pulsante o una riga con testo deve restare `role="status"` (annunci doppi). (d) S10 (tema). **Esito S13 (c):** accanto a un testo lo Spinner è decorativo: `DecorativeSpinner` (`src/components/PageStatus.jsx`) lo rende con `aria-hidden="true"` e senza `role`/`aria-label` (vedi N25); `ui/spinner.jsx` non cambia e resta `role="status"` quando è da solo. Dentro un pulsante vale lo stesso: il testo del pulsante (o il suo `aria-label`, o `aria-busy`) dice già cosa succede. **Esito S10 (d):** con `--muted` = `--wash-2` lo Skeleton si vede sulla carta e sulle card; con `prefers-reduced-motion` resta fermo (`motion-reduce:animate-none`).
- **Step:** S09 · **Stato:** accettato

### N20. Tema cozy (S10): scelte e regole per gli step successivi

- **Cosa:** il tema dei componenti di `src/components/ui/` e del CSS del tema (`src/index.css`). I token di `:root` in `src/styles.css` e tutto il CSS legacy sono invariati.
- **Dove:** `src/index.css` (due blocchi `@theme`, `@theme inline`, `:root` delle variabili shadcn, variante `reduce-transparency`), 30 dei 32 file di `src/components/ui/` (tutti tranne `separator.jsx` e `spinner.jsx`; classi Tailwind, nessun CSS scritto a mano), `src/showcase-entry.jsx`, `test/css-layers.test.mjs`.
- **Scelte:**
  - **Pulsanti e campi a scelta:** pillole (`rounded-full`), più alti e larghi (default 40px, `sm` 36, `lg` 48, icone 40/36/28/48); `outline` non ha più bordo: è un gettone di carta rialzata (`bg-card shadow-sm`), `secondary` il tono `--surface-stage`, `default` passa a `--brand-warm` al passaggio del mouse come `.primary-button`. Pressione: `scale(.97)` in `--dur-press` solo con `motion-safe`.
  - **Superfici:** nessun bordo né `ring` di 1px. Card, popover, menu, select, dialog: carta rialzata (`bg-card`/`bg-popover`) con ombre calde (`shadow-sm` le card, `shadow-lg` i popup, `shadow-xl` dialog, sheet e drawer); raggio 20px (`rounded-xl`) per card, dialog e popup, 14px (`rounded-lg`) per voci di menu, campi e alert, 28px (`rounded-2xl`) per il lato interno di sheet e drawer, come i pannelli dell'app. Alert: tono `--surface-stage` (destructive: velo di `--error`). Campi: incavo di tono `bg-input` (`--wash-2`) che al fuoco sale a `--card`. Separatori e la guida delle sottovoci della sidebar restano linee: sono struttura, non superfici.
  - **Due anelli di fuoco, quelli dell'app:** gli elementi da premere (Button, Toggle, Tabs, Switch, Checkbox, Radio, Slider, Badge-link, voci della sidebar, ScrollArea) hanno il contorno di `.primary-button:focus-visible`: 2px pieno `--brand-warm` a 2px di distanza (`focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`); dentro la sidebar il contorno è interno (`-outline-offset-2`), perché l'area scorre e lo taglierebbe. I campi (Input, Textarea, SelectTrigger, NativeSelect) hanno quello di `.field input:focus`: bordo di 1px `--brand-warm` e alone `--ring-focus` di 3px al 12%, disegnati come ombre (`inset-ring-1 inset-ring-ring ring-3 ring-ring/12`) per non spostare nulla. Nelle schede di scelta (`FieldLabel` con un `Field` dentro) il contorno è sulla scheda, non sul controllo. Lo stato `aria-invalid` usa lo stesso schema in `--destructive`.
  - **Testo:** Instrument Sans un passo più grande: `--text-xs` 13px, `--text-sm` 15px, `--text-lg` 19px, `--text-xl` 23px, interlinee ampie, tracking dei token `--track-*` (`tracking-tight`/`normal`/`wide` = `--track-tight`/`--track-body`/`--track-caps`). I campi sono a 16px fino a 860px (niente zoom di iOS) e 15px sopra (`desktop:text-sm`, non `md:`). Titoli di card, dialog, sheet e drawer `text-lg font-semibold`.
  - **Movimento:** solo le curve dell'app (`ease-out`, `ease-(--ease-drawer)`, durate `--dur-press`/`--dur-pop`/`--dur-panel`), proprietà elencate al posto di `transition-all`. Popup e menu crescono dal trigger (`origin-(--transform-origin)`) in 180ms; dialog da 95% in 260ms, escono in 180ms; sheet scorrono per intero su `--ease-drawer`; tooltip in 125ms e senza animazione quando un altro è già aperto (`data-instant:duration-0`); Collapsible anima l'altezza (`--collapsible-panel-height`). Con `prefers-reduced-motion` le parti che si muovono sono scritte solo sotto `motion-safe:` (zoom, slide, traslazioni, pressione): restano le dissolvenze; Switch, Progress, Collapsible, sidebar e Drawer diventano istantanei. Con `prefers-reduced-transparency` i veli (`--scrim` con sfocatura di 3px) diventano opachi e senza sfocatura (variante `reduce-transparency:` in `src/index.css`).
  - **Sidebar:** tono proprio (N15), nessun bordo; voce attiva = gettone di carta rialzata con ombra, come la scheda attiva; voci di 40px, quindi `SIDEBAR_WIDTH_ICON` passa da 3rem a 3.5rem; transizioni della larghezza su `--ease-out` in `--dur-panel` invece di `ease-linear` 200ms. Punto di rottura, cookie, scorciatoia e tooltip restano a S11 (N17).
- **Regole per chi usa questi componenti:**
  - In Tailwind v4 `outline-none` imposta anche `--tw-outline-style: none` e `outline-2` lo riusa: per un contorno su un elemento che ha `outline-none` serve anche `outline-solid` nella stessa variante. Gli scale (`scale-*`) e le traslazioni (`translate-*`) usano le proprietà CSS `scale` e `translate`, non `transform`: vanno elencate così in `transition-[…]`.
  - Il pannello di `CollapsibleContent` anima l'altezza fino a 0: il padding va su un elemento interno, non sul pannello (altrimenti si ferma all'altezza del padding).
  - `text-sm`/`text-xs` non sono più i 14/12px di Tailwind: chi copia un esempio shadcn ottiene testo un po' più grande, per scelta.
  - Un `shadcn add <componente> --overwrite` riscrive il file con le classi Maia e perde il tema: rifare le modifiche (lo stesso vale per N16 e N17).
  - Gli stati simulati della vetrina (`FOCUS`, `FIELD_FOCUS` in `src/showcase-entry.jsx`) vanno aggiornati se cambiano gli anelli.
- **Verifica:** build: i 23 blocchi `@layer legacy` (215.782 byte), il blocco `@layer base` e la dichiarazione dei layer identici byte per byte a prima di S10; cambiano solo `@layer theme`, `@layer utilities` e il `:root` delle variabili shadcn. Nessuna delle classi nuove compare come selettore nel CSS legacy. CSS dell'app 327,4 → 330,5 kB (le utility nuove dei componenti, che l'app non usa ancora); JS invariato. In Chromium (Playwright, 1280 e 390): fuoco da tastiera su pulsante, Toggle, Tabs, Switch, Checkbox, Slider (contorno sul pomello, il fuoco è sull'`input` interno) e scheda di scelta (contorno sulla scheda, non sul radio); anello del campo al fuoco; con `reducedMotion: reduce` dialog e popover solo in dissolvenza (scala 1, traslazione 0), sheet senza traslazione, drawer senza transizione, nessuna pressione in scala; nessun errore in console.
- **Proposta:** al checkpoint utente di S10 guardare la vetrina anche in Safari/WKWebView (N11): `color-mix`, `inset-ring` e il velo sfocato sono le parti nuove.
- **Step:** S10 · **Stato:** accettato

### N21. Settings e controller Drive/R2 fuori dalla chiave dell'archivio (S11)

- **Cosa:** fino a S10 `SettingsModal`, che possiede i controller di Google Drive e Cloudflare R2, stava dentro `<div key={archiveGeneration} className="app-shell">` e si rimontava a ogni cambio di archivio (inventario C, punto critico 1). Su richiesta dell'utente ora sta fuori dalla chiave, insieme al `SidebarProvider` e alla sidebar: `App` → `AppShell` (provider controllato) → `AppSidebar` (solo da 861px), colonna dei contenuti `min-w-0 flex-1` con dentro l'elemento con la chiave, e `<div class="legacy-ui contents">` con `SettingsModal`. Sotto la chiave restano `MobileCompactBar`, `.app-top-bar` con `.top-actions` (Import, Mirror), la pagina, `BottomNav`, `ItemViewer`, `ColorProfileModal`, `DeclutterPanel` e `Onboarding`: Inspo (pin caricati al montaggio), Overview (selezione) e Outfits (bozze) si azzerano ancora rimontandosi.
- **Dove:** `src/App.jsx`, `src/components/AppShell.jsx`, `src/components/AppSidebar.jsx`, `src/settings-modal.jsx` (prop `archiveGeneration` e un effetto), `src/components/MobileHeader.jsx` (`useMobileHeaderScroll` accetta i ref da fuori).
- **Perché:** il riavvio dei controller dava "gratis" uno stato fresco e annullava un'anteprima Drive aperta (`stop()`); senza riavvio servono a mano. I file `.js` dei controller non sono cambiati.
- **Compromesso / cosa cambia:**
  - A un cambio reale di generazione (non al primo valore che l'app impara all'avvio) `SettingsModal` chiama `poll()` di entrambi i controller e, se c'è un'anteprima Drive aperta e nessuna azione Drive in corso, `requestClose()` del controller Drive (annulla l'anteprima sul server come faceva `stop()`; la finestra resta aperta). Un'anteprima **R2** aperta invece resta a schermo: prima spariva dall'interfaccia (controller nuovo) senza essere annullata sul server; ora resta, e una conferma su un'anteprima ormai vecchia viene rifiutata dal server come ogni anteprima scaduta. Caso raro (un ripristino R2 conferma l'anteprima prima del cambio).
  - I due controller ricordano l'ultima generazione vista (`lastReportedGeneration`, `lastGeneration`) e il più lento segnalava ad `App` un cambio già noto: dopo un ricaricamento fallito `onArchiveChanged` rimetteva `loading` senza che nessun effetto ripartisse (spinner fisso). `onArchiveChanged(info)` ora esce se `info.archiveGeneration` è già quella corrente; il backup locale chiama senza `info` e passa.
  - Sopravvivono (voluto): provider scelto nella scheda Cloud backup, modulo R2 con modifiche, avvisi offline chiusi, `archiveNotice`, `handledRequest`. Quest'ultimo corregge un difetto: `archiveRequest` non si azzera mai, e dopo il ripristino R2 dall'onboarding il rimontaggio rilanciava `previewRestore()`. Sparisce anche il falso "manutenzione finita" che il `SettingsModal` nuovo segnalava a ogni rimontaggio.
  - `useMobileHeaderScroll` e `useChromeScroll` girano in un componente (`ChromeScroll`) sotto la chiave: prima l'effetto della testata catturava i nodi una volta (`[title]`) e dopo un rimontaggio dipingeva nodi staccati finché non si cambiava vista.
- **Verifica (Chromium, archivio di prova, cambio di generazione con Settings › Local backup: esporta e reimporta lo zip con Settings aperto):** `.settings-panel` è lo stesso nodo e `.app-shell` è nuovo; scheda, fuoco (sulla scheda attiva) e provider scelto (Google Drive) conservati; un solo giro di `google-drive/status` + `archive/status` + `cloudflare-r2/status` al cambio; nessun `restore/preview` né `cancel`; selezione di Overview › Pieces azzerata; sidebar ridotta che resta ridotta dopo il cambio e dopo un ricaricamento. Non verificati (servono provider configurati): anteprima Drive aperta durante il cambio, il percorso R2 dall'onboarding, la manutenzione a schermo (con il backup locale lo scambio è troppo rapido: le azioni non sono mai sparite nei campioni ogni 50 ms; il codice che le nasconde è invariato e la sidebar non è condizionata).
- **Proposta:** in S14 (Dialog + Tabs) tenere `SettingsModal` fuori dalla chiave e l'effetto su `archiveGeneration`; se un giorno R2 deve annullare l'anteprima come Drive, aggiungere `r2Controller.requestClose()` nello stesso effetto (con `busy` libero).
- **Step:** S11 · **Stato:** accettato

### N22. Sidebar (S11): scelte da mostrare all'utente

- **Cosa:** `AppSidebar` (`src/components/AppSidebar.jsx`), shadcn `Sidebar` con `collapsible="icon"`: in testa `SidebarTrigger` (testo per lettori di schermo "Toggle Sidebar", della CLI), poi `<nav aria-label="Switch between wardrobe, overview, and inspo">` con Wardrobe, Overview, Inspo (icone di `BottomNav`, piena sulla voce attiva; `aria-current="page"` e `aria-pressed` come `BottomNav`), in fondo Settings (apre la scheda AI, come l'ingranaggio) con le sottovoci AI, Cloud backup, Local backup (`openSettingsTab(tab)`, stessi azzeramenti di `openSettings`; voce attiva = scheda aperta) e `SidebarRail`. Ridotta: solo icone, tooltip a destra, sottovoci nascoste per costruzione.
- **Dove:** `src/components/AppSidebar.jsx`, `src/components/AiModeBadge.jsx`, `src/App.jsx`.
- **Perché / scelte:**
  - Badge Gemini T/P disegnato sull'icona dell'ingranaggio con classi Tailwind (stesse dimensioni di `.setup-trigger__badge`, bordo nel tono della sidebar), non con `SidebarMenuBadge`, che si nasconde a sidebar ridotta. Stessi `title`, `aria-hidden` e tono di avviso (`bg-destructive`) del badge legacy. La proposta dell'inventario A (1.2) di renderlo leggibile a un lettore di schermo (`sr-only`) non è applicata: cambierebbe il testo letto; resta per S14/S18. `AiModeBadge` legacy resta per la scheda AI e la testata del telefono, ora in `src/components/AiModeBadge.jsx` con la logica condivisa (`aiModeBadge(setup)`).
  - Ctrl/Cmd+B tenuta (N17), sottovoci sempre visibili a sidebar estesa, `localStorage` al posto del cookie: reversibili, da mostrare al checkpoint di S12.
  - Rimossi `.app-view-switch` e l'ingranaggio `.setup-trigger` dalla barra in alto; `.app-top-bar` resta fino a S12 con le sole azioni, tenute a destra con `ml-auto` su `.app-top-bar__right` e senza il separatore verso l'ingranaggio (`border-r-0 pr-0` su `.top-actions`; sul telefono quelle proprietà erano già a zero). Su desktop manca ancora un `<h1>` (come prima): lo porta la testata di S12.
  - Sovrapposizione: la sidebar è `fixed z-10`; né la colonna dei contenuti né l'elemento con la chiave hanno `z-index`, `transform`, `filter` o `isolation`, così i popover di Import e Mirror (nel contesto della barra, z 30) e tutti i pannelli in portale (40 e oltre) la coprono. Verificato con `elementFromPoint` sulla sidebar con Import, Mirror, `ItemViewer`, foglio "Add a way to wear it", Settings e Onboarding aperti.
- **Compromesso:** nessuno sul legacy. `docs/screenshots/shadcn-baseline/capture.mjs` apre Settings con il pulsante "Open settings" (telefono) o "Settings" (sidebar); `preflight-ab.mjs` conta a parte gli elementi sotto un componente `[data-slot]` fuori da `.legacy-ui` (scope `shadcn`: devono avere Preflight, non fanno fallire la superficie) e toglie dal confronto dei pixel i componenti shadcn che non contengono una radice legacy, allargati di 16px per il velo sfocato e la sfocatura della barra.
- **Proposta:** decisioni reversibili al checkpoint di S12.
- **Step:** S11 · **Stato:** accettato

### N23. Hot card Declutter che a volte non compare (preesistente)

- **Cosa:** nell'archivio demo la hot card Declutter compare in alcuni caricamenti e non in altri, a parità di codice (anche a `1e6d0cd`, prima di S11): da qui le differenze intermittenti di `wardrobe`, `wardrobe-filter-tops` e i timeout di `declutter` nelle schermate e in `preflight-ab.mjs` (già visti in S08).
- **Dove:** `src/App.jsx`, effetto che chiama `refreshWear` (`wear` nullo e vista Wardrobe) e il controllo di generazione dentro `refreshWear`.
- **Perché:** al primo render lo stato del browser non è pronto e la generazione corrente vale 0; `refreshWear` parte subito, la risposta arriva quando la generazione è già 1 e viene scartata, e nessuna dipendenza dell'effetto (`wear`, `view`, `refreshWear`) cambia per rilanciarlo. Se la risposta arriva prima, la card c'è.
- **Compromesso:** nessuna modifica in S11 (comportamento fuori dall'ambito della shell, invariato).
- **Proposta:** aggiungere `browserState?.archiveGeneration` alle dipendenze dell'effetto o non partire finché lo stato del browser non è pronto; da decidere in S26 (pagina Wardrobe) o con una correzione a parte.
- **Step:** S11 · **Stato:** aperto

### N24. Testata di pagina (S12): scelte da mostrare all'utente

- **Cosa:** `.app-top-bar` non c'è più. Al suo posto `PageHeader` (`src/components/PageHeader.jsx`), dentro l'elemento con la chiave dell'archivio: a sinistra il titolo della vista (`<h1>`, unico titolo di livello 1 sopra 860px), a destra la riga `.top-actions` (Import o "Add Inspo", Mirror), che sparisce durante la manutenzione come prima. Su desktop la testata è `sticky`, alta almeno 64px (`min-h-16`: non salta quando le azioni spariscono), con lo stesso vetro della vecchia barra (velo `--glass-chrome` e sfocatura `--glass-blur` su `::before`, sfumatura di 24px su `::after`, varianti `reduce-transparency` e `contrast-more`), tutto con classi Tailwind. Su telefono non ha box (`phone:contents`), il titolo è nascosto (resta quello di `MobileHeadRow`) e la riga di azioni è quella flottante di prima.
- **Dove:** `src/components/PageHeader.jsx`, `src/App.jsx`, `src/components/mobile-chrome.css`, `src/overview.jsx`, `src/overview.css`.
- **Perché / scelte:**
  - **Titolo di Overview spostato.** Overview aveva già un `<h1 class="overview-title">` visibile su desktop (nascosto su telefono): con la testata ci sarebbero stati due "Overview". L'`<h1>` è stato tolto da `overview.jsx` (e `.overview-title` da `overview.css`); il titolo ora è quello della testata, uguale nelle tre viste. Su desktop le schede di Overview salgono di circa 50px; sul telefono nulla cambia (il titolo era `display: none`).
  - **Stile del titolo:** quello del vecchio `.overview-title` (29px, peso 500, `--track-display`, `--ink`), così la testata resta alta 64px come la barra di S11. Reversibile: per una testata più sottile basta `text-xl` (23px).
  - **`div`, non `<header>`:** un `<header>` fuori da `<main>` diventa un landmark `banner`, che sul telefono avvolgerebbe la sola riga di azioni flottante; l'albero di accessibilità del telefono resta così identico. Su desktop i landmark restano quelli di prima (un solo `<main>` per vista, la `nav` della sidebar).
  - **Sovrapposizione invariata:** la testata è `z-30` e nessun suo antenato ha `z-index`, `transform`, `filter` o `isolation` (N22): i popover di Import e Mirror (`position: fixed` dentro la testata) coprono la sidebar (`fixed z-10`), i pannelli in portale (40 e oltre) coprono la testata. Il vetro sta su `::before` per lo stesso motivo della vecchia barra: un `backdrop-filter` sulla testata la renderebbe il contenitore dei popover.
  - **Selettori del telefono:** in `mobile-chrome.css` le regole della riga flottante qualificavano `.top-actions` con `.app-top-bar`; ora con `.app-shell` (stessa specificità, 0,2,0 e 0,3,0). Solo `[data-overview-selection="true"]` passa da 0,4,0 a 0,3,0: pareggia con `[data-hidden="true"]` e vince per ordine (viene dopo nello stesso file), con lo stesso risultato. Tolte le regole che appiattivano `.app-top-bar` e `display: contents` su `.app-top-bar__right` (il contenitore non esiste più).
- **Compromesso:** le regole di `src/styles.css` per `.app-top-bar` (`::before`, `::after`, 520px, `prefers-reduced-transparency`, `prefers-contrast`), `.app-top-bar__right`, `.app-view-switch` e `.setup-trigger` restano, ormai senza markup, fino a S39 (regola 6); anche `padding-right` e `border-right` di `.top-actions` restano, annullati da `pr-0 border-r-0`.
- **Verifica (Chromium headless, archivi di prova nello scratchpad):** `preflight-ab.mjs` 61 superfici identiche, `inside .legacy-ui 0, outside it 0` (non raggiunte: `onboarding-done`, che non esiste nella baseline, e `declutter`, N23). Telefono contro le schermate di S11: identico pixel per pixel tranne le superfici con la hot card Declutter intermittente (N23) e il riflesso animato del pulsante Mirror; riga flottante a 390 e 860px ancora `fixed`, `z-index` 29, `row-reverse`, nascosta dallo scorrimento (`data-hidden`) e dalla selezione di Overview. Desktop: un solo `<h1>` visibile e un solo `<main>` in Wardrobe, Overview e Inspo (anche su telefono); testata ferma in cima dopo lo scorrimento; Import, Mirror e "Add Inspo" (con `/api/import/config` simulato pronto) coprono la sidebar estesa e ridotta e si chiudono con Escape, con il fuoco di nuovo sul pulsante; con la manutenzione simulata (`/api/cloudflare-r2/status` con `maintenance.active`) le azioni spariscono, titolo e altezza restano, Settings e la sottovoce Local backup si aprono; con l'item viewer aperto il pannello copre testata e sidebar, `body.viewer-open` non sposta la testata, Escape chiude.
- **Proposta:** al checkpoint di S12 decidere dimensione del titolo e spostamento del titolo di Overview (entrambi reversibili).
- **Step:** S12 · **Stato:** accettato

### N25. Primitivi condivisi di stato (S13): scelte e istruzioni per S14–S19

- **Cosa:** `PageStatus` (`src/components/PageStatus.jsx`) e `TransferProgress` (`src/transfer-progress.jsx`) sono sui componenti di `src/components/ui/`, con le stesse props e gli stessi testi; lo stesso modulo espone i pezzi che Drive, R2 e Local backup ridisegnano ognuno con le classi `drive-*`/`r2-*` (inventario C, §12 e punto critico 7).
- **Dove:** `src/components/PageStatus.jsx`, `src/transfer-progress.jsx`, `src/components/ui/empty.jsx` (nuovo, dalla CLI), `src/components/ui/alert.jsx` (variante `success`), `src/components/ui/progress.jsx` (stato indeterminato), `src/local-backup.jsx` (il suo `Progress` usa `TransferBar`), `src/outfits.jsx` (`className="mx-0"` al `PageStatus`), `src/cloudflare-r2-storage.css` (tolte `.r2-transfer*`), `src/showcase-entry.jsx` (Empty e Alert `success` nella vetrina).
- **Scelte (da mostrare all'utente):**
  - **PageStatus.** Errore: `Alert` `destructive` con l'icona `WarningCircle`, sul margine della pagina (`mx-(--page-x)`, `my-8`). Caricamento: `Empty` con uno Spinner decorativo sopra "Loading {noun}" (ancora senza puntini). Vuoto e vuoto da filtro: `Empty` con il solo testo. I vuoti non sono più in maiuscoletto a sinistra ma testo `text-sm` `text-muted-foreground` centrato (larghezza massima di `EmptyHeader`, 24rem), con `py-12` e `my-6`: il testo resta a circa 70px dal contenuto sopra, come prima. Reversibile: il blocco è uno solo (`PageStatusBlock`).
  - **Ruoli invariati.** Prima nessuno dei tre stati aveva ruolo o regione live, e così resta: all'`Alert` viene tolto il suo `role="alert"` (`role={undefined}`), lo Spinner è decorativo. L'elemento non è più un `<p>` ma un `div` (`Empty`, `EmptyDescription`, `Alert`): nessun lettore di schermo annuncia "paragrafo", il testo letto è lo stesso. L'annuncio del cambio di stato (inventario C, punto critico 9; inventario A, punto 8) resta una proposta: oggi nell'`error` finiscono anche errori di azione (inventario B, punto 16), e un `role="alert"` li annuncerebbe tutti; va deciso con S25, quando quegli errori diventano toast.
  - **Margine di Overview › Outfits.** `.outfits-section > .status { margin-inline: 0 }` di `src/outfits.css` non trova più l'elemento: `PageStatus` accetta `className` (unito con `cn`, quindi `mx-0` batte `mx-(--page-x)`) e `outfits.jsx` passa `mx-0`. La regola in `outfits.css` è ora morta e resta a S39 (S33 non toglie regole da quel file). In Overview › Pieces il margine `--page-x` dentro `.overview-main` c'era già e resta.
  - **TransferProgress.** `<progress>` nativo → `ProgressBar` su `ui/progress` (Base UI, `div role="progressbar"`), traccia di 6px (`h-1.5`) in `--wash-2`, indicatore `--brand`. Albero di accessibilità identico a prima in Chromium (nome, `valuenow`, `valuemin`, `valuemax`, `aria-valuetext` = riga di `formatTransfer`), anche da indeterminato: `max` predefinito 1 come `<progress>` (Base UI direbbe 100), nessun `aria-valuetext` quando non c'è un testo (Base UI direbbe "indeterminate progress", in inglese). La regione live `sr-only` `role="status"` `aria-live="polite"` e la logica dei decimi sono le stesse righe di prima. Base UI aggiunge nel `progressbar` uno `span` nascosto (`role="presentation"`, testo "x", `position: fixed`): è del componente, non viene letto.
  - **Indeterminato.** Base UI non dà larghezza all'indicatore senza valore, quindi nella vetrina la barra indeterminata era vuota. `ui/progress.jsx` ora fa scorrere una barra del 40% da sinistra a destra in 1,4 s (keyframes `exit` di `tw-animate-css`, `slide-out-to-right-[350%]`, `repeat-infinite`, niente CSS scritto a mano); con `prefers-reduced-motion` la barra è ferma, piena e al 40% di opacità. Il `<progress>` nativo si animava anche con movimento ridotto.
  - **Spinner.** `DecorativeSpinner` (stesso file) è lo Spinner di `ui/` con `aria-hidden` e senza `role`/`aria-label`: è quello da usare accanto a un testo (N19 c). Gira anche con movimento ridotto, come gli spinner legacy (`.drive-spinner`, `.cheat-spinner`): indica un'attività in corso, non è decorazione di movimento.
- **Per S14–S19 (come usarli):**
  - `import { PageStatus, StatusLine, DecorativeSpinner, statusHintClassName } from "@/components/PageStatus.jsx"` e `import { TransferProgress, TransferBar, ProgressBar } from "@/transfer-progress.jsx"` (o i percorsi relativi).
  - `.drive-working` (+ `.drive-spinner`) → `<StatusLine busy role="status">testo</StatusLine>`: `role`, `aria-live`, `lang` passano invariati; senza `busy` niente spinner. Testo `text-sm` `text-foreground`; per i 13px di prima `className="text-[13px]"`, ma il tema usa `text-sm`.
  - `.drive-hint` → `<p className={statusHintClassName}>` (`text-xs text-muted-foreground`, margine 0).
  - `.drive-alert` → `<Alert variant="destructive" role="status">` (o il ruolo che l'elemento aveva: `alert`, `note`, `group`…; senza ruolo, `role={undefined}`). **`Alert` mette `role="alert"` da solo: passare sempre il ruolo di prima**, altrimenti un messaggio oggi silenzioso verrebbe annunciato.
  - `.drive-success` → `<Alert variant="success" role="status">` (velo di `--brand`, testo `--ink`; nessun bordo, N20). I pulsanti dentro (`Ok`, `Rivedi e scegli`) vanno in un `AlertDescription` o sotto, con `Button`; `AlertAction` li mette in alto a destra.
  - `<progress>` di Drive (upload, ripristino) → `<ProgressBar label="…" value={…} max={…} />`; `valueText` solo se oggi c'è `aria-valuetext`. `value` null = indeterminato.
  - Barra con riga di testo senza regione live (il `Progress` di Local backup) → `TransferBar` (`label`, `value`, `max`, `valueText`, `line`); con la regione live, per un trasferimento R2, `TransferProgress`. `local-backup.jsx` usa già `TransferBar` (S13): S15 non deve rifarlo.
  - Classi condivise ancora in uso tra step paralleli (`drive-success`, `drive-alert`, `drive-hint`, `drive-working`, `drive-spinner`, `drive-section-heading`, `drive-settings`, `drive-actions`, `drive-backup`, `drive-dot`, `r2-confirm-check`, `r2-badge`, `link-button`…, tabella in inventario C §12): **nessuno step parallelo toglie una regola usata anche da un file di un altro step**, anche se il proprio markup non la usa più. Chi toglie l'ultimo utilizzatore lo scrive nel rapporto; le regole rimaste senza markup le toglie S39. Prima di togliere una regola: `grep -rn "<classe>" src --include=*.jsx`.
- **Compromesso:** `.status`, `.status.error`, `.status.empty` restano in `src/styles.css` (le usano ancora Mirror, `ColorProfile`, `ModelPhotoControls`, `OutfitStack`; regola 6, S39). `ui/spinner.jsx` non è cambiato. In `ui/` solo aggiunte: la variante `success` di `Alert` e le classi `data-indeterminate:` dell'indicatore di `Progress` (che senza valore prima non si vedeva).
- **Verifica (Chromium headless, archivi di prova nello scratchpad, server di sviluppo sul codice nuovo e su un worktree di `HEAD` per il confronto):** stati con risposte simulate (`/api/import/wardrobe` lenta o in errore 500, `/api/cloudflare-r2/status` con manutenzione, con un trasferimento in corso, in scansione, ripristino in download e in sostituzione) a 1280×800 e 390×844: stesso testo, nessun `role` né `aria-live` sul blocco di stato prima e dopo; per le barre di R2 nome, valori e `aria-valuetext` identici nell'albero di accessibilità (CDP) e nel DOM, stessa regione live ("Caricamento: 42%", "Controllo dei file"); indeterminato con animazione `exit` e, con `reducedMotion: reduce`, nessuna animazione e barra piena al 40%. `TransferBar` come nel `Progress` di Local backup (byte noti e no), `ProgressBar` come quello di Drive, `StatusLine`, Alert `success` e il vuoto da filtro resi dai moduli del server di sviluppo dentro una radice `legacy-ui`. Schermate (`capture.mjs`, 31×2) contro la baseline e, pixel per pixel, contro `HEAD`: cambiano solo i blocchi di stato (vuoti di Wardrobe, Overview › Outfits e › Pieces, Inspo All e Sources) e le barre di R2; le altre differenze sono la hot card Declutter intermittente (N23, anche dietro il velo dei Settings e del quiz) e il riflesso animato del pulsante Mirror. `preflight-ab.mjs`: 62 superfici identiche, `inside .legacy-ui 0, outside it 0` (non raggiunta `onboarding-done`, come prima). Vetrina senza errori in console.
- **Proposta:** al prossimo checkpoint guardare i vuoti centrati e l'errore come Alert; decidere con S25 se `PageStatus` debba annunciare caricamento ed errore (`role="status"`/`alert`).
- **Step:** S13 · **Stato:** accettato

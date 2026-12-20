# Inventario A: shell, Wardrobe, item editor, declutter, profilo colore

Step **S01** del [piano di migrazione](shadcn-migration-plan.md). Fotografia del comportamento attuale sul branch `feat/shadcn-migration` (base `3361956`, codice identico a `1bcd842`, 0.3.0). È il metro di giudizio per S11, S12, S20–S23, S26–S28, S37, S38 e S40: ogni voce qui elencata deve funzionare come oggi dopo la migrazione, oppure finire nel registro problemi.

Convenzioni:

- I riferimenti sono `file:riga` relativi a `src/`, salvo dove indicato.
- **T** = messaggio transitorio (candidato a toast in S25 o nello step della schermata). **P** = persistente (resta in pagina).
- "Destinazione" indica il componente shadcn previsto (set di S09); "custom" vuol dire che resta personalizzato per la regola 3 del piano.
- Le voci marcate **⚠** sono comportamenti attuali discutibili o probabili bug: vanno preservati così come sono oppure corretti di proposito, mai cambiati per caso. Sono riassunte in fondo, in "Punti critici".

Le superfici di Overview, Inspo, Settings, onboarding, import e Mirror sono negli inventari B e C; qui compaiono solo per ciò che la shell (`App.jsx`) fa per loro.

---

## 1. Shell dell'app (`App.jsx`)

### 1.1 Struttura e stato

| Cosa | Dove | Note |
| --- | --- | --- |
| Radice con chiave | `App.jsx:615` | `<div key={archiveGeneration} className="app-shell…">`: a ogni cambio di archivio **si rimontano tutti i figli** (PageShell, Overview, Inspo, `WardrobeImportFlow`, `Mirror`, `Onboarding`, **anche `SettingsModal`**). Lo stato di `App` invece sopravvive, perché la chiave è sull'elemento interno, non sul componente. |
| Classe `has-selection` | `App.jsx:615` | Aggiunta quando c'è un capo aperto. **Nessuna regola CSS la usa** (verificato con grep su tutti i `.css`): è codice morto, si può togliere in S39. |
| Vista corrente | `App.jsx:53`, `VIEW_TITLES` `App.jsx:29-33` | `"wardrobe" \| "overview" \| "inspo"`. Solo stato React: **non** è nell'URL e non sopravvive a un ricaricamento (si riparte sempre da Wardrobe). |
| Reset all'uscita da Overview | `App.jsx:118-123` | Lasciando Overview si azzerano il contatore di selezione e la sezione (torna a "outfits"). |
| Prontezza dell'archivio | `App.jsx:115-116` | `archiveReady` = browser state pronto, caricamento finito, nessuna manutenzione, generazione caricata = generazione corrente. Governa pagina e pannelli (vedi 1.6). |
| Reset al cambio di archivio | `App.jsx:272-318` | Svuota cache e **chiude ogni pannello aperto** (capo, quiz colori, declutter, importatore Inspo, outfit aperto), poi ricarica wardrobe, indice outfit e profilo d'uso in parallelo. `activeType` (pillola di categoria) **non** viene azzerato. |
| Polling dei capi in lavorazione | `App.jsx:595-610` | Ogni 1,5 s finché un capo o una variante è `processing`. Passa un nuovo oggetto `item` all'item editor a ogni giro (vedi 3.1, `savedFields`). |
| Errore condiviso | `App.jsx:80`, scritto da `App.jsx:243`, `316`, `451`, `469`, `482`, `546` | **⚠** Lo stesso stato `error` contiene sia l'errore di caricamento dell'archivio (persistente) sia gli errori delle azioni: salvataggio di un capo, eliminazione, cambio di stato da declutter, chiusura dell'onboarding. Vedi 2.5. |

### 1.2 Barra in alto (desktop, > 860px)

`App.jsx:620-647`, CSS `styles.css:226-270` (sticky, `z-index: 30`, sfocatura su `::before` per non intrappolare i `position: fixed` dei popover di Import e Mirror, commento `styles.css:215-225`).

- **Selettore delle viste** `.app-view-switch` `App.jsx:621-625`: `<nav aria-label="Switch between wardrobe, overview, and inspo">` con tre `<button aria-pressed>`. Tastiera: Tab tra i pulsanti, Invio/Spazio attivano; niente frecce. Niente `aria-current`. CSS `styles.css:259`, `675-709`.
- **Azioni globali** `.top-actions` `App.jsx:631-641`: `WardrobeImportFlow` (etichetta "Add Inspo" e apertura dell'importatore Inspo quando la vista è Inspo, `App.jsx:635-636`) e `Mirror` con `key={view}` (si rimonta a ogni cambio di vista per rifare l'animazione d'arrivo, `App.jsx:638-640`). **Spariscono durante la manutenzione dell'archivio** (`!archiveMaintenanceActive`, `App.jsx:631`). Attributi `data-hidden` (scritto da `useChromeScroll`) e `data-overview-selection` (vero se si è in Overview con una selezione attiva). Contenuto: inventario C.
- **Ingranaggio** `.setup-trigger` `App.jsx:642-645`: `aria-label="Open settings"`, apre Settings sulla scheda AI (`openSettings`, `App.jsx:486-490`). Resta visibile anche in manutenzione. CSS `styles.css:576-627`.
- **Badge Gemini** `AiModeBadge` `App.jsx:38-50`: solo con `provider === "gemini"`; "P" o "T", classe `is-warning` se manca la chiave della modalità corrente; `aria-hidden="true"` e informazione solo nel `title`. Riusato in `MobileHeadRow` (`App.jsx:653`) e nella scheda AI di Settings (`App.jsx:782`).
- **Destinazione:** S11 sostituisce selettore e ingranaggio con la Sidebar shadcn (voci Wardrobe/Overview/Inspo, voce Settings in fondo con badge → `Badge`, sottovoci AI/Cloud backup/Local backup). S12 sposta le azioni in una testata dentro l'area contenuti. **Da preservare:** con D2, il badge deve restare visibile nella voce Settings; l'informazione oggi sta solo nel `title`, quindi va resa leggibile anche a un lettore di schermo (proposta: `sr-only`, da annotare).
- **Nessun `<h1>` su desktop**: l'unico titolo di livello 1 è `MobileHeadRow` (`MobileHeader.jsx:51`), nascosto sopra 860px. La testata di S12 può colmare la lacuna.

### 1.3 Telefono (≤ 860px): BottomNav, MobileHeader, azioni flottanti

Tutto il blocco è in `components/mobile-chrome.css:19-412` (nascosti di default a `mobile-chrome.css:14-17`). Con D1 questa parte **resta com'è** (regola 3): cambiano solo i nomi dei token.

**`BottomNav`** (`components/BottomNav.jsx:30-106`)
- Sempre montato, nascosto via CSS sopra 860px (non smontato): `App.jsx:744`.
- `<nav aria-label="Switch between wardrobe, overview, and inspo">` (stessa etichetta del selettore desktop; su desktop uno dei due è `display:none`, quindi non si duplicano nell'albero di accessibilità).
- Pulsanti con **sia** `aria-current="page"` **sia** `aria-pressed` (`BottomNav.jsx:91-92`); icona piena sulla scheda attiva.
- Pillola che scorre misurata dal DOM (`BottomNav.jsx:40-69`: `resize`, `ResizeObserver` e `MutationObserver` su `data-compact`).
- Superficie glass: `useGlassSurface` + `GlassFilter` (`BottomNav.jsx:34`, `73`, `76-80`). Fallback: `mobile-chrome.css:298-322` (`prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`).
- Si contrae con lo scroll (`data-compact`, vedi `useChromeScroll`).
- Destinazione: **custom**.

**`MobileHeader`** (`components/MobileHeader.jsx`)
- `MobileCompactBar` (`:40-46`, montata a `App.jsx:616-619`): barra compatta con il titolo, `aria-hidden="true"` (è un duplicato visivo).
- `MobileHeadRow` (`:48-66`, montata a `App.jsx:650-655`): `<h1 class="mobile-largetitle">` con il titolo della vista e ingranaggio `aria-label="Open settings"` con il badge.
- `useMobileHeaderScroll` (`:6-38`): dissolvenza tra titolo grande e barra compatta nei primi 56px di scroll, scritta direttamente sugli stili. Il punto di rottura è **scritto a mano** (`window.innerWidth > 860`, `:16`), non preso da `PHONE_QUERY`.
- Destinazione: **custom**.

**Azioni flottanti** (stesso markup di `.top-actions`, riposizionato dal CSS)
- `mobile-chrome.css:100-121`: la barra in alto collassa (`height: 0`, `display: contents` su `__right`); selettore e ingranaggio desktop nascosti.
- `mobile-chrome.css:127-161`: `.top-actions` fissa sopra la BottomNav (`z-index: 29`, `row-reverse`); `data-hidden="true"` la fa scivolare giù; `data-overview-selection="true"` la nasconde del tutto (lascia il posto alla barra di selezione di Overview).
- `mobile-chrome.css:163-176`: le azioni recuperano l'etichetta (sopra 520px `styles.css:560-575` le riduce a icone da 44px).
- Il piano (attenzioni S11/S12) richiede che resti identica.

**Scala della pagina dietro un pannello**
- `body.viewer-open` (gestito da `useViewerOpenClass`, contatore condiviso): blocca lo scroll (`styles.css:205`) e su telefono rimpicciolisce `.app-shell__page` a `scale(.94)` con angoli arrotondati (`mobile-chrome.css:343-355`).
- Ordine di sovrapposizione attuale: `.top-actions` 29 < `.app-top-bar` 30 = `.bottom-nav` 30 < `.viewer-overlay` 40 < `.settings-overlay` 42 (`settings-modal.css:4`) < `.add-variant-layer` 60 (`styles.css:2966`). La sidebar di S11 deve stare sotto 40.

### 1.4 Link diretti e chiavi di `sessionStorage` gestiti dalla shell

Il dettaglio di ciò che succede dentro Settings è nell'inventario C; qui c'è solo il punto d'ingresso.

| Ingresso | Dove | Effetto |
| --- | --- | --- |
| `?googleDrive=<esito>` | `App.jsx:162-176` | Solo per 14 esiti ammessi (`connected`, `oauth_*`, `configuration_*`, …). Rimuove il parametro con `history.replaceState`, chiude l'onboarding, apre Settings › Cloud backup. |
| `?settings=archive&provider=r2\|drive` | `App.jsx:178-191` | Usato dal pannello di controllo desktop. Rimuove i parametri, apre Settings › Cloud backup e, se il provider è valido, imposta `archiveRequest`. |
| `sessionStorage["wardrobe:r2-settings-resume"]` (`R2_SETTINGS_RESUME_KEY`, `cloudflare-r2-storage.js:19`) | `App.jsx:196-202` | Dopo un ricaricamento causato da un salvataggio R2 (scrittura di `.env`): legge, **cancella** e riapre Settings › Cloud backup. |
| `sessionStorage["open-wardrobe-provider-switched-v1"]` (`SWITCHED_KEY`, `onboarding.jsx:13`) | `App.jsx:208-211` | Dopo un cambio di provider: riapre Settings › AI. La chiave la cancella il selettore, non la shell. |
| `sessionStorage["open-wardrobe-onboarding-resume-v1"]` (`RESUME_KEY`, `onboarding.jsx:9`) | `App.jsx:213-215` | Se vale `"1"` riapre la procedura guidata dopo un ricaricamento. |
| Browser state lato server | `browser-state.js` | `onboardingDismissed` (`App.jsx:214`, `479`). Le chiavi `localStorage` di `browser-state.js:4-13` sono solo per la migrazione una tantum. |

Nessuna superficie di questo inventario (pagina Wardrobe, item editor, declutter, profilo colore) ha link diretti o chiavi di `sessionStorage` proprie: dopo un ricaricamento sono tutte chiuse.

### 1.5 Navigazioni interne tra superfici

- Item editor → outfit: `openOutfit` `App.jsx:341-346` chiude il capo, apre l'outfit in Overview › Outfits. Bloccato se ci sono modifiche non salvate (vedi 3.1).
- Card "colori" → quiz colori: `App.jsx:362`, `373`. Anche Overview lo apre (`App.jsx:679`).
- Card "declutter" → pannello declutter: `App.jsx:393`, `402`, `417`.
- Declutter "Go to outfits" → chiude il pannello e va a Overview › Outfits: `App.jsx:761`.
- Overview apre l'item editor della shell (`onOpenItem={openItem}`, `App.jsx:673`); Inspo usa il proprio `ItemViewer` (`inspo.jsx:535`, inventario B).

### 1.6 Stati della shell

| Stato | Dove | Messaggio | Tipo |
| --- | --- | --- | --- |
| Archivio non pronto (caricamento) | `App.jsx:657-664` | "Loading archive" (`PageStatus`, `noun="archive"`) | P |
| Archivio non pronto (errore) | `App.jsx:657-664` | testo dell'errore | P |
| Manutenzione dell'archivio | `App.jsx:662` | "È in corso un’operazione sull’archivio: il guardaroba torna disponibile appena finisce. Dettagli in Settings › Archive." | P |
| Pannelli durante manutenzione/caricamento | `App.jsx:746`, `747`, `754` | `ItemViewer`, `ColorProfileModal`, `DeclutterPanel` montati solo con `archiveReady`: un'operazione sull'archivio li **smonta di colpo**, senza animazione d'uscita. | — |

---

## 2. Pagina Wardrobe

Montata a `App.jsx:687-740`. Step: S26 (PageShell, pillole, filtro colori; seriale perché tocca `App.jsx`).

### 2.1 `PageShell` (`components/PageShell.jsx:37-94`)

- Markup: `<main class="gallery-pane">` › `<header class="gallery-header">` › riga meta (conteggio `<p class="piece-count">` + slot `actions`) e `<nav class="category-nav" aria-label={navLabel}>`; poi `beforeContent` e `children`.
- Usato anche da Inspo/Wishlist (inventario B): le props pubbliche (`count`, `noun`, `nounPlural`, `actions`, `categories`, `activeCategory`, `onCategory`, `renderCategory`, `navLabel`, `navExtra`, `beforeContent`) non devono cambiare forma senza toccare quegli step.
- Conteggio Wardrobe: `App.jsx:688-689`. Con il filtro colori attivo mostra i capi visibili e il nome **"<stagione> match"** al posto di "piece"; senza, il totale dei capi (non quelli filtrati per categoria).
- `<main>`: unico landmark principale; resta tale anche dentro il layout con sidebar.
- Destinazione: layout con classi Tailwind; testo del conteggio semplice.

### 2.2 Pillole di categoria (`PageShell.jsx:62-86`, dati `App.jsx:432-440`)

- Una pillola per categoria **con almeno un capo**, più "All" e la categoria attiva anche se vuota (`App.jsx:432-435`).
- Ogni pillola è un `<button aria-pressed>` con classe `active` (`PageShell.jsx:73-80`). Tastiera: Tab tra le pillole, Invio/Spazio. Nessuna navigazione a frecce.
- Divisore opzionale `dividerBefore` (`PageShell.jsx:72`, `aria-hidden`) usato da Inspo.
- `renderCategory` per etichette personalizzate (usato da Inspo).
- Scegliere una categoria **chiude il capo aperto** (`chooseType`, `App.jsx:437-440`).
- Stato non persistito: un ricaricamento torna ad "All". Sopravvive a un cambio di archivio (vedi 1.1).
- Su telefono la riga scorre in orizzontale con la barra nascosta (`styles.css:734-827`, `::-webkit-scrollbar` a `:814`).
- Destinazione: `ToggleGroup` a selezione singola (o pulsanti `Button` con `aria-pressed`). **Attenzione:** `ToggleGroup` porta il focus roving (una sola tabulazione, poi frecce) e il ruolo `group`. È un cambio di comportamento da tastiera: va accettato in modo esplicito o evitato. La riga deve continuare a scorrere in orizzontale.

### 2.3 Filtro "Matches my colors" (`App.jsx:694-709`)

- Visibile solo con un profilo colore salvato (`colorProfile &&`).
- `<button class="color-filter-btn" aria-pressed>` accodato alle pillole tramite `navExtra`; pallino colorato della stagione (`aria-hidden`); `title` "Show all pieces" / "Show only pieces matching your <stagione>".
- Filtro applicato dopo quello per categoria (`useTypeFilteredItems`, `App.jsx:421-425`; `hooks/useTypeFilteredItems.js:17-29`).
- Non persistito; azzerato al cambio di archivio (`App.jsx:296`).
- CSS `styles.css:787-806`.
- Destinazione: `Toggle` (variante a pillola). Il pallino della stagione resta uno `span` con colore inline.

### 2.4 HotCards (`components/HotCards.jsx:18-82`, card costruite in `App.jsx:352-419`)

- Striscia di card tra intestazione e griglia (`App.jsx:710`), `role="region" aria-label="Wardrobe shortcuts"` (`HotCards.jsx:22`). Non si rende se non ci sono card.
- Card colori (`App.jsx:352-375`): due stati ("Find your colours" con testo; stagione con campioni di colore e `--hot-card-accent`). Apre il quiz.
- Card declutter (`App.jsx:381-419`): tre stati (sbloccata con candidati; sbloccata senza candidati ma con pile, "N pieces set aside"; bloccata con barra `role="progressbar"`, `HotCards.jsx:54-66`, etichetta "N of M days logged"). Assente se non c'è nulla da dire o se `wear` non è ancora caricato (caricamento silenzioso, `App.jsx:142-153`).
- Destinazione: **custom** (regola 3).

### 2.5 Griglia e stati della pagina

- Stato via `PageStatus` (`components/PageStatus.jsx:17-31`, montato a `App.jsx:712-718`): un solo `<p class="status …">` alla volta, priorità errore > caricamento > vuoto. Nessun ruolo ARIA (niente `role="status"`/`alert`).

| Stato | Messaggio | Tipo |
| --- | --- | --- |
| Caricamento | "Loading wardrobe" | P |
| Guardaroba vuoto | "Drop, paste, or add a photo to import your first piece." | P |
| Filtro colori senza risultati (`App.jsx:720-724`, stile inline) | "No pieces match your <stagione> palette." | P |
| Errore di caricamento | testo dell'errore | P |
| **⚠** Errore di un'azione (salvataggio capo `App.jsx:451`, eliminazione `:469`, cambio stato `:546`, chiusura onboarding `:482`) | testo dell'errore, nello **stesso** `<p class="status error">` sopra la griglia, che resta visibile | oggi P, per natura **T** |

  L'errore di un'azione non si cancella da solo: resta finché un cambio di archivio o la manutenzione non azzerano `error` (`App.jsx:286`, `518`, `528`). Convertirlo in toast richiede di **separare** l'errore di caricamento (P) da quello delle azioni (T); oggi sono lo stesso stato e finiscono anche in Overview (`App.jsx:671`). Da decidere in S13 o S26.

- Griglia `<section class="gallery-grid" aria-label="<Categoria> wardrobe items">` (`App.jsx:726-737`). CSS `styles.css:829-1000`; animazione d'ingresso sfalsata `item-in` (`styles.css:992`), disattivata con `prefers-reduced-motion` (`styles.css:2155-2160`).
- Destinazione stati: primitivi di S13 (`Alert`, `Spinner`, eventualmente `Empty`). Griglia: **custom**.

### 2.6 `GalleryItem` (`item-editor.jsx:122-272`)

Resta **custom** (regola 3); qui per le interazioni che il nuovo `ViewerPanel`/Dialog deve rispettare.

- `memo` con `onOpen` stabile (`App.jsx:73-77`): aprire o chiudere un pannello non deve far rirendere la griglia. Chi tocca `openItem` deve mantenerlo stabile.
- È un `<button>` con `aria-pressed={selected}` (`:221`) e `aria-label` "View <nome> — in N looks — showing i of n ways to wear it" (`:220`, `:202`).
- Clic: apre l'item editor passando **l'elemento card** (`event.currentTarget`) e la variante mostrata (`:208-218`). L'elemento serve a `useExpandOrigin` per far crescere il pannello dalla card.
- **Peek delle varianti** (solo con più di una foto):
  - mouse: passaggio del puntatore sulla zona immagine, ritorno alla prima foto quando esce (`:149-152`, `:180-191`);
  - dito: trascinamento orizzontale sulla zona immagine con `setPointerCapture` (`:154-166`); oltre `PEEK_SLOP` = 8px (`gallery-variants.js:99`, `:109-111`) il rilascio **non** apre il pannello (`:211-214`); dopo lo swipe la card resta sulla variante raggiunta;
  - tastiera: frecce sinistra/destra con il focus sulla card (`:193-199`, `:219`);
  - puntini indicatori `aria-hidden` (`:256-262`); `touch-action: pan-y` nel CSS per lo scroll verticale.

---

## 3. Item editor (`item-editor.jsx`)

Step S27 (scheda, righe di dettaglio, barra di salvataggio, menu) e S28 (`TagEditor`, `ColorControl`, foglio "aggiungi un modo di indossarlo"). Dipendono da S21 (`ViewerPanel`) e S23 (`ModelPhotoControls`, `EditableTitle`).

### 3.1 Pannello `ItemViewer` (`item-editor.jsx:835-1317`)

**Non usa `ViewerPanel`**: replica a mano lo stesso markup (`viewer-overlay` › `viewer-entry` › `aside.viewer`, `:1155-1287`) perché serve lo "scossone" per le modifiche non salvate (commento `:864-866`). Usato da `App.jsx:746` e da Inspo (`inspo.jsx:535`, con `deleteLabel` diverso, `:835`, `:1065`).

- **Apertura**: clic su una card della griglia o di Overview (`openItem`). Su desktop cresce dalla card (`useExpandOrigin(entryRef, openedFrom)`, `:866`; classe `viewer-entry--from-card`, `:1167`); su telefono sale dal basso come bottom sheet (`useExpandOrigin` non fa nulla sotto 860px, `hooks/useExpandOrigin.js:40-42`). Si apre sulla variante sbirciata nella card, se esiste ancora (`:852-856`).
- **Chiusura**, tutte attraverso `requestClose` (`:926-929`):
  - pulsante ✕ "Close viewer" sulla foto (`:1143-1145`) → uscita animata 160ms (`useDismiss`, `:924`; `hooks/useDismiss.js:3`, `:26-38`);
  - pressione sullo sfondo (`onPointerDown` solo se il bersaglio è l'overlay, `:1165`; `pointerdown` e non `mousedown` per evitare il mousedown sintetico dopo un tocco, commento `:1161-1164`) → animata;
  - Escape → istantanea (`useViewerKeyboard(requestClose, closeButtonRef)`, `:931`; `hooks/useViewerKeyboard.js:30`; CSS `data-closing="instant"`, `styles.css:1094-1096`);
  - swipe verso il basso su telefono → `requestClose({ instant: true })` (`:937-943`);
  - "Open outfit" da `OutfitsWithItem` → `openOutfit` (`:947-950`);
  - indiretta: eliminazione del capo (`App.jsx:474`), cambio di categoria nella pagina (`App.jsx:439`), cambio di archivio o manutenzione (smontaggio immediato).
- **Guardia sulle modifiche non salvate**: se la bozza differisce dal capo (`changedDraftFields`, `item-sheet.js:28-40`), ogni chiusura (✕, sfondo, Escape, swipe, apertura di un outfit) **non chiude**: imposta `closeBlocked` e fa partire lo scossone `.viewer.shake` (`:914-922`; CSS `styles.css:1182-1190`; con `prefers-reduced-motion` diventa un bordo interno, `styles.css:2186-2189`). La barra di salvataggio mostra "Save or discard before closing".
- **⚠ Swipe con modifiche non salvate**: `useSheetGesture.exit` porta il foglio fuori schermo con la molla **prima** di chiamare `onDismiss` (`hooks/useSheetGesture.js:202-222`). Se `requestClose` rifiuta, nessuno riporta il foglio in posizione: il commento (`:933-936`) dice che "springs back and shakes", ma il codice non sembra farlo. Da verificare a mano su telefono **prima** di S21/S27 e annotare il comportamento reale nel registro problemi. Il punto riguarda anche `ViewerPanel` con `onRequestClose` (Settings, cheat sheet, `PiecePicker`), dove il permesso può essere negato in modo asincrono.
- **Focus**: all'apertura va sul ✕ "Close viewer" (`useViewerKeyboard`, `hooks/useViewerKeyboard.js:32`). **Nessun focus trap** e **nessun ritorno del focus** alla card alla chiusura (il focus finisce su `body`). Un Dialog shadcn restituirebbe il focus alla card: è un miglioramento, ma va dichiarato (la card è memo e resta lo stesso elemento, quindi il ritorno funzionerebbe).
- **ARIA**: `<aside role="dialog" aria-modal="true" aria-label={nome o tipo}>` (`:1168-1175`); l'etichetta segue la bozza del nome mentre si scrive. Overlay `role="presentation"`.
- **`body.viewer-open`**: arriva da `useViewerKeyboard` → `useViewerOpenClass` (`hooks/useViewerKeyboard.js:26`).
- **Gesture** (telefono): `useSheetGesture` con `scrollRef` sul contenitore interno `.item-sheet__scroll` (`:937-943`, `:1176`). Lo swipe parte solo con il contenuto in cima, solo verso il basso e solo con intento verticale (`hooks/useSheetGesture.js:270-272`); `touchmove` non passivo per bloccare il pull-to-refresh (`:113-120`); molla con l'inerzia del dito (`:202-222`, `:310-317`); niente molla con `prefers-reduced-motion` (`:204`, `:311`). Il trascinamento sposta `.viewer-entry`, non `.viewer` (`:141-167`, per il costo di raster con il `<select>` dentro).
- **Bozza e polling**: la bozza si azzera solo se cambiano i campi salvati (`savedFields`, `:893`, `:970-976`), non a ogni nuovo oggetto `item` del polling (`App.jsx:595-610`). La variante selezionata si riallinea se sparisce (`:983-987`).
- **Stati e messaggi del pannello**:

| Stato | Dove | Messaggio | Ruolo | Tipo |
| --- | --- | --- | --- | --- |
| Variante in lavorazione / foto modello in generazione | `:1149-1153`, `StageStatus` `components/ModelPhotoControls.jsx:138-145` | "Making this way to wear it…" / "Generating model photo…" | `status` | P |
| Foto della variante mancante | `:1121` | "Photo not generated yet" | `status` | P |
| Errore della foto modello | `:1222-1224`, `StageError` `ModelPhotoControls.jsx:165-176` | titolo + dettaglio (`readableGenerationError`, `:153-162`) | `alert` | P se viene da `modeledStatus === "error"` (stato del dato); l'avvio fallito (`generateError`, `:902-903`) è per natura T ma usa lo stesso banner |
| Errore di elaborazione della variante | `:1249-1253` | `processingError` o "That way to wear it could not be made." | `alert` | P |
| Variante eliminata | `:1254`, impostato a `:1026` | "“<nome>” deleted." | `status`, `aria-live="polite"` | **T** |
| Errore di un'azione sulle varianti (copertina, eliminazione, "serve almeno un modo") | `:1255`, impostato a `:1011`, `:1047` | testo dell'errore | `alert` | **T** (oggi resta finché non si cambia variante) |
| Errore della preferenza di qualità | `ModelPhotoControls.jsx:87` | testo dell'errore | `alert` | P (errore di campo) |
| Modifiche non salvate | `:1271-1281` | "N unsaved change(s)" / "Save or discard before closing" | `status` dentro `role="region" aria-label="Unsaved changes"` | P |

- **Destinazione**: il guscio segue la decisione di S20/S21. Per passare sopra `ViewerPanel` (o sul primitivo scelto) servono: `onRequestClose` che restituisce `false` **e** fa partire lo scossone; `openedFrom`; `scrollRef` separato per la gesture (oggi `ViewerPanel` passa a `useSheetGesture` solo `sheetRef`, `components/ViewerPanel.jsx:83-97`); Escape istantaneo che passa dalla guardia. Se `ViewerPanel` non può offrirli senza cambiare le sue props, l'item editor resta sul guscio attuale e si annota (regola 2).

### 3.2 Barra degli strumenti e menu ⋯ (`:1126-1147`, `MoreMenu` `:434-488`)

- Pulsante ⋯ `aria-label="More actions" aria-haspopup="menu" aria-expanded` (`:1130-1139`); presente solo se il menu ha voci (`:1128`). Voci calcolate da `itemMenuActions` (`item-sheet.js:52-64`) e `menuEntries` (`:1061-1071`): Regenerate model photo, Use as cover in wardrobe, Delete this way to wear it, Delete from wardrobe (o `deleteLabel`). Gruppi con intestazione (nome della variante, "Item") e separatore `role="separator"` (`:460-461`).
- `role="menu"` con voci `role="menuitem"` (`:443-447`, `:465-470`). All'apertura il focus va alla prima voce abilitata (`:438-440`). Frecce su/giù con riavvolgimento (`moveMenuFocus`, `hooks/usePopover.js:19-27`). Escape chiude **solo il menu** (`stopPropagation`, `:448-454`). Clic fuori chiude (`useDismissOnOutsidePointer`, `:952-953`; `hooks/usePopover.js:7-16`).
- **Conferma in due tocchi** per le voci distruttive: il primo clic trasforma la voce nella propria conferma ("Tap again to delete it", "Tap again to delete the item"), il secondo esegue (`:471-477`). Durante l'azione la voce è disabilitata con spinner (`:470`, `:479`).
- **⚠** Alla chiusura (Escape o clic fuori) il focus **non** torna al pulsante ⋯.
- Il menu si chiude dopo l'azione e anche se fallisce (`:1045-1048`).
- Destinazione: `DropdownMenu` (S27, dopo S23). **Attenzione:** un `DropdownMenuItem` chiude il menu al clic: per la conferma in due tocchi il primo clic non deve chiuderlo (`closeOnClick={false}` o `preventDefault` sul primo), e il menu deve restare aperto durante l'azione in corso. In alternativa la conferma diventa un `AlertDialog`, ma cambierebbe il comportamento (va deciso).

### 3.3 Intestazione: nome e meta (`:1228-1238`)

- `EditableTitle` (`components/EditableTitle.jsx:16-57`): pulsante con `<h2>` e matita; al clic diventa `<input aria-label="Item name">` con il testo selezionato (`:22`). Invio conferma, Escape annulla, entrambi con `stopPropagation` per non chiudere il pannello (`:44-45`); anche la perdita del focus conferma. Il nome finisce **nella bozza**, non viene salvato subito.
- Meta: tipo · "In N outfits" · "Added <data>" (`item-sheet.js:74-81`).
- Destinazione: `Input` per la modalità modifica (S23); il titolo resta un pulsante.

### 3.4 Eroe con foto e generazione (`:1105-1123`, `:1177-1219`)

- Con foto modello: `ModeledHero` (custom, `components/ModeledHero.jsx`) con il ritaglio fluttuante ruotato (`--piece-rotation`, `:909-912`), barra strumenti, stato e `RefineComposer`.
- Senza foto modello: `.item-stage` con il ritaglio e, se possibile, `GenerateButton` "Generate model photo" (`:1202-1217`).
- **Campionamento del colore sulla foto**: con `sampling` attivo, un clic sul ritaglio legge il colore dal canvas (`:1091-1103`); suggerimento "Tap the garment to sample" (`:1120`); all'avvio la foto scorre in vista (`:959-962`, rispetta `prefers-reduced-motion`).
- **⚠ Escape durante il campionamento**: il listener su `document` di `:955-964` annulla il campionamento, ma **non** ferma la propagazione; anche il listener di `useViewerKeyboard` riceve lo stesso Escape e chiama `requestClose`. Senza modifiche non salvate (il campionamento da solo non sporca la bozza) **il pannello si chiude**. Da decidere se preservarlo o correggerlo (Escape che chiude solo il livello più interno, criterio di S20).
- `GenerateButton` (`components/ModelPhotoControls.jsx:41-135`): pulsante principale più selettore di qualità `aria-haspopup="menu"`; menu `role="menu"` con `menuitemradio`/`aria-checked`, focus sulla voce selezionata all'apertura (`:51-53`), frecce, Escape che chiude il menu e riporta il focus al selettore (`:94-103`), clic fuori; "Premium" bloccato senza PROD ("Needs PROD mode", `:107`, `:121`). La scelta resta nel browser state lato server (`modelTier`, `:18-34`; chiave storica `wardrobe:modeled-tier`, `item-sheet.js:10`). Destinazione S23: `Button` + `DropdownMenu` con `DropdownMenuRadioGroup`.
- `RefineComposer` (`ModelPhotoControls.jsx:211-311`), aperto da ⋯ › Regenerate (`:1031-1034`): sempre montato, `inert` e `aria-hidden` da chiuso; cresce dal chip d'origine (qui nessuno: sale dal centro in basso, commento `:1182-1183`); all'apertura il focus va al campo (`:243`), alla chiusura torna al chip se c'era (`:247-249`); Escape lo chiude solo se non è occupato (`:262-267`); Invio genera (`:286-291`). `role="group" aria-label="Refine model photo"`. Destinazione: animazione **custom** (firma); controlli interni `Input` + `Button` in S23.

### 3.5 Modi di indossarlo (`VariantStrip`, `:495-548`)

- `<section aria-label="Ways to wear it">`, tessere con miniatura e didascalia. Con una sola variante la tessera non è un controllo (`:522`). Con più varianti: `<button aria-pressed>` con `aria-label` "nome, cover, being made" (`:526-536`); stella sulla copertina; spinner se in lavorazione.
- Tessera "Add" `aria-label="Add a way to wear it"` (`:539-544`) solo con `showModeledPhoto`.
- Scegliere una variante chiude il composer e azzera errore e avviso (`:989-994`).
- Destinazione: tessere **custom** (immagini); eventualmente `ToggleGroup` per la semantica, con le stesse cautele sul focus roving di 2.2.

### 3.6 Righe di dettaglio (`ItemDetails`, `:564-660`)

- `<section class="detail-rows" aria-label="Details">`; una sola riga aperta alla volta (`:565-566`).
- **Category**: `<select>` nativo travestito da riga (`:576-586`). Il commento (`:574-575`) chiede esplicitamente il selettore nativo su telefono. Destinazione: **`native-select`** (rischio noto 8 del piano).
- **Colors**: riga `aria-expanded aria-controls="item-colors-editor"` (`:588-604`); resta aperta finché si campiona (`:569`); clic durante il campionamento lo annulla (`:594`). Contiene due `ColorControl` (S28) e il messaggio `aria-live="polite"` del campionamento (`:630-634`): "Tap the garment in the photo to sample the <primary/secondary> color." / "Sampled #xxxxxx as the … color." / "That spot is transparent—try directly on the garment." (P, accanto al campo).
- **Tags**: riga `aria-expanded aria-controls="item-tags-editor"` (`:638-657`) che apre `TagEditor`.
- Destinazione: righe come `Button` (ghost, a tutta larghezza) con `aria-expanded`; il set di S09 **non** comprende `Collapsible`: o si aggiunge o si tiene il pulsante con `aria-expanded`.

### 3.7 `ColorControl` (`:317-375`) e `TagEditor` (`:274-315`), step S28

- `ColorControl` facoltativo e vuoto: testo "No distinct secondary color detected." + "Add secondary color" (`:318-329`). Altrimenti: `<input type="color">` nativo con `aria-label` (`:338-343`), campioni suggeriti come pulsanti `aria-label="Use #… as …"` con stato `active` (`:353-365`), pulsante "Pick … from image" / "Cancel picking" (`:366-372`), "Remove" per il secondario (`:335`). Destinazione: `Button`/`Toggle` per i comandi; `input type="color"` **resta nativo** (shadcn non ha un equivalente).
- `TagEditor`: tag rimovibili (`aria-label="Remove <tag>"`, `:290`), campo `aria-label="Add detail tag"` con Invio e virgola che aggiungono (`:300-305`), duplicati ignorati senza dirlo (`:279`), pulsante + disabilitato a campo vuoto (`:309`). Destinazione: `Badge` + `Input` + `Button` (icona).

### 3.8 Outfit con il capo (`OutfitsWithItem`, `:380-415`)

- Solo se ce n'è almeno uno; pulsanti `aria-label="Open outfit: <nome>"` con foto modello o i primi tre pezzi. Passa dalla guardia delle modifiche non salvate (`:947-950`).
- Destinazione: card **custom** (immagini) con `Button` come contenitore cliccabile.

### 3.9 Barra di salvataggio (`:1271-1281`)

- Compare solo con modifiche (`isDirty`); classe `is-blocked` dopo un tentativo di chiusura. "Discard" ripristina la bozza (`:1073-1077`), "Save" chiama `onSave` (`:1079-1083`) senza attendere né mostrare uno stato di salvataggio; un errore arriva dalla shell (2.5).
- Animazione d'ingresso disattivata con `prefers-reduced-motion` (`styles.css:3082-3088`). CSS `styles.css:2919-2961`.
- Destinazione: contenitore Tailwind + `Button` (default e ghost).

### 3.10 Foglio "Add a way to wear it" (`AddVariantSheet`, `:667-833`), step S28

- **Apertura**: tessera "Add" (`:1245`). È un **fratello** dell'item editor nel portale, non un figlio (`:1289-1316`): così i trascinamenti dentro il foglio non arrivano allo swipe dell'item editor attraverso l'albero React. Qualunque primitivo lo sostituisca deve conservare questa separazione o disattivare lo swipe del pannello sotto.
- **Aspetto**: bottom sheet su telefono con maniglia (`:750`), dialog centrato sopra 860px (`styles.css:3070-3080`). `z-index: 60` (`styles.css:2966`). Animazioni `add-sheet-in` / `popover-in`, disattivate con `prefers-reduced-motion` (`styles.css:3082-3088`). **Nessuna** uscita animata e **nessuna** gesture di trascinamento: la maniglia è solo decorativa.
- **Chiusura**: ✕ `aria-label="Close"` (`:756`), pressione sullo sfondo (`:735`), Escape sul dialog con `stopPropagation` (non chiude l'item editor, `:743-748`), creazione riuscita (`:1301-1305`). Durante l'invio (`busy`) sfondo ed Escape non chiudono e il ✕ è disabilitato.
- **Focus**: all'apertura sul dialog stesso (`tabIndex={-1}`, `:682-684`), di proposito, per non aprire la tastiera del telefono. **Nessun focus trap** (Tab esce verso l'item editor sotto) e **nessun ritorno del focus** alla tessera "Add".
- **ARIA**: `role="dialog" aria-modal="true" aria-labelledby="add-variant-title"` (`:736-742`); metodo come `role="group" aria-label="How to make it"` con pulsanti `aria-pressed` (`:761-776`).
- **Contenuto**: scelta del metodo (Describe it / Use a photo); per la foto un `<input type="file" hidden>` attivato da un pulsante con anteprima (`:778-795`); campi Name e Detail con testo d'aiuto (`:797-807`); costo stimato (`:811-816`); `GenerateButton` a tutta larghezza (`:818-829`). Invio abilitato solo con foto o con nome/descrizione, e con il browser state pronto (`:678`).
- **Messaggi**: errore di lettura del file o dell'invio, `<p class="status error" role="alert">` (`:809`), P (errore del modulo).
- Destinazione: `Dialog` su desktop e `Drawer` (o `Sheet` in basso) su telefono secondo S20; `ToggleGroup`/`RadioGroup` per il metodo; `Field` + `Label` + `Input`; `Button` per il file. Il focus iniziale sul contenitore va mantenuto su telefono (i Dialog shadcn mettono il focus sul primo campo di default: va impostato `initialFocus`).

---

## 4. Declutter (`declutter.jsx`, `declutter.css`)

Step S37. Montato a `App.jsx:754-763`.

- **Guscio**: `ViewerPanel` con `title="Declutter"`, `ariaLabel="Declutter your wardrobe"`, `entryClassName="declutter-entry"` (`declutter.jsx:251-257`). Nessun `openedFrom`: entra dal bordo destro su desktop (dalla HotCard non c'è crescita), sale dal basso su telefono.
- **Apertura**: HotCard declutter (`App.jsx:393`, `402`, `417`).
- **Chiusura**: ✕ di `ViewerPanel` (animata), sfondo (animata), swipe su telefono (default `swipeToClose`), Escape tramite `useViewerKeyboard(onClose, closeRef)` (`declutter.jsx:214`) che chiama **direttamente** `onClose` di `App` (smontaggio istantaneo, senza passare da `useDismiss`), "Go to outfits" (`App.jsx:761`), cambio di archivio o manutenzione.
- **Focus**: all'apertura sul ✕ (`closeRef`). Nessun focus trap, nessun ritorno del focus alla HotCard.
- **Schede** Review / Piles (`declutter.jsx:263-272`): visibili solo se ci sono pile o il profilo è sbloccato. `role="tablist"` con `role="tab" aria-selected`, ma **senza** `tabpanel`, `aria-controls` né frecce. Contatore della pila nella scheda. Destinazione: `Tabs` (porta `tabpanel` e frecce: un miglioramento da dichiarare).
- **Review, stato bloccato** (`LockedState`, `:46-98`): frase d'apertura, barra `role="progressbar"` con `aria-valuenow/min/max` e `aria-label` "N of M days logged" (`:56-68`), suggerimento, `Button` "Go to outfits" (`:78-80`), anteprima "Never styled" (fino a 8 pezzi). Destinazione: `Progress`, `Button`.
- **Review, sbloccato** (`TriageDeck`, `:101-144`): un candidato alla volta (immagine, nome, motivo), "N pieces to review", tre `Button` Keep / Sell / Donate (`:130-140`), disabilitati mentre si salva un "Keep" o finché il browser state non è pronto (`:276`). Keep scrive nel browser state lato server (`declutterKeptIds`, `:222-236`); Sell/Donate spostano il capo in una pila (`App.jsx:537-573`, aggiornamento ottimistico del mazzo). **Nessuna gesture di swipe** sul mazzo del declutter (il mazzo con `useDeckGesture` è quello dei suggerimenti, inventario B). Vuoto: "Nothing is going unworn." (P).
- **Piles** (`Pile`, `:146-199`): "To sell" e "To give away"; vuote: "Nothing here yet." (P). Per pila: `Button` "Export" che scarica `<titolo>-pile.json` (`:163-177`). Per capo: copia del testo d'annuncio negli appunti (`aria-label="Copy listing text for <nome>"`, `title`; l'icona diventa ✓ per 1,6 s, `:149-155`, `:188-190`) e rimessa nel guardaroba (`aria-label="Put <nome> back in the wardrobe"`, `:191-193`). Se gli appunti sono bloccati non succede nulla (`:154`). Destinazione: `Button` icona + `Tooltip` al posto di `title`; elenco con classi Tailwind.
- **Messaggi**:

| Messaggio | Dove | Ruolo | Tipo |
| --- | --- | --- | --- |
| Errore di salvataggio di Keep o errore del browser state | `:259` | `alert` | Keep fallito: **T**; errore del browser state: P |
| "Syncing your saved decisions…" | `:260` | nessuno | P |
| "Loading…" (profilo d'uso non ancora arrivato) | `:261` | nessuno | P |
| ✓ dopo la copia (solo icona, 1,6 s) | `:189` | nessuno (nessun annuncio al lettore di schermo) | **T**: candidato a toast "Copied" solo se si accetta un testo nuovo; i testi non devono cambiare, quindi più probabilmente resta l'icona |
| Errore di Sell/Donate/rimessa | arriva alla shell (`App.jsx:546`) | vedi 2.5 | **T** |

- Destinazione complessiva: contenuto con `Tabs`, `Progress`, `Button`, `Tooltip`, `Alert`; guscio da S21.

---

## 5. Profilo colore (`color-profile.jsx`, `color-profile.css`)

Step S38. Montato a `App.jsx:747-753`.

- **Guscio**: `ViewerPanel` (`color-profile.jsx:867-876`) con `ariaLabel="My colours"` fisso e titolo che cambia con la modalità (`:857-864`): nessun titolo in "result" (il titolo è dentro il contenuto, `<h2 class="color-season-title">` `:948`), "Drape test", "Pick your season", altrimenti "My colours". Classe `is-wide` sul contenitore nel drape test (`:872`), `has-modeled-image` in "result".
- **Apertura**: HotCard colori (`App.jsx:362`, `373`), Overview (`App.jsx:679`). Si apre su "result" se c'è un profilo, altrimenti su "checking" (`:654`).
- **Chiusura**: ✕ (animata), sfondo (animata), swipe su telefono, Escape tramite `useViewerKeyboard(onClose, closeButtonRef)` (`:652`, istantanea), "Cancel" nei `PanelActions` (`:928`, `:1061`, chiama `onClose` direttamente, **senza** uscita animata), salvataggio riuscito (`App.jsx:751`), cambio di archivio o manutenzione. **Nessuna guardia** sulle modifiche non salvate (palette, stagione o genere cambiati vanno persi alla chiusura); Escape chiude anche durante un salvataggio.
- **Focus**: all'apertura sul ✕. Nessun focus trap, nessun ritorno del focus.
- **Modalità** (`mode`):
  - `checking` / `analyzing` (`:898-905`): "Reading your colouring" con impulso animato. P. Se esiste una foto di riferimento parte da sola l'analisi (`:707-718`).
  - `quiz` (`:906-934`): banner d'errore (`:908-912`, P), "Six questions… N of 6 answered." (P), sei `QuizStep` (`:169-187`: `<fieldset>` con `<legend>` e pulsanti con classe `active`). **⚠ I pulsanti delle risposte non hanno `aria-pressed`**: la scelta è solo visiva. Risposte complete → passa da sola a "result" (`:783-789`). `PanelActions` Cancel/Save.
  - `result` (`:936-1069`): `ModeledHero` con l'immagine della stagione; selettore Man/Woman (`:951-972`) con **⚠ `role="radiogroup"` ma figli `<button aria-pressed>`** (semantica incoerente); descrizione; `PaletteSection`; pulsante "Still an open question / Try the drape test" (`:983-997`); "Your colouring" con le tinte rilevate (`:999-1032`); azioni secondarie Drape test, Change photo (`<input type="file" hidden>`, carica subito la foto del volto sul server anche se poi si annulla, `:746-778`), I know my season, Take the quiz (`:1036-1058`); `PanelActions` Cancel/Save (`:1060-1067`).
  - `drapes` (`DrapeTest`, `:238-481`): caricamento "Hanging the fabrics…" (P); errore o assenza della foto (`:312-321`, P); due o quattro ritratti come pulsanti `aria-pressed` (`:336-353`); tessuti `role="group" aria-label="Swap fabric"` con pulsanti `aria-pressed` (`:364-392`); "Second opinion" AI (`:431-449`, spinner "Reading your skin…"); verdetto; "Compare something else" con `aria-expanded` (`:452-472`); "Back to my colours". La scelta **non** viene salvata finché non si preme Save (`:801-817`).
  - `certified` (`CertifiedSeasonPicker`, `:490-541`): griglia di stagioni per famiglia, ogni card è un pulsante; "Back".
- **`PaletteSection`** (`:548-646`): "Edit"/"Done" con `aria-expanded` (`:584-594`); in modifica, ✕ su ogni campione (`aria-label="Remove #…"`), "Add colours from a photo" (file nascosto, `:612-620`), candidati "Tap to add:" (`aria-label="Add #…"`). Vuota: "No colours yet." (P). Errore di estrazione (`:622`, P).
- **Messaggi**:

| Messaggio | Dove | Ruolo | Tipo |
| --- | --- | --- | --- |
| "Syncing saved preferences…" / "Saved preferences could not sync: …" | `:877-886` | `status` / `alert` | P |
| Errore dell'analisi (quiz) | `:908-912` | nessuno | P |
| Errore di salvataggio o di cambio foto (result) | `:944` | nessuno | Salvataggio fallito: **T**; analisi fallita dopo il cambio foto: P |
| Errore del drape test / second opinion | `:315`, `:405` | nessuno | caricamento: P; second opinion fallito: **T** |
| Errore di estrazione della palette | `:622` | nessuno | P (errore di campo) |
| Stati di lavoro ("Saving…", "Reading photo…", "Reading your skin…") | `:932`, `:618`, `:440` | nessuno | P (etichette dei pulsanti) |

  Nessun messaggio d'errore di questa superficie ha `role="alert"` tranne quello di sincronizzazione.
- **Destinazione**: `ToggleGroup` a selezione singola o `RadioGroup` per le risposte del quiz, per Man/Woman e per i tessuti (risolve le due incoerenze ARIA, da dichiarare come miglioramento); `Button` per azioni e card; `Alert` per gli errori; `Spinner` per gli stati di lavoro; il disclosure "Compare something else" come `Button` con `aria-expanded` (o `Collapsible`, non nel set di S09). Ritratti con il tessuto in SVG (`DrapePortrait`, `:194-228`), `ModeledHero` e strisce di colore restano **custom**. `PanelActions` (`components/PanelActions.jsx:22-61`) diventa una riga di `Button`.

---

## 6. Hook di `src/hooks` (chi li usa in quest'area e cosa vincolano)

| Hook | Dove | Usato qui da | Vincolo per la migrazione |
| --- | --- | --- | --- |
| `useIsPhone` | `hooks/useIsPhone.js:5` (`PHONE_QUERY = "(max-width: 860px)"`), `:17-32` | `ViewerPanel`, `ItemViewer` | Unico punto JS ufficiale del punto di rottura. **Ma** `useExpandOrigin.js:40` e `MobileHeader.jsx:16` hanno 860 scritto a mano: allineare a `PHONE_QUERY` in S08/S11 o annotarlo. |
| `useViewerOpenClass` | `hooks/useViewerOpenClass.js:15-27` | `ViewerPanel` (`:57`), `useViewerKeyboard` | Contatore condiviso di `body.viewer-open`: blocco dello scroll e scala della pagina su telefono. Se un Dialog shadcn blocca lo scroll per conto suo, i due meccanismi non devono litigare (doppio `overflow: hidden` o compensazione della barra di scorrimento). |
| `useViewerKeyboard` | `hooks/useViewerKeyboard.js:25-35` | `ItemViewer`, `DeclutterPanel`, `ColorProfileModal` | Escape su `document` → `onClose({ instant: true })`; focus su `closeRef` al montaggio. Gli Escape interni si fermano solo con `stopPropagation` su elementi con il focus dentro (menu, `EditableTitle`, composer, foglio aggiungi). |
| `useDismiss` | `hooks/useDismiss.js:3` (160ms), `:20-41` | `ViewerPanel`, `ItemViewer` | `data-closing="true"` (animata) o `"instant"`; ignora le chiamate successive mentre esce. |
| `useExpandOrigin` | `hooks/useExpandOrigin.js:35-71` | `ViewerPanel`, `ItemViewer` | Misura card e pannello nello stesso frame **dopo** il reflow di `body.viewer-open`; scrive `--card-x/--card-y`; ricalcola al resize; solo sopra 860px. CSS `styles.css:1063-1080`. |
| `useSheetGesture` | `hooks/useSheetGesture.js:81-330` | `ViewerPanel`, `ItemViewer` | Zona morta 6px, blocco d'asse deciso una volta, solo verso il basso, solo con lo scroller in cima salvo maniglia `[data-sheet-grab]` (`:239-240`), `handleOnly`, `touchmove` non passivo su `document`, molle `SPRING_HOME`/`SPRING_EXIT`, oscuramento dello sfondo con una Web Animation sul `::before`. Vedi il ⚠ di 3.1 sulla chiusura negata. |
| `useChromeScroll` | `hooks/useChromeScroll.js:29-68` | `App.jsx:58-60` | Scrive `data-compact` sulla BottomNav (soglie 40px e ±2px) e `data-hidden` sulle azioni (soglia 60px, zona morta 6px). Gira anche su desktop, dove il CSS lo ignora. Il ref `topActionsRef` deve continuare a puntare alla riga di azioni dopo S12. |
| `usePopover` | `hooks/usePopover.js:7-27` | `MoreMenu`, `GenerateButton` | Clic fuori e frecce nei menu. Da rimuovere in S39 solo se davvero libero. |
| `useTypeFilteredItems` | `hooks/useTypeFilteredItems.js:17-29` | `App.jsx:425` | Logica pura, nessun impatto UI. |
| `useGlassSurface`, `useGlassRefraction` | `hooks/useGlassSurface.js:47-109`, `hooks/useGlassRefraction.js` | `BottomNav` | Custom (regola 3). |
| `usePopoverOrigin` | `hooks/usePopoverOrigin.js:51-116` | Import, Mirror (inventario C) | Non usato in quest'area. |
| `useDeckGesture`, `useWornToday` | `hooks/useDeckGesture.js`, `hooks/useWornToday.js` | Suggerimenti, Overview (inventario B) | Non usati in quest'area. |

## 7. `ViewerPanel` (`components/ViewerPanel.jsx:36-176`), per le superfici di quest'area

Riassunto del contratto che S20/S21 devono conservare (le props non cambiano, piano S21). Qui lo usano `DeclutterPanel` e `ColorProfileModal`; l'item editor ne replica il markup.

- Portale su `document.body` (`:175`); overlay `role="presentation"` con chiusura su `pointerdown` dello sfondo (`:126-137`); `aside role="dialog" aria-modal="true" aria-label={ariaLabel ?? title}` (`:143-150`); ✕ `aria-label="Close"` con `closeRef` e `closeDisabled` (`:152-161`); titolo `<h2>` opzionale (`:163-167`).
- **Escape non è gestito da `ViewerPanel`**: lo aggiunge chi lo usa con `useViewerKeyboard`. Così Escape chiama l'`onClose` del chiamante e **salta** sia `useDismiss` sia `onRequestClose`. Per Declutter e Profilo colore, che non hanno `onRequestClose`, il risultato è uno smontaggio istantaneo; con un primitivo Dialog che gestisce Escape da sé bisogna evitare di chiudere due volte.
- Permesso di chiusura asincrono `onRequestClose` (`:70-82`), `swipeToClose`, `swipeHandleOnly`, `focusTrap` opzionale con ritorno del focus (`:99-123`; qui non usato da nessuna delle due superfici).
- Varianti visive per classe: `entryClassName` (larghezze `declutter-entry`, `color-quiz-entry`, `is-wide`), `panelClassName` (`has-modeled-image`, `color-viewer-panel`).
- CSS: drawer a destra su desktop (`styles.css:1012-1050`, larghezza `clamp(390px, 34vw, 520px)`), crescita dalla card (`:1063-1080`), uscita istantanea (`:1094-1096`), bottom sheet su telefono (`styles.css:2051-2100` e `mobile-chrome.css:357-412`, con tre `!important` a `:376`, `:387`, `:388`), nessuna animazione con `prefers-reduced-motion` (`styles.css:2155`, `:2183-2184`).

---

## 8. Punti critici

1. **Item editor fuori da `ViewerPanel`** (3.1). Per portarlo sul guscio di S21 servono un rifiuto di chiusura che faccia partire lo scossone, uno `scrollRef` distinto per la gesture e l'Escape istantaneo che passa dalla guardia. Se le props di `ViewerPanel` non bastano, l'item editor resta sul guscio a mano e si annota. Va deciso in S20, non in S27.
2. **⚠ Swipe con chiusura negata** (3.1, `useSheetGesture.js:202-222`). Il foglio esce dallo schermo prima di chiedere il permesso; se il permesso è negato (modifiche non salvate nell'item editor, `onRequestClose` asincrono di Settings) sembra restare fuori schermo con lo sfondo attivo. Da verificare su un telefono prima di S20 e da scrivere nel registro problemi: è proprio il criterio "resistenza e rilascio" della prova di S20.
3. **⚠ Escape durante il campionamento del colore** (3.4, `item-editor.jsx:955-964`). Annulla il campionamento **e** chiude il pannello. Contraddice il criterio di S20 "Escape chiude solo il livello più interno": serve una scelta esplicita (preservare o correggere).
4. **Errore condiviso tra caricamento e azioni** (1.1, 2.5). Gli errori di salvataggio, eliminazione e declutter finiscono nello stesso stato dell'errore di caricamento e restano in pagina a tempo indeterminato. Per fare toast solo di quelli transitori (S25) bisogna prima dividere lo stato in `App.jsx`: è uno step seriale, va assegnato a S13 o S26.
5. **Menu ⋯ con conferma in due tocchi** (3.2). Un `DropdownMenu` shadcn chiude il menu al primo clic: va configurato per non chiudere sulla prima pressione e durante l'azione, altrimenti la protezione dalle eliminazioni accidentali sparisce.
6. **Focus**: nessuna delle superfici di quest'area ha focus trap né restituisce il focus all'elemento che l'ha aperta (card, HotCard, ⋯, tessera "Add"). I primitivi shadcn lo fanno di default: è un miglioramento, ma cambia il comportamento e va dichiarato nel rapporto di S21/S27. Il foglio "aggiungi" deve tenere il focus sul contenitore (niente tastiera su telefono), quindi il focus iniziale va impostato a mano.
7. **Focus roving di `ToggleGroup`/`Tabs`** (2.2, 3.5, 4, 5). Pillole di categoria, varianti, risposte del quiz e schede del declutter oggi si attraversano con Tab, una per una. `ToggleGroup` e `Tabs` passano a una sola tabulazione più le frecce. Va scelto superficie per superficie: per le schede del declutter è il comportamento corretto; per le pillole è un cambio da accettare o evitare.
8. **Semantica ARIA già incoerente** (5): risposte del quiz senza `aria-pressed`, Man/Woman con `role="radiogroup"` e figli `aria-pressed`, schede del declutter senza `tabpanel`, `PageStatus` senza ruolo live, badge Gemini solo nel `title`. La migrazione le corregge quasi da sola; vanno elencate come miglioramenti, non come scarti.
9. **Rimontaggio con `key={archiveGeneration}`** (1.1). Si rimontano tutti i figli della shell, **compreso `SettingsModal`**, nonostante sia "sempre montato" per i controller di Drive e R2 (inventario C). La sidebar di S11 e il suo provider vanno fuori dall'elemento con la chiave; lo stato di `App` (vista, categoria) sopravvive già oggi.
10. **Punto di rottura scritto a mano tre volte** (`useIsPhone.js:5`, `useExpandOrigin.js:40`, `MobileHeader.jsx:16`) più il CSS. Allinearli a `PHONE_QUERY` quando S08/S11 fissano 860px anche per shadcn.
11. **`<select>` e `input type="color"` nativi** (3.6, 3.7). La categoria deve restare `native-select` (selettore del sistema su telefono, richiesto nel codice); il colore non ha equivalente shadcn e resta nativo.
12. **Foglio "aggiungi" fratello e non figlio** (3.10). Se diventa un Dialog/Drawer annidato nell'item editor, gli eventi di puntatore risalgono l'albero React fino allo swipe del pannello sotto. O resta un portale fratello, o lo swipe dell'item editor si spegne mentre è aperto.
13. **Classe `has-selection` morta** (`App.jsx:615`) e doppia definizione di `.sheet-menu` (`styles.css:2502` e `:2560`): da pulire in S39, non prima.

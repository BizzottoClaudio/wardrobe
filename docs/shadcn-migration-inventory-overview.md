# Inventario B: Overview, outfit, suggerimenti, cheat sheet, PiecePicker, Inspo

Step S02 del [piano di migrazione](shadcn-migration-plan.md). Scritto su `feat/shadcn-migration` a `3361956`, senza modifiche al codice. È il metro di giudizio degli step S22, S23, S31–S36 (e, per le parti condivise, S21 e S25).

Per ogni superficie: apertura e chiusura, tastiera ed Escape, focus, gesture, stati, link diretti e `sessionStorage`, ruoli ARIA, messaggi (**T** = transitorio, candidato a toast; **P** = persistente, resta in pagina) e componente shadcn di destinazione. I riferimenti sono `file:riga` relativi a `src/`.

## Fatti che valgono per tutta l'area

- **Link diretti e `sessionStorage`: nessuno.** Nessuna superficie di quest'area legge parametri dell'URL né chiavi di `sessionStorage`: le uniche sono in `App.jsx:172-213`, `onboarding.jsx` e `cloudflare-r2-storage.js` (inventario C). Dopo un ricaricamento non si riapre nulla: la vista torna a Wardrobe (`App.jsx:53`), la sezione di Overview a Outfits (`App.jsx:95-97`).
- **Stato che sopravvive al ricaricamento**, salvato sul server tramite `browser-state.js` (`/api/browser-state`, con migrazione delle vecchie chiavi `localStorage` in `browser-state.js:4-13`): qualità della foto scelta (`modelTier`, `ModelPhotoControls.jsx:18-34`), nudge chiusi (`dismissedNudges`, `outfits.jsx:441-454`), outfit indossati oggi (`wornToday`, `hooks/useWornToday.js`).
- **Collegamenti interni** (non URL): "in N looks" nella scheda di un capo apre Overview › Outfits sull'outfit (`App.jsx:341-346` → `openOutfitId`, consumato in `outfits.jsx:534-539`, senza `openedFrom`); Declutter → "vai agli outfit" (`App.jsx:761`).
- **Manutenzione dell'archivio**: Overview e Inspo non vengono montate finché l'archivio non è pronto; al loro posto c'è il `PageStatus` di `App.jsx:658-664` (P). A ogni cambio di archivio `.app-shell` si rimonta (`App.jsx:615`): selezioni, editor aperti e bozze si perdono, per scelta (`outfits.jsx:508-512`).
- **Gusci dei pannelli.** Tutte le finestre dell'area passano da `ViewerPanel` (rischio 1 del piano, S20/S21):
  - portale su `body` (`components/ViewerPanel.jsx:175`), `role="dialog"` e `aria-modal="true"` con `aria-label` (`:146-148`);
  - X di chiusura con `aria-label="Close"` (`:152-161`); clic fuori con `pointerdown` (`:136`);
  - chiusura animata di 160 ms (`hooks/useDismiss.js:3,26-38`), preceduta dal permesso asincrono `onRequestClose` (`:70-82`);
  - su telefono bottom sheet trascinabile (`:83-97`), con `swipeToClose`, `swipeHandleOnly` e `closeDisabled`;
  - focus trap con ripristino del focus solo se `focusTrap` (`:99-123`);
  - la classe `body.viewer-open`, gestita con un contatore (`hooks/useViewerOpenClass.js:15-25`).

  **`ViewerPanel` non gestisce Escape.** Lo fanno i chiamanti, in modi diversi (tabella sotto).
- **`useViewerKeyboard`** (`hooks/useViewerKeyboard.js:28-34`): mette il focus sulla X al montaggio e chiude con Escape chiamando `onClose({ instant: true })` **direttamente**. I chiamanti di quest'area passano un setter di stato, quindi con Escape il pannello sparisce subito, senza animazione e senza passare da `onRequestClose`.

### Mappa di Escape (va riprodotta esattamente)

| Ascoltatore | Dove | Fase | Effetto |
| --- | --- | --- | --- |
| `useViewerKeyboard` | `hooks/useViewerKeyboard.js:30` | `document`, bubble | Chiude subito OutfitViewer (`outfits.jsx:293`), SuggestionPanel (`suggestions.jsx:153`), InspoImporter (`inspo.jsx:38`), PinViewer (`inspo.jsx:234`). |
| `EditableTitle` | `components/EditableTitle.jsx:40-46` | React `onKeyDown` + `stopPropagation` | Annulla la rinomina senza chiudere il pannello. Anche Invio si ferma lì. |
| Menu qualità di `GenerateButton` | `components/ModelPhotoControls.jsx:94-103` | React `onKeyDown` sul `role="menu"` + `stopPropagation` | Chiude solo il menu, focus sul caret. |
| `RefineComposer` | `components/ModelPhotoControls.jsx:262-267` | React + `stopPropagation`, **solo se non busy** | Chiude il composer. Se è busy, Escape prosegue e chiude tutto l'OutfitViewer. |
| Cassetto selezione Pieces (telefono) | `overview-pieces.jsx:207-218` | `window`, bubble, senza `stopPropagation` | Richiude il cassetto e rimette il focus sul toggle. |
| `PiecePicker` | `components/PiecePicker.jsx:188-199` | `window`, **capture** + `stopImmediatePropagation` | Con la conferma aperta = "Keep picking"; altrimenti `requestClose`. Il pannello sotto (editor cheat sheet) non riceve il tasto. |
| `CheatSheetEditor` | `cheat-sheets.jsx:504-524` | `document`, **capture**; ignora i target dentro `[role="menu"]` | In ordine: chiude l'anteprima a schermo intero; se busy non fa nulla; annulla la conferma di eliminazione; annulla la conferma di chiusura; altrimenti `requestClose`. |
| `FullscreenCheatSheetViewer` | `cheat-sheets.jsx:178-187` | `document`, capture + `stopImmediatePropagation` | Chiude l'anteprima. Dentro l'editor vince il listener dell'editor (registrato prima), che gestisce l'anteprima da sé. |
| Frecce del mazzo | `suggestions.jsx:314-326` | `document` | ← passa, → salva, `z` annulla il passaggio (ignora input e textarea, e i tasti con modificatori). |

---

## 1. Overview: pagina e schede di sezione (`overview.jsx`)

- **Apertura**: vista `overview` da `.app-view-switch` (`App.jsx:623`), da `BottomNav` (`App.jsx:744`) o dai collegamenti interni sopra. La sezione attiva vive in `App` (`App.jsx:97`) e torna a "outfits" quando si lascia la vista o cambia l'archivio (`App.jsx:118-123`).
- **Sezioni**: Outfits e Pieces si smontano quando non sono attive. `CheatSheetsArea` resta sempre montata con il flag `active`, così un editor aperto e la sua bozza sopravvivono al cambio di sezione (`overview.jsx:13-16,106`). Salvare un cheat sheet riporta alla sezione "sheets" (`:106`). Uscire da una sezione diversa da Pieces azzera il conteggio della selezione (`:37-39`), che in `App` nasconde la riga di azioni su telefono (`data-overview-selection`, `App.jsx:631`).
- **Tastiera**: tablist con attivazione automatica. ←/→ con giro, Home ed End selezionano e mettono a fuoco (`:42-54`); tabindex mobile (`:71`).
- **Focus**: dopo una freccia va sul tab nuovo (`document.getElementById`, `:53`).
- **Gesture**: nessuna.
- **ARIA**: `role="tablist"` con `aria-label="Overview sections"` (`:60`); ogni tab ha `id="overview-tab-{id}"`, `aria-selected` e `aria-controls="overview-panel"` (`:64-73`); un solo `role="tabpanel"` con `aria-labelledby` dinamico (`:82`). Su telefono l'`h1` è nascosto (`overview.css:290`).
- **Messaggi**: nessuno proprio.
- **Destinazione**: `Tabs` controllato (`value={section}`) con `TabsList`/`TabsTrigger`. Va verificato che l'attivazione con le frecce sia automatica come oggi. Il pannello unico va conservato, oppure si usa un `TabsContent` sempre montato per i cheat sheet: CheatSheetsArea non deve smontarsi. **S32.**

## 2. Overview › Pieces (`overview-pieces.jsx`)

### 2a. Barra di ricerca, filtro e griglia

- **Apertura e chiusura**: montata solo con la sezione Pieces; ricerca, faccetta e selezione si azzerano quando la si lascia (`:164-166`). La selezione perde i capi spariti da `items` (`:191-197`).
- **Elementi**:
  - ricerca `type="search"` con label `sr-only` (`:280-291`) e pulsante "Clear search" (`:292`);
  - pillola del filtro attivo con rimozione (`:294-300`);
  - avviso dei selezionati nascosti dai filtri (`:301`);
  - sezioni con `h3` e conteggio (`:314-321`);
  - chip di evidenza a interruttore (`:322-338`, `toggleFacet` `:220-226`);
  - per ogni card una checkbox sovrapposta (`:347-359`) e `GalleryItem` che apre la scheda del capo in `App` (`:360-365`, `App.jsx:746`, inventario A).
- **Tastiera**: nativa. Nessuna scorciatoia.
- **Focus**: nessuna gestione esplicita.
- **Gesture**: nessuna sulla griglia.
- **Stati**: `PageStatus` per caricamento, errore e archivio vuoto (`:306`, **P**); nessun risultato con "Clear search and filters" (`:307-312`, **P**).
- **ARIA**: `role="search"` (`:280`); chip con `aria-pressed` (`:332`); gruppi con `aria-label` (`:323,340`); checkbox con `aria-label="Select …"` (`:351`); selezionati nascosti con `aria-live="polite"` (`:301`, **P**).
- **Destinazione**: `Input` (o `InputGroup` con icona e pulsante di cancellazione); `Toggle` o `Badge` interattivo per le evidenze; `Badge` più `Button` ghost per il filtro attivo; `Checkbox` sopra `GalleryItem`, che resta personalizzato (regola 3). **S32.**

### 2b. Pannello selezione desktop (`:374-383`)

- **Apertura**: compare con almeno un capo selezionato. Si chiude con "Clear selection" (`:378`), che svuota la selezione. Sotto 860px è nascosto da CSS (`overview.css:300`).
- **Focus e tastiera**: nessuna gestione speciale. Non è modale.
- **ARIA**: `aside` con `aria-label="Selected pieces and tags"` (`:375`).
- **Messaggi**: selezionati nascosti dai filtri (`:380`, **P**).
- **Destinazione**: `Card` (aside non modale). **S32.**

### 2c. Cassetto selezione su telefono (`:386-443`)

- **Apertura e chiusura**:
  - barra "N selected" fissa sopra `BottomNav`: si espande con un tocco (`:395-401`) o trascinando in su oltre 28 px; si richiude trascinando in giù oltre 28 px, con zona morta di 6 px (`:402-430`);
  - durante il trascinamento la variabile `--overview-drag-y` segue il dito, e il clic che segue un trascinamento viene ignorato (`suppressToggleClick`);
  - si richiude con la X (`:437`), con Escape (`:207-218`) e da sola quando la selezione si svuota (`:203-205`).
  - Sopra 860px è nascosto (`overview.css:279`).
- **Focus**: all'apertura va sul campo del tag (`:209`), quindi su telefono si apre la tastiera; alla chiusura con X o Escape torna al toggle nel frame successivo (`:214,437`).
- **ARIA**: `section` con `aria-label` (`:387`); toggle con `aria-expanded`, `aria-controls="overview-mobile-panel"` e `aria-label` dinamico (`:392-394`); pannello con `hidden` quando è chiuso (`:434`).
- **Riduzione del movimento**: `overview.css:374`.
- **Destinazione**: è una barra non modale che resta in pagina, mentre il `Drawer` di shadcn (vaul) è modale. Proposta: resta personalizzato, con solo i contenuti in shadcn (vedi punti critici). **S32.**

### 2d. Editor dei tag (`TagEditor`, `:118-162`)

- Due istanze, desktop e telefono, con id distinti (`:262-264`).
- **Elementi**: elenco dei tag in comune con "Remove from all" (`:126-135`); form con input più `datalist` di suggerimenti (`maxLength` 40, `:136-157`); pulsante Add con spinner.
- **Stati**:
  - nessun tag in comune (`:134`, **P**);
  - "Saving tags…" (`:159`, **P**, stato di caricamento);
  - esito "Updated tags on N selected pieces." (`:239`, in `role="status"` con `aria-live`, `:159`): **T**;
  - errore "Could not update tags…" (`:158`, `role="alert"`): **T**, ma il pannello resta aperto e il tag resta nel campo, quindi va bene anche in pagina.
- **Destinazione**: `Field`/`Label` più `Input`; il `datalist` nativo resta (nessun Combobox richiesto); `Button`; `Badge` con `Button` ghost per le righe dei tag. **S32, S25.**

## 3. Outfit: sezione e griglia (`outfits.jsx`, `OutfitsSection` `:513-726`)

- **Apertura**: sezione predefinita di Overview. Gli outfit si caricano a ogni `archiveGeneration` (`:524-529`); polling ogni 1,5 s mentre una foto è in lavorazione (`:541-560`).
- **Testata** (`:632-660`):
  - "Suggest outfit", disattivato con meno di 5 capi (`:636-649`): `aria-haspopup="dialog"`, `aria-label` esplicito perché su telefono l'etichetta è nascosta, bordo luminoso AI (`ai-action-beam`, firma da conservare, regola 3);
  - "+ Outfit", disattivato senza capi (`:650-658`): `title` e `aria-label` spiegano perché.
- **Nudge** (`SuggestionNudges`, `:441-506`): uno alla volta. Quello del colore ha il pulsante "Take the quiz" che apre il quiz (`:475-482`); la chiusura resta salvata sul server (`:446-454`). È un `aside` senza ruolo.
- **Stati**:
  - `PageStatus` per caricamento ed errore, wardrobe vuoto, nessun outfit (`:664-672`, **P**);
  - gli errori di eliminazione e rinomina finiscono nello stesso `error` della pagina (`:614,624`) e lo stesso vale per quelli di "indossato oggi" (`wearError`, `:666`): andrebbero classificati **T**;
  - errore di chiusura del nudge (`:456-458,485,491`, `role="alert"`): **T**;
  - nudge **P** (resta fino alla chiusura).
- **Destinazione**: `Button` (variante con icona; il bordo luminoso resta personalizzato); `Alert` per il nudge, con azione e pulsante di chiusura; i toast per gli errori **T**. **S33, S25.**

### 3a. Card outfit (`OutfitCard`, `:225-274`)

- Un pulsante grande apre l'OutfitViewer passando la card come `openedFrom` (`:235`, crescita dalla card). Il pulsante "Wore it" sta accanto e non dentro, perché i pulsanti annidati non sono validi (`:230-232,260-271`): `aria-pressed`, `aria-label` dinamico, `title`, disattivato quando non è pronto o quando l'outfit è già indossato.
- Al passaggio del mouse i pezzi si spargono sulla card (`:107-150`, CSS con `hover: hover`). Stato "Generating model photo…" sulla card (`:249-253`, **P**). La didascalia è `aria-hidden` (`:255`).
- **Destinazione**: la card resta personalizzata (`OutfitStack`, immagini, animazioni); il pulsante "Wore it" diventa un `Toggle` o `Button` con la classe di posizionamento. **S33.**

### 3b. Scheda outfit (`OutfitViewer`, `:276-433`)

- **Apertura**: dalla card (cresce dalla card, `:681`) o da `openOutfitId` (senza origine, `:534-539`). Si apre anche dopo "Edit" quando si chiude il picker (`:591-596`).
- **Chiusura**: X, clic fuori e swipe, tutti con animazione (ViewerPanel); Escape subito (`:293`); si chiude anche dopo l'eliminazione (`:612`) e quando si apre "Edit" (`:586`).
- **Tastiera**: Escape come da mappa; `EditableTitle` e il menu qualità fermano il proprio Escape. **Escape dentro il `RefineComposer` busy chiude la scheda.**
- **Focus**: va sulla X al montaggio (`useViewerKeyboard`). **Niente trap e niente ripristino**: alla chiusura il focus non torna alla card.
- **Gesture**: swipe del bottom sheet su telefono.
- **Contenuto**:
  - `ModeledHero` (personalizzato) con l'azione sulla foto (`:313-339`): `StageStatus` mentre lavora, `StageChip` "Refine photo" che apre il `RefineComposer` (`:352-365`) oppure `GenerateButton` con le qualità;
  - senza foto, flat-lay con l'azione fuori dal ritaglio, perché il menu si apre verso l'alto (`:368-380`);
  - `EditableTitle` (`:388-393`), descrizione e tag di stile (`:394-403`), griglia dei pezzi (`:412-419`);
  - `PanelActions` con Delete (**immediato, senza conferma**), "Edit" e "Wore it today" (`:421-429`).
- **Messaggi**:
  - `StageError` per l'errore di generazione salvato o di avvio (`:384-386`, **P**: descrive lo stato della foto);
  - "Out of date…" quando mancano pezzi (`:404-411`, **P**);
  - `tierStateError` (salvataggio della qualità non riuscito, `:337`): **T**.
- **ARIA**: `aria-label="Outfit: {name}"` (`:346`).
- **Destinazione**: `ViewerPanel` migrato (S21); `Badge` per i tag; `Button` nelle azioni. **S33.**

### 3c. Costruzione e modifica (`OutfitPicker`, `:166-223`)

- Avvolge `PiecePicker` (§7) con `rules="outfit"`, `maxPieces` da `OUTFIT_MAX_PIECES`, un'anteprima `OutfitStack` e nel footer il campo Name (`maxLength` 120).
- **Apertura**: "+ Outfit" (`:581-585`) o "Edit" nella scheda (`:586`). **Chiusura**: `closeBuilder` riapre la scheda se si stava modificando un outfit (`:591-596`). Il salvataggio rifiuta (`throw`) per tenere aperto il picker e aprire il vassoio su telefono (`:180-192`).
- **Messaggi**:
  - avviso dei pezzi non più in wardrobe e di ciò che il salvataggio cancella (`:203-208`, **P**);
  - errori "Give this outfit a name." / "Pick at least one piece." / errore del server (`:216`, `role="alert"`, **P**: errori di campo).
- **Destinazione**: `Field` più `Input` nel footer; il resto come §7. **S33/S36.**

## 4. Suggerimenti (`suggestions.jsx`, `SuggestionPanel` `:128-474`)

- **Apertura**: "Suggest outfit" (`outfits.jsx:587,713-723`), senza origine. **Chiusura**: X, clic fuori e swipe con animazione; Escape subito (`:153`). Alla chiusura il passaggio in sospeso diventa definitivo (`:175-181`).
- **Tastiera**: ← passa, → salva, `z` annulla il passaggio, ovunque nel pannello tranne in input e textarea (`:314-326`). Il `title` dei pulsanti lo dichiara (`:432,447`).
- **Focus**: va sulla X al montaggio; nessun trap e nessun ripristino.
- **Gesture**:
  - trascinamento della carta in cima con fisica, inerzia, timbri "Save it"/"Not today" e lancio (`useDeckGesture`; `:290-302`). È personalizzato per regola 3;
  - swipe del pannello su telefono (ViewerPanel, `swipeToClose` resta attivo): da verificare che non entri in conflitto con il trascinamento orizzontale del mazzo.
- **Stati**:
  - promemoria dello stile dalla bacheca Inspo (`:329-333,361-369`, **P**);
  - scelta dell'occasione (`:371-383`);
  - vuoto con "Generate suggestions" (`:394-401`, **P**);
  - caricamento "Putting looks together…" (`:387-392`, **P**);
  - mazzo con contatore N / tot (`:403-454`);
  - fine del giro con riepilogo e "Deal me more" (`:456-469`, **P**);
  - "Undo pass" per 6 s (`:26,254-263,406-410`): funziona già come un toast con azione, ma sta dentro il mazzo e risponde al tasto `z`.
- **ARIA**:
  - annunci `sr-only` con `role="status"` e `aria-live` ("Saved … to your outfits.", "Passed.", "Brought that one back.", `:243,257,277,359`): **T**, solo per lettori di schermo;
  - occasioni in un `role="group"` con `aria-pressed` (`:371-378`);
  - le carte sotto la prima sono `aria-hidden` (`:73`);
  - pulsanti del mazzo con `aria-label` (`:431,446`).
- **Messaggi**: `error` (`:385`, **senza** `role="alert"`) contiene sia l'errore di generazione (**P**: il mazzo resta vuoto) sia quello di salvataggio dopo un ♥ (`:249-251`, **T**).
- **Destinazione**:
  - **Restano personalizzati** (regola 3): il mazzo, le carte, `HeartBurst` e i pulsanti ♥/✕ (con al più i token);
  - `ToggleGroup` singolo per le occasioni (ma vedi i punti critici sulle frecce);
  - `Button` per "Generate" e "Deal me more"; `Alert` per l'errore di generazione; un toast per quello di salvataggio.

  **S34.**

## 5. Cheat sheet

### 5a. Raccolta (`SheetCollection` `:91-120`, `SheetCard` `:74-87`, `CheatSheetsArea` `:774-949`)

- **Apertura**: sezione "Cheat sheets". La lista si carica una volta al montaggio (`:788-798`); polling ogni 2,5 s mentre una finitura AI è in lavorazione (`:826-842`).
- **Card**:
  - pulsante di apertura a schermo intero (`aria-haspopup="dialog"`, `aria-busy` mentre apre, `id="cheat-sheet-card-{id}"`, usato per il focus, `:77`);
  - matita "Edit" (`:82`), visibile solo al passaggio del mouse sui dispositivi con hover e sempre su touch (`cheat-sheets.css:7,149-156`);
  - le richieste di apertura superate vengono scartate (`openRequestId`, `:869-902`).
- **Pulsante "+ Cheat sheet"** (`:97-105`): disattivato senza capi, con `title` e `aria-label`. **La classe `cheat-new-button` va conservata**: è il ripiego del focus dopo salvataggio e chiusura (`:96,919,928`).
- **Uscendo dalla sezione** si annullano apertura, visualizzatore e creazione, ma l'editor resta (`:806-812,931`). Uscendo dalla vista Overview tutto si smonta e la bozza si perde senza chiedere.
- **Stati**:
  - "Loading cheat sheets…" (`:108`, **P**);
  - vuoto con "Create your first cheat sheet" e suggerimento (`:111-116`, **P**);
  - "Opening…", "Beautifying…", "AI finish" sulla card (`:80`, **P**);
  - errore `role="alert"` (`:107`): caricamento **P**, apertura ("Could not open…", "no saved preview image", `:879,882,898`) **T**.
- **Focus**: alla chiusura del visualizzatore torna alla card dopo due frame (`:814-824`); dopo un salvataggio va alla card dell'id salvato o a `.cheat-new-button` (`:915-920`); dopo la chiusura dell'editor torna all'elemento che l'aveva aperto (`:922-929`, `restoreEditorFocus` `:906-913`).
- **Destinazione**: `Button`; `Card` per le card (la copertina resta immagine); `Alert` o toast secondo la classificazione. **S35.**

### 5b. Anteprima a schermo intero (`FullscreenCheatSheetViewer`, `:124-215`)

- **Apertura**: dalla card della raccolta, con `openedFrom` (`:934`), o da "Fullscreen" nell'editor (`:543-547,762-770`). **Chiusura**: X, clic fuori ed Escape (`:178-187`); niente swipe (`swipeToClose={false}`, `:196`).
- **Focus**: va sulla X al frame successivo (`:154-157`); con trap (`:197`); al ritorno va al pulsante che l'ha aperta (`:321-325` nell'editor, `:814-824` nella raccolta).
- **Comportamento**: larghezza calcolata per far stare il foglio in altezza; i fogli lunghi (oltre `2200`) scorrono (`:122,131-176`, `ResizeObserver`). Sta sopra tutto con `z-index: 60` (`cheat-sheets.css:112`).
- **ARIA**: `aria-label="Cheat sheet preview: …"` (`:190`); area scorrevole con `role="region"`, `aria-label` e `tabIndex=0` (`:208`).
- **Messaggi**: etichetta della versione e badge "Unsaved preview" (`:203-206`, **P**).
- **Destinazione**: `ViewerPanel` migrato, in variante a tutto schermo (Dialog a pieno viewport); `Badge` per "Unsaved preview"; `ScrollArea` facoltativa, mantenendo `tabIndex` e `role`. **S35.**

### 5c. Editor (`CheatSheetEditor`, `:232-772`)

- **Apertura**: da "Edit" su una card (`:888-902`) o dopo il picker di un foglio nuovo ("Next", `:859-864`). Al montaggio il focus va sul campo Title al frame successivo, per battere il ripristino del picker (`:312-319`).
- **Chiusura**: X, clic fuori, Escape e swipe dalla maniglia passano tutti da `requestClose` (`:498-502`). Busy o una conferma aperta bloccano; una bozza modificata apre "Leave this cheat sheet?".
  - `closeDisabled` quando busy, con una conferma aperta o con il picker aperto (`:596`);
  - swipe solo dalla maniglia `data-sheet-grab` (`:595,605`) e solo senza modifiche, senza busy, senza conferme e senza picker (`:594`);
  - trap spento quando sopra c'è l'anteprima o il picker (`:597-601`); `inert` e `aria-hidden` sul contenuto nello stesso caso (`:603`).
- **Tastiera**: Escape come da mappa (`:504-524`). Le schede su telefono (Pieces / Preview, `:612-617`) non hanno frecce.
- **Focus**:
  - ritorno dalla conferma di chiusura all'elemento precedente o, in ordine, alla scheda telefono, al Title, alla X (`:301-310`);
  - le conferme mettono il focus su "Keep" (`:349-355`);
  - dopo un'eliminazione annullata il focus torna a Delete (`:516,745`).
- **Gesture**: maniglia del bottom sheet. Su telefono la tastiera virtuale è gestita con `visualViewport`, che riposiziona overlay e altezza (`:298-299,327-347`): va conservato.
- **Contenuto**:
  - Title (`maxLength` 120, contatore, `:624-628`) e Description (contatore, `:629-633`);
  - "Edit pieces" apre il `PiecePicker` sopra l'editor (`:634,751-761`);
  - sezione Beautify (`:636-664`): `<details>` "Customize the prompt" con textarea e "Restore suggested prompt"; `GenerateButton` con le qualità, etichetta che cambia, `busyLabel`;
  - elenco dei pezzi (`:665-691`): `<select>` della variante con label `sr-only`, dimensione −/+ con `output aria-live`, rimozione, problema del pezzo con Retry e Remove;
  - barra dell'anteprima: Original / AI finish con `aria-pressed` (`:696-706`) e Fullscreen (`:707`); l'etichetta sparisce sotto **960px** (`cheat-sheets.css:158-161`);
  - footer: Delete, stato, "Save & download"/"Download…" e "Save"/"Saved" (`:718-730`).
- **Stati**:
  - anteprima: segnaposto "Your sheet preview" / "Preparing preview" / "Preview needs attention" con Retry (`:568-575`, **P**); skeleton durante l'aggiornamento (`:548-553`); "Last saved version" (`:567`, **P**);
  - finitura AI in corso: "Creating your AI finish…", sostituito da `pollError` "Could not refresh the AI finish. Retrying…" (`:709`, `role="status"`, **P**);
  - errore della finitura AI salvato (`:663`, `role="alert"`, **P**);
  - errori di rendering, generale o del pezzo (`:687,713-714`, `role="alert"`, **P**: errori di campo con azione);
  - stato del footer "Preparing preview…" / "Add a title to save" (`:721`, **P**);
  - `actionError` di salvataggio, eliminazione o finitura AI (`:729`, `role="alert"`): **P**. Sta accanto alle azioni e il testo ("Your draft is still here", conflitti di revisione) va letto prima di riprovare. Toast solo se lo step lo ritiene equivalente;
  - `tierStateError` (`:660`): **T**;
  - annuncio `sr-only` "Updating cheat sheet preview." (`:604`, **T**, solo lettori di schermo).
- **Conferme interne** (`:733-748`): "Leave this cheat sheet?" e "Delete …?". Sono `role="alertdialog"` con `aria-modal`, `aria-labelledby` e `aria-describedby`, in un livello assoluto dentro il pannello (`cheat-sheets.css:141`). **Non usano `ConfirmDialog`**: è una seconda implementazione con classi `cheat-confirm*`. Delete ha spinner e "Deleting…".
- **ARIA**: `aria-label` del pannello "Edit cheat sheet: …" / "Create a cheat sheet" (`:585`); tablist del telefono senza `tabpanel` né `aria-controls` (`:613-616`); il gruppo delle versioni è `aria-hidden` quando è vuoto (`:697-701`).
- **Destinazione**:
  - `Field`, `Input`, `Textarea` con `FieldDescription` per i contatori;
  - `Collapsible` al posto di `<details>`;
  - `native-select` per la variante;
  - `ButtonGroup` per −/+;
  - `ToggleGroup` per Original / AI finish;
  - `Tabs` per le schede del telefono (aggiunge le frecce);
  - `Button` (`destructive` per Delete);
  - `AlertDialog` per le due conferme, come `ConfirmDialog` (§8);
  - `Skeleton` per l'aggiornamento dell'anteprima;
  - `Alert` per gli errori **P**.

  **S35.**

## 6. Inspo (`inspo.jsx`)

### 6a. Pagina (`Inspo`, `:338-547`)

- **Apertura**: vista `inspo` (`App.jsx:624,685`). Pin e wishlist si caricano una volta al montaggio (`:351-356`), senza dipendere da `archiveGeneration`: il rimontaggio della shell basta. Polling ogni 1,5 s mentre un pin viene analizzato o un ritaglio è in generazione (`:358-382`).
- **Filtri**: `PageShell` con le categorie Inspo (`:460-468`); "Sources" mostra i pin, le altre pillole i capi della wishlist (`:392-400`). Pillole con `aria-pressed` (`components/PageShell.jsx:73-78`).
- **Griglia**: `PinCard` con lo stile di `GalleryItem` (`:190-220`, apre con `openedFrom`); capi wishlist con `GalleryItem` (`:494`) e badge "Retry" quando la generazione è fallita (`:495-509`, `title` con l'errore).
- **"Add Inspo"**: oggi è l'etichetta del pulsante di import nella barra in alto quando la vista è Inspo (`App.jsx:635-636`); lo stato `showInspoImporter` vive in `App` (`App.jsx:94`) e si azzera al cambio di archivio (`App.jsx:300`). In S12 il pulsante passa nella testata della pagina (D3).
- **Stati**: `PageStatus` per caricamento, errore, vuoto e vuoto da filtro, con due testi diversi (`:469-479`, **P**); "Detecting…" e "N saved" sulla card (`:213-216`, **P**).
- **Messaggi**: gli errori di eliminazione di pin e capi e di Retry finiscono nell'`error` della pagina (`:422,440,451`): **T**.
- **Destinazione**: `PageShell` è di S26; pillole come Wardrobe; `Badge`/`Button` per Retry; le card restano personalizzate. **S31.**

### 6b. Aggiunta (`InspoImporter`, `:28-182`)

- **Apertura**: "Add Inspo" (sopra). **Chiusura**: X, clic fuori, swipe e Cancel (`:174`), tutti con animazione; Escape subito (`:38`); si chiude da sola dopo un import riuscito senza errori (`:82`). **Nessuna protezione della bozza**: Escape o clic fuori perdono gli URL scritti e la coda dei file.
- **Tastiera**: la zona di rilascio è `role="button"` con `tabIndex=0` e apre il selettore con Invio, **non con Spazio** (`:126-136`).
- **Focus**: va sulla X; nessun trap e nessun ripristino.
- **Gesture**: trascinamento di file sulla zona (`over`, `:46-53`); swipe del pannello su telefono.
- **Contenuto**: schede "From URLs" / "Drop images" come `nav` con `.active` e **senza ARIA di stato** (`:105-108`); textarea con label e suggerimento (`:111-121`); `input type="file"` `aria-hidden` (`:137-144`); coda con anteprime e rimozione (`:152-164`).
- **Successo parziale**: restano solo gli URL falliti, oppure la coda si svuota (`:83-91`).
- **Messaggi**: `importErrors`, uno per riga, senza `role="alert"` (`:168-172`): **P**, perché gli URL da correggere restano nel campo. Stato "Importing…" nel pulsante.
- **ARIA**: `aria-label="Add inspiration"` e titolo "Add Inspo" (`:103`).
- **Destinazione**: `Tabs` (aggiunge `role="tab"` e frecce: è un miglioramento da annotare); `Textarea` con `Label` e `FieldDescription`; zona di rilascio personalizzata con lo stile di `Button` o `Card`; `Button` per Import (spinner) e Cancel; `Alert` per gli errori. **S31.**

### 6c. Scheda pin (`PinViewer`, `:228-327`)

- **Apertura**: da `PinCard`, con crescita dalla card (`:489`). **Chiusura**: X, clic fuori, swipe e "Close" con animazione; Escape subito (`:234`); si chiude dopo l'eliminazione (`:420`).
- **Contenuto**:
  - `ModeledHero` con l'azione sulla foto (`:266-286`): `StageStatus` "Detecting items…", `StageChip` "Re-detect items" (senza composer) oppure `GenerateButton` senza qualità, "Detect items" / "Retry detecting items";
  - `EditableTitle` (`:289-294`);
  - `<select>` della categoria, salvato al cambio (`:301-309`);
  - textarea delle note, salvata **al blur** (`:311-319`);
  - `PanelActions` con Delete **immediato, senza conferma**, e Close (`:323`).
- **Tastiera e focus**: Escape chiude anche mentre si scrive nelle note. Con lo smontaggio il `blur` potrebbe non arrivare, e la nota andrebbe persa (da verificare nella baseline). Focus sulla X; nessun trap e nessun ripristino.
- **Messaggi**: `detectError` salvato (`:299`, `role="alert"` con classe `stage-error`, **P**); errore di salvataggio o di analisi (`:321`, `role="alert"`, **T**).
- **ARIA**: `aria-label="Inspo pin: …"` (`:283`).
- **Destinazione**: `ViewerPanel` migrato; `Field` con `native-select` per la categoria; `Textarea`; `Alert` per `detectError`; toast per gli errori **T**. **S31.**

### 6d. Scheda del capo in wishlist (`:534-543`)

`ItemViewer` con `deleteLabel="Delete from wishlist"` e `showModeledPhoto={false}`: comportamento nell'inventario A (item editor). Il salvataggio passa da `saveItem` (`:426-432`): un errore rifiuta e lo gestisce l'editor.

## 7. `PiecePicker` (`components/PiecePicker.jsx`)

- **Chi lo apre**: "+ Outfit" e "Edit" negli outfit (`outfits.jsx:709-711`); "New cheat sheet" → "Next" (`cheat-sheets.jsx:937-946`); "Edit pieces" nell'editor → "Done" (`cheat-sheets.jsx:751-761`, sopra l'editor: stesso `z-index` 40, vince il portale successivo).
- **Chiusura**: il picker **non si chiude mai da solo**. Il chiamante lo smonta dopo un `onConfirm` riuscito; un rifiuto lo tiene aperto e apre il vassoio su telefono (`:146-157`).
  - X, clic fuori ed Escape passano da `requestClose` (`:160-168`): con modifiche si apre `ConfirmDialog` "Discard this selection?" (`:379-389`);
  - `closeDisabled` se `pending` o con la conferma aperta (`:214`); niente swipe (`:213`).
- **Tastiera**: Escape su `window` in capture con `stopImmediatePropagation`. Con la conferma aperta equivale a "Keep picking"; si ignora durante la composizione IME (`:188-199`).
- **Focus**:
  - al montaggio, nel frame successivo, va sulla X su telefono (per non aprire la tastiera) e sulla ricerca su desktop (`:104-119`); "Clear filters" lo rimette lì (`:139-144`);
  - "Keep picking" lo restituisce all'elemento di prima se è ancora nel pannello (`:170-178`);
  - trap attivo (`:212`); alla chiusura `ViewerPanel` lo restituisce al pulsante che ha aperto il picker.
- **Gesture**: nessuna (il vassoio su telefono si apre con un tocco).
- **Contenuto**:
  - testata con titolo, "N selected" (`aria-live`) e conferma (`aria-busy`, `:217-230`);
  - ricerca (`:233-243`);
  - chip delle categorie a scelta singola (`:244-256`) e dei tag a scelta multipla, in cui gli attivi vengono prima (`:257-274`);
  - griglia di card-pulsante con `aria-pressed`. Le card bloccate dalle regole dell'outfit o dal limite **restano focalizzabili** con `aria-disabled` e il motivo nel `title` (`:293-319`);
  - varianti del capo selezionato in un gruppo di pulsanti con miniatura (`:321-343`);
  - vassoio laterale con anteprima e footer del chiamante; su telefono si piega dietro "N selected" con `aria-expanded`/`aria-controls` (`:356-375`).
- **Stati**:
  - nessun risultato con "Clear filters" (`:349-352`, **P**);
  - avvisi sempre montati con `aria-live`: limite raggiunto o superato e avviso del chiamante (`:277-287`, **P**);
  - errori del chiamante nel footer (**P**).
- **ARIA**: `aria-label={title}` (`:205`); gruppi con `aria-label` (`:244,258,322`); il contenuto è `inert` con la conferma aperta (`:216`).
- **Destinazione**:
  - `ViewerPanel` migrato a tutto schermo;
  - `Input` per la ricerca;
  - `ToggleGroup` singolo per le categorie e multiplo per i tag, mantenendo i conteggi;
  - `Button` per la conferma;
  - `Collapsible` per il vassoio su telefono;
  - `AlertDialog` (tramite `ConfirmDialog`, §8);
  - le card della griglia restano personalizzate (immagini).

  **S36** (dopo S22).

## 8. `ConfirmDialog` (`components/ConfirmDialog.jsx`)

- **Chi lo usa**: solo `PiecePicker` (`PiecePicker.jsx:379-389`). Le conferme dell'editor cheat sheet sono una copia separata (§5c).
- **Apertura e chiusura**: montato dal chiamante. Keep e Discard chiamano `onKeep`/`onDiscard` (`:36-37`); **il chiamante gestisce Escape** (`:14`); niente clic fuori.
- **Focus**: va su Keep, l'azione sicura, nel frame successivo (`:24-27`, `keepRef` opzionale). Il resto del pannello va reso `inert` dal chiamante, così il trap del pannello gira solo sui due pulsanti (`:6-9`).
- **Posizione**: livello assoluto **dentro il pannello**, non a tutto schermo, con velo `--scrim` e `z-index` 10 sopra la X (`components/confirm-dialog.css:4`).
- **ARIA**: `role="alertdialog"`, `aria-modal`, `aria-labelledby` e `aria-describedby` con `useId` (`:31`). Il livello esterno è `role="presentation"`.
- **Messaggi**: nessuno; testo fisso.
- **Destinazione**: `AlertDialog` (`AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogCancel` = Keep con focus iniziale, `AlertDialogAction` = Discard). Va conservata l'interfaccia (props) per non toccare i chiamanti. **S22**, con le conferme cheat sheet riportate in S35.

## 9. `ModelPhotoControls` (`components/ModelPhotoControls.jsx`)

Usato da `item-editor.jsx:16` (inventario A), `outfits.jsx:9`, `cheat-sheets.jsx:7` e `inspo.jsx:13`.

### 9a. `useRememberedTier` (`:18-34`)

Qualità condivisa da tutte le schede e salvata sul server (`modelTier`); la vecchia chiave `localStorage` `wardrobe:modeled-tier` viene migrata (`browser-state.js:10`). Restituisce `tierReady` (il pulsante resta disattivato finché lo stato non è pronto) e `tierStateError` (**T**).

### 9b. `GenerateButton` con il menu qualità (`:41-135`)

- **Forma**: pulsante diviso, azione principale più caret della qualità (`:62-86`); senza `tiers` niente caret (Inspo). Spinner con `busyLabel` (`:65-66`).
- **Apertura e chiusura del menu**:
  - il caret apre e chiude (`:79`);
  - si chiude con la scelta, che rimette il focus sul caret (`:55-59`), con Escape (`:95-101`) e con un `pointerdown` fuori (`:49`, `hooks/usePopover.js:7-16`);
  - **Tab non è gestito**: il menu resta aperto.
- **Tastiera**: ↑/↓ con giro sulle voci abilitate (`hooks/usePopover.js:19-27`); niente Home, End né ricerca per iniziale.
- **Focus**: all'apertura va sulla voce selezionata (`:51-53`).
- **Contenuto del menu**: titolo "Model photo quality" (`:105`); voci `menuitemradio` con etichetta, modello e nota, prezzo e spunta (`:106-127`); voce Premium disattivata con "Needs PROD mode" quando non è permessa (`:107,121`); piede "Per photo, approximate. Your choice is remembered for next time." (`:128-130`).
- **Posizione**: CSS; nella scheda outfit si apre verso l'alto (`outfits.jsx:368-370`).
- **ARIA**: caret con `aria-haspopup="menu"`, `aria-expanded` e `aria-label="Quality: … Change quality"` (`:75-77`); `role="menu"` con `aria-label` (`:92-93`); `aria-checked` (`:114`).
- **Messaggi**: `tierStateError` sotto il pulsante (`:87`, `role="alert"`, **T**).
- **Destinazione**: `ButtonGroup` con `Button` (principale) e `Button` caret come `DropdownMenuTrigger`; `DropdownMenu` con `DropdownMenuLabel`, `DropdownMenuRadioGroup`/`RadioItem` (contenuto su più righe, prezzo, spunta) e un piede come testo. Il menu Base UI aggiunge collisioni e flip, Home/End, ricerca per iniziale e chiusura con Tab. **S23.**

### 9c. `StageStatus` (`:138-145`) e `StageError` (`:153-176`)

- `StageStatus`: spinner con testo in `role="status"` (**P**). **Destinazione**: `Spinner` più testo (o `Badge`).
- `StageError`: banner `role="alert"` con titolo e dettaglio. `readableGenerationError` traduce l'errore di dimensione in MB (`:153-162`) e va conservato. **P**. **Destinazione**: `Alert` `destructive`.
- **S23.**

### 9d. `StageChip` (`:183-199`)

Chip in vetro per "rifallo", più sobrio della pillola accent. `concealed` lo nasconde senza smontarlo (`aria-hidden` più `inert`), perché è la forma da cui cresce il composer (`:178-182`). **Destinazione**: superficie glass personalizzata (regola 3), oppure una variante `glass` di `Button` aggiunta in `ui/` senza toccare le altre. **S23.**

### 9e. `RefineComposer` (`:211-311`)

- **Apertura e chiusura**: sempre montato; da chiuso è `inert` e `aria-hidden` (`:260-261`). Si apre da "Refine photo" crescendo dalla chip con `clip-path` misurato (`:220-252`); si chiude con la X (`:276`), con Escape se non busy (`:262-267`) e dopo una generazione riuscita (`outfits.jsx:300-301`). Si chiude anche quando parte l'elaborazione (`open={refining && !processing}`, `outfits.jsx:353`).
- **Focus**: all'apertura va sul campo (`:243`); alla chiusura torna alla chip in cui si ripiega (`:244-250`).
- **Tastiera**: Invio nel campo genera (`:286-291`); Escape come sopra.
- **ARIA**: `role="group"` con `aria-label="Refine model photo"` (`:258-259`); label collegata al campo (`:275`).
- **Destinazione**: **resta personalizzato**. Non è un popover ma un pannello in linea sulla foto, con un'animazione chip → pannello della stessa famiglia delle firme della regola 3. Si sostituiscono solo `Input` e `Button` interni (il `GenerateButton` segue §9b). **S23**, da annotare nel registro.

## 10. `EditableTitle` (`components/EditableTitle.jsx`)

- **Chi lo usa**: `item-editor.jsx:11`, la scheda outfit (`outfits.jsx:388-393`), la scheda pin (`inspo.jsx:289-294`).
- **Apertura e chiusura**: un pulsante con `h2` e matita (`:52-55`) diventa un input al clic. Il blur o Invio salvano solo se il valore è cambiato e non è vuoto dopo il trim (`:24-28,39,44`); Escape annulla (`:45`).
- **Tastiera**: Invio ed Escape fermano la propagazione, perché il pannello chiude con Escape su `document` (`:41-43`).
- **Focus**: entrando in modifica il testo viene selezionato (`:22`). Uscendo il focus non torna al pulsante: l'input sparisce e il focus va sul `body`.
- **ARIA**: input con `aria-label` (predefinito "Name"); il pulsante non ha nome esplicito oltre al testo del titolo.
- **Messaggi**: nessuno; gli errori sono del chiamante.
- **Destinazione**: `Button` ghost (titolo più icona) e `Input`. Non c'è un popover: la scheda di S23 ("Popover e menu di … `EditableTitle`") va letta come "pulsante e campo". **S23.**

---

## Punti critici emersi

1. **Escape è distribuito su nove ascoltatori** con fasi e target diversi (tabella in cima). Base UI gestisce Escape dentro Dialog, AlertDialog e Menu: gli ascoltatori `window`/`document` in capture di `PiecePicker`, `CheatSheetEditor` e `FullscreenCheatSheetViewer` intercettano il tasto **prima** di Base UI. Quindi vanno tolti o adattati negli stessi step che introducono i primitivi (S21, S22, S35, S36), altrimenti Escape chiude il livello sbagliato o nessuno.
2. **Chiusura con Escape senza animazione e senza `onRequestClose`** nelle quattro schede che usano `useViewerKeyboard`. Va deciso in S20/S21 se il Dialog shadcn la riproduce: uscita istantanea e nessun permesso, in pratica sempre permesso.
3. **Focus trap e ripristino del focus sono facoltativi oggi**: OutfitViewer, SuggestionPanel, InspoImporter e PinViewer dichiarano `aria-modal` ma non intrappolano il Tab e non restituiscono il focus alla card. Il Dialog di shadcn li aggiunge sempre: è un miglioramento, ma è un cambiamento di comportamento da annotare. Va anche controllato che non rompa le sequenze di focus a più frame dell'editor cheat sheet (`cheat-sheets.jsx:312-319,597-601,906-929`).
4. **Conferme duplicate**: `cheat-sheets.jsx:733-748` copia `ConfirmDialog` con classi proprie. S22 tocca solo `ConfirmDialog`; S35 deve portare anche queste su `AlertDialog`, altrimenti restano due stili.
5. **`ConfirmDialog` dentro il pannello e `AlertDialog` a tutto schermo**: oggi il velo copre solo il pannello (`confirm-dialog.css:4`), mentre `AlertDialog` va in portale con il proprio sfondo sull'intero viewport. Cambia l'aspetto (soprattutto su desktop, dove il pannello è un drawer); da decidere in S22 e da scrivere nel registro.
6. **Eliminazioni senza conferma**: outfit (`outfits.jsx:422`), pin (`inspo.jsx:323`) e capo in wishlist. La parità chiede di **non** aggiungere conferme; se si vogliono, è una decisione dell'utente.
7. **Bozze senza protezione**: `InspoImporter` (Escape o clic fuori perdono URL e coda) e l'editor cheat sheet quando si lascia la vista Overview (smontaggio, `App.jsx:665`). Da conservare così o da annotare; non vanno "corrette" di nascosto.
8. **Note del pin salvate al blur** (`inspo.jsx:316`): con Escape il pannello si smonta e il salvataggio potrebbe non avvenire. Va verificato nella baseline prima di S31, per non scambiare un difetto esistente per una regressione.
9. **`ToggleGroup` per le occasioni e frecce del mazzo**: il gruppo Base UI sposta il focus con ←/→, ma `suggestions.jsx:314-326` usa le stesse frecce su `document` per lanciare le carte. Con il focus su un'occasione, una freccia farebbe entrambe le cose. In S34: ignorare le frecce quando il target è dentro il gruppo, oppure tenere i pulsanti con `aria-pressed`.
10. **Swipe del pannello e trascinamento del mazzo** sul telefono convivono oggi (`SuggestionPanel` non spegne `swipeToClose`). Se S20 sceglie un Drawer vaul, il trascinamento delle carte deve restare escluso dalla gesture del drawer.
11. **Cassetto selezione di Pieces**: è una barra non modale con trascinamento proprio, sopra `BottomNav`. Il `Drawer` shadcn è modale e blocca la pagina, mentre oggi la griglia resta usabile con il cassetto aperto. Proposta: resta personalizzato e cambia solo il contenuto (S32, voce nel registro). All'apertura il focus va sul campo e apre la tastiera: comportamento da conservare.
12. **Menu qualità in portale**: con `DropdownMenu` il menu esce dal pannello. Vanno controllati: il controllo `closest('[role="menu"]')` dell'editor (`cheat-sheets.jsx:507`, il ruolo va mantenuto), il trap di `ViewerPanel` che cerca i focalizzabili solo dentro il pannello (`ViewerPanel.jsx:106`) e l'apertura verso l'alto sulla scheda outfit.
13. **`RefineComposer` e `StageChip`** non sono popover: chiedere a S23 di trattarli come firma (personalizzati) e annotarlo, invece di forzarli in un `Popover`.
14. **Classi e id usati dal JS** da non perdere nelle riscritture: `.cheat-new-button` (`cheat-sheets.jsx:96,919,928`), `#cheat-sheet-card-{id}` (`:77,919`), `#overview-tab-{id}` e `#overview-panel` (`overview.jsx:53,66-70`), `.piece-picker-panel` (`PiecePicker.jsx:175`), `.overview-drawer` (`overview-pieces.jsx:413-429`), `[data-sheet-grab]` (`cheat-sheets.jsx:605`), `.viewer-entry` (`hooks/useSheetGesture.js:146,182`).
15. **Punti di rottura diversi da 860px** in quest'area: 960px (etichetta di Fullscreen, `cheat-sheets.css:158`), 1180/861px (`overview.css:282`), 640px e 520px (`outfits.css:333,583`), 520px (`overview.css:360`). Restano come sono, salvo decisione; non vanno confusi con il punto di rottura di `useIsPhone`.
16. **Errori T che oggi sostituiscono lo stato della pagina**: in Outfit e Inspo gli errori di eliminazione, rinomina, "indossato" e Retry finiscono nell'`error` di `PageStatus` (`outfits.jsx:614,624,666`; `inspo.jsx:422,440,451`). Diventando toast vanno separati dall'errore di caricamento, che resta **P**.

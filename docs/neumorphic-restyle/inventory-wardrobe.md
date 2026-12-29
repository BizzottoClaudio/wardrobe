# Inventario Wardrobe / item editor / colori / declutter / Mirror per la skin neumorfica

> Materiale di supporto del [piano](../neumorphic-restyle-plan.md), scritto a `96eaec8` prima delle decisioni finali. **Se contraddice il piano, vale il piano.** Proprietà dei selettori: solo `test/helpers/skin-ownership.mjs` (nella patch di fondazione), non le tabelle "Divisione" qui sotto.

Repo `Z:\Repo-personal\wardrobe`, branch `ci/windows-macos-only` a `96eaec8`. Riferimenti `file:riga` relativi a `src/`; **S** = `src/styles.css`. Solo lettura del codice: nessuna verifica a schermo. L'ordine del CSS nel bundle è letto da `dist/assets/index-Dj5NkHt_.css` (build locale del 22/12).

Legenda: **R** rialzato, **I** incavo, **P** piatto, **F** fluttuante (sta su foto o velo, non sul fondo base). "Token" = basta ridefinire i token? sì / parz. / no.

## 0. Stato reale della migrazione shadcn (verificato sugli import)

| Superficie | Stato |
| --- | --- |
| Import di `components/ui/*` nell'app | solo `AppShell.jsx`, `AppSidebar.jsx`, `PageStatus.jsx`, `import-confirm-dialog.jsx`, `transfer-progress.jsx` (più la vetrina) |
| Le mie aree | **tutto CSS legacy**, tranne `PageStatus` (Alert, Empty, Spinner: S13) usato dalla pagina Wardrobe |
| Piano S14-S38 | non iniziato: `ViewerPanel`, `ConfirmDialog`, `ModelPhotoControls`, `EditableTitle`, item editor, declutter, colori, Mirror sono intatti. La tabella di stato del piano coincide con il codice |
| Layer | ogni CSS a mano sta in `@layer legacy`; le utility Tailwind stanno in `utilities` e vincono sempre sul legacy |
| `docs/shadcn-migration-inventory-wardrobe.md` | comportamenti ancora validi, numeri di riga di `App.jsx` e delle prime ~840 righe di S superati (prima di S11-S13) |

## 1. Chi consuma cosa in S:838-3167

| Blocco (S) | Selettori | Consumatori JSX | Condiviso? |
| --- | --- | --- | --- |
| 842-1001 Gallery item | `.gallery-item*` | `item-editor.jsx` `GalleryItem` → `App.jsx`, `inspo.jsx:494`, `overview-pieces.jsx:250`; **`InspoCard` ripete il markup a mano** `inspo.jsx:196-213` | **sì**: Wardrobe, Overview, Inspo |
| 1002-1011 | `.status`, `.status.error` | quasi ovunque, solo colore/testo | sì, nessuna superficie |
| 1013-1116 Overlay, entry, viewer | `.viewer-overlay`, `.viewer-entry`, `.viewer` | `ViewerPanel.jsx` → color-profile, declutter, inspo (2), outfits, suggestions, cheat-sheets (2), onboarding, settings-modal, PiecePicker; **più `ItemViewer`, che ripete il guscio a mano** (`item-editor.jsx` ~1155) | **sì**: 10 file + ItemViewer |
| 1118-1165 Hero | `.modeled-hero*` | `ModeledHero.jsx` → item-editor, outfits, inspo, color-profile (che toglie `::before/::after`, `color-profile.css:54`) | **sì** |
| 1182-1190 | `.viewer.shake` | solo ItemViewer | no |
| 1199-1219 | `.icon-button` | ViewerPanel (chiudi), import-flow, inspo, `TagEditor` | **sì** |
| 1220-1276 | `.viewer-icon-close`, `.viewer-heading` | ViewerPanel | **sì** |
| 1248-1267 | `.modeled-heading` | `ModeledHero` con `showHeading`; **i 4 chiamanti passano tutti `false`** | morto di fatto |
| 1287-1373 | `.viewer-art`, `.viewer-art-floating`, `.sampling`, `.sample-hint` | ItemViewer; `.viewer-art` anche outfits (`.viewer-art.outfit-viewer-art`, `outfits.css:431`) | `.viewer-art` sì, il resto no |
| 1375-1393 | `.viewer-details`, `.details-label` | item-editor, outfits, inspo, color-profile | sì, solo layout/testo |
| 1397-1489 | `.item-outfits*` | item-editor | no |
| 1505-1510 | `.viewer-actions` | `PanelActions.jsx` → outfits, color-profile, inspo... | sì, layout |
| 1539-1623 | `.primary-button`, `.secondary-button`, `.delete-button` | primary: R2, Drive, backup, color-profile, PanelActions, PiecePicker, declutter, import, inspo, mirror, onboarding, suggestions. secondary: gli stessi, più cheat-sheets e outfits (senza inspo e suggestions). delete: R2, Drive, PanelActions, import | **sì, il più condiviso** |
| 1539-1623 | `.sample-button` | item-editor (`ColorControl`) | no, ma nello stesso gruppo di regole |
| 1625-1628 | `.modeled-photo-spinner`, `@keyframes spin` | tutte le rotelle | sì |
| 1631-1670 | `.variant-method-picker` | foglio "Add a way" | no |
| 1673-1729 | `.viewer-title`, `.viewer-title-input` | `EditableTitle.jsx` → item-editor, outfits, inspo | **sì** |
| 1732-1771 | `.field` | **non più l'item editor**: `outfits.jsx:212`, `inspo.jsx:301`, `:311` | sì (altri) |
| 1751-1771 | `.tag-input-row input` | `TagEditor`, stesso gruppo di regole di `.field` | no |
| 1773-1965 | `.colors-editor`, `.color-slot*`, `.selected-color-*`, `.suggestion-heading`, `.empty-color-slot`, `.add-secondary-button`, `.palette`, `.color-help` | `ColorControl` in item-editor | no |
| 1989-2042 | `.tag-editor`, `.editable-tag*`, `.tag-input-row` | `TagEditor` dell'item editor. **Overview ha un `TagEditor` omonimo e diverso** (`overview-pieces.jsx:8`, classi `.overview-tag-*`) | no |
| 2044-2147 | media query 1180/860/520 | miste: gallery, category-nav, viewer, hero | sì |
| 2150-2260 | a11y (vedi 8) | miste: anche inspo, import, mirror, outfit, top bar | **sì** |
| 2266-2349 | `.item-sheet*`, `.item-stage` | ItemViewer | no |
| 2335-2356 | `.stage-action` | item-editor, outfits, inspo | sì, layout |
| 2358-2397 | `.viewer-toolbar*`, `.viewer-more` | ItemViewer | no |
| 2399-2440 | `.stage-status`, `.stage-chip` | `StageStatus`: item, outfits, inspo. `StageChip`: outfits, inspo | **sì** |
| 2442-2457 | `.stage-error` | `StageError`: item, outfits. Classe su `<p>`: `inspo.jsx:299` | **sì** |
| 2459-2499 | `.generate-button*` | item-editor (2), outfits, inspo, `cheat-sheets.jsx:648`, dentro RefineComposer | **sì** |
| 2501-2603 | `.tier-menu*` (condiviso) + `.sheet-menu*` (solo item) | regola di base **unica** a S:2502 | **sì** |
| 2605-2614 | `.item-heading`, `.item-meta` | item-editor | no |
| 2616-2769 | `.refine-composer*` | item-editor, outfits | **sì** |
| 2771-2849 | `.variant-strip*` | item-editor | no |
| 2851-2917 | `.detail-row*`, `.detail-swatch*` | item-editor | no |
| 2919-2961 | `.save-bar*` | item-editor | no |
| 2963-3018, 3049-3088 | `.add-variant-*` | item-editor | no |
| 3020-3037 | `.sheet-field` | foglio "Add a way" (il commento "used by the regenerate panel" è superato) | no |
| 3091-3123 | `.variant-photo-upload*`, `.variant-notice` | item-editor | no |
| 3125-3147 | `.gallery-item__peek-dot*` | `GalleryItem` | sì, con la gallery |
| 3149-3165 | `.variant-photo-missing` | item-editor | no |

**CSS morto (nessun JSX: non scriverne la skin):** `.viewer-swatch` 1278, `.detail-tags` 1491, `.unsaved-notice` 1512, `.viewer-text-close` 1520, `.edit-button`, `.header-action-btn` 1581, `.color-controls` 1943, `.native-color` 1958, e di fatto `.modeled-heading` 1248.

## 2. Gallery Wardrobe

| Superficie | JSX | Selettori con riga | Annidamento e materiale | Stati | Istanze | Token? | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Card capo | `item-editor.jsx` `GalleryItem` | `.gallery-item__art` S:857 (bordo 864, `--glass-card` 866, ombra 867) | pagina `--paper` › card **R** › ritaglio | hover 965, focus 977, active 984, selected 986, `[data-peekable]` | **55-300** (commenti S e JSX) | parz. | `overflow:hidden`; transizione di `box-shadow` a 260ms |
| Pozza calda | idem | `.gallery-item__art::before` S:879 | dentro la card | - | una per card | parz. | gradiente alimentato da `--glass-border`: cambiarlo cambia la pozza |
| Ombra del capo | idem | `.gallery-item img` S:909, `--shadow-contact` | capo sulla card | hover scala 1.04 | 1-4 img per card | tenere | è ciò che rende visibile un capo bianco: **non toglierla, non tingere il capo** |
| Foto Inspo a pieno riquadro | `inspo.jsx:203` | `.gallery-item__art--photo` S:905-907 | foto che copre la card | come sopra | decine | parz. | un'ombra `inset` sul contenitore resta **sotto** la foto: serve `::after` (libero) |
| Puntini peek | `GalleryItem` | `.gallery-item__peek-dot` S:3139, attivo 3147 | sulla pagina, sotto la card | attivo | 0-4 per card | sì | troppo piccoli (14x3) per doppie ombre: **P** |
| Card selezionata in Overview | `overview-pieces.jsx` | `overview.css:209` (0,3,0) | - | is-checked | - | parz. | ridichiara `box-shadow` intera: la riscrive chi ha Overview |
| Filtro "Matches my colors" | `App.jsx` (navExtra di `PageShell`) | `.category-nav button.color-filter-btn` S:788, `.active` S:801 (0,3,1); base `.category-nav button` S:756, `.active` 781 | pillola sulla pagina: **R**, premuta **I** | hover, active, focus, press | 1 | parz. | va nello stesso file di `.category-nav`; anello con `--brand` |
| `.season-dot` | `App.jsx` | `color-profile.css:21`, colore inline | sulla pillola | - | 1 | tenere | colore **accurato** |
| Vuoto / errore / caricamento | `PageStatus.jsx` | nessun CSS proprio: `ui/empty`, `ui/alert`, `ui/spinner` | sulla pagina: **P** | 4 | 1 | **sì** | shadcn: utility sopra il layer legacy. Nessuno skeleton in griglia |
| Filtro senza risultati | `App.jsx` `<p class="empty" style>` | inline: solo margine e allineamento | **P** | - | 1 | - | nessuna modifica |

Spazio per le ombre: gap griglia 30/24px (>1180: S:830), 24/14px (≤860: S:2057), 20/10px (≤520: S:2123). Overview 20/17, 18/13, 18/12. **Raggio d'ombra utile ≤ metà del gap: circa 12, 7 e 5px**, altrimenti le ombre chiare e scure di card vicine si sporcano. Serve un token d'ombra che scala con la larghezza.

### HotCards (`components/HotCards.jsx`, `components/hot-cards.css`, legacy)

| Superficie | Riga | Annidamento | Stati | Istanze | Token? | Note |
| --- | --- | --- | --- | --- | --- | --- |
| `.hot-card` | 38 (bordo 50, sfondo 52, ombra 53) | pagina › rotaia › **R** | hover 65, active 72, focus 74 | 0-2 | parz. | hover **senza** `@media (hover)`: resta attivo dopo un tocco |
| `.hot-cards__rail` | 22 | clip orizzontale, padding 8px sopra / 30px sotto | - | 1 | - | la luce in alto a sinistra ha **8px** prima del taglio |
| `.hot-card__icon` | 81 | sulla card: cerchio **I** o tinta | - | 1 per card | sì | tinta da `--hot-card-accent` inline |
| `.hot-card__track` / `__fill` | 143 / 151 | card › traccia **I** › riempimento | progresso | 0-1 | parz. | larghezza inline, ok |
| `.hot-card__swatch` | 129 | sulla card | - | fino a 7 | tenere | **colore accurato**, sfondo inline, anello neutro 1px |

## 3. Guscio dei pannelli (condiviso)

| Superficie | Selettori | Annidamento e materiale | Stati / animazione | Token? | Note |
| --- | --- | --- | --- | --- | --- |
| Velo | `.viewer-overlay::before` S:1027 (`--scrim`, blur 3px) | pagina › velo | `overlay-in/out`; **opacità pilotata da Web Animation** sullo pseudo-elemento (`useSheetGesture.js` `scrimAnimation`) | sì | non spostare il velo su un altro elemento |
| Contenitore | `.viewer-entry` S:1040 | - | crescita dalla card `viewer-expand` (scala .92 + opacità, origine `--card-x/y`), `viewer-in/out`, telefono `sheet-in/out`; **il trascinamento scrive `transform` qui** | - | nessuna ombra o filtro qui |
| Pannello | `.viewer` S:1099 (bordo 1104, `--paper-warm` 1109, ombra 1111) | velo › **F** › contenuti sul fondo base | shake 1183; telefono bordo 0, S:2088 | parz. | **sta su un velo scuro**: un'ombra chiara in alto a sinistra diventa un alone. Serve solo ombra scura + luce interna |
| Chiudi | `.icon-button` 1199, `.viewer-icon-close` 1220, `.has-modeled-image .viewer-icon-close` 1269 (vetro) | sul pannello: **R** piccolo; sulla foto: **F** | hover, focus, active, disabled | parz. | 2 materiali secondo il pannello |
| Hero | `.modeled-hero` 1118; `::before` 1148 (blur+maschera); `::after` 1157 (gradiente verso `--paper-warm`) | foto a filo del pannello | - | sì | `::after` deve finire **nello stesso colore di `.viewer`**: cambiare lo sfondo via token, non con un `background` diretto. `::before` e `::after` sono entrambi occupati |
| Conferma | `ConfirmDialog.jsx` (solo `PiecePicker`), `confirm-dialog.css:5-12` | pannello › velo › **F** | focus | parz. | pulsanti propri, non `.primary-button`. `.cheat-confirm*` è una copia separata |
| Titolo modificabile | `.viewer-title-input` S:1707 | sul pannello: campo **I** o riga | focus **senza alcun segno** (S:1723) | no | matita solo in hover, S:1695 |

## 4. Pulsanti e campi (condivisi)

| Superficie | Selettori | Materiale | Stati | Note |
| --- | --- | --- | --- | --- |
| Primario | `.primary-button` S:1566, hover 1616 | **R** pieno `--brand` | hover, active (gruppo S:1571), focus 1619 | nessuna regola `:disabled` di base (Drive la aggiunge: `google-drive-storage.css:46-55`) |
| Secondario | `.secondary-button` S:1539, hover 1614 | **R** su base; premuto **I** | come sopra | in declutter/mirror è l'unico comando visibile |
| Elimina | `.delete-button` S:1567, hover 1617 | **P** | come sopra | - |
| Campo | `.field input/select` S:1749, focus 1764 | **I** | focus | `.inspo-notes-field textarea` (`inspo.css:9`) è separato |
| Selettore a due | `.ai-mode-switch__pill` S:630-673 | traccia **I**, attivo **R** | active, hover, press | fuori dal mio intervallo; usato da `color-profile.jsx:952` e `onboarding.jsx:50` |

## 5. Comandi sulla foto (`ModelPhotoControls.jsx`, condivisi)

| Superficie | Selettori | Annidamento e materiale | Stati / animazione | Token? |
| --- | --- | --- | --- | --- |
| Pillola genera | `.generate-button__pill` S:2463; `__main/__tier` 2477; `__divider` 2499 | sullo stage o sulla foto (**F** o **R** pieno); nel composer e nel foglio "Add" è `--block` | active, expanded, disabled, focus **interno** chiaro | parz. |
| Menu qualità | `.tier-menu` S:2502; opzione 2537, checked 2552, hover 2596 | **F** sopra foto/pannello | `popover-in` (usa `scale`), si apre **verso l'alto** | parz. |
| Chip / stato | `.stage-status, .stage-chip` S:2402 (vetro+blur), hover 2439, `.is-concealed` 2747 | **F** sulla foto | hover, active, disabled, concealed | no: vetro da sostituire con tinta piena |
| Errore | `.stage-error` S:2442 | sul pannello: **P** tinta `--error` o **I** | - | sì |
| Composer | `.refine-composer__surface` S:2643 (vetro, ombra, clip-path); `__close::before` 2710; `__input` 2727 | foto › **F** › campo **I** | cresce dal chip con **clip-path**; fine corsa `inset(-16px …)` S:2662 | no |

Nota: JS scrive `surface.style.transition` e `--from-*`; la skin **non deve** ridefinire `clip-path`, `transition` o `inset` di `.refine-composer__surface`. Ombre oltre **16px** dal bordo vengono tagliate.

## 6. Item editor (`item-editor.jsx`, S, legacy)

| Superficie | Selettori | Annidamento e materiale | Stati | Istanze | Token? | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Scheda | `.viewer-overlay .item-sheet` S:2275, `__scroll` 2280 + scrollbar 2291-2299 | dentro `.viewer`, `overflow:hidden` | shake | 1 | sì | colori della scrollbar |
| Stage del ritaglio | `.item-stage` S:2321 (`--surface-stage`) | pannello › **I** ampio › capo | - | 1 | parz. | **niente `overflow:hidden`** (il menu qualità esce) |
| Capo | `.viewer-art img` S:1298; `.viewer-art-floating` 1315, hover/focus 1332-1342 | capo su stage o foto | hover, sampling (outline `--brand`) | 1 | tenere | nel ritaglio fluttuante il drop-shadow è già **doppio** (contenitore + img) |
| ⋯ e chiudi | `.viewer-toolbar__button` S:2374, expanded 2397 | **F** su foto, **R** su stage | press, focus, expanded; **nessun hover** | 2 | no | vetro+blur |
| Menu ⋯ | `.sheet-menu` S:2502/2561; voce 2568, danger, confirming 2588 | **F** | hover, focus, disabled, conferma | 1 | parz. | base condivisa con `.tier-menu` |
| Suggerimento / foto mancante | `.sample-hint` 1359, `.variant-photo-missing` 3149 | **F** su stage | - | 0-1 | sì | sfondo `--ink` |
| Modi di indossarlo | `.variant-strip__art` S:2811, active 2831, add 2848 (tratteggio) | pannello › tessera **R**/attiva **I** | active, focus, press, processing | 1-5 | parz. | **la riga `__row` 2781 taglia** (`overflow-x:auto`, padding 2px 2px 4px) |
| Righe dettaglio | `.detail-rows` 2852, `.detail-row` 2854, `__editor` 2917 | sul pannello, **P** con divisori | expanded, focus (via `:has`), hover caret | 3 | sì | sono divisori: se la skin le raggruppa, un solo pozzo |
| Campioni | `.detail-swatch__dot` S:2903, sfondo inline | sulla riga | - | 1-2 | tenere | **colore accurato** |
| Tag riga / modificabili | `.detail-row__tag` 2906; `.editable-tag` 1998 | **R** molto basso | hover sulla ✕ | N | sì | - |
| Aggiungi tag | `.tag-input-row input` 1749/2024, `button` 2025 | **I** unico: input e pulsante condividono una giunzione | disabled, hover pieno `--brand` | 1 | no | ombre separate mostrano la cucitura: ombra sulla riga, figli trasparenti |
| Colori | `.selected-color-control input` 1833 e `::-webkit-color-swatch` 1844 (**rgba fissa**) | sul pannello | focus: solo testo sottolineato | 2 | tenere | input nativo; Firefox non ha la regola |
| Suggerimenti colore | `.palette button` S:1925, hover, active, focus | campioni 30px | active con outline | 0-10 | tenere | **colore accurato**, sfondo inline |
| Pick / Add secondary | `.sample-button` 1539/1568, `.add-secondary-button` 1900 | **R** | hover, active, focus | 2 | parz. | - |
| Outfit col capo | `.item-outfits__art` S:1427 | pannello › **R** o **I** › foto/pezzi | hover (sposta la card), focus | 0-N | parz. | `.item-outfits__row` 1405 taglia: padding solo sotto, 4px |
| Barra di salvataggio | `.save-bar` S:2920, `__discard`, `__save` 2952-2953 | **F** `sticky` su contenuti che scorrono | entrata `save-bar-in`; `is-blocked` **non ha CSS** | 0-1 | no | è un registro **scuro** (`--glass-dark-*`): decidere se diventa base chiara |
| Foglio "Add a way" | `.add-variant-scrim` 2973, `.add-variant-sheet` 2975, `__close` 2998 | velo › **F** (z 60, fuori da `.viewer`) | `add-sheet-in`, desktop `popover-in` | 1 | parz. | è un suo overlay: non eredita dal guscio |
| Metodo | `.variant-method-picker button` S:1638, hover, active | foglio › **R**, attivo **I** | hover, active, press, focus, disabled senza stile | 2 | **no** | **`#ffffff` fisso** a 1644 e 1667 |
| Campi / upload | `.sheet-field input` 3024; `.variant-photo-upload` 3091, `__plus` 3108 (`white`), `.has-photo` 3121 | foglio › **I**; upload **R** o **I** | focus, disabled | 2 + 1 | parz. | `__plus` ha il bordo del colore `--paper` |

## 7. Moduli separati

### Profilo colore (`color-profile.jsx/.css`, legacy, dentro `ViewerPanel`)

| Superficie | Riga CSS | Materiale | Stati | Istanze | Colore |
| --- | --- | --- | --- | --- | --- |
| Hero stagione 16:9 | 32, 43, 54 | foto | - | 1 | foto |
| Chip pigmento / puntino | 113 / 126 | **R** basso | - | 0-3 | **accurato** (inline) |
| Campioni tavolozza | `.palette-swatches` 189 (`overflow:hidden`), `.palette-swatch` 197 | nessuna ombra esterna: tagliata; pozzo **I** solo sul contenitore | editing hover, ✕ 209 | ~7+ | **accurato**: tenere solo anello neutro 1px |
| Candidati / estrai | 270 / 243 | come sopra / **R** tratteggiato | hover, press, disabled | 0-N | **accurato** |
| Domanda aperta | 289, hover 310 | **R** | hover, press; **nessun focus proprio** | 0-1 | - |
| Analisi | `.color-scanner-pulse` 401 | **R** | keyframe `color-pulse` 412 **anima `box-shadow` all'infinito** | 1 | - |
| Avviso quiz | 453 | **I**/P | - | 0-1 | - |
| Opzioni quiz | 483, hover 501, active 504 (pieno `--brand`) | **R**, scelta **I** o piena | hover, active, press; nessun focus proprio | **molte** (6 domande) | - |
| Drappo | `.drape-option-stage` 570, hover 587, picked 592 (`--pick-accent` inline), bandierina 621 | cornice **esterna** attorno al ritratto | hover, press, picked | 2-4 | **critico**: fondo neutro inline `#8f8f8f` (`shared/draping.mjs:39`) o foto; tessuto in SVG. Nessuna velatura, luce o ombra interna sopra; bordo neutro |
| Tessuti | `.drape-fabric-dot` 683, chip 695 | **P** | active | 0-3 | **accurato** |
| Verdetto, altri test | 723, 827 | **I**, **R** | hover, press | 1, N | - |
| Stagioni certificate | `.certified-card` 901, `.certified-strip` 932 | **R** / striscia | hover, press | 16 | striscia **accurata** |
| Uomo/Donna | `.ai-mode-switch__pill` | condiviso, sezione 4 | | 1 | - |

JSX: nessuna modifica. `extractPalette` e il campionamento leggono i pixel della foto, non il CSS: la skin non li altera.

### Declutter (`declutter.jsx/.css`, legacy, dentro `ViewerPanel`)

| Superficie | Riga | Materiale | Stati | Istanze | Token? |
| --- | --- | --- | --- | --- | --- |
| Schede | `.declutter-tabs` 13; `button.active` 38 | traccia **I**, attiva **R** | active, focus | 2 | parz. |
| Progresso | 70 / 78 | **I** / pieno | - | 0-1 | parz. |
| Chip provvisori | 138 | **R** basso | nessuno, **inerti per scelta** | 0-8 | sì |
| Card da valutare | `.declutter-card__art` 184 (`overflow:hidden`) | **I** › foto | - | 1 | parz. | 
| Miniature | `.declutter-thumb` 279 | **P** (26-40px) | - | N | sì |
| Icone | `.declutter-icon-btn` 289, hover 302 | **R** 30px | hover, focus; **nessun press** | 2 per capo | parz. |
| Azioni | `.secondary-button`, `.primary-button` | condivisi | | 3 | - |

La foto della card può essere una foto modello a pieno riquadro: per un incavo visibile serve `.declutter-card__art::after`.

### Mirror (`mirror.jsx/.css`, legacy, **non** usa `ViewerPanel`)

| Superficie | Riga | Materiale | Stati / animazione | Token? | Note |
| --- | --- | --- | --- | --- | --- |
| Velo | 7 (`--glass-blur-sm`) | - | `data-open`, sempre montato | sì | - |
| Popover | 25 (`--paper` 31, bordo 32, ombra 34) | velo › **F** | trasformazione + opacità + **`filter: blur(6px)`** da `usePopoverOrigin` | parz. | non toccare `filter`, `transform`, `transition`; telefono: foglio basso a **640px**, non 860 |
| Chiudi | 59, hover/focus 72 (`outline: none`) | **R** | focus solo col bordo | parz. | se il bordo diventa trasparente **il focus sparisce** |
| Zona vuota | 74 (tratteggio) | **I** | non è un bersaglio di trascinamento | parz. | - |
| Foto utente | `.mirror-photo img` 118 | cornice esterna | - | parz. | `img` senza pseudo-elementi: niente incavo senza un wrapper |
| Card problema | 217 (`--glass-card`) | **R** | - | sì | a11y in S:2208, 2237 |
| Miniatura rimedio | 246 | card › **I** | - | parz. | - |
| Skeleton | card 336, blocchi 347 (gradiente animato) | **I** o P | `mirror-skeleton-shimmer`; `animation: none !important` 409 | sì | - |
| Identità chip → titolo | `.popover-identity`, `.popover-eyebrow` S:333-412 | - | morph | - | condiviso con import-flow: **non toccare** |
| Pulsante d'apertura | `.top-action--secondary.ai-action` | altra area (testata) | | | sul telefono è vetro scuro, `mobile-chrome.css` 313 |

## 8. Trappole

| # | Trappola | Dove | Regola per i coder |
| --- | --- | --- | --- |
| T1 | **`test/css-layers.test.mjs`**: ogni `.css` in `src/` (salvo `index.css`) deve essere **un solo blocco `@layer legacy { }`**, senza `@apply/@theme/@variant`, e **non può dichiarare** `--background`, `--card`, `--primary`, `--border`, `--ring`, `--sidebar*`... | test righe 40-122 | skin in `@layer legacy`; ridefinire i token dell'app (`--paper-raised`...), da cui quelli shadcn derivano |
| T2 | Le utility shadcn stanno sopra il legacy | `index.css:1` | da `@layer legacy` nessun selettore le batte: solo token |
| T3 | `shadow-sm/md/lg` di Tailwind sono **compilate in linea** (verificato in `dist`): ridefinire `--shadow-sm` cambia il legacy, **non** i componenti `ui/` | `index.css` `@theme` | serve una regola fuori dal layer, o il file della skin shadcn: decisione di fondazione |
| T4 | Specificità: `[data-skin] .x` = (0,2,0) **pareggia** con `.viewer.onboarding`, `.viewer-overlay .viewer`, `.has-modeled-image .viewer-icon-close`, `.viewer.shake`, `.x:hover` | S, `onboarding.css`, `mobile-chrome.css` | prefisso unico `html[data-skin="neumorphic"]` (0,1,1). Importare le skin in `main.jsx` **dopo** `styles.css`, che oggi è ultimo nel bundle |
| T5 | Gli stati di base a volte vincono (`.gallery-item:hover .gallery-item__art`, `.selected`, `.is-checked` = 0,3,0) e a volte no (`.hot-card:hover`, `.primary-button:hover` = 0,2,0) | - | chi ridefinisce una superficie riscrive **tutti** gli stati |
| T6 | Le media query a11y hanno specificità bassa (0,1,0): **la skin le annulla** | S:2156-2260, `hot-cards.css:189`, `mirror.css:392` | ogni file di skin ripete `reduced-transparency`, `contrast: more`, `reduced-motion` per le proprie superfici. Il neumorfismo ha poco contrasto: con `contrast: more` serve un bordo reale |
| T7 | `.viewer.shake` con reduced-motion usa `box-shadow` come **unico segnale** | S:2187 | ridichiararlo nella skin |
| T8 | `box-shadow: var(--glass-edge), var(--shadow-sm)`: se un token diventa `none`, **l'intera dichiarazione è invalida** | ovunque | usare `0 0 #0000`, mai `none`. `--glass-blur*` invece può essere `none` |
| T9 | Token con più ruoli: `--paper` è anche testo su `--brand`; `--ink` è anche sfondo; `--line` è anche divisore, maniglia, puntino, colore del disabled; `--glass-border` è anche gradiente e anello; `--paper-warm` è anche la fine della dissolvenza dell'hero | S:884, 1160, 1366, 1566, 2034, 2397, 2992, 3143 | **non rendere `--line` trasparente**; togliere i bordi per selettore |
| T10 | Superfici su velo o foto (pannello, menu, chip, toolbar, composer, fogli, Mirror): la luce chiara esterna diventa alone | 3, 5, 6, 7 | materiale separato "float": tinta piena, ombra scura, luce interna |
| T11 | `--shadow-sm` è usato sia da superfici sulla pagina sia da chip sulla foto | S:2386, 2415, 2471 | ridefinire il token non basta: i chip vanno sovrascritti |
| T12 | Contenitori che tagliano le ombre | `.variant-strip__row` S:2781, `.item-outfits__row` 1405, `.hot-cards__rail`, `.palette-swatches`, clip del composer (16px) | padding + margine negativo nella skin, o ombre corte |
| T13 | `inset` su un contenitore sta **sotto** le immagini figlie | gallery `--photo`, `.declutter-card__art`, `.mirror-photo img` | `::after` con `pointer-events:none`; mai sopra i ritratti del drappo |
| T14 | `!important` in layer: quelli legacy battono anche CSS fuori layer | `mobile-chrome.css:356,367,368` (origine, raggio, bordo basso del foglio), `piece-picker.css:162` | non combattere raggio e bordo su telefono |
| T15 | Telefono: `.viewer { border: 0 }` S:2088 e `mobile-chrome.css:365` | - | scrivere `border-color`, mai la scorciatoia `border` (evita anche salti di 1px) |
| T16 | `color-pulse` anima `box-shadow` e **cancella** l'ombra statica | `color-profile.css:412` | ridefinire l'animazione con un nome nuovo, o mettere il rilievo altrove |
| T17 | `transition` elencate per proprietà e `transition-property` ristretta con reduced-motion | S:869, 2162 | non ridichiarare `transition` nella skin |
| T18 | Prestazioni: fino a 300 card con doppia ombra larga; `.app-shell__page` si scala a .94 su telefono; il foglio trascinato ridisegna | `useSheetGesture.js`, `mobile-chrome.css:332` | massimo 2 ombre per card, sfocatura ≤ 14px, nessun `filter` nuovo. Togliere `backdrop-filter` è un guadagno |
| T19 | Portali: pannelli, foglio "Add" e dialog sono figli di `body` | `ViewerPanel`, `item-editor` | l'attributo deve stare su `<html>`, non su `.app-shell` |
| T20 | `.palette` (item editor) e `.palette-*` (profilo colore) sono famiglie diverse; `TagEditor` esiste due volte | - | niente selettori con prefisso `[class^=…]` |

## 9. Modifiche JSX

| File | Cosa | Obbligatoria? |
| --- | --- | --- |
| tutte le mie aree | **nessuna modifica obbligatoria**: gli stili inline portano solo colori reali, misure, variabili di posizione | - |
| `mirror.jsx` | wrapper attorno a `.mirror-photo img`, solo se si vuole la foto incassata | no |
| `main.jsx` (e `showcase-entry.jsx`) | import delle skin dopo `styles.css` | sì, fondazione |

Colori fissi da coprire via CSS: `#ffffff` S:1644 e 1667, `white` S:3119, `rgba(25,25,25,.2)` S:1844, `rgb(0 0 0 / 8%)` `hot-cards.css:133` (neutro: va bene).

## 10. Suddivisione proposta (cartella `src/skins/neumorphic/`)

**Fondazione: prima e in serie, un solo autore.**

| File | Selettori | Taglia |
| --- | --- | --- |
| `tokens.css` | token dell'app, più nuovi `--neu-raised`, `--neu-raised-sm`, `--neu-pressed`, `--neu-float`, `--neu-inset-media` (con riduzione ≤860 e ≤520) | S-M |
| `shared-panel.css` | `.viewer-overlay::before`, `.viewer`, `.viewer.shake`, `.icon-button`, `.viewer-icon-close`, `.modeled-hero*`, `.viewer-title-input`, `.confirm-layer`, `.confirm-dialog*` | M |
| `shared-controls.css` | `.primary-button`, `.secondary-button`, `.delete-button`, `.field input/select`, `.ai-mode-switch__pill*` | S |
| `shared-photo-controls.css` | `.stage-status`, `.stage-chip`, `.stage-error`, `.generate-button*`, `.tier-menu*`, **`.sheet-menu*`**, `.refine-composer*` | M |

**In parallelo, dopo la fondazione (selettori disgiunti).**

| File | Selettori | Taglia |
| --- | --- | --- |
| `gallery.css` | `.gallery-item*`, `.gallery-item__peek-dot*`, `.hot-card*`, `.category-nav button*` con `.color-filter-btn` (da accordare con l'area shell) | M |
| `item-sheet.css` | `.item-sheet__scroll` (scrollbar), `.item-stage`, `.viewer-art-floating`, `.sample-hint`, `.variant-photo-missing`, `.viewer-toolbar__button`, `.item-outfits*`, `.variant-strip*`, `.detail-row*`, `.detail-swatch*`, `.color-slot*`, `.selected-color-control*`, `.palette button`, `.add-secondary-button`, `.sample-button`, `.editable-tag*`, `.tag-input-row*`, `.save-bar*` | L |
| `add-variant.css` | `.add-variant-*`, `.variant-method-picker*`, `.sheet-field*`, `.variant-photo-upload*` | S |
| `color-profile.css` | `.color-*` di `color-profile.css` (**tranne** `.color-slot*`, `.color-filter-btn`), `.palette-*`, `.drape-*`, `.certified-*`, `.season-dot` | M |
| `declutter.css` | `.declutter-*` | S |
| `mirror.css` | `.mirror-*` | S-M |

Fuori da queste aree ma dipendenti: `.overview-card.is-checked .gallery-item__art` (Overview), `.viewer-art.outfit-viewer-art` (Outfits), `.viewer.onboarding` (Settings/onboarding), `.viewer.cheat-editor-panel` (cheat sheet), `.viewer.piece-picker-panel` (PiecePicker).

## 11. Dove il colore deve restare neutro o accurato

| Superficie | Vincolo |
| --- | --- |
| Drappi (`.drape-portrait`, `.drape-option-stage`) | il più severo: confronto visivo di pelle e tessuto. Intorno neutro, nessuna luce sopra |
| `.palette-swatch`, `.palette-candidate`, `.certified-strip span`, `.drape-fabric-chip`, `.color-pigment-dot`, `.season-dot` | colore pieno, solo anello neutro 1px |
| `.palette button`, `.detail-swatch__dot`, input colore, `.hot-card__swatch` | idem |
| Ritagli e foto (`.gallery-item img`, `.viewer-art img`, `.declutter-card__art`, `.mirror-photo img`, hero) | nessun filtro di colore o `mix-blend`; tenere `--shadow-contact` |
| `.item-stage` e card della gallery | il fondo deve restare più scuro del bianco: un capo bianco su base quasi bianca sparisce (motivo di `--surface-stage`, commento all'inizio di S) |

# Inventario neumorfico: Overview, outfit, suggerimenti, cheat sheet, PiecePicker, Inspo

> Materiale di supporto del [piano](../neumorphic-restyle-plan.md), scritto a `96eaec8` prima delle decisioni finali. **Se contraddice il piano, vale il piano.** Proprietà dei selettori: solo `test/helpers/skin-ownership.mjs` (nella patch di fondazione), non le tabelle "Divisione" qui sotto.

Letto su `ci/windows-macos-only` a `96eaec8`. Solo lettura del codice; nessuna prova nel browser. I punti ricavati dalle regole di cascata e non visti a schermo sono segnati **(dedotto)**. I percorsi sono relativi a `Z:\Repo-personal\wardrobe`.

Legenda. **Oggi**: R = rialzato, I = incavato o piano di fondo, P = piatto. **Token**: SI = cambiare i token basta; PARZ = i token cambiano colore e ombra ma restano bordi, tinte o stati da riscrivere; NO = servono regole. **Tipo**: L = CSS scritto a mano, S = shadcn.

## 0. Fatti trasversali

| Fatto | Prova |
| --- | --- |
| Tutta l'area è CSS scritto a mano (`@layer legacy`). Di shadcn c'è solo `PageStatus` (Alert, Empty, Spinner), usato da `outfits.jsx:664`, `overview-pieces.jsx:196`, `inspo.jsx:469`. | `grep components/ui/`: fuori da `ui/` lo importano solo AppShell, AppSidebar, PageStatus, import-confirm-dialog, transfer-progress, showcase-entry |
| La testata di `docs/shadcn-migration-plan.md` dice "non avviato", ma la tabella in fondo segna fatti gli step fino a S13. Gli step di quest'area (S22, S23, S31–S36) non sono fatti. | tabella, righe 225-226, e codice |
| `.sr-only` **non è** in `suggestions.css` né in altri CSS scritti a mano: è la utility di Tailwind. Nessun lavoro. | `grep sr-only src --include=*.css` = 0 |
| Ordine reale dei fogli: … inspo → wishlist → outfits → suggestions → confirm-dialog → piece-picker → cheat-sheets → overview → … → mobile-chrome → … → **styles.css ultimo**. | DFS degli import da `main.jsx`; conferma visiva: `.piece-picker__confirm` chiede 44px ma il bottone è alto 38px (`.primary-button` di styles.css vince a parità di specificità) |
| `styles.css` nomina classi di quest'area nei blocchi di accessibilità: `.outfit-card-art`, `.outfit-card-hero` (2162-2182), `.style-memo` (2208, 2237), `.outfit-stack`, `.outfit-viewer-piece-tile`, `.viewer-art.outfit-viewer-art` (2245-2248). | styles.css |
| I pannelli escono in portale su `body` (`ViewerPanel.jsx`). `data-skin` su `<html>` li copre; un attributo su `#root` no. | `createPortal(content, document.body)` |

## 1. Overview: guscio e Pieces (`src/overview.jsx`, `src/overview-pieces.jsx`, `src/overview.css`)

| Superficie | Selettori (`overview.css:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Schede di sezione | `.overview-subnav` 35-42 (border-bottom); `button.is-active::after` 55 (barra brand) | pagina | P → pista I con scheda attiva R | is-active, focus 56 | 1 (3 bottoni) | NO | L |
| Bottone "+ Outfit" / "+ Cheat sheet" | `.overview-panel-head__add` 22-24 (fondo brand, **senza ombra**) | pagina | P pieno → R pieno | disabled, focus; **niente hover né active** | 1 | NO | L, **condiviso** |
| Ricerca | `.overview-search` 58-71 (bordo, `--paper-raised`, `--shadow-xs`) | pagina | R leggero → **I** | `:focus-within` 73-76 (**alone rotto**, vedi T5) | 1 | NO (inversione) | L |
| Pulsanti tondi | `.overview-search__clear`, `.overview-active-filter button`, `.overview-selection__header > button` 93-110; bordo e `--paper` 246 | ricerca / pillola / pannello | P | hover | 1-3 | PARZ | L |
| Pillola del filtro | `.overview-active-filter` 131-143 (solo bordo) | pagina | P → R o I | – | 0-1 | NO | L |
| Chip di evidenza | `.overview-evidence button` 177-195 | pagina | P (`--wash-1`) → R, premuto I | hover, `.is-active` (`color-mix` brand 9%), focus 126 | molti: più chip per sezione | NO | L |
| Card del capo | `.gallery-item__art` di `styles.css:857-989`; qui solo `.overview-card .gallery-item__art` 205, 296, 356 e `.is-checked` 209 | pagina | R | hover, focus, active, `.selected`, `.is-checked` | **1 per capo** | PARZ | L, **condivisa** |
| Casella sulla card | `.overview-card__select` 210-224: `rgba(46,42,38,.19)` e `rgba(251,247,240,.95)` **fissi**, `--shadow-xs` | **sopra una card R** | R → R piccolo | hover 229, checked 227, focus 228 | 1 per capo | **NO** | L |
| Segno di spunta | `.overview-card__check` 226-229 | dentro la casella | bordo → I vuoto, pieno brand | come sopra | 1 per capo | PARZ | L |
| Pannello di selezione, desktop | `.overview-selection--desktop` 231-242 (bordo, `--paper-raised`, `--shadow-sm`, `overflow-y: auto`, sticky) | pagina | R | – | 0-1 | SI, più bordo | L |
| Righe del pannello | `.overview-selection__summary` 249, `.overview-tag-row` 253-257 (hairline) | pannello R | P | remove: hover, disabled | 1 + n tag | PARZ | L |
| Campo tag + Add | `.overview-tag-form__controls input` 262-263 e `> button` 264-265: **saldati** (`border-right: 0`, raggi a metà) | pannello R | I + R pieno | focus, disabled | 1 | **NO** (vanno separati) | L |
| Cassetto telefono | `.overview-drawer` 298-316 (bordo, `--paper-raised`, `--shadow-lg`, `overflow: hidden`), `__toggle` 317-335, `__grab` 336 | **sopra la griglia**, fisso | R fluttuante | `.is-expanded` 316, 335, 344 | 0-1 | SI, più bordo | L |
| Nessun risultato | `.overview-no-results button` 112-124 | pagina | R | hover, focus | 0-1 | PARZ | L |

- **Movimento**: il cassetto trascina con `--overview-drag-y` (`overview-pieces.jsx:303`) su `transform`, con `transition` anche su `max-height`; `will-change: transform` (314). Ombra e sfondo non sono animati.
- **JSX**: nessuna modifica. Nessuno stile inline di colore.

## 2. Outfit (`src/outfits.jsx`, `src/outfits.css`, `src/components/OutfitStack.jsx`)

| Superficie | Selettori (`outfits.css:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Card dell'outfit | `.outfit-card-art` 97-117 (bordo, `--surface-stage`, `--glass-edge` + `--shadow-sm`, `overflow: hidden`) | pagina | R con fondo "palco" | hover 111-114, active 117, focus 90, `.is-processing` 331 | 1 per outfit | PARZ | L |
| Foto con modella | `.outfit-card-hero img` 127-149 (`filter: blur(12px)`, poi none; hover `opacity .14` + `saturate`) | riempie la card | – | data-loaded, hover, focus | 1 per outfit con foto | – (non toccare) | L |
| Capi sparsi | `.outfit-card-hover-piece` 164-185, 200-213 (`filter: var(--shadow-contact)`) | card | ombra di contatto | hover, focus | fino a 12 per outfit | SI (`--shadow-contact`) | L |
| Velo del nome | `.outfit-card-caption` 302-313 (gradiente da `--paper-warm` 94%) | sopra foto o capi | velo | in hover con puntatore; sempre visibile al tocco | 1 per outfit | SI | L |
| Fascia "Generating…" | `.outfit-card-processing` 224-233 (`color-mix` + `backdrop-filter`) | card | vetro → tinta piena | – | 0-n | PARZ | L |
| "Wore it" | `.outfit-worn-btn` 19-71: `color-mix(--paper 82%)`, `blur(8px)` letterale, **ombra fissa `rgb(0 0 0 / 12%)`** (33) | **sopra la card R** (e sopra la foto) | vetro → R piccolo | hover 56, `.is-worn` 61-67 (inchiostro), focus, `hover: none` 69 | 1 per outfit | **NO** | L |
| Pila di capi | `.outfit-stack` 387-397 (bordo, `--surface-stage`, edge + sm); `.compact` 419-427; `.outfit-stack-item img` 412-417 | **5 contesti**, vedi §7 | R → I (palco) | – | 1-5 | NO | L, **condivisa** |
| Palco della scheda | `.viewer-art.outfit-viewer-art` 431-452 (0,2,0) | `.viewer` R | R → **I** | – | 0-1 | NO | L |
| Tessere dei capi | `.outfit-viewer-piece-tile` 491-512 | `.viewer` R | R → I o R piccola | – | 1 per capo dell'outfit | PARZ | L |
| Note di stile | `.outfit-style-summary` 247-254 (hairline), `.outfit-style-tag` 282-291 (`--wash-1`) | `.viewer` | P | – | pochi | PARZ | L |
| Avviso "Out of date" | `.outfit-outdated` 257-266 (`color-mix` brand-warm) | `.viewer` | P tinto | – | 0-1 | PARZ | L, gemello di `.piece-picker__notice` |
| Nudge | `.nudge-banner` 524-536 (`--glass-border`, `--glass-card`, edge + sm), `__icon` 538-547, `__dismiss` 559-577 | pagina | R | dismiss: hover, focus, active; animazione `nudge-in` | 0-1 | SI, più bordo | L |

- **Da altri file**: "Suggest outfit" usa `.top-action.top-action--secondary.ai-action` (`styles.css:291-548`): hover a specificità (0,3,0) e raggio con `filter: drop-shadow` da conservare. La scheda usa `.viewer*`, `.modeled-hero`, `.stage-action`, `.stage-chip`, `.stage-status`, `.stage-error`, `.generate-button*`, `.tier-menu*`, `.refine-composer*`, `.viewer-title*`, `.primary/.secondary/.delete-button`, `.field`.
- **Particolarità esistente**: `.outfit-card-art .outfit-stack` (216-222) toglie bordo e fondo ma **non** `box-shadow`; `.outfit-viewer-art .outfit-stack` (470-477) lo toglie. Con un'ombra neumorfica più marcata, l'outfit senza capi mostra un riquadro in rilievo dentro la card.
- **JSX**: nessuna modifica. Inline c'è solo geometria: `outfits.jsx:114-120, 128-133` (posizioni, `--rot`), `OutfitStack.jsx` (`transform`, `zIndex`). L'apertura a ventaglio è `transform` statico, senza gesture.

## 3. Suggerimenti (`src/suggestions.jsx`, `src/suggestions.css`, `src/hooks/useDeckGesture.js`)

| Superficie | Selettori (`suggestions.css:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pannello | `.viewer-entry.suggestion-panel-entry` 13, `.suggestion-panel` 18-24 (`overflow: hidden`) | scrim | R (da `.viewer`) | – | 1 | SI | L |
| Memo | `.style-memo` 46-55 (bordo, `--glass-card`) | `.viewer` | P → I | contrast e reduced-transparency in styles.css | 0-1 | PARZ | L |
| Occasioni | `.occasion-picker button` 93-124 | `.viewer`, **in un contenitore con `overflow-x: auto`** (83-91, solo 6px sotto) | R → R, attivo I | `.active` 113-117 (inset 1px), hover 120, focus, active | 5 | NO | L |
| Carte del mazzo | `.deck-card` 136-165 (bordo, gradiente opaco `--paper-raised`→`--paper-warm`, `--shadow-md`, edge) | `.viewer`, **una sull'altra** | R | `.is-dragging` 168, 183 (`--shadow-lg`), `.is-leaving` 175, `--depth` 0-2 | 3, 4 durante l'uscita | SI, più bordo | L |
| Pila nella carta | `.deck-card-stack .outfit-stack` 200, `.deck-card-scroll .outfit-stack` 249-250 | carta R | → I | – | 1 per carta | v. §2 | L |
| Timbri | `.deck-stamp--like` 273, `--pass` 274 (`--wash-3`, traslucido) | carta R | P | opacità scritta dalla gesture | 2 per carta | PARZ | L |
| ♥ e ✕ | `.deck-action` 285-303, `--like` 311-319, 323-328 | `.viewer` | R (tondi 60 e 72px) → active I | hover, disabled, focus, active `scale(.9)` | 2 | PARZ | L |
| Undo | `.deck-undo` 406-429 | **sopra la carta R** (z 30) | R fluttuante | hover, focus | 0-1 | SI, più bordo | L |
| Vuoto, attesa, fine | `.deck-placeholder` 364-398 (bordo tratteggiato) | `.viewer` | P → I | `.deck-done` | 0-1 | NO | L |

- **Gesture**: `useDeckGesture` scrive su nodo solo `transform`, `opacity`, la classe `is-dragging` e l'opacità dei timbri. Non legge né scrive ombre, bordi o sfondi: la skin è libera su quelli. Non deve toccare `transform`, `opacity`, `transition`, `will-change`, `z-index`, `touch-action`, `inset` e `padding` di `.deck` e `.deck-card`.
- **La carta deve restare opaca** (commento a 145-147): con un fondo traslucido si legge la carta sotto.
- La maschera di `.deck-card-scroll` (214-215) e il suo `overflow` tagliano le ombre della pila.
- **JSX**: nessuna modifica. Inline: `--depth` (71), `--dx/--delay/--scale` (54).

## 4. Cheat sheet (`src/cheat-sheets.jsx`, `src/cheat-sheets.css`)

| Superficie | Selettori (`cheat-sheets.css:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Raccolta**: copertina | `.cheat-card__cover` 10-11 (`#fff` fisso, bordo) | pagina | P → R con foglio bianco | hover 151 | 1 per foglio | NO | L |
| Matita sulla card | `.cheat-card__edit` 8-9, 156 | **sopra la copertina** | R fluttuante | opacità 0 → 1, focus-within, tocco | 1 per foglio | PARZ | L |
| Vuoto | `.cheat-collection__empty` 14-19 (tratteggio) | pagina | P → I | bottone disabled | 0-1 | NO | L |
| **Schermo intero** | `.cheat-fullscreen` 117, `__header` 118 (hairline), `__draft` 122, `__scroll` 123 (`--surface-stage`) | tutto lo schermo; `.cheat-preview-panel` azzera bordo e raggio (115) | P / I | focus 127 | 0-1 | PARZ | L |
| **Editor**: struttura | `__header` 29, `__left-pane` 34, `__footer` 130 (hairline); `__preview-pane` 88 (`--surface-stage`) | `.viewer` | P, anteprima I | – | 1 | PARZ | L |
| Campi | `.cheat-title-field input, textarea` 39-43; `.cheat-selected-piece__details select` 54 | colonna / card Beautify | R leggero → **I** | focus-visible 140, disabled 139 | 3 + 1 per capo | NO | L |
| Righe dei capi | `.cheat-selected-piece` 48, `__image` 49 (`--surface-stage`), `__scale button` 56, `__remove` 58, `.is-error` 59, `__issue button` 62 | colonna | P / I / R | hover 152, disabled, error | 1 per capo (nessun massimo) | NO | L |
| Card Beautify | `.cheat-beautify` 72 (bordo, `--paper-raised`) | colonna | P → R, poi campo I dentro | details aperto | 1 | NO | L |
| Interruttore Original / AI | `.cheat-preview__versions` 90-93, `.is-empty` 91 | **sopra il palco I** | R → pista | `aria-pressed` (inchiostro), active 84 | 0-1 | NO | L |
| Fullscreen | `.cheat-preview__fullscreen` 94-95 | palco I | R | disabled | 1 | PARZ | L |
| Foglio | `__bands` 100, `__saved-image` 105, `__placeholder` 108: **`#fff`** | palco I | foglio | – | 1 | **non cambiare** | L |
| Scheletro | `.cheat-preview__surface-skeleton` 103: `#e8e7e3`, `#f8f7f4` fissi | sopra il foglio bianco | – | busy | 0-1 | non cambiare | L |
| Etichetta "Last saved" | `.cheat-preview__stale > span` 107 | sul foglio | R | – | 0-1 | SI | L |
| Telefono | `__mobile-tabs` 175-177, `__mini-preview` 183, `__handle span` 170 | `.viewer` | P / I | `.is-active` | 1 | NO | L |
| Vassoio (anteprima del picker) | `.cheat-tray__art` 67 | lato del picker | I | – | 1 per capo | SI | L |
| Footer | `.cheat-editor__footer button` 135, `__save` 136, `__delete` 137 | footer | P → R | disabled 139 | 2-3 | NO | L |
| Conferme | `.cheat-confirm-layer` 142, `.cheat-confirm` 143, `__actions button` 147-148 | sopra l'editor | R | – | 0-1 | PARZ | L, **copia di `.confirm-dialog*`** |

- **JSX**: nessuna modifica. Inline: `width` del contenuto a schermo intero (209).

### `src/cheat-sheet-renderer.js`: fuori ambito

Disegna su canvas un'immagine esportata: fondo `#fff` (94), titolo `#25231f` (109), ombra `rgba(37,35,31,.16)` (126-128). Non legge token né CSS, quindi la skin non la cambia. **Non va toccato**: l'immagine è un file salvato e scaricato, uguale nelle due skin. Per lo stesso motivo il contenitore dell'anteprima resta bianco: le fasce sono PNG opachi bianchi e un fondo diverso mostrerebbe un bordo.

## 5. PiecePicker (`src/components/PiecePicker.jsx`, `src/components/piece-picker.css`)

Usato da due funzioni: outfit (`outfits.jsx:195`) e cheat sheet (creazione e "Edit pieces", `cheat-sheets.jsx:752`).

| Superficie | Selettori (`piece-picker.css:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pannello | `.viewer-overlay.piece-picker-overlay …` 7-10 (fino a 0,4,0); telefono 160-162 con `border-radius: 0 !important` | scrim | R; pieno schermo su telefono | – | 1 | SI | L |
| Testata, filtri | 15, 22 (hairline) | `.viewer` | P | – | 1 | SI | L |
| Ricerca | `.piece-picker__search` 23-24 | `.viewer` | R leggero → **I** | focus-visible | 1 | NO | L |
| Chip categoria e tag | `.piece-picker__chip` 27-31; contenitore `__chips` 25 con **`overflow-x: auto` e padding 0** | `.viewer` | P → R, attivo I | `.is-active` (inchiostro pieno), hover 116, focus | 12 + tag | NO | L |
| Avvisi | `.piece-picker__notice` 37 | `.viewer` | P tinto | – | 0-2 | PARZ | L, usata anche da `outfits.jsx:204` |
| Card | `.piece-picker__art` 55-73 (ricetta di `.gallery-item__art`, **ma senza `::before`**) | `.viewer`, in `__grid-pane` con overflow (padding 20/24px) | R | hover 109-115, active 100, focus 99, `.is-selected` 94, `.is-blocked` 104-106 | **1 per capo** | PARZ | L |
| Spunta | `.piece-picker__check` 77-93: `rgba()` **fissi** (86, 88) | sopra la card R | R piccolo | selezionata 93 | 1 per capo | **NO** | L |
| Miniature delle varianti | `.piece-picker__variants button` 124-146; contenitore 122 con overflow e padding 0 | `.viewer`, sotto la card | R → attiva I | `.is-active`, active, focus | n per capo selezionato | NO | L |
| Lato / cassetto | `.piece-picker__side` 43 (hairline), telefono 175 (`--paper-warm`), `__tray-toggle` 176 | `.viewer` | P | `.is-open` | 1 | SI | L |
| Scarta | `.confirm-layer`, `.confirm-dialog*` (`confirm-dialog.css:5-14`) | sopra il pannello | R | focus | 0-1 | PARZ | L, condivisa |

- **JSX**: nessuna modifica, nessuno stile inline.

## 6. Inspo e wishlist (`src/inspo.jsx`, `src/inspo.css`, `src/wishlist.css`)

| Superficie | Selettori (`file:riga`) | Poggia su | Oggi → verso | Stati | Quante | Token | Tipo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Filtri | `.category-nav button` (`styles.css:756-813`) | pagina, in overflow | P, attivo R | hover, active | 1 riga | PARZ | L, **condivisa** |
| Card di pin e capi | `.gallery-item*`, `--photo` (`styles.css:842-989`) | pagina | R; la foto copre tutta la card | come Wardrobe | 1 per pin o capo | PARZ | L, **condivisa** |
| "Retry" | `.wishlist-retry-badge` (`wishlist.css:6-40`) | sopra la card | R fluttuante | hover e focus = pieno brand (**focus senza outline**), disabled | 0-n | PARZ | L |
| Note del pin | `.inspo-notes-field textarea` (`inspo.css:8-21`) | `.viewer` | → **I** | focus | 0-1 | NO | L |
| Schede dell'importer | `.inspo-tabs` 34-65 | `.viewer` | P → pista I con attiva R | `.active`, hover | 1 | NO | L |
| Campo URL | `.inspo-url-field textarea` 82-95 | `.viewer` | → **I** | focus | 0-1 | NO | L |
| Zona di rilascio | `.inspo-dropzone` 105-124 (tratteggio, `--glass-card`) | `.viewer` | P → I | `.over`; **manca il focus-visible** | 0-1 | NO | L |
| Coda | `.inspo-queue` 166-222 (overflow), `__thumb` (`--line` come fondo), `__remove` | `.viewer` | P | hover | n file | SI | L |
| Errori | `.inspo-import-errors` 225-234: `rgba(138,63,53,.07)` **fisso** | `.viewer` | P tinto | – | 0-1 | PARZ | L |
| Morto | `.inspo-drop-btn` 147-163, 242-247: nessun JSX la usa | – | – | – | 0 | – | saltare |

- **JSX**: nessuna modifica. `inspo.jsx:145` ha `style={{ color: "var(--ink-muted)" }}`: usa un token, quindi segue la skin; 170 è `display: block`; 200 è `--stagger-index`.

## 7. Selettori condivisi (uso reale nei `.jsx`)

| Famiglia | Definita in | Usata da | A chi assegnarla |
| --- | --- | --- | --- |
| Token (`--paper*`, `--surface-stage`, `--shadow-*`, `--glass-*`, `--line`, `--wash-*`, `--shadow-contact`) | `styles.css:4-160` | tutti | fondamenta |
| `.viewer-overlay`, `.viewer-entry`, `.viewer`, `.viewer-icon-close`, `.viewer-heading` | styles.css 1013-1276, mobile-chrome 340-392 | ogni pannello | fondamenta |
| `.primary-button`, `.secondary-button`, `.delete-button`, `.icon-button` | styles.css 1199-1218, 1539-1624 | quasi tutti | fondamenta |
| `.overview-panel-head__add` (con `.overview-panel-head*`) | overview.css 17-24 | `outfits.jsx:632-658`, `cheat-sheets.jsx:94-99`; **mai `overview*.jsx`** | fondamenta, stessa ricetta di `.primary-button` |
| `.top-action*`, `.ai-action*` | styles.css 291-560 | `outfits.jsx`, `import-flow.jsx` | fondamenta |
| `.field`, `.status`, `.details-label`, `.viewer-title*` | styles.css | outfits, inspo, item-editor e altri | fondamenta |
| `.stage-*`, `.generate-button*`, `.tier-menu*`, `.refine-composer*`, `.modeled-hero` | styles.css 1118-1165, 2341-2767 | outfits, inspo, cheat-sheets, item-editor | fondamenta |
| `.gallery-item*`, `.gallery-grid`, `.category-nav` | styles.css 735-1000 | App, inspo, overview-pieces (tramite `GalleryItem`) | fondamenta (o area Wardrobe) |
| `.outfit-stack`, `-zone`, `-item`, `.compact` | outfits.css 387-427 | `OutfitStack` in 5 contesti: card senza capi, scheda senza capi, anteprima del picker, carta del mazzo, più `.compact` (**nessun chiamante la passa**) | fondamenta |
| `.confirm-layer`, `.confirm-dialog*` + `.cheat-confirm*` | confirm-dialog.css, cheat-sheets.css 142-148 | PiecePicker / editor | fondamenta, un solo elenco di selettori |
| `.piece-picker__notice` e `.outfit-outdated` | piece-picker.css 37, outfits.css 257 | picker, outfits | ognuna nel suo file; tinta da un token comune |
| `.outfit-card-spinner` | outfits.css 244 | outfits, suggestions | nessun lavoro (solo animazione) |
| `is-active`, `active`, `is-selected`, `is-open`, `is-error`, `is-processing`, `is-dragging`, `over` | ovunque | ovunque | **mai da sole**: sempre sotto la classe della funzione |

Oggi "selezionato" si disegna in sei modi: barra sotto (schede Overview, Inspo), tinta brand (evidenze), anello interno (occasioni), inchiostro pieno (chip del picker, Original/AI), pillola rialzata (`category-nav`), tinta `--wash-2` (schede mobili dell'editor). Le fondamenta devono fissare **una** ricetta per "premuto" e una per "scheda attiva", altrimenti ogni agente ne inventa una.

## 8. Divisione proposta

Percorso proposto: `src/skins/neumorphic/`. **N0 va prima; N1-N7 in parallelo**, con selettori disgiunti.

| Task | File | Selettori (esclusivi) | Taglia | Dipende |
| --- | --- | --- | --- | --- |
| **N0** Fondamenta | `foundation.css` (più l'aggancio in `main.jsx` e `showcase-entry.jsx`, e i file N1-N7 vuoti) | tutta la colonna "fondamenta" del §7 | L | – |
| **N1** Overview e Pieces | `overview.css` | `.overview-subnav`, `-search*`, `-active-filter`, `-no-results`, `-evidence`, `-card*` (compreso `.overview-card.is-checked .gallery-item__art`), `-selection*`, `-tag-*`, `-drawer*`. **Non** `.overview-panel-head*` | M | N0 |
| **N2** Outfit | `outfits.css` | `.outfit-card*`, `.outfit-worn-btn*`, `.outfit-viewer-*`, `.outfit-style-*`, `.outfit-outdated`, `.nudge-banner*`. **Non** `.outfit-stack*` | M | N0 |
| **N3** Suggerimenti | `suggestions.css` | `.suggestion-*`, `.style-memo*`, `.occasion-picker`, `.deck*`, `.heart-burst` | M | N0 |
| **N4** PiecePicker | `piece-picker.css` | `.piece-picker*` | M | N0 |
| **N5** Editor cheat sheet | `cheat-editor.css` | `.cheat-editor*`, `.cheat-title-field`, `.cheat-piece-count`, `.cheat-selected-*`, `.cheat-beautify*`, `.cheat-preview__*`, `.cheat-render-error`, `.cheat-tray*` | L | N0 |
| **N6** Raccolta e schermo intero | `cheat-collection.css` | `.cheat-collection*`, `.cheat-card*`, `.cheat-message*`, `.cheat-fullscreen*`, `.cheat-preview-overlay/-entry/-panel` | S | N0 |
| **N7** Inspo | `inspo.css` | `.inspo-*`, `.wishlist-*` | S | N0 |

N6 e N5 si dividono al confine `.cheat-preview__` (due trattini bassi, N5) e `.cheat-preview-` (trattino, N6).

## 9. Modifiche JSX

| Dove | Serve? | Nota |
| --- | --- | --- |
| Componenti dell'area | **No** | Nessun colore fisso, bordo o ombra inline |
| `src/main.jsx`, `src/showcase-entry.jsx` | Sì, solo in N0 | import della skin **dopo** `styles.css` |
| `index.html` e il punto che imposta `data-skin` | Sì, solo in N0 | l'attributo va messo prima del primo paint; `theme-color` è fisso a `#f4f0e8` |
| `cheat-sheet-renderer.js` | **No** | immagine esportata |

## 10. Trappole

| # | Trappola | Cosa fare |
| --- | --- | --- |
| T1 | `test/css-layers.test.mjs` impone che **ogni** `.css` sotto `src/` (tranne `index.css`) sia **un solo** blocco `@layer legacy`, senza sintassi Tailwind; un file di soli `@import` fallisce; l'ordine dei layer è una stringa esatta. | File di skin in `@layer legacy`, importati uno per uno da `main.jsx`. Un layer `skin` separato richiede di cambiare il test e, essendo successivo, batterebbe anche gli stati hover e focus di base; lì gli `!important` di `legacy` vincerebbero comunque. |
| T2 | `styles.css` è l'ultimo foglio. `[data-skin="neumorphic"] { --paper… }` pareggia con `:root` (0,1,0) e **perde** se importato prima. | Token su `:root[data-skin="neumorphic"]` (0,2,0). |
| T3 | Con `[data-skin] .x` (0,2,0) una regola di riposo batte o pareggia gli azzeramenti di contesto: `.outfit-card-art .outfit-stack`, `.outfit-viewer-art .outfit-stack`, `.outfit-stack.compact` (tutti 0,2,0), e gli stati a una classe più pseudo-classe. | Prefisso a specificità zero, `:where([data-skin="neumorphic"]) .x`, con la skin importata dopo `styles.css`: stesso selettore della base, stessa specificità, vince per ordine. |
| T4 | In qualunque dei due modi la regola di riposo batte i blocchi `prefers-reduced-transparency` e `prefers-contrast` di `styles.css:2196-2258` e le media query a parità di specificità. | Ogni file ridichiara contrasto alto (bordo visibile) per le proprie superfici. |
| T5 | `--ring-focus` è un'ombra completa (`styles.css:103`), non un colore. `overview.css:75` la usa come colore: dichiarazione non valida, quindi al fuoco la ricerca perde anche l'ombra **(dedotto)**. | Bug esistente, da correggere a parte; nella skin usare `box-shadow: var(--ring-focus)`. |
| T6 | `--glass-edge` e `--shadow-*` stanno in elenchi separati da virgole. Il valore `none` rende **invalida** l'intera dichiarazione. | Per spegnerli: `0 0 transparent`. `none` va bene solo per `--glass-blur*` e per `--shadow-contact` (è un `filter`). |
| T7 | Le variabili shadcn (`--card`, `--input`, `--border`…) stanno in un `:root` fuori dai layer: un file `@layer legacy` non le può battere, e il test vieta di dichiararle. | Seguono da sole i token dell'app; un valore diverso va deciso in `index.css`. |
| T8 | Contenitori con overflow che tagliano le doppie ombre: `.piece-picker__chips` e `__variants` (padding 0), `.occasion-picker` (6px solo sotto), `.category-nav`, `.piece-picker__grid-pane`, `.deck-card-scroll` (anche maschera), `.suggestion-panel`, `.overview-selection--desktop`, `.cheat-editor__left-pane`, `.inspo-queue`. | Padding più margine negativo, come già in `.category-nav` (styles.css 742-749), oppure ombre corte. |
| T9 | Un'ombra `inset` finisce **sotto** i figli: sulle card con foto a tutto campo non si vede. | Disegnarla su `::after` con `pointer-events: none`. Liberi: `.outfit-card-art`, `.cheat-card__cover`. `.gallery-item__art::before` è occupato. |
| T10 | `.overview-card.is-checked .gallery-item__art` (0,3,0) pareggia con `.gallery-item:hover .gallery-item__art`, che sta in `styles.css` e vince: una card selezionata **perde il bordo in hover (dedotto)**. | N1 dichiara anche `.is-checked` + hover. |
| T11 | Colori fissi: `overview.css:219,221`; `piece-picker.css:86,88`; `outfits.css:31-33`; `inspo.css:230`; `cheat-sheets.css:10,100,103,105,108`. | Riscrivere i primi quattro gruppi; il bianco dei cheat sheet resta. |
| T12 | La gerarchia attuale è di **tono** (`--paper-raised` > `--paper-warm` > `--surface-stage`). Con un solo colore di base le tessere, il palco dell'anteprima e i vassoi spariscono. | Dare a ciascuno un incavo esplicito. |
| T13 | `--paper` e `--paper-raised` sono anche **colore del testo** sui pieni brand e inchiostro. | Non scurirli; meglio un token nuovo per la base. |
| T14 | Contrasto calcolato di `--ink-muted` (#6d675f): 4,92 su `--paper`, **4,54 su `--surface-stage`**. Molti testi sono a 9-11px. | La base non può essere più scura di `#eee7d9` senza scurire anche `--ink-muted`. |
| T15 | Togliendo i bordi, campi, caselle e chip restano riconoscibili solo dall'ombra (oggi `--line` sul fondo è già 1,2-1,4:1). | Selezione e fuoco mai affidati alla sola ombra: tenere `outline` e una tinta brand. |
| T16 | Le regole esistenti limitano la sfocatura: niente `backdrop-filter` sulle card. Pieces e il picker hanno 2 elementi con ombra per capo. | Solo `box-shadow`; mai `filter: drop-shadow` sul contenitore; non animare ombre a riposo. |
| T17 | `.piece-picker__art` e `.gallery-item__art` sono copie separate; idem `.cheat-confirm` e `.confirm-dialog`. | Ricette nei token di N0, o le due griglie divergono. |

## 11. Schermate di riferimento

**Quelle esistenti sono vecchie per le viste.** Le PNG sono del 2026-12-20, prima di S11, S12 e S13: mostrano la barra in alto con Wardrobe/Overview/Inspo, che su desktop non c'è più. Il primo passo del piano deve rifare **tutte** le schermate dell'area sul `main` attuale, altrimenti il confronto "look attuale invariato" non è possibile.

| Superficie | Schermata (desktop e telefono) | Stato |
| --- | --- | --- |
| Overview › Outfits, con e senza dati | `overview-outfits`, `-empty` | c'è, da rifare |
| Scheda outfit, solo flat-lay | `outfit-viewer` | c'è, da rifare |
| Picker, nuovo outfit | `outfit-new` | c'è (0 capi scelti) |
| Suggest, stato iniziale | `suggest-outfit` | c'è |
| Overview › Cheat sheets vuota | `overview-cheat-sheets-empty` | c'è, da rifare |
| **`cheat-sheet-new`** | mostra il **PiecePicker** "New cheat sheet", **non l'editor** come dice il README | l'editor non ha schermate |
| Overview › Pieces, vuota, con selezione | `overview-pieces*` | c'è; su telefono il cassetto è **chiuso** |
| Inspo vuota, Sources | `inspo-empty`, `inspo-sources-empty` | c'è, da rifare |

**Mancanti, da richiedere:**

| Superficie | Come ottenerla senza AI |
| --- | --- |
| Editor cheat sheet (capi e anteprima; su telefono le due schede) | dal picker: scegliere capi e premere Next, senza salvare |
| Raccolta con fogli, schermo intero, interruttore Original/AI | foglio nei dati demo, con `aiImage` |
| Conferme: `.cheat-confirm`, `.confirm-dialog` | modificare e chiudere |
| Picker con capi scelti, varianti, capi bloccati, avviso, cassetto aperto | clic; servono varianti nei dati demo |
| Mazzo: riposo, trascinamento, Undo, fine | rispondere a `/api/suggestions/generate` con dati finti (`page.route`) |
| Card outfit in hover; "Wore it" e "Worn" | hover; `wornToday` nei dati |
| Outfit con foto, in lavorazione, in errore, "Out of date"; `RefineComposer`, menu qualità | `modeledImage` e stati nei dati demo |
| Pieces: ricerca con fuoco, filtro attivo, nessun risultato, cassetto aperto | clic |
| Inspo con pin e capi, "Retry"; scheda del pin | pin e capi wishlist nei dati demo |
| Importer di Inspo (URL, rilascio, coda, errori) | serve la configurazione completa, o API finte |
| Contrasto alto, trasparenza ridotta | emulazione di Playwright |

Vanno estesi `seed-demo-data.mjs` (oggi 9 capi e 2 outfit, senza varianti, foto, pin o fogli) e `capture.mjs` (parametro per la skin).

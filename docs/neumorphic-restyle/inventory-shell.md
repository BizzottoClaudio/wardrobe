# Inventario skin neumorphic: ui/, shell, Settings e backup, onboarding, import

> Materiale di supporto del [piano](../neumorphic-restyle-plan.md), scritto a `96eaec8` prima delle decisioni finali. **Se contraddice il piano, vale il piano.** Proprietà dei selettori: solo `test/helpers/skin-ownership.mjs` (nella patch di fondazione), non le tabelle "Divisione" qui sotto.

Fotografia del codice a `96eaec8` (branch `ci/windows-macos-only`). Percorsi relativi a `src/` se non indicato. Stato migrazione verificato nel codice: **S01–S13 fatti, S14 in poi no**.

Legenda: **R** = rilievo (raised), **I** = incavo (inset), **F** = piatto. "Token" = bastano i token? "JSX" = serve toccare il markup?

## 0. Stato reale della migrazione

| Zona | Stato | Prova |
| --- | --- | --- |
| Sidebar, AppShell, PageHeader | shadcn/Tailwind | `components/AppSidebar.jsx`, `PageHeader.jsx:20-34` |
| PageStatus, transfer-progress | shadcn (Alert, Empty, Spinner, Progress) | `components/PageStatus.jsx:3-5`, `transfer-progress.jsx:3` |
| Conferma import + interruttore white balance | shadcn (Dialog, Field, Switch, Button) | `import-confirm-dialog.jsx:3-6` |
| Settings, backup locale, Drive, R2, onboarding, resto di import | **legacy CSS** (unica eccezione: `TransferProgress`/`TransferBar`) | nessun import da `ui/` |
| Azioni globali, BottomNav, header telefono, pillole categoria | **legacy CSS** | `styles.css`, `mobile-chrome.css` |

## 1. Cascata: fatti che decidono come si scrive la skin

Verificati con una pagina di prova in Chrome headless (V) o sul CSS compilato in `dist/` del 22/12 (D).

| # | Fatto | Conseguenza |
| --- | --- | --- |
| C1 | Layer: `theme, base, legacy, components, utilities` (`index.css:1`). Una regola `[data-skin] …` in `legacy` **perde** contro le utility a qualunque specificità (V) | Per i componenti `ui/`, sidebar e PageHeader la skin deve stare in un layer dopo `utilities`: `@layer …, utilities, skin;` |
| C2 | Le variabili shadcn (`--card`, `--muted`, `--input`, `--sidebar`…) stanno in un `:root` **fuori dai layer** (`index.css:131-175`): un `@layer skin` non le può sovrascrivere (V) | Se vanno rimappate: blocco `:root[data-skin="neumorphic"]` in `index.css`, fuori layer. I token app (`--paper`, `--line`…) sono in `legacy`: si sovrascrivono da `skin`, e `--card` li segue da solo perché l'attributo sta su `<html>` (V) |
| C3 | Le utility `shadow-sm/md/lg/xl` hanno i valori **incorporati** (`--tw-shadow:0 1px 2px …`), non leggono `var(--shadow-sm)` (D) | Cambiare `--shadow-*` ristila il CSS legacy, **non** i componenti `ui/` |
| C4 | `box-shadow` Tailwind = `--tw-inset-shadow, --tw-inset-ring-shadow, --tw-ring-offset-shadow, --tw-ring-shadow, --tw-shadow` (D) | Scrivere `box-shadow:` cancella anelli di focus e `aria-invalid`. Dove c'è già una `shadow-*` si imposta `--tw-shadow` / `--tw-inset-shadow` (V). Dove non c'è a riposo (input, checkbox, tracce) si scrive l'intera lista |
| C5 | In un layer successivo **ogni** regola skin batte **ogni** stato legacy, anche con specificità minore (V) | Ogni file skin ridichiara tutto: `:hover`, `.active`, `:disabled`, `.is-error`, media query telefono, `prefers-reduced-transparency`, `prefers-contrast` |
| C6 | `--glass-edge`, `--glass-dark-edge`, `--shadow-*` stanno in liste con virgole: valore `none` invalida **tutta** la dichiarazione (V) | "Vuoto" = `0 0 #0000` (o `inset 0 0 #0000`), mai `none`. `--glass-blur*`, `--shadow-contact` sono usati da soli: `none` è valido |
| C7 | Gli `!important` di un layer precedente vincono su quelli dei layer successivi | Non modificabili dalla skin: `.viewer-overlay .viewer` a ≤860px (`border-radius`, `border-bottom`, `mobile-chrome.css:367-368`), `transform-origin` (`:356`) |
| C8 | `test/css-layers.test.mjs`: ogni `.css` fuori da `index.css` dev'essere un unico blocco `@layer legacy`; la stringa dei layer è confrontata alla lettera; nessun `.css` può dichiarare i nomi shadcn | Il test va aggiornato nel passo di fondazione, altrimenti ogni file skin lo rompe |

## 2. `components/ui/*.jsx`

### 2a. Usati davvero dall'app (11)

| File | data-slot | Stati | Varianti | Utility di profondità (riga) | Dove, quanti | Nota skin |
| --- | --- | --- | --- | --- | --- | --- |
| button | `button` (sostituito da `sidebar-trigger`, `dialog-close`) | hover, active (scale), disabled, aria-expanded, aria-invalid, focus-visible | default, outline, secondary, ghost, destructive, link; 8 misure | `:12` base; default `bg-primary shadow-sm hover:shadow-md` `:16`; outline `bg-card shadow-sm` `:18`; secondary `bg-secondary` `:20`; ghost `hover:bg-muted` `:22`; destructive `bg-destructive/10` `:24` | sidebar 1; dialog import 3 + 1 per foto | R, active I. **La variante non è nel DOM**: vedi JSX |
| dialog | `dialog`, `-trigger`, `-portal`, `-overlay`, `-content`, `-close`, `-header`, `-footer`, `-title`, `-description` | data-open, data-closed | — | overlay `bg-(--scrim) backdrop-blur-[3px]`, fallback `rgba(38,32,26,.55)` cablato `:42`; content `bg-popover shadow-xl` `:65` | 1 (conferma import) | R alto su velo |
| field | `field-set`, `field-legend`, `field-group`, `field`, `field-content`, `field-label` (anche il titolo, `:134`), `field-description`, `field-separator`, `field-separator-content`, `field-error` | data-invalid, data-disabled, has-data-checked | orientation: vertical, horizontal, responsive | solo la "scelta a scheda": `field-label` con `field` dentro, `bg-card shadow-sm hover:shadow-md`, checked `inset-ring-1` `:119` | 1, senza scheda | F |
| label | `label` | group-data-disabled, peer-disabled | — | nessuna | via Field | F |
| switch | `switch`, `switch-thumb` | data-checked, data-unchecked, data-disabled, aria-invalid, data-size | size default, sm | traccia `bg-primary` / `bg-foreground/20` `:17`; pomello `bg-card shadow-sm` `:24` | 1 (white balance) | traccia I, pomello R |
| alert | `alert`, `-title`, `-description`, `-action` | — | default, destructive, success | `bg-secondary` `:12`, `bg-destructive/8` `:14`, `bg-primary/6` `:18` | 0–1 per pagina | I o F. Variante non nel DOM; `[data-page-status="error"]` c'è |
| empty | `empty`, `empty-header`, `empty-icon`, `-title`, `-description`, `-content` | — | media: default, icon (data-variant) | solo `empty-icon` icon `bg-muted` `:40` | 0–1 per pagina | F |
| progress | `progress`, `-track`, `-indicator`, `-label`, `-value` | data-indeterminate | — | track `bg-muted` `overflow-x-hidden` `:32`; indicator `bg-primary` `:49` | 0–2 in Settings | track I. Altezza 6px: ombra interna ≤2px |
| spinner | `spinner` | — | — | nessuna | — | F |
| tooltip | `tooltip-provider`, `tooltip`, `-trigger`, `-content` | data-open, data-closed, data-instant, data-side | — | `bg-foreground shadow-md` `:53`, freccia senza slot `:59` | 1 (sidebar ridotta) | Resta scuro, o cambiano insieme corpo e freccia |
| sidebar | `sidebar-wrapper`, `sidebar`, `-gap`, `-container`, `-inner`, `-trigger`, `-rail`, `-header`, `-content`, `-footer`, `-group`, `-group-content`, `-menu`, `-menu-item`, `-menu-button`, `-menu-sub`, `-menu-sub-item`, `-menu-sub-button` | data-active, data-open, data-state (expanded, collapsed), data-collapsible, aria-disabled, disabled | variant sidebar, floating, inset; menu-button default, outline; size | vedi §3 | 1 | vedi §3 |

### 2b. Importati da `sidebar.jsx` ma mai disegnati dall'app

`sheet` (ramo telefono, la sidebar non è montata sotto 861px: `AppShell.jsx:43`), `input` (SidebarInput), `separator`, `skeleton`. A schermo si vedono solo nella vetrina.

### 2c. Solo `showcase-entry.jsx` (22, inclusi i 4 di 2b)

| File | data-slot di superficie | Profondità | R/I |
| --- | --- | --- | --- |
| alert-dialog | `alert-dialog-overlay`, `-content`, `-media`, `-action`, `-cancel` | velo `:41`; `bg-popover shadow-xl` `:62`; media `bg-secondary` `:111` | R |
| badge | `badge` (data-variant presente) | `bg-primary` `:11`, `bg-card shadow-xs` `:17` | R / F |
| card | `card` + parti | `bg-card shadow-sm overflow-hidden` `:16` | R |
| checkbox | `checkbox`, `-indicator` | `bg-card inset-ring-[1.5px]`, checked `bg-primary` `:19` | I |
| radio-group | `radio-group-item`, `-indicator` | come checkbox `:27`, punto senza slot `:36` | I |
| collapsible | `-trigger`, `-content` | nessuna, `overflow-hidden` sul contenuto: taglia le ombre | — |
| drawer | `drawer-overlay`, `-popup`, `-swipe-handle` | `bg-popover shadow-xl` `:124`; velo `:70`; `after:` di sbordo `:128` | R |
| dropdown-menu | `dropdown-menu-content`, `-item`, `-sub-trigger`, `-checkbox-item`, `-radio-item`, `-separator` | `bg-popover shadow-lg` `:46`; voce `focus:bg-accent` `:90` | R |
| popover | `popover-content` | `bg-popover shadow-lg` `:42` | R |
| select | `select-trigger`, `-content`, `-item`, `-scroll-*-button` | trigger `bg-input` → `bg-card` + anelli `:49`; content `shadow-lg` `:88` | I / R |
| native-select, input, textarea | `native-select`, `input`, `textarea` | `bg-input` → focus `bg-card` + `inset-ring-1` + `ring-3`; aria-invalid `:22`, `:19`, `:13` | I |
| scroll-area | `scroll-area-thumb` | `bg-foreground/20` `:48` | F |
| separator, skeleton | `separator`, `skeleton` | `bg-border` `:16`, `bg-muted` `:12` | F / I |
| sheet | `sheet-overlay`, `-content` | velo `:43`, `bg-popover shadow-xl` `:69` | R |
| slider | `slider-track`, `-range`, `-thumb` | track `bg-muted overflow-hidden` `:32`; pomello `bg-card shadow-md inset-ring-2` `:46` | I / R |
| sonner | nessuno (`.cn-toast`) | CSS iniettato **fuori layer** e ombra **inline** `var(--shadow-lg)` `:36-52`: qui i token arrivano. `<Toaster>` non è montato nell'app | R |
| tabs | `tabs-list` (data-variant), `tabs-trigger` | list `bg-muted` `:30`; trigger `data-active:bg-card shadow-sm` `:65`; variante line `:64-66` | I / R |
| toggle | `toggle` | `aria-pressed:bg-card shadow-sm` `:12`; outline `bg-input` | R / premuto I |
| toggle-group | `toggle-group` (data-variant, data-spacing), `-item` | spacing 0: `bg-muted` `:38` | I / R |

Agganci già presenti senza toccare il JSX: le classi `group/button`, `group/toggle`, `group/alert`, `group/badge` restano nel DOM. `[class~="group/button"]` prende anche `sidebar-trigger` e `dialog-close`, che `[data-slot="button"]` non vede.

## 3. Shell desktop (da 861px)

| Superficie | Selettore, file:riga | Oggi | Sta su | Stati | N. | Animazione | Token | JSX |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pagina | `html` `styles.css:163`, `body` `:167`, `.app-shell` `:210` | `--paper` | — | — | 1 | — | sì | no |
| Campo caldo e grana | `body::before` `styles.css:191`, `::after` `:201` | gradienti cablati, SVG | z-index -1 | — | 1 | — | — | no. **Oggi invisibili**: li coprono body e `.app-shell`. Nelle schermate baseline il fondo è `#f4f0e8` puro. Nessun lavoro |
| Sidebar | `[data-slot=sidebar-inner]` `sidebar.jsx:236` | `bg-sidebar`, nessuna ombra | pagina | expanded, collapsed | 1 | width 260ms (container `:223`) | tono sì, ombra no | no |
| Voce menu | `[data-slot=sidebar-menu-button]` `:494` | hover `bg-sidebar-accent`; attiva `bg-card shadow-sm` | sidebar | hover, active, data-active, data-open, focus, disabled | 4 | bg, box-shadow, size 180ms | no (C3) | no |
| Sottovoce | `[data-slot=sidebar-menu-sub-button]` `:684` | hover e attiva `bg-sidebar-accent` | sidebar | come sopra | 3 | bg | parziale | no |
| Filo sottovoci, rail | `sidebar-menu-sub` `:651`, `sidebar-rail` `:286` | `border-l`, `after:w-[2px]` | sidebar | hover | 1+1 | — | sì | no |
| Pulsante riduci | `[data-slot=sidebar-trigger]` `:252-260` | Button ghost | sidebar | hover, active | 1 | — | — | no |
| Badge T/P | span senza aggancio, `AppSidebar.jsx:81-89` | `border-sidebar`, `bg-destructive` o `bg-muted-foreground` | icona Settings | warning | 0–1 | — | sì | no |
| Testata | div **senza classe né slot** `PageHeader.jsx:20-34` | `::before` `--glass-chrome` + `--glass-blur`; `::after` dissolvenza 24px | pagina, `sticky z-30` | reduce-transparency, contrast-more | 1 | — | `::before` sì (`--glass-chrome`, `--glass-blur: none`) | **sì**: attributo di aggancio |
| Testata galleria | `.gallery-header` `styles.css:712`, `.piece-count` `:725` | nessuna superficie | pagina | — | 1 | — | — | no |
| Pillole categoria | `.category-nav button` `styles.css:756`, hover `:778`, `.active` `:781`, `.color-filter-btn.active` `:801` | `--wash-1`; attiva `--paper-raised` + `--glass-border` + `--shadow-sm`; filtro colori con anello `0 0 0 1px --brand` | pagina | hover, active, focus, press | 5–12 | bg, color, border, transform: **manca box-shadow** | parziale | no |
| Divisore | `.category-nav__divider` `styles.css:820` | `--wash-3` | pagina | — | 0–1 | — | sì | no |

## 4. Azioni globali e morph (tutte le larghezze)

| Superficie | Selettore, file:riga | Oggi | Stati | N. | Usato da | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| Contenitore | `.top-actions` `styles.css:283` | `border-right --wash-2`, annullato da utility in `App.jsx:674` | data-hidden, data-overview-selection | 1 | App | F |
| Base | `.top-action` `:291-315` | bordo trasparente | active scale, focus, disabled (`box-shadow:none`) | — | import, mirror, outfits | anima bg, border, box-shadow |
| Primaria | `.top-action--primary` `:525-536` | `--brand`, `--shadow-sm` → `--shadow-md` | hover, `.is-error` | 1 | import-flow | R colorato |
| Secondaria | `.top-action--secondary` `:540-548` | `--paper-raised`, `--glass-border`, `--shadow-sm` | hover | 1–2 | mirror, outfits | R |
| Hover AI | `.top-action.ai-action:hover` `:512` | gradiente e aloni `rgba(140,68,54,…)` cablati | hover | 1–2 | mirror, outfits | la `transition` di `.ai-action` (blocco `@media` `:500`) sostituisce quella di `.top-action` |
| Raggio AI | `.ai-action-beam-mask` `:437`, `.ai-action-beam` `:449` | gradiente con `#fff`, `filter: drop-shadow` | una corsa di 1s | 1–2 | mirror, outfits | assume `border-radius: inherit` e un bordo di circa 1,5px: con bordo assente corre sul filo del rilievo. Tenere |
| Morph chip → pannello | `.is-morphing` `:328`, `.popover-identity` `:333`, `.popover-eyebrow` a seguire | nessuna superficie; `filter: blur(4px)` | data-open | 2 | import, mirror | non toccare (transform, opacity, filter) |

I selettori `.top-action*` a telefono sono ripresi in §5 con specificità (0,3,0).

## 5. Shell telefono (fino a 860px): `components/mobile-chrome.css`

| Superficie | Selettore, riga | Oggi | Sta su | Stati | Animazione | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| BottomNav | `.bottom-nav` `:165-198` | `--glass-dark`, bordo, `--glass-dark-edge` + `--shadow-lg`, `backdrop-filter` | contenuto che scorre | data-compact | padding, left, right 260ms | **`backdrop-filter` inline** da `useGlassSurface` (`BottomNav.jsx:80`) batte ogni regola normale; `!important` nella skin lo batte (V) |
| Pillola | `.bottom-nav__pill` `:262-273` | gradiente bianco cablato, `--glass-dark-edge` | nav | — | transform, width, height | `transform` e `width` scritti inline (`BottomNav.jsx:48-49`): non toccarli |
| Tab | `.bottom-nav__tab` `:210-237` | nessun fondo, testo `--glass-dark-ink/-muted` | nav | aria-current, active | color, transform | con nav chiara vanno ricolorati |
| Barra compatta | `.mobile-compactbar::before` `:65-74` | `--paper-raised`, bordo, `--glass-edge` + `--shadow-sm` | contenuto | opacità e scala inline da scroll | per frame | R |
| Ingranaggio | `.mobile-settings` `:83-99` | `--paper-raised`, bordo, `--shadow-xs` | pagina | active | solo transform | R, premuto I (aggiungere transition) |
| Azioni flottanti | `.app-shell .top-actions` `:108-141`; `.top-action--secondary` `:313-321` | secondaria in vetro **scuro** con `backdrop-filter` | contenuto | data-hidden, data-overview-selection | transform, opacity | stessa scelta di registro della nav |
| Pagina | `.app-shell__page` `:324-335` | `--paper` | — | `body.viewer-open` scala .94 | transform | nessun rilievo sulla pagina |
| Sheet | `.viewer-overlay .viewer` `:365-374` | `border: 0`, raggi `!important` | velo | is-dragging | sheet-in/out | fondazione |

Hook: `useGlassSurface` / `useGlassRefraction` / `GlassFilter` servono **solo** BottomNav. `useChromeScroll` scrive solo `data-compact` e `data-hidden`. Difetto già presente: con `prefers-reduced-transparency` il `backdrop-filter: none` di `:289-295` perde contro lo stile inline.

`AiModeBadge`: `.setup-trigger__badge` `styles.css:598-615`, cerchio di 15px con bordo `--paper`. Usato sull'ingranaggio telefono e nella scheda AI di Settings (`settings-modal.css:43`). Il bordo finge un ritaglio: deve avere il colore del fondo su cui sta.

## 6. Settings e onboarding (tutto legacy)

Annidamento: velo `.viewer-overlay::before` › `.viewer-entry` › `.viewer.onboarding` (con `.settings-panel` in Settings) › schede › sezioni.

| Superficie | Selettore, file:riga | Oggi | R/I | Stati | N. | Token | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pannello | `.viewer.onboarding` `onboarding.css:18-31`; telefono `:503-509` | `--paper`, bordo, `--shadow-lg`; telefono `--paper-warm`, senza bordo | R | — | 1 | sì | `overflow: auto`, padding 40/38px: ombre interne al sicuro. Scrollbar `:34-42` |
| Schede Settings | `.settings-tabs` `settings-modal.css:10`, `.settings-tab` `:17-39` | filo + sottolineatura `--ink` | traccia I, attiva R | is-active, hover, focus | 3 | no | nessuna transition |
| Scheda provider backup | `.archive-provider` `cloudflare-r2-storage.css:58-66` | trasparente, bordo; `.is-selected` `--ink` + `--paper-raised` | R, scelta I | is-selected, hover, focus | 2 | no | nessuna transition |
| Scelta provider (Settings) | `.provider-switch__option` `onboarding.css:539-567` | bordo; attiva `--ink` + `--wash-1` | R, scelta I | is-active, is-busy, disabled, is-managed | 4 | no | transition senza box-shadow |
| Scelta provider (wizard) | `.onboarding-provider` `:182-203` | come sopra | R, scelta I | is-selected, hover, focus | 4 | no | focus reso solo dal bordo, `outline: none` |
| TEST/PROD | `.ai-mode-switch__pill` `styles.css:630-673` | `--wash-1`, attivo `--wash-2` | traccia I, attivo R | active, hover, focus | 1 | no | condiviso con `color-profile.jsx:952` |
| Campo | `.onboarding-field input` `onboarding.css:258-272` | **trasparente + bordo** | I | focus | 1–2 | no | senza bordo sparisce |
| Dropzone | `.onboarding-dropzone` `:285-308` | tratteggio | I | is-over, is-uploaded, hover, focus | 2 | no | tenere il tratteggio come segnale |
| Guida foto | `.photo-guide-card` `:348-361`, `.photo-guide-thumb-wrap` `:416-425`, `.photo-guide-badge` `:434-457` | wash; miniatura `--shadow-xs`; badge con `backdrop-filter` | F o I; miniatura R | is-open | 2; 2 ciascuna | parziale | il badge sta sopra una foto |
| Scorciatoia archivio | `.onboarding-storage-shortcut` `:52-62` | `--paper-raised`, bordo | R basso | — | 1 | sì | — |
| Riquadro gestito | `.onboarding-managed-provider` `:596-604` | `--wash-1`, bordo | I | — | 0–1 | no | — |
| Pallini passi | `.onboarding-dots li` `:84-92` | `--line`, `--ink` | F | is-active, is-done | 4 | — | alti 3px: nessuna ombra |
| Badge, code | `.onboarding-badge` `:222`, `.onboarding-lede code` `:122` | `--brand`, `--wash-2` | F | — | — | sì | — |

## 7. Backup: Drive, R2, locale (legacy, vocabolario `drive-*` condiviso)

| Superficie | Selettore, file:riga | Oggi | Sta su | R/I | Stati | Condiviso con |
| --- | --- | --- | --- | --- | --- | --- |
| Sezioni con filo | `.drive-account, .drive-backup, .drive-restore, .drive-preview, .drive-operation` `google-drive-storage.css:11-15`; `.r2-backup-slot` `cloudflare-r2-storage.css:50` | `border-top --line` | pannello | F | — | Drive, R2 |
| Scheda account | `.drive-account__card` `:27` | `--paper-raised`, bordo | pannello | R | — | Drive |
| Schede R2 | `.r2-card` `r2.css:16` | idem | pannello | R | — | R2 (2) |
| Schede locali | `.local-backup-card` `local-backup.css:8` | idem | pannello | R | — | locale (2) |
| Anteprima | `.drive-preview` `:81`, `.r2-preview` `r2.css:81` (bordo `--ink`), `.local-backup-preview` `:33` | `--paper-raised`, bordo | pannello; **in locale dentro `.local-backup-card`** | R, ma I o F se annidata | focus | Drive, R2, locale |
| Operazione | `.drive-operation` `:102-104` | idem | pannello | R | is-error | Drive |
| Conferma | `.drive-confirm` `:99` | `--paper`, bordo | pannello, stesso colore | I | — | Drive, R2 |
| Opzione | `.drive-preview__options label` `:89-93` | `--paper`; scelta `--brand` + anello inset | anteprima | R, scelta I | is-picked | Drive |
| Confronto | `.r2-compare > div` `r2.css:85` | solo bordo | anteprima | I | — | R2 (2) |
| Fieldset impostazioni | `.local-backup-settings` `:39` | bordo con `legend` | anteprima in scheda | F | disabled | locale: al 4° livello c'è l'input della passphrase `:46` |
| Migrazione | `.r2-migration` `r2.css:90` | bordo `--brand` | pannello | F | — | R2 |
| Avvisi | `.drive-alert` `:17`, `.drive-success` `:18` | tinta 6–7% su `--paper-raised`, bordo | pannello o scheda | I o F | — | Drive, R2, locale (circa 25 usi) |
| Campi R2 | `.r2-field input` `r2.css:22-25` | **trasparente + bordo** | scheda | I | focus, readonly, aria-invalid | R2 (3–5) |
| Giurisdizione | `.r2-jurisdiction label` `:31-35` | pillola con bordo e radio nativo | scheda | R, scelta I | is-selected, disabled | R2 (2) |
| Badge stato | `.r2-badge` `:9-13` | bordo | scheda provider, testata | F | is-ok, -warn, -error, -busy, -off | `settings-modal.jsx:221` |
| Barre native | `.drive-backup progress`, `.drive-operation progress` `:65-72` | `--wash-2`, `--brand` | sezione | I | — | Drive (2). R2 e locale usano `ui/progress` |
| Punto stato | `.drive-dot` `:59-62`, `is-ok` con alone `:34` | colore | — | F | is-busy pulsa | Drive, R2. `is-error` non ha regola: in R2 resta grigio |
| Pulsanti | `.drive-settings :is(.primary-button, …)` `:46-56` | stati disabled, aria-busy, is-danger | — | R | specificità (0,3,0)–(0,5,0) | tutti e tre |
| Avviso offline | `.drive-offline-notice` `:109-113`, `.r2-offline-notice` | fisso, `--paper-raised`, bordo `--brand`, `--shadow-md`, z 50 | **contenuto dell'app** | R | hover X | Drive, R2 |
| Chip attività | `.r2-activity-chip` `r2.css:101-106` | fisso, z 40, `--shadow-md` | contenuto dell'app | R | focus | R2 |

Checkbox, radio e file input sono **nativi** (`accent-color`): il CSS può solo cambiarne il colore.

## 8. Import: `import-flow.jsx/.css`, `import-confirm-dialog.jsx`

| Superficie | Selettore, file:riga | Oggi | Sta su | R/I | N. | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| Velo trascinamento | `.import-drop-overlay` `:3-25` | `--paper` 90%, `--glass-blur-panel`, z 90 | app | — | 1 | opacity, visibility |
| Bersaglio | `.import-drop-target` `:27-45`, `.is-over` | `--glass-card`, tratteggio | velo **oppure** pannello | I | 1 | `is-over` fisso nel JSX (`:334`); minHeight inline in "Analyzing" (`:356`) |
| Velo pannello | `.import-popover-backdrop` `:55-72` | `--scrim`, `--glass-blur-sm`, z 75 | app | — | 1 | — |
| Pannello | `.import-popover` `:74-96`, ≤640px `:219` | `--paper-raised`, bordo, `--shadow-md` | velo | R | 1 | transform dalla posizione del chip |
| Avanzamento | `.import-progress__track` `:105`, `__bar` `:106` | `--wash-2`, 3px | pannello | I | 0–1 | 3px: ombra quasi invisibile. `--import-progress` inline |
| Scheda capo | `.import-card` `:126-136`, `.is-selected` `:176` | `--glass-card`, `--glass-edge`, bordo | pannello | R, scelta I | 1–12 | nessuna transition |
| Miniatura | `.import-card__image` `:137`, `.import-editor__preview` `:179` | `--paper`, `filter: --shadow-contact` | scheda | I | come sopra | il `filter` ombreggia anche il riquadro |
| Confronto | `.import-cleanup-comparison figure` `:183` | scacchiera (4 gradienti) | pannello | I | 2 | la scacchiera è informazione: tenerla |
| Campi | `.import-field input, select, textarea` `:193-201` | **trasparente + bordo** | pannello | I | 4–6 | `type=color` e `type=range` nativi |
| Pulsanti icona | `.import-icon-button` `:157-172`, `.import-card__delete` | piatti | scheda | F | 1–2 per scheda | — |
| White balance, revisione | `.import-white-balance*` `:141-146` | foto con poligono SVG | editor | F | 0–1 | — |
| Conferma import | Dialog §2a | `ui/` | app | R | 1 | miniature in `<ul overflow-y-auto>` senza padding e `li overflow-hidden bg-muted` (`:19`, `:51`): un rilievo esterno viene tagliato |
| White balance, interruttore | `[data-slot=switch]#import-white-balance` | `ui/` | dialog | traccia I | 1 | — |

## 9. Regole condivise: punti di conflitto

| Famiglia | Definita in | Consumatori | Proprietario proposto |
| --- | --- | --- | --- |
| `.primary-button`, `.secondary-button`, `.delete-button`, `.edit-button`, `.sample-button`, `.header-action-btn`, `.add-secondary-button` | `styles.css:1539-1624`, `:1900-1916` | almeno 14 file JSX, tutte le aree | fondazione |
| `.viewer`, `.viewer-overlay::before`, `.viewer-icon-close`, `.icon-button` | `styles.css:1013-1228`, `mobile-chrome.css:340-392` | tutti i pannelli | fondazione |
| `.ai-mode-switch__pill` | `styles.css:630-673` | onboarding, color-profile | fondazione |
| `.confirm-dialog*` | `confirm-dialog.css` | solo `PiecePicker.jsx` | fondazione (fuori dalla mia area) |
| `.top-action*`, `.ai-action*` | `styles.css:291-573` | import, mirror, outfits; `overview.css:21`, `mirror.css:393`, `import-flow.css:235` ne ritoccano misure e motion | task Chrome |
| `.setup-trigger__badge` | `styles.css:598` | header telefono, Settings | task Chrome |
| `.category-nav*` | `styles.css:735-820`, `:2047-2122` | Wardrobe, Inspo (via PageShell) | task Shell desktop |
| `drive-*`, `.link-button` | `google-drive-storage.css`, `cloudflare-r2-storage.css:96` | Drive, R2, locale | task Backup, **un solo file** |
| `.r2-confirm-check` | `cloudflare-r2-storage.css:87` | R2, locale | task Backup |
| `.viewer.onboarding`, `.onboarding-eyebrow` | `onboarding.css` | onboarding, Settings | task Settings e onboarding |
| Regole di gruppo trasparenza e contrasto | `styles.css:2196-2258` | import, inspo, mirror, outfits, galleria | ogni task rifà le proprie |
| Token `--glass-dark*` | `styles.css:84-92` | BottomNav, azioni telefono, **`.save-bar` dell'item editor** (`:2930-2957`) | non rimapparli a chiaro senza coordinare l'item editor: meglio colori espliciti nel task Chrome |
| Token `--glass-edge` (26 usi), `--glass-border` (20), `--glass-card` (9) | `styles.css:50-62` | tutte le aree | fondazione |

## 10. Modifiche JSX/JS

| # | File | Modifica | Obbligatoria? |
| --- | --- | --- | --- |
| J1 | `components/ui/button.jsx`, `alert.jsx`, `toggle.jsx` | aggiungere `data-variant={variant}` (Badge, Empty, Tabs, ToggleGroup ce l'hanno) | sì per Button; altrimenti si seleziona per classe utility |
| J2 | `components/PageHeader.jsx:21` | attributo `data-page-header` (non `data-slot`: lo toglierebbe da `legacy-compat.css`) | sì |
| J3 | `components/BottomNav.jsx:34` | `useGlassSurface({ enabled: !neumorphic })` per non generare mappa e SVG | no, basta `backdrop-filter: none !important`; utile per prestazioni |
| J4 | `index.html:6` e avvio | `data-skin` su `<html>` prima del primo paint; `theme-color` `#f4f0e8` è fisso (anche in `public/manifest.webmanifest`) | sì se la carta cambia colore |
| J5 | `test/css-layers.test.mjs`, `index.css:1` | nuovo layer e regole per i file skin | sì |

Nessun altro cambio nelle aree Settings, backup, onboarding, import. Gli stili inline di `import-flow.jsx:356-357` e `App.jsx:742, 760` non riguardano la profondità.

## 11. Divisione in task

File in `src/skins/neumorphic/`, ognuno un solo `@layer skin { … }`, ogni selettore con prefisso `[data-skin="neumorphic"]`.

| Task | File | Selettori (esclusivi) | Taglia | Dipende da |
| --- | --- | --- | --- | --- |
| T0 Fondazione, **seriale** | `index.css` (layer, `:root[data-skin]`), `foundation.css`, test, J1, J2, J4 | token; `.primary-button` e famiglia; `.header-action-btn`; `.icon-button`; `.viewer`, `.viewer-overlay::before`, `.viewer-icon-close`; `.ai-mode-switch__pill`; `.confirm-dialog*` | M | — |
| T1 ui in uso | `ui.css` | `[class~="group/button"]`, `[data-slot^="dialog-"]`, `field-*`, `switch*`, `alert*`, `empty*`, `progress*`, `tooltip-content` | M | T0 |
| T2 ui di vetrina | `ui-extra.css` | i 22 di §2c | M, rinviabile | T0, T1 |
| T3 Shell desktop | `shell.css` | `[data-slot^="sidebar"]` (tranne `sidebar-trigger`, che è un Button), `[data-page-header]`, `.gallery-header`, `.piece-count`, `.category-nav*` | M | T0 |
| T4 Chrome e azioni | `chrome.css` | `.top-action*`, `.ai-action*`, `.bottom-nav*`, `.mobile-compactbar*`, `.mobile-settings`, `.setup-trigger__badge` | M | T0 |
| T5 Settings e onboarding | `settings.css` | `.viewer.onboarding`, `.onboarding-*`, `.photo-guide-*`, `.provider-switch*`, `.settings-*` | M | T0 |
| T6 Backup | `backup.css` | `.drive-*`, `.r2-*`, `.archive-provider*`, `.local-backup-*`, `.link-button` | L | T0 |
| T7 Import | `import.css` | `.import-*` | M | T0 |

T1 e T3–T7 sono paralleli. Eccezioni da scrivere nei brief: `.onboarding-r2-restore` va a T5 (è definita in `cloudflare-r2-storage.css:108`); `.settings-panel .drive-settings` va a T6; `.drive-settings :is(.primary-button…)` e `.confirm-dialog*` non sono "bottoni di T6": T6 scrive solo `is-danger`, `disabled`, `aria-busy`.

## 12. Trappole

| # | Trappola | Cosa fare |
| --- | --- | --- |
| P1 | C1–C8: layer, `:root` fuori layer, ombre Tailwind incorporate, `none` nelle liste, test | risolverle tutte in T0 |
| P2 | Molte superfici si distinguono **solo** per tono e filo di 1px (`.r2-card`, `.local-backup-card`, `.archive-provider`, tutti i campi trasparenti). Con carta unica e `--line` tenue spariscono | rilievo o incavo esplicito; non azzerare `--line` globalmente |
| P3 | Annidamento profondo in Local backup: pannello › scheda › anteprima › fieldset › input | alternare R e I, massimo due rilievi impilati |
| P4 | Tagli: `.category-nav` ha spazio 6px sopra, 18px sotto e **0 ai lati**; il contenuto della sidebar ha `overflow` e padding 8px; `<ul>` delle foto senza padding; `.import-popover` 24px (16px telefono) | luce in alto a sinistra ≤6px nelle pillole, ≤8px nella sidebar; la prima pillola va comunque tagliata a sinistra senza padding extra |
| P5 | Ombra della sidebar verso destra: `PageHeader` è `z-30` e la sidebar `z-10`, quindi il velo della testata la copre nei primi 64px | niente ombra sul bordo destro, o testata senza fondo a sinistra |
| P6 | Testata e azioni telefono galleggiano su foto: due ombre chiaro/scuro presuppongono un fondo uniforme | fondo opaco e ombra scura più marcata, niente alone bianco |
| P7 | Nessun antenato fra `PageHeader` e radice può avere `filter`, `transform`, `backdrop-filter`, z-index, isolation (`PageHeader.jsx:10-18`, `AppShell.jsx:32-34`): romperebbe i pannelli Import e Mirror | solo `box-shadow` e `background` sull'elemento; blur sullo pseudo-elemento |
| P8 | Passaggio R → I a scatto dove `transition` non include `box-shadow`: `.category-nav button`, `.ai-mode-switch__pill button`, `.provider-switch__option`, `.archive-provider`, `.settings-tab`, `.onboarding-provider`, `.import-card`, `.mobile-settings`, `.icon-button` | ridichiarare `transition` intera, tenendo `transform`, e rispettare reduced-motion |
| P9 | Focus: legacy usa `outline`, ma `.onboarding-provider` e `.onboarding-dropzone` hanno `outline: none` e solo il bordo; i campi `ui/` usano anelli in box-shadow | aggiungere un outline esplicito |
| P10 | Contrasto: selezione affidata alla sola ombra | tenere anche colore del testo o bordo; in `prefers-contrast: more` rimettere un bordo |
| P11 | CSS morto da non stilizzare: `.app-top-bar*`, `.app-view-switch*`, `.setup-trigger` (vivo solo `__badge`), `.mirror-trigger` in `mobile-chrome.css:314`, `.mobile-header`, `.archive-provider__active`, `.r2-progress`, `.import-card.is-approved` e `.is-rejected`, `.import-status.is-complete` e `.is-processing` | saltarlo |
| P12 | S14–S38 della migrazione shadcn riscriveranno Settings, backup, onboarding, import: T5–T7 stilizzano classi destinate a sparire | decidere l'ordine prima di partire |
| P13 | `.viewer.shake` con reduced-motion usa `box-shadow: inset 3px 0 0 --brand` (`styles.css:2187-2190`) | T0 deve riprodurlo |

Difetti già presenti, visti di passaggio: `prefers-reduced-transparency` non spegne il blur di BottomNav (stile inline) né del velo dei pannelli (`styles.css:2213` agisce su `.viewer-overlay`, il blur è su `::before`); `.drive-dot.is-error` senza regola; `overview.css:75` usa `0 0 0 3px var(--ring-focus)`, ma `--ring-focus` è già un'ombra intera, quindi la dichiarazione è invalida.

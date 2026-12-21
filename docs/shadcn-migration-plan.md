# Migrazione dell'app web a shadcn/ui

Piano scritto su `main` a `1bcd842` (0.3.0). Stato: **non avviato**, decisioni D1–D4 confermate.

## Obiettivo

Portare tutta la UI dell'app web (`src/`) su **shadcn/ui** (primitivi Base UI, Tailwind v4) con un solo tema "cozy", e spostare la navigazione (Wardrobe, Overview, Inspo) e i Settings in una **sidebar a sinistra**. Nessuna funzionalità si perde: quello che non si riesce a portare resta com'è e viene annotato.

Fuori ambito: `desktop/src` (pannello di controllo dell'app desktop, ha un suo `styles.css`), `src/prototypes/` e le pagine `prototype*.html` (devono solo continuare a caricarsi), API, modello dati, testi dell'interfaccia. Niente tema scuro.

## Punto di partenza

| Cosa | Dove | Nota per la migrazione |
| --- | --- | --- |
| Shell e stato dell'app | `src/App.jsx` (792 righe) | Barra in alto `.app-top-bar` con il selettore delle viste e l'ingranaggio; su telefono `BottomNav` + `MobileHeadRow`. Il contenitore `.app-shell` ha `key={archiveGeneration}`: si rimonta a ogni cambio di archivio. |
| Guscio di tutti i pannelli | `src/components/ViewerPanel.jsx` | Usato da 10 file. Su desktop è un drawer a destra, su telefono un bottom sheet con gesture (`useSheetGesture`), può "crescere" dalla card che lo ha aperto (`useExpandOrigin`), ha uscita animata (`useDismiss`), chiusura con permesso asincrono (`onRequestClose`) e focus trap opzionale. |
| Settings | `src/settings-modal.jsx` | Sempre montato: possiede i controller di Google Drive e Cloudflare R2, che girano anche a finestra chiusa. Escape e chiusura passano da `requestClose` asincrono. I due pannelli provider restano montati anche se nascosti. |
| CSS | 21 file, ~8.800 righe; `src/styles.css` ne ha 3.165 | Importati dai singoli `.jsx`: l'ordine in cascata oggi dipende dall'ordine degli import. Regole globali su elementi: solo `*`, `html`, `body`, `button { font: inherit }`. 10 `!important`. |
| Token | `:root` in `src/styles.css` | `--accent` (57 usi), `--accent-warm` (122), `--muted` (241, in 28 file). Anche i prototipi li usano (7 file). |
| Punto di rottura | `860px`, in `src/hooks/useIsPhone.js` e nel CSS | shadcn usa 768px: va allineato a 860. |
| Icone | `@phosphor-icons/react` | shadcn propone lucide: impostare Phosphor in `components.json`. |
| Linguaggio | JavaScript, niente TypeScript | `components.json` con `tsx: false`, alias `@/` in `jsconfig.json` e in Vite. |
| Verifica | `npm run check` = test Node + `vite build` | Nessun test tocca JSX o CSS: la parità visiva e di comportamento va verificata a mano. |

## Decisioni prese (confermate dall'utente il 2026-12-20)

| # | Domanda | Decisione | Serve per |
| --- | --- | --- | --- |
| D1 | Sul telefono la sidebar sostituisce `BottomNav`? | **No.** Sidebar da 861px in su; sotto resta `BottomNav` con la sua superficie glass. | S11 |
| D2 | Come stanno i Settings nella sidebar? | Voce **Settings** in fondo alla sidebar (con il badge Gemini T/P) e tre sottovoci (AI, Cloud backup, Local backup) che aprono la finestra sulla scheda giusta. La finestra resta Dialog + Tabs, non diventa una pagina. | S11, S14 |
| D3 | Dove vanno Import e Mirror, tolta la barra in alto? | In una testata sottile dentro l'area contenuti (titolo a sinistra, azioni a destra). La sidebar resta solo navigazione. | S12 |
| D4 | La sidebar si può ridurre alle sole icone? | Sì, con lo stato ricordato nel browser. | S11 |

D1 corregge il recap ("la Sidebar di shadcn non la usiamo"): la sidebar shadcn si usa su desktop, il telefono resta com'è oggi.

Nessuna decisione è aperta. Quelle che emergono durante il lavoro vanno aggiunte qui sotto dal COORDINATOR, con lo step che bloccano.

## Ruoli

| Ruolo | Modello | Compito |
| --- | --- | --- |
| COORDINATOR | `claude-opus-5-5`, effort low | Sceglie gli step pronti, avvia un CODER per step, unisce il lavoro, aggiorna la tabella di stato. Non scrive codice e non prende decisioni di design. |
| CODER | `claude-opus-5-5`, effort high | Implementa **uno** step e consegna il rapporto. |
| ADVISOR | `claude-fable-5-2`, effort high | Risponde a un dubbio di un CODER. Non modifica il repo. |

### Ciclo del COORDINATOR

1. Legge la tabella di stato in fondo a questo file e prende gli step con tutte le dipendenze `fatto`.
2. Li avvia in parallelo solo se la colonna "Parallelo" lo consente; altrimenti uno alla volta. Gli step paralleli lavorano in worktree separati.
3. A ogni CODER passa: l'ID dello step, questo file, il file di inventario dell'area e le "Regole comuni".
4. Quando un CODER consegna, controlla che il rapporto dichiari `npm run check` verde, unisce sul branch `feat/shadcn-migration` e segna lo step `fatto`.
5. Ai **checkpoint** si ferma e aspetta l'utente.

### Quando un CODER ha un dubbio

Il CODER si ferma e restituisce `BLOCCATO:` seguito da domanda, file e righe coinvolti, opzioni che vede e quella che preferisce. Il COORDINATOR avvia un ADVISOR con quel testo e la scheda dello step, poi gira la risposta al CODER, che riprende. Se l'ADVISOR conclude che serve una scelta dell'utente (cambia l'aspetto o il comportamento oltre questo piano), il COORDINATOR la aggiunge in coda alla sezione "Decisioni prese" come decisione aperta e passa a uno step indipendente.

Gli step segnati **ADVISOR prima** partono con una consulenza: il COORDINATOR avvia l'ADVISOR sulla scheda dello step e passa la sua nota al CODER.

### Rapporto del CODER

Cosa ha fatto, file toccati, esito di `npm run check`, voci dell'inventario verificate una per una, voci aggiunte al registro problemi, CSS rimosso.

## Regole comuni (valgono per ogni step)

1. **Parità di funzioni.** Ogni voce dell'inventario dell'area deve funzionare come prima: apertura e chiusura, tastiera, Escape, focus, gesture, link diretti, stato che sopravvive a un ricaricamento. I testi non cambiano.
2. **Se qualcosa non è compatibile**, non si forza e non si elimina: resta l'implementazione attuale e si aggiunge una voce a `docs/shadcn-migration-issues.md` (cosa, dove, perché, compromesso adottato, proposta).
3. **Restano personalizzati** (cambiano solo i nomi dei token): galleria e immagini (`GalleryItem`, `OptimizedImage`), `OutfitStack`, `HotCards`, il mazzo dei suggerimenti e `useDeckGesture`, `ModeledHero`, le superfici glass (`GlassFilter`, `useGlassSurface`, `useGlassRefraction`), `BottomNav`, `MobileHeader`, le animazioni firma (card → pannello, chip → pannello, bordo luminoso delle azioni AI).
4. **Stile nuovo solo con classi Tailwind e componenti in `src/components/ui/`.** Niente nuovo CSS scritto a mano, salvo le parti del punto 3.
5. **File condivisi**: `src/styles.css`, `src/index.css` (radice Tailwind e tema), `src/legacy-compat.css`, `src/App.jsx`, `package.json`, `components.json` si toccano solo negli step seriali. Uno step parallelo modifica i propri `.jsx` e il proprio `.css`. Se gli serve una variante in un componente `ui/`, la aggiunge senza cambiare quelle esistenti e lo scrive nel rapporto.
6. **CSS vecchio**: lo step rimuove le regole del proprio file `.css` che non servono più. Le regole in `src/styles.css` si rimuovono solo in S39.
7. **Componenti shadcn** aggiunti con la CLI, mai copiati a mano. Icone Phosphor. Punto di rottura a 860px tramite `useIsPhone`.
8. **Movimento**: `motion` per sheet e dialog, con le curve già definite (`--ease-out`, `--ease-drawer`, `--ease-spring`) e rispetto di `prefers-reduced-motion` e `prefers-reduced-transparency`. Le skill in `.claude/skills/` (`emil-design-eng`, `review-animations`, `ask-sonner`) sono il riferimento.
9. **Chiusura dello step**: `npm run check` verde, schermate a 1280×800 e 390×844 confrontate con la baseline, un commit `refactor(ui): …` per step. Niente push né PR senza richiesta dell'utente.

## Fase 0 — Preparazione

Nessuna modifica al codice. Gli inventari sono il metro di giudizio di tutte le fasi successive.

| ID | Step | Risultato | Dipende da | Parallelo |
| --- | --- | --- | --- | --- |
| S01 | Inventario A: shell, Wardrobe, item editor, declutter, profilo colore | `docs/shadcn-migration-inventory-wardrobe.md` | — | S02, S03 |
| S02 | Inventario B: Overview (outfit, suggerimenti, cheat sheet, pezzi, `PiecePicker`), Inspo | `docs/shadcn-migration-inventory-overview.md` | — | S01, S03 |
| S03 | Inventario C: Settings, backup locale, Google Drive, R2, onboarding, import, Mirror | `docs/shadcn-migration-inventory-settings.md` | — | S01, S02 |
| S04 | Baseline visiva e registro problemi | Schermate di ogni superficie in `docs/screenshots/shadcn-baseline/` (desktop e telefono); `docs/shadcn-migration-issues.md` con i rischi noti elencati sotto | — | S01–S03 |

Ogni inventario elenca, per superficie: come si apre e si chiude, comportamento da tastiera e di Escape, gestione del focus, gesture, stati (caricamento, errore, vuoto, manutenzione), link diretti (`?googleDrive=…`, `?settings=archive&provider=r2`), chiavi di `sessionStorage` che riaprono una finestra dopo un ricaricamento, ruoli ARIA, e per ogni messaggio se è **transitorio** (candidato a toast) o **persistente** (resta in pagina). Indica anche il componente shadcn di destinazione.

## Fase 1 — Fondamenta

Seriale. Alla fine l'app è identica a prima, ma Tailwind e i componenti shadcn sono utilizzabili.

| ID | Step | Dipende da | Note |
| --- | --- | --- | --- |
| S05 | Rinomina dei token in conflitto | S04 | `--accent` → `--brand`, `--accent-warm` → `--brand-warm`, `--muted` → `--ink-muted`, in tutto `src/` (prototipi compresi), non in `desktop/src`. Resa identica al pixel. |
| S06 | Tailwind v4 senza Preflight, con cascade layer | S05 | **ADVISOR prima.** Vedi sotto. |
| S07 | Preflight | S06 | **ADVISOR prima.** Vedi sotto. |
| S08 | `shadcn init` e mappa delle variabili | S07 | Base UI, `tsx: false`, alias `@/`, Phosphor, componenti in `src/components/ui/`. Variabili shadcn collegate ai token dell'app; nessun blocco `.dark`. |
| S09 | Componenti di base e pagina vetrina | S08 | Aggiunge con la CLI il set necessario e crea una pagina solo per lo sviluppo (come le `prototype*.html`) che li mostra tutti nei loro stati. |
| S10 | Tema cozy | S09 | Lavora solo su `ui/` e sul CSS del tema. **Checkpoint utente** sulla pagina vetrina, desktop e telefono. |

**S05.** `--ink-muted` invece di `--text-muted`: in Tailwind v4 il prefisso `--text-*` è riservato alle dimensioni del testo. La rinomina riguarda solo le proprietà CSS (`var(--accent)`, `--accent:`), non i campi JavaScript come `season.accent`.

**S06.** Il plugin `@tailwindcss/vite` serve solo alla build e al dev server: `npm run start` e l'app desktop servono `dist/` già costruito. Ordine dei layer: `theme, base, legacy, components, utilities`. Tutto il CSS esistente va nel layer `legacy`, altrimenti, essendo fuori da ogni layer, vincerebbe sempre sulle utility di Tailwind. Tre punti da risolvere con l'ADVISOR:
- l'ordine attuale dei 21 file dipende dagli import nei `.jsx` e va riprodotto esattamente;
- dentro i layer gli `!important` invertono la priorità: i 10 esistenti vanno controllati uno per uno;
- `--shadow-xs/sm/md/lg`, `--ease-out` e `--ease-in-out` dell'app hanno lo stesso nome di variabili del tema Tailwind: va deciso in modo esplicito che i valori dell'app diventano quelli del tema (ombre calde e curve dell'app anche per `shadow-sm`, `ease-out`).

**S07.** Con il CSS vecchio in un layer sopra `base`, Preflight cambia solo ciò che quel CSS non dichiara (margini di titoli e paragrafi, bordi e sfondi dei pulsanti, elenchi, immagini). Il CODER confronta ogni superficie con la baseline e ripristina le differenze con dichiarazioni esplicite in una sezione di compatibilità del layer `legacy`. Se le regressioni sono troppe, ripiego da valutare con l'ADVISOR: Preflight spento e un reset minimo applicato solo ai componenti shadcn (hanno tutti `data-slot`); la scelta va nel registro problemi.

**S08.** Mappa di partenza: `--background` ← `--paper`, `--foreground` ← `--ink-soft`, `--card` e `--popover` ← `--paper-raised`, `--primary` ← `--brand`, `--secondary` ← `--surface-stage`, `--muted` e `--accent` ← i wash, `--muted-foreground` ← `--ink-muted`, `--destructive` ← `--error`, `--border` e `--input` ← `--line`, `--ring` ← il colore di `--ring-focus`, più le variabili `--sidebar-*`. Stile di partenza da `shadcn create` (*Maia*, da ricontrollare) o da tweakcn.

**S09.** Set previsto: button, input, textarea, label, field, select e native-select, switch, checkbox, radio-group, toggle e toggle-group, card, badge, alert, progress, spinner, skeleton, separator, scroll-area, tabs, dialog, alert-dialog, sheet, drawer, popover, dropdown-menu, tooltip, sonner, sidebar.

**S10.** Pulsanti a pillola, raggi 14–20px, superfici separate dal tono e non da bordi di 1px, ombre calde, anello di focus dell'app, Instrument Sans più grande e ariosa, padding ampi.

## Fase 2 — Shell e sidebar

Seriale: entrambi gli step riscrivono il markup di `src/App.jsx`.

| ID | Step | Dipende da | Note |
| --- | --- | --- | --- |
| S11 | Sidebar e navigazione | S10, D1, D2, D4 | Estrae da `App.jsx` il layout (`AppShell`, `AppSidebar`). Sidebar shadcn con Wardrobe, Overview, Inspo e, in fondo, Settings con badge e sottovoci. Rimuove `.app-view-switch` e l'ingranaggio della barra in alto. |
| S12 | Testata di pagina e azioni globali | S11, D3 | Titolo della vista e azioni (Import o "Add Inspo", Mirror) nell'area contenuti; rimuove `.app-top-bar`. **Checkpoint utente.** |

Attenzioni per S11 e S12:
- lo stato "ridotta/estesa" della sidebar deve sopravvivere al rimontaggio di `.app-shell` (`key={archiveGeneration}`): il provider sta fuori dall'elemento con la chiave, oppure lo stato è persistito;
- l'effetto che rimpicciolisce la pagina dietro un pannello aperto (`body.viewer-open`) e l'ordine di sovrapposizione dei pannelli devono reggere con la sidebar presente;
- su telefono la riga di azioni flottante sopra `BottomNav` (`.top-actions`, `useChromeScroll`, `data-overview-selection`) resta com'è;
- durante la manutenzione dell'archivio le azioni spariscono e i Settings restano raggiungibili, come oggi.

## Fase 3 — Componenti semplici: Settings, backup, onboarding

Banco di prova del tema. Dopo S13 gli step sono paralleli: ognuno possiede i propri file.

| ID | Step | File | Dipende da | Parallelo |
| --- | --- | --- | --- | --- |
| S13 | Primitivi condivisi di stato | `components/PageStatus.jsx`, `transfer-progress.jsx` | S10 | — |
| S14 | Finestra Settings: Dialog + Tabs | `settings-modal.jsx/.css` | S13, D2 | S15–S18 |
| S15 | Backup locale | `local-backup.jsx/.css` | S13 | S14, S16–S18 |
| S16 | Google Drive | `google-drive-storage.jsx/.css` | S13 | S14, S15, S17, S18 |
| S17 | Cloudflare R2 | `cloudflare-r2-storage.jsx/.css` | S13 | S14–S16, S18 |
| S18 | Impostazioni AI (`AiSettings`, selettore provider, TEST/PROD) | `onboarding.jsx/.css` | S13 | S14–S17 |
| S19 | Procedura guidata di primo avvio | `onboarding.jsx/.css` | S18 | — |

I file `.js` con lo stesso nome (`local-backup.js`, `google-drive-storage.js`, `cloudflare-r2-storage.js`) contengono controller coperti dai test: non si toccano.

**S14, ADVISOR prima.** Da conservare: i controller che girano a finestra chiusa (gli hook restano in un componente sempre montato), i due pannelli provider montati anche se nascosti, la chiusura con permesso asincrono per Escape, pulsante e clic fuori (Drive può rifiutare o annullare prima un'anteprima), la riapertura sulla scheda giusta dopo un ricaricamento causato da una scrittura di `.env`, il ritorno alla procedura guidata. Su telefono: dialog a tutto schermo o drawer, da decidere nello step.

**S15–S17.** Input, Label, Switch, Select, Button, Card, Alert, Progress. Gli stati `409 managed_by_desktop` (sola lettura) e i messaggi persistenti restano in pagina. In S17 il segreto resta mascherato come oggi.

## Fase 4 — Finestre sovrapposte

| ID | Step | File | Dipende da | Parallelo |
| --- | --- | --- | --- | --- |
| S20 | Prova tecnica per `ViewerPanel` | pagina vetrina | S10 | Fase 3 |
| S21 | `ViewerPanel` sui primitivi shadcn | `components/ViewerPanel.jsx` | S20 | — |
| S22 | `ConfirmDialog` → AlertDialog | `components/ConfirmDialog.jsx`, `confirm-dialog.css` | S21 | S23–S25 |
| S23 | Popover e menu di `ModelPhotoControls` ed `EditableTitle`, con i loro pulsanti | `components/ModelPhotoControls.jsx`, `components/EditableTitle.jsx` | S21 | S22, S24, S25 |
| S24 | Chip → pannello di Import e Mirror | parte di `import-flow.jsx`, `mirror.jsx` | S21 | S22, S23, S25 |
| S25 | Toast con Sonner | `Toaster` nella shell, un helper, i messaggi transitori di Settings e backup | S12, S14–S17 | S22–S24 |

**S20, ADVISOR prima.** È la decisione più delicata del piano: `ViewerPanel` regge 10 superfici. La prova confronta, nella pagina vetrina, tre strade: (a) Dialog/Sheet su desktop e Drawer su telefono; (b) solo il primitivo Dialog per portale, focus, ARIA e blocco dello scroll, con `useSheetGesture`, `useExpandOrigin` e `useDismiss` conservati sopra; (c) una via di mezzo. Criteri: la gesture del bottom sheet (inerzia, resistenza, rilascio veloce), la crescita dalla card, l'uscita animata e quella istantanea con Escape, i dialog annidati, Escape che chiude solo il livello più interno. Risultato: una nota di decisione nel registro problemi. Va anche verificato se la CLI offre un Drawer su Base UI o solo quello basato su vaul.

**S21.** L'interfaccia pubblica di `ViewerPanel` (le sue props) non cambia: così i 10 file che lo usano non vanno toccati in questo step. **Checkpoint utente** sul telefono.

**S24.** L'animazione chip → pannello è una firma dell'app: resta. Lo step sostituisce solo la gestione di apertura, chiusura e focus (`usePopoverOrigin`) se il primitivo Popover lo consente senza perdere l'animazione; altrimenti annota e lascia.

**S25.** Diventano toast solo i messaggi classificati come transitori negli inventari. Avvisi di manutenzione, stato offline ed errori di campo restano in pagina. Le schermate della Fase 5 convertono i propri messaggi transitori nel proprio step.

## Fase 5 — Schermate

Dopo la Fase 4. Ogni step possiede il suo file `.jsx` e il suo `.css`, quindi gli step di file diversi sono paralleli. In ogni schermata si sostituiscono pulsanti, campi, schede, menu, dialog interni e messaggi; le parti della regola 3 restano.

| ID | Step | File | Dipende da |
| --- | --- | --- | --- |
| S26 | Pagina Wardrobe: `PageShell`, pillole di categoria, filtro colori | `components/PageShell.jsx`, parte di `App.jsx` | S12 (seriale: tocca `App.jsx`) |
| S27 | Item editor 1: scheda del capo, righe di dettaglio, barra di salvataggio, menu | `item-editor.jsx` (`ItemViewer`) | S21, S23 |
| S28 | Item editor 2: `TagEditor`, `ColorControl`, foglio "aggiungi un modo di indossarlo" | `item-editor.jsx` | S27 |
| S29 | Import: contenuto del flusso e revisione | `import-flow.jsx/.css` | S24 |
| S30 | Mirror: comandi e stati | `mirror.jsx/.css` | S24 |
| S31 | Inspo | `inspo.jsx`, `inspo.css`, `wishlist.css` | S21, S26 |
| S32 | Overview: sezioni e Pezzi (faccette, selezione, cassetto su telefono) | `overview.jsx/.css`, `overview-pieces.jsx` | S21 |
| S33 | Outfit: griglia, costruzione, scheda | `outfits.jsx/.css` | S21, S22 |
| S34 | Suggerimenti: cornice e comandi del pannello | `suggestions.jsx/.css` | S21 |
| S35 | Cheat sheet: raccolta ed editor | `cheat-sheets.jsx/.css` | S21 |
| S36 | `PiecePicker` | `components/PiecePicker.jsx`, `piece-picker.css` | S22 |
| S37 | Declutter | `declutter.jsx/.css` | S21 |
| S38 | Profilo colore (quiz) | `color-profile.jsx/.css` | S21 |

Vincoli tra step: S27 → S28 (stesso file). `outfits.css` è importato anche da `OutfitStack` e `suggestions.css` anche da `outfits.jsx`: S33 e S34 non rimuovono regole da quei due file, le lascia a S39. Checkpoint utente a fine fase, sul telefono.

Nei campi a scelta su telefono va valutato caso per caso `native-select` al posto di Select, per non perdere il selettore nativo del sistema.

## Fase 6 — Chiusura

| ID | Step | Dipende da | Note |
| --- | --- | --- | --- |
| S39 | Pulizia di hook e CSS vecchio | Fase 5 | Rimuove gli hook senza più utilizzatori (`usePopover`, `usePopoverOrigin`, `useDismiss` e simili, solo se davvero liberi) e le regole CSS morte, con una scansione delle classi usate. Nel layer `legacy` resta solo ciò che è personalizzato per scelta. |
| S40 | Verifica finale contro gli inventari | S39 | Tastiera, focus, lettori di schermo, `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, PWA installata. Ogni scarto è corretto o annotato. |
| S41 | Documentazione | S40 | Aggiorna `README.md`, `AGENTS.md` e `CONTRIBUTING.md` dove descrivono la UI; chiude il registro problemi con l'elenco di ciò che resta da decidere; nota per la futura migrazione di `desktop/src`. |

## Rischi noti (da riportare nel registro problemi in S04)

1. **`ViewerPanel`**: crescita dalla card e gesture con inerzia non esistono nei componenti shadcn. Si decide in S20.
2. **Chip → pannello** di Import e Mirror: stessa natura. S24.
3. **Settings**: chiusura con permesso asincrono e controller sempre attivi. S14.
4. **Preflight** su ~8.800 righe di CSS scritte contando sui default del browser. S07.
5. **Ordine in cascata** oggi implicito negli import dei `.jsx`, e `!important` dentro i layer. S06.
6. **Nomi in comune con Tailwind** (`--shadow-*`, `--ease-*`). S06.
7. **Sidebar e rimontaggio** di `.app-shell` a ogni cambio di archivio. S11.
8. **Select nativo su telefono**. Fase 3 e Fase 5.
9. **Punto di rottura** 860px contro i 768px di shadcn. S08, S11.
10. **Prototipi**: condividono `src/styles.css`; devono caricarsi anche dopo S05–S07, senza essere ridisegnati.

## Tabella di stato

Aggiornata dal COORDINATOR. Valori: `da fare`, `in corso`, `bloccato`, `fatto`.

| Step | Stato | Commit | Note |
| --- | --- | --- | --- |
| S01–S04 | fatto | (vedi git log) | Inventari, registro, baseline. Punti critici nei rapporti: Settings e controller si rimontano con `key={archiveGeneration}`; classi CSS condivise tra Drive/R2/backup locale e `.sr-only` in `suggestions.css` (centralizzare in S08/S13); mancano Collapsible e Slider nel set S09; `data-slot` già usato in R2. |
| S05–S10 | fatto (checkpoint S10 in attesa dell'utente) | 21c3570, 634d6b8, 551fdb5, c053a1c, 08d0445, 1947d7b | Vetrina: `npm run dev` → `/showcase.html`. Criterio test: nessun nuovo fallimento rispetto ai 6–7 test già rossi su Windows (EBUSY/EPERM/permessi). Regola nuova: il markup non migrato sta sotto una radice `legacy-ui` (registro N9). |
| S11 | fatto | 0a11aee | AppShell/AppSidebar; Settings, controller Drive/R2 e SidebarProvider fuori da `key={archiveGeneration}` (refetch su cambio generazione, guardia notifiche doppie). Sidebar a 861px, stato in `localStorage` (`wardrobe:sidebar-open`), Ctrl/Cmd+B con guardie. Registro: R7, R9, N17 risolti; nuove N21–N23. |
| S12 | fatto (checkpoint approvato) | ef8f3a0 | `PageHeader` con `<h1>` della vista e azioni (Import/Add Inspo, Mirror) a destra; `.app-top-bar` rimossa; telefono invariato; titolo di Overview spostato nella testata. Registro: N24. |
| S13 | fatto | 4e97205 | `PageStatus`/`TransferProgress` su Alert, Empty, Progress (variante `success`, stato indeterminato). Istruzioni d'uso per S14–S19 nel registro N25. |
| S14–S19 | da fare | | |
| S20–S25 | da fare | | |
| S26–S38 | da fare | | |
| S39–S41 | da fare | | |

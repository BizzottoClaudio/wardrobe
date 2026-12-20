# Inventario C: Settings, backup, onboarding, import, Mirror

Step S03 del [piano di migrazione](shadcn-migration-plan.md). Fotografia del comportamento su `feat/shadcn-migration` a `3361956`: è il metro con cui si verificano gli step S13–S19, S24, S25, S29, S30. I riferimenti sono `file:riga` su quel commit. I testi tra virgolette sono quelli dell'interfaccia e non cambiano.

Legenda dei messaggi:
- **P (persistente)**: descrive uno stato del server o dell'archivio, oppure chiede una decisione o una lettura attenta. Resta in pagina.
- **T (transitorio)**: esito di un'azione appena fatta, che non descrive uno stato durevole. È un candidato toast per S25 (o per lo step della schermata, Fase 5).
- **T?**: transitorio con riserva, spiegata nella riga.

Le colonne "Ruolo" riportano l'attributo ARIA presente oggi sul nodo del messaggio.

## Indice

1. [Finestra Settings](#1-finestra-settings) (`src/settings-modal.jsx`)
2. [Avvisi e indicatori fuori da Settings](#2-avvisi-e-indicatori-fuori-da-settings) (offline Drive e R2, chip di attività R2)
3. [Settings › AI](#3-settings--ai) (`AiSettings`, selettore provider, TEST/PROD, foto di riferimento, in `src/onboarding.jsx`)
4. [Settings › Cloud backup › Google Drive](#4-settings--cloud-backup--google-drive) (`src/google-drive-storage.jsx`)
5. [Settings › Cloud backup › Cloudflare R2](#5-settings--cloud-backup--cloudflare-r2) (`src/cloudflare-r2-storage.jsx`)
6. [Settings › Local backup](#6-settings--local-backup) (`src/local-backup.jsx`)
7. [Procedura guidata di primo avvio](#7-procedura-guidata-di-primo-avvio) (`Onboarding`, in `src/onboarding.jsx`)
8. [Import dei capi](#8-import-dei-capi) (`src/import-flow.jsx`)
9. [Mirror](#9-mirror) (`src/mirror.jsx`)
10. [PageStatus](#10-pagestatus) (`src/components/PageStatus.jsx`)
11. [TransferProgress](#11-transferprogress) (`src/transfer-progress.jsx`)
12. [Riepiloghi trasversali](#12-riepiloghi-trasversali): link diretti, `sessionStorage`, manutenzione, `409 managed_by_desktop`, dipendenze CSS incrociate
13. [Punti critici per gli step successivi](#13-punti-critici-per-gli-step-successivi)

---

## 1. Finestra Settings

File: `src/settings-modal.jsx`, `src/settings-modal.css`. Guscio: `ViewerPanel` (`src/components/ViewerPanel.jsx`) con le classi della procedura guidata (`onboarding-overlay settings-overlay`, `onboarding-entry settings-entry`, `onboarding settings-panel`, settings-modal.jsx:142-144).
**Destinazione shadcn**: Dialog + Tabs (D2). Su telefono, Dialog a tutto schermo o Drawer, da decidere in S14. Selettore provider: RadioGroup con elementi a scheda (o ToggleGroup a selezione singola), Badge per lo stato.

### Montaggio

- `SettingsModal` è sempre montato (App.jsx:776-789) perché possiede i controller di Google Drive e di R2 (settings-modal.jsx:51-52), che fanno polling anche a finestra chiusa e guidano gli avvisi offline e il blocco di manutenzione.
- **Attenzione**: è montato *dentro* `<div key={archiveGeneration} className="app-shell">` (App.jsx:615). A ogni cambio di generazione dell'archivio (ripristino, import) si rimonta: i controller si fermano e ripartono, `pickedProvider` torna al valore calcolato, il modulo R2 perde le modifiche. Lo stato `settingsTab` sta in `App` e sopravvive, quindi la finestra resta aperta sulla stessa scheda.
- Il `ViewerPanel` è montato solo con `open` (settings-modal.jsx:136).
- Scheda AI: montata solo se visibile (settings-modal.jsx:174-177), così il modulo delle chiavi riparte vuoto.
- Scheda Cloud backup: sempre montata, nascosta con `hidden` (settings-modal.jsx:180). Dentro, i due pannelli provider sono entrambi montati e nascosti con `hidden` (settings-modal.jsx:208, 239), così cambiare scheda o provider a metà di un'anteprima non perde nulla.
- Scheda Local backup: montata solo se visibile (settings-modal.jsx:251-254): fa polling solo quando è a schermo e, smontandosi, segnala fine manutenzione (local-backup.jsx:28-34).

### Apertura

| Origine | Scheda | Dove |
| --- | --- | --- |
| Ingranaggio della barra in alto (`.setup-trigger`, `aria-label="Open settings"`) | AI | App.jsx:642-645 → `openSettings` App.jsx:486-490 |
| Ingranaggio della testata mobile (`MobileHeadRow onSettings`) | AI | App.jsx:650-655 |
| Scorciatoia "Archive / Cloud backup" della procedura guidata | Cloud backup, con ritorno alla procedura | onboarding.jsx:752-755 → `openArchiveFromWizard` App.jsx:492-495 |
| "Ho già un backup su Cloudflare R2" (procedura) | Cloud backup › R2, apre l'anteprima di ripristino | onboarding.jsx:171-176 → `restoreFromR2` App.jsx:505-509 |
| Chip di attività R2 | Cloud backup › R2 | cloudflare-r2-storage.jsx:594-607 → `openArchiveProvider` App.jsx:497-502 |
| `?googleDrive=<esito>` | Cloud backup | App.jsx:162-176 |
| `?settings=archive&provider=r2\|drive` | Cloud backup, provider indicato | App.jsx:178-191 |
| `sessionStorage` `wardrobe:r2-settings-resume` (salvataggio R2 che ha riavviato Vite) | Cloud backup › R2 | App.jsx:193-203, settings-modal.jsx:69 |
| `sessionStorage` `open-wardrobe-provider-switched-v1` (cambio provider che ha riavviato Vite) | AI | App.jsx:205-211 |

Tutte le aperture tranne la scorciatoia e "Ho già un backup" chiudono la procedura (`setShowOnboarding(false)`, `setSettingsReturnToWizard(false)`).

`providerRequest` (`{ provider, action }`, App.jsx:91) è gestito una sola volta per oggetto (`handledRequest`, settings-modal.jsx:74-81). Con `action: "restore-preview"` aspetta il primo stato R2 e apre l'anteprima solo se R2 è configurato e non c'è già un'anteprima.

Provider mostrato senza scelta esplicita (`defaultProvider`, settings-modal.jsx:26-31): Drive con backup attivo, altrimenti R2 con backup attivo, altrimenti Drive se configurato, altrimenti R2. Il flag di ripresa R2 forza R2 (settings-modal.jsx:69).

### Chiusura

- `onClose` = `closeSettings` (App.jsx:511-515): chiude e, se la finestra era stata aperta dalla procedura, la riapre (`setShowOnboarding(settingsReturnToWizard)`).
- **Permesso asincrono** `requestClose` (settings-modal.jsx:88-91): prima Drive, poi R2.
  - Drive (`google-drive-storage.js:548-563`): se sta già annullando un'anteprima aspetta quella promessa; se un'altra azione è in corso la abbandona e consente; se c'è un'anteprima la annulla sul server e consente a lavoro finito; se l'annullamento fallisce rifiuta e mostra "Non è stato possibile annullare l’anteprima. Riprova prima di chiudere.".
  - R2 (`cloudflare-r2-storage.js:527-532`): senza anteprima consente; con anteprima e un'azione diversa dall'annullamento in corso **rifiuta senza messaggio**; altrimenti annulla l'anteprima e consente. Un ripristino in corso non blocca mai.
- Pulsante X e clic sull'overlay (`pointerdown` sul solo overlay, ViewerPanel.jsx:136) passano da `requestDismiss` (ViewerPanel.jsx:78-82): permesso, poi uscita animata di 160 ms (`useDismiss`).
- Escape: listener proprio in cattura su `document` (settings-modal.jsx:101-112). Ignora eventi già `defaultPrevented`, chiama `preventDefault`, `stopPropagation`, `stopImmediatePropagation`, poi permesso e `onClose()` diretto: **nessuna animazione di uscita** (equivale all'uscita istantanea degli altri pannelli). `ViewerPanel` non gestisce Escape da solo.
- Trascinamento verso il basso (telefono, `useSheetGesture`): permesso, poi `onClose()` diretto (ViewerPanel.jsx:92-96).
- `closeDisabled` quando Drive sta annullando un'anteprima (settings-modal.jsx:147): X disabilitata, overlay e gesto rifiutati.
- `swipeToClose={!snapshot.preview}` (settings-modal.jsx:148): il gesto si spegne con un'anteprima **Drive** aperta, non con un'anteprima R2.

### Focus e tastiera

- All'apertura il focus va sulla X con un `requestAnimationFrame` (settings-modal.jsx:93-97, `closeRef`).
- `focusTrap` attivo (settings-modal.jsx:149): Tab e Maiusc+Tab ciclano tra gli elementi visibili, esclusi quelli dentro `[hidden]` o `[inert]` (ViewerPanel.jsx:99-123). Alla chiusura il focus torna all'elemento attivo prima dell'apertura.
- Schede: `role="tablist"` `aria-label="Settings sections"` (settings-modal.jsx:151). Frecce sinistra/destra cicliche con attivazione immediata e tabindex mobile (settings-modal.jsx:122-129). Home e Fine non sono gestiti. Ogni scheda ha `id="settings-tab-<id>"`, `aria-controls`, `aria-selected`; i pannelli `role="tabpanel"`, `id="settings-panel-<id>"`, `aria-labelledby`, attributo `hidden`.
- Badge Gemini T/P nella scheda AI (`aiBadge`, App.jsx:38-50): `aria-hidden="true"`, solo `title`. Il lettore di schermo non lo annuncia.
- Selettore provider: `role="radiogroup"` `aria-label="Provider del backup"` `lang="it"` (settings-modal.jsx:181); elementi `role="radio"` con `aria-checked` e tabindex mobile. Qualsiasi freccia (su, giù, sinistra, destra) passa all'altro provider e gli dà il focus (settings-modal.jsx:114-120).
- Movimenti di focus interni ai pannelli: vedi §4 (Drive) e §5 (R2).

### Gesture e layout

- Desktop: dialog centrato largo `min(620px, 100%)`, `z-index: 42` (settings-modal.css:4-5). Telefono (≤860px): bottom sheet al 92dvh, angoli superiori arrotondati, `sheet-in`/`sheet-out` (onboarding.css:489-509), con gesto di chiusura.
- `body.viewer-open` (blocco dello scroll e pagina rimpicciolita su telefono) arriva da `ViewerPanel` (`useViewerOpenClass`).

### Stati

| Stato | Comportamento | Dove |
| --- | --- | --- |
| Manutenzione | Aggrega tre fonti (Drive, R2, import locale) e la passa ad `App` (`onMaintenanceChange`). In `App` nasconde Import e Mirror e sostituisce la pagina con il messaggio di manutenzione; i Settings restano raggiungibili | settings-modal.jsx:48-62, App.jsx:526-529, 631, 657-664 |
| Drive non configurato (dopo il primo stato) | Al posto del pannello Drive: "Google Drive non è configurato" con istruzioni `.env` o, in desktop (`managed`), le istruzioni del pannello di controllo. Prima del primo stato il pannello resta visibile | settings-modal.jsx:66-67, 208-227 |
| Desktop (`managed`) | Testo Drive diverso (sopra); pannelli AI, R2 e Local in sola lettura (vedi §3, §5, §6) | settings-modal.jsx:64 |

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Badge Drive: "…", "Non configurato", "Collegato", "Backup attivo", "Da collegare" | — | P | settings-modal.jsx:17-23, 202 |
| Badge R2 (`r2StatusBadge`) | — | P | cloudflare-r2-storage.jsx:35-38, settings-modal.jsx:201 |
| "Google Drive non è configurato" + istruzioni | — | P | settings-modal.jsx:210-227 |

---

## 2. Avvisi e indicatori fuori da Settings

Resi da `SettingsModal` anche a finestra chiusa (settings-modal.jsx:133-135).

| Elemento | Quando | Chiusura | Ruolo | Tipo | Destinazione | Dove |
| --- | --- | --- | --- | --- | --- | --- |
| Avviso offline Drive: `GOOGLE_DRIVE_OUTAGE_NOTICE` | Backup Drive attivo e Drive non collegato o irraggiungibile | X "Chiudi avviso" (stato locale); riappare a ogni nuova interruzione | `status`, `lang="it"` | P | Alert fisso in alto (non toast: il piano tiene in pagina lo stato offline) | google-drive-storage.jsx:188-200; CSS fisso in alto, `z-index: 50` (google-drive-storage.css:108-121) |
| Avviso offline R2: "Le modifiche vengono salvate sul computer. Quando Cloudflare R2 sarà di nuovo raggiungibile, verranno caricate nel bucket." | Backup R2 attivo e `outageNotice` | Come sopra | `status`, `lang="it"` | P | Alert fisso, sotto quello Drive (`top: 64px`, 56px su telefono) | cloudflare-r2-storage.jsx:579-591, cloudflare-r2-storage.css:101-115 |
| Chip di attività R2: "Backup NN%" / "Ripristino NN%" | Trasferimento di backup o ripristino in corso, solo a Settings chiusi | — (clic apre Settings › Cloud backup › R2) | `button`, `aria-label="<etichetta>: apri Cloud backup"`, `title` = riga di avanzamento | P | Button piccolo (variante outline o badge) + Tooltip al posto di `title` | cloudflare-r2-storage.jsx:593-607; fisso in basso a destra, `z-index: 40` (cloudflare-r2-storage.css:104-119) |

Il chip in basso a destra può sovrapporsi a `BottomNav` su telefono (12px dal bordo): da controllare nella baseline.

---

## 3. Settings › AI

File: `src/onboarding.jsx` (`AiSettings` 688-713, `ProviderSwitcher` 545-659, `AiModeToggle` 40-61, `KeysStep` 256-371, `ReferencePhotos` 461-517, `Dropzone` 125-155, `PhotoGuideCard` 373-457), `src/onboarding.css`, `src/settings-modal.css:48-49`.
**Destinazione shadcn**: RadioGroup a schede (o ToggleGroup) per il provider; ToggleGroup a selezione singola per TEST/PROD; Field + Label + Input `password` per le chiavi; Alert per avvisi ed errori; Button; Spinner. La dropzone resta personalizzata (nessun equivalente shadcn), con Card come contenitore. `PhotoGuideCard` → **Collapsible**, che non è nel set di S09 (va aggiunto o la scheda resta com'è).

### Struttura e stati

- Vista normale: selettore provider, interruttore TEST/PROD (solo Gemini), foto di riferimento (onboarding.jsx:703-712).
- Vista "aggiungi chiave": clic su un provider senza chiave → `KeysStep` con `fromSettings` al posto dell'intera scheda (onboarding.jsx:692-701). "Back" torna alla vista normale; il salvataggio aggiorna il setup e torna indietro.
- **Desktop (`managed`)**: provider in sola lettura (pulsanti disabilitati, `aria-disabled` sul gruppo, nota `MANAGED_KEYS_HINT`), `KeysStep` mai mostrato; TEST/PROD e foto continuano a funzionare (onboarding.jsx:548-549, 618, 629, 651, 690-692).
- `409` su `POST /api/setup/config` (il server rifiuta in desktop): arriva come `requestError.message` nell'errore del selettore o di `KeysStep` (onboarding.jsx:314-316, 605-607). In pratica l'interfaccia non lo invoca in desktop.
- Cambio provider (onboarding.jsx:567-611): se il provider non ha chiave apre `KeysStep`; altrimenti scrive `SWITCHED_KEY`, chiama il server; con il server autonomo (`restarting: false`) aggiorna subito; con Vite fa polling (40 × 750 ms) finché il provider cambia, di solito la pagina si ricarica prima. Dopo il ricaricamento `App` riapre la scheda AI e il selettore conferma "Now using …".
- Salvataggio chiavi (onboarding.jsx:276-320): `SWITCHED_KEY` (da Settings) o `RESUME_KEY` (dalla procedura) prima della scrittura; per Gemini imposta prima la modalità sulla chiave che si sta salvando; polling come sopra.
- Foto (onboarding.jsx:469-485): file → anteprima locale → `POST /api/setup/reference` → aggiorna il setup condiviso. Nessun riavvio.

### Tastiera, focus, ARIA

- Selettore provider: `section` `aria-labelledby="provider-switch-title"`; `role="radiogroup"` con pulsanti `role="radio"` `aria-checked` `aria-busy`. **Nessuna navigazione a frecce**: ogni pulsante è nel Tab (onboarding.jsx:616-650).
- TEST/PROD: contenitore `role="radiogroup"` `aria-label="Gemini API mode"`, ma i pulsanti usano `aria-pressed`, non `role="radio"` (onboarding.jsx:50-53): combinazione ARIA incoerente, da sistemare con ToggleGroup.
- Dropzone: `role="button"` `tabIndex=0`, Invio e Spazio aprono il selettore file (Spazio senza `preventDefault`: la pagina può scorrere), trascina e rilascia; input file nascosto (onboarding.jsx:135-145).
- `PhotoGuideCard`: pulsante con `aria-expanded` (onboarding.jsx:379-390).
- Nessun focus gestito al passaggio a `KeysStep` e ritorno.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Avviso chiave mancante TEST/PROD (`missingKeyHint`, due varianti `.env` / desktop) | `alert` | P | onboarding.jsx:54-58 |
| `MANAGED_KEYS_HINT` ("API keys are managed by the Wardrobe desktop app…") | `note` | P | onboarding.jsx:651 |
| "Now using {provider}." | `status` | T (conferma di un cambio riuscito; oggi resta finché la scheda non si smonta) | onboarding.jsx:652-654 |
| "Saving to .env and restarting the dev server…" | `status` | T (stato di attesa; con Vite la pagina si ricarica) | onboarding.jsx:655 |
| Errore del selettore (es. "Still waiting on the dev server to restart…") | `alert` | T? (errore di un'azione, ma "Still waiting…" chiede di ricaricare: toast lungo o in pagina) | onboarding.jsx:604, 656 |
| Stato del provider nel pulsante: "Switching…", "In use", "Add key", "No key", "Key saved" | — | P | onboarding.jsx:638-646 |
| `KeysStep`: errore ("The key was saved, but the server does not report it yet…", "Still waiting on the dev server…", messaggio del server) | nessuno | P (errore del modulo, resta accanto ai campi) | onboarding.jsx:296, 313, 359 |
| `KeysStep`: "Saving and restarting the dev server…" | nessuno | P (legato al pulsante in attesa) | onboarding.jsx:360 |
| Dropzone: "Saved — drop a new photo to replace it." | — | P | onboarding.jsx:151 |
| Errore di caricamento foto | nessuno | P (errore di campo della dropzone) | onboarding.jsx:514 |

---

## 4. Settings › Cloud backup › Google Drive

File: `src/google-drive-storage.jsx` (`useGoogleDriveStorage` 167-186, `ArchiveSettings` 212-476, `PreviewContent` 92-160, `previewPlan` 36-90), `src/google-drive-storage.css`. Controller coperto dai test: `src/google-drive-storage.js` (non si tocca).
**Destinazione shadcn**: Card per le sezioni (account, backup, ripristino, operazione), Button (varianti default, secondary, destructive, link), Alert (anche destructive), Progress, RadioGroup per "Quale copia tenere", Badge per lo stato, Spinner. Le conferme in linea (scollega, disattiva) restano in linea come Card/Alert con pulsanti: aprire un AlertDialog dentro il Dialog dei Settings aggiunge un livello di Escape e focus da decidere in S16.

### Apertura, chiusura, link

- Pannello visibile con scheda Cloud backup e provider Drive; `open` vale `open && showArchive && provider === "drive"` (settings-modal.jsx:232). A ogni apertura forza un poll (google-drive-storage.jsx:264-266).
- Collega account: `startOAuth` naviga a `accounts.google.com` (google-drive-storage.js:475-489). Il ritorno arriva come `?googleDrive=<esito>` su uno degli esiti ammessi (`connected`, `oauth_state_invalid`, `oauth_denied`, `oauth_code_missing`, `oauth_scope_insufficient`, `oauth_refresh_missing`, `configuration_incomplete`, `configuration_invalid`, `private_state_invalid`, `target_changed`, `reconnect_required`, `google_unavailable`, `google_permission_denied`, `folder_access_denied`): `App` toglie il parametro con `history.replaceState` e apre Cloud backup (App.jsx:162-176). Il client non mostra un messaggio legato all'esito: lo stato arriva dal server (`connectionError`, `reconnectRequired`).
- **Comportamento attuale da preservare o annotare**: il ritorno da OAuth non imposta il provider Drive. Con il backup R2 attivo, `defaultProvider` mostra R2 (settings-modal.jsx:26-31).
- Da telefono o da un altro computer (Tailscale, `isRemoteHostname`) "Collega account" non c'è e compare `GOOGLE_DRIVE_REMOTE_CONNECT_NOTICE` (google-drive-storage.jsx:231-233, 357-359).
- Nuova attivazione del backup Drive: non più offerta (`drive_sync_retired`); al suo posto "La sincronizzazione automatica ora usa Cloudflare R2." con il link "Apri Cloudflare R2" (google-drive-storage.jsx:406-409).

### Focus

- Apertura di un'anteprima: scorre fino alla sezione e dà il focus al titolo `h3` (`tabIndex=-1`) (google-drive-storage.jsx:97-106).
- Inizio o fine di un ripristino, o riapertura con un'operazione in corso: focus sul titolo della sezione operazione; anteprima risolta senza ripristino: focus sul titolo "Backup su Google Drive" (google-drive-storage.jsx:236-262). Avviene solo con il pannello visibile.

### Stati

| Stato | Comportamento | Dove |
| --- | --- | --- |
| Caricamento (nessuno stato) | Controlli disabilitati, "Nessun account collegato." | google-drive-storage.jsx:355 |
| Bloccato (`busy`, manutenzione, ripristino attivo o da recuperare) | Pulsanti di backup e ripristino disabilitati | google-drive-storage.jsx:222 |
| Account bloccato (anche con un'anteprima aperta) | Collega, verifica, scollega disabilitati | google-drive-storage.jsx:225 |
| Manutenzione senza ripristino nostro | Sezione "Operazione in corso" (attivazione o "avviata da un altro tab") | google-drive-storage.jsx:229, 296-303 |
| Ripristino | Sezione con titolo, fase (`STAGE_COPY`), Progress, nota "Puoi chiudere Settings" | google-drive-storage.jsx:305-321 |
| Lento (oltre 12 s) | Riga "Sta impiegando più del previsto…" | google-drive-storage.jsx:292-294, google-drive-storage.js:54 |
| Anteprima di attivazione o ripristino | Sezione con conteggi, testo, opzioni, pulsanti; il pulsante principale si sblocca solo dopo la scelta quando le copie sono diverse | google-drive-storage.jsx:36-160, 456, 469 |
| Desktop (`managed`) | Nessun ramo proprio: in desktop Drive si configura nel pannello di controllo, il testo "non configurato" è in §1 | — |

### ARIA

Sezioni con `aria-labelledby`; operazione con `aria-live="polite"` (e `aria-atomic`); anteprima `aria-busy`; opzioni `role="radiogroup"` `aria-label="Quale copia tenere"` con radio nativi; conferme `role="group"`; nota R2 `role="note"`; icone dei dettagli con testo `sr-only`; pulsanti con `aria-busy`; "Riprova ora" con `aria-label` durante l'attesa; tutto il pannello `lang="it"`.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| `statusError` "Impossibile aggiornare lo stato Google Drive…" | `status` | P (finché il poll non riesce) | google-drive-storage.jsx:288, google-drive-storage.js:327 |
| `actionError` (mappa `SAFE_ERRORS`) | `alert` | T? (esito di un'azione; ma "Riprova prima di chiudere" spiega perché la finestra non si chiude e va lasciato in pagina) | google-drive-storage.jsx:289, google-drive-storage.js:15-58 |
| `connectionError` del server | `status` | P | google-drive-storage.jsx:290 |
| `maintenance.error` | `alert` | P | google-drive-storage.jsx:291 |
| `SLOW_COPY`, `SLOW_PREVIEW_COPY` | `status` | P (finché l'azione dura) | google-drive-storage.jsx:17-18, 292-294 |
| "Operazione in corso" + testo | live polite | P | google-drive-storage.jsx:296-303 |
| Fase del ripristino (`STAGE_COPY`), "In attesa che finiscano le modifiche già avviate…" | `status`/`alert` | P | google-drive-storage.jsx:313-315 |
| "Puoi chiudere Settings: il ripristino continua in background." | — | P | google-drive-storage.jsx:317 |
| "Ultimi controlli in corso…" | — | P | google-drive-storage.jsx:318 |
| "Ripristino completato" (titolo e fase) | `status` | T? (oggi resta finché c'è `restoreOperation`; la sezione riceve il focus, quindi va tenuta in pagina, al più con un toast in aggiunta) | google-drive-storage.jsx:309, 12 |
| Errore del ripristino | `alert` | P | google-drive-storage.jsx:319 |
| Stato account: "Da ricollegare", "Collegato", "Cartella non accessibile", "Non collegato", "Nessun account collegato." | — | P | google-drive-storage.jsx:347, 355 |
| `GOOGLE_DRIVE_REMOTE_CONNECT_NOTICE` | — | P | google-drive-storage.jsx:358 |
| Conferma scollegamento (titolo + testo) | `group` | P (decisione) | google-drive-storage.jsx:373-387 |
| Stato del backup: "Disattivato", "Upload su Drive in corso", "In pausa", "In attesa", "Attivo" + dettaglio | — | P | google-drive-storage.jsx:202-208, 414, 421 |
| "Questa sincronizzazione verrà sostituita da Cloudflare R2…" | `note` | P | google-drive-storage.jsx:415-420 |
| Avanzamento upload (file e byte) | Progress `aria-label` | P | google-drive-storage.jsx:422-427 |
| "Modifiche in attesa del prossimo upload" | — | P | google-drive-storage.jsx:428 |
| Errore di sincronizzazione + "Nuovo tentativo: …" | `status` | P | google-drive-storage.jsx:429 |
| "Backup attivato. L’upload su Drive continua in background: puoi chiudere Settings." | `status` | T (azzerato alla prossima azione) | google-drive-storage.jsx:430-432 |
| "Ultimo backup completato: …" / "Nessun backup completato finora." | — | P | google-drive-storage.jsx:433-435 |
| "La cartella Google Drive non è accessibile…" / "Collega prima un account…" | — | P | google-drive-storage.jsx:436-440 |
| Conferma disattivazione | `group` | P (decisione) | google-drive-storage.jsx:441-453 |
| Anteprima: titolo, testo (`alert` se non disponibile), nota | `alert` se errore | P (decisione) | google-drive-storage.jsx:120-126 |
| Anteprima: testo di lavoro (`working`) o `SLOW_COPY` | `status` | P (finché l'azione dura) | google-drive-storage.jsx:157 |

---

## 5. Settings › Cloud backup › Cloudflare R2

File: `src/cloudflare-r2-storage.jsx` (`useCloudflareR2Storage` 21-33, `CloudflareR2Settings` 86-331, `CloudflareR2BackupSlot` 438-577, `R2Preview` 386-431, `Verification` 53-79, `Field` 40-51), `src/cloudflare-r2-storage.css`. Controller coperto dai test: `src/cloudflare-r2-storage.js`.
**Destinazione shadcn**: Field + Label + Input (anche `password`), RadioGroup per giurisdizione e modalità, Button, Card per le sezioni, Alert, Badge (`R2Badge`), Progress (via `TransferProgress`), Spinner, Checkbox per le conferme. Il segreto resta mascherato come oggi (S17).

### Apertura, chiusura, link

- Visibile con Cloud backup e provider R2; `open` forza un poll (cloudflare-r2-storage.jsx:109-111).
- Link diretti: `?settings=archive&provider=r2` (App.jsx:178-191), chip di attività (§2), "Ho già un backup su Cloudflare R2" (apre l'anteprima di ripristino, settings-modal.jsx:77-80), "Apri Cloudflare R2" e "Migra a Cloudflare R2" dal pannello Drive (google-drive-storage.jsx:408, 418), "Ripristina da Google Drive" verso il pannello Drive (cloudflare-r2-storage.jsx:562-564).
- Salvataggio che riscrive `.env` sotto Vite: il controller scrive `wardrobe:r2-settings-resume` = `{ verify }` (cloudflare-r2-storage.js:362-374), mostra "Salvato. Il server si sta riavviando…" e, dopo il ricaricamento, `App` riapre Cloud backup, il Settings sceglie R2 e il controller ripete il test di connessione se richiesto (cloudflare-r2-storage.js:272-279, 479-480).
- Chiusura con anteprima aperta: vedi §1 (annulla sul server; rifiuta senza messaggio se un'azione è in corso).

### Focus

- Anteprima R2: il contenitore (`tabIndex=-1`) riceve il focus a ogni nuovo token, senza scorrimento (cloudflare-r2-storage.jsx:389-395).
- Nessun altro movimento di focus (salvataggio, test, conferme).

### Stati

| Stato | Comportamento | Dove |
| --- | --- | --- |
| Desktop (`config.managed`, risposta `409 managed_by_desktop`) | Tutti i campi in sola lettura, niente Salva/Rimuovi/Sostituisci; nota verso il pannello di controllo; il test di connessione funziona | cloudflare-r2-storage.jsx:90-91, 197-201; messaggio `managed_by_desktop` in cloudflare-r2-storage.js:42 |
| Campi bloccati dall'ambiente del processo (`lockedFields`) | Campo in sola lettura con il suggerimento "Impostato dall’ambiente del processo…" | cloudflare-r2-storage.jsx:92, 183-184 |
| Credenziali presenti | Solo le ultime quattro cifre (`hint`); "Sostituisci credenziali" mostra i campi `password` vuoti | cloudflare-r2-storage.jsx:113-114, 261-288 |
| Modulo sporco | "Annulla modifiche"; Test connessione disabilitato | cloudflare-r2-storage.jsx:297-299 |
| Configurazione non valida | Avviso con i campi | cloudflare-r2-storage.jsx:210-212 |
| Manutenzione | Avviso; azioni di backup bloccate | cloudflare-r2-storage.jsx:213, 448 |
| Non collegato | Modalità disabilitata, "Verifica la connessione per attivare il backup." | cloudflare-r2-storage.jsx:445, 455, 473 |
| Backup attivo | Cambio destinazione e rimozioni bloccati | cloudflare-r2-storage.jsx:252-254, 286, 326 |
| Conflitto, pausa per cambio destinazione, pausa dopo import locale | Alert con "Rivedi e scegli" / "Rivedi l’archivio" | cloudflare-r2-storage.jsx:495-518 |
| Ripristino in corso, interrotto, completato, fallito, da recuperare | Progress, "Abbandona"/"Riprendi", messaggi | cloudflare-r2-storage.jsx:525-544 |
| Anteprima | In linea nello slot, conferme con casella prima dei pulsanti distruttivi | cloudflare-r2-storage.jsx:386-431, 546 |

La modalità selezionata segue `backup.enabled` del server, mai il clic (cloudflare-r2-storage.jsx:436, 473-483).

### Tastiera e ARIA

- Radio nativi (giurisdizione, modalità): frecce del browser. `fieldset` + `legend` (modalità con `legend` `sr-only`).
- `Field`: `label htmlFor`, `aria-describedby` su suggerimento/errore/avviso, `aria-invalid` (cloudflare-r2-storage.jsx:40-51).
- Modulo `noValidate`, `aria-busy` durante il salvataggio, invio con Invio.
- Conferma di rimozione: `role="alertdialog"` `aria-labelledby` su un `div` in linea, **senza focus spostato né modalità** (cloudflare-r2-storage.jsx:309-321): ruolo improprio, da correggere in S17 (AlertDialog vero o `role="group"`).
- Verifica: lista `aria-label="Permessi verificati"`; slot con `data-slot="r2-backup"` (cloudflare-r2-storage.jsx:453): **attenzione**, `data-slot` è anche l'attributo che shadcn mette sui propri componenti.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Nota desktop "Le impostazioni di Cloudflare R2 sono gestite dall’app desktop…" | — | P | cloudflare-r2-storage.jsx:197-201 |
| `statusError` | `status` | P | cloudflare-r2-storage.jsx:202 |
| `actionError` (messaggio + azione) nel modulo | `alert` | P (porta un'istruzione da seguire; con `fieldErrors` gli errori vanno anche sui campi) | cloudflare-r2-storage.jsx:203-208 |
| "Salvato. Il server si sta riavviando…" (con spinner) | `status` | T (attesa del ricaricamento) | cloudflare-r2-storage.jsx:209, cloudflare-r2-storage.js:369 |
| "Alcuni valori salvati non sono validi: …" | `status` | P | cloudflare-r2-storage.jsx:210-212 |
| "L’archivio è in manutenzione: le modifiche riprendono appena finisce." | `status` | P | cloudflare-r2-storage.jsx:213 |
| Errori, avvisi e suggerimenti di campo | collegati via `aria-describedby` | P | cloudflare-r2-storage.jsx:46-48, 218-251, 269-278 |
| "Il backup su Cloudflare R2 è attivo: per cambiare destinazione disattivalo prima." | `status` | P | cloudflare-r2-storage.jsx:252-254 |
| Credenziali mascherate / "Nessuna credenziale salvata." | — | P | cloudflare-r2-storage.jsx:261-266 |
| "Verifico la connessione con Cloudflare R2…" | `status` | P (finché dura) | cloudflare-r2-storage.jsx:55 |
| Esito del test ("Connesso · verificato …" con permessi, o errore con azione e "Riprova") | `status` | P (esito salvato sul server, mostrato a ogni apertura) | cloudflare-r2-storage.jsx:58-78 |
| "Mancano: …" | — | P | cloudflare-r2-storage.jsx:305-307 |
| Conferma di rimozione (configurazione o credenziali) | `alertdialog` (improprio) | P (decisione) | cloudflare-r2-storage.jsx:309-321 |
| "La configurazione è nel file .env di questa installazione." | — | P | cloudflare-r2-storage.jsx:323-328 |
| "Verifica la connessione per attivare il backup." | — | P | cloudflare-r2-storage.jsx:455 |
| "Migra da Google Drive" (due passi) | `group` | P | cloudflare-r2-storage.jsx:457-465 |
| "Migrazione completata: Google Drive non riceve più modifiche…" + "Ok" | `status` | T? (stato locale, riappare a ogni rimontaggio finché il server riporta `driveRetiredAt`; se diventa toast serve un modo per non ripeterlo) | cloudflare-r2-storage.jsx:466-471 |
| Riga di stato del backup (`backupState`) | — | P | cloudflare-r2-storage.jsx:349-367, 485 |
| Spazio usato / free tier | — | P | cloudflare-r2-storage.jsx:487-491 |
| Conflitto, cambio destinazione, pausa dopo import locale | `status` | P (decisione) | cloudflare-r2-storage.jsx:495-518 |
| Errore di sincronizzazione + "Nuovo tentativo alle …" | `status` | P | cloudflare-r2-storage.jsx:519-523 |
| "Puoi continuare a usare Wardrobe durante il download." | — | P | cloudflare-r2-storage.jsx:530 |
| "Ripristino interrotto: …" | `group` `aria-label` | P (decisione) | cloudflare-r2-storage.jsx:533-541 |
| "Ripristino completato. La sincronizzazione con Cloudflare R2 è attiva." | `status` | T? (oggi resta finché il server riporta `complete`; come toast andrebbe emesso solo al passaggio) | cloudflare-r2-storage.jsx:542 |
| Errore del ripristino / "Il ripristino non si è chiuso in modo verificabile…" | `status` | P | cloudflare-r2-storage.jsx:543-544 |
| "Backup attivato. Il caricamento continua in background: puoi chiudere Settings." | `status` | T | cloudflare-r2-storage.jsx:548 |
| "Ripristino avviato. Continua anche se chiudi Settings." | `status` | T | cloudflare-r2-storage.jsx:549 |
| `actionError` nello slot (quando non ci sono `fieldErrors`) | `status` | T? (**duplica** quello del modulo, riga 203: lo stesso errore compare due volte) | cloudflare-r2-storage.jsx:550 |
| "Ultimo backup completato: …" / "Nessun backup su Cloudflare R2 completato finora." | — | P | cloudflare-r2-storage.jsx:572-574 |
| Anteprima: titolo, testo della decisione, conferme | `group` | P (decisione) | cloudflare-r2-storage.jsx:395-428 |

`archiveNotice: "disabled"` viene impostato dopo "Disattiva" (cloudflare-r2-storage.js:519) ma nessun componente lo mostra.

---

## 6. Settings › Local backup

File: `src/local-backup.jsx` (`useLocalBackup` 16-36, `LocalBackupSettings` 421-445, `ExportCard` 64-118, `LocalBackupRestoreCard` 337-419, `ImportPreview` 165-249, `ImportOutcome` 276-329, `Progress` 146-156), `src/local-backup.css`. Controller coperto dai test: `src/local-backup.js`.
**Destinazione shadcn**: Card per le due sezioni, Checkbox + Label, Input `type="file"`, Input `password` (passphrase), Field/fieldset per i gruppi di impostazioni, Button, Alert, Progress (il `Progress` locale duplica `TransferProgress` e può confluire nel primitivo di S13), Spinner.

### Apertura, chiusura, link

- Montato solo con la scheda visibile: il controller parte e si ferma con il pannello (local-backup.jsx:28-34). Uscendo dalla scheda segnala `onMaintenanceChange(false, null)`.
- Nessun link diretto: si arriva dalla scheda (in futuro anche dalla sottovoce della sidebar, D2).
- Il download dell'export appartiene al browser una volta partito; un import confermato gira sul server e il suo esito si rivede riaprendo la scheda.
- Chiusura dei Settings: nessun permesso richiesto da questo pannello; durante il caricamento il testo chiede di tenere aperta la pagina.

### Stati

| Stato | Comportamento | Dove |
| --- | --- | --- |
| Caricamento | "Leggo l’archivio…", pulsanti disabilitati | local-backup.jsx:83, 71 |
| Desktop (`status.managed`, `409 managed_by_desktop`) | Al posto delle due schede, il testo che rimanda al pannello di controllo › Storage | local-backup.jsx:431-436, local-backup.js:55 |
| Manutenzione | Export disabilitato con spiegazione; scelta del file disabilitata | local-backup.jsx:93-97, 376, 380 |
| Export in corso altrove | "C’è un export in corso…" | local-backup.jsx:98 |
| Caricamento del file | Progress con byte; "Tieni aperta questa pagina…" | local-backup.jsx:387-392 |
| Estrazione, verifica, sostituzione, applicazione | Progress per fase (`STAGE_LABELS`); "Annulla" solo nelle prime tre fasi; "Non chiudere Wardrobe…" nelle ultime due | local-backup.jsx:393-405 |
| Anteprima pronta | Fatti del backup, decisione, blocchi, gruppi di impostazioni, passphrase se servono segreti, conferma di sostituzione; il pulsante si sblocca solo senza blocchi Drive, con la conferma e con la passphrase | local-backup.jsx:165-249 |
| Blocchi (`drive_sync_active`, `drive_sync_unreadable`, `import_jobs_pending`, `sync_restore_pending`, `archive_maintenance`, `recovery_required`) | Paragrafi `BLOCKER_COPY`; solo i due blocchi Drive disabilitano il pulsante | local-backup.jsx:135-142, 175-176, 197 |
| Esito | Riuscito, annullato, recuperato dopo crash, fallito, `recovery_required` con "Riprova il ripristino" | local-backup.jsx:276-329 |
| Caricamento rifiutato per un journal ancora su disco | "Riprova il ripristino" sotto la scheda | local-backup.jsx:348, 412 |

### Focus, tastiera, ARIA

- Nessun movimento di focus gestito. Passphrase azzerata dopo un rifiuto `passphrase_invalid` (local-backup.jsx:179).
- Sezioni con `aria-labelledby`; anteprima `role="group"`; `fieldset`/`legend` per le impostazioni; zone d'esito `role="status"` `aria-live="polite"` (local-backup.jsx:112-115, 409-411); pulsanti con `aria-busy` e `aria-describedby` (spiegazione manutenzione o segreti); elenco problemi `aria-label="Problemi dell’archivio"`; tutto `lang="it"`.
- Le `<progress>` del caricamento hanno `aria-valuetext`, ma **nessuna regione live** come quella di `TransferProgress`.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| `statusError` "Non riesco a leggere lo stato del backup locale…" | `status` | P | local-backup.jsx:430, local-backup.js:43 |
| Testo desktop (pannello di controllo › Storage) | — | P | local-backup.jsx:431-436 |
| Riepilogo archivio / "Dimensione dell’archivio non disponibile." / "Leggo l’archivio…" | — | P | local-backup.jsx:82-84 |
| Suggerimento sui segreti (`npm run export-data … --secrets`) | — | P | local-backup.jsx:89-92 |
| Manutenzione dell'export | — | P | local-backup.jsx:93-97 |
| "C’è un export in corso: aspetta che il download finisca." | — | P | local-backup.jsx:98 |
| "Download avviato: … L’avanzamento è quello del browser…" | `status` (live) | T | local-backup.jsx:38-47, 112-115 |
| Errore dell'export (messaggio + elenco problemi + "…e altri N.") | `status` (live) | P se c'è l'elenco dei problemi, T? se è un solo messaggio | local-backup.jsx:49-62 |
| "Il ripristino sostituisce tutto l’archivio…" | — | P | local-backup.jsx:364-367 |
| "Tieni aperta questa pagina finché il caricamento non finisce." | — | P | local-backup.jsx:390 |
| Etichette di fase (`STAGE_LABELS`) | Progress `aria-label` | P | local-backup.jsx:120-126 |
| "Non chiudere Wardrobe: l’operazione dura pochi istanti." | — | P | local-backup.jsx:403 |
| Fatti e decisione dell'anteprima (`DECISION_COPY`) | — | P | local-backup.jsx:128-133, 190-195 |
| Blocchi (`BLOCKER_COPY`) | `status` | P | local-backup.jsx:197 |
| "La sincronizzazione con Cloudflare R2 verrà messa in pausa…" | — | P | local-backup.jsx:198-203 |
| Gruppi di impostazioni, motivi di non applicabilità, valori | — | P | local-backup.jsx:205-231 |
| Conferma di sostituzione (casella) | — | P (decisione) | local-backup.jsx:233-239 |
| Errore nell'anteprima pronta (`current.error`) | `status` (live, via `ExportError`) | P | local-backup.jsx:407 |
| `importError` del controller (es. "Passphrase errata.") | `status` (live) | P (errore di campo o di passo) | local-backup.jsx:409-411 |
| `recovery_required` (due paragrafi + "Riprova il ripristino") | `status` | P | local-backup.jsx:279-292 |
| Import fallito (`COORDINATION_FAILED` o messaggio + errori) + "Chiudi" | `status` | P | local-backup.jsx:274, 294-303 |
| "Backup importato: …" / "L’import si è interrotto ed è stato annullato…" + nota sull'archivio precedente + impostazioni applicate + prossimi passi + "Chiudi" | `status` | P (stato del server con informazioni da leggere; "Chiudi" lo azzera) | local-backup.jsx:305-328 |
| Suggerimento riga di comando `import-data` | — | P | local-backup.jsx:413-416 |

---

## 7. Procedura guidata di primo avvio

File: `src/onboarding.jsx` (`Onboarding` 715-790, passi 157-537, `DoneStep` 661-679), `src/onboarding.css`. Guscio: `ViewerPanel` senza `title`, `ariaLabel="Wardrobe setup"`.
**Destinazione shadcn**: Dialog (telefono: Drawer o bottom sheet, come Settings, deciso in S14/S19), Button, RadioGroup a schede per il provider, Field + Input `password`, Alert. Pallini di avanzamento e dropzone personalizzati (o Progress a passi). Step S19.

### Apertura e chiusura

- Si apre da sola (App.jsx:205-216) quando il setup non è pronto (`!aiSetup.ready`) e c'è `RESUME_KEY` in `sessionStorage`, oppure l'utente non l'ha chiusa (`browserState.onboardingDismissed`, stato del server) e il guardaroba è vuoto. Non si apre se c'è `SWITCHED_KEY` (riapre invece i Settings).
- È montata con `showOnboarding || settingsReturnToWizard` e resa solo con `active = showOnboarding && !settingsTab` (App.jsx:765-775, onboarding.jsx:741): mentre i Settings aperti dalla scorciatoia sono a schermo, il componente resta montato senza `ViewerPanel`, così il passo corrente si conserva; al ritorno il pannello rientra con la sua animazione.
- Chiusura: X, clic sull'overlay, gesto su telefono, "Start building your wardrobe" chiamano tutti `dismissOnboarding` (App.jsx:477-484), che salva `onboardingDismissed: true` sul server. **Anche il gesto di trascinamento chiude per sempre.** Nessun permesso asincrono.
- **Escape non chiude la procedura**: `ViewerPanel` non lo gestisce e l'Onboarding non aggiunge un listener.
- `DISMISS_KEY` (`open-wardrobe-onboarding-dismissed-v1`, onboarding.jsx:8) è esportato ma non usato da nessuna parte.

### Passi

`welcome → provider → keys → photos → done`; in desktop (`managed`) `welcome → provider (sola lettura) → photos → done` (onboarding.jsx:15-18). Passo iniziale da `initialStepFor` (onboarding.jsx:108-112). Provider iniziale: quello del setup se c'è già una chiave, altrimenti Gemini (onboarding.jsx:721). Dal passo "done", "Add key" su un provider porta a `keys` con ritorno a `done` (onboarding.jsx:783). Il montaggio rimuove `RESUME_KEY` (onboarding.jsx:729-731).

### Focus, tastiera, ARIA

- Nessun `focusTrap`, nessun `closeRef`: il focus non entra nel pannello all'apertura e non torna indietro alla chiusura. Cambiando passo il focus non viene spostato.
- `aside role="dialog" aria-modal="true" aria-label="Wardrobe setup"` (ViewerPanel.jsx:143-148).
- Pallini: `ol aria-label="Setup progress"`, i passi hanno solo `title` (onboarding.jsx:114-123): il passo attivo non è annunciato.
- Provider: `role="radiogroup"` `aria-label="AI provider"`, pulsanti `role="radio"` `aria-checked`, senza frecce (onboarding.jsx:191-209).
- Scorciatoia "Archive settings" + pulsante "↗ Archive / Cloud backup" (freccia `aria-hidden`), presente in ogni passo (onboarding.jsx:752-755).
- Blocchi in inglese, "Ho già un backup su Cloudflare R2" in italiano (`lang="it"`, onboarding.jsx:172).

### Gesture e layout

Desktop: dialog centrato. Telefono (≤860px): bottom sheet `sheet-in`/`sheet-out`, gesto di chiusura attivo (onboarding.css:489-509). Dropzone con trascina e rilascia.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Testi dei passi (lede, elenchi) | — | P | onboarding.jsx:157-183, 185-217, 519-537, 661-679 |
| Provider gestito: "key saved" / "no key yet" / "Checking the configuration…" / "Also has a key: …" | live polite | P | onboarding.jsx:232-242 |
| `MANAGED_KEYS_HINT` | — | P | onboarding.jsx:243 |
| "Imports and modeled photos stay off until a key is added there…" | `note` | P | onboarding.jsx:244-246 |
| Errori e attesa di `KeysStep`, foto, selettore e TEST/PROD nel passo "done" | vedi §3 | come in §3 | onboarding.jsx:359-360, 514, 652-656, 54-58 |

---

## 8. Import dei capi

File: `src/import-flow.jsx` (`WardrobeImportFlow` 116-324, `ReviewEditor` 51-82, `CleanupEditor` 84-114), `src/import-flow.css`. Hook: `useViewerKeyboard`, `usePopoverOrigin`.
**Destinazione shadcn**: apertura, chiusura e focus del pannello in S24 (Popover o Dialog, se conserva l'animazione chip → pannello, firma dell'app); contenuto in S29: Field + Label + Input, Select o native-select per la categoria (su telefono il selettore nativo), Textarea, **Slider** per "Cleanup strength" (non è nel set di S09), Button, Card per le schede in coda, Alert, Spinner, Progress. L'input colore nativo resta.

### Apertura e chiusura

- Il chip (`.top-action--primary`) sta in `.top-actions` nella barra in alto (App.jsx:631-641); su telefono la stessa riga è flottante sopra `BottomNav` (`useChromeScroll`). Durante la manutenzione dell'archivio sparisce (App.jsx:631).
- Clic sul chip: con setup mancante o attività in corso apre il pannello; a riposo esegue `onIdleActivate` (su Inspo apre l'importatore di Inspo, etichetta "Add Inspo") o il selettore file (import-flow.jsx:295-301, App.jsx:635-636).
- Il pannello è **sempre montato**: visibile con `data-open` e CSS (`visibility`, `pointer-events`, import-flow.css:54-71, 95).
- Si apre da solo quando un file arriva senza setup e quando nessun capo viene trovato (import-flow.jsx:177, 187-190).
- Chiusura: X "Close import progress", `mousedown` sullo sfondo (non `pointerdown` come in `ViewerPanel`), Escape; si chiude da solo quando l'ultimo elemento in coda viene approvato, rifiutato o eliminato (import-flow.jsx:224, 233, 261).
- `usePopoverOrigin` misura chip e pannello prima di ogni apertura: il pannello cresce dal chip e il blocco icona + titolo parte esattamente sopra il chip (import-flow.jsx:142-143, 309). Su telefono (≤640px) è un bottom sheet che ignora l'origine (import-flow.css:208-224). Nessun gesto di trascinamento.
- Trascina e rilascia di file e incolla da appunti sono ascoltati su `window` per tutta la vita del componente (import-flow.jsx:199-208), anche con altri pannelli aperti; sovrapposizione "Drop clothing images" (`aria-hidden` quando non attiva, import-flow.jsx:290).

### Tastiera e focus

- Escape (bolla, su `document`) chiude con `useViewerKeyboard` solo quando è aperto (import-flow.jsx:138, useViewerKeyboard.js:25-35).
- All'apertura il focus va sulla X. **Nessuna trappola di focus** e **nessun ritorno del focus sul chip** alla chiusura.
- `body.viewer-open` tenuto mentre è aperto (`useViewerOpenClass(enabled)`).

### Stati

Setup mancante (avviso con `.env` e foto di riferimento), analisi in corso, coda vuota con o senza "No clothing detected", coda in lavorazione con polling ogni 900 ms (import-flow.jsx:170-174), revisione del ritaglio, revisione del capo, pulizia dello sfondo fallita (editor della tolleranza con anteprima differita di 300 ms), errore di un elemento con "Retry". Il chip cambia icona ed etichetta con lo stato (import-flow.jsx:266-285).

### ARIA

Chip con `aria-label` che cambia ("Open setup instructions", "Open import progress", etichetta a riposo). Pannello `section role="dialog" aria-modal="true" aria-labelledby="import-title"` (import-flow.jsx:308). Campi con `label htmlFor`, `aria-invalid` sui colori, pulsanti icona con `aria-label` ("Review …", "Delete … from import queue").

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Etichetta del chip: "Setup required", "Analyzing photo", "Import needs attention", "Ready for review", "Creating garment image", … | — | P | import-flow.jsx:20-28, 269-270, 285 |
| Titolo del pannello ("N ready for review", "Import needs attention", …) | — | P | import-flow.jsx:309 |
| "Setup required" + istruzioni | — | P | import-flow.jsx:310 |
| "Reading your photo" / "Analyzing N more photos…" | — | P (finché dura) | import-flow.jsx:310, 312 |
| "No clothing detected" + dettaglio | — | T? (esito di un'analisi, ma oggi è anche lo stato del chip, con icona X, e il titolo del pannello) | import-flow.jsx:188, 283, 310 |
| Riga di avanzamento (stato + numero di elementi) | — | P | import-flow.jsx:313 |
| Stato e dettaglio di ogni elemento in coda | — | P | import-flow.jsx:315 |
| Errori di campo dei colori | — | P | import-flow.jsx:65-66 |
| "The automated check sees N tinted edge pixels…" | — | P | import-flow.jsx:107 |
| `error` (errore di un'azione o di un aggiornamento) | `alert` | T (resta fino all'azione successiva) | import-flow.jsx:319 |

Nota di testo: l'avviso "Setup required" cita ancora `OPENAI_API_KEY` e il riavvio (import-flow.jsx:310). I testi non cambiano.

---

## 9. Mirror

File: `src/mirror.jsx` (`Mirror` 166-353, `MirrorSkeleton` 81-108, `Remedy` 117-159), `src/mirror.css`. Hook: `useViewerKeyboard`, `usePopoverOrigin`, `useMirrorVariant` (prototipo).
**Destinazione shadcn**: apertura, chiusura e focus in S24 (come Import); contenuto in S30: Button, Skeleton (al posto di `MirrorSkeleton`), Alert per l'errore, Card per le osservazioni, Badge per il verdetto. Il chip conserva il bordo luminoso (`ai-action-beam`, firma dell'app, regola 3).

### Apertura e chiusura

- Chip "How do I look?" (`.top-action--secondary ai-action`) accanto a Import (App.jsx:640). **Si rimonta a ogni cambio di vista** (`key={view}`) per ripetere l'animazione: foto, critica ed errore si perdono cambiando vista.
- Sparisce durante la manutenzione (App.jsx:631).
- Pannello sempre montato, visibile con `data-open` (mirror.css:17-22, 51); cresce dal chip con `usePopoverOrigin`; bottom sheet sotto 640px (mirror.css:377-389). Nessun gesto.
- Chiusura: X "Close", `mousedown` sullo sfondo, Escape (bolla, solo se aperto).
- Link diretto di prototipo: `?mirrorVariant=` (solo in sviluppo, `useMirrorVariant`, mirror.jsx:188-190): rende il pannello raggiungibile senza foto. Da conservare finché esiste `src/prototypes/mirror`.

### Tastiera e focus

Come Import: focus sulla X all'apertura, nessuna trappola, nessun ritorno sul chip.

### Stati

Vuoto (dropzone "What do you think of my outfit?"), foto scelta, caricamento (righe di stato che avanzano ogni 1,6 s e si fermano sull'ultima, scheletro), errore, critica (verdetto, giudizio, "What's working", "Room to improve" con rimedi `replace`/`add`/`remove`/`none`).

### ARIA

Chip `aria-label="How do I look?"`, raggio decorativo `aria-hidden`. Pannello `section role="dialog" aria-modal="true" aria-labelledby="mirror-title"`. Area risultato `aria-busy`. Riga di stato `aria-live="polite"` (mirror.jsx:299). Scheletro `aria-hidden`.

### Messaggi

| Testo | Ruolo | Tipo | Dove |
| --- | --- | --- | --- |
| Righe di stato (`MIRROR_STATUS_LINES`) | live polite | P (finché dura) | mirror.jsx:26-41, 297-307 |
| Errore della critica (classe `status error`, come `PageStatus`) | nessuno | P (occupa l'area del risultato fino a una nuova foto o a un nuovo tentativo) | mirror.jsx:295 |
| Verdetto ("Clean fit", "N things to adjust") e contenuto della critica | — | P | mirror.jsx:161-164, 313-345 |
| "Nothing in your wardrobe swaps in cleanly for this one." | — | P | mirror.jsx:125-131 |

---

## 10. PageStatus

File: `src/components/PageStatus.jsx` (1-31). Classi in `src/styles.css:1001-1010` (`.status`, `.status.error`, `.status.empty`). Step S13.
**Destinazione shadcn**: Spinner + testo per il caricamento, Alert (destructive) per l'errore, testo semplice o il componente Empty (se disponibile nella CLI) per i vuoti. Resta un solo elemento per volta.

- Priorità: errore > caricamento > vuoto > vuoto per filtro (PageStatus.jsx:26-29). Testo di caricamento "Loading {noun}" **senza puntini** (il commento dice "Loading {noun}…").
- Nessun ruolo ARIA, nessuna regione live: il cambio di stato non è annunciato.
- Utilizzatori: App.jsx:658-664 (pagina in attesa dell'archivio e **messaggio di manutenzione**: "È in corso un’operazione sull’archivio: il guardaroba torna disponibile appena finisce. Dettagli in Settings › Archive."), App.jsx:712-718 (Wardrobe), inspo.jsx:469, outfits.jsx:664, overview-pieces.jsx:196. Mirror riusa la classe `status error` senza il componente (mirror.jsx:295).
- Tutti i messaggi sono **P**.

---

## 11. TransferProgress

File: `src/transfer-progress.jsx` (1-38). Classi `.r2-transfer` in `src/cloudflare-r2-storage.css:80-82`. Step S13.
**Destinazione shadcn**: Progress (indeterminato quando non c'è un totale, in scansione o in sostituzione) + la riga di testo; la regione live resta.

- `<progress>` con `aria-label` e `aria-valuetext` = riga di `formatTransfer` (transfer-progress.jsx:31-33).
- Regione `sr-only` `role="status"` `aria-live="polite"` che annuncia solo ogni 10% e i cambi di fase, mai a ogni poll (transfer-progress.jsx:19-27, 35). Da conservare esattamente.
- Utilizzatori: R2 (cloudflare-r2-storage.jsx:493, 528-529). `local-backup.jsx:146-156` ha un proprio `Progress` con le stesse classi ma senza regione live.

---

## 12. Riepiloghi trasversali

### Link diretti

| URL | Effetto | Consumo | Dove |
| --- | --- | --- | --- |
| `?googleDrive=<esito ammesso>` | Apre Settings › Cloud backup (provider: quello calcolato, non necessariamente Drive) | Tolto con `history.replaceState` | App.jsx:162-176 |
| `?settings=archive[&provider=r2\|drive]` | Apre Settings › Cloud backup sul provider indicato (dal pannello di controllo desktop) | Toglie `settings` e `provider` | App.jsx:178-191 |
| `?mirrorVariant=<chiave>` | Solo sviluppo: variante di prototipo del Mirror | Non consumato | mirror.jsx:188-190 |

Gli effetti girano una volta al montaggio di `App`; vanno conservati quando S11/S12 spostano la shell.

### Chiavi di `sessionStorage`

| Chiave | Scritta da | Letta da | Effetto dopo il ricaricamento | Rimossa da |
| --- | --- | --- | --- | --- |
| `wardrobe:r2-settings-resume` (`R2_SETTINGS_RESUME_KEY`, cloudflare-r2-storage.js:19), valore `{ "verify": bool }` | controller R2 dopo un salvataggio che riavvia Vite (cloudflare-r2-storage.js:368) | `readR2Resume` nell'inizializzazione di `pickedProvider` (settings-modal.jsx:69) e nella creazione del controller (cloudflare-r2-storage.js:272-279) | Settings › Cloud backup › R2, con test di connessione se `verify` | `App`, in un effetto (App.jsx:196-203) |
| `open-wardrobe-provider-switched-v1` (`SWITCHED_KEY`, onboarding.jsx:13), valore id del provider | `KeysStep` da Settings (onboarding.jsx:281), `ProviderSwitcher` (onboarding.jsx:576) | `App` (App.jsx:208), `ProviderSwitcher` nello stato iniziale (onboarding.jsx:556-564) | Settings › AI con "Now using …" | `ProviderSwitcher` alla lettura; `KeysStep`/`ProviderSwitcher` su errore o con il server autonomo |
| `open-wardrobe-onboarding-resume-v1` (`RESUME_KEY`, onboarding.jsx:9), valore `"1"` | `KeysStep` nella procedura (onboarding.jsx:282) | `App` (App.jsx:213) | Riapre la procedura | Montaggio di `Onboarding` (onboarding.jsx:729-731); `KeysStep` su errore |
| `open-wardrobe-onboarding-dismissed-v1` (`DISMISS_KEY`) | nessuno | nessuno | — | — (residuo: la chiusura è `onboardingDismissed` sul server) |

**Ordine da preservare**: la chiave di ripresa R2 viene letta durante il primo render di `SettingsModal` (inizializzatore di `useState` e creazione del controller) *prima* che l'effetto di `App` la cancelli. Se in S14 i controller o il componente cambiano posto, la lettura deve restare nel render o comunque precedere la rimozione.

### Manutenzione dell'archivio

| Dove | Effetto |
| --- | --- |
| App.jsx:93, 115-116, 526-529 | `archiveMaintenanceActive` blocca `archiveReady` e azzera l'errore |
| App.jsx:631 | Nasconde Import e Mirror (`.top-actions`) |
| App.jsx:657-664 | `PageStatus` col messaggio di manutenzione al posto della pagina |
| App.jsx:642 | L'ingranaggio resta: i Settings sono raggiungibili |
| settings-modal.jsx:48-62 | Somma di Drive, R2, import locale (quest'ultimo solo con la scheda Local visibile) |
| google-drive-storage.jsx:222, 229, 291, 296-303 | Controlli bloccati, "Operazione in corso", errore di manutenzione |
| cloudflare-r2-storage.jsx:213, 448 | Avviso, azioni di backup bloccate |
| local-backup.jsx:93-97, 376, 380; blocco `archive_maintenance` 140 | Export e caricamento bloccati con spiegazione |

### Desktop (`managed`, `409 managed_by_desktop`)

| Superficie | Come lo sa | Resa | Dove |
| --- | --- | --- | --- |
| Settings › AI | `GET /api/setup/providers` → `managed` | Provider in sola lettura, niente chiavi, nota | onboarding.jsx:26-34, 548-549, 651, 690 |
| Procedura | idem | Passo provider in sola lettura, niente passo chiavi | onboarding.jsx:223-254, 726-727 |
| Settings › Cloud backup › Drive non configurato | idem | Istruzioni del pannello di controllo | settings-modal.jsx:64, 213-218 |
| Settings › Cloud backup › R2 | `config.managed`; errore `managed_by_desktop` | Campi in sola lettura, nota; test attivo | cloudflare-r2-storage.jsx:90-91, 197-201; cloudflare-r2-storage.js:42 |
| Settings › Local backup | `status.managed`; errore `managed_by_desktop` | Testo al posto delle schede | local-backup.jsx:431-436; local-backup.js:55 |

Tutti questi stati restano in pagina (S15–S17).

### Dipendenze CSS incrociate

Le classi condivise vivono nel file di un altro step. Uno step parallelo della Fase 3 che "rimuove le regole del proprio `.css` non più usate" (regola 6) può rompere un altro pannello:

| Classe | Definita in | Usata anche da |
| --- | --- | --- |
| `drive-success`, `drive-alert`, `drive-hint` | google-drive-storage.css, cloudflare-r2-storage.css | local-backup.jsx, cloudflare-r2-storage.jsx |
| `drive-working`, `drive-spinner`, `drive-preview`, `drive-section-heading`, `drive-settings`, `drive-confirm`, `drive-dot`, `drive-backup`, `drive-last-backup` | google-drive-storage.css | local-backup.jsx, cloudflare-r2-storage.jsx |
| `r2-transfer`, `r2-transfer__line` | cloudflare-r2-storage.css | transfer-progress.jsx (S13), local-backup.jsx |
| `r2-confirm-check` | cloudflare-r2-storage.css | local-backup.jsx |
| `r2-badge` | cloudflare-r2-storage.css | settings-modal.jsx (badge Drive) |
| `link-button` | cloudflare-r2-storage.css | google-drive-storage.jsx:408 |
| `onboarding-overlay`, `onboarding-entry`, `onboarding`, `onboarding-eyebrow` | onboarding.css | settings-modal.jsx |
| `sr-only` | **solo** suggestions.css | transfer-progress.jsx, google-drive-storage.jsx, cloudflare-r2-storage.jsx |
| `status`, `status.error`, `status.empty` | styles.css | PageStatus, mirror.jsx |

---

## 13. Punti critici per gli step successivi

1. **Settings non è davvero "sempre montato"** (S11, S14): sta dentro l'elemento con `key={archiveGeneration}` (App.jsx:615) e si rimonta a ogni cambio di archivio, con i controller Drive e R2. Il piano dice che "Settings resta raggiungibile" e che i controller "girano anche a finestra chiusa": vero, ma con un riavvio a ogni generazione. Se S11 sposta il provider della sidebar fuori dall'elemento con la chiave, va deciso se spostare anche `SettingsModal` (cambierebbe il comportamento) o lasciarlo dov'è.
2. **Chiusura asincrona con due logiche diverse** (S14): Drive abbandona un'azione in corso e consente; R2 rifiuta senza messaggio se un'azione è in corso con un'anteprima aperta. Escape chiude senza animazione (`onClose` diretto), X e overlay con l'uscita da 160 ms, il gesto con `onClose` diretto. Il gesto si disattiva solo con un'anteprima Drive. Un Dialog di Base UI deve poter rimandare la chiusura (`onOpenChange` controllato con promessa) su tutte e quattro le strade.
3. **Escape in cattura con `stopImmediatePropagation`** (S14, S20): se un componente interno (per esempio una Select o un AlertDialog annidati) gestisce Escape, deve chiamare `preventDefault`, altrimenti chiude tutto il Settings.
4. **La procedura guidata non si chiude con Escape** e non ha focus gestito (S19): va deciso se la parità significa "anche dopo nessun Escape" o se è una correzione da annotare. Ogni chiusura, compreso il trascinamento, è permanente (`onboardingDismissed`).
5. **Ordine lettura/rimozione della chiave di ripresa R2** (S14): vedi §12.
6. **Ritorno da OAuth Google con R2 attivo** mostra R2, non Drive (§4): comportamento attuale, da preservare o annotare.
7. **Classi CSS condivise tra step paralleli** (S13, S15–S17): vedi la tabella in §12. `.sr-only` è definita solo in `suggestions.css` e funziona perché quel file è caricato altrove; con la regola 6 (ogni step pulisce il proprio CSS) e con S33/S34 c'è rischio di rottura. Proposta: S13 o S08 portano `.sr-only` e le classi `drive-*`/`r2-*` condivise in un posto comune (o le sostituiscono con utility Tailwind `sr-only`) prima che partano S15–S17.
8. **`data-slot="r2-backup"`** (cloudflare-r2-storage.jsx:453) collide con l'attributo che shadcn usa per riconoscere i propri componenti; se S07 ripiega sul reset applicato ai soli `[data-slot]`, questo slot verrebbe resettato.
9. **ARIA da correggere senza cambiare testi**: `role="alertdialog"` in linea senza focus (R2, §5); TEST/PROD con `radiogroup` + `aria-pressed` (§3); selettori provider (AI e procedura) con `role="radio"` ma senza frecce; badge Gemini T/P nella scheda AI solo `aria-hidden` + `title`; `PageStatus` senza regione live; `Progress` del backup locale senza regione live.
10. **Messaggi duplicati o mai mostrati** (S25): `actionError` di R2 compare due volte (modulo e slot, §5); `archiveNotice: "disabled"` non viene mai mostrato.
11. **Messaggi "completato" derivati dallo stato del server** (Drive e R2 ripristino completato, migrazione completata): oggi persistono finché il server li riporta. Come toast vanno emessi solo al passaggio di stato, altrimenti si ripetono a ogni apertura o rimontaggio (punto 1).
12. **Componenti mancanti nel set di S09**: Collapsible (`PhotoGuideCard`), Slider ("Cleanup strength" dell'import); valutare anche Empty per `PageStatus`.
13. **Import e Mirror** (S24): pannelli sempre montati con visibilità CSS, focus iniziale sulla X ma niente trappola né ritorno sul chip, chiusura con `mousedown` (non `pointerdown`), bottom sheet sotto 640px e non 860px, nessun gesto. Mirror si rimonta a ogni cambio di vista e perde la critica. Import ascolta trascinamento e incolla su `window` anche con altri pannelli aperti.
14. **Lingue miste**: le parti in italiano hanno `lang="it"` (Drive, R2, Local, provider, scorciatoia R2 della procedura), il resto è inglese. Le sostituzioni devono conservare gli attributi `lang`.

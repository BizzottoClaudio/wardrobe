# Baseline visiva della migrazione a shadcn/ui

Schermate dell'app web **prima** della migrazione (step S04 di [shadcn-migration-plan.md](../../shadcn-migration-plan.md)), branch `feat/shadcn-migration` a `3361956`, catturate il 2026-12-20 con Chromium headless (Playwright 1.66) su `npm run dev`. Ogni step confronta le proprie schermate con queste (regola comune 9).

- `desktop-*.png`: viewport 1280×800, scala 1.
- `phone-*.png`: viewport 390×844, `isMobile` e `hasTouch`, scala 1.
- Solo l'area visibile (niente pagina intera); animazioni lasciate attive, scatto 1,2–1,8 s dopo l'ultima azione.

## Dati usati

La cartella `data/` del clone era vuota (`library.json` = `[]`, nessun outfit, pin o cheat sheet), quindi sono stati usati due server:

| Suffisso | Server | Dati |
| --- | --- | --- |
| `-empty` | `npm run dev` su `data/` | archivio vuoto reale: stati vuoti |
| tutti gli altri | `npm run dev` con `WARDROBE_DATA_DIR` su una cartella temporanea | archivio sintetico di `seed-demo-data.mjs`: 9 capi (sagome piatte a tinta unita, niente foto reali) e 2 outfit, senza foto con modella |

In entrambi i casi `.env` era quello del clone: provider OpenRouter, nessuna foto di riferimento, quindi l'import mostra **Setup required** e il bottone primario non è "Import"/"Add Inspo". Nessuna chiave è visibile nelle schermate.

## Superfici catturate (31 per dispositivo)

| File (`desktop-` / `phone-`) | Superficie |
| --- | --- |
| `wardrobe` | Wardrobe con capi, pillole di categoria, hot card |
| `wardrobe-empty` | Wardrobe vuoto |
| `wardrobe-filter-tops` | Wardrobe filtrato su "Tops" |
| `item-viewer` | item aperto (`ItemViewer` in `ViewerPanel`: drawer su desktop, bottom sheet su telefono) |
| `item-viewer-more-actions` | menu "More actions" dell'item |
| `item-viewer-add-variant` | foglio "Add a way to wear it" |
| `item-viewer-colors` | riga Colors espansa (`ColorControl`) |
| `color-quiz` | quiz del profilo colore (hot card "My colours") |
| `declutter` | pannello Declutter (hot card) |
| `import-setup-required` | popover di Import nello stato "Import needs attention" |
| `mirror` | popover "How do I look?" (Mirror) |
| `overview-outfits` / `overview-outfits-empty` | Overview › Outfits, con outfit e vuota |
| `outfit-viewer` | scheda di un outfit |
| `outfit-new` | costruzione di un nuovo outfit (`PiecePicker`) |
| `suggest-outfit` | pannello "Suggest outfits" |
| `overview-cheat-sheets-empty` | Overview › Cheat sheets vuota |
| `cheat-sheet-new` | editor "New cheat sheet" |
| `overview-pieces` / `overview-pieces-empty` | Overview › Pieces, con capi e vuota |
| `overview-pieces-selection` | Pieces con 2 capi selezionati (barra di selezione; su telefono il cassetto) |
| `inspo-empty` / `inspo-sources-empty` | Inspo vuota, schede All e Sources |
| `settings-ai` | Settings › AI |
| `settings-cloud-backup-drive` | Settings › Cloud backup › Google Drive (non configurato) |
| `settings-cloud-backup-r2` | Settings › Cloud backup › Cloudflare R2 (non configurato) |
| `settings-local-backup` | Settings › Local backup |
| `onboarding-welcome` | procedura guidata, benvenuto |
| `onboarding-provider` | procedura guidata, scelta del provider |
| `onboarding-keys` | procedura guidata, chiave del provider |
| `onboarding-photos` | procedura guidata, foto di riferimento |

La procedura guidata è stata aperta impostando in `sessionStorage` la chiave `open-wardrobe-onboarding-resume-v1` = `1` prima del caricamento.

## Superfici non catturate

Richiedono dati, chiavi o azioni che scrivono nell'archivio, oppure una gesture o un tempo preciso:

- **Import** nello stato pronto (chip "Import", trascinamento, coda, revisione di cutout e foto con modella) e **Add Inspo** (importer di Inspo): servono un provider configurato e `data/model-reference.png`; la revisione richiede un job di import reale.
- **Procedura guidata, ultimo passo** (`done`): "Continue" resta disabilitato finché non si carica la foto a figura intera.
- **Inspo con pin** e scheda di un pin (`PinViewer`), wishlist: nessun pin nei dati.
- **Cheat sheet salvato** (raccolta piena, editor in modifica, impaginazione): nessun cheat sheet nei dati; crearne uno scrive nell'archivio.
- **Suggerimenti generati** (mazzo di carte, `useDeckGesture`) e generazione di foto con modella (stati in corso, errore, popover di `ModelPhotoControls`): chiamate AI a pagamento.
- **Mirror con risultato**: richiede una foto e una chiamata AI.
- **Declutter sbloccato** (candidati da togliere, capi messi da parte): servono 14 giorni di "Wore it".
- **Finestra di conferma** (`ConfirmDialog`, per es. "Delete from wardrobe"), rinomina con `EditableTitle`, `TagEditor` in modifica: confermare scriverebbe; si aprono dalle schermate già catturate.
- **Settings con provider configurati**: Google Drive collegato o in sincronizzazione, R2 configurato, test di connessione, anteprime di ripristino, import di un backup locale (anteprima, conferma, `recovery_required`), sola lettura `409 managed_by_desktop` dell'app desktop, TEST/PROD e badge di Gemini.
- **Manutenzione dell'archivio** (avviso al posto del guardaroba, azioni nascoste), **errore di caricamento**, **offline**.
- **Stati intermedi delle animazioni** (card → pannello, chip → pannello, trascinamento del bottom sheet), barra compatta di `MobileCompactBar` dopo lo scorrimento, menu delle categorie su telefono.
- **Link diretti** `?googleDrive=…` e `?settings=archive&provider=r2`: portano alle stesse schermate di Settings già catturate, con un messaggio di esito che richiede un flusso OAuth reale.

## Rifare le schermate

Script in questa cartella. `seed-demo-data.mjs` usa `sharp` del progetto; `capture.mjs` richiede `playwright`, che non sta nel `package.json`: installarlo in una cartella temporanea (`npm i playwright`, e `npx playwright install chromium` oppure `CHROME_PATH`) e copiarvi `capture.mjs` prima di lanciarlo.

```bash
node docs/screenshots/shadcn-baseline/seed-demo-data.mjs <cartella-demo-vuota>
npm run dev -- --port 5191 --strictPort                              # archivio vuoto (data/)
WARDROBE_DATA_DIR=<cartella-demo> npx vite --port 5192 --strictPort  # archivio demo
node capture.mjs <cartella-uscita> [regex-superfici]                 # DEMO_URL, EMPTY_URL, CHROME_PATH opzionali
```

`capture.mjs` non conferma, non salva e non genera nulla. Fermare i due server alla fine.

## Confronto A/B di Preflight (S07)

`preflight-ab.mjs` apre le stesse superfici di `capture.mjs` sugli stessi due server e, sullo stesso DOM, confronta stile calcolato, box e pixel di ogni elemento con e senza Preflight e `src/legacy-compat.css`. Va copiato accanto a `playwright` come `capture.mjs`; serve agli step che spostano una radice `legacy-ui` (S11, S21, finestre in portale).

```bash
CAPTURE=<repo>/docs/screenshots/shadcn-baseline/capture.mjs node preflight-ab.mjs <cartella-uscita> [regex-superfici]
```

Esito atteso: `inside .legacy-ui 0, outside it 0`; le differenze su `body`/`#root` sono normali (non hanno contenuto). `CONTROL=1` non scambia nulla e misura il rumore del metodo. Le altre variabili (`EXTRA`, `DEVICES`, `ALLPROPS`, `MODE=inject`…) sono descritte in testa allo script.

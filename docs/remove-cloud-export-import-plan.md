# Via il cloud, export e import locali

Piano del 2026-12-30, scritto su `main` a `5427f5f`. Sostituisce il piano "Via il cloud, backup completo in una cartella sul Desktop" del 29 dicembre. Rivisto in due giri da un agente avversario (Opus 5.6, effort high); le obiezioni accolte sono già nel testo. Stato: **da approvare**, nessun codice scritto.

## Richiesta

1. Togliere tutto ciò che riguarda Cloudflare e Google Drive.
2. Al loro posto, esportare tutto il "db": foto originali, foto generate, outfit, cheat sheet, con i tag modificati dall'utente.
3. Altri export: solo le foto originali, solo le foto modificate o generate.
4. Importare quello che si è esportato.

## Stato di partenza

- **La rimozione del cloud non è mai iniziata**: esisteva solo il piano.
- **I punti 2 e 4 esistono già per l'export completo** ([local-backup-operations.md](local-backup-operations.md)): zip con cataloghi, immagini, originali e foto di riferimento; import transazionale con anteprima, copia dell'archivio precedente e recupero dopo un crash. I tag modificati stanno in `library.json` e `outfits.json`, quindi ci sono. **Non si riscrive**: si ripulisce dal cloud e si estende.
- **È nuovo il punto 3**, con il relativo import.
- **Le foto originali si conservano solo dai capi importati dopo l'8 ottobre 2026** (`5ac256f`, `a0b1b98`). Per quelli precedenti l'app non le ha salvate e non si possono recuperare. Le varianti create da una foto ne hanno però una copia dentro `library.json`, in base64 (`variants[].imageDataUrl`): l'export degli originali la estrae.

## Decisioni

| # | Decisione | Motivo |
| --- | --- | --- |
| D1 | Tre export: **Tutto**, **Solo foto originali**, **Solo foto generate e modificate**. Un solo formato zip, una sola route, un solo comando, un parametro `content` | Si riusano cattura, scrittura, verifica e interfaccia esistenti |
| D2 | La divisione dipende **solo dal percorso** ed è completa: ogni immagine sta in uno e un solo gruppo (tabella sotto) | Nessuna euristica sui cataloghi, nessuna foto dimenticata |
| D3 | L'export completo **non cambia di un byte** (manifest versione 1). Quello di sole foto ha manifest **versione 2** con un campo in più, `content` | I backup già fatti e quelli nuovi completi restano leggibili ovunque. Una versione vecchia dell'app davanti a uno zip di sole foto risponde già "creato da una versione più recente" |
| D4 | Dentro lo zip le foto tengono il percorso dell'archivio (`data/originals/<sha256>.jpg`, `data/imported/<id>-garment.png`) | È ciò che permette di rimetterle al loro posto. Nomi leggibili vorrebbero una tabella di corrispondenza, gestione dei duplicati e dei caratteri vietati su Windows |
| D5 | L'import di un export completo **sostituisce** l'archivio, come oggi. L'import di sole foto **lavora foto per foto**: aggiunge le mancanti, sostituisce le diverse conservando la versione di prima, non tocca capi, outfit e tag | Un file di sole foto non contiene i capi: sostituire vorrebbe dire svuotare il guardaroba. Lavorare foto per foto permette anche di riparare un archivio a cui mancano delle immagini, cosa che lo scambio completo rifiuta |
| D6 | Una foto che nessun capo, outfit o altro record cita **non si importa**; l'anteprima dice quante sono | Finirebbe nell'archivio senza comparire da nessuna parte. Per creare capi nuovi dagli originali si estrae lo zip e si usa *Importa capi*, che c'è già |
| D7 | Le chiavi API restano dove sono oggi: cifrate con passphrase, solo da app desktop e riga di comando, mai dal browser. Nell'app desktop l'export completo le propone già spuntate e la finestra di salvataggio parte dal Desktop | Copre la richiesta del 29 dicembre ("chiavi comprese, su una cartellina su desktop") senza scrivere una route nuova |
| D8 | I backup vecchi che contengono impostazioni cloud **si importano ancora**: quelle voci si accettano e si scartano | Oggi una chiave sconosciuta fa rifiutare tutto il file |
| D9 | La cartella di coordinamento passa da `<data>/.google-drive/archive-coordination/` a `<data>/.archive-control/`, senza migrazione | Il contenuto è effimero (lock, lease, stato di manutenzione) |
| D10 | Le cartelle `.google-drive/` e `.cloudflare-r2/` si cancellano all'avvio. Unica eccezione: un ripristino cloud interrotto. In quel caso non si cancella nulla e il server non parte, spiegando perché | Contengono un token OAuth. Ma con un ripristino a metà contengono anche l'unica copia dei dati di prima |

### Quale foto in quale export

| Percorso | Originali | Generate e modificate |
| --- | :---: | :---: |
| `originals/**` (foto caricate, byte per byte) | ✓ | |
| `model-reference.*`, `model-reference-face.*` (foto di riferimento dell'utente) | ✓ | |
| Foto in base64 dentro `library.json` | ✓, come `originals/<sha256>.<ext>` | |
| `imported/**` (scontorni, foto indossate, riferimenti ridimensionati) | | ✓ |
| `outfits-assets/**`, `outfit-images/**`, `cheat-sheets-assets/**`, `inspo-assets/**`, `wishlist-assets/**` | | ✓ |

I file `cheat-sheets-assets/original-*.png` sono il disegno piatto generato dall'app, non una foto dell'utente: vanno tra le generate.

Restano fuori da ogni export, come oggi: import in revisione (`jobs/`), cache, impostazioni legate alla macchina.

## Prima di iniziare: mettere al sicuro i dati

Con la versione **attuale**, su ogni installazione:

1. Esportare un backup completo e tenerlo fuori dalla cartella dei dati.
2. Se una copia più recente sta solo su Drive o su R2, ripristinarla in locale. Dopo la rimozione l'app non saprà più leggerla.
3. Se c'è un ripristino cloud a metà, completarlo.

Dopo l'aggiornamento, su ogni installazione:

1. Togliere le righe `GOOGLE_DRIVE_*` e `CLOUDFLARE_R2_*` dal file `.env`. L'app le ignora ma non modifica il file da sola.
2. Cancellare `.google-drive` e `.cloudflare-r2` dalle vecchie cartelle `*.before-import-*`, se ce ne sono: possono contenere un token.
3. Revocare l'accesso dell'app nelle impostazioni dell'account Google e cancellare il token API nella dashboard Cloudflare. I file già sul cloud non vengono toccati.

## Fasi

Un ramo solo, `feat/local-export-import`, da `main`. Ogni fase è un commit con `npm run check:local` verde. Alla fine lo stesso controllo va eseguito anche su Windows (`gh workflow run ci.yml` e `desktop.yml`), perché si toccano percorsi, processi e app desktop.

L'ordine è obbligato: F1 prima di F2 (altrimenti si perde la protezione dei file privati), F3 in un colpo solo (Node e Rust condividono le stesse fixture), F5 prima di F6.

### F1. Staccare il codice condiviso dal cloud

Nessun cambio di comportamento.

1. **Nuovo plugin `wardrobe-archive-guard`** (`scripts/archive-guard-api.mjs`, `enforce: "pre"`, primo in `api-plugins.mjs`). Oggi queste due protezioni le monta il plugin di Google Drive (`google-drive-api.mjs:339-342, 513-514`):
   - il blocco dell'accesso HTTP ai file privati: `createPrivateFileGuard` si sposta in `scripts/private-file-guard.mjs`, con `hasPrivateControlPathComponent` da `google-drive-private-path.mjs`, e con il controllo che durante `vite build` rifiuta dati privati sotto `public/`;
   - `createArchiveAdmissionMiddleware`, che ferma le scritture durante uno scambio di archivio.

   Il recupero all'avvio (`ensureArchiveRecovered`) resta nel plugin Drive fino a F2: se il guard lo eseguisse prima che Drive abbia registrato il suo, un journal Drive bloccherebbe invece di recuperare.
2. **Funzioni da spostare**:

   | Funzione | Da | A |
   | --- | --- | --- |
   | `isSemanticallyEmpty` | `google-drive-sync.mjs` | `archive-store.mjs` |
   | `contentFingerprint` | `cloudflare-r2-layout.mjs` | `archive-store.mjs` |
   | `isRemoteHostname` | `src/google-drive-storage.js` | `src/remote-host.js` |
   | `formatTransfer` | `src/cloudflare-r2-storage.js` | `src/transfer-progress.jsx` |

3. **Test**:
   - `test/helpers/r2-archive-fixture.mjs` diventa `archive-fixture.mjs`;
   - `manualClock` esce da `r2-sync-harness.mjs`;
   - `test/local-backup-restore-crash.test.mjs` e `test/helpers/local-backup-restore-child.mjs` si **riscrivono** senza R2. Sono l'unica copertura dei crash durante lo scambio: non vanno cancellati.
4. **Backup di riferimento**: con il codice attuale si genera `test/fixtures/legacy-backup-with-cloud.zip`, con impostazioni e segreti finti dei tre gruppi e passphrase nota. Va fatto ora: dopo F2 non si può più produrre.

### F2. Server e riga di comando senza cloud

1. **Si cancellano**: `scripts/google-drive-*.mjs`, `scripts/cloudflare-r2-*.mjs`, `scripts/archive-restore.mjs`, `scripts/r2-spike.mjs`, il comando `r2-export` in `server.mjs`, la dipendenza `@aws-sdk/client-s3`. `shared/cloudflare-r2-config.mjs` resta fino a F4 perché lo importano il Rust, l'interfaccia web e il pannello desktop.
2. **`api-plugins.mjs`**: escono i tre plugin cloud e l'opzione `sync`. Il recupero all'avvio passa al guard.
3. **`archive-coordinator.mjs`**:
   - `controlPaths` punta a `.archive-control/` (D9). Da allineare: l'elenco delle cartelle private del guard, `vite.config.mjs` (deny e watch), `.gitignore`, `storage.rs` (`drive_in_use`), i test che citano `archive-coordination`;
   - escono `setArchiveRecovery`, `onArchiveWritten` con l'opzione `notify`, le eccezioni Drive e R2 dell'admission;
   - `registerArchiveRecovery` resta, con ordine `["legacy-cloud", "local-backup"]`.
4. **Pulizia delle cartelle cloud** (nuovo `scripts/legacy-cloud-cleanup.mjs`, registrato come `legacy-cloud`, quindi vale anche per `bulk-import`). Una sola funzione, `cloudRestorePending(dataDir)`, è vera se esiste `.google-drive/restore/restore-journal.json` o `.cloudflare-r2/restore/restore-journal.json`, oppure se `.google-drive/sync-state.json` ha `restoreAuthorization.active`:
   - **se è vera** non si cancella nulla e la recovery fallisce con `legacy_cloud_restore_pending`. Il server **non parte** (gli errori di recovery risalgono da `configResolved`) e scrive: "C'è un ripristino cloud interrotto: completalo con la versione precedente di Wardrobe, poi aggiorna". Va verificato che il pannello desktop mostri questo testo;
   - **altrimenti** le due cartelle si cancellano direttamente, senza rinominarle. Un errore finisce nel log e non blocca: al prossimo avvio la cartella c'è ancora, con lo stesso nome già protetto, e si riprova;
   - `data-import.mjs` non passa dalla recovery e sposta l'intera cartella dati in `…before-import-…`. Cancella le due cartelle cloud anche lì, ma **solo se `cloudRestorePending` è falsa**; altrimenti le lascia e aggiunge un avviso;
   - il guard e il deny di Vite continuano a coprire i due nomi.
5. **`local-backup-restore.mjs`, `local-backup-api.mjs`, `local-backup-format.mjs`**: escono `syncState`, `r2RestorePending`, pausa e ripresa di R2 e i codici `drive_sync_active`, `drive_sync_unreadable`, `sync_restore_pending`. Restano lease, manutenzione, journal, token dell'anteprima, copia precedente, `import_jobs_pending`, `recovery_required`.
6. **Codice che serviva solo al cloud**: il formato di journal Drive in `archive-transaction.mjs`, il parametro `minimumGeneration`, il meccanismo `removed` di `env-file.mjs` e di `reloadEnvFile`.
7. **Test**: si cancellano `test/google-drive-*`, `test/cloudflare-r2-*`, `test/archive-store-r2.test.mjs` e gli helper S3. Prima di cancellare `google-drive-feature04.test.mjs` si sposta in un test del backup locale il caso di `provenanceGeneration` (righe 1530, 1623-1638): è l'unica copertura degli import in revisione dopo un cambio di generazione. Nuovi test per la pulizia: journal presente, cartelle rimosse, rimozione fallita, token tolto dalla copia `before-import`.

### F3. Impostazioni e Rust

Un solo commit: Node e Rust leggono le stesse fixture.

1. **`shared/portable-settings.mjs`**: resta il gruppo `ai`. Nuovo elenco `RETIRED_SETTING_KEYS` con tutte le `GOOGLE_DRIVE_*` e `CLOUDFLARE_R2_*`.
2. **Accettate e scartate** (D8) in tutti i punti che oggi rifiutano: `validateSettingsHalf` (manifest), `invalidSecretValues` in `local-backup-secrets.mjs`, `loadConfig` in `local-backup-import.mjs`, `SETTINGS_GROUP` in `local-backup-recovery.mjs`. Non si esportano mai e non compaiono nell'anteprima, né come errori né tra i nomi dei segreti: un backup con soli segreti cloud non deve chiedere la passphrase.
3. **Rust**: escono i rami Drive e R2 da `backup.rs`, `config.rs`, `secrets.rs`, `sidecar.rs`, `commands.rs`, `lib.rs`, `windows.rs`, `build.rs`, con permessi e pagine di aiuto. Un `config.json` vecchio deve ancora caricarsi: test dedicato. All'avvio si cancellano dal portachiavi i tre segreti cloud, ignorando "non trovato".
4. **Test con il backup di riferimento di F1**: si importa da riga di comando, web e desktop; dati e impostazioni AI entrano, il resto si ignora.

### F4. Interfaccia senza cloud

1. **Web**:
   - `settings-modal.jsx`: restano tre schede: **AI**, **Esporta e importa** (l'attuale "Local backup") e **Appearance**, che non cambia;
   - si cancellano `src/google-drive-storage.*`, `src/cloudflare-r2-storage.*`, `public/google-drive.svg`;
   - `App.jsx`: escono i parametri URL `googleDrive` e `provider=r2`, la ripresa R2, gli avvisi offline e il chip di attività;
   - `onboarding.jsx`: la scorciatoia diventa **"Ho già un backup"** e apre la nuova scheda; nell'app desktop rimanda al pannello di controllo;
   - `local-backup.js(x)`: escono i codici e i testi cloud. Un solo gruppo, quindi una sola casella "Impostazioni AI";
   - `showcase-entry.jsx`, `AppShell.jsx`, `PageStatus.jsx`, `transfer-progress.jsx`: esempi e commenti.
2. **CSS**: la scheda locale usa oggi classi definite nel CSS di Drive e R2 (`drive-actions`, `drive-alert`, `drive-hint`, `drive-preview`, `drive-preview__choices`, `drive-section-heading`, `drive-settings`, `drive-settings__intro`, `drive-spinner`, `drive-success`, `drive-working`, `r2-confirm-check`). Le loro regole si spostano in `local-backup.css` con prefisso `local-backup-`, e i nomi si aggiornano anche in `skins/neumorphic/backup.css`, `skins/neumorphic/shared-controls.css`, `settings-modal.css`, `legacy-compat.css`, insieme a `test/helpers/skin-ownership.mjs`. **Senza questo passo la scheda resta senza stile.**
3. **Desktop**: si cancellano `DriveSection.jsx`, `R2Section.jsx`, `CloudBackupCard.jsx` e i loro test; si ripuliscono `StatusSection`, `StorageSection`, `RemoteSection`, `UpdatesCard`, `App.jsx`, `api.js`, `validation.js`.
4. **Ora che nessuno li importa più** si cancellano `shared/cloudflare-r2-config.mjs` e `shared/fixtures/cloudflare-r2-validation.json`.

### F5. Export di sole foto

1. **Classificazione** (`local-backup-format.mjs`): `photoGroup(path)` restituisce `"originals"`, `"generated"` o `null` per i cataloghi, secondo la tabella sopra.
2. **Manifest**: con `content` diverso da `all` la versione è 2 e c'è il campo `content`. La validazione pretende che ogni percorso appartenga a quel gruppo e che `settings` sia `null`. Con `all` nulla cambia.
3. **`captureExport({ content })`** (`local-backup-export.mjs`):
   - validazione dell'archivio identica a oggi, poi il filtro **prima** di creare gli hard link;
   - per `originals`: legge `variants[].imageDataUrl` da `library.json`, decodifica solo `data:image/(png|jpeg|webp);base64`, ricava l'estensione dalla firma del file con la stessa funzione di `preserveOriginal` (altrimenti la stessa foto comparirebbe due volte), aggiunge `originals/<sha256>.<ext>` tenuto in memoria, senza duplicati e nell'ordine dell'inventario;
   - nessun file: errore `export_empty`, "Non ci sono foto di questo tipo. Le foto originali si conservano per i capi importati dall'8 ottobre 2026".
4. **Dove si sceglie** (default sempre `all`):
   - HTTP: `content` nel body di `export/check` e nella query di `export/download`. `settings` con sole foto risponde `invalid_request`;
   - CLI: `export-data --content originals|generated`, incompatibile con `--settings` e `--secrets`;
   - web: tre opzioni nella scheda di export, con la casella delle impostazioni visibile solo con "Tutto";
   - desktop: le stesse tre opzioni in `StorageSection.jsx`, un campo in più in `ExportOptions` e `export_data_args`. Per D7, con "Tutto" impostazioni e chiavi sono già spuntate e `pick_backup_destination` parte dal Desktop (`set_directory`). Finché manca la passphrase il pulsante è disattivato: accanto va scritto "Scegli una passphrase, oppure togli la spunta alle chiavi".
5. **Nomi dei file**: `wardrobe-backup-<ts>.zip`, `wardrobe-originals-<ts>.zip`, `wardrobe-generated-<ts>.zip`.
6. **Testi**: la scheda dice che gli import in revisione restano fuori e consiglia di copiare il file anche fuori da questo computer.
7. **Codici nuovi** (`export_empty`, `photos_nothing`, `photos_partial`, `legacy_cloud_restore_pending`): in `LOCAL_BACKUP_ERRORS`, in `src/local-backup.js` e in `backup_error_message` del Rust. Uno sconosciuto diventerebbe "errore interno".

### F6. Import di sole foto

Stesso pulsante e stessa route dell'import completo: il tipo si legge dal manifest. Non usa lo scambio dell'intero archivio (`runArchiveSwap`): i cataloghi non cambiano, quindi ogni foto è indipendente dalle altre e basta un rename atomico per ciascuna. Se l'operazione si interrompe, le foto già messe sono valide; ripetendo l'import si saltano e si finisce.

1. **Estrazione** (`extractBackup`): con `content` diverso da `all` non si pretende `library.json` e si salta `validateArchiveSnapshot`. Restano i controlli su percorsi, dimensioni e hash.
2. **`planPhotoMerge({ photos, local, cited })`** (nuovo `scripts/photo-merge.mjs`), funzione pura. Per ogni foto dello zip vale la prima riga che corrisponde:

   | Situazione | Esito |
   | --- | --- |
   | Già presente e identica | `same` |
   | Non citata da nessun record | `unlinked`, non si importa |
   | Assente in locale | `add` |
   | Presente ma diversa | `replace` |

   Le citate vengono da una nuova funzione in `archive-store.mjs` che unisce `visitMediaReferences` sui cataloghi e `originalsStillReferenced`, che conta anche gli import in revisione. `model-reference*` conta come citata, tranne quando in locale c'è già la stessa foto di riferimento con un'altra estensione: è una sola casella e l'app sceglierebbe comunque la vecchia, quindi si segna `unlinked`.

   Prima del piano: `library.json` assente o senza capi dà `photos_nothing`; un catalogo illeggibile dà `archive_invalid`, mai "foto scollegate".
3. **`applyPhotoMerge({ dataDir, incomingDir, expectedLocalFingerprint })`** (stesso file), dentro `withArchiveMaintenance`:
   1. rifiuta con `import_jobs_pending` se ci sono import in revisione, come l'import completo. Ogni import in revisione ricorda la generazione in cui è nato: dopo il passo 4 non si potrebbe più approvare, e gli scontorni già pagati andrebbero persi;
   2. rilegge l'archivio. Se l'impronta non è quella dell'anteprima, `local_changed_after_preview` senza aver toccato nulla: qualcuno potrebbe aver appena rigenerato una foto che si starebbe per sostituire. Un'anteprima senza impronta vale come diversa (`UNREADABLE_LOCAL`), non come "nessun controllo";
   3. ricalcola il piano e controlla lo spazio per le sole copie delle foto da sostituire, non per l'intero archivio come fa `assertPreconditions`;
   4. aumenta `archiveGeneration` nei due cataloghi di controllo, e solo quel campo. Durante la manutenzione le immagini non vengono servite, quindi nessun browser può conservare la versione vecchia sotto la generazione nuova. Non si riusa `transformRestoredArchive`: chiude la migrazione dei dati del browser, che qui non c'entra;
   5. per ogni `replace` **copia** la foto attuale in `<data>/.local-backup/replaced-photos-<ts>/<percorso>`, poi scrive su disco copie e `incoming/` con `syncTree`;
   6. per ogni `add` e `replace` fa un rename atomico da `incoming/` alla destinazione, con i tentativi di `renameRetryingRaw` per Windows.
4. **Errore a metà**: ci si ferma e si dice quante foto sono entrate, "Riprova con lo stesso file: quelle già aggiunte vengono saltate". Nessun rollback. Il codice è `photos_partial`, con i conteggi tra i dettagli ammessi nelle risposte (`SAFE_DETAILS`, `presentError`).
5. **Web** (`local-backup-restore.mjs`):
   - l'anteprima mostra aggiunte, sostituite, già presenti e scollegate. La conferma dice "Aggiungi N foto e sostituiscine M", non "sostituisci tutto l'archivio";
   - se `add + replace` è zero la decisione è `photos_nothing` e il pulsante è disattivato. Con il guardaroba vuoto il testo è "Questo file contiene solo foto: importa prima un export completo";
   - prima del primo rename il record della preparazione torna a `ready: null`: dopo un crash l'avvio successivo la scarta, invece di riproporre un'anteprima di file che non ci sono più tutti;
   - l'esito salvato (`normalizeImportResult`) guadagna `photos` con i quattro conteggi e la cartella delle foto sostituite.
6. **CLI e desktop** (`data-import.mjs`): il tipo si legge prima di `inspectTarget`. Con sole foto non si passa da `stageAndPlace`: si estrae in `<data>/.local-backup/`, sullo stesso volume delle foto (`createImportStaging` e la sua pulizia funzionano anche lì), e si chiama `applyPhotoMerge` dicendo esplicitamente che non c'è un'anteprima da confrontare. `--replace` non serve.
   - `withArchiveMaintenance` va chiamata con un `waitMs` finito (il default aspetta per sempre) e i suoi errori vanno tradotti in `archive_maintenance` o `recovery_required`: oggi `backupImportError` li farebbe diventare "errore interno";
   - Il JSON di uscita ha gli stessi campi di oggi, con `backup: null` e `photos` in più;
   - in Rust `photos` e il `content` di `backup-inspect` sono campi opzionali; il pannello mostra i conteggi e non chiede di sostituire l'archivio.

### F7. Documentazione

1. Si cancellano `docs/google-drive-*`, `docs/cloudflare-r2-*`, `docs/mobile-gdrive-integration.md` e gli screenshot della scheda cloud, con le voci in `docs/screenshots/**/{surfaces,serve,capture}.mjs`.
2. Si aggiornano i documenti in uso: `AGENTS.md`, `README.md`, `.env.example`, `desktop/README.md`, `docs/local-backup-operations.md`, `docs/local-backup-implementation.md`, `docs/tailscale-remote-access.md`, `docs/travel-suitcases-plan.md`. I diari di lavori conclusi (`*-feature-NN.md`, `shadcn-*`, `overview-*`, `neumorphic-*`, `desktop-app-plan.md`) restano come sono.
3. Nota di aggiornamento con i passi di "Prima di iniziare".

## Test di accettazione

1. **Export completo e ritorno**: archivio con capi, tag modificati, outfit, cheat sheet, originali e generate → export → cartella vuota → import. Inventario e hash identici, esclusi i due cataloghi di generazione. Da web e da CLI.
2. **Partizione**: originali più generate più cataloghi danno esattamente l'export completo, più le sole foto estratte dal base64.
3. **Compatibilità**: uno zip completo fatto prima della modifica si importa; uno fatto dopo ha manifest versione 1 e gli stessi campi.
4. **Import di foto**: mancante aggiunta, diversa sostituita con la vecchia conservata, identica ignorata, scollegata non importata, cataloghi identici byte per byte tranne il numero di generazione. Con un import in revisione l'operazione è rifiutata, e quell'import si può ancora approvare.
5. **Riparazione**: in un archivio mancano un originale e una foto generata; i due import, uno dopo l'altro e in qualsiasi ordine, lo rendono di nuovo valido.
6. **Anteprima vecchia**: anteprima di foto aperta, una foto rigenerata, conferma → `local_changed_after_preview`, la foto nuova resta.
7. **Crash** fra un rename e l'altro: ogni foto è quella vecchia o quella nuova, mai assente se prima c'era; il server riparte e ripetere l'import completa il lavoro.
8. **Ripristino cloud interrotto**: il server non parte e mostra il messaggio; `import-data` conserva le cartelle cloud nella copia precedente.
9. **Sicurezza**: nessun segreto nelle risposte HTTP; `.google-drive`, `.cloudflare-r2`, `.archive-control` e `.local-backup` non raggiungibili via HTTP, anche in sviluppo.
10. **Rimozione completa**: `git grep -ilE 'cloudflare|google.?drive|\br2\b'` elenca solo le chiavi ritirate, la pulizia delle cartelle e del portachiavi, il guard, il deny di Vite, `.gitignore`, i loro test, la nota di aggiornamento, i diari di F7 e questo piano.
11. **A mano**: i tre export e i due import nel browser, in stile classico e neumorfico, e nell'app desktop su macOS e Windows.

## Scartato

| Proposta | Motivo |
| --- | --- |
| Route web che scrive il backup con le chiavi sul Desktop del server (piano precedente, F6) | L'app desktop e la CLI lo fanno già; servirebbero la ricerca della cartella Desktop, una route e una variabile in più |
| Export separati per outfit, cheat sheet, singolo capo o data | Non richiesti; con `content` si aggiungono dopo |
| Nomi leggibili nello zip | Vedi D4 |
| Creare capi dagli originali importati | Lo fa già *Importa capi*, e costa chiamate AI |
| Spostare le foto base64 da `library.json` a `originals/` | Modifica i dati dell'utente per un problema che l'export risolve da solo |
| Passare l'import di foto dallo scambio dell'intero archivio | Rifiuta un archivio a cui mancano altre foto, richiede il doppio dello spazio e rischia di riportare indietro modifiche recenti |
| Leggere anche il vecchio percorso di coordinamento | Usare la stessa cartella con due versioni insieme non è supportato |

## Domande aperte

Ognuna ha già un default: servono solo se si vuole cambiarlo.

1. **Ci sono dati solo su Drive o su R2?** Default: no. Se sì, vanno riportati in locale prima (vedi "Prima di iniziare").
2. **Le chiavi servono anche nell'export dal browser?** Default: no (D7).
3. **Nomi leggibili nello zip di sole foto?** Default: no (D4).

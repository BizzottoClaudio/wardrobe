# Via il cloud, backup completo in una cartella sul Desktop

Piano scritto il 2026-12-29 sul ramo `feat/neumorphic-skin` (`018cad0`). Revisionato in due giri da un agente avversario (Opus 5.5, effort high): il primo giro ha trovato 3 blocchi, il secondo altri 5, tutti integrati. Stato: **da approvare**. Il lavoro va fatto su un ramo dedicato, partendo da `main`.

## Obiettivo

1. **Togliere tutto il cloud.** Google Drive e Cloudflare R2 escono da web, server, CLI, app desktop, documentazione, test e dipendenze.
2. **Backup completo con un pulsante.** Il file va in `<Desktop>/Wardrobe Backup/wardrobe-backup-<YYYYMMDD-HHmmss>.zip` e contiene:
   - tutto l'archivio: cataloghi, immagini, originali, foto di riferimento, modalità AI;
   - le impostazioni;
   - **tutte le chiavi API**, cifrate con una passphrase.
3. **Ripristino completo** da quel file, nell'app web e nell'app desktop: dati, impostazioni e chiavi.

Esiste già un backup locale `.zip` completo e transazionale ([local-backup-operations.md](local-backup-operations.md)). Il piano **non lo riscrive**. Fa tre cose:

- toglie il cloud;
- semplifica ciò che esisteva solo per il cloud;
- aggiunge il percorso "un pulsante → cartella sul Desktop, con le chiavi".

## Decisioni

| # | Decisione | Motivo |
| --- | --- | --- |
| D1 | Si riusa il formato zip attuale: `data/…`, `settings/config.json`, `settings/secrets.json` cifrato (scrypt + AES-256-GCM), `backup.json`. Il formato non cambia versione | È verificato e testato, e Node e Rust lo leggono allo stesso modo |
| D2 | **Passphrase digitata a ogni backup completo, mai salvata.** Le chiavi non vanno mai in chiaro | Il Desktop di Windows è spesso sincronizzato con OneDrive. Una passphrase "ricordata" dall'app non aiuta il caso per cui il backup esiste: PC nuovo o disco perso. Le chiavi in chiaro richiederebbero di cambiare il formato in Node e in Rust, cioè più codice |
| D3 | Resta **un solo gruppo di impostazioni, `ai`**. Le chiavi Drive e R2 diventano di tipo `retired`. Se compaiono in un backup vecchio vengono accettate e scartate, e il report dice "ignorate: servizio rimosso". Non vengono mai esportate | Oggi una chiave sconosciuta fa rifiutare **l'intero** backup in tre punti diversi: manifest (`local-backup-format.mjs:309`), decifratura dei segreti (`local-backup-secrets.mjs:80,184-185`) e lettura della config (`local-backup-import.mjs:163-166`). Senza questo tipo i backup fatti finora non si importerebbero più |
| D4 | Il ripristino **unisce** le chiavi: quelle presenti solo su questo computer restano. L'interfaccia lo dice | Web: `applySettingsToEnvFile` aggiunge e non toglie (`local-backup-import.mjs:561-590`). Desktop: `merge_overrides` unisce. Sostituire davvero costerebbe codice in due linguaggi |
| D5 | **App desktop**: dialog nativo di salvataggio e di apertura, aperto con `set_directory(desktop_dir())` e il nome proposto `wardrobe-backup-<ts>.zip`. Su Windows la cartella `Wardrobe Backup` si crea prima di aprire il dialog, che poi parte da lì. Su macOS **non si crea nulla prima della scelta**, così non scatta il permesso privacy "Desktop" (TCC). Le chiavi sono incluse di default | La funzione di export con le chiavi c'è già (`commands.rs:439-466`, `StorageSection.jsx:149-192`). Oggi il dialog non imposta la cartella iniziale |
| D6 | **Web** (`npm run start` / `npm run dev`): il server scrive il file direttamente nella cartella Desktop della macchina server, senza passare dal browser. La passphrase arriva con una POST same-origin, come già succede per le chiavi in `setup-api` | Le chiavi non passano mai dal browser: era proprio questo il motivo per cui oggi l'export web non le include |
| D7 | Risoluzione della cartella Desktop. Windows: `HKCU\…\Explorer\User Shell Folders\Desktop` con espansione di `%USERPROFILE%`; se fallisce, `[Environment]::GetFolderPath('Desktop')`. Funziona anche con OneDrive Known Folder Move. macOS: `~/Desktop`. Override con `WARDROBE_BACKUP_DIR`. Il percorso risolto **si mostra prima di scrivere** | `os.homedir()/Desktop` è sbagliato quando il Desktop è rediretto, e Node non ha un'API per le Known Folder. Le piattaforme supportate sono solo Windows e macOS |
| D8 | Nessuna restrizione "solo loopback". Resta il controllo same-origin (`isSameOriginRequest`, `local-backup-api.mjs:271`) | `tailscale serve` inoltra da `127.0.0.1`, quindi la restrizione non distinguerebbe nulla. Le chiavi API si possono già scrivere da qualunque client same-origin. L'export lato server non restituisce mai segreti |
| D9 | Il ripristino web resta **con upload**: niente endpoint "importa da percorso" e niente elenco dei backup | Un endpoint con un percorso del server aprirebbe la lettura di file arbitrari a un client remoto. Il selettore file del browser arriva comunque al Desktop |
| D10 | Restano fuori: `jobs/` (import in revisione), `.cache/` e le impostazioni legate alla macchina (porta, cartella dati, accesso remoto, avvio al login, `WARDROBE_*`). L'interfaccia lo dice, e se ci sono import in revisione il backup avvisa | Il ripristino rifiuta comunque con `import_jobs_pending`. La cache si rigenera. Le impostazioni di macchina non vanno portate su un altro PC. Un gruppo `app` per tre interruttori costerebbe Node, Rust, fixture e test di parità |
| D11 | Le cartelle legacy `.google-drive/` e `.cloudflare-r2/` vengono rimosse **senza mantenere una recovery dei vecchi ripristini cloud**. Un ripristino cloud interrotto blocca le scritture con un messaggio. La rimozione è best-effort e non blocca mai (dettagli in F2) | Le recovery di Drive e R2 non sono solo locali. Drive senza il suo worker blocca gli scrittori (`archive-restore.mjs:160-166`) e usa `worker.verifyRestoreJournal`. R2 importa `cloudflare-r2-archive.mjs` (`cloudflare-r2-recovery.mjs:62`). Tenerle vorrebbe dire tenere mezzo cloud |
| D12 | La cartella di coordinamento passa da `<data>/.google-drive/archive-coordination/` a `<data>/.archive-control/`, **senza migrazione**. Durante la transizione `archiveActivity` legge entrambi i percorsi | Il contenuto è effimero: `gate.lock` è transitorio, i lease valgono solo per processi vivi, `maintenance.json` esiste solo durante uno swap |
| D13 | Backup manuale, senza rotazione. Dopo il backup la UI mostra la dimensione e ricorda di copiarlo anche altrove | L'utente non ha chiesto un backup automatico. Un backup sullo stesso disco non protegge dalla perdita del disco |

## Cosa contiene il backup completo

| Contenuto | Nel backup | Note |
| --- | --- | --- |
| Cataloghi: capi, outfit, inspo, wishlist, cheat sheet, preferenze, profilo colore, stato browser, `ai-mode.json` | sì | Allowlist esistente (`archive-store.mjs:13-20`) |
| Immagini, originali, `model-reference*.png` | sì | |
| Impostazioni AI non segrete (provider, modelli, qualità) | sì | `settings/config.json` |
| Chiavi API (OpenAI, OpenRouter, Gemini TEST e PROD, MiniMax) | sì, cifrate | `settings/secrets.json`. Senza passphrase si recuperano solo i dati e le impostazioni non segrete |
| Import in revisione (`jobs/`) | no | Avviso in export |
| Cache (modello di scontorno, drape) | no | Si rigenera |
| Porta, cartella dati, Tailscale, avvio al login, `WARDROBE_*` | no | Legate alla macchina |
| Token OAuth di Google Drive, credenziali R2 | no | Servizio rimosso |

## Fasi

Ogni fase termina con `npm test`, `npm run build`, `cargo test` (in `desktop/src-tauri`) e i test UI del desktop verdi. Le fasi vanno eseguite in sequenza, perché ognuna tocca file condivisi con la successiva. L'ordine tiene conto di quali file importano quali altri: per esempio il Rust e `shared/cloudflare-r2-config.mjs` escono nello stesso passo di `portable-settings`.

### F0: disaccoppiare, senza cambiare comportamento

1. **Plugin neutro `wardrobe-archive-guard`** (nuovo `scripts/archive-guard-api.mjs`, `enforce: "pre"`, primo in `apiPlugins`). Monta:
   - il guard dei file privati: `createPrivateFileGuard`, spostato da `google-drive-api.mjs` a `scripts/private-file-guard.mjs`;
   - `createArchiveAdmissionMiddleware`.

   Il plugin Drive smette di montarli (`google-drive-api.mjs:339-342, 513-514`).

   **La recovery all'avvio (`ensureArchiveRecovered`) per ora resta nel plugin Drive.** In `server.mjs:288-291` gli hook `configResolved` girano in sequenza. Se il guard la eseguisse per primo, partirebbe prima che Drive abbia registrato la sua recovery con il worker, e un journal Drive presente bloccherebbe invece di recuperare (`archive-restore.mjs:166`). Passa al guard in F2.

   Da aggiornare: l'ordine dei plugin in `test/standalone-server.test.mjs` (righe 72, 81-82, 100, 189) e il commento in `api-plugins.mjs:23-26`.
2. **Helper da spostare in moduli neutri**:
   - `isSemanticallyEmpty` da `google-drive-sync.mjs` ad `archive-store.mjs`;
   - `contentFingerprint` da `cloudflare-r2-layout.mjs` ad `archive-store.mjs`.

     Questi due servono alla decisione del preview (`local-backup-restore.mjs:461-474, 557`).
   - `isRemoteHostname` da `src/google-drive-storage.js:12` a `src/remote-host.js`. Lo usa `test/desktop-feature07.test.mjs:16`;
   - `formatTransfer` da `src/cloudflare-r2-storage.js` a un helper di `src/transfer-progress.jsx`.
3. **Test helper**:
   - rinominare `test/helpers/r2-archive-fixture.mjs` in `archive-fixture.mjs`. È generico: lo usano `archive-transaction`, `archive-recovery-registry` e `local-backup-restore*`;
   - riscrivere `test/local-backup-restore-crash.test.mjs` (righe 51-107) e `test/helpers/local-backup-restore-child.mjs` (righe 9-26) senza il worker R2 su fake S3. Sono l'unica copertura dei crash durante lo swap: **vanno riscritti, non cancellati**.
4. **Backup "golden"**: con il codice attuale si esporta un piccolo zip con i gruppi `ai`, `google-drive` e `cloudflare-r2`, **segreti compresi** (valori finti, passphrase nota). Va in `test/fixtures/legacy-backup-with-cloud.zip` e serve a D3. Va fatto adesso, finché il codice cloud esiste ancora.

### F1: nuovo percorso del coordinamento

1. In `archive-coordinator.mjs`, `controlPaths` punta a `<data>/.archive-control/` (D12).
2. `archiveActivity` (`archive-coordinator.mjs:512`), usato da `data-import.mjs:295` per l'`import-data` del desktop, legge il percorso nuovo **e quello vecchio**.
3. Da aggiornare:
   - `vite.config.mjs:28` (deny) e `:36` (watch): aggiungere `.archive-control`;
   - `.gitignore` (righe 11 e 38);
   - `storage.rs:106` (`drive_in_use` in `is_empty_wardrobe`).
4. Test che citano `archive-coordination`, da aggiornare tutti:
   - `test/feature01-review-regressions.test.mjs:29`
   - `test/desktop-feature02.test.mjs:350`
   - `test/archive-transaction.test.mjs`
   - `test/google-drive-feature04.test.mjs`
   - `test/local-backup-export.test.mjs`
   - `test/local-backup-import.test.mjs`
   - `test/local-backup-restore.test.mjs`
5. In F1 **non si cancella nulla**: il codice Drive è ancora attivo.

### F2: server e CLI senza cloud, recovery legacy

Tutto nello stesso commit: rimozione del codice e pulizia delle cartelle legacy.

1. **Plugin e moduli**
   - Da `api-plugins.mjs` escono `googleDriveApi`, `cloudflareR2SettingsApi`, `cloudflareR2ArchiveApi` e l'opzione `sync` passata al local-backup (righe 50-60).
   - Si cancellano `scripts/google-drive-*.mjs`, `scripts/archive-restore.mjs`, `scripts/cloudflare-r2-*.mjs` e `scripts/r2-spike.mjs`.
   - `shared/cloudflare-r2-config.mjs` e `shared/fixtures/cloudflare-r2-validation.json` **per ora restano**. Li importano `portable-settings.mjs:14`, `desktop/src/validation.js`, il suo test e il Rust (`include_str!` in `config.rs:1194` e `secrets.rs:493`). Escono in F3.
2. **Recovery all'avvio**: passa al plugin guard (`ensureArchiveRecovered` nel suo `configResolved`).
3. **Registry di recovery** (`archive-coordinator.mjs`)
   - `registerArchiveRecovery` resta: lo usano `local-backup-api.mjs:415` e `test/local-backup-restore.test.mjs:954` per iniettare guasti.
   - Diventa `DEFAULT_RECOVERY_ORDER = ["legacy-cloud", "local-backup"]`. Così il controllo legacy gira prima di ogni scrittore, e lo ereditano anche le CLI che scrivono attraverso il coordinatore, come `bulk-import`.
   - Escono `setArchiveRecovery` e `onArchiveWritten` con la sua opzione `notify`: servivano solo alla sync R2 (`cloudflare-r2-sync.mjs:953`).
   - Dall'admission escono le eccezioni R2 e Drive (righe 340-371): restano solo le route del local-backup.
   - Il test `archive-recovery-registry.test.mjs` (righe 38 e 48) va riscritto.
4. **Recovery `legacy-cloud`** (nuovo `scripts/legacy-cloud-cleanup.mjs`, circa 40 righe, eseguito una volta per processo):
   - Se esiste uno di questi file, gli scrittori vengono bloccati con `legacy_cloud_restore_pending`:
     - `.google-drive/restore/restore-journal.json`
     - `.google-drive/sync-state.json` con `restoreAuthorization.active`
     - `.cloudflare-r2/restore/restore-journal.json`

     Il messaggio è: "C'è un ripristino cloud interrotto: completalo con la versione precedente di Wardrobe, poi aggiorna". Questo è l'unico caso che blocca.
   - Se esiste un `.google-drive/archive-coordination/maintenance.json` recente, il blocco è `archive_maintenance`: un processo vecchio sta facendo uno swap. I lease vecchi non si guardano: con un pid riusato dopo un crash bloccherebbero per sempre. L'uso contemporaneo della stessa cartella da due versioni non è supportato (AGENTS.md: "quit the app").
   - Altrimenti la cartella si **rinomina** atomicamente in `.google-drive.removed-<ts>` e poi si cancella; lo stesso vale per `.cloudflare-r2`. Ogni errore viene ignorato e registrato nel log, e si riprova all'avvio successivo. Su Windows un handle aperto dà EBUSY o EPERM, e la rimozione non deve mai bloccare. La recovery cancella anche i residui `.*.removed-*`.
   - `import-data` (`data-import.mjs`) non passa dal coordinatore: sposta l'intera cartella in `<to>.before-import-*` (riga 349). Dopo lo spostamento cancella, best-effort, `.google-drive` e `.cloudflare-r2` **dentro la copia before-import**, perché lì c'è il refresh token OAuth (`connection.json`).
   - Il deny di Vite **continua a escludere** `.google-drive` e `.cloudflare-r2` (una riga), per i casi in cui la rimozione non è ancora riuscita. `npm run dev` ascolta su `0.0.0.0`.
5. **`archive-transaction.mjs`**: esce il formato journal di Drive. Restano il journal generico e `recoverArchiveSwap`.
6. **`local-backup-restore.mjs` e `local-backup-api.mjs`**
   - Escono:
     - `syncState`, `r2RestorePending` e la lettura dello stato Drive (righe 236-293);
     - i blocchi per gruppo `r2_sync_active` e `drive_linked` (righe 487-509);
     - pausa e ripresa di R2 (righe 709-737 e 808-819);
     - `sync` (riga 1055);
     - i codici `drive_sync_active`, `drive_sync_unreadable` e `sync_restore_pending` (riga 96; `local-backup-format.mjs:66-68`).
   - **Restano**: gate, lease, maintenance, admission, journal, staging e token del preview, `keepPrevious`, `import_jobs_pending`, `recovery_required`.
7. **Codice morto di `.env`**: il meccanismo `removed` di `updateEnvFile(..., { remove })` lo usava solo `cloudflare-r2-settings-api.mjs:178`. Si semplificano `env-file.mjs`, `server.mjs:161-172` (`reloadEnvFile`) e `local-backup-restore.mjs:788-789`.
8. **`server.mjs`**: escono il comando `r2-export` e il relativo help (righe 12, 363, 382, 397).
9. **`data-import.mjs`**: escono `google-drive` e `cloudflare-r2` dall'help (riga 546) e dai commenti.
10. **`package.json`**: esce `@aws-sdk/client-s3`, poi `npm install`.
11. **Test**
    - Si cancellano `test/google-drive-*`, `test/cloudflare-r2-*`, `test/archive-store-r2.test.mjs` e `test/helpers/{fake-s3,r2-sync-harness,r2-restore-child}.mjs`.
    - Si aggiornano `local-backup-api`, `local-backup-restore*` e `standalone-server`.
    - Nuovi test per `legacy-cloud`:
      - journal presente: scrittori bloccati;
      - cartelle pulite: rimosse;
      - rimozione fallita: nessun blocco e nuovo tentativo al riavvio;
      - `import-data`: token rimosso dalla copia before-import.

### F3: impostazioni e tutto il Rust, in un solo passo

Tutto in un commit, con `npm test`, `cargo test` e i test UI del desktop verdi.

1. **`shared/portable-settings.mjs`**
   - `SETTINGS_GROUPS = ["ai"]`.
   - Nuovo `RETIRED_SETTING_KEYS` con: `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REDIRECT_URI`, tutti i `CLOUDFLARE_R2_*` (compresi `ENDPOINT`, `ACCESS_KEY_ID` e `SECRET_ACCESS_KEY`).
   - `classifySettingKey` restituisce `"retired"` per queste chiavi.
   - Esce l'import da `cloudflare-r2-config.mjs`.
2. **`retired` va gestito nei tre punti in cui oggi si rifiuta** (D3):
   - nel manifest (`local-backup-format.mjs:309`), accettato sia negli elenchi config sia in quelli secret;
   - in `invalidSecretValues` (`local-backup-secrets.mjs:80`): accettato e scartato dopo la decifratura;
   - in `loadConfig` (`local-backup-import.mjs:163-166`): scartato con reason `retired`, non `unknown_key`.

   Inoltre `normalizePortableSettings` scarta le chiavi `retired` e l'export non le scrive mai.
3. **File da cancellare**: `shared/cloudflare-r2-config.mjs` e `shared/fixtures/cloudflare-r2-validation.json`. Si aggiorna `shared/fixtures/portable-settings.json`.
4. **Rust, tutto in questa fase**
   - `backup.rs`:
     - `SETTINGS_GROUPS = ["ai"]`;
     - escono `GROUP_DRIVE`/`GROUP_R2`, `r2_field` e i rami Drive/R2 di `plan_group`/`apply_settings`/`preview_groups`;
     - la classificazione conosce `retired`;
     - il test di parità (riga 953) va aggiornato.
   - `secrets.rs`: `SECRET_NAMES` scende alle 5 chiavi AI; escono `set_r2_credentials` e `clear_r2_credentials`.
   - `config.rs`:
     - escono `GoogleDriveConfig`, `CloudflareR2Config`, le patch, `drive_env`, `r2_env`, `effective_r2_endpoint` e `DRIVE_CALLBACK_PATH`;
     - un `config.json` vecchio con quei campi si carica ancora, perché `from_entries` ignora le chiavi sconosciute (righe 347-360) e `DesktopConfig` non ha `deny_unknown_fields`. Serve un test che lo dimostri.
   - `commands.rs`, `lib.rs`, `sidecar.rs`, `windows.rs`, `storage.rs`, `updates.rs`, `build.rs` e `capabilities/control.json`: escono i comandi Tauri Drive/R2 (credenziali R2, test di connessione, apertura della pagina R2), le variabili passate al sidecar e i permessi. La lista di variabili tolte dall'ambiente del sidecar (`sidecar.rs`, `desktop/scripts/smoke-sidecar.mjs:45`) può restare: è innocua.
   - **Pulizia del keychain** a ogni avvio: si cancellano `GOOGLE_DRIVE_CLIENT_SECRET`, `CLOUDFLARE_R2_ACCESS_KEY_ID` e `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, ignorando NotFound. L'operazione è idempotente, quindi non serve un flag.
5. **`desktop/src/validation.js` e `desktop/test-ui/validation.test.js`**: escono le regole R2/Drive.
6. **Test con il golden di F0**: il backup si importa con passphrase da CLI, web e desktop. I dati entrano, il gruppo `ai` si applica, le chiavi cloud risultano "ignorate". Il preview e `backup-inspect` non le mostrano come `invalid`.

### F4: interfaccia web

1. **`src/settings-modal.jsx`**
   - I tab diventano **AI** e **Backup** (il vecchio "Local backup").
   - Escono:
     - la tab "Cloud backup";
     - i controller Drive/R2 sempre montati;
     - `driveMaintenance` e `pickedProvider`;
     - le notice offline e il chip attività R2.
2. **File da cancellare**: `src/google-drive-storage.{js,jsx,css}`, `src/cloudflare-r2-storage.{js,jsx,css}` e `public/google-drive.svg`. Le regole Drive/R2 escono da `src/skins/neumorphic/backup.css`, rispettando la mappa dei proprietari della skin (`test/helpers/skin-ownership.mjs`).
3. **`src/App.jsx`**: escono il parametro `googleDrive` (righe 165-167), `settings=archive&provider=r2` (174-175), il resume R2 (189-194) e `restoreFromR2` (503-517).
4. **`src/onboarding.jsx`**
   - "Ho già un backup su Cloudflare R2" diventa **"Ho già un backup"** e apre Settings › Backup › Ripristina. Nell'app desktop rimanda invece al pannello di controllo: la route risponde `409 managed_by_desktop`.
   - Lo shortcut "Archive / Cloud backup" diventa "Backup".
   - I testi delle righe 162-169 non citano più Drive.
5. **`src/local-backup.{js,jsx}`**
   - Escono i codici di errore cloud (`local-backup.js:68-69, 131-140`) e `driveBlocked`.
   - Le checkbox dei gruppi diventano una sola, **"Impostazioni AI e chiavi"**, spuntata di default quando il backup le contiene: è il ripristino completo. Accanto, la frase di D4.
6. **Commenti** da aggiornare in `AppShell.jsx`, `PageStatus.jsx` e `transfer-progress.jsx`.

### F5: pannello dell'app desktop (JSX)

1. Si cancellano `desktop/src/sections/{DriveSection,R2Section,CloudBackupCard}.jsx` e i test `r2.test.jsx` e `cloud-backup.test.jsx`. Si aggiornano `panel.test.jsx` e `backup.test.jsx`.
2. In `StatusSection.jsx`, `StorageSection.jsx`, `App.jsx`, `api.js`, `icons.jsx` e `styles.css` escono i riferimenti al cloud.
3. Il gruppo unico `ai` è spuntato di default nell'import quando il backup lo contiene.

### F6: backup completo e ripristino

**Server (web)**

1. Nuovo `scripts/desktop-folder.mjs` con `resolveBackupFolder({ env })`, come descritto in D7. Restituisce `{ path, source: "override" | "known-folder" | "home-fallback" }` e non crea nulla.
2. Nuova route in `local-backup-api.mjs`, same-origin, che nell'app desktop risponde `409 managed_by_desktop`:
   - `POST /api/local-backup/export/full` con body `{ passphrase }`. Risponde `202`.
   - Lo stato si legge da `GET /api/local-backup/status`, che aggiunge `backupFolder: { path, source }` e `export: { stage, transfer, result: { name, bytes, warnings } }`.
3. L'implementazione chiama **`exportBackupToFile`** (`local-backup-export.mjs:701-740`). Gira già nello stesso processo, senza stdin né `process.exit`. Si occupa già di:
   - controllare la destinazione e lo spazio;
   - scrivere `<to>.<uuid>.part` e posarlo con un link no-clobber o un rename (`:675-687`);
   - riprovare se arriva `archive_changed`.
4. Cosa resta da fare:
   - creare `Wardrobe Backup/` se manca;
   - leggere le impostazioni con il `setting()` del plugin, che viene già ricaricato da `.env`, non con la logica della CLI (`:990-991`);
   - usare `settings: true, secrets: true, source: "web"`;
   - occupare **lo stesso slot** `running`/`export_running` usato dal download e da `export/check` (`local-backup-api.mjs:150-168`), così parte un solo export alla volta;
   - passare `previewServer.shutdownSignal` come `signal`;
   - validare la passphrase come oggi (12-1024 caratteri);
   - tradurre `EPERM`/`EACCES` in `backup_folder_denied`, con un suggerimento sull'"Accesso controllato alle cartelle" di Defender e su `WARDROBE_BACKUP_DIR`.
5. Il file `.part` è visibile sul Desktop durante la scrittura e OneDrive può cominciare a caricarlo. È accettabile: scriverlo altrove e poi spostarlo tra volumi non sarebbe atomico.
6. Il download dal browser resta, come opzione secondaria "copia senza chiavi".

**UI web, tab Backup**

1. **Backup completo**
   - Mostra la cartella risolta e il numero di import in revisione (D10).
   - Chiede la passphrase due volte, con l'avviso: "Senza passphrase le chiavi non si recuperano. Copia il file anche fuori da questo computer".
   - Pulsante **"Crea backup completo"**, poi l'avanzamento. Alla fine mostra il nome del file, la dimensione e la cartella.
2. **Ripristina**: il flusso con upload di oggi, con la checkbox unica di F4.

**App desktop**

1. Storage › **Backup completo**: il dialog di salvataggio segue D5. "Includi impostazioni e chiavi" è attivo di default e la passphrase si chiede due volte. Usa il comando esistente, a cui si aggiunge `set_directory`.
2. Storage › **Ripristina backup**: il dialog di apertura parte da `desktop_dir()/Wardrobe Backup/` se esiste, altrimenti da `desktop_dir()`. Il resto c'è già: stop del server, import, apply su config e keychain, riavvio.

**Test**

- `desktop-folder`:
  - override;
  - valore di registro con `%USERPROFILE%` da espandere;
  - fallback;
  - macOS simulato.
- `export/full`:
  - nome e contenuto corretti;
  - nessun segreto nella risposta o nello stato;
  - `export_running` quando c'è un download in corso;
  - same-origin;
  - `managed_by_desktop`;
  - `backup_folder_denied`.
- **Roundtrip completo**:
  1. installazione con dati e chiavi;
  2. backup completo;
  3. cartella dati e `.env` svuotati;
  4. ripristino da web e da CLI;
  5. verifica: archivio identico (inventario e hash), chiavi AI identiche in `.env`, generazione d'archivio aumentata.
- Desktop (`desktop/src-tauri/tests/local_backup.rs`): roundtrip con `MemorySecretStore`.

### F7: documentazione

1. **Da cancellare**:
   - `docs/google-drive-*.md`;
   - `docs/cloudflare-r2-*.md`, compreso `cloudflare-r2-settings-ui-plan.md`;
   - `docs/mobile-gdrive-integration.md`;
   - gli screenshot `docs/screenshots/**/*cloud-backup*`.
2. **Da aggiornare**:
   - `AGENTS.md`: descrizione di Settings, tabella di configurazione senza `GOOGLE_DRIVE_*`/`CLOUDFLARE_R2_*`, niente più `r2-export`, aggiunta di `WARDROBE_BACKUP_DIR`;
   - `README.md`, `.env.example`, `desktop/README.md`;
   - `docs/local-backup-operations.md` e `docs/local-backup-implementation.md`: backup completo, cartella Desktop, D4, D10, fine delle precondizioni cloud.
3. **Nota di aggiornamento** per chi usava il cloud:
   - revocare l'accesso dell'app OAuth in Google (account › Sicurezza › App di terze parti);
   - cancellare il token API R2 dalla dashboard Cloudflare;
   - i dati già su Drive o su R2 non vengono toccati: per riportarli in locale bisogna usare la versione attuale **prima** di aggiornare.

## Cosa si è scartato, e perché

| Proposta | Motivo |
| --- | --- |
| Tenere la recovery dei vecchi ripristini Drive/R2 | Si porterebbe dietro `google-drive-sync.mjs` (circa 2800 righe) e `cloudflare-r2-archive.mjs`. Al suo posto c'è un blocco con messaggio |
| Passphrase ricordata dall'app | Non aiuta il caso del PC nuovo |
| Chiavi in chiaro | Cambierebbe il formato in Node e in Rust; vedi la domanda 1 |
| Ripristino web "da percorso" ed elenco dei backup | Lettura di file arbitrari da un client remoto; l'elenco non serve se poi si usa *Scegli file* |
| Restrizione "solo loopback" | Non funziona con `tailscale serve` |
| Gruppo di impostazioni `app` | Costo in Node, Rust, fixture e test di parità per tre interruttori |
| `export-data --full`, ramo Linux della cartella Desktop, nomi di gruppo vecchi accettati in `--settings-groups` | Nessuno li ha chiesti |
| Migrare il contenuto della cartella di coordinamento | Il contenuto è effimero |

## Rischi

| Rischio | Mitigazione |
| --- | --- |
| Un ripristino cloud interrotto su un'altra installazione | Blocco con messaggio (F2.4); si completa con la versione precedente |
| Backup vecchi non più importabili | Tipo `retired` nei tre validatori, più test golden con segreti (F0.4, F3) |
| Scritture concorrenti allo swap dopo la rimozione del plugin Drive | Il plugin guard monta l'admission già in F0, prima di qualsiasi cancellazione |
| Token OAuth lasciato su disco e servito da Vite | Rimozione legacy, anche nella copia before-import; il deny resta |
| La rimozione legacy fallisce su Windows (EBUSY) | Rename e poi cancellazione, best-effort, mai bloccante, nuovo tentativo all'avvio |
| Passphrase dimenticata | Avviso esplicito. Dati e impostazioni non segrete si recuperano comunque |
| Backup sullo stesso disco | Avviso in UI e nelle docs: copiarlo altrove |
| Defender "Accesso controllato alle cartelle" blocca la scrittura | `backup_folder_denied` con indicazioni, e override `WARDROBE_BACKUP_DIR` |
| macOS chiede il permesso "Desktop" | Nessun accesso al Desktop prima della scelta nel dialog (D5) |

## Domande aperte per l'utente

Ogni domanda ha già un default nel piano. Se si vuole cambiarlo, va fatto prima di iniziare.

1. **Passphrase o chiavi in chiaro nel file?** Default: passphrase a ogni backup (D2).
2. **Usi soprattutto l'app desktop o `npm run start`?** Il piano copre entrambi. Se usi solo il desktop, la parte server di F6 (cartella risolta in Node e `export/full`) si può togliere.
3. **Esistono altre installazioni con dati veri su Drive o R2?** Su questo PC le due installazioni (`%APPDATA%\app.wardrobe.desktop\data` e `data/`) hanno la sincronizzazione spenta, nessun ripristino in corso e una libreria vuota. Se ce ne sono altre, conviene riportarle in locale con la versione attuale prima di aggiornare.
4. **Il ripristino deve unire le chiavi o sostituirle?** Default: unire (D4).

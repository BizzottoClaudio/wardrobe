# Taskforce di ottimizzazione: piano di orchestrazione

Stato: **da avviare**. Parte solo quando l'utente lo chiede ("avvia la taskforce"). Questo file è il brief di tutti gli agenti: il coordinatore passa il percorso, non il contenuto.

## 1. Obiettivo e limiti

In **3 ore** rendere Wardrobe più veloce e più leggera: web app, server, app desktop, dipendenze, build. La UI resta identica.

**Non si toccano**

- **UI**: stesso DOM visibile, stessi stili calcolati, riquadri, testi, animazioni e gesti, nelle due skin (neumorfica, che è la predefinita, e classica), su desktop e telefono. Il codice caricato in ritardo non deve far comparire spinner o sfarfallii nuovi: si precarica quando il browser è libero o al passaggio del puntatore.
- **Immagini**: una miniatura al posto dell'originale è ammessa solo se ha almeno i pixel mostrati (CSS × densità dello schermo) e nessuna differenza visibile. Viewer, zoom, export e generazioni AI usano sempre l'originale.
- **Dati**: formati in `data/`, contratti delle API, compatibilità di export e import.
- **Sicurezza e durabilità**: controllo degli host, protezione dei file privati, lock, journal, `fsync`, scritture atomiche. Non si velocizza togliendo garanzie.
- **AI**: prompt, modelli e qualità. Nessuna chiamata a un provider, nemmeno per prova.
- **Dati personali**: mai leggere o scrivere `data/`, `data.before-import-*` o `.env` del clone principale. Si usano solo archivi finti creati con `seed.mjs`.
- **Repo**: niente riscrittura della storia, tag o release, niente merge su `main`. Il repo è pubblico.
- **Test**: non si cancellano e non si indeboliscono. Un test cambiato va motivato nel commit.

## 2. Punto di partenza (misurato il 2026-12-30, codice di `1067094`, Windows)

| Misura | Valore |
| --- | --- |
| JS iniziale | un solo file, 1.045 kB (327 kB gzip) |
| CSS | un solo file, 521 kB (70 kB gzip) |
| `public/` | 25 MB, di cui 22,1 MB in `public/seasons/` |
| Risorse del sidecar desktop / Node incluso | 152 MB / 90 MB |
| `onnxruntime-node` / `onnxruntime-web` in `node_modules` | 211 MB / 130 MB |
| Test nella radice | 656 passati, 2 saltati, 47 s con 4 file alla volta |
| Build web | 8 s |

Mancano, e si misurano nella fase 1: avvio del server, latenza delle API, peso e tempo della prima schermata, memoria, installer attuale.

### Piste iniziali

Vengono da una lettura rapida: sono ipotesi da verificare, non conclusioni.

| Pista | Dove | Area |
| --- | --- | --- |
| Tutte le viste sono importate subito, nessun `import()` | `src/App.jsx` 1-28 | A |
| Le immagini sotto `/api/` saltano il ridimensionamento: la galleria potrebbe scaricare gli originali | `src/OptimizedImage.jsx`, `src/archive-image-source.js` | A + B |
| `public/seasons/` ha 27 file ma solo 6 immagini diverse; il codice ne cita 6 (4,9 MB): circa 17 MB in meno nella build. Il guadagno sull'installer va misurato | `shared/color-seasons.mjs` 245-257 | A + B |
| `public/prototypes-preview.html` (306 kB) finisce nella build | `scripts/build-prototype-preview.mjs` | A |
| Icone Phosphor: ogni icona porta con sé tutti i pesi | 40 file in `src/` | A |
| CSS storico, regole doppie tra le skin | `src/styles.css`, `src/skins/` | A |
| Richiesta doppia a `/api/preferences/wear` all'avvio; polling da 0,9 a 15 s | `src/App.jsx`, `src/import-flow.jsx`, `src/browser-state.js` | A |
| File statici serviti senza compressione, nessuna cache lunga impostata per i file con hash nel nome | `scripts/server.mjs` 291 | B |
| `/_ipx` rielabora l'immagine a ogni richiesta e il service worker la richiede anche quando l'ha in cache | `scripts/responsive-image-api.mjs`, `public/sw.js` | B + A |
| Immagini lette tutte in memoria invece che in streaming | `scripts/import-job-api.mjs` 1709-1733 | B |
| Cataloghi JSON riletti a ogni richiesta | `scripts/*-api.mjs` | B |
| Il modello di rimozione sfondo resta in memoria dopo l'uso | `scripts/import-job-api.mjs` 638 | B |
| `vite`, `shadcn`, Tailwind e altri strumenti di build sono in `dependencies` | `package.json` | C |
| Contenuto del pacchetto nativo: file di altre piattaforme o mai caricati | `desktop/scripts/install-native.mjs` | C |

## 3. Squadra

| Ruolo | Modello | Compito |
| --- | --- | --- |
| **Coordinatore** | questo thread | Avvia, passa le consegne, lancia i subagenti richiesti. Non analizza e non scrive codice |
| **A, client** | `claude-opus-5-6`, effort `high` | `src/`, `public/`, `index.html`, `showcase.html`, `vite.config.mjs`, banco visivo in `docs/screenshots/neumorphic/` |
| **B, server e dati** | `claude-opus-5-6`, effort `high` | `scripts/`, `shared/` (attenzione: `shared/` finisce anche nel client) |
| **C, piattaforma** | `claude-opus-5-6`, effort `high` | `desktop/`, `package.json` e lockfile, infrastruttura di build e test, documentazione, report finale |
| **Advisor** | `claude-fable-5-2`, effort `high` | Tre round di critica al piano. Sola lettura sul repo |
| **Subagenti** | `claude-sonnet-5-6` o `claude-haiku-5-5` | Lavori economici su richiesta di A, B, C |

I test seguono il codice che coprono. Si modificano solo i file della propria area. Se serve un file altrui, si scrive la modifica in `handoff/` e la applica il proprietario; per i lavori a due (miniature, stagioni) il contratto sta nel piano prima di scrivere codice.

## 4. Tabella di marcia

L'ora di avvio (T) è in `clock.txt`. Ognuno controlla l'orologio da sé.

| Quando | Fase | Esito |
| --- | --- | --- |
| T+0:00 → 0:10 | **0. Avvio** (coordinatore) | cartella condivisa, prova dei messaggi, tre agenti partiti |
| 0:10 → 0:35 | **1. Analisi e piano** | strumenti di misura, valori di partenza, `plan.md` |
| 0:35 → 0:55 | **2. Tre round con l'advisor** | piano congelato |
| 0:55 → 2:25 | **3. Lavoro continuo** | modifiche misurate, integrate una alla volta |
| 2:25 → 3:00 | **4. Chiusura** | controlli completi, revisione incrociata, report |

Se una fase sfora, il tempo si toglie alla fase 3. La chiusura non si accorcia. **Dopo T+2:25 non entra nessuna ottimizzazione nuova**, solo correzioni o revert.

### Fase 1: analisi e piano

In parallelo, ognuno nella propria area:

1. Prepara la misura:
   - **A**: adatta il banco visivo. Oggi `compare-default.mjs` si ferma se la pagina ha `data-skin`, quindi non copre la skin predefinita: aggiunge `--skin`, più le superfici **Travel**, che mancano. Lo prova in due modi: base contro base deve dare zero differenze, una differenza introdotta apposta deve essere trovata, in entrambe le skin.
   - **B**: script per avvio, latenza (p50 e p95), byte trasferiti e memoria, con archivi da 16 e da 300 capi.
   - **C**: script per i pesi di build, dipendenze e risorse desktop; avvia subito in background la prima compilazione Rust, che parte da zero.
2. Legge tutto il codice della sua area e scrive `areas/<X>.md`: per ogni proposta **prova misurata, guadagno atteso, rischio, costo, come si verifica, come si annulla**.
3. **C** compone `plan.md`: metriche con partenza e obiettivo, ordine per rapporto guadagno/rischio, contratti tra aree, cose scartate e perché.

### Fase 2: tre round con l'advisor

L'advisor è **un solo thread**, ripreso a ogni round: ricorda quanto già detto.

| Round | Tema |
| --- | --- |
| 1 | **Prove**: le misure reggono? Che cosa manca? Quali piste sono false? |
| 2 | **Rischi**: regressioni di UI, dati, sicurezza e durabilità; ordine e contratti tra aree |
| 3 | **Tagli**: che cosa togliere perché rende poco, che cosa fare prima, via libera o no |

In ogni round:

1. L'advisor legge `plan.md`, `areas/` e il codice che gli serve, controlla come sono state trattate le obiezioni precedenti e scrive `advisor/round-N.md`: massimo 10 obiezioni numerate, ognuna con una prova.
2. A, B e C rispondono in parallelo in `replies/round-N-<X>.md`, una riga per obiezione: **accolta** (e aggiornano la loro area) o **respinta** con il motivo.
3. C riallinea `plan.md`.

Dopo il terzo round il piano è congelato. Sui punti aperti decide il proprietario dell'area, ma l'advisor ha diritto di veto su ciò che tocca i limiti della sezione 1.

### Fase 3: lavoro continuo

Ognuno ripete questo ciclo **senza fermarsi e senza chiedere conferme**:

1. Prende la voce con il miglior rapporto guadagno/rischio.
2. Misura prima, modifica, misura dopo.
3. Se il guadagno non supera il rumore, o complica il codice più di quanto renda, annulla e annota.
4. Passa i controlli (sezione 5), fa un commit piccolo e autonomo, integra.
5. Aggiunge una riga a `ledger.tsv`: ora, area, commit, metrica, prima, dopo, esito.

Finite le voci, si rifà il profilo e se ne cercano altre. Dopo tre tentativi di fila senza guadagno si cambia sottoarea. Il turno non finisce prima di T+2:25.

### Fase 4: chiusura

1. Revisione incrociata delle modifiche: A legge B, B legge C, C legge A. Ciò che è dubbio si annulla.
2. Controlli completi (sezione 5) sul ramo integrato.
3. C scrive `report.md` e lo copia in `docs/optimization-taskforce-report.md`: tabella prima/dopo, modifiche fatte, tentativi scartati, proposte che richiedono una decisione dell'utente, controlli non eseguiti.
4. Tutto è in commit e su GitHub. Il merge su `main` resta all'utente.

## 5. Controlli

| Livello | Quando | Che cosa |
| --- | --- | --- |
| **Rapido** | a ogni commit | test dei file toccati, build se cambia il client |
| **Integrazione** | prima di ogni push su `perf/taskforce` | tutti i test della radice, build, test desktop se toccati, confronto visivo delle superfici interessate nelle due skin |
| **Completo** | T+2:25 | tutte le parti di `npm run check:local`, confronto visivo di tutte le superfici (due skin, desktop e telefono, archivio pieno e vuoto), misure finali |

- **Confronto visivo**: A = worktree fermo su `1067094`, B = ramo, stessi dati finti. Nel controllo completo B è la **build di produzione** servita da `scripts/server.mjs`, perché il server di sviluppo non mostra i problemi del caricamento differito. Anche A va servito nello stesso modo.
- **Animazioni, gesti e caricamenti** non sono coperti dal banco: chi li tocca li prova a mano con `cdp.mjs`, anche con rete rallentata.
- **Velocità**: i passi indipendenti (test, build, desktop, Rust) si lanciano insieme. Gli script di misura durano circa un minuto.
- **Macchina condivisa** (16 core, 64 GB): alcuni test sull'archivio hanno limiti di tempo fissi. Suite completa e misure di tempo si fanno **una alla volta tra tutti gli agenti**, prendendo il lock con `mkdir $TF/gate.lock` e scrivendoci dentro nome e ora. Un lock più vecchio di 10 minuti si toglie solo dopo aver verificato che il proprietario non stia più girando.
- **Altra piattaforma**: se cambiano file, percorsi, processi o app desktop, C avvia `ci.yml` e `desktop.yml` su `perf/taskforce`, con l'account proprietario del repo e `-R BizzottoClaudio/wardrobe`. Se non finiscono in tempo, il report lo dice.

## 6. Rami e cartelle

- `perf/taskforce`: ramo di integrazione. Contiene questo piano ed è la base dei worktree.
- `perf/a-client`, `perf/b-server`, `perf/c-platform`: rami di lavoro, un worktree T3 ciascuno, con push frequenti.
- **Integrare**: `git fetch`, rebase su `origin/perf/taskforce`, controllo di integrazione, `git push origin HEAD:perf/taskforce`. Se il push è rifiutato si ricomincia dal fetch. Mai `--force` su `perf/taskforce`.
- **`node_modules`**: ogni worktree fa il proprio `npm ci`. Niente cartelle collegate a quella del clone principale: C cambia le dipendenze, e cancellare un worktree potrebbe svuotare quella vera.
- **Porte**: A 5510-5519, B 5520-5529, C 5530-5539, subagenti 5540-5559.

Cartella condivisa, fuori dal repo: `TF = Z:/Repo-personal/wardrobe-taskforce`

```text
clock.txt         ora di avvio e scadenze
roster.json       threadId e taskId di tutti
plan.md           piano comune (C)
areas/            A.md, B.md, C.md
advisor/          round-1.md, round-2.md, round-3.md
replies/          round-N-<X>.md
requests/         <X>-NN.md, brief per un subagente
results/          <X>-NN.md o .patch, esito del subagente
handoff/          modifiche chieste a un'altra area
ledger.tsv        una riga per ogni tentativo
report.md         report finale (C)
```

## 7. Comunicazioni

**Regola: i contenuti stanno nei file, i messaggi sono campanelli.** Al coordinatore arriva una sola riga, massimo 200 caratteri, solo in questi formati:

| Messaggio | Significato |
| --- | --- |
| `DONE <fase>` | fase finita, esito nei file |
| `SPAWN <X>-NN <haiku\|sonnet> <low\|medium> [worktree]` | lancia un subagente con il brief `requests/<X>-NN.md` |
| `BLOCK <file>` | bloccato su una decisione che nessun agente può prendere |

- Niente avanzamenti, riassunti, ringraziamenti, codice o log. **Anche il messaggio finale di un turno è solo una di queste righe**, perché il coordinatore lo riceve per intero.
- Il coordinatore risponde con una riga: `GO <fase>`, `READY <X>-NN`, `CONTINUE`. Non apre i file, salvo quello di un `BLOCK` e il report finale.
- Tra A, B e C si parla con `handoff/` e, se serve svegliare qualcuno, con un messaggio diretto di una riga.
- Un dubbio non è un `BLOCK`: si sceglie l'opzione più prudente, si annota e si prosegue.

### Subagenti

A, B e C ne chiedono quanti vogliono, senza motivarlo; al massimo **6 attivi insieme** in totale, gli altri in coda. Non li lanciano da soli.

- **Haiku**: ricerche, inventari, conteggi, verifica di riferimenti, schermate. **Sonnet**: modifiche ripetitive, test, piccoli refactor.
- Il brief contiene obiettivo, percorsi, formato dell'esito e che cosa non toccare. Decisioni e misure decisive restano ad A, B e C.
- Senza `worktree` il subagente è in **sola lettura** sul repo e scrive solo in `results/`.
- Con `worktree` parte dal commit indicato nel brief, già su GitHub, e consegna `results/<X>-NN.patch`. Chi l'ha chiesto la rilegge, la applica e la verifica.

## 8. Istruzioni per il coordinatore

**Avvio**

1. Verificare: clone pulito su `perf/taskforce` e allineato a GitHub, almeno 25 GB liberi su Z:, modelli disponibili (`orchestrator_capabilities`). Se un modello manca, dirlo all'utente: nessuna sostituzione.
2. Creare `TF` con le sottocartelle e `clock.txt`.
3. Lanciare A, B e C insieme: `delegate_task`, `mode: async`, `isolation: worktree`, modello ed effort della sezione 3. Lanciare l'advisor nella fase 2, con `isolation: shared`. Scrivere `roster.json`, compreso il threadId del coordinatore.
4. **Prova dei messaggi**: la prima azione di ogni agente è mandare `DONE hello` al coordinatore con `t3_thread_send`. Se non arriva, ripiego: le richieste `SPAWN` si raggruppano e si consegnano chiudendo il turno; il coordinatore lancia i subagenti e risponde subito `CONTINUE`.

**Durante**

- Round N: `GO round-N` all'advisor; al suo `DONE`, `GO reply-N` ad A e B; ai loro `DONE`, `GO reply-N` a C, che risponde e riallinea il piano; al `DONE` di C, il round successivo. Dopo il terzo, `GO work` a tutti.
- `SPAWN`: lanciare con il testo standard qui sotto, senza leggere il brief. Alla fine, `READY` a chi l'ha chiesto.
- Un agente che chiude il turno prima di T+2:25 riceve `CONTINUE`. Uno fallito si riprende sullo stesso thread; se non riparte, se ne lancia uno nuovo con lo stesso brief, il suo ramo e la sua area.
- Mai interrogare gli agenti a intervalli: sono i loro messaggi a svegliare il coordinatore.

**Fine**: leggere `report.md`, controllare che `perf/taskforce` sia su GitHub, fermare server e subagenti rimasti, riferire all'utente. I worktree si tolgono solo se puliti e già su GitHub.

### Testi di lancio

**A, B, C** (sostituire `<X>`, `<area>`, `<ramo>`):

```text
Sei l'agente <X> (<area>) della taskforce di ottimizzazione di Wardrobe.
Leggi AGENTS.md e docs/optimization-taskforce-plan.md: il piano è il tuo brief e vincola te.
Cartella condivisa: Z:/Repo-personal/wardrobe-taskforce (clock.txt, roster.json).
Lavora solo nel tuo worktree, sul ramo <ramo>.
Prima azione: manda "DONE hello" al thread coordinatore indicato in roster.json (se il file
non c'è ancora, aspetta qualche secondo e riprova).
Poi esegui la fase 1 e chiudi il turno con "DONE plan". Riprenderai a ogni GO.
In fase 3 lavora senza sosta fino a T+2:25, decidendo da solo. Non lanciare subagenti: chiedili con SPAWN.
Ogni messaggio al coordinatore, compreso quello finale, è una sola riga nei formati della sezione 7.
```

Per C: `DONE plan` arriva dopo aver composto `plan.md`, quindi aspetta che esistano `areas/A.md` e `areas/B.md` e nel frattempo prosegue l'analisi.

**Advisor**:

```text
Sei l'advisor della taskforce di ottimizzazione di Wardrobe. Leggi AGENTS.md e
docs/optimization-taskforce-plan.md (sezioni 1, 2 e 4). Non modificare il repo: scrivi solo in
Z:/Repo-personal/wardrobe-taskforce/advisor/. Il tuo compito è trovare ciò che non regge, non approvare:
verifica le affermazioni sul codice prima di accettarle o contestarle.
Esegui ora il round 1 e chiudi il turno con la sola riga "DONE round-1". Riprenderai a ogni GO round-N.
```

**Subagente**:

```text
Esegui il brief Z:/Repo-personal/wardrobe-taskforce/requests/<X>-NN.md. Rispetta le sezioni 1 e 7 di
docs/optimization-taskforce-plan.md. Scrivi l'esito in results/<X>-NN.md (o .patch) nella stessa cartella
condivisa. Fai il lavoro da solo, senza altri agenti. Chiudi con la sola riga "DONE <X>-NN".
```

## 9. Quando è riuscita

- Tutti i controlli completi sono verdi, oppure il report dice con precisione che cosa manca.
- Zero differenze di stile, DOM e riquadri nel confronto visivo; quelle di pixel sono spiegate una per una.
- Ogni guadagno dichiarato ha una misura prima e una dopo, ripetibile con uno script nel repo.
- Meno codice e meno dipendenze di prima, a parità di funzioni.

# Ottimizzazione di Wardrobe: report della taskforce

30 dicembre 2026, tre ore di lavoro. Base `1067094`, ramo `perf/taskforce`, ultimo commit di codice `07f96c7`. Il merge su `main` spetta all'utente. Piano e metodo: [optimization-taskforce-plan.md](optimization-taskforce-plan.md).

## In breve

- **Installer Windows**: da 66,6 a 42,7 MB (-36%).
- **Da telefono**: guardaroba pronto nel 36-44% di tempo in meno, in due misure con un telefono simulato (la prima: da 1,25 a 0,70 s). Al primo accesso JS e CSS pesano 353 kB invece di 1.567.
- **Server**: 120 immagini chieste insieme arrivano in circa 0,13 s invece di 2,2-2,8 s.
- **Rimozione dello sfondo**: dopo un'elaborazione il server tiene 0,8 GB di memoria invece di 12,9.
- **App desktop**: circa mezzo secondo in meno all'avvio, misurato solo su Windows.
- **Interfaccia**: nessuna differenza di stile, struttura o riquadri su 117 superfici per ciascuna skin.
- **Da sapere prima del merge**: su macOS è passato lo smoke test del pacchetto; test della radice e test Rust non sono partiti, perché GitHub non aveva macchine libere (sezione 4).

## 1. Misurato

Gli script indicati nelle tabelle sono nel repo, salvo dove è scritto il contrario.

### Byte, file e pacchetti (esatti)

| Metrica | Prima | Dopo | Da dove viene |
| --- | --- | --- | --- |
| Installer Windows | 66.637.018 byte | 42.679.471 byte | via le DLL per la GPU e i pacchetti mai caricati, foto ricompresse |
| Server nell'app desktop | 4.675 file, 122,7 MB | 148 file, 47,6 MB | come sopra |
| Pagine web nell'app desktop | 26,9 MB | 4,1 MB | 21 foto doppie tolte, 10 ricompresse |
| `node_modules` del clone | 426 pacchetti, 579 MB | 178 pacchetti, 513 MB | via `shadcn`, `ipx`, `@unpic/react` |
| JS e CSS scaricati al primo accesso | 1.567 kB | 353 kB, di cui 206 per la prima schermata | file compressi, viste in file separati |
| Moduli letti dalla build web | 5.464 | circa 1.020 | icone importate una per una |
| Richieste API all'apertura | 12 | 8 | niente richieste doppie |

Script: `desktop/scripts/weights.mjs` per i pesi, `docs/screenshots/neumorphic/measure-client.mjs` per richieste e byte sulla rete.

### Tempi e memoria (coppie alternate base/ramo, archivio finto di 300 capi)

| Metrica | Prima | Dopo | Script |
| --- | --- | --- | --- |
| Telefono simulato: guardaroba pronto | 1.250 ms | 704 ms | `measure-client.mjs --cold` |
| Telefono simulato: primo disegno | 680 ms | 288 ms | come sopra |
| Telefono simulato: blocchi oltre 50 ms, totale | 1.136 ms | 629 ms | come sopra |
| Desktop in locale: guardaroba pronto | 137 ms | 133 ms, nessuna differenza | come sopra |
| Desktop in locale: blocchi oltre 50 ms, totale | 0 ms | 147 ms, il più lungo 79 (**peggiora**) | come sopra |
| 120 immagini su 6 connessioni (3 coppie) | 2.318 / 2.753 / 2.200 ms | 130 / 130 / 116 ms | `scripts/server-bench.mjs` |
| 8 API della prima schermata insieme (3 coppie) | 166 / 661 / 196 ms | 39 / 38 / 29 ms | come sopra |
| Avvio del server, mediana di 20 coppie | 866 ms | 602 ms (-23% nella mediana dei rapporti) | fuori dal repo (vedi sotto) |
| Memoria del server dopo uno scontorno | 12,9 GB | 0,8 GB | `scripts/background-removal-bench.mjs` |
| Picco di memoria durante lo scontorno | 13,0 GB | 7,1 GB | come sopra |
| App desktop: attesa prima di lanciare il server | 639 ms | 340 ms | `cargo test --test sidecar_lifecycle start_overhead -- --ignored` |
| App desktop: ritardo dopo che il server è pronto | 252 ms | 11 ms | come sopra |

Misure fatte con script temporanei, fuori dal repo:
- **Avvio del server**: le 20 coppie alternano i singoli avvii. `scripts/server-bench.mjs` misura lo stesso valore, ma senza alternarli.
- **Aggiornamento delle preferenze**, ogni 15 secondi: costava 164 ms di CPU su un telefono simulato, ora 47.

**Il valore peggiorato sul desktop**: il lavoro totale è quasi uguale (629 e 658 ms), ma si concentra in blocchi più lunghi. Uno, di circa 75 ms, è stato tolto dopo questa misura (`07f96c7`). Rimisurato su `07f96c7` con il PC più carico, in 5 coppie: 219 ms prima, 196 dopo. Il peggioramento non si vede più, ma con quel carico non è una prova che sia sparito.

**Quanto fidarsi**
- Il PC era condiviso con altri lavori: contano i rapporti, non i valori assoluti.
- Il telefono è Chrome con CPU rallentata 4 volte e rete a 20 Mbit/s, non un telefono vero.
- Seconda misura sul telefono simulato, su `07f96c7` con il PC più carico: pronto da 1.614 a 1.026 ms, primo disegno da 744 a 332, blocchi da 1.871 a 1.687. I primi due guadagni si confermano; quello sui blocchi è incerto (-10% contro -45%).
- Archivi e foto sono finti.
- Nelle raffiche del server le prime due coppie su cinque sono scartate: anche la riga di controllo variava di oltre il 20%.
- **Scontorno**: un rallentamento fino a circa l'8% non si può escludere. Le prime due coppie davano +18%, oltre il limite fissato (15%). Se ne sono aggiunte tre, con la regola scritta prima: totale -1%, mediana dei rapporti +5%.

## 2. Che cosa è cambiato

**Client**
- La prima schermata scarica solo il suo codice; viste e pannelli arrivano quando il browser è libero. Un clic troppo presto aspetta il file, e vale l'ultima scelta.
- All'avvio la pagina si monta una volta sola e chiede ogni cosa una volta sola.
- Le immagini non si ridisegnano più a ogni aggiornamento delle preferenze.
- Il service worker non tiene più una cache di immagini e cancella quella vecchia.

**Server**
- **Lock dell'archivio**: le richieste contemporanee di un processo condividono un solo file di lock, che resta 100 ms dopo l'ultima. Manutenzione, journal, `fsync` e scritture atomiche sono quelli di prima. All'avvio si tolgono i lock dei processi morti, mai quelli di un processo vivo. Prova di carico: 4.112 scritture e 205 manutenzioni in 40 s, nessuna sovrapposizione (script fuori dal repo).
- **File statici**: compressi dalla build. Quelli sotto `/assets/` restano in cache un anno, tutto il resto si rivalida a ogni visita.
- **Rotta `/_ipx`**: tolta, non la usava più nessuno. Ora risponde 404.
- **Scontorno**: una sola opzione di onnxruntime, `enableCpuMemArena: false` in `scripts/import-job-api.mjs`. Stessi pixel in 10 prove su 10.

**App desktop e pacchetti**
- Dal pacchetto Windows escono `DirectML.dll`, `dxcompiler.dll` e `dxil.dll`: servono solo alla GPU, che Wardrobe non usa.
- Entrano solo i pacchetti che il server carica davvero. Lo smoke test ora esegue un piccolo modello e prova WebP con trasparenza e JPEG con profilo colore.
- All'avvio i due controlli della porta partono insieme, e quello di salute non fa più aspettare il segnale "pronto".

**Test cambiati**
- Quello sul bundle chiedeva la mappa del server: ora chiede che non ci sia, perché Node non la legge.
- Quelli sulla rotta `/_ipx` ora si aspettano 404.

## 3. Differenze volute

- **Declutter**: la scorciatoia ora c'è sempre. Prima due richieste in gara la facevano sparire circa una volta su due.
- **Foto**: quelle delle stagioni e le quattro guide della configurazione sono ricompresse, da 7,8 a 2,2 MB, con le stesse dimensioni.
- **CSS**: uguale meno 45 righe mai usate.

## 4. macOS

Nessuno ha provato l'app a mano su macOS: vale solo la CI, su Apple Silicon.

| Controllo in CI | Esito su `07f96c7` |
| --- | --- |
| Pacchetto desktop: test, preparazione, avvio e smoke test (`desktop-smoke`) | **verde**: i pacchetti ridotti bastano anche su macOS |
| Test Rust, quindi la modifica all'avvio (`desktop-rust`) | **non eseguito** |
| Test della radice e build web, quindi i lock condivisi (`build`) | **non eseguito** |

I due lavori mancanti non sono falliti: GitHub non aveva runner macOS liberi e li ha annullati dopo circa 15 minuti di coda, in tutti e tre i tentativi su questo commit (l'ultimo alle 17:15). Prima del merge vanno rilanciati, con l'account proprietario del repo:

```bash
gh workflow run ci.yml --ref perf/taskforce
gh workflow run desktop.yml --ref perf/taskforce
```

I tempi dell'app desktop sono misurati solo su Windows. Le DLL per la GPU riguardano solo Windows.

## 5. Da decidere

| Proposta | Guadagno | Che cosa manca |
| --- | --- | --- |
| **Pulizia dei file vecchi nell'aggiornamento Windows** | quasi 100 MB su disco per chi aggiorna | L'aggiornamento automatico non disinstalla la versione precedente: restano circa 4.500 file inutili, che nemmeno la disinstallazione toglie. L'app funziona lo stesso (provata in una cartella mista). La correzione è pronta sul ramo `perf/c-nsis-cleanup`, un commit: provata con un piccolo installer su cartelle finte, manca un aggiornamento vero. Trovata dopo il termine per le modifiche al pacchetto. |
| **Miniature** | galleria da telefono da 44,1 a 7,6 MB (99 capi) | cache su disco, prova con foto a profilo P3, confronto visivo. In locale la prima apertura sarebbe più lenta (1,8 s contro 1,3). Prototipo: ramo `perf/a-thumbs-proto` |
| **JSON compressi** | catalogo di 300 capi da 485 a 47 kB | rende solo da remoto |
| **`onnxruntime-web` sostituito da un pacchetto vuoto** | 134 MB in ogni clone | provato solo su Windows, in isolamento |
| **Foto di outfit, Inspo, wishlist e cheat sheet in cache** | non misurato | oggi si riscaricano a ogni vista |
| **Una sola ispezione dei cataloghi all'avvio** | non misurato | tocca le migrazioni dei dati: serve un profilo |
| **Elenco virtuale in Wardrobe** | con 300 capi tornare alla scheda blocca un telefono simulato per circa mezzo secondo, come prima | creare meno schede cambia DOM e scorrimento, quindi era fuori dal vincolo sull'interfaccia |
| **Node ridotto nell'app** | una parte dei 23,6 MB che Node occupa nell'installer | richiede una build propria, senza le firme ufficiali |
| **`check:local` con passi in parallelo** | non misurato | da provare a macchina libera |

Consiglio di includere la pulizia dei file vecchi già nella prima versione con queste modifiche: è lì che i file inutili nascono.

**Difetti trovati, non corretti** (c'erano già prima)
- In Overview › Outfits il suggerimento sparisce per un istante ogni 15 secondi.
- Se `.archive-control/gate.lock` resta vuoto, o contiene il numero di un altro processo ancora vivo, il server non parte.

## 6. Tentativi scartati

- Cache del codice V8 per il server: nessun guadagno oltre il rumore, in due prove indipendenti.
- Prototipi fuori dalla build: Rollup li toglie già.
- Cicli fermi a pagina nascosta: il browser li rallenta già.
- Strumenti di build in `devDependencies`: nessun guadagno, e si romperebbe chi usa `NODE_ENV=production`.
- Cache in memoria dei cataloghi: leggerli costa 3,9 ms, e altri processi scrivono gli stessi file.
- Classi CSS mai usate: 1-3 kB, ma cambierebbe il CSS.

## 7. Controlli

| Controllo | Esito |
| --- | --- |
| Test della radice, Windows | 673: 660 verdi, 0 rossi, 13 saltati |
| Test desktop, Windows | 22 + 57 verdi |
| Test Rust, Windows | 117 verdi, 2 da lanciare a mano |
| Smoke test del pacchetto Windows, da una cartella pulita con i file dell'installer | verde |
| CI Windows su `07f96c7` | verde |
| CI macOS | vedi sezione 4 |
| Revisione incrociata tra i tre agenti | nessun difetto nelle modifiche |
| Confronto visivo, build di produzione, desktop e telefono | 117 superfici su 117 identiche in ciascuna skin; pixel diversi solo nelle foto ricompresse e per rumore di decodifica |
| Cambio vista e apertura di un capo, telefono simulato, 300 capi (5 coppie) | nessuna differenza sicura tra base e ramo |
| Risposte di 10 API, base contro ramo | 9 identiche byte per byte; `preferences/wear` cambia solo in `rank`, che dipende dall'ora |

- **Test saltati**: 13 su Windows, gli stessi di prima. 11 chiedono un `data/library.json` vero, 1 i collegamenti simbolici, 1 SIGTERM.
- **Test sensibili al carico**: tre test sui lock dell'archivio hanno superato il loro limite di tempo con la CPU al 100%. A macchina più libera sono verdi, e non sono stati modificati.
- **Non provato**: l'installazione vera e l'aggiornamento da una versione precedente, Safari, un telefono vero, i lettori di schermo, lo scontorno su foto vere.

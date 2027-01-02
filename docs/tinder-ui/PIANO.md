# Tinder della UI: piano delle carte

19 carte, un elemento per carta, una o due proposte. Le scelte valgono in qualunque combinazione. "Oggi" è la copia dell'app vera (skin neumorfica) con dati finti. **D** = desktop 1280×800, **T** = telefono 390×844. ⚙ = serve una funzione nuova; ↺ = tocca una scelta già scritta nei documenti.

Il piano è stato criticato da un secondo agente il 2026-12-31 prima di disegnare: difetti corretti dove erano descritti male, tre carte tolte (dettaglio "In 1 outfit", errore della foto, quiz dei colori), tre aggiunte (revisione dell'import, peso del pulsante AI, Impostazioni).

Lo stesso giorno le 25 carte sono diventate 19: quelle in contrasto tra loro sono ora una decisione sola, con due soluzioni complete. Unite: azioni in alto, testata di Overview e barra a sinistra (N1); testata del telefono e inizio della pagina outfit (N2); filtri e griglia (G1); pannello e azioni del capo (C1); composizione e filtri della scelta (O2). Le categorie come tessere sono state tolte: ripetevano gli scaffali.

Regole: colori e rilievi della skin (D5–D22 di [neumorphic-restyle-plan.md](../neumorphic-restyle-plan.md)), un solo primario per zona, i capi restano gli unici oggetti colorati. Dati che l'app ha già: usi per capo, outfit per capo, stati `sell`/`donate`/`archived`, tag, colore, data di aggiunta, valigie. L'uso per outfit non c'è (⚙).

| Id | Elemento | Difetto oggi | A | B |
| --- | --- | --- | --- | --- |
| N1 D | Barra a sinistra, titolo e azioni in alto (tutte le pagine) | "Overview" non dice cosa contiene; due titoli e due primari; gli strumenti occasionali pesano come Add clothes | Tutto nella barra: voci con i numeri, gruppo Tools, un titolo e un'azione per pagina ↺ | Barra corta: sezioni come schede accanto al titolo, strumenti in riquadri dentro Wardrobe |
| N2 T | Testata e comandi del telefono | Cinque tondi senza nome, 400 px di comandi prima del primo outfit | Una riga di comandi con il nome, solo quelli della pagina; quiz sottile | Un + solo al centro della barra in basso; quiz nella griglia ↺ |
| G1 D | Ricerca, filtri e griglia di Wardrobe | Nessuna ricerca né ordine né numeri; 8 capi per schermata | Ricerca, ordine ⚙, numeri e sei colonne | Scaffali per categoria al posto dei filtri, sopra la ricerca |
| G2 D | Didascalia del capo | Ripete la categoria, non dice se lo metti | Ultimo uso e outfit | Pulsante "Wear" sulla scheda ⚙ |
| G3 D | Revisione dei capi importati | Approve è sotto il bordo; la coda ancora più giù | Coda in alto, campi essenziali, azioni sempre in vista | Tutti i capi insieme, si approva in un colpo ⚙ |
| C1 D | Pannello del capo e sue azioni | La foto occupa metà altezza; dietro "⋯" c'è solo Delete | Largo su due colonne, con barra fissa in basso ⚙ | Stretto, foto piccola accanto al nome, menu completo di fianco ⚙ |
| C2 D | Foto AI e azioni dell'outfit | Due primari; il più vistoso è quello a pagamento | Foto AI discreta, "Wore it today" unico primario | Interruttore Pieces / On model sulla foto |
| C3 T | Categoria, tag, colori | Tre righe alte e un codice esadecimale | Un blocco di etichette ⚙ | Due riquadri grandi e i tag sotto ⚙ |
| O1 D | Elenco degli outfit | Due outfit enormi per schermata, capi sparsi nel vuoto | Quattro per riga, capi raccolti | Righe con capi e "Wore it" |
| O2 D | Finestra per comporre un outfit | Tre righe fisse di filtri; capi scelti piccoli in un riquadro vuoto | Filtri in una riga e un posto per tipo di capo | Filtri in colonna a sinistra e vassoio in basso |
| O3 T | Carta del suggerimento | Si vedono un capo e mezzo su tre e nessun motivo | Capi grandi insieme e motivo in vista | – |
| P1 D | Selezione multipla | Colonna riservata sempre vuota, poi solo tag | Griglia piena e barra in basso ↺ ⚙ | Tabella da confrontare |
| F1 D | Editor del foglio | Due primari e anteprima tagliata | Foglio intero, un solo primario | – |
| I1 D | Fonti e desideri | "All" non mostra tutto; categorie vuote in fila | Due schede: Looks e Wishlist | Una pagina sola, look sopra e desideri sotto |
| I2 D | Dettaglio del look | Foto tagliata, i capi trovati non si vedono, campi attaccati | Foto intera, capi trovati, righe come nel capo | – |
| T1 D | Schede delle valigie | Mostra quattro capi qualsiasi e fa fare il conto | Mostra ciò che manca | Righe: da preparare sopra, pronte sotto ↺ |
| T2 T | Lista della valigia | Fatte e da fare mescolate, cinque capi per schermata | Da mettere sopra, già dentro in fondo ↺ | Tessere con foto grande |
| R1 D | Declutter | 41 capi uno per volta, senza dire quanto li hai usati | Molti insieme | Uno per volta con i fatti accanto |
| R2 D | Esporta e importa | Testi tecnici, importazione nascosta sotto, lingua diversa dal resto | Scelte in riquadri, note chiuse ↺ | Due porte: esporta o ripristina ↺ |

Difetti piccoli che non chiedono una scelta, da correggere comunque: nell'outfit in errore il messaggio è attaccato al titolo; nel dettaglio di un look "Notes" è attaccato al campo sopra; sul telefono "Wore it" copre il viso nella foto.

Corretti il 2027-01-02 con C2, I2 e O1 (vedi [DECISIONI.md](DECISIONI.md)).

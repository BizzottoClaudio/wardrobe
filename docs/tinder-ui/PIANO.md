# Tinder della UI: piano delle carte

25 carte, un elemento per carta, una o due proposte. "Oggi" è la copia dell'app vera (skin neumorfica) con dati finti. **D** = desktop 1280×800, **T** = telefono 390×844. ⚙ = serve una funzione nuova; ↺ = tocca una scelta già scritta nei documenti.

Il piano è stato criticato da un secondo agente il 2026-12-31 prima di disegnare: difetti corretti dove erano descritti male, tre carte tolte (dettaglio "In 1 outfit", errore della foto, quiz dei colori), tre aggiunte (revisione dell'import, peso del pulsante AI, Impostazioni).

Regole: colori e rilievi della skin (D5–D22 di [neumorphic-restyle-plan.md](../neumorphic-restyle-plan.md)), un solo primario per zona, i capi restano gli unici oggetti colorati. Dati che l'app ha già: usi per capo, outfit per capo, stati `sell`/`donate`/`archived`, tag, colore, data di aggiunta, valigie. L'uso per outfit non c'è (⚙).

| Id | Elemento | Difetto oggi | A | B |
| --- | --- | --- | --- | --- |
| G1 D | Azioni in alto | Aggiungere un capo pesa come tre strumenti usati ogni tanto | Strumenti in un gruppo della sidebar ↺ | Tre riquadri con spiegazione sotto il titolo |
| G2 D | Filtri | Nessuna ricerca né ordine; non si sa quanti capi ha ogni categoria | Ricerca, ordine ⚙ e categorie con il numero | Categorie come tessere con sagoma e numero |
| G3 D | Griglia | 8 capi per schermata, nessuna intestazione tra le categorie | Uno scaffale per categoria | Griglia fitta a 6 colonne |
| G4 D | Didascalia del capo | Ripete la categoria, non dice se lo metti | Ultimo uso e outfit | Pulsante "Wear" sulla scheda ⚙ |
| G5 D | Revisione dei capi importati | Approve è sotto il bordo; la coda ancora più giù | Coda in alto, campi essenziali, azioni sempre in vista | Tutti i capi insieme, si approva in un colpo ⚙ |
| C1 D | Pannello del capo | La foto occupa metà altezza, il resto finisce sotto | Largo: foto a sinistra, dati a destra | Stretto: foto piccola accanto al nome |
| C2 D | Foto AI e azioni dell'outfit | Due primari; il più vistoso è quello a pagamento | Foto AI discreta, "Wore it today" unico primario | Interruttore Pieces / On model sulla foto |
| C3 T | Categoria, tag, colori | Tre righe alte e un codice esadecimale | Un blocco di etichette ⚙ | Due riquadri grandi e i tag sotto ⚙ |
| C4 D | Azioni sul capo | Dietro "⋯" di solito c'è solo Delete | Barra fissa in basso ⚙ | Menu completo ⚙ |
| O1 D | Testata di Overview | Due titoli e due primari | Il titolo è la sezione e l'azione è la sua ↺ | Le sezioni come schede accanto al titolo |
| O2 D | Elenco degli outfit | Due outfit enormi per schermata, capi sparsi nel vuoto | Quattro per riga, capi raccolti | Righe con capi e "Wore it" |
| O3 T | Inizio della pagina outfit | 400 px di comandi prima del primo outfit | Una riga sola, quiz sottile | Comandi in basso vicino al pollice, quiz nella griglia ↺ |
| O4 D | Composizione del nuovo outfit | Capi piccoli in colonna in un riquadro vuoto | Un posto per tipo di capo | Vassoio in basso con capi, nome e Save |
| O5 D | Filtri della scelta capi | Tre righe fisse prendono un quarto dell'altezza | Una riga sola | Colonna a sinistra |
| O6 T | Carta del suggerimento | Si vedono un capo e mezzo su tre e nessun motivo | Capi grandi insieme e motivo in vista | – |
| P1 D | Selezione multipla | Colonna riservata sempre vuota, poi solo tag | Griglia piena e barra in basso ↺ ⚙ | Tabella da confrontare |
| F1 D | Editor del foglio | Due primari e anteprima tagliata | Foglio intero, un solo primario | – |
| I1 D | Fonti e desideri | "All" non mostra tutto; categorie vuote in fila | Due schede: Looks e Wishlist | Una pagina sola, look sopra e desideri sotto |
| I2 D | Dettaglio del look | Foto tagliata, i capi trovati non si vedono, campi attaccati | Foto intera, capi trovati, righe come nel capo | – |
| T1 D | Schede delle valigie | Mostra quattro capi qualsiasi e fa fare il conto | Mostra ciò che manca | Righe: da preparare sopra, pronte sotto ↺ |
| T2 T | Lista della valigia | Fatte e da fare mescolate, cinque capi per schermata | Da mettere sopra, già dentro in fondo ↺ | Tessere con foto grande |
| M1 T | Testata del telefono | Cinque tondi senza nome attaccati al titolo | Titolo, + e ingranaggio; strumenti con nome sotto | Il + al centro della barra in basso |
| S1 D | Barra laterale | "Overview" non dice cosa contiene; Settings sempre aperto | Tutto al primo livello con i numeri ↺ | – |
| S2 D | Declutter | 41 capi uno per volta, senza dire quanto li hai usati | Molti insieme | Uno per volta con i fatti accanto |
| S3 D | Esporta e importa | Testi tecnici, importazione nascosta sotto, lingua diversa dal resto | Scelte in riquadri, note chiuse ↺ | Due porte: esporta o ripristina ↺ |

Difetti piccoli che non chiedono una scelta, da correggere comunque: nell'outfit in errore il messaggio è attaccato al titolo; nel dettaglio di un look "Notes" è attaccato al campo sopra; sul telefono "Wore it" copre il viso nella foto.

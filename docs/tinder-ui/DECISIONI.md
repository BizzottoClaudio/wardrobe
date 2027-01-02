# Decisioni sull'interfaccia, dal Tinder della UI

Scelte dall'utente il 2027-01-01 sulle 19 carte di [PIANO.md](PIANO.md). Le risposte originali sono in [risposte.md](risposte.md). Dove una decisione contraddice un piano precedente, vale questa. **Realizzate il 2027-01-02** tranne G2 (ancora aperta): lo stato di ogni punto è in fondo.

Le righe "Da fare" e "Come si incastrano" sono letture dell'agente, non scelte dell'utente.

## Cosa cambia

| Id | Decisione | Da fare, oltre al disegno |
| --- | --- | --- |
| N1 | Su desktop sparisce "Overview". La barra a sinistra ha Wardrobe, Outfits, Cheat sheets, Inspo, Travel, ognuna con il suo numero, e sotto un gruppo **Tools**: How do I look?, My colours, Declutter. Ogni pagina ha un titolo solo e in alto la sua sola azione principale: Add clothes in Wardrobe, + Outfit in Outfits, New suitcase in Travel. Una foto trascinata si importa da qualunque pagina | Sostituisce Overview con le sue sotto-voci e "Add clothes" su ogni pagina ([travel-suitcases-plan.md](../travel-suitcases-plan.md)) |
| N2 | Sul telefono un solo **+** al centro della barra in basso, che crea la cosa giusta per la pagina. In alto restano Suggest (negli outfit) e "⋯" con strumenti e impostazioni. L'invito al quiz dei colori è una scheda nella griglia | – |
| G1 | Wardrobe ha una riga con ricerca (nome, colore, tessuto) e ordine, le categorie con il numero di capi, e sei capi per riga su desktop | Ordine: nuovo. Ricerca: da Pieces |
| G3 | I capi trovati in una foto si rivedono tutti insieme, con nome, categoria e colore da correggere sul posto, e si approvano in un colpo. I dettagli si aprono sul singolo capo | Approvazione multipla: una chiamata per capo alla route che c'è già; se una fallisce, le altre restano valide e quella resta in revisione |
| C1 | Il pannello del capo è largo: foto a sinistra, dati a destra, senza scorrere. In basso sempre **Wear today** (unico rosso) e **Add to outfit**. La foto AI è un pulsante chiaro. Sul telefono una colonna, con la stessa barra | Uso del singolo capo: segnale nuovo nel registro degli usi |
| C2 | Nel pannello di un outfit un interruttore sopra la foto: **Pieces** / **On model**. Il pulsante AI, il tempo e la qualità stanno solo dentro On model | – |
| C3 | Categoria e colore sono due riquadri grandi, con il colore vero e il suo nome; i tag sotto, tutti in vista. Vale su telefono e desktop | Nome del colore dal codice; il codice si vede aprendo il colore |
| O1 | Outfit quattro per riga, capi raccolti. Sotto, sempre leggibili: nome, ultima volta, "Wore it" | Ultima volta per outfit: si ricava dal registro, dove ogni uso elenca i capi |
| O2 | Finestra di composizione: categorie e tag in colonna a sinistra con i numeri, capi scelti in un vassoio in basso con nome e Save. Su finestra stretta la colonna si chiude | – |
| F1 | Editor del foglio: a destra il foglio intero; a sinistra titolo, descrizione e capi; in basso scarica, abbellisci con l'AI, salva. Un solo pulsante rosso, Save | – |
| I1 | Inspo in una pagina sola: sopra i look, sotto la wishlist, ogni desiderio con la foto da cui viene. Niente filtri | – |
| I2 | Dettaglio di un look: foto intera, accanto i capi trovati da toccare, sotto note e categoria in righe. "Re-detect items" piccolo, sotto i capi | – |
| T1 | La scheda di una valigia dice quanti capi mancano ("9 to pack") e mostra quelli. Finita: "Ready". Vuota: invito a riempirla | – |
| T2 | Sul telefono i capi della valigia sono tessere con foto grande, due per riga: un tocco li mette dentro, la "i" apre la scheda. Filtri All / To pack / Packed come oggi | – |
| R1 | Declutter uno alla volta, foto dimezzata e accanto i fatti: da quando ce l'hai, quante volte l'hai messo, in quali outfit sta. Keep è il pulsante principale | "Decide later": manda il capo in fondo alla fila |
| R2 | Esporta e importa: tre riquadri da confrontare, note tecniche chiuse, importazione sempre in vista in fondo. **Testi in inglese** | Sostituisce la scelta precedente dell'italiano: la carta lo diceva e invitava a scrivere una nota per tenerlo, e non ci sono note |

## Cosa resta com'è

- **O3**, la carta di un suggerimento sul telefono.
- **P1**, la selezione di più capi in Pieces: colonna di selezione a destra e aggiunta di un tag.

## Ancora aperta

- **G2**, cosa dice la scheda di un capo: scartate sia "Quando l'hai messo" sia "Segnalo dalla griglia". Due proposte nuove, disegnate sopra G1 e N1, sono in [tinder-ui-2-scheda-capo](../tinder-ui-2-scheda-capo/). Fino alla risposta la scheda resta com'è.

## Come si incastrano

- **Pieces (N1 + G1 + P1).** Pieces diventa la seconda vista di Wardrobe, per sistemare, e dentro non cambia. Ricerca e filtri sono gli stessi per le due viste.
- **Telefono (N1 + N2).** La barra in basso tiene quattro voci e il +. La voce "Overview" si chiama Outfits e le sue schede sono Outfits e Cheat sheets; Pieces si apre da Wardrobe. In Inspo il + aggiunge una foto.
- **Uso di un capo (C1 + R1).** "Wear today" conta un uso per capo al giorno, anche se lo stesso giorno si registra un outfit che lo contiene. Vale come giorno registrato per sbloccare Declutter.
- **Foto AI (C1 + C2).** L'interruttore è solo nell'outfit; nel capo resta il pulsante chiaro.
- **Nome del colore (C3 + G3).** Una funzione sola, usata ovunque compaia un colore.
- **Look morbido e Classic.** I componenti sono gli stessi, quindi la nuova disposizione vale per entrambi; ognuno tiene i suoi colori e rilievi.

## Ordine di lavoro proposto

1. Navigazione (N1, N2): sposta le pagine su cui lavorano gli altri passi.
2. Dati: uso del singolo capo, ultima volta per outfit, nome del colore.
3. Guardaroba e capo (G1, C1, C3, poi G2).
4. Outfit (O1, O2, C2) e fogli (F1).
5. Importazione (G3), Inspo (I1, I2), valigie (T1, T2), Declutter (R1), esportazione (R2): indipendenti tra loro.

Con questi vanno corretti i tre difetti piccoli elencati in fondo a PIANO.md.

## Stato della realizzazione

Realizzate il 2027-01-02, un agente per punto, unite in `main` in tre ondate (`e3a239e`, `37ca73c`, poi l'ultima). Il commit è quello del ramo del punto.

| Id | Stato | Commit | Decisioni prese realizzando |
| --- | --- | --- | --- |
| N1 A | fatto | d55189d | Modello delle pagine in `src/navigation.js`; ogni pagina dichiara la sua azione con `<PageActions>`. Azioni: Add clothes, + Outfit, + Cheat sheet, Add Inspo, New suitcase. Nella barra restano sotto Settings le voci AI ed Export and import (il disegno mostra solo Settings: tenute come scorciatoia). Una scheda salvata su "overview" apre Outfits |
| N2 B | fatto | 6e6297a | Il + senza niente da creare (guardaroba vuoto, valigia aperta, archivio occupato) resta grigio e dice perché. L'invito al quiz è una scheda nella griglia degli outfit anche su desktop. Il chip dell'importazione resta in alto sul telefono solo mentre lavora o serve la configurazione |
| G1 A | fatto | 61fb0bb | Ricerca in `shared/wardrobe-browse.mjs`: nome, categoria, tag, nome del colore e codice; il tessuto si trova da nome e tag (non c'è un campo). Ordini: Category (predefinito, l'ordine di prima), Newest, Oldest, Name A–Z, Most/Least worn. Ricerca, categoria e ordine comuni a Gallery e Pieces, per la sessione |
| G3 B | fatto | 5a9cb1a | Nessuna route nuova: una chiamata per capo, in fila. Lo stesso pulsante approva il ritaglio o il capo finito. Più foto in attesa: schede in alto |
| C1 A | fatto | e0500b0 | Segnale nuovo `item_worn` (uno per capo al giorno, non conta se lo stesso giorno c'è un outfit che lo contiene; vale per sbloccare Declutter; non tocca l'ultima volta degli outfit); passa per export e import. Niente annulla, come "Wore it". Delete resta nel "⋯". Add to outfit apre la composizione con il capo scelto (`initialPieces`) e poi torna al capo |
| C2 B | fatto | 5385751 | Si apre su On model se c'è una foto (o è in corso o fallita), altrimenti su Pieces. La foto sta intera nella stessa cornice dei capi |
| C3 B | fatto | 5128a59 | Nome del colore: `colorName()` in `shared/colors.mjs`, costruito su `classifyColor` (quindi "Beige", non "Cream"). Componente `src/components/ItemDetails.jsx` |
| O1 A | fatto | 3e64f04 | Ultima volta per outfit ricavata dal registro (`deriveOutfitWear`), niente dati nuovi. Un uso vale per gli outfit con gli stessi capi, anche se poi un capo è uscito dal guardaroba |
| O2 B | fatto | b5f9543 | Solo la composizione degli outfit usa la nuova disposizione; i selettori di Travel e dei fogli restano com'erano. La colonna si chiude sotto 1080 px in un pulsante Filters. Tolta l'anteprima impilata: il vassoio la sostituisce |
| F1 A | fatto | f472f89 | Dimensione dei capi in un menu (50–150%) al posto di −/+; su telefono una colonna sola al posto delle schede Pieces/Preview |
| I1 B | fatto | acf57b6 | Con tutto vuoto un solo invito. Il legame desiderio → foto è `sourcePinId`, letto nel browser |
| I2 A | fatto | b6cbcc7 | Aprire un capo trovato chiude il look e lo riapre alla chiusura del capo. Le note si salvano anche chiudendo con Esc |
| T1 A | fatto | b17cbbd | "Ready to go" senza foto, come nel disegno. Vuota: Add pieces apre il selettore sulla lista |
| T2 B | fatto | dab17a3 | Tessere fino a 860 px (anche la finestra stretta), in una griglia sola senza titoli di categoria, nell'ordine per categoria |
| R1 B | fatto | 074ab16 | "Decide later" vale per la sessione, nessun dato nuovo. Tasti K, S, D, L. I candidati portano anche `addedAt`, `wearCount`, `outfits` |
| R2 A | fatto | 10ad5cc | Tutto in inglese, scheda "Export and import". I messaggi del server restano in italiano perché l'app desktop li legge: il pannello mostra un suo testo inglese per ogni codice |
| G2 | aperta | – | Aspetta la risposta alla carta in [tinder-ui-2-scheda-capo](../tinder-ui-2-scheda-capo/) |

I tre difetti piccoli in fondo a [PIANO.md](PIANO.md) sono corretti: il messaggio d'errore dell'outfit (C2), "Notes" nel dettaglio di un look (I2), "Wore it" sul viso al telefono (O1).

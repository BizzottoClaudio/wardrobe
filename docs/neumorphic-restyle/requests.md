# RICHIESTE raccolte dai passi

Tenuto dal COORDINATOR. N20 le applica per file; le voci per un'altra area vanno passate nel brief di quel passo.

| Da | Per | Richiesta | Stato |
| --- | --- | --- | --- |
| N03 | N20 (`tokens.css`) | Token `--neu-float-0`: ombra galleggiante corta, entro 16px. Oggi il composer usa `0 0 0 2px var(--neu-rim), 0 0 0 3px var(--line), 0 3px 8px var(--neu-shade)` | aperta |
| N03 | N04 | `.viewer-icon-close` prende fondo e ombra da `.icon-button` (N03): N04 ne decide solo posizione e misura | aperta |
| N03 | N12 | `.viewer-toolbar__button` (⋯ e ✕ sulla foto del capo) è ancora vetro: rialzato sul palco, galleggiante su fondo pieno sopra una foto | aperta |
| N03 | N09, N10, N14 | Il disabilitato di base mette `opacity: 1` e batte `.45` di `google-drive-storage.css:47`: un trattamento diverso va in `backup.css`. "+ Outfit" è di N03, N14 non lo tocca | aperta |
| N03 | N20 (JSX) | Facoltativa: `aria-busy` su `.generate-button__main`; oggi il CSS riconosce l'attesa da `:has(.modeled-photo-spinner)` | aperta |
| N07 | N05 | Tooltip della sidebar compressa ancora scuro; in `forced-colors` il pulsante fantasma di apertura mostra un bordo tondo che viene da Button | aperta |
| N07 | Checkpoint A (utente) | Sidebar e pagina hanno lo stesso colore (`--paper` → `--neu-ground`): le separa solo un filo. Alternativa: un tono appena diverso per la sidebar | aperta |
| N06 | N14 | `overview.css:209` `.overview-card.is-checked .gallery-item__art` è battuta dalla skin: la card spuntata in Overview perde l'anello. Riscriverla come `.gallery-item.selected`: `--neu-selected-card` su `::before` più spunta | aperta |
| N06 | N17 | `.piece-picker__art` copia cornice e pedana di N06 (`raised-2` + `::before` incavato con `--neu-stage`) | aperta |
| N06 | N20 (`tokens.css`) | Facoltativa: `--neu-stage-inset: 7px`, margine di pedana e cornice comune a N06, N14, N17 | aperta |
| N06 | N20 (test) | `--hot-card-accent` (definito in `hot-cards.css`) non è tra i token noti al test: la skin non lo può nominare | aperta |
| N05 | passo libero `ui-extra.css` | In `forced-colors` la Checkbox perde il bordo (è un anello inset): serve un bordo vero come il radio | aperta |
| N05 | N20 (JSX) | Facoltativa: `aria-busy="true"` sui pulsanti in attesa, per tenerli rialzati invece che disabilitati; il CSS ha già il gancio | aperta |
| N05 | N20 (`tokens.css`) | Facoltativa: `--neu-knob` per pomello dell'interruttore e radio scelto, oggi composti da `--neu-shade-deep` e `--neu-shade` | aperta |
| N05 | Checkpoint A (utente) | In `forced-colors` ogni pulsante non-link ha un bordo `ButtonText`, anche i fantasma (es. apertura della sidebar). Toglierlo sui fantasma è una riga | aperta |

# RICHIESTE raccolte dai passi

Tenuto dal COORDINATOR. N20 le applica per file; le voci per un'altra area vanno passate nel brief di quel passo.

| Da | Per | Richiesta | Stato |
| --- | --- | --- | --- |
| N03 | N20 (`tokens.css`) | Token `--neu-float-0`: ombra galleggiante corta, entro 16px. Oggi il composer usa `0 0 0 2px var(--neu-rim), 0 0 0 3px var(--line), 0 3px 8px var(--neu-shade)` | aperta |
| N03 | N04 | `.viewer-icon-close` prende fondo e ombra da `.icon-button` (N03): N04 ne decide solo posizione e misura | aperta |
| N03 | N12 | `.viewer-toolbar__button` (⋯ e ✕ sulla foto del capo) è ancora vetro: rialzato sul palco, galleggiante su fondo pieno sopra una foto | chiusa da N12 |
| N03 | N09, N10, N14 | Il disabilitato di base mette `opacity: 1` e batte `.45` di `google-drive-storage.css:47`: un trattamento diverso va in `backup.css`. "+ Outfit" è di N03, N14 non lo tocca | chiusa da N09, N10, N14 |
| N03 | N20 (JSX) | Facoltativa: `aria-busy` su `.generate-button__main`; oggi il CSS riconosce l'attesa da `:has(.modeled-photo-spinner)` | aperta |
| N07 | N05 | Tooltip della sidebar compressa ancora scuro; in `forced-colors` il pulsante fantasma di apertura mostra un bordo tondo che viene da Button | aperta |
| N07 | Checkpoint A (utente) | Sidebar e pagina hanno lo stesso colore (`--paper` → `--neu-ground`): le separa solo un filo. Alternativa: un tono appena diverso per la sidebar | aperta |
| N06 | N14 | `overview.css:209` `.overview-card.is-checked .gallery-item__art` è battuta dalla skin: la card spuntata in Overview perde l'anello. Riscriverla come `.gallery-item.selected`: `--neu-selected-card` su `::before` più spunta | chiusa da N14 |
| N06 | N17 | `.piece-picker__art` copia la card di N06: solo `raised-2`, senza pedana (D6 rivista) | chiusa da N17 |
| N06 | N20 (`tokens.css`) | Facoltativa: `--neu-stage-inset: 7px`, margine di pedana e cornice comune a N06, N14, N17 | superata: la card dei capi non ha più pedana (D6 rivista) |
| N06 | N20 (test) | `--hot-card-accent` (definito in `hot-cards.css`) non è tra i token noti al test: la skin non lo può nominare | superata: le hot card sono state tolte con `a1715c1` |
| N05 | passo libero `ui-extra.css` | In `forced-colors` la Checkbox perde il bordo (è un anello inset): serve un bordo vero come il radio | aperta |
| N05 | N20 (JSX) | Facoltativa: `aria-busy="true"` sui pulsanti in attesa, per tenerli rialzati invece che disabilitati; il CSS ha già il gancio | aperta |
| N05 | N20 (`tokens.css`) | Facoltativa: `--neu-knob` per pomello dell'interruttore e radio scelto, oggi composti da `--neu-shade-deep` e `--neu-shade` | aperta |
| N05 | Checkpoint A (utente) | In `forced-colors` ogni pulsante non-link ha un bordo `ButtonText`, anche i fantasma (es. apertura della sidebar). Toglierlo sui fantasma è una riga | aperta |
| N04 | N16 (`outfits.css`) | Ridichiarare l'azzeramento di `.outfit-card-art .outfit-stack` e `.outfit-viewer-art .outfit-stack`: bordo trasparente, `background: none`, `box-shadow: 0 0 transparent`. Finché manca, un outfit senza capi mostra la pedana incavata dentro la card | chiusa da N16 |
| N04 | N16 (`suggestions.css`) | Verificare `.deck-card-stack` / `.deck-card-scroll .outfit-stack`: oggi pedana incavata, azzerare se la carta stessa fa da pedana | chiusa da N16 |
| N04 | N17 | Decidere se l'anteprima a pila del selettore tiene la pedana incavata | chiusa da N17: la tiene |
| N04 | N20 (`tokens.css`) | Se il pannello deve seguire `--neu-panel` invece di `--paper-warm`, rimappare `--paper-warm` nei token (la dissolvenza dell'hero segue); mai `background` su `.viewer` | aperta |
| N04 | N03 / N20 | `.icon-button` ha `border: 0` (`styles.css:1202`): in `forced-colors` il `border-color: ButtonText` di N03 non si vede senza un `1px solid transparent` | aperta |
| N08 | N20 / utente | `.top-action:disabled` ha `opacity: .45` nel CSS attuale e R9 vieta di toccarla: il disabilitato è più sbiadito del campionario. Permettere `opacity: 1` su `:disabled` di `.top-action*`, o togliere l'opacità da `styles.css` sotto la skin | aperta |
| N08 | N20 (`styles.css`) | Le `transition` di `.top-action` e `.ai-action` includono `box-shadow` (contro R7); toglierlo cambierebbe anche l'aspetto attuale, da confermare con `compare-default` | aperta |
| N08 | N09 | Badge T/P nella scheda AI di Settings da controllare contro il colore del pannello | chiusa da N09: leggibile in ogni modalità, nessuna modifica |
| N15 | N17 (`piece-picker.css`) | Controllare la colonna di anteprima accanto a `.cheat-tray`: le miniature del vassoio ora sono piccoli incavi (`--neu-stage`) | chiusa da N17 |
| N15 | N20 (`tokens.css`) | Facoltativa: token per "foglio appoggiato su una superficie"; oggi composto da `--neu-shade`: `0 1px 3px`, `0 6px 16px` | aperta |
| N15 | N20 (`cheat-sheets.css`), difetto attuale | Su telefono `.cheat-editor-panel` è più alto del suo riquadro (1112 px in 810 nel Classic), quindi `scrollIntoView` fa uscire la testata. Probabilmente le etichette `sr-only` assolute: provare `position: relative` su `.cheat-editor__left-pane` | aperta |
| N09 | N20 (`onboarding.jsx`), difetto attuale | La procedura guidata non ha `focusTrap`: Tab esce verso la pagina dietro; Settings la trappola ce l'ha | aperta |
| N19 | N21 | Ammettere come differenza del Classic, oltre alla scheda Appearance, padding, spazio e a capo delle schede di Settings su telefono (sotto 640px) | aperta |
| N19 | N20 (`ui/radio-group.jsx`) | Valutare di portare nel componente la correzione `forced-colors` del radio (puntini invisibili nel Classic), oggi solo nella scheda Appearance | aperta |
| N19 | N25 (`settings.css`) | Verificare in `forced-colors` la scheda attiva di Settings anche a 360px (a 390px si vede: bordo evidenziato) e che le quattro schede restino su una riga a 360px | aperta |
| N19 | N26 (`AGENTS.md`, `README.md`) | Settings ha quattro schede e l'aspetto si sceglie in Appearance; oggi i documenti citano tre schede e solo `localStorage` e `?skin=` | aperta |
| N13 | N20 (JSX) | `aria-pressed` su `.palette button`, `.sample-button` e `.color-quiz-options button`: la scelta esiste solo come classe | aperta |
| N13 | N20 (JSX) | `aria-busy` su `.drape-second-opinion` durante l'analisi: oggi sembra solo disabilitato | aperta |
| N13 | N20 o utente (JSX), difetto attuale | `.certified-group-title`: i colori in linea di Spring `#FF6F59` e Summer `#7E93AC` hanno poco contrasto sul pannello, anche nel Classic | aperta |
| N12 | N20 (JS), difetto attuale | Nella scheda del capo scorsa, Tab dall'ultimo comando torna su ✕ senza portarlo in vista; anche nel Classic | aperta |
| N13 | facoltativa | Titoli del test dei drappi e di "Pick your season" stretti sotto il titolo del pannello, anche nel Classic | aperta |
| N12, N13 | facoltativa | Bersagli piccoli su telefono: ✕ dei tag modificabili (18px) e dei campioni di tavolozza (16px) | aperta |
| N16 | N20 (`tokens.css`) | Conferma la richiesta di N03 per `--neu-float-0`: "Wore it" usa la stessa ricetta del composer; `--neu-float-1` si allarga troppo per una card su telefono | aperta |
| N11 | N20 (`tokens.css`) | Un valore per la scacchiera della pulizia dell'import: `--wash-1` nella skin scende da .045 a .025, quindi la scacchiera è più tenue che nel Classic (R19 vieta di scrivere la sfumatura) | aperta |
| N16 | N20 (`shared-photo.css` e proprietario della chiusura della scheda) | `background-color: Canvas` in `forced-colors`: la pillola di generazione e la chiusura sono trasparenti e spariscono su fondo chiaro; aggirato mettendo il fondo dietro ogni capo | aperta |
| N11 | N20 (`chrome.css`), difetto attuale | Su telefono la barra in basso copre la fine dei fogli Import e Mirror; anche nel Classic | aperta |
| N16 | N20 (`src/hooks/useDeckGesture.js:230`), difetto attuale | Quando una carta trascinata torna al suo posto la console dice "Cannot read properties of undefined (reading 'remove')"; forse `onComplete: clearPose` riceve un argomento (non verificato) | aperta |
| N16 | N20 (`suggestions.css` o disposizione del mazzo), difetto attuale | Le carte inferiori del mazzo coprono la parte alta del pulsante ♥; anche nel Classic | aperta |
| N16 | N17 (`piece-picker.css`) | `.piece-picker__notice` come `.outfit-outdated`: `color-mix` di `--brand-warm` al 7% su `--neu-panel` | chiusa da N17 |
| N10 | N20 (JSX) | Mettere i due avvisi offline in un solo contenitore che li impila: gli scostamenti fissi della skin presumono due righe su desktop e tre su telefono. Nel Classic si sovrappongono esattamente e coprono le azioni in alto, anche col fuoco | aperta |
| N10 | N20 (`src/cloudflare-r2-storage.css:116`), difetto attuale | Su telefono il chip R2 copre "Inspo" nella barra in basso nel Classic; corretto solo nella skin | aperta |
| N14 | N20 (`src/overview.css:75`), difetto attuale | Usare `box-shadow: var(--ring-focus)`: il token è già un'ombra intera, quindi la regola attuale non è valida e la ricerca nel Classic non ha anello di fuoco | aperta |
| N14 | N20 (`src/overview.css`), difetto attuale | Abbassare il `top` sticky del pannello di selezione su desktop sotto la testata: scorrendo titolo e chiusura ci finiscono sotto, anche nel Classic | aperta |
| N14 | N20 (JSX) | Cassetto di selezione su telefono: tenere in vista le card col fuoco o rendere inerte la pagina dietro; oggi Tab raggiunge card nascoste dal cassetto | aperta |
| N10 | N20 (`chrome.css` / testata telefono), difetto attuale | La pillola Declutter tocca la rotella a 390px su Wardrobe, anche nel Classic | aperta |
| N10 | N20 (`src/google-drive-storage.css`), difetto attuale | Aggiungere un colore per `.drive-dot.is-error`: nel Classic gli errori R2 mostrano un punto grigio | aperta |
| N10 | N20 (JSX) | Icona sugli avvisi Drive e R2: la ricetta Errore chiede bordo, icona e testo, e quasi tutti non hanno icona | aperta |
| N10 | N25 (`shared-controls.css`) / utente | Decidere se i pulsanti secondari dentro le card del backup vanno piatti: oggi sono rialzati dentro card rialzate, contro "mai sporgente dentro sporgente" | aperta |
| N10 | N20 (`tokens.css`) / utente | Separare `--error` dal colore brand: pulsanti distruttivi e primari sembrano quasi uguali | aperta |
| N10 | N20 (JSX) | Togliere le opzioni Drive "quale copia tenere" se sono ritirate: hanno stile ma non si raggiungono | aperta |
| N17 | N20 (`wardrobe.css`) | `object-fit: cover; filter: none` su `.gallery-item__art--photo img`: le foto Inspo non riempiono la cornice, con bande laterali e un'ombra | aperta |
| N17 | N20 (`wardrobe.css`) | In `forced-colors` `box-shadow: 0 0 transparent` su `.category-nav button.active`: lì `forced-color-adjust` è `none` e l'ombra resta | aperta |
| N17 | N20 (`shared-panel.css`) | In `forced-colors` fondo `--neu-well` a `.outfit-stack`: i capi scuri spariscono sul nero | aperta |
| N17 | N20 (`shared-panel.css`) | In `forced-colors` i fogli su telefono non hanno bordo visibile; probabilmente lo blocca un `!important` di `mobile-chrome.css` (R15) | aperta |
| N17 | N20 (`shared-controls.css`) | In `forced-colors` fondo pieno per la ✕ sopra una foto: si vede poco sul pin Inspo | aperta |
| N18 | N20 (`shared-controls.css`) | Segnaposto disabilitato in `--neu-ink-disabled`: oggi resta più scuro di un valore disabilitato | aperta |
| N17 | N20 (`inspo.jsx`), difetto attuale | Fermare la risalita del drop: con l'AI configurata, lasciare foto sulla zona Inspo apriva anche il dialogo di Import | aperta |
| N17 | N20 (`inspo.jsx`) | `tabIndex={-1}` sull'input file nascosto: è una seconda fermata di Tab invisibile | aperta |
| N17 | N20 (JSX), facoltativa | `scrollIntoView` quando un chip del selettore prende il fuoco: oggi l'anello di un chip a metà fuori dalla riga è tagliato (anche nel Classic) | aperta |

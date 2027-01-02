# Variante neumorfica dell'app web

> Dal 2027-01-02 la disposizione delle pagine (barra, Overview sparita, pannelli, griglie) segue [tinder-ui/DECISIONI.md](tinder-ui/DECISIONI.md); le regole del look D1–D22 restano valide.

Piano scritto a `96eaec8` (0.4.0), 2026-12-28, aggiornato il 2026-12-29 con le sei immagini di riferimento dell'utente. Stato: **in corso** (ramo `feat/neumorphic-skin`: onda 2 unita, checkpoint A superato, il neumorfico è già il predefinito per D14; onda 3 unita il 2026-12-29 (sei figli da `9ce1c96`; suite 814/816 con 2 saltati, build verde, CSS 70,5 kB gzip, +16,6 sulla partenza contro una stima di 5–9: da guardare in N23); N20 fatto; verifiche N21–N24 fatte (decisioni D19–D22, `:where()` divisi); correzioni N25 unite; in attesa del checkpoint B, come in [Esecuzione delle onde 3 e 4](#esecuzione-delle-onde-3-e-4)).

## Obiettivo

Aggiungere all'app web un secondo aspetto, **neumorfico e chiaro**, con i colori di oggi, che si può scegliere mentre l'app è in uso. L'aspetto attuale resta quello predefinito, non si cancella e non cambia.

Il piano è costruito per il lavoro in parallelo: ogni agente possiede uno o due file CSS e nessun altro. Un test fallisce se qualcuno scrive fuori dalla propria area.

Fuori ambito: `desktop/src` (pannello di controllo dell'app desktop), `src/prototypes/`, API, dati, testi, immagini esportate delle cheat sheet, tema scuro.

![Campionario](neumorphic-restyle/specimen-1280.webp)

## Cosa c'è già di pronto

In [neumorphic-restyle/](neumorphic-restyle/):

| File | Contenuto |
| --- | --- |
| [foundation.patch](neumorphic-restyle/foundation.patch) | Token, 23 file di area vuoti, ombre collegate ai token, mappa dei proprietari, test di guardia. Provata su una copia pulita: test e build verdi; il test di guardia ferma 21 violazioni tipiche su 21 |
| [specimen.html](neumorphic-restyle/specimen.html) | Campionario di tutti i controlli in tutti gli stati ([desktop](neumorphic-restyle/specimen-1280.webp), [telefono](neumorphic-restyle/specimen-390.webp)). **È il riferimento visivo** |
| [visual-guide.md](neumorphic-restyle/visual-guide.md) | Resa di ogni componente e fonti |
| [contrast.mjs](neumorphic-restyle/contrast.mjs) | Tabella dei contrasti WCAG sui token veri (dopo N01) |
| Inventari: [shell](neumorphic-restyle/inventory-shell.md), [wardrobe](neumorphic-restyle/inventory-wardrobe.md), [overview](neumorphic-restyle/inventory-overview.md) | Per ogni superficie: selettori con riga, su cosa poggia, stati, trappole |

**Riferimenti.** L'utente ha fornito sei screenshot (il primo shot citato è [Neumorphic UI Kit Components](https://dribbble.com/shots/10144213-Neumorphic-Ui-Kit-Components)). Misure, cosa se ne prende e cosa no: [guida visiva, §0](neumorphic-restyle/visual-guide.md#0-riferimenti-dellutente). Le immagini sono opere di terzi e **non vanno copiate nel repo**: per gli agenti il riferimento è il campionario, che le ha già tradotte nei colori dell'app.

## Decisioni

Valgono come predefinite: il lavoro può partire così. L'utente può cambiarle; la colonna "Entro" dice quando costa ancora poco.

| # | Tema | Decisione | Entro |
| --- | --- | --- | --- |
| D1 | Meccanismo | Attributo `data-skin="neumorphic"` su `<html>`, più CSS. Nessun componente duplicato | N01 |
| D2 | Preferenza | `localStorage["wardrobe:skin"]`. `?skin=neumorphic` e `?skin=default` vincono e non si salvano. Per browser, come la sidebar: non viaggia nei backup | N01 |
| D3 | Dove si sceglie | Scheda **Appearance** nella finestra Settings, non ripetuta nella sidebar. **È l'unica aggiunta visibile all'aspetto attuale.** Fino a N19 si usa solo `?skin=` | N19 |
| D4 | Migrazione shadcn (S14–S41 da fare) | **Congelata** finché la variante non è chiusa: quei passi cambiano JSX e aspetto attuale. Poi ogni passo aggiorna anche il file di skin della sua area | N01 |
| D5 | Fondo | `#f2ebdf`, il colore che la sidebar ha già. Più luce disponibile di `--paper`, e `#eee7d9` resta libero per gli incavi | Checkpoint A |
| D6 | Capi | **Rivista dall'utente (2026-12-29):** una sola card rialzata, senza pedana incavata dentro: il capo poggia direttamente sulla faccia `--neu-face`. Il capo bianco lo separa l'ombra di contatto | Checkpoint A |
| D7 | Voce scelta | Affonda, con testo brand e **bordo inferiore acceso** (`--neu-selected`). L'anello intero resta al solo fuoco, così i due stati non si confondono; fanno eccezione le superfici grandi, con anello **e** spunta (`--neu-selected-card`). Dove c'è una pista visibile (schede, interruttore, cursore) sporge il cursore. Dove c'è un radio visibile la riga resta rialzata e lo stato sta nel radio | Checkpoint A |
| D8 | Pillole e voci non scelte | Piatte, altrimenti competono con la griglia | Checkpoint A |
| D9 | Vetro | Sparisce nella variante: superfici opache, anche `BottomNav` e `.save-bar` | Checkpoint A |
| D10 | Tinte nuove | Solo due grigi caldi, miscele di `--line` e `--ink-muted`: `#888178` (bordo dei controlli) e `#989187` (testo disabilitato), più il filo di luce `#fdfaf5`, quasi bianco | Checkpoint A |
| D11 | Facce sfumate | Ogni rialzo ha una faccia sfumata a 145°, scura in alto a sinistra e chiara in basso a destra: `--neu-face`, da `#eee7d9` a `#f7f2e9`, due colori che l'app ha già. Gli incavi restano pieni. È il tratto più riconoscibile dei riferimenti | Checkpoint A |
| D12 | Accento | Arancio e verde dei riferimenti diventano il brand: pulsante primario `--neu-brand-face`, parti piene delle piste `--neu-brand-fill` con un alone minimo. **Niente card colorate** (turchese, viola, arancio): sarebbero colori nuovi e ruberebbero la scena ai capi | Checkpoint A |
| D13 | Bordo dei campi | Resta il filo grigio `--neu-edge`, che nei riferimenti non c'è: senza, il campo si riconosce solo dall'ombra, che non arriva a 3:1 | Checkpoint A |
| D14 | Aspetto ufficiale | **Deciso dall'utente (2026-12-29):** il neumorfico è il predefinito, il Classic resta scegliibile. Gli id non cambiano: `"default"` è il Classic (`CLASSIC_SKIN`, nessun attributo), `DEFAULT_SKIN` è `"neumorphic"`. Il cambio è fatto prima di finire le aree N09–N18: fino ad allora quelle pagine hanno solo i controlli comuni nuovi | – |
| D15 | Colore di errore | **Deciso dall'utente (2026-12-29):** nella skin `--error` diventa un rosso suo, più freddo e acceso del brand, usato da pulsanti distruttivi, bordi di errore e avvisi. Eccezione a D10 | N20 |
| D16 | Secondari dentro card | **Deciso dall'utente (2026-12-29):** dentro una card rialzata i pulsanti secondari sono piatti (ricetta "Secondario dentro dialogo o menu"); fuori restano rialzati | N20 |
| D17 | Sidebar | **Deciso dall'utente (2026-12-29):** stesso colore della pagina, separata dal solo filo | – |
| D18 | Azioni in alto disabilitate | **Deciso dall'utente (2026-12-29):** nella skin `opacity: 1` sui `.top-action*` disabilitati, come gli altri disabilitati. Eccezione a R9 limitata a `:disabled` | N20 |
| D19 | Secondari nei pannelli | **Deciso dall'utente (2026-12-29), da N24:** nei pannelli e nei dialoghi i secondari sono rialzati; piatti solo nei dialoghi di conferma e dentro le card rialzate (D16) | N25 |
| D20 | Primario dentro card | **Deciso dall'utente (2026-12-29), da N24:** dentro una card rialzata il primario tiene il pieno brand ma perde il rilievo esterno (`--neu-brand-flat`) | N25 |
| D21 | Contenitori di gruppo | **Deciso dall'utente (2026-12-29), da N24:** le card che raggruppano campi e comandi senza premersi (backup, pannello Selezione) restano rialzate di un livello (`raised-1`) | – |
| D22 | Regole raggruppate | **Deciso dall'utente (2026-12-29), da N23:** ogni `:where(.a, .b)` al primo livello del selettore si divide in selettori separati, perché Chrome non smista per classe gli argomenti multipli di `:where()` (ricalcolo completo 35–45% più lento). Specificità invariata, circa 1 kB gzip in più | N25 |

**Da sbloccare dall'utente:** su questa macchina `npm` e `npx` sono fermati dal controllo di fiducia di NVM (`NVM4306`; il messaggio indica `nvm reshim` dopo un'installazione fidata). Test e build girano comunque chiamando `node` direttamente (vedi "Comandi"). Serve invece `npm` per installare Playwright, usato da N02 per le schermate.

## Ordine e parallelismo

```text
Onda 1   N01 fondazione ─┐   N02 banco di prova
                         │
Onda 2   N03 comandi e foto │ N04 pannelli │ N05 ui/ │ N06 Wardrobe │ N07 shell │ N08 telefono
                         │
                 ◆ Checkpoint A (utente): Wardrobe + pannello + vetrina
                         │
Onda 3   N09 … N18: dieci aree, solo CSS   │   N19 selettore in Settings
                         │
Onda 4   N20 integrazione → N21 │ N22 │ N23 │ N24 verifiche → N25 correzioni
                         │
                 ◆ Checkpoint B (utente) → N26 documentazione
```

- **Percorso critico:** N01 e N02 → N04 → A → N10 → N20 → verifiche → N25 → N26. L'onda 1 è l'unico collo di bottiglia: N01 è in gran parte già scritto nella patch; di N02 servono per primi configurazione, dati demo e schermate, il resto può arrivare durante l'onda 2.
- **Massimo parallelismo:** 2 agenti nell'onda 1, 6 nella 2, 11 nella 3, 4 nella 4.
- **Il checkpoint A non blocca per i valori.** Le aree usano i token per nome, quindi ritoccare un'ombra o il fondo dopo non fa rifare nulla. Blocca per le regole (D6–D9, D11–D13). Chi accetta il rischio può avviare l'onda 3 insieme alla 2.
- **I nomi dei token sono congelati dopo N01**, i valori no.

Con meno agenti, l'onda 3 si divide così (il peso è il numero di dichiarazioni di sfondo, bordo, ombra e filtro da rivedere):

| Agenti | Gruppi |
| --- | --- |
| 11 | uno per passo |
| 5 | N10+N14 (190) · N12+N13 (189) · N09+N15 (167) · N11+N16 (190) · N17+N18+N19 (163 più JSX) |
| 3 | N10+N14+N09 (260) · N12+N13+N18 (253) · N11+N15+N16+N17+N19 (386, solo se si accetta che finisca per ultimo) |

## Contratto comune

Vale per ogni passo CSS. Chi scrive un brief lo passa per intero.

### Proprietà

1. Ogni passo modifica **solo i file elencati nella sua scheda**. Niente JSX, `styles.css`, `index.css`, token o test nei passi CSS.
2. Chi può scrivere quale selettore lo dice `test/helpers/skin-ownership.mjs`: 785 classi, ognuna con un solo proprietario. In un selettore almeno una classe deve essere del file: `.overview-card .gallery-item__art` va bene in `overview.css`, `.primary-button` da solo no.
3. Le classi di stato (`active`, `is-*`, `selected`…) non si usano mai da sole.
4. Serve un token nuovo, un gancio nel JSX o una modifica a un file altrui? Si scrive in **RICHIESTE** nel rapporto e si va avanti. Le applica N20. Si ferma solo chi è bloccato del tutto.
5. La tabella di stato in fondo la aggiorna solo il COORDINATOR.

### Forma delle regole

```css
@layer skin.areas {              /* skin.shared per i file shared-* e ui.css */
  /* Riposo: tutto dentro :where(), specificità costante */
  [data-skin="neumorphic"] :where(.outfit-card-art) {
    background: var(--neu-ground);
    border-color: transparent;   /* mai `border: 0` */
    box-shadow: var(--neu-raised-2);
  }
  /* Stati: la pseudo-classe fuori da :where(), così vincono sul riposo */
  [data-skin="neumorphic"] :where(.outfit-card):focus-visible :where(.outfit-card-art) {
    outline: var(--neu-focus-outline);   /* sullo stesso elemento che oggi porta l'anello */
    outline-offset: 2px;
  }
  @media (hover: hover) and (pointer: fine) {
    [data-skin="neumorphic"] :where(.outfit-card):hover { color: var(--ink); }
  }
}
@layer skin.a11y {
  @media (forced-colors: active) {
    [data-skin="neumorphic"] :where(.outfit-card-art) { border-color: ButtonText; }
  }
}
```

Vincoli di scrittura, tutti controllati dal test: le classi stanno dentro `:where()`; gli pseudo-elementi (`::before`, `::after`) **fuori**, perché dentro il browser scarta la regola in silenzio; niente annidamento con `&`; niente `[class…]`; `skin.a11y` contiene solo media query `forced-colors` e `prefers-*`.

### Le regole che evitano gli errori già trovati

| # | Regola | Perché |
| --- | --- | --- |
| R1 | **Chi ridisegna una superficie riscrive tutti i suoi stati**: hover, premuto, scelto, fuoco, disabilitato, errore, caricamento | La skin sta dopo ogni altro layer: una regola a riposo batte qualunque `:hover` o `:focus` di oggi. Sette anelli di fuoco sparirebbero |
| R2 | Riscrivere anche gli **azzeramenti di contesto** (per esempio `.outfit-card-art .outfit-stack` che toglie bordo e fondo) | Stesso motivo |
| R3 | Ogni file ridichiara in `skin.a11y` contrasto alto e `forced-colors` per le proprie superfici | Le regole attuali vengono battute; in `forced-colors` ogni ombra sparisce |
| R4 | Mai `none` in un elenco di ombre: `0 0 transparent` | `none` annulla l'intera dichiarazione |
| R5 | Sui componenti `ui/`: `box-shadow: var(--tw-inset-ring-shadow), var(--tw-ring-shadow), <ombra neu>`, con gli anelli **per primi** | Altrimenti spariscono l'anello di fuoco, il bordo di errore e quello del radio. Riempire solo `--tw-inset-shadow` non ha effetto dove Tailwind non disegna già un'ombra (interruttore) |
| R6 | Fuoco sempre con `outline`, mai solo ombra | Contrasto e `forced-colors` |
| R7 | **Mai animare `box-shadow`.** Il cambio di rilievo è immediato; si anima `transform`. Per l'hover: ombra più grande già su uno pseudo-elemento, si anima l'opacità. Anche le sfumature cambiano di colpo: `background-color` non le anima | 120 ridisegni al secondo contro zero |
| R8 | `transition: var(--neu-move)` **solo** su comandi fermi e su `.gallery-item__art`. Mai su ciò che si trascina o si trasforma: `.viewer`, `.viewer-entry`, `.deck-card`, `.refine-composer__surface`, `.bottom-nav*`, `.top-action*`, `.popover-identity*`, `.import-popover`, `.mirror-popover`, `.overview-drawer` | JS e gesture scrivono `transform` e `transition` |
| R9 | Su queste stesse superfici non toccare nemmeno `transform`, `filter`, `clip-path`, `opacity`, `z-index` | Stesso motivo |
| R10 | L'ombra `inset` sta sotto le immagini figlie: per incavare una foto si usa `::after` con `pointer-events: none` | Verificare che `::after` sia libero (inventari) |
| R11 | Contenitori che scorrono: almeno 14px di padding su tutti i lati (10px fino a 860px), compensati da margine negativo | Tagliano la metà chiara. Elenco negli inventari |
| R12 | Sopra velo o foto si usa `--neu-float-*` e fondo pieno, mai `--neu-raised-*` | La luce bianca diventa un alone |
| R13 | `--line` non si rende trasparente; `--paper` e `--paper-raised` sono anche il testo sui pieni brand | Token con più ruoli |
| R14 | Colori letterali solo in `tokens.css`; `@keyframes` solo con prefisso `neu-` | I keyframe sono globali. Lo controlla il test |
| R15 | Gli `!important` del CSS attuale non si possono battere: raggi e bordo del foglio su telefono (`mobile-chrome.css:356,367,368`), `piece-picker.css:162`, opacità e trasformazione di `.outfit-card-solo-piece` (`outfits.css:206-207`). Nella skin `!important` è vietato | Nei layer l'ordine si inverte |
| R16 | Colori che sono dati non si toccano: campioni, drappi, foto, capi | Al massimo un anello neutro di 1px |
| R17 | Le facce si scrivono `background: var(--neu-face) border-box`, mai `background-color`. Chi passa da rialzato a incavato, piatto o disabilitato **riscrive `background`** | Sono sfumature: in `background-color` la dichiarazione è nulla. Se resta sotto un `background-color` nuovo, la sfumatura lo copre. Senza `border-box` si ripete sotto il bordo trasparente |
| R18 | Nessun filo di luce `inset` sui rialzi neutri: è già nei token, disegnato fuori | Dentro un bordo da 1px diventa una doppia linea |
| R19 | Sfumature scritte a mano: vietate. Solo i tre token, che si spengono da soli in `forced-colors` | Il browser ridipinge `background-color` ma lascia le sfumature |

### Ricette

| Elemento | Riposo | Premuto | Scelto |
| --- | --- | --- | --- |
| Pulsante, pulsante a icona | `raised-2` su `--neu-face` | `pressed` su `--neu-well`, `scale(.97)` | `selected`, testo `--brand` |
| Pulsante primario | `brand-raised` su `--neu-brand-face`; hover `--brand-warm` pieno | `brand-pressed` su `--brand` | – |
| Secondario dentro dialogo o menu | `flat` | `pressed` | `selected` |
| Campo, select, textarea | `inset-1` + bordo vero 1px `--neu-edge`, su `--neu-well` | – | – |
| Casella, scelta singola, interruttore, piste | `inset-1` + bordo `--neu-edge` | – | pieno brand (`brand-face` casella e radio, `brand-fill` + `brand-glow` interruttore e piste) più spunta o posizione |
| Pomello del cursore | centro `--neu-brand-face`, corona `--neu-panel` 4px, filo `--neu-edge` | `scale(.94)` | – |
| Schede (pista visibile) | pista `inset-2` | – | `raised-1` su `--neu-face`, peso 600, barra `--neu-mark` |
| Pillola di filtro, voce di menu o sidebar | piatta, testo `--ink-muted` | `pressed` | `selected` su `--neu-well`, testo `--brand`, peso 600. Sidebar e barra telefono: `inset-1` più barra `--neu-mark` |
| Card che si apre | card `raised-2` su `--neu-face`, senza pedana | `scale(.97)` | `selected-card` sulla card **e** spunta |
| Card azione | `raised-2` su `--neu-face`, icona in un vano quadrato `inset-2` | `pressed` su `--neu-well`, il vano sparisce | – |
| Elenco di scelte con radio | vano `inset-2` su `--neu-well`, righe `raised-1` su `--neu-face` | `pressed` | riga ancora rialzata, testo `--brand`, radio pieno |
| Pannello, dialogo / menu, toast, barra telefono | `float-2` / `float-1`, opachi, con corona chiara già nel token | – | – |
| Disabilitato | `disabled` (solo filo), testo `--neu-ink-disabled`, niente ombra né opacità | – | – |
| Errore | bordo `--error` **più** icona e testo | – | – |

Gerarchia: sporge ciò che si preme, affonda ciò che contiene un valore o è scelto, il resto è piatto. Mai sporgente dentro sporgente; al massimo foglio → sporgente → incavato. Un pannello galleggiante è un foglio nuovo e il conto riparte, e così un vano `inset-2` che contiene righe rialzate.

Contrasto: `--ink-muted` passa sul fondo (4,72), sugli incavi (4,54) e sui pannelli (5,01), **non** su `--wash-2` (4,24): lì si usa `--ink-soft`. Nessuna ombra arriva a 3:1, quindi non porta mai informazione da sola.

### Comandi

```bash
# Test e build senza npm (equivalgono a `npm run check`)
node --test test/css-layers.test.mjs test/skins.test.mjs     # a ogni modifica, meno di un secondo
node --test test/*.test.mjs                                  # a fine passo
node node_modules/vite/bin/vite.js build --outDir <cartella-propria>

# App con dati demo: ogni agente usa porte e cartelle proprie
WARDROBE_DATA_DIR=<demo-proprio> WARDROBE_CACHE_DIR=<cache-propria> \
  node node_modules/vite/bin/vite.js --config <config-di-N02> --host 127.0.0.1 --port <porta> --strictPort
```

- **Porta** = 5500 + numero del passo × 2 (N14 → 5528; la successiva è per l'archivio vuoto). Mai 4173, 5173, 5183, 5191, 5192.
- `--host 127.0.0.1` è obbligatorio: la configurazione del repo ascolta su tutta la rete.
- `node_modules` può essere un collegamento a quella del repo, ma la cache di Vite va separata: ci pensa la configurazione di N02. **Togliere il collegamento prima di cancellare il worktree.**
- Mai usare la cartella `data/` vera e mai lanciare generazioni AI.

### Fine di un passo

- [ ] `git diff --name-only <base>` elenca solo i file della scheda.
- [ ] `css-layers`, `skins`, suite completa e build verdi.
- [ ] Ogni superficie della scheda vista a 1280×800 e 390×844, con `?skin=neumorphic`, in ogni stato raggiungibile.
- [ ] Le stesse superfici viste con contrasto alto e `forced-colors`.
- [ ] Giro da tastiera: il fuoco si vede ovunque.
- [ ] **Prova senza ombre:** con `box-shadow: none` ovunque la schermata resta usabile.
- [ ] Un commit `feat(skin): …`. Niente push né PR senza richiesta dell'utente.

Rapporto: file toccati, esiti, superfici viste e non viste, RICHIESTE.

## Ruoli e rami

COORDINATOR, CODER e ADVISOR come in [shadcn-migration-plan.md](shadcn-migration-plan.md#ruoli).

- Ramo di integrazione `feat/neumorphic-skin`, da `main` aggiornato. **Primo commit: questo piano e la cartella `neumorphic-restyle/`**, altrimenti i worktree non li vedono.
- Ogni passo lavora in un proprio worktree, dal commit di integrazione che apre la sua onda.
- Prima di unire, il COORDINATOR controlla l'elenco dei file e i test. I file sono disgiunti, quindi l'ordine di unione è libero.
- Dopo ogni onda: suite completa e build sul ramo di integrazione.

## Onda 1: fondazione

### N01 · Fondazione · M

**File:** tutto ciò che è nella patch, più `src/skin.js` (nuovo), `index.html`, `showcase.html`, `src/showcase-entry.jsx`, `src/components/{BottomNav,PageHeader}.jsx`, `src/components/ui/{button,alert,toggle}.jsx`, `test/skin-preference.test.mjs` (nuovo).

1. Applicare la patch: `git show HEAD:docs/neumorphic-restyle/foundation.patch | git apply` (letta da git conserva i fine riga; se non è nel commit, `git apply` sul file). Crea la catena di layer `skin.shared, skin.areas, skin.a11y` dopo `utilities`, i token fuori dai layer, i file vuoti e i test. Fa puntare le utility `shadow-*` alle variabili: oggi Tailwind ne copia il valore, e la skin non arriverebbe ai componenti `ui/`.
2. Script in `index.html`, dopo `theme-color` e prima di `<title>`, che imposta l'attributo prima del primo disegno. Lo stesso in `showcase.html`:

```html
<script>
  (function () {
    var skins = { neumorphic: "#f2ebdf" }, pick = null;
    try { pick = new URLSearchParams(location.search).get("skin"); } catch (e) {}
    try { pick = pick || localStorage.getItem("wardrobe:skin"); } catch (e) {}
    if (!Object.prototype.hasOwnProperty.call(skins, pick)) return;
    document.documentElement.dataset.skin = pick;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", skins[pick]);
  })();
</script>
```

3. `src/skin.js`, senza React: chiave, elenco, `readSkin()`, `setSkin()` (attributo, `theme-color`, `localStorage`, toglie `?skin=` dall'URL), ascolto dell'evento `storage` tra schede, e `useSkin()` basato su `useSyncExternalStore`. Test su un DOM finto, compreso `localStorage` che lancia un errore, e un controllo che chiave ed elenco coincidano con lo script in `index.html`.
4. Ganci, senza effetto sull'aspetto attuale:
   - `data-skin-part="page-header"` su `PageHeader`. **Non `data-slot`**: spegnerebbe `legacy-compat.css` lì sotto.
   - `data-variant` su Button, Alert e Toggle (oggi la variante non arriva al DOM).
   - `BottomNav`: `useGlassSurface({ …, enabled: skin !== "neumorphic" })`, perché scrive il vetro inline.
5. Import della skin anche in `showcase-entry.jsx`, dopo `styles.css`.

**Accettazione:** senza attributo, stili calcolati identici a prima su Wardrobe, scheda del capo, Overview, Settings e vetrina, compresi hover e fuoco di Button, Card e Dialog. Il CSS compilato non è identico nei byte: cambiano solo le variabili delle ombre. Con `?skin=neumorphic` non si vede un lampo dell'aspetto vecchio.

> **Attenzione.** Prima degli `@import` di `skins/neumorphic/index.css` va solo l'istruzione `@layer a, b;` senza graffe: con un blocco Vite perde tutti gli import, e la build resta verde.

### N02 · Banco di prova · M · parallelo a N01

**File:** solo la cartella nuova `docs/screenshots/neumorphic/`.

- `vite.skin.config.mjs`: avvolge la configurazione del repo con una `cacheDir` propria.
- `seed.mjs`, partendo da `shadcn-baseline/seed-demo-data.mjs`: capi bianchi, crema e neri; varianti; foto a pieno riquadro; outfit con foto, in lavorazione, in errore, superato e indossato; pin e wishlist; cheat sheet salvata. Opzione `--many 300` per le prestazioni.
- `capture.mjs`, partendo da quello esistente: parametro per la skin, modalità `contrast`, `forced-colors`, `reduced-transparency`, filtro per area, risposte finte per `/api/suggestions/generate` e per lo stato di provider e backup. **Superfici in parallelo** (4 contesti): oggi vanno una alla volta.
- `compare-default.mjs`: stile calcolato di ogni elemento tra il commit di partenza e il ramo, senza attributo e con animazioni ferme. Modello: `preflight-ab.mjs`.
- **Schermate di partenza dell'aspetto attuale.** Quelle esistenti sono del 20 dicembre, prima di sidebar e testata, e `cheat-sheet-new` mostra il selettore dei capi, non l'editor.

Se Playwright non è installabile, si usa il Chrome installato tramite il protocollo DevTools, senza dipendenze.

**Accettazione:** `compare-default` dà zero differenze tra il commit di partenza e sé stesso, e ne trova una introdotta apposta.

## Onda 2: elementi condivisi e pagina pilota

Sei passi paralleli. Insieme completano la vista Wardrobe con il pannello del capo ancora a metà: abbastanza per giudicare la direzione.

| ID | File | Copre | Taglia | Inventario |
| --- | --- | --- | --- | --- |
| **N03** | `shared-controls.css`, `shared-photo.css` | Pulsanti primario, secondario, elimina, a icona; `.field`; selettore a due; "+ Outfit"; comandi sulla foto, menu qualità, menu ⋯ (`.sheet-menu*`), composer | M | wardrobe §4–5, menu ⋯ in §6 |
| **N04** | `shared-panel.css` | `.viewer*` (10 superfici), velo, chiusura, hero, `.confirm-*` e la copia `.cheat-confirm*`, `.outfit-stack*`, titolo modificabile | M | wardrobe §3, overview §2 |
| **N05** | `ui.css` | I componenti `ui/` usati dall'app: button, alert, dialog, empty, field, label, progress, spinner, switch, tooltip; più radio-group per N19 | M | shell §2a |
| **N06** | `wardrobe.css` | Griglia, card del capo e cornice, `.category-nav*`, filtro colori, hot card | M | wardrobe §2 |
| **N07** | `shell.css` | Sidebar (`data-slot^="sidebar"`), testata di pagina | S | shell §3 |
| **N08** | `chrome.css` | `.top-action*`, azioni AI, `BottomNav`, barra compatta, ingranaggio, badge T/P | M | shell §4–5 |

Attenzioni:

- **N03**: `.icon-button` sta sia sul pannello (rialzato) sia sulla foto (galleggiante). Nel composer non toccare `clip-path` e `transition`; oltre 16px le ombre sono tagliate. `.stage-chip` e `.stage-status` passano da vetro a tinta piena.
- **N04**: la dissolvenza dell'hero deve finire nel colore di `.viewer`: cambiarlo da token, non con `background`. `.viewer.shake` con movimento ridotto segnala solo con `box-shadow`, quindi va ridichiarato. `.outfit-stack` è annidato in cinque contesti: qui il riposo, gli azzeramenti ai proprietari dei contesti.
- **N05**: `Button` si aggancia con `[class~="group/button"]`, perché `render` può sostituire il suo `data-slot`. Checkbox e radio hanno il bordo fatto di ombra: in `forced-colors` serve un bordo vero.
- **N06**: la pedana va su `::before`, oggi la sfumatura bianca. Le foto Inspo riempiono la card: cornice, non pedana. Fino a 300 card: massimo 3 strati e sfocatura fino a 7px su telefono (4 e 10px su desktop), pedana compresa, più un solo `drop-shadow`. I token rispettano già questi limiti. L'icona delle hot card passa da cerchio a vano quadrato incavato, e tiene la tinta `--hot-card-accent`; la loro rotaia taglia l'ombra (R11). Su telefono scostamento più sfocatura non deve superare i 10px tra le card. `.category-nav` ha zero padding a sinistra.
- **N07**: niente ombra sul bordo destro della sidebar, la testata la copre. Sulla testata mai `filter`, `transform`, `backdrop-filter` o `z-index`: rompono i pannelli Import e Mirror. L'ombra va su uno pseudo-elemento.
- **N08**: `BottomNav` diventa chiara e opaca, quindi le etichette vanno ricolorate. La pillola riceve misure inline: diventa l'incavo che scorre, senza toccare `transform` e `width`. Il bordo del badge finge un ritaglio e deve avere il colore del fondo.

### ◆ Checkpoint A

L'utente guarda Wardrobe, scheda del capo e vetrina, su desktop e telefono, accanto all'aspetto attuale. Si confermano D5–D13 e l'intensità delle ombre: `--neu-shade` è a .19, tarato sui riferimenti; margine tra .12 e .22, oltre .25 il crema sembra macchiato. Le correzioni di valore si fanno in `tokens.css`, poi `contrast.mjs`.

## Onda 3: aree

Undici passi paralleli. I passi CSS dipendono dall'onda 1 per codice e banco di prova, e dal checkpoint A per le regole.

| ID | File | Copre | Peso | Taglia | Inventario |
| --- | --- | --- | --- | --- | --- |
| **N09** | `settings.css` | Finestra Settings, scelta del provider, procedura guidata, guida foto | 70 | M | shell §6 |
| **N10** | `backup.css` | Drive, R2, backup locale (classi `drive-*` in comune: non si dividono) | 115 | L | shell §7 |
| **N11** | `import.css`, `mirror.css` | I due pannelli che nascono dal chip | 95 | L | shell §8, wardrobe §7 |
| **N12** | `item-sheet.css` | Scheda del capo: palco, pulsante ⋯ (il menu che apre è di N03), varianti, righe, colori, tag, barra di salvataggio | 100 | L | wardrobe §6 |
| **N13** | `color-profile.css` | Quiz, drappi, tavolozze, stagioni | 89 | L | wardrobe §7 |
| **N14** | `overview.css` | Schede, ricerca, filtri, Pieces, selezione, cassetto | 75 | M | overview §1 |
| **N15** | `cheat-editor.css`, `cheat-collection.css` | Editor, anteprima, raccolta, schermo intero | 97 | L | overview §4 |
| **N16** | `outfits.css`, `suggestions.css` | Card e scheda outfit, avvisi, mazzo di carte | 95 | L | overview §2–3 |
| **N17** | `piece-picker.css`, `inspo.css` | Selettore dei capi, Inspo, wishlist, importer | 99 | L | overview §5–6 |
| **N18** | `add-variant.css`, `declutter.css` | Foglio "Add a way to wear it", Declutter | 64 | M | wardrobe §6–7 |
| **N19** | JSX, vedi sotto | Selettore in Settings | – | S | – |

Attenzioni:

- **N09**: la scelta del provider usa la ricetta "Elenco di scelte con radio" solo se il radio è visibile, altrimenti `selected-card` più spunta. `.onboarding-provider` e `.onboarding-dropzone` hanno `outline: none` e segnalano il fuoco solo col bordo. Il tratteggio resta riservato a dropzone e "Add". `.settings-panel .drive-settings` è di N10; `.onboarding-r2-restore`, definita nel CSS di R2, è di N09.
- **N10**: il backup locale arriva a quattro livelli (pannello › scheda › anteprima › fieldset › campo): alternare rilievo e incavo. Molte schede oggi si distinguono solo per un filo da 1px. Per i pulsanti solo `is-danger`, `disabled` e `aria-busy`: il resto è di N03. Checkbox, radio e file sono nativi. `.drive-offline-notice`, `.r2-offline-notice` e `.r2-activity-chip` galleggiano sopra l'app, fuori da Settings: è facile dimenticarli.
- **N11**: non toccare `filter`, `transform`, `transition` dei pannelli, che si trasformano dal chip. La scacchiera del confronto è informazione. In Mirror il fuoco della chiusura è solo un bordo. Mirror passa a foglio basso a 640px, non a 860.
- **N12**: `.save-bar__save` userebbe il colore del fondo e va fatto brand. `.item-stage` non può avere `overflow: hidden`, il menu qualità esce da lì. `.variant-strip__row` e `.item-outfits__row` tagliano le ombre. Campo tag e pulsante condividono una giunzione: ombra sulla riga, figli trasparenti.
- **N13**: attorno ai drappi fondo neutro e nessuna luce sopra, perché si confrontano pelle e tessuto. `color-pulse` anima `box-shadow` all'infinito: sostituirla con un `neu-*` su opacità o `transform`.
- **N14**: su desktop le card distano 17-20px, meno che in Wardrobe: se con `raised-2` le ombre si toccano, usare `raised-1`. `.is-checked` va dichiarata anche in hover, altrimenti il segno sparisce. Campo tag e "Add" sono saldati e vanno separati. `overview.css:75` ha oggi un anello di fuoco non valido: nella skin si scrive giusto, il difetto attuale si segnala a parte.
- **N15**: il foglio dell'anteprima resta bianco, è l'immagine esportata; `cheat-sheet-renderer.js` non si tocca. `.cheat-preview__*` è nell'editor, `.cheat-preview-*` nella raccolta.
- **N16**: le carte del mazzo devono restare opache, si vede quella sotto. "Wore it" sta sopra la foto: tinta piena. La gesture scrive `transform`, `opacity` e `is-dragging`.
- **N17**: `.piece-picker__art` è una copia separata della card del capo: stessa cornice di N06. `__chips` e `__variants` hanno overflow e padding zero. `.inspo-dropzone` oggi non ha un segno di fuoco.
- **N18**: il foglio "Add" ha un suo velo e non eredita da `.viewer`. Nel selettore del metodo c'è un `#ffffff` fisso. I chip provvisori di Declutter sono inerti: non devono sporgere.

### N19 · Selettore in Settings · S

**File:** `src/appearance-settings.jsx` (nuovo), `src/settings-modal.jsx`, `src/components/AppSidebar.jsx`, due immagini di anteprima in `public/`, un test. Nessun CSS: solo componenti `ui/` e classi Tailwind, che seguono da sole la skin attiva.

- Voce `{ id: "appearance", label: "Appearance", sidebar: false }` in `SETTINGS_TABS`, che alimenta anche la sidebar: `AppSidebar` mostra solo quelle senza `sidebar: false`. Controllare le frecce tra le schede e la riapertura sulla scheda giusta.
- `RadioGroup` con due scelte, **Soft** (prima, segnata come predefinita, D14) e **Classic**, ognuna con una piccola anteprima **statica**: i token `--neu-*` non esistono mentre è attivo Classic. Le immagini si ricavano dalle schermate del checkpoint A. Cambio immediato con `setSkin()`, senza ricaricare; scegliere Soft salva `"neumorphic"`, Classic salva `"default"`.
- Funziona anche durante la manutenzione, senza chiave AI e nell'app desktop: nessuna chiamata al server.

**Accettazione:** la scelta resta dopo il ricaricamento e dopo un cambio di archivio, si aggiorna in una seconda scheda, e con `?skin=` nell'URL la scelta fatta a mano vince.

### Rinviabile

`ui-extra.css` copre i 22 componenti `ui/` visibili solo in vetrina. Servirà quando riprende la migrazione shadcn, che li porterà nell'app. Si può fare come passo libero in qualsiasi momento dopo N05.

## Onda 4: chiusura

| ID | Passo | Parallelo | Contenuto |
| --- | --- | --- | --- |
| **N20** | Integrazione | – | Unione, RICHIESTE raccolte e applicate per file, suite, build, `contrast.mjs`, giro completo di schermate |
| **N21** | Classic invariato | N22–N24 | `compare-default` su tutte le superfici con `skin: "default"` (dopo D14 il Classic si chiede esplicitamente), desktop e telefono, compresi hover, fuoco e finestre aperte, contro `6b38805`. Differenze ammesse: la scheda Appearance e le modifiche JSX di `a1715c1` (HotCards, azioni del telefono, Tags), che vanno confrontate contro `a1715c1` |
| **N22** | Accessibilità | N21, N23, N24 | Tastiera, contrasto alto, `forced-colors`, trasparenza e movimento ridotti, zoom 200% e 400%, prova in scala di grigi: premuto, scelto, disabilitato e caricamento si distinguono |
| **N23** | Prestazioni e gesture | N21, N22, N24 | 300 capi a CPU rallentata, confronto con l'aspetto attuale; bottom sheet, mazzo, cassetto, morph dei chip; peso del CSS (oggi 53,9 kB gzip, stima 5–9 kB in più) |
| **N24** | Coerenza visiva | N21–N23 | Un occhio solo su tutte le schermate: stessa ricetta per lo stesso ruolo, niente rilievo dentro rilievo, ombre tagliate, aloni. La scheda Appearance in entrambi gli aspetti |
| **N25** | Correzioni | – | Divise per file proprietario, quindi di nuovo parallelizzabili; poi si ripete la verifica interessata |
| | **◆ Checkpoint B** | – | L'utente prova la variante sul suo telefono, nella PWA installata e nell'app desktop |
| **N26** | Documentazione | – | `README.md`, `AGENTS.md`, `CONTRIBUTING.md` (come si scrive la skin, mappa dei proprietari); nota in `shadcn-migration-plan.md`: S14–S41 riprendono, e ogni passo aggiorna il file di skin della sua area |

N21–N24 leggono e non modificano. Se un telefono lento perde fotogrammi: `--neu-stage: inset 0 0 0 1px var(--line)`, circa un terzo in meno nella prova fatta in laboratorio.

## Esecuzione delle onde 3 e 4

Deciso il 2026-12-29, a partire da `a6d3bbb`. Vale fino al checkpoint B.

### Orchestrazione

**COORDINATOR:** il thread principale. Non scrive CSS d'area: prepara la base, scrive i brief, unisce, prova, aggiorna la tabella di stato, tiene i contatti con l'utente.

**CODER:** un thread figlio T3 (`delegate_task`) per gruppo, ciascuno nel **proprio worktree** (`isolation: "worktree"`) e sul proprio ramo `t3/nXX-…`, aperto dal commit di integrazione che avvia l'onda. È lo schema dell'onda 2, che con sei figli in parallelo ha funzionato senza conflitti. Ogni figlio ha un suo thread visibile, dove l'utente può guardare il lavoro e scrivere. Il COORDINATOR non lo interroga di continuo: aspetta la consegna.

**Modello:** Claude Opus 5.6 con effort `high` per i passi CSS (giudizio visivo sulle schermate) e per N19. Per le verifiche N21–N24 gli stessi modelli con brief nuovi, che contengono il codice e non le conclusioni di chi l'ha scritto. N24 (coerenza) può andare a Codex `gpt-6-luna` per avere un secondo occhio di un'altra famiglia.

**Scartate:**
- **Sottoagenti nativi** (`Agent`): non hanno un thread proprio, quindi l'utente non può seguirli né parlarci, e il loro contesto si perde a fine compito. Vanno bene solo per le ricerche brevi del COORDINATOR.
- **Script Workflow:** utili per molte verifiche uguali e meccaniche, ma qui ogni area chiede giudizio sulle schermate e scambi con l'utente. Restano un'opzione per N21 (confronto meccanico di 101 superfici), se l'utente lo chiede.

### Parallelismo: 6 figli, non 11

Ogni figlio tiene acceso un Vite e un Chrome. Con 11 la macchina satura, e sotto carico la suite completa ha già dato due falsi negativi (`archive-transaction`, crash simulati a tempo). Quindi:

| Figlio | Passi | Peso | Porte |
| --- | --- | --- | --- |
| A | N10 Backup + N14 Overview | 190 | 5520 / 5521 |
| B | N12 Scheda del capo + N13 Profilo colore | 189 | 5524 / 5525 |
| C | N09 Settings + N15 Cheat sheet | 167 | 5518 / 5519 |
| D | N11 Import e Mirror + N16 Outfit e suggerimenti | 190 | 5522 / 5523 |
| E | N17 Selettore e Inspo + N18 "Add a way" e Declutter | 163 | 5534 / 5535 |
| F | N19 Selettore Appearance (JSX) | S | 5538 / 5539 |

La porta di un gruppo è quella del primo passo (5500 + 2 × numero), la successiva serve all'archivio vuoto. I file dei gruppi sono disgiunti per la mappa dei proprietari, quindi l'ordine di unione è libero.

### Preparazione (COORDINATOR, prima di lanciare)

1. Sistemare il push (autore dei commit o impostazione di GitHub): ai figli non serve, perché i worktree sono locali, ma serve prima della PR. **Fatto il 2026-12-29:** GitHub rifiutava i push con l'email privata (GH007); i 31 commit non pubblicati del ramo sono stati riscritti con l'indirizzo `noreply` di GitHub, che ora è anche lo `user.email` del repo. Gli hash citati in questo piano e nel banco di prova sono quelli nuovi; i rami `t3/n0x-…` dell'onda 2 restano sui vecchi.
2. Commit di questo piano e base dell'onda: tutti i figli partono dallo stesso commit.
3. Brief per figlio: contratto comune per intero, schede dei suoi passi, le "Attenzioni", le RICHIESTE aperte che lo riguardano (`neumorphic-restyle/requests.md`), le porte. Aggiunte rispetto all'onda 2:
   - D6 rivista e D14: il neumorfico è il predefinito, quindi `?skin=default` per vedere il Classic. Card dei capi senza pedana, e lo stesso per le copie (N17 `.piece-picker__art`, N14 le card di Overview).
   - Le azioni in alto My colours e Declutter sono di `chrome.css`: nessuno le ridisegna.
   - Nessun figlio lancia la suite completa: solo `css-layers`, `skins` e la build. La suite completa la lancia il COORDINATOR a ogni unione, una alla volta.
   - Solo dati demo (`seed.mjs`), mai `data/` né la copia dei capi dell'utente, nessuna chiamata AI.
4. I figli non fanno push né PR. Consegnano commit, rapporto e RICHIESTE.

### Ciclo di unione (onda 3)

Per ogni figlio che consegna, senza aspettare gli altri:

1. `git diff --name-only <base>` contro la scheda: un file fuori area si rimanda al figlio.
2. Merge `--no-ff` in `feat/neumorphic-skin`, poi `css-layers`, `skins` e build.
3. Schermate delle sue aree con i capi dell'utente (copia in una cartella temporanea, AI spenta), desktop e telefono.
4. Riga della tabella di stato e RICHIESTE in coda per N20.

Chiuso l'ultimo: suite completa e build sul ramo, poi N20.

### Onda 4

- **N20** (COORDINATOR, da solo): applica le RICHIESTE file per file (token, JSX, test), poi `contrast.mjs` e il giro completo delle schermate.
- **N21–N24**: quattro figli **in sola lettura**, in parallelo. Ognuno consegna un elenco di difetti con superficie, schermata e file proprietario.
- **N25**: i difetti raggruppati per file proprietario, di nuovo fino a 6 figli in parallelo, con lo stesso ciclo di unione. Poi si ripete solo la verifica interessata.
- **◆ Checkpoint B**: l'utente prova sul suo telefono, nella PWA installata e nell'app desktop.
- **N26** (COORDINATOR): documentazione. Poi push e PR verso `main`.

### Quando si chiede all'utente

Solo per: scelte di aspetto che toccano più aree (un nuovo token, una ricetta da cambiare), un figlio bloccato del tutto, il checkpoint B. Il resto va nelle RICHIESTE.

## Rischi

| Rischio | Contromisura |
| --- | --- |
| L'intensità non è quella immaginata | Token tarati sui sei riferimenti dell'utente, checkpoint A presto, valori solo nei token |
| Uno stato perso perché la skin batte tutto | R1, elenco degli stati negli inventari, N22 |
| Aspetto attuale alterato dalla fondazione | Prova già fatta sulle utility di ombra e su alcune superfici; N01 e N21 la estendono all'app intera |
| Due agenti sullo stesso selettore | Mappa e test, provati con 21 violazioni e 6 usi leciti |
| La migrazione shadcn elimina classi che la skin usa | D4; il test fallisce se la skin nomina una classe scomparsa |
| Ombre pesanti su telefono | Limiti di N06, N23. **Mai misurato su un telefono vero** |
| Safari, Firefox, PWA e app desktop | Non provati finora: checkpoint B |

## Tabella di stato

Aggiornata solo dal COORDINATOR. Valori: `da fare`, `in corso`, `bloccato`, `fatto`.

| Passo | Dipende da | Stato | Commit | Note |
| --- | --- | --- | --- | --- |
| N01 Fondazione | – | fatto | b3c778b | `compare-default` 6b38805 contro il ramo: 101 superfici su 101 identiche (stile, DOM, riquadri). Il ramo va servito da un worktree pulito: la cartella principale ha un `.env` che cambia Settings |
| N02 Banco di prova | – | fatto | 6f491af | Chrome via DevTools, senza Playwright. Base contro sé stessa: 0 differenze su 91 superfici (archivio vuoto da rifare con tre porte o `--a-empty`). Card Declutter instabile già alla base: bug di `App.jsx` (doppia `/api/preferences/wear`) |
| N03 Comandi e foto | N01, N02 | fatto | e7258bd | Non visti dal vivo: selettore a due reale (serve Gemini o quiz finito), composer col ritaglio, `aria-invalid` reale. RICHIESTE in `neumorphic-restyle/requests.md` |
| N04 Pannelli | N01, N02 | fatto | bfeced5 | Chiusura con lo stile di N03 da vedere a ramo unito. Finché N16 non azzera, un outfit senza capi mostra la pedana incavata |
| N05 Componenti `ui/` | N01, N02 | fatto | 403c7f8 | Non visti nell'app: Alert di errore, barra di trasferimento, tooltip della sidebar compressa |
| N06 Wardrobe | N01, N02 | fatto | 7356742 | Filtro colore e card scelta visti solo simulati nel DOM. 300 card: nessuna differenza misurabile in headless |
| N07 Shell | N01, N02 | fatto | 5fd75b2 | Linea della testata con scroll-driven animation (`neu-header-edge`). Non visti: voci disabilitate (non esistono) |
| N08 Telefono e azioni | N01, N02 | fatto | 80f3f2f | Non visti: badge in Settings, morph chip→pannello, telefono vero |
| ◆ Checkpoint A | N03–N08 | fatto | | approvato dall'utente il 2026-12-29 con i suoi capi: D6 rivista (card unica, `867e10e`), poi D14 (`a6d3bbb`). Le schermate in `docs/screenshots/neumorphic/checkpoint-a/` sono di prima di D6 (sinistra Classic, destra Soft). Allora: suite 808/810 (2 saltati), CSS 59,98 kB gzip (+6,1) |
| Allineamento a `a1715c1` | A | fatto | | Unito `origin/feat/shadcn-migration` (My colours e Declutter come pulsanti accanto a "How do I look?", HotCards tolte, azioni del telefono nella riga del titolo, Tags più in alto nei dettagli, vetro scuro più opaco). Skin: regole `hot-card*` tolte da `wardrobe.css` e dalla mappa dei proprietari; su telefono le azioni ora poggiano sulla pagina come la rotella (`raised-2`, non più `float-1`); `surfaces.mjs` apre quiz e Declutter dai nuovi pulsanti. Le schermate del checkpoint A sono di prima |
| Neumorfico predefinito (D14) | A | fatto | | `src/skin.js`, script in linea di `index.html` e `showcase.html`, `theme-color` e manifest a `#f2ebdf`. Il Classic con `?skin=default` o la scelta salvata `"default"`; il banco salva sempre la skin richiesta |
| N09 Settings e procedura guidata | A | fatto | b1c6898 | figlio C. Finestra Settings su `--neu-panel` anche su desktop (i pannelli di N10 ci poggiano); schede a pista incavata, provider con `selected-card` più "In use". Non visti: ultimo passo della procedura guidata, riavvio del server |
| N10 Backup | A | fatto | 709b0fb | figlio A. Stati collegato, sincronizzazione, errore e ripristino da risposte finte; le opzioni Drive "quale copia tenere" iniettate nella pagina (l'interfaccia non ci arriva più). Su telefono non aperti: riconnessione Drive, ripristino in corso, R2 in sincronizzazione e gestito, backup locale bloccato, in estrazione, fallito e gestito (visti su desktop) |
| N11 Import e Mirror | A | fatto | bcadf66 | figlio D. Lavori, risposte di Mirror ed errori da risposte finte. Contrasto e colori forzati su telefono guardati solo in parte, e prima delle ultime correzioni. Non visti: tema ad alto contrasto vero di Windows, browser diversi da Chrome |
| N12 Scheda del capo | A | fatto | 5ea849a | figlio B. Risolta la richiesta di N03 su `.viewer-toolbar__button`. Simulate: varianti in lavorazione, fallite o senza foto. Visto premuto solo su Save; trasparenza ridotta non vista |
| N13 Profilo colore | A | fatto | e8dbe81 | figlio B. Simulati con risposte finte: errore e analisi del quiz, profilo finito, candidati di tavolozza, tutti gli stati dei drappi (ritratto disegnato). Movimento ridotto visto solo su cinque stati |
| N14 Overview e Pieces | A | fatto | 9e560eb | figlio A. Card di Overview senza pedana; `.is-checked` con `--neu-selected-card` più spunta, anche in hover; anello di fuoco della ricerca scritto giusto nella skin. Hover e premuto visti solo su desktop; della scheda Cheat sheets vista solo la scheda stessa |
| N15 Cheat sheet | A | fatto | 55642b4 | figlio C. Copertina: card rialzata con il foglio appoggiato, immagine esportata bianca. Simulati: righe di errore, barra di errore del render, editor disabilitato. Non visti: Beautify dal vivo, "Leave this cheat sheet?", raccolta in caricamento o in errore |
| N16 Outfit e suggerimenti | A | fatto | 06090ae | figlio D. Fatte le due richieste di N04: la pila interna non disegna più una superficie propria in card, scheda e mazzo. Hover, fuoco e premuto delle card forzati dagli strumenti di debug, trascinamento del mazzo con eventi sintetici. Non visto: trascinamento vero con il dito |
| N17 Selettore capi e Inspo | A | fatto | 0c8ed89 | figlio E. Anteprima a pila: tiene la pedana incavata (mostra il risultato, non si preme). Avviso del selettore con la tinta di N16; vassoio di N15 controllato iniettando le sue regole. Retry della wishlist nell'angolo alto. Righe di chip con 10px verticali (8 su telefono), non i 14/10 di R11: di più una riga coprirebbe i chip dell'altra. Non visti: avviso "limit reached", salvataggio, Inspo in import o rilevamento |
| N18 "Add a way" e Declutter | A | fatto | 1ce5373 | figlio E. Capo in revisione di Declutter su pedana incavata (non si preme). Non visti: spunta "copied" nelle pile, telefono vero |
| N19 Selettore in Settings | N01, N05 | fatto | d57f473 | figlio F. Scheda Appearance (quarta, `sidebar: false`) con Soft predefinito e Classic, anteprime statiche fresche (dopo D6). Su telefono, sotto 640px, padding delle schede a 7px in entrambi gli aspetti per farne stare quattro su una riga. Vista a ramo unito con lo stile di N09: le quattro schede stanno su una riga a 390px anche nel neumorfico. Non visti: app desktop vera, telefono vero, prova senza ombre |
| N20 Integrazione | N09–N19 | fatto | de0fea8 | Decisioni D15–D18 dall'utente. Applicate le richieste di token, CSS condiviso e aree, più tre ritocchi JSX senza effetto visivo (`aria-pressed`, `aria-busy`, `tabIndex`). Test: `--error` ammesso in `tokens.css` (D15), `opacity` ammessa su `.top-action*:disabled` (D18). I difetti dell'app attuale sono in una tabella a parte di `requests.md`: non si correggono qui. `contrast.mjs` tutto in regola (errore 5,55 sul fondo), giro completo 103/103, CSS 70,7 kB gzip |
| N21–N24 Verifiche | N20 | fatto | 4c5ad35, 2324987 | quattro figli in sola lettura da `c141187`: N21, N22, N23 Claude Opus 5.6; N24 prima su Codex `gpt-6-luna`, che non è partito (host di esecuzione Codex non avviabile), poi rilanciato su Claude Opus 5.6 su richiesta dell'utente. **N21** Classic invariato: nessun difetto (unica differenza ammessa le schede di Settings; limite noto: `manifest.webmanifest` porta i colori del look morbido per D14, quindi lo splash della PWA installata resta morbido anche nel Classic). **N22** accessibilità: undici difetti della skin (confini dei chip e secondari disabilitati in `prefers-contrast: more`, schede di Settings al 400%, scheda Appearance scelta, icona di Import in `forced-colors`, pressione con `reduced-motion`, bordo dell'avviso distruttivo, angoli accanto al mazzo, tre minori) da correggere in N25; i difetti del Classic sono in `requests.md`. **N23** prestazioni: nessun blocco; ricalcolo completo degli stili 35–45% più lento per i `:where()` raggruppati (diviso da script, D22: 266 regole su 1195, +1,1 kB gzip, 103 superfici identiche al pixel, e un test lo impedisce); checkbox e card scelte oltre il limite di livelli di N06. **N24** coerenza visiva: quattordici difetti per file proprietario, decisi D19–D21 |
| N25 Correzioni | N21–N24 | fatto | 51fb171, 1508324, cb8c8c4, c1bed11, 81378d1 | cinque figli Claude Opus 5.6 da `a8591b6`, file disgiunti, uniti senza conflitti: A controlli condivisi (D20, secondari disabilitati tratteggiati in contrasto alto, chiusura sulle foto di Inspo, `.status.error`, pillole disabilitate); B dialoghi, Settings, editor dei cheat sheet (D19, scheda Appearance solo radio con vaschetta, schede di Settings al 400% e a 360px); C pannelli, mazzo, outfit e banco (chiusure, chip in contrasto alto; gli angoli del mazzo con lo zoom erano un difetto di pittura di Chrome, aggirato con uno sfondo al 99,9%); D liste di capi (caselle piatte, card scelte da 5 a 3 strati, ricerca e card del selettore); E backup, import, scheda del capo, profilo colore (caselle e radio della skin, D20 per il pericolo, un solo verde). Lasciati: `--neu-raised-3` (con meno sfocatura la card sembra una lastra) e la card aperta del guardaroba a 5 strati (una sola alla volta). Verifica sull'insieme: suite 804/817, 0 falliti (13 saltati: 11 chiedono un `data/library.json` reale); Classic identico a `a8591b6` su 103/103 superfici, 0 differenze di stile (`compare-default`); giro completo 103/103 nel look morbido, guardato; contrasto in regola; CSS 73,2 kB gzip |
| ◆ Checkpoint B | N25 | da fare | | utente |
| N26 Documentazione | B | da fare | | |

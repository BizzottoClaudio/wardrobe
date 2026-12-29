# Wardrobe, variante neumorfica: brief visivo (fase zero)

> Materiale di supporto del [piano](../neumorphic-restyle-plan.md), scritto a `96eaec8` prima delle decisioni finali. **Se contraddice il piano, vale il piano.** Proprietà dei selettori: solo `test/helpers/skin-ownership.mjs` (nella patch di fondazione), non le tabelle "Divisione" qui sotto.

> Superati dai riferimenti dell'utente (§0): faccia piatta dei rialzi, anello brand sulla voce scelta, icona delle hot card in un tondo piatto, pomello del cursore con anello, scarto dei "gradienti" (vale solo per quelli lucidi e freddi).
>
> Superati dal piano: i valori del §3 (valgono i token), il fondo della card (cornice rialzata con pedana incavata, non tutta `stage`), `--neu-ink-well` e `--neu-edge`.

Variante opzionale accanto al look attuale, solo tema chiaro, stessi colori. Ricerca: nessun file del repo modificato.

## 0. Riferimenti dell'utente

Sei screenshot forniti dall'utente il 2026-12-28, guardati e misurati sui pixel. Non sono nel repo perché sono opere di terzi. Distanze in pixel dell'immagine: la scala degli screenshot non è nota, quindi contano i rapporti, non i valori assoluti.

| # | Contenuto | Misure | Cosa si prende |
| --- | --- | --- | --- |
| 1 | Kit chiaro grigio, accento arancio | Faccia della card da `#ebecf2` a `#f1f2f6` in diagonale. Ombra: scurisce del 10-11% al bordo, sfuma in circa 40 px. Luce in alto a sinistra appena visibile (+1-2%). Pieno arancio sfumato da `#fea361` a `#fc7a04` | **Riferimento principale**: faccia sfumata, incavi pieni con labbro chiaro in basso a destra, card con icona in un vano ("Heating"), piste con pieno sfumato |
| 2 | Lo stesso linguaggio, scuro, accento verde | Faccia da `#272b2f` a `#31353b`. Pulsante pieno sfumato con filo chiaro sul bordo | Solo geometria e pulsante pieno. **Il tema scuro no**: l'utente vuole un tema chiaro |
| 3 | Manopole e tasti chiari, accento verde | Fondo `#f2f8fc`; ombra del 7%, sfuma in circa 60 px | Rilievo → vano → contenuto: conferma cornice e pedana dei capi (D6). Tasto premuto = incavo |
| 4 | App di risparmio, molto chiara | Corona bianca attorno ai pannelli; scheda scelta rialzata in pista incavata; ombra del 7-10% | Corona dei pannelli, schede (D7), righe rialzate con radio in un vano, pomello pieno con corona chiara |
| 5 | Card meteo turchesi, viola, arancio | Alone del 14% al bordo, circa 75 px | Solo la prova che un'ombra più ampia regge su card isolate. **Colori e card piene no** (D12) |
| 6 | Icone colorate | Luce **invertita**: ombra in alto a sinistra, chiaro in basso a destra | Solo l'idea della sfumatura tono su tono. La luce invertita no: contraddice le altre cinque e tutto il sistema |

Tradotto nei token: `raised-2` scurisce del 9% al bordo del campionario, `raised-3` del 10%, in linea con i riferimenti 1, 3 e 4.

**Dove i riferimenti si contraddicono.** Schede: 1 e 2 affondano la voce scelta in una barra rialzata, 4 la rialza in una pista incavata. Si segue 4, perché le voci non scelte restano leggibili e la regola coincide con interruttore e cursore.

**Dove non si seguono, per leggibilità.** Testi e segnaposto grigio chiaro (1, 4), campi e caselle senza alcun bordo (1, 4), stato affidato alla sola ombra (1, 2).

## 0b. Ricerca precedente ai riferimenti

**Dribbble: non accessibile.** `https://dribbble.com/tags/neumorphic-ui` risponde `202`, corpo vuoto, header `x-amzn-waf-action: challenge` (controllo anti-bot AWS WAF). È un rifiuto dell'accesso automatico: mi sono fermato, senza browser, mirror, cache o CDN di Dribbble. **Non ho visto nessuno shot di quella pagina, né titoli o descrizioni.** Gli screenshot dell'utente sono arrivati dopo: vedi §0.

Ho guardato invece immagini pubblicate dentro articoli di terzi. Alcune riproducono shot nati su Dribbble, secondo gli articoli, ma non so se compaiano nella pagina dell'utente.

| Sigla | Immagine vista | Dove |
| --- | --- | --- |
| **V1** | Alexander Plyuto, app bancaria (celeste) | https://css-tricks.com/neumorphism-and-css/ |
| **V2** | Pulsanti "Checkout" riposo/premuto; campo, Submit e barra di avanzamento | stessa pagina |
| **V3** | Filip Legierski, player musicale | https://blog.logrocket.com/ux-design/neumorphism-ui-design |
| **V4** | Öztürk Erdağ, ordini di cibo | stessa pagina |
| **V5** | Titan UI, kit di controlli | stessa pagina |
| **V6** | Segmented control in Figma | stessa pagina |
| **V7** | App del sonno; app "My Cards"; schermata "Statistic" affiancata alla simulazione di ipovisione | https://axesslab.com/neumorphism/ |
| **V8** | Yandex Services; Conner Hansen (sei forme base); kit smart home di Envato | https://webdesign.tutsplus.com/keep-neumorphism-accessible-in-ui-design--cms-107614a |
| **V9** | Briav App, "neumorfica" per titolo ma quasi tutta card bianche e ombre normali | https://contra.com/p/LFZkOQUE-neumorphismsoft-mobile-app-ui-ux-design |

Letti (estratti dal tool, non il testo integrale): gli articoli sopra; [Hype4](https://hype4.academy/articles/design/neumorphism-in-user-interfaces); [BOIA](https://boia.org/blog/how-soft-user-interface-designs-impact-accessibility); [WCAG 1.4.11](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast); [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html); MDN [forced-colors](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/forced-colors) e [prefers-contrast](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-contrast); [web.dev animazioni](https://web.dev/articles/animations-guide).
Non letti: l'articolo Medium "Accessible neumorphism" (403) e una pagina NN/g che avevo ipotizzato (404).

**App**: viste le 8 schermate richieste, più `desktop-suggest-outfit`, `desktop-overview-pieces-selection`, `desktop-onboarding-photos`, `desktop-wardrobe-empty` e la vetrina `docs/screenshots/shadcn-showcase/desktop-1280x800-full.png`. Sidebar e PageHeader nuovi: letti nel codice; nella vetrina si vede lo stesso componente sidebar, non la sidebar reale dell'app.

**Etichette**: *[visto]* = immagine guardata; *[letto]* = fonte testuale; *[calcolo]* = contrasto calcolato sui token, non misurato sui pixel; *[mock]* = prova mia in HTML/Edge; *[generale]* = conoscenza mia, da verificare. Il resto è proposta.

## 1. Direzione in una frase

**Carta modellata, non plastica gonfiata**: la pagina è un foglio opaco; pochissime cose sporgono, quelle scelte sono affondate, i capi restano gli unici oggetti colorati e "veri".

Tre decisioni che reggono tutto:

1. **Sporge ciò che si preme, affonda ciò che contiene un valore o è scelto, è piatto tutto il resto.**
2. **Il rilievo non porta mai da solo un'informazione**: ogni stato ha anche testo, icona, peso o bordo.
3. **I livelli sovrapposti (dialog, menu, toast) non sono neumorfici**: galleggiano con un'ombra normale. Qui l'illusione del "foglio unico" sarebbe falsa.

## 2. Tratti: cosa prendere, cosa scartare

### Da prendere

| Tratto | Fonte | Uso qui |
| --- | --- | --- |
| Luce unica dall'alto a sinistra | V1-V5, V8 [visto]; Tutsplus, LogRocket [letto] | Un solo set di token ombra, mai ombre scritte a mano |
| Superficie dello stesso materiale dello sfondo, non bianca né nera | V8 Hansen [visto]; CSS-Tricks, Hype4 [letto] | `#f4f0e8` è adatto: caldo e non bianco |
| Un solo accento saturo, sull'azione principale | V4 (verde), V7 sonno (corallo) [visto]; LogRocket [letto] | `#6e302e` pieno sul primario |
| Campo incavato accanto a un pulsante sporgente | V1, V2, V5 [visto] | Input e Select incavati, Button sporgente |
| Pista incavata, cursore sporgente, parte piena colorata | V3, V5, V7 [visto] | Slider, Progress, Switch, segmented |
| Voce scelta affondata **con** icona e testo colorati | V7 sonno, barra in basso [visto] | Sidebar, bottom nav, pillole |
| Foto piena dentro una cornice dello stesso materiale | V3, copertina con bordo [visto] | Card Inspo e foto con modella |
| Oggetto reale staccato dal fondo con la propria ombra | V4, piatti [visto] | Capi scontornati: `--shadow-contact` esiste già |
| Lista senza rilievo, con evidenza solo sulla riga attiva | V3, "Lose It" [visto] | Righe del viewer, menu |

### Da scartare

| Tratto | Fonte | Perché |
| --- | --- | --- |
| Tutto in rilievo, comprese le icone inattive della barra | V7 "Statistic" [visto] | Nessuna gerarchia |
| Sporgente dentro sporgente (carta di credito, pulsante e campo nella stessa card) | V1 [visto] | Tre altezze in 150 px |
| Icone incise tono su tono | V1, V8 Yandex [visto] | Nella simulazione di V7 le icone della barra quasi spariscono |
| Premuto segnalato solo dall'ombra invertita | V2 [visto]; Hype4: "This pressed state has too little contrast to signify a difference" [letto] | Lo stato non si legge |
| Primario del colore dello sfondo, con solo il testo colorato | V2 [visto] | Il primario deve restare la cosa più solida |
| Barra di avanzamento senza colore | V2 [visto] | Si confonde con un pulsante |
| Testo secondario grigio chiaro | V3, V4, V7 cards [visto] | Fallisce 1.4.3 |
| Celeste freddo, gradienti lucidi, bagliori, resa 3D | V1, V5, V8 Yandex [visto] | Estranei alla carta calda |
| Ombre larghe 30-60 px | V3, V4 [visto] | Si toccano: sul telefono il gap della griglia è circa 10-14 px |
| Card bianche con ombra normale | V9 [visto] | È il look attuale, non una variante |

## 3. Materiali: valori di partenza

Provati in due mock; da rifinire nella vetrina.

```css
--neu-up-1: -2px -2px 5px rgba(255,255,255,.9), 2px 3px 6px rgba(60,47,33,.16);      /* pulsanti */
--neu-up-2: -4px -4px 10px rgba(255,255,255,.9), 5px 7px 16px rgba(60,47,33,.15);    /* card desktop */
--neu-up-2-phone: inset 1px 1px 0 rgba(255,255,255,.9), 2px 3px 7px rgba(60,47,33,.17);
--neu-in: inset 2px 2px 5px rgba(60,47,33,.2), inset -2px -2px 4px rgba(255,255,255,.8);
--neu-float: 0 0 0 1px var(--line), 0 10px 26px rgba(60,47,33,.24);                 /* sovrapposti */
--neu-edge: #7f776c;       /* contorno dei controlli */
--neu-ink-well: #625c54;   /* testo secondario negli incavi */
```

**Vincoli numerici [calcolo]**

- Bianco su carta: **1,14:1**; su stage: 1,23:1. La luce si vede appena, quindi **il rilievo lo fa l'ombra scura**. Anche questa, al 16%, dà solo 1,33:1. Nessuna combinazione morbida arriva a 3:1.
- `--neu-edge`: 3,88 su carta, 3,59 su stage, 4,13 su raised. Passa ovunque.
- `--line` #d8d0c3: 1,35 su carta. È decorativa, non un confine di controllo.
- `--ink-muted`: 4,92 su carta, 4,73 sulla sidebar, **4,54 su stage** (al limite). Negli incavi usare `--neu-ink-well`: 5,37 su stage.
- Brand su stage 8,03; carta su brand 8,69; carta sul primario premuto `#5d2726` 10,36.

**Fondo degli incavi: `--surface-stage` pieno, non `--wash-2`.** Oggi `--wash-2` su carta porta `--ink-muted` a **4,18:1** (4,44 su raised): riguarda già adesso segnaposto dei campi e tab inattive. La variante lo corregge; il look attuale andrebbe valutato a parte.

I due token nuovi (`--neu-edge`, `--neu-ink-well`) sono grigi caldi della stessa famiglia, non colori nuovi in senso visivo, ma vanno dichiarati all'utente.

## 4. Gerarchia: evitare "tutto in rilievo"

**Quattro ruoli, nient'altro**

| Ruolo | Chi |
| --- | --- |
| **Piatto** (default) | pagina, sidebar, header, testi, righe, voci non scelte, pannelli interni, badge |
| **Sporgente 1 / 2** | 1: pulsanti secondari e icona isolati. 2: card apribili |
| **Incavato** | campi, piste, voce scelta, dropzone |
| **Galleggiante** | dialog, viewer, popover, menu, toast, barra del telefono |

1. **Mai sporgente dentro sporgente.** Dentro una card: solo piatto, incavato o primario pieno. Un pannello galleggiante è un *nuovo foglio* e il conto riparte.
2. **Massimo due passaggi**: foglio → sporgente → incavato. Mai incavato dentro incavato.
3. **Budget per schermata**, oltre alla griglia: un primario, circa tre sporgenti 1, una voce affondata per gruppo.
4. **Scelta, una regola sola**: *con una pista visibile* il cursore sporge (segmented, switch, slider); *senza pista* la voce scelta affonda (sidebar, pillole, bottom nav, scelte). In entrambi i casi il segno costante è il **brand** più un segno di forma (peso, icona piena, spunta o bordo).
5. **Il gruppo non scelto resta piatto.** Otto pillole sporgenti più otto card sporgenti rumoreggiano; nel mock con pillole piatte la griglia resta protagonista [mock].
6. **Il brand serve solo a tre cose**: azione primaria, scelta attiva, focus (`#8c4436`). Mai come ombra decorativa, titolo o fondo di card. Le etichette "In 1 look" e gli occhielli oggi in brand passano a muted o ink-soft.
7. **Prima lo spazio, poi il tono, poi il rilievo.** Per separare due blocchi si parte dallo spazio.
8. **Prova di rimozione**: senza alcun `box-shadow` la schermata deve restare usabile. Hype4 e CSS-Tricks citano lo stesso principio [letto].

## 5. Traduzione componente per componente

**Stati comuni**, validi salvo eccezioni in tabella:

| Stato | Resa |
| --- | --- |
| Hover | Solo con `(hover: hover)`: testo a ink pieno, ombra un gradino più netta; niente salto |
| Premuto | `--neu-in` immediato più `scale(.97)`; testo resta ink. Momentaneo |
| Scelto | `--neu-in`, fondo stage, testo brand, peso 600+, segno di forma. Permanente |
| Focus | `outline: 2px solid #8c4436; outline-offset: 2px`, **sempre fuori** dal bordo, sopra ogni altro stato (6,17 su carta, 5,7 su stage) |
| Disabilitato | **Piatto**, nessuna ombra, `--line` 1px, testo muted pieno. Non `opacity: .5` |
| Caricamento | Mantiene rilievo e larghezza; spinner più testo ("Generating…"), `aria-busy`. Non sembra disabilitato |
| Errore | Bordo 1,5px `#8a3f35` più icona più messaggio sotto. Mai ombra rossa |

`#8a3f35` (errore) e `#8c4436` (focus) sono quasi identici: **l'errore non può essere solo un bordo**. Servono icona e testo; se coesistono, bordo interno = errore, contorno staccato = focus.

### Struttura

| Superficie | Resa |
| --- | --- |
| **Pagina** | Piatta, `--paper` uniforme. Niente gradienti o grana sotto superfici in rilievo |
| **Sidebar** | Piatta, tono attuale (≈ `#f2ebdf`), nessun bordo in rilievo. Voci a riposo piatte; hover fondo stage; **attiva incavata**, testo e icona brand, icona piena (già c'è). Oggi l'attiva è un chip sporgente: si inverte. Sottovoci Settings: mai un secondo incavo, solo testo brand e barretta 2px. Collassata a icone: incavo quadrato da 40px. Focus interno (`-2px`), perché il contenitore taglia |
| **PageHeader** | Piatto e **opaco**, senza sfocatura; quando si scorre, una riga `--line` in basso. Azioni a destra: primario brand, "How do I look?" sporgente 1. Conservare i vincoli del componente: nessun filter/transform sugli antenati, `z-30` |
| **Pillole di categoria** | A riposo **piatte** (testo muted); hover fondo stage; scelta incavata con bordo interno brand 1,5px e peso 600+. Filtro colore: stessa resa più pallino |
| **Bottom nav** | Barra **opaca** `--paper` con `--neu-float`: i contenuti passano sotto, quindi non può fingere di essere lo stesso foglio. Scheda attiva incavata, icona piena, testo brand. Etichette da 9 a 11px. Il pill mobile può restare: diventa l'incavo che scorre. Compatta: solo icone, nome accessibile invariato |
| **Azioni flottanti sul telefono** | Primario brand pieno; secondaria opaca con `--neu-float`. Niente vetro scuro |

### Capi e outfit

| Superficie | Resa |
| --- | --- |
| **Card capo, scontornato** | **Sporgente 2, fondo `--surface-stage` pieno**, capo piatto con `--shadow-contact`. È una card che si apre, quindi sporge; incavata sembrerebbe una fila di buchi [mock]. Il gradiente quasi bianco attuale è il fondo peggiore per il bianco: **1,03:1** in alto, contro 1,23 su stage [calcolo] |
| Capo bianco o crema | Nessun fondo unico basta: il crema `#e8dcc4` su stage scende a **1,10** (1,19 su carta). Il contorno lo dà l'**ombra di contatto**: rinforzare il primo strato da .12 a circa .22. Verificare con foto reali: il demo non ha capi bianchi |
| **Card con foto piena** | Cornice di carta 6-8px sporgente, foto **piatta** dentro con raggio ridotto (20 → 14). Un'ombra interna finirebbe *sotto* l'immagine [generale]: la cornice serve davvero. Nessuna ombra di contatto (come oggi) |
| Stati card | Hover: ombra più netta. Premuta: ombra ridotta, non incavo. Selezionata: contorno 2px brand **e** checkbox. Caricamento: tile piatto stage, senza luccichio in rilievo. Errore: tile piatto, icona, testo, "Retry" |
| **Outfit (card e palco)** | Un solo sporgente 2 su stage; capi sovrapposti con la propria ombra, **nessuna cornice per ogni capo**. "Wore it" è un pulsante sopra il palco: fondo pieno `--paper-raised` con bordo, senza rilievo; "Worn" con ✓ e testo brand |
| **Deck di suggerimenti** | Solo la carta davanti ha ombra; quelle dietro piatte con bordo `--line`. Trascinamento: resta `transform`, senza cambiare ombra a ogni frame. ♥ primario pieno 72px, ✕ sporgente 1 60px. Like/pass sempre con icona o testo |
| **Hot card** | Sporgente 2 su carta, icona in un tondo **piatto**. Se insieme alla griglia pesano troppo: piatte con bordo |
| **Profilo colore, cheat sheet** | Aree di confronto colore **piatte e neutre**: ombre e tono falsano il giudizio. L'output esportato delle cheat sheet non cambia con la variante |

### Superfici sovrapposte

| Superficie | Resa |
| --- | --- |
| **Viewer del capo** | Galleggiante, opaco. Foto: palco piatto stage. "Generate model photo": primario pieno. ⋯ e ✕ stanno sopra la foto: tondi pieni con bordo, non neumorfici. "Ways to wear it": miniature piatte, scelta con bordo brand e spunta; "Add" tratteggiata. Righe Category/Colors: **piatte** con separatore, non una fila di campi incavati |
| **Dialog, sheet** | Galleggianti, `--paper`, raggio attuale. Dentro riparte la scala. Scrim leggero, senza sfocatura sul telefono |
| **Popover, menu, tooltip** | Galleggianti, `--paper-raised`, bordo `--line`. Voci piatte; evidenziata stage; spuntata con ✓ |
| **Toast** | Galleggiante, icona colorata più testo; errore con azione o chiusura. Mai incavato |

### Controlli

| Controllo | Resa |
| --- | --- |
| **Primario** | Brand pieno, unica ombra scura, niente luce bianca a sinistra. Hover `#8c4436`; premuto `#5d2726` con ombra interna. Disabilitato: stage piatto e testo muted. Oggi a opacità .5 l'etichetta scende a 2,55:1: è ammesso, ma illeggibile |
| **Secondario / outline** | Fondi in un solo stile: sporgente 1, fondo carta |
| **Ghost** | Piatto; hover stage; premuto incavato leggero |
| **Icona** | Isolata: sporgente 1. In gruppo o dentro una card: ghost. Area minima 44px sul telefono. Icona in ink, mai incisa |
| **Distruttivo** | Piatto, testo errore più icona; pieno solo nella conferma |
| **Input, textarea** | Incavo stage **con bordo `--neu-edge` 1px**; focus: fondo raised più contorno. Etichetta sempre visibile. Senza bordo, sul lato basso-destro l'incavo sparisce [mock] |
| **Select** | Come Input, più freccia. Aperto: bordo brand, freccia ruotata |
| **Checkbox, radio** | Piccoli: niente rilievo. Fondo raised, bordo `--neu-edge` 1,5px; attivi brand pieno più ✓ o punto |
| **Switch** | Pista incavata con bordo `--neu-edge`, pomello sporgente; acceso: pista brand, pomello a destra |
| **Slider** | Pista 8-10px incavata con bordo, parte piena brand, pomello raised con anello brand 2px |
| **Progress** | Pista incavata, barra brand **piatta**, valore in testo. Con testo accanto il bordo è facoltativo |
| **Tabs a linea** | Piatte, linea brand 2px e peso maggiore. È la forma giusta per Overview e Settings |
| **Tabs segmented** | Pista incavata, scelta sporgente 1 con testo brand |
| **Badge** | **Sempre piatto**: sporgente sembrerebbe un pulsante. Stato: icona più testo |

### Flussi

| Superficie | Resa |
| --- | --- |
| **Wizard** | Dialog galleggiante. Passi: segmenti piatti, corrente brand, fatti ink-muted, più "Step 1 of 3". Provider come radio card: a riposo **piatte con bordo**, scelta incavata con bordo brand 2px **e spunta**. Oggi nella schermata del provider OpenRouter e MiniMax hanno entrambi il bordo nero [visto]: il focus o l'hover si confonde con la scelta, e la variante deve separarli |
| **Dropzone** | Incavo ampio, bordo **tratteggiato `--neu-edge`** (oggi `--line`, 1,35:1), icona, istruzione. Trascinamento sopra: fondo raised, bordo brand pieno, testo "Drop to add". Caricamento: barra. Fatto: anteprima, ✓, bordo continuo. Errore: icona e messaggio |
| **Stati vuoti** | Piatti: icona ink-muted, una frase, un primario. Niente grande vasca vuota (oggi "Suggest outfits" ha un riquadro tratteggiato che sembra una dropzone [visto]). Il tratteggio resta riservato a dropzone e "Add" |

## 6. Accessibilità: guasti noti e contromisure

| Guasto | Contromisura |
| --- | --- |
| **1.4.3** testo secondario troppo chiaro (V3, V4, V7) | Muted `#6d675f` solo su carta, sidebar e raised; negli incavi `#625c54`. Mai opacità sul testo. Vale anche per segnaposto, hover e focus [letto, W3C] |
| **1.4.11** controllo definito solo dall'ombra | W3C non impone un bordo se testo o icona identificano il controllo; lo impone quando manca un altro modo visivo [letto]. Quindi bordo `--neu-edge` a campi, checkbox, radio, switch, slider. Pulsanti con testo ≥ 4,5:1: rilievo libero |
| **1.4.11** stato scelto o premuto illeggibile | Colore, peso e forma insieme. Non basta ink → brand: tra loro 1,44:1 |
| **1.4.1** solo colore | Icona piena, spunta, linea, `aria-current`/`aria-pressed` |
| **Focus** invisibile o confuso col rilievo | Contorno solido esterno, mai ombra. L'alone attuale al 12% vale 1,19:1: solo decorazione. Attenzione ai contenitori che tagliano |
| **Disabilitato = premuto** | Disabilitato piatto, premuto affondato. Se conta, spiegare a parole perché è disabilitato |
| **Non si capisce cosa si preme** (Axess Lab) | Sporgente = interattivo, sempre; un blocco informativo non sporge mai. Icone con etichetta o tooltip |
| **forced-colors** | `box-shadow` diventa `none` [letto, MDN]: spariscono rilievo, incavi **e** gli `inset-ring` di Tailwind, che sono ombre. Già oggi checkbox e radio (`border-0` + `inset-ring`) perdono il contorno, e in `src/` non c'è alcuna regola `forced-colors`. Usare bordi veri, anche `1px solid transparent`; scelto = bordo o `outline` con `Highlight`; focus con `outline` |
| **prefers-contrast: more** | Via tutte le ombre, bordo pieno `--ink-muted`, 2px sullo scelto, muted → ink-soft. Il palco resta stage, come già spiega il CSS dell'app |
| **reduced-motion / reduced-transparency** | Cambi di stato senza spostamento. La variante è opaca, quindi la trasparenza non serve |
| **Zoom 200-400%, schermi scarsi** | BOIA: ciò che si distingue in alta risoluzione può non distinguersi altrove. Provare a 1x, luminosità bassa, 400% |

La variante è opzionale, ma **deve essere conforme da sola**: non vale "chi non vede bene usi l'altra".

## 7. Telefono e prestazioni

- **Ombre su griglie da 55+ capi.** Desktop due ombre per card; **telefono una sola più filo di luce interno** (`--neu-up-2-phone`): nel mock l'effetto resta e le card non si toccano a 12px [mock]. Le doppie ombre esterne richiedono gap di almeno 24px.
- **`drop-shadow` sui PNG** è probabilmente il costo maggiore [generale]: oggi sono due per capo. Sul telefono provarne una sola, misurando con capi bianchi.
- **Non animare il blur delle ombre.** Le sfocature costano nel paint; conviene `transform`/`opacity` [letto, web.dev]. Sulle card: seconda ombra su pseudo-elemento, animandone l'opacità. Sui pulsanti: cambio immediato. Niente `will-change` sulla griglia.
- **Un guadagno possibile**: header, barra e scrim opachi eliminano `backdrop-filter`, che il CSS dell'app indica come costo misurato su Android.
- **Taglio delle ombre.** Già oggi, a sinistra di "ALL" e delle hot card, si vede il bordo netto del taglio [visto]. L'alone va anche a sinistra e in alto: nei contenitori con `overflow` servono almeno 10-12px **su tutti i lati**, compensati da margini negativi. Vale per pillole, hot card, ScrollArea, dialog. Anche `content-visibility: auto` taglia l'ombra [generale].
- **Ordine delle ombre**: nel mock il bordo brand messo *dopo* le ombre interne veniva schiarito in basso a destra. Bordo vero, oppure primo nella lista.
- **Tocco**: niente hover; il premuto deve vedersi subito. Bersagli 44px.
- **`.app-shell__page` scala a .94** quando si apre un foglio: verificare che la griglia con le ombre nuove non perda frame.
- **Sole e luminosità bassa**: il rilievo sparisce per primo; con la prova di rimozione resta tutto usabile.

## 8. Rischi e decisioni per il piano

1. ~~Shot dell'utente mai visti~~: risolto, vedi §0.
2. **Fondo `stage` per tutte le card** è il cambio più visibile: la griglia diventa più calda e uniforme. Consigliato; alternativa: carta sporgente, più "pura" ma peggiore per il bianco.
3. **CSS legacy**: molte superfici scrivono ombre e vetro fuori dai componenti `ui/`. Cambiare solo i token shadcn darebbe una variante a metà.
4. **Ombra scura troppo timida o sporca**: tarare tra .12 e .20. Sopra .25 il crema sembra macchiato.
5. **Banco di prova**: la vetrina esistente (`src/showcase-entry.jsx`) in entrambe le varianti.

**Accettazione minima**: prova senza ombre; `forced-colors`; `prefers-contrast: more`; griglia con capo bianco, crema, nero e foto piena; focus da tastiera su ogni controllo; premuto, scelto, disabilitato e caricamento affiancati e distinguibili in scala di grigi; scorrimento su un Android reale.


# Registro problemi della migrazione a shadcn/ui

Registro tenuto durante l'esecuzione di [shadcn-migration-plan.md](shadcn-migration-plan.md). Raccoglie i rischi noti all'avvio (sezione 1) e ogni incompatibilità, compromesso o decisione tecnica emersa negli step (sezione 2). Una voce non si cancella: quando è risolta si aggiorna lo **stato** e si indica lo step e il commit che la chiudono.

Valori di stato: `aperto`, `in esame` (uno step ci sta lavorando), `risolto`, `accettato` (resta com'è per scelta, con il compromesso descritto), `rinviato` (fuori da questa migrazione, vedi S41).

## Come aggiungere una voce

Il CODER che incontra qualcosa che non si può portare su shadcn senza perdere funzioni o aspetto non lo forza e non lo elimina (regola comune 2): lascia l'implementazione attuale e aggiunge una voce in fondo alla sezione 2, con il numero successivo, in questo formato:

```markdown
### N<numero>. <titolo breve>

- **Cosa:** il comportamento o la parte di interfaccia coinvolta.
- **Dove:** file e righe (o componenti, classi CSS, hook).
- **Perché:** cosa impedisce la migrazione diretta (limite del componente shadcn o di Base UI, conflitto di stile, gesture, accessibilità…).
- **Compromesso:** cosa è stato fatto per ora (es. "resta il markup attuale con il CSS nel layer `legacy`").
- **Proposta:** come si potrebbe risolvere in seguito, e se serve una decisione dell'utente.
- **Step:** lo step che l'ha trovata · **Stato:** aperto
```

Se la voce richiede una scelta dell'utente, il COORDINATOR la riporta anche in "Decisioni prese" del piano come decisione aperta.

## 1. Rischi noti all'avvio

### R1. `ViewerPanel`: crescita dalla card e gesture del bottom sheet

- **Cosa:** il guscio di tutti i pannelli (drawer a destra su desktop, bottom sheet su telefono) cresce dalla card che lo ha aperto, ha una gesture di trascinamento con inerzia, resistenza e rilascio veloce, un'uscita animata e una istantanea con Escape, la chiusura con permesso asincrono (`onRequestClose`) e un focus trap opzionale.
- **Dove:** `src/components/ViewerPanel.jsx`, con `useSheetGesture`, `useExpandOrigin`, `useDismiss`; usato da 10 file.
- **Perché:** Dialog, Sheet e Drawer di shadcn non prevedono la crescita da un elemento di origine né una gesture con inerzia configurabile; il Drawer della CLI potrebbe essere basato su vaul e non su Base UI. Un errore qui si ripercuote su 10 superfici.
- **Step che lo risolve:** S20 (prova tecnica con tre strade e nota di decisione in questo registro), poi S21.
- **Stato:** aperto

### R2. Animazione chip → pannello di Import e Mirror

- **Cosa:** il pannello di Import e quello di Mirror si aprono crescendo dal chip che li attiva; è una delle animazioni firma dell'app.
- **Dove:** `src/import-flow.jsx`, `src/mirror.jsx`, hook `usePopoverOrigin`.
- **Perché:** il Popover di shadcn gestisce apertura, chiusura e focus ma non un'animazione di crescita dall'origine con le curve dell'app; sostituirlo rischia di perdere l'animazione.
- **Step che lo risolve:** S24 (si sostituisce solo la gestione di apertura, chiusura e focus se il primitivo lo consente senza perdere l'animazione; altrimenti si annota e si lascia).
- **Stato:** aperto

### R3. Settings: chiusura con permesso asincrono e controller sempre attivi

- **Cosa:** la finestra Settings è sempre montata perché possiede i controller di Google Drive e Cloudflare R2, che girano anche a finestra chiusa; i due pannelli provider restano montati anche se nascosti; Escape, pulsante e clic fuori passano da un `requestClose` asincrono (Drive può rifiutare o annullare prima un'anteprima); la finestra si riapre sulla scheda giusta dopo un ricaricamento causato da una scrittura di `.env` e può tornare alla procedura guidata.
- **Dove:** `src/settings-modal.jsx`, `src/settings-modal.css`, chiavi di `sessionStorage` lette in `src/App.jsx`.
- **Perché:** Dialog e Tabs di shadcn smontano per default il contenuto chiuso o non attivo e chiudono in modo sincrono su Escape e clic fuori.
- **Step che lo risolve:** S14 (ADVISOR prima).
- **Stato:** aperto

### R4. Preflight su CSS scritto contando sui default del browser

- **Cosa:** Preflight di Tailwind azzera margini di titoli e paragrafi, bordi e sfondi dei pulsanti, stili degli elenchi, display delle immagini.
- **Dove:** 21 file CSS, circa 8.800 righe (3.165 in `src/styles.css`).
- **Perché:** il CSS esistente non dichiara molte di queste proprietà e si appoggia ai default del browser; anche con il CSS vecchio nel layer `legacy` sopra `base`, ciò che non è dichiarato cambia.
- **Step che lo risolve:** S07 (ADVISOR prima): confronto con la baseline in `docs/screenshots/shadcn-baseline/` e sezione di compatibilità nel layer `legacy`; ripiego possibile: Preflight spento e reset minimo sui soli componenti con `data-slot`, da annotare qui.
- **Stato:** aperto

### R5. Ordine in cascata implicito e `!important` dentro i layer

- **Cosa:** l'ordine con cui si applicano i 21 file CSS dipende oggi dall'ordine degli import nei `.jsx`; spostandoli nel layer `legacy` va riprodotto esattamente. I 10 `!important` esistenti, dentro i cascade layer, invertono la priorità tra layer.
- **Dove:** import CSS sparsi in `src/**/*.jsx`; i 10 `!important` nei CSS di `src/`.
- **Perché:** un ordine diverso o un `!important` che passa sopra le utility di Tailwind cambia la resa senza errori visibili in build.
- **Step che lo risolve:** S06 (ADVISOR prima).
- **Stato:** aperto

### R6. Nomi di variabili in comune con il tema Tailwind

- **Cosa:** `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--ease-out` e `--ease-in-out` dell'app hanno lo stesso nome di variabili del tema Tailwind v4.
- **Dove:** `:root` in `src/styles.css` e i loro usi.
- **Perché:** senza una scelta esplicita le utility `shadow-sm`, `ease-out` ecc. userebbero i valori di Tailwind, oppure il tema sovrascriverebbe quelli dell'app.
- **Step che lo risolve:** S06 (decisione esplicita: i valori dell'app diventano quelli del tema, quindi ombre calde e curve dell'app anche per le utility).
- **Stato:** aperto

### R7. Sidebar e rimontaggio di `.app-shell`

- **Cosa:** il contenitore `.app-shell` ha `key={archiveGeneration}` e si rimonta a ogni cambio di archivio; lo stato "ridotta/estesa" della sidebar (D4) andrebbe perso.
- **Dove:** `src/App.jsx`, futuri `AppShell` e `AppSidebar`.
- **Perché:** il `SidebarProvider` di shadcn tiene lo stato in React; se sta dentro l'elemento con la chiave si azzera.
- **Step che lo risolve:** S11 (provider fuori dall'elemento con la chiave, oppure stato persistito nel browser).
- **Stato:** aperto

### R8. Select nativo su telefono

- **Cosa:** sul telefono i campi a scelta oggi aprono il selettore nativo del sistema; il Select di shadcn lo sostituirebbe con un popup disegnato.
- **Dove:** i `<select>` nativi di oggi (`src/item-editor.jsx`, `src/import-flow.jsx`, `src/inspo.jsx`, `src/cheat-sheets.jsx`) e ogni campo a scelta che le Fasi 3 e 5 porteranno su Select.
- **Perché:** il selettore nativo è più comodo e accessibile su telefono; perderlo è una regressione di comportamento.
- **Step che lo risolve:** Fase 3 (S14–S19) e Fase 5 (S26–S38), caso per caso, valutando `native-select` al posto di Select.
- **Stato:** aperto

### R9. Punto di rottura 860px contro 768px

- **Cosa:** l'app passa al layout telefono sotto 860px (`useIsPhone` e media query nel CSS); shadcn (hook `useIsMobile`, Sidebar) usa 768px.
- **Dove:** `src/hooks/useIsPhone.js`, media query nei CSS di `src/`, futuri componenti `src/components/ui/`.
- **Perché:** tra 768 e 860px sidebar e `BottomNav` sarebbero visibili insieme o nessuna delle due.
- **Step che lo risolve:** S08 (impostazione) e S11 (sidebar da 861px in su, `BottomNav` sotto, come da D1).
- **Stato:** aperto

### R10. Prototipi che condividono `src/styles.css`

- **Cosa:** le pagine `prototype*.html` e `src/prototypes/` usano `src/styles.css` e i token `--accent`, `--accent-warm`, `--muted` (7 file).
- **Dove:** `src/prototypes/`, `prototype*.html` nella radice.
- **Perché:** sono fuori ambito e non vanno ridisegnati, ma la rinomina dei token, i layer e Preflight possono romperne la resa o il caricamento.
- **Step che lo risolve:** S05 (rinomina estesa ai prototipi), S06 e S07 (verifica che si carichino ancora).
- **Stato:** aperto

## 2. Voci emerse durante la migrazione

Nessuna voce per ora.

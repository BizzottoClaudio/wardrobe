# Tinder della UI

19 carte per scegliere come migliorare l'interfaccia: ogni carta mette "Oggi" e una o due proposte nello stesso punto. L'app vera non cambia finché le scelte non sono fatte. L'elenco e i motivi sono in [PIANO.md](PIANO.md). **Le scelte sono fatte (2027-01-01): cosa costruire è in [DECISIONI.md](DECISIONI.md)**; la carta G2 è riproposta in [tinder-ui-2-scheda-capo](../tinder-ui-2-scheda-capo/).

Si risponde dal link che dà `avvia`: le risposte si salvano da sole in `risposte.md` e `risposte.json`, qui accanto. `varianti.html` aperto da solo non salva; pesa circa 22 MB e non è versionato, come le copie in `copie/`: si rigenera così, sempre con dati finti (mai un `data/` vero).

```sh
# Dalla radice del repo. <demo> è una cartella dati vuota, <radice> una cartella vuota senza .env: così il server non trova chiavi AI
# (togli dall'ambiente anche OPENAI_API_KEY, GEMINI_API_KEY* e OPENROUTER_API_KEY)
node docs/screenshots/neumorphic/seed.mjs <demo> --many 40
node docs/tinder-ui/dati.mjs <demo>                     # nomi realistici, più outfit e valigie piene
npx vite build --outDir <dist>
node scripts/server.mjs --port 5560 --root <radice> --data-dir <demo> --cache-dir <cache> --dist <dist>

# In un altro terminale. La skill tinder-ui viene dal progetto ui-tinder-decision
T=~/.claude/skills/tinder-ui/tinder.mjs
node $T cattura docs/tinder-ui [nomi…]    # fotografa le schermate dell'app in copie/
node $T genera docs/tinder-ui             # scrive varianti.html e tinder.json
node $T controlla docs/tinder-ui [id…]    # prova ogni carta e crea controllo/<id>.png
node $T avvia docs/tinder-ui              # accende il salvataggio e dà il link
node $T risposte docs/tinder-ui           # legge le risposte
```

Le carte sono in `carte/`, un file per modulo; `0-pagina.js` contiene gli aiuti e `9-tutte.js` l'elenco. `icone.mjs` rigenera `00-icone.js`.

Non servono più, perché li sostituisce la skill: `modello.html`, `genera.mjs`, `controlla.mjs`, `fotografa.mjs`, `prova.mjs`, `package.json` e `package-lock.json`.

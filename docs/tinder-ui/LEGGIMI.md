# Tinder della UI

25 carte per scegliere come migliorare l'interfaccia: ogni carta mette "Oggi" e una o due proposte nello stesso punto. L'app vera non cambia finché le scelte non sono fatte. L'elenco e i motivi sono in [PIANO.md](PIANO.md).

`varianti.html` è un file solo di circa 22 MB, si apre con doppio clic. Non è versionato, come le copie in `copie/`: si rigenera così, sempre con dati finti (mai un `data/` vero).

```sh
# Dalla radice del repo. <demo> è una cartella dati vuota, <radice> una cartella vuota senza .env: così il server non trova chiavi AI
# (togli dall'ambiente anche OPENAI_API_KEY, GEMINI_API_KEY* e OPENROUTER_API_KEY)
node docs/screenshots/neumorphic/seed.mjs <demo> --many 40
node docs/tinder-ui/dati.mjs <demo>                     # nomi realistici, più outfit e valigie piene
npx vite build --outDir <dist>
node scripts/server.mjs --port 5560 --root <radice> --data-dir <demo> --cache-dir <cache> --dist <dist>

# In un altro terminale
cd docs/tinder-ui && npm ci
node cattura.mjs [nomi…]    # fotografa le schermate dell'app in copie/
node genera.mjs             # scrive varianti.html
node controlla.mjs [id…]    # prova ogni carta e crea controllo/<id>.png
node prova.mjs              # prova tasti, note, risposte copiate e le viste "tutte insieme"
```

Le carte sono in `carte/`, un file per modulo; `0-pagina.js` contiene gli aiuti e `9-tutte.js` l'elenco e le coppie in contrasto. `icone.mjs` rigenera `00-icone.js`.

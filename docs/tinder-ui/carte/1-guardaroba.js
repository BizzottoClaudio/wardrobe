const SIDEBAR_TUTTE = ["guardaroba", "outfit", "viaggi", "inspo-fonti", "capi-scelti"];
const secondari = (d) => tutti(d, ".top-actions .top-action--secondary");
/** Una voce di sidebar fatta come le altre: si copia "Travel" e si cambiano icona e nome. */
const voceSidebar = (d, icona, nome, numero = "") => {
  const li = tutti(d, "[data-slot=sidebar-content] nav > ul > li").at(-1).cloneNode(true);
  const b = uno(li, "button");
  b.removeAttribute("aria-current"); b.removeAttribute("data-active"); b.setAttribute("aria-pressed", "false");
  uno(li, "svg").replaceWith(nodo(d, ic(icona)));
  uno(li, "button > span:last-child").textContent = nome;
  if (numero) b.append(nodo(d, `<span style="margin-left:auto;font-size:12px;color:var(--ink-muted);font-variant-numeric:tabular-nums">${numero}</span>`));
  return li;
};
const usoDi = (nome) => (USI[nome] ? (USI[nome][0] === "today" ? "Worn today" : `Worn ${USI[nome][0]}`) : "Never worn");

const GUARDAROBA = [
  {
    id: "G1", modulo: "Guardaroba", titolo: "Le azioni in alto", copia: "guardaroba", focus: ".top-actions", fermo: true, insieme: SIDEBAR_TUTTE,
    oggi: "Quattro pulsanti uno accanto all'altro: \"Add clothes\", che usi sempre, pesa quasi come i tre strumenti che apri ogni tanto. Nelle altre pagine My colours e Declutter spariscono.",
    varianti: [
      {
        nome: "Strumenti nella barra a sinistra",
        testo: "In alto resta solo Add clothes. How do I look?, My colours e Declutter diventano un gruppo \"Tools\" nella barra a sinistra: hanno sempre lo stesso posto e si aprono da ogni pagina.",
        tocca: "Tocca una scelta scritta: la barra a sinistra oggi è solo navigazione.",
        focus: ".tu-strumenti", fai(d) {
          secondari(d).forEach((b) => b.remove());
          const g = nodo(d, `<div class="tu-strumenti" style="padding:0 8px"><div class="tu tu-o" style="padding:6px 12px 8px">Tools</div><ul style="display:grid;gap:4px;margin:0;padding:0;list-style:none"></ul></div>`);
          uno(g, "ul").append(voceSidebar(d, "MagicWand", "How do I look?"), voceSidebar(d, "Palette", "My colours"), voceSidebar(d, "Broom", "Declutter", "41"));
          uno(d, "[data-slot=sidebar-content]").append(g);
        },
      },
      {
        nome: "Riquadri che si spiegano",
        testo: "Sotto il titolo, tre riquadri con una riga che dice a cosa servono e perché aprirli adesso. In alto resta un solo pulsante.",
        tocca: "I riquadri scorrono via con la pagina e stanno solo in Wardrobe.",
        focus: ".top-actions, .tu-riquadri", fai(d) {
          secondari(d).forEach((b) => b.remove());
          const testata = uno(d, ".app-shell__page .gallery-header") ?? uno(d, ".app-shell__page main");
          if (!d.querySelector("nav[aria-label='Filter wardrobe by item type'], .tu-tessere, .tu-ricerca")) return;
          const r = (i, t, s, n = "") => `<button class="tu-card tu-r" style="flex:1;gap:14px;padding:14px 16px"><span class="tu-stage" style="display:grid;place-content:center;width:42px;height:42px;border-radius:12px;color:var(--brand)">${ic(i, 20)}</span><span class="tu-sp"><b class="tu-t">${t}</b><span class="tu-m" style="display:block">${s}</span></span>${n}${ic("CaretRight", 14)}</button>`;
          testata.before(nodo(d, `<div class="tu tu-r tu-riquadri" style="padding:22px 56px 0;gap:18px">${r("MagicWand", "How do I look?", "A photo in, honest advice out")}${r("Palette", "My colours", "Six questions, one palette")}${r("Broom", "Declutter", "41 pieces you never wear")}</div>`));
        },
      },
    ],
  },
  {
    id: "G2", modulo: "Guardaroba", titolo: "Cercare e filtrare", copia: "guardaroba", focus: ".gallery-header", fermo: true,
    oggi: "Per cercare un capo devi andare in Overview › Pieces: qui non si può. Non si sa quanti capi ha ogni categoria e non si può cambiare l'ordine.",
    varianti: [
      {
        nome: "Ricerca, ordine e numeri",
        testo: "Una riga per cercare per nome, colore o tessuto e per scegliere l'ordine; sotto, le stesse categorie con il numero di capi.",
        tocca: "La ricerca esiste già in Pieces; l'ordine è una funzione nuova. \"Matches my colors\" resta in fondo alle categorie quando hai un profilo.",
        fai(d) {
          const gruppi = perTipo(capiDi(d)), tot = [...gruppi.values()].flat().length;
          uno(d, ".gallery-meta-row").replaceChildren(nodo(d, `<div class="tu tu-r tu-ricerca" style="width:100%;gap:14px"><div class="tu-campo v tu-sp">${ic("MagnifyingGlass", 17)}Search by name, color, fabric…</div><button class="tu-b" style="height:42px">${ic("SortAscending")}Newest first${ic("CaretDown", 12)}</button></div>`));
          for (const b of tutti(d, ".category-nav button")) {
            const n = b.textContent.trim() === "All" ? tot : gruppi.get(b.textContent.trim())?.length;
            if (n) b.append(nodo(d, `<span style="margin-left:6px;opacity:.72;font-variant-numeric:tabular-nums">${n}</span>`));
          }
        },
      },
      {
        nome: "Categorie da guardare",
        testo: "Ogni categoria è una tessera con un tuo capo e il numero: si riconosce a colpo d'occhio e il bersaglio è grande.",
        tocca: "Senza ricerca: per quella resta Pieces.",
        fai(d) {
          const capi = capiDi(d), gruppi = perTipo(capi);
          const t = (nome, src, n, on) => `<button class="${on ? "tu-stage" : ""}" style="flex:1;display:grid;justify-items:center;gap:5px;padding:10px 4px 9px;border-radius:16px;${on ? "box-shadow:var(--neu-selected);color:var(--brand)" : ""}">${src ? foto(src, "width:54px;height:54px") : `<span style="display:grid;place-content:center;height:54px">${ic("CoatHanger", 34)}</span>`}<span style="font-size:12.5px;font-weight:${on ? 700 : 500}">${nome} <span class="tu-n">${n}</span></span></button>`;
          uno(d, ".gallery-header").replaceChildren(nodo(d, `<div class="tu tu-r tu-tessere" style="width:100%;gap:8px">${t("All", "", capi.length, true)}${[...gruppi].map(([k, v]) => t(k, v[Math.min(2, v.length - 1)].src, v.length)).join("")}</div>`));
        },
      },
    ],
  },
  {
    id: "G3", modulo: "Guardaroba", titolo: "La griglia dei capi", copia: "guardaroba", focus: ".gallery-grid", alta: 590, fermo: true,
    oggi: "Si vedono otto capi per volta e le scarpe stanno in fondo a una pagina lunga sei schermi. I capi sono già in ordine di categoria, ma nessun titolo lo dice.",
    varianti: [
      {
        nome: "Uno scaffale per categoria",
        testo: "Ogni categoria è una riga che scorre di lato, come i ripiani di un armadio: in una schermata vedi l'inizio di tutto e \"See all\" apre la categoria.",
        tocca: "Quando scegli una categoria nei filtri torna la griglia di quella categoria.",
        fai(d) {
          const g = uno(d, ".gallery-grid"), gruppi = perTipo(capiDi(d));
          g.style.cssText = "display:block;padding-top:28px";
          for (const [nome, capi] of gruppi) {
            const s = nodo(d, `<section style="margin-bottom:26px"><div class="tu tu-r" style="margin-bottom:14px"><h2 style="font-size:17px;font-weight:600">${nome} <span class="tu-n" style="font-size:13px;margin-left:4px">${capi.length}</span></h2><span class="tu-sp"></span>${capi.length > 6 ? `<span class="tu-m tu-r" style="gap:5px">See all ${ic("CaretRight", 12)}</span>` : ""}</div><div class="tu-ripiano" style="display:flex;gap:18px;margin:-14px -56px -14px -14px;padding:14px 0 14px 14px;overflow:hidden"></div></section>`);
            for (const c of capi) { c.n.style.cssText += ";flex:0 0 148px;width:148px"; uno(c.n, ".gallery-item__art").style.cssText = "height:158px;aspect-ratio:auto"; uno(s, ".tu-ripiano").append(c.n); }
            g.append(s);
          }
        },
      },
      {
        nome: "Griglia fitta",
        testo: "Sei capi per riga invece di quattro, con il nome su una riga sola: in una schermata ne vedi diciotto, più del doppio.",
        css: `main .gallery-grid{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:20px 16px!important}
          .gallery-grid .gallery-item__art{height:138px!important;aspect-ratio:auto!important;padding:10px!important}
          .gallery-grid .gallery-item__name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px}
          .gallery-grid .gallery-item__label{padding-top:0!important}`,
      },
    ],
  },
  {
    id: "G4", modulo: "Guardaroba", titolo: "Cosa dice la scheda di un capo", copia: "guardaroba", focus: (d) => tutti(d, ".gallery-item").slice(0, 4), fermo: true,
    oggi: "Sotto il nome c'è \"TOP · IN 2 LOOKS\": la categoria si vede già dalla foto, mentre se quel capo lo metti davvero non lo dice nessuno.",
    varianti: [
      {
        nome: "Quando l'hai messo",
        testo: "Al posto della categoria, l'ultima volta che l'hai messo e in quanti outfit è. I capi mai messi si riconoscono mentre scorri.",
        tocca: "Usa gli usi che l'app registra già con \"Wore it\". Finché non ne registri, quasi tutto dice \"Never worn\".",
        fai(d) {
          for (const c of capiDi(d)) {
            const mai = !USI[c.nome];
            uno(c.n, ".gallery-item__type").replaceChildren(nodo(d, `<span style="text-transform:none;letter-spacing:0;font-size:12px;color:var(--ink-muted)">${mai ? "" : `<b style="color:var(--ink-soft);font-weight:600">`}${usoDi(c.nome)}${mai ? "" : "</b>"}${c.look ? ` · ${c.look} ${c.look > 1 ? "looks" : "look"}` : ""}</span>`));
          }
        },
      },
      {
        nome: "Segnalo dalla griglia",
        testo: "Un pulsante sulla scheda registra \"lo metto oggi\" senza aprire il capo; quando è attivo resta segnato. Il testo sotto non cambia.",
        tocca: "Funzione nuova: oggi si registrano solo gli outfit interi. Aggiunge un segno su ogni foto.",
        fai(d) {
          for (const c of capiDi(d)) {
            const on = USI[c.nome]?.[0] === "today", art = uno(c.n, ".gallery-item__art");
            art.style.position = "relative";
            art.append(nodo(d, `<span class="tu tu-r" style="position:absolute;right:9px;top:9px;z-index:3;gap:5px;height:30px;padding:0 ${on ? 11 : 7}px;border-radius:99px;font-size:12px;font-weight:600;background:var(--neu-panel);box-shadow:${on ? "var(--neu-selected)" : "0 0 0 1px var(--line)"};color:${on ? "var(--brand)" : "var(--ink-soft)"}">${ic("CheckCircle", 16, on)}${on ? "Today" : ""}</span>`));
          }
        },
      },
    ],
  },
  {
    id: "G5", modulo: "Guardaroba", titolo: "Rivedere i capi importati", copia: "importa", focus: ".import-popover", fermo: true,
    oggi: "Approve è sotto il bordo della finestra: per ogni capo devi scorrere sei campi, e la coda con gli altri capi sta ancora più in basso.",
    varianti: [
      {
        nome: "Uno alla volta, senza scorrere",
        testo: "La coda è in alto e dice sempre a che punto sei. Capo grande a sinistra, solo i campi che servono a destra, e Approve sempre in vista: dopo passa al capo seguente.",
        tocca: "Le istruzioni per rigenerare compaiono solo se premi Regenerate.",
        fai(d) {
          const p = uno(d, ".import-popover"), src = tutti(d, ".import-card__image").map((i) => i.getAttribute("src"));
          const coda = (s, n, st, on) => `<div class="${on ? "tu-stage" : ""} tu-r tu-sp" style="gap:10px;padding:8px 10px;border-radius:14px;${on ? "box-shadow:var(--neu-selected)" : ""}">${foto(s, "width:40px;height:44px")}<span class="tu-sp"><b class="tu-elli" style="display:block;font-size:12.5px;font-weight:600">${n}</b><span class="tu-m" style="font-size:11.5px">${st}</span></span></div>`;
          const campo = (l, v) => `<div style="display:grid;gap:6px"><span class="tu-m">${l}</span>${v}</div>`;
          p.style.padding = "24px 26px 22px"; p.style.overflow = "hidden";
          p.replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:18px">
            <div class="tu-r"><h2 style="font-size:22px;font-weight:600;letter-spacing:-.02em">Review 1 of 3</h2><span class="tu-m">from sunday-lunch.jpg</span><span class="tu-sp"></span><button class="tu-b t">${ic("X", 17)}</button></div>
            <div class="tu-r" style="gap:8px">${coda(src[0], "Plum merino crewneck", "In review", true)}${coda(src[1], "Camel double-breasted coat", "Ready")}${coda(src[2], "Straight jeans", "Still working…")}</div>
            <div class="tu-r" style="align-items:stretch;gap:22px"><div class="tu-stage" style="width:270px;display:grid;place-content:center;padding:20px">${foto(src[0], "width:220px;height:250px")}</div>
              <div class="tu-sp tu-c" style="gap:14px">${campo("Name", `<div class="tu-campo">Plum merino crewneck</div>`)}${campo("Category", `<div class="tu-campo">Tops<span class="tu-sp"></span>${ic("CaretDown", 13)}</div>`)}
              ${campo("Colors", `<div class="tu-r"><span class="tu-tag"><i class="tu-pal" style="background:#7d6a8a"></i>Plum</span><span class="tu-tag a">${ic("Plus", 11)}Second color</span></div>`)}
              ${campo("Tags", `<div class="tu-r" style="gap:7px"><span class="tu-tag">cotton ${ic("X", 10)}</span><span class="tu-tag">weekend ${ic("X", 10)}</span><span class="tu-tag a">${ic("Plus", 11)}Add</span></div>`)}</div></div>
            <div class="tu-filo"></div>
            <div class="tu-r"><button class="tu-b e">${ic("Trash", 15)}Reject</button><span class="tu-sp"></span><button class="tu-b">${ic("ArrowCounterClockwise", 15)}Regenerate…</button><button class="tu-b p">${ic("Check", 15)}Approve and next</button></div></div>`));
        },
      },
      {
        nome: "Tutti insieme",
        testo: "I capi trovati nella foto stanno uno accanto all'altro con nome, categoria e colore già scritti: tocchi ciò che è sbagliato, togli quelli che non vuoi e approvi il resto in un colpo.",
        tocca: "L'approvazione di più capi insieme è una funzione nuova. Per i dettagli si apre il singolo capo.",
        fai(d) {
          const p = uno(d, ".import-popover"), src = tutti(d, ".import-card__image").map((i) => i.getAttribute("src"));
          const capo = (s, n, cat, col, hex, st) => `<div class="tu-card" style="flex:1;min-width:0;padding:12px;display:grid;gap:10px;align-content:start"><div class="tu-stage" style="position:relative;height:210px;display:grid;place-content:center">${foto(s, `width:150px;height:170px;${st ? "opacity:.35" : ""}`)}${st ? `<span class="tu-m" style="position:absolute;inset:auto 0 12px;text-align:center">Cutting it out…</span>` : `<span class="tu-ck on" style="position:absolute;left:10px;top:10px">${ic("Check", 13)}</span>`}</div>
            <div class="tu-r" style="gap:6px;align-items:flex-start;min-height:38px"><b class="tu-t tu-sp">${n}</b>${st ? "" : ic("PencilSimple", 14)}</div><div class="tu-r" style="gap:6px;flex-wrap:wrap"><span class="tu-tag">${cat} ${ic("CaretDown", 10)}</span><span class="tu-tag"><i class="tu-pal" style="background:${hex}"></i>${col}</span></div>
            <div class="tu-r" style="justify-content:space-between"><span class="tu-m">${st ? "About a minute" : "Regenerate"}</span><span style="color:var(--error)">${ic("Trash", 15)}</span></div></div>`;
          p.style.cssText += ";padding:24px 26px 22px;overflow:hidden;width:820px;max-width:820px;height:auto";
          p.replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:20px"><div class="tu-r"><h2 style="font-size:22px;font-weight:600;letter-spacing:-.02em">3 pieces found</h2><span class="tu-m">in sunday-lunch.jpg</span><span class="tu-sp"></span><button class="tu-b t">${ic("X", 17)}</button></div>
            <div class="tu-r" style="align-items:stretch;gap:16px">${capo(src[0], "Plum merino crewneck", "Tops", "Plum", "#7d6a8a")}${capo(src[1], "Camel double-breasted coat", "Jackets", "Camel", "#b8875a")}${capo(src[2], "Straight jeans", "Bottoms", "Navy", "#34405a", true)}</div>
            <div class="tu-r"><button class="tu-b">${ic("Plus", 15)}Add another photo</button><span class="tu-sp"></span><span class="tu-m">The third joins when it is ready</span><button class="tu-b p">${ic("Check", 15)}Approve 2 pieces</button></div></div>`));
        },
      },
    ],
  },
];

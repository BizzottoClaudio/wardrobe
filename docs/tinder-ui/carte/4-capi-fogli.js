const CAPI_FOGLI = [
  {
    id: "P1", modulo: "Capi e fogli", titolo: "Lavorare su più capi insieme", copia: "capi-scelti", focus: ".overview-layout", alta: 620, fermo: true,
    oggi: "Un terzo della pagina è riservato alla selezione, anche quando non hai scelto niente. E una volta scelti i capi puoi fare una cosa sola: aggiungere un tag.",
    varianti: [
      {
        nome: "Una barra che compare in basso",
        testo: "I capi usano tutta la larghezza. Quando ne scegli uno compare una barra con le azioni utili: tag, outfit, valigia, foglio, vendita o donazione.",
        tocca: "Tocca una scelta scritta (la colonna di selezione). Le azioni su più capi, tolto il tag, sono da aggiungere.",
        css: `.overview-layout{grid-template-columns:minmax(0,1fr)!important}.overview-selection--desktop{display:none!important}.overview-grid{grid-template-columns:repeat(5,minmax(0,1fr))!important}`,
        focus: ".overview-layout, .tu-scelti", fai(d) {
          // La scelta passa a due capi della prima riga, altrimenti la barra parla di capi che non si vedono.
          const sceltiOra = tutti(d, ".overview-card.is-checked"), nuovi = tutti(d, ".overview-card").slice(1, 3);
          sceltiOra.forEach((v, i) => {
            const n = nuovi[i], a = uno(v, "label"), b = uno(n, "label"), posto = d.createComment("");
            a.replaceWith(posto); b.replaceWith(a); posto.replaceWith(b);
            v.classList.remove("is-checked"); n.classList.add("is-checked");
          });
          const s = nuovi.map((n) => uno(n, "img").getAttribute("src"));
          const b = (i, t) => `<button class="tu-b f" style="padding:0 11px">${ic(i, 16)}${t}</button>`;
          d.body.append(nodo(d, `<div class="tu tu-gal tu-r tu-scelti" style="position:fixed;left:312px;right:56px;bottom:20px;z-index:40;height:66px;padding:0 12px 0 14px;gap:4px;border-radius:99px">${s.map((x) => foto(x, "width:36px;height:42px")).join("")}<b class="tu-t" style="margin:0 6px 0 8px">2 selected</b><span class="tu-sp"></span>${b("Tag", "Tag")}${b("CoatHanger", "Outfit")}${b("Suitcase", "Suitcase")}${b("Notebook", "Cheat sheet")}${b("HandHeart", "Sell or donate")}<button class="tu-b t f" aria-label="Clear">${ic("X", 15)}</button></div>`));
        },
      },
      {
        nome: "Una tabella da confrontare",
        testo: "Una riga per capo con categoria, tag, outfit e ultimo uso. È la vista per mettere in ordine: vedi subito chi non ha tag o non è mai stato messo.",
        tocca: "Le foto diventano piccole: Wardrobe resta la pagina per guardare, questa per sistemare.",
        fai(d) {
          const righe = tutti(d, ".overview-card").map((c) => ({ scelto: c.classList.contains("is-checked"), src: uno(c, "img")?.getAttribute("src"), nome: uno(c, ".gallery-item__name").textContent, tipo: PLURALI[uno(c, ".gallery-item__type").firstChild.textContent.trim()] ?? uno(c, ".gallery-item__type").firstChild.textContent.trim() }));
          const TAG = { "Black tote bag": ["leather"], "Camel wool coat": ["wool", "winter"], "Cream knit sweater": ["knit", "cozy"], "Dark denim jeans": ["denim"] };
          const scelti = righe.filter((r) => r.scelto), altri = righe.filter((r) => !r.scelto);
          const usati = altri.filter((r) => USI[r.nome]), mai = altri.filter((r) => !USI[r.nome]);
          const lista = [mai[0], scelti[0], usati[0], mai[1], usati[1], scelti[1], mai[8], mai[9], usati[2], mai[14], mai[15], mai[20]].filter(Boolean);
          const col = "display:grid;grid-template-columns:34px 52px minmax(0,1.5fr) 110px minmax(0,1.2fr) 120px;align-items:center;gap:14px;padding:0 18px";
          const tess = ["cotton", "wool", "linen"];
          uno(d, ".overview-layout").replaceChildren(nodo(d, `<div class="tu tu-card" style="grid-column:1/-1;padding:4px 0 10px"><div class="tu-o" style="${col};height:42px"><span></span><span></span><span class="tu-r" style="gap:5px">Name ${ic("CaretDown", 10)}</span><span>Category</span><span>Tags</span><span>Last worn</span></div>
            ${lista.map((r, i) => `<div style="${col};height:58px;border-top:1px solid var(--line);${r.scelto ? "background:var(--neu-well)" : ""}"><span class="tu-ck${r.scelto ? " on" : ""}">${r.scelto ? ic("Check", 13) : ""}</span>${foto(r.src, "width:44px;height:46px")}<b class="tu-t tu-elli">${r.nome}</b><span class="tu-m">${r.tipo}</span><span class="tu-r" style="gap:6px">${i === 6 ? `<span class="tu-tag a" style="height:25px">${ic("Plus", 10)}Add</span>` : (TAG[r.nome] ?? [tess[i % 3], ["office", "weekend"][i % 2]]).map((t) => `<span class="tu-tag" style="height:25px;font-size:12px">${t}</span>`).join("")}</span><span class="tu-m">${USI[r.nome] ? (USI[r.nome][0] === "today" ? "Today" : USI[r.nome][0]) : "Never"}</span></div>`).join("")}</div>`));
          uno(d, ".overview-toolbar").append(nodo(d, `<div class="tu tu-r" style="margin-top:12px;height:38px"><b class="tu-t">2 selected</b><span class="tu-sp"></span><button class="tu-b">${ic("Tag", 15)}Add a tag</button><button class="tu-b f">Clear</button></div>`));
          uno(d, ".overview-toolbar").style.cssText = "display:block;height:auto";
        },
      },
    ],
  },
  {
    id: "F1", modulo: "Capi e fogli", titolo: "Creare un foglio", copia: "foglio-nuovo", focus: "aside.cheat-editor-panel", fermo: true,
    oggi: "Due pulsanti rossi salvano entrambi, e il più grande usa l'AI. L'anteprima mostra un terzo del foglio e i capi scelti restano nascosti sotto il pannello di Beautify.",
    varianti: [
      {
        nome: "Il foglio intero, un solo Save",
        testo: "A destra vedi tutto il foglio, com'è davvero. A sinistra titolo, descrizione e i capi. In basso le tre uscite in fila, dalla più leggera alla principale: scarica, abbellisci con l'AI, salva.",
        tocca: "Per leggere i dettagli del foglio c'è Fullscreen. Il prompt personalizzato si apre dalla freccia di Beautify.",
        css: `.cheat-beautify,.cheat-piece-count,.cheat-title-field>small{display:none!important}.cheat-editor__preview-scroll{overflow:hidden!important;display:grid!important;justify-content:center;align-content:start;padding:0!important}
          .cheat-preview__toolbar{position:absolute!important;right:0;top:0;width:auto!important;z-index:3;background:none!important}.cheat-editor__preview-pane{position:relative}
          .cheat-preview__render-surface{zoom:.42;width:730px!important;margin:14px 0 0!important}.cheat-selected-list{display:none!important}.cheat-editor__piece-controls{border:0!important}`,
        fai(d) {
          const righe = tutti(d, ".cheat-selected-piece").map((p) => ({ src: uno(p, "img")?.getAttribute("src"), nome: uno(p, "[aria-label^=Remove]").getAttribute("aria-label").replace("Remove ", "") }));
          uno(d, ".cheat-editor__piece-controls").append(nodo(d, `<div class="tu tu-c" style="gap:0;margin-top:20px"><div class="tu-r" style="margin-bottom:6px"><b class="tu-t">3 pieces</b><span class="tu-sp"></span><button class="tu-b s f" style="color:var(--brand)">${ic("PencilSimple", 14)}Edit pieces</button></div>${righe.map((r) => `<div class="tu-r" style="gap:14px;height:66px;border-top:1px solid var(--line)">${foto(r.src, "width:46px;height:52px")}<span class="tu-sp tu-elli" style="font-size:13.5px">${r.nome}</span><span class="tu-tag" style="height:26px;font-size:12px">100% ${ic("CaretDown", 10)}</span><span class="tu-n">${ic("X", 13)}</span></div>`).join("")}</div>`));
          uno(d, ".cheat-editor__footer-leading").replaceWith(nodo(d, `<p class="tu tu-m">Beautify adds a themed background and keeps the original.</p>`));
          uno(d, ".cheat-editor__save").before(nodo(d, `<div class="tu"><button class="tu-b" style="height:44px">${ic("Sparkle", 16)}Save &amp; beautify<span class="tu-n" style="display:inline-flex;align-items:center;gap:5px;padding-left:10px;border-left:1px solid var(--line)">Standard ${ic("CaretDown", 11)}</span></button></div>`));
        },
      },
    ],
  },
];

/** Gli outfit della griglia: nome, capi, foto con modella, stato. */
const outfitDi = (d) => tutti(d, ".outfits-grid .outfit-card-wrap").map((n) => {
  const grande = uno(n, ".outfit-card-hero img, img.outfit-card-hero");
  const capi = tutti(n, "img").filter((i) => i !== grande).map((i) => i.getAttribute("src"));
  return { n, nome: uno(n, ".outfit-card").getAttribute("aria-label").replace(/^View /, ""), foto: grande?.getAttribute("src"), capi: [...new Set(capi)], oggi: !!uno(n, ".is-worn"), lavora: !!uno(n, ".is-processing") };
});
const ULTIMA = { "Weekend layers": "Worn today", "Gallery opening": "Worn 2 days ago" };
/** Capi raccolti: il primo grande, gli altri accanto. */
const raccolti = (capi, alta) => {
  const [a, ...r] = capi;
  return `<div style="display:grid;grid-template-columns:1.25fr 1fr;grid-template-rows:repeat(${Math.max(r.length, 1)},minmax(0,1fr));gap:6px;height:${alta}px;padding:14px">${foto(a, `grid-row:1/-1;width:100%;height:100%;object-position:center`)}${r.map((s) => foto(s, "width:100%;height:100%;min-height:0")).join("")}</div>`;
};
const oggiBtn = (o) => (o.oggi ? `<span class="tu-ch on" style="height:32px;font-size:12px">${ic("CheckCircle", 15, true)}Worn</span>` : `<button class="tu-b s">${ic("CheckCircle", 15)}Wore it</button>`);

const OUTFIT = [
  {
    id: "O1", modulo: "Outfit", titolo: "La testata di Overview", copia: "outfit", focus: "h1, .top-actions, .overview-panel-head", fermo: true,
    oggi: "Due titoli uno sotto l'altro, Overview e Outfits, e due pulsanti rossi. \"Add clothes\" sta nel posto migliore, ma qui sei venuto per gli outfit.",
    varianti: [
      {
        nome: "Il titolo è la sezione",
        testo: "Resta un titolo solo, \"Outfits\", e in alto c'è l'azione di questa pagina: + Outfit. Una riga intera torna agli outfit.",
        tocca: "Tocca una scelta scritta: oggi Add clothes sta su ogni pagina. Resterebbe in Wardrobe, e trascinando o incollando una foto ovunque. Lo stesso varrebbe per Travel, con New suitcase.",
        focus: "h1, .top-actions", fai(d) {
          const n = uno(d, ".overview-panel-head h2 span")?.textContent ?? "10";
          uno(d, ".desktop\\:sticky h1").replaceChildren("Outfits", nodo(d, `<span style="margin-left:10px;font-size:17px;color:var(--ink-muted)">${n}</span>`));
          const t = uno(d, ".top-actions"), mio = nodo(d, `<div class="tu tu-r"><button class="tu-b">${ic("Lightbulb")}Suggest outfit</button><button class="tu-b p">${ic("Plus")}Outfit</button></div>`);
          uno(t, ".top-action--primary").replaceWith(mio);
          uno(d, ".overview-panel-head").remove();
        },
      },
      {
        nome: "Le sezioni accanto al titolo",
        testo: "Outfits, Cheat sheets e Pieces diventano schede nella stessa riga del titolo, con i numeri: si passa dall'una all'altra senza guardare la barra a sinistra. Add clothes e How do I look? restano, ma piccoli.",
        tocca: "Oggi queste schede compaiono solo con la barra a sinistra chiusa.",
        focus: "h1, .top-actions", fai(d) {
          uno(d, ".desktop\\:sticky h1").after(nodo(d, `<div class="tu" style="margin-left:26px"><div class="tu-seg"><span class="on">Outfits <span class="tu-n">10</span></span><span>Cheat sheets <span class="tu-n">1</span></span><span>Pieces <span class="tu-n">55</span></span></div></div>`));
          secondari(d).forEach((b) => b.remove());
          uno(d, ".top-actions .top-action--primary").replaceWith(nodo(d, `<div class="tu tu-r"><button class="tu-b t" aria-label="Add clothes">${ic("TShirt", 17)}</button><button class="tu-b t" aria-label="How do I look?">${ic("MagicWand", 17)}</button><button class="tu-b">${ic("Lightbulb")}Suggest</button><button class="tu-b p">${ic("Plus")}Outfit</button></div>`));
          uno(d, ".overview-panel-head").remove();
        },
      },
    ],
  },
  {
    id: "O2", modulo: "Outfit", titolo: "L'elenco degli outfit", copia: "outfit", focus: ".outfits-grid", alta: 600,
    oggi: "Due outfit riempiono lo schermo e i capi galleggiano lontani tra loro. Il nome si vede solo passandoci sopra: per trovarne uno tra dieci devi scorrere a lungo.",
    varianti: [
      {
        nome: "Quattro per riga",
        testo: "Schede più piccole con i capi raccolti come li metteresti sul letto. Nome, ultima volta e \"Wore it\" sono sempre leggibili sotto.",
        tocca: "\"Ultima volta\" per outfit è un dato da aggiungere: oggi si conta per singolo capo.",
        fai(d) {
          const g = uno(d, ".outfits-grid"), o = outfitDi(d);
          g.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:26px 20px;padding-top:14px";
          g.replaceChildren(...o.map((x) => nodo(d, `<article class="tu"><div class="tu-card" style="position:relative;height:236px;overflow:hidden">${x.foto ? `<img alt="" src="${x.foto}" style="position:absolute;inset:7px;width:calc(100% - 14px);height:calc(100% - 14px);object-fit:cover;object-position:top;border-radius:13px">` : raccolti(x.capi, 236)}${x.lavora ? `<span class="tu-tag" style="position:absolute;left:10px;bottom:10px">Making the photo…</span>` : ""}</div>
            <div class="tu-r" style="align-items:flex-start;gap:8px;margin-top:11px"><span class="tu-sp"><b class="tu-t" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${x.nome}</b><span class="tu-m">${ULTIMA[x.nome] ?? "Never worn"}</span></span><button class="tu-b s t" style="width:32px;${x.oggi ? "background:var(--neu-well);box-shadow:var(--neu-selected);color:var(--brand)" : ""}">${ic("CheckCircle", 17, x.oggi)}</button></div></article>`)));
        },
      },
      {
        nome: "Righe da leggere",
        testo: "Una riga per outfit: foto, nome, tutti i capi e l'ultima volta. Al mattino scorri, confronti e premi \"Wore it\" senza aprire niente.",
        tocca: "Meno foto, più informazioni. \"Ultima volta\" per outfit è un dato da aggiungere.",
        fai(d) {
          const g = uno(d, ".outfits-grid"), o = outfitDi(d);
          g.style.cssText = "display:grid;grid-template-columns:1fr;gap:14px;padding-top:14px";
          g.replaceChildren(...o.map((x) => nodo(d, `<article class="tu tu-card tu-r" style="gap:20px;padding:12px 18px 12px 12px"><div class="tu-stage" style="flex:none;width:92px;height:100px;overflow:hidden">${x.foto ? `<img alt="" src="${x.foto}" style="width:100%;height:100%;object-fit:cover;object-position:top">` : raccolti(x.capi, 100).replace("padding:14px", "padding:8px")}</div>
            <div style="width:230px"><b class="tu-t" style="font-size:15px">${x.nome}</b><span class="tu-m" style="display:block;margin-top:3px">${x.lavora ? "Making the photo…" : ULTIMA[x.nome] ?? "Never worn"}</span></div>
            <div class="tu-r tu-sp" style="gap:10px">${x.capi.map((s) => `<span class="tu-stage" style="display:grid;place-content:center;width:64px;height:72px;border-radius:12px">${foto(s, "width:48px;height:56px")}</span>`).join("")}</div>${oggiBtn(x)}<span class="tu-n">${ic("CaretRight", 14)}</span></article>`)));
        },
      },
    ],
  },
  {
    id: "O3", modulo: "Outfit", titolo: "L'inizio della pagina sul telefono", copia: "tel-outfit", focus: "main", alta: 720, fermo: true,
    oggi: "Prima del primo outfit ci sono 400 pixel di comandi: schede, un secondo titolo, due pulsanti e il grande invito al quiz dei colori. Gli outfit cominciano a metà schermo.",
    varianti: [
      {
        nome: "Una riga sola",
        testo: "Il titolo doppio sparisce, i pulsanti stanno in una riga e l'invito diventa sottile. Gli outfit salgono di 150 pixel.",
        fai(d) {
          uno(d, ".overview-panel-head").replaceWith(nodo(d, `<div class="tu tu-r" style="margin-bottom:12px"><span class="tu-m" style="font-size:14px">10 outfits</span><span class="tu-sp"></span><button class="tu-b">${ic("Lightbulb")}Suggest</button><button class="tu-b p">${ic("Plus")}Outfit</button></div>`));
          uno(d, ".nudge-banner")?.replaceWith(nodo(d, `<div class="tu tu-r tu-m" style="gap:9px;padding:9px 2px;margin-bottom:2px;border-block:1px solid var(--line);font-size:13px">${ic("Palette", 16)}Match outfits to your skin tone<span class="tu-sp"></span><b style="color:var(--brand)">Take the quiz</b><span style="padding:4px 0 4px 6px">${ic("X", 14)}</span></div>`));
        },
      },
      {
        nome: "I comandi vicino al pollice",
        testo: "Sotto le schede cominciano subito gli outfit. \"Suggest\" e \"+ Outfit\" stanno in basso, dove arriva il pollice, e il quiz è una scheda nella griglia.",
        tocca: "Tocca una scelta scritta: oggi l'invito al quiz sta sopra gli outfit. La barra dei comandi copre un po' la griglia mentre scorri.",
        fai(d) {
          uno(d, ".overview-panel-head").remove();
          const q = uno(d, ".nudge-banner"); q?.remove();
          const g = uno(d, ".outfits-grid");
          if (q) g.children[1].after(nodo(d, `<div class="tu tu-stage tu-c" style="padding:18px 16px;justify-content:center;gap:12px;border-radius:20px"><span style="color:var(--brand)">${ic("Palette", 24)}</span><b class="tu-t">Which colors suit you?</b><span class="tu-m">Six questions, then every suggestion matches.</span><button class="tu-b s" style="align-self:flex-start">Take the quiz</button></div>`));
          d.body.append(nodo(d, `<div class="tu tu-r" style="position:fixed;right:16px;bottom:82px;z-index:28;gap:10px"><button class="tu-b" style="height:46px;background:var(--neu-panel);box-shadow:var(--neu-float-1)">${ic("Lightbulb", 18)}Suggest</button><button class="tu-b p" style="height:46px;box-shadow:var(--neu-float-1)">${ic("Plus", 18)}Outfit</button></div>`));
        },
      },
    ],
  },
  {
    id: "O4", modulo: "Outfit", titolo: "Comporre un outfit", copia: "outfit-nuovo", focus: ".piece-picker__side", fermo: true,
    oggi: "I capi scelti sono piccoli e in fila a sinistra di un riquadro quasi vuoto. Non si capisce cosa manca per finire l'outfit.",
    varianti: [
      {
        nome: "Un posto per ogni tipo di capo",
        testo: "Capospalla, sopra, sotto, scarpe e accessorio hanno il loro posto. Quelli vuoti si vedono: toccandoli la griglia mostra solo quella categoria.",
        tocca: "Se scegli un vestito, occupa i posti di sopra e sotto. Vale solo per gli outfit, non per fogli e valigie, che usano la stessa finestra.",
        fai(d) {
          const s = tutti(d, ".piece-picker__preview img").map((i) => i.getAttribute("src"));
          const p = (l, src, alta) => `<div class="${src ? "tu-card" : ""}" style="position:relative;height:${alta}px;border-radius:15px;display:grid;place-content:center;justify-items:center;gap:5px;${src ? "" : "border:1px dashed var(--neu-edge);color:var(--ink-muted)"}">${src ? `${foto(src, `width:92px;height:${alta - 24}px`)}<span style="position:absolute;right:7px;top:7px;color:var(--ink-muted)">${ic("X", 12)}</span>` : `${ic("Plus", 17)}<span style="font-size:12px">${l}</span>`}</div>`;
          uno(d, ".piece-picker__preview").replaceWith(nodo(d, `<div class="tu" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:4px">${p("Outerwear", "", 124)}${p("Top", s[0], 124)}${p("Accessory", "", 124)}${p("Bottom", s[1], 124)}<div style="grid-column:1/-1">${p("Shoes", s[2], 82)}</div></div>`));
        },
      },
      {
        nome: "Un vassoio in basso",
        testo: "La griglia prende tutta la larghezza e gli scelti si appoggiano in un vassoio in basso, con il nome e Save accanto: si finisce dove si guarda.",
        focus: ".piece-picker__side", css: `.piece-picker__body{display:grid!important;grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr) auto!important}
          .piece-picker__side{width:auto!important;border-left:0!important;border-top:1px solid var(--line);padding:14px 26px!important;overflow:visible!important}
          .piece-picker__confirm,.piece-picker__count{display:none!important}.piece-picker__grid{grid-template-columns:repeat(7,minmax(0,1fr))!important}`,
        fai(d) {
          const s = tutti(d, ".piece-picker__preview img").map((i) => i.getAttribute("src"));
          uno(d, ".piece-picker__side").replaceChildren(nodo(d, `<div class="tu tu-r tu-vassoio" style="gap:14px">${s.map((x) => `<span class="tu-card" style="position:relative;display:grid;place-content:center;width:74px;height:78px;border-radius:14px">${foto(x, "width:56px;height:60px")}<span style="position:absolute;right:5px;top:5px;color:var(--ink-muted)">${ic("X", 11)}</span></span>`).join("")}<span class="tu-m">3 pieces</span><span class="tu-sp"></span><div class="tu-campo v" style="width:300px;height:46px">Name, e.g. Saturday errands</div><button class="tu-b p g">${ic("Check", 17)}Save outfit</button></div>`));
        },
      },
    ],
  },
  {
    id: "O5", modulo: "Outfit", titolo: "I filtri quando scegli i capi", copia: "outfit-nuovo", focus: ".piece-picker__filters", fermo: true,
    oggi: "Tre righe fisse, ricerca, categorie e quindici tag, prendono quasi un quarto della finestra. Ci sono anche categorie in cui non hai nessun capo.",
    varianti: [
      {
        nome: "Una riga sola",
        testo: "Ricerca e categorie stanno sulla stessa riga, solo quelle in cui hai capi. I tag si aprono con un pulsante, quando servono. Ci sta quasi una riga di capi in più.",
        fai(d) {
          uno(d, ".piece-picker__filters").replaceChildren(nodo(d, `<div class="tu tu-r" style="gap:4px;padding:4px 0"><div class="tu-campo v" style="width:250px;margin-right:10px">${ic("MagnifyingGlass", 17)}Search pieces…</div>${["All", "Tops", "Jackets", "Dresses", "Bottoms", "Skirts", "Accessories", "Shoes"].map((c, i) => `<span class="tu-ch${i ? "" : " on"}">${c}</span>`).join("")}<span class="tu-sp"></span><button class="tu-b">${ic("Tag", 15)}Tags${ic("CaretDown", 12)}</button></div>`));
        },
      },
      {
        nome: "Una colonna a sinistra",
        testo: "Categorie e tag diventano un elenco a sinistra con i numeri: si vedono tutti insieme, i capi partono subito sotto il titolo.",
        tocca: "Su una finestra stretta la colonna deve chiudersi.",
        css: `.piece-picker__body{display:grid!important;grid-template-columns:216px minmax(0,1fr) auto!important}.piece-picker__filters{padding:18px 14px 18px 24px!important;border-right:1px solid var(--line);border-bottom:0!important;overflow:hidden}
          .piece-picker__grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}
          .piece-picker__body:has(.tu-vassoio){grid-template-columns:216px minmax(0,1fr)!important}.piece-picker__body:has(.tu-vassoio) .piece-picker__grid{grid-template-columns:repeat(6,minmax(0,1fr))!important}.piece-picker__side:has(.tu-vassoio){grid-column:1/-1}`,
        fai(d) {
          const f = uno(d, ".piece-picker__filters"), v = (n, q, on) => `<div class="tu-r" style="height:33px;padding:0 12px;border-radius:10px;font-size:13px;${on ? "background:var(--neu-well);box-shadow:var(--neu-selected);color:var(--brand);font-weight:600" : "color:var(--ink-soft)"}">${n}<span class="tu-sp"></span><span class="tu-n" style="font-size:12px">${q}</span></div>`;
          f.replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:12px"><div class="tu-campo v">${ic("MagnifyingGlass", 16)}Search…</div><div>${[["All", 55, 1], ["Tops", 14], ["Jackets", 7], ["Dresses", 6], ["Bottoms", 9], ["Skirts", 6], ["Accessories", 6], ["Shoes", 7]].map((x) => v(...x)).join("")}</div><span class="tu-o" style="padding:0 12px">Tags</span><div class="tu-r" style="flex-wrap:wrap;gap:7px">${["office", "weekend", "wool", "linen", "cotton"].map((t) => `<span class="tu-tag" style="height:26px;font-size:12px">${t}</span>`).join("")}<span class="tu-tag a" style="height:26px;font-size:12px">+10</span></div></div>`));
          uno(d, ".piece-picker__body").prepend(f);
        },
      },
    ],
  },
  {
    id: "O6", modulo: "Outfit", titolo: "La carta di un suggerimento, sul telefono", copia: "tel-proposte-mazzo", focus: "aside.suggestion-panel", fermo: true,
    oggi: "Devi dire sì o no a un outfit di cui vedi un capo e mezzo su tre: gli altri e il motivo sono nascosti, bisogna scorrere dentro la carta.",
    varianti: [
      {
        nome: "Tutto l'outfit in una carta",
        testo: "I capi stanno insieme e riempiono la carta, il motivo è una frase sotto. Quello che dice la tua bacheca Inspo diventa una riga e lascia il posto all'outfit.",
        tocca: "Il pannello diventa alto quasi quanto lo schermo. Colore, meteo e occasione si leggono con \"Why this works\".",
        css: `aside.suggestion-panel{height:790px!important;max-height:none!important}.suggestion-body{display:flex!important;flex-direction:column}.deck{flex:1 1 auto!important;height:auto!important;min-height:0}.style-memo{display:none!important}`,
        fai(d) {
          uno(d, ".style-memo").after(nodo(d, `<p class="tu tu-m tu-r" style="gap:7px;margin:14px 0 0">${ic("Sparkle", 14)}Reads your board: quiet, warm neutrals.</p>`));
          for (const c of tutti(d, ".deck-card")) {
            const s = tutti(c, ".outfit-stack-item img").map((i) => i.getAttribute("src"));
            uno(c, ".deck-card-scroll").replaceChildren(nodo(d, `<div class="tu tu-c" style="height:100%;gap:12px"><div class="tu-stage" style="flex:1;min-height:0">${raccolti(s, 280)}</div><p style="font-size:14px">Relaxed tailoring, in line with your pinned looks.</p><span class="tu-r" style="gap:6px;font-size:13px;font-weight:600;color:var(--brand)">Why this works ${ic("CaretDown", 12)}</span></div>`));
          }
        },
      },
    ],
  },
];

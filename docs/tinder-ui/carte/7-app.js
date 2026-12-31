/** La barra a sinistra con tutte le voci allo stesso livello. */
const BARRA = [
  {
    fai(d) {
      const titolo = uno(d, ".desktop\\:sticky h1")?.textContent ?? "", nav = uno(d, "[data-slot=sidebar-content] nav > ul"), accesa = "button[aria-current], button[data-active]:not([data-active=false])", modello = [...nav.children].findLast((l) => !l.querySelector(accesa)).cloneNode(true);
      const attiva = uno(d, "[data-slot=sidebar-content] nav > ul > li > button[aria-current], [data-slot=sidebar-content] nav > ul > li > button[data-active]:not([data-active=false])")?.closest("li").cloneNode(true);
      const sotto = uno(d, "[data-slot=sidebar-content] [data-slot=sidebar-menu-sub-button][aria-current], [data-slot=sidebar-content] [data-slot=sidebar-menu-sub-button][data-active]:not([data-active=false])")?.textContent.trim();
      for (const l of [attiva, modello]) if (l) uno(l, "[data-slot=sidebar-menu-sub]")?.remove();
      const qui = /^Inspo|^Travel|^Wardrobe/.exec(titolo)?.[0] ?? (sotto === "Pieces" ? "Wardrobe" : "Outfits");
      const voci = [["TShirt", "Wardrobe", 55], ["CoatHanger", "Outfits", 10], ["Notebook", "Cheat sheets", 1], ["Images", "Inspo", 7], ["Suitcase", "Travel", 3]];
      nav.replaceChildren(...voci.map(([i, n, q]) => {
        const on = n === qui && attiva, li = (on ? attiva : modello).cloneNode(true), b = uno(li, "button");
        uno(li, "svg").replaceWith(nodo(d, ic(i, 16, !!on)));
        tutti(b, ":scope > span").at(-1).textContent = n;
        b.append(nodo(d, `<span style="margin-left:auto;font-size:12px;color:var(--ink-muted);font-variant-numeric:tabular-nums">${q}</span>`));
        return li;
      }));
      tutti(d, "[data-slot=sidebar-footer] [data-slot=sidebar-menu-sub]").forEach((x) => x.remove());
      // Senza "Overview" nella barra, il titolo della pagina prende il nome della voce.
      if (titolo === "Overview") { uno(d, ".desktop\\:sticky h1").textContent = sotto; const h = uno(d, ".overview-panel-head h2"); if (h) h.style.visibility = "hidden"; }
    },
  },
];
/** I nomi delle tre viste di Overview, per le schede accanto al titolo. */
const sezioni = (qui) => `<div class="tu tu-sezioni" style="margin-left:26px"><div class="tu-seg">${[["Outfits", 10], ["Cheat sheets", 1], ["Pieces", 55]].map(([n, q]) => `<span class="${n === qui ? "on" : ""}">${n} <span class="tu-n">${q}</span></span>`).join("")}</div></div>`;
const NAVIGAZIONE = [
  {
    id: "N1", modulo: "Navigazione", titolo: "Trovare pagine e strumenti", copia: "outfit", fermo: true, insieme: SIDEBAR_TUTTE,
    focus: "[data-slot=sidebar-inner], h1, .top-actions, .overview-panel-head",
    oggi: "\"Overview\" non dice che dentro ci sono gli outfit. Nella pagina trovi due titoli uno sotto l'altro e due pulsanti rossi. In Wardrobe, \"Add clothes\" pesa come i tre strumenti che apri ogni tanto; nelle altre pagine due di quelli spariscono.",
    varianti: [
      {
        nome: "Tutto nella barra a sinistra",
        testo: "Outfits e Cheat sheets diventano voci vere, con il loro numero. Sotto, un gruppo \"Tools\" con How do I look?, My colours e Declutter, sempre allo stesso posto. Ogni pagina ha un titolo solo e in alto la sua azione: qui + Outfit, in Wardrobe Add clothes, in Travel New suitcase.",
        tocca: "Cambia due scelte scritte: Overview con le sue sotto-voci e Add clothes su ogni pagina (resta in Wardrobe, e trascinando una foto ovunque). \"Pieces\" diventa la vista per sistemare dentro Wardrobe.",
        focus: "[data-slot=sidebar-inner], h1, .top-actions",
        fai(d) {
          AZIONI[0].fai(d); BARRA[0].fai(d);
          if (uno(d, ".outfits-grid")) TESTATA[0].fai(d);
          // In Travel l'azione della pagina è New suitcase.
          if (tutti(d, "h1").some((h) => /^Travel/.test(h.textContent))) uno(d, ".top-actions .top-action--primary").style.visibility = "hidden";
        },
      },
      {
        nome: "Barra corta, il resto nella pagina",
        testo: "A sinistra solo quattro voci. Outfits, Cheat sheets e Pieces diventano schede accanto al titolo di Overview, con i numeri. In Wardrobe i tre strumenti diventano riquadri che spiegano a cosa servono, sotto il titolo.",
        tocca: "Gli strumenti si trovano solo in Wardrobe, tranne How do I look?. Oggi le schede compaiono solo con la barra a sinistra chiusa. Per vedere i riquadri: Riepilogo, scelte tutte insieme, Guardaroba.",
        focus: "[data-slot=sidebar-inner], h1, .tu-sezioni, .top-actions",
        fai(d) {
          tutti(d, "[data-slot=sidebar-inner] [data-slot=sidebar-menu-sub]").forEach((x) => x.remove());
          if (uno(d, ".outfits-grid")) return TESTATA[1].fai(d);
          if (uno(d, ".overview-layout")) { uno(d, ".desktop\\:sticky h1").after(nodo(d, sezioni("Pieces"))); return; }
          AZIONI[1].fai(d);
        },
      },
    ],
  },
  {
    id: "N2", modulo: "Navigazione", titolo: "I comandi sul telefono", copia: "tel-outfit", fermo: true, insieme: ["tel-guardaroba", "tel-outfit"],
    focus: ".mobile-headrow, main", alta: 844,
    oggi: "In alto ci sono fino a cinque pulsanti tondi senza nome. Sotto, un secondo titolo, altri due pulsanti e il grande invito al quiz: gli outfit cominciano a metà schermo.",
    varianti: [
      {
        nome: "Una riga di comandi con il nome",
        testo: "Accanto al titolo restano solo le impostazioni. Sotto, una riga con i comandi di quella pagina, ognuno con il suo nome: qui Suggest e + Outfit, in Wardrobe + Clothes, Mirror, Colours e Declutter. Il quiz diventa una riga sottile e gli outfit salgono.",
        tocca: "Per aggiungere un capo si passa da Wardrobe.",
        fai(d) {
          uno(d, ".top-actions .top-action--primary")?.remove(); secondari(d).forEach((b) => b.remove());
          if (!uno(d, ".outfits-grid")) {
            const v = (i, t, n = "", p = "") => `<button class="tu-b s ${p}" style="height:36px;padding:0 12px;gap:6px">${ic(i, 15)}${t}${n && `<span class="tu-n">${n}</span>`}</button>`;
            uno(d, ".mobile-headrow").after(nodo(d, `<div class="tu tu-r tu-strisc" style="gap:8px;padding:14px 16px 6px;overflow:hidden">${v("Plus", "Clothes", "", "p")}${v("MagicWand", "Mirror")}${v("Palette", "Colours")}${v("Broom", "Declutter", "41")}</div>`));
            return;
          }
          uno(d, ".overview-panel-head").replaceWith(nodo(d, `<div class="tu tu-r" style="margin-bottom:12px"><span class="tu-m" style="font-size:14px">10 outfits</span><span class="tu-sp"></span><button class="tu-b">${ic("Lightbulb")}Suggest</button><button class="tu-b p">${ic("Plus")}Outfit</button></div>`));
          uno(d, ".nudge-banner")?.replaceWith(nodo(d, `<div class="tu tu-r tu-m" style="gap:9px;padding:9px 2px;margin-bottom:2px;border-block:1px solid var(--line);font-size:13px">${ic("Palette", 16)}Match outfits to your skin tone<span class="tu-sp"></span><b style="color:var(--brand)">Take the quiz</b><span style="padding:4px 0 4px 6px">${ic("X", 14)}</span></div>`));
        },
      },
      {
        nome: "Un + solo, sotto il pollice",
        testo: "Il + sta al centro della barra in basso e fa la cosa giusta per la pagina: qui un outfit, in Wardrobe un capo, in Travel una valigia. In alto restano Suggest e un pulsante con strumenti e impostazioni. Gli outfit cominciano subito sotto le schede.",
        tocca: "Gli strumenti si nascondono dietro un tocco. L'invito al quiz diventa una scheda nella griglia: cambia una scelta scritta.",
        focus: ".mobile-headrow, main, .bottom-nav", css: `.bottom-nav{display:grid!important;grid-template-columns:1fr 1fr 60px 1fr 1fr!important}.bottom-nav__pill{width:74px!important}`,
        fai(d) {
          const outfit = uno(d, ".outfits-grid");
          uno(d, ".top-actions .top-action--primary")?.remove(); secondari(d).forEach((b) => b.remove());
          uno(d, ".mobile-settings").replaceWith(nodo(d, `<div class="tu tu-r">${outfit ? `<button class="tu-b" style="height:40px;padding:0 13px;gap:6px">${ic("Lightbulb")}Suggest</button>` : ""}<button class="tu-b t" style="width:40px;height:40px">${ic("DotsThree", 22)}</button></div>`));
          tutti(d, ".bottom-nav__tab")[1].after(nodo(d, `<div class="tu tu-piu" style="display:grid;place-content:center"><button class="tu-b p" style="width:50px;height:50px;padding:0">${ic("Plus", 22)}</button></div>`));
          uno(d, ".mobile-headrow h1").style.cssText = "flex:none;overflow:visible";
          // La pillola che segna la pagina segue la sua voce, che si è spostata per far posto al +.
          const pill = uno(d, ".bottom-nav__pill"), voce = uno(d, ".bottom-nav__tab[aria-current], .bottom-nav__tab.is-active, .bottom-nav__tab[aria-pressed=true]");
          if (pill && voce) { const a = voce.getBoundingClientRect(), b = pill.getBoundingClientRect(); pill.style.translate = `${a.left + a.width / 2 - b.left - b.width / 2}px 0`; }
          if (!outfit) return;
          uno(d, ".overview-panel-head").remove();
          const q = uno(d, ".nudge-banner"); q?.remove();
          if (q) outfit.children[1].after(nodo(d, `<div class="tu tu-stage tu-c" style="padding:18px 16px;justify-content:center;gap:12px;border-radius:20px"><span style="color:var(--brand)">${ic("Palette", 24)}</span><b class="tu-t">Which colors suit you?</b><span class="tu-m">Six questions, then every suggestion matches.</span><button class="tu-b s" style="align-self:flex-start">Take the quiz</button></div>`));
        },
      },
    ],
  },
];
const APP = [
  {
    id: "R1", modulo: "Riordino e backup", titolo: "Declutter: decidere cosa tenere", copia: "declutter", focus: "aside.viewer", fermo: true,
    oggi: "41 capi uno alla volta, ognuno con una foto enorme e solo \"never worn\". Non sai da quanto ce l'hai né in quali outfit sta, e per finire servono 41 decisioni.",
    varianti: [
      {
        nome: "Molti insieme",
        testo: "Vedi dodici capi per volta e segni quelli di cui ti vuoi liberare; poi un solo tocco per venderli o donarli. Quelli che non segni li tieni.",
        tocca: "\"Keep the rest\" segna come tenuti quelli che hai visto senza sceglierli.",
        fai(d) {
          const capi = capiDi(d).filter((c) => !USI[c.nome]).slice(0, 12), scelti = new Set([2, 7]);
          uno(d, ".declutter-deck").replaceWith(nodo(d, `<div class="tu tu-c" style="flex:1;gap:12px;margin-top:14px;min-height:0"><div class="tu-r"><b class="tu-t">Never worn</b><span class="tu-n">41</span><span class="tu-sp"></span><span class="tu-m">Tap what can go</span></div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px 12px">${capi.map((c, i) => `<div style="min-width:0"><div class="${scelti.has(i) ? "" : "tu-card"}" style="position:relative;display:grid;place-content:center;height:80px;border-radius:14px;${scelti.has(i) ? "background:var(--neu-well);box-shadow:var(--neu-selected)" : ""}">${foto(c.src, "width:60px;height:64px")}<span class="tu-ck${scelti.has(i) ? " on" : ""}" style="position:absolute;left:7px;top:7px;width:20px;height:20px">${scelti.has(i) ? ic("Check", 12) : ""}</span></div><span class="tu-elli" style="display:block;font-size:11.5px;margin-top:6px">${c.nome}</span></div>`).join("")}</div>
            <span class="tu-sp"></span><div class="tu-r" style="padding-top:14px;border-top:1px solid var(--line)"><b class="tu-t">2 selected</b><span class="tu-sp"></span><button class="tu-b">${ic("Tag", 15)}Sell</button><button class="tu-b">${ic("HandHeart", 15)}Donate</button></div><button class="tu-b f s" style="align-self:center">Keep the rest</button></div>`));
        },
      },
      {
        nome: "Uno alla volta, con i fatti",
        testo: "La foto si dimezza e accanto trovi quello che serve per decidere: da quando ce l'hai, quante volte l'hai messo, in quali outfit sta. Keep è il pulsante principale.",
        tocca: "\"Decide later\" è un comando nuovo: rimette il capo in fondo alla fila.",
        fai(d) {
          const src = uno(d, ".declutter-card__art img").getAttribute("src"), nome = uno(d, ".declutter-card__name").textContent;
          const f = (n, l) => `<div class="tu-stage" style="padding:12px 14px"><b style="display:block;font-size:19px;font-weight:600">${n}</b><span class="tu-m">${l}</span></div>`;
          uno(d, ".declutter-deck").replaceWith(nodo(d, `<div class="tu tu-c" style="flex:1;gap:18px;margin-top:20px"><div class="tu-r"><span class="tu-m">1 of 41</span><div class="tu-bar tu-sp"><i style="width:3%"></i></div></div>
            <div style="display:grid;grid-template-columns:1fr 128px;gap:14px"><div class="tu-stage" style="display:grid;place-content:center">${foto(src, "width:180px;height:230px")}</div><div class="tu-c" style="gap:12px">${f("0", "times worn")}${f("1", "outfit")}${f("Dec 28", "added")}</div></div>
            <div><h3 style="font-size:18px;font-weight:600">${nome}</h3><p class="tu-m" style="margin-top:4px">You styled it once, in "Rust dress, camel coat", but never wore it.</p></div>
            <span class="tu-sp"></span><button class="tu-b p g">${ic("Check", 17)}Keep it</button><div class="tu-r"><button class="tu-b g" style="flex:1">${ic("Tag", 16)}Sell</button><button class="tu-b g" style="flex:1">${ic("HandHeart", 16)}Donate</button></div><button class="tu-b f s" style="align-self:center">Decide later</button></div>`));
        },
      },
    ],
  },
  {
    id: "R2", modulo: "Riordino e backup", titolo: "Esporta e importa", copia: "esporta", focus: "aside.settings-panel", fermo: true,
    oggi: "È l'unica parte in italiano in un'app in inglese. Comandi da terminale e avvisi stanno in mezzo alle scelte, e per importare devi scorrere: niente dice che è lì sotto.",
    varianti: [
      {
        nome: "Scelte in riquadri",
        testo: "Le tre scelte diventano riquadri da confrontare a colpo d'occhio, le note tecniche si aprono solo se le cerchi. Importare è una riga sempre in vista in fondo.",
        tocca: "Tocca una scelta scritta: questi pannelli erano stati voluti in italiano. Se preferisci tenerli così, scrivilo in una nota.",
        fai(d) {
          const t = (i, a, b, on) => `<div class="${on ? "" : "tu-card"} tu-c" style="flex:1;gap:7px;padding:16px;border-radius:16px;${on ? "background:var(--neu-well);box-shadow:var(--neu-selected)" : ""}"><span style="color:${on ? "var(--brand)" : "var(--ink-muted)"}">${ic(i, 24, on)}</span><b class="tu-t">${a}</b><span class="tu-m" style="line-height:1.4">${b}</span></div>`;
          const piu = (a) => `<div class="tu-r tu-m" style="height:42px;border-top:1px solid var(--line);font-size:13px">${a}<span class="tu-sp"></span>${ic("CaretDown", 13)}</div>`;
          inInglese(d);
          uno(d, ".local-backup").replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:16px"><div><h2 style="font-size:17px;font-weight:600">Export</h2><p class="tu-m" style="margin-top:4px">One .zip file to keep wherever you like · 82 files, 1.1 MB</p></div>
            <div class="tu-r" style="gap:14px;align-items:stretch">${t("FileZip", "Everything", "Pieces, outfits and photos. The only one that restores your wardrobe.", true)}${t("Camera", "Original photos", "Only the photos you uploaded.", false)}${t("Sparkle", "Generated photos", "Only cutouts, model photos and sheets.", false)}</div>
            <div class="tu-r"><span class="tu-ck"></span><span style="font-size:13.5px">Include AI settings</span><span class="tu-m">never your keys</span><span class="tu-sp"></span><button class="tu-b p g">${ic("DownloadSimple", 17)}Export</button></div>
            <div>${piu("What is left out, and where to keep the file")}${piu("Command line")}</div>
            <div class="tu-stage tu-r" style="gap:14px;padding:16px 18px"><span style="color:var(--brand)">${ic("UploadSimple", 22)}</span><span class="tu-sp"><b class="tu-t">Restore from a file</b><span class="tu-m" style="display:block">You see a preview before anything changes</span></span><button class="tu-b">Choose file…</button></div></div>`));
        },
      },
      {
        nome: "Due porte",
        testo: "Prima una domanda semplice: vuoi salvare o ripristinare? Ogni strada poi mostra solo le sue scelte. Chi non esporta mai non può sbagliare porta.",
        tocca: "Un passaggio in più a chi esporta spesso. Anche qui i testi passano in inglese, contro una scelta scritta.",
        fai(d) {
          inInglese(d);
          const p = (i, a, b, c, primo) => `<div class="tu-card tu-c" style="flex:1;align-items:flex-start;gap:12px;padding:26px 24px;min-height:270px"><span class="tu-stage" style="display:grid;place-content:center;width:58px;height:58px;color:var(--brand)">${ic(i, 28)}</span><b style="font-size:18px;font-weight:600">${a}</b><span class="tu-m" style="font-size:13.5px;line-height:1.5">${b}</span><span class="tu-sp"></span><button class="tu-b ${primo ? "p " : ""}g">${c}</button></div>`;
          uno(d, ".local-backup").replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:20px"><h2 style="font-size:17px;font-weight:600">What do you want to do?</h2><div class="tu-r" style="gap:20px;align-items:stretch">${p("Export", "Save a copy", "Download your wardrobe as one .zip file: everything, or only some photos.", "Save a copy", true)}${p("ArrowCounterClockwise", "Restore a copy", "Bring back a file you saved before. You see what is inside before anything changes.", "Choose file…")}</div><p class="tu-m tu-r">${ic("Info", 16)}Your wardrobe now: 82 files, 1.1 MB. Your API keys are never in the file.</p></div>`));
        },
      },
    ],
  },
];
/** L'etichetta italiana della scheda e della sidebar, tradotta come il resto dell'app. */
function inInglese(d) {
  for (const e of tutti(d, ".settings-tab, [data-slot=sidebar-menu-sub-button] span")) if (e.textContent.trim() === "Esporta e importa") e.textContent = "Export and import";
}

const APP = [
  {
    id: "M1", modulo: "Tutta l'app", titolo: "La testata sul telefono", copia: "tel-guardaroba", focus: ".mobile-headrow, .gallery-header", fermo: true, insieme: ["tel-guardaroba"],
    oggi: "Cinque pulsanti tondi senza nome si attaccano al titolo. Bacchetta, tavolozza e scopa non dicono cosa fanno finché non li tocchi.",
    varianti: [
      {
        nome: "Strumenti con il nome",
        testo: "In alto restano il titolo, + e le impostazioni. I tre strumenti scendono in una striscia, ognuno con il suo nome, e scorrono via con la pagina.",
        focus: ".mobile-headrow, .tu-strisc, .gallery-header", fai(d) {
          secondari(d).forEach((b) => b.remove());
          const v = (i, t, n = "") => `<button class="tu-b s" style="height:36px;padding:0 13px">${ic(i, 15)}${t}${n && `<span class="tu-n">${n}</span>`}</button>`;
          uno(d, ".mobile-headrow").after(nodo(d, `<div class="tu tu-r tu-strisc" style="gap:9px;padding:14px 16px 6px">${v("MagicWand", "Mirror")}${v("Palette", "Colours")}${v("Broom", "Declutter", "41")}</div>`));
        },
      },
      {
        nome: "Il + al centro della barra",
        testo: "Aggiungere un capo è l'azione più usata: va in basso al centro, sotto il pollice, su ogni pagina. In alto resta un solo pulsante con strumenti e impostazioni.",
        tocca: "Gli strumenti si nascondono dietro un tocco. In Inspo il + aggiunge un'ispirazione, come oggi.",
        focus: ".mobile-headrow, .bottom-nav", css: `.bottom-nav{display:grid!important;grid-template-columns:1fr 1fr 60px 1fr 1fr!important}.bottom-nav__pill{width:74px!important}`,
        fai(d) {
          uno(d, ".top-actions .top-action--primary")?.remove(); secondari(d).forEach((b) => b.remove());
          uno(d, ".mobile-settings").replaceWith(nodo(d, `<div class="tu"><button class="tu-b t" style="width:40px;height:40px">${ic("DotsThree", 22)}</button></div>`));
          tutti(d, ".bottom-nav__tab")[1].after(nodo(d, `<div class="tu tu-piu" style="display:grid;place-content:center"><button class="tu-b p" style="width:50px;height:50px;padding:0">${ic("Plus", 22)}</button></div>`));
        },
      },
    ],
  },
  {
    id: "S1", modulo: "Tutta l'app", titolo: "La barra a sinistra", copia: "outfit", focus: "[data-slot=sidebar-inner]", fermo: true, insieme: SIDEBAR_TUTTE,
    oggi: "\"Overview\" non dice che dentro ci sono gli outfit, e metà delle voci sono rientrate sotto un'altra. Settings è sempre aperto, con dentro cose che usi una volta al mese.",
    varianti: [
      {
        nome: "Tutto allo stesso livello",
        testo: "Outfits, Cheat sheets e Wardrobe diventano voci vere, ognuna con il suo numero. Settings è una riga sola in fondo: le sue schede sono già dentro la finestra.",
        tocca: "Tocca una scelta scritta: Overview con le sue sotto-voci. \"Pieces\" diventa la vista per sistemare dentro Wardrobe.",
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
    ],
  },
  {
    id: "S2", modulo: "Tutta l'app", titolo: "Declutter: decidere cosa tenere", copia: "declutter", focus: "aside.viewer", fermo: true,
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
    id: "S3", modulo: "Tutta l'app", titolo: "Esporta e importa", copia: "esporta", focus: "aside.settings-panel", fermo: true,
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

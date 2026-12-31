/** Porta i pulsanti ⋯ e ✕ dalla foto all'angolo del pannello. */
const barraInAngolo = (d) => {
  const p = pannello(d), t = uno(d, "aside .viewer-toolbar");
  p.style.position = "relative"; t.style.cssText = "position:absolute;top:18px;right:20px;z-index:9"; p.append(t);
};
/** Come si dispone il pannello di un capo: due colonne, o foto piccola accanto al nome. */
const PANNELLO = [
  {
    css: `.viewer-entry{width:900px!important;max-width:none!important}aside.item-sheet{height:680px!important}
      aside .item-sheet__scroll{display:grid!important;grid-template-columns:400px 1fr;grid-template-rows:minmax(0,1fr);height:100%;box-sizing:border-box;gap:34px;padding:26px 34px 26px 26px!important;align-items:stretch}
      aside .item-stage{height:auto!important}aside .viewer-details{padding-top:40px!important}`,
    fai: barraInAngolo,
  },
  {
    css: `aside .item-sheet__scroll{display:grid!important;grid-template-columns:128px 1fr;column-gap:20px;align-content:start;padding:74px 34px 30px!important}
      aside .item-stage{height:140px!important;width:128px}aside .item-stage .viewer-art{padding:12px!important}
      aside .viewer-details{display:contents!important}aside .item-heading{grid-column:2;grid-row:1;align-self:center}
      aside .viewer-details>:not(.item-heading){grid-column:1/-1;margin-top:22px}`,
    fai(d) {
      barraInAngolo(d);
      uno(d, "aside .item-stage .stage-action")?.remove();
      uno(d, "aside .item-heading").append(nodo(d, `<div class="tu" style="margin-top:12px"><button class="tu-b s">${ic("Sparkle", 14)}Model photo</button></div>`));
    },
  },
];
/** Cosa si può fare con un capo: barra fissa in basso, o menu completo. */
const COMANDI = [
  {
    css: `aside .stage-action .generate-button__pill{background:var(--neu-panel)!important;color:var(--ink-soft)!important;box-shadow:var(--neu-float-0)!important}aside .stage-action .generate-button__pill *{color:inherit!important;background:transparent!important}`,
    fai(d) {
      uno(d, "aside .sheet-menu")?.remove();
      uno(d, "aside .viewer-more button")?.removeAttribute("aria-expanded");
      const p = pannello(d);
      p.append(nodo(d, `<div class="tu tu-r tu-azioni" style="flex:none;gap:12px;padding:14px 30px 18px;border-top:1px solid var(--line);background:var(--neu-panel)"><button class="tu-b g" style="flex:1">${ic("CoatHanger", 17)}Add to outfit</button><button class="tu-b p g" style="flex:1">${ic("CheckCircle", 17)}Wear today</button></div>`));
      p.style.display = "flex"; p.style.flexDirection = "column";
    },
  },
  {
    fai(d) {
      uno(d, "aside .sheet-menu")?.remove();
      const v = (i, t, st = "") => `<button class="tu-r" style="gap:12px;width:100%;height:38px;padding:0 12px;border-radius:10px;font-size:13.5px;${st}">${ic(i, 17)}${t}</button>`;
      const r = pannello(d).getBoundingClientRect();
      d.body.append(nodo(d, `<div class="tu tu-gal tu-menu" style="position:fixed;left:${r.left - 228}px;top:${r.top + 14}px;z-index:9999;width:216px;padding:7px;border-radius:16px">${v("CheckCircle", "Wear today")}${v("CoatHanger", "Add to outfit…")}${v("Suitcase", "Add to suitcase…")}<div class="tu-filo" style="margin:6px 10px"></div>${v("Tag", "Mark to sell")}${v("HandHeart", "Mark to donate")}<div class="tu-filo" style="margin:6px 10px"></div>${v("Trash", "Delete from wardrobe", "color:var(--error)")}</div>`));
    },
  },
];
const CAPO = [
  {
    id: "C1", modulo: "Capo", titolo: "Il pannello di un capo e cosa ci puoi fare", copia: "capo", focus: "aside.viewer", fermo: true,
    oggi: "La foto, che hai appena visto nella griglia, occupa metà del pannello: tag, colori e outfit finiscono sotto il bordo. E dietro i tre puntini c'è solo \"Delete\": per metterlo in un outfit o in valigia devi uscire e andare altrove.",
    varianti: [
      {
        nome: "Largo, con le azioni in basso",
        testo: "Foto grande a sinistra e tutto il resto a destra, senza scorrere. In basso, sempre in vista, le due cose che fai più spesso: \"Wear today\" e \"Add to outfit\". La foto AI diventa un pulsante chiaro, così il rosso è uno solo.",
        tocca: "Copre più griglia; sul telefono il pannello resta a una colonna, con la stessa barra. Le due azioni sul singolo capo sono funzioni nuove.",
        ...unisci(PANNELLO[0], COMANDI[0], { css: "aside.item-sheet{height:740px!important}aside.item-sheet .item-sheet__scroll{height:auto!important;flex:1 1 auto;min-height:0}" }),
      },
      {
        nome: "Stretto, con un menu completo",
        testo: "Il pannello resta largo come oggi. La foto diventa una miniatura accanto al nome, da ingrandire con un tocco, e i dati salgono. I tre puntini aprono, di fianco al pannello, tutto quello che puoi fare: usarlo, metterlo in un outfit o in valigia, venderlo o donarlo.",
        tocca: "Per prendere un colore dalla foto bisogna ingrandirla. Vendere e donare esistono già in Declutter; gli altri tre comandi sono nuovi.",
        focus: "aside.viewer, .tu-menu", ...unisci(PANNELLO[1], COMANDI[1]),
      },
    ],
  },
  {
    id: "C2", modulo: "Capo", titolo: "La foto AI e l'azione di ogni giorno", copia: "outfit-aperto", focus: "aside.viewer", fermo: true,
    oggi: "Ci sono due pulsanti rossi. Il più grande genera una foto con l'AI, a pagamento e una volta sola; quello che useresti ogni giorno, \"Wore it today\", è più piccolo e in basso.",
    varianti: [
      {
        nome: "La foto AI fa un passo indietro",
        testo: "\"Wore it today\" diventa l'unico pulsante pieno e sta fisso in basso, sempre sotto mano. La foto AI resta a portata di mano come pulsantino nell'angolo della foto.",
        tocca: "La qualità Standard o Premium si sceglie dopo il tocco.",
        fai(d) {
          uno(d, "aside .stage-action").replaceWith(nodo(d, `<div class="tu" style="position:absolute;right:12px;bottom:12px;z-index:6"><button class="tu-b s" style="background:var(--neu-panel);box-shadow:var(--neu-float-0)">${ic("Sparkle", 14)}Model photo</button></div>`));
          uno(d, "aside .viewer-actions").remove();
          const p = pannello(d);
          p.append(nodo(d, `<div class="tu tu-r" style="position:absolute;inset:auto 0 0;z-index:8;gap:10px;padding:14px 26px 18px;border-top:1px solid var(--line);border-radius:0 0 28px 28px;background:var(--neu-panel)"><button class="tu-b e t" aria-label="Delete">${ic("Trash", 17)}</button><button class="tu-b g">${ic("PencilSimple", 16)}Edit</button><button class="tu-b p g" style="flex:1">${ic("CheckCircle", 18)}Wore it today</button></div>`));
            },
      },
      {
        nome: "Un interruttore sulla foto",
        testo: "Sopra la foto si passa da \"Pieces\" a \"On model\". La seconda è vuota finché non generi: lì trovi il pulsante, il tempo che serve e la qualità. Nel resto del pannello l'AI non c'è.",
        tocca: "Un tocco in più per generare la prima foto; dopo, un tocco per confrontare.",
        fai(d) {
          uno(d, "aside .stage-action").remove();
          uno(d, "aside .outfit-viewer-stage").append(nodo(d, `<div class="tu" style="position:absolute;left:12px;bottom:12px;z-index:6"><div class="tu-seg"><span class="on">${ic("TShirt", 14)}Pieces</span><span>${ic("Sparkle", 14)}On model</span></div></div>`));
        },
      },
    ],
  },
  {
    id: "C3", modulo: "Capo", titolo: "Categoria, tag e colori sul telefono", copia: "tel-capo", focus: ".detail-rows",
    oggi: "Tre righe alte per tre informazioni. Il colore è scritto come codice, #e8dcc4, e \"No secondary\" occupa posto per dire che non c'è niente.",
    varianti: [
      {
        nome: "Un blocco di etichette",
        testo: "Tutto in due righe di etichette: tocchi quella che vuoi cambiare, \"+\" per aggiungere. Il colore ha un nome.",
        tocca: "Il nome del colore è una funzione nuova; il codice resta dentro, quando lo apri. Vale anche su desktop.",
        fai(d) {
          uno(d, ".detail-rows").replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:12px;padding:18px 0 16px"><div class="tu-r" style="flex-wrap:wrap;gap:9px">
            ${[`${ic("TShirt", 15)}Tops ${ic("CaretDown", 11)}`, `<i class="tu-pal" style="background:#e8dcc4"></i>Cream`, "knit", "cozy"].map((t) => `<span class="tu-tag" style="height:38px;padding:0 14px;font-size:14px">${t}</span>`).join("")}
            <span class="tu-tag a" style="height:38px;padding:0 14px;font-size:14px">${ic("Plus", 12)}Tag</span><span class="tu-tag a" style="height:38px;padding:0 14px;font-size:14px">${ic("Plus", 12)}Color</span></div></div>`));
        },
      },
      {
        nome: "Due riquadri e i tag",
        testo: "Categoria e colore diventano due riquadri grandi, facili da toccare con il pollice, con il colore vero accanto al nome. I tag stanno sotto, tutti in vista.",
        tocca: "Il nome del colore è una funzione nuova. Vale anche su desktop.",
        fai(d) {
          const r = (s, l, v) => `<button class="tu-card tu-r tu-sp" style="gap:12px;padding:13px 14px">${s}<span><span class="tu-m" style="display:block;font-size:11.5px">${l}</span><b class="tu-t">${v}</b></span></button>`;
          uno(d, ".detail-rows").replaceChildren(nodo(d, `<div class="tu tu-c" style="gap:16px;padding:18px 0 16px"><div class="tu-r" style="gap:14px">${r(`<span class="tu-stage" style="display:grid;place-content:center;width:42px;height:42px;border-radius:12px">${ic("TShirt", 21)}</span>`, "Category", "Tops")}${r(`<span style="width:42px;height:42px;border-radius:12px;background:#e8dcc4;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14)"></span>`, "Color", "Cream")}</div>
            <div class="tu-r" style="gap:8px"><span class="tu-tag" style="height:34px">knit ${ic("X", 10)}</span><span class="tu-tag" style="height:34px">cozy ${ic("X", 10)}</span><span class="tu-tag a" style="height:34px">${ic("Plus", 11)}Add a tag</span></div></div>`));
        },
      },
    ],
  },
];

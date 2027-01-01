/* I nomi dei colori nei dati finti. Nell'app li darà la stessa funzione della scelta C3 del primo giro. */
const NOMI = { "#f7f5f0": "White", "#e8dcc4": "Cream", "#1c1b1a": "Black", "#151515": "Black", "#fbf7ee": "Ivory", "#b8875a": "Camel", "#34405a": "Navy", "#7d6a8a": "Plum", "#c9b79c": "Sand", "#6b7046": "Olive", "#a2502e": "Rust", "#2c3e60": "Navy", "#1a1a1a": "Black", "#efe5d2": "Cream", "#9aab8c": "Sage", "#5a3a26": "Brown", "#f4f4f1": "White", "#222222": "Black", "#3d3d3d": "Charcoal", "#d8cfc0": "Oatmeal" };
const SCHEDA = [
  {
    id: "G2b", modulo: "Guardaroba", titolo: "Cosa dice la scheda di un capo", copia: "guardaroba", focus: (d) => tutti(d, ".gallery-item").slice(0, 6), fermo: true,
    oggi: "Con sei capi per riga, sotto ogni nome c'è \"TOP · IN 2 LOOKS\": la categoria si vede già dalla foto e dal filtro. Le due proposte di prima, sull'ultimo uso e sul pulsante \"lo metto oggi\", non ti erano piaciute.",
    varianti: [
      {
        nome: "Solo il nome",
        testo: "Sotto la foto resta soltanto il nome. La griglia diventa più calma e guardi i vestiti; categoria, outfit e tutto il resto stanno nel pannello del capo, a un tocco.",
        tocca: "Dalla griglia non si vede più in quanti outfit è un capo.",
        css: ".gallery-item__type{display:none!important}",
      },
      {
        nome: "Colore e materiale",
        testo: "Al posto della categoria, un pallino con il colore vero, il suo nome e il primo tag, che di solito è il materiale. Distingui subito due capi simili, e sono le stesse parole che scrivi nella ricerca.",
        tocca: "Usa il nome del colore che hai già scelto per il pannello del capo. Se un capo non ha tag resta solo il colore.",
        fai(d) {
          for (const c of tutti(d, ".gallery-item")) {
            const { colore: hex, tag } = c.dataset;
            const riga = el(d, "span.fatti", el(d, "i.pallino"), [NOMI[hex] ?? hex, tag].filter(Boolean).join(" · "));
            uno(riga, "i").style.background = hex;
            uno(c, ".gallery-item__type").replaceChildren(riga);
          }
        },
        css: ".fatti{display:inline-flex;align-items:center;gap:6px;text-transform:none;letter-spacing:0;font-size:12px;color:var(--ink-muted)} .pallino{width:11px;height:11px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2);flex:none}",
      },
    ],
  },
];

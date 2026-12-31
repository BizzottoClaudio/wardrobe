"use strict";
const PAGINA = {
  titolo: "Wardrobe: proposte",
  risposte: "risposte",
  tema: "chiaro", // l'app ha un tema solo: il tasto Tema cambia la cornice
  temi: {},
  viste: {
    guardaroba: { insieme: "Guardaroba" },
    outfit: { insieme: "Outfit" },
    capo: { insieme: "Capo", scorre: ".item-sheet__scroll" },
    "outfit-aperto": { insieme: "Outfit aperto" },
    "capi-scelti": { insieme: "Capi" },
    "inspo-fonti": { insieme: "Inspo" },
    viaggi: { insieme: "Viaggi" },
    "outfit-nuovo": { insieme: "Nuovo outfit" },
    "tel-guardaroba": { insieme: "Guardaroba (telefono)", barra: ".bottom-nav" },
    "tel-outfit": { insieme: "Outfit (telefono)", barra: ".bottom-nav" },
    "tel-valigia": { insieme: "Valigia (telefono)", barra: ".bottom-nav" },
    "tel-capo": { scorre: ".item-sheet__scroll" },
    "capo-altro": { scorre: ".item-sheet__scroll" },
  },
};

/* Aiuti per le varianti: `d` è il documento della copia. Le classi "tu-" esistono solo qui, "Oggi" non le usa.
   I colori e i rilievi sono i token della skin neumorfica. */
const AIUTI_CSS = `
.tu,.tu *,.tu::before{box-sizing:border-box}
.tu :is(p,h1,h2,h3,h4,ul,ol,li,figure){margin:0;padding:0;list-style:none}
.tu{font-family:inherit;color:var(--ink);letter-spacing:var(--track-body);line-height:1.35}
.tu button{font:inherit;color:inherit;border:0;background:none;margin:0;padding:0;text-align:left;letter-spacing:inherit}
.tu svg{display:block;flex:none}
.tu img{display:block;max-width:none}
.tu-r{display:flex;align-items:center;gap:10px}
.tu-c{display:flex;flex-direction:column;gap:10px}
.tu-sp{flex:1;min-width:0}
.tu .tu-b{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:38px;padding:0 16px;border-radius:99px;font-size:13px;font-weight:600;white-space:nowrap;background:var(--neu-face);color:var(--ink-soft);box-shadow:var(--neu-raised-2);flex:none}
.tu .tu-b.p{background:var(--neu-brand-face);color:#fbf7f0;box-shadow:var(--neu-brand-raised)}
.tu .tu-b.f{background:transparent;box-shadow:none;color:var(--ink-soft)}
.tu .tu-b.l{background:transparent;box-shadow:inset 0 0 0 1px var(--line)}
.tu .tu-b.e{background:transparent;box-shadow:none;color:var(--error)}
.tu .tu-b.t{width:38px;padding:0}
.tu .tu-b.s{height:32px;padding:0 13px;font-size:12px}
.tu .tu-b.g{height:46px;font-size:14px;padding:0 20px}
.tu-card{background:var(--neu-face);border-radius:18px;box-shadow:var(--neu-raised-2)}
.tu-stage{background:var(--neu-well);border-radius:14px;box-shadow:var(--neu-stage)}
.tu-campo{display:flex;align-items:center;gap:9px;height:42px;padding:0 14px;border-radius:12px;background:var(--neu-well);border:1px solid var(--neu-edge);box-shadow:var(--neu-inset-1);font-size:13.5px;color:var(--ink)}
.tu-campo.v{color:var(--ink-muted)}
.tu-m{color:var(--ink-muted);font-size:12.5px}
.tu-o{color:var(--ink-muted);font-size:11px;letter-spacing:.05em;text-transform:uppercase}
.tu-t{font-size:14px;font-weight:600;color:var(--ink)}
.tu-n{color:var(--ink-muted);font-weight:500;font-variant-numeric:tabular-nums}
.tu-tag{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:99px;box-shadow:inset 0 0 0 1px var(--line);background:var(--neu-well);font-size:12.5px;white-space:nowrap}
.tu-tag.a{background:transparent;box-shadow:none;border:1px dashed var(--neu-edge);color:var(--ink-muted)}
.tu-ch{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:99px;font-size:13px;color:var(--ink-muted);white-space:nowrap;flex:none}
.tu-ch.on{background:var(--neu-well);box-shadow:var(--neu-selected);color:var(--brand);font-weight:600}
.tu-seg{display:inline-flex;gap:3px;padding:4px;border-radius:99px;background:var(--neu-well);box-shadow:var(--neu-inset-2)}
.tu-seg>*{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 15px;border-radius:99px;font-size:13px;color:var(--ink-muted);white-space:nowrap}
.tu-seg>.on{background:var(--neu-face);box-shadow:var(--neu-raised-1);color:var(--brand);font-weight:600}
.tu-ck{display:grid;place-content:center;width:22px;height:22px;border-radius:7px;border:1.5px solid var(--neu-edge);background:var(--neu-panel);flex:none;color:#fbf7f0}
.tu-ck.on{background:var(--brand);border-color:var(--brand)}
.tu-pal{width:14px;height:14px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.18);flex:none}
.tu-foto{display:block;object-fit:contain;filter:var(--shadow-contact)}
.tu-filo{height:1px;background:var(--line)}
.tu-bar{height:7px;border-radius:9px;background:var(--neu-well);box-shadow:var(--neu-inset-1);overflow:hidden}
.tu-bar>i{display:block;height:100%;border-radius:9px;background:var(--neu-brand-fill)}
.tu-gal{background:var(--neu-panel);border-radius:20px;box-shadow:var(--neu-float-1)}
.tu-elli{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`;
const uno = (d, s) => d.querySelector(s);
const tutti = (d, s) => [...d.querySelectorAll(s)];
/** Un elemento da HTML. */
const nodo = (d, testo) => { const t = d.createElement("template"); t.innerHTML = testo.trim(); return t.content.firstElementChild; };
/** Un'icona dell'app, come testo HTML. */
const ic = (nome, px = 16, piena = false) => `<svg width="${px}" height="${px}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${ICONE[nome][+piena]}"/></svg>`;
const foto = (src, stile = "") => `<img class="tu-foto" alt="" src="${src}" style="${stile}">`;
/** I capi disegnati in una griglia `.gallery-item`: nome, tipo, numero di look, immagine e scheda. */
const capiDi = (d, dove = ".gallery-grid .gallery-item") => tutti(d, dove).map((n) => ({
  n, src: uno(n, "img")?.getAttribute("src"), nome: uno(n, ".gallery-item__name").textContent,
  tipo: uno(n, ".gallery-item__type").firstChild.textContent.trim(), look: +(/in (\d+)/i.exec(uno(n, ".gallery-item__outfits")?.textContent ?? "")?.[1] ?? 0),
}));
/** Le categorie come le chiama l'app, dal tipo al singolare. */
const PLURALI = { Top: "Tops", Jacket: "Jackets", Dress: "Dresses", Bottom: "Bottoms", Bottoms: "Bottoms", Skirt: "Skirts", Accessory: "Accessories", Shoes: "Shoes" };
const perTipo = (capi) => { const m = new Map(); for (const c of capi) { const k = PLURALI[c.tipo] ?? c.tipo; m.set(k, [...(m.get(k) ?? []), c]); } return m; };
/** Gli usi registrati nei dati finti: gli altri capi non sono mai stati messi. */
const USI = { "Cream knit sweater": ["today", 8], "Dark denim jeans": ["today", 8], "White leather sneakers": ["today", 8], "Black turtleneck": ["2 days ago", 8], "Black tailored trousers": ["2 days ago", 8], "Brown leather loafers": ["2 days ago", 8] };
/** Il pannello laterale aperto (capo, outfit, look, declutter, impostazioni…). */
const pannello = (d) => uno(d, "aside.viewer");
/** La variante già scelta su un'altra carta (1 = A, 2 = B), o 0. */
const scelta = (id) => globalThis.SCELTE?.[id] ?? 0;
/** Più pezzi che si impattano sono una carta sola: qui diventano una variante. */
const unisci = (...pezzi) => ({ css: pezzi.map((p) => p.css ?? "").join("\n"), fai: (d) => pezzi.forEach((p) => p.fai?.(d)) });

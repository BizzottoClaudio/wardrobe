/** I capi della lista dei desideri nei dati finti: nella copia non ci sono, si ridisegnano con le stesse sagome. */
const sagoma = (corpo) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${corpo}</svg>`)}`;
const DESIDERI = [
  ["White linen shirt", "Tops", sagoma(`<path d="M150 80 L226 58 L256 110 L286 58 L362 80 L440 190 L392 226 L360 196 L360 450 L152 450 L152 196 L120 226 L72 190 Z" fill="#faf8f2"/><path d="M256 110 L256 450" stroke="#0002" stroke-width="3"/>`)],
  ["Cream trench coat", "Jackets", sagoma(`<path d="M150 70 L230 50 L256 120 L282 50 L362 70 L450 200 L400 470 L112 470 L62 200 Z" fill="#e3d5bc"/><path d="M158 190 L146 470 M354 190 L366 470 M230 50 L200 150 L256 200 L312 150 L282 50" fill="none" stroke="#0003" stroke-width="6"/><rect x="150" y="270" width="212" height="26" fill="#0004"/><path d="M256 120 L256 470" stroke="#0003" stroke-width="4"/>`)],
  ["Black ballet flats", "Shoes", sagoma(`<path d="M80 300 L200 300 L260 350 L440 370 Q460 420 420 430 L80 430 Z" fill="#121212"/>`)],
];
const INSPO = [
  {
    id: "I1", modulo: "Inspo", titolo: "Look e lista dei desideri", copia: "inspo-fonti", focus: ".gallery-header, .gallery-grid", fermo: true,
    oggi: "Foto di ispirazione e capi da comprare sono mescolati negli stessi filtri: \"Sources (4)\" sono i look, \"All\" sono solo i desideri. Dodici categorie in fila per tre capi, e le ultime escono dallo schermo.",
    varianti: [
      {
        nome: "Due schede: Looks e Wishlist",
        testo: "Le due cose si separano con nomi chiari e il loro numero. Le categorie compaiono solo dentro Wishlist, e solo quelle che hanno qualcosa.",
        fai(d) {
          uno(d, ".gallery-header").replaceChildren(nodo(d, `<div class="tu tu-r" style="padding:0 0 14px;width:100%"><div class="tu-seg"><span class="on" style="height:38px;padding:0 20px">${ic("Images", 16)}Looks <span class="tu-n">4</span></span><span style="height:38px;padding:0 20px">${ic("Heart", 16)}Wishlist <span class="tu-n">3</span></span></div><span class="tu-sp"></span><span class="tu-m">Photos you saved for ideas</span></div>`));
        },
      },
      {
        nome: "Una pagina sola",
        testo: "Sopra i look, sotto quello che vorresti comprare, ognuno con la foto da cui viene. Niente filtri: con pochi elementi si vede tutto in una volta.",
        tocca: "Con decine di desideri servirà di nuovo un filtro.",
        focus: ".gallery-pane", css: `.gallery-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}.gallery-grid .gallery-item__art{height:220px!important;aspect-ratio:auto!important}.gallery-grid .gallery-item__art img{object-position:50% 22%!important}.gallery-grid{padding-bottom:8px!important}`,
        fai(d) {
          const t = (a, n, extra = "") => `<div class="tu tu-r" style="width:100%"><h2 style="font-size:19px;font-weight:500">${a}</h2><span class="tu-n">${n}</span><span class="tu-sp"></span>${extra}</div>`;
          uno(d, ".gallery-header").replaceChildren(nodo(d, `<div class="tu" style="width:100%">${t("Looks", 4)}</div>`));
          uno(d, ".gallery-grid").style.minHeight = "0";
          const src = uno(d, "[aria-label*='Black coat, white shirt'] img")?.getAttribute("src");
          uno(d, ".gallery-grid").after(nodo(d, `<section class="tu" style="padding:14px 56px 40px">${t("Wishlist", 3)}<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:16px">${DESIDERI.map(([n, c, s]) => `<article class="tu-card tu-r" style="gap:16px;padding:12px 16px 12px 12px"><span class="tu-stage" style="display:grid;place-content:center;width:88px;height:96px">${foto(s, "width:70px;height:78px")}</span><span class="tu-sp"><b class="tu-t">${n}</b><span class="tu-m" style="display:block;margin:2px 0 9px">${c}</span><span class="tu-r tu-m" style="gap:7px;font-size:11.5px"><img alt="" src="${src}" style="width:24px;height:28px;border-radius:6px;object-fit:cover"><span class="tu-elli">from Black coat, white shirt</span></span></span></article>`).join("")}</div></section>`));
        },
      },
    ],
  },
  {
    id: "I2", modulo: "Inspo", titolo: "Il dettaglio di un look", copia: "inspo-pin", focus: "aside.viewer", fermo: true,
    oggi: "La foto è tagliata sopra e sotto e il pulsante copre le gambe. Dice \"3 in wishlist\" ma non quali sono, e Close c'è due volte.",
    varianti: [
      {
        nome: "Il look e i suoi capi",
        testo: "La foto si vede intera, con accanto i tre capi trovati: li tocchi per aprirli. Sotto, le note e la categoria in righe, come nel pannello di un capo.",
        tocca: "\"Re-detect items\" diventa piccolo e va sotto i capi trovati.",
        fai(d) {
          const src = uno(d, ".modeled-hero-photo").getAttribute("src"), p = pannello(d), x = uno(p, ".viewer-icon-close");
          const riga = (l, v) => `<div class="tu-r" style="min-height:52px;border-top:1px solid var(--line)"><span class="tu-o" style="width:92px">${l}</span><span class="tu-sp" style="font-size:13.5px">${v}</span>${ic("CaretRight", 13)}</div>`;
          p.replaceChildren(x, nodo(d, `<div class="tu tu-c" style="height:100%;gap:0"><h2 style="font-size:17px;font-weight:600;padding-right:60px;margin-top:8px">Black coat, white shirt</h2><p class="tu-m" style="margin:4px 0 22px">Added Dec 28</p>
            <div style="display:grid;grid-template-columns:216px 1fr;gap:18px"><img alt="" src="${src}" style="width:216px;height:286px;object-fit:cover;border-radius:18px;box-shadow:var(--neu-raised-2)"><div class="tu-c" style="gap:10px;min-width:0"><span class="tu-m">Found in this look</span>${DESIDERI.map(([n, , s]) => `<button class="tu-card tu-c" style="flex:1;align-items:center;justify-content:center;gap:4px;padding:6px;border-radius:14px">${foto(s, "width:48px;height:46px")}<span style="font-size:11.5px;text-align:center">${n}</span></button>`).join("")}</div></div>
            <button class="tu-b s f" style="align-self:flex-start;padding:0;margin:12px 0 14px">${ic("ArrowCounterClockwise", 14)}Re-detect items</button>
            ${riga("Category", `<span class="tu-n">Choose a category</span>`)}${riga("Notes", `<span class="tu-n">What you like about it…</span>`)}<div class="tu-filo"></div><span class="tu-sp"></span><button class="tu-b e" style="align-self:flex-start;padding:0">${ic("Trash", 15)}Delete look</button></div>`));
        },
      },
    ],
  },
];

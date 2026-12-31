const LISTA_VALIGIE = "ul[data-slot=suitcase-list]";
/** Le valigie con le foto che la copia mostra e quelle dei capi mancanti, prese dalle copie della valigia. */
const valigieDi = (d) => tutti(d, `${LISTA_VALIGIE} > li`).map((li) => ({ li, nome: uno(li, "[data-slot=suitcase-open]").textContent, foto: tutti(li, "img").map((i) => i.getAttribute("src")), conto: (/(\d+) \/ (\d+)/.exec(uno(li, "[data-slot=suitcase-count]").textContent) ?? [0, 0, 0]).slice(1).map(Number) }));
const VIAGGI = [
  {
    id: "T1", modulo: "Viaggi", titolo: "L'elenco delle valigie", copia: "viaggi", focus: LISTA_VALIGIE, fermo: true,
    oggi: "La scheda mostra quattro capi qualsiasi e \"5 / 14 packed\": quanti ne mancano, e quali, lo devi capire tu aprendo la valigia.",
    varianti: [
      {
        nome: "Mostra ciò che manca",
        testo: "Il numero che conta è \"9 to pack\", e le foto sono quelle dei capi ancora fuori. Una valigia finita dice \"Ready\", una vuota ti invita a riempirla.",
        fai(d) {
          const v = valigieDi(d), l = uno(d, LISTA_VALIGIE);
          l.style.gridTemplateColumns = "repeat(2,minmax(0,1fr))"; l.style.alignItems = "start";
          const capo = (s) => `<span class="tu-stage" style="display:grid;place-content:center;height:84px">${foto(s, "width:58px;height:64px")}</span>`;
          l.replaceChildren(...v.map((x) => {
            const [a, b] = x.conto, resto = b - a;
            const corpo = !b ? `<p class="tu-m" style="margin:0 0 16px">Empty for now</p><button class="tu-b">${ic("Plus", 15)}Choose pieces</button>`
              : resto ? `<p style="margin:0 0 14px;font-size:14px;color:var(--brand);font-weight:600">${resto} to pack</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">${x.foto.slice(1, 4).map(capo).join("")}<span class="tu-stage tu-m" style="display:grid;place-content:center;height:84px;font-size:15px">+${resto - 3}</span></div><div class="tu-r" style="margin-top:16px"><div class="tu-bar tu-sp"><i style="width:${(100 * a) / b}%"></i></div><span class="tu-m">${a} of ${b} in the bag</span></div>`
                : `<p class="tu-r" style="margin:0 0 14px;gap:7px;font-size:14px;font-weight:600">${ic("CheckCircle", 18, true)}Ready to go</p><p class="tu-m">All ${b} pieces are in the bag.</p>`;
            return nodo(d, `<li class="tu tu-card" style="padding:20px 22px"><b style="display:block;font-size:18px;font-weight:600;margin-bottom:4px">${x.nome}</b>${corpo}</li>`);
          }));
        },
      },
      {
        nome: "Righe: da preparare e pronte",
        testo: "Prima le valigie da preparare, con quanto manca; sotto quelle pronte, più piccole. Con molti viaggi resta un elenco corto da scorrere.",
        tocca: "Tocca una scelta scritta: oggi le valigie sono schede in griglia, in ordine di creazione.",
        fai(d) {
          const v = valigieDi(d), l = uno(d, LISTA_VALIGIE), fatte = v.filter((x) => x.conto[1] && x.conto[0] === x.conto[1]), altre = v.filter((x) => !fatte.includes(x));
          l.style.display = "block";
          const riga = (x) => {
            const [a, b] = x.conto;
            return `<div class="tu-card tu-r" style="gap:20px;padding:16px 20px;margin-bottom:14px"><span class="tu-stage" style="display:grid;place-content:center;width:52px;height:52px;color:var(--brand)">${ic("Suitcase", 24)}</span><span style="width:250px"><b class="tu-t" style="font-size:16px">${x.nome}</b><span class="tu-m" style="display:block;margin-top:2px">${b ? `${b - a} to pack` : "Empty for now"}</span></span>${b ? `<div class="tu-bar tu-sp"><i style="width:${(100 * a) / b}%"></i></div><span class="tu-n" style="font-size:13px">${a} / ${b}</span><button class="tu-b">Continue packing</button>` : `<span class="tu-sp"></span><button class="tu-b">${ic("Plus", 15)}Choose pieces</button>`}</div>`;
          };
          l.replaceChildren(nodo(d, `<li class="tu"><p class="tu-o" style="margin:0 0 12px">To prepare · ${altre.length}</p>${altre.map(riga).join("")}<p class="tu-o" style="margin:26px 0 4px">Ready · ${fatte.length}</p>${fatte.map((x) => `<div class="tu-r" style="gap:14px;height:56px;border-bottom:1px solid var(--line)"><span style="color:var(--brand)">${ic("CheckCircle", 20, true)}</span><span style="font-size:14.5px">${x.nome}</span><span class="tu-sp"></span><span class="tu-m">${x.conto[1]} pieces</span>${ic("CaretRight", 14)}</div>`).join("")}</li>`));
        },
      },
    ],
  },
  {
    id: "T2", modulo: "Viaggi", titolo: "Fare la valigia, sul telefono", copia: "tel-valigia", focus: "main", alta: 720, fermo: true,
    oggi: "I capi già dentro restano in mezzo a quelli da mettere, solo un po' sbiaditi. Si vedono cinque capi per schermata su quattordici.",
    varianti: [
      {
        nome: "Prima quelli da mettere",
        testo: "In cima solo ciò che manca, raccolto in righe più basse. Quello che spunti resta fermo finché non esci, poi scende in \"In the bag\", chiuso in fondo.",
        tocca: "Tocca una scelta scritta: spariscono i filtri All / To pack / Packed e i titoli per categoria.",
        fai(d) {
          const c = capiValigia(d), da = c.filter((x) => !x.dentro), si = c.filter((x) => x.dentro);
          tutti(d, "main section").forEach((s) => s.remove());
          uno(d, "main [data-slot=toggle-group]").replaceWith(nodo(d, `<b class="tu tu-t" style="font-size:16px">${da.length} to pack</b>`));
          uno(d, "main header").after(nodo(d, `<div class="tu tu-c" style="gap:16px"><div class="tu-card" style="overflow:hidden">${da.map((x, i) => `<div class="tu-r" style="gap:13px;height:50px;padding:0 14px;${i ? "border-top:1px solid var(--line)" : ""}"><span class="tu-ck"></span>${foto(x.src, "width:36px;height:40px")}<span class="tu-sp tu-elli" style="font-size:14px">${x.nome}</span>${x.stato ? `<span class="tu-tag" style="height:23px;font-size:11px">${x.stato}</span>` : ""}<span class="tu-n">${ic("CaretRight", 13)}</span></div>`).join("")}</div>
            <div class="tu-stage tu-r" style="gap:10px;padding:14px 16px;border-radius:18px"><span style="color:var(--brand)">${ic("Suitcase", 20)}</span><b class="tu-t">In the bag</b><span class="tu-n">${si.length}</span><span class="tu-sp"></span>${si.slice(0, 3).map((x) => foto(x.src, "width:28px;height:32px;margin-left:-4px")).join("")}${ic("CaretDown", 14)}</div></div>`));
        },
      },
      {
        nome: "Tessere da toccare",
        testo: "Foto grandi, due per riga: riconosci il capo che hai in mano e tocchi la tessera per metterlo dentro. La \"i\" nell'angolo apre la sua scheda.",
        tocca: "Si vedono sei capi per volta, con i nomi più corti.",
        fai(d) {
          const c = capiValigia(d);
          tutti(d, "main section").forEach((s) => s.remove());
          uno(d, "main header").after(nodo(d, `<div class="tu" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">${c.map((x) => `<button class="${x.dentro ? "" : "tu-card"}" style="position:relative;display:block;padding:12px;border-radius:18px;text-align:center;${x.dentro ? "background:var(--neu-well);box-shadow:var(--neu-selected)" : ""}">${foto(x.src, "width:104px;height:112px;margin:0 auto")}<span class="tu-elli" style="display:block;margin-top:8px;font-size:12.5px;font-weight:600;${x.dentro ? "color:var(--brand)" : ""}">${x.nome}</span><span style="position:absolute;left:10px;top:10px">${x.dentro ? `<span style="color:var(--brand)">${ic("CheckCircle", 24, true)}</span>` : `<span class="tu-ck" style="border-radius:50%"></span>`}</span><span style="position:absolute;right:11px;top:11px;color:var(--ink-muted)">${ic("Info", 17)}</span></button>`).join("")}</div>`));
        },
      },
    ],
  },
];
/** I capi di una valigia aperta. */
function capiValigia(d) {
  return tutti(d, "ul[data-slot=suitcase-pieces] > li").map((l) => ({ src: uno(l, "img")?.getAttribute("src"), nome: uno(l, "label .line-clamp-2").textContent, dentro: !!uno(l, "[data-slot=checkbox-indicator]"), stato: uno(l, "[data-slot=badge]")?.textContent ?? "" }));
}

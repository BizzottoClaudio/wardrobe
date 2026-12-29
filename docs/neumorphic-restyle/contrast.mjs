// WCAG 2.2 contrast table. Reads the real tokens: src/styles.css + src/index.css + src/skins/neumorphic/tokens.css (from step N01).
// node contrast.mjs [--md]      exit 1 if a required pair fails
import {readFileSync} from "node:fs";
const R=new URL("../../src/",import.meta.url).href,rd=p=>readFileSync(new URL(p),"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
const vars=(css,re)=>{const m=css.match(re);if(!m)throw Error("block not found "+re);const from=m.index+m[0].length;return Object.fromEntries([...css.slice(from,css.indexOf("}",from)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(x=>[x[1],x[2].trim()]))};
const app=rd(R+"styles.css"),sh=rd(R+"index.css"),tk=rd(R+"skins/neumorphic/tokens.css");
const today={...vars(app,/:root\s*\{/),...vars(sh,/^:root\s*\{/m)},neu={...today,...vars(tk,/^:root\[data-skin="neumorphic"\]\s*\{/m)};
const more={...neu,...vars(tk,/prefers-contrast: more\)\s*\{\s*:root\[data-skin="neumorphic"\]\s*\{/)};
const over=(f,b)=>[0,1,2].map(i=>f[i]*f[3]+b[i]*(1-f[3])).concat(1);
function col(v,T){v=v.trim();let m;if(v==="transparent")return [0,0,0,0];if(m=v.match(/^var\((--[\w-]+)\)$/)){if(!T[m[1]])throw Error(m[1]);return col(T[m[1]],T)}
 if(m=v.match(/^#([0-9a-f]{6})$/i))return [0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16)).concat(1);
 if(m=v.match(/^rgba?\(([^)]+)\)$/)){const n=m[1].split(",").map(Number);return [n[0],n[1],n[2],n[3]??1]}
 if(m=v.match(/^color-mix\(in srgb, (var\([^)]+\)) (\d+)%, (var\([^)]+\))\)$/)){const a=col(m[1],T),b=col(m[3],T),k=m[2]/100;return a.map((x,i)=>x*k+b[i]*(1-k))}throw Error("colour? "+v)}
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4,Y=c=>.2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2]);
const x=n=>n.startsWith("--")?`var(${n})`:n;
// "a>b" = a painted over b
const res=(s,T)=>s.split(">").reverse().reduce((b,n)=>{const c=col(x(n),T);return b?over(c,b):c},null);
const ratio=(f,b,T)=>{const B=res(b,T),F=over(col(x(f),T),B);const[p,q]=[Y(F),Y(B)].sort((m,n)=>n-m);return (p+.05)/(q+.05)};
const G="--neu-ground",W="--neu-well",N="--neu-panel";const rows=[];
const t=(what,f,b,need)=>rows.push([what,f,b,need]);
for(const [s,b] of [["fondo",G],["incavo, pedana, lato scuro dei rialzi",W],["pannelli, lato chiaro dei rialzi",N],["wash-1 su fondo","--wash-1>"+G],["wash-2 su fondo","--wash-2>"+G]]){
 for(const f of ["--ink","--ink-soft","--ink-muted","--brand","--brand-warm","--success","--error"])t(`testo ${f.slice(2)}, ${s}`,f,b,s.startsWith("wash-2")&&f==="--ink-muted"?"4.5*":4.5);
 t(`testo disabilitato, ${s}`,"--neu-ink-disabled",b,0)}
for(const f of ["--brand","--brand-warm","--error","--success"])t(`testo su pieno ${f.slice(2)}`,"--primary-foreground",f,4.5);
t("bordo campo, select, casella, interruttore, cursore / fondo","--neu-edge",G,3);t("lo stesso / incavo","--neu-edge",W,3);t("lo stesso / pannello","--neu-edge",N,3);
t("bordo disabilitato e hairline (--line) / fondo","--line",G,0);
t("fuoco / fondo e rialzi","--neu-mark",G,3);t("fuoco / incavo","--neu-mark",W,3);t("fuoco / pannello","--neu-mark",N,3);t("fuoco / pulsante marca (serve lo stacco di 2px)","--neu-mark","--brand",0);
t("selezionato: anello o barra / incavo","--neu-mark",W,3);t("selezionato: anello o barra / fondo","--neu-mark",G,3);
t("scheda scelta: solo testo ink contro ink-muted","--ink","--ink-muted",0);
t("scheda scelta: solo superficie, fondo / incavo",G,W,0);
t("casella e interruttore attivi: pieno / fondo","--brand",G,3);t("attivo contro spento: brand / incavo","--brand",W,3);t("spunta e pomello / pieno","--neu-panel","--brand",3);
t("cursore e avanzamento: pieno / pista","--brand",W,3);t("bordo errore / incavo","--error",W,3);t("bordo errore / fondo","--error",G,3);t("errore contro bordo normale","--error","--neu-edge",0);
t("icona di pulsante a riposo / fondo","--ink-soft",G,3);t("icona barra in basso non attiva / fondo","--ink-muted",G,3);
t("solo ombra, picco scuro raised / fondo","--neu-shade",G,0);t("solo ombra, picco chiaro raised / fondo","--neu-light",G,0);t("solo ombra, picco premuto / incavo","--neu-shade-deep",W,0);
t("capo bianco / pedana","#ffffff",W,0);t("capo bianco / carta di oggi","#ffffff","#fbf7f0",0);
let bad=0;const md=process.argv.includes("--md");if(md)console.log("| Coppia | Colori | Rapporto | Con più contrasto | Soglia | Esito |\n| --- | --- | ---: | ---: | ---: | --- |");
for(const [w,f,b,need] of rows){const v=ratio(f,b,neu),v2=ratio(f,b,more),star=need==="4.5*",n=star?4.5:need;const e=!n?"non richiesto":v>=n?"ok":star?"NO, vedi regola":(bad++,"NO");if(n&&v2<n){bad++;console.error("prefers-contrast fails",w,v2)}
 console.log(md?`| ${w} | \`${f.replace("--","")}\` su \`${b.replaceAll("--","").replace(">"," su ")}\` | ${v.toFixed(2)} | ${v2.toFixed(2)} | ${n||"-"} | ${e} |`:[w.padEnd(62),v.toFixed(2).padStart(6),v2.toFixed(2).padStart(6),String(n||"-").padStart(4)," "+e].join(" "))}
console.log("\nOggi, per confronto: ink-muted su paper",ratio("--ink-muted","--paper",today).toFixed(2)+", su wash-1",ratio("--ink-muted","--wash-1>--paper",today).toFixed(2)+", su wash-2",ratio("--ink-muted","--wash-2>--paper",today).toFixed(2)+", su stage",ratio("--ink-muted","--surface-stage",today).toFixed(2));
process.exitCode=bad?1:0;

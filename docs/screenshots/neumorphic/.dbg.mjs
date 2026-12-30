import { launch } from "./cdp.mjs"; import { preparePage, surfaceContext } from "./capture.mjs";
const b=await launch(); const p=await preparePage(b,{device:"desktop",skin:"neumorphic"});
const reqs=new Map(); p.on("Network.requestWillBeSent",({requestId,request,type})=>reqs.set(requestId,type+" "+request.url));
await p.send("Network.setCacheDisabled",{cacheDisabled:true}); const t=Date.now(); await p.goto("http://127.0.0.1:5510/?skin=neumorphic"); console.log("goto",Date.now()-t,[...p.inflight.keys()].map(k=>reqs.get(k)));
await p.settled(); console.log("settled",Date.now()-t,[...p.inflight.keys()].map(k=>reqs.get(k))); await b.close();

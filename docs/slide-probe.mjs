// Probe: does a badge slide along its own edge when its midpoint is taken?
//
// Constructed cases, not found ones. Two maps are injected through localStorage
// into the running page, then the focus card is tapped with the real pointer
// path. Cases:
//   A  two edges at a narrow angle from one card, so the two midpoint badges
//      overlap each other. Needs the focused card and both neighbour cards on
//      screen, so it only runs at a desktop width.
//   C  a card sitting over a connector, so the midpoint badge lands inside it.
//      Fits a phone.
// For each badge it reports the slide distance in world px, the distance from
// the badge centre to every edge curve (which proves the badge stayed on the
// line it describes), any card its box overlaps, and painted versus eligible.
//
// Usage: node docs/slide-probe.mjs <width> <height> mobile|desk A|C [zoom] [outdir]
// Serve the repo first: python3 -m http.server 4173
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const W=+process.argv[2]||390, H=+process.argv[3]||844, mobile=process.argv[4]!=='desk', K=process.argv[5]||'A';
const Z=+process.argv[6]||1;
const OUT=process.argv[7]||'/tmp';
const PORT=9235+Math.floor(Math.random()*40);
const MAPS={
  // A: two edges from one node at a narrow angle -> the two midpoint badges overlap each other
  A:{name:'Slide probe A',view:{x:40,y:140,z:Z},nodes:[
    ['f','project','Focus','Focused card.','doing',50,0,0],
    ['a','task','Neighbour A','One arm of a narrow pair.','todo',20,460,0],
    ['b','task','Neighbour B','The other arm of the pair.','todo',20,460,34]
  ],edges:[['f','a','feeds'],['f','b','feeds']]},
  // C: one edge with a card sitting over its midpoint -> the midpoint badge lands on the card
  C:{name:'Slide probe C',view:{x:40,y:120,z:Z},nodes:[
    ['f','project','Focus','Focused card.','doing',50,0,0],
    ['n','task','Below','The far end of the connector.','todo',20,0,400],
    ['x','note','In the way','This card sits over the connector.','todo',0,0,220]
  ],edges:[['f','n','feeds']]}
};
const map=MAPS[K];
map.nodes=map.nodes.map(a=>({id:a[0],type:a[1],title:a[2],desc:a[3],status:a[4],progress:a[5],x:a[6],y:a[7],due:''}));
map.edges=map.edges.map((a,i)=>({id:'e'+i,from:a[0],to:a[1],label:a[2]}));
map.groups=[]; map.selected=null;

const chrome=spawn('google-chrome',['--headless=new',`--remote-debugging-port=${PORT}`,'--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--user-data-dir=/tmp/chrome-sl-'+Date.now(),'about:blank'],{stdio:'ignore'});
let ws; for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);const j=await r.json();if(j.webSocketDebuggerUrl){ws=new WebSocket(j.webSocketDebuggerUrl);break}}catch{}await sleep(250)}
await new Promise(r=>ws.addEventListener('open',r));
let id=0; const pend=new Map(); const errs=[];
ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value||a.description).join(' '));
  if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));
  if(m.id&&pend.has(m.id)){const {res,rej}=pend.get(m.id);pend.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result)}});
const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}))});
const {targetId}=await send('Target.createTarget',{url:'about:blank'});
const {sessionId:S}=await send('Target.attachToTarget',{targetId,flatten:true});
await send('Page.enable',{},S); await send('Runtime.enable',{},S);
const ev=async e=>(await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true},S)).result.value;
await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile},S);
await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5},S);
await send('Page.navigate',{url:'http://127.0.0.1:4173/'},S); await sleep(1000);
await ev(`localStorage.setItem('orbit.graph.v1',${JSON.stringify(JSON.stringify(map))})`);
await send('Page.reload',{},S); await sleep(1200);
// stub pointer capture so a synthetic tap does not throw (harness artefact, not the page)
await ev(`(()=>{Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};return 1})()`);
const view0=JSON.parse(await ev('JSON.stringify(window.Orbit.getState().view)'));
await ev(`(()=>{const el=document.querySelector('.node[data-id="f"]');const b=el.getBoundingClientRect();
 el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));
 window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));return 1})()`);
await sleep(500);
const R=JSON.parse(await ev(`(()=>{
  const st=document.querySelector('#stage').getBoundingClientRect();
  const g=window.Orbit.getState();
  const cards=[...document.querySelectorAll('.node')].map(n=>({id:n.dataset.id,x:n.offsetLeft,y:n.offsetTop,w:n.offsetWidth,h:n.offsetHeight}));
  const paths=[...document.querySelectorAll('#edgeWorld path.edge')];
  const badges=[...document.querySelectorAll('#edgeWorld .edge-badge')].map(el=>{
    const m=/translate\\(([-0-9.]+),([-0-9.]+)\\)/.exec(el.getAttribute('transform'));
    const px=+m[1],py=+m[2],box={x:px-14,y:py-14,w:28,h:28};
    const dists=paths.map(p=>{const L=p.getTotalLength();let best=1e9;for(let k=0;k<=400;k++){const q=p.getPointAtLength(L*k/400);const d=Math.hypot(q.x-px,q.y-py);if(d<best)best=d}return +best.toFixed(2)});
    const under=cards.filter(c=>box.x<c.x+c.w&&box.x+box.w>c.x&&box.y<c.y+c.h&&box.y+box.h>c.y).map(c=>c.id);
    return {px:+px.toFixed(1),py:+py.toFixed(1),slide:+el.dataset.slide||0,dists,under,shown:el.style.display!=='none'};
  });
  const cw=(document.querySelector('.node')||{offsetWidth:196}).offsetWidth;
  const pr=document.querySelector('.node .port.out'),mid=pr?pr.offsetTop+6:47;
  const focus=g.selected;
  const fe=g.edges.filter(e=>e.from===focus||e.to===focus);
  const mids=fe.map(e=>{const a=g.nodes.find(n=>n.id===e.from),b=g.nodes.find(n=>n.id===e.to);
    return {id:e.id,px:+(((a.x+cw)+(b.x))/2).toFixed(1),py:+(((a.y+mid)+(b.y+mid))/2).toFixed(1)}});
  const box=(p)=>({x:p.px-14,y:p.py-14,w:28,h:28});
  const ov=(r,q)=>r.x<q.x+q.w&&r.x+r.w>q.x&&r.y<q.y+q.h&&r.y+r.h>q.y;
  const midHits=mids.map(m=>{
    const b=box(m);const cs=cards.filter(c=>ov(b,c)).map(c=>c.id);
    const bs=mids.filter(o=>o!==m&&ov(b,box(o))).map(o=>o.id);
    return {id:m.id,at:[m.px,m.py],cards:cs,badges:bs,clear:cs.length===0&&bs.length===0};
  });
  return JSON.stringify({view:g.view,cw,mid,painted:+document.querySelector('#edgeWorld').dataset.painted,
    marks:badges.length,shown:badges.filter(b=>b.shown).length,scope:+document.querySelector('#edgeWorld').dataset.scope,
    badges,midHits,stage:{w:Math.round(st.width),h:Math.round(st.height)},
    cardH:cards.map(c=>({id:c.id,h:c.h}))});
})()`));
const before=await ev("document.querySelector('#edgeWorld').dataset.painted");
await ev("(()=>{const b=document.querySelector('#closeInspect');if(b)b.click();return 1})()"); await sleep(400);
const afterClose=await ev("document.querySelector('#edgeWorld').dataset.painted");
const shot=await send('Page.captureScreenshot',{format:'png'},S);
fs.writeFileSync(`${OUT}/slide-${K}-${W}x${H}.png`,Buffer.from(shot.data,'base64'));
console.log(`== case ${K} ${W}x${H}${mobile?' coarse':' fine'} z=${Z}`);
console.log(`view [${Math.round(view0.x)},${Math.round(view0.y)},${view0.z}] -> [${Math.round(R.view.x)},${Math.round(R.view.y)},${R.view.z}] cardW=${R.cw} mid=${R.mid} stage=${R.stage.w}x${R.stage.h} cardHeights=${R.cardH.map(c=>c.id+':'+c.h).join(',')}`);
console.log(`marks=${R.marks} shown=${R.shown} painted(dataset)=${R.painted} eligible=${R.scope}`);
console.log('midpoint test (28x28 box at each edge midpoint, before any slide):');
R.midHits.forEach(m=>console.log(`  ${m.id} at [${m.at}] clear=${m.clear} cards=[${m.cards}] otherBadges=[${m.badges}]`));
console.log('badges: slide = world px from midpoint; dists = distance to each edge path');
R.badges.forEach(b=>console.log(`  at [${b.px},${b.py}] slide=${b.slide} dists=[${b.dists}] underCards=[${b.under}] shown=${b.shown}`));
console.log(`painted after closing the inspector (selection kept): ${afterClose} (before ${before})`);
console.log(`console errors: ${errs.length}${errs.length?': '+errs.join(' | '):''}`);
ws.close(); chrome.kill('SIGKILL'); process.exit(0);

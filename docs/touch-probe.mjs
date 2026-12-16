// Probe: touch floor, contrast and the zoom floor, measured rather than read off
// the stylesheet.
//
// Drives the page at a given viewport: taps a card so the NODE DETAILS panel
// opens, then reports every control in the panel and in the more menu with its
// hit box, which of them are under 44 in either dimension, and the gap between
// each vertically adjacent pair (two boxes that are individually fine can still
// overlap each other). It also reports the breadcrumb's contrast ratio, the
// selected card's ring against an unselected one, the furthest the zoom will go
// and the smallest text still painted at that zoom, and finally drags the empty
// canvas to confirm the map pans and the hint says so.
//
// Usage: node docs/touch-probe.mjs <width> <height> mobile|desk [outdir]
// Serve the repo first: python3 -m http.server 4173
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const W=+process.argv[2]||390, H=+process.argv[3]||844, mobile=process.argv[4]!=='desk';
const OUT=process.argv[5]||'/tmp';
const PORT=9331+Math.floor(Math.random()*40);
const chrome=spawn('google-chrome',['--headless=new',`--remote-debugging-port=${PORT}`,'--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--user-data-dir=/tmp/chrome-tf-'+Date.now(),'about:blank'],{stdio:'ignore'});
let ws; for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);const j=await r.json();if(j.webSocketDebuggerUrl){ws=new WebSocket(j.webSocketDebuggerUrl);break}}catch{}await sleep(250)}
await new Promise(r=>ws.addEventListener('open',r));
let id=0; const pend=new Map(); const errs=[];
ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value||a.description).join(' '));
  if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text);
  if(m.id&&pend.has(m.id)){const {res,rej}=pend.get(m.id);pend.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result)}});
const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}))});
const {targetId}=await send('Target.createTarget',{url:'about:blank'});
const {sessionId:S}=await send('Target.attachToTarget',{targetId,flatten:true});
await send('Page.enable',{},S); await send('Runtime.enable',{},S);
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true},S);
  if(r.exceptionDetails){console.error('PAGE ERROR:',r.exceptionDetails.text,(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||'').split('\n')[0]);return undefined}
  return r.result.value};
await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile},S);
await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5},S);
await send('Page.navigate',{url:'http://127.0.0.1:4173/'},S); await sleep(1200);
await ev("localStorage.removeItem('orbit.graph.v1')"); await send('Page.reload',{},S); await sleep(1300);
await ev(`(()=>{Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};return 1})()`);

const HELP=`(()=>{
  const rgb=s=>{const m=/rgba?\\(([^)]+)\\)/.exec(s);if(!m)return null;const p=m[1].split(',').map(x=>parseFloat(x));return {r:p[0],g:p[1],b:p[2],a:p[3]===undefined?1:p[3]}};
  const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
  const blend=(f,b)=>({r:f.r*f.a+b.r*(1-f.a),g:f.g*f.a+b.g*(1-f.a),b:f.b*f.a+b.b*(1-f.a),a:1});
  const ratio=(c1,c2)=>{const l1=lum(c1),l2=lum(c2);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05))).toFixed(2)};
  const bgOf=el=>{let e=el;const stack=[];while(e&&e!==document.documentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c&&c.a>0)stack.push(c);e=e.parentElement}
    let out={r:247,g:244,b:236,a:1};for(let i=stack.length-1;i>=0;i--)out=blend(stack[i],out);return out};
  window.__h={rgb,lum,ratio,bgOf};
  const r=e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom),right:Math.round(b.right)}};
  const name=e=>{const t=(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\\s+/).join('.'):'');
    const lab=e.closest('.details')?[...e.closest('.details').querySelectorAll('label')].find(l=>l.htmlFor===e.id||l.contains(e)):null;
    return (lab?lab.textContent.trim()+' ':'')+e.tagName.toLowerCase()+(t||'')};
  const controls=sel=>[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length).map(e=>({n:name(e),rect:r(e),fs:getComputedStyle(e).fontSize}));
  const under=list=>list.filter(c=>c.rect.w<44||c.rect.h<44);
  const gaps=list=>{const out=[];const s=[...list].sort((a,b)=>a.rect.y-b.rect.y);
    for(let i=1;i<s.length;i++){const a=s[i-1].rect,b=s[i].rect;
      if(a.right>b.x&&b.right>a.x)out.push({pair:s[i-1].n+' / '+s[i].n,gap:b.y-a.bottom});}
    return out};
  window.__h={rgb,lum,ratio,bgOf,r,name,controls,under,gaps};return 1;
})()`;

// 1. drive a tap on a node, then measure the inspector
const before=JSON.parse(await ev(`(()=>{const g=window.Orbit.getState();return JSON.stringify({view:g.view,selected:g.selected,panelOpen:document.querySelector('#inspector').classList.contains('open'),panhintVisible:!![...document.querySelectorAll('.panhint')].filter(e=>e.getClientRects().length).length,legendVisible:!![...document.querySelectorAll('.left')].filter(e=>e.getClientRects().length).length})})()`));
await ev(`(()=>{const el=document.querySelector('.node[data-id="n3"]');const b=el.getBoundingClientRect();
 el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));
 window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));return 1})()`);
await sleep(500);
const after=JSON.parse(await ev(`(()=>{const g=window.Orbit.getState();return JSON.stringify({view:g.view,selected:g.selected,panelOpen:document.querySelector('#inspector').classList.contains('open'),badges:document.querySelectorAll('#edgeWorld .edge-badge').length,scope:document.querySelector('#edgeWorld').dataset.scope})})()`));
const insp=JSON.parse(await ev(`${HELP};(()=>{const c=__h.controls('#inspector button, #inspector input, #inspector select, #inspector textarea');return JSON.stringify({controls:c,under:__h.under(c).map(x=>x.n+' '+x.rect.w+'x'+x.rect.h),gaps:__h.gaps(c),panel:{scrollH:document.querySelector('#inspector').scrollHeight,clientH:document.querySelector('#inspector').clientHeight}})})()`));
// 2. the more menu
await ev("(()=>{const b=document.querySelector('#moreBtn');b.click();return 1})()"); await sleep(250);
const menu=JSON.parse(await ev(`${HELP};(()=>{const c=__h.controls('#moreMenu button');return JSON.stringify({controls:c,under:__h.under(c).map(x=>x.n+' '+x.rect.w+'x'+x.rect.h),gaps:__h.gaps(c)})})()`));
await ev("document.body.click()");
// 3. text and non-text contrast
const contrast=JSON.parse(await ev(`${HELP};(()=>{
  const crumb=document.querySelector('.crumb');
  const cs=getComputedStyle(crumb);
  const stage=document.querySelector('#stage');
  const node=document.querySelector('.node[data-id="n3"]');
  const ncs=getComputedStyle(node);
  const sel=node.classList.contains('selected');
  const edge=document.querySelector('.edge');
  const ecs=edge?getComputedStyle(edge):null;
  return JSON.stringify({
    crumb:{color:cs.color,bg:__h.rgb(getComputedStyle(crumb).backgroundColor),ratio:__h.ratio(__h.rgb(cs.color),__h.rgb(getComputedStyle(crumb).backgroundColor)),fs:cs.fontSize},
    node:{border:ncs.borderColor,borderW:ncs.borderWidth,outline:ncs.outlineStyle+' '+ncs.outlineWidth,shadow:ncs.boxShadow,selected:sel,
      borderVsStage:__h.ratio(__h.rgb(ncs.borderColor),__h.bgOf(stage)),
      fillVsStage:__h.ratio(__h.rgb(ncs.backgroundColor),__h.bgOf(stage))},
    unselectedNode:(()=>{const u=[...document.querySelectorAll('.node')].find(n=>!n.classList.contains('selected'));const c=getComputedStyle(u);
      return {border:c.borderColor,borderW:c.borderWidth,outline:c.outlineStyle+' '+c.outlineWidth,shadow:c.boxShadow}})(),
    edge:ecs?{stroke:ecs.stroke,opacity:ecs.opacity,vsStage:__h.ratio(__h.rgb(ecs.stroke),__h.bgOf(stage))}:null,
    groupLabel:(()=>{const g=document.querySelector('.group-box span');if(!g)return null;const c=getComputedStyle(g);return {color:c.color,vsStage:__h.ratio(__h.rgb(c.color),__h.bgOf(stage)),fs:c.fontSize}})()
  })})()`));
// 4. how far out the zoom goes, and what the card type renders at
const zoomTest=JSON.parse(await ev(`(()=>{
  const out=[];
  for(let i=0;i<14;i++){document.querySelector('#zoomOut').click();}
  const z=window.Orbit.getState().view.z;
  const g=window.Orbit.getState();
  const vis=[];
  document.querySelectorAll('#world *,#edgeWorld text').forEach(e=>{
    if(!e.getClientRects().length)return;
    const txt=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('').trim();
    if(!txt)return;
    const fs=parseFloat(getComputedStyle(e).fontSize);
    if(!fs)return;
    vis.push({t:txt.slice(0,14),px:+(fs*z).toFixed(2)});
  });
  vis.sort((a,b)=>a.px-b.px);
  return JSON.stringify({minZ:+z.toFixed(3),smallest:vis.slice(0,4),count:vis.length,zoomText:document.querySelector('#zoomText').textContent});
})()`));
await send('Page.reload',{},S); await sleep(1200);
await ev(`(()=>{Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};return 1})()`);
// 5. driven pass: can a newcomer see the graph pans? drag on empty canvas
const drive=JSON.parse(await ev(`(async()=>{
  const st=document.querySelector('#stage');const b=st.getBoundingClientRect();
  const g0=window.Orbit.getState().view;
  st.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:b.x+b.width*0.5,clientY:b.y+b.height*0.75,pointerId:2}));
  window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:b.x+b.width*0.5-60,clientY:b.y+b.height*0.75-40,pointerId:2}));
  window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:b.x+b.width*0.5-60,clientY:b.y+b.height*0.75-40,pointerId:2}));
  await new Promise(r=>setTimeout(r,250));
  const g1=window.Orbit.getState().view;
  const hint=[...document.querySelectorAll('.panhint')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim());
  return JSON.stringify({moved:[Math.round(g1.x-g0.x),Math.round(g1.y-g0.y)],panHint:hint});
})()`));
await ev(`(()=>{const el=document.querySelector('.node[data-id="n3"]');if(!el)return 0;const b=el.getBoundingClientRect();
 el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));
 window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:b.x+b.width/2,clientY:b.y+b.height/2,pointerId:1}));return 1})()`); await sleep(500);
const shot=await send('Page.captureScreenshot',{format:'png'},S);
fs.writeFileSync(`${OUT}/touch-${W}x${H}.png`,Buffer.from(shot.data,'base64'));
// panel scrolled to the bottom: nothing clipped, close still reachable
await ev(`(()=>{const el=document.querySelector('#inspector');if(el)el.scrollTop=el.scrollHeight;return 1})()`); await sleep(300);
const bottom=await ev(`(()=>{const el=document.querySelector('#inspector');const x=document.querySelector('#closeInspect').getBoundingClientRect();const d=document.querySelector('#deleteNode').getBoundingClientRect();return JSON.stringify({scrollTop:Math.round(el.scrollTop),closeY:Math.round(x.y),closeVisible:x.top>=0&&x.bottom<=innerHeight,deleteBottom:Math.round(d.bottom),deleteVisible:d.bottom<=innerHeight})})()`);
const shot2=await send('Page.captureScreenshot',{format:'png'},S);
fs.writeFileSync(`${OUT}/touch-${W}x${H}-scrolled.png`,Buffer.from(shot2.data,'base64'));
console.log('scrolled state:',bottom);
console.log(`== touch/contrast ${W}x${H}${mobile?' coarse':' fine'}`);
console.log('before tap:',JSON.stringify(before));
console.log('after tap: ',JSON.stringify(after));
console.log('INSPECTOR controls (name w x h, in document order):');
insp.controls.forEach(c=>console.log(`  ${(c.rect.w+'x'+c.rect.h).padEnd(9)} ${c.n}`));
console.log(`  under 44: ${insp.under.length} -> ${JSON.stringify(insp.under)}`);
console.log(`  gaps between vertically adjacent controls: ${JSON.stringify(insp.gaps)}`);
console.log(`  panel scrollHeight=${insp.panel.scrollH} clientHeight=${insp.panel.clientH} scrolls=${insp.panel.scrollH>insp.panel.clientH}`);
console.log('MORE MENU:');
menu.controls.forEach(c=>console.log(`  ${(c.rect.w+'x'+c.rect.h).padEnd(9)} ${c.n}`));
console.log(`  under 44: ${menu.under.length} -> ${JSON.stringify(menu.under)}  gaps: ${JSON.stringify(menu.gaps)}`);
console.log('CONTRAST:',JSON.stringify(contrast,null,1));
console.log('ZOOM OUT LIMIT:',JSON.stringify(zoomTest));
console.log('DRIVEN PAN:',JSON.stringify(drive));
console.log(`console errors: ${errs.length}${errs.length?': '+errs.join(' | '):''}`);
ws.close(); chrome.kill('SIGKILL'); process.exit(0);

(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],KEY='orbit.graph.v1';
const demo={name:'Launch System',view:{x:110,y:75,z:.85},nodes:[['n1','project','Public launch','Ship the first stable release and open it to the world.','doing',52,75,150],['n2','task','Product narrative','Write the one clear story that holds every surface together.','done',100,438,44],['n3','task','Build core flows','Finish onboarding, workspace, and share experience.','doing',68,438,275],['n4','milestone','Private beta','Twenty invited teams complete a real project.','todo',20,813,106],['n5','task','Polish interactions','Motion, shortcuts, touch targets, and empty states.','todo',35,813,344],['n6','note','Launch principle','Clarity compounds. Cut anything that makes the map harder to read.','todo',0,75,488],['n7','task','Publish release','Release notes, demo, docs, and announcement.','blocked',10,1188,219]].map(a=>({id:a[0],type:a[1],title:a[2],desc:a[3],status:a[4],progress:a[5],x:a[6],y:a[7],due:''})),edges:[['n1','n2','contains'],['n1','n3','contains'],['n2','n4','unlocks'],['n3','n4','unlocks'],['n3','n5','feeds'],['n4','n7','blocks'],['n5','n7','blocks']].map((a,i)=>({id:'e'+i,from:a[0],to:a[1],label:a[2]})),groups:[{id:'g1',title:'FOUNDATION',x:400,y:0,w:325,h:450}],selected:'n3'};
let S,D=null,P=null,connecting=false,from=null,hoverId=null,panelClosed=false,moved=false,timer,cryptoKey=null,cryptoSalt=null,cryptoMode='unlock',history=[],future=[],inputSnapshot=null,restored=false;const clone=x=>JSON.parse(JSON.stringify(x)),node=id=>S.nodes.find(n=>n.id===id),esc=x=>String(x||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),sn=s=>({todo:'To do',doing:'In progress',done:'Done',blocked:'Blocked'}[s]);
function snapshot(){return JSON.stringify(S)}
function updateHistory(){let u=$('#undoBtn'),r=$('#redoBtn');if(u)u.disabled=!history.length;if(r)r.disabled=!future.length}
function checkpoint(raw=snapshot()){if(history.at(-1)!==raw)history.push(raw);if(history.length>50)history.shift();future=[];updateHistory()}
function restore(raw){S=JSON.parse(raw);render();dirty();updateHistory()}
function undo(){if(!history.length)return;future.push(snapshot());restore(history.pop());toast('Undid last change')}
function redo(){if(!future.length)return;history.push(snapshot());restore(future.pop());toast('Redid change')}
function reaches(start,target,seen=new Set()){if(start===target)return true;if(seen.has(start))return false;seen.add(start);return S.edges.filter(e=>e.from===start).some(e=>reaches(e.to,target,seen))}
function validMap(x){return x&&typeof x==='object'&&typeof x.name==='string'&&x.name.length<=120&&x.view&&Number.isFinite(+x.view.x)&&Number.isFinite(+x.view.y)&&Number.isFinite(+x.view.z)&&Array.isArray(x.nodes)&&x.nodes.length<=2000&&Array.isArray(x.edges)&&x.edges.length<=5000&&x.nodes.every(n=>n&&typeof n.id==='string'&&n.id.length<=80&&['task','project','milestone','note'].includes(n.type)&&typeof n.title==='string'&&n.title.length<=240&&typeof n.desc==='string'&&n.desc.length<=5000&&['todo','doing','done','blocked'].includes(n.status)&&Number.isFinite(+n.progress)&&Number.isFinite(+n.x)&&Number.isFinite(+n.y))}
const enc=new TextEncoder(),dec=new TextDecoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(pass,salt){let base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(value,key,salt=cryptoSalt){let iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(value)));return {orbitEncrypted:1,kdf:'PBKDF2-SHA-256',iterations:310000,cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),data:b64(data)}}
async function openEnvelope(x,key){let raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(x.iv)},key,unb64(x.data));return JSON.parse(dec.decode(raw))}
async function load(){let raw=localStorage.getItem(KEY);if(!raw){S=clone(demo);return}try{let x=JSON.parse(raw);if(x.orbitEncrypted===1){cryptoSalt=unb64(x.salt);S=null;showCrypto('unlock');return}S=validMap(x)?x:clone(demo);restored=!!validMap(x)}catch{S=clone(demo)}}
async function persist(){try{let value=cryptoKey?await seal(S,cryptoKey):S;localStorage.setItem(KEY,JSON.stringify(value));$('#saveState').textContent=cryptoKey?'Encrypted locally':'Saved locally'}catch{$('#saveState').textContent='Save failed';toast('Browser storage is full')}}
function dirty(){$('#saveState').textContent='Saving…';clearTimeout(timer);timer=setTimeout(persist,180)}
function showCrypto(mode){cryptoMode=mode;let create=mode==='create';$('#cryptoGate').hidden=false;$('#cryptoTitle').textContent=create?'Encrypt this project':'Unlock Orbit';$('#cryptoCopy').textContent=create?'Set a passphrase to encrypt browser storage and future exports. It cannot be recovered.':'Your project is encrypted in this browser. Enter the passphrase to unlock it.';$('#confirmWrap').hidden=!create;$('#passphraseConfirm').required=create;$('#cryptoSubmit').textContent=create?'Enable encryption':'Unlock project';$('#cryptoCancel').hidden=!create;$('#cryptoError').textContent='';$('#cryptoForm').reset();setTimeout(()=>$('#passphrase').focus(),20)}
async function submitCrypto(e){e.preventDefault();let pass=$('#passphrase').value,err=$('#cryptoError');err.textContent='';if(pass.length<10)return err.textContent='Use at least 10 characters.';$('#cryptoSubmit').disabled=true;try{if(cryptoMode==='create'){if(pass!==$('#passphraseConfirm').value)throw Error('Passphrases do not match.');cryptoSalt=crypto.getRandomValues(new Uint8Array(16));cryptoKey=await derive(pass,cryptoSalt);await persist();$('#securityBtn').classList.add('secure');$('#securityBtn').textContent='◆ Encrypted';toast('Encryption enabled')}else{let x=JSON.parse(localStorage.getItem(KEY)),key=await derive(pass,cryptoSalt),value=await openEnvelope(x,key);if(!validMap(value))throw Error('Encrypted project is invalid.');cryptoKey=key;S=value;$('#securityBtn').classList.add('secure');$('#securityBtn').textContent='◆ Encrypted';render();toast('Project unlocked')}$('#cryptoGate').hidden=true;$('#passphrase').value='';$('#passphraseConfirm').value=''}catch(x){err.textContent=x.message==='Passphrases do not match.'?x.message:'Could not unlock. Check the passphrase.'}finally{$('#cryptoSubmit').disabled=false}}
async function encryptedExport(){if(!cryptoKey)return showCrypto('create');let out=await seal(S,cryptoKey),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));a.download='orbit-project.encrypted.orbit';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Encrypted map exported')}
function view(){let t=`translate(${S.view.x}px,${S.view.y}px) scale(${S.view.z})`,a=`translate(${S.view.x},${S.view.y}) scale(${S.view.z})`;$('#world').style.transform=t;$('#edgeWorld').setAttribute('transform',a);$('#zoomText').textContent=Math.round(S.view.z*100)+'%';dedupeLabels();overflowHints()}
function nodes(){let w=$('#world');w.innerHTML='';(S.groups||[]).forEach(g=>{let x=document.createElement('div');x.className='group-box';x.style.cssText=`left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px`;x.innerHTML=`<span>${esc(g.title)}</span>`;w.append(x)});S.nodes.forEach(n=>{let x=document.createElement('div');x.className=`node ${n.type}${S.selected===n.id?' selected':''}`;x.dataset.id=n.id;x.dataset.status=n.status;x.style.cssText=`left:${n.x}px;top:${n.y}px`;x.innerHTML=`<div class=node-top></div><div class="port in"></div><div class="port out"></div><div class=node-body><div class=node-meta><span><i class=status-dot></i>${sn(n.status)}</span><span>${n.type}</span></div><h3>${esc(n.title)}</h3><p>${esc(n.desc)}</p><div class=node-foot><div class=tinybar><i style="width:${n.progress}%"></i></div><span>${n.progress}%</span></div></div>`;x.onpointerdown=e=>downNode(e,n);x.onpointerenter=()=>{if(hoverId!==n.id){hoverId=n.id;edges()}};x.onpointerleave=()=>{if(hoverId===n.id){hoverId=null;edges()}};w.append(x)})}
const cardW=()=>{const el=document.querySelector('.node');return el?el.offsetWidth:196};
function edges(){
  let o='',skipped=0,eligible=0;
  const pr=document.querySelector('.node .port.out'),mid=pr?pr.offsetTop+6:47;
  const cards=S.nodes.map(n=>{const el=document.querySelector(`.node[data-id="${CSS.escape(n.id)}"]`);
    return {x:n.x,y:n.y,w:el?el.offsetWidth:196,h:el?el.offsetHeight:99}});
  const gLabels=[...document.querySelectorAll('.group-box')].map(gb=>{const sp=gb.querySelector('span');
    return sp?{x:gb.offsetLeft+sp.offsetLeft,y:gb.offsetTop+sp.offsetTop,w:sp.offsetWidth,h:sp.offsetHeight}:null}).filter(Boolean);
  const placed=[];
  const over=(r,q)=>r.x<q.x+q.w&&r.x+r.w>q.x&&r.y<q.y+q.h&&r.y+r.h>q.y;
  const st0=$('#stage'),sr0=st0.getBoundingClientRect(),v0=S.view;
  const vx0=-v0.x/v0.z,vy0=-v0.y/v0.z,vx1=(sr0.width-v0.x)/v0.z,vy1=(sr0.height-v0.y)/v0.z;
  const inView=r=>r.x>=vx0+2&&r.y>=vy0+2&&r.x+r.w<=vx1-2&&r.y+r.h<=vy1-2;
  const cost=r=>{let a=inView(r)?0:Infinity;
    const add=q=>{if(!over(r,q))return;const w=Math.min(r.x+r.w,q.x+q.w)-Math.max(r.x,q.x),h=Math.min(r.y+r.h,q.y+q.h)-Math.max(r.y,q.y);a+=Math.max(0,w)*Math.max(0,h)};
    cards.forEach(add);gLabels.forEach(add);placed.forEach(add);return a};
  S.edges.forEach(e=>{
    let a=node(e.from),b=node(e.to);if(!a||!b)return;
    const cw=cardW();let x1=a.x+cw,y1=a.y+mid,x2=b.x,y2=b.y+mid,d=Math.max(55,Math.abs(x2-x1)*.45);
    const c1x=x1+d,c2x=x2-d;
    const at=t=>{const u=1-t;return [u*u*u*x1+3*u*u*t*c1x+3*u*t*t*c2x+t*t*t*x2,u*u*u*y1+3*u*t*t*y2+3*u*u*t*y1+t*t*t*y2]};
    const w=28,h=28;
    const ts=[];for(let k=0;k<=20;k++){const d=k/20*0.42;if(k===0)ts.push(.5);else{ts.push(.5-d,.5+d)}}
    let pick=null;
    const [mx,my]=at(.5);
    for(const t of ts){
      if(t<.06||t>.94)continue;
      const [px,py]=at(t),r={x:px-w/2,y:py-h/2,w,h};
      if(cost(r)===0){pick={px,py,r,d:Math.round(Math.hypot(px-mx,py-my))};break}
    }

    o+=`<path class="edge ${S.selected===a.id||S.selected===b.id?'active':''}" d="M${x1},${y1} C${c1x},${y1} ${c2x},${y2} ${x2},${y2}"/>`;
    const focus=S.selected||hoverId;
    if(focus&&(e.from===focus||e.to===focus)){
      const o2=node(e.from===focus?e.to:e.from),oh=o2?document.querySelector(`.node[data-id="${CSS.escape(o2.id)}"]`):null;
      const ob=oh?oh.getBoundingClientRect():null;
      if(ob&&ob.right>sr0.left&&ob.left<sr0.right&&ob.bottom>sr0.top&&ob.top<sr0.bottom){
        eligible++;
        if(pick){placed.push(pick.r);o+=`<g class="edge-badge" data-slide="${pick.d||0}" transform="translate(${pick.px},${pick.py})"><rect x="-12" y="-12" width="24" height="24"/><circle r="3.5"/></g>`}
      }
    }
    else skipped++;
  });
  $('#edgeWorld').innerHTML=o;
  $('#edgeWorld').dataset.scope=eligible;
}
function removeEdge(id){checkpoint();S.edges=S.edges.filter(e=>e.id!==id);render();dirty();toast('Connection removed')}
function inspect(){let n=node(S.selected);$('#inspector').classList.toggle('open',!!n&&!panelClosed);$('.emptyInspector').hidden=!!n;$('.details').hidden=!n;if(!n)return;$('#nodeTitle').value=n.title;$('#nodeDesc').value=n.desc;$('#nodeType').value=n.type;$('#nodeStatus').value=n.status;$('#nodeDue').value=n.due||'';$('#nodeProgress').value=n.progress;$('#nodeProgressOut').textContent=n.progress+'%';let es=S.edges.filter(e=>e.from===n.id||e.to===n.id);$('#connectionList').innerHTML=es.length?es.map(e=>`<div class=connection-item><span>${e.from===n.id?'→':'←'} ${esc(node(e.from===n.id?e.to:e.from)?.title)} · ${esc(e.label)}</span><button data-remove-edge="${esc(e.id)}" title="Remove connection">×</button></div>`).join(''):'<div class=connection-item>No connections yet</div>'}
function meta(){let c={todo:0,doing:0,done:0};S.nodes.forEach(n=>c[n.status]=(c[n.status]||0)+1);$('#todoCount').textContent=c.todo;$('#doingCount').textContent=c.doing;$('#doneCount').textContent=c.done;let n=S.nodes.filter(n=>n.type!=='note'),p=n.length?Math.round(n.reduce((a,x)=>a+x.progress,0)/n.length):0;$('#progressText').textContent=p+'%';$('#progressBar').style.width=p+'%';$('#projectName').textContent=S.name;$('.crumb strong').textContent=S.name;$('#listRows').innerHTML=S.nodes.map(n=>`<div class=list-row data-id=${n.id}><div>${esc(n.title)}<small>${esc(n.desc)}</small></div><span>${sn(n.status)}</span><span>${n.type}</span></div>`).join('');$$('.list-row').forEach(r=>r.onclick=()=>{select(r.dataset.id);mode('map');focusView(node(r.dataset.id))})}
function mini(){let c=$('#mini'),q=c.getContext('2d');q.clearRect(0,0,180,110);q.fillStyle='#faf8f1';q.fillRect(0,0,180,110);if(!S.nodes.length)return;let X=S.nodes.map(n=>n.x),Y=S.nodes.map(n=>n.y),ax=Math.min(...X)-40,ay=Math.min(...Y)-30,bx=Math.max(...X)+cardW()+44,by=Math.max(...Y)+120,z=Math.min(170/(bx-ax),95/(by-ay));q.lineWidth=1;q.strokeStyle='rgba(33,104,143,.4)';S.edges.forEach(e=>{let a=node(e.from),b=node(e.to);q.beginPath();q.moveTo(5+(a.x-ax)*z,10+(a.y-ay)*z);q.lineTo(5+(b.x-ax)*z,10+(b.y-ay)*z);q.stroke()});S.nodes.forEach(n=>{q.fillStyle=n.id===S.selected?'#d34f3e':n.type==='project'?'#142d40':'#9fb0ba';q.fillRect(5+(n.x-ax)*z,10+(n.y-ay)*z,Math.max(5,cardW()*z),Math.max(3,94*z))});const st=$('#stage'),vx0=-S.view.x/S.view.z,vy0=-S.view.y/S.view.z,vw=st.clientWidth/S.view.z,vh=st.clientHeight/S.view.z;q.save();q.setLineDash([3,2]);q.lineWidth=1.5;q.strokeStyle='#142d40';q.strokeRect(5+(vx0-ax)*z,10+(vy0-ay)*z,vw*z,vh*z);q.restore()}
function render(){nodes();edges();inspect();meta();view();mini();updateHistory();$$('[data-remove-edge]').forEach(b=>b.onclick=()=>removeEdge(b.dataset.removeEdge))}function focusView(n){
  if(!n)return;
  const st=$('#stage'),sr=st.getBoundingClientRect(),pad=24;
  const ids=new Set([n.id]);
  S.edges.forEach(e=>{if(e.from===n.id)ids.add(e.to);if(e.to===n.id)ids.add(e.from)});
  const els=[...ids].map(id=>document.querySelector(`.node[data-id="${CSS.escape(id)}"]`)).filter(Boolean);
  if(!els.length)return;
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  els.forEach(el=>{const q=el.getBoundingClientRect();l=Math.min(l,q.left);t=Math.min(t,q.top);r=Math.max(r,q.right);b=Math.max(b,q.bottom)});
  const fits=(r-l)<=sr.width-pad*2&&(b-t)<=sr.height-pad*2;
  let dx=0,dy=0;
  if(fits){
    if(l<sr.left+pad)dx=sr.left+pad-l;
    else if(r>sr.right-pad)dx=sr.right-pad-r;
    if(t<sr.top+pad)dy=sr.top+pad-t;
    else if(b>sr.bottom-pad)dy=sr.bottom-pad-b;
  }else{
    const el2=document.querySelector(`.node[data-id="${CSS.escape(n.id)}"]`),q=el2.getBoundingClientRect();
    const cx=(q.left+q.right)/2,cy=(q.top+q.bottom)/2;
    let nx=0,ny=0,cnt=0;
    els.forEach(e2=>{if(e2===el2)return;const b2=e2.getBoundingClientRect();nx+=(b2.left+b2.right)/2;ny+=(b2.top+b2.bottom)/2;cnt++});
    if(cnt){nx/=cnt;ny/=cnt}
    const biasX=cnt&&Math.abs(nx-cx)>q.width*0.15,biasY=cnt&&Math.abs(ny-cy)>q.height*0.15;
    const tx=biasX?((nx>cx?sr.left+pad:sr.right-pad-q.width)+q.width/2):(sr.left+sr.width/2);
    const ty=biasY?((ny>cy?sr.top+pad:sr.bottom-pad-q.height)+q.height/2):(sr.top+sr.height/2);
    dx=tx-cx;dy=ty-cy;
  }
  if(Math.abs(dx)<0.5&&Math.abs(dy)<0.5)return;
  S.view.x+=dx;S.view.y+=dy;view();edges();view();dirty();
}
function select(id){panelClosed=false;S.selected=id;render();dirty()}function toast(s,action){let x=$('#toast');x.innerHTML='';let sp=document.createElement('span');sp.textContent=s;x.append(sp);if(action){let b=document.createElement('button');b.type='button';b.className='toast-act';b.textContent=action.label;b.onclick=ev=>{ev.stopPropagation();x.classList.remove('show');action.fn()};x.append(b)}x.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>x.classList.remove('show'),action?4000:1300)}
function downNode(e,n){e.stopPropagation();if(connecting){if(!from){from=n.id;select(n.id);toast('Now choose a destination node')}else if(from!==n.id){if(reaches(n.id,from)){from=null;connecting=false;$('#connectMode').classList.remove('active');return toast('That link would create a dependency loop')}checkpoint();S.edges.push({id:'e'+Date.now(),from,to:n.id,label:'depends'});from=null;connecting=false;$('#connectMode').classList.remove('active');select(n.id);toast('Connection created')}return}select(n.id);checkpoint();D={id:n.id,sx:e.clientX,sy:e.clientY,x:n.x,y:n.y,slop:matchMedia('(pointer: coarse)').matches?10:4};moved=false;e.currentTarget.setPointerCapture(e.pointerId)}
function add(type,x,y){checkpoint();let id='n'+Date.now();S.nodes.push({id,type,title:'New '+type,desc:'Add a useful description.',status:'todo',progress:0,x:x??(-S.view.x+innerWidth/2)/S.view.z,y:y??(-S.view.y+innerHeight/2)/S.view.z,due:''});select(id);setTimeout(()=>$('#nodeTitle').select(),30)}
function dedupeLabels(){
  const ov=(a,b)=>a.right>b.left+0.5&&a.left<b.right-0.5&&a.bottom>b.top+0.5&&a.top<b.bottom-0.5;
  const st=$('#stage'),sr=st.getBoundingClientRect();
  const cardR=[...document.querySelectorAll('.node')].map(e=>e.getBoundingClientRect());
  const groupR=[...document.querySelectorAll('.group-box span')].map(e=>e.getBoundingClientRect());
  const chromeR=[...document.querySelectorAll('.crumb,.stats,#overflowHints,.zoom,#mobileAdd,.minimap,.help,.panhint')]
    .filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
  const inView=r=>r.left>=sr.left-0.5&&r.right<=sr.right+0.5&&r.top>=sr.top-0.5&&r.bottom<=sr.bottom+0.5;
  const marks=[...document.querySelectorAll('#edgeWorld .edge-badge')],kept=[];
  marks.forEach(m=>{
    const r=m.getBoundingClientRect();
    if(inView(r)&&!chromeR.some(c=>ov(r,c))&&!cardR.some(c=>ov(r,c))&&!groupR.some(g=>ov(r,g))&&!kept.some(k=>ov(r,k)))kept.push(r);
  });
  const scopeCount=+($('#edgeWorld').dataset.scope||0);
  const all=scopeCount>0&&kept.length===marks.length&&marks.length===scopeCount;
  marks.forEach(m=>{m.style.display=all?'':'none'});
  const w=$('#edgeWorld');if(w)w.dataset.painted=all?marks.length:0;
  document.querySelectorAll('.group-box span').forEach(sp=>{
    const r=sp.getBoundingClientRect();
    sp.style.visibility=inView(r)?'':'hidden';
  });
}
function overflowHints(){
  const st=$('#stage'),hints=$('#overflowHints'),fades=$('#overflowFades'),pad=6;
  if(!st||!hints||!fades||!S||!S.view)return;
  const sr=st.getBoundingClientRect(),v=S.view,z=v.z,count={left:0,right:0,top:0,bottom:0},mapMode=!$('#mapView').hidden;
  $$('.node').forEach(el=>{
    const l=el.offsetLeft*z+v.x,r=l+el.offsetWidth*z,t=el.offsetTop*z+v.y,b=t+el.offsetHeight*z;
    if(r>sr.width+pad)count.right++;if(l<-pad)count.left++;
    if(b>sr.height+pad)count.bottom++;if(t<-pad)count.top++;
  });
  ['left','right','top','bottom'].forEach(d=>{
    const chip=hints.querySelector(`.hint[data-dir="${d}"]`),fade=fades.querySelector(`.fade[data-dir="${d}"]`),c=count[d];
    chip.hidden=!c;fade.hidden=!c||!mapMode;
    if(c){chip.querySelector('b').textContent=c;chip.setAttribute('aria-label',`${c} more card${c>1?'s':''} to the ${d}. Tap to pan the map.`)}
  });
  hints.hidden=!mapMode||!Object.values(count).some(Boolean);
}
function panTo(dir){const r=$('#stage').getBoundingClientRect(),dx=r.width*.72,dy=r.height*.72;
  if(dir==='left')S.view.x+=dx;else if(dir==='right')S.view.x-=dx;else if(dir==='top')S.view.y+=dy;else S.view.y-=dy;
  view();dirty()}
function chromeInset(edge){
  const sr=$('#stage').getBoundingClientRect();let inset=0;
  const sel=edge==='top'?'.canvas-top,#overflowHints':'.zoom,#mobileAdd,.minimap,.help,.panhint';
  $$(sel).forEach(el=>{if(!el.getClientRects().length)return;const b=el.getBoundingClientRect();inset=Math.max(inset,edge==='top'?b.bottom-sr.top:sr.bottom-b.top)});
  return inset+10;
}
const MIN_TEXT_PX=13, MAX_Z=.85;
// The floor is derived from the type actually on screen, not from a number that
// happens to match today's stylesheet: the smallest rendered text in the graph
// sets the furthest the camera may zoom out, so a label can never shrink under
// the floor because someone changed a font size or a default zoom.
function legibleZ(){
  const els=[...document.querySelectorAll('.node-meta,.node h3,.node p,.node-foot span,.edge-label,.group-box span')]
    .filter(e=>e.getClientRects().length);
  const sizes=els.map(e=>parseFloat(getComputedStyle(e).fontSize)).filter(v=>v>0);
  const min=sizes.length?Math.min(...sizes):16;
  return Math.min(1,Math.ceil(MIN_TEXT_PX/min*100)/100);
}
const LEGIBLE_Z=MIN_TEXT_PX/16;
function frameInitial(){
  if(!S||!S.nodes.length)return;
  const root=S.nodes.find(n=>n.type==='project'&&!S.edges.some(e=>e.to===n.id))||S.nodes.find(n=>!S.edges.some(e=>e.to===n.id))||S.nodes[0];
  const kids=[...new Set(S.edges.filter(e=>e.from===root.id).map(e=>e.to))].map(node).filter(Boolean);
  const el=id=>document.querySelector(`.node[data-id="${CSS.escape(id)}"]`);
  const box=list=>{
    const x0=Math.min(...list.map(n=>n.x)),y0=Math.min(...list.map(n=>n.y));
    const x1=Math.max(...list.map(n=>n.x+(el(n.id)?el(n.id).offsetWidth:196)));
    const y1=Math.max(...list.map(n=>n.y+(el(n.id)?el(n.id).offsetHeight:99)));
    return {x0,y0,bw:Math.max(1,x1-x0),bh:Math.max(1,y1-y0)};
  };
  const r=$('#stage').getBoundingClientRect(),margin=8;
  const top=chromeInset('top'),bottom=chromeInset('bottom');
  const availW=Math.max(80,r.width-margin*2),availH=Math.max(80,r.height-top-bottom);
  const chromeOf=()=>[...document.querySelectorAll('.zoom,#mobileAdd,.minimap')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
  const hits=()=>{let n=0;const ch=chromeOf();
    document.querySelectorAll('.node,.group-box span,.edge-badge').forEach(e=>{const c=e.getBoundingClientRect();
      ch.forEach(q=>{if(c.right>q.left+0.5&&c.left<q.right-0.5&&c.bottom>q.top+0.5&&c.top<q.bottom-0.5)n++})});
    return n};
  const LZ=legibleZ();
  let list=[root,...kids],b=box(list),fit=Math.min(availW/b.bw,availH/b.bh);
  if(fit<LZ){list=[root];b=box(list);fit=Math.min(availW/b.bw,availH/b.bh)}
  const zTop=Math.max(LZ,Math.min(MAX_Z,fit));
  const tries=[];for(let i=0;i<6;i++)tries.push(zTop-(zTop-LZ)*i/5);
  for(const z of tries){
    S.view.z=z;
    S.view.x=(r.width-b.bw*z)/2-b.x0*z;
    S.view.y=top+Math.max(0,(availH-b.bh*z)/2)-b.y0*z;
    view();
    for(let i=0;i<2;i++){
      const ch=chromeOf();let dx=0;
      document.querySelectorAll('.node,.group-box span,.edge-badge').forEach(e=>{const c=e.getBoundingClientRect();
        ch.forEach(q=>{if(c.right>q.left&&c.left<q.right&&c.bottom>q.top&&c.top<q.bottom)dx=Math.max(dx,c.right-q.left+8)})});
      if(!dx)break;
      const framedLeft=b.x0*S.view.z+S.view.x;
      S.view.x-=Math.min(dx,Math.max(0,framedLeft-margin));
      view();
    }
    if(!hits())break;
  }
  view();
}
function fit(){if(!S.nodes.length)return;const cw=cardW();let r=$('#stage').getBoundingClientRect(),a=Math.min(...S.nodes.map(n=>n.x)),b=Math.max(...S.nodes.map(n=>n.x+cw)),c=Math.min(...S.nodes.map(n=>n.y)),d=Math.max(...S.nodes.map(n=>n.y+100));S.view.z=Math.max(legibleZ(),Math.min(1.1,(r.width-100)/(b-a),(r.height-120)/(d-c)));S.view.x=(r.width-(b-a)*S.view.z)/2-a*S.view.z;S.view.y=(r.height-(d-c)*S.view.z)/2-c*S.view.z;view();dirty()}
function zoom(m){let r=$('#stage'),cx=r.clientWidth/2,cy=r.clientHeight/2,o=S.view.z,n=Math.max(legibleZ(),Math.min(2,o*m));S.view.x=cx-(cx-S.view.x)*n/o;S.view.y=cy-(cy-S.view.y)*n/o;S.view.z=n;view();dirty()}function mode(v){$$('.pill').forEach(b=>b.classList.toggle('active',b.dataset.view===v));$('#mapView').hidden=v!=='map';$('#listView').hidden=v!=='list';$('.minimap').hidden=v!=='map';$('.zoom').hidden=v!=='map';overflowHints()}
function bind(){$('#cryptoForm').onsubmit=submitCrypto;$('#cryptoCancel').onclick=()=>$('#cryptoGate').hidden=true;$('#securityBtn').onclick=()=>{if(cryptoKey)toast('Encrypted. Passphrase is held only for this tab.');else showCrypto('create')};let st=$('#stage');st.onpointerdown=e=>{if(e.target.closest('.node,.canvas-top,.zoom,#overflowHints'))return;S.selected=null;P={sx:e.clientX,sy:e.clientY,x:S.view.x,y:S.view.y};inspect();nodes();edges()};onpointermove=e=>{if(D){if(!moved){if(Math.hypot(e.clientX-D.sx,e.clientY-D.sy)<=D.slop)return;moved=true}let n=node(D.id);n.x=D.x+(e.clientX-D.sx)/S.view.z;n.y=D.y+(e.clientY-D.sy)/S.view.z;nodes();edges();mini();dirty()}else if(P){S.view.x=P.x+e.clientX-P.sx;S.view.y=P.y+e.clientY-P.sy;view();dirty()}};onpointerup=()=>{if(D&&!moved)focusView(node(D.id));else if(D&&moved)toast('Moved',{label:'Undo',fn:undo});D=P=null};st.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.1:.9)},{passive:false});st.ondblclick=e=>{if(!e.target.closest('.node')){let r=st.getBoundingClientRect();add('task',(e.clientX-r.left-S.view.x)/S.view.z,(e.clientY-r.top-S.view.y)/S.view.z)}};$$('[data-add]').forEach(b=>b.onclick=()=>add(b.dataset.add));$('#mobileAdd').onclick=()=>add('task');$('#fitBtn').onclick=fit;$$('#overflowHints .hint').forEach(b=>b.onclick=e=>{e.stopPropagation();panTo(b.dataset.dir)});addEventListener('resize',()=>view());$('#zoomIn').onclick=()=>zoom(1.15);$('#zoomOut').onclick=()=>zoom(.87);$('#connectMode').onclick=()=>{connecting=!connecting;from=null;$('#connectMode').classList.toggle('active',connecting);toast(connecting?'Choose the first node':'Connect mode off')};$('#groupBtn').onclick=()=>{let n=node(S.selected);if(!n)return toast('Select a node first');checkpoint();S.groups.push({id:'g'+Date.now(),title:'NEW GROUP',x:n.x-25,y:n.y-30,w:246,h:160});render();dirty()};$('#closeInspect').onclick=()=>{panelClosed=true;inspect()};$('#deleteNode').onclick=()=>{checkpoint();let id=S.selected;S.nodes=S.nodes.filter(n=>n.id!==id);S.edges=S.edges.filter(e=>e.from!==id&&e.to!==id);S.selected=null;render();dirty();toast('Node deleted')};['Title','Desc','Type','Status','Due','Progress'].forEach(k=>{let el=$('#node'+k);el.onfocus=()=>inputSnapshot=snapshot();el.onchange=()=>{if(inputSnapshot){checkpoint(inputSnapshot);inputSnapshot=null}};el.oninput=e=>{let n=node(S.selected),p=k.toLowerCase();if(!n)return;n[p]=p==='progress'?+e.target.value:e.target.value;render();dirty()}});$$('.pill').forEach(b=>b.onclick=()=>mode(b.dataset.view));$('#projectName').onclick=()=>{let n=prompt('Project name',S.name);if(n?.trim()){checkpoint();S.name=n.trim().slice(0,120);meta();dirty()}};$('#exportBtn').onclick=encryptedExport;$('#exportMenuBtn').onclick=encryptedExport;$('#moreBtn').onclick=e=>{e.stopPropagation();$('#moreMenu').hidden=!$('#moreMenu').hidden};document.onclick=()=>$('#moreMenu').hidden=true;$('#importBtn').onclick=e=>{e.stopPropagation();$('#importFile').click()};$('#importFile').onchange=async e=>{try{let f=e.target.files[0];if(!f||f.size>2*1024*1024)throw 0;let x=JSON.parse(await f.text());if(x.orbitEncrypted===1){let pass=prompt('Passphrase for this encrypted export');if(!pass)throw 0;let key=await derive(pass,unb64(x.salt));x=await openEnvelope(x,key)}if(!validMap(x))throw 0;x.view.z=Math.max(legibleZ(),Math.min(2,+x.view.z));checkpoint();S=x;render();dirty();toast('Backup restored')}catch{toast('Could not import or decrypt map')}};$('#newProject').onclick=()=>{checkpoint();S={name:'Untitled project',view:{x:100,y:100,z:1},nodes:[],edges:[],groups:[],selected:null};render();dirty()};$('#resetDemo').onclick=()=>{checkpoint();S=clone(demo);render();frameInitial();dirty()};$('#undoBtn').onclick=undo;$('#redoBtn').onclick=redo;$('#nodeSearch').oninput=e=>{let q=e.target.value.trim().toLowerCase();$$('.node').forEach(el=>{let n=node(el.dataset.id);el.classList.toggle('dim',!!q&&!`${n.title} ${n.desc} ${n.type} ${sn(n.status)}`.toLowerCase().includes(q))});if(q){let match=S.nodes.find(n=>`${n.title} ${n.desc}`.toLowerCase().includes(q));if(match){S.selected=match.id;inspect();edges()}}};onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();return e.shiftKey?redo():undo()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();return redo()}if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;let k=e.key.toLowerCase(),m={t:'task',p:'project',m:'milestone',n:'note'};if(m[k])add(m[k]);if(k==='f')fit();if(k==='c')$('#connectMode').click();if((e.key==='Delete'||e.key==='Backspace')&&S.selected)$('#deleteNode').click();if(e.key==='Escape')select(null)}}
(async()=>{await load();bind();if(S){if(innerWidth<900)S.selected=null;render();if(!restored)frameInitial()}})();window.Orbit={getState:()=>clone(S),add,reset:()=>{S=clone(demo);render()}};
})();

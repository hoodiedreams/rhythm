'use strict';
// Rhythm: a daily planner. Everything lives on the device; there is no account or server.
{
const H=60,N=window.Native||null; // Native is the iPhone bridge (reminders, storage). It is null in a browser.
/* ---------- time ---------- */
const p2=n=>String(n).padStart(2,'0'),key=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const dt=k=>{const[a,b,c]=k.split('-');return new Date(+a,b-1,+c)},add=(k,n)=>{const d=dt(k);d.setDate(d.getDate()+n);return key(d)};
const clock=()=>{const d=new Date(),m=d.getHours()*60+d.getMinutes();return d.getHours()<6?{k:add(key(d),-1),m:m+1440}:{k:key(d),m}};
const T=m=>{m=((m%1440)+1440)%1440;const h=Math.floor(m/60);return`${h%12||12}:${p2(m%60)} ${h<12?'AM':'PM'}`};
const dur=n=>n<60?n+' min':(n%60?Math.floor(n/60)+' hr '+n%60+' min':n/60+' hr');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const $=i=>document.getElementById(i),fmt=(k,o)=>dt(k).toLocaleDateString('en-US',o);
/* ---------- planner ----------
A block: {id, t: title, c: 'body'|'work'|'music'|'calm', step: first small step, days: [0-6, 0 is Sunday], len: minutes,
 when: 'morning' (in order after waking) | 'flex' (first gap between from and to) | 'set' (starts at `at`),
 min: shortest useful length, hard: never outside from-to, prep: {t, len} before a set block, sub: small note,
 alt: 'YYYY-MM-DD' runs every other week counted from that date, always: also on days off, count: show in weekly counts}
Times are minutes after midnight and go past 1440 for the small hours of the same day. */
const S={days:{},items:{},meta:{}};let typed=false;const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const U=()=>S.meta.setup||{wake:480,bed:1440,blocks:[]},BL=()=>U().blocks||[],blk=id=>BL().find(b=>b.id===id);
const dayOn=(b,k)=>b.days.includes(dt(k).getDay())&&(!b.alt||Math.round((dt(k)-dt(b.alt))/864e5)%14===0);
const opt=k=>{const d=S.days[k]?.ov||{};return{mode:d.mode||'normal',note:d.note||'',bed:d.bed??U().bed,b:d.b||{}}};
const use=(b,k,o)=>{const v=o.b[b.id]||{};return(v.on??(dayOn(b,k)&&(o.mode==='normal'||b.always)))?{...b,at:v.at??b.at,len:v.len??b.len}:null};
function plan(k){
 const o=opt(k),w=dt(k).getDay(),bed=o.bed,out=[],missed=[],bl=BL().map(b=>use(b,k,o)).filter(Boolean),set=bl.filter(b=>b.when==='set');
 const todo=Object.entries(S.items).filter(([,v])=>v.kind==='todo'&&v.day===k).map(([id,v])=>({id,...v})),ev=S.days[k]?.ev||[];
 // an early appointment pulls the wake-up time earlier; a late night pushes it later so sleep stays near 8 hours
 const early=Math.min(...[...ev,...todo.filter(v=>v.fixed)].map(v=>v.s-H),...set.map(b=>b.at-(b.prep?.len||0)-30),1e4);
 const wake=Math.min(early,Math.max(U().wake,opt(add(k,-1)).bed-960));
 const push=(id,s,len,x)=>out.push({id,s,e:s+len,...x}),X=b=>({t:b.t,c:b.c,sub:b.sub});
 const gaps=()=>{let c=wake;const g=[];for(const b of [...out].sort((a,b)=>a.s-b.s)){if(b.s>c)g.push([c,b.s]);c=Math.max(c,b.e)}if(c<bed)g.push([c,bed]);return g};
 let floor=wake;
 const put=(id,len,a,z,hard,min,x)=>{for(const[l,lo,hi]of[[len,a,z],...(min?[[min,a,z]]:[]),...(hard?[]:[[len,floor,1e4]]),...(min&&!hard?[[min,floor,1e4]]:[])])
  for(const[g,h]of gaps()){const s=Math.max(g,lo),e=Math.min(h,hi);if(e-s>=l){const n=l===len?len:Math.min(len,Math.floor((e-s)/5)*5);push(id,s,n,x);return s+n}}
  missed.push(x.t);return a};
 for(const v of ev)push('ev-'+v.id,v.s,v.len,{t:v.t,c:'work'});
 push('wind',bed-45,45,{t:'Brain dump and wind down',c:'calm'});
 for(const b of set){if(b.prep)push('p-'+b.id,b.at-b.prep.len,b.prep.len,{t:b.prep.t,c:b.c});push(b.id,b.at,b.len,X(b))}
 // things from the brain dump: set times stay put, the rest slide if something moves onto them
 for(const v of todo){const x={t:v.t,c:'todo',sub:'From your dump'};if(v.fixed)push('t-'+v.id,v.s,v.len,x);else{const n=missed.length;put('t-'+v.id,v.len,v.s,v.s+v.len,1,0,x);if(missed.length>n){missed.length=n;put('t-'+v.id,v.len,12*H,bed,0,0,x)}}}
 for(const b of bl)if(b.when==='morning')floor=put(b.id,b.len,floor,1e4,0,b.min||0,X(b));
 const habits=timed=>{if(o.mode==='normal')for(const[id,v]of Object.entries(S.items))if(v.kind==='habit'&&v.days?.includes(w)&&timed===(v.s!=null))put('h-'+id,v.len,v.s??12*H,1e4,0,0,{t:v.t,c:'todo'})};
 habits(true);for(const b of bl)if(b.when==='flex')put(b.id,b.len,b.from??0,b.to??1e4,b.hard,b.min||0,X(b));habits(false);
 for(const[a,b]of gaps())if(b-a>=20)push('open',a,b-a,{t:'Open time',c:'open'});
 return{o,wake,bed,missed,blocks:out.sort((a,b)=>a.s-b.s||a.e-b.e)}}
/* ---------- saving ---------- */
const LS='rhythm-v1';let bad=false,later;
const local=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));return true}catch{return null}};
const note=t=>{$('note').hidden=!t;$('note').textContent=t||''};
const clone=x=>JSON.parse(JSON.stringify(x??{})),isO=x=>x&&typeof x==='object'&&!Array.isArray(x);
const status=()=>{$('st').textContent=bad?'Not saving':'Saved';$('st').style.setProperty('--dot',bad?'#ff9d0a':'#58e08a')};
// two copies: the page's own storage, and on iPhone the app's settings store, which iOS does not clear
async function keep(){S.at=Date.now();const a=local(LS,S);let b=false;if(N)try{await N.save(JSON.stringify(S));b=true}catch{}
 bad=!a&&!b;status();if(bad)note('This browser is blocking storage, so nothing will be kept. Turn off private browsing.')}
function edit(col,id,fn){const v=clone(S[col][id]);fn(v);if(JSON.stringify(v)===JSON.stringify(S[col][id]))return;S[col][id]=v;keep();draw();clearTimeout(later);later=setTimeout(nudges,1200)}
const load=d=>{for(const c of ['days','items','meta'])S[c]=isO(d?.[c])?d[c]:{};S.at=d?.at||0};
async function boot(){
 let a=local(LS),b=null;if(N)try{b=JSON.parse(await N.load())}catch{}
 load((b?.at||0)>(a?.at||0)?b:a);status();if(!$('dump').value&&S.meta.draft?.t)$('dump').value=S.meta.draft.t;
 try{navigator.storage?.persist?.()}catch{}
 route();wake1();nudges();
 if(!N&&'serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{})}
// iOS keeps at most 64 waiting reminders, so the next 55 are set each time the app opens or the plan changes
async function nudges(){if(!N||!S.meta.setup)return;const l=[],c=clock();
 if(U().nudge)for(let i=0;i<7&&l.length<55;i++){const k=add(c.k,i),done=S.days[k]?.done||{};for(const b of plan(k).blocks){const at=dt(k);at.setMinutes(b.s);if(b.c==='open'||done[b.id]||at<=new Date()||l.length>=55)continue;l.push({id:l.length+1,title:b.t,body:first(b.id),at})}}
 try{await N.remind(l)}catch{}}
/* ---------- drawing ---------- */
let sel=null,tab='now',fill=false;
const tick='<i><svg viewBox="0 0 24 24"><path d="M4 12l6 6L20 6"/></svg></i>';
const items=k=>Object.entries(S.items).map(([id,v])=>({id,...v})).filter(v=>v.kind===k).sort((a,b)=>(a.at||0)-(b.at||0));
const steps=id=>[...items('project'),...items('idea').map(v=>({...v,step:v.t}))].filter(p=>p.slot===id);
const item=id=>S.items[String(id).replace(/^[th]-/,'')];
const first=id=>id==='wind'?'Write down everything in your head, then put the phone across the room.':id.startsWith('p-')?'Get everything ready before it starts.':blk(id)?.step||item(id)?.step||'Just start. Five minutes counts.';
function timeline(k){const P=plan(k),c=clock(),done=S.days[k]?.done||{};
 const li=P.blocks.map(b=>{const now=c.k===k&&c.m>=b.s&&c.m<b.e,past=k<c.k||(k===c.k&&b.e<=c.m),d=done[b.id];
 return`<li class="${b.c==='open'?'open ':''}${now?'now ':''}${past?'past ':''}${d?'done':''}"><time>${T(b.s)}</time><div class="b" ${b.c!=='open'?`style="background:var(--${b.c});color:var(--${b.c}t)"`:''}><b>${esc(b.t)}</b><span>${b.sub?esc(b.sub)+', ':''}${dur(b.e-b.s)}${now?', now':''}</span></div>${b.c==='open'?'<span></span>':`<button class="ck" data-done="${esc(b.id)}" data-k="${k}" aria-pressed="${!!d}" aria-label="Done: ${esc(b.t)}">${tick}</button>`}</li>`}).join('');
 return`<ul class="tl" style="--r:${Math.ceil((P.blocks.length+1)/2)}">${li}<li><time>${T(P.bed)}</time><div class="b"><b>Asleep</b></div><span></span></li></ul>${P.missed.length?`<p class="soft" style="padding-top:12px">No room today, so skip it guilt-free: ${esc(P.missed.join(', '))}.</p>`:''}`}
function settings(k,pre){const o=opt(k),hs=(a,z)=>{const r=[];for(let m=a;m<=z;m+=30)r.push([m,T(m)]);return r},near=(l,v)=>l.some(x=>x[0]===v)?l:[...l,[v,T(v)]].sort((a,b)=>a[0]-b[0]),ev=S.days[k]?.ev||[];
 return`<details id="${pre}det"><summary>Change this day</summary><div data-k="${k}"><div class="form"><label>Type of day<select id="${pre}mode" data-ov="mode">${sopt([['normal','Normal'],['off','Day off']],o.mode)}</select></label><label>Asleep by<select id="${pre}bd" data-ov="bed">${sopt(near(hs(21*H,29*H),o.bed),o.bed)}</select></label></div>
 <h3>Today’s blocks</h3><div class="today">${BL().map((b,i)=>{const n=use(b,k,o),v={...b,...n};return`<div class="${b.when==='set'&&n?'r':''}"><label class="c"><input type="checkbox" id="${pre}o${i}" data-o1="${esc(b.id)}" data-f="on"${n?' checked':''}><span>${esc(b.t)}</span></label>${b.when==='set'&&n?`<select id="${pre}a${i}" data-o1="${esc(b.id)}" data-f="at" aria-label="Start time">${sopt(near(hs(5*H,24*H),v.at),v.at)}</select><select id="${pre}l${i}" data-o1="${esc(b.id)}" data-f="len" aria-label="Length">${sopt(lens(v.len),v.len)}</select>`:''}</div>`}).join('')}</div></div>
 <form class="form" data-ev="${k}"><label>Add something<input id="${pre}en" name="t" required maxlength="80" placeholder="Dentist"></label><label>At<input id="${pre}et" name="s" type="time" required></label><label>For<select id="${pre}el" name="len">${sopt([[30,'30 min'],[60,'1 hour'],[120,'2 hours'],[180,'3 hours'],[300,'5 hours'],[480,'8 hours']],60)}</select></label><button class="go" style="align-self:end">Add it</button></form>
 ${ev.map(v=>`<div class="row" style="justify-content:space-between"><span>${esc(v.t)}, ${T(v.s)}</span><button class="plain" data-rmev="${esc(v.id)}" data-k="${k}">Remove</button></div>`).join('')}</details>`}
function sky(){const c=clock(),P=plan(c.k),done=S.days[c.k]?.done||{},m=c.m;
 const[A,Z]=m<P.wake||m>=P.bed?['#0d0920','#2b1766']:m<12.5*H?['#35178f','#e8553a']:m<16*H?['#1b37b0','#2fa3cc']:m<18*H?['#4a1788','#f0532f']:['#130c33','#5a27b8'];
 let b=P.blocks.find(b=>m>=b.s&&m<b.e&&!done[b.id]);const next=P.blocks.find(n=>n.s>=(b?b.e:m)&&n.c!=='open'&&!done[n.id]);
 let h,first1,sub='',id=b?.id,btn='';
 if(m<P.wake){h='Still sleep time';first1=`Chill time starts at ${T(P.wake)}. Rest up.`}
 else if(m>=P.bed){h='Go to bed';first1='Nothing else counts tonight. If your head is loud, dump it and close the app.'}
 else if(!b){h='You’re ahead';first1='That block is done. Take the break.'}
 else if(b.c==='open'){h='Open time';first1='Free time, for real. If you want to use it, here’s an easy one:';const p=items('project').find(p=>p.step);if(p)sub=`<ul><li>${esc(p.step)} <span class="small">(${esc(p.t)})</span></li></ul>`;else first1='Free time, for real. Nothing is due.'}
 else{h=b.t;first1=first(id);
  const s=steps(id).filter(p=>p.step).slice(0,3);if(s.length)sub=`<ul>${s.map(p=>`<li>${esc(p.step)}</li>`).join('')}</ul>`;
  if(blk(id)?.when==='morning'){const n=items('todo').filter(v=>v.at>Date.now()-648e5&&v.day>=c.k);if(n.length)sub=`<p><b>Last night’s dump is already on your schedule:</b></p><ul>${n.slice(0,4).map(v=>`<li>${esc(v.t)}, ${when(v)}</li>`).join('')}</ul>`}
  btn+=`<button data-done="${esc(id)}" data-k="${c.k}">Done</button>`}
 const foc=b&&['work','music'].includes(b.c)&&blk(id)?.when!=='set'||id==='open';
 const fg=document.createElement('div');
 $('sky').style.cssText=`--a:${A}`;
 const seq=P.blocks.filter(b=>b.c!=='open'),N=seq.length;let at=seq.findIndex(q=>q.e>m);if(at<0)at=N-1;const lit=seq.filter(q=>done[q.id]).length;
 const stone=seq.map((q,i)=>{const t=N>1?i/(N-1):0,w=200-140*t,h=26-15*t,y=262-178*t**.85,x=200+Math.sin(i*2.4)*9*(1-t),g=(a,b)=>(x+a*w).toFixed(1)+' '+(y+b*h).toFixed(1),on=done[q.id];
  const [u,v]=on?['#8fe0ef','#2c86a6']:i===at?['#ff9d0a','#a14a00']:['#4b4378','#1f1a3c'];
  return{x,y:y-h*.5,t,s:`<path fill="${v}" d="M${g(-.5,-.4)}L${g(.5,-.5)}L${g(.44,.35)}L${g(.2,.75)}L${g(-.05,.4)}L${g(-.3,.8)}L${g(-.46,.3)}Z"/><path fill="${u}" d="M${g(-.5,-.4)}L${g(-.36,-.75)}L${g(.38,-.8)}L${g(.5,-.5)}L${g(.1,-.2)}Z"/>`}});
 const me=stone[at],k=1.05-.55*me.t,bands=[0,1,2,3].map(i=>{const y=52+i*12;return`<path fill="color-mix(in srgb,${Z} ${25+i*25}%,${A})" d="M0 ${y}C18 ${y-9} 30 ${y+8} 50 ${y}S84 ${y-8} 100 ${y+3}V100H0Z"/>`}).join('');
 const rnd=i=>{const v=Math.sin(i*12.9898+4)*43758.5453;return v-Math.floor(v)},stars=Array.from({length:26},(_,i)=>`<circle cx="${(rnd(i)*100).toFixed(1)}%" cy="${(rnd(i+50)*66).toFixed(1)}%" r="${i%5?1:1.8}"/>`).join('');
 fg.innerHTML=`<svg class="bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${bands}</svg><svg class="bg" fill="#fff" opacity=".6" aria-hidden="true">${stars}</svg>
 <div class="in"><div class="top"><span>${T(m)}</span><span>${b&&m<P.bed&&m>=P.wake?'Until '+T(b.e):''}</span></div><h1>${esc(h)}</h1><p class="first">${esc(first1)}</p>${sub}
 <div class="row">${btn}${foc?'<button class="alt" data-timer>Focus 25 min</button>':''}<button class="alt" data-go="dump-it">Brain dump</button></div>
 <div id="timer" class="row" hidden></div>${next&&m<P.bed?`<p style="font-weight:600">Next: ${esc(next.t)} at ${T(next.s)}</p>`:''}</div>
 <svg class="st" viewBox="0 0 400 312" role="img" aria-label="${lit} of ${N} steps climbed today"><g stroke="#07060c" stroke-width="3" stroke-linejoin="round"><circle cx="200" cy="58" r="48" fill="#e4f4ff"/><path fill="#b4d3ea" d="M224 17A48 48 0 0 1 213 104A62 62 0 0 0 224 17Z"/><circle cx="178" cy="42" r="8" fill="#b4d3ea"/><circle cx="190" cy="74" r="5" fill="#b4d3ea"/>
 <path fill="#2c86a6" d="M38 120l44-12 20 14-24 10-10 26-14-20z"/><path fill="#8fe0ef" d="M38 120l44-12 20 14-34 4z"/><path fill="#2c86a6" d="M318 168l40-10 26 10-20 12-12 24-12-18z"/><path fill="#8fe0ef" d="M318 168l40-10 26 10-36 5z"/>
 ${stone.map(q=>q.s).reverse().join('')}<g transform="translate(${me.x} ${me.y}) scale(${(k*1.15).toFixed(2)})"><g stroke="#fff" stroke-width="2.2"><path fill="#0b0a10" d="M-7 3V-14H7V3H1.500V-6H-1.500V3Z"/><path fill="#7d3cff" d="M-8-10V-20L-15-13L-18-17L-8-29H8L18-17L15-13L8-20V-10Z"/><path fill="#7d3cff" d="M-9-28C-13-40-5-45 0-49C5-45 13-40 9-28Z"/><path fill="#1a0b3d" stroke="none" d="M-5-30C-6-37 6-37 5-30Z"/></g></g></g>
 <text x="200" y="303" text-anchor="middle" fill="#fff" font-size="14" font-weight="600">${lit} of ${N} steps climbed</text></svg>`;
 $('sky').replaceChildren(...fg.childNodes);timer()}
/* 25 minutes on, 5 off, counted from saved clock times so it survives leaving the page */
let tm=local('rhythm-timer'),ac;
function timer(){const el=$('timer');if(!el)return;if(!tm){el.hidden=true;return}
 let left=tm.end-Date.now();if(left<=0){beep();if(tm.rest||left<-3e5){tm=null;local('rhythm-timer',null);el.hidden=true;return}tm={rest:1,end:tm.end+3e5};local('rhythm-timer',tm);left=tm.end-Date.now()}
 el.hidden=false;const s=Math.ceil(left/1000);
 if(!el.firstChild)el.innerHTML='<b></b><span></span><button class="alt" data-stop>Stop</button>';
 el.children[0].textContent=`${Math.floor(s/60)}:${p2(s%60)}`;el.children[1].textContent=tm.rest?'Break. Stand up.':'One thing only'}
function beep(){try{const o=ac.createOscillator(),g=ac.createGain();o.connect(g).connect(ac.destination);g.gain.value=.15;o.frequency.value=660;o.start();o.stop(ac.currentTime+.5)}catch{}}
const monday=k=>add(k,-((dt(k).getDay()+6)%7));
function draw(){
 if(document.activeElement?.matches?.('main input:not([type=checkbox]):not([type=file]),main textarea:not(#dump):not(#btext)')){fill=true;return}fill=false;
 const c=clock();sel??=c.k;const open=[...document.querySelectorAll('details[open]')].map(d=>d.id);
 if(tab==='now'){sky();$('todayname').textContent=fmt(c.k,{weekday:'long',month:'long',day:'numeric'});$('today').innerHTML=(opt(c.k).note?`<p class="soft" style="padding-bottom:12px">${esc(opt(c.k).note)}</p>`:'')+timeline(c.k)+settings(c.k,'n-')}
 if(tab==='week'){const mo=monday(sel),ds=[0,1,2,3,4,5,6].map(i=>add(mo,i));
  $('wkname').textContent=`${fmt(mo,{month:'short',day:'numeric'})} to ${fmt(ds[6],{month:'short',day:'numeric'})}`;
  $('days').innerHTML=ds.map(k=>{const P=plan(k),h=i=>P.blocks.find(b=>b.id===i),l=[];for(const b of P.blocks){const x=blk(b.id);if(x&&(x.count??x.c!=='calm'))l.push(b.t+(x.when==='set'?' '+T(b.s).replace(':00',''):''))}if(P.o.mode==='off')l.unshift('Day off');const q=P.blocks.filter(b=>b.id.startsWith('t-')).length;if(q)l.push(q+' from dump');
   return`<button data-day="${k}" aria-pressed="${k===sel}"><b>${fmt(k,{weekday:'short'})} ${dt(k).getDate()}</b><span>${l.join(', ')}</span></button>`}).join('');
  $('dname').textContent=fmt(sel,{weekday:'long',month:'long',day:'numeric'});$('dnote').textContent=opt(sel).note||'';
  $('day').innerHTML=timeline(sel)+settings(sel,'w-');
  const CT=BL().filter(b=>(b.count??b.c!=='calm')&&b.days.length).map(b=>[b.id,esc(b.t),ds.filter(k=>dayOn(b,k)).length]).filter(x=>x[2]);$('cth').hidden=!CT.length;$('counts').innerHTML=CT.map(([id,n,g])=>{const v=ds.filter(k=>S.days[k]?.done?.[id]).length;return`<div><span>${n}</span><i><u style="width:${Math.min(100,v/g*100)}%"></u></i><span>${v} of ${g}</span></div>`}).join('')}
 if(tab==='dump-it'){
  const raw=items('inbox');$('raw').innerHTML=raw.length&&!sorting?`<div class="item"><p>${esc(raw.map(v=>v.t).join(' ').slice(0,200))}</p><div class="row"><button class="go" data-sort>Sort this into my schedule</button></div></div>`:'';
  const op=n=>[...new Set([15,30,45,60,90,120,180,240,n])].sort((a,b)=>a-b).map(x=>`<option value="${x}"${x===n?' selected':''}>${dur(x)}</option>`).join('');
  $('todos').innerHTML=items('todo').filter(v=>v.day>=c.k&&!(S.days[v.day]?.done?.['t-'+v.id]&&v.day<c.k)).sort((a,b)=>a.day.localeCompare(b.day)||a.s-b.s).map(v=>{const d=S.days[v.day]?.done?.['t-'+v.id];
   return`<div class="item t ${d?'done':''}"><p><b>${esc(v.t)}</b><span>${when(v)}</span>, ${dur(v.len)}</p><button class="ck" data-done="t-${esc(v.id)}" data-k="${v.day}" aria-pressed="${!!d}" aria-label="Done: ${esc(v.t)}">${tick}</button><details id="c-${esc(v.id)}"><summary>Change</summary><form class="form" data-mv="${esc(v.id)}"><label>Day<input type="date" id="cd-${esc(v.id)}" name="d" value="${v.day}" required></label><label>Time<input type="time" id="ct-${esc(v.id)}" name="s" value="${p2(Math.floor(v.s%1440/60))}:${p2(v.s%60)}" required></label><label>How long<select id="cl-${esc(v.id)}" name="len">${op(v.len)}</select></label><button class="go" style="align-self:end">Save</button></form><div class="row"><button data-next="${esc(v.id)}">Push to next opening</button><button class="plain" data-rm="${esc(v.id)}">Remove</button></div></details></div>`}).join('')||'<p class="soft">Nothing yet. Dump something above and it lands here with a day and time.</p>';
  const sec=(h,k,f)=>{const l=items(k);return l.length?`<h3>${h}</h3>`+l.map(v=>`<div class="item"><div class="row" style="justify-content:space-between"><p style="flex:1"><b>${esc(v.t)}</b><br><span class="soft">${f(v)}</span></p><button class="plain" data-rm="${esc(v.id)}">Remove</button></div></div>`).join(''):''};
  $('habits').innerHTML=sec('On repeat','habit',v=>(v.days.length===7?'Every day':v.days.map(d=>DN[d]).join(', '))+', '+dur(v.len));
  $('ideas').innerHTML=sec('Ideas','idea',v=>blk(v.slot)?'Pops up during '+esc(blk(v.slot).t):'Saved')}
 if(tab==='goals'){const ps=$('pslot'),pv=ps.value;ps.innerHTML=BL().map(b=>`<option value="${esc(b.id)}">${esc(b.t)}</option>`).join('');if(blk(pv))ps.value=pv;
  $('projects').innerHTML=items('project').map(v=>`<div class="item"><div class="row" style="justify-content:space-between"><h3>${esc(v.t)}</h3><span class="soft small">${esc(blk(v.slot)?.t||'')}</span></div><input id="s-${esc(v.id)}" data-step="${esc(v.id)}" value="${esc(v.step)}" placeholder="What’s the next small step?" aria-label="Next step for ${esc(v.t)}" maxlength="200"><div class="row"><button data-fin="${esc(v.id)}">Finished it</button><button class="plain" data-rm="${esc(v.id)}">Remove</button></div></div>`).join('')||'<p class="soft">No projects yet. Add one below.</p>';
  $('finished').innerHTML=items('done').map(v=>`<div class="item"><div class="row" style="justify-content:space-between"><p>${esc(v.t)}</p><button class="plain" data-back="${esc(v.id)}">Bring back</button></div></div>`).join('')||'<p class="soft" style="padding-bottom:12px">Nothing yet.</p>'}
 if(tab==='setup')drawSetup();
 open.forEach(i=>i&&$(i)&&($(i).open=true))}
/* ---------- brain dump to schedule ---------- */
const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const when=v=>{const c=clock().k;return(v.day===c?'Today':v.day===add(c,1)?'Tomorrow':fmt(v.day,{weekday:'short',month:'short',day:'numeric'}))+' at '+T(v.s)};
// first open gap that fits: before 10 PM if possible, at most three dumped things a day, card shows and days off left alone
function opening(len,day,from=0,only=false,hrs='any'){const c=clock();
 for(const late of [0,1])for(let i=0;i<(only?1:28);i++){const k=add(day,i);if(k<c.k||(hrs==='business'&&!only&&[0,6].includes(dt(k).getDay())))continue;const P=plan(k);
  if(!only&&(P.o.mode!=='normal'||(!late&&P.blocks.filter(b=>b.id.startsWith('t-')).length>=3)))continue;
  const lo=Math.max(i?0:from,k===c.k?c.m+10:0);
  for(const b of P.blocks)if(b.id==='open'){const s=Math.ceil(Math.max(b.s,lo)/5)*5,e=hrs!=='any'?Math.min(b.e,17*H):late?b.e:Math.min(b.e,22*H);if(e-s>=len)return{day:k,s}}}
 return null}
const nextFrom=()=>{const c=clock();return c.m>=21*H?add(c.k,1):c.k};
// turns a ramble into separate items with plain rules, all on the device
const VERB='call|text|email|buy|get|grab|clean|fix|finish|make|send|order|pay|book|schedule|pick up|drop off|return|wash|update|write|record|film|post|list|check|ask|cancel|renew|sell|ship|print|plan|set up|sign up|look up|look into|go to|talk to|organize|study|practice|cook|build|take|start|print';
const DAYS=['sun','mon','tue','wed','thu','fri','sat'],DRX='(sun|mon|tues|wednes|thurs|fri|satur)days?';
function local1(text){const c=clock(),base=c.m>=1440?add(c.k,1):c.k;
 return text.replace(/\s+(?=(?:and |then |also )*i (?:also )?(?:really )?(?:need to|have to|want to|gotta|should|must)\b)/gi,'\n')
 .split(new RegExp('\\n|[.;!?]+(?:\\s|$)|,\\s*(?=(?:\\S+\\s+){2,}\\S)|\\s+and then\\s+|\\s+(?:and|then|also)\\s+(?=(?:'+VERB+')\\b)','i')).map(x=>x.trim().replace(/^,|,$/g,'')).filter(x=>x.replace(/\b(?:and|also|then|so|okay|ok|oh|like|um|uh|yeah|well|anyway|basically|just|maybe|i)\b|[^a-z0-9]/gi,'').length>2).map(x=>{
  const l=x.toLowerCase();let m,date=null,time=null,minutes=30,days=[],type='todo';const cutout=[];const hit=re=>{const q=l.match(re);if(q)cutout.push(q[0]);return q};
  if(hit(/\b(?:every ?day|daily|each day|every (?:morning|night|evening))\b/))days=[0,1,2,3,4,5,6];else if(hit(/\bevery weekday\b/))days=[1,2,3,4,5];
  else if(m=hit(new RegExp('\\bevery '+DRX+'(?:(?:,| and|, and) '+DRX+')*\\b')))days=DAYS.map((d,i)=>new RegExp('\\b'+d).test(m[0])?i:-1).filter(i=>i>=0);
  if(days.length)type='habit';
  else if(hit(/\b(?:today|tonight)\b/))date=base;else if(hit(/\b(?:by |on )?tomorrow(?: morning| night| afternoon)?\b/))date=add(c.k,1);
  else if(m=hit(new RegExp('\\b(?:(?:by|on|this|next) )*'+DRX+'\\b'))){const d=DAYS.findIndex(q=>m[1].startsWith(q));for(let i=1;i<=7;i++)if(dt(add(c.k,i)).getDay()===d)date=add(c.k,i)}
  else if(m=hit(new RegExp('\\b(?:on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\\d{1,2})(?:st|nd|rd|th)?\\b'))){const mo='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1])/3,y=dt(c.k).getFullYear();for(const Y of [y,y+1]){const q=key(new Date(Y,mo,+m[2]));if(!date&&q>=c.k)date=q}}
  else if(hit(/\bnext week\b/)){let i=1;while(dt(add(c.k,i)).getDay()!==1)i++;date=add(c.k,i)}
  if(m=hit(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm|a\.m|p\.m)?\b/)||hit(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b/)){if(+m[1]<=24){let h=+m[1]%12;const p=m[3]?.[0];if(p==='p'||(!p&&+m[1]<8))h+=12;if(!p&&+m[1]>12)h=+m[1]%24;time=p2(h)+':'+(m[2]||'00')}}
  if(m=hit(/\bfor (?:about )?(\d+|an|a|half an) ?(hours?|hrs?|minutes?|mins?)\b/)){const n=m[1]==='half an'?.5:/^an?$/.test(m[1])?1:+m[1];minutes=Math.max(5,n*(m[2][0]==='h'?60:1))}
  if(type==='todo'&&!date&&!time&&/\b(?:ideas?|lyrics?|hook|concept|what if)\b/.test(l)&&!new RegExp('^(?:'+VERB+')\\b').test(l))type='idea';
  let t=x;for(const q of cutout)t=t.replace(new RegExp('\\s*'+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'),'');
  t=t.replace(/^(?:(?:and|also|then|so|okay|ok|oh|like|um|uh|maybe|just)[, ]+)*(?:i(?:'ve|’ve|'d|’d)? )?(?:(?:also|really|just) )*(?:need to|have to|want to|should|gotta|got to|must|like to|would like to|wanna)\s+/i,'').replace(/^(?:and|also|then)\s+/i,'').replace(/[,\s]+$/,'').trim()||x;
  return{type,title:t[0].toUpperCase()+t.slice(1),minutes,date,time,days,slot:guess(l),hours:/\b(bank|dmv|doctor|dentist|post office|insurance|school)\b/.test(l)?'business':/\b(buy|store|call|pick up|drop off|return|wash|mechanic|oil change|groceries)\b/.test(l)?'daytime':'any'}})}
// which block an idea belongs to: shared words first, then the kind of block
function guess(l){const w=new Set(l.match(/[a-z]{4,}/g)||[]);let best=null,top=0;for(const b of BL()){let n=0;for(const x of (b.t+' '+b.step).toLowerCase().match(/[a-z]{4,}/g)||[])if(w.has(x)||w.has(x+'s')||w.has(x.replace(/s$/,'')))n++;if(b.c==='music'&&/\b(song|beat|hook|lyrics?|melody|verse|chorus|track|mix)\b/.test(l))n+=2;if(n>top){top=n;best=b.id}}return best}
let sorting=false;
const say=t=>{$('dmsg').hidden=!t;$('dmsg').textContent=t||''};
function file(list,rid){const n={todo:0,habit:0,idea:0,project:0},c=clock();let i=0;
 for(const x of list.slice(0,40)){const t=String(x?.title||'').trim().slice(0,140);if(!t)continue;
  const len=Math.min(240,Math.max(10,Math.round((+x.minutes||30)/5)*5)),slot=blk(x.slot)?x.slot:'',step='',at=Date.now()+i,id=rid+'-'+i++;
  let kind=n[x.type]!==undefined?x.type:'todo';const tm=/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(x.time||'');let s=tm?+tm[1]*60+ +tm[2]:null;if(s!==null&&s<6*H)s+=1440;
  let day=/^\d{4}-\d\d-\d\d$/.test(x.date||'')&&key(dt(x.date))===x.date&&x.date>=c.k&&x.date<=add(c.k,400)?x.date:null;
  const days=[...new Set((Array.isArray(x.days)?x.days:[]).filter(d=>Number.isInteger(d)&&d>=0&&d<7))].sort();if(kind==='habit'&&!days.length)kind='todo';
  const hrs=['business','daytime'].includes(x.hours)?x.hours:'any';let v={t,slot,step,at,kind};
  if(kind==='habit')v={...v,days,len,s};
  if(kind==='todo'){let fixed=s!==null,o;
   if(fixed)o={day:day||(s>c.m?c.k:add(c.k,1)),s};
   else o=(day&&(opening(len,day,0,true,hrs)||opening(len,day,0,true)))||opening(len,day||nextFrom(),0,false,hrs)||opening(len,day||nextFrom())||{day:day||add(c.k,1),s:20*H};
   v={...v,...o,len,fixed,hrs}}
  edit('items',id,o=>Object.assign(o,v));n[kind]++}
 return n}
function sortDump(){if(sorting)return;const raw=items('inbox');if(!raw.length)return;sorting=true;
 for(const v of raw){const n=file(local1(v.t),v.id);edit('items',v.id,o=>{o.kind='sorted'});
  const l=[n.todo&&`${n.todo} on your schedule`,n.habit&&`${n.habit} on repeat`,n.idea&&`${n.idea} idea${n.idea>1?'s':''} saved`].filter(Boolean);say(l.length?`Done: ${l.join(', ')}.`:'Nothing to schedule in that one.')}
 sorting=false;draw()}
// anything from a dump that didn't happen moves itself to the next opening; set times stay where they were
function roll(){const c=clock();for(const v of items('todo'))if(v.day<c.k&&!v.fixed&&!S.days[v.day]?.done?.['t-'+v.id]){const o=opening(v.len,nextFrom(),0,false,v.hrs)||opening(v.len,nextFrom());if(o)edit('items',v.id,x=>{Object.assign(x,o)})}}
let woke='';const wake1=()=>{if(!S.meta.setup)return;const k=clock().k;if(woke!==k){woke=k;roll();sortDump()}};
/* ---------- setup ---------- */
const DAY=['S','M','T','W','T','F','S'],ALL=[0,1,2,3,4,5,6],WK=[1,2,3,4,5];
const PRESETS=[
['Work or school',{t:'Work or school',c:'work',step:'Bag, keys, water. Go.',days:WK,len:480,when:'set',at:540}],
['Work out',{t:'Work out',c:'body',step:'Shoes on. One set counts.',days:[1,3,5],len:45,when:'morning'}],
['Run',{t:'Run',c:'body',step:'Shoes on and step outside. Keep it easy.',days:[2,4,6],len:30,when:'flex',from:360,to:1260}],
['Make music',{t:'Make music',c:'music',step:'Open the project closest to done.',days:ALL,len:60,min:25,when:'flex',from:1080,to:1560}],
['Side project',{t:'Side project',c:'work',step:'Do only the next small step.',days:[1,2,3,4],len:90,min:30,when:'flex',from:1020,to:1440}],
['Study',{t:'Study',c:'work',step:'Open the hardest thing first.',days:WK,len:60,min:25,when:'flex',from:960,to:1380}],
['Practice an instrument',{t:'Practice',c:'music',step:'Pick it up and play one thing you know.',days:ALL,len:15,when:'flex',from:1020,to:1500}],
['Read',{t:'Read',c:'calm',step:'Two pages.',days:ALL,len:20,when:'flex',from:1200,to:1560,count:true}],
['Update finances',{t:'Update finances',c:'work',step:'Enter yesterday, then close it.',days:ALL,len:10,when:'morning'}],
['Clean up',{t:'Clean up',c:'calm',step:'Grab one bag. Start with the floor.',days:[0,3],len:30,when:'flex',from:600,to:1200,count:true}]];
const mins=v=>{const[h,m]=v.split(':').map(Number);return h*60+m},tv=m=>`${p2(Math.floor(m%1440/60))}:${p2(m%60)}`;
const late=m=>m<12*H?m+1440:m; // a bedtime before noon belongs to the day before
const small=m=>m<4*H?m+1440:m; // 1 AM on a block means the end of the day
$('spick').innerHTML=PRESETS.map(([n],i)=>`<label><input type="checkbox" id="sp${i}" value="${i}"><span>${n}</span></label>`).join('');
const COL=[['body','Body'],['work','Work'],['music','Creative'],['calm','Calm']],WHEN=[['morning','Right after waking'],['flex','Whenever it fits'],['set','Same time every time']];
const sopt=(l,v)=>l.map(([a,b])=>`<option value="${a}"${a==v?' selected':''}>${b}</option>`).join('');
const lens=v=>[...new Set([5,10,15,20,25,30,35,45,60,75,90,120,150,180,240,300,360,480,v])].sort((a,b)=>a-b).map(x=>[x,dur(x)]);
const dayWord=b=>(b.days.length===7?'Every day':b.days.length?b.days.map(d=>DN[d]).join(', '):'Off')+(b.alt?', every other week':'');
function drawSetup(){const u=U();$('uwake').value=tv(u.wake);$('ubed').value=tv(u.bed);$('nudge').hidden=!N;$('unudge').checked=!!u.nudge;
 $('blocks').innerHTML=BL().map((b,i)=>{const f=(n)=>`id="b${i}-${n}" data-bf="${n}" data-b="${esc(b.id)}"`;return`<details class="blk" id="blk-${esc(b.id)}"><summary><i style="background:var(--${b.c==='calm'?'soft':b.c})"></i><div><b>${esc(b.t)}</b><span>${dayWord(b)}, ${b.when==='set'?T(b.at)+', ':''}${dur(b.len)}</span></div></summary><div class="stack">
 <label>Name<input ${f('t')} value="${esc(b.t)}" maxlength="60"></label><label>First small step<input ${f('step')} value="${esc(b.step)}" maxlength="140" placeholder="The tiniest way to start"></label>
 <div class="chips" role="group" aria-label="Days">${ALL.map(d=>`<label><input type="checkbox" id="b${i}-d${d}" data-bd="${d}" data-b="${esc(b.id)}"${b.days.includes(d)?' checked':''} aria-label="${DN[d]}"><span>${DAY[d]}</span></label>`).join('')}</div>
 <div class="form" style="padding:0"><label>When<select ${f('when')}>${sopt(WHEN,b.when)}</select></label>${b.when==='set'?`<label>Starts at<input type="time" ${f('at')} value="${tv(b.at??720)}"></label>`:''}${b.when==='flex'?`<label>Not before<input type="time" ${f('from')} value="${tv(b.from??720)}"></label><label>Done by<input type="time" ${f('to')} value="${tv(b.to??1440)}"></label>`:''}<label>How long<select ${f('len')}>${sopt(lens(b.len),b.len)}</select></label><label>Kind<select ${f('c')}>${sopt(COL,b.c)}</select></label></div>
 <div class="row">${i?`<button data-up="${esc(b.id)}">Move up</button>`:''}<button class="plain" data-del="${esc(b.id)}">Delete</button></div></div></details>`}).join('')}
const setup=fn=>edit('meta','setup',fn),one=(id,fn)=>setup(u=>{const b=u.blocks.find(b=>b.id===id);if(b)fn(b)});
let lost=null;
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.bd)one(d.b,b=>{const n=+d.bd;b.days=b.days.includes(n)?b.days.filter(x=>x!==n):[...b.days,n].sort()});
 else if(d.bf)one(d.b,b=>{const f=d.bf;if(['at','from','to'].includes(f)){if(t.value)b[f]=small(mins(t.value))}else if(f==='len'){b.len=+t.value;if(b.min>b.len)b.min=b.len}else if(f==='t')b.t=t.value.trim()||b.t;else b[f]=t.value;
  if(b.when==='set')b.at??=720;if(b.when==='flex'){b.from??=720;b.to??=1440;if(b.to<=b.from)b.to=Math.min(b.from+Math.max(b.len,60),1620)}});
 else if(t.id==='uwake'&&t.value)setup(u=>{u.wake=mins(t.value)});else if(t.id==='ubed'&&t.value)setup(u=>{u.bed=late(mins(t.value))});
 else if(t.id==='unudge'){if(!t.checked)setup(u=>{u.nudge=false});else N.allow().then(ok=>{setup(u=>{u.nudge=ok});if(!ok)note('Reminders are off for Rhythm. Turn them on in iPhone Settings, Notifications, Rhythm.')})}
 else if((t.id==='sfile'||t.id==='bfile')&&t.files[0])t.files[0].text().then(x=>{restore(x,t.id==='sfile'?'smsg':'bmsg');t.value=''})});
document.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.up)setup(u=>{const i=u.blocks.findIndex(b=>b.id===d.up);if(i>0)u.blocks.splice(i-1,0,...u.blocks.splice(i,1))});
 else if(d.del){lost=[BL().findIndex(b=>b.id===d.del),clone(blk(d.del))];setup(u=>{u.blocks=u.blocks.filter(b=>b.id!==d.del)});$('undo').hidden=false;gone=null;$('blocks').after($('undo'))}});
$('badd').onclick=()=>{const id='b-'+uid();setup(u=>{u.blocks.push({id,t:'New block',c:'work',step:'',days:[...ALL],len:30,when:'flex',from:720,to:1320})});$('blk-'+id).open=true;$('blk-'+id).scrollIntoView({block:'center'})};
$('sform').onsubmit=e=>{e.preventDefault();const base=[{id:'chill',t:'Wake up slow',c:'calm',step:'Water first. No phone work until this ends.',days:[...ALL],len:30,when:'morning',always:true}],pick=PRESETS.filter((_,i)=>$('sp'+i).checked).map(([,b])=>({id:'b-'+uid(),...clone(b)}));
 const eat=[{id:'dinner',t:'Dinner',c:'calm',step:'Sit down for it.',days:[...ALL],len:45,when:'flex',from:1050,to:1320}];
 edit('meta','setup',u=>{Object.assign(u,{v:1,wake:mins($('swake').value),bed:late(mins($('sbed').value)),nudge:false,blocks:[...base,...pick.filter(b=>b.when==='morning'),...pick.filter(b=>b.when==='set'),...eat,...pick.filter(b=>b.when==='flex')]})});route()};
function restore(text,msg){let d;try{d=JSON.parse(text)}catch{}const say=t=>{$(msg).textContent=t};
 if(!d?.rhythm||!isO(d.meta?.setup)||!Array.isArray(d.meta.setup.blocks)||!d.meta.setup.blocks.every(b=>b&&typeof b.id==='string'&&/^[\w-]+$/.test(b.id)&&typeof b.t==='string'&&Array.isArray(b.days)&&b.len>0&&COL.some(c=>c[0]===b.c)&&WHEN.some(w=>w[0]===b.when)))return say('That isn’t a Rhythm file. Nothing changed.');
 load(d);keep();say('Restored.');$('btext').value='';route();nudges()}
$('bcopy').onclick=async()=>{const t=JSON.stringify({rhythm:1,...S});try{if(N)await N.share(t);else await navigator.clipboard.writeText(t);$('bmsg').textContent=N?'':'Copied. Paste it somewhere safe.'}catch{$('btext').value=t;$('bmsg').textContent='Copy it from the box above.'}};
$('brest').onclick=()=>{$('btext').blur();restore($('btext').value,'bmsg')};
/* ---------- events ---------- */
let gone=null;
function route(){const fresh=!S.meta.setup,h=location.hash.slice(1);tab=fresh?'start':['now','week','dump-it','goals','setup'].includes(h)?h:'now';
 for(const[a,b]of[['start','start'],['now','now'],['week','week'],['dump-it','dump'],['goals','goals'],['setup','setup']])$('v-'+b).hidden=a!==tab;
 document.querySelector('nav').hidden=fresh;$('undo').hidden=true;
 document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));document.activeElement?.blur?.();draw();scrollTo(0,0)}
addEventListener('hashchange',route);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.done)edit('days',d.k,v=>{v.done??={};if(v.done[d.done])delete v.done[d.done];else v.done[d.done]=1});
 else if(d.go)location.hash=d.go;
 else if(d.day){sel=d.day;draw();$('dname').scrollIntoView({block:'start'})}
 else if('timer'in d){try{ac??=new AudioContext();ac.resume()}catch{}tm={end:Date.now()+15e5};local('rhythm-timer',tm);N?.timer(new Date(tm.end)).catch(()=>{});timer()}
 else if('stop'in d){tm=null;local('rhythm-timer',null);N?.timer(null).catch(()=>{});$('timer').replaceChildren();timer()}
 else if(d.rmev)edit('days',d.k,v=>{v.ev=(v.ev||[]).filter(x=>x.id!==d.rmev)});
 else if('sort'in d)sortDump();
 else if(d.next){const v=S.items[d.next],o=opening(v.len,v.day,v.s+v.len,false,v.hrs)||opening(v.len,v.day,v.s+v.len);if(o){edit('items',d.next,x=>{Object.assign(x,o,{fixed:false})});say(`Moved to ${when(S.items[d.next])}.`)}else say('No opening in the next four weeks.')}
 else if(d.fin)edit('items',d.fin,v=>{v.kind='done'});
 else if(d.back)edit('items',d.back,v=>{v.kind='project'});
 else if(d.rm){gone=[d.rm,S.items[d.rm].kind];lost=null;edit('items',d.rm,v=>{v.kind='gone'});$('undo').hidden=false;$(tab==='goals'?'projects':'ideas').after($('undo'))}});
$('undob').onclick=()=>{if(gone){const[i,k]=gone;edit('items',i,v=>{v.kind=k})}if(lost){const[i,b]=lost;setup(u=>{u.blocks.splice(i,0,b)})}gone=lost=null;$('undo').hidden=true};
$('wprev').onclick=()=>{sel=add(sel,-7);draw()};$('wnext').onclick=()=>{sel=add(sel,7);draw()};
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.ov)edit('days',t.closest('[data-k]').dataset.k,v=>{v.ov??={};v.ov[d.ov]=d.ov==='mode'?t.value:+t.value});
 else if(d.o1){const k=t.closest('[data-k]').dataset.k;edit('days',k,v=>{v.ov??={};v.ov.b??={};const b=v.ov.b[d.o1]??={};b[d.f]=d.f==='on'?t.checked:+t.value})}
 else if(d.step){const x=t.value.trim();edit('items',d.step,v=>{v.step=x})}});
document.addEventListener('submit',e=>{if(e.target.id==='sform')return;e.preventDefault();const f=e.target;document.activeElement?.blur();
 if(f.dataset.mv){const s=small(mins(f.elements.s.value)),day=f.elements.d.value,len=+f.elements.len.value;$('c-'+f.dataset.mv).open=false;edit('items',f.dataset.mv,v=>{Object.assign(v,{day,s,len,fixed:true})});say(`Moved to ${when(S.items[f.dataset.mv])}.`)}
 else if(f.dataset.ev){const v={id:uid(),t:f.elements.t.value.trim(),s:small(mins(f.elements.s.value)),len:+f.elements.len.value};if(v.t)edit('days',f.dataset.ev,o=>{o.ev=[...(o.ev||[]),v]})}
 else if(f.id==='pform'){const t=$('pname').value.trim(),slot=$('pslot').value;if(t)edit('items',uid(),v=>{Object.assign(v,{t,slot,kind:'project',step:'',at:Date.now()})});$('pname').value=''}});
document.addEventListener('focusout',()=>setTimeout(()=>fill&&draw(),150));
let dt0;const draft=()=>{clearTimeout(dt0);if(typed)edit('meta','draft',v=>{v.t=$('dump').value})};$('dump').oninput=()=>{typed=true;clearTimeout(dt0);dt0=setTimeout(draft,500)};
$('save').onclick=()=>{const t=$('dump').value.trim();if(!t)return $('dump').focus();typed=false;clearTimeout(dt0);$('dump').value='';edit('meta','draft',v=>{v.t=''});
 edit('items',uid(),v=>{Object.assign(v,{t:t.slice(0,12000),kind:'inbox',at:Date.now()})});$('dump').blur();sortDump()};
setInterval(timer,1000);let lastM=-1;setInterval(()=>{const m=clock().m;if(m!==lastM){lastM=m;if(tab==='now'&&!document.activeElement?.matches?.('select'))draw()}},2000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)draft();else{draw();wake1();nudges()}});
window.__plan=plan;window.__T=T;boot();
}

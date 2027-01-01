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
 list: things inside the block, mode: 'all' do every one | 'any' pick one of them,
 alt: 'YYYY-MM-DD' runs every other week counted from that date, always: also on days off, count: show in weekly counts}
Times are minutes after midnight and go past 1440 for the small hours of the same day. */
const S={days:{},items:{},meta:{}};let typed=false;const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const U=()=>S.meta.setup||{wake:480,bed:1440,blocks:[]},BL=()=>U().blocks||[],blk=id=>BL().find(b=>b.id===id);
const dayOn=(b,k)=>b.days.includes(dt(k).getDay())&&(!b.alt||Math.round((dt(k)-dt(b.alt))/864e5)%14===0);
const opt=k=>{const d=S.days[k]?.ov||{};return{mode:d.mode||'normal',note:d.note||'',bed:d.bed??U().bed,b:d.b||{},re:d.re,wake:d.wake}};
const use=(b,k,o)=>{const v=o.b[b.id]||{};return(v.on??(dayOn(b,k)&&(o.mode==='normal'||b.always)))?{...b,...(v.from!=null?{when:'flex',win:1,from:v.from,to:v.to,hard:false,min:b.min||Math.min(b.len,15)}:v.at!=null?{when:'set'}:{}),at:v.at??b.at,len:v.len??b.len}:null};
function plan(k){
 const o=opt(k),w=dt(k).getDay(),bed=o.bed,out=[],missed=[],re=o.re,old=new Set([...(re?.keep||[]).map(x=>x.id),...(re?.gone||[])]),bl=BL().map(b=>use(b,k,o)).filter(b=>b&&(b.when==='set'||!old.has(b.id))),set=bl.filter(b=>b.when==='set');
 const todo=Object.entries(S.items).filter(([,v])=>v.kind==='todo'&&v.day===k).map(([id,v])=>({id,...v})),ev=S.days[k]?.ev||[];
 // an early appointment pulls the wake-up time earlier; a late night pushes it later so sleep stays near 8 hours
 const early=Math.min(...[...ev,...todo.filter(v=>v.fixed)].map(v=>v.s-H),...set.map(b=>b.at-(b.prep?.len||0)-30),1e4);
 const wake=o.wake??Math.min(early,Math.max(U().wake,opt(add(k,-1)).bed-960)),start=re?Math.max(wake,Math.ceil(re.m/5)*5):wake;
 const push=(id,s,len,x)=>out.push({id,s,e:s+len,...x}),X=b=>({t:b.t,c:b.c,sub:b.sub});
 const gaps=()=>{let c=start;const g=[];for(const b of [...out].sort((a,b)=>a.s-b.s)){if(b.s>c)g.push([c,b.s]);c=Math.max(c,b.e)}if(c<bed)g.push([c,bed]);return g};
 let floor=start;
 for(const x of re?.keep||[])push(x.id,x.s,x.len,{t:x.t,c:x.c,sub:x.sub});
 const put=(id,len,a,z,hard,min,x)=>{for(const[l,lo,hi]of[[len,a,z],...(min?[[min,a,z]]:[]),...(hard?[]:[[len,floor,1e4]]),...(min&&!hard?[[min,floor,1e4]]:[])])
  for(const[g,h]of gaps()){const s=Math.max(g,lo),e=Math.min(h,hi);if(e-s>=l){const n=l===len?len:Math.min(len,Math.floor((e-s)/5)*5);push(id,s,n,x);return s+n}}
  missed.push(x.t);return a};
 for(const v of ev)push('ev-'+v.id,v.s,v.len,{t:v.t,c:'work',h:1});
 push('wind',bed-45,45,{t:'Brain dump and wind down',c:'calm',h:1});
 for(const b of set){if(b.prep)push('p-'+b.id,b.at-b.prep.len,b.prep.len,{t:b.prep.t,c:b.c,h:1});push(b.id,b.at,b.len,{...X(b),h:1})}
 // things from the brain dump: set times stay put, the rest slide if something moves onto them
 for(const v of todo){if(old.has('t-'+v.id))continue;const x={t:v.t,c:'todo',sub:'From your dump'};if(v.fixed)push('t-'+v.id,v.s,v.len,{...x,h:1});else if(v.from!=null)put('t-'+v.id,v.len,v.from,v.to,0,10,x);else{const n=missed.length;put('t-'+v.id,v.len,v.s,v.s+v.len,1,0,x);if(missed.length>n){missed.length=n;put('t-'+v.id,v.len,12*H,bed,0,0,x)}}}
 for(const b of bl)if(b.win)put(b.id,b.len,b.from,b.to,0,b.min,X(b));
 const said=bl.some(b=>b.win&&b.from<=start+30),nextSet=Math.min(...out.filter(b=>b.h&&b.s>start).map(b=>b.s),1e4);
 for(const b of bl)if(b.when==='morning'&&re&&b.always){if(!said&&nextSet-start>=10)floor=put(b.id,Math.min(b.len,nextSet-start),start,1e4,1,0,X(b))}else if(b.when==='morning')floor=put(b.id,b.len,floor,1e4,0,b.min||0,X(b));
 const habits=timed=>{if(o.mode==='normal')for(const[id,v]of Object.entries(S.items))if(v.kind==='habit'&&v.days?.includes(w)&&timed===(v.s!=null)&&!old.has('h-'+id))put('h-'+id,v.len,v.s??12*H,1e4,0,0,{t:v.t,c:'todo'})};
 habits(true);for(const b of bl)if(b.when==='flex'&&!b.win)put(b.id,b.len,b.from??0,b.to??1e4,b.hard,b.min||0,X(b));habits(false);
 for(const[a,b]of gaps())if(b-a>=20)push('open',a,b-a,{t:'Open time',c:'open'});
 return{o,wake,bed,missed,blocks:out.sort((a,b)=>a.s-b.s||a.e-b.e)}}
// rough times: the day in chunks. Only set times keep an exact clock time.
const exact=()=>!!U().exact;
function chunks(P){const c=[P.wake];for(const x of [12,15,18,21,24])if(x*H-c[c.length-1]>=75&&P.bed-x*H>=75)c.push(x*H);return c.map((s,i)=>({s,e:c[i+1]??P.bed})).map(w=>({...w,l:P.blocks.filter(b=>b.s>=w.s&&b.s<w.e||(b.s<P.wake&&w.s===P.wake))}))}
// what to do now: a set time wins, then the first unfinished thing in this chunk
function current(P,m,done){const on=P.blocks.find(b=>m>=b.s&&m<b.e&&!done[b.id]);if(exact()||on?.h)return on;const w=chunks(P).find(w=>m>=w.s&&m<w.e);if(!w)return on;
 const soft=w.l.filter(b=>!b.h&&b.c!=='open');return soft.find(b=>!done[b.id])||(soft.length?null:on)}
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
 if(U().nudge)for(let i=0;i<7&&l.length<55;i++){const k=add(c.k,i),done=S.days[k]?.done||{};const P=plan(k),lead=new Set(exact()?[]:chunks(P).map(w=>w.l.find(b=>!b.h&&b.c!=='open'&&!done[b.id])));for(const b of P.blocks){if(!exact()&&!b.h&&!lead.has(b))continue;const at=dt(k);at.setMinutes(b.s);if(b.c==='open'||done[b.id]||at<=new Date()||l.length>=55)continue;l.push({id:l.length+1,title:b.t,body:first(b.id),at})}}
 try{await N.remind(l)}catch{}}
/* ---------- drawing ---------- */
let sel=null,tab='now',fill=false;
const tick='<i><svg viewBox="0 0 24 24"><path d="M4 12l6 6L20 6"/></svg></i>';
const items=k=>Object.entries(S.items).map(([id,v])=>({id,...v})).filter(v=>v.kind===k).sort((a,b)=>(a.at||0)-(b.at||0));
// general blocks: what's inside, and which one was picked today
const inside=id=>blk(id)?.list?.length?blk(id).list:null,anyOf=id=>!!inside(id)&&blk(id).mode==='any',picked=(k,id)=>anyOf(id)?S.days[k]?.pick?.[id]:null;
const steps=id=>[...items('project'),...items('idea').map(v=>({...v,step:v.t}))].filter(p=>p.slot===id);
const item=id=>S.items[String(id).replace(/^[th]-/,'')];
const first=id=>id==='wind'?'Write down everything in your head, then put the phone across the room.':id.startsWith('p-')?'Get everything ready before it starts.':blk(id)?.step||item(id)?.step||'Just start. Five minutes counts.';
function timeline(k){const P=plan(k),c=clock(),done=S.days[k]?.done||{},cur=c.k===k?current(P,c.m,done):null,rough=!exact();
 const row=b=>{const now=cur?.id===b.id&&cur.s===b.s,past=k<c.k||(k===c.k&&b.e<=c.m&&!rough),d=done[b.id];
 return`<li class="${b.c==='open'?'open ':''}${now?'now ':''}${past?'past ':''}${d?'done':''}"><time>${!rough||b.h?T(b.s):''}</time><div class="b" ${b.c!=='open'?`style="background:var(--${b.c});color:var(--${b.c}t)"`:''}><b>${esc(b.t)}${picked(k,b.id)?': '+esc(picked(k,b.id)):''}</b>${inside(b.id)&&!picked(k,b.id)?`<span style="display:block">${anyOf(b.id)?'Pick one: ':''}${esc(inside(b.id).join(', '))}</span>`:''}<span>${b.sub?esc(b.sub)+', ':''}${rough&&!b.h?'about ':''}${dur(b.e-b.s)}${now?', now':''}</span></div>${b.c==='open'?'<span></span>':`<button class="ck" data-done="${esc(b.id)}" data-k="${k}" aria-pressed="${!!d}" aria-label="Done: ${esc(b.t)}">${tick}</button>`}</li>`};
 const miss=P.missed.length?`<p class="soft" style="padding-top:12px">No room today, so skip it guilt-free: ${esc(P.missed.join(', '))}.</p>`:'';
 if(rough)return`<div class="rg">${chunks(P).map(w=>{const l=w.l.filter(b=>b.c!=='open');return`<section><h3>${shortT(w.s)} to ${shortT(w.e)}</h3>${l.length?`<ul class="tl">${l.map(row).join('')}</ul>`:'<p class="soft">Nothing planned. Free time.</p>'}</section>`}).join('')}</div><p class="soft" style="padding-top:14px">Asleep by ${T(P.bed)}.</p>${miss}`;
 return`<ul class="tl" style="--r:${Math.ceil((P.blocks.length+1)/2)}">${P.blocks.map(row).join('')}<li><time>${T(P.bed)}</time><div class="b"><b>Asleep</b></div><span></span></li></ul>${miss}`}
function settings(k,pre){const o=opt(k),hs=(a,z)=>{const r=[];for(let m=a;m<=z;m+=30)r.push([m,T(m)]);return r},near=(l,v)=>l.some(x=>x[0]===v)?l:[...l,[v,T(v)]].sort((a,b)=>a[0]-b[0]),ev=S.days[k]?.ev||[];
 return`<details id="${pre}det"><summary>Change this day</summary><div data-k="${k}"><div class="form"><label>Type of day<select id="${pre}mode" data-ov="mode">${sopt([['normal','Normal'],['off','Day off']],o.mode)}</select></label><label>Asleep by<select id="${pre}bd" data-ov="bed">${sopt(near(hs(21*H,29*H),o.bed),o.bed)}</select></label></div>
 <h3>Today’s blocks</h3><div class="today">${BL().map((b,i)=>{const n=use(b,k,o),v={...b,...n};return`<div class="${b.when==='set'&&n?'r':''}"><label class="c"><input type="checkbox" id="${pre}o${i}" data-o1="${esc(b.id)}" data-f="on"${n?' checked':''}><span>${esc(b.t)}</span></label>${b.when==='set'&&n?`<select id="${pre}a${i}" data-o1="${esc(b.id)}" data-f="at" aria-label="Start time">${sopt(near(hs(5*H,24*H),v.at),v.at)}</select><select id="${pre}l${i}" data-o1="${esc(b.id)}" data-f="len" aria-label="Length">${sopt(lens(v.len),v.len)}</select>`:''}</div>`}).join('')}</div></div>
 <form class="form" data-ev="${k}"><label>Add something<input id="${pre}en" name="t" required maxlength="80" placeholder="Dentist"></label><label>At<input id="${pre}et" name="s" type="time" required></label><label>For<select id="${pre}el" name="len">${sopt([[30,'30 min'],[60,'1 hour'],[120,'2 hours'],[180,'3 hours'],[300,'5 hours'],[480,'8 hours']],60)}</select></label><button class="go" style="align-self:end">Add it</button></form>
 ${ev.map(v=>`<div class="row" style="justify-content:space-between"><span>${esc(v.t)}, ${T(v.s)}</span><button class="plain" data-rmev="${esc(v.id)}" data-k="${k}">Remove</button></div>`).join('')}</details>`}
function sky(){const c=clock(),P=plan(c.k),done=S.days[c.k]?.done||{},m=c.m;
 const[A,Z]=m<P.wake||m>=P.bed?['#0d0920','#2b1766']:m<12.5*H?['#35178f','#e8553a']:m<16*H?['#1b37b0','#2fa3cc']:m<18*H?['#4a1788','#f0532f']:['#130c33','#5a27b8'];
 let b=current(P,m,done)||undefined;const wn=exact()?null:chunks(P).find(w=>m>=w.s&&m<w.e),next=P.blocks.find(n=>(b&&b.c!=='open'?n.s>=b.e||(!exact()&&n.s>b.s):n.s>=(wn?.e??m))&&n.c!=='open'&&!done[n.id]);
 let h,first1,sub='',id=b?.id,btn='';
 if(m<P.wake){h='Still sleep time';first1=`Chill time starts at ${T(P.wake)}. Rest up.`}
 else if(m>=P.bed){h='Go to bed';first1='Nothing else counts tonight. If your head is loud, dump it and close the app.'}
 else if(!b){h='You’re ahead';first1=exact()?'That block is done. Take the break.':`Everything until ${shortT(wn?.e??m)} is done. Take the break.`}
 else if(b.c==='open'){h='Open time';first1='Free time, for real. If you want to use it, here’s an easy one:';const p=items('project').find(p=>p.step);if(p)sub=`<ul><li>${esc(p.step)} <span class="small">(${esc(p.t)})</span></li></ul>`;else first1='Free time, for real. Nothing is due.'}
 else{h=b.t;first1=first(id);
  if(anyOf(id)){const p=picked(c.k,id);first1=p?`${p} it is. Five minutes counts.`:'Pick one. Any of them counts.';sub=`<div class="row" role="group" aria-label="Pick one">${inside(id).map(x=>`<button class="alt opt" data-pick="${esc(x)}" data-b="${esc(id)}" data-k="${c.k}" aria-pressed="${x===p}">${esc(x)}</button>`).join('')}</div>`}
  else if(inside(id))sub=`<ul>${inside(id).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  const s=anyOf(id)?[]:steps(id).filter(p=>p.step).slice(0,3);if(s.length)sub+=`<ul>${s.map(p=>`<li>${esc(p.step)}</li>`).join('')}</ul>`;
  if(blk(id)?.always){const n=items('todo').filter(v=>v.at>Date.now()-648e5&&v.day>=c.k);if(n.length)sub=`<p><b>Last night’s dump is already on your schedule:</b></p><ul>${n.slice(0,4).map(v=>`<li>${esc(v.t)}, ${when(v)}</li>`).join('')}</ul>`}
  btn+=`<button data-done="${esc(id)}" data-k="${c.k}">Done</button>`}
 const foc=b&&['work','music'].includes(b.c)&&blk(id)?.when!=='set'||id==='open';
 const fg=document.createElement('div');
 $('sky').style.cssText=`--a:${A}`;
 const seq=P.blocks.filter(b=>b.c!=='open'),N=seq.length;let at=b?seq.findIndex(q=>q.id===b.id):-1;if(at<0)at=seq.findIndex(q=>q.e>m);if(at<0)at=N-1;const lit=seq.filter(q=>done[q.id]).length;
 const stone=seq.map((q,i)=>{const t=N>1?i/(N-1):0,w=200-140*t,h=26-15*t,y=262-178*t**.85,x=200+Math.sin(i*2.4)*9*(1-t),g=(a,b)=>(x+a*w).toFixed(1)+' '+(y+b*h).toFixed(1),on=done[q.id];
  const [u,v]=on?['#8fe0ef','#2c86a6']:i===at?['#ff9d0a','#a14a00']:['#4b4378','#1f1a3c'];
  return{x,y:y-h*.5,t,s:`<path fill="${v}" d="M${g(-.5,-.4)}L${g(.5,-.5)}L${g(.44,.35)}L${g(.2,.75)}L${g(-.05,.4)}L${g(-.3,.8)}L${g(-.46,.3)}Z"/><path fill="${u}" d="M${g(-.5,-.4)}L${g(-.36,-.75)}L${g(.38,-.8)}L${g(.5,-.5)}L${g(.1,-.2)}Z"/>`}});
 const me=stone[at],k=1.05-.55*me.t,bands=[0,1,2,3].map(i=>{const y=52+i*12;return`<path fill="color-mix(in srgb,${Z} ${25+i*25}%,${A})" d="M0 ${y}C18 ${y-9} 30 ${y+8} 50 ${y}S84 ${y-8} 100 ${y+3}V100H0Z"/>`}).join('');
 const rnd=i=>{const v=Math.sin(i*12.9898+4)*43758.5453;return v-Math.floor(v)},stars=Array.from({length:26},(_,i)=>`<circle cx="${(rnd(i)*100).toFixed(1)}%" cy="${(rnd(i+50)*66).toFixed(1)}%" r="${i%5?1:1.8}"/>`).join('');
 fg.innerHTML=`<svg class="bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${bands}</svg><svg class="bg" fill="#fff" opacity=".6" aria-hidden="true">${stars}</svg>
 <div class="in"><div class="top"><span>${T(m)}</span><span>${b&&m<P.bed&&m>=P.wake?'Until '+T(!b.h&&wn?wn.e:b.e):''}</span></div><h1>${esc(h)}</h1><p class="first">${esc(first1)}</p>${sub}
 <div class="row">${btn}${foc?'<button class="alt" data-timer>Focus 25 min</button>':''}<button class="alt" data-go="change">Plans changed</button><button class="alt" data-go="dump-it">Brain dump</button></div>
 <div id="timer" class="row" hidden></div>${next&&m<P.bed?`<p style="font-weight:600">Next: ${esc(next.t)}${exact()||next.h?' at '+T(next.s):''}</p>`:''}</div>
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
 if(document.activeElement?.matches?.('main input:not([type=checkbox]):not([type=file]),main textarea:not(#dump):not(#btext):not(#ctext):not(#ltext)')){fill=true;return}fill=false;
 const c=clock();sel??=c.k;const open=[...document.querySelectorAll('details[open]')].map(d=>d.id);
 if(tab==='now'){sky();$('todayname').textContent=fmt(c.k,{weekday:'long',month:'long',day:'numeric'});$('today').innerHTML=(opt(c.k).note?`<p class="soft" style="padding-bottom:12px">${esc(opt(c.k).note)}</p>`:'')+timeline(c.k)+settings(c.k,'n-')}
 if(tab==='week'){const mo=monday(sel),ds=[0,1,2,3,4,5,6].map(i=>add(mo,i));
  $('wkname').textContent=`${fmt(mo,{month:'short',day:'numeric'})} to ${fmt(ds[6],{month:'short',day:'numeric'})}`;
  $('days').innerHTML=ds.map(k=>{const P=plan(k),h=i=>P.blocks.find(b=>b.id===i),l=[];for(const b of P.blocks){const x=blk(b.id);if(x&&(x.count??x.c!=='calm'))l.push(b.t+(x.when==='set'?' '+T(b.s).replace(':00',''):''))}if(P.o.mode==='off')l.unshift('Day off');const q=P.blocks.filter(b=>b.id.startsWith('t-')).length;if(q)l.push(q+' from dump');
   return`<button data-day="${k}" aria-pressed="${k===sel}"><b>${fmt(k,{weekday:'short'})} ${dt(k).getDate()}</b><span>${l.join(', ')}</span></button>`}).join('');
  $('dname').textContent=fmt(sel,{weekday:'long',month:'long',day:'numeric'});$('dnote').textContent=opt(sel).note||'';
  $('day').innerHTML=timeline(sel)+settings(sel,'w-');
  const CT=BL().filter(b=>(b.count??b.c!=='calm')&&b.days.length).map(b=>[b.id,esc(b.t),ds.filter(k=>dayOn(b,k)).length]).filter(x=>x[2]);$('cth').hidden=!CT.length;$('counts').innerHTML=CT.map(([id,n,g])=>{const v=ds.filter(k=>S.days[k]?.done?.[id]).length;return`<div><span>${n}</span><i><u style="width:${Math.min(100,v/g*100)}%"></u></i><span>${v} of ${g}</span></div>`}).join('')+BL().filter(b=>anyOf(b.id)).flatMap(b=>b.list.map(x=>[x,ds.filter(k=>S.days[k]?.done?.[b.id]&&S.days[k]?.pick?.[b.id]===x).length])).filter(x=>x[1]).map(([x,n])=>`<p class="soft">${esc(x)} in your free blocks: ${n} ${n===1?'time':'times'}</p>`).join('')}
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
 if(tab==='setup')drawSetup();if(tab==='change')drawChange();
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
function roll(){const c=clock();for(const v of items('todo'))if(v.day<c.k&&!v.fixed&&!S.days[v.day]?.done?.['t-'+v.id]){const o=opening(v.len,nextFrom(),0,false,v.hrs)||opening(v.len,nextFrom());if(o)edit('items',v.id,x=>{Object.assign(x,o);delete x.from;delete x.to})}}
let woke='';const wake1=()=>{if(!S.meta.setup)return;const k=clock().k;if(woke!==k){woke=k;roll();sortDump()}};
/* ---------- setup ---------- */
const DAY=['S','M','T','W','T','F','S'],ALL=[0,1,2,3,4,5,6],WK=[1,2,3,4,5];
const PRESETS=[
['Get ready',{t:'Get ready',c:'calm',step:'Start with your teeth.',days:ALL,len:45,when:'morning',list:['Brush teeth','Shower','Eat'],mode:'all'}],
['Free time with options',{t:'Free time',c:'music',step:'Pick one.',days:ALL,len:90,min:30,when:'flex',from:720,to:1200,list:['Draw','Music','Skate'],mode:'any'}],
['Draw',{t:'Draw',c:'music',step:'Grab any paper. Draw what’s in front of you.',days:ALL,len:20,when:'flex',from:1020,to:1500}],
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
function drawSetup(){const u=U();$('uwake').value=tv(u.wake);$('ubed').value=tv(u.bed);$('nudge').hidden=!N;$('unudge').checked=!!u.nudge;$('uexact').checked=!!u.exact;
 $('blocks').innerHTML=BL().map((b,i)=>{const f=(n)=>`id="b${i}-${n}" data-bf="${n}" data-b="${esc(b.id)}"`;return`<details class="blk" id="blk-${esc(b.id)}"><summary><i style="background:var(--${b.c==='calm'?'soft':b.c})"></i><div><b>${esc(b.t)}</b><span>${dayWord(b)}, ${b.when==='set'?T(b.at)+', ':''}${dur(b.len)}</span></div></summary><div class="stack">
 <label>Name<input ${f('t')} value="${esc(b.t)}" maxlength="60"></label><label>First small step<input ${f('step')} value="${esc(b.step)}" maxlength="140" placeholder="The tiniest way to start"></label><label>What’s inside (optional, separate with commas)<input ${f('list')} value="${esc((b.list||[]).join(', '))}" maxlength="300" placeholder="Brush teeth, shower, eat"></label>${b.list?.length?`<label>How it works<select ${f('mode')}>${sopt([['all','Do all of them'],['any','Pick one']],b.mode||'all')}</select></label>`:''}
 <div class="chips" role="group" aria-label="Days">${ALL.map(d=>`<label><input type="checkbox" id="b${i}-d${d}" data-bd="${d}" data-b="${esc(b.id)}"${b.days.includes(d)?' checked':''} aria-label="${DN[d]}"><span>${DAY[d]}</span></label>`).join('')}</div>
 <div class="form" style="padding:0"><label>When<select ${f('when')}>${sopt(WHEN,b.when)}</select></label>${b.when==='set'?`<label>Starts at<input type="time" ${f('at')} value="${tv(b.at??720)}"></label>`:''}${b.when==='flex'?`<label>Not before<input type="time" ${f('from')} value="${tv(b.from??720)}"></label><label>Done by<input type="time" ${f('to')} value="${tv(b.to??1440)}"></label>`:''}<label>How long<select ${f('len')}>${sopt(lens(b.len),b.len)}</select></label><label>Kind<select ${f('c')}>${sopt(COL,b.c)}</select></label></div>
 <div class="row">${i?`<button data-up="${esc(b.id)}">Move up</button>`:''}<button class="plain" data-del="${esc(b.id)}">Delete</button></div></div></details>`}).join('')}
const setup=fn=>edit('meta','setup',fn),one=(id,fn)=>setup(u=>{const b=u.blocks.find(b=>b.id===id);if(b)fn(b)});
let lost=null;
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.bd)one(d.b,b=>{const n=+d.bd;b.days=b.days.includes(n)?b.days.filter(x=>x!==n):[...b.days,n].sort()});
 else if(d.bf)one(d.b,b=>{const f=d.bf;if(['at','from','to'].includes(f)){if(t.value)b[f]=small(mins(t.value))}else if(f==='len'){b.len=+t.value;if(b.min>b.len)b.min=b.len}else if(f==='t')b.t=t.value.trim()||b.t;else if(f==='list'){b.list=t.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,12);b.mode??='all'}else b[f]=t.value;
  if(b.when==='set')b.at??=720;if(b.when==='flex'){b.from??=720;b.to??=1440;if(b.to<=b.from)b.to=Math.min(b.from+Math.max(b.len,60),1620)}});
 else if(t.id==='uwake'&&t.value)setup(u=>{u.wake=mins(t.value)});else if(t.id==='ubed'&&t.value)setup(u=>{u.bed=late(mins(t.value))});
 else if(t.id==='uexact')setup(u=>{u.exact=t.checked});
 else if(t.id==='unudge'){if(!t.checked)setup(u=>{u.nudge=false});else N.allow().then(ok=>{setup(u=>{u.nudge=ok});if(!ok)note('Reminders are off for Rhythm. Turn them on in iPhone Settings, Notifications, Rhythm.')})}
 else if((t.id==='sfile'||t.id==='bfile')&&t.files[0])t.files[0].text().then(x=>{restore(x,t.id==='sfile'?'smsg':'bmsg');t.value=''})});
document.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.up)setup(u=>{const i=u.blocks.findIndex(b=>b.id===d.up);if(i>0)u.blocks.splice(i-1,0,...u.blocks.splice(i,1))});
 else if(d.del){lost=[BL().findIndex(b=>b.id===d.del),clone(blk(d.del))];setup(u=>{u.blocks=u.blocks.filter(b=>b.id!==d.del)});$('undo').hidden=false;gone=null;$('blocks').after($('undo'))}});
$('badd').onclick=()=>{const id='b-'+uid();setup(u=>{u.blocks.push({id,t:'New block',c:'work',step:'',days:[...ALL],len:30,when:'flex',from:720,to:1320})});$('blk-'+id).open=true;$('blk-'+id).scrollIntoView({block:'center'})};
$('sform').onsubmit=e=>{e.preventDefault();const base=[{id:'chill',t:'Wake up slow',c:'calm',step:'Water first. No phone work until this ends.',days:[...ALL],len:30,when:'morning',always:true}],got=lifeR?lifeR.blocks.filter((_,i)=>$('lb'+i).checked):[],pick=[...got,...PRESETS.filter((p,i)=>$('sp'+i).checked&&!got.some(b=>b.t===p[1].t)).map(([,b])=>({id:'b-'+uid(),...clone(b)}))];
 const goals=lifeR?lifeR.goals.filter((_,i)=>$('lg'+i).checked):[],todos=lifeR?lifeR.todos.filter((_,i)=>$('lt'+i).checked):[];
 if(goals.some(g=>!g.of)&&!pick.some(b=>b.t==='Side project'))pick.push({id:'b-'+uid(),...clone(PRESETS.find(p=>p[0]==='Side project')[1])});
 const eat=[{id:'dinner',t:'Dinner',c:'calm',step:'Sit down for it.',days:[...ALL],len:45,when:'flex',from:1050,to:1320}];
 edit('meta','setup',u=>{Object.assign(u,{v:1,wake:mins($('swake').value),bed:late(mins($('sbed').value)),nudge:false,blocks:[...base,...pick.filter(b=>b.when==='morning'),...pick.filter(b=>b.when==='set'),...eat,...pick.filter(b=>b.when==='flex')]})});
 goals.forEach((g,i)=>edit('items',uid()+i,v=>Object.assign(v,{t:g.t,kind:'project',step:'',at:Date.now()+i,slot:(pick.find(b=>b.t===(g.of||'Side project'))||{}).id||''})));if(todos.length)file(todos.flatMap(t=>local1(t.x).slice(0,1).map(z=>({...z,type:'todo'}))),uid());lifeR=null;route()};
function restore(text,msg){let d;try{d=JSON.parse(text)}catch{}const say=t=>{$(msg).textContent=t};
 if(d?.rhythm&&isO(d.add)){const ok=b=>b&&/^[\w-]+$/.test(b.id)&&typeof b.t==='string'&&Array.isArray(b.days)&&b.len>0&&COL.some(c=>c[0]===b.c)&&WHEN.some(w=>w[0]===b.when)&&(!b.list||b.list.every(x=>typeof x==='string')),A=d.add;
  if(!S.meta.setup)return say('Set up Rhythm first, then add this.');if(!Array.isArray(A.blocks)||!A.blocks.every(ok))return say('That isn’t a Rhythm file. Nothing changed.');
  setup(u=>{const rm=new Set(A.remove||[]);u.blocks=u.blocks.filter(b=>!rm.has(b.id));for(const{after,...b}of A.blocks){const i=u.blocks.findIndex(x=>x.id===b.id);if(i>=0){u.blocks[i]=b;continue}const j=u.blocks.findIndex(x=>x.id===after);u.blocks.splice(j<0?u.blocks.length:j+1,0,b);for(const t of u.tpl||[])t.b[b.id]??={on:true}}});
  return say(`Added. ${A.blocks.map(b=>b.t).join(', ')} ${A.blocks.length>1?'are':'is'} in your week, and everything else stayed the same.`)}
 if(!d?.rhythm||!isO(d.meta?.setup)||!Array.isArray(d.meta.setup.blocks)||!d.meta.setup.blocks.every(b=>b&&typeof b.id==='string'&&/^[\w-]+$/.test(b.id)&&typeof b.t==='string'&&Array.isArray(b.days)&&b.len>0&&COL.some(c=>c[0]===b.c)&&WHEN.some(w=>w[0]===b.when)))return say('That isn’t a Rhythm file. Nothing changed.');
 load(d);keep();say('Restored.');$('btext').value='';route();nudges()}
$('bcopy').onclick=async()=>{const t=JSON.stringify({rhythm:1,...S});try{if(N)await N.share(t);else await navigator.clipboard.writeText(t);$('bmsg').textContent=N?'':'Copied. Paste it somewhere safe.'}catch{$('btext').value=t;$('bmsg').textContent='Copy it from the box above.'}};
$('brest').onclick=()=>{$('btext').blur();restore($('btext').value,'bmsg')};
/* ---------- understanding plain talk ----------
Rules only, all on the device. Everything found here is shown to the person before it is used. */
const TM='(?:\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm|a\\.m\\.?|p\\.m\\.?)?|noon|midnight)';
const RANGE=new RegExp('\\b(?:(?:from|between|like|around)\\s+)*('+TM+')\\s*(?:to|and|-|–|till|until)\\s*('+TM+')(?![\\w:])','i');
// "3" means the next 3 o'clock after `ref` unless am or pm was said
function clockOf(x,ref=0){x=x.toLowerCase().trim();if(x==='noon')return 720;if(x==='midnight')return 1440;const m=/(\d{1,2})(?::(\d\d))?\s*([ap])?/.exec(x);if(!m||+m[1]>24||+(m[2]||0)>59)return null;
 let h=+m[1]%24,n=+(m[2]||0);if(m[3])return small((h%12+(m[3]==='p'?12:0))*60+n);if(h>12)return h*60+n;for(const t of [h%12*60+n,(h%12+12)*60+n,(h%12+24)*60+n])if(t>=ref)return t;return(h%12+12)*60+n}
const shortT=m=>T(m).replace(':00','');
const stem=w=>{w=w.toLowerCase().replace(/[^a-z]/g,'');w=w.replace(/(?:ing|ed|es|s)$/,x=>w.length-x.length>=3?'':x).replace(/e$/,'');return w.replace(/([b-df-hj-np-tv-z])\1$/,'$1')};
const DULL=new Set('and,then,the,your,this,that,week,wak,up,out,new,first,for,with,of,to,a,an,my,updat,learn,finish,get,do,go,mak,som,right,after,big,slow,hom'.split(','));
const same=s=>s.toLowerCase().replace(/\bwork(?:ing|ed)? out\b/g,'workout').replace(/\b(?:the )?gym\b/g,'workout lift').replace(/\bworkout\b/g,'workout lift').replace(/\bpackages?\b/g,'orders ship').replace(/\bmoney|budget\b/g,'finances');
const keys=b=>new Set(same(b.t).split(/[^a-z]+/).map(stem).filter(w=>w.length>2&&!DULL.has(w)));
// every block a phrase mentions; when several share a word, the ones on today's plan win
const WEAK=new Set(['clean','clear','call','practic','project','mak']);
function mentioned(text,k){const w=same(text).split(/[^a-z]+/).map(stem).filter(Boolean),o=opt(k),hit=new Map();
 for(const x of new Set(w)){if(x.length<3||DULL.has(x))continue;let c=BL().filter(b=>keys(b).has(x));const on=c.filter(b=>use(b,k,o));if(on.length)c=on;for(const b of c)hit.set(b.id,(hit.get(b.id)||0)+(WEAK.has(x)&&keys(b).size>1?.5:1))}
 const top=Math.max(0,...hit.values());return[...hit].filter(([,n])=>n>=1&&(n===top||n>1)).map(([id])=>blk(id))}
const tidy=x=>{x=x.replace(/^(?:(?:and|also|then|so|okay|ok|oh|hey|like|um|uh|well|yeah|actually|basically|but|just|now|today)[, ]+)+/i,'').replace(/^(?:i(?:'m|’m| am)? )?(?:(?:also|really|just|still) )*(?:need to|have to|want to|should|gotta|got to|must|going to|gonna|would like to|wanna)\s+(?:have )?/i,'').replace(/\b(?:actually|basically|like)\b\s*/gi,'').replace(/\s+(?:done|finished|today|right now)$/i,'').replace(/^[\s,]+|[\s,]+$/g,'').replace(/\s+/g,' ');return x?x[0].toUpperCase()+x.slice(1):''};
const lenOf=l=>{const m=/\b(?:for )?(?:about |like )?(\d+(?:\.\d+)?|an|a|half an|a couple|couple)(?: of)? ?(hours?|hrs?|minutes?|mins?)\b/i.exec(l);if(!m)return null;const n=/half/.test(m[1])?.5:/couple/.test(m[1])?2:/^an?$/i.test(m[1])?1:+m[1];return Math.min(720,Math.max(5,Math.round(n*(/^h/i.test(m[2])?60:1)/5)*5))};
const LENX=/\b(?:for )?(?:about |like )?(?:\d+(?:\.\d+)?|an|a|half an|a couple|couple)(?: of)? ?(?:hours?|hrs?|minutes?|mins?)\b/i;

/* "Plans changed": turns what someone says into a list of changes to one day */
const SKIP=/\b(?:skip(?:ping)?|cancel(?:l?ed|l?ing)?|not|no|can'?t|cannot|don'?t|won'?t|isn'?t|aren'?t|drop|remove|forget|scratch)\b/,DID=/\b(?:already|done|finished|completed|did|knocked out)\b/,NEED=/\b(?:need|have to|gotta|want|should|must)\b/;
function hear(text,k,now){const out=[],seen=new Set(),huh=[];const add1=a=>{const q=a.type+(a.id||a.t||'');if(!seen.has(q)&&!(a.type==='ev'&&out.some(o=>o.type==='ev'&&o.s===a.s&&o.len===a.len))){seen.add(q);out.push(a)}};
 text=text.replace(/’/g,"'").replace(/\b([ap])\.m\.?/gi,'$1m');
 // "between 10 and 12 I need to do x, y and z": rough windows
 const win=new RegExp(RANGE.source+'[,:]?\\s*(?=(?:i |we )?(?:just )?(?:need|have to|want|gotta|should|must|do\\b|get\\b|finish))','gi');let m;const cuts=[];while(m=win.exec(text))cuts.push({i:m.index,e:win.lastIndex,a:m[1],b:m[2]});
 let rest=cuts.length?text.slice(0,cuts[0].i):text;
 cuts.forEach((c,i)=>{const from=clockOf(c.a,Math.max(0,now-180)),to=clockOf(c.b,(from??now)+1),end=cuts[i+1]?.i??text.length,part=text.slice(c.e,end),stop=part.search(/[.!?\n]/),list=stop<0?part:part.slice(0,stop);if(stop>=0)rest+='. '+part.slice(stop+1);if(from===null||to===null)return;
  for(const x of list.split(/,|\band then\b|\band\b(?! (?:arms|abs|curls|eat)\b)/i)){const t=tidy(x.replace(/^\s*from\b/i,'').replace(/\b(?:and|then|from)\s*$/i,''));if(t.length<3)continue;const b=mentioned(t,k)[0];b?add1({type:'win',id:b.id,from,to}):add1({type:'todo',t,from,to,len:lenOf(x)||30})}});
 const parts=rest.replace(/\s+(?=(?:and |but |so |then |also )*(?:i'm|i am|i need|i have|i already|i just|i can|i don|i won|he's|she's|they're|we're|skip|cancel|move|push)\b)/gi,'\n').split(/[.;!?\n]+|,|\b(?:but|so)\b|\band (?!(?:arms|abs|curls|eat)\b)|\bthen\b/i).map(x=>x.trim()).filter(x=>x.replace(/\b(?:and|also|then|so|okay|ok|oh|hey|like|um|uh|yeah|well|i|today|now)\b|[^a-z0-9]/gi,'').length>1);
 let mood=null;
 for(const x of parts){const l=x.toLowerCase();if(/\b(?:didn'?t (?:expect|think|know|realize)|was(?:n'?t)? supposed|thought|expected)\b/.test(l)||/^(?:and |so |but )*(?:i |we )?(?:don'?t|do not) (?:need|have) to(?: do)?(?: that| it| this)?$/.test(l))continue;let bs=mentioned(x,k),r=RANGE.exec(l),len=lenOf(l),at=null,from=null;
  const pm=/\b(?:tonight|this evening)\b/.test(l),ref=pm?Math.max(now,17*H):Math.max(0,now-30);
  if(r){at=clockOf(r[1],ref);const e=at===null?null:clockOf(r[2],at+1);if(e)len=e-at}
  else if(r=new RegExp('\\b(?:until|till|til)\\s+('+TM+')','i').exec(l)){const e=clockOf(r[1],now+1);if(e){at=now;len=e-now}}
  else if(r=new RegExp('\\b(?:at|to|around|by|like)\\s+(?:like |around |about )?('+TM+')(?!\\s*(?:hours?|hrs?|min|cards|people|orders))(?![\\w:])','i').exec(l))at=clockOf(r[1],ref);
  else if(r=/\b(\d{1,2}(?::\d\d)?\s*[ap]m)\b/i.exec(l))at=clockOf(r[1],ref);
  if(at===null&&pm)from=20*H;else if(at===null&&/\blater\b/.test(l))from=Math.min(Math.ceil((now+150)/30)*30,22*H);
  if(/\bday off\b|\b(?:clear|cancel)(?:ing)? (?:my|the|everything|all)(?: whole| entire)?(?: day)?\s*$/.test(l)){add1({type:'offday'});continue}
  if(/\b(?:tired|sick|exhausted|hung ?over|low energy|burn(?:t|ed) out|light day|easy day|rough night)\b/.test(l)){add1({type:'light'});continue}
  if(/\b(?:woke|waking|got|getting) up\b/.test(l)&&!bs.some(b=>!b.always)){add1({type:'wake',at:at!==null&&at<=now?at:now});continue}
  const here=/\b(?:coming|comes|come over|pulling up|pulls up|stopping by|stops by|swinging by|arriving|visiting|showing up|(?:be|is|'s) (?:over|here)|pull up)\b/.test(l),me=/^(?:and |but |so |then |also |actually )*(?:i\b|i'm|we\b|we're|my\b|me\b)/.test(l),them=!me&&/(?:\b(?:is|are|will be)|'s|'re)\s+(?:\w+ly |already |just |right now )*\w+ing\b|\b(?:he|she|they|someone|somebody)\b.{0,20}\b(?:did|has|got|handled|took|will|doing)\b/.test(l);
  let cue=null;
  if(here)bs=[];
  if(bs.length){if(them)cue='theirs';else if(/\binstead of\b/.test(l)){const q=mentioned(l.split('instead of')[1],k);for(const b of q)add1({type:'off',id:b.id});bs=bs.filter(b=>!q.includes(b));cue='on'}
   else if(at!==null)cue=SKIP.test(l)&&!/\b(?:until|till)\b/.test(l)?'off':'at';else if(DID.test(l)&&!NEED.test(l))cue='done';else if(SKIP.test(l))cue='off';else if(from!==null)cue='later';else if(/\b(?:first|right now|next)\b/.test(l))cue='now';else if(NEED.test(l)||/\badd\b|\bstill\b/.test(l))cue='on';
   else cue=mood;
   if(cue){mood=cue;for(const b of bs){if(cue==='done')add1({type:'done',id:b.id});else if(cue==='theirs')add1({type:'off',id:b.id,why:'someone else has it'});else if(cue==='off')add1({type:'off',id:b.id});else if(cue==='at')add1({type:'at',id:b.id,at,len:len&&RANGE.test(l)?len:null});else if(cue==='later')add1({type:'win',id:b.id,from,to:Math.min(from+240,28*H)});else if(cue==='now')add1({type:'at',id:b.id,at:Math.ceil(now/5)*5});else if(cue==='on')add1({type:'on',id:b.id})}continue}}
  if(at!==null){let t=x;for(const q of [RANGE,new RegExp('\\b(?:at|to|around|by|until|till|til|like)\\s+(?:like |around |about )?'+TM,'i'),/\b\d{1,2}(?::\d\d)?\s*[ap]m\b/i,LENX,/\b(?:tonight|this evening|today)\b/i])t=t.replace(q,' ');
   t=tidy(t.replace(/^\s*(?:and\s+)?i(?:'m| am| have| got| gotta)\b\s*(?:a |an |to )?/i,'').replace(/^\s*there(?:'s| is)\s+(?:a |an )?/i,'').replace(/\b(?:is|'s)\s+(?=coming|stopping|visiting)/i,' '))||'Busy';if(/^(?:busy|gone|out|unavailable|not (?:home|here|free|available))\b/i.test(t))t='Busy';
   if(here)t=t.replace(/ coming$/i,' coming over');add1({type:'ev',t:t.slice(0,60),s:Math.max(0,at),len:len||(here?120:60)});mood=null;continue}
  if(!SKIP.test(l)&&new RegExp('^(?:'+VERB+')\\b','i').test(tidy(x))&&!here){add1({type:'todo',t:tidy(x).slice(0,80),from,to:from?28*H:null,len:len||30});continue}
  if(here)huh.push(x+' (what time?)');else if(x.split(/\s+/).length>2)huh.push(x)}
 return{out,huh}}
const describe=a=>{const n=a.id?blk(a.id)?.t:a.t;return{done:`${n}: already done`,off:`${n}: off today${a.why?', '+a.why:''}`,on:`${n}: on today`,at:`${n}: at ${a.at!=null?shortT(a.at):''}`,win:`${n}: between ${shortT(a.from||0)} and ${shortT(a.to||0)}`,ev:`${n}: ${shortT(a.s||0)} to ${shortT((a.s||0)+(a.len||0))}`,todo:`Add: ${n}${a.from?`, between ${shortT(a.from)} and ${shortT(a.to)}`:''}`,wake:`Start the day at ${shortT(a.at||0)}`,light:'Light day: keep set times and meals, drop the rest',offday:'Day off: clear everything'}[a.type]};

// Moves what is left of today to after now. Finished things stay put.
function replan(v,k,now,P){const ids=new Set(Object.keys(v.done||{}));v.ov??={};
 v.ov.re={m:now,keep:P.blocks.filter(b=>ids.has(b.id)&&!b.h&&b.c!=='open').map(b=>{const s=Math.min(b.s,now-5);return{id:b.id,s,len:Math.max(5,Math.min(b.e-b.s,now-s)),t:b.t,c:b.c,sub:b.sub||''}}),gone:[...(v.ov.re?.gone||[]),...P.blocks.filter(b=>blk(b.id)?.always&&b.e<=now&&!ids.has(b.id)).map(b=>b.id)]}}
let before=null;
function applyDay(k,list){const c=clock(),live=k===c.k;const moved=[];before={k,day:S.days[k]?clone(S.days[k]):null,items:[]};
 edit('days',k,v=>{v.done??={};for(const a of list)if(a.type==='done')v.done[a.id]=1});const P=plan(k);
 edit('days',k,v=>{v.ov??={};v.ov.b??={};const B=v.ov.b,put=(id,x)=>{B[id]={...B[id],...x}};
  for(const a of list){if(a.type==='off')put(a.id,{on:false});else if(a.type==='on')put(a.id,{on:true});else if(a.type==='at'){delete B[a.id]?.from;delete B[a.id]?.to;put(a.id,{on:true,at:a.at,...(a.len?{len:a.len}:{})})}else if(a.type==='win'){delete B[a.id]?.at;put(a.id,{on:true,from:a.from,to:a.to})}
   else if(a.type==='ev')v.ev=[...(v.ev||[]),{id:uid(),t:a.t,s:a.s,len:a.len}];else if(a.type==='wake')v.ov.wake=a.at;else if(a.type==='offday'){v.ov.mode='off';v.ov.b={}}
   else if(a.type==='light')for(const b of BL())if(use(b,k,opt(k))&&b.when!=='set'&&!b.always&&b.c!=='calm')put(b.id,{on:false})}
  if(live&&c.m>P.wake)replan(v,k,c.m,P)});
 for(const a of list)if(a.type==='todo'){const id=uid(),hrs=local1(a.t)[0]?.hours||'any',o=a.from?{day:k,s:a.from}:opening(a.len,k,0,true,hrs)||(hrs!=='any'&&opening(a.len,add(k,1),0,false,hrs))||opening(a.len,k,0,true)||{day:add(k,1),s:20*H};if(o.day!==k)moved.push(`${a.t} fits better ${when({...o}).replace(/^T/,'t')}.`);before.items.push(id);edit('items',id,v=>Object.assign(v,{t:a.t,slot:guess(a.t.toLowerCase()),step:'',at:Date.now(),kind:'todo',len:a.len,fixed:false,hrs,...o,...(a.from?{from:a.from,to:a.to}:{})}))}
 const Q=plan(k),hs=Q.blocks.filter(b=>b.h&&b.id!=='wind'),cl=hs.find((b,i)=>i&&b.s<hs[i-1].e);
 $('chgt').textContent=(live?'Today is updated.':'That day is updated.')+(cl?` ${cl.t} overlaps ${hs[hs.indexOf(cl)-1].t}.`:'')+(moved.length?' '+moved.join(' '):'')+(Q.missed.length?` No room for ${Q.missed.join(', ')}.`:'');$('chg').hidden=false;location.hash='now';setTimeout(()=>$('chg').scrollIntoView({block:'start'}),60)}
$('chgu').onclick=()=>{if(!before)return;for(const id of before.items)edit('items',id,v=>{v.kind='gone'});const b=before;before=null;edit('days',b.k,v=>{for(const q in v)delete v[q];Object.assign(v,b.day||{})});$('chg').hidden=true};
$('chgx').onclick=()=>{$('chg').hidden=true};
let found=[];
$('cgo').onclick=()=>{const c=clock(),t=$('ctext').value.trim();if(!t)return $('ctext').focus();$('ctext').blur();const r=hear(t,c.k,c.m);found=r.out;
 $('clist').innerHTML=(found.length?'<h3>Here’s what I heard</h3><p class="soft">Uncheck anything that’s wrong.</p>':'<h3>I didn’t catch a change</h3><p class="soft">Try short ones, like “skip the run” or “Sam’s coming at 7 for 2 hours.”</p>')+found.map((a,i)=>`<label class="row got"><input type="checkbox" id="cg${i}" checked><span>${esc(describe(a))}</span></label>`).join('')+(r.huh.length?`<p class="soft">Not sure about: ${esc(r.huh.join('; '))}</p>`:'')+(found.length?'<button class="go" id="cok">Update my day</button>':'');$('clist').scrollIntoView({block:'nearest'})};
$('clist').addEventListener('click',e=>{if(e.target.id==='cok'){const l=found.filter((_,i)=>$('cg'+i).checked);$('ctext').value='';$('clist').innerHTML='';found=[];applyDay(clock().k,l)}});

/* ---------- day templates ---------- */
const tpls=()=>U().tpl||[];
function drawChange(){$('tpls').innerHTML=tpls().map(t=>`<div class="row" style="justify-content:space-between"><button data-tuse="${esc(t.id)}">${esc(t.t)}</button><button class="plain" data-tdel="${esc(t.id)}">Remove</button></div>`).join('')||'<p class="soft">None yet. Set today up how you like it, then save it here.</p>'}
document.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;const c=clock();
 if('re'in d)applyDay(c.k,[]);else if('light'in d)applyDay(c.k,[{type:'light'}]);else if('offday'in d)applyDay(c.k,[{type:'offday'}]);
 else if(d.tdel)setup(u=>{u.tpl=u.tpl.filter(t=>t.id!==d.tdel)});
 else if(d.tuse){const t=tpls().find(t=>t.id===d.tuse);if(!t)return;before={k:c.k,day:S.days[c.k]?clone(S.days[c.k]):null,items:[]};const old=before,P=plan(c.k);edit('days',c.k,v=>{v.ov={...(v.ov||{}),mode:'normal',b:Object.fromEntries(BL().map(b=>[b.id,clone(t.b[b.id]||{on:false})]))};delete v.ov.wake;if(c.m>P.wake)replan(v,c.k,c.m,P)});before=old;$('chgt').textContent=`Today is now “${t.t}”.`;$('chg').hidden=false;location.hash='now'}});
$('tform').onsubmit=e=>{e.preventDefault();e.stopPropagation();const t=$('tname').value.trim(),k=clock().k,o=opt(k);if(!t)return;$('tname').blur();setup(u=>{const b={};for(const x of BL()){const n=use(x,k,o);b[x.id]=n?{on:true,...(n.when==='set'?{at:n.at,len:n.len}:{})}:{on:false}}u.tpl=[...(u.tpl||[]),{id:'t'+uid(),t,b}]});$('tname').value=''};

/* ---------- first setup by talking ---------- */
const EVN={1:[6],2:[2,4],3:[1,3,5],4:[1,2,4,5],5:[1,2,3,4,5],6:[1,2,3,4,5,6],7:[0,1,2,3,4,5,6]},ALT3=[2,4,6];
// [what people say, title, kind, first step, minutes, times a week, when, from, to]
const KNOWN=[
[/\b(?:work(?:ing)? out|workout|gym|lift(?:ing)?(?: weights)?|exercise|strength|weights)\b/,'Work out','body','Shoes on. One set counts.',45,3,'morning'],
[/\b(?:run|running|jog(?:ging)?)\b(?! (?:errands|a business|my business))/,'Run','body','Step outside. Keep it easy.',30,3,'flex',480,1200],
[/\b(?:walk(?:ing)?(?: (?:the|my) dog)?)\b/,'Walk','body','Shoes on, out the door.',30,7,'flex',480,1200],[/\byoga|stretch(?:ing)?\b/,'Stretch','body','Mat down. Five minutes counts.',15,7,'morning'],
[/\bsurf(?:ing)?\b/,'Surf','body','Check the report, load the board.',120,1,'flex',420,1080],[/\bskat(?:e|ing|eboard(?:ing)?)\b/,'Skate','body','Five warm-ups first.',45,2,'flex',600,1080],
[/\b(?:basketball|soccer|football|tennis|swim(?:ming)?|climb(?:ing)?|golf|bike|biking|cycling|dance|dancing|martial arts|boxing|jiu ?jitsu)\b/,null,'body','Pack your gear.',60,2,'flex',600,1260],
[/\b(?:class(?:es)?|school|lectures?|college)\b/,'School','work','Bag, water, go.',360,5,'set',480],[/\b(?:stud(?:y|ying)|homework|assignments?)\b/,'Study','work','Open the hardest thing first.',60,5,'flex',960,1380],
[/\b(?:stream(?:ing)?|go live)\b/,'Stream','work','Check camera and audio.',120,2,'set',1140],[/\b(?:content|videos?|reels?|tiktoks?|film(?:ing)?|edit(?:ing)?|youtube|post(?:ing)?)\b/,'Make content','music','Film one clip. Bad ones count.',60,3,'flex',720,1320],
[/\b(?:music|beats?|songs?|album|producing|mixing|sing(?:ing)?|rapping)\b/,'Make music','music','Open the project closest to done.',60,4,'flex',1080,1500],[/\b(?:guitar|piano|drums?|bass|violin|instrument)\b/,null,'music','Pick it up and play one thing you know.',15,7,'flex',1020,1500],
[/\b(?:draw(?:ing)?|paint(?:ing)?|art|design(?:ing)?|writ(?:e|ing))\b/,null,'music','Ten rough minutes.',45,3,'flex',1020,1440],[/\b(?:cod(?:e|ing)|side (?:project|hustle)|my business|start(?:ing)? a business|startup)\b/,'Side project','work','Do only the next small step.',90,4,'flex',1020,1440],
[/\bread(?:ing)?\b/,'Read','calm','Two pages.',20,7,'flex',1200,1560],[/\b(?:meditat(?:e|ing|ion)|pray(?:er|ing)?|journal(?:ing)?)\b/,null,'calm','Sit down. Three slow breaths.',10,7,'morning'],
[/\b(?:clean(?:ing)?|chores|laundry|dishes|tidy)\b/,null,'calm','Grab one bag. Start with the floor.',30,2,'flex',600,1200],[/\b(?:meal ?prep|cook(?:ing)?)\b/,'Cook','calm','Take the ingredients out.',45,3,'flex',960,1200],[/\b(?:grocer(?:y|ies))\b/,'Groceries','calm','Write the list first.',45,1,'flex',600,1200],
[/\b(?:financ(?:e|es|ial)|budget(?:ing)?|bills|save money|saving money|my money)\b/,'Money check','work','Enter yesterday, then close it.',10,7,'morning'],[/\b(?:church|temple|mosque)\b/,'Church','calm','Clothes out the night before.',90,1,'set',600],
[/\b(?:apply(?:ing)?|applications?|job (?:search|hunt(?:ing)?)|resume)\b/,'Job search','work','Open one listing.',60,4,'flex',600,1080],[/\b(?:my job|at work|i work|work(?:ing)? (?:from|at|\d|full|part|mon|week)|(?:have|go to) work|shift|9 ?(?:to|-) ?5)\b/,'Work','work','Bag, keys, water. Go.',480,5,'set',540]];
const DN2='(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:days?|s)?';
function daysIn(l){let m=new RegExp('\\b('+DN2+')\\s*(?:to|through|thru|-|–)\\s*('+DN2+')\\b').exec(l);const n=x=>['su','mo','tu','we','th','fr','sa'].indexOf(x.slice(0,2));
 if(m){const o=[];for(let i=n(m[1]),j=0;j<7;i=(i+1)%7,j++){o.push(i);if(i===n(m[2]))break}return o.sort()}
 if(/\b(?:every ?day|daily|each day|every (?:morning|night|evening)|7 days)\b/.test(l))return EVN[7];if(/\bweekdays?\b/.test(l))return EVN[5];if(/\bweekends?\b/.test(l))return[0,6];if(/\bevery other day\b/.test(l))return[0,2,4,6];
 const w={once:1,one:1,twice:2,two:2,three:3,four:4,five:5,six:6,couple:2,few:3};if(m=/\b(\d|once|one|twice|two|three|four|five|six|(?:a )?couple(?: of)?|(?:a )?few)(?: times| days)?(?: a| per| each| every)? ?week\b/.exec(l))return EVN[Math.min(7,+m[1]||w[m[1].replace(/^a | of$/g,'')]||3)];
 const s=[...new Set((l.match(new RegExp('\\b(?:sun|mon|tues|wednes|thurs|fri|satur)days?\\b','g'))||[]).map(n))].sort();return s.length?s:null}
function life(text){text=text.replace(/’/g,"'").replace(/\b([ap])\.m\.?/gi,'$1m');const r={blocks:[],todos:[],goals:[],wake:null,bed:null};let m;const low=text.toLowerCase();
 if(m=new RegExp("\\b(?:wake|get|waking|getting) up (?:at |around |by |like |about )*("+TM+')','i').exec(low)){const t=clockOf(m[1],240);if(t!==null)r.wake=t%1440}
 if(m=new RegExp("\\b(?:(?:in bed|asleep|sleep|to bed|bedtime)(?: is)? (?:at |around |by |like |about )*)("+TM+')','i').exec(low)){const x=m[1],q=/noon|midnight|[ap]m/.test(x)?clockOf(x):(h=>h===12?1440:h<=5?h*60+1440:(h+12)*60)(parseInt(x));if(q!=null)r.bed=q<720?q+1440:q}
 const used=new Set();let n3=0;
 const sents=text.replace(new RegExp('\\b('+DN2+')(?:,? and |, )(?='+DN2+'\\b)','gi'),'$1 & ').replace(/\s+(?=(?:and |also |then )*i (?:also |really )*(?:need|have to|want|gotta|should|work|go|like|usually|would)\b)/gi,'\n').split(/[.;!?\n]+/);
 for(const q of sents){const parts=q.split(/,|\band\b(?! \d)|\balso\b|\bplus\b|\bthen\b/i).map(x=>x.trim()).filter(x=>x.length>2),sd=parts.map(p=>daysIn(p.toLowerCase()));let last=null;
  parts.forEach((x,i)=>{const l=x.toLowerCase();if(/\b(?:wake|waking|get|getting) up\b|\b(?:sleep|asleep|bed|bedtime)\b/.test(l))return;
   const k=KNOWN.find(e=>e[0].test(l)),days=sd[i]||(k&&sd.slice(i+1).find(Boolean))||null,big=/\b(?:finish|launch|release|put out|save up|learn|build|open|publish|get (?:better|good) at|start) /.test(l),dated=!days&&/\b(?:today|tonight|tomorrow|next week|(?:by|on|this|next) (?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d)/.test(l),one=/\bonce\b(?! a)|\bone day\b/.test(l);
   if(k&&!dated&&!one){const t=k[1]||(w=>w[0].toUpperCase()+w.slice(1))(k[0].exec(l)[0]);if(big&&/\b(?:finish|launch|release|put out|publish|build)\b/.test(l))r.goals.push({t:tidy(x),of:t});if(used.has(t))return;used.add(t);
    const rg=RANGE.exec(l.replace(/\d+(?: or \d+)? times.*/,'')),a=rg?clockOf(rg[1],k[6]==='set'?360:480):(m=new RegExp('\\b(?:at|around) ('+TM+')','i').exec(l))?clockOf(m[1],/morning/.test(l)?300:/night|evening/.test(l)?1020:480):null,e=rg&&a!==null?clockOf(rg[2],a+1):null;
    let d=days||EVN[k[5]];if(!days&&k[5]===3&&n3++%2)d=ALT3;const len=e?e-a:lenOf(l)||k[4];
    const b={id:'b-'+uid(),t,c:k[2],step:k[3],days:[...d],len};if(a!==null)Object.assign(b,{when:'set',at:a});else if(/\bmorning\b/.test(l))b.when='morning';else if(/\b(?:night|evening)\b/.test(l))Object.assign(b,{when:'flex',from:1080,to:1500});else if(k[6]==='set')Object.assign(b,{when:'set',at:k[7]});else if(k[6]==='morning')b.when='morning';else Object.assign(b,{when:'flex',from:k[7],to:k[8]});
    if(b.when!=='set'&&len>=45)b.min=Math.round(len/10)*5;r.blocks.push(b);last=null;return}
   const t=tidy(x);if(t.length<4||/^(?:be|feel|have|am) /i.test(t))return;
   if(days){r.blocks.push({id:'b-'+uid(),t:tidy(x.replace(/\b(?:every ?day|daily|every (?:morning|night|evening|weekday)|(?:\w+ )?times? (?:a|per) week|once a week|twice a week|on weekends|on weekdays)\b/gi,'')).slice(0,60),c:'work',step:'',days:[...days],len:lenOf(l)||30,when:'flex',from:600,to:1320});return}
   if(big&&!dated){r.goals.push(last={t});return}
   if(dated||NEED.test(l)||new RegExp('^(?:'+VERB+')\\b','i').test(t)){r.todos.push(last={t,x});return}
   if(last&&t.split(' ').length<4){last.t+=' and '+t.toLowerCase();if(last.x)last.x+=' and '+x}})}
 return r}
let lifeR=null;
$('lgo').onclick=()=>{const t=$('ltext').value.trim();if(!t)return $('ltext').focus();$('ltext').blur();const r=lifeR=life(t),row=(p,i,a,b)=>`<label class="row got"><input type="checkbox" id="${p}${i}" checked><span><b>${esc(a)}</b><br><span class="soft">${esc(b)}</span></span></label>`;
 if(r.wake!==null)$('swake').value=tv(r.wake);if(r.bed!==null)$('sbed').value=tv(r.bed);
 const n=r.blocks.length+r.todos.length+r.goals.length;$('lout').innerHTML=n?`<h3>Here’s what I heard</h3><p class="soft">Uncheck anything that’s wrong. You can change days and times in Setup after.</p>`+r.blocks.map((b,i)=>row('lb',i,b.t,dayWord(b)+', '+(b.when==='set'?`${shortT(b.at)} to ${shortT(b.at+b.len)}`:dur(b.len)+(b.when==='morning'?', in the morning':'')))).join('')+r.todos.map((b,i)=>row('lt',i,b.t,'One time')).join('')+r.goals.map((b,i)=>row('lg',i,b.t,'Goal')).join(''):'<p class="soft">I didn’t catch anything specific. Try “I work 9 to 5 on weekdays, I want to work out 3 times a week and read every night,” or tap what fits below.</p>'};
/* ---------- events ---------- */
let gone=null;
function route(){const fresh=!S.meta.setup,h=location.hash.slice(1);tab=fresh?'start':['now','week','dump-it','goals','setup','change'].includes(h)?h:'now';
 for(const[a,b]of[['start','start'],['now','now'],['week','week'],['dump-it','dump'],['goals','goals'],['setup','setup'],['change','change']])$('v-'+b).hidden=a!==tab;
 document.querySelector('nav').hidden=fresh;$('undo').hidden=true;
 document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));document.activeElement?.blur?.();draw();scrollTo(0,0)}
addEventListener('hashchange',route);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.done)edit('days',d.k,v=>{v.done??={};const on=!v.done[d.done],p=picked(d.k,d.done),twin=p&&BL().find(x=>x.id!==d.done&&x.t.toLowerCase()===p.toLowerCase());if(on)v.done[d.done]=1;else delete v.done[d.done];if(twin){if(on)v.done[twin.id]=1;else delete v.done[twin.id]}});
 else if(d.pick)edit('days',d.k,v=>{v.pick??={};if(v.pick[d.b]===d.pick)delete v.pick[d.b];else v.pick[d.b]=d.pick});
 else if(d.go)location.hash=d.go;
 else if(d.day){sel=d.day;draw();$('dname').scrollIntoView({block:'start'})}
 else if('timer'in d){try{ac??=new AudioContext();ac.resume()}catch{}tm={end:Date.now()+15e5};local('rhythm-timer',tm);N?.timer(new Date(tm.end)).catch(()=>{});timer()}
 else if('stop'in d){tm=null;local('rhythm-timer',null);N?.timer(null).catch(()=>{});$('timer').replaceChildren();timer()}
 else if(d.rmev)edit('days',d.k,v=>{v.ev=(v.ev||[]).filter(x=>x.id!==d.rmev)});
 else if('sort'in d)sortDump();
 else if(d.next){const v=S.items[d.next],o=opening(v.len,v.day,v.s+v.len,false,v.hrs)||opening(v.len,v.day,v.s+v.len);if(o){edit('items',d.next,x=>{Object.assign(x,o,{fixed:false});delete x.from;delete x.to});say(`Moved to ${when(S.items[d.next])}.`)}else say('No opening in the next four weeks.')}
 else if(d.fin)edit('items',d.fin,v=>{v.kind='done'});
 else if(d.back)edit('items',d.back,v=>{v.kind='project'});
 else if(d.rm){gone=[d.rm,S.items[d.rm].kind];lost=null;edit('items',d.rm,v=>{v.kind='gone'});$('undo').hidden=false;$(tab==='goals'?'projects':'ideas').after($('undo'))}});
$('undob').onclick=()=>{if(gone){const[i,k]=gone;edit('items',i,v=>{v.kind=k})}if(lost){const[i,b]=lost;setup(u=>{u.blocks.splice(i,0,b)})}gone=lost=null;$('undo').hidden=true};
$('wprev').onclick=()=>{sel=add(sel,-7);draw()};$('wnext').onclick=()=>{sel=add(sel,7);draw()};
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.ov)edit('days',t.closest('[data-k]').dataset.k,v=>{v.ov??={};v.ov[d.ov]=d.ov==='mode'?t.value:+t.value});
 else if(d.o1){const k=t.closest('[data-k]').dataset.k;edit('days',k,v=>{v.ov??={};v.ov.b??={};const b=v.ov.b[d.o1]??={};b[d.f]=d.f==='on'?t.checked:+t.value})}
 else if(d.step){const x=t.value.trim();edit('items',d.step,v=>{v.step=x})}});
document.addEventListener('submit',e=>{if(['sform','tform'].includes(e.target.id))return;e.preventDefault();const f=e.target;document.activeElement?.blur();
 if(f.dataset.mv){const s=small(mins(f.elements.s.value)),day=f.elements.d.value,len=+f.elements.len.value;$('c-'+f.dataset.mv).open=false;edit('items',f.dataset.mv,v=>{Object.assign(v,{day,s,len,fixed:true});delete v.from;delete v.to});say(`Moved to ${when(S.items[f.dataset.mv])}.`)}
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

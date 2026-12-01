/* ප්‍රාතිමෝක්ෂ අධ්‍යයනය — සංශෝධන මාදිලිය (correction mode)
   Readers with the shared code can click a passage, type the corrected text and save it.
   Corrections live in this browser (localStorage) until downloaded as one HTML file,
   which is given to Claude to apply to the source files. The page itself is never changed
   on the server; after a refresh, saved corrections are shown again, highlighted. */
(function(){
'use strict';
const KEY='pm-edits-v1', CODE='2026';
const CONTENT_SEL='p, li, td, th, h3.vh, .place, .fitem>div, .fl>b, .fl>span, .pnt, .note, .thd h2';
const SKIP='.pv, .pali, .pnp, .ptext, .six, figure, nav, .rtabs, .sltog, .edui, .tag, .loading, .missing';
let st={name:'',ok:false,edits:[]};
try{Object.assign(st,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
if(!Array.isArray(st.edits))st.edits=[];
let on=false, pendingGo=null;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){toast('⚠️ මෙම browser එකේ සුරැකිය නොහැකි විය — ඉක්මනින් බාගන්න.')}};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').replace(/‍/g,'').replace(/\s+/g,' ').trim();
const lang=()=>{try{return (typeof S!=='undefined'&&S.lang)||'si'}catch(e){return 'si'}};
const hash=()=>location.hash.slice(1)||'home';
const isPage=()=>/^(r|i|m)-/.test(hash());

/* ---------- styles ---------- */
const css=`
.edbtn{position:relative}
.edbtn .edn{position:absolute;top:2px;right:0;min-width:1.05rem;height:1.05rem;padding:0 .25rem;border-radius:999px;background:var(--acc);color:#fff;font-size:.66rem;font-weight:700;line-height:1.05rem;text-align:center;display:none}
.edbtn.has .edn{display:block}
body.edon .edbtn{background:#fff;color:var(--c);border-radius:10px}
.edbar{position:fixed;left:0;right:0;top:var(--hh,56px);z-index:60;display:none;align-items:center;gap:.5rem;flex-wrap:wrap;padding:.5rem max(.8rem,env(safe-area-inset-left));background:var(--c);color:#fff;font-size:.86rem;box-shadow:0 4px 14px rgba(0,0,0,.18)}
body.edon .edbar{display:flex}
.edbar .msg{flex:1 1 12rem;font-weight:600;line-height:1.35}
.edbar button{font:inherit;font-size:.82rem;font-weight:700;border:0;border-radius:999px;padding:.42rem .8rem;background:rgba(255,255,255,.18);color:#fff;cursor:pointer}
.edbar button.pri{background:#fff;color:var(--cd)}
body.edon #main .edt{cursor:text;border-radius:4px;transition:box-shadow .12s,background .12s}
body.edon #main .edt:hover{box-shadow:0 0 0 2px var(--cl);background:var(--tint2)}
#main .ed-done{background:#DFF5E1!important;box-shadow:inset 3px 0 0 #2E9B4A;border-radius:4px}
[data-theme="night"] #main .ed-done{background:#1E3B28!important}
.sech .edtt{display:none;margin-left:.35rem;font-size:.85rem;padding:.1rem .35rem;border-radius:6px;background:var(--tint);cursor:pointer}
body.edon .sech .edtt{display:inline-block}
.edov{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
@media (min-width:700px){.edov{align-items:center}}
.edcard{background:var(--card);color:var(--ink);width:min(46rem,100%);max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:1rem 1.1rem 1.2rem;box-shadow:0 10px 40px rgba(0,0,0,.3)}
@media (min-width:700px){.edcard{border-radius:16px}}
.edcard h3{margin:.1rem 0 .6rem;font-size:1.05rem}
.edcard .loc{font-size:.78rem;color:var(--muted);margin-bottom:.6rem;line-height:1.45}
.edcard label{display:block;font-size:.8rem;font-weight:700;color:var(--muted);margin:.7rem 0 .25rem}
.edcard .old{background:var(--tint2);border:1px solid var(--line);border-radius:10px;padding:.6rem .7rem;line-height:1.7;font-size:.95rem;white-space:pre-wrap}
.edcard textarea,.edcard input{width:100%;font:inherit;font-size:.98rem;line-height:1.7;color:var(--ink);background:var(--card);border:1.5px solid var(--line);border-radius:10px;padding:.55rem .7rem}
.edcard textarea{min-height:9rem;resize:vertical}
.edcard textarea:focus,.edcard input:focus{outline:none;border-color:var(--c)}
.edcard .hint{font-size:.74rem;color:var(--muted);margin-top:.25rem}
.edcard .diff{border:1px dashed var(--line);border-radius:10px;padding:.6rem .7rem;line-height:1.8;font-size:.92rem}
.edcard .diff .r{margin:.1rem 0}
.edcard .diff .lb{font-size:.72rem;font-weight:700;color:var(--muted);margin-right:.3rem}
.edcard del,.edrep del{color:#B3261E;text-decoration:line-through;background:#FDE7E5;border-radius:3px}
.edcard ins,.edrep ins{color:#14632C;text-decoration:none;background:#CFF0D6;font-weight:600;border-radius:3px}
[data-theme="night"] .edcard del{background:#4A1F1C;color:#FFB4AB}
[data-theme="night"] .edcard ins{background:#1F4A2B;color:#A8F0B8}
.edcard .acts{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem}
.edcard .acts button{font:inherit;font-size:.9rem;font-weight:700;border-radius:999px;padding:.55rem 1.1rem;border:1.5px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.edcard .acts button.pri{background:var(--c);border-color:var(--c);color:#fff}
.edcard .acts button.dang{color:#B3261E;border-color:#F0B8B3}
.edcard .acts .sp{flex:1}
.edcard .err{color:#B3261E;font-size:.82rem;margin-top:.4rem;min-height:1em}
.edlist .it{border:1px solid var(--line);border-radius:12px;padding:.7rem .8rem;margin:.6rem 0}
.edlist .it .loc{margin:0 0 .35rem}
.edlist .it .meta{font-size:.74rem;color:var(--muted);margin-top:.35rem}
.edlist .it .row{display:flex;gap:.4rem;margin-top:.45rem}
.edlist .it .row button{font:inherit;font-size:.78rem;font-weight:700;border-radius:999px;padding:.3rem .75rem;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.edlist .empty{color:var(--muted);padding:1rem 0}
.edtoast{position:fixed;left:50%;bottom:5.5rem;transform:translateX(-50%);z-index:300;background:#222;color:#fff;padding:.6rem 1rem;border-radius:10px;font-size:.88rem;max-width:90vw;box-shadow:0 6px 20px rgba(0,0,0,.3)}
@media print{.edbar,.edbtn{display:none!important}}
`;
const stEl=document.createElement('style');stEl.textContent=css;document.head.appendChild(stEl);

/* ---------- small helpers ---------- */
function toast(m){const t=document.createElement('div');t.className='edtoast edui';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}
function overlay(html){const o=document.createElement('div');o.className='edov edui';o.innerHTML=`<div class="edcard" role="dialog" aria-modal="true">${html}</div>`;o.addEventListener('click',e=>{if(e.target===o)o.remove()});document.body.appendChild(o);return o}
function toMd(el){let s='';el.childNodes.forEach(n=>{if(n.nodeType===3)s+=n.nodeValue;else if(n.nodeType===1){const t=n.tagName;if(t==='BR')s+='\n';else if(t==='STRONG'||t==='B')s+='**'+toMd(n)+'**';else if(t==='MARK')s+='=='+toMd(n)+'==';else if(n.classList.contains('edtt'))return;else s+=toMd(n)}});return s}
function mdHtml(md){return esc(md).replace(/\*\*([\s\S]+?)\*\*/g,'<strong>$1</strong>').replace(/==([\s\S]+?)==/g,'<mark>$1</mark>').replace(/\n/g,'<br>')}
const plain=md=>md.replace(/\*\*|==/g,'');
const txt=el=>norm(plain(toMd(el)));
function stamp(t){const d=new Date(t);const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`}
/* word-level diff: returns [oldHtml,newHtml] with removed words <del> and added words <ins> */
function diff(a,b){
 const A=plain(a).split(/(\s+)/),B=plain(b).split(/(\s+)/),n=A.length,m=B.length;
 if(n*m>400000)return [esc(plain(a)),'<ins>'+esc(plain(b))+'</ins>'];
 const L=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=A[i]===B[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
 let i=0,j=0,o='',w='';
 while(i<n&&j<m){if(A[i]===B[j]){o+=esc(A[i]);w+=esc(B[j]);i++;j++}else if(L[i+1][j]>=L[i][j+1]){o+=/^\s+$/.test(A[i])?esc(A[i]):'<del>'+esc(A[i])+'</del>';i++}else{w+=/^\s+$/.test(B[j])?esc(B[j]):'<ins>'+esc(B[j])+'</ins>';j++}}
 while(i<n){o+=/^\s+$/.test(A[i])?esc(A[i]):'<del>'+esc(A[i])+'</del>';i++}
 while(j<m){w+=/^\s+$/.test(B[j])?esc(B[j]):'<ins>'+esc(B[j])+'</ins>';j++}
 return [o.replace(/<\/del>(\s*)<del>/g,'$1').replace(/\n/g,'<br>'),w.replace(/<\/ins>(\s*)<ins>/g,'$1').replace(/\n/g,'<br>')];
}

/* ---------- locating passages ---------- */
function resolve(el){const lv=el.querySelector(':scope > .lv');return lv||el}
function editables(scope){return [...scope.querySelectorAll(CONTENT_SEL)].filter(x=>!x.closest(SKIP)).map(resolve)}
function pageTitle(){const h=$('#main .thd h2');if(!h)return '';const lv=h.querySelector('.lv');return norm((lv||h).textContent)}
function crumb(){const c=$('#main .thd .tcrumb');return c?norm(c.textContent):''}
function secTitleOf(sec){const t=sec&&sec.querySelector('.sech .tt');if(!t)return '';const lv=t.querySelector('.lv');return txt(lv||t)}
function locate(el){
 const main=$('#main');const isTitle=!!el.closest('.sech');
 const sec=el.closest('.sec');const panel=el.closest('.tpanel');
 const tab=panel?panel.dataset.panel:'';
 const tb=tab?document.querySelector(`.rtab[data-tab="${tab}"] span`):null;
 let secs=panel?[...panel.querySelectorAll(':scope > .sec')]:[...main.querySelectorAll('.sec')];
 const si=sec?secs.indexOf(sec):-1;
 const scope=isTitle?null:(sec||el.closest('.thd')||main);
 const old=txt(el);
 let occ=0;
 if(scope){const same=editables(scope).filter(x=>txt(x)===old);occ=Math.max(0,same.indexOf(el))}
 return {hash:hash(),page:pageTitle(),crumb:crumb(),lang:lang(),tab,tabLabel:tb?norm(tb.textContent):'',sec:si,secTitle:secTitleOf(sec),kind:isTitle?'title':(el.closest('.thd')?'heading':el.tagName.toLowerCase()),occ};
}
function locText(e){return [e.crumb,e.page,e.tabLabel,e.sec>=0?(e.kind==='title'?'කොටසේ මාතෘකාව':e.secTitle):(e.kind==='heading'?'පිටුවේ මාතෘකාව':'')].filter(Boolean).map(esc).join(' › ')}
function findEl(e){
 const main=$('#main');if(!main)return null;
 if(e.kind==='heading'){const h=$('#main .thd h2');if(!h)return null;const r=resolve(h);return txt(r)===norm(e.old)||r.dataset.edid===e.id?r:null}
 const panel=e.tab?main.querySelector(`.tpanel[data-panel="${e.tab}"]`):null;
 let secs=panel?[...panel.querySelectorAll(':scope > .sec')]:[...main.querySelectorAll('.sec')];
 let sec=secs[e.sec];
 if(!sec||secTitleOf(sec)!==e.secTitle){const f=secs.find(s=>secTitleOf(s)===e.secTitle);if(f)sec=f;else if(e.kind==='title')return null}
 if(!sec)return null;
 if(e.kind==='title'){const t=sec.querySelector('.sech .tt');if(!t)return null;return resolve(t)}
 const own=editables(sec).filter(x=>x.dataset.edid===e.id);if(own.length)return own[0];
 const same=editables(sec).filter(x=>!x.dataset.edid&&txt(x)===norm(e.old));
 return same[e.occ]||same[0]||null;
}
function paint(el,e){
 if(e.kind==='title'){const keep=el.querySelector('.edtt');el.innerHTML=mdHtml(e.newMd);if(keep)el.appendChild(keep)}
 else el.innerHTML=mdHtml(e.newMd);
 el.dataset.edid=e.id;el.classList.add('ed-done');el.title='මුල් පාඨය: '+e.old;
}
function applyAll(){
 const main=$('#main');if(!main)return;
 if(on)main.querySelectorAll('.sech').forEach(b=>{if(!b.querySelector('.edtt')){const s=document.createElement('span');s.className='edtt edui';s.textContent='✏️';s.title='මාතෘකාව සංශෝධනය';(b.querySelector('.tt')||b).appendChild(s)}});
 if(on)editables(main).forEach(x=>x.classList.add('edt'));
 const h=hash(),lg=lang();
 for(const e of st.edits){if(e.hash!==h||e.lang!==lg)continue;const el=findEl(e);if(el)paint(el,e)}
 if(pendingGo){const e=st.edits.find(x=>x.id===pendingGo);pendingGo=null;if(e)goTo(e)}
 badge();
}
function goTo(e){
 if(e.tab){const b=document.querySelector(`.rtab[data-tab="${e.tab}"]`);if(b&&!b.classList.contains('on'))b.click()}
 const el=findEl(e);if(!el)return toast('මෙම පිටුවේ එම පාඨය සොයාගත නොහැකි විය.');
 const sec=el.closest('.sec');if(sec&&!sec.classList.contains('open')){const b=sec.querySelector('.sech');if(b)b.click();sec.classList.add('open')}
 paint(el,e);setTimeout(()=>el.scrollIntoView({block:'center',behavior:'smooth'}),80);
}

/* ---------- UI: header button + bar ---------- */
const btn=document.createElement('button');btn.className='iconbtn edbtn edui';btn.type='button';btn.setAttribute('aria-label','සංශෝධන මාදිලිය');btn.title='සංශෝධන මාදිලිය';
btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg><span class="edn"></span>';
const set=$('#setBtn');if(set)set.parentNode.insertBefore(btn,set);else document.body.appendChild(btn);
const bar=document.createElement('div');bar.className='edbar edui';
bar.innerHTML='<div class="msg">✏️ සංශෝධන මාදිලිය — වෙනස් කළ යුතු පාඨය ක්ලික් කරන්න</div><button type="button" data-a="list">📋 සංශෝධන (<span class="c">0</span>)</button><button type="button" class="pri" data-a="dl">⬇ බාගන්න</button><button type="button" data-a="off">✕ නවත්වන්න</button>';
document.body.appendChild(bar);
bar.addEventListener('click',e=>{const a=e.target.closest('button');if(!a)return;const k=a.dataset.a;if(k==='list')showList();else if(k==='dl')download();else if(k==='off')setOn(false)});
function badge(){const n=st.edits.length;btn.classList.toggle('has',n>0);btn.querySelector('.edn').textContent=n>99?'99+':n||'';const c=bar.querySelector('.c');if(c)c.textContent=n}
function pad(){const m=document.querySelector('main');if(!m)return;m.style.paddingTop='';if(!on)return;const base=parseFloat(getComputedStyle(m).paddingTop)||0;m.style.paddingTop=(base+bar.offsetHeight)+'px'}
addEventListener('resize',()=>{if(on)pad()});
function setOn(v){
 on=v;document.body.classList.toggle('edon',v);pad();
 if(!v){document.querySelectorAll('#main .edt').forEach(x=>x.classList.remove('edt'));document.querySelectorAll('.edtt').forEach(x=>x.remove())}
 applyAll();
 if(v&&!isPage())toast('ඛන්ධකයක්, ශික්ෂාපදයක් හෝ නිදාන කථා පිටුවක් විවෘත කර, පාඨය ක්ලික් කරන්න.');
}
btn.addEventListener('click',()=>{if(on)return setOn(false);if(st.ok&&st.name)return setOn(true);unlock()});

function unlock(){
 const o=overlay(`<h3>✏️ සංශෝධන මාදිලිය</h3><div class="loc">සංශෝධන කළ හැක්කේ සංශෝධන කේතය ඇති අයට පමණි. ඔබගේ සංශෝධන මෙම browser එකේ සුරැකී, "බාගන්න" ඔබා ගොනුවක් ලෙස ලබා ගත හැකි ය.</div>
 <label for="edc">සංශෝධන කේතය</label><input id="edc" type="password" inputmode="numeric" autocomplete="off">
 <label for="edname">ඔබගේ නම</label><input id="edname" type="text" autocomplete="name" value="${esc(st.name||'')}">
 <div class="err"></div><div class="acts"><button type="button" class="pri" data-a="go">ඇතුළු වන්න</button><button type="button" data-a="x">අවලංගු</button></div>`);
 const go=()=>{const c=o.querySelector('#edc').value.trim(),n=o.querySelector('#edname').value.trim();const er=o.querySelector('.err');
  if(c!==CODE){er.textContent='කේතය වැරදියි.';return}
  if(!n){er.textContent='කරුණාකර ඔබගේ නම ඇතුළත් කරන්න.';return}
  st.ok=true;st.name=n;save();o.remove();setOn(true);toast('සංශෝධන මාදිලිය ක්‍රියාත්මකයි.')};
 o.addEventListener('click',e=>{const a=e.target.closest('button');if(!a)return;if(a.dataset.a==='go')go();else o.remove()});
 o.addEventListener('keydown',e=>{if(e.key==='Enter')go();if(e.key==='Escape')o.remove()});
 setTimeout(()=>o.querySelector('#edc').focus(),30);
}

/* ---------- editing one passage ---------- */
function openEditor(el){
 const id=el.dataset.edid;let rec=id?st.edits.find(x=>x.id===id):null;
 const loc=rec||Object.assign(locate(el),{old:txt(el),oldMd:norm(toMd(el))});
 const cur=rec?rec.newMd:loc.oldMd;
 const o=overlay(`<h3>පාඨය සංශෝධනය</h3><div class="loc">${locText(loc)}</div>
 <label>දැනට ඇති (මුල්) පාඨය</label><div class="old">${mdHtml(loc.oldMd)}</div>
 <label for="ednew">නිවැරදි පාඨය</label><textarea id="ednew">${esc(cur)}</textarea>
 <div class="hint">**වචන** = තද අකුරු. වෙනස් කළ යුතු කොටස පමණක් වෙනස් කරන්න.</div>
 <label>වෙනස</label><div class="diff"></div>
 <label for="ednote">සටහන / හේතුව (අවශ්‍ය නම්)</label><input id="ednote" type="text" value="${esc(rec&&rec.note||'')}">
 <div class="err"></div>
 <div class="acts"><button type="button" class="pri" data-a="ok">සුරකින්න</button><button type="button" data-a="x">අවලංගු</button><span class="sp"></span>${rec?'<button type="button" class="dang" data-a="rm">සංශෝධනය ඉවත් කරන්න</button>':''}</div>`);
 const ta=o.querySelector('#ednew'),df=o.querySelector('.diff');
 const upd=()=>{const v=ta.value.trim();if(norm(v)===norm(loc.oldMd)){df.innerHTML='<span class="lb">වෙනසක් නැත</span>';return}const [a,b]=diff(loc.oldMd,v);df.innerHTML=`<div class="r"><span class="lb">පැරණි</span>${a}</div><div class="r"><span class="lb">නව</span>${b}</div>`};
 ta.addEventListener('input',upd);upd();
 o.addEventListener('click',e=>{const a=e.target.closest('button');if(!a)return;
  if(a.dataset.a==='x')return o.remove();
  if(a.dataset.a==='rm'){st.edits=st.edits.filter(x=>x!==rec);save();o.remove();toast('සංශෝධනය ඉවත් කළා. පිටුව නැවත පූරණය වෙයි.');setTimeout(()=>{if(typeof route==='function')route(true);else location.reload()},300);return}
  const v=ta.value.replace(/\r/g,'').trim();
  if(!v){o.querySelector('.err').textContent='පාඨය හිස් විය නොහැකි ය.';return}
  if(norm(v)===norm(loc.oldMd)&&!rec){o.querySelector('.err').textContent='වෙනසක් කර නැත.';return}
  const note=o.querySelector('#ednote').value.trim();
  if(rec){rec.newMd=v;rec.newText=plain(v);rec.note=note;rec.t=new Date().toISOString();rec.name=st.name}
  else{rec=Object.assign({id:'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)},loc,{newMd:v,newText:plain(v),note,name:st.name,t:new Date().toISOString()});st.edits.push(rec)}
  save();paint(el,rec);if(on)el.classList.add('edt');badge();o.remove();toast('සංශෝධනය සුරැකුණා ✓');
 });
 o.addEventListener('keydown',e=>{if(e.key==='Escape')o.remove()});
 setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length)},30);
}
document.addEventListener('click',e=>{
 if(!on)return;const t=e.target;if(t.closest('.edui:not(.edtt)'))return;
 const main=$('#main');if(!main||!main.contains(t))return;
 if(t.classList.contains('edtt')){e.preventDefault();e.stopPropagation();const tt=t.closest('.tt');if(tt)openEditor(resolve(tt));return}
 if(document.documentElement.dataset.pali==='1'&&t.closest('.pv')){toast('පාළි දර්ශනය සංශෝධනය කළ නොහැකි ය — එය මූලාශ්‍රයෙන් ම එයි.');return}
 if(t.closest('.rtab, .pn a, .sltog, .plfab, .sech, .tcrumb a'))return;
 let el=t.closest(CONTENT_SEL);if(!el||!main.contains(el)||el.closest(SKIP))return;
 if(!isPage())return;
 el=resolve(el);e.preventDefault();e.stopPropagation();openEditor(el);
},true);

/* ---------- list of corrections ---------- */
function itemHtml(e,i){const [a,b]=diff(e.oldMd,e.newMd);return `<div class="it" data-i="${i}"><div class="loc">${locText(e)}</div><div class="diff"><div class="r"><span class="lb">පැරණි</span>${a}</div><div class="r"><span class="lb">නව</span>${b}</div></div>${e.note?`<div class="meta">📝 ${esc(e.note)}</div>`:''}<div class="meta">${esc(e.name||'')} · ${stamp(e.t)}</div><div class="row"><button type="button" data-a="go">යන්න</button><button type="button" data-a="rm">ඉවත් කරන්න</button></div></div>`}
function showList(){
 const o=overlay(`<h3>📋 සංශෝධන ලැයිස්තුව (${st.edits.length})</h3><div class="loc">පැරණි පාඨයේ ඉවත් කළ වචන <del>රතු පාටින්</del> ද, නව පාඨයේ එක් කළ වචන <ins>කොළ පාටින්</ins> ද පෙන්වයි.</div>
 <div class="edlist">${st.edits.length?st.edits.map(itemHtml).join(''):'<div class="empty">තවම සංශෝධන නැත.</div>'}</div>
 <div class="acts"><button type="button" class="pri" data-a="dl">⬇ බාගන්න</button><button type="button" data-a="cp">📋 පිටපත් කරන්න</button><button type="button" data-a="x">වසන්න</button><span class="sp"></span>${st.edits.length?'<button type="button" class="dang" data-a="clr">සියල්ල මකන්න</button>':''}</div>`);
 o.addEventListener('click',e=>{const a=e.target.closest('button');if(!a)return;const k=a.dataset.a;
  if(k==='x')return o.remove();
  if(k==='dl')return download();
  if(k==='cp')return copyAll();
  if(k==='clr'){if(confirm('සියලු සංශෝධන මකා දමන්නද? පළමුව "බාගන්න" කර ඇති බව තහවුරු කරගන්න. මෙය ආපසු හැරවිය නොහැකි ය.')){st.edits=[];save();o.remove();badge();if(typeof route==='function')route(true)}return}
  const it=a.closest('.it');if(!it)return;const rec=st.edits[+it.dataset.i];if(!rec)return;
  if(k==='go'){o.remove();if(hash()===rec.hash)goTo(rec);else{pendingGo=rec.id;location.hash=rec.hash}}
  if(k==='rm'){st.edits.splice(+it.dataset.i,1);save();o.remove();badge();if(typeof route==='function')route(true);showList()}
 });
}

/* ---------- export ---------- */
function report(){
 const now=new Date();const by={};st.edits.forEach(e=>{(by[e.hash]=by[e.hash]||[]).push(e)});
 const names=[...new Set(st.edits.map(e=>e.name).filter(Boolean))].join(', ');
 const body=Object.values(by).map(g=>`<section><h2>${esc([g[0].crumb,g[0].page].filter(Boolean).join(' › '))}</h2>${g.map(e=>{const [a,b]=diff(e.oldMd,e.newMd);return `<div class="it"><div class="loc">${esc([e.tabLabel,e.sec>=0?(e.kind==='title'?'කොටසේ මාතෘකාව':e.secTitle):'පිටුවේ මාතෘකාව'].filter(Boolean).join(' › '))}</div><div class="r"><span class="lb">පැරණි</span><div>${a}</div></div><div class="r"><span class="lb">නව</span><div>${b}</div></div>${e.note?`<div class="note">📝 ${esc(e.note)}</div>`:''}<div class="meta">${esc(e.name||'')} · ${stamp(e.t)} · #${esc(e.hash)}</div></div>`}).join('')}</section>`).join('');
 const data=JSON.stringify({app:'pratimoksha',kind:'corrections',v:1,exported:now.toISOString(),editors:names,edits:st.edits}).replace(/</g,'\\u003c');
 return `<!DOCTYPE html><html lang="si"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ප්‍රාතිමෝක්ෂ අධ්‍යයනය — සංශෝධන (${st.edits.length})</title>
<style>body{font-family:"Noto Sans Sinhala","Iskoola Pota",system-ui,sans-serif;background:#FFFBEA;color:#3A3210;margin:0;padding:1.2rem;line-height:1.75}main{max-width:52rem;margin:auto}h1{font-size:1.35rem;margin:.2rem 0}.sub{color:#6E6233;font-size:.9rem;margin-bottom:1rem}h2{font-size:1.05rem;margin:1.6rem 0 .4rem;color:#6A5206;border-bottom:2px solid #F1E6B5;padding-bottom:.2rem}.it{background:#fff;border:1px solid #F1E6B5;border-radius:12px;padding:.8rem .9rem;margin:.7rem 0}.loc{font-size:.8rem;color:#6E6233;margin-bottom:.4rem}.r{display:flex;gap:.6rem;margin:.25rem 0}.lb{flex:0 0 3rem;font-size:.75rem;font-weight:700;color:#6E6233;padding-top:.2rem}del{color:#B3261E;text-decoration:line-through;background:#FDE7E5;border-radius:3px}ins{color:#14632C;text-decoration:none;background:#CFF0D6;font-weight:600;border-radius:3px}.note{font-size:.85rem;margin-top:.3rem}.meta{font-size:.75rem;color:#8A7D4A;margin-top:.3rem}.key{font-size:.85rem;background:#fff;border:1px solid #F1E6B5;border-radius:10px;padding:.5rem .8rem}</style></head>
<body><main><h1>ප්‍රාතිමෝක්ෂ අධ්‍යයනය — සංශෝධන</h1><div class="sub">සංශෝධන ${st.edits.length} · ${esc(names)} · ${stamp(now)}</div>
<div class="key">පැරණි පාඨයේ ඉවත් කළ වචන <del>රතු පාටින්</del> · නව පාඨයේ එක් කළ වචන <ins>කොළ පාටින්</ins></div>${body}</main>
<script type="application/json" id="pm-edits-data">${data}<\/script></body></html>`;
}
async function download(){
 if(!st.edits.length)return toast('බාගැනීමට සංශෝධන නැත.');
 const d=new Date(),p=n=>String(n).padStart(2,'0');
 const fname=`pratimoksha-corrections-${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.html`;
 const html=report();
 try{
  if(window.claude&&typeof window.claude.use==='function'){
   const dl=await window.claude.use('downloads');
   if(dl){try{await dl.save({filename:fname,data:html});toast('ගොනුව බාගත්තා ✓ — එය Claude වෙත ලබා දෙන්න.');return}
    catch(err){const c=err&&err.code;if(c==='declined')return toast('බාගැනීම අවලංගු කළා.');if(c==='rate_limited')return toast('මොහොතකින් නැවත උත්සාහ කරන්න.');if(c==='host_unavailable')return toast('මෙම app එකෙන් ගොනු සුරැකිය නොහැකි ය — browser එකකින් හෝ පරිගණකයෙන් විවෘත කරන්න, නැත්නම් "පිටපත් කරන්න" භාවිත කරන්න.')}}
  }
 }catch(e){}
 // iPhone / iPad (also the installed app, offline): the share sheet's "Save to Files" is the reliable way to keep a file
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&navigator.canShare){try{const f=new File([html],fname,{type:'text/html'});
  if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:fname});toast('ගොනුව සුරැකුවා ✓ — "Save to Files" මගින් සුරැකූ ගොනුව Claude වෙත දෙන්න.');return}}
  catch(e){if(e&&e.name==='AbortError')return toast('බාගැනීම අවලංගු කළා.')}}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download=fname;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);toast('ගොනුව බාගත්තා ✓ — එය Claude වෙත ලබා දෙන්න.')}
 catch(e){toast('බාගත නොහැකි විය — "පිටපත් කරන්න" භාවිත කරන්න.')}
}
async function copyAll(){
 if(!st.edits.length)return toast('පිටපත් කිරීමට සංශෝධන නැත.');
 const txt=st.edits.map((e,i)=>`${i+1}. [#${e.hash}] ${[e.crumb,e.page,e.tabLabel,e.sec>=0?e.secTitle:''].filter(Boolean).join(' › ')}\nපැරණි: ${plain(e.oldMd)}\nනව: ${plain(e.newMd)}${e.note?'\nසටහන: '+e.note:''}\n(${e.name||''} · ${stamp(e.t)})`).join('\n\n')+'\n\n---\n'+JSON.stringify({app:'pratimoksha',kind:'corrections',v:1,edits:st.edits});
 try{await navigator.clipboard.writeText(txt);toast('පිටපත් කළා ✓ — Claude චැට් එකට paste කරන්න.')}
 catch(e){const o=overlay(`<h3>පිටපත් කරන්න</h3><div class="loc">පහත පාඨය සම්පූර්ණයෙන් තෝරා පිටපත් කර Claude වෙත යවන්න.</div><textarea readonly style="min-height:16rem">${esc(txt)}</textarea><div class="acts"><button type="button" data-a="x">වසන්න</button></div>`);o.querySelector('textarea').select();o.addEventListener('click',ev=>{if(ev.target.closest('button'))o.remove()})}
}

/* ---------- keep corrections visible after every render ---------- */
const main=$('#main');
if(main)new MutationObserver(()=>applyAll()).observe(main,{childList:true});
if(window.claude&&typeof window.claude.use==='function'){try{window.claude.use('downloads')}catch(e){}}
applyAll();
})();

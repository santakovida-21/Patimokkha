/* Pātimokkha Study — search in three modes.
   name : rule and khandhaka names (instant)
   text : every word of every page (optionally the Pāḷi too), grouped by page
   list : numbered lists — "10" / "දස" / "ten" finds every list of ten, with its items
   The text/list index (data/sx-*.js) is built at build time and loaded on first use. */
(function(){
'use strict';
const A=window.PMA, D=window.PM_INDEX;
if(!A||!D)return;
const $=s=>document.querySelector(s);
const esc=A.esc, L=A.L;
const lang=()=>A.S.lang;
const t=(si,en,zh)=>lang()==='si'?si:lang()==='zh'?(zh||en):en;
const KEY='pm-smode', PKEY='pm-spali';
let mode='name', withPali=false;
try{mode=localStorage.getItem(KEY)||'name';withPali=localStorage.getItem(PKEY)==='1'}catch(e){}
if(!['name','text','list'].includes(mode))mode='name';

/* ---------- folding: case, Roman diacritics, ZWJ/ZWNJ ---------- */
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ‌‍]/g,'').replace(/\s+/g,' ');
function foldMap(s){ // folded string + index back into the original
  let f='',m=[];
  for(let i=0;i<s.length;i++){let c=s[i];
    if(/[\uD800-\uDBFF]/.test(c)&&i+1<s.length){c+=s[i+1]}
    const fc=fold(c);for(let j=0;j<fc.length;j++){f+=fc[j];m.push(i)}
    if(c.length===2)i++}
  return {f,m};
}

/* ---------- index loading ---------- */
const IDX={}, LOADING={};
function load(name){
  if(IDX[name])return Promise.resolve(IDX[name]);
  if(LOADING[name])return LOADING[name];
  return LOADING[name]=new Promise((res,rej)=>{
    const done=()=>{const x=(window.PM_SX||{})[name];if(!x){delete LOADING[name];return rej()}
      x.fb=x.b.map(fold);
      x.fl=x.l.map(l=>fold(l[2]+' '+l[3].join(' ')));
      x.flab=x.l.map(l=>fold(l[2]+' '+x.s[l[0]][3]));
      IDX[name]=x;res(x)};
    if(window.PM_SX&&window.PM_SX[name])return done();
    if(window.PMPK&&PMPK.hasSx(name))return PMPK.loadSx(name).then(done,()=>{delete LOADING[name];rej()});
    const sc=document.createElement('script');const emb=document.getElementById('src-'+name);
    sc.src=emb?URL.createObjectURL(new Blob([emb.textContent],{type:'text/javascript'})):'data/'+name+'.js';
    sc.onload=done;sc.onerror=()=>{delete LOADING[name];rej()};document.head.appendChild(sc);
  });
}
const txtName=()=>'sx-'+lang();
const piName=()=>'sx-pi-'+(lang()==='si'||A.S.script==='native'?'si':'ro');

/* ---------- numbers: digits and number words (Sinhala, Pāḷi, English, Chinese) ---------- */
const NUMW={
 2:'දෙක දෙකක් දෙකකි දෙකකින් දෙදෙනා දෙදෙනෙක් ද්වි දෙආකාර දෙවැදෑරුම් two dve dvi ද්වෙ 二 两',
 3:'තුන තුනක් තුනකි තුනකින් තුනෙන් තුන් තිදෙනා ත්‍රි ත්‍රිවිධ three tayo ti තයො ති 三',
 4:'සතර සතරක් සතරකි සතරකින් හතර හතරක් සිව් සිව්වැදෑරුම් චතු four catu cattaro චත්තාරො චතුර 四',
 5:'පහ පහක් පහකි පහකින් පහෙන් පස් පස්දෙනා පඤ්ච පංච five panca පඤ්චක 五',
 6:'සය සයක් සයකි සයකින් සයෙන් හය හයක් ෂට් six cha ඡ 六',
 7:'සත සතක් සතකි හත හතක් සප්ත සත් seven satta සත්ත 七',
 8:'අට අටක් අටකි අටකින් අටෙන් අෂ්ට eight attha අට්ඨ 八',
 9:'නවය නවයක් නවයකි nine nava 九',
 10:'දහය දහයක් දහයකි දහයකින් දසය දසයක් දස ten dasa 十',
 11:'එකොළොස එකොළහ එකොළොසක් eleven ekadasa එකාදස 十一',
 12:'දොළොස දොළහ දොළොසක් twelve dvadasa ද්වාදස 十二',
 13:'දහතුන දහතුනක් තෙළෙස් තෙළෙස thirteen terasa තෙරස 十三',
 14:'දහහතර තුදුස් තුදුස fourteen cuddasa චුද්දස 十四',
 15:'පහළොව පසළොස් fifteen pannarasa පන්නරස 十五',
 16:'දහසය සොළොස් සොළොස sixteen solasa සොළස 十六',
 17:'දහහත සප්තදශ සතළොස් seventeen sattarasa සත්තරස 十七',
 18:'දහඅට අටළොස් eighteen attharasa අට්ඨාරස 十八',
 20:'විස්ස විසි twenty visati වීසති 二十'
};
const W2N={};for(const n in NUMW)NUMW[n].split(' ').forEach(w=>{W2N[fold(w)]=+n});
const toks=s=>s.split(/[\s,.;:!?()“”"'‘’\-—–·/]+/).filter(Boolean);
function hasNum(f,n){return toks(f).some(w=>W2N[w]===n||w===String(n))}
function parseList(q){let n=null;const rest=[];
  toks(fold(q)).forEach(w=>{if(n==null&&/^\d{1,2}$/.test(w))n=+w;else if(n==null&&W2N[w])n=W2N[w];else rest.push(w)});
  return {n,rest}}

/* ---------- UI strings ---------- */
const TAB={story:['පෙළ','Text','经文'],att:['අට්ඨකථාව','Aṭṭhakathā','义注'],kkv:['කඞ්ඛාවිතරණී','Kaṅkhāvitaraṇī','疑惑度脱'],tbl:['අධිකරණ හා සමථ','Issues & settlements','诤事与灭诤']};
const tabName=g=>{const x=TAB[g];return x?t(x[0],x[1],x[2]):''};
const IC={
 name:'<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h7"/></svg>',
 text:'<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
 list:'<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h1.5v3M4 8h3M4 11.5c0-.8.7-1.5 1.5-1.5S7 10.7 7 11.5 4 14 4 14h3M4 17h3l-1.5 1.5c.8 0 1.5.6 1.5 1.3S6.3 21 5.5 21 4 20.5 4 20"/></svg>',
 go:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>'
};
function head(){
  const b=(m,ic,si,en,zh)=>`<button type="button" role="tab" data-sm="${m}" aria-selected="${mode===m}" class="${mode===m?'on':''}"><span class="sx-ic">${ic}</span><span>${t(si,en,zh)}</span></button>`;
  return `<div class="sx-head"><div class="sx-modes" role="tablist" aria-label="${esc(t('සෙවුම් ආකාරය','Search mode','搜索方式'))}">${b('name',IC.name,'නාම','Names','名称')}${b('text',IC.text,'අන්තර්ගතය','Content','内容')}${b('list',IC.list,'ලැයිස්තු','Lists','列表')}</div>${mode==='text'?`<label class="sx-opt"><input type="checkbox" data-spali ${withPali?'checked':''}><span>${t('පාළි පෙළ තුළ ද සොයන්න','Also search the Pāḷi text','同时搜索巴利原文')}</span></label>`:''}</div>`;
}
function ph(){return mode==='text'?t('පෙළ හා අටුවාව තුළ සොයන්න…','Search inside the text…','在内容中搜索…'):mode==='list'?t('අංකයක් — උදා. 10, දස…','A number — e.g. 10, ten…','数字 — 例如 10、十…'):A.u('search')}
const spin=msg=>`<div class="sx-msg"><span class="spin"></span>${esc(msg)}</div>`;
const hint=(ic,msg,ex)=>`<div class="sx-hint"><span class="sx-ic big">${ic}</span><p>${msg}</p>${ex||''}</div>`;

/* ---------- name mode (rules, khandhakas, Nidāna) ---------- */
function runName(raw){
  if(!raw)return hint(IC.name,t('ශික්ෂාපදයක, ඛන්ධකයක හෝ නිදාන කථාවේ නමින් සොයන්න.','Search by the name of a rule, a khandhaka or the Nidāna.','按学处、犍度或因缘谈的名称搜索。'));
  const q=fold(raw);
  const res=[];
  D.rules.forEach(r=>{const c=A.C[r.cat];
    if(fold([r.title.si,r.title.en,r.title.zh||'',r.pn,r.pnr,r.pt,r.ptr,c.en+' '+r.n,c.si+' '+r.n,String(r.g)].join(' ')).includes(q))
      res.push(`<a class="trule" href="#r-${r.id}"><span class="tn">${r.n}</span><span>${esc(L(r.title))}<br><span class="mini">${esc(L(c))}</span></span></a>`)});
  [['i-',D.intro||[]],['m-',(D.mv||[]).concat(D.cv||[])]].forEach(([pre,arr])=>arr.forEach(p=>{
    if(fold([p.title.si,p.title.en,p.title.zh||'',p.pi?p.pi.si+' '+p.pi.ro:'',p.grp?L(p.grp):''].join(' ')).includes(q))
      res.push(`<a class="trule" href="#${pre}${p.id}"><span class="tn">${p.n||'•'}</span><span>${esc(L(p.title))}<br><span class="mini">${esc(L(p.grp)||'')}</span></span></a>`)}));
  if(!res.length)return `<div class="empty">${A.u('nores')}</div>`+suggest(raw);
  return res.slice(0,120).join('');
}
function suggest(raw){return `<button type="button" class="sx-sugg" data-sm="text">${IC.text}<span>${t(`"${esc(raw)}" පෙළ තුළ සොයන්න`,`Search for "${esc(raw)}" inside the text`,`在内容中搜索“${esc(raw)}”`)}</span></button>`}

/* ---------- text mode ---------- */
let OPEN={};
function snippet(text,words){
  const {f,m}=foldMap(text);
  let at=-1,len=0;
  for(const w of words){const i=f.indexOf(w);if(i>=0&&(at<0||i<at)){at=i;len=w.length}}
  if(at<0)return esc(text.slice(0,160));
  const s=m[at],e=(m[at+len-1]??m[m.length-1])+1;
  const a=Math.max(0,s-70),b=Math.min(text.length,e+110);
  let out=(a>0?'…':'')+text.slice(a,b)+(b<text.length?'…':'');
  // mark every query word inside the snippet
  const seg=text.slice(a,b),fm=foldMap(seg),hits=[];
  words.forEach(w=>{let i=-1;while((i=fm.f.indexOf(w,i+1))>=0){hits.push([fm.m[i],(fm.m[i+w.length-1]??fm.m[fm.m.length-1])+1])}});
  hits.sort((x,y)=>x[0]-y[0]);
  let h='',p=0;for(const [x,y] of hits){if(x<p)continue;h+=esc(seg.slice(p,x))+'<mark>'+esc(seg.slice(x,y))+'</mark>';p=y}
  h+=esc(seg.slice(p));
  return (a>0?'…':'')+h+(b<text.length?'…':'');
}
function searchIdx(x,q,words,tag){
  const phrase=q,out=[];
  for(let i=0;i<x.fb.length;i++){const f=x.fb[i];
    if(!words.every(w=>f.includes(w)))continue;
    out.push({x,i,tag,ph:f.includes(phrase)?1:0});
    if(out.length>=1500)break}
  return out;
}
function runText(raw,x,px){
  if(!raw)return hint(IC.text,t('ශික්ෂාපද, ඛන්ධක හා නිදාන කථාවේ මුළු පෙළ හා අටුවාව තුළ වචනයක් හෝ වාක්‍ය ඛණ්ඩයක් සොයන්න.','Find a word or phrase anywhere in the rules, khandhakas and Nidāna — text and commentary.','在全部学处、犍度和因缘谈（经文与注释）中查找词语或短语。'),
    `<div class="sx-ex">${['සුදින්න','අර්ථ දහය','මෛථුන','කඨින'].map(w=>`<button type="button" data-sq="${esc(w)}">${esc(w)}</button>`).join('')}</div>`);
  const q=fold(raw).trim();if(q.length<2)return `<div class="sx-msg">${t('අකුරු දෙකක් හෝ වැඩියෙන් ලියන්න.','Type at least two letters.','请至少输入两个字。')}</div>`;
  const words=[...new Set(q.split(' ').filter(Boolean))];
  let hits=searchIdx(x,q,words,'t');
  if(px)hits=hits.concat(searchIdx(px,q,words,'p'));
  if(!hits.length)return `<div class="empty">${A.u('nores')}</div>`;
  // group by page hash, keep book order, phrase hits first inside a page
  const G=new Map();
  for(const h of hits){const sec=h.x.s[h.x.bs[h.i]],pg=h.x.p[sec[0]];const k=pg[0];
    if(!G.has(k))G.set(k,{pg,list:[],ord:h.tag==='t'?0:1});G.get(k).list.push(h)}
  const groups=[...G.values()];
  // order pages as in the main (translation) index
  const order={};x.p.forEach((p,i)=>order[p[0]]=i);
  groups.sort((a,b)=>(order[a.pg[0]]??1e9)-(order[b.pg[0]]??1e9));
  let html=`<div class="sx-sum">${t(`ස්ථාන ${hits.length>=1500?'1500+':hits.length} · පිටු ${groups.length}`,`${hits.length>=1500?'1500+':hits.length} places · ${groups.length} pages`,`${hits.length>=1500?'1500+':hits.length} 处 · ${groups.length} 页`)}</div>`;
  groups.slice(0,60).forEach(g=>{
    g.list.sort((a,b)=>b.ph-a.ph||(a.tag<b.tag?-1:a.tag>b.tag?1:0)||a.i-b.i);
    const pageT=(x.p[order[g.pg[0]]]||g.pg);
    const show=OPEN[g.pg[0]]?g.list:g.list.slice(0,3);
    html+=`<div class="sx-grp"><div class="sx-gh"><b>${esc(pageT[1])}</b><small>${esc(pageT[2])}<span class="sx-cnt">${g.list.length}</span></small></div>`;
    show.forEach(h=>{const sec=h.x.s[h.x.bs[h.i]];const txt=h.x.b[h.i];
      html+=`<a class="sx-hit" href="#${g.pg[0]}" data-go="${h.tag}|${h.x===x?'x':'p'}|${h.i}"><small>${h.tag==='p'?`<span class="sx-pl">${t('පාළි','Pāḷi','巴利')}</span>`:''}${esc([tabName(sec[2]),sec[3]].filter(Boolean).join(' › '))}</small><span>${snippet(txt,words)}</span></a>`});
    if(g.list.length>show.length)html+=`<button type="button" class="sx-more" data-more="${esc(g.pg[0])}">${t(`මෙම පිටුවේ තවත් ${g.list.length-show.length} ක්`,`${g.list.length-show.length} more on this page`,`本页还有 ${g.list.length-show.length} 处`)}</button>`;
    html+='</div>';
  });
  if(groups.length>60)html+=`<div class="sx-msg">${t('තවත් පිටු ඇත — සෙවුම තවත් නිශ්චිත කරන්න.','More pages match — make the search more specific.','还有更多页面 — 请缩小搜索范围。')}</div>`;
  return html;
}

/* ---------- list mode ---------- */
const QUICK=[2,3,4,5,6,7,8,9,10,12,13,17];
function runList(raw,x){
  const chips=n=>`<div class="sx-nums">${QUICK.map(k=>`<button type="button" data-sq="${k}" class="${n===k?'on':''}">${k}</button>`).join('')}</div>`;
  if(!raw)return hint(IC.list,t('ගණන් ලැයිස්තු: අංකයක් තෝරන්න — එම ගණනින් යුත් ලැයිස්තු (උදා. "අර්ථ දහය", "අන්තරාය දහය") ඒවායේ කරුණු සමඟ පෙන්වයි. අංකයක් සමඟ වචනයක් ද ලිවිය හැකි ය — උදා. "10 අර්ථ".','Pick a number — lists with that many items (e.g. "the ten reasons") are shown with their items. You can add a word too — e.g. "10 reasons".','选择一个数字 — 显示具有该数量条目的列表及其内容。也可加上词语 — 例如“10 义”。'),chips(null));
  const {n,rest}=parseList(raw);
  const res=[];
  for(let i=0;i<x.l.length;i++){const l=x.l[i];
    if(n!=null&&l[1]!==n&&!hasNum(x.flab[i],n))continue;
    if(rest.length&&!rest.every(w=>x.fl[i].includes(w)))continue;
    let sc=0;if(n!=null){if(l[1]===n)sc+=2;if(hasNum(x.flab[i],n))sc+=3}
    if(rest.length&&rest.every(w=>x.flab[i].includes(w)))sc+=2;
    res.push([sc,i])}
  res.sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
  let html=chips(n)+`<div class="sx-sum">${n!=null?t(`අංක ${n}`,`Number ${n}`,`数字 ${n}`)+' · ':''}${t(`ලැයිස්තු ${res.length}`,`${res.length} lists`,`${res.length} 个列表`)}</div>`;
  if(!res.length)return html+`<div class="empty">${A.u('nores')}</div>`;
  res.slice(0,80).forEach(([,i])=>{const l=x.l[i],sec=x.s[l[0]],pg=x.p[sec[0]];
    const items=l[3],more=items.length>12?items.length-12:0;
    html+=`<a class="sx-list" href="#${pg[0]}" data-go="l|x|${i}"><div class="sx-lh"><span class="sx-n">${l[1]}</span><div><b>${esc(l[2])}</b><small>${esc([pg[1],tabName(sec[2]),l[2]===sec[3]?'':sec[3]].filter(Boolean).join(' › '))}</small></div><span class="sx-ic go">${IC.go}</span></div><ol class="sx-items">${items.slice(0,12).map(s=>`<li>${esc(s)}</li>`).join('')}</ol>${more?`<small class="sx-mi">+${more}</small>`:''}</a>`});
  return html;
}

/* ---------- run ---------- */
let BOX=null,RAW='',timer=0,seq=0;
function run(raw,box){
  BOX=box;RAW=raw;
  clearTimeout(timer);
  if(mode==='name'){box.innerHTML=head()+`<div class="sx-res">${runName(raw)}</div>`;box.hidden=false;return}
  const my=++seq;
  const go=()=>{
    const need=[load(txtName())];if(mode==='text'&&withPali)need.push(load(piName()));
    const ready=need.every((p,i)=>IDX[i===0?txtName():piName()]);
    if(!ready){box.innerHTML=head()+spin(t('සෙවුම් දත්ත පූරණය වෙමින්…','Loading the search index…','正在载入搜索索引…'));box.hidden=false}
    Promise.all(need).then(([x,px])=>{if(my!==seq)return;
      box.innerHTML=head()+`<div class="sx-res">${mode==='text'?runText(raw,x,px):runList(raw,x)}</div>`;box.hidden=false})
    .catch(()=>{if(my!==seq)return;box.innerHTML=head()+`<div class="sx-msg err">${t('සෙවුම් දත්ත පූරණය කළ නොහැකි විය. Internet සම්බන්ධතාව බලා නැවත උත්සාහ කරන්න.','Could not load the search index. Check the connection and try again.','无法载入搜索索引，请检查网络后重试。')}</div>`;box.hidden=false});
  };
  if(raw&&(IDX[txtName()]))timer=setTimeout(go,140);else go();
}
function setMode(m){mode=m;try{localStorage.setItem(KEY,m)}catch(e){}OPEN={};$('#q').placeholder=ph();A.rerun()}

/* ---------- clicks inside the results panel ---------- */
const box=$('#sresults');
box.addEventListener('click',e=>{
  const sm=e.target.closest('[data-sm]');
  if(sm){e.stopPropagation();setMode(sm.dataset.sm);$('#q').focus();return}
  if(e.target.closest('[data-spali]')){withPali=e.target.closest('[data-spali]').checked;try{localStorage.setItem(PKEY,withPali?'1':'0')}catch(err){}A.rerun();return}
  const sq=e.target.closest('[data-sq]');
  if(sq){e.stopPropagation();$('#q').value=sq.dataset.sq;$('.hsearch').classList.add('has');A.rerun();$('#q').focus();return}
  const mo=e.target.closest('[data-more]');
  if(mo){e.stopPropagation();OPEN[mo.dataset.more]=1;const y=box.scrollTop;A.rerun();setTimeout(()=>{box.scrollTop=y},0);return}
  const a=e.target.closest('a[data-go]');
  if(a){e.preventDefault();e.stopPropagation();
    const [tag,w,i]=a.dataset.go.split('|');const x=w==='x'?IDX[txtName()]:IDX[piName()];
    box.hidden=true;$('#q').blur();
    if(tag==='l'){const l=x.l[+i],sec=x.s[l[0]];jump(x.p[sec[0]][0],sec[1],sec[2],[l[3][0]||l[2],l[2]],false,true)}
    else{const sec=x.s[x.bs[+i]],q=fold(RAW).trim();
      jump(x.p[sec[0]][0],sec[1],sec[2],[q,...q.split(' ')].filter(s=>s.length>1),tag==='p',false,x.b[+i])}
  }
},true);

/* ---------- jump to the place and highlight it ---------- */
const BLK='p,li,tr,td,h3,h4,h5,dd,dt,blockquote,figcaption,div';
function visible(el){return !!(el.offsetParent||el.getClientRects().length)}
function findIn(root,needles,block){
  const els=[...root.querySelectorAll(BLK)];
  const sq=s=>fold(s).replace(/[\s·]+/g,'');
  if(block){const fb=sq(block);const el=els.find(e=>sq(e.textContent)===fb);if(el)return el}
  for(const n of needles){const fn=sq(n);if(!fn)continue;
    const c=els.filter(e=>sq(e.textContent).includes(fn));
    const v=c.filter(visible),pool=v.length?v:c;const pick=pool.find(e=>!pool.some(o=>o!==e&&e.contains(o)));
    if(pick)return pick}
  return null;
}
function markWords(el,words){
  const fws=words.map(fold).filter(w=>w.length>1).sort((a,b)=>b.length-a.length);if(!fws.length)return;
  const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const nodes=[];let n;while((n=tw.nextNode()))nodes.push(n);
  nodes.forEach(node=>{const s=node.nodeValue;const {f,m}=foldMap(s);const hits=[];
    fws.forEach(w=>{let i=-1;while((i=f.indexOf(w,i+1))>=0)hits.push([m[i],(m[i+w.length-1]??m[m.length-1])+1])});
    if(!hits.length)return;hits.sort((a,b)=>a[0]-b[0]);
    const frag=document.createDocumentFragment();let p=0;
    hits.forEach(([a,b])=>{if(a<p)return;frag.appendChild(document.createTextNode(s.slice(p,a)));const mk=document.createElement('mark');mk.className='sx-mark';mk.textContent=s.slice(a,b);frag.appendChild(mk);p=b});
    frag.appendChild(document.createTextNode(s.slice(p)));node.parentNode.replaceChild(frag,node)});
}
function unmark(){document.querySelectorAll('mark.sx-mark').forEach(m=>{const p=m.parentNode;p.replaceChild(document.createTextNode(m.textContent),m);p.normalize()});document.querySelectorAll('.sx-flash').forEach(e=>e.classList.remove('sx-flash'))}
let jt=0;
function jump(hash,secIdx,tab,needles,pali,isList,block){
  if(location.hash!=='#'+hash)location.hash=hash;
  const t0=Date.now();clearInterval(jt);
  jt=setInterval(()=>{
    const main=$('#main');let sec=main&&main.querySelector('#s'+secIdx);
    if(!sec||main.querySelector('.loading')){if(Date.now()-t0>12000)clearInterval(jt);return}
    clearInterval(jt);unmark();
    if(tab){const tb=document.querySelector(`.rtab[data-tab="${tab}"]`);if(tb&&!tb.classList.contains('on'))tb.click()}
    if(!!pali!==!!A.S.pali){const pb=document.querySelector('[data-plbtn]');if(pb)pb.click()}
    sec=$('#main #s'+secIdx);if(!sec)return;
    if(!sec.classList.contains('open'))sec.classList.add('open');
    let el=findIn(sec,needles,isList?null:block);
    if(el&&!visible(el)&&el.closest('.sl-long')){const lb=sec.querySelector('[data-sl="long"]');if(lb)lb.click()}
    if(el&&!visible(el)&&el.closest('.sl-short')){const sb=sec.querySelector('[data-sl="short"]');if(sb)sb.click()}
    let target=el||sec;
    if(isList&&el){const box=el.closest('table,ol,ul');if(box&&sec.contains(box))target=box}
    if(!isList&&el)markWords(el,needles.slice(1).length?needles.slice(1):needles);
    target.classList.add('sx-flash');
    setTimeout(()=>{const top=document.getElementById('top'),rt=document.querySelector('#main .rtabs');const off=(top?top.offsetHeight:0)+(rt&&getComputedStyle(rt).position==='sticky'?rt.offsetHeight:0)+16;
      const y=target.getBoundingClientRect().top+scrollY-off-Math.max(0,(innerHeight-off-target.offsetHeight)/3);window.scrollTo({top:Math.max(0,y),behavior:'smooth'})},60);
    setTimeout(()=>target.classList.remove('sx-flash'),2600);
    setTimeout(unmark,9000);
  },120);
}
document.addEventListener('pointerdown',e=>{if(e.target.closest('#main')&&document.querySelector('mark.sx-mark')&&document.body.classList.contains('edon'))unmark()},true);

$('#q').addEventListener('keydown',e=>{if(e.key==='Enter'){const a=box.querySelector('.sx-res a');if(a){e.preventDefault();a.click()}}});
window.PMSearch={run,ph,mode:()=>mode};
$('#q').placeholder=ph();
})();

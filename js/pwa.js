/* Pātimokkha Study — install as an app and keep it working offline.
   Adds an "App" card to the settings sheet: (1) install on Android / Windows-Mac / iPhone-iPad,
   (2) download everything for offline use, plus a single offline HTML file (zip) for computers. */
(function(){
'use strict';
const SITE='https://santakovida-21.github.io/Patimokkha/';
const ZIP='download/pratimoksha-offline.zip';
const FLAG='pm-offline-v1';
const isFile=location.protocol==='file:';
const isArtifact=!isFile&&(!!window.claude||/claude/i.test(location.hostname));
const canSW=!isFile&&!isArtifact&&'serviceWorker' in navigator&&window.isSecureContext&&'caches' in window;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ua=navigator.userAgent;
const isIOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const myDev=isIOS?'ios':/Android/i.test(ua)?'android':'desktop';
const lang=()=>{const l=document.documentElement.lang||'si';return l.startsWith('zh')?'zh':l.startsWith('en')?'en':'si'};
const t=(si,en,zh)=>({si,en,zh})[lang()]||si;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mb=b=>(b/1048576).toFixed(b<10485760?1:0)+' MB';
const k=s=>`<span class="pwa-k">${s}</span>`;   // a button name, drawn like a key
const SZ={raw:69500000,gz:8700000,zip:8600000};

/* ---------- icons ---------- */
const I={
 android:'<svg viewBox="0 0 24 24"><path d="M5 11a7 7 0 0 1 14 0v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M5 12h14M8 4.5 6.8 2.8M16 4.5l1.2-1.7"/><circle cx="9.5" cy="8.5" r=".6" fill="currentColor"/><circle cx="14.5" cy="8.5" r=".6" fill="currentColor"/></svg>',
 desktop:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
 ios:'<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 5.5h3M11 18.5h2"/></svg>',
 down:'<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
 file:'<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 dot:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>',
 refresh:'<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
 ext:'<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
 x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
 pen:'<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
 wheel:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7M5.6 5.6l5 5M13.4 13.4l5 5M18.4 5.6l-5 5M10.6 13.4l-5 5"/></svg>'
};

let deferred=null;
const st={state:'idle',done:0,total:0,bytes:0,totalBytes:0,err:''};
try{if(localStorage.getItem(FLAG)==='1')st.state='ready'}catch(e){}

/* ---------- toast ---------- */
function toast(msg,btn,fn){
  let el=document.getElementById('pwaToast');
  if(!el){el=document.createElement('div');el.id='pwaToast';el.className='pwa-toast';el.setAttribute('role','status');document.body.appendChild(el)}
  el.innerHTML=`<span>${esc(msg)}</span>${btn?`<button type="button">${esc(btn)}</button>`:''}`;
  if(btn)el.querySelector('button').onclick=()=>{el.classList.remove('on');fn&&fn()};
  el.classList.add('on');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('on'),btn?12000:4000);
}

/* ---------- service worker ---------- */
if(canSW){
  const hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(()=>{if(st.state==='ready'||standalone())ensureAll(true)}).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(hadController)toast(t('App එකේ නව version එකක් ලැබුණා.','A new version of the app is ready.','应用已有新版本。'),t('නැවත පූරණය','Reload','重新载入'),()=>location.reload());
  });
}
if(!isFile)fetch('offline.json').then(r=>r.json()).then(j=>{if(j&&j.raw){SZ.raw=j.raw;SZ.gz=j.gz||SZ.gz;SZ.zip=j.zip||SZ.zip;paint()}}).catch(()=>{});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;paint();const m=document.querySelector('.pwa-ov');if(m)m._render()});
window.addEventListener('appinstalled',()=>{deferred=null;toast(t('App එක ස්ථාපනය කළා ✓','App installed ✓','应用已安装 ✓'));ensureAll(false);paint()});

/* ---------- download every file for offline use ---------- */
let running=null;
function ensureAll(quiet){
  if(!canSW)return Promise.resolve();
  if(running)return running;
  running=(async()=>{
    if(!navigator.onLine){if(!quiet){st.state='err';st.err=t('Internet සම්බන්ධතාවක් නැත. සම්බන්ධ වී නැවත උත්සාහ කරන්න.','No internet connection. Connect and try again.','没有网络连接，请联网后重试。');paint()}return}
    try{
      await navigator.serviceWorker.ready;
      const list=await (await fetch('offline.json',{cache:'no-store'})).json();
      if(list.raw){SZ.raw=list.raw;SZ.gz=list.gz||SZ.gz;SZ.zip=list.zip||SZ.zip}
      const files=Object.entries(list.files||{});
      const c=await caches.open('pm-app');
      const base=new URL('./',location.href).href;
      const need=[];let have=0,haveB=0;
      for(const [p,[h,size]] of files){
        const r=await c.match(base+p);
        if(r&&r.headers.get('x-pm-hash')===h){have++;haveB+=size}else need.push([p,h,size]);
      }
      Object.assign(st,{total:files.length,done:have,totalBytes:files.reduce((a,[,v])=>a+v[1],0),bytes:haveB,err:''});
      if(!need.length){finish();return}
      st.state='busy';paint();
      let i=0;
      const worker=async()=>{while(i<need.length){const [p,h,size]=need[i++];
        const r=await fetch(base+p,{cache:'no-cache'});if(!r.ok)throw new Error(p);
        const xh=r.headers.get('x-pm-hash');if(xh&&xh!==h)throw new Error(p);const hd=new Headers(r.headers);hd.set('x-pm-hash',h);
        await c.put(base+p,new Response(await r.blob(),{status:200,statusText:'OK',headers:hd}));
        st.done++;st.bytes+=size;paint()}};
      await Promise.all([worker(),worker(),worker()]);
      finish();
      toast(t('✓ සියල්ල බාගත්තා — දැන් internet නැතිවත් වැඩ කරයි.','✓ All downloaded — the app now works without internet.','✓ 全部下载完成 — 现在可离线使用。'));
    }catch(e){st.state='err';st.err=t('බාගැනීම නතර විය. Internet සම්බන්ධ කර නැවත උත්සාහ කරන්න.','The download stopped. Connect to the internet and try again.','下载中断，请连接网络后重试。');paint()}
    finally{running=null}
  })();
  return running;
}
function finish(){st.state='ready';try{localStorage.setItem(FLAG,'1')}catch(e){}
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});paint()}

/* ---------- install guide (dialog) ---------- */
const DEV={
 android:()=>({name:'Android',sub:'Chrome',steps:[
  [t('Chrome හි විවෘත කරන්න','Open it in Chrome','用 Chrome 打开'),t('මෙම වෙබ් අඩවිය Android phone එකේ <b>Chrome</b> browser එකෙන් විවෘත කරන්න.','Open this website in <b>Chrome</b> on your Android phone.','在 Android 手机的 <b>Chrome</b> 中打开本网站。')],
  [t('මෙනුව විවෘත කරන්න','Open the menu','打开菜单'),t(`ඉහළ දකුණු කෙළවරේ ඇති ${k('⋮')} බොත්තම ඔබන්න.`,`Tap the ${k('⋮')} button at the top right.`,`点右上角的 ${k('⋮')} 按钮。`)],
  [t('Install කරන්න','Install','安装'),t(`${k('Install app')} (හෝ ${k('Add to Home screen')}) තෝරා ${k('Install')} ඔබන්න.`,`Choose ${k('Install app')} (or ${k('Add to Home screen')}) and tap ${k('Install')}.`,`选择 ${k('安装应用')}（或 ${k('添加到主屏幕')}），再点 ${k('安装')}。`)]],
  done:t('Home screen එකේ ☸ <b>ප්‍රාතිමෝක්ෂ</b> icon එක දිස් වේ. එය විවෘත කළ විට internet ඇත්නම් සියලු පිටු offline සඳහා ඉබේම බාගනී.','A ☸ <b>ප්‍රාතිමෝක්ෂ</b> icon appears on your home screen. When you open it while online, it downloads every page for offline use by itself.','主屏幕上会出现 ☸ <b>ප්‍රාතිමෝක්ෂ</b> 图标。联网时打开它，会自动下载全部页面以供离线使用。')}),
 desktop:()=>({name:'Windows / Mac',sub:'Chrome · Edge',steps:[
  [t('Chrome හෝ Edge හි විවෘත කරන්න','Open it in Chrome or Edge','用 Chrome 或 Edge 打开'),t('මෙම වෙබ් අඩවිය පරිගණකයේ <b>Chrome</b> හෝ <b>Microsoft Edge</b> වලින් විවෘත කරන්න.','Open this website in <b>Chrome</b> or <b>Microsoft Edge</b> on your computer.','在电脑上用 <b>Chrome</b> 或 <b>Microsoft Edge</b> 打开本网站。')],
  [t('Install icon එක ඔබන්න','Click the install icon','点击安装图标'),t(`ලිපින තීරුවේ (address bar) දකුණු කෙළවරේ ඇති ${k('⊕')} / ${k('🖥')} icon එක ඔබා ${k('Install')} තෝරන්න.`,`Click the ${k('⊕')} / ${k('🖥')} icon at the right end of the address bar, then ${k('Install')}.`,`点击地址栏右端的 ${k('⊕')} / ${k('🖥')} 图标，再点 ${k('安装')}。`)],
  [t('Icon එක නැත්නම් — මෙනුවෙන්','No icon? Use the menu','没有图标？用菜单'),t(`Chrome: ${k('⋮')} → ${k('Cast, save and share')} → ${k('Install page as app')}<br>Edge: ${k('⋯')} → ${k('Apps')} → ${k('Install this site as an app')}`,`Chrome: ${k('⋮')} → ${k('Cast, save and share')} → ${k('Install page as app')}<br>Edge: ${k('⋯')} → ${k('Apps')} → ${k('Install this site as an app')}`,`Chrome：${k('⋮')} → ${k('投放、保存和分享')} → ${k('将网页安装为应用')}<br>Edge：${k('⋯')} → ${k('应用')} → ${k('将此站点作为应用安装')}`)]],
  done:t('App එක Start menu / Dock / desktop එකේ දිස් වේ, වෙනම window එකක විවෘත වේ. Install නොකර භාවිතයට සැකසුම්වල <b>Offline HTML ගොනුව</b> ද ඇත.','The app appears in the Start menu / Dock / desktop and opens in its own window. To use it without installing, there is also the <b>offline HTML file</b> in Settings.','应用会出现在开始菜单 / Dock / 桌面，并在独立窗口中打开。若不想安装，设置中还有<b>离线 HTML 文件</b>。')}),
 ios:()=>({name:'iPhone / iPad',sub:'Safari',steps:[
  [t('Safari හි විවෘත කරන්න','Open it in Safari','用 Safari 打开'),t('මෙම වෙබ් අඩවිය <b>Safari</b> වලින් විවෘත කරන්න (iPhone හි Chrome වලින් නොවේ).','Open this website in <b>Safari</b> (not Chrome).','用 <b>Safari</b> 打开本网站（不要用 Chrome）。')],
  [t('Share බොත්තම ඔබන්න','Tap Share','点分享'),t(`පහළ (iPad හි ඉහළ) ඇති ${k('⬆ Share')} බොත්තම ඔබන්න.`,`Tap the ${k('⬆ Share')} button at the bottom (top on iPad).`,`点底部（iPad 在顶部）的 ${k('⬆ 分享')} 按钮。`)],
  [t('Home Screen එකට එක් කරන්න','Add to Home Screen','添加到主屏幕'),t(`ලැයිස්තුව පහළට අදින්න → ${k('Add to Home Screen')} → ${k('Add')}.`,`Scroll down → ${k('Add to Home Screen')} → ${k('Add')}.`,`向下滑动 → ${k('添加到主屏幕')} → ${k('添加')}。`)],
  [t('Offline සඳහා බාගන්න','Download for offline','下载以供离线使用'),t(`Home screen එකේ ☸ app එක විවෘත කර, internet ඇති විට ${k('⚙')} සැකසුම් → ${k('Offline සඳහා බාගන්න')} ඔබන්න.`,`Open the ☸ app from the home screen and, while online, tap ${k('⚙')} Settings → ${k('Download for offline')}.`,`从主屏幕打开 ☸ 应用，联网时点 ${k('⚙')} 设置 → ${k('下载以供离线使用')}。`)]],
  done:t('iPhone හි app එක Safari ට වෙනම ගබඩාවක් භාවිත කරයි — Safari හි කළ සංශෝධන app එකේ නොපෙනේ. සංශෝධන app එක තුළම කරන්න.','On iPhone the app keeps its own storage, separate from Safari — corrections made in Safari do not show in the app, so make them inside the app.','iPhone 上应用与 Safari 存储分开 — 在 Safari 中做的修订不会出现在应用中，请在应用内修订。')})
};
function guide(kind){
  document.querySelectorAll('.pwa-ov').forEach(x=>x.remove());
  const o=document.createElement('div');o.className='pwa-ov';
  let cur=kind;
  const close=()=>{o.classList.remove('on');setTimeout(()=>o.remove(),180);window.removeEventListener('keydown',kd,true)};
  const kd=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  o._render=()=>{
    const d=DEV[cur]();
    o.innerHTML=`<div class="pwa-box" role="dialog" aria-modal="true" aria-label="${esc(t('App එක ස්ථාපනය කරන්න','Install the app','安装应用'))}">
     <div class="pwa-mh"><span class="pwa-ic big">${I.wheel}</span><div><b>${t('App එක ස්ථාපනය කරන්න','Install the app','安装应用')}</b><small>${t('ඔබේ උපාංගය තෝරන්න','Choose your device','选择您的设备')}</small></div><button type="button" class="pwa-x" data-g="x" aria-label="${esc(t('වසන්න','Close','关闭'))}">${I.x}</button></div>
     <div class="pwa-tabs" role="tablist">${['android','desktop','ios'].map(id=>{const v=DEV[id]();return `<button type="button" role="tab" aria-selected="${id===cur}" class="${id===cur?'on':''}" data-g="${id}"><span class="pwa-ic">${I[id]}</span><span>${esc(v.name)}</span></button>`}).join('')}</div>
     <div class="pwa-mb">
      ${isArtifact?`<div class="pwa-warn">${t('පළමුව මෙම පිටුව GitHub වෙබ් අඩවියෙන් විවෘත කරන්න — Claude තුළ සිට ස්ථාපනය කළ නොහැක.','First open this page from the GitHub website — it cannot be installed from inside Claude.','请先从 GitHub 网站打开本页 — 在 Claude 内无法安装。')}<a href="${SITE}" target="_blank" rel="noopener">${esc(SITE)} ${I.ext}</a></div>`:''}
      ${deferred&&cur!=='ios'&&cur===myDev?`<button type="button" class="pwa-btn" data-g="now"><span class="pwa-ic">${I.down}</span>${t('දැන් ස්ථාපනය කරන්න','Install now','立即安装')}</button><div class="pwa-or"><span>${t('නැත්නම් අතින්','or by hand','或手动')}</span></div>`:''}
      <ol class="pwa-steps">${d.steps.map((s,i)=>`<li><span class="pwa-n">${i+1}</span><div><b>${s[0]}</b><p>${s[1]}</p></div></li>`).join('')}</ol>
      <div class="pwa-done"><span class="pwa-ic">${cur==='ios'?I.dot:I.check}</span><p>${d.done}</p></div>
     </div>
     <div class="pwa-mf"><button type="button" class="pwa-btn" data-g="x">${t('හරි, තේරුණා','OK, got it','好的，明白了')}</button></div></div>`;
  };
  o._render();
  o.addEventListener('click',async e=>{
    if(e.target===o)return close();
    const b=e.target.closest('[data-g]');if(!b)return;const g=b.dataset.g;
    if(g==='x')return close();
    if(g==='now'&&deferred){const dp=deferred;deferred=null;dp.prompt();try{const r=await dp.userChoice;if(r&&r.outcome==='accepted')return close()}catch(err){}o._render();paint();return}
    if(DEV[g]){cur=g;o._render()}
  });
  window.addEventListener('keydown',kd,true);
  document.body.appendChild(o);requestAnimationFrame(()=>o.classList.add('on'));
  setTimeout(()=>{const b=o.querySelector('.pwa-tabs .on');if(b)b.focus()},50);
}

/* ---------- settings card ---------- */
function pill(ok,txt){return `<span class="pwa-pill ${ok?'ok':''}"><span class="pwa-ic">${ok?I.check:I.dot}</span>${txt}</span>`}
function html(){
  const inst=standalone();
  const head=`<div class="pwa-head"><span class="pwa-logo">${I.wheel}</span><div><b>${t('App එක ලෙස භාවිත කරන්න','Use it as an app','作为应用使用')}</b><small>${t('Phone එකේ හෝ පරිගණකයේ — internet නැතිවත් කියවන්න','On your phone or computer — read without internet','在手机或电脑上 — 无网络也能阅读')}</small></div></div>`;
  const parts=[head];
  if(isFile){
    parts.push(`<div class="pwa-status">${pill(true,t('Offline ගොනුව භාවිත වේ','Using the offline file','正在使用离线文件'))}</div><p class="pwa-p">${t('මෙම ගොනුව internet නැතිවත් සම්පූර්ණයෙන් වැඩ කරයි. නව version එකක් සඳහා GitHub වෙබ් අඩවියෙන් zip එක නැවත බාගන්න.','This file works fully without internet. For a newer version, download the zip again from the GitHub website.','此文件无需网络即可完整使用。如需新版本，请从 GitHub 网站重新下载 zip。')}<br><a href="${SITE}" target="_blank" rel="noopener">${esc(SITE)}</a></p>`);
  }else if(isArtifact){
    parts.push(`<div class="pwa-warn">${t('App එක ස්ථාපනය කිරීමට හා offline භාවිතයට මෙම පිටුව GitHub වෙබ් අඩවියෙන් විවෘත කරන්න.','To install the app and use it offline, open this page from the GitHub website.','如需安装应用并离线使用，请从 GitHub 网站打开本页。')}<a class="pwa-btn" href="${SITE}" target="_blank" rel="noopener"><span class="pwa-ic">${I.ext}</span>${t('GitHub වෙබ් අඩවිය විවෘත කරන්න','Open the GitHub website','打开 GitHub 网站')}</a></div>`);
  }else{
    parts.push(`<div class="pwa-status">${pill(inst,inst?t('App ස්ථාපිතයි','App installed','应用已安装'):t('තවම ස්ථාපනය කර නැත','Not installed yet','尚未安装'))}${canSW?pill(st.state==='ready',st.state==='ready'?t('Offline සූදානම්','Ready offline','可离线使用'):t('Offline සූදානම් නැත','Not ready offline','尚不可离线')):''}</div>`);
  }
  if(!isFile&&!inst){
    parts.push(`<div class="pwa-step"><span class="pwa-n">1</span><b>${t('ඔබේ උපාංගය තෝරා ස්ථාපනය කරන්න','Pick your device and install','选择设备并安装')}</b></div>
    <div class="pwa-os">${['android','desktop','ios'].map(id=>{const d=DEV[id]();return `<button type="button" data-pwa="${id}" class="${id===myDev?'mine':''}">${id===myDev?`<em>${t('ඔබේ උපාංගය','Your device','您的设备')}</em>`:''}<span class="pwa-ic">${I[id]}</span><b>${esc(d.name)}</b><small>${esc(d.sub)}</small></button>`}).join('')}</div>`);
  }
  if(canSW){
    parts.push(`<div class="pwa-step"><span class="pwa-n">${inst?1:2}</span><b>${t('Offline සඳහා බාගන්න','Download for offline','下载以供离线使用')}</b></div>`);
    if(st.state==='busy'){const pc=st.totalBytes?Math.round(st.bytes/st.totalBytes*100):0;
      parts.push(`<div class="pwa-prog"><div class="pwa-bar"><span style="width:${pc}%"></span></div><small>${t('බාගනිමින්…','Downloading…','正在下载…')} ${pc}% · ${st.done}/${st.total} ${t('ගොනු','files','个文件')}</small></div>`)}
    else if(st.state==='ready')parts.push(`<p class="pwa-p ok">${t('සියලු පිටු මෙම උපාංගයේ ඇත — internet නැතිවත් විවෘත වේ.','Every page is on this device — it opens without internet.','所有页面都已在本设备上 — 无网络也能打开。')}</p><button type="button" class="pwa-btn ghost" data-pwa="all"><span class="pwa-ic">${I.refresh}</span>${t('යාවත්කාලීන දැයි පරීක්ෂා කරන්න','Check for updates','检查更新')}</button>`);
    else parts.push(`${st.state==='err'?`<p class="pwa-p err">${esc(st.err)}</p>`:''}<button type="button" class="pwa-btn" data-pwa="all"><span class="pwa-ic">${I.down}</span>${t('Offline සඳහා බාගන්න','Download for offline','下载以供离线使用')}</button><small class="pwa-size">${t(`බාගැනීම ≈ ${mb(SZ.gz)} · උපාංගයේ ඉඩ ≈ ${mb(SZ.raw)}`,`Download ≈ ${mb(SZ.gz)} · Space on device ≈ ${mb(SZ.raw)}`,`下载约 ${mb(SZ.gz)} · 占用空间约 ${mb(SZ.raw)}`)}</small>`);
  }
  if(!isFile)parts.push(`<a class="pwa-row" href="${isArtifact?SITE+ZIP:'#'}" ${isArtifact?'download target="_blank" rel="noopener"':'data-pwa="zip"'}><span class="pwa-ic">${I.file}</span><span><b>${t('Offline HTML ගොනුව — පරිගණකයට','Offline HTML file — for computers','离线 HTML 文件 — 适用于电脑')}</b><small>zip · ${mb(SZ.zip)} · ${t('Unzip කර ඕනෑම browser එකකින් විවෘත කරන්න','Unzip and open in any browser','解压后用任意浏览器打开')}</small></span><span class="pwa-ic end">${I.down}</span></a>`);
  parts.push(`<div class="pwa-tip"><span class="pwa-ic">${I.pen}</span><p>${t('සංශෝධන මාදිලිය internet නැතිවත් වැඩ කරයි. සංශෝධන මෙම උපාංගයේ සුරැකේ; ⬇ මගින් ගොනුව බාගෙන පසුව Claude වෙත දෙන්න.','Correction mode works without internet. Corrections are kept on this device; use ⬇ to save the file and give it to Claude later.','修订模式无需网络。修订保存在本设备上；用 ⬇ 保存文件，之后交给 Claude。')}</p></div>`);
  return `<div class="srow col pwa-sec">${parts.join('')}</div>`;
}
function paint(){
  const sb=document.getElementById('sbody');if(!sb)return;
  const old=sb.querySelector('.pwa-sec');const tmp=document.createElement('div');tmp.innerHTML=html();
  if(old)old.replaceWith(tmp.firstElementChild);else sb.appendChild(tmp.firstElementChild);
}
const sb=document.getElementById('sbody');
if(sb){
  new MutationObserver(()=>{if(!sb.querySelector('.pwa-sec'))paint()}).observe(sb,{childList:true});
  sb.addEventListener('click',e=>{const b=e.target.closest('[data-pwa]');if(!b)return;e.stopPropagation();
    const k=b.dataset.pwa;
    if(k==='all'){const was=st.state;if(was!=='ready')st.state='idle';ensureAll(false).then(()=>{if(was==='ready'&&st.state==='ready')toast(t('✓ සියල්ල යාවත්කාලීනයි.','✓ Everything is up to date.','✓ 全部已是最新。'))})}
    else if(k==='zip'){e.preventDefault();if(window.PMPK)PMPK.offlineDl()}
    else guide(k)},true);
  paint();
}
window.addEventListener('online',()=>{if(st.state==='ready'||standalone())ensureAll(true)});
})();

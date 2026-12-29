/* راه‌اندازی برنامه: صفحه ورود، پوسته، قفل خودکار، همگام‌سازی پس‌زمینه */
'use strict';
LD.app = (() => {
  const h = LD.h, ui = LD.ui;
  const trial = () => document.body?.dataset.trial === 'local';

  function setTheme(t) {
    localStorage.setItem('ld.theme', t);
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  }

  /* ---------- نصب روی گوشی (PWA) ---------- */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; document.querySelectorAll('.install-btn').forEach((b) => (b.hidden = false)); });
  window.addEventListener('appinstalled', () => { installEvt = null; document.querySelectorAll('.install-btn').forEach((b) => (b.hidden = true)); LD.toast('برنامه روی گوشی نصب شد'); });
  const installBtn = () => h('button.btn.install-btn', { hidden: !installEvt, onclick: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; } }, '📲 نصب روی گوشی');

  /* ---------- صفحه ورود ---------- */
  const gate = (content) => {
    document.title = LD.updates.tabTitle();
    document.getElementById('app').hidden = true;
    const g = document.getElementById('gate');
    g.hidden = false; g.innerHTML = '';
    g.append(h('div.gate-box', trial() ? h('p.hint-box','نسخه آزمایشی محلی — فقط داده ساختگی؛ اتصال ابری مجاز نیست.') : null, h('div.brand.big', h('span.logo', '◐'), h('b', 'داشبورد زندگی')), content, installBtn()));
  };

  function welcome() {
    if(trial())return gate(h('div',h('p','برای آزمایش، داشبورد محلی با رمز ساختگی بسازید. اتصال به داده واقعی در این نسخه غیرفعال است.'),h('button.opt',{onclick:()=>{localStorage.setItem('ld.backend','local');unlock(true);}},h('b','فقط همین دستگاه'))));
    const fsOk = LD.backends.folder.supported();
    const desktop = fsOk && location.protocol === 'file:';
    const ghOpt = h('button.opt', { onclick: () => githubSetup() }, h('b', '🔄 GitHub — همگام بین کامپیوترها و گوشی' + (desktop ? '' : ' (پیشنهادی)')), h('span', 'فایل رمزگذاری‌شده در یک مخزن خصوصی GitHub نگه داشته می‌شود؛ روی کامپیوتر یک نسخه هم در پوشه OneDrive نوشته می‌شود.'));
    const folderOpt = fsOk ? h('button.opt', { onclick: async () => { try { await LD.backends.folder.pick(); localStorage.setItem('ld.backend', 'folder'); unlock(true); } catch (e) { if (e.name !== 'AbortError') LD.toast(e.message, 'warn'); } } },
      h('b', '📁 فایل روی این کامپیوتر' + (desktop ? ' (پیشنهادی)' : '')), h('span', 'پوشه LifeDashboard در OneDrive را انتخاب کنید؛ بدون اینترنت هم کار می‌کند. در تنظیمات می‌توانید پشتیبان ابری GitHub را هم روشن کنید.')) : null;
    gate(h('div',
      h('p', 'داده‌های شما در یک فایل رمزگذاری‌شده نگه داشته می‌شود. محل ذخیره را انتخاب کنید:'),
      h('div.gate-opts',
        desktop ? folderOpt : ghOpt,
        desktop ? ghOpt : folderOpt,
        h('button.opt', { onclick: () => onedriveSetup() }, h('b', '☁️ OneDrive آنلاین'), h('span', 'فقط اگر Client ID برنامه Azure دارید.')),
        h('button.opt', { onclick: () => { localStorage.setItem('ld.backend', 'local'); unlock(true); } }, h('b', '📱 فقط همین دستگاه'), h('span', 'داده در حافظه مرورگر می‌ماند؛ با «دانلود پشتیبان» می‌توانید آن را منتقل کنید.')),
        h('button.opt', { onclick: () => openFile() }, h('b', '📄 باز کردن فایل life-data.ldb'), h('span', 'یک فایل پشتیبان یا فایل داده را از گوشی/کامپیوتر باز کنید.'))),
      h('button.btn', {onclick:async()=>{
        try {
          const items=await LD.listRecovery();
          ui.modal({title:'فایل‌های رمزدار محفوظ',body:h('div.set-grid',items.length?items.map((v,i)=>h('div.btn-row',h('span.small',v.reason+' — '+v.key),h('button.btn',{onclick:()=>LD.downloadFile('life-recovery-'+(i+1)+'.ldb',v.text,'application/octet-stream')},'دانلود'))):h('p','نسخه‌ای موجود نیست'))});
        }catch(e){LD.toast('خواندن نسخه‌های محلی ناموفق بود','warn');}
      }},'دریافت نسخه‌های محفوظ روی دستگاه'),
      !fsOk ? h('p.muted.small', 'مرورگر شما انتخاب پوشه را پشتیبانی نمی‌کند (روی کامپیوتر از Chrome یا Edge استفاده کنید).') : null));
  }

  function githubSetup() {
    const c = LD.github.cfg();
    const tok = h('input', { type: 'password', dir: 'ltr', placeholder: 'github_pat_…', autocomplete: 'off' });
    const repo = h('input', { type: 'text', dir: 'ltr', value: c.owner ? c.owner + '/' + c.repo : 'life-data', placeholder: 'life-data' });
    const msg = h('p.err');
    const fsOk = LD.backends.folder.supported();
    const mirror = h('input', { type: 'checkbox', checked: fsOk });
    const btn = h('button.btn.primary', { onclick: async () => {
      msg.textContent = ''; btn.disabled = true;
      try {
        if (fsOk && mirror.checked && !(await LD.idb.get('dirHandle'))) { try { await LD.backends.folder.pick(); } catch (e) { if (e.name !== 'AbortError') throw e; } }
        await LD.github.connect(tok.value, repo.value.trim() || 'life-data');
        tok.value = '';
        localStorage.setItem('ld.backend', 'github');
        unlock(true);
      } catch (e) { msg.textContent = e.message; btn.disabled = false; }
    } }, 'اتصال');
    gate(h('div',
      h('p', 'توکن GitHub و نام مخزن خصوصی داده را وارد کنید (راهنما در README-fa.md).'),
      h('label.field', h('span.lbl', 'توکن (Fine-grained, فقط همین مخزن، Contents: Read and write)'), tok),
      h('label.field', h('span.lbl', 'مخزن داده (خصوصی)'), repo),
      fsOk ? h('label.switch', mirror, h('span', 'یک نسخه هم در پوشه OneDrive روی این کامپیوتر ذخیره شود')) : null,
      msg,
      h('div.btn-row', h('button.btn', { onclick: welcome }, 'بازگشت'), btn)));
  }

  function onedriveSetup() {
    const cfg = LD.onedrive.cfg();
    const inp = h('input', { type: 'text', dir: 'ltr', value: cfg.clientId || '', placeholder: 'Application (client) ID' });
    gate(h('div',
      h('p', 'Client ID برنامه‌ای که در Azure ساخته‌اید را وارد کنید (راهنما در README-fa.md).'),
      h('label.field', h('span.lbl', 'Client ID'), inp),
      h('p.small.muted', 'Redirect URI: ', h('code', { dir: 'ltr' }, LD.onedrive.redirectUri())),
      location.protocol !== 'https:' && location.hostname !== 'localhost' ? h('p.err', 'این صفحه از آدرس https باز نشده؛ ورود به OneDrive کار نمی‌کند.') : null,
      h('div.btn-row', h('button.btn', { onclick: welcome }, 'بازگشت'),
        h('button.btn.primary', { onclick: () => { if (!inp.value.trim()) return; LD.onedrive.setCfg({ clientId: inp.value.trim() }); LD.onedrive.login().catch((e) => LD.toast(e.message, 'warn')); } }, 'ورود با حساب مایکروسافت'))));
  }

  function openFile() {
    const i = h('input', { type: 'file', accept: '.ldb', style: { display: 'none' } });
    i.addEventListener('change', async () => {
      const f = i.files[0]; i.remove(); if (!f) return;
      const text = await f.text();
      try { LD.crypto.header(text); } catch (e) { LD.toast('این فایل داده داشبورد نیست', 'warn'); return; }
      unlock(false, text);
    });
    document.body.append(i); i.click();
  }

  async function unlock(interactiveFirst, importText = null) {
    const backend = trial() ? 'local' : importText === null ? localStorage.getItem('ld.backend') : 'local';
    if (!backend || !LD.backends[backend]) return welcome();
    const be = LD.backends[backend];
    const name = await be.name().catch(() => '');
    const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'رمز عبور' });
    const pw2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'تکرار رمز عبور' });
    const msg = h('p.err');
    const status = h('p.muted.small', 'محل داده: ' + be.label + (name ? ' — ' + name : ''));
    let mode='unlock', remoteText=null, record=null, scope=null, loaded=false, transfer=null, loadJob=null;
    const load = async interactive => {
      if(loadJob)return loadJob;
      loadJob=(async()=>{
        msg.textContent='';
        scope=await LD.scopeFor(backend);
        record=await LD.getReplica(scope);
        remoteText=null; transfer=null;
        if(importText!==null) { loaded=true; mode='unlock'; render(); return true; }
        // Offline opening needs no network round trip if an encrypted replica exists.
        if(!record && backend!=='local') {
          try {
            if(backend==='folder' && !(await LD.backends.folder.ensurePermission(interactive)))throw new Error('اجازه دسترسی به پوشه داده نشد');
            remoteText=(await LD.readRemote(be)).text;
          } catch(e) {
            msg.textContent='دسترسی به محل داده ممکن نشد: '+e.message+'؛ دوباره تلاش کنید.';
            loaded=false; return false;
          }
        }
        if(!trial() && !record && remoteText===null) {
          const from=localStorage.getItem('ld.transfer');
          if(from && from!==scope)transfer=await LD.getReplica(from);
        }
        if(transfer) status.textContent+=' — نسخه مبدا برای انتقال آماده است؛ مبدا حذف نمی‌شود.';
        if(record?.legacy) status.textContent+=' — نسخه مشترک برنامه قدیمی؛ مقصد را بررسی کنید.';
        if(record?.pending) status.textContent+=' — تغییرات محلی در انتظار همگام‌سازی هستند.';
        mode=(record || remoteText!==null || transfer)?'unlock':'create';
        loaded=true; render(); return true;
      })().finally(()=>{loadJob=null;});
      return loadJob;
    };

    const go=async()=>{
      if(btn.disabled)return;
      btn.disabled=true;
      try {
        if(backend==='github' && await LD.idb.get('dirHandle'))await LD.backends.folder.ensurePermission(true).catch(()=>false);
        if(!loaded && !(await load(true)))return;
        if(!pw.value)throw new Error('رمز را وارد کنید');
        btn.textContent='در حال باز کردن…';
        if(mode==='create') {
          if(pw.value.length<12)throw new Error('رمز جدید باید حداقل ۱۲ کاراکتر باشد');
          if(pw.value!==pw2.value)throw new Error('تکرار رمز یکسان نیست');
        }
        if(record?.legacy && importText===null && !(await ui.confirm('نسخه محلی از برنامه قدیمی آمده و قبلاً برای همه محل‌ها مشترک بود. آیا متعلق به همین محل ذخیره است؟ نسخه قدیمی پاک نمی‌شود.','تایید محل',false)))return;
        if(importText!==null && record?.text && !(await ui.confirm('نسخه قبلی محلی در بخش بازیابی حفظ می‌شود. فایل انتخابی باز شود؟','باز کردن')))return;
        if(transfer && !(await ui.confirm('محل جدید خالی است. یک کپی از داده مبدا در آن ایجاد شود؟ نسخه مبدا حذف نمی‌شود.','انتقال',false)))return;
        // Load and write the new local journal only after authentication.
        await LD.openReplica({backend,scope,record,remoteText,password:pw.value,importText:importText || transfer?.text || null,create:mode==='create'});
        localStorage.setItem('ld.backend',backend);
        localStorage.removeItem('ld.transfer');
        pw.value=pw2.value='';
        document.getElementById('gate').replaceChildren();
        start();
        if(backend!=='local') {
          if(backend==='folder')await LD.backends.folder.ensurePermission(true).catch(()=>false);
          LD.save(true);
        }
      } catch(e) {
        pw.value=pw2.value=''; msg.textContent=e.message;
      } finally {
        btn.disabled=false; btn.textContent=mode==='create'?'ساخت':'باز کردن';
      }
    };
    const btn = h('button.btn.primary.wide', { onclick: go }, 'باز کردن');
    pw.addEventListener('keydown', (e) => e.key === 'Enter' && (mode === 'create' ? pw2.focus() : go()));
    pw2.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    const render = () => {
      gate(h('div',
        h('h3', mode === 'create' ? 'ساخت داشبورد جدید' : 'ورود'),
        mode === 'create' ? h('p.small', 'فایلی در این محل پیدا نشد. یک رمز عبور قوی انتخاب کنید؛ این رمز قابل بازیابی نیست.') : null,
        status, pw, mode === 'create' ? pw2 : null, msg, btn,
        h('button.link-btn', { onclick: () => { if (importText === null) localStorage.removeItem('ld.backend'); welcome(); } }, 'تغییر محل ذخیره')));
      btn.textContent = mode === 'create' ? 'ساخت' : 'باز کردن';
      setTimeout(() => pw.focus(), 50);
    };
    render();
    /* اگر دسترسی از قبل هست، فایل را بی‌درنگ بخوان */
    load(interactiveFirst).catch(e=>{msg.textContent=e.message;});
  }

  /* ---------- پوسته ---------- */
  const NAV = [
    ['نمای کلی', [['dashboard','داشبورد','home'],['search','جستجوی اطلاعات','search'],['assistant','دستیار Pepe AI','bulb'],['reports','گزارش‌ها','report']]],
    ['امور مالی', [['transactions','تراکنش‌ها','list'],['accounts','حساب‌ها و دارایی','wallet'],['cheques','چک‌ها','cheque'],['debts','وام، طلب و بدهی','money']]],
    ['کسب‌وکار', [['coldstore','سردخانه','box'],['cafe','کافه','cup'],['projects','پروژه‌ها','project'],['ideas','ایده‌ها','bulb']]],
    ['اطلاعات و برنامه‌ریزی', [['vault','اطلاعات کاربردی','vault'],['reminders','یادآورها','bell'],['people','اشخاص','users']]],
    ['مدیریت', [['settings','تنظیمات','gear']]],
  ];
  let menuTrigger=null;
  const narrow=()=>window.matchMedia('(max-width: 900px)').matches;
  function closeMenu(restore=true) {
    const nav=document.getElementById('nav'), content=document.getElementById('content'), bb=document.getElementById('bottombar');
    document.body.classList.remove('nav-open');
    if(nav)nav.inert=narrow(); if(content)content.inert=false; if(bb)bb.inert=false;
    document.querySelectorAll('[data-menu-toggle]').forEach(b=>b.setAttribute('aria-expanded','false'));
    if(restore&&menuTrigger?.isConnected)menuTrigger.focus(); menuTrigger=null;
  }
  function openMenu(e) {
    if(!narrow())return; menuTrigger=e.currentTarget;
    document.body.classList.add('nav-open'); document.getElementById('nav').inert=false;
    document.getElementById('content').inert=true; document.getElementById('bottombar').inert=true;
    document.querySelectorAll('[data-menu-toggle]').forEach(b=>b.setAttribute('aria-expanded','true'));
    document.querySelector('#nav .nav-close').focus();
  }
  window.matchMedia('(max-width: 900px)').addEventListener('change',()=>closeMenu(false));
  document.addEventListener('keydown',e=>{
    if(!document.body.classList.contains('nav-open') || document.querySelector('.modal-back'))return;
    if(e.key==='Escape'){e.preventDefault();closeMenu();}
    if(e.key==='Tab'){
      const links=[...document.querySelectorAll('#nav button,#nav a')].filter(x=>x.getClientRects().length);
      if(e.shiftKey&&document.activeElement===links[0]){e.preventDefault();links.at(-1).focus();}
      else if(!e.shiftKey&&document.activeElement===links.at(-1)){e.preventDefault();links[0].focus();}
    }
  });
  LD.refreshReviewBadge=()=>{
    const button=document.getElementById('review-notification'), badge=document.getElementById('review-notification-count');
    if(!button||!badge||!LD.state.data)return;
    try{
      const items=LD.fin.coldstoreReviewItems();
      const split=LD.coldstore?.splitLegacyReviews(items);
      const count=(split?.active||items).length+(LD.coldstoreUI?.reviewCount()||0);
      badge.textContent=LD.faNum(count);badge.hidden=count===0;
      button.classList.toggle('has-review',count>0);
      const title='نیازمند رسیدگی — '+LD.faNum(count)+' مورد';
      button.setAttribute('aria-label',title);button.title=title+(split?.inactive?.length?' · منبع غیرفعال: '+LD.faNum(split.inactive.length):'')+(split?.reference.length?' · دفتر قدیمی دارای مرجع: '+LD.faNum(split.reference.length):'');
    }catch(e){
      badge.textContent='؟';badge.hidden=false;button.classList.add('has-review');
      button.setAttribute('aria-label','نیازمند رسیدگی — خطا در شمارش');
    }
  };
  function shell() {
    const nav = document.getElementById('nav');
    nav.innerHTML = '';
    nav.append(h('div.brand', h('span.logo', '◐'), h('b', 'داشبورد زندگی'), h('button.icon-btn.nav-close', {'aria-label':'بستن منو',onclick:()=>closeMenu()},ui.icon('x'))),
      h('button.btn.primary.nav-add',{onclick:()=>{closeMenu(false);quickAdd();}},ui.icon('plus'),'ثبت سریع'),
      h('nav.nav-links', {'aria-label':'منوی اصلی'}, NAV.map(([label,items])=>h('div.nav-group',h('h2.nav-group-label',label),items.map(n=>h('a.nav-link',{href:'#/'+n[0],'data-nav':n[0],onclick:()=>{closeMenu(false);document.getElementById('main').focus({preventScroll:true});}},ui.icon(n[2]),h('span',n[1])))))));
    const top = document.getElementById('topbar');
    top.innerHTML = '';
    const sync=h('button.icon-btn', {title:'همگام‌سازی','aria-label':'همگام‌سازی',onclick:async()=>{
      if(sync.disabled)return; sync.disabled=true; try{await LD.syncNow(); LD.router.refresh();}catch(e){LD.toast(e.message,'warn');}finally{sync.disabled=false;}
    }},ui.icon('sync'));
    top.append(h('button.icon-btn.menu-btn', {'data-menu-toggle':'true','aria-controls':'nav','aria-expanded':'false','aria-label':'منو',onclick:openMenu},ui.icon('menu')),
      h('h1#page-title',''), trial()?h('span.badge.warn','آزمایشی'):null,h('span.spacer'),
      h('button.save-indicator',{title:'وضعیت ذخیره و همگام‌سازی؛ باز کردن تنظیمات',onclick:()=>LD.router.go('settings')},h('span#save-status',{'data-s':'pending',role:'status','aria-live':'polite'},'در حال بررسی…')),
      h('button.icon-btn.review-notification',{id:'review-notification',title:'نیازمند رسیدگی','aria-label':'نیازمند رسیدگی',onclick:()=>LD.router.go('coldstore-review')},ui.icon('bell'),h('span.review-label','رسیدگی'),h('span.review-count',{id:'review-notification-count','aria-hidden':'true',hidden:true},'۰')),
      h('button.icon-btn.top-search',{title:'جستجوی اطلاعات','aria-label':'جستجوی اطلاعات',onclick:()=>LD.router.go('search')},ui.icon('search')),
      h('button.icon-btn.top-voice',{title:'ثبت صوتی','aria-label':'ثبت صوتی',onclick:()=>LD.voice.quickVoice()},ui.icon('mic')),
      sync,h('button.icon-btn',{title:'قفل','aria-label':'قفل',onclick:lock},ui.icon('lock')));
    const bb = document.getElementById('bottombar'); bb.innerHTML='';
    bb.append(
      h('a',{href:'#/dashboard','data-nav':'dashboard'},ui.icon('home'),h('span','خانه')),
      h('a',{href:'#/transactions','data-nav':'transactions'},ui.icon('list'),h('span','تراکنش')),
      h('button.fab',{'aria-label':'ثبت سریع',onclick:quickAdd},ui.icon('plus',23),h('span','ثبت')),
      h('a',{href:'#/reports','data-nav':'reports'},ui.icon('report'),h('span','گزارش')),
      h('button',{'data-menu-toggle':'true','aria-controls':'nav','aria-expanded':'false',onclick:openMenu},ui.icon('menu'),h('span','بیشتر')));
    document.getElementById('scrim').onclick=()=>closeMenu();
    closeMenu(false);
    LD.refreshReviewBadge();
  }

  function quickAdd() {
    const P = LD.pages;
    const items = [
      ['mic', 'ثبت صوتی', () => LD.voice.quickVoice()],
      ['list', 'پیامک بانک', () => LD.sms.dialog()],
      ['money', 'هزینه', () => P.transactions.edit({ type: 'expense' })],
      ['money', 'درآمد', () => P.transactions.edit({ type: 'income' })],
      ['cup', 'فروش روزانه کافه', () => P.cafe.editSale()],
      ['box', 'ورود محموله سردخانه', () => P.coldstore.edit()],
      ['cheque', 'چک', () => P.cheques.edit()],
      ['bulb', 'ایده', () => P.ideas.edit()],
      ['bell', 'یادآور', () => P.reminders.edit()],
      ['vault', 'اطلاعات کاربردی', () => P.vault.edit()],
      ['users', 'شخص / مشتری', () => P.people.edit()],
    ];
    const m = ui.modal({ title: 'ثبت سریع', body: h('div.quick-grid', items.map(([ic, l, fn]) => h('button.quick', { onclick: () => { m.close(); fn(); } }, ui.icon(ic, 26), h('span', l)))) });
  }

  async function lock() {
    if(locking)return;
    locking=true;
    try {
      await LD.checkpoint();
      location.hash=''; location.reload();
      setTimeout(()=>{locking=false;},1000);
    }catch(e){locking=false;LD.toast('ذخیره محلی تایید نشد؛ قبل از قفل، پشتیبان رمزدار بگیرید','warn');}
  }
  async function switchStorage() {
    if(trial()){LD.toast('در نسخه آزمایشی فقط محل محلی مجاز است','warn');return;}
    if(!(await ui.confirm('نسخه مبدا محفوظ می‌ماند. اگر محل جدید خالی باشد، می‌توانید یک کپی به آن منتقل کنید. ادامه؟','ادامه',false)))return;
    try {
      await LD.checkpoint();
      localStorage.setItem('ld.transfer',LD.state.scope);
      localStorage.removeItem('ld.backend'); location.reload();
    }catch(e){LD.toast('ذخیره محلی تایید نشد؛ انتقال متوقف شد','warn');}
  }
  async function pull() {
    if(locking || !LD.state.data || LD.state.saving || LD.state.backend==='local' || document.visibilityState!=='visible' || document.querySelector('.modal-back'))return;
    await LD.save(true);
  }

  let lastActive = Date.now(), locking = false;
  function start() {
    lastActive = Date.now();
    document.getElementById('gate').hidden = true;
    document.getElementById('app').hidden = false;
    shell();
    LD.router.render();
    LD.setSaveStatus(LD.state.backend === 'local' ? 'offline' : LD.state.dirty ? 'waiting' : 'pending');
    ['pointerdown', 'keydown', 'scroll'].forEach((ev) => document.addEventListener(ev, () => (lastActive = Date.now()), { passive: true, capture: true }));
    const checkLock = () => {
      const min = Number(LD.state.data.settings.autoLockMin) || 0;
      if (min && Date.now() - lastActive > min * 60000) { lock(); return true; }
      return locking;
    };
    setInterval(checkLock, 30000);
    setInterval(pull, 120000);
    const backupTick=()=>{if(!locking && document.visibilityState==='visible')LD.backups.tick().catch(e=>console.warn('backup tick',e));};
    setInterval(backupTick, 600000);
    backupTick();
    if(!trial())LD.cloud.start();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (!checkLock()) pull(); } });
    const shared = LD.viewState.take('ld.shared');
    if (shared) { setTimeout(() => LD.sms.fromText(shared), 300); }
    const overdue = LD.fin.upcoming(3).filter((x) => x.overdue || x.date === LD.todayISO());
    if (overdue.length) LD.toast('📌 ' + LD.faNum(overdue.length) + ' سررسید امروز یا معوق دارید');
  }

  async function boot() {
    LD.viewState.migrate();
    setTheme(localStorage.getItem('ld.theme') || 'auto');
    /* پیامکی که از برنامه پیامک «اشتراک‌گذاری» شده (share_target در manifest) */
    const q = new URLSearchParams(location.search);
    if (q.has('text') || q.has('title')) {
      LD.viewState.set('ld.shared', [q.get('title'), q.get('text')].filter(Boolean).join('\n'));
      history.replaceState(null, '', location.pathname + location.hash);
    }
    LD.updates.start();
    if(trial()) { if (!window.crypto || !crypto.subtle) return gate(h('p.err','مرورگر رمزنگاری امن ندارد')); if(localStorage.getItem('ld.backend')==='local')unlock(false);else welcome(); return; }
    const previousBackend=localStorage.getItem('ld.backend');
    if(previousBackend && LD.backends[previousBackend]) {
      try { await LD.bindLegacy(await LD.scopeFor(previousBackend)); } catch(e) { LD.toast('نسخه قدیمی در بازیابی حفظ شده است','warn'); }
    }
    try { if (await LD.onedrive.handleRedirect()) localStorage.setItem('ld.backend', 'onedrive'); }
    catch (e) { LD.toast('ورود به OneDrive ناموفق: ' + e.message, 'warn'); }
    if (!window.crypto || !crypto.subtle) { gate(h('p.err', 'این مرورگر رمزنگاری امن را پشتیبانی نمی‌کند. صفحه را با Chrome/Edge به‌روز یا از آدرس https باز کنید.')); return; }
    try { await LD.credentials.migrate(); } catch (e) { LD.toast('حفاظت اعتبارنامه‌ها ناموفق بود؛ اتصال را بررسی کنید', 'warn'); }
    unlock(false);
  }

  return { boot, setTheme, lock, switchStorage, pull, installBtn, quickAdd, closeMenu, trial, isLocking: () => locking };
})();
document.addEventListener('DOMContentLoaded', LD.app.boot);

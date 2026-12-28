/* PWA release lifecycle: never reload a live session without an explicit click. */
'use strict';
LD.updates = (() => {
  const version = '۲۱';
  // Report the code actually loaded in this tab, not the waiting worker.
  const tabTitle = page => 'نسخه '+version+' | داشبورد زندگی'+(page&&page!=='داشبورد'?' — '+page:'');
  let registration, started=false, ready=false, switched=false, applying=false, lastCheck=0, checkJob, previous, finishActivation;
  const watched=new WeakSet();
  let banner, message, action, emergency;
  function show(text='نسخه جدید آماده است. پس از به‌روزرسانی دوباره وارد شوید.',offerBackup=false) {
    if (!banner) {
      message=LD.h('span',{role:'status','aria-live':'polite'});
      action=LD.h('button.btn.primary',{type:'button',onclick:apply},'به‌روزرسانی');
      emergency=LD.h('button.btn',{type:'button',hidden:true,onclick:async()=>{
        try{const r=await LD.backups.emergencyDownload();LD.toast(r.current&&r.complete?'درخواست دانلود پشتیبان رمزدار ارسال شد':'نسخه رمزدار برای بازیابی آماده شد؛ آخرین تغییرات را دوباره بررسی کنید');}
        catch(e){LD.toast(e.message,'warn');}
      }},'دانلود پشتیبان رمزدار');
      banner=LD.h('div.update-notice.no-print',{id:'update-notice'},message,action,emergency);
      document.body.append(banner);
    }
    message.textContent=text;
    action.disabled=applying;
    emergency.hidden=!LD.state?.data||!(offerBackup||LD.state.cacheError);
  }
  function watch(worker) {
    if(!worker || watched.has(worker))return;
    watched.add(worker);
    const inspect=()=>{
      if(worker.state==='installed' && navigator.serviceWorker.controller) {
        ready=true; show();
      }
    };
    worker.addEventListener('statechange',inspect);inspect();
  }
  function inspect() {
    if(registration?.waiting && navigator.serviceWorker.controller) {ready=true;show();}
    watch(registration?.installing);
  }
  function changedController() {
    const current=navigator.serviceWorker.controller;
    if(previous && current && previous!==current) {
      switched=true;ready=true;show();
      finishActivation?.();
    }
    previous=current;
  }
  function supported() {
    return 'serviceWorker' in navigator && window.isSecureContext && ['http:','https:'].includes(location.protocol);
  }
  async function check(force=false) {
    if(!registration || !navigator.onLine)return 'unavailable';
    if(checkJob)return checkJob;
    if(!force && Date.now()-lastCheck<60000)return ready?'ready':'current';
    lastCheck=Date.now();
    checkJob=(async()=>{
      try {await registration.update();inspect();return ready?'ready':registration.installing?'checking':'current';}
      catch (_) {return ready?'ready':'unavailable';}
    })().finally(()=>{checkJob=null;});
    return checkJob;
  }
  function blocked() {
    if(LD.state.saving || LD.state.restoring || LD.app?.isLocking() ||
       document.querySelector('.modal-back') || document.body.classList.contains('nav-open')) return true;
    const gate=document.getElementById('gate');
    if(gate && !gate.hidden && (gate.querySelector('button:disabled') ||
      [...gate.querySelectorAll('input:not([type=checkbox])')].some(i=>i.value)))return true;
    // Inline text edits may be unsubmitted (e.g. assistant or configuration).
    if(document.querySelector('#main input:focus, #main textarea:focus, #main [contenteditable=true]:focus'))return true;
    return false;
  }
  async function secure() {
    if(blocked())throw Error('ابتدا فرم باز یا همگام‌سازی را کامل کنید؛ سپس دوباره به‌روزرسانی را بزنید.');
    const st=LD.state;
    if(st.data && (st.cacheError || st.durable!==st.generation))await LD.checkpoint();
    if(blocked() || (st.data && (st.cacheError || st.durable!==st.generation)))
      throw Error('ذخیره محلی تایید نشد؛ صفحه باز می‌ماند.');
  }
  async function apply() {
    if(applying || !ready)return;
    if(blocked()){show('ابتدا فرم باز یا همگام‌سازی را کامل کنید؛ سپس دوباره به‌روزرسانی را بزنید.');return;}
    applying=true;show('در حال بررسی ذخیره امن…');
    try {
      await LD.exclusive(async()=>{
        await secure();
        if(LD.state.data)await LD.backups.beforeUpdate();
        await secure();
        if(!switched) {
          const worker=registration?.waiting;
          if(!worker)throw Error('نسخه هنوز در حال آماده شدن است؛ دوباره تلاش کنید.');
          const activated=new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>{finishActivation=null;reject(Error('فعال‌سازی هنوز کامل نشده؛ دوباره تلاش کنید.'));},15000);
            finishActivation=()=>{clearTimeout(timer);finishActivation=null;resolve();};
          });
          worker.postMessage({type:'LD_ACTIVATE_UPDATE'});
          await activated;
        }
        // Another tab or queued work can change local state during activation.
        await secure();
        location.reload();
      });
    } catch(e) {
      applying=false;show(e.message || 'به‌روزرسانی متوقف شد؛ اطلاعات شما حفظ می‌شود.',true);
    }
  }
  async function start() {
    if(started || !supported())return;
    started=true;
    const sw=navigator.serviceWorker;
    previous=sw.controller;
    sw.addEventListener('controllerchange',changedController);
    try {
      registration=await sw.register('sw.js',{updateViaCache:'none'});
      registration.addEventListener('updatefound',()=>watch(registration.installing));
      inspect();
      check();
      setInterval(()=>{if(document.visibilityState==='visible')check();},300000);
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});
      window.addEventListener('online',()=>check(true));
    }catch(_) { /* offline first load / unsupported service worker */ }
  }
  return {start,check,version,tabTitle};
})();

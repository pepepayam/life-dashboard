/* نسخه‌های مستقل رمزدار؛ بدون حذف خودکار، بدون بازنویسی نسخه موجود */
'use strict';
LD.backups=(()=>{
  const PREFIX='backup:v3:', ACK='backupAck:v3:';
  const tiers={daily:30,weekly:12,monthly:12};
  const labels={daily:'روزانه',weekly:'هفتگی',monthly:'ماهانه',manual:'دستی',safety:'پیش از بازیابی'};
  const enc=s=>encodeURIComponent(s);
  const prefix=scope=>PREFIX+enc(scope)+':';
  const filename=/^(?:life-data-\d{4}-\d{2}-\d{2}|life-v3-(?:daily|weekly|monthly|manual|safety)-\d{4}-\d{2}-\d{2}-[a-f0-9]{64})\.ldb$/;
  const validName=name=>typeof name==='string' && filename.test(name);
  const dateKey=d=>d.toISOString().slice(0,10);
  function periods(at) {
    const d=new Date(at);
    if(!Number.isFinite(+d))throw new Error('زمان پشتیبان نامعتبر است');
    const week=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));
    week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+1)%7)); // شنبه، UTC
    return {daily:dateKey(d),weekly:dateKey(week),monthly:dateKey(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)))};
  }
  async function digest(text) {
    const a=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return [...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  function complete(data) {
    for(const c of LD.COLLECTIONS) {
      if(!Array.isArray(data[c]))throw new Error('پشتیبان کامل نیست: '+c);
      const ids=new Set();
      for(const x of data[c]){
        if(!x || typeof x.id!=='string' || ids.has(x.id))throw new Error('شناسه تکراری یا نامعتبر در پشتیبان');
        ids.add(x.id);
      }
    }
    if(!data.settings || !data.tombstones)throw new Error('تنظیمات یا سوابق حذف در پشتیبان موجود نیست');
    return data;
  }
  async function inspect(text,session=LD.state.session,password) {
    const r=await LD.crypto.decrypt(text,{session,password});
    let full=true;try{complete(r.data);}catch(e){full=false;}
    return {data:r.data,session:r.session,counts:Object.fromEntries(LD.COLLECTIONS.map(c=>[c,Array.isArray(r.data[c])?r.data[c].length:0])),
      complete:full};
  }
  async function makeRecord(scope,text,session,kind,period,at,verified=null) {
    const r=verified || await inspect(text,session);
    const hash=await digest(text);
    return {scope,kind,period,at,rev:r.data.meta.rev,savedAt:r.data.meta.savedAt,hash,text,
      restoreReady:r.complete,name:'life-v3-'+kind+'-'+period+'-'+hash+'.ldb'};
  }
  async function capture(scope,text,session,at=LD.now(),kind=null) {
    if(!scope || !text || !session)throw new Error('نسخه پشتیبان آماده نیست');
    const plan=kind?{[kind]:dateKey(new Date(at))}:periods(at);
    const missing=[];
    for(const [tier,period] of Object.entries(plan)){
      if(!Object.hasOwn(labels,tier))throw new Error('نوع پشتیبان نامعتبر');
      const key=prefix(scope)+tier+':'+period+(kind?':'+LD.uid():'');
      if(!(await LD.idb.get(key)))missing.push({key,tier,period});
    }
    if(!missing.length)return [];
    const verified=await inspect(text,session);
    // Even a structurally incomplete authenticated snapshot is preserved for recovery;
    // it is labeled as not ready for direct restore.
    const results=[];
    for(const {key,tier,period} of missing){
      const rec=await makeRecord(scope,text,session,tier,period,at,verified);
      // Atomic insert: two tabs cannot replace the first version of a period.
      const actual=await LD.idb.getOrCreate(key,rec);
      results.push({...actual,key});
    }
    return results;
  }
  async function list(scope) {
    const keys=(await LD.idb.keys()).filter(k=>typeof k==='string' && k.startsWith(prefix(scope)));
    const rows=await Promise.all(keys.map(async key=>{const r=await LD.idb.get(key);return r&&r.scope===scope?{...r,key}:null;}));
    return rows.filter(Boolean).sort((a,b)=>b.at.localeCompare(a.at)||a.kind.localeCompare(b.kind));
  }
  let captureQueue=Promise.resolve(), lastCaptureError='';
  function afterCheckpoint(scope,text,session) {
    // Capture immutable arguments, never mutable state after an await.
    const at=LD.now(),job=captureQueue.then(()=>capture(scope,text,session,at));
    captureQueue=job.catch(e=>{lastCaptureError=e.message||String(e);});
    return job.then(v=>{lastCaptureError='';return v;});
  }
  async function createManual() {
    const st=LD.state,scope=st.scope,session=st.session;
    const cp=await LD.checkpoint();
    if(st.scope!==scope || st.session!==session)throw new Error('نشست تغییر کرد');
    return capture(scope,cp.text,session,LD.now(),'manual');
  }
  // An update may only proceed after a separate, authenticated local backup
  // has been read back. No network publication is required.
  async function beforeUpdate() {
    const st=LD.state,scope=st.scope,session=st.session,generation=st.generation;
    const rows=await createManual();
    const rec=rows[0],actual=rec&&await LD.idb.get(rec.key);
    if(!rec || !actual || rec.text!==actual.text || await digest(actual.text)!==rec.hash || !actual.restoreReady ||
       !(await inspect(actual.text,session)).complete || st.scope!==scope || st.session!==session || st.generation!==generation)
      throw new Error('پشتیبان پیش از به‌روزرسانی تأیید نشد؛ صفحه باز می‌ماند.');
    return true;
  }
  // Independent of IndexedDB, even when the database has become unavailable.
  // A file download never marks the actual journal durable or claims cloud sync.
  async function emergencyDownload() {
    const st=LD.state;
    if(!st.data||!st.session)throw Error('ابتدا داده را باز کنید');
    const snapshot=LD.clone(st.data),session=st.session,generation=st.generation;
    const text=await LD.crypto.encrypt(session,snapshot);
    const verified=await inspect(text,session);
    if(!LD.equal(verified.data,snapshot))throw Error('بازخوانی فایل پشتیبان یکسان نبود');
    LD.downloadFile('life-data-'+LD.todayISO()+'.ldb',text,'application/octet-stream');
    return {complete:verified.complete,current:st.generation===generation&&st.session===session};
  }
  const ackKey=(scope,target,name)=>ACK+enc(scope)+':'+enc(target)+':'+name;
  async function publish(scope,backend,target) {
    if(!backend?.backupPut || !backend?.backupRead)return {sent:0,failed:0,unsupported:true};
    const rows=await list(scope);
    let sent=0,failed=0;
    // Old queued copies survive network failure. Bound each pass, newest first.
    const pending=[];
    for(const r of rows)if((await LD.idb.get(ackKey(scope,target,r.name)))?.hash!==r.hash)pending.push(r);
    const retryKey='backupCursor:v3:'+enc(scope)+':'+enc(target);
    const offset=pending.length?(Number(await LD.idb.get(retryKey))||0)%pending.length:0;
    const batch=pending.slice(offset).concat(pending.slice(0,offset)).slice(0,9);
    for(const r of batch){
      try {
        if(await backend.backupScope()!==target)throw new Error('مقصد پشتیبان تغییر کرده است');
        if(!validName(r.name)||await digest(r.text)!==r.hash||!r.name.endsWith(r.hash+'.ldb'))throw new Error('نسخه محلی پشتیبان آسیب دیده است');
        await backend.backupPut(r.name,r.text,target);
        // A successful PUT alone is not a verified backup.
        const remote=await backend.backupRead(r.name,target);
        if(remote!==r.text || await digest(remote)!==r.hash)throw new Error('بازخوانی پشتیبان با نسخه محلی یکسان نیست');
        await LD.idb.set(ackKey(scope,target,r.name),{at:LD.now(),hash:r.hash});
        sent++;
      }catch(e){failed++;console.warn('backup publish',e);}
    }
    if(pending.length>9)await LD.idb.set(retryKey,offset+batch.length);
    return {sent,failed,pending:Math.max(0,pending.length-sent)};
  }
  async function publishCurrent(scope,backend,target) {
    await captureQueue;
    const result=await publish(scope,backend,target);
    if(backend===LD.backends.github && scope.startsWith('github:') && await LD.idb.get('dirHandle')){
      try{
        const folder=LD.backends.folder;
        if(await folder.ensurePermission(false)){
          const mirror=await publish(scope,folder,await LD.scopeFor('folder'));
          result.sent+=mirror.sent;result.failed+=mirror.failed;
        }
      }catch(e){result.failed++;}
    }
    if(result.failed)LD.toast('بعضی پشتیبان‌های بیرونی تایید نشدند؛ نسخه محلی محفوظ است','warn');
    return result;
  }
  async function remoteList(backend,target) {
    if(!backend?.backupList)return [];
    return (await backend.backupList(target)).filter(x=>validName(x.name));
  }
  async function remoteRead(backend,name,target) {
    if(!validName(name))throw new Error('نام پشتیبان نامعتبر است');
    const text=await backend.backupRead(name,target);
    if(typeof text!=='string')throw new Error('پشتیبان یافت نشد');
    if(name.startsWith('life-v3-')&&!name.endsWith(await digest(text)+'.ldb'))throw new Error('تمامیت فایل پشتیبان تایید نشد');
    return text;
  }
  async function copies(r) {
    const p=ACK+enc(r.scope)+':',suffix=':'+r.name,keys=await LD.idb.keys();
    const out=[];
    for(const key of keys)if(typeof key==='string'&&key.startsWith(p)&&key.endsWith(suffix)){
      const a=await LD.idb.get(key);if(a?.hash===r.hash)out.push(decodeURIComponent(key.slice(p.length,-suffix.length)));
    }
    return out;
  }
  async function cleanupPlan(scope) {
    const rows=await list(scope), result=[];
    for(const [kind,keep] of Object.entries(tiers)){
      const sorted=rows.filter(r=>r.kind===kind).sort((a,b)=>b.period.localeCompare(a.period));
      for(const r of sorted.slice(keep))if((await copies(r)).length)result.push(r);
    }
    return result;
  }
  async function cleanup(scope,approvedKeys,targets=[]) {
    // Only scheduled records outside the retention window, never recovery/pinned/other scopes.
    const approved=new Set(approvedKeys), plan=await cleanupPlan(scope);
    let count=0;
    for(const r of plan)if(approved.has(r.key)){
      const known=await copies(r);let verified=false;
      for(const t of targets)if(known.includes(t.target)){
        try{const remote=await remoteRead(t.backend,r.name,t.target);if(remote===r.text&&await digest(remote)===r.hash){verified=true;break;}}catch(e){/* retain */}
      }
      if(verified){await LD.idb.del(r.key);count++;}
    }
    return count;
  }
  async function restore(text,mode,password,expectedScope=LD.state.scope,expectedGeneration=LD.state.generation) {
    if(!['merge','replace'].includes(mode))throw new Error('روش بازیابی انتخاب نشده است');
    return LD.exclusive(async()=>{
      const st=LD.state;
      if(st.scope!==expectedScope || st.generation!==expectedGeneration)throw new Error('داده یا محل ذخیره تغییر کرده؛ دوباره پیش‌نمایش را باز کنید');
      const gen=st.generation,session=st.session;
      const cp=await LD.checkpoint();
      const r=await inspect(text,session,password);
      complete(r.data);
      // Both original and imported snapshots are durable before applying a restore.
      await capture(st.scope,cp.text,session,LD.now(),'safety');
      await LD.recovery(st.scope,text,'restore-source');
      if(st.generation!==gen || st.scope!==expectedScope || st.session!==session)throw new Error('داده هم‌زمان تغییر کرده؛ بازیابی متوقف شد');
      const old=LD.clone(st.data), source=LD.clone(r.data), t=LD.now();
      let next;
      if(mode==='replace'){
        next=source;next.tombstones=Object.assign({},old.tombstones,source.tombstones);
        for(const col of LD.COLLECTIONS){
          const ids=new Set(next[col].map(x=>x.id));
          for(const x of old[col])if(!ids.has(x.id))next.tombstones[x.id]=t;
          for(const x of next[col]){x.updatedAt=t;delete next.tombstones[x.id];}
        }
        next.settings.updatedAt=t;
      }else next=LD.merge(old,source);
      next.meta=LD.clone(old.meta);
      await LD.commitRestore(next,expectedScope,gen,session);
      LD.router?.refresh();
      return true;
    });
  }
  // Called while unlocked, including local-only dashboards with no edits at midnight.
  async function tick() {
    const st=LD.state;if(!st.scope||!st.session||!st.data)return;
    const required=periods(LD.now());
    for(const [kind,period] of Object.entries(required))if(!await LD.idb.get(prefix(st.scope)+kind+':'+period)){
      await LD.checkpoint();await captureQueue;return;
    }
  }
  const status=()=>({error:lastCaptureError});
  return {labels,tiers,periods,digest,validName,inspect,capture,afterCheckpoint,createManual,beforeUpdate,emergencyDownload,list,publish,publishCurrent,remoteList,remoteRead,cleanupPlan,cleanup,restore,status,copies,tick};
})();

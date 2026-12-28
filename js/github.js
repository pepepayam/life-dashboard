/* همگام‌سازی از طریق یک مخزن خصوصی GitHub (بدون Azure) — فایل داده قبل از ارسال رمزگذاری شده است */
'use strict';
LD.github = (() => {
  const API = 'https://api.github.com';
  const cfg = () => { try { return JSON.parse(localStorage.getItem('ld.github') || '{}'); } catch (e) { return {}; } };
  const setCfg = (p) => localStorage.setItem('ld.github', JSON.stringify(Object.assign(cfg(), p)));
  const token = () => LD.credentials.get('gh.token');

  async function call(method, path, body, candidate = null) {
    const t = candidate || await token();
    if (!t) throw new Error('توکن GitHub وارد نشده');
    const r = await fetch(API + path, {
      method, cache: 'no-store',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 404 && method === 'GET') return null;
    if (r.status === 401) throw new Error('توکن GitHub نامعتبر یا منقضی است');
    if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch (e) { /* */ } throw new Error('GitHub: ' + r.status + ' ' + m); }
    return r.status === 204 ? {} : r.json();
  }
  const repositoryPath = ({ owner, repo }) => {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(owner || '') || !/^[a-zA-Z0-9_.-]+$/.test(repo || '') || ['.', '..'].includes(repo)) throw new Error('نام مخزن نامعتبر است');
    return `/repos/${owner}/${repo}`;
  };
  const filePath = (name, c) => repositoryPath(c) + '/contents/' + name.split('/').map(encodeURIComponent).join('/');
  /* base64 امن برای یونیکد */
  const toB64 = (s) => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
  const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

  async function readVersion(name, c = cfg(), t = null) {
    t = t || await token();
    // A 404 on a file cannot mean 'absent' if repository access is lost.
    const info=await call('GET',repositoryPath(c),null,t);
    if (!info || info.private !== true) throw new Error('دسترسی به مخزن خصوصی تایید نشد');
    const path=filePath(name,c), j=await call('GET',path+'?t='+Date.now(),null,t);
    if (!j) return {text:null,version:{path,sha:null}};
    if (typeof j.sha !== 'string' || !j.sha || (j.type && j.type !== 'file')) throw new Error('پاسخ فایل GitHub نامعتبر است');
    let text;
    if (j.content && j.encoding === 'base64') text=fromB64(j.content);
    else {
      const blob=await call('GET',repositoryPath(c)+'/git/blobs/'+encodeURIComponent(j.sha),null,t);
      if (!blob || blob.encoding !== 'base64') throw new Error('محتوای GitHub قابل خواندن نیست');
      text=fromB64(blob.content);
    }
    return {text,version:{path,sha:j.sha}};
  }
  const read=async name=>(await readVersion(name)).text;
  async function write(name,text,version) {
    const c=cfg(), t=await token(), path=filePath(name,c);
    if (!t) throw new Error('توکن GitHub وارد نشده');
    const info=await call('GET',repositoryPath(c),null,t);
    if (!info || info.private !== true) throw new Error('نوشتن فقط در مخزن خصوصی مجاز است');
    // Backups may obtain a fresh version; primary sync MUST supply the exact observed version.
    if (version === undefined) {
      if (name === LD.DATA_FILE) throw new Error('نسخه خوانده‌شده برای ذخیره لازم است');
      version=(await readVersion(name,c,t)).version;
    }
    if (!version || version.path !== path || !(version.sha === null || typeof version.sha === 'string'))
      throw new Error('نسخه مقصد تغییر کرده است');
    const body={message:'update '+name+' '+new Date().toISOString(),content:toB64(text)};
    if (version.sha) body.sha=version.sha;
    try {
      const j=await call('PUT',path,body,t);
      if (!j?.content?.sha) throw new Error('پاسخ ذخیره GitHub تایید نشد');
      return j.content.sha;
    } catch(e) {
      if (/409|422/.test(e.message)) throw Object.assign(new Error('فایل روی GitHub هم‌زمان تغییر کرده؛ نسخه محلی حفظ شد'),{code:'SYNC_CONFLICT'});
      throw e;
    }
  }

  async function backupList(target) {
    if(await LD.scopeFor('github')!==target)throw new Error('مخزن پشتیبان تغییر کرده است');
    const c=cfg(),t=await token(),info=await call('GET',repositoryPath(c),null,t);
    if(!info || info.private!==true)throw new Error('مخزن خصوصی تایید نشد');
    const rows=await call('GET',filePath('backups',c),null,t);
    if(await LD.scopeFor('github')!==target)throw new Error('مقصد تغییر کرده است');
    if(rows===null)return [];
    if(!Array.isArray(rows))throw new Error('پوشه پشتیبان نامعتبر');
    return rows.filter(x=>x.type==='file' && LD.backups.validName(x.name)).map(x=>({name:x.name,size:x.size}));
  }
  async function backupRead(name,target) {
    if(!LD.backups.validName(name)||await LD.scopeFor('github')!==target)throw new Error('مقصد یا نام پشتیبان نامعتبر');
    const result=await readVersion('backups/'+name);
    if(await LD.scopeFor('github')!==target)throw new Error('مقصد تغییر کرده است');
    return result.text;
  }
  async function backupPut(name,text,target) {
    if(!LD.backups.validName(name)||await LD.scopeFor('github')!==target)throw new Error('مقصد پشتیبان نامعتبر');
    if(!name.startsWith('life-v3-')||!name.endsWith(await LD.backups.digest(text)+'.ldb'))throw new Error('تمامیت پشتیبان تایید نشد');
    const path='backups/'+name, observed=await readVersion(path);
    if(await LD.scopeFor('github')!==target)throw new Error('مقصد تغییر کرده است');
    if(observed.text===text)return;
    if(observed.text!==null)throw new Error('بازنویسی پشتیبان مجاز نیست');
    await write(path,text,observed.version);
  }

  /* اتصال: توکن + نام مخزن را بررسی می‌کند */
  async function connect(tok, repoFull) {
    tok = tok.trim();
    if (!tok) throw new Error('توکن GitHub وارد نشده');
    const me = await call('GET', '/user', null, tok);
    if (!me || !me.login) throw new Error('حساب GitHub شناسایی نشد');
    const parts = repoFull.split('/');
    if (parts.length > 2) throw new Error('نام مخزن نامعتبر است');
    const [owner, repo] = parts.length === 2 ? parts : [me.login, parts[0]];
    const info = await call('GET', repositoryPath({ owner, repo }), null, tok);
    if (!info) throw new Error('مخزن ' + owner + '/' + repo + ' پیدا نشد یا توکن به آن دسترسی ندارد');
    if (info.private !== true) throw new Error('این مخزن عمومی است! برای امنیت فقط از مخزن خصوصی استفاده کنید');
    await LD.credentials.set('gh.token', tok);
    setCfg({ owner, repo, connected: true });
    return { owner, repo };
  }
  // Read-only connection test, no file or credential mutation.
  async function verifyConnection() {
    const c=cfg(),t=await token();
    if(!t)throw Error('توکن GitHub وارد نشده؛ اتصال را دوباره برقرار کنید.');
    const info=await call('GET',repositoryPath(c),null,t);
    if(!info||info.private!==true)throw Error('دسترسی به مخزن خصوصی تأیید نشد؛ توکن یا نام مخزن را بررسی کنید.');
    return true;
  }
  async function logout() { await LD.credentials.del('gh.token'); setCfg({ connected: false }); }

  return { read, readVersion, write, connect, logout, verifyConnection, cfg, setCfg,backupRead,backupPut,backupList };
})();

LD.backends.github = {
  label: 'GitHub (مخزن خصوصی)',
  supported: () => true,
  read: () => LD.github.read(LD.DATA_FILE),
  readVersion: () => LD.github.readVersion(LD.DATA_FILE),
  async write(text,version) {
    await LD.github.write(LD.DATA_FILE,text,version);
    await this.mirror(text);
  },
  async mirror(text) {
    // Folder mirror is not a second blind writable source.
    if (await LD.idb.get('dirHandle')) {
      try {
        const folder=LD.backends.folder;
        if (await folder.ensurePermission(false)) {
          const old=await folder.read(), scope=await LD.scopeFor('folder');
          const k='mirror:v2:'+LD.state.scope+':'+scope;
          const last=await LD.idb.get(k);
          if (old === null || old === last || old === text || old === LD.state.baseText) {
            if (old !== text) await folder.write(text,old);
            await LD.idb.set(k,text);
          } else LD.toast('نسخه پوشه متفاوت است؛ برای جلوگیری از حذف تغییرات، کپی جایگزین نشد','warn');
        }
      } catch(e) { console.warn('mirror',e); LD.toast('کپی پوشه انجام نشد؛ نسخه اصلی GitHub ذخیره شد','warn'); }
    }
  },
  backupScope:()=>LD.scopeFor('github'),
  backupRead:(name,target)=>LD.github.backupRead(name,target),
  backupPut:(name,text,target)=>LD.github.backupPut(name,text,target),
  backupList:target=>LD.github.backupList(target),
  name: async()=>{const c=LD.github.cfg();return c.owner?c.owner+'/'+c.repo:'';}
};

/* Folder is authoritative locally; cloud and local share the operation queue. */
LD.cloud=(()=>{
  let busy=false,lastError='';
  const ready=async()=>{try{return LD.github.cfg().connected && !!(await LD.credentials.get('gh.token'));}catch(e){return false;}};
  const auto=()=>LD.github.cfg().auto!==false;
  const pair=async()=>LD.state.scope+':'+await LD.scopeFor('github');
  async function run(manual) {
    if(busy || !LD.state.data || LD.state.backend!=='folder')return false;
    if(!(await ready()) || !navigator.onLine) {
      if(manual)LD.toast('اتصال GitHub یا اینترنت برقرار نیست؛ نسخه محلی محفوظ است','warn');
      return false;
    }
    busy=true;
    try {
      return await LD.exclusive(async()=>{
        const st=LD.state;
        if(!(await LD.syncCore(manual)))throw new Error('فایل پوشه هنوز ذخیره نشده است');
        const key='cloud:v2:'+await pair();
        const prior=await LD.idb.get(key);
        const observed=await LD.github.readVersion(LD.DATA_FILE);
        if(observed.text===null && prior?.text)throw LD.conflict('فایل GitHub ناپدید شده؛ خودکار جایگزین نمی‌شود');
        if(observed.text!==null) {
          const remote=(await LD.decodeRemote(observed.text,manual)).data;
          let base=prior?.text?(await LD.decodeRemote(prior.text,manual)).data:null;
          if(prior?.attemptText && LD.crypto.header(prior.attemptText).rev===remote.meta.rev) {
            const attempted=(await LD.decodeRemote(prior.attemptText,manual)).data;
            if(LD.equal(attempted,remote))base=attempted;
          }
          if(!LD.sameContent(remote,st.data)) {
            const cp=await LD.checkpoint();
            const merged=await LD.mergeRemote(LD.upgrade(remote),base && LD.upgrade(base),cp.text,observed.text,st.scope,manual);
            if(!LD.sameContent(merged,st.data)) {
              st.data=merged; LD.touch();
              if(!(await LD.syncCore(manual)))throw new Error('ادغام در پوشه ذخیره نشد');
              LD.router?.refresh();
            }
          }
        }
        // Only upload the exact committed folder version, not mutable memory.
        const text=st.baseText;
        if(!text || st.dirty)throw new Error('تغییر جدید در صف ذخیره است');
        if(await LD.backends.folder.read()!==text || key!=='cloud:v2:'+await pair())throw LD.conflict('نسخه پوشه یا مقصد تغییر کرده است؛ دوباره تلاش کنید');
        if(observed.text!==text) {
          await LD.idb.set(key,{text:prior?.text || null,at:prior?.at || null,attemptText:text});
          await LD.github.write(LD.DATA_FILE,text,observed.version);
        }
        await LD.idb.set(key,{text,at:LD.now()});
        if(LD.backups)await LD.backups.publishCurrent(st.scope,LD.backends.github,await LD.scopeFor('github')).catch(e=>console.warn('backup',e));
        lastError='';
        if(manual)LD.toast('همگام‌سازی ابری انجام شد');
        return true;
      });
    }catch(e){lastError=e.message||String(e);if(manual)LD.toast('همگام‌سازی ابری ناموفق: '+lastError,'warn');return false;}
    finally{busy=false;}
  }
  const schedule=LD.debounce(()=>{if(auto())run(false);},20000);
  function start(){
    if(LD.state.backend!=='folder')return;
    window.addEventListener('online',schedule);
    setInterval(()=>{if(auto()&&document.visibilityState==='visible')run(false);},600000);
    setTimeout(()=>{if(auto())run(false);},3000);
  }
  const status=async()=>({at:await ready()?(await LD.idb.get('cloud:v2:'+await pair()))?.at:null,error:lastError});
  return {run,schedule,start,status,ready,auto};
})();

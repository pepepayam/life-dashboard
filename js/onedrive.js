/* همگام‌سازی با OneDrive از طریق Microsoft Graph — OAuth2 کد مجوز + PKCE (بدون کتابخانه) */
'use strict';
LD.onedrive = (() => {
  const AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0';
  const SCOPE = 'Files.ReadWrite offline_access User.Read';
  const FOLDER = 'LifeDashboard';
  const redirectUri = () => location.origin + location.pathname;
  const cfg = () => { try { return JSON.parse(localStorage.getItem('ld.onedrive') || '{}'); } catch (e) { return {}; } };
  const setCfg = (p) => localStorage.setItem('ld.onedrive', JSON.stringify(Object.assign(cfg(), p)));
  let accessToken = null, expiresAt = 0;

  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomStr = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

  async function login() {
    const { clientId } = cfg();
    if (!clientId) throw new Error('ابتدا Client ID برنامه Azure را در تنظیمات وارد کنید');
    const verifier = randomStr(), state = randomStr();
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem('ld.pkce', JSON.stringify({ verifier, state, clientId, createdAt: Date.now() }));
    const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
    location.href = AUTH + '/authorize?' + q;
  }

  async function tokenRequest(params,defer=false) {
    const r = await fetch(AUTH + '/token', { method: 'POST', cache: 'no-store', redirect: 'error', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.assign({ client_id: cfg().clientId, scope: SCOPE }, params)) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || j.error || 'خطای ورود');
    if (typeof j.access_token !== 'string' || !j.access_token) throw new Error('پاسخ ورود نامعتبر است');
    if(defer)return j;
    accessToken = j.access_token; expiresAt = Date.now() + (j.expires_in - 60) * 1000;
    if (j.refresh_token) await LD.credentials.set('od.refresh', j.refresh_token);
    return accessToken;
  }

  /* بعد از بازگشت از صفحه ورود مایکروسافت فراخوانی می‌شود */
  async function handleRedirect() {
    const p = new URLSearchParams(location.search);
    if (!p.has('code') && !p.has('error')) return false;
    const raw = sessionStorage.getItem('ld.pkce');
    sessionStorage.removeItem('ld.pkce');
    history.replaceState(null, '', redirectUri());
    const saved = JSON.parse(raw || '{}');
    if (!saved.state || !saved.verifier || !p.get('state') || p.get('state') !== saved.state ||
        saved.clientId !== cfg().clientId || !Number.isFinite(saved.createdAt) || Date.now() - saved.createdAt > 15 * 60 * 1000 || Date.now() < saved.createdAt)
      throw new Error('درخواست ورود نامعتبر یا منقضی شده است');
    if (!p.get('code') || p.has('error')) throw new Error('ورود مایکروسافت لغو یا ناموفق شد');
    const tokens=await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: redirectUri(), code_verifier: saved.verifier },true);
    // A reconnect to another drive must never reuse the old offline journal.
    const drive=await fetch('https://graph.microsoft.com/v1.0/me/drive?$select=id',{cache:'no-store',headers:{Authorization:'Bearer '+tokens.access_token}});
    if(!drive.ok) throw new Error('شناسه OneDrive تایید نشد');
    const info=await drive.json();
    if(!info.id) throw new Error('شناسه OneDrive نامعتبر است');
    const previous=cfg();
    if(!tokens.refresh_token)throw new Error('اعتبارنامه قابل تازه‌سازی دریافت نشد');
    await LD.credentials.set('od.refresh',tokens.refresh_token);
    accessToken=tokens.access_token;expiresAt=Date.now()+(tokens.expires_in-60)*1000;
    setCfg({connected:true,driveId:info.id,scopeId:previous.driveId===info.id && previous.scopeId ? previous.scopeId : randomStr()});
    return true;
  }

  async function token() {
    if (accessToken && Date.now() < expiresAt) return accessToken;
    const rt = await LD.credentials.get('od.refresh');
    if (!rt) throw new Error('اتصال OneDrive برقرار نیست');
    return tokenRequest({ grant_type: 'refresh_token', refresh_token: rt });
  }

  const itemUrl = path => 'https://graph.microsoft.com/v1.0/me/drive/root:/' + FOLDER + '/' + path.split('/').map(encodeURIComponent).join('/');
  const verifyDrive=async headers=>{
    const r=await fetch('https://graph.microsoft.com/v1.0/me/drive?$select=id',{cache:'no-store',headers});
    if(!r.ok)throw new Error('دسترسی OneDrive تایید نشد');
    const d=await r.json(); const c=cfg();
    if(!d.id || (c.driveId && c.driveId!==d.id))throw new Error('حساب OneDrive تغییر کرده؛ دوباره متصل شوید');
    if(!c.driveId)setCfg({driveId:d.id});
    return d.id;
  };
  async function readVersion(path) {
    const t=await token();
    const headers={Authorization:'Bearer '+t};
    const driveId=await verifyDrive(headers),scopeId=cfg().scopeId;
    const meta=await fetch(itemUrl(path)+'?$select=id,eTag',{cache:'no-store',headers});
    if(meta.status===404) {
      // Distinguish missing file from inaccessible drive.
      return {text:null,version:{path,etag:null,itemId:null,scopeId,driveId}};
    }
    if(!meta.ok)throw new Error('خواندن مشخصات OneDrive ناموفق ('+meta.status+')');
    const item=await meta.json();
    if(!item.eTag || !item.id)throw new Error('نسخه OneDrive نامعتبر است');
    const content=await fetch(itemUrl(path)+':/content',{cache:'no-store',headers});
    if(!content.ok)throw new Error('خواندن OneDrive ناموفق ('+content.status+')');
    const text=await content.text();
    const verify=await fetch(itemUrl(path)+'?$select=id,eTag',{cache:'no-store',headers});
    if(!verify.ok)throw new Error('نسخه OneDrive تایید نشد');
    const current=await verify.json();
    if(current.id!==item.id || current.eTag!==item.eTag)throw Object.assign(new Error('فایل OneDrive هنگام خواندن تغییر کرد'),{code:'SYNC_CONFLICT'});
    return {text,version:{path,etag:item.eTag,itemId:item.id,scopeId,driveId}};
  }
  const read=async path=>(await readVersion(path)).text;
  async function write(path,text,version) {
    if(version===undefined) {
      if(path===LD.DATA_FILE)throw new Error('نسخه خوانده‌شده OneDrive لازم است');
      version=(await readVersion(path)).version;
    }
    if(!version || version.path!==path || version.scopeId!==cfg().scopeId)throw new Error('مقصد OneDrive تغییر کرده است');
    const headers={Authorization:'Bearer '+await token(),'Content-Type':'application/octet-stream'};
    const auth={Authorization:headers.Authorization};
    const driveId=await verifyDrive(auth);
    if(version.driveId!==driveId || version.scopeId!==cfg().scopeId)throw new Error('مقصد OneDrive تغییر کرده است');
    const current=await fetch(itemUrl(path)+'?$select=id,eTag',{cache:'no-store',headers:auth});
    const changed=()=>Object.assign(new Error('نسخه OneDrive تغییر کرده؛ نسخه محلی محفوظ است'),{code:'SYNC_CONFLICT'});
    if(version.etag===null) {
      if(current.status!==404)throw changed();
      headers['If-None-Match']='*';
    }else {
      if(!current.ok)throw changed();
      const item=await current.json();
      if(item.id!==version.itemId || item.eTag!==version.etag)throw changed();
      headers['If-Match']=version.etag;
    }
    const target=itemUrl(path)+':/content'+(version.etag===null?'?@microsoft.graph.conflictBehavior=fail':'');
    const r=await fetch(target,{method:'PUT',cache:'no-store',headers,body:text});
    if(r.status===409 || r.status===412)throw Object.assign(new Error('فایل OneDrive هم‌زمان تغییر کرد؛ نسخه محلی محفوظ است'),{code:'SYNC_CONFLICT'});
    if(!r.ok)throw new Error('نوشتن OneDrive ناموفق ('+r.status+')');
  }
  async function backupFolder(target,create=false) {
    if(await LD.scopeFor('onedrive')!==target)throw new Error('مقصد پشتیبان تغییر کرده است');
    const t=await token(),headers={Authorization:'Bearer '+t};
    await verifyDrive(headers);
    if(await LD.scopeFor('onedrive')!==target)throw new Error('مقصد پشتیبان تغییر کرده است');
    // Create only the archive directory inside the configured application folder.
    const url=itemUrl('backups'),response=await fetch(url+'?$select=id,folder',{cache:'no-store',headers});
    if(response.ok){const obj=await response.json();if(!obj.id||!obj.folder)throw new Error('پوشه پشتیبان نامعتبر');return {headers};}
    if(response.status!==404)throw new Error('دسترسی پوشه پشتیبان ناموفق');
    if(!create)return null;
    const parent='https://graph.microsoft.com/v1.0/me/drive/root:/'+encodeURIComponent(FOLDER)+':/children';
    const made=await fetch(parent,{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({name:'backups',folder:{},'@microsoft.graph.conflictBehavior':'fail'})});
    if(!made.ok && made.status!==409)throw new Error('ساخت پوشه پشتیبان ناموفق');
    return backupFolder(target,false);
  }
  async function backupRead(name,target) {
    if(!LD.backups.validName(name)||await LD.scopeFor('onedrive')!==target)throw new Error('مقصد یا نام پشتیبان نامعتبر');
    if(!await backupFolder(target))return null;
    const r=await readVersion('backups/'+name);
    if(await LD.scopeFor('onedrive')!==target)throw new Error('مقصد تغییر کرده است');
    return r.text;
  }
  async function backupPut(name,text,target) {
    if(!LD.backups.validName(name)||!name.startsWith('life-v3-')||!name.endsWith(await LD.backups.digest(text)+'.ldb'))throw new Error('تمامیت پشتیبان تایید نشد');
    if(!await backupFolder(target,true))throw new Error('پوشه پشتیبان یافت نشد');
    const path='backups/'+name,r=await readVersion(path);
    if(await LD.scopeFor('onedrive')!==target)throw new Error('مقصد تغییر کرده است');
    if(r.text===text)return;
    if(r.text!==null)throw new Error('نسخه پشتیبان موجود است؛ جایگزین نمی‌شود');
    await write(path,text,r.version);
  }
  async function backupList(target) {
    const folder=await backupFolder(target);if(!folder)return [];
    let url=itemUrl('backups')+':/children?$select=name,size,file&$top=200',rows=[],pages=0;
    while(url){
      const u=new URL(url);
      if(u.protocol!=='https:'||u.hostname!=='graph.microsoft.com'||!u.pathname.startsWith('/v1.0/')||++pages>100)throw new Error('صفحه فهرست پشتیبان نامعتبر یا بیش از حد طولانی است');
      if(await LD.scopeFor('onedrive')!==target)throw new Error('مقصد تغییر کرده است');
      const r=await fetch(url,{cache:'no-store',headers:folder.headers});
      if(!r.ok)throw new Error('فهرست پشتیبان OneDrive ناموفق');
      const j=await r.json();if(!Array.isArray(j.value))throw new Error('فهرست پشتیبان نامعتبر');
      rows.push(...j.value.filter(x=>x.file&&LD.backups.validName(x.name)).map(x=>({name:x.name,size:x.size})));
      url=j['@odata.nextLink']||null;
    }
    return rows;
  }
  async function logout() { await LD.credentials.del('od.refresh'); accessToken = null; setCfg({ connected: false }); }

  return { login, handleRedirect, read, readVersion, write, logout, cfg, setCfg, redirectUri,backupRead,backupPut,backupList };
})();

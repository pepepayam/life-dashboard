/* مدل داده، ذخیره‌سازی، همگام‌سازی و ادغام */
'use strict';
LD.COLLECTIONS = ['units', 'accounts', 'categories', 'transactions', 'cheques', 'loans', 'debts', 'people', 'assets',
  'csLots', 'cafeSales', 'projects', 'ideas', 'vault', 'reminders', 'reports'];
LD.DATA_FILE = 'life-data.ldb';

LD.defaultData = () => {
  const t = LD.now();
  const mk = (o) => Object.assign({ id: LD.uid(), createdAt: t, updatedAt: t }, o);
  const units = [
    mk({ id: 'personal', name: 'شخصی', aliases: 'خانه خونه شخصی خودم', color: 1 }),
    mk({ id: 'coldstore', name: 'سردخانه', aliases: 'سردخونه سردخانه انبار', color: 2 }),
    mk({ id: 'cafe', name: 'کافه', aliases: 'کافه کافی شاپ', color: 3 }),
    mk({ id: 'projects', name: 'پروژه‌ها', aliases: 'پروژه', color: 4 }),
  ];
  const cats = [];
  const addCats = (unitId, type, names) => names.forEach((n) => cats.push(mk({ unitId, type, name: n })));
  addCats('personal', 'expense', ['خوراک و خرید خانه', 'اجاره و قبوض', 'حمل‌ونقل و خودرو', 'سلامت و درمان', 'آموزش', 'پوشاک', 'تفریح و سفر', 'هدیه و کمک', 'اقساط و وام', 'سایر']);
  addCats('personal', 'income', ['حقوق و برداشت از کسب‌وکار', 'سود سرمایه‌گذاری', 'اجاره دریافتی', 'سایر']);
  addCats('coldstore', 'expense', ['برق', 'تعمیرات و نگهداری', 'گاز و سوخت', 'حقوق کارگران', 'بیمه و مالیات', 'حمل و تخلیه', 'سایر']);
  addCats('coldstore', 'income', ['کرایه نگهداری', 'خدمات بارگیری', 'سایر']);
  addCats('cafe', 'expense', ['مواد اولیه', 'حقوق پرسنل', 'اجاره', 'قبوض', 'تجهیزات', 'تبلیغات', 'سایر']);
  addCats('cafe', 'income', ['فروش', 'سایر']);
  addCats('projects', 'expense', ['سرمایه‌گذاری', 'هزینه جاری پروژه', 'سایر']);
  addCats('projects', 'income', ['بازگشت سرمایه', 'سود پروژه', 'سایر']);
  const catId = (u, n) => cats.find((c) => c.unitId === u && c.name === n).id;
  return {
    meta: { version: 1, rev: LD.uid(), savedAt: t, createdAt: t },
    settings: {
      updatedAt: t,
      domains: ['کسب‌وکار جدید', 'سردخانه', 'کافه', 'سرمایه‌گذاری', 'شخصی و خانواده', 'سلامت', 'یادگیری'],
      rates: { USD: 0, EUR: 0, GOLD: 0 },
      keywordMap: [
        { word: 'شیر', unitId: 'cafe', categoryId: catId('cafe', 'مواد اولیه') },
        { word: 'قهوه', unitId: 'cafe', categoryId: catId('cafe', 'مواد اولیه') },
        { word: 'شکر', unitId: 'cafe', categoryId: catId('cafe', 'مواد اولیه') },
        { word: 'کمپرسور', unitId: 'coldstore', categoryId: catId('coldstore', 'تعمیرات و نگهداری') },
        { word: 'برق', unitId: 'coldstore', categoryId: catId('coldstore', 'برق') },
        { word: 'کرایه', unitId: 'coldstore', categoryId: catId('coldstore', 'کرایه نگهداری') },
        { word: 'بنزین', unitId: 'personal', categoryId: catId('personal', 'حمل‌ونقل و خودرو') },
      ],
      autoLockMin: 15,
      csAppleTariffs: [],
    },
    tombstones: {},
    units, categories: cats,
    accounts: [mk({ name: 'صندوق نقدی', kind: 'cash', unitId: 'personal', currency: 'IRT', opening: 0 })],
    transactions: [], cheques: [], loans: [], debts: [], people: [], assets: [],
    csLots: [], cafeSales: [], projects: [], ideas: [], vault: [], reminders: [], reports: [],
  };
};

/* ---------- حالت برنامه ---------- */
LD.state = { data: null, session: null, backend: null, baseRev: null, baseText: null, baseData: null, attemptText: null, scope: null, stamp: null, generation: 0, durable: -1, cacheError: false, dirty: false, saving: false, listeners: [] };

LD.db = {
  list(col) { return (LD.state.data[col] || []); },
  get(col, id) { return this.list(col).find((x) => x.id === id); },
  put(col, obj) {
    if(LD.state.restoring)throw new Error('بازیابی در حال ثبت است؛ دوباره تلاش کنید');
    const arr = LD.state.data[col] || (LD.state.data[col] = []);
    const t = LD.now();
    for (const k in obj) if (obj[k] === undefined) delete obj[k];
    if (!obj.id) obj.id = LD.uid();
    const i = arr.findIndex((x) => x.id === obj.id);
    if (i >= 0) arr[i] = Object.assign({}, arr[i], obj, { updatedAt: t });
    else arr.push(Object.assign({ createdAt: t }, obj, { updatedAt: t }));
    LD.changed();
    return obj.id;
  },
  // Apply a group of inserts/updates together, before any checkpoint can observe it.
  putMany(entries) {
    if (LD.state.restoring) throw new Error('بازیابی در حال ثبت است؛ دوباره تلاش کنید');
    const copies = new Map(), ids = [], t = LD.now();
    for (const [col, input] of entries) {
      if (!LD.COLLECTIONS.includes(col)) throw new Error('مجموعه نامعتبر');
      if (!copies.has(col)) copies.set(col, this.list(col).slice());
      const obj = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
      obj.id ||= LD.uid();
      const arr = copies.get(col), i = arr.findIndex(x => x.id === obj.id);
      if (i < 0) arr.push({ createdAt: t, ...obj, updatedAt: t });
      else arr[i] = { ...arr[i], ...obj, updatedAt: t };
      ids.push(obj.id);
    }
    for (const [col, arr] of copies) LD.state.data[col] = arr;
    if (entries.length) LD.changed();
    return ids;
  },
  remove(col, id) {
    if(LD.state.restoring)throw new Error('بازیابی در حال ثبت است؛ دوباره تلاش کنید');
    const arr = LD.state.data[col] || [];
    const i = arr.findIndex((x) => x.id === id);
    if (i >= 0) arr.splice(i, 1);
    LD.state.data.tombstones[id] = LD.now();
    LD.changed();
  },
  setSettings(patch) { if(LD.state.restoring)throw new Error('بازیابی در حال ثبت است؛ دوباره تلاش کنید'); Object.assign(LD.state.data.settings, patch, { updatedAt: LD.now() }); LD.changed(); },
};

LD.onChange = (fn) => LD.state.listeners.push(fn);
LD.changed = () => {
  LD.touch();
  LD.setSaveStatus('pending');
  // checkpoint starts immediately, independent of the network debounce.
  LD.requestCheckpoint();
  LD.scheduleSave();
  LD.refreshReviewBadge?.();
};
LD.scheduleSave = LD.debounce(() => LD.save(), 1500);
LD.touch = () => { LD.state.dirty = true; LD.state.generation++; };
LD.setSaveStatus = (s, msg) => {
  const el = document.getElementById('save-status');
  if (!el) return;
  const map = { pending: 'در حال تغییر…', saving: 'در حال ذخیره…', saved: 'ذخیره و همگام‌سازی تأیید شد', local: 'ذخیره محلی تأیید شد', recovering: 'در حال بازیابی اتصال ذخیره محلی…', error: 'خطا در ذخیره', offline: 'ذخیره محلی؛ فقط روی این دستگاه', waiting: 'ذخیره محلی؛ در انتظار همگام‌سازی' };
  el.textContent = msg || map[s];
  el.dataset.s = s;
};

/* ---------- ادغام رکوردبه‌رکورد ---------- */
LD.merge = (local, remote) => {
  const out = JSON.parse(JSON.stringify(local));
  const tomb = Object.assign({}, remote.tombstones || {});
  for (const id in local.tombstones || {}) if (!tomb[id] || tomb[id] < local.tombstones[id]) tomb[id] = local.tombstones[id];
  out.tombstones = tomb;
  for (const col of LD.COLLECTIONS) {
    const map = new Map();
    for (const x of remote[col] || []) map.set(x.id, x);
    for (const x of local[col] || []) { const r = map.get(x.id); if (!r || (x.updatedAt || '') >= (r.updatedAt || '')) map.set(x.id, x); }
    out[col] = [...map.values()].filter((x) => !tomb[x.id] || tomb[x.id] < x.updatedAt);
  }
  if ((remote.settings?.updatedAt || '') > (local.settings?.updatedAt || '')) out.settings = remote.settings;
  return out;
};

/* ---------- لایه‌های ذخیره‌سازی ---------- */
LD.backends = {
  /* پوشه روی دیسک (پوشه OneDrive) با File System Access API */
  folder: {
    label: 'پوشه روی این کامپیوتر',
    supported: () => 'showDirectoryPicker' in window,
    async pick() {
      const dir = await window.showDirectoryPicker({ id: 'lifedashboard', mode: 'readwrite', startIn: 'documents' });
      const previous = await LD.idb.get('dirHandle');
      const same = previous && await dir.isSameEntry(previous);
      const existing=await LD.idb.get('dirScope');
      await LD.idb.setMany({dirHandle:dir,dirScope:same && existing ? existing : LD.uid()});
      return dir;
    },
    async ensurePermission(interactive) {
      const dir = await LD.idb.get('dirHandle');
      if (!dir) return false;
      let p = await dir.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted' && interactive) p = await dir.requestPermission({ mode: 'readwrite' });
      return p === 'granted' ? dir : false;
    },
    async read() {
      const dir = await this.ensurePermission(false);
      if (!dir) throw new Error('دسترسی به پوشه داده نشده');
      try { const fh = await dir.getFileHandle(LD.DATA_FILE); return await (await fh.getFile()).text(); }
      catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
    },
    async readVersion() { const text = await this.read(); return { text, version: text }; },
    async write(text, expected) {
      const dir = await this.ensurePermission(false);
      if (!dir) throw new Error('دسترسی به پوشه داده نشده');
      if (expected !== undefined && await this.read() !== expected) throw LD.conflict('فایل پوشه هم‌زمان تغییر کرده است');
      const fh = await dir.getFileHandle(LD.DATA_FILE, { create: true });
      const w = await fh.createWritable({mode:'exclusive'});
      try {
        await w.write(text);
        if (expected !== undefined) {
          // create:true may have created an empty file after a previously missing file.
          const current = await this.read();
          if (current !== expected && !(expected === null && current === '')) throw LD.conflict('فایل پوشه هم‌زمان تغییر کرده است');
        }
        await w.close();
      } catch (e) { try { await w.abort(); } catch (_) {} throw e; }
    },
    backupScope:()=>LD.scopeFor('folder'),
    async backupDir(target,create=false) {
      if(await this.backupScope()!==target)throw new Error('پوشه پشتیبان تغییر کرده');
      const dir=await this.ensurePermission(false);
      if(!dir || await this.backupScope()!==target)throw new Error('دسترسی پوشه پشتیبان تایید نشد');
      try{return await dir.getDirectoryHandle('backups',{create});}
      catch(e){if(e.name==='NotFoundError'&&!create)return null;throw e;}
    },
    async backupRead(name,target) {
      if(!LD.backups.validName(name))throw new Error('نام پشتیبان نامعتبر');
      const dir=await this.backupDir(target);
      if(!dir)return null;
      try{return await (await (await dir.getFileHandle(name)).getFile()).text();}
      catch(e){if(e.name==='NotFoundError')return null;throw e;}
    },
    async backupPut(name,text,target) {
      if(!LD.backups.validName(name)||await LD.backups.digest(text)!==name.split('-').at(-1).slice(0,-4))throw new Error('نام یا محتوای پشتیبان نامعتبر');
      const dir=await this.backupDir(target,true);
      const old=await this.backupRead(name,target);
      if(old===text)return;
      if(old!==null)throw new Error('نسخه موجود جایگزین نمی‌شود');
      const fh=await dir.getFileHandle(name,{create:true});
      const w=await fh.createWritable({mode:'exclusive'});
      try {
        const existing=await (await fh.getFile()).text();
        if(existing!==''&&existing!==text)throw new Error('نسخه پشتیبان هم‌زمان ایجاد شده');
        await w.write(text);await w.close();
      }catch(e){try{await w.abort();}catch(_){}throw e;}
    },
    async backupList(target) {
      const dir=await this.backupDir(target);if(!dir)return [];
      const rows=[];for await(const [name,h] of dir.entries())if(h.kind==='file'&&LD.backups.validName(name))rows.push({name});
      return rows;
    },
    async name() { const d = await LD.idb.get('dirHandle'); return d ? d.name : ''; },
  },
  /* OneDrive از طریق Microsoft Graph (برای گوشی) — در onedrive.js پیاده شده */
  onedrive: {
    label: 'OneDrive (آنلاین)',
    supported: () => location.protocol === 'https:' || location.hostname === 'localhost',
    read: () => LD.onedrive.read(LD.DATA_FILE),
    readVersion: () => LD.onedrive.readVersion(LD.DATA_FILE),
    write: (text, version) => LD.onedrive.write(LD.DATA_FILE, text, version),
    backupScope:()=>LD.scopeFor('onedrive'),
    backupPut:(name,text,target)=>LD.onedrive.backupPut(name,text,target),
    backupRead:(name,target)=>LD.onedrive.backupRead(name,target),
    backupList:target=>LD.onedrive.backupList(target),
    name: async () => 'OneDrive/LifeDashboard',
  },
  /* فقط همین دستگاه (کش مرورگر) */
  local: {
    label: 'فقط همین دستگاه',
    supported: () => true,
    read: () => LD.getReplica('local').then(x => x?.text || null),
    write: () => Promise.resolve(),
    backup: () => Promise.resolve(),
    name: async () => 'حافظه مرورگر',
  },
};

LD.backend = () => LD.backends[LD.state.backend];

/* ---------- نسخه محلی رمزدار و هماهنگی ---------- */
LD.clone = value => JSON.parse(JSON.stringify(value));
LD.conflict = msg => Object.assign(new Error(msg), { code: 'SYNC_CONFLICT' });
LD.canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(LD.canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + LD.canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
};
LD.equal = (a,b) => LD.canonical(a) === LD.canonical(b);
LD.sameContent=(a,b)=>{
  if(!a || !b)return false;
  const {meta:m1,...left}=a, {meta:m2,...right}=b;
  return LD.equal(left,right);
};
LD.upgrade = (data) => {
  const def = LD.defaultData();
  for (const col of LD.COLLECTIONS) if (!Array.isArray(data[col])) data[col] = def[col];
  data.tombstones = data.tombstones || {};
  data.settings = Object.assign({}, def.settings, data.settings || {});
  return data;
};

// Merge three versions. An edit/delete or two differing edits to the same record
// are not resolved by timestamps when we have a common ancestor.
LD.mergeThree = (base, local, remote, resolution=null) => {
  if (!base) return LD.merge(local, remote);
  const out = LD.clone(local), conflicts=[];
  const choose = (b, l, r, label) => {
    if (LD.equal(l,r)) return l;
    if (LD.equal(l,b)) return r;
    if (LD.equal(r,b)) return l;
    if(resolution==='local')return l;
    if(resolution==='remote')return r;
    conflicts.push(label); return l;
  };
  for (const col of LD.COLLECTIONS) {
    const rows = [base,local,remote].map(d => new Map((d[col] || []).map(x => [x.id,x])));
    const ids = new Set(rows.flatMap(m => [...m.keys()]));
    out[col] = [...ids].map(id => choose(...rows.map(m => m.get(id)),col+' / '+id)).filter(Boolean);
  }
  // Tombstones are merged monotonically; records selected by three-way merge
  // are retained only when they are not deleted according to existing format.
  out.tombstones = Object.assign({}, base.tombstones, local.tombstones);
  for (const [id,t] of Object.entries(remote.tombstones || {})) if (!out.tombstones[id] || out.tombstones[id] < t) out.tombstones[id] = t;
  for (const col of LD.COLLECTIONS) for (const x of out[col]) if (out.tombstones[x.id] && out.tombstones[x.id] >= x.updatedAt) delete out.tombstones[x.id];
  const fields = new Set([base,local,remote].flatMap(d => Object.keys(d.settings || {})));
  out.settings = {};
  for (const k of fields) {
    if (k === 'updatedAt') continue;
    const v = choose(base.settings?.[k],local.settings?.[k],remote.settings?.[k],'settings / '+k);
    if (v !== undefined) out.settings[k] = v;
  }
  out.settings.updatedAt = [local.settings?.updatedAt,remote.settings?.updatedAt].filter(Boolean).sort().pop() || LD.now();
  if(conflicts.length)throw Object.assign(LD.conflict('دو دستگاه یک رکورد یا تنظیم را هم‌زمان تغییر داده‌اند؛ هر دو نسخه حفظ شدند'),{conflicts});
  return out;
};

LD.scopeFor = async backend => {
  if (backend === 'local') return 'local';
  if (backend === 'github') {
    const {owner,repo} = LD.github.cfg();
    if (!owner || !repo) throw new Error('مخزن GitHub مشخص نیست');
    return 'github:' + owner.toLowerCase() + '/' + repo.toLowerCase();
  }
  if (backend === 'folder') {
    const id=await LD.idb.getOrCreate('dirScope',LD.uid());
    return 'folder:' + id;
  }
  if (backend === 'onedrive') {
    let id = LD.onedrive.cfg().scopeId;
    if (!id) { id = 'legacy-' + LD.uid(); LD.onedrive.setCfg({scopeId:id}); }
    return 'onedrive:' + id;
  }
  throw new Error('محل ذخیره نامعتبر');
};
LD.replicaKey = scope => 'replica:v2:' + scope;
// Old single cache is never erased or silently attached to another destination.
LD.bindLegacy = async scope => {
  if (await LD.idb.get('cache') && !(await LD.idb.get('legacyOwner'))) {
    await LD.idb.compareAndSet('legacyOwner',null,{stamp:LD.uid(),scope});
  }
};
LD.getReplica = async scope => {
  const current = await LD.idb.get(LD.replicaKey(scope));
  if (current) return current;
  if ((await LD.idb.get('legacyOwner'))?.scope === scope) {
    const text = await LD.idb.get('cache');
    if (text) return {text, stamp:null, pending:scope !== 'local', baseText:null, legacy:true};
  }
  return null;
};
LD.recovery = async (scope,text,reason) => {
  if (!text) return;
  const key = 'recovery:v2:' + scope + ':' + LD.uid() + ':' + reason;
  await LD.idb.set(key,{text, reason, at:LD.now()});
};
LD.listRecovery = async () => {
  const keys = (await LD.idb.keys()).filter(k => typeof k === 'string' && (k.startsWith('recovery:v2:') || k.startsWith('replica:v2:') || k === 'cache'));
  return Promise.all(keys.map(async key => {
    const v = await LD.idb.get(key);
    return {key,text:typeof v === 'string' ? v : v?.text, reason:v?.reason || (key === 'cache' ? 'نسخه قدیمی' : 'نسخه محلی')};
  })).then(items => items.filter(i => i.text));
};

let journalQueue = Promise.resolve(), operationQueue = Promise.resolve(), checkpointRequested=false;
LD.requestCheckpoint=()=>{
  if(checkpointRequested)return;
  checkpointRequested=true;
  LD.checkpoint().catch(()=>{});
  Promise.resolve().then(()=>{checkpointRequested=false;});
};
LD.exclusive = fn => {
  const job = operationQueue.then(fn);
  operationQueue = job.catch(() => {});
  return job;
};
LD.checkpoint = () => {
  const job = journalQueue.then(async () => {
    const st = LD.state;
    if (!st.data || !st.session || !st.scope) throw new Error('محل ذخیره محلی آماده نیست');
    const generation = st.generation, checkpointSession=st.session, checkpointScope=st.scope;
    const snapshot = LD.clone(st.data);
    // Every edit receives a unique revision; checkpoint metadata never claims a later edit was sent.
    if (st.durable !== generation || st.dirty && !snapshot.meta.rev) {
      snapshot.meta.rev = LD.uid(); snapshot.meta.savedAt = LD.now();
      st.data.meta = LD.clone(snapshot.meta);
    }
    try {
    const text = await LD.crypto.encrypt(checkpointSession,snapshot);
    const record = {stamp:LD.uid(),text,baseText:st.baseText,attemptText:st.attemptText,pending:st.backend !== 'local' && st.dirty};
      if (!(await LD.idb.compareAndSet(LD.replicaKey(st.scope),st.stamp,record))) {
        await LD.recovery(st.scope,text,'other-tab');
        throw LD.conflict('تب دیگری نسخه محلی را تغییر داده؛ نسخه شما جداگانه در بازیابی نگه داشته شد');
      }
      st.stamp = record.stamp; st.durable = generation; st.cacheError = false;
      if (st.backend === 'local' && st.generation === generation) st.dirty = false;
      if (!st.saving) LD.setSaveStatus(st.generation!==generation?'pending':st.backend==='local'?'offline':st.dirty?'waiting':'local');
      LD.backups?.afterCheckpoint(checkpointScope,text,checkpointSession).catch(()=>{});
      return {text,snapshot,generation};
    } catch (e) {
      st.cacheError = true;
      LD.setSaveStatus('error','ذخیره محلی تایید نشد؛ صفحه را نبندید و خروجی رمزدار بگیرید');
      throw e;
    }
  });
  journalQueue = job.catch(() => {});
  return job;
};

// Commit a prepared restore atomically to the local journal BEFORE changing live state.
LD.commitRestore = (next,scope,generation,session) => {
  const job=journalQueue.then(async()=>{
    const st=LD.state;
    if(st.scope!==scope||st.generation!==generation||st.session!==session)throw new Error('داده یا نشست تغییر کرده است');
    st.restoring=true;
    try{
      const snapshot=LD.clone(next);
      snapshot.meta.rev=LD.uid();snapshot.meta.savedAt=LD.now();
      const text=await LD.crypto.encrypt(session,snapshot);
      if(st.scope!==scope||st.generation!==generation||st.session!==session)throw new Error('داده یا نشست تغییر کرده است');
      const record={stamp:LD.uid(),text,baseText:st.baseText,attemptText:st.attemptText,pending:st.backend!=='local'};
      if(!await LD.idb.compareAndSet(LD.replicaKey(scope),st.stamp,record))throw LD.conflict('نسخه محلی در تب دیگری تغییر کرد؛ بازیابی اعمال نشد');
      st.data=snapshot;st.generation=generation+1;st.durable=st.generation;st.stamp=record.stamp;st.cacheError=false;st.dirty=record.pending;
      LD.backups?.afterCheckpoint(scope,text,session).catch(()=>{});
      return true;
    }finally{st.restoring=false;}
  });
  journalQueue=job.catch(()=>{});
  return job;
};

LD.openReplica = async ({backend,scope,record,remoteText,password,importText=null,create=false}) => {
  // Authenticate ALL required input before replacing any local checkpoint.
  const source = importText ?? record?.text ?? remoteText;
  const opened = source !== null && source !== undefined ? await LD.crypto.decrypt(source,{password}) :
    {data:LD.defaultData(),session:await LD.crypto.newSession(password)};
  let base = null;
  if (record?.baseText && importText === null) {
    try { base = (await LD.crypto.decrypt(record.baseText,{session:opened.session,password})).data; } catch (e) {
      // Old key after rotation: leave old encrypted ancestor in recovery, do not silently overwrite.
      throw new Error('نسخه پایه محلی با این رمز قابل خواندن نیست؛ ابتدا نسخه بازیابی را دانلود کنید');
    }
  }
  if (importText && record?.text) await LD.recovery(scope,record.text,'before-import');
  const st = LD.state, previous=Object.assign({},LD.state);
  Object.assign(st,{backend,scope,stamp:record?.stamp ?? null,data:LD.upgrade(opened.data),session:opened.session,
    baseText:importText ? null : record ? record.baseText || null : remoteText || null,
    baseData:importText ? null : record ? base && LD.upgrade(base) : remoteText ? LD.clone(opened.data) : null,
    baseRev:importText ? null : record ? base?.meta.rev || null : remoteText ? opened.data.meta.rev : null,
    attemptText:importText ? null : record?.attemptText || null, generation:0,durable:-1,cacheError:false,
    dirty:backend !== 'local' && (!!record?.pending || !remoteText && !record || create || !!importText)});
  // A clean cached replica remains clean offline; pending flags survive reload.
  try { await LD.checkpoint(); } catch(e) { Object.assign(st,previous); throw e; }
};
LD.openText = async (text,password) => LD.openReplica({backend:'local',scope:'local',record:await LD.getReplica('local'),remoteText:null,password,importText:text});

LD.readRemote = async (backend=LD.backend()) => {
  if (backend.readVersion) return backend.readVersion();
  const text = await backend.read(); return {text,version:text};
};
LD.decodeRemote = async (text,manual=false) => {
  try { return await LD.crypto.decrypt(text,{session:LD.state.session}); }
  catch (e) {
    if (e.code !== 'NEED_PASSWORD' || !manual) throw e;
    return LD.crypto.decrypt(text,{password:await LD.ui.askPassword('رمز فایل دستگاه دیگر را وارد کنید:')});
  }
};
LD.mergeRemote = async (remote,base,localText,remoteText,scope=LD.state.scope,manual=false) => {
  const st=LD.state;
  if (!base && LD.equal(st.data,remote)) return LD.clone(remote);
  if (!base) {
    // Legacy replicas have no ancestor: preserve BOTH before deterministic legacy merge.
    await LD.recovery(scope,localText,'legacy-local');
    await LD.recovery(scope,remoteText,'legacy-remote');
    LD.toast('نسخه‌های پیش از ادغام در بخش بازیابی حفظ شدند','warn');
  }
  try { return LD.mergeThree(base,st.data,remote); }
  catch(e) {
    await LD.recovery(scope,localText,'conflict-local');
    await LD.recovery(scope,remoteText,'conflict-remote');
    if(manual && e.code==='SYNC_CONFLICT' && LD.ui?.chooseSyncConflict) {
      const choice=await LD.ui.chooseSyncConflict(e.conflicts||[]);
      if(choice==='local' || choice==='remote') {
        // Archive the latest local version again after the user decides.
        const latest=await LD.checkpoint();
        await LD.recovery(scope,latest.text,'conflict-local');
        return LD.mergeThree(base,st.data,remote,choice);
      }
    }
    throw e;
  }
};
LD.syncCore = async (manual=false) => {
  const st=LD.state;
  if (!st.data || !st.session || !st.scope) return false;
  st.saving=true; LD.setSaveStatus('saving');
  try {
    let cp=await LD.checkpoint();
    if (st.backend === 'local') { LD.setSaveStatus('offline'); return true; }
    const be=LD.backend();
    const observed=await LD.readRemote(be);
    if(observed.text!==null && typeof observed.text!=='string')throw new Error('پاسخ مقصد نامعتبر است');
    if (await LD.scopeFor(st.backend) !== st.scope) throw LD.conflict('محل ذخیره تغییر کرده؛ دوباره وارد شوید');
    if (observed.text === null && st.baseText) throw LD.conflict('فایل مقصد ناپدید شده است؛ نسخه محلی محفوظ است، خودکار جایگزین نمی‌شود');
    if (observed.text !== null) {
      const r=await LD.decodeRemote(observed.text,manual);
      const remote=LD.upgrade(r.data);
      // An upload whose response was lost may actually have reached the server.
      if (st.attemptText && LD.crypto.header(st.attemptText).rev === remote.meta.rev) {
        const attempted=(await LD.crypto.decrypt(st.attemptText,{session:r.session})).data;
        if (LD.equal(attempted,remote)) { st.baseText=observed.text; st.baseData=LD.clone(remote); st.baseRev=remote.meta.rev; st.attemptText=null; }
      }
      if (remote.meta.rev !== st.baseRev || !LD.equal(remote,st.baseData)) {
        if (!st.dirty && st.baseData) {
          st.data=LD.clone(remote); st.session=r.session; st.generation++;
        } else {
          // Make a fresh local recovery snapshot; edits during network read are included.
          cp=await LD.checkpoint();
          st.data=await LD.mergeRemote(remote,st.baseData,cp.text,observed.text,st.scope,manual);
          st.session=r.session; LD.touch();
        }
        st.baseText=observed.text; st.baseData=LD.clone(remote); st.baseRev=remote.meta.rev;
        LD.router?.refresh();
      } else { st.session=r.session; st.baseText=observed.text; st.baseData=LD.clone(remote); }
    }
    if (!st.dirty && observed.text !== null) {
      st.attemptText=null; await LD.checkpoint();
      if(be.mirror)await be.mirror(observed.text);
      if(LD.backups)await LD.backups.publishCurrent(st.scope,be,st.scope).catch(e=>console.warn('backup',e));
      LD.setSaveStatus(st.dirty ? 'waiting' : 'saved',st.dirty ? 'تغییر جدید در انتظار همگام‌سازی' : 'به‌روز شد');
      if(st.dirty)LD.scheduleSave();
      return !st.dirty;
    }
    if (!st.dirty) LD.touch();
    cp=await LD.checkpoint();
    st.attemptText=cp.text;
    // Persist the exact attempted version before PUT, even if newer edits arrived.
    await LD.checkpoint();
    if (await LD.scopeFor(st.backend) !== st.scope) throw LD.conflict('محل ذخیره تغییر کرده است');
    await be.write(cp.text,observed.version);
    st.baseRev=cp.snapshot.meta.rev; st.baseData=LD.clone(cp.snapshot); st.baseText=cp.text; st.attemptText=null;
    if (st.generation === cp.generation) st.dirty=false;
    await LD.checkpoint();
    LD.setSaveStatus(st.dirty ? 'waiting' : 'saved');
    // The backup archive has its own status, independent of primary synchronization.
    if(LD.backups)await LD.backups.publishCurrent(st.scope,be,st.scope).catch(e=>console.warn('backup',e));
    if (st.backend === 'folder') LD.cloud?.schedule();
    if (st.dirty) LD.scheduleSave();
    return !st.dirty;
  } catch(e) {
    console.warn('sync',e);
    LD.setSaveStatus(st.cacheError ? 'error' : 'waiting', (st.cacheError ? 'ذخیره محلی تایید نشد: ' : 'همگام‌سازی انجام نشد؛ نسخه محلی حفظ شده: ') + (e.message||e));
    if (manual) LD.toast(e.message||String(e),'warn');
    return false;
  } finally { st.saving=false; }
};
let activeSave=null;
LD.save = (force=false,manual=false) => {
  if (activeSave) return activeSave;
  if (!LD.state.dirty && !force) return Promise.resolve(true);
  const job=LD.exclusive(()=>LD.syncCore(manual));
  activeSave=job.finally(()=>{activeSave=null;});
  return activeSave;
};
LD.rotatePassword = password => LD.exclusive(async()=>{
  const st=LD.state;
  if(password.length<12)throw new Error('رمز جدید باید حداقل ۱۲ کاراکتر باشد');
  if(!(await LD.syncCore(true)))throw new Error('ابتدا همگام‌سازی را کامل کنید');
  const before=await LD.checkpoint(), oldSession=st.session;
  const newSession=await LD.crypto.newSession(password);
  if(st.generation!==before.generation)throw new Error('تغییر جدید ثبت شده؛ دوباره تلاش کنید');
  await LD.recovery(st.scope,before.text,'before-password-change');
  if(st.backend==='local') {
    st.session=newSession; LD.touch();
    try { await LD.checkpoint(); return true; }
    catch(e) { st.session=oldSession; LD.touch(); throw e; }
  }
  const be=LD.backend(), observed=await LD.readRemote(be);
  if(!observed.text)throw new Error('فایل مقصد موجود نیست؛ تغییر رمز متوقف شد');
  const r=await LD.crypto.decrypt(observed.text,{session:oldSession});
  if(!LD.equal(LD.upgrade(r.data),st.baseData) || st.generation!==before.generation)
    throw LD.conflict('نسخه مقصد یا داده محلی تغییر کرده؛ ابتدا همگام‌سازی کنید');
  const data=LD.clone(st.data);
  data.meta.rev=LD.uid();data.meta.savedAt=LD.now();
  const text=await LD.crypto.encrypt(newSession,data);
  st.attemptText=text;
  await LD.checkpoint();
  if(st.generation!==before.generation || await LD.scopeFor(st.backend)!==st.scope)throw LD.conflict('در زمان تغییر رمز داده یا مقصد تغییر کرد');
  // Use the exact observed version; never force overwrite.
  await be.write(text,observed.version);
  st.session=newSession;st.baseText=text;st.baseData=LD.clone(data);st.baseRev=data.meta.rev;st.attemptText=null;
  if(st.generation===before.generation){st.data.meta=LD.clone(data.meta);st.dirty=false;}
  else st.dirty=true;
  st.generation++;
  await LD.checkpoint();
  if(st.dirty)LD.scheduleSave();
  return true;
});
LD.repairLocal = () => LD.exclusive(async()=>{
  if(!LD.state.data || !LD.state.session)throw new Error('ابتدا داده را باز کنید');
  LD.setSaveStatus('recovering');
  const db=LD.idb.db;
  if(db)LD.idb.invalidate(db);
  await LD.checkpoint();
  if(LD.state.cacheError||LD.state.durable!==LD.state.generation)throw new Error('تغییر جدید در انتظار ذخیره است؛ دوباره بررسی کنید');
  return true;
});
LD.syncNow = async () => {
  const ok=await LD.save(true,true);
  if (ok && LD.state.backend === 'folder' && await LD.cloud.ready()) return LD.cloud.run(true);
  return ok;
};
window.addEventListener('beforeunload',e=>{
  const st=LD.state;
  if (st.data && (st.restoring || st.cacheError || st.durable !== st.generation)) { e.preventDefault(); e.returnValue=''; }
});
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState === 'hidden' && LD.state.data && LD.state.dirty) LD.checkpoint().catch(()=>{});
});
window.addEventListener('online',()=>{if(LD.state.data) LD.save(true);});

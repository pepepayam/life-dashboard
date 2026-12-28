/* تنظیمات، پشتیبان‌گیری، خروجی و ورود داده */
'use strict';
(() => {
  const h = LD.h, ui = LD.ui, F = LD.fin, J = LD.J;

  const csvCell = (v) => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  function parseCSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : (text.split('\n')[0].includes('\t') ? '\t' : ',');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  const anyDate = (s) => {
    s = LD.enNum(s).trim().split(' ')[0];
    const m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
    if (!m) return null;
    if (+m[1] < 1700) return J.parse(m[1] + '/' + m[2] + '/' + m[3]);
    const iso = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    return F.validDate(iso) ? iso : null;
  };

  function exportCSV() {
    const rows = [['تاریخ شمسی', 'تاریخ میلادی', 'نوع', 'مبلغ', 'واحد', 'دسته', 'حساب', 'پروژه', 'شخص', 'شرح', 'برچسب‌ها', 'مقدار ارزی حساب', 'مقدار حساب مقصد', 'حساب مقصد']];
    for (const x of F.flows().sort((a, b) => a.date.localeCompare(b.date)))
      rows.push([J.fmt(x.date).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), x.date, { income: 'درآمد', expense: 'هزینه', transfer: 'انتقال' }[x.type], x.amount, F.unitName(x.unitId), F.catName(x.categoryId), F.accountName(x.accountId), x.projectId ? F.projectName(x.projectId) : '', x.personId ? F.personName(x.personId) : '', x.desc || '', (x.tags || []).join('،'), x.accountAmount ?? '', x.toAmount ?? '', x.toAccountId ? F.accountName(x.toAccountId) : '']);
    LD.downloadFile('life-transactions-' + LD.todayISO() + '.csv', toCSV(rows), 'text/csv;charset=utf-8');
  }

  function planCSV(rows, v) {
    if (!LD.db.get('accounts', v.accountId) || F.isForeign(v.accountId)) throw new Error('ورود CSV فقط برای حساب تومانی است؛ برای ارز مقدار واقعی لازم است');
    const existing = new Set(LD.db.list('transactions').filter(t=>t.accountId === v.accountId).map(t=>t.importKey).filter(Boolean));
    const entries = [], occurrence = new Map(); let skip = 0;
    for (const r of rows) {
      const date = anyDate(r[v.dateCol] || '');
      const n = i => LD.strictNum(r[i]);
      const direct = v.amountCol !== '' && v.amountCol !== undefined;
      const amt1 = direct ? n(v.amountCol) : (n(v.creditCol) ?? 0), amt2 = direct ? 0 : (n(v.debitCol) ?? 0);
      let amt = amt1 - amt2;
      if (!date || (direct && amt1 == null) || !Number.isFinite(amt) || !amt || (!direct && (amt1 < 0 || amt2 < 0 || (amt1 && amt2)))) { skip++; continue; }
      if (v.rial) amt /= 10;
      const desc = r[v.descCol] || '', legacy = date + '|' + amt + '|' + desc;
      const index = (occurrence.get(legacy) || 0) + 1; occurrence.set(legacy,index);
      const key = JSON.stringify([v.accountId,date,amt,desc,index]);
      if (existing.has(key) || (index === 1 && existing.has(legacy))) { skip++; continue; }
      const row = {type:amt>0?'income':'expense',amount:Math.abs(amt),date,unitId:v.unitId,accountId:v.accountId,desc:desc.trim(),importKey:key,tags:['ورود از بانک']};
      if (F.validate('transactions',row)) { skip++; continue; }
      entries.push(row); existing.add(key);
    }
    return {entries,skip};
  }
  LD.bankCSV = {planCSV, anyDate};
  function importCSV(file) {
    file.text().then((text) => {
      const rows = parseCSV(text);
      if (rows.length < 2) { LD.toast('فایل خالی است', 'warn'); return; }
      const head = rows[0].map((x, i) => [String(i), (x || 'ستون ' + (i + 1)).slice(0, 30)]);
      const guess = (re) => { const i = rows[0].findIndex((x) => re.test(x)); return i >= 0 ? String(i) : ''; };
      ui.form({
        title: 'ورود تراکنش‌ها از فایل CSV بانک (' + LD.faNum(rows.length - 1) + ' ردیف)', wide: true,
        value: { dateCol: guess(/تاریخ|date/i), descCol: guess(/شرح|توضیح|description|بابت/i), amountCol: guess(/^مبلغ$|amount/i), debitCol: guess(/برداشت|بدهکار|debit/i), creditCol: guess(/واریز|بستانکار|credit/i), unitId: 'personal' },
        fields: [
          { k: 'dateCol', label: 'ستون تاریخ', type: 'select', options: head, required: true, half: true },
          { k: 'descCol', label: 'ستون شرح', type: 'select', options: head, half: true },
          { k: 'amountCol', label: 'ستون مبلغ (مثبت=واریز، منفی=برداشت)', type: 'select', options: head, half: true },
          { k: 'debitCol', label: 'یا ستون برداشت', type: 'select', options: head, half: true },
          { k: 'creditCol', label: 'و ستون واریز', type: 'select', options: head, half: true },
          { k: 'rial', label: 'واحد مبالغ', type: 'bool', text: 'مبالغ فایل به ریال است (تقسیم بر ۱۰)', half: true },
          { k: 'unitId', label: 'واحد', type: 'select', options: () => LD.db.list('units').map((u) => [u.id, u.name]), half: true },
          { k: 'accountId', label: 'حساب', type: 'ref', ref: 'accounts', required: true, half: true },
        ],
        extra: () => h('p.muted.small', 'نمونه ردیف اول: ' + rows[1].join(' | ')),
        onSave: (v) => {
          let result;
          try { result = planCSV(rows.slice(1), v); } catch(e) { LD.toast(e.message, 'warn'); return false; }
          const { entries, skip } = result, n = entries.length;
          LD.db.putMany(entries.map(x => ['transactions', x]));
          LD.toast(LD.faNum(n) + ' تراکنش وارد شد' + (skip ? ' (' + LD.faNum(skip) + ' ردیف تکراری/نامعتبر رد شد)' : ''));
          LD.router.go('transactions');
        },
      });
    });
  }

  async function restoreLDB(file) {
    let text,pw,r;
    const scope=LD.state.scope, generation=LD.state.generation;
    try {
      text=await file.text();
      try { r=await LD.backups.inspect(text); }
      catch(e) {
        if(e.code!=='NEED_PASSWORD')throw e;
        pw=await ui.askPassword('رمز فایل پشتیبان را وارد کنید:');
        r=await LD.backups.inspect(text,LD.state.session,pw);
      }
      if(!r.complete)throw new Error('این فایل نسخه کامل نیست؛ برای جلوگیری از حذف ناخواسته، بازیابی متوقف شد');
    }catch(e){LD.toast(e.message,'warn');return;}
    const names={transactions:'تراکنش‌ها',accounts:'حساب‌ها',people:'اشخاص',loans:'وام‌ها',csLots:'محموله‌ها',projects:'پروژه‌ها',vault:'گاوصندوق',cafeSales:'فروش کافه'};
    const mode=await new Promise(res=>{
      let m;const done=v=>{res(v);m.close();};
      m=ui.modal({title:'پیش‌نمایش پشتیبان تاییدشده',body:h('div.set-grid',
        h('p','تاریخ نسخه: '+J.fmt(LD.isoOf(new Date(r.data.meta.savedAt)))+' — '+new Date(r.data.meta.savedAt).toLocaleTimeString('fa-IR')),
        h('p.muted.small','فایل رمزگشایی و اعتبارسنجی شد. تعداد رکوردها (پشتیبان / فعلی):'),
        ...Object.entries(r.counts).filter(([k])=>names[k]).map(([k,count])=>h('div.btn-row',h('span',names[k]),h('b',LD.fmt(count)+' / '+LD.fmt(LD.db.list(k).length)))),
        h('p.small','ادغام، رکوردها را طبق زمان و سابقه حذف ترکیب می‌کند. جایگزینی کامل، محتوای نسخه انتخابی را جایگزین می‌کند. ابتدا نسخه فعلی حفظ می‌شود و تغییر با مقصد فعلی همگام خواهد شد.')),
        actions:[h('button.btn',{onclick:()=>done(null)},'انصراف'),h('button.btn.danger',{onclick:()=>done('replace')},'جایگزینی کامل'),h('button.btn.primary',{onclick:()=>done('merge')},'ادغام')],
        onClose:()=>res(null)});
    });
    if(!mode)return;
    if(mode==='replace' && !(await ui.confirm('نسخه فعلی با پشتیبان انتخابی جایگزین می‌شود. نسخه قبلی رمزدار حفظ خواهد شد. ادامه؟','جایگزینی')))return;
    try {
      await LD.backups.restore(text,mode,pw,scope,generation);
      LD.toast('بازیابی در این دستگاه تایید شد؛ نسخه پیش از بازیابی محفوظ است');
      LD.scheduleSave();
    }catch(e){LD.toast('بازیابی تایید نشد: '+e.message,'warn');}
  }

  async function archiveDialog() {
    const scope=LD.state.scope, backend=LD.backend(), rows=await LD.backups.list(scope);
    const textDate=at=>{try{return J.fmt(LD.isoOf(new Date(at)))+' · '+new Date(at).toLocaleTimeString('fa-IR');}catch(e){return at;}};
    const body=h('div.set-grid',h('p.small','نسخه‌های روزانه، هفتگی و ماهانه رمزدار هستند. نسخه‌های قبلی بازنویسی نمی‌شوند. تاریخ‌ها شمسی نمایش داده می‌شوند؛ دوره‌بندی خودکار UTC است.'));
    const open=async text=>restoreLDB({text:async()=>text});
    const verify=async text=>{
      try {
        let r;try{r=await LD.backups.inspect(text);}catch(e){if(e.code!=='NEED_PASSWORD')throw e;r=await LD.backups.inspect(text,LD.state.session,await ui.askPassword('رمز این نسخه را وارد کنید:'));}
        if(!r.complete)throw new Error('نسخه کامل نیست');
        LD.toast('رمزگشایی و ساختار پایه نسخه تایید شد؛ '+LD.fmt(r.counts.transactions)+' تراکنش');
      }catch(e){LD.toast('اعتبارسنجی ناموفق: '+e.message,'warn');}
    };
    if(LD.backups.status().error)body.append(h('p.err','پشتیبان محلی خودکار تایید نشد: '+LD.backups.status().error));
    const status=h('p.muted.small');
    const localRows=await Promise.all(rows.map(async r=>{
      const copies=await LD.backups.copies(r);
      return h('div.set-grid',h('b',(LD.backups.labels[r.kind]||r.kind)+' — '+textDate(r.at)),h('span.small.muted','نسخه داده: '+textDate(r.savedAt)+' · '+LD.fmt(new TextEncoder().encode(r.text).length/1024,1)+' کیلوبایت'),
        r.restoreReady===false?h('p.err','ساختار نسخه کامل نیست؛ فقط برای بررسی و دانلود نگه داشته شده است'):null,
        h('span.small',copies.length?'بازخوانی بیرونی تایید شده: '+copies.join('، '):'نسخه محلی؛ کپی بیرونی هنوز تایید نشده'),
        h('div.btn-row',h('button.btn',{onclick:()=>LD.downloadFile(r.name,r.text,'application/octet-stream')},'دانلود'),
          h('button.btn',{onclick:async()=>{if(await LD.backups.digest(r.text)!==r.hash){LD.toast('تمامیت فایل تایید نشد','warn');return;}await verify(r.text);}},'بررسی'),
          h('button.btn.primary',{onclick:async()=>{if(await LD.backups.digest(r.text)!==r.hash){LD.toast('تمامیت فایل تایید نشد','warn');return;}await open(r.text);}},'بازیابی')));
    }));
    body.append(h('div.btn-row',h('button.btn.primary',{onclick:async()=>{try{await LD.backups.createManual();m.close();await archiveDialog();}catch(e){LD.toast(e.message,'warn');}}},'ساخت نسخه همین حالا'),
      h('button.btn',{onclick:async()=>{try{const plan=await LD.backups.cleanupPlan(scope);if(!plan.length){LD.toast('نسخه مازاد تاییدشده موجود نیست');return;}if(await ui.confirm(LD.fmt(plan.length)+' نسخه خودکار قدیمی که قبلاً بیرون دستگاه بازخوانی شده‌اند، فقط از حافظه این مرورگر حذف شوند؟','پاک‌سازی محلی')){const n=await LD.backups.cleanup(scope,plan.map(r=>r.key),targets);LD.toast(LD.fmt(n)+' نسخه مازاد با بازخوانی مجدد حذف شد');m.close();await archiveDialog();}}catch(e){LD.toast(e.message,'warn');}}},'پاک‌سازی نسخه‌های مازاد محلی')));
    body.append(status,h('h4','نسخه‌های این دستگاه'),...(localRows.length?localRows:[h('p.muted','هنوز نسخه زمان‌دار وجود ندارد')]));
    const remotes=h('div.set-grid');
    const targets=[];
    if(backend.backupList)targets.push({label:backend.label,backend,target:scope});
    if(LD.state.backend==='github'&&await LD.idb.get('dirHandle'))targets.push({label:'پوشه کپی',backend:LD.backends.folder,target:await LD.scopeFor('folder')});
    if(LD.state.backend==='folder'&&await LD.cloud.ready())targets.push({label:'GitHub (پشتیبان ابری)',backend:LD.backends.github,target:await LD.scopeFor('github')});
    const fetchRemote=async t=>{
      remotes.replaceChildren(h('p.muted','در حال خواندن فهرست…'));
      try{
        const files=await LD.backups.remoteList(t.backend,t.target);
        remotes.replaceChildren(h('h4',t.label+' — '+LD.fmt(files.length)+' نسخه'));
        for(const f of files.sort((a,b)=>b.name.localeCompare(a.name))){
          const get=()=>LD.backups.remoteRead(t.backend,f.name,t.target);
          remotes.append(h('div.set-grid',h('code',{dir:'ltr'},f.name),
            h('div.btn-row',h('button.btn',{onclick:async()=>{try{LD.downloadFile(f.name,await get(),'application/octet-stream');}catch(e){LD.toast(e.message,'warn');}}},'دانلود'),
              h('button.btn',{onclick:async()=>{try{await verify(await get());}catch(e){LD.toast(e.message,'warn');}}},'بررسی'),
              h('button.btn.primary',{onclick:async()=>{try{await open(await get());}catch(e){LD.toast(e.message,'warn');}}},'بازیابی'))));
        }
      }catch(e){remotes.replaceChildren(h('p.err',e.message));}
    };
    if(targets.length)body.append(h('h4','نسخه‌های بیرون دستگاه'),h('div.btn-row',targets.map(t=>h('button.btn',{onclick:()=>fetchRemote(t)},'فهرست '+t.label))),
      h('button.btn',{onclick:async()=>{try{let failed=0,sent=0;for(const t of targets){const r=await LD.backups.publishCurrent(scope,t.backend,t.target);sent+=r.sent;failed+=r.failed;}status.textContent=LD.fmt(sent)+' نسخه تایید شد؛ '+LD.fmt(failed)+' ناموفق';}catch(e){status.textContent=e.message;}}},'ارسال نسخه‌های در انتظار'),remotes);
    else body.append(h('p.small.muted','ذخیره فقط روی دستگاه است؛ برای حفاظت در برابر خرابی یا پاک شدن مرورگر، فایل‌های رمزدار را خارج از دستگاه دانلود کنید.'));
    const m=ui.modal({title:'مرکز پشتیبان‌گیری و تاریخچه نسخه‌ها',body,wide:true});
  }

  async function changePassword() {
    ui.form({
      title: 'تغییر رمز عبور',
      fields: [{ k: 'p1', label: 'رمز جدید (حداقل ۱۲ کاراکتر)', inputType: 'password', required: true, voice: false, autocomplete: 'new-password' }, { k: 'p2', label: 'تکرار رمز جدید', inputType: 'password', required: true, voice: false, autocomplete: 'new-password' }],
      onSave: async (v) => {
        if (v.p1.length < 12) { LD.toast('رمز کوتاه است', 'warn'); return false; }
        if (v.p1 !== v.p2) { LD.toast('تکرار رمز یکسان نیست', 'warn'); return false; }
        try {
          await LD.rotatePassword(v.p1);
          LD.toast('رمز تغییر کرد. در دستگاه‌های دیگر با رمز جدید وارد شوید.');
        } catch(e) { LD.toast('تغییر رمز تایید نشد: '+e.message,'warn'); return false; }
      },
    });
  }

  async function recoveryDialog() {
    const items=await LD.listRecovery();
    ui.modal({title:'نسخه‌های رمزدار محلی و بازیابی',body:h('div.set-grid',
      h('p.small','نسخه‌های بازیابی به شکل فایل رمزدار دانلود می‌شوند؛ مقصد و رمز اصلی هر نسخه را بررسی کنید. نسخه‌ای در این بخش حذف نمی‌شود.'),
      items.length?items.map((item,i)=>h('div.btn-row',h('span.small',item.reason+' — '+item.key.replace(/^replica:v2:|^recovery:v2:/,'')),
        h('button.btn', {onclick:()=>LD.downloadFile('life-recovery-'+(i+1)+'.ldb',item.text,'application/octet-stream')},'دانلود'))):h('p.muted','نسخه‌ای موجود نیست.'))});
  }

  const unitsEditor = () => ui.form({
    title: 'واحدها (کسب‌وکارها)', wide: true,
    value: { list: LD.db.list('units').map((u) => Object.assign({}, u)) },
    fields: [{ k: 'list', label: 'واحدها', type: 'list', addLabel: 'واحد جدید', newRow: () => ({ color: (LD.db.list('units').length % 8) + 1 }), fields: [
      { k: 'name', label: 'نام', placeholder: 'نام واحد' },
      { k: 'aliases', label: 'نام‌های دیگر', placeholder: 'نام‌های دیگر (برای صوتی)' },
      { k: 'color', label: 'رنگ', type: 'select', options: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, 'رنگ ' + LD.faNum(i)]) }] }],
    extra: () => h('p.muted.small', 'برای هر کسب‌وکار جدید (مثلاً باغ، مغازه دوم) یک واحد بسازید و سپس دسته‌های آن را تعریف کنید. حذف واحدی که تراکنش دارد توصیه نمی‌شود.'),
    onSave: (v) => {
      const keep = new Set(v.list.map((u) => u.id));
      for (const u of LD.db.list('units').slice()) if (!keep.has(u.id)) LD.db.remove('units', u.id);
      for (const u of v.list) if (u.name) LD.db.put('units', { id: u.id, name: u.name, aliases: u.aliases || '', color: Number(u.color) || 1 });
      LD.router.refresh();
    },
  });

  const categoriesEditor = (unitId) => ui.form({
    title: 'دسته‌بندی‌های ' + F.unitName(unitId), wide: true,
    value: { inc: LD.db.list('categories').filter((c) => c.unitId === unitId && c.type === 'income').map((c) => ({ id: c.id, name: c.name })), exp: LD.db.list('categories').filter((c) => c.unitId === unitId && c.type === 'expense').map((c) => ({ id: c.id, name: c.name })) },
    fields: [
      { k: 'exp', label: 'دسته‌های هزینه', type: 'list', addLabel: 'دسته هزینه', fields: [{ k: 'name', label: 'نام', placeholder: 'نام دسته' }] },
      { k: 'inc', label: 'دسته‌های درآمد', type: 'list', addLabel: 'دسته درآمد', fields: [{ k: 'name', label: 'نام', placeholder: 'نام دسته' }] },
    ],
    onSave: (v) => {
      const keep = new Set([...v.inc, ...v.exp].map((c) => c.id));
      for (const c of LD.db.list('categories').filter((c) => c.unitId === unitId).slice()) if (!keep.has(c.id)) LD.db.remove('categories', c.id);
      v.inc.forEach((c) => c.name && LD.db.put('categories', { id: c.id, name: c.name, unitId, type: 'income' }));
      v.exp.forEach((c) => c.name && LD.db.put('categories', { id: c.id, name: c.name, unitId, type: 'expense' }));
      LD.router.refresh();
    },
  });

  const keywordsEditor = () => ui.form({
    title: 'کلیدواژه‌های ورود صوتی', wide: true,
    value: { list: (LD.state.data.settings.keywordMap || []).map((x) => Object.assign({ id: LD.uid() }, x)) },
    fields: [{ k: 'list', label: 'اگر جمله شامل این کلمه بود → این واحد و دسته', type: 'list', addLabel: 'کلیدواژه', fields: [
      { k: 'word', label: 'کلمه', placeholder: 'کلمه' },
      { k: 'unitId', label: 'واحد', type: 'select', options: () => LD.db.list('units').map((u) => [u.id, u.name]) },
      { k: 'categoryId', label: 'دسته', type: 'select', options: () => LD.db.list('categories').map((c) => [c.id, F.unitName(c.unitId) + ' / ' + c.name + (c.type === 'income' ? ' (درآمد)' : '')]) }] }],
    onSave: (v) => { LD.db.setSettings({ keywordMap: v.list.filter((x) => x.word).map(({ word, unitId, categoryId }) => ({ word, unitId, categoryId })) }); },
  });

  /* حالت پوشه: اتصال و وضعیت پشتیبان ابری GitHub */
  async function cloudCard() {
    const c = LD.github.cfg();
    if (!(await LD.cloud.ready())) {
      const tok = h('input', { type: 'password', dir: 'ltr', placeholder: 'github_pat_…', autocomplete: 'off' });
      const repo = h('input', { type: 'text', dir: 'ltr', value: c.owner ? c.owner + '/' + c.repo : 'life-data' });
      const msg = h('p.err');
      const btn = h('button.btn.primary', { onclick: async () => {
        msg.textContent = ''; btn.disabled = true;
        try { await LD.github.connect(tok.value, repo.value.trim() || 'life-data'); tok.value = ''; LD.github.setCfg({ auto: true }); await LD.cloud.run(true); LD.router.refresh(); }
        catch (e) { msg.textContent = e.message; btn.disabled = false; }
      } }, 'اتصال و پشتیبان‌گیری');
      return ui.card('پشتیبان ابری (GitHub)', h('div.set-grid',
        h('p.small', 'وقتی اینترنت وصل است، فایل داده به‌صورت خودکار در مخزن خصوصی GitHub هم ذخیره می‌شود و تغییرات گوشی با این کامپیوتر ادغام می‌شود. توکن فقط یک بار روی این کامپیوتر وارد می‌شود.'),
        h('label.field', h('span.lbl', 'توکن (Fine-grained, فقط همین مخزن، Contents: Read and write)'), tok),
        h('label.field', h('span.lbl', 'مخزن داده (خصوصی)'), repo),
        msg, h('div.btn-row', btn)));
    }
    const s = await LD.cloud.status();
    const autoIn = h('input', { type: 'checkbox', checked: LD.cloud.auto(), onchange: (e) => { LD.github.setCfg({ auto: e.target.checked }); if (e.target.checked) LD.cloud.schedule(); } });
    return ui.card('پشتیبان ابری (GitHub)', h('div.set-grid',
      h('p', 'مخزن: ', h('code', { dir: 'ltr' }, c.owner + '/' + c.repo)),
      h('p.small', 'آخرین پشتیبان ابری: ', h('b', s.at ? J.fmt(s.at.slice(0, 10)) + ' ' + new Date(s.at).toLocaleTimeString('fa-IR') : 'هنوز انجام نشده')),
      s.error ? h('p.err', 'آخرین تلاش ناموفق: ' + s.error) : null,
      h('label.switch', autoIn, h('span', 'پشتیبان‌گیری خودکار وقتی اینترنت وصل است')),
      h('div.btn-row',
        h('button.btn.primary', { onclick: async () => { await LD.cloud.run(true); LD.router.refresh(); } }, ui.icon('sync', 16), ' پشتیبان‌گیری ابری اکنون'),
        h('button.btn', { onclick: async () => { if (await ui.confirm('توکن GitHub از این کامپیوتر حذف شود؟ فایل محلی دست‌نخورده می‌ماند.', 'قطع اتصال')) { await LD.github.logout(); LD.router.refresh(); } } }, 'قطع اتصال GitHub'))));
  }

  LD.pages.settings = {
    title: 'تنظیمات',
    async render(el) {
      const s = LD.state.data.settings, trial=LD.app.trial(), od = trial?{}:LD.onedrive.cfg();
      const beName = await LD.backend().name().catch(()=> 'نام محل ذخیره قابل خواندن نیست');
      const mirrorName = LD.state.backend === 'github' ? await LD.backends.folder.name().catch(()=> 'وضعیت پوشه نامشخص') : '';
      const fileIn = (accept, fn) => { const i = h('input', { type: 'file', accept, style: { display: 'none' }, onchange: (e) => e.target.files[0] && fn(e.target.files[0]) }); document.body.append(i); i.click(); setTimeout(() => i.remove(), 60000); };
      const clientIn = h('input', { type: 'text', value: od.clientId || '', placeholder: 'Application (client) ID', dir: 'ltr' });
      el.append(
        ui.card('ذخیره‌سازی و همگام‌سازی', h('div.set-grid',
          h('p', 'محل فعلی داده: ', h('b', LD.backends[LD.state.backend].label), ' — ', h('code', beName)),
          h('p.small',LD.state.cacheError?'ذخیره محلی تأیید نشده است؛ صفحه را نبندید و پشتیبان رمزدار بگیرید.':LD.state.durable===LD.state.generation?'نسخه محلی تأیید شده؛ وضعیت همگام‌سازی جداگانه بررسی شود.':'ذخیره محلی در انتظار تأیید است.'),
          h('p.muted.small', 'آخرین ذخیره: ' + J.fmt(LD.state.data.meta.savedAt.slice(0, 10)) + ' ' + new Date(LD.state.data.meta.savedAt).toLocaleTimeString('fa-IR')),
          LD.state.backend === 'github' ? h('p.small', 'نسخه کپی روی این کامپیوتر: ', h('b', mirrorName || 'ندارد')) : null,
          h('div.btn-row',
            LD.state.backend === 'github' && LD.backends.folder.supported() ? h('button.btn', { onclick: async () => { try { await LD.backends.folder.pick(); if(await LD.save(true)) LD.toast('همگام‌سازی اصلی انجام شد؛ وضعیت کپی پوشه را بررسی کنید'); LD.router.refresh(); } catch (e) { if (e.name !== 'AbortError') LD.toast(e.message, 'warn'); } } }, ui.icon('folder', 16), mirrorName ? ' تغییر پوشه کپی' : ' کپی در پوشه OneDrive') : null,
            LD.state.backend === 'github' ? h('button.btn', { onclick: async () => { if (await ui.confirm('توکن GitHub از این دستگاه حذف و برنامه قفل شود؟', 'قطع اتصال')) { try { await LD.checkpoint(); await LD.github.logout(); localStorage.removeItem('ld.backend'); location.reload(); } catch(e) { LD.toast('ذخیره محلی تایید نشد؛ خروج متوقف شد','warn'); } } } }, 'قطع اتصال GitHub') : null,
            h('button.btn',{onclick:async()=>{try{await LD.repairLocal();LD.toast('ذخیره محلی تأیید شد؛ همگام‌سازی جداگانه انجام می‌شود');LD.router.refresh();}catch(e){LD.toast(e.message,'warn');}}},'بررسی و بازیابی ذخیره محلی'),
            LD.state.backend==='github'&&!trial?h('button.btn',{onclick:async()=>{try{await LD.github.verifyConnection();LD.toast('دسترسی خواندن مخزن خصوصی تأیید شد؛ برای آزمون همگام‌سازی از دکمه همگام‌سازی استفاده کنید');}catch(e){LD.toast(e.message,'warn');}}},'بررسی اتصال GitHub'):null,
            h('button.btn', { onclick: async () => { if(await LD.syncNow())LD.toast('همگام شد'); LD.router.refresh(); } }, ui.icon('sync', 16), ' همگام‌سازی اکنون'),
            trial?null:h('button.btn', { onclick: () => LD.app.switchStorage() }, 'تغییر محل ذخیره'),
            h('button.btn', { onclick: () => LD.app.lock() }, ui.icon('lock', 16), ' قفل کردن'),
            LD.app.installBtn()))),
        LD.state.backend === 'folder' ? await cloudCard() : null,
        !trial && LD.state.backend !== 'github' && LD.state.backend !== 'folder' ? ui.card('همگام‌سازی با GitHub (پیشنهادی برای گوشی)', h('div.set-grid',
          h('p.small', 'داده رمزگذاری‌شده در یک مخزن خصوصی GitHub نگه داشته می‌شود تا روی همه کامپیوترها و گوشی در دسترس باشد.'),
          h('div.btn-row', h('button.btn.primary', { onclick: async () => { await LD.app.switchStorage(); } }, 'انتقال به GitHub')),
          h('p.muted.small', 'بعد از کلیک، برنامه قفل می‌شود؛ گزینه GitHub را بزنید. داده فعلی (از کش این دستگاه) در مخزن نوشته می‌شود.'))) : null,
        trial?null:ui.card('اتصال OneDrive برای گوشی (اختیاری)', h('div.set-grid',
          h('p.small', 'روی کامپیوتر، پوشه OneDrive را انتخاب کنید تا خود OneDrive همگام کند. روی گوشی، این صفحه باید از یک آدرس https (مثل GitHub Pages) باز شود و با حساب مایکروسافت وارد شوید. راهنمای ساخت Client ID در فایل README-fa.md است.'),
          h('label.field', h('span.lbl', 'Client ID برنامه Azure'), clientIn),
          h('p.small.muted', 'Redirect URI که باید در Azure ثبت کنید: ', h('code', { dir: 'ltr' }, LD.onedrive.redirectUri())),
          h('div.btn-row',
            h('button.btn', { onclick: () => { LD.onedrive.setCfg({ clientId: clientIn.value.trim() }); LD.toast('ذخیره شد'); } }, 'ذخیره Client ID'),
            od.connected ? h('button.btn', { onclick: async () => { await LD.onedrive.logout(); LD.router.refresh(); } }, 'قطع اتصال') : null,
            h('button.btn.primary', { onclick: async () => { try { await LD.checkpoint(); localStorage.setItem('ld.transfer',LD.state.scope); LD.onedrive.setCfg({ clientId: clientIn.value.trim() }); await LD.onedrive.login(); } catch(e){ LD.toast(e.message,'warn'); } } }, od.connected ? 'اتصال مجدد' : 'اتصال به OneDrive')))),
        ui.card('واحدها، دسته‌ها و ورود صوتی', h('div.btn-row',
          h('button.btn', { onclick: unitsEditor }, 'مدیریت واحدها'),
          LD.db.list('units').map((u) => h('button.btn', { onclick: () => categoriesEditor(u.id) }, 'دسته‌های ' + u.name)),
          h('button.btn', { onclick: keywordsEditor }, 'کلیدواژه‌های صوتی'))),
        ui.card('نرخ ارز و طلا (برای تبدیل به تومان)', (() => {
          const box = h('div.set-grid.three');
          [['USD', 'دلار'], ['EUR', 'یورو'], ['GOLD', 'هر گرم طلای ۱۸ عیار']].forEach(([k, l]) => {
            const i = h('input', { type: 'text', inputMode: 'decimal', value: s.rates[k] ? LD.fmt(s.rates[k]) : '' });
            i.addEventListener('change', () => { const n = LD.strictNum(i.value); if (!F.nonnegative(n)) { LD.toast('نرخ نامعتبر است', 'warn'); i.value = LD.fmt(LD.state.data.settings.rates[k]); return; } LD.db.setSettings({ rates: { ...LD.state.data.settings.rates, [k]: n ?? 0 } }); });
            box.append(h('label.field', h('span.lbl', l + ' (تومان)'), i));
          });
          return box;
        })()),
        ui.card('امنیت', h('div.set-grid',
          h('div.btn-row', h('button.btn', { onclick: changePassword }, 'تغییر رمز عبور')),
          h('label.field', h('span.lbl', 'قفل خودکار پس از چند دقیقه بی‌کاری (۰ = هرگز)'), (() => { const i = h('input', { type: 'number', min: 0, value: s.autoLockMin }); i.addEventListener('change', () => LD.db.setSettings({ autoLockMin: Number(i.value) || 0 })); return i; })()),
          h('p.muted.small', 'رمزنگاری: AES-256-GCM با کلید مشتق از رمز (PBKDF2، ' + LD.fmt(LD.state.session.iter) + ' تکرار). برای رمزهای جدید ۶۰۰ هزار تکرار استفاده می‌شود. رمز عبور قابل بازیابی نیست.'))),
        ui.card('پشتیبان‌گیری، خروجی و ورود', h('div.btn-row',
          h('button.btn', { onclick: async () => {try{const r=await LD.backups.emergencyDownload();LD.toast(r.complete&&r.current?'درخواست دانلود پشتیبان رمزدار ارسال شد':'پشتیبان برای بازیابی آماده شد؛ کامل بودن یا جدیدترین تغییرات را بررسی کنید');}catch(e){LD.toast(e.message,'warn');}} }, 'دانلود پشتیبان رمزدار (.ldb)'),
          h('button.btn', { onclick: () => fileIn('.ldb', restoreLDB) }, 'بازیابی از پشتیبان'),
          h('button.btn.primary', { onclick: () => archiveDialog().catch(e=>LD.toast(e.message,'warn')) }, 'تاریخچه پشتیبان‌ها'),
          h('button.btn', { onclick: recoveryDialog }, 'نسخه‌های محلی و بازیابی'),
          h('button.btn', { onclick: exportCSV }, 'خروجی Excel (CSV) تراکنش‌ها'),
          h('button.btn', { onclick: () => fileIn('.csv,.txt', importCSV) }, 'ورود از CSV بانک'),
          h('button.btn.danger.ghost', { onclick: async () => { if (await ui.confirm('خروجی JSON رمزگذاری‌نشده است و هر کسی بتواند فایل را بخواند. ادامه می‌دهید؟', 'دانلود')) LD.downloadFile('life-data-' + LD.todayISO() + '.json', JSON.stringify(LD.state.data, null, 1), 'application/json'); } }, 'خروجی JSON (بدون رمز)'))),
        ui.card('ظاهر', h('div.seg', [['auto', 'خودکار'], ['light', 'روشن'], ['dark', 'تیره']].map(([k, l]) => h('button' + ((localStorage.getItem('ld.theme') || 'auto') === k ? '.on' : ''), { onclick: () => { LD.app.setTheme(k); LD.router.refresh(); } }, l)))),
        ui.card('نسخه برنامه', h('div.set-grid',
          h('p.small', 'نسخه نصب‌شده: ' + LD.updates.version),
          h('button.btn', {onclick: async () => {const result=await LD.updates.check(true); LD.toast(result==='ready'?'نسخه جدید آماده است':result==='current'?'نسخه جدیدی پیدا نشد':result==='checking'?'در حال دریافت نسخه…':'بررسی نسخه ممکن نشد؛ اتصال اینترنت را بررسی کنید',result==='unavailable'?'warn':undefined);}}, 'بررسی به‌روزرسانی'),
          h('p.muted.small','به‌روزرسانی فقط فایل‌های برنامه را تغییر می‌دهد؛ داده‌های رمزدار و نسخه‌های محفوظ باقی می‌مانند.'))),
        h('p.muted.small.center', 'داشبورد زندگی — همه داده‌ها فقط در فایل رمزگذاری‌شده شما نگه داشته می‌شود.'));
    },
  };
  LD.settingsTools = { parseCSV, anyDate, exportCSV, csvCell };
})();

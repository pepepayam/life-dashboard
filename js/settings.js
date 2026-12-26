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
    const m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return null;
    if (+m[1] < 1700) return J.parse(m[1] + '/' + m[2] + '/' + m[3]);
    return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  };

  function exportCSV() {
    const rows = [['تاریخ شمسی', 'تاریخ میلادی', 'نوع', 'مبلغ', 'واحد', 'دسته', 'حساب', 'پروژه', 'شخص', 'شرح', 'برچسب‌ها']];
    for (const x of F.flows().sort((a, b) => a.date.localeCompare(b.date)))
      rows.push([J.fmt(x.date).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), x.date, { income: 'درآمد', expense: 'هزینه', transfer: 'انتقال' }[x.type], x.amount, F.unitName(x.unitId), F.catName(x.categoryId), F.accountName(x.accountId), x.projectId ? F.projectName(x.projectId) : '', x.personId ? F.personName(x.personId) : '', x.desc || '', (x.tags || []).join('،')]);
    LD.downloadFile('life-transactions-' + LD.todayISO() + '.csv', toCSV(rows), 'text/csv;charset=utf-8');
  }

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
          let n = 0, skip = 0;
          const existing = new Set(LD.db.list('transactions').map((t) => t.importKey).filter(Boolean));
          for (const r of rows.slice(1)) {
            const date = anyDate(r[v.dateCol] || '');
            let amt = v.amountCol !== '' && v.amountCol !== undefined ? LD.parseNum(r[v.amountCol]) : (LD.parseNum(r[v.creditCol]) - LD.parseNum(r[v.debitCol]));
            if (String(r[v.amountCol] || '').includes('-') && amt > 0) amt = -amt;
            if (!date || !amt) { skip++; continue; }
            if (v.rial) amt /= 10;
            const key = date + '|' + amt + '|' + (r[v.descCol] || '');
            if (existing.has(key)) { skip++; continue; }
            LD.db.put('transactions', { type: amt > 0 ? 'income' : 'expense', amount: Math.abs(amt), date, unitId: v.unitId, accountId: v.accountId, desc: (r[v.descCol] || '').trim(), importKey: key, tags: ['ورود از بانک'] });
            existing.add(key); n++;
          }
          LD.toast(LD.faNum(n) + ' تراکنش وارد شد' + (skip ? ' (' + LD.faNum(skip) + ' ردیف تکراری/نامعتبر رد شد)' : ''));
          LD.router.go('transactions');
        },
      });
    });
  }

  async function restoreLDB(file) {
    const text = await file.text();
    let pw = null, r;
    try { r = await LD.crypto.decrypt(text, { session: LD.state.session }); }
    catch (e) {
      if (e.code !== 'NEED_PASSWORD') { LD.toast(e.message, 'warn'); return; }
      try { pw = await ui.askPassword('رمز فایل پشتیبان را وارد کنید:'); r = await LD.crypto.decrypt(text, { password: pw }); } catch (e2) { LD.toast(e2.message, 'warn'); return; }
    }
    const mode = await new Promise((res) => {
      const m = ui.modal({ title: 'بازیابی پشتیبان', body: h('p', 'فایل ذخیره‌شده در ' + J.fmt(r.data.meta.savedAt.slice(0, 10)) + ' است. داده‌ها ادغام شوند یا جایگزین؟'), actions: [
        h('button.btn', { onclick: () => { res(null); m.close(); } }, 'انصراف'),
        h('button.btn.danger', { onclick: () => { res('replace'); m.close(); } }, 'جایگزینی کامل'),
        h('button.btn.primary', { onclick: () => { res('merge'); m.close(); } }, 'ادغام'),
      ],onClose:()=>res(null) });
    });
    if (!mode) return;
    const data = LD.upgrade(r.data);
    try { await LD.recovery(LD.state.scope,await LD.crypto.encrypt(LD.state.session,LD.state.data),'before-restore');
      await LD.recovery(LD.state.scope,text,'restore-source'); }
    catch(e){LD.toast('نسخه بازیابی ثبت نشد؛ عملیات متوقف شد','warn');return;}
    if (mode === 'replace') {
      const old=LD.state.data,t=LD.now();
      data.tombstones=Object.assign({},old.tombstones,data.tombstones);
      for(const col of LD.COLLECTIONS){
        const ids=new Set(data[col].map(x=>x.id));
        for(const x of old[col])if(!ids.has(x.id))data.tombstones[x.id]=t;
        for(const x of data[col]){ x.updatedAt=t; delete data.tombstones[x.id]; }
      }
      LD.state.data=Object.assign(data,{meta:old.meta});
    }
    else LD.state.data = LD.merge(LD.state.data, data);
    LD.changed(); try { await LD.checkpoint(); LD.toast('بازیابی در این دستگاه ذخیره شد'); } catch(e) { LD.toast('ذخیره محلی تایید نشد','warn'); } LD.router.refresh();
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
      const s = LD.state.data.settings, od = LD.onedrive.cfg();
      const beName = await LD.backend().name();
      const mirrorName = LD.state.backend === 'github' ? await LD.backends.folder.name() : '';
      const fileIn = (accept, fn) => { const i = h('input', { type: 'file', accept, style: { display: 'none' }, onchange: (e) => e.target.files[0] && fn(e.target.files[0]) }); document.body.append(i); i.click(); setTimeout(() => i.remove(), 60000); };
      const clientIn = h('input', { type: 'text', value: od.clientId || '', placeholder: 'Application (client) ID', dir: 'ltr' });
      el.append(
        ui.card('ذخیره‌سازی و همگام‌سازی', h('div.set-grid',
          h('p', 'محل فعلی داده: ', h('b', LD.backends[LD.state.backend].label), ' — ', h('code', beName)),
          h('p.muted.small', 'آخرین ذخیره: ' + J.fmt(LD.state.data.meta.savedAt.slice(0, 10)) + ' ' + new Date(LD.state.data.meta.savedAt).toLocaleTimeString('fa-IR')),
          LD.state.backend === 'github' ? h('p.small', 'نسخه کپی روی این کامپیوتر: ', h('b', mirrorName || 'ندارد')) : null,
          h('div.btn-row',
            LD.state.backend === 'github' && LD.backends.folder.supported() ? h('button.btn', { onclick: async () => { try { await LD.backends.folder.pick(); if(await LD.save(true)) LD.toast('همگام‌سازی اصلی انجام شد؛ وضعیت کپی پوشه را بررسی کنید'); LD.router.refresh(); } catch (e) { if (e.name !== 'AbortError') LD.toast(e.message, 'warn'); } } }, ui.icon('folder', 16), mirrorName ? ' تغییر پوشه کپی' : ' کپی در پوشه OneDrive') : null,
            LD.state.backend === 'github' ? h('button.btn', { onclick: async () => { if (await ui.confirm('توکن GitHub از این دستگاه حذف و برنامه قفل شود؟', 'قطع اتصال')) { try { await LD.checkpoint(); await LD.github.logout(); localStorage.removeItem('ld.backend'); location.reload(); } catch(e) { LD.toast('ذخیره محلی تایید نشد؛ خروج متوقف شد','warn'); } } } }, 'قطع اتصال GitHub') : null,
            h('button.btn', { onclick: async () => { if(await LD.syncNow())LD.toast('همگام شد'); LD.router.refresh(); } }, ui.icon('sync', 16), ' همگام‌سازی اکنون'),
            h('button.btn', { onclick: () => LD.app.switchStorage() }, 'تغییر محل ذخیره'),
            h('button.btn', { onclick: () => LD.app.lock() }, ui.icon('lock', 16), ' قفل کردن'),
            LD.app.installBtn()))),
        LD.state.backend === 'folder' ? await cloudCard() : null,
        LD.state.backend !== 'github' && LD.state.backend !== 'folder' ? ui.card('همگام‌سازی با GitHub (پیشنهادی برای گوشی)', h('div.set-grid',
          h('p.small', 'داده رمزگذاری‌شده در یک مخزن خصوصی GitHub نگه داشته می‌شود تا روی همه کامپیوترها و گوشی در دسترس باشد.'),
          h('div.btn-row', h('button.btn.primary', { onclick: async () => { await LD.app.switchStorage(); } }, 'انتقال به GitHub')),
          h('p.muted.small', 'بعد از کلیک، برنامه قفل می‌شود؛ گزینه GitHub را بزنید. داده فعلی (از کش این دستگاه) در مخزن نوشته می‌شود.'))) : null,
        ui.card('اتصال OneDrive برای گوشی (اختیاری)', h('div.set-grid',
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
            i.addEventListener('change', () => LD.db.setSettings({ rates: Object.assign({}, LD.state.data.settings.rates, { [k]: LD.parseNum(i.value) }) }));
            box.append(h('label.field', h('span.lbl', l + ' (تومان)'), i));
          });
          return box;
        })()),
        ui.card('امنیت', h('div.set-grid',
          h('div.btn-row', h('button.btn', { onclick: changePassword }, 'تغییر رمز عبور')),
          h('label.field', h('span.lbl', 'قفل خودکار پس از چند دقیقه بی‌کاری (۰ = هرگز)'), (() => { const i = h('input', { type: 'number', min: 0, value: s.autoLockMin }); i.addEventListener('change', () => LD.db.setSettings({ autoLockMin: Number(i.value) || 0 })); return i; })()),
          h('p.muted.small', 'رمزنگاری: AES-256-GCM با کلید مشتق از رمز (PBKDF2، ' + LD.fmt(LD.state.session.iter) + ' تکرار). برای رمزهای جدید ۶۰۰ هزار تکرار استفاده می‌شود. رمز عبور قابل بازیابی نیست.'))),
        ui.card('پشتیبان‌گیری، خروجی و ورود', h('div.btn-row',
          h('button.btn', { onclick: async () => LD.downloadFile('life-data-backup-' + LD.todayISO() + '.ldb', await LD.crypto.encrypt(LD.state.session, LD.state.data), 'application/octet-stream') }, 'دانلود پشتیبان رمزدار (.ldb)'),
          h('button.btn', { onclick: () => fileIn('.ldb', restoreLDB) }, 'بازیابی از پشتیبان'),
          h('button.btn', { onclick: recoveryDialog }, 'نسخه‌های محلی و بازیابی'),
          h('button.btn', { onclick: exportCSV }, 'خروجی Excel (CSV) تراکنش‌ها'),
          h('button.btn', { onclick: () => fileIn('.csv,.txt', importCSV) }, 'ورود از CSV بانک'),
          h('button.btn.danger.ghost', { onclick: async () => { if (await ui.confirm('خروجی JSON رمزگذاری‌نشده است و هر کسی بتواند فایل را بخواند. ادامه می‌دهید؟', 'دانلود')) LD.downloadFile('life-data-' + LD.todayISO() + '.json', JSON.stringify(LD.state.data, null, 1), 'application/json'); } }, 'خروجی JSON (بدون رمز)'))),
        ui.card('ظاهر', h('div.seg', [['auto', 'خودکار'], ['light', 'روشن'], ['dark', 'تیره']].map(([k, l]) => h('button' + ((localStorage.getItem('ld.theme') || 'auto') === k ? '.on' : ''), { onclick: () => { LD.app.setTheme(k); LD.router.refresh(); } }, l)))),
        h('p.muted.small.center', 'داشبورد زندگی — نسخه ۱٫۰ — همه داده‌ها فقط در فایل رمزگذاری‌شده شما نگه داشته می‌شود.'));
    },
  };
  LD.settingsTools = { parseCSV, anyDate, exportCSV, csvCell };
})();

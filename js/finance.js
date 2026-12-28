/* محاسبات مالی و تحلیلی */
'use strict';
LD.J.addMonths = (iso, n) => {
  const j = LD.J.toJalali(iso);
  let m = j.jm - 1 + n, y = j.jy + Math.floor(m / 12);
  m = ((m % 12) + 12) % 12 + 1;
  return LD.J.toISO(y, m, Math.min(j.jd, LD.J.monthLength(y, m)));
};

LD.fin = {
  rate(cur) { if (!cur || cur === 'IRT') return 1; const n = Number(LD.state.data.settings.rates[cur]); return Number.isFinite(n) && n > 0 ? n : 0; },
  isForeign(id) { const a = LD.db.get('accounts', id); return !!(a && a.currency && a.currency !== 'IRT'); },
  positive(n) { return n !== '' && n != null && Number.isFinite(Number(n)) && Number(n) > 0 && Number(n) <= Number.MAX_SAFE_INTEGER; },
  nonnegative(n) { return n == null || n === '' || (Number.isFinite(Number(n)) && Number(n) >= 0 && Number(n) <= Number.MAX_SAFE_INTEGER); },
  whole(n) { return this.nonnegative(n) && Number.isSafeInteger(Number(n || 0)); },
  validDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s; },
  validate(col, v) {
    const pos = n => this.positive(n), nn = n => this.nonnegative(n), whole = n => this.whole(n);
    const badAmount = 'مقدار یا مبلغ نامعتبر است';
    if (['transactions','cheques','debts'].includes(col) && !pos(v.amount)) return badAmount;
    if (col === 'transactions') {
      if (!['income','expense','transfer'].includes(v.type) || !this.validDate(v.date)) return 'نوع یا تاریخ تراکنش نامعتبر است';
      if (v.accountId && !LD.db.get('accounts', v.accountId)) return 'حساب نامعتبر است';
      if (this.isForeign(v.accountId) && !pos(v.accountAmount)) return 'مقدار واقعی به واحد حساب ارزی را وارد کنید';
      if (v.type === 'transfer') {
        if (!v.accountId || !v.toAccountId || v.accountId === v.toAccountId || !LD.db.get('accounts', v.toAccountId)) return 'دو حساب متفاوت برای انتقال انتخاب کنید';
        if (this.isForeign(v.toAccountId) && !pos(v.toAmount)) return 'مقدار واقعی به واحد حساب مقصد را وارد کنید';
        const a = LD.db.get('accounts', v.accountId), b = LD.db.get('accounts', v.toAccountId);
        if ((a.currency || 'IRT') === (b.currency || 'IRT') && this.isForeign(a.id) && Number(v.accountAmount) !== Number(v.toAmount)) return 'در انتقال هم‌ارز مبالغ دو حساب باید یکسان باشد؛ کارمزد را جدا ثبت کنید';
      }
      const old = v.id && LD.db.get(col, v.id);
      if (old?.loanId && ['amount','type','unitId','accountId','accountAmount','date'].some(k => String(old[k] ?? '') !== String(v[k] ?? ''))) return 'اطلاعات مالی قسط پیوندخورده قابل تغییر نیست؛ ابتدا با پشتیبان بررسی کنید';
    }
    if (col === 'accounts') {
      if (v.opening !== '' && v.opening != null && !Number.isFinite(Number(v.opening))) return badAmount;
      const old = v.id && LD.db.get(col, v.id);
      if (old && (old.currency || 'IRT') !== (v.currency || 'IRT') && this.flows().some(x => x.accountId === old.id || x.toAccountId === old.id)) return 'واحد حساب دارای تراکنش تغییرپذیر نیست؛ حساب تازه بسازید';
    }
    if (['cheques','cafeSales'].includes(col) && this.isForeign(v.accountId)) return 'این فرم فقط حساب تومانی می‌پذیرد؛ برای ارز از تراکنش استفاده کنید';
    if (col === 'cheques' && (!this.validDate(v.dueDate) || (v.status === 'cleared' && !this.validDate(v.clearedDate)))) return 'تاریخ سررسید و در صورت وصول، تاریخ واقعی وصول را وارد کنید';
    if (col === 'loans') {
      if (!pos(v.installment) || !nn(v.principal) || !whole(v.count) || !pos(v.count) || !whole(v.paidCount) || Number(v.paidCount || 0) > Number(v.count) || Number(v.count) > 1200 || !this.validDate(v.firstDue)) return 'مبلغ، تعداد اقساط (۱ تا ۱۲۰۰)، تعداد پرداخت‌شده و تاریخ را بررسی کنید';
      const linked = LD.db.list('transactions').filter(t => t.loanId === v.id);
      if (linked.some(t => t.installmentNo > Number(v.paidCount || 0))) return 'تعداد اقساط کمتر از پرداخت‌های ثبت‌شده است';
    }
    if (col === 'assets' && (!nn(v.qty) || !nn(v.value) || !nn(v.buyPrice))) return badAmount;
    if (col === 'csLots') {
      const old=v.id&&LD.db.get(col,v.id);
      if(LD.coldstore&&v.productYear!==''&&v.productYear!=null&&(!Number.isInteger(Number(v.productYear))||Number(v.productYear)<1300||Number(v.productYear)>1600))return 'فصل شمسی کد محصول معتبر نیست';
      if(LD.coldstore&&v.partition&&!LD.coldstore.code(v.partition))return 'کد محصول باید عدد باشد';
      if(old?.warehouseStock && ['personId','code','partition','inDate'].some(k=>String(old[k]??'')!==String(v[k]??''))) return 'هویت و تاریخ پایه قرارداد پیوندخورده به گزارش قابل تغییر نیست؛ ابتدا تطبیق انجام شود';
      if (v.appleTariffYear!=null && (this.appleTariffYear(v)!==v.appleTariffYear || !['grade1','grade2'].includes(v.appleGrade))) return 'فصل یا مبنای تعرفه سیب تغییر کرده؛ درجه را مجدداً انتخاب یا نرخ دستی را تأیید کنید';
      if (!nn(v.weightKg) || !whole(v.cartons) || (v.billing !== 'seasonal' && !nn(v.rate)) || !this.validDate(v.inDate) || (v.outDate && (!this.validDate(v.outDate) || v.outDate < v.inDate))) return 'وزن، تعداد، نرخ و تاریخ ورود/خروج را بررسی کنید';
      if (v.billing === 'seasonal' && !v.stockOnly) {
        if (!['kg','carton','fixed'].includes(v.basis) || !this.seasonBounds(v.inDate) || !this.validSeasonRates(v)) return 'نرخ کامل دوره و نرخ روزانه بعد از اسفند را جداگانه و معتبر وارد کنید';
        if (this.seasonalFee(v, v.outDate || (v.inDate>LD.todayISO()?v.inDate:LD.todayISO())).invalid) return 'مبلغ کرایه دوره‌ای خارج از محدوده معتبر است';
      }
      if (!v.stockOnly && ((v.basis === 'kg' && !pos(v.weightKg)) || (v.basis === 'carton' && !pos(v.cartons)))) return 'مقدار مبنای کرایه باید مثبت باشد';
    }
    if (col === 'cafeSales' && (!this.validDate(v.date) || !whole(v.customers) || ![v.cash,v.card,v.online].every(nn) || !pos(this.saleTotal(v)))) return 'تاریخ، تعداد مشتری و مبالغ غیرمنفی فروش را بررسی کنید';
    return null;
  },
  saveRecord(col, v) {
    const error = this.validate(col, v); if (error) return error;
    const record = { ...v };
    if(col==='csLots'&&v.id){
      const old=LD.db.get(col,v.id);
      if(old?.warehouseStock){record.warehouseStock=old.warehouseStock;record.importKey=old.importKey;record.stockOnly=old.stockOnly;}
    }
    if(col==='csLots'&&LD.coldstore&&record.partition&&!record.productYear&&!record.importKey&&!record.id){const j=LD.J.toJalali(record.inDate);record.productYear=j.jm>=6?j.jy:j.jy-1;}
    if (col === 'csLots' && !record.id && !record.code && !record.importKey) record.exitGroupId = LD.uid();
    if (['transactions','cheques'].includes(col) && record.csContractKey) {
      const payment = col==='cheques'?{...record,type:record.direction==='in'?'income':'expense'}:record;
      if (!this.coldstoreRentPayment(payment)) record.csContractKey='';
      else if (!LD.state.data.csLots.some(l=>l.personId===record.personId && this.coldstoreContractKey(l)===record.csContractKey)) return 'قرارداد تخصیص‌یافته معتبر نیست؛ قرارداد را دوباره انتخاب کنید';
    }
    if (col === 'transactions') {
      if (!this.isForeign(record.accountId)) record.accountAmount = null;
      if (record.type !== 'transfer') { record.toAccountId = ''; record.toAmount = null; }
      else if (!this.isForeign(record.toAccountId)) record.toAmount = Number(record.amount);
    }
    if (col === 'loans' && Number(record.paidCount || 0) === Number(record.count)) record.closed = true;
    LD.db.put(col, record); return null;
  },
  payInstallment(id, expected, v) {
    const l = LD.db.get('loans', id);
    if (!l || l.closed || !this.loanInfo(l).left || Number(l.paidCount || 0) !== expected) return 'وضعیت وام تغییر کرده است؛ فرم را دوباره باز کنید';
    if (v.type !== 'expense' || Number(v.amount) !== Number(l.installment) || v.unitId !== l.unitId) return 'پرداخت باید هزینه‌ای به مبلغ دقیق قسط و واحد وام باشد';
    const error = this.validate('transactions', v); if (error) return error;
    const no = expected + 1, txId = 'installment:' + id + ':' + no;
    if (LD.db.get('transactions', txId)) return 'این قسط قبلاً ثبت شده است';
    LD.db.putMany([['transactions', { ...v, id: txId, loanId: id, installmentNo: no, accountAmount: this.isForeign(v.accountId) ? Number(v.accountAmount) : null, toAccountId: '', toAmount: null }], ['loans', { id, paidCount: no, closed: no === Number(l.count) }]]);
    return null;
  },
  saleTotal(s) { return (Number(s.cash) || 0) + (Number(s.card) || 0) + (Number(s.online) || 0); },
  dailySales(sales) {
    return Object.entries(LD.groupBy(sales, s => s.date)).map(([date, rows]) => ({ date, cash: LD.sum(rows,s=>s.cash), card: LD.sum(rows,s=>s.card), online: LD.sum(rows,s=>s.online), customers: LD.sum(rows,s=>s.customers) })).sort((a,b)=>a.date.localeCompare(b.date));
  },
  // Warehouse snapshots are operational only, never a billing quantity.
  physicalLot(l, asOf=LD.todayISO()) {
    const w=l?.warehouseStock;
    if(!w||w.date>asOf)return l;
    return {...l,inDate:w.inDate,outDate:w.outDate,weightKg:w.kgLeft,cartons:w.boxLeft,inKg:w.kgIn,inCartons:w.boxIn,
      product:w.product||l.product,room:w.room||l.room,reportDate:w.date,reportVerified:w.verified,importMovements:w.movements};
  },
  activeLots(asOf = LD.todayISO()) { return LD.state.data.csLots.map(l=>this.physicalLot(l,asOf)).filter(l => l.inDate <= asOf && (!l.outDate || l.outDate > asOf)); },
  stockIntakeInPeriod(from,to) {
    return LD.sum(LD.state.data.csLots,l=>{
      const p=this.physicalLot(l);
      if(p.importMovements?.length)return LD.sum(p.importMovements.filter(m=>m.type==='ورود'&&(!from||m.date>=from)&&(!to||m.date<=to)),m=>m.kg);
      return !l.stockOnly&&(!from||l.inDate>=from)&&(!to||l.inDate<=to)?Number(l.weightKg)||0:0;
    });
  },
  exitLot(id, v) {
    const l = LD.db.get('csLots', id);
    if (!l || l.outDate || l.stockOnly || l.importKey) return 'خروج محموله واردشده از گزارش یا بسته‌شده باید پس از تطبیق دستی انجام شود';
    if (!this.validDate(v.outDate) || v.outDate < l.inDate || v.outDate > LD.todayISO() || !this.whole(v.cartons) || !this.nonnegative(v.weightKg)) return 'تاریخ یا مقدار خروج معتبر نیست';
    const c = Number(v.cartons || 0), w = Number(v.weightKg || 0), lc = Number(l.cartons || 0), lw = Number(l.weightKg || 0);
    if ((!c && !w) || c > lc || w > lw || (lc && lw && (!c || !w || (c === lc) !== (w === lw)))) return 'مقدار خروج بیش از موجودی یا ناسازگار است';
    if (c === lc && w === lw) LD.db.put('csLots', { id, outDate: v.outDate });
    else {
      if (l.basis === 'fixed') return 'خروج جزئی با کرایه ثابت نیازمند تعیین کرایه دستی است';
      const key=this.coldstoreContractKey(l);
      const uniqueLegacy=key&&!l.code&&!l.exitGroupId&&LD.state.data.csLots.filter(x=>this.coldstoreContractKey(x)===key).length===1;
      // Keep old receipt keys stable; a legacy group already allocated stays legacy.
      const exitGroupId=l.exitGroupId || (uniqueLegacy&&!LD.state.data.transactions.some(t=>t.csContractKey===key)&&!LD.state.data.cheques.some(t=>t.csContractKey===key)?id:undefined);
      LD.db.putMany([['csLots', { ...l, exitGroupId, id: undefined, createdAt: undefined, cartons: c, weightKg: w, outDate: v.outDate }], ['csLots', { id, exitGroupId, cartons: lc-c, weightKg: lw-w }]]);
    }
    return null;
  },
  audit() {
    const d = LD.state.data, issues = [];
    for (const a of d.accounts) if (!a.archived && this.isForeign(a.id)) {
      if (!this.rate(a.currency)) issues.push('نرخ تبدیل حساب «' + a.name + '» ثبت نشده؛ ارزش تومانی ناقص است');
      if (this.flows().some(x => (x.accountId === a.id && !this.positive(x.accountAmount)) || (x.type === 'transfer' && x.toAccountId === a.id && !this.positive(x.toAmount)))) issues.push('حساب «' + a.name + '» دارای گردش ارزی قدیمی بدون مقدار واقعی است؛ مانده نیازمند تطبیق است');
    }
    for (const a of d.assets) if (!a.sold && a.currency && !this.rate(a.currency)) issues.push('نرخ دارایی «' + a.name + '» ثبت نشده است');
    for (const t of d.transactions) if (this.validate('transactions',t)) issues.push('تراکنش «'+(t.desc||t.id)+'» نیازمند تطبیق است');
    if (d.csLots.some(l => l.billing==='seasonal' && !l.stockOnly && this.lotFee(l).invalid)) issues.push('کرایه دوره‌ای برخی محموله‌ها نیازمند تطبیق است؛ این کرایه‌ها در جمع منظور نشده‌اند');
    if (d.csLots.some(l => l.warehouseStock)) issues.push('موجودی واقعی مستقل از اطلاعات مالی قبلی است؛ مطالبات قراردادهای پیوندخورده نیازمند تطبیق هستند');
    if (d.csLots.some(l => l.importKey)) issues.push('محموله‌های واردشده از گزارش سردخانه نیازمند تطبیق تاریخ و کرایه با قرارداد هستند؛ محموله‌های صرفاً آماری در مطالبات نیستند');
    for (const l of d.loans) if (this.validate('loans', l)) issues.push('وام «' + l.title + '» نیازمند بررسی است');
    for (const l of d.loans) if (l.closed && this.loanInfo(l).left) issues.push('وام «' + l.title + '» بسته شده ولی اقساط باقیمانده دارد؛ بررسی تسویه دستی');
    for (const t of d.transactions.filter(t=>t.loanId)) {
      const l = LD.db.get('loans',t.loanId);
      if (!l || Number(l.paidCount || 0)<t.installmentNo || t.type!=='expense') issues.push('پرداخت قسط پیوندخورده «'+(t.desc||t.id)+'» نیازمند تطبیق است');
    }
    return issues;
  },

  /* همه جریان‌های پولی: تراکنش‌ها + فروش روزانه کافه + چک‌های وصول/پاس‌شده */
  flows() {
    const d = LD.state.data, out = [];
    for (const t of d.transactions) out.push(Object.assign({ src: 'tx' }, t, { amount: Number(t.amount) || 0 }));
    const saleCat = d.categories.find((c) => c.unitId === 'cafe' && c.type === 'income' && c.name === 'فروش');
    for (const s of d.cafeSales) {
      const amt = this.saleTotal(s);
      out.push({ src: 'cafe', id: s.id, date: s.date, type: 'income', amount: amt, unitId: 'cafe', categoryId: saleCat && saleCat.id, accountId: s.accountId, desc: 'فروش روزانه کافه', tags: [] });
    }
    for (const c of d.cheques) if (c.status === 'cleared') {
      out.push({ src: 'cheque', id: c.id, date: c.clearedDate || c.dueDate, type: c.direction === 'in' ? 'income' : 'expense', amount: Number(c.amount) || 0, unitId: c.unitId, categoryId: c.categoryId, accountId: c.accountId, personId: c.personId, csContractKey:c.csContractKey, projectId: c.projectId, desc: 'چک ' + (c.number || '') + ' ' + (c.desc || ''), tags: [] });
    }
    return out;
  },

  filter(flows, f = {}) {
    return flows.filter((x) =>
      (!f.from || x.date >= f.from) && (!f.to || x.date <= f.to) &&
      (!f.unitId || f.unitId === 'all' || x.unitId === f.unitId) &&
      (!f.type || x.type === f.type) && (!f.projectId || x.projectId === f.projectId) &&
      (!f.categoryId || x.categoryId === f.categoryId) && (!f.personId || x.personId === f.personId) &&
      (!f.accountId || x.accountId === f.accountId || x.toAccountId === f.accountId) &&
      (!f.tag || (x.tags || []).includes(f.tag)) &&
      (!f.q || LD.normalize((x.desc || '') + ' ' + (x.tags || []).join(' ')).includes(LD.normalize(f.q))));
  },

  accountBalance(acc, upTo = LD.todayISO()) {
    let b = Number(acc.opening) || 0;
    for (const x of this.flows()) {
      if (upTo && x.date > upTo) continue;
      const source = acc.currency && acc.currency !== 'IRT' && this.positive(x.accountAmount) ? Number(x.accountAmount) : x.amount;
      if (x.type === 'income' && x.accountId === acc.id) b += source;
      else if (x.type === 'expense' && x.accountId === acc.id) b -= source;
      else if (x.type === 'transfer') { if (x.accountId === acc.id) b -= source; if (x.toAccountId === acc.id) b += (this.positive(x.toAmount) ? Number(x.toAmount) : x.amount); }
    }
    return b;
  },
  accountsTotal(unitId) {
    return LD.sum(LD.state.data.accounts.filter((a) => !a.archived && (!unitId || unitId === 'all' || a.unitId === unitId)), (a) => this.accountBalance(a) * this.rate(a.currency));
  },

  pnl(f) {
    const fl = this.filter(this.flows(), f);
    const inc = fl.filter((x) => x.type === 'income'), exp = fl.filter((x) => x.type === 'expense');
    const income = LD.sum(inc, (x) => x.amount), expense = LD.sum(exp, (x) => x.amount);
    return { income, expense, net: income - expense, inc, exp };
  },

  /* سری ماهانه درآمد/هزینه */
  monthly(f, months) {
    const keys = months || LD.J.lastMonths(12);
    const fl = this.filter(this.flows(), f);
    const m = {}; keys.forEach((k) => (m[k] = { income: 0, expense: 0 }));
    for (const x of fl) { if (!['income','expense'].includes(x.type)) continue; const k = LD.J.monthKey(x.date); if (m[k]) m[k][x.type] += x.amount; }
    return keys.map((k) => ({ key: k, label: LD.J.monthLabel(k), income: m[k].income, expense: m[k].expense, net: m[k].income - m[k].expense }));
  },

  catName(id) { const c = LD.db.get('categories', id); return c ? c.name : 'بدون دسته'; },
  unitName(id) { const u = LD.db.get('units', id); return u ? u.name : '—'; },
  personName(id) { const p = LD.db.get('people', id); return p ? p.name : '—'; },
  /* کد ثابت مشتری سردخانه (روی همه بارهایش) */
  personCode(id) { const p = LD.db.get('people', id); return (p && p.code) || ''; },
  lotCode(l) { return l.code || this.personCode(l.personId) || ''; },
  accountName(id) { const a = LD.db.get('accounts', id); return a ? a.name : '—'; },
  projectName(id) { const p = LD.db.get('projects', id); return p ? p.name : '—'; },

  // Current cash + expected remaining routine flows + outstanding commitments.
  cashForecast(unit = 'all', today = LD.todayISO()) {
    const d=LD.state.data, inUnit=x=>unit==='all'||x.unitId===unit;
    const j=LD.J.toJalali(today), first=LD.J.toISO(j.jy,j.jm,1), last=LD.addDays(first,-1);
    const keys=LD.J.lastMonths(3,last), normal=this.flows().filter(x=>inUnit(x)&&x.src!=='cheque'&&!x.loanId&&x.date<=last&&keys.includes(LD.J.monthKey(x.date)));
    const avg=LD.sum(normal,x=>x.type==='income'?x.amount:x.type==='expense'?-x.amount:0)/3;
    let closing=LD.sum(d.accounts.filter(a=>!a.archived&&inUnit(a)),a=>this.accountBalance(a,today)*this.rate(a.currency));
    const months=[0,1,2].map(i=>{
      const k=LD.J.monthKey(LD.J.addMonths(first,i)), [y,m]=k.split('-').map(Number), [a,b]=LD.J.monthRange(y,m);
      const includes=date=>this.validDate(date)&&date<=b&&(i===0||date>=a);
      const chIn=LD.sum(d.cheques.filter(c=>inUnit(c)&&c.status==='pending'&&c.direction==='in'&&includes(c.dueDate)),c=>c.amount);
      const chOut=LD.sum(d.cheques.filter(c=>inUnit(c)&&c.status==='pending'&&c.direction==='out'&&includes(c.dueDate)),c=>c.amount);
      let loans=0;
      for(const l of d.loans.filter(l=>inUnit(l)&&!l.closed&&this.validDate(l.firstDue))){
        const n=this.loanInfo(l);
        for(let k=0;k<n.left;k++) if(includes(LD.J.addMonths(l.firstDue,Math.max(0,Math.floor(Number(l.paidCount)||0))+k)))loans+=Number(l.installment)||0;
      }
      const base=i===0?avg*Math.max(0,LD.daysBetween(today,b))/(LD.daysBetween(a,b)+1):avg;
      const net=base+chIn-chOut-loans;closing+=net;
      return {label:LD.J.monthLabel(k),chIn,chOut,loans,base,net,closing};
    });
    return {avg,months};
  },
  /* ---- وام ---- */
  loanInfo(l) {
    const n = Math.min(1200, Math.max(0, Math.floor(Number(l.count) || 0))), paid = Math.min(n, Math.max(0, Math.floor(Number(l.paidCount) || 0))), amt = this.positive(l.installment) ? Number(l.installment) : 0;
    return { remaining: Math.max(0, n - paid) * amt, next: paid < n && this.validDate(l.firstDue) ? LD.J.addMonths(l.firstDue, paid) : null, left: Math.max(0, n - paid) };
  },

  /* ---- سردخانه ---- */
  // Season belongs to the arrival contract, not the current year.
  // Mehr through Esfand (inclusive); from next Farvardin 1, true daily rate.
  // A spring/summer arrival is already outside the season, so only daily applies.
  seasonBounds(inDate) {
    if (!this.validDate(inDate)) return null;
    try {
      const j=LD.J.toJalali(inDate), year=j.jm>=7?j.jy:j.jy-1;
      return {year,start:LD.J.toISO(year,7,1),end:LD.J.toISO(year,12,LD.J.monthLength(year,12)),dailyStart:LD.J.toISO(year+1,1,1)};
    } catch (_) { return null; }
  },
  // Tariffs are user settings, never bundled with the public application.
  validateAppleTariffs(rows) {
    if (!Array.isArray(rows)) return 'فهرست تعرفه‌ها نامعتبر است';
    const years=new Set();
    for (const r of rows) {
      if (!r || !Number.isSafeInteger(r.year) || r.year<1 || r.year>=3177 || years.has(r.year)) return 'سال شمسی معتبر و غیرتکراری وارد کنید';
      if (![r.grade1,r.grade2].every(n=>typeof n==='number'&&this.whole(n)&&n>=0)) return 'نرخ هر دو درجه را به تومان، کامل و غیرمنفی وارد کنید';
      years.add(r.year);
    }
    return null;
  },
  isAppleProduct(product) {
    const s=String(product||'').trim().replace(/\u200c/g,' ');
    return /^سیب(?:$|\s)/.test(s) && !/^سیب\s*زمینی/.test(s);
  },
  appleTariffYear(lot) {
    if(lot.billing!=='seasonal'||lot.basis!=='kg'||!this.isAppleProduct(lot.product)) return null;
    const b=this.seasonBounds(lot.inDate);
    return b && lot.inDate>=b.start && lot.inDate<=b.end ? b.year : null;
  },
  appleTariff(lot, grade, rows=LD.state.data.settings.csAppleTariffs) {
    const year=this.appleTariffYear(lot);
    if(year===null||!['grade1','grade2'].includes(grade)||!Array.isArray(rows)||this.validateAppleTariffs(rows)) return null;
    const row=rows.find(r=>r.year===year);
    return row ? {year,rate:row[grade]} : null;
  },
  validSeasonRates(lot) {
    return [lot.seasonRate,lot.seasonDailyRate].every(v=>v!==''&&v!=null&&(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&this.nonnegative(v));
  },
  seasonalFee(lot, asOf=LD.todayISO()) {
    const bounds=this.seasonBounds(lot.inDate);
    const empty={days:0,months:0,fee:0,periodDays:0,dailyDays:0,periodFee:0,dailyFee:0};
    if (lot.stockOnly) return empty;
    if (!bounds || !this.validDate(asOf) || (lot.outDate && (!this.validDate(lot.outDate)||lot.outDate<lot.inDate)) ||
        !this.validSeasonRates(lot) || !['kg','carton','fixed'].includes(lot.basis)) return {...empty,invalid:true};
    const qty=lot.basis==='fixed'?1:Number(lot.basis==='carton'?lot.cartons:lot.weightKg);
    if (!this.positive(qty) || (lot.basis==='carton'&&!this.whole(qty))) return {...empty,invalid:true};
    if (lot.inDate>asOf) return empty;
    const end=lot.outDate&&lot.outDate<asOf?lot.outDate:asOf;
    const periodEnd=end<bounds.end?end:bounds.end;
    const periodDays=periodEnd>=lot.inDate?LD.daysBetween(lot.inDate,periodEnd)+1:0;
    const dayStart=lot.inDate>bounds.dailyStart?lot.inDate:bounds.dailyStart;
    const dailyDays=end>=dayStart?LD.daysBetween(dayStart,end)+1:0;
    const base=periodDays?qty*Number(lot.seasonRate):0;
    const extra=qty*Number(lot.seasonDailyRate)*dailyDays;
    const fee=Math.round(base+extra), periodFee=Math.round(base);
    if (!Number.isSafeInteger(fee)) return {...empty,invalid:true};
    return {days:periodDays+dailyDays,months:0,fee,periodDays,dailyDays,periodFee,dailyFee:fee-periodFee,...bounds};
  },
  lotFee(lot, asOf = LD.todayISO()) {
    if (lot.billing==='seasonal') return this.seasonalFee(lot,asOf);
    if (lot.stockOnly || !lot.inDate || lot.inDate > asOf || (lot.outDate && lot.outDate < lot.inDate)) return { days: 0, months: 0, fee: 0 };
    const end = lot.outDate && lot.outDate < asOf ? lot.outDate : asOf;
    const days = Math.max(1, LD.daysBetween(lot.inDate, end) + 1);
    const months = lot.billing === 'daily' ? days / 30 : Math.max(1, Math.ceil(days / 30));
    const qty = lot.basis === 'carton' ? Number(lot.cartons) || 0 : lot.basis === 'fixed' ? 1 : Number(lot.weightKg) || 0;
    return { days, months, fee: Math.round((Number(lot.rate) || 0) * qty * months) };
  },
  // A missing/zero legacy rate is not evidence that a contract is free.
  lotRateKnown(l,asOf=LD.todayISO()) {
    if(l.stockOnly)return false;
    if(l.billing!=='seasonal')return this.positive(l.rate);
    if(!this.validSeasonRates(l))return false;
    const f=this.seasonalFee(l,asOf);
    return !f.invalid && (!f.periodDays||this.positive(l.seasonRate)) &&
      (!f.dailyDays||this.positive(l.seasonDailyRate));
  },
  appleGradeForLot(l) {
    const p=this.physicalLot(l);
    if(!this.isAppleProduct(p.product))return null;
    const grades=new Set();
    for(const v of [l.appleGrade,l.reviewAppleGrade,l.variety,l.product,p.product]){
      const t=LD.normalize(v||'');
      if(t==='grade1'||t==='1'||/(?:^|\s)درجه\s*1(?:$|\s)/.test(t))grades.add('grade1');
      if(t==='grade2'||t==='2'||/(?:^|\s)درجه\s*2(?:$|\s)/.test(t))grades.add('grade2');
    }
    return grades.size===1?[...grades][0]:null;
  },
  contractTariffQuote(g,asOf=LD.todayISO()) {
    if(!g||g.weightUnknown||g.legacy)return null;
    const bounds=this.seasonBounds(LD.J.toISO(g.year,7,1));
    const tariffs=LD.state.data.settings.csAppleTariffs;
    if(!bounds||!Array.isArray(tariffs)||this.validateAppleTariffs(tariffs))return null;
    const tariff=tariffs.find(r=>r.year===g.year);
    if(!tariff)return null;
    const lines=[];
    for(const l of g.lots){
      const p=this.physicalLot(l,asOf), grade=this.appleGradeForLot(l);
      const movements=p.importMovements;
      if(!grade||!this.positive(tariff[grade])||!p.reportVerified||!movements?.length||l.warehouseMissing)return null;
      const entries=movements.filter(m=>m.type==='ورود');
      if(!entries.length||entries.some(m=>m.date<bounds.start||m.date>bounds.end||m.date>asOf)||Math.abs(LD.sum(entries,m=>m.kg)-Number(p.inKg))>1e-6)return null;
      if(asOf>=bounds.dailyStart&&(!p.outDate||p.outDate>=bounds.dailyStart))return null;
      const amount=Math.round(p.inKg*tariff[grade]);
      if(!Number.isSafeInteger(amount))return null;
      lines.push({id:l.id,grade,kg:Number(p.inKg),rate:tariff[grade],amount});
    }
    const amount=LD.sum(lines,l=>l.amount);
    return Number.isSafeInteger(amount)?{amount,lines}:null;
  },
  setContractGrade(id,grade) {
    const l=LD.db.get('csLots',id);
    if(!l||!this.isAppleProduct(this.physicalLot(l).product)||!['grade1','grade2'].includes(grade))return 'درجه محصول معتبر نیست';
    if(this.appleGradeForLot({...l,reviewAppleGrade:grade})!==grade)return 'درجه با اطلاعات ثبت‌شده مغایرت دارد؛ ابتدا قرارداد را تطبیق دهید';
    if(l.reviewAppleGrade===grade)return null;
    const key=this.coldstoreContractKey(l);
    LD.db.putMany(LD.db.list('csLots').filter(x=>this.coldstoreContractKey(x)===key).map(x=>['csLots',{id:x.id,collectionFee:null,...(x.id===id?{reviewAppleGrade:grade}:{})}]));
    return null;
  },
  contractAccounts(asOf=LD.todayISO()) {
    const groups=this.coldstoreCollection(asOf), keys=new Map(groups.map(g=>[g.key,g.personId]));
    const payments=this.flows().filter(t=>this.coldstoreRentPayment(t)&&this.validDate(t.date)&&t.date<=asOf&&this.positive(t.amount));
    return groups.map(g=>{
      const receipts=payments.filter(t=>t.personId===g.personId&&t.csContractKey===g.key);
      const unmatched=payments.filter(t=>t.personId===g.personId&&keys.get(t.csContractKey)!==t.personId);
      return {...g,receipts,unmatched,quote:g.fee===null?this.contractTariffQuote(g,asOf):null,
        accountBalance:g.weightUnknown||g.legacy||g.balance===null||(unmatched.length&&g.balance!==0)?null:g.balance};
    });
  },
  contractTotals(groups) {
    const unmatched=new Map(groups.flatMap(g=>g.unmatched.map(t=>[t.src+':'+t.id,t])));
    const sum=(a,f)=>LD.sum(a,f);
    return {fees:sum(groups.filter(g=>g.fee!==null),g=>g.fee),paid:sum(groups,g=>g.paid),
      balance:sum(groups.filter(g=>g.accountBalance!==null),g=>g.accountBalance),
      unknown:groups.filter(g=>g.accountBalance===null).length,unallocated:sum([...unmatched.values()],t=>t.amount)};
  },
  assignColdstoreReceipt(id,src,key) {
    const g=this.contractAccounts().find(g=>g.key===key);
    if(!g||!g.unmatched.some(t=>t.id===id&&t.src===src)||!['tx','cheque'].includes(src))return 'دریافت یا قرارداد تغییر کرده است؛ دوباره بررسی کنید';
    LD.db.put(src==='tx'?'transactions':'cheques',{id,csContractKey:key});
    return null;
  },
  // Collection is a separate alert, not an accounting or stock adjustment.
  coldstoreContractKey(l) {
    const season = this.seasonBounds(l.inDate);
    if (!season || !l.personId) return null;
    const prefix = [l.personId, l.stockOnly&&Number.isSafeInteger(l.importSeason)?l.importSeason:season.year];
    const code = LD.normalize(l.code || '');
    if (code) return JSON.stringify([...prefix, 'code', code]);
    if (l.exitGroupId) return JSON.stringify([...prefix, 'lot', l.exitGroupId]);
    // Old splits have no parent id. Match only the exact historical signature.
    return JSON.stringify([...prefix, 'legacy', l.inDate, l.partition||'', l.product||'', l.variety||'', l.room||'', l.basis||'']);
  },
  coldstoreRentPayment(t) {
    const c = LD.db.get('categories', t.categoryId);
    return t.type === 'income' && t.unitId === 'coldstore' && !!t.personId &&
      c?.unitId === 'coldstore' && c.type === 'income' && LD.normalize(c.name) === 'کرایه نگهداری';
  },
  coldstoreCollection(asOf = LD.todayISO()) {
    if (!this.validDate(asOf)) return [];
    const groups = new Map();
    for (const l of LD.state.data.csLots) {
      if (!this.validDate(l.inDate) || l.inDate > asOf || (l.reportDate && l.reportDate > asOf)) continue;
      const key = this.coldstoreContractKey(l);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, {key, personId:l.personId, code:LD.normalize(l.code||''), year:JSON.parse(key)[1], lots:[]});
      groups.get(key).lots.push(l);
    }
    const payments = this.flows().filter(t=>this.coldstoreRentPayment(t) && this.validDate(t.date) && t.date<=asOf && this.positive(t.amount));
    return [...groups.values()].map(g=>{
      let initial=0, released=0, fee=0, weightUnknown=false, feeUnknown=false;
      const legacy = JSON.parse(g.key)[2]==='legacy' && g.lots.length>1;
      for (const l of g.lots) {
        const physical=this.physicalLot(l,asOf), separate=physical!==l;
        const closed = !!physical.outDate && this.validDate(physical.outDate) && physical.outDate<=asOf;
        const w = Number(physical.weightKg);
        const total = l.stockOnly || separate ? Number(physical.inKg) : w;
        if (!this.positive(total) || !this.nonnegative(physical.weightKg) || physical.weightKg==null || physical.weightKg==='' ||
            (physical.outDate && (!this.validDate(physical.outDate)||physical.outDate<physical.inDate)) || (!closed && w>total)) weightUnknown=true;
        else { initial+=total; released+=closed?total:total-w; }
        const f=this.lotFee(l,asOf);
        const rateKnown=this.lotRateKnown(l,asOf);
        if(l.stockOnly || separate || f.invalid || !rateKnown || !Number.isSafeInteger(f.fee) || f.fee<0) feeUnknown=true;
        else fee+=f.fee;
      }
      if (!Number.isSafeInteger(fee)) feeUnknown=true;
      const paid=LD.sum(payments.filter(t=>t.personId===g.personId&&t.csContractKey===g.key),t=>t.amount);
      const unallocated=payments.some(t=>t.personId===g.personId&&(!t.csContractKey||!groups.has(t.csContractKey)));
      // Numeric tolerance only removes binary floating-point noise at exactly half.
      const exceeded=!weightUnknown && initial>0 && released-initial/2>Number.EPSILON*Math.max(1,initial)*8;
      // A summary import may lack a tariff. Only a user-verified full fee can resolve that.
      const fingerprint=JSON.stringify(g.lots.map(l=>{
        const p=this.physicalLot(l,asOf);
        return p===l?[l.id,l.weightKg,l.inKg,l.outDate||'',l.partition||'']:[l.id,p.weightKg,p.inKg,p.outDate||'',l.partition||'',p.importMovements,l.weightKg,l.cartons,l.rate,l.seasonRate,l.seasonDailyRate,l.billing,l.basis,l.outDate];
      }).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
      const verified=g.lots.map(l=>l.collectionFee).filter(v=>v&&v.key===g.key&&v.fingerprint===fingerprint&&typeof v.amount==='number'&&this.whole(v.amount)&&(!v.quoteThrough||asOf<=v.quoteThrough||g.lots.every(l=>{const p=this.physicalLot(l,asOf);return p.outDate&&p.outDate<=v.quoteThrough;})));
      const needsFee=feeUnknown||legacy;
      const manualFee=needsFee&&verified.length&&verified.every(v=>v.amount===verified[0].amount)?verified[0].amount:null;
      const fullFee=needsFee?manualFee:fee;
      const balance=fullFee===null?null:Math.max(0,fullFee-paid);
      const review=weightUnknown||(needsFee&&manualFee===null)||(unallocated&&balance!==0);
      return {...g,initial,released,remaining:initial-released,ratio:initial?released/initial:0,fee:fullFee,manualFee,needsFee,fingerprint,paid,balance,weightUnknown,legacy,unallocated,exceeded,review,alert:exceeded&&(balance===null||balance>0)};
    }).sort((a,b)=>b.ratio-a.ratio);
  },
  setCollectionFee(key, fingerprint, amount, fromQuote=false) {
    const g=this.coldstoreCollection().find(g=>g.key===key);
    if (!g||!g.needsFee||g.weightUnknown||g.fingerprint!==fingerprint) return 'اطلاعات قرارداد تغییر کرده است؛ دوباره بررسی کنید';
    if (amount===''||amount==null||!this.whole(amount)) return 'مبلغ کامل حق‌الحفاظ را به تومان و غیرمنفی وارد کنید';
    const quote=fromQuote?this.contractTariffQuote(g):null;
    const quoteThrough=quote&&Number(amount)===quote.amount?this.seasonBounds(LD.J.toISO(g.year,7,1)).end:null;
    const ordered=g.lots.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    LD.db.putMany(ordered.map((l,i)=>['csLots',{id:l.id,collectionFee:i===0?{key,fingerprint,amount:Number(amount),...(quoteThrough?{quoteThrough}:{})}:null}]));
    return null;
  },
  warehouseDiscrepancy(l) {
    const w=l.warehouseStock;
    if(!w)return null;
    const kg=l.outDate?0:Number(l.weightKg||0), boxes=l.outDate?0:Number(l.cartons||0);
    if(kg===w.kgLeft&&boxes===w.boxLeft&&l.inDate===w.inDate&&(l.outDate||null)===(w.outDate||null))return null;
    const fingerprint=JSON.stringify([l.id,l.weightKg,l.cartons,l.inDate,l.outDate||null,w.kgLeft,w.boxLeft,w.inDate,w.outDate||null,w.movements]);
    return {kg,boxes,physicalKg:w.kgLeft,physicalBoxes:w.boxLeft,financialIn:l.inDate,financialOut:l.outDate,physicalIn:w.inDate,physicalOut:w.outDate,fingerprint,reviewed:l.warehouseReviewAck===fingerprint};
  },
  // Read-only queue. Count a contract once even when several reasons or partitions need attention.
  coldstoreReviewItems(asOf=LD.todayISO()) {
    const items=new Map(), groups=this.coldstoreCollection(asOf), groupByLot=new Map();
    const get=(key,info)=>{
      if(!items.has(key))items.set(key,{key,...info,reasons:[]});
      return items.get(key);
    };
    for(const g of groups){
      for(const l of g.lots)groupByLot.set(l.id,g);
      const info={personId:g.personId,code:g.code,year:g.year,lotIds:g.lots.map(l=>l.id),group:g};
      const reasons=[];
      if(g.weightUnknown)reasons.push({type:'weight',label:'وزن اولیه یا مانده نامعتبر یا نامشخص است'});
      if(g.needsFee&&g.manualFee===null)reasons.push({type:'fee',label:'مبلغ کامل حق‌الحفاظ نیازمند تطبیق است'});
      if(g.legacy)reasons.push({type:'legacy',label:'گروه‌بندی سوابق قدیمی بدون شماره قرارداد نیازمند بررسی است'});
      if(g.unallocated&&g.balance!==0)reasons.push({type:'payment',label:'دریافت حق‌الحفاظ بدون تخصیص به قرارداد وجود دارد'});
      if(reasons.length)get(g.key,info).reasons.push(...reasons);
    }
    for(const l of LD.db.list('csLots')){
      const g=groupByLot.get(l.id);
      const dateOK=this.validDate(l.inDate);
      if(dateOK&&l.inDate>asOf)continue;
      const info=g?{personId:g.personId,code:g.code,year:g.year,lotIds:g.lots.map(x=>x.id),group:g}:{personId:l.personId,code:l.code||'',lotIds:[l.id]};
      const key=g?.key||'lot:'+l.id, reasons=[];
      const part=l.partition?' — پارتیشن '+LD.faNum(l.partition):'';
      if(!l.personId||!LD.db.get('people',l.personId))reasons.push({type:'customer',label:'مشتری قرارداد نامشخص است'+part,lotId:l.id});
      if(!dateOK||(l.outDate&&(!this.validDate(l.outDate)||l.outDate<l.inDate)))reasons.push({type:'date',label:'تاریخ ورود یا خروج ناقص یا نامعتبر است'+part,lotId:l.id});
      if(!LD.normalize(l.product))reasons.push({type:'details',label:'محصول قرارداد مشخص نشده است'+part,lotId:l.id});
      if(l.importKey&&(!LD.normalize(l.code)||!LD.normalize(l.partition)))reasons.push({type:'details',label:'شماره قرارداد یا پارتیشن وارداتی ناقص است'+part,lotId:l.id});
      if(!l.stockOnly&&!['kg','carton','fixed'].includes(l.basis))reasons.push({type:'details',label:'مبنای کرایه نامشخص یا نامعتبر است'+part,lotId:l.id});
      if(!g&&(!this.positive(l.inKg??l.weightKg)))reasons.push({type:'weight',label:'وزن قرارداد نامشخص یا نامعتبر است'+part,lotId:l.id});
      const discrepancy=this.warehouseDiscrepancy(l);
      if(discrepancy&&!discrepancy.reviewed)reasons.push({type:'warehouse',label:'مغایرت موجودی فیزیکی و مبنای مالی'+part,lotId:l.id,...discrepancy});
      if(l.warehouseMissing?.date&&l.warehouseMissing.date<=asOf)reasons.push({type:'missing',label:'محموله در گزارش کامل '+LD.J.fmt(l.warehouseMissing.date)+' وجود ندارد؛ موجودی قبلی محفوظ است'+part,lotId:l.id});
      if(reasons.length)get(key,info).reasons.push(...reasons);
    }
    const issue=LD.state.data.settings.csWarehouseImportIssue;
    if(issue?.message)items.set('import-issue',{key:'import-issue',lotIds:[],reasons:[{type:'import',label:issue.message}],date:issue.date});
    const priorities={import:0,customer:1,date:1,weight:1,details:1,missing:2,warehouse:2,payment:3,legacy:3,fee:4};
    return [...items.values()].sort((a,b)=>Math.min(...a.reasons.map(x=>priorities[x.type]))-Math.min(...b.reasons.map(x=>priorities[x.type]))||String(a.code||'').localeCompare(String(b.code||''),'fa',{numeric:true}));
  },
  correctLotCartons(id,expected,cartons,note) {
    const l=LD.db.get('csLots',id);
    if(!l||JSON.stringify(l)!==expected)return 'محموله تغییر کرده است؛ فرم را دوباره باز کنید';
    if(l.stockOnly||l.importKey&&!l.warehouseStock||l.basis==='carton')return 'برای این محموله از اصلاح آمار کد محصول یا فرم مالی استفاده کنید';
    if(cartons===''||cartons==null||!this.whole(cartons)||typeof note!=='string'||!note.trim()||note.length>1000)return 'تعداد صحیح غیرمنفی و دلیل اصلاح لازم است';
    LD.db.put('csLots',{id,cartons:Number(cartons),cartonCorrections:[...(l.cartonCorrections||[]),{from:l.cartons??null,to:Number(cartons),note:note.trim(),date:LD.now()}]});
    return null;
  },
  acknowledgeWarehouseDiscrepancy(id,fingerprint) {
    const l=LD.db.get('csLots',id), d=l&&this.warehouseDiscrepancy(l);
    if(!d||d.reviewed||d.fingerprint!==fingerprint)return 'مغایرت تغییر کرده است؛ دوباره بررسی کنید';
    LD.db.put('csLots',{id,warehouseReviewAck:fingerprint});
    return null;
  },
  customerStatement(personId) {
    const lots = LD.state.data.csLots.filter((l) => l.personId === personId);
    const fees = LD.sum(lots, (l) => this.lotFee(l).fee);
    const pays = this.flows().filter((x) => x.type === 'income' && x.personId === personId && x.unitId === 'coldstore' && x.date <= LD.todayISO());
    const paid = LD.sum(pays, (x) => x.amount);
    return { lots, fees, paid, balance: fees - paid, pays };
  },
  coldstoreReceivables() {
    const ids = [...new Set(LD.state.data.csLots.map((l) => l.personId))];
    return ids.map((id) => Object.assign({ personId: id }, this.customerStatement(id))).filter((s) => s.balance > 0);
  },

  /* ---- پروژه ---- */
  projectStats(p) {
    const fl = this.flows().filter((x) => x.projectId === p.id);
    const invested = LD.sum(fl.filter((x) => x.type === 'expense'), (x) => x.amount);
    const returned = LD.sum(fl.filter((x) => x.type === 'income'), (x) => x.amount);
    const ms = p.milestones || [];
    const progress = ms.length ? ms.filter((m) => m.done).length / ms.length : (p.status === 'done' ? 1 : 0);
    const budget = Number(p.budget) || 0;
    return { invested, returned, profit: returned - invested, roi: invested ? (returned - invested) / invested : null, progress, budget, budgetUse: budget ? invested / budget : null, flows: fl };
  },

  /* ---- ترازنامه ---- */
  balanceSheet() {
    const d = LD.state.data;
    const cash = this.accountsTotal();
    const assets = LD.sum(d.assets.filter((a) => !a.sold), (a) => (Number(a.value) || 0) * (a.currency ? this.rate(a.currency) : 1) * (a.qty == null || a.qty === '' ? 1 : Number(a.qty)));
    const recvDebts = LD.sum(d.debts.filter((x) => x.direction === 'receivable' && !x.settled), (x) => x.amount);
    const recvCheques = LD.sum(d.cheques.filter((c) => c.direction === 'in' && c.status === 'pending'), (c) => c.amount);
    const recvCold = LD.sum(this.coldstoreReceivables(), (s) => s.balance);
    const payDebts = LD.sum(d.debts.filter((x) => x.direction === 'payable' && !x.settled), (x) => x.amount);
    const payCheques = LD.sum(d.cheques.filter((c) => c.direction === 'out' && c.status === 'pending'), (c) => c.amount);
    const loans = LD.sum(d.loans.filter((l) => !l.closed), (l) => this.loanInfo(l).remaining);
    const totalA = cash + assets + recvDebts + recvCheques + recvCold, totalL = payDebts + payCheques + loans;
    return { cash, assets, recvDebts, recvCheques, recvCold, payDebts, payCheques, loans, totalA, totalL, net: totalA - totalL };
  },

  /* ---- سررسیدها و یادآورها ---- */
  upcoming(days = 30, unit = 'all', {includeVault = true} = {}) {
    const d = LD.state.data, today = LD.todayISO(), end = LD.addDays(today, days), out = [];
    const push = (date, kind, title, amount, link, sign, unitId) => { if (date && date <= end && (unit==='all'||unitId===unit||!unitId)) out.push({ date, kind, title, amount, link, overdue: date < today, sign }); };
    for (const c of d.cheques) if (c.status === 'pending') push(c.dueDate, 'چک', (c.direction === 'in' ? 'دریافت چک از ' : 'پرداخت چک به ') + this.personName(c.personId), c.amount, 'cheques', c.direction === 'in' ? 1 : -1,c.unitId);
    for (const l of d.loans) if (!l.closed) { const i = this.loanInfo(l); push(i.next, 'قسط', 'قسط ' + l.title, l.installment, 'debts', -1,l.unitId); }
    for (const x of d.debts) if (!x.settled && x.dueDate) push(x.dueDate, x.direction === 'receivable' ? 'طلب' : 'بدهی', this.personName(x.personId) + ' — ' + (x.desc || ''), x.amount, 'debts', x.direction === 'receivable' ? 1 : -1,x.unitId);
    for (const r of d.reminders) if (!r.done) push(this.nextReminder(r), 'یادآور', r.title, r.amount, 'reminders',null,r.unitId);
    if(includeVault) for (const v of d.vault) if (v.expiry) push(v.expiry, 'سررسید', v.title, v.amount, 'vault',null,v.unitId);
    return out.sort((a, b) => a.date.localeCompare(b.date));
  },
  nextReminder(r) {
    if (!r.date) return null;
    if (!r.repeat || r.repeat === 'none') return r.date;
    let dt = r.date; const today = LD.todayISO(); let guard = 0;
    while (dt < today && guard++ < 500) dt = r.repeat === 'yearly' ? LD.J.addMonths(dt, 12) : r.repeat === 'weekly' ? LD.addDays(dt, 7) : LD.J.addMonths(dt, 1);
    return dt;
  },
};

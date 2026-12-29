/* صفحات کسب‌وکار: سردخانه، کافه، پروژه‌ها، ایده‌ها */
'use strict';
(() => {
  const h = LD.h, ui = LD.ui, F = LD.fin, J = LD.J;
  const units = () => LD.db.list('units').map((u) => [u.id, u.name]);
  const PRODUCTS = ['سیب قرمز', 'سیب زرد', 'سیب گلاب', 'گلابی', 'پرتقال', 'نارنگی', 'کیوی', 'انار', 'به', 'خرمالو', 'انگور', 'هلو', 'شلیل', 'آلو', 'سیب‌زمینی', 'پیاز'];
  const rooms = () => LD.state.data.settings.coldRooms || [];

  /* ================= سردخانه ================= */
  const appleGrades=[['grade1','سیب درجه ۱'],['grade2','سیب درجه ۲']];
  const gradeLabel=l=>appleGrades.find(([k])=>k===l.appleGrade)?.[1] || '';
  const productLabel=l=>[l.product,l.variety,gradeLabel(l)].filter(Boolean).join(' · ');
  const feeBreakdown=f=>'کرایه دوره: '+LD.money(f.periodFee)+' تومان؛ '+LD.faNum(f.dailyDays)+' روز اضافه: '+LD.money(f.dailyFee)+' تومان؛ جمع: '+LD.money(f.fee)+' تومان';
  const feeCell=l=>{
    const f=F.lotFee(LD.db.get('csLots',l.id)||l);
    if(l.stockOnly||f.invalid||!F.lotRateKnown(LD.db.get('csLots',l.id)||l))return 'نیازمند تطبیق';
    if(l.warehouseStock)return h('div',h('b',LD.money(f.fee)),h('div.small.muted','مبنای مالی قبلی؛ نیازمند تطبیق'));
    return l.billing==='seasonal'?h('div',h('b',LD.money(f.fee)),h('div.small.muted',feeBreakdown(f))):LD.money(f.fee);
  };
  const lotPage = LD.crud({
    col: 'csLots', title: 'محموله', single: 'محموله (ورود به سردخانه)',
    steps:[{title:'مشتری و محصول',keys:['personId','code','partition','productYear','product','variety','room']},{title:'مقدار و تاریخ',keys:['cartons','weightKg','inDate','outDate']},{title:'کرایه و قرارداد',keys:['billing','basis','rate','seasonRate','seasonDailyRate','note']}],
    defaults: () => ({ inDate: LD.todayISO(), basis: 'kg', billing: 'monthly', rate: LD.state.data.settings.csDefaultRate || '' }),
    fields: () => [
      { k: 'personId', label: 'مشتری (کد — نام)', type: 'ref', ref: 'people', filter: (p) => p.role === 'customer', optLabel: (p) => (p.code ? p.code + ' — ' : '') + p.name, required: true, half: true },
      { k: 'code', label: 'شماره قرارداد', half: true, placeholder: 'شماره مرجع حسابداری' },
      { k: 'partition', label: 'کد محصول', half: true },
      { k: 'productYear', label: 'فصل کاری شمسی (مثلاً ۱۴۰۵)', type:'number', half:true },
      { k: 'product', label: 'محصول', required: true, half: true, datalist: () => PRODUCTS },
      { k: 'variety', label: 'رقم / درجه', half: true },
      { k: 'room', label: 'اتاق / سالن', type: rooms().length ? 'select' : 'text', options: () => rooms().map((r) => [r.name, r.name]), half: true },
      { k: 'cartons', label: 'تعداد کارتن/جعبه', type: 'number', half: true },
      { k: 'weightKg', label: 'وزن (کیلوگرم)', type: 'number', half: true },
      { k: 'inDate', label: 'تاریخ ورود', type: 'date', required: true, half: true },
      { k: 'outDate', label: 'تاریخ خروج', type: 'date', half: true },
      { k: 'billing', label: 'روش محاسبه کرایه', type: 'select', required: true, options: [['monthly', 'ماهانه (ماه ناقص = یک ماه کامل)'], ['daily', 'روزشمار بر مبنای نرخ ماهانه'], ['seasonal', 'دوره‌ای (۱ مهر تا آخر اسفند)، سپس روزانه']], half: true },
      { k: 'basis', label: 'مبنای کرایه', type: 'select', required: true, options: [['kg', 'هر کیلوگرم'], ['carton', 'هر کارتن'], ['fixed', 'مبلغ ثابت کل محموله']], half: true },
      { k: 'rate', label: 'نرخ ماهانه (تومان)', type: 'money', required: true, half: true, show: v=>v.billing!=='seasonal' },
      { k: 'seasonRate', label: 'نرخ کامل دوره (تومان به ازای مبنا)', type: 'money', required: true, half: true, show: v=>v.billing==='seasonal' },
      { k: 'seasonDailyRate', label: 'نرخ هر روز از اول فروردین (تومان به ازای مبنا)', type: 'money', required: true, half: true, show: v=>v.billing==='seasonal' },
      { k: 'note', label: 'یادداشت' },
    ],
    extra: (v, setField) => {
      const out = h('p.hint-box');
      const status=h('p.small.muted');
      const controls=h('div.toolbar');
      const label=h('p.small','تعرفه سالانه سیب (انتخاب صریح برای اعمال نرخ دوره)');
      const buttons=appleGrades.map(([grade,name])=>h('button.btn.sm',{type:'button',onclick:()=>{
        const t=F.appleTariff(v,grade);
        if(!t || !setField('seasonRate',t.rate)) return;
        v.appleGrade=grade;
        v.appleTariffYear=t.year;
        upd();
      }},name));
      const manual=h('button.btn.sm',{type:'button',onclick:()=>{v.appleGrade=null;v.appleTariffYear=null;upd();}},'نرخ دستی / حذف درجه');
      controls.append(...buttons,manual);
      const presets=h('div',label,controls,status);
      const updPresets=()=>{
        const year=F.appleTariffYear(v);
        presets.hidden=year===null && v.appleTariffYear==null;
        manual.hidden=v.appleTariffYear==null;
        for(let i=0;i<buttons.length;i++){
          const t=F.appleTariff(v,appleGrades[i][0]);
          const caption=appleGrades[i][1]+(t?' — '+LD.money(t.rate)+' تومان/کیلو':'');
          if(buttons[i].disabled!==!t)buttons[i].disabled=!t;
          if(buttons[i].textContent!==caption)buttons[i].textContent=caption;
        }
        status.textContent=(F.appleTariff(v,'grade1')?'فصل '+LD.faNum(year)+'؛ با انتخاب درجه، فقط نرخ دوره پر می‌شود.':'تعرفه این فصل تعریف نشده؛ از «تعرفه‌های سالانه» استفاده کنید یا نرخ را دستی وارد کنید.')+
          (gradeLabel(v)?' درجه ثبت‌شده: '+gradeLabel(v)+'؛ نرخ قرارداد قابل ویرایش است.':'')+
          (v.appleTariffYear!=null&&v.appleTariffYear!==year?' تاریخ فصل یا مبنا تغییر کرده؛ تعرفه را مجدداً انتخاب کنید یا «نرخ دستی / حذف درجه» را بزنید.':'');
      };
      const upd = () => {
        updPresets();
        if(v.stockOnly){out.textContent='این رکورد صرفاً موجودی آماری است؛ کرایه از روی گزارش خلاصه قابل محاسبه نیست.';return;}
        const f=F.lotFee(v);
        if(v.billing==='seasonal'){
          const bounds=F.seasonBounds(v.inDate);
          const period=bounds?'دوره: '+J.fmt(bounds.start)+' تا '+J.fmt(bounds.end)+'؛ روزشمار از '+J.fmt(bounds.dailyStart)+' — ':'';
          out.textContent=period+'نرخ کل دوره حتی برای ورود دیرتر یا خروج زودتر محاسبه می‌شود. '+(f.invalid?'نرخ‌ها، تاریخ و مقدار را کامل و معتبر وارد کنید.':feeBreakdown(f));
        }else out.textContent=v.inDate?`مدت: ${LD.faNum(f.days)} روز — کرایه تا ${v.outDate ? 'خروج' : 'امروز'}: ${LD.money(f.fee)} تومان`:'';
      };
      upd(); setTimeout(()=>{const modal=out.closest('.modal');modal?.addEventListener('input',upd);modal?.addEventListener('change',upd);modal?.addEventListener('click',()=>setTimeout(upd,50));},0);
      return h('div',presets,out);
    },
  });
  const exitLot = (lot) => {
    ui.form({
      title: 'خروج محموله — ' + (F.lotCode(lot) ? 'کد ' + F.lotCode(lot) + ' — ' : '') + lot.product + ' (' + F.personName(lot.personId) + ')',
      fields: [
        { k: 'outDate', label: 'تاریخ خروج', type: 'date', required: true, def: LD.todayISO, half: true },
        { k: 'cartons', label: 'تعداد کارتن خارج‌شده', type: 'number', half: true },
        { k: 'weightKg', label: 'وزن خارج‌شده (کیلوگرم)', type: 'number', half: true },
      ],
      value: { cartons: lot.cartons, weightKg: lot.weightKg },
      extra: () => {const y=Number(lot.productYear||lot.importSeason||F.seasonBounds(lot.inDate)?.year),r=LD.coldstore?.accounts(y).rows.find(r=>r.code===LD.coldstore.code(lot.partition));return h('div',r?.serviceAlert?h('p.warn','هشدار: خدمات جانبی این کد باید قبل از خروج تسویه شود یا رسیدگی گردد.'):null,h('p.muted.small','اگر کمتر از کل محموله را خارج کنید، محموله به دو قسمت تقسیم می‌شود.'));},
      onSave: (v) => {
        const error = F.exitLot(lot.id, v);
        if (error) { LD.toast(error, 'warn'); return false; }
        LD.toast('خروج ثبت شد'); LD.router.refresh();
      },
    });
  };
  const receivePayment = (personId, amount) => {
    const cat = LD.db.list('categories').find((c) => c.unitId === 'coldstore' && c.name === 'کرایه نگهداری');
    LD.pages.transactions.edit({ type: 'income', unitId: 'coldstore', categoryId: cat && cat.id, personId, amount, desc: 'دریافت کرایه نگهداری — ' + F.personName(personId) });
  };

  const openLot = l => {
    const original=LD.db.get('csLots',l?.id)||l;
    l=F.physicalLot(original);
    if(!l?.importMovements?.length)return lotPage.edit(original);
    const closed=!!l.outDate&&l.outDate<=LD.todayISO(),remaining=closed?0:Number(l.weightKg)||0;
    const body=h('div',h('p',F.personName(l.personId)+' — '+productLabel(l)),
      h('p.small.muted','قرارداد '+LD.faNum(l.code)+'، کد محصول '+LD.faNum(l.partition)+' — گزارش '+J.fmt(l.reportDate)),
      h('p.small.muted',l.reportVerified?'تطبیق‌شده با کاردکس و لیست مدارک':'ورود از یک گزارش انبار'),
      h('div.kpis.sm',ui.kpi('ورودی',LD.fmt(l.inKg,3)+' کیلوگرم'),ui.kpi('خروجی',LD.fmt(l.inKg-remaining,3)+' کیلوگرم'),ui.kpi('مانده',LD.fmt(remaining,3)+' کیلوگرم')),
      ui.table({rows:l.importMovements.slice().sort((a,b)=>a.date.localeCompare(b.date)),cols:[
        {label:'مدرک',get:m=>LD.faNum(m.id)},{label:'تاریخ',get:m=>J.fmt(m.date)},{label:'نوع',get:m=>m.type},
        {label:'جعبه',num:true,get:m=>LD.fmt(m.box)},{label:'وزن (کیلوگرم)',num:true,get:m=>LD.fmt(m.kg,3)}]}),
      h('p.small.muted','گردش ثبت‌شده صرفاً آماری است؛ برای به‌روزرسانی، گزارش کامل جدید وارد کنید. مبلغ حق‌الحفاظ و پرداخت‌ها جداگانه تطبیق داده می‌شوند.'),
      original.warehouseStock?h('p.warn','اطلاعات مالی قبلی دست‌نخورده است. کرایه و مقدار ثبت‌شده مالی را با قرارداد واقعی تطبیق دهید.'):null);
    if(original.warehouseStock)body.append(h('button.btn',{onclick:()=>{m.close();lotPage.edit(original,{save:v=>F.saveRecord('csLots',v)});}},'مشاهده / ویرایش اطلاعات مالی'));
    const m=ui.modal({title:'گردش مدارک انبار',body,wide:true});
  };
  LD.pages.coldstore = {
    title: 'سردخانه',
    edit: openLot,
    tariffSettings: () => tariffSettings(),
    statement(personId) {
      const p=LD.db.get('people',personId); if(!p)return;
      const groups=F.contractAccounts().filter(g=>g.personId===personId);
      const body=h('div.print-area',h('h2.print-only','صورت‌حساب سردخانه — '+p.name),
        h('p.muted','تاریخ گزارش: '+J.fmt(LD.todayISO(),true)),accountTotals(groups),contractTable(groups),
        h('p.small.muted','برای مشاهده جزئیات و ثبت یا تخصیص دریافت، قرارداد را انتخاب کنید.'));
      ui.modal({title:'صورت‌حساب '+p.name,body,wide:true,actions:[
        h('button.btn',{onclick:()=>LD.printNode(body,'صورت‌حساب سردخانه — '+p.name)},'چاپ / PDF')]});
    },
    contractStatement(key) {
      const g=F.contractAccounts().find(x=>x.key===key); if(!g)return;
      const title='قرارداد '+LD.faNum(g.code||'بدون کد')+' — '+F.personName(g.personId);
      const money=n=>n===null?'نامشخص':LD.money(n)+' تومان';
      const kg=n=>g.weightUnknown?'نامشخص':LD.fmt(n,3)+' کیلوگرم';
      const cat=LD.db.list('categories').find(c=>c.unitId==='coldstore'&&c.type==='income'&&LD.normalize(c.name)==='کرایه نگهداری');
      const refresh=()=>{m.close();LD.router.refresh();LD.pages.coldstore.contractStatement(key);};
      const receiptTable=(rows,allocate)=>ui.table({rows,empty:'دریافتی ثبت نشده',cols:[
        {label:'تاریخ',get:t=>J.fmt(t.date)},{label:'شرح',get:t=>t.desc||'—'},
        {label:'مبلغ (تومان)',num:true,get:t=>LD.money(t.amount)},
        ...(allocate?[{label:'تخصیص',get:t=>h('button.btn.sm',{onclick:async()=>{
          if(!await ui.confirm('این دریافت قبلی به همین قرارداد تعلق دارد؟ مبلغ و حساب بانکی تغییر نمی‌کند.','تخصیص دریافت',false))return;
          const err=F.assignColdstoreReceipt(t.id,t.src,key); if(err)LD.toast(err,'warn');else refresh();
        }},'تخصیص به قرارداد')}]:[])]});
      const body=h('div.print-area',h('h2.print-only',title),
        h('p.muted','فصل '+LD.faNum(g.year)+'–'+LD.faNum(g.year+1)+' · تاریخ '+J.fmt(LD.todayISO())),
        h('div.kpis.sm',ui.kpi('وزن اولیه',kg(g.initial)),ui.kpi('خروج',kg(g.released)),ui.kpi('مانده',kg(g.remaining)),
          ui.kpi('حق‌الحفاظ کامل',money(g.fee)),ui.kpi('دریافت تخصیص‌یافته',money(g.paid)),ui.kpi('مانده قابل مطالبه',money(g.accountBalance))),
        g.alert?h('p.warn','بیش از نصف وزن اولیه خارج شده است؛ پیگیری حق‌الحفاظ ضروری است.'):null,
        g.quote?h('p.warn','برآورد تعرفه دوره: '+money(g.quote.amount)+'؛ تا تأیید قرارداد واقعی، در مطالبات منظور نمی‌شود.'):null,
        g.fee===null?h('p.muted','مبلغ نامشخص است؛ نرخ یا درجه را بررسی و مبلغ واقعی قرارداد را تطبیق دهید. پس از پایان اسفند نرخ روزانه جداگانه لازم است.'):null,
        h('h4','جزئیات کدهای محصول'),
        ui.table({rows:g.lots,cols:[
          {label:'کد محصول',get:l=>LD.faNum(l.partition||'—')},{label:'محصول',get:l=>productLabel(l)},
          {label:'درجه',get:l=>{const grade=F.appleGradeForLot(l);return h('div',grade?appleGrades.find(x=>x[0]===grade)[1]:'نامشخص',
            F.isAppleProduct(F.physicalLot(l).product)&&!grade?h('button.btn.sm',{onclick:()=>ui.form({title:'تطبیق درجه سیب',fields:[{k:'grade',label:'درجه مطابق قرارداد',type:'select',options:appleGrades,required:true}],value:{grade:''},onSave:v=>{const err=F.setContractGrade(l.id,v.grade);if(err){LD.toast(err,'warn');return false;}refresh();}})},'ثبت درجه'):null);}},
          {label:'وزن اولیه',num:true,get:l=>LD.fmt(F.physicalLot(l).inKg??l.weightKg,3)},
          {label:'نرخ دوره پیشنهادی',num:true,get:l=>g.quote?.lines.find(x=>x.id===l.id)?LD.money(g.quote.lines.find(x=>x.id===l.id).rate):'—'}]}),
        h('h4','دریافت‌های این قرارداد'),receiptTable(g.receipts,false),
        g.unmatched.length?h('div',h('h4','دریافت‌های مشتری بدون تخصیص معتبر'),h('p.warn','پیش از مطالبه مجدد، دریافت‌های زیر را تطبیق دهید.'),receiptTable(g.unmatched,true)):null);
      const m=ui.modal({title,body,wide:true,actions:[
        h('button.btn',{onclick:()=>LD.printNode(body,title)},'چاپ / PDF'),
        g.needsFee&&!g.weightUnknown?h('button.btn',{onclick:()=>{m.close();LD.openCollectionFeeReview(g);}},'تطبیق مبلغ کامل'):null,
        cat?h('button.btn.primary',{onclick:()=>{m.close();LD.pages.transactions.edit({type:'income',unitId:'coldstore',categoryId:cat.id,personId:g.personId,csContractKey:g.key,amount:g.accountBalance>0?g.accountBalance:'',desc:'دریافت کرایه نگهداری — '+title});}},'ثبت دریافت'):null]});
    },
    render(el) {
      const snapshot=LD.state.data.settings.csAccountingSnapshot;
      const reportOnly=!!LD.coldstore?.sourceMode();
      const requestedTab=sessionStorage.getItem('ld.cstab') || (LD.coldstoreUI?'codes':snapshot?'accounting':'stock');
      const tab=reportOnly&&!['codes','reservations','growers','accounting'].includes(requestedTab)?'codes':requestedTab;
      const lots = LD.db.list('csLots'), active = F.activeLots();
      const separate=lots.filter(l=>l.warehouseStock);
      const accounts=F.contractAccounts(), totals=F.contractTotals(accounts);
      const t = J.toJalali(LD.todayISO()), [mf, mt] = J.monthRange(t.jy, t.jm);
      const p = F.pnl({ from: mf, to: mt, unitId: 'coldstore' });
      el.append(
        h('div.toolbar.coldstore-toolbar', h('div.seg', [...(LD.coldstoreUI?[['codes','کدهای محصول'],['reservations','رزرو ظرفیت'],['growers','پرونده باغداران']]:[]),['stock', 'موجودی فعلی'], ['all', 'همه محموله‌ها'], ['contracts','صورت‌حساب قراردادها'], ['accounting','مطالبات حسابداری'], ['customers', 'مشتریان و مطالبات']].filter(([k])=>!reportOnly||['codes','reservations','growers','accounting'].includes(k)).map(([k, l]) => h('button' + (tab === k ? '.on' : ''), { onclick: () => { sessionStorage.setItem('ld.cstab', k); LD.router.refresh(); } }, l))),
          h('span.spacer'), h('button.btn', { onclick: importAccounting }, 'تطبیق دریافت و انبار'), !reportOnly?h('button.btn', { onclick: importReport }, ui.icon('list', 16), ' ورود آمار نرم‌افزار سردخانه'):null,
          h('button.btn', { onclick: () => roomSettings() }, 'اتاق‌ها و نرخ پیش‌فرض'),
          h('button.btn', { onclick: () => tariffSettings() }, 'تعرفه‌های سالانه'),
          h('button.btn', { onclick: () => LD.pages.people.edit({ role: 'customer' }) }, '+ مشتری'),
          !reportOnly?h('button.btn.primary', { onclick: () => lotPage.edit() }, ui.icon('plus', 16), ' ورود محموله'):null),
        reportOnly?h('div.hint-box','مرجع عملیاتی فصل جاری: گزارش حسابداری. دفتر داخلی قدیمی محفوظ و غیرفعال است. ',h('button.btn.sm',{onclick:()=>LD.router.go('coldstore-review')},'مدیریت منبع اطلاعات')):null,
        !['accounting','codes','reservations','growers'].includes(tab)&&snapshot?h('p.small.muted','دفتر داخلی داشبورد — برای مطالبات واقعی گزارش حسابداری، تب مطالبات حسابداری را باز کنید.'):null,
        !['accounting','codes','reservations','growers'].includes(tab)&&separate.length?h('p.warn',LD.faNum(separate.length)+' محموله دارای موجودی مستقل از اطلاعات مالی است؛ مطالبات قبلی بدون تغییر نگه داشته شده و باید تطبیق داده شوند.'):null,
        !['accounting','codes','reservations','growers'].includes(tab)&&lots.some(l=>F.lotFee(l).invalid)?h('p.warn','کرایه برخی محموله‌های دوره‌ای نیازمند تطبیق است و در مطالبات منظور نشده.'):null,
        !['accounting','codes','reservations','growers'].includes(tab)?h('div.kpis.sm',
          ui.kpi('محموله‌های در انبار', LD.fmt(active.length)),
          ui.kpi('وزن موجود', LD.fmt(LD.sum(active, (l) => l.weightKg) / 1000, 1) + ' تن'),
          ui.kpi('کارتن موجود', LD.fmt(LD.sum(active, (l) => l.cartons))),
          ui.kpi('مطالبات مشخص', LD.money(totals.balance, true), LD.faNum(totals.unknown)+' قرارداد نیازمند تطبیق', 'bad'),
          ui.kpi('سود سردخانه این ماه', LD.money(p.net, true), 'درآمد ' + LD.money(p.income, true), p.net >= 0 ? 'good' : 'bad')):null);

      if(!['accounting','codes','reservations','growers'].includes(tab))el.append(LD.coldstoreCollectionPanel(true));
      if(['codes','reservations','growers'].includes(tab)){el.append(LD.coldstoreUI.panel(tab));}
      else if(tab==='accounting'){el.append(accountingSnapshotPanel()||ui.card('مطالبات حسابداری',h('p','بسته آماده JSON یا سه گزارش کاردکس، مدارک انبار و لیست دریافت را برای تطبیق وارد کنید.')));}
      else if (tab === 'stock') {
        const byRoom = LD.groupBy(active, (l) => l.room || 'بدون اتاق');
        const rs = rooms();
        const roomNames = [...new Set([...rs.map((r) => r.name), ...Object.keys(byRoom)])];
        el.append(ui.card('اشغال اتاق‌ها', roomNames.length ? h('div.rooms', roomNames.map((n) => {
          const L = byRoom[n] || [], cap = (rs.find((r) => r.name === n) || {}).capacityKg, kg = LD.sum(L, (l) => l.weightKg), use = cap ? kg / cap : null;
          return h('div.room', h('div.room-top', h('b', n), h('span.small', LD.fmt(kg / 1000, 1) + ' تن' + (cap ? ' از ' + LD.fmt(cap / 1000, 1) : ''))),
            h('div.progress' + (use > 0.9 ? '.warn' : ''), h('span', { style: { width: Math.min(100, (use || 0) * 100) + '%' } })),
            h('span.small.muted', (use !== null ? LD.pct(use) + ' پر — ' : '') + LD.fmt(L.length) + ' محموله، ' + LD.fmt(LD.sum(L, (l) => l.cartons)) + ' کارتن'));
        })) : h('p.muted', 'هنوز محموله‌ای در انبار نیست. اتاق‌ها را از «اتاق‌ها و نرخ پیش‌فرض» تعریف کنید.')));
        const prodBox = h('div');
        el.append(ui.card('موجودی به تفکیک محصول (کیلوگرم)', prodBox));
        requestAnimationFrame(() => LD.chart.hbars(prodBox, { items: Object.entries(LD.groupBy(active, (l) => l.product)).map(([k, a]) => ({ label: k, value: LD.sum(a, (l) => l.weightKg) })), color: 'var(--s3)', format:(n)=>LD.fmt(n,3)+' کیلوگرم', unit:'کیلوگرم' }));
        el.append(ui.card('محموله‌های در انبار', lotTable(active)));
      } else if (tab === 'all') {
        el.append(ui.card('همه محموله‌ها', lotTable(lots.map(l=>F.physicalLot(l)).sort((a, b) => b.inDate.localeCompare(a.inDate)))));
      } else if(tab==='contracts'){
        const search=h('input.search',{type:'search',placeholder:'شماره قرارداد، مشتری یا فصل…','aria-label':'جستجوی قرارداد'});
        const result=h('div');
        const draw=()=>{const q=LD.normalize(search.value||'');const rows=accounts.filter(g=>!q||[g.code,F.personName(g.personId),String(g.year)].some(v=>LD.normalize(v).includes(q)));result.replaceChildren(accountTotals(rows),contractTable(rows));};
        search.addEventListener('input',draw);draw();
        el.append(ui.card('صورت‌حساب قراردادها',h('div',search,result)));
      } else {
        const custs = LD.db.list('people').filter((x) => x.role === 'customer');
        el.append(ui.card('مشتریان', ui.table({ rows: custs.map((c) => Object.assign({ c }, F.contractTotals(accounts.filter(g=>g.personId===c.id)))).sort((a, b) => b.balance - a.balance), onRow: (r) => LD.pages.coldstore.statement(r.c.id), empty: 'مشتری‌ای ثبت نشده', cols: [
          { label: 'کد', get: (r) => r.c.code || '—' }, { label: 'مشتری', get: (r) => r.c.name }, { label: 'تلفن', get: (r) => r.c.phone ? LD.faNum(r.c.phone) : '—' },
          { label: 'محموله فعال', num: true, get: (r) => LD.fmt(active.filter(l=>l.personId===r.c.id).length) },
          { label: 'کرایه مشخص', num: true, get: (r) => LD.money(r.fees) }, { label: 'پرداختی', num: true, get: (r) => LD.money(r.paid) },
          { label: 'مانده', num: true, get: (r) => h('span.amt.' + (r.balance > 0 ? 'neg' : 'pos'), LD.money(r.balance)+(r.unknown?' + نیازمند تطبیق':'') ) },
        ] })));
      }
    },
  };
  const accountTotals=groups=>{
    const t=F.contractTotals(groups);
    return h('div.kpis.sm',ui.kpi('کرایه مشخص',LD.money(t.fees)),ui.kpi('دریافت تخصیص‌یافته',LD.money(t.paid)),
      ui.kpi('مطالبات مشخص',LD.money(t.balance)),ui.kpi('قرارداد نیازمند تطبیق',LD.faNum(t.unknown)),
      ui.kpi('دریافت بدون تخصیص',LD.money(t.unallocated)));
  };
  const contractTable=rows=>ui.table({rows,onRow:g=>LD.pages.coldstore.contractStatement(g.key),empty:'قراردادی یافت نشد',cols:[
    {label:'قرارداد',get:g=>LD.collectionCode(g.code,g.alert,g.accountBalance===null)},{label:'مشتری',get:g=>F.personName(g.personId)},
    {label:'فصل',get:g=>LD.faNum(g.year)},
    ...[['initial','وزن اولیه'],['released','خروج'],['remaining','مانده (کیلو)']].map(([k,label])=>({label,num:true,get:g=>g.weightUnknown?'نامشخص':LD.fmt(g[k],3)})),
    {label:'حق‌الحفاظ',num:true,get:g=>g.fee===null?(g.quote?'برآورد '+LD.money(g.quote.amount):'نامشخص'):LD.money(g.fee)},
    {label:'دریافت',num:true,get:g=>LD.money(g.paid)},
    {label:'مطالبه (تومان)',num:true,get:g=>g.accountBalance===null?'نیازمند تطبیق':LD.money(g.accountBalance)},
    {label:'وضعیت',get:g=>g.alert?ui.badge('پیگیری دریافت','bad'):g.review?ui.badge('نیازمند تطبیق','warn'):ui.badge('ثبت‌شده')} ]});
  const lotTable = (rows) => ui.table({ rows, onRow: openLot, empty: 'محموله‌ای نیست', cols: [
    { label: 'کد', get: (l) => F.lotCode(l) || '—' },
    { label: 'مشتری', get: (l) => F.personName(l.personId) },
    { label: 'محصول', get: (l) => productLabel(l) },
    { label: 'اتاق / پارتیشن', get: (l) => [l.room, l.partition && 'پ ' + l.partition].filter(Boolean).join(' · ') || '—' },
    { label: 'مقدار', get: (l) => [l.cartons ? LD.fmt(l.cartons) + ' کارتن' : '', l.weightKg ? LD.fmt(l.weightKg) + ' kg' : ''].filter(Boolean).join(' / ') || '—' },
    { label: 'ورود', get: (l) => J.fmt(l.inDate) },
    { label: 'روز', num: true, get: (l) => LD.fmt(F.lotFee(LD.db.get('csLots',l.id)||l).days) },
    { label: 'کرایه', num: true, get: feeCell },
    { label: '', get: (l) => l.warehouseStock ? ui.badge('موجودی گزارش؛ تطبیق مالی','warn') : l.stockOnly ? ui.badge('صرفاً آماری') : l.outDate ? ui.badge('خارج شد ' + J.fmt(l.outDate)) : h('button.btn.sm', { onclick: (e) => { e.stopPropagation(); exitLot(l); } }, 'خروج') },
  ] });
  /* ورود «گزارش خلاصه وضعیت قراردادها» نرم‌افزار سردخانه (خروجی Excel XML)؛ با هر بار ورود، محموله‌ها هم‌گام می‌شوند */
  function reportRows(xml) {
    if (typeof xml!=='string'||xml.length>20_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('ساختار یا حجم فایل XML نامعتبر است');
    const decode=s=>s.replace(/<[^>]+>/g,'').replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,m=>{
      const named={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};
      if(named[m])return named[m];
      if(m.startsWith('&#')) {const n=m[2].toLowerCase()==='x'?parseInt(m.slice(3,-1),16):Number(m.slice(2,-1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}
      return m;
    }).trim();
    return xml.split(/<Row[\s>]/).slice(1).map(r=>[...r.matchAll(/<Data[^>]*>([\s\S]*?)<\/Data>/g)].map(m=>decode(m[1])));
  }
  function reportDate(xml) {
    const dates=[...LD.enNum(xml).matchAll(/تاریخ تهیه\s*:\s*(\d{2,4}\/\d{1,2}\/\d{1,2})/g)].map(m=>J.parse(m[1]));
    if(!dates.length||dates.some(d=>!d||d!==dates[0])) throw new Error('تاریخ گزارش معتبر یا یکسان نیست');
    return dates[0];
  }
  // Independent operational snapshot: never posts amounts to wallets or the general ledger.
  function parseReceiptReport(xml) {
    const raw=reportRows(xml), date=reportDate(xml);
    const header=['مبلغ چک','مبلغ نقد','توضیحات','بابت','نوع','سفارش','مشتری','تاریخ','شماره'];
    if(!raw.some(c=>c.length===9&&c.every((x,i)=>LD.normalize(x)===header[i])))throw new Error('قالب لیست دریافت معتبر نیست');
    const range=raw.flat().map(LD.normalize).map(s=>s.match(/لیست دریافت و پرداخت ها از تاریخ (\d{4}\/\d{1,2}\/\d{1,2}) تا تاریخ (\d{4}\/\d{1,2}\/\d{1,2})/)).filter(Boolean);
    if(range.length!==1)throw new Error('بازه گزارش دریافت مشخص نیست');
    const from=J.parse(range[0][1]),to=J.parse(range[0][2]);
    if(!from||!to||from>date||date>to)throw new Error('بازه دریافت نامعتبر است');
    const rows=[],ids=new Set();let cash=0,cheque=0;
    for(const c of raw){
      if(c.length!==9||!/^\d+$/.test(LD.enNum(c[8])))continue;
      const id=LD.enNum(c[8]),when=J.parse(c[7]),name=LD.normalize(c[6]),kind=LD.normalize(c[4]),reason=LD.normalize(c[3]),desc=LD.normalize(c[2]);
      const a=LD.strictNum(c[1]),b=LD.strictNum(c[0]);
      if(ids.has(id)||!when||when<from||when>date||!name||!F.whole(a)||!F.whole(b)||a===null||b===null||!['دریافت','پرداخت'].includes(kind))throw new Error('ردیف دریافت نامعتبر یا تکراری: '+id);
      ids.add(id);
      if(kind!=='دریافت')throw new Error('گزارش دارای پرداخت است؛ برای این ورود فقط گزارش دریافت‌ها را انتخاب کنید');
      cash+=a;cheque+=b;if(!Number.isSafeInteger(cash)||!Number.isSafeInteger(cheque))throw new Error('جمع دریافتی خارج از محدوده معتبر است');
      rows.push({id,date:when,name,reason,desc,cash:a,cheque:b});
    }
    const foot=raw.filter(c=>c.length>=3&&LD.normalize(c[2])==='جمع دریافتی');
    if(!rows.length||foot.length!==1||LD.strictNum(foot[0][1])!==cash||LD.strictNum(foot[0][0])!==cheque)throw new Error('جمع گزارش دریافت با سندها مطابق نیست');
    return {date,from,to,rows,cash,cheque};
  }
  function reconcileAccounting(stock,receipts,options) {
    if(!stock.verified||stock.date<receipts.date||stock.date>LD.todayISO()||receipts.date>LD.todayISO())throw new Error('دو گزارش تطبیق‌یافته انبار جدیدتر یا هم‌تاریخ با گزارش دریافت لازم است');
    const year=F.seasonBounds(stock.date).year,start=J.toISO(year,7,1);
    if(receipts.from>start)throw new Error('گزارش دریافت باید از ابتدای فصل یا پیش از آن باشد');
    const {unit,grade1,grade2,grape,dateRate,generic,early,partition}=options;
    if(!['rial','toman'].includes(unit)||!['unknown','grade1'].includes(generic)||!['yes','no'].includes(early)||!['yes','no'].includes(partition)||![grade1,grade2,grape,dateRate].every(x=>x!==''&&x!=null&&F.whole(x)))throw new Error('واحد و تعرفه‌های معتبر را وارد کنید');
    const divisor=unit==='rial'?10:1,groups=new Map(),pending=[];
    for(const r of stock.rows){
      const g=groups.get(r.contract)||{code:r.contract,name:r.name,product:r.product,parts:[],initial:0,released:0,remaining:0,early:0,receipts:[]};
      if(g.product!==r.product)g.mixedProducts=true;
      g.parts.push(r.partition);g.initial+=r.kgIn;g.released+=r.kgOut;g.remaining+=r.kgLeft;
      g.early+=LD.sum(r.movements.filter(m=>m.type==='ورود'&&m.date<start),m=>m.kg);
      groups.set(r.contract,g);
    }
    for(const r of receipts.rows){
      if(r.cash%divisor||r.cheque%divisor)throw new Error('تبدیل ریال به تومان نیازمند بررسی مبلغ است');
      const hints=[...r.desc.matchAll(/کد\s*(\d+)/g)].map(x=>x[1]);
      const candidates=[...groups.values()].filter(g=>g.name===r.name);
      const matched=candidates.filter(g=>!hints.length||hints.every(code=>g.code===code||(partition==='yes'&&g.parts.includes(code))));
      const row={...r,amount:r.cash/divisor,chequeAmount:r.cheque/divisor,hints};
      if(r.reason!=='حق الحفاظ'||r.cheque||matched.length!==1){pending.push({...row,candidates:candidates.map(g=>g.code),reasonReview:r.cheque?'وصول چک نیازمند تأیید':r.reason!=='حق الحفاظ'?'دریافت غیر حق‌الحفاظ':'قرارداد نامشخص'});continue;}
      matched[0].receipts.push(row);
    }
    const rows=[...groups.values()].map(g=>{
      const product=LD.normalize(g.product);
      let rate=null,grade='';
      if(F.isAppleProduct(product)){
        if(/درجه\s*2(?:$|\s)/.test(product)){rate=Number(grade2);grade='درجه ۲';}
        else if(/درجه\s*1(?:$|\s)/.test(product)||generic==='grade1'){rate=Number(grade1);grade='درجه ۱';}
      }else if(/^انگور(?:$|\s)/.test(product))rate=Number(grape);
      else if(/^خرما(?:$|\s)/.test(product))rate=Number(dateRate);
      const fee=!g.mixedProducts&&rate>0&&(!g.early||early==='yes')&&stock.date<=F.seasonBounds(stock.date).end?Math.round(g.initial*rate):null;
      if(fee!==null&&!Number.isSafeInteger(fee))throw new Error('مبلغ قرارداد خارج از محدوده معتبر است');
      const paid=LD.sum(g.receipts,r=>r.amount), uncertain=pending.some(r=>r.candidates.includes(g.code));
      const balance=fee===null||uncertain?null:Math.max(0,fee-paid);
      return {...g,grade,rate,fee,paid,balance,overpaid:fee===null?null:Math.max(0,paid-fee),ratio:g.initial?g.released/g.initial:0,alert:g.initial>0&&g.released>g.initial/2&&(balance===null||balance>0)};
    }).sort((a,b)=>Number(a.code)-Number(b.code));
    const productCodes=LD.coldstore?.reconcileCodes(stock,receipts,options,year);
    return {version:1,...(productCodes?{productCodes}:{}),year,stockDate:stock.date,receiptDate:receipts.date,receiptFrom:receipts.from,options:{unit,grade1:Number(grade1),grade2:Number(grade2),grape:Number(grape),dateRate:Number(dateRate),generic,early,partition},rows,pending,sourceReceipts:receipts.rows,documents:stock.documents.size};
  }
  function saveAccountingSnapshot(snapshot){
    const old=LD.state.data.settings.csAccountingSnapshot;
    if(old&&old.year!==snapshot.year){
      if(!LD.coldstore||snapshot.year<old.year)throw new Error('فصل قدیمی را روی گزارش جاری ثبت نکنید');
      LD.db.setSettings({[LD.coldstore.field('snapshot',old.year)]:old,csAccountingSnapshot:snapshot});return;
    }
    if(old&&(old.stockDate>snapshot.stockDate||old.receiptDate>snapshot.receiptDate||old.receiptFrom<snapshot.receiptFrom||old.sourceReceipts.some(r=>!snapshot.sourceReceipts.some(n=>JSON.stringify(r)===JSON.stringify(n)))))throw new Error('گزارش جدید فصل متفاوت یا فاقد اطلاعات قبلی است؛ ابتدا نیازمند تطبیق دستی');
    if(old?.productCodes&&snapshot.productCodes){
      const next=new Map(snapshot.productCodes.rows.flatMap(g=>g.movements.map(m=>[JSON.stringify([m.type,m.id,m.contract,m.partition]),JSON.stringify(m)])));
      if(old.productCodes.rows.some(g=>g.movements.some(m=>next.get(JSON.stringify([m.type,m.id,m.contract,m.partition]))!==JSON.stringify(m))))throw new Error('مدارک پیشین در گزارش جدید تغییر کرده یا حذف شده‌اند؛ نیازمند تطبیق دستی');
    }
    if(JSON.stringify(old)!==JSON.stringify(snapshot))LD.db.setSettings({csAccountingSnapshot:snapshot});
  }
  function accountingSnapshotPanel(compact=false){
    const s=LD.state.data.settings.csAccountingSnapshot;
    if(!s)return null;
    const due=s.rows.filter(r=>r.alert),priority=(a,b)=>Number(!!b.alert)-Number(!!a.alert)||(b.balance??0)-(a.balance??0)||Number(a.code)-Number(b.code),sum=(rows,k)=>LD.sum(rows,r=>r[k]??0),money=n=>n===null?'نیازمند رسیدگی':LD.money(n);
    const details=r=>ui.modal({title:'قرارداد '+LD.faNum(r.code)+' — '+r.name,wide:true,body:h('div',
      h('p.muted','مبنای گزارش انبار '+J.fmt(s.stockDate)+'، دریافتی '+J.fmt(s.receiptDate)),
      h('div.kpis.sm',ui.kpi('ورود (کیلو)',LD.fmt(r.initial)),ui.kpi('خروج (کیلو)',LD.fmt(r.released)),ui.kpi('مانده (کیلو)',LD.fmt(r.remaining)),ui.kpi('حق‌الحفاظ',money(r.fee)),ui.kpi('دریافت',money(r.paid)),ui.kpi('مانده مطالبه',money(r.balance)),ui.kpi('مازاد دریافت',money(r.overpaid))),
      h('p',r.product+' '+r.grade+' · پارتیشن '+r.parts.map(LD.faNum).join('، ')),
      ui.table({rows:r.receipts,empty:'در گزارش دریافت تا تاریخ فوق ثبت نشده',cols:[{label:'شماره',get:x=>LD.faNum(x.id)},{label:'تاریخ',get:x=>J.fmt(x.date)},{label:'شرح',get:x=>x.desc},{label:'تومان',num:true,get:x=>LD.money(x.amount)}]}))});
    const table=rows=>ui.table({rows,onRow:details,empty:'موردی یافت نشد',cols:[
      {label:'قرارداد',get:r=>LD.collectionCode(r.code,r.alert,r.balance===null)},{label:'مشتری',get:r=>r.name},{label:'خروج',get:r=>LD.fmt(r.ratio*100,1)+'٪'},
      ...(!compact?[{label:'وزن اولیه (کیلو)',num:true,get:r=>LD.fmt(r.initial)},{label:'خروج (کیلو)',num:true,get:r=>LD.fmt(r.released)}]:[]),{label:'مانده وزن (کیلو)',num:true,get:r=>LD.fmt(r.remaining)},{label:'حق‌الحفاظ',num:true,get:r=>money(r.fee)},{label:'دریافت',num:true,get:r=>money(r.paid)},{label:'مطالبه',num:true,get:r=>money(r.balance)}]});
    const body=h('div',h('p.warn','مبنای پیگیری: گزارش تطبیق‌یافته نرم‌افزار حسابداری — موجودی '+J.fmt(s.stockDate)+'، دریافت تا '+J.fmt(s.receiptDate)+'؛ با دفتر مالی داشبورد جمع نمی‌شود. برای دریافت جدید گزارش تازه وارد کنید.'),
      h('div.kpis.sm',ui.kpi('قرارداد',LD.fmt(s.rows.length)),ui.kpi('موجودی واقعی (کیلو)',LD.fmt(sum(s.rows,'remaining'))),ui.kpi('دریافت‌های گزارش',LD.fmt(s.sourceReceipts?.length??0)),ui.kpi('مانده کل قراردادها',LD.money(sum(s.rows,'balance'))),ui.kpi('دریافت تخصیص‌یافته',LD.money(sum(s.rows,'paid'))),ui.kpi('مازاد دریافت',LD.money(sum(s.rows,'overpaid'))),ui.kpi('هشدار خروج بیش از نصف',LD.fmt(due.length)),ui.kpi('مطالبات هشدارها',LD.money(sum(due,'balance'))),ui.kpi('نیازمند رسیدگی',LD.fmt(s.rows.filter(r=>r.balance===null).length+s.pending.length))));
    body.append(h('p.small.muted','کد قرمز: خروج بیش از نصف وزن اولیه و حق‌الحفاظ تسویه‌نشده یا نیازمند تطبیق.'));
    if(compact)body.append(table(due.slice().sort(priority)),h('a.link',{href:'#/coldstore',onclick:()=>sessionStorage.setItem('ld.cstab','accounting')},'همه قراردادهای حسابداری'));
    else{
      const input=h('input.search',{type:'search','aria-label':'جستجوی قراردادهای حسابداری',placeholder:'نام مشتری یا شماره قرارداد…'}),out=h('div');
      let filter='all';
      const buttons=[['all','همه قراردادها'],['urgent','پیگیری فوری'],['settled','تسویه‌شده'],['review','نیازمند تطبیق']].map(([key,label])=>h('button'+(key===filter?'.on':''),{type:'button','aria-pressed':String(key===filter),onclick:()=>{filter=key;buttons.forEach((b,i)=>{const selected=['all','urgent','settled','review'][i]===key;b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected));});draw();}},label));
      const draw=()=>{const q=LD.normalize(input.value||'');out.replaceChildren(table(s.rows.filter(r=>(!q||r.code.includes(q)||LD.normalize(r.name).includes(q))&&(filter==='all'||filter==='urgent'&&r.alert||filter==='settled'&&r.balance===0||filter==='review'&&r.balance===null)).slice().sort(priority)));};
      input.addEventListener('input',draw);draw();body.append(h('div.seg',buttons),input,out);
      if(s.pending.length)body.append(h('h4','دریافت‌های نیازمند رسیدگی'),ui.table({rows:s.pending,cols:[{label:'شماره رسید',get:r=>LD.faNum(r.id)},{label:'مشتری',get:r=>r.name},{label:'مبلغ',get:r=>LD.money(r.amount+r.chequeAmount)},{label:'علت',get:r=>r.reasonReview}]}));
    }
    return ui.card(compact?'هشدار مطالبات بر اساس گزارش حسابداری':'صورت‌حساب تطبیق‌یافته حسابداری',body);
  }
  LD.accountingSnapshotPanel=accountingSnapshotPanel;
  const importAccounting=()=>{
    const input=h('input',{type:'file',accept:'.xml,.xls,.json',multiple:true,style:{display:'none'}});
    input.addEventListener('change',async()=>{
      const files=[...input.files];input.remove();
      try{
        let xml,preset={};
        if(files.length===1&&/\.json$/i.test(files[0].name)){
          if(files[0].size>45_000_000)throw new Error('حجم بسته نامعتبر است');
          const pack=JSON.parse(await files[0].text());
          if(pack.format!=='coldstore-accounting-v1'||!Array.isArray(pack.warehouseReports)||pack.warehouseReports.length!==2||typeof pack.receiptReport!=='string')throw new Error('بسته تطبیق نامعتبر است');
          xml=[...pack.warehouseReports,pack.receiptReport];
          for(const k of ['unit','grade1','grade2','grape','dateRate','generic','early','partition'])if(['string','number'].includes(typeof pack.options?.[k]))preset[k]=pack.options[k];
        }else{
          if(files.length!==3)throw new Error('کاردکس، لیست مدارک و لیست دریافت یا بسته آماده JSON را انتخاب کنید');
          xml=await Promise.all(files.map(f=>f.text()));
        }
        const receipts=xml.filter(x=>typeof x==='string'&&x.includes('لیست دریافت و پرداخت ها'));
        if(receipts.length!==1)throw new Error('یک فایل لیست دریافت لازم است');
        const stock=reconcileReports(xml.filter(x=>x!==receipts[0]).map(parseReport)),pay=parseReceiptReport(receipts[0]);
        const old={...(LD.state.data.settings.csAccountingSnapshot?.options||{}),...preset},tariff=(LD.state.data.settings.csAppleTariffs||[]).find(x=>x.year===F.seasonBounds(stock.date).year);
        ui.form({title:'تطبیق حسابداری — پیش‌نمایش و تعرفه‌ها',value:{...old,grade1:old.grade1??tariff?.grade1??'',grade2:old.grade2??tariff?.grade2??''},fields:[
          {k:'unit',label:'واحد فایل دریافت',type:'select',required:true,options:[['rial','ریال'],['toman','تومان']]},
          ...[['grade1','سیب درجه ۱'],['grade2','سیب درجه ۲'],['grape','انگور'],['dateRate','خرما']].map(([k,label])=>({k,label:label+' (تومان/کیلو؛ صفر = نامشخص)',type:'money',required:true})),
          {k:'generic',label:'سیب بدون درجه',type:'select',required:true,options:[['unknown','نیازمند رسیدگی'],['grade1','درجه ۱']]},
          {k:'early',label:'ورود قبل از مهر',type:'select',required:true,options:[['no','نیازمند رسیدگی'],['yes','کل وزن مشمول دوره']]},
          {k:'partition',label:'تطبیق کد محصول با نام مشتری',type:'select',required:true,options:[['no','فقط شماره قرارداد'],['yes','تطبیق یکتا با کد محصول']]},
        ],extra:()=>h('p.muted','هیچ تراکنش بانکی ایجاد نمی‌شود. گزارش مستقلی برای کنترل مطالبات ذخیره خواهد شد.'),
        onSave:async v=>{
          try{
            const s=reconcileAccounting(stock,pay,v);
            const message=LD.fmt(s.rows.length)+' قرارداد، '+LD.fmt(s.sourceReceipts.length)+' دریافت؛ دریافت تخصیص‌یافته '+LD.money(LD.sum(s.rows,r=>r.paid))+' تومان؛ '+LD.fmt(s.pending.length)+' دریافت نیازمند رسیدگی. آیا ثبت شود؟';
            if(!await ui.confirm(message,'ثبت گزارش حسابداری',false))return false;
            await LD.backups.createManual();
            saveAccountingSnapshot(s);await LD.checkpoint();sessionStorage.setItem('ld.cstab',LD.coldstoreUI?'codes':'accounting');LD.router.refresh();LD.toast('گزارش تطبیق حسابداری در این دستگاه ذخیره شد؛ وضعیت همگام‌سازی را بررسی کنید');
          }catch(e){LD.toast(e.message,'warn');return false;}
        }});
      }catch(e){LD.toast(e.message,'warn');}
    });document.body.append(input);input.click();
  };
  function parseReport(xml) {
    const raw=reportRows(xml), date=reportDate(xml);
    const kind=raw.some(c=>c.includes('گزارش کاردکس مقداری انبار'))?'cardex':raw.some(c=>c.includes('گزارش لیست مدارک انبار'))?'documents':'summary';
    if(kind!=='summary') return parseMovements(raw,date,kind);
    const rows = [];
    for (const c of raw) {
      // ستون‌ها: جعبه مانده، تناژ مانده، جعبه خروجی، تناژ خروجی، جعبه ورودی، تناژ ورودی، پارتیشن، مشتری، شماره قرارداد
      if (c.length !== 9 || !/^\d+$/.test(LD.enNum(c[8])) || !c[7] || /^\d/.test(c[7])) continue;
      const n = (i) => LD.strictNum(c[i]);
      rows.push({ boxLeft: n(0), kgLeft: n(1), boxOut: n(2), kgOut: n(3), boxIn: n(4), kgIn: n(5), partition: LD.enNum(c[6]), name: LD.normalize(c[7]), contract: LD.enNum(c[8]) });
    }
    if (!rows.length) throw new Error('ردیف قراردادی در این فایل پیدا نشد؛ خروجی Excel (XML) خلاصه قراردادها، کاردکس یا مدارک انبار را انتخاب کنید');
    return { date, rows, kind };
  }
  function parseMovements(raw,date,kind) {
    const card=kind==='cardex', cols=card?{type:11,id:12,contract:7,part:2,name:10,product:9,date:8,box:3,kg:4}:{type:14,id:15,contract:10,part:4,name:13,product:12,date:11,box:3,kg:5};
    const header=card?['موجودی جعبه','وزن موجودی','پارتیشن','تعداد جعبه','وزن خالص','پربار','خالی بار','شماره قرارداد','تاریخ','کالا','مشتری','نوع','شماره مدرک']:['هزینه پربار','هزینه خالی بار','سالن','تعداد سبد','پارتیشن','وزن خالص','پربار','خالی بار','راننده','ماشین','قرارداد','تاریخ','کالا','مشتری','نوع','مدرک'];
    if(!raw.some(c=>c.length===header.length&&c.every((x,i)=>LD.normalize(x)===header[i]))) throw new Error('ستون‌های گزارش انبار با قالب پشتیبانی‌شده یکسان نیست');
    const groups=new Map(), contracts=new Map(), documents=new Map();
    const totals={boxIn:0,kgIn:0,boxOut:0,kgOut:0};
    const eq=(a,b)=>Math.abs(a-b)<=0.000001;
    for(const c of raw) {
      if(c.length!==header.length)continue;
      if(c.every((x,i)=>LD.normalize(x)===header[i]))continue;
      const type=LD.normalize(c[cols.type]);
      if(!['ورود','خروج'].includes(type)) {
        if(/^\d+$/.test(LD.enNum(c[cols.id])))throw new Error('نوع مدرک انبار نامعتبر است');
        continue;
      }
      const id=LD.enNum(c[cols.id]),contract=LD.enNum(c[cols.contract]),partition=LD.enNum(c[cols.part]);
      const name=LD.normalize(c[cols.name]),product=LD.normalize(c[cols.product]),when=J.parse(c[cols.date]),box=LD.strictNum(c[cols.box]),kg=LD.strictNum(c[cols.kg]);
      if(![id,contract,partition].every(x=>/^\d+$/.test(x))||!name||!product||!when||when>date||box==null||kg==null||!F.whole(box)||!F.nonnegative(kg)||(!box&&!kg))throw new Error('تاریخ یا مقدار مدرک انبار نامعتبر است');
      const key=contract+'/'+partition, docKey=JSON.stringify([type,id,contract,partition]);
      if(documents.has(docKey))throw new Error('مدرک تکراری در گزارش انبار: '+id);
      const move={id,type,contract,partition,name,product,date:when,box,kg};
      documents.set(docKey,move);
      const cg=contracts.get(contract)||{name,product,box:0,kg:0};
      if(cg.name!==name)throw new Error('نام مشتری قرارداد ناسازگار است: '+contract);
      const incoming=type==='ورود', sign=incoming?1:-1;
      cg.box+=sign*box;cg.kg+=sign*kg;contracts.set(contract,cg);
      if(card&&(!eq(cg.box,LD.strictNum(c[0]))||!eq(cg.kg,LD.strictNum(c[1]))))throw new Error('مانده تجمعی کاردکس ناسازگار است: '+contract);
      const g=groups.get(key)||{contract,partition,name,product,boxIn:0,kgIn:0,boxOut:0,kgOut:0,movements:[],rooms:new Set()};
      if(g.name!==name||g.product!==product)throw new Error('نام یا نوع محصول برای کد یکسان نیست: '+partition);
      const b=incoming?'boxIn':'boxOut',k=incoming?'kgIn':'kgOut';
      g[b]+=box;g[k]+=kg;totals[b]+=box;totals[k]+=kg;g.movements.push(move);
      if(incoming&&(!g.inDate||when<g.inDate))g.inDate=when;
      if(!incoming&&(!g.lastOut||when>g.lastOut))g.lastOut=when;
      if(!card&&c[2])g.rooms.add(LD.normalize(c[2]));
      groups.set(key,g);
    }
    if(!documents.size)throw new Error('مدرک ورود یا خروج پیدا نشد');
    const boxLeft=totals.boxIn-totals.boxOut,kgLeft=totals.kgIn-totals.kgOut;
    if(card){
      const foot=raw.filter(c=>c.length>=3&&c.slice(3).every(x=>!x)&&LD.normalize(c[2])==='جمع کل');
      if(foot.length!==1||!eq(boxLeft,LD.strictNum(foot[0][0]))||!eq(kgLeft,LD.strictNum(foot[0][1])))throw new Error('جمع کل کاردکس با مدارک سازگار نیست');
    }else{
      const foot=raw.filter(c=>c.length===12&&LD.normalize(c[1])==='مانده به جعبه'&&LD.normalize(c[3])==='مانده به کیلوگرم');
      const expected=[boxLeft,kgLeft,totals.boxOut,totals.kgOut,totals.boxIn,totals.kgIn];
      if(foot.length!==1||expected.some((v,i)=>!eq(v,LD.strictNum(foot[0][i*2]))))throw new Error('جمع کل لیست مدارک انبار ناسازگار است');
    }
    const rows=[...groups.values()].map(g=>{
      const {rooms,...r}=g;const boxLeft=r.boxIn-r.boxOut,kgLeft=r.kgIn-r.kgOut;
      if(!r.inDate||boxLeft<0||kgLeft< -0.000001)throw new Error('موجودی منفی یا ورود نامشخص: '+r.contract+'/'+r.partition);
      if(r.movements.some(m=>m.date<r.inDate))throw new Error('تاریخ خروج پیش از ورود: '+r.contract+'/'+r.partition);
      return {...r,boxLeft,kgLeft:Math.max(0,kgLeft),room:rooms.size===1?[...rooms][0]:undefined,season:F.seasonBounds(date).year};
    });
    return {date,kind,rows,documents,totals};
  }
  function reconcileReports(reports) {
    if(reports.length===1)return reports[0];
    if(reports.length!==2||!reports.some(r=>r.kind==='cardex')||!reports.some(r=>r.kind==='documents'))throw new Error('برای تطبیق، یک کاردکس و یک لیست مدارک انبار انتخاب کنید');
    const card=reports.find(r=>r.kind==='cardex'),docs=reports.find(r=>r.kind==='documents');
    if(card.date!==docs.date||card.documents.size!==docs.documents.size||[...card.documents].some(([key,m])=>JSON.stringify(m)!==JSON.stringify(docs.documents.get(key))))throw new Error('تاریخ یا جزئیات مدارک دو گزارش یکسان نیست؛ ورود متوقف شد');
    const byKey=new Map(docs.rows.map(r=>[r.contract+'/'+r.partition,r]));
    return {...card,kind:'reconciled',rows:card.rows.map(r=>({...r,room:byKey.get(r.contract+'/'+r.partition)?.room})),verified:true};
  }
  function applyReport(rep, dry) {
    const st = { people: 0, add: 0, upd: 0, out: 0, separate: 0, differences: [], unmatched: 0, reviewMissing: 0 }, made = new Map(), entries = [], seen = new Set(), matchedIds=new Set();
    const key = r => r.contract + '/' + r.partition;
    if (!F.validDate(rep.date) || rep.date > LD.todayISO()) throw new Error('تاریخ گزارش نامعتبر است');
    const all = LD.db.list('csLots'), existing = all.filter(l => l.importKey);
    for (const r of rep.rows) {
      const k = key(r);
      if (seen.has(k)) throw new Error('قرارداد/پارتیشن تکراری در گزارش: ' + k);
      seen.add(k);
      if (![r.boxLeft,r.boxOut,r.boxIn].every(n=>n != null && F.whole(n)) || ![r.kgLeft,r.kgOut,r.kgIn].every(n=>n != null && F.nonnegative(n)) || r.boxLeft+r.boxOut !== r.boxIn || Math.abs(r.kgLeft+r.kgOut-r.kgIn)>0.01) throw new Error('مقادیر ورود، خروج و مانده ناسازگار: ' + k);
      const matches = existing.filter(l=>l.importKey===k);
      const season=r.season??F.seasonBounds(rep.date).year;
      if (r.inDate && (!F.validDate(r.inDate)||r.inDate>rep.date||r.lastOut&&(!F.validDate(r.lastOut)||r.lastOut<r.inDate||r.lastOut>rep.date)))throw new Error('تاریخ مدرک نامعتبر: '+k);
      const manual=r.movements?all.filter(l=>!l.importKey&&LD.normalize(l.code)===r.contract&&(!l.partition||LD.normalize(l.partition)===r.partition)&&F.seasonBounds(l.inDate)?.year===season):[];
      if(manual.length){
        if(!rep.verified||matches.length||manual.length!==1||!manual[0].partition)throw new Error('قرارداد دستی مشابه یا مبهم وجود دارد؛ ابتدا تطبیق دهید: '+k);
        matches.push(manual[0]);
      }
      if (matches.length > 1) throw new Error('قرارداد مبهم؛ ابتدا تطبیق دستی: ' + k);
      const ex = matches[0], left = r.boxLeft > 0 || r.kgLeft > 0;
      if (ex) {
        matchedIds.add(ex.id);
        if(rep.verified&&ex.warehouseMissing?.date>rep.date)throw new Error('تاریخ گزارش قدیمی‌تر از مغایرت قبلی است: '+k);
        if(rep.verified&&ex.warehouseMissing)entries.push(['csLots',{id:ex.id,warehouseMissing:null}]);
        if (LD.normalize(F.personName(ex.personId)) !== r.name || (ex.warehouseStock?.date || ex.reportDate || ex.inDate) > rep.date || ((ex.stockOnly?ex.outDate:ex.warehouseStock?.outDate) && left) || (ex.importSeason??F.seasonBounds(ex.reportDate||ex.inDate)?.year)!==season) throw new Error('قرارداد تکراری/قدیمی یا فصل دیگر؛ تطبیق دستی: ' + k);
        if (!ex.stockOnly) {
          if(JSON.parse(F.coldstoreContractKey(ex)||'[]')[1]!==season)throw new Error('فصل قرارداد مالی نیازمند تطبیق دستی است: '+k);
          const changed=Number(ex.cartons||0)!==r.boxLeft || Number(ex.weightKg||0)!==r.kgLeft || (!ex.outDate && !left);
          if(!rep.verified||!r.movements?.length){
            if(changed||ex.warehouseStock)throw new Error('تغییر موجودی قرارداد کرایه‌دار نیازمند دو گزارش کامل و تطبیق‌شده است: '+k);
            continue;
          }
          const history=r.movements.map(({id,type,date,box,kg})=>({id,type,date,box,kg}));
          const prior=ex.warehouseStock?.movements||ex.importMovements||[];
          if(prior.some(m=>!history.some(n=>JSON.stringify(m)===JSON.stringify(n))))throw new Error('مدرک قبلی حذف یا تغییر کرده است؛ نیازمند تطبیق دستی: '+k);
          const warehouseStock={date:rep.date,season,inDate:r.inDate,outDate:left?null:r.lastOut||rep.date,kgIn:r.kgIn,boxIn:r.boxIn,kgLeft:r.kgLeft,boxLeft:r.boxLeft,product:r.product,room:r.room||ex.room||'',movements:history,verified:true};
          st.separate++;
          if(changed||ex.inDate!==r.inDate||Boolean(ex.outDate)!==!left)st.differences.push({key:k,oldKg:ex.outDate?0:Number(ex.weightKg)||0,newKg:r.kgLeft});
          if(JSON.stringify(ex.warehouseStock)!==JSON.stringify(warehouseStock)){
            st.upd++;if(!left&&!ex.warehouseStock?.outDate)st.out++;
            entries.push(['csLots',{id:ex.id,importKey:k,warehouseStock}]);
          }
          continue;
        }
        const patch = {id:ex.id, reportDate:rep.date, inCartons:r.boxIn, inKg:r.kgIn};
        if(r.movements){
          const history=r.movements.map(({id,type,date,box,kg})=>({id,type,date,box,kg}));
          if(ex.importMovements?.some(m=>!history.some(n=>JSON.stringify(m)===JSON.stringify(n))))throw new Error('مدرک قبلی حذف یا تغییر کرده است؛ نیازمند تطبیق دستی: '+k);
          Object.assign(patch,{importSeason:season,inDate:r.inDate,product:r.product,importMovements:history,reportVerified:!!rep.verified||!!(ex.reportVerified&&ex.reportDate===rep.date)});
          if(r.room)patch.room=r.room;
        }else if(ex.importMovements?.length&&(Number(ex.inKg)!==r.kgIn||Number(ex.inCartons)!==r.boxIn||(!ex.outDate&&(Number(ex.weightKg)!==r.kgLeft||Number(ex.cartons)!==r.boxLeft))))throw new Error('برای به‌روزرسانی این قرارداد از گزارش کامل مدارک استفاده کنید: '+k);
        if (left) { patch.cartons=r.boxLeft; patch.weightKg=r.kgLeft; }
        else if (!ex.outDate || r.lastOut && ex.outDate!==r.lastOut) { patch.outDate=r.lastOut||rep.date; if(!ex.outDate)st.out++; }
        if(Object.entries(patch).some(([k,v])=>JSON.stringify(ex[k])!==JSON.stringify(v))){
          if(left||ex.outDate)st.upd++;
          entries.push(['csLots',patch]);
        }
        continue;
      }
      if (!left && !r.kgIn && !r.boxIn) continue;
      let pid = made.get(r.name);
      if (!pid) {
        const people = LD.db.list('people').filter(p=>LD.normalize(p.name)===r.name);
        if (people.length > 1) throw new Error('نام مشتری تکراری؛ ابتدا تطبیق دستی: '+r.name);
        pid = people[0]?.id;
        if (!pid) { pid=LD.uid(); st.people++; entries.push(['people',{id:pid,name:r.name,role:'customer',code:r.contract}]); }
        made.set(r.name,pid);
      }
      st.add++;
      entries.push(['csLots',{ personId:pid, code:r.contract, partition:r.partition, cartons:left?r.boxLeft:r.boxIn, weightKg:left?r.kgLeft:r.kgIn, inCartons:r.boxIn, inKg:r.kgIn, outDate:left?undefined:r.lastOut||rep.date, importKey:k, reportDate:rep.date, stockOnly:true, product:r.product||'سیب', inDate:r.inDate||rep.date, room:r.room, importSeason:r.season, importMovements:r.movements?.map(({id,type,date,box,kg})=>({id,type,date,box,kg})), reportVerified:!!rep.verified, basis:'kg', billing:'monthly', rate:0, note:r.movements?'موجودی و گردش مدارک انبار؛ کرایه و دریافت‌ها نیازمند تطبیق':'صرفاً موجودی گزارش؛ تاریخ ورود واقعی و کرایه نامشخص' }]);
    }
    // Missing rows are not proof of exit. No mutations until every row has passed.
    const absent=all.filter(l=>!matchedIds.has(l.id)&&F.physicalLot(l).inDate<=rep.date&&!F.physicalLot(l).outDate);
    st.unmatched=absent.length;
    if(rep.verified){
      const season=F.seasonBounds(rep.date).year;
      for(const l of absent){
        if((l.warehouseStock?.season??l.importSeason??F.seasonBounds(l.inDate)?.year)!==season)continue;
        if((l.warehouseStock?.date||l.reportDate||l.inDate)>rep.date||l.warehouseMissing?.date>rep.date)continue;
        st.reviewMissing++;
        if(l.warehouseMissing?.date!==rep.date||l.warehouseMissing?.season!==season)entries.push(['csLots',{id:l.id,warehouseMissing:{date:rep.date,season}}]);
      }
    }
    if (!dry) LD.db.putMany(entries);
    return st;
  }
  LD.coldstoreImport = { parseReport, applyReport, reconcileReports, parseReceiptReport, reconcileAccounting, saveAccountingSnapshot };
  const importReport = () => {
    const i = h('input', { type: 'file', accept: '.xml,.xls', multiple:true, style: { display: 'none' } });
    i.addEventListener('change', async () => {
      const files = [...i.files]; i.remove(); if (!files.length) return;
      const failed=e=>{
        const message=String(e?.message||'ورود گزارش ناموفق بود').slice(0,400);
        try{LD.db.setSettings({csWarehouseImportIssue:{date:LD.todayISO(),message}});}catch(_){}
        LD.refreshReviewBadge?.();if(LD.router.current==='coldstore-review')LD.router.refresh();LD.toast(message,'warn');
      };
      let rep;
      try { if(files.length>2)throw new Error('حداکثر دو گزارش انبار را انتخاب کنید'); rep = reconcileReports(await Promise.all(files.map(async file=>parseReport(await file.text())))); } catch (e) { failed(e); return; }
      let s; try { s = applyReport(rep, true); } catch (e) { failed(e); return; }
      const msg = (rep.verified?'دو گزارش با هم تطبیق داده شدند.\n':rep.kind==='documents'?'اطمینان یابید گزارش شامل تمام مدارک فصل است.\n':'') + (rep.documents?LD.faNum(rep.documents.size)+' مدرک و '+LD.faNum(new Set(rep.rows.map(r=>r.contract)).size)+' قرارداد؛ فقط موجودی، نه سند مالی.\n':'') + `گزارش ${J.fmt(rep.date)} — ${LD.faNum(rep.rows.length)} ردیف، ${LD.fmt(LD.sum(rep.rows, (r) => r.kgLeft) / 1000, 1)} تن موجودی:\n`
        + `${LD.faNum(s.people)} مشتری جدید، ${LD.faNum(s.add)} محموله صرفاً آماری جدید، ${LD.faNum(s.upd)} به‌روزرسانی، ${LD.faNum(s.out)} خروج کامل.
`+
        (s.separate?LD.faNum(s.separate)+' محموله کرایه‌دار: فقط موجودی فیزیکی تغییر می‌کند؛ اطلاعات مالی و پرداخت‌ها بدون تغییر. '+LD.faNum(s.differences.length)+' مغایرت با سوابق مالی.\n'+s.differences.map(d=>d.key+': '+LD.fmt(d.oldKg,3)+' ← '+LD.fmt(d.newKg,3)+' کیلوگرم').join('\n')+'\n':'')+
        (s.unmatched?LD.faNum(s.unmatched)+' محموله فعال قبلی در این گزارش نیست و بدون تغییر باقی می‌ماند.\n':'')+(s.reviewMissing?LD.faNum(s.reviewMissing)+' محموله همین فصل برای رسیدگی ثبت می‌شود.\n':'')+'وارد شود؟';
      if (!(await ui.confirm(msg, 'ورود آمار', false))) return;
      try { if(JSON.stringify(applyReport(rep,true))!==JSON.stringify(s))throw new Error('اطلاعات از زمان پیش‌نمایش تغییر کرده است؛ گزارش را دوباره وارد کنید'); applyReport(rep, false); if(rep.verified&&LD.state.data.settings.csWarehouseImportIssue)LD.db.setSettings({csWarehouseImportIssue:null}); } catch (e) { failed(e); return; }
      LD.toast('آمار سردخانه وارد شد'); LD.router.refresh();
    });
    document.body.append(i); i.click();
  };

  const reviewLotBoxes=l=>{
    if(l.stockOnly||l.importKey&&!l.warehouseStock){
      const C=LD.coldstore,y=Number(l.productYear||l.importSeason||F.seasonBounds(l.inDate)?.year);
      const r=C.accounts(y).rows.find(r=>r.code===C.code(l.partition)&&(r.personId?r.personId===l.personId:LD.normalize(r.name)===LD.normalize(F.personName(l.personId))));
      if(r)LD.coldstoreUI.boxesForm(r);else LD.toast('کد محصول و مالک را با گزارش اصلی تطبیق دهید','warn');
      return;
    }
    if(l.basis==='carton'){lotPage.edit(l,{save:v=>F.saveRecord('csLots',v)});return;}
    const expected=JSON.stringify(l),w=l.warehouseStock;
    ui.form({title:'اصلاح تعداد جعبه — کد محصول '+LD.faNum(l.partition||'—')+' — '+F.personName(l.personId),
      value:{cartons:l.cartons??'',note:''},fields:[{k:'cartons',label:'تعداد جعبه ثبت‌شده محموله',type:'number',required:true},{k:'note',label:'دلیل اصلاح / مرجع رسید',type:'textarea',required:true}],
      extra:()=>h('div',w?h('p','موجودی فیزیکی گزارش: '+LD.fmt(w.boxLeft)+' جعبه؛ مبنای مالی فعلی: '+LD.fmt(l.cartons)+' جعبه'):null,h('p.small.muted','وزن، نرخ، دریافت و گزارش اصلی انبار تغییر نمی‌کنند. سایر مغایرت‌ها باز می‌مانند.')),
      onSave:v=>{const e=F.correctLotCartons(l.id,expected,v.cartons,v.note);if(e)throw new Error(e);LD.router.refresh();}});
  };
  LD.pages['coldstore-review']={
    title:'نیازمند رسیدگی',
    render(el){
      const codeUI=LD.coldstoreUI, codeRows=codeUI?.reviewRows()||[];
      if(codeUI?.reviewCount())el.append(ui.card('رسیدگی به گزارش کد محصول',h('div',h('p',LD.faNum(codeUI.reviewCount())+' مورد در گزارش کد محصول'),
        ui.table({rows:codeRows,empty:'موارد بدون کد یکتا را در گزارش بررسی کنید',cols:[{label:'کد محصول',get:r=>LD.faNum(r.code)},{label:'فصل',get:r=>LD.faNum(r.year)},{label:'باغدار',get:r=>r.name},{label:'علت',get:r=>[r.boxReview?'تعداد جعبه نامشخص یا اصلاح نیازمند بازبینی':'',...r.issues,r.unknownPaid?'دریافت بدون تفکیک':'',r.fee===null&&!r.reserved?'تعرفه نیازمند تطبیق':''].filter(Boolean).join('؛ ')||'تطبیق گزارش مالی'},{label:'',get:r=>h('div.btn-row',h('button.btn.sm.primary',{disabled:!codeUI.canEditBoxes(r),onclick:()=>codeUI.boxesForm(r)},'اصلاح تعداد جعبه'),h('button.btn.sm',{onclick:()=>codeUI.editCode(r)},'ویرایش کد محصول'))}]})),h('button.btn',{onclick:()=>{sessionStorage.setItem('ld.cstab','codes');LD.router.go('coldstore');}},'مشاهده کدهای محصول')));
      const C=LD.coldstore;
      let inbox=C?.reviewInbox()||{active:F.coldstoreReviewItems(),covered:[],archived:[],reference:[],inactive:[]}, mode='active';
      const search=h('input.search',{type:'search',placeholder:'نام مشتری، قرارداد یا نوع مغایرت…','aria-label':'جستجوی موارد رسیدگی'});
      const list=h('div.review-list');
      const label=i=>i.key==='import-issue'?'آخرین ورود ناموفق گزارش انبار':[
        LD.db.get('people',i.personId)?.name||'مشتری نامشخص',i.lotIds?.length?'کد محصول '+[...new Set(i.lotIds.map(id=>LD.db.get('csLots',id)?.partition).filter(Boolean))].map(LD.faNum).join('، '):'',i.code?'قرارداد '+LD.faNum(i.code):'بدون شماره قرارداد',i.year?LD.faNum(i.year):''
      ].filter(Boolean).join(' · ');
      const ack=async r=>{
        if(!(await ui.confirm('مغایرت فیزیکی و مالی را بررسی کرده‌اید؟ این تأیید فقط اعلان را می‌بندد و هیچ مبلغ یا موجودی را تغییر نمی‌دهد.','تأیید رسیدگی',false)))return;
        const error=F.acknowledgeWarehouseDiscrepancy(r.lotId,r.fingerprint);
        if(error)LD.toast(error,'warn');else LD.toast('رسیدگی ثبت شد');
        LD.router.refresh();
      };
      const filters=h('div.toolbar.review-filters'), summary=h('h2'), sourceNote=h('p.small.muted');
      const sourceControl=h('div.hint-box');
      const changeSource=async enabled=>{
        if(!C||!(await ui.confirm(enabled?'گزارش حسابداری مرجع عملیاتی شود؟ اعلان‌های قدیمی مشخص‌شده از شمارش خارج می‌شوند؛ اطلاعات، مطالبات و هشدارهای وصول حذف نمی‌شوند.':'دفتر قدیمی و اعلان‌های آن دوباره قابل مشاهده شوند؟','مدیریت مرجع اطلاعات',false)))return;
        try{const error=C.setReportOnly(enabled);if(error){LD.toast(error,'warn');return;}LD.toast(enabled?'دفتر قدیمی غیرفعال شد':'دفتر قدیمی بازگردانده شد');LD.refreshReviewBadge?.();LD.router.refresh();}
        catch(e){LD.toast('تغییر منبع ناموفق بود','warn');}
      };
      const mark=async (items,action)=>{
        if(!C)return;
        if(action==='archive'&&items.length>1&&!(await ui.confirm('همه '+LD.faNum(items.length)+' اعلان تطبیق‌یافته بایگانی شوند؟ هیچ مغایرت باز، هشدار مطالبات یا اطلاعات مالی تغییر نمی‌کند.','بایگانی همه',false)))return;
        try{
          const error=C.markReviews(items,action);
          if(error)LD.toast(error,'warn');else LD.toast(action==='archive'?'اعلان بایگانی شد':action==='restore'?'به سوابق تطبیق‌یافته بازگشت':'مشاهده ثبت شد؛ اعلان همچنان باز است');
        }catch(e){LD.toast('ثبت وضعیت اعلان ناموفق بود','warn');}
        inbox=C.reviewInbox();LD.refreshReviewBadge?.();draw();
      };
      const draw=()=>{
        summary.textContent=LD.faNum(inbox.active.length)+' مورد باز دفتر داخلی';
        const reportOnly=!!C?.sourceMode();
        sourceControl.replaceChildren(h('p',reportOnly?'مرجع عملیاتی: گزارش حسابداری؛ دفتر قدیمی غیرفعال است.':'دفتر داخلی هنوز در دسترس است. می‌توانید گزارش حسابداری را تنها مرجع عملیاتی فصل جاری قرار دهید.'),
          h('button.btn',{onclick:()=>changeSource(!reportOnly)},reportOnly?'بازگرداندن دفتر قدیمی':'غیرفعال‌کردن دفتر قدیمی'));
        sourceNote.textContent=mode==='inactive'?'سوابق منبع غیرفعال؛ نه تسویه شده و نه حذف شده‌اند. تغییر اطلاعات یا از دست رفتن مرجع معتبر، اعلان را دوباره باز می‌کند.':mode==='reference'?'این پرونده‌های وارداتی قدیمی در گزارش حسابداری جدید مرجع مشخص دارند، اما مبالغ و موجودی دفتر قدیمی لزوماً تطبیق یا تسویه نشده‌اند. برای وصول از گزارش کد محصول استفاده کنید؛ سوابق قدیمی محفوظ‌اند.':'فقط اعلان‌های تطبیق‌یافته یا دارای مرجع حسابداری جدا می‌شوند؛ بایگانی، هیچ مبلغ، موجودی یا تسویه‌ای را تغییر نمی‌دهد. موارد فاقد مرجع یا دارای مغایرت مستقل همچنان باز هستند.';
        filters.replaceChildren(...[['active','باز'],['inactive','منبع غیرفعال'],['reference','دفتر قدیمی دارای مرجع'],['covered','سوابق تطبیق‌یافته'],['archived','بایگانی']].map(([v,t])=>h('button.btn'+(mode===v?'.primary':''),{type:'button','aria-pressed':String(mode===v),onclick:()=>{mode=v;draw();}},t+' ('+LD.faNum(inbox[v].length)+')')),
          mode==='covered'&&inbox.covered.length?h('button.btn',{type:'button',onclick:()=>mark(inbox.covered.slice(),'archive')},'بایگانی همه موارد تطبیق‌یافته'):null);
        const q=LD.normalize(search.value||'');
        const shown=inbox[mode].filter(i=>!q||LD.normalize([label(i),...i.reasons.map(r=>r.label)].join(' ')).includes(q));
        list.replaceChildren(...(shown.length?shown.map(i=>h('article.review-item',
          h('div.review-heading',h('h3',label(i)),ui.badge(mode==='inactive'?'منبع قدیمی غیرفعال':mode==='archived'?'بایگانی‌شده':mode==='covered'?'تطبیق‌یافته':mode==='reference'?'دارای مرجع؛ دفتر قدیمی':i.reviewStatus==='seen'?'مشاهده‌شده؛ باز':LD.faNum(i.reasons.length)+' مورد',mode==='active'||mode==='reference'||mode==='inactive'?'warn':'good')),
          i.reviewDate?h('p.small.muted','آخرین ثبت وضعیت: '+J.fmt(i.reviewDate.slice(0,10))):null,
          h('ul.review-reasons',i.reasons.map(r=>h('li',
            h('div',r.label),
            r.type==='warehouse'?h('div.small.muted','مبنای مالی '+LD.fmt(r.kg,3)+' کیلوگرم / '+LD.fmt(r.boxes)+' جعبه؛ موجودی فیزیکی '+LD.fmt(r.physicalKg,3)+' کیلوگرم / '+LD.fmt(r.physicalBoxes)+' جعبه'):null,
            r.type==='warehouse'?h('div.small.muted','تاریخ مالی: '+(r.financialIn?J.fmt(r.financialIn):'نامشخص')+' / '+(r.financialOut?J.fmt(r.financialOut):'بدون خروج کامل')+'؛ گزارش انبار: '+(r.physicalIn?J.fmt(r.physicalIn):'نامشخص')+' / '+(r.physicalOut?J.fmt(r.physicalOut):'بدون خروج کامل')):null,
            mode==='active'&&r.type==='warehouse'?h('button.btn.sm',{onclick:()=>ack(r)},'تأیید رسیدگی'):null,
            mode==='active'&&r.lotId?h('button.btn.sm',{onclick:()=>{const l=LD.db.get('csLots',r.lotId);if(l)openLot(l);}},'مشاهده محموله'):null))),
          mode==='inactive'?null:mode==='reference'?h('div.btn-row',
            i.group?h('button.btn.sm',{type:'button',onclick:()=>LD.pages.coldstore.contractStatement(i.group.key)},'صورت‌حساب دفتر قدیمی'):null,
            h('button.btn.sm',{type:'button',onclick:()=>{sessionStorage.setItem('ld.cstab','codes');LD.router.go('coldstore');}},'گزارش کد محصول')):mode!=='active'?h('div.btn-row',h('button.btn.sm',{type:'button',onclick:()=>mark([i],mode==='covered'?'archive':'restore')},mode==='covered'?'بررسی شد؛ بایگانی':'بازگرداندن به سوابق تطبیق‌یافته')):h('div.btn-row',
            C&&i.reviewStatus!=='seen'?h('button.btn.sm',{type:'button',onclick:()=>mark([i],'seen')},'مشاهده شد (باز بماند)'):null,
            ...i.lotIds.map(id=>LD.db.get('csLots',id)).filter(Boolean).map(l=>h('button.btn.sm.primary',{onclick:()=>reviewLotBoxes(l)},(l.basis==='carton'?'ویرایش جعبه و مبنای کرایه':'اصلاح تعداد جعبه')+(l.partition?' — کد '+LD.faNum(l.partition):''))),
            i.group?h('button.btn.sm',{onclick:()=>LD.pages.coldstore.contractStatement(i.group.key)},'صورت‌حساب قرارداد'):null,
            i.personId&&LD.db.get('people',i.personId)?h('button.btn.sm',{onclick:()=>LD.pages.coldstore.statement(i.personId)},'صورت‌حساب مشتری'):null,
            i.group?.needsFee&&i.group.manualFee===null&&!i.group.weightUnknown?h('button.btn.sm.primary',{onclick:()=>LD.openCollectionFeeReview(i.group)},'تطبیق مبلغ کامل'):null,
            i.reasons.some(r=>r.type==='payment')?h('button.btn.sm',{onclick:()=>LD.router.go('transactions')},'بررسی دریافت‌ها'):null,
            i.reasons.some(r=>['import','missing'].includes(r.type))?h('button.btn.sm',{onclick:importReport},'ورود گزارش اصلاح‌شده'):null)
        )):[h('div.empty',q?'موردی مطابق جستجو نیست.':mode==='active'?'هیچ مورد باز دفتر داخلی وجود ندارد.':'موردی در این بخش وجود ندارد.')]));
      };
      search.addEventListener('input',draw);
      el.append(h('div.review-summary',h('div',summary,h('p.small.muted','قراردادهای ناقص و مغایرت‌های انبار و مالی؛ جدا از هشدار وصول حق‌الحفاظ.')),h('button.btn',{onclick:()=>LD.router.go('coldstore')},'بازگشت به سردخانه')),
        sourceControl,filters,h('div.toolbar',search),
        sourceNote,list);
      draw();
    }
  };

  const roomSettings = () => ui.form({
    title: 'اتاق‌های سردخانه', value: { coldRooms: rooms(), csDefaultRate: LD.state.data.settings.csDefaultRate },
    fields: [
      { k: 'csDefaultRate', label: 'نرخ پیش‌فرض کرایه (تومان برای هر کیلو در ماه)', type: 'money' },
      { k: 'coldRooms', label: 'اتاق‌ها', type: 'list', addLabel: 'اتاق', fields: [{ k: 'name', label: 'نام اتاق', placeholder: 'نام اتاق' }, { k: 'capacityKg', label: 'ظرفیت (کیلوگرم)', type: 'number', placeholder: 'ظرفیت کیلوگرم' }] },
    ],
    onSave: (v) => { LD.db.setSettings({ coldRooms: v.coldRooms.filter((r) => r.name), csDefaultRate: v.csDefaultRate }); LD.router.refresh(); },
  });

  const tariffSettings = () => ui.form({
    title:'تعرفه‌های سالانه سیب',
    value:{csAppleTariffs:Array.isArray(LD.state.data.settings.csAppleTariffs)?LD.state.data.settings.csAppleTariffs:[]},
    fields:[{k:'csAppleTariffs',label:'فصل (سال شروع از مهر) و نرخ کامل دوره به تومان/کیلو',type:'list',addLabel:'افزودن فصل',
      newRow:()=>({year:F.seasonBounds(LD.todayISO()).year}),
      fields:[
        {k:'year',label:'سال شمسی',compact:false,type:'number',placeholder:'سال شمسی شروع مهر'},
        {k:'grade1',label:'سیب درجه ۱',compact:false,type:'money',placeholder:'درجه ۱ (تومان/کیلو)'},
        {k:'grade2',label:'سیب درجه ۲',compact:false,type:'money',placeholder:'درجه ۲ (تومان/کیلو)'},
      ]}],
    extra:()=>h('p.hint-box','برای هر سال یک ردیف تعریف کنید. نرخ روزانه جداگانه در قرارداد وارد می‌شود. تغییر تعرفه‌ها، نرخ قراردادهای ثبت‌شده را تغییر نمی‌دهد.'),
    onSave:v=>{
      const e=F.validateAppleTariffs(v.csAppleTariffs);
      if(e)throw new Error(e);
      LD.db.setSettings({csAppleTariffs:v.csAppleTariffs.map(({year,grade1,grade2})=>({year,grade1,grade2}))});
      LD.router.refresh();
    },
  });

  /* ================= کافه ================= */
  const salePage = LD.crud({
    col: 'cafeSales', title: 'فروش روزانه', single: 'فروش روزانه',
    steps:[{title:'فروش و تاریخ',keys:['date','customers','cash','card','online']},{title:'حساب و یادداشت',keys:['accountId','note']}],
    extra:v=>{const total=h('p.hint-box');const upd=()=>{total.textContent='جمع فروش: '+LD.money(F.saleTotal(v))+' تومان';};upd();setTimeout(()=>total.closest('.modal')?.addEventListener('input',upd),0);return total;},
    defaults: () => ({ date: LD.todayISO(), accountId: LD.state.data.settings.cafeAccountId }),
    fields: () => [
      { k: 'date', label: 'تاریخ', type: 'date', required: true, half: true },
      { k: 'customers', label: 'تعداد مشتری/فاکتور', type: 'number', half: true },
      { k: 'cash', label: 'فروش نقدی', type: 'money', half: true },
      { k: 'card', label: 'فروش کارتخوان', type: 'money', half: true },
      { k: 'online', label: 'فروش آنلاین / اسنپ‌فود', type: 'money', half: true },
      { k: 'accountId', label: 'واریز به حساب', type: 'ref', ref: 'accounts', empty: '—', half: true },
      { k: 'note', label: 'یادداشت' },
    ],
    validate: (v) => F.validate('cafeSales', v),
  });
  const saleTotal = s => F.saleTotal(s);
  LD.pages.cafe = {
    title: 'کافه',
    editSale: (r) => salePage.edit(r || {}),
    render(el) {
      const st = sessionStorage.getItem('ld.cafep') || 'month';
      const [from, to] = LD.periodRange(st);
      const sales = LD.db.list('cafeSales').filter((s) => (!from || s.date >= from) && (!to || s.date <= to)).sort((a, b) => b.date.localeCompare(a.date));
      const p = F.pnl({ from, to, unitId: 'cafe' });
      const daily = F.dailySales(sales);
      const total = LD.sum(sales, saleTotal);
      const food = LD.sum(p.exp.filter((x) => F.catName(x.categoryId) === 'مواد اولیه'), (x) => x.amount);
      const custs = LD.sum(sales, (s) => s.customers);
      const buyCat = LD.db.list('categories').find((c) => c.unitId === 'cafe' && c.name === 'مواد اولیه');
      el.append(h('div.toolbar.cafe-toolbar', LD.periodSelect(st, (v) => { sessionStorage.setItem('ld.cafep', v); LD.router.refresh(); }), h('span.spacer'),
        h('button.btn', { onclick: () => LD.pages.transactions.edit({ type: 'expense', unitId: 'cafe', categoryId: buyCat && buyCat.id }) }, '+ خرید / هزینه'),
        h('button.btn.primary', { onclick: () => salePage.edit() }, ui.icon('plus', 16), ' فروش امروز')),
        h('div.kpis.sm',
          ui.kpi('فروش دوره', LD.money(total, true)),
          ui.kpi('میانگین فروش روزانه', LD.money(daily.length ? total / daily.length : 0, true), LD.fmt(daily.length) + ' روز ثبت‌شده'),
          ui.kpi('هزینه‌های کافه', LD.money(p.expense, true)),
          ui.kpi('سود خالص', LD.money(p.net, true), null, p.net >= 0 ? 'good' : 'bad'),
          ui.kpi('نسبت مواد اولیه به فروش', total ? LD.pct(food / total) : '—', 'هدف معمول: ۲۵ تا ۳۵٪', total && food / total > 0.38 ? 'bad' : ''),
          custs ? ui.kpi('میانگین هر فاکتور', LD.money(total / custs, true)) : null));
      const g = h('div.grid2'); el.append(g);
      const c1 = h('div'), c2 = h('div');
      g.append(ui.card('فروش روزانه', c1), ui.card('میانگین فروش بر حسب روز هفته', c2));
      el.append(ui.card('فهرست فروش', ui.table({ rows: sales, onRow: (s) => salePage.edit(s), cols: [
        { label: 'تاریخ', get: (s) => J.fmt(s.date) + ' ' + J.weekday(s.date) },
        { label: 'نقد', num: true, get: (s) => LD.money(s.cash || 0) }, { label: 'کارت', num: true, get: (s) => LD.money(s.card || 0) },
        { label: 'آنلاین', num: true, get: (s) => LD.money(s.online || 0) }, { label: 'جمع', num: true, get: (s) => h('b', LD.money(saleTotal(s))) },
      ] })));
      requestAnimationFrame(() => {
        const asc = daily.slice(-31);
        LD.chart.bars(c1, { recent:true, labels: asc.map((s) => LD.faNum(J.toJalali(s.date).jd)), series: [{ name: 'فروش', values: asc.map(saleTotal), color: 'var(--s3)' }] });
        const order = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
        const byW = LD.groupBy(daily, (s) => J.weekday(s.date));
        LD.chart.bars(c2, { labels: order, series: [{ name: 'میانگین', values: order.map((d) => byW[d] ? LD.sum(byW[d], saleTotal) / byW[d].length : 0), color: 'var(--s3)' }] });
      });
    },
  };

  /* ================= پروژه‌ها ================= */
  const PST = { idea: ['ایده', ''], planning: ['برنامه‌ریزی', ''], active: ['فعال', 'good'], risk: ['در خطر', 'bad'], paused: ['متوقف', 'warn'], done: ['تمام‌شده', 'good'], dropped: ['کنار گذاشته', ''] };
  const projPage = LD.crud({
    col: 'projects', title: 'پروژه‌ها', single: 'پروژه', wide: true,
    defaults: () => ({ status: 'active', unitId: 'projects', startDate: LD.todayISO(), milestones: [], partners: [] }),
    fields: () => [
      { k: 'name', label: 'نام پروژه', required: true, half: true },
      { k: 'unitId', label: 'واحد', type: 'select', options: units, half: true },
      { k: 'status', label: 'وضعیت', type: 'select', options: Object.entries(PST).map(([k, v]) => [k, v[0]]), half: true },
      { k: 'budget', label: 'بودجه / سرمایه برنامه‌ریزی‌شده', type: 'money', half: true },
      { k: 'startDate', label: 'تاریخ شروع', type: 'date', half: true },
      { k: 'endDate', label: 'تاریخ پایان (برنامه)', type: 'date', half: true },
      { k: 'expectedReturn', label: 'بازگشت مورد انتظار', type: 'money', half: true },
      { k: 'myShare', label: 'سهم من (٪)', type: 'number', half: true },
      { k: 'desc', label: 'شرح پروژه', type: 'textarea' },
      { k: 'milestones', label: 'مراحل (برای درصد پیشرفت و تایم‌لاین)', type: 'list', addLabel: 'مرحله', fields: [{ k: 'title', label: 'عنوان مرحله', placeholder: 'عنوان مرحله' }, { k: 'date', label: 'تاریخ', type: 'date' }, { k: 'done', label: 'انجام', type: 'bool', text: 'انجام شد' }] },
      { k: 'partners', label: 'شرکا', type: 'list', addLabel: 'شریک', fields: [{ k: 'name', label: 'نام', placeholder: 'نام شریک' }, { k: 'share', label: 'سهم ٪', type: 'number', placeholder: 'سهم ٪' }, { k: 'capital', label: 'آورده', type: 'money', placeholder: 'آورده (تومان)' }] },
    ],
    afterSave: (v, isNew) => { if (isNew && v.ideaId) LD.db.put('ideas', { id: v.ideaId, status: 'project', projectId: v.id }); },
  });
  const projColor = (p, i) => LD.chart.S(i);
  const statusOf = (p) => PST[p.status] || PST.active;

  function projectCard(p, i) {
    const s = F.projectStats(p), m = F.monthly({ projectId: p.id }, J.lastMonths(12));
    return h('div.proj-card.st-' + p.status, { onclick: () => LD.router.go('projects/' + p.id) },
      h('div.pc-head', h('i.dot', { style: { background: projColor(p, i) } }), h('b', p.name), ui.badge(statusOf(p)[0], statusOf(p)[1])),
      h('div.pc-row', h('span.small.muted', 'پیشرفت'), h('span.small', LD.pct(s.progress))),
      h('div.progress', h('span', { style: { width: (s.progress * 100) + '%', background: projColor(p, i) } })),
      s.budget ? [h('div.pc-row', h('span.small.muted', 'مصرف بودجه'), h('span.small', LD.money(s.invested, true) + ' از ' + LD.money(s.budget, true))),
        h('div.progress.sm' + (s.budgetUse > 1 ? '.warn' : ''), h('span', { style: { width: Math.min(100, s.budgetUse * 100) + '%' } }))] : null,
      h('div.pc-stats',
        h('div', h('span.small.muted', 'سرمایه'), h('b', LD.money(s.invested, true))),
        h('div', h('span.small.muted', 'بازگشت'), h('b', LD.money(s.returned, true))),
        h('div', h('span.small.muted', 'سود'), h('b.amt.' + (s.profit >= 0 ? 'pos' : 'neg'), LD.money(s.profit, true))),
        h('div', h('span.small.muted', 'ROI'), h('b', s.roi === null ? '—' : LD.pct(s.roi)))),
      h('div.pc-spark', LD.chart.spark(m.map((x) => x.net), projColor(p, i), 240, 32), h('span.small.muted', 'سود ماهانه ۱۲ ماه')));
  }

  function projectDetail(el, p) {
    const s = F.projectStats(p), i = LD.db.list('projects').indexOf(p);
    const ideas = LD.db.list('ideas').filter((x) => x.projectId === p.id || x.id === p.ideaId);
    const body = h('div.print-area');
    body.append(
      h('div.toolbar.no-print', h('a.btn', { href: '#/projects' }, '→ همه پروژه‌ها'), h('span.spacer'),
        h('button.btn', { onclick: () => LD.pages.transactions.edit({ type: 'expense', projectId: p.id, unitId: p.unitId }) }, '+ هزینه/سرمایه'),
        h('button.btn', { onclick: () => LD.pages.transactions.edit({ type: 'income', projectId: p.id, unitId: p.unitId }) }, '+ درآمد/بازگشت'),
        h('button.btn', { onclick: () => LD.printNode(body, 'گزارش وضعیت پروژه — ' + p.name) }, ui.icon('print', 16), ' چاپ'),
        h('button.btn.primary', { onclick: () => projPage.edit(p) }, ui.icon('edit', 16), ' ویرایش')),
      h('div.proj-hero', h('h2', p.name), ui.badge(statusOf(p)[0], statusOf(p)[1]), h('span.muted', F.unitName(p.unitId) + (p.startDate ? ' — از ' + J.fmt(p.startDate) : '') + (p.endDate ? ' تا ' + J.fmt(p.endDate) : ''))),
      p.desc ? h('p', p.desc) : null,
      h('div.kpis.sm',
        ui.kpi('پیشرفت', LD.pct(s.progress)),
        ui.kpi('سرمایه‌گذاری‌شده', LD.money(s.invested, true), s.budget ? 'بودجه: ' + LD.money(s.budget, true) : null, s.budgetUse > 1 ? 'bad' : ''),
        ui.kpi('بازگشت', LD.money(s.returned, true), p.expectedReturn ? 'انتظار: ' + LD.money(p.expectedReturn, true) : null),
        ui.kpi('سود/زیان', LD.money(s.profit, true), null, s.profit >= 0 ? 'good' : 'bad'),
        ui.kpi('ROI', s.roi === null ? '—' : LD.pct(s.roi))));
    const gEl = h('div'), trEl = h('div');
    body.append(ui.card('تایم‌لاین', gEl));
    const ms = p.milestones || [];
    body.append(ui.card('مراحل', ms.length ? h('ul.checklist', ms.slice().sort((a, b) => (a.date || 'z').localeCompare(b.date || 'z')).map((m) => h('li' + (m.done ? '.done' : ''),
      h('label', h('input', { type: 'checkbox', checked: !!m.done, onchange: (e) => { const list = (p.milestones || []).map((x) => x.id === m.id ? Object.assign({}, x, { done: e.target.checked }) : x); LD.db.put('projects', { id: p.id, milestones: list }); LD.router.refresh(); } }), ' ', m.title),
      h('span.small.muted', m.date ? J.fmt(m.date) : '')))) : h('p.muted', 'مرحله‌ای تعریف نشده؛ از «ویرایش» مراحل را اضافه کنید.')));
    body.append(ui.card('روند ماهانه پروژه', trEl));
    if ((p.partners || []).length) body.append(ui.card('شرکا و سهم سود', ui.table({ rows: p.partners, cols: [
      { label: 'شریک', get: (x) => x.name }, { label: 'سهم', num: true, get: (x) => LD.faNum(x.share || 0) + '٪' },
      { label: 'آورده', num: true, get: (x) => LD.money(x.capital || 0) }, { label: 'سهم از سود فعلی', num: true, get: (x) => LD.money(s.profit * (Number(x.share) || 0) / 100) },
    ] })));
    body.append(ui.card('تراکنش‌های پروژه', ui.table({ rows: s.flows.sort((a, b) => b.date.localeCompare(a.date)), empty: 'تراکنشی با این پروژه ثبت نشده', onRow: (x) => x.src === 'tx' && LD.pages.transactions.edit(LD.db.get('transactions', x.id)), cols: [
      { label: 'تاریخ', get: (x) => J.fmt(x.date) }, { label: 'شرح', get: (x) => x.desc || F.catName(x.categoryId) },
      { label: 'مبلغ', num: true, get: (x) => h('span.amt.' + (x.type === 'income' ? 'pos' : 'neg'), (x.type === 'income' ? '+' : '−') + LD.money(x.amount)) },
    ] })));
    if (ideas.length) body.append(ui.card('ایده‌های مرتبط', h('ul', ideas.map((x) => h('li', h('a.link', { href: '#', onclick: (e) => { e.preventDefault(); LD.pages.ideas.edit(x); } }, x.title))))));
    el.append(body);
    requestAnimationFrame(() => {
      LD.chart.gantt(gEl, { rows: [{ label: p.name, start: p.startDate, end: p.endDate, progress: s.progress, milestones: ms, color: projColor(p, i) }] });
      const m = F.monthly({ projectId: p.id });
      LD.chart.bars(trEl, { labels: m.map((x) => x.label), series: [{ name: 'بازگشت', values: m.map((x) => x.income), color: 'var(--s1)' }, { name: 'سرمایه/هزینه', values: m.map((x) => x.expense), color: 'var(--s2)' }] });
    });
  }

  projPage.render = (el, params) => {
    if (params[0]) { const p = LD.db.get('projects', params[0]); if (p) return projectDetail(el, p); }
    const filt = sessionStorage.getItem('ld.pfilt') || 'open';
    const all = LD.db.list('projects');
    const list = all.filter((p) => filt === 'all' || (filt === 'open' ? !['done', 'dropped'].includes(p.status) : ['done', 'dropped'].includes(p.status)));
    const stats = list.map((p) => ({ p, s: F.projectStats(p), i: all.indexOf(p) }));
    const inv = LD.sum(stats, (x) => x.s.invested), ret = LD.sum(stats, (x) => x.s.returned);
    el.append(h('div.toolbar', h('div.seg', [['open', 'جاری'], ['closed', 'تمام/کنار گذاشته'], ['all', 'همه']].map(([k, l]) => h('button' + (filt === k ? '.on' : ''), { onclick: () => { sessionStorage.setItem('ld.pfilt', k); LD.router.refresh(); } }, l))),
      h('span.spacer'), h('button.btn.primary', { onclick: () => projPage.edit() }, ui.icon('plus', 16), ' پروژه')),
      h('div.kpis.sm', ui.kpi('تعداد پروژه', LD.fmt(list.length)), ui.kpi('کل سرمایه‌گذاری', LD.money(inv, true)), ui.kpi('کل بازگشت', LD.money(ret, true)),
        ui.kpi('سود کل', LD.money(ret - inv, true), null, ret - inv >= 0 ? 'good' : 'bad'), ui.kpi('ROI کل', inv ? LD.pct((ret - inv) / inv) : '—')));
    if (!list.length) { el.append(h('div.empty', 'پروژه‌ای ثبت نشده. پروژه‌های اقتصادی کوچک، توسعه سردخانه یا کافه را به‌صورت پروژه ثبت کنید و هزینه/درآمدشان را به پروژه نسبت دهید.')); return; }
    el.append(h('div.proj-grid', stats.map((x) => projectCard(x.p, x.i))));
    const g = h('div.grid2'); el.append(g);
    const b1 = h('div'), b2 = h('div'), b3 = h('div'), b4 = h('div');
    g.append(ui.card('مقایسه سرمایه و بازگشت', b1), ui.card('وزن پروژه‌ها: سرمایه × بازده (اندازه = سود)', b2), ui.card('سهم هر پروژه از سرمایه‌گذاری', b3));
    el.append(ui.card('تایم‌لاین پروژه‌ها', b4));
    requestAnimationFrame(() => {
      LD.chart.bars(b1, { labels: stats.map((x) => x.p.name.slice(0, 12)), series: [{ name: 'سرمایه', values: stats.map((x) => x.s.invested), color: 'var(--s2)' }, { name: 'بازگشت', values: stats.map((x) => x.s.returned), color: 'var(--s1)' }] });
      LD.chart.bubble(b2, { xLabel: 'سرمایه‌گذاری (تومان)', yLabel: 'بازده (ROI)', points: stats.filter((x) => x.s.invested).map((x) => ({ x: x.s.invested, y: x.s.roi || 0, r: Math.abs(x.s.profit) || 1, label: x.p.name, color: projColor(x.p, x.i), onclick: () => LD.router.go('projects/' + x.p.id), tip: `<b>${LD.esc(x.p.name)}</b><br>سرمایه: ${LD.money(x.s.invested)}<br>بازده: ${LD.pct(x.s.roi)}<br>سود: ${LD.money(x.s.profit)}` })) });
      LD.chart.donut(b3, { items: stats.map((x) => ({ label: x.p.name, value: x.s.invested, color: projColor(x.p, x.i) })), center: LD.money(inv, true) });
      LD.chart.gantt(b4, { rows: stats.map((x) => ({ label: x.p.name, start: x.p.startDate, end: x.p.endDate, progress: x.s.progress, milestones: x.p.milestones, color: projColor(x.p, x.i) })) });
    });
  };
  LD.pages.projects = projPage;

  /* ================= ایده‌ها ================= */
  const IST = [['raw', 'خام'], ['review', 'در حال بررسی'], ['ready', 'آماده اجرا'], ['project', 'تبدیل به پروژه'], ['dropped', 'کنار گذاشته']];
  const score = (x) => ((Number(x.impact) || 0) * 2 - (Number(x.effort) || 0) + (x.urgency === 'high' ? 2 : x.urgency === 'mid' ? 1 : 0));
  const toProject = (idea) => LD.pages.projects.edit({ name: idea.title, desc: idea.desc, budget: idea.estCost, expectedReturn: idea.estIncome, unitId: idea.unitId && idea.unitId !== 'personal' ? idea.unitId : 'projects', status: 'planning', ideaId: idea.id, startDate: LD.todayISO(), milestones: [], partners: [] });
  const ideaPage = LD.crud({
    col: 'ideas', title: 'ایده‌ها', single: 'ایده',
    defaults: () => ({ status: 'raw', impact: 3, effort: 3, urgency: 'mid', domain: LD.viewState.get('ld.idom') || LD.state.data.settings.domains[0], unitId: 'personal' }),
    fields: () => [
      { k: 'title', label: 'عنوان ایده', required: true },
      { k: 'desc', label: 'شرح', type: 'textarea', rows: 4 },
      { k: 'domain', label: 'حوزه', type: 'select', options: () => LD.state.data.settings.domains.map((d) => [d, d]), half: true },
      { k: 'status', label: 'وضعیت', type: 'select', options: IST, half: true },
      { k: 'impact', label: 'اثر / ارزش', type: 'rating', half: true },
      { k: 'effort', label: 'سختی / هزینه اجرا', type: 'rating', half: true },
      { k: 'urgency', label: 'فوریت', type: 'select', options: [['low', 'کم'], ['mid', 'متوسط'], ['high', 'زیاد']], half: true },
      { k: 'unitId', label: 'واحد مرتبط', type: 'select', options: units, half: true },
      { k: 'estCost', label: 'برآورد هزینه', type: 'money', half: true },
      { k: 'estIncome', label: 'برآورد درآمد/سود', type: 'money', half: true },
      { k: 'link', label: 'لینک / منبع', inputType: 'url', voice: false },
      { k: 'tags', label: 'برچسب‌ها', type: 'tags' },
    ],
    extra: (v) => v.id && LD.db.get('ideas', v.id) && !v.projectId ? h('button.btn.sm', { type: 'button', onclick: (e) => { ui.closeModal(); toProject(LD.db.get('ideas', v.id)); } }, '⇦ تبدیل این ایده به پروژه') : (v.projectId ? h('a.link', { href: '#/projects/' + v.projectId, onclick: () => ui.closeModal() }, 'مشاهده پروژه ←') : null),
  });

  function kanban(el, ideas) {
    const board = h('div.kanban');
    IST.forEach(([st, label]) => {
      const items = ideas.filter((x) => (x.status || 'raw') === st).sort((a, b) => score(b) - score(a));
      board.append(h('div.kcol', { 'data-st': st }, h('div.kcol-head', h('b', label), h('span.badge', LD.fmt(items.length))),
        h('div.kcol-body', items.map((x) => h('div.kcard', { 'data-id': x.id, onclick: () => ideaPage.edit(x) },
          h('span.grip', { title: 'جابجایی', 'aria-label': 'جابجایی', onclick: (e) => e.stopPropagation() }, '⋮⋮'),
          h('b', x.title), h('div.kmeta', ui.badge(x.domain || '—'), h('span.small', 'اثر ' + LD.faNum(x.impact || 0) + ' · سختی ' + LD.faNum(x.effort || 0)), x.estIncome ? h('span.small.muted', LD.money(x.estIncome, true)) : null)))),
        h('button.kadd', { onclick: () => ideaPage.edit({ status: st }) }, '+ افزودن')));
    });
    /* کشیدن و رها کردن با Pointer Events (روی موبایل و دسکتاپ) */
    let drag = null;
    board.addEventListener('pointerdown', (e) => {
      const grip = e.target.closest('.grip'); if (!grip) return;
      const card = grip.closest('.kcard'); e.preventDefault();
      const r = card.getBoundingClientRect();
      const ghost = card.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = r.width + 'px';
      document.body.appendChild(ghost);
      drag = { card, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top };
      card.classList.add('dragging'); grip.setPointerCapture(e.pointerId);
      move(e);
    });
    const colAt = (x, y) => { const el2 = document.elementFromPoint(x, y); return el2 && el2.closest('.kcol'); };
    const move = (e) => {
      if (!drag) return;
      drag.ghost.style.left = (e.clientX - drag.dx) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
      board.querySelectorAll('.kcol').forEach((c) => c.classList.remove('over'));
      const c = colAt(e.clientX, e.clientY); if (c) c.classList.add('over');
      const bw = board.getBoundingClientRect();
      if (e.clientX < bw.left + 40) board.scrollLeft -= 12; else if (e.clientX > bw.right - 40) board.scrollLeft += 12;
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const c = colAt(e.clientX, e.clientY), id = drag.card.dataset.id;
      drag.ghost.remove(); drag.card.classList.remove('dragging'); drag = null;
      board.querySelectorAll('.kcol').forEach((x) => x.classList.remove('over'));
      if (c) {
        const idea = LD.db.get('ideas', id);
        if (idea && idea.status !== c.dataset.st) {
          if (c.dataset.st === 'project' && !idea.projectId) { toProject(idea); return; }
          LD.db.put('ideas', { id, status: c.dataset.st }); LD.router.refresh();
        }
      }
    });
    board.addEventListener('pointercancel', () => { if (drag) { drag.ghost.remove(); drag.card.classList.remove('dragging'); drag = null; } });
    el.append(board);
  }

  ideaPage.render = (el) => {
    const view = sessionStorage.getItem('ld.iview') || 'kanban', dom = LD.viewState.get('ld.idom') || '';
    const q = LD.viewState.get('ld.iq') || '';
    const domains = LD.state.data.settings.domains;
    let ideas = LD.db.list('ideas').filter((x) => (!dom || x.domain === dom) && (!q || LD.normalize(x.title + ' ' + (x.desc || '') + ' ' + (x.tags || []).join(' ')).includes(LD.normalize(q))));
    const setS = (k, v) => { if(k==='ld.idom'||k==='ld.iq')LD.viewState.set(k,v);else sessionStorage.setItem(k, v); LD.router.refresh(); };
    const search = h('input.search', { type: 'search', placeholder: 'جستجو در ایده‌ها…', value: q });
    search.addEventListener('change', () => setS('ld.iq', search.value));
    el.append(h('div.toolbar', h('div.seg', [['kanban', 'بُرد'], ['matrix', 'ماتریس اثر/سختی'], ['list', 'فهرست']].map(([k, l]) => h('button' + (view === k ? '.on' : ''), { onclick: () => setS('ld.iview', k) }, l))),
      search, h('span.spacer'),
      h('button.btn', { onclick: () => LD.voice.quickVoice() }, ui.icon('mic', 16), ' ایده صوتی'),
      h('button.btn.primary', { onclick: () => ideaPage.edit() }, ui.icon('plus', 16), ' ایده')),
      h('div.chips', h('button.chip' + (!dom ? '.on' : ''), { onclick: () => setS('ld.idom', '') }, 'همه حوزه‌ها (' + LD.faNum(LD.db.list('ideas').length) + ')'),
        domains.map((d) => h('button.chip' + (dom === d ? '.on' : ''), { onclick: () => setS('ld.idom', d) }, d + ' (' + LD.faNum(LD.db.list('ideas').filter((x) => x.domain === d).length) + ')')),
        h('button.chip.ghost', { onclick: () => domainEditor() }, '✎ حوزه‌ها')));
    if (view === 'kanban') kanban(el, ideas);
    else if (view === 'matrix') {
      const box = h('div'); el.append(ui.card('ماتریس اثر / سختی — ایده‌های گوشه بالا-راست را اول اجرا کنید', box));
      const live = ideas.filter((x) => !['dropped', 'project'].includes(x.status));
      requestAnimationFrame(() => LD.chart.bubble(box, {
        height: 380, xLabel: 'سختی اجرا ←', yLabel: 'اثر و ارزش', xDomain: [5.5, 0.5], yDomain: [0.5, 5.5], xTicks: [5, 4, 3, 2, 1], yTicks: [1, 2, 3, 4, 5],xFmt: (v) => LD.faNum(Math.round(v)), yFmt: (v) => LD.faNum(Math.round(v)),
        quadrants: [{ label: 'پروژه‌های بزرگ' }, { label: 'سریع و ارزشمند ★', hi: true }, { label: 'وقت‌گیر و کم‌اثر' }, { label: 'کارهای کوچک' }],
        points: live.map((x, i) => ({ x: (Number(x.effort) || 3) + ((i % 3) - 1) * 0.12, y: (Number(x.impact) || 3) + ((i % 2) ? 0.1 : -0.1), fixedR: 9, label: x.title, color: LD.chart.S(domains.indexOf(x.domain) >= 0 ? domains.indexOf(x.domain) % 3 : 0), onclick: () => ideaPage.edit(x), tip: `<b>${LD.esc(x.title)}</b><br>${LD.esc(x.domain || '')}<br>اثر ${x.impact} · سختی ${x.effort}` })),
      }));
    } else {
      el.append(ui.table({ rows: ideas.sort((a, b) => score(b) - score(a)), onRow: (x) => ideaPage.edit(x), cols: [
        { label: 'عنوان', get: (x) => x.title }, { label: 'حوزه', get: (x) => ui.badge(x.domain || '—') },
        { label: 'وضعیت', get: (x) => (IST.find((s) => s[0] === x.status) || IST[0])[1] },
        { label: 'اثر', num: true, get: (x) => LD.faNum(x.impact || 0) }, { label: 'سختی', num: true, get: (x) => LD.faNum(x.effort || 0) },
        { label: 'امتیاز', num: true, get: (x) => LD.faNum(score(x)) }, { label: 'برآورد سود', num: true, get: (x) => x.estIncome ? LD.money(x.estIncome, true) : '—' },
        { label: 'تاریخ', get: (x) => J.fmt(x.createdAt.slice(0, 10)) },
      ] }));
    }
  };
  const domainEditor = () => ui.form({
    title: 'حوزه‌های ایده', value: { list: LD.state.data.settings.domains.map((d) => ({ name: d })) },
    fields: [{ k: 'list', label: 'حوزه‌ها', type: 'list', addLabel: 'حوزه', fields: [{ k: 'name', label: 'نام حوزه', placeholder: 'نام حوزه' }] }],
    onSave: (v) => { LD.db.setSettings({ domains: v.list.map((x) => (x.name || '').trim()).filter(Boolean) }); LD.router.refresh(); },
  });
  LD.pages.ideas = ideaPage;
  LD.IDEA_STATUS = IST;
})();

/* Management views: no duplicate ledger entries or automatic loss penalties. */
'use strict';
(() => {
  const C=LD.coldstore, F=LD.fin, J=LD.J, h=LD.h, ui=LD.ui;
  const num=n=>n==null?'نامشخص':LD.fmt(n,3);
  const money=n=>n==null?'نیازمند رسیدگی':LD.money(n)+' تومان';
  const qty=n=>n==null?'نامشخص':LD.fmt(n/1000,3)+' تن';
  const total=(rows,k)=>LD.sum(rows,r=>r[k]??0);
  const getYear=()=>Number(sessionStorage.getItem('ld.cs21.year'))||C.currentYear();
  const selectYear=()=>h('select',{'aria-label':'فصل کاری سردخانه',onchange:e=>{sessionStorage.setItem('ld.cs21.year',e.target.value);LD.router.refresh();}},[...new Set([getYear(),C.currentYear(),C.currentYear()-1,C.currentYear()+1,...C.records('reservation').map(r=>r.year),...Object.values(LD.state.data.settings).filter(r=>r&&typeof r==='object'&&Array.isArray(r.rows)&&r.stockDate).map(r=>r.year)])].filter(Number.isInteger).sort((a,b)=>b-a).map(y=>h('option',{value:y,selected:y===getYear()},LD.faNum(y)+'–'+LD.faNum(y+1))));
  const refresh=()=>LD.router.refresh();
  const save=fn=>v=>{const e=fn(v);if(e){LD.toast(e,'warn');return false;}refresh();return true;};
  function reservationForm(year,p){
    return ui.form({title:p?'ویرایش پیش‌قرارداد':'پیش‌قرارداد و رزرو ظرفیت',value:p?{...p,codes:p.codes.join('، ')}:{year,date:LD.todayISO(),status:'open'},fields:[
      {k:'personId',label:'باغدار',type:'ref',ref:'people',filter:p=>p.role==='customer',required:true},
      {k:'year',label:'فصل کاری شمسی',type:'number',required:true,half:true},{k:'date',label:'تاریخ رزرو',type:'date',required:true,half:true},
      {k:'reservedKg',label:'وزن درخواستی (کیلوگرم)',type:'number',required:true,half:true},{k:'codes',label:'کدهای محصول (با فاصله یا ویرگول جدا کنید)',required:true},
      {k:'contractRef',label:'شماره مرجع پیش‌قرارداد'},
      {k:'status',label:'وضعیت ورود',type:'select',required:true,options:[['open','در انتظار ورود / ورود ادامه دارد'],['complete','ورود محصول پایان یافته'],['cancelled','رزرو لغو شده']]},
      {k:'note',label:'یادداشت مذاکره',type:'textarea'}],extra:()=>h('p.small.muted',p?'تناژ اعلامی اولیه '+qty(p.originalKg)+'؛ سابقه اصلاحات محفوظ است.':'این رزرو فاکتور یا بدهی ایجاد نمی‌کند.'),onSave:save(v=>C.saveReservation(v,p?.id))});
  }
  function termsForm(r){
    return ui.form({title:'توافق نگهداری کد '+LD.faNum(r.code),value:r.terms||{mode:'seasonal',rate:'',dailyRate:''},fields:[
      {k:'mode',label:'نوع قیمت‌گذاری',type:'select',required:true,options:[['seasonal','دوره‌ای، سپس روزانه'],['daily','روزانه (تومان/کیلو/روز)'],['term','مدت‌دار توافقی'],['fixed','مبلغ کل ثابت']]},
      {k:'rate',label:'نرخ (تومان/کیلو؛ برای مبلغ ثابت کل، تومان)',type:'money',required:true},
      {k:'dailyRate',label:'نرخ روزانه پس از اسفند (تومان/کیلو)',type:'money',show:v=>v.mode==='seasonal'},
      {k:'end',label:'پایان مدت توافقی',type:'date',required:true,show:v=>v.mode==='term'},
      {k:'extraAmount',label:'مبلغ کل توافق روزهای اضافه (تومان)',type:'money',show:v=>v.mode==='term'},
      {k:'extraThrough',label:'توافق روزهای اضافه تا تاریخ',type:'date',show:v=>v.mode==='term'},
      {k:'extraNote',label:'شرح توافق اضافه در فاکتور',type:'textarea',show:v=>v.mode==='term'},
      {k:'note',label:'توضیح قرارداد',type:'textarea'}],onSave:save(v=>C.saveTerms(r.year,r.code,r.name,v))});
  }
  function chargeForm(r,kind){
    return ui.form({title:'ثبت خدمات یا تخفیف کد '+LD.faNum(r.code),value:{kind,date:LD.todayISO()},fields:[
      {k:'kind',label:'نوع',type:'select',required:true,options:[['service','خدمات جانبی'],['discount','تخفیف مبلغ ثابت'],['discountRate','تخفیف نرخ (تومان/کیلو)']]},
      {k:'amount',label:'مبلغ یا نرخ (تومان)',type:'money',required:true},{k:'date',label:'تاریخ',type:'date',required:true},
      {k:'note',label:'شرح (باسکول، سورت، جعبه، سولفور پد یا دلیل تخفیف)',type:'textarea',required:true}],
      extra:()=>{const p=C.reservations(r.year).find(x=>x.id===r.reservationId);return h('div',p&&p.variance<0&&!p.uncertain?h('p.warn',(p.final?'کسری نهایی تعهد: ':'ورود هنوز کامل نشده؛ کسری فعلی: ')+qty(-p.variance)+' نسبت به اعلام اولیه. تصمیم تخفیف با مدیر است.'):null,h('p.small.muted','در دفتر حسابداری یا حساب بانکی تراکنش ایجاد نمی‌شود.'))},onSave:save(v=>C.saveCharge(r.year,r.code,r.name,v))});
  }
  function detail(r){
    const p=C.reservations(r.year).find(x=>x.id===r.reservationId);
    const m=ui.modal({title:'کد محصول '+LD.faNum(r.code)+' — '+r.name,wide:true,body:h('div',
      h('p.muted','شماره قرارداد مرجع: '+r.contracts.map(LD.faNum).join('، ')+' · '+r.products.join('، ')),
      h('div.kpis.sm',ui.kpi('ورودی',qty(r.initial)),ui.kpi('خروج',qty(r.released)),ui.kpi('موجودی',qty(r.remaining)),ui.kpi('جعبه ورودی',num(r.boxUnknown?null:r.boxIn)),ui.kpi('جعبه خروجی',num(r.boxUnknown?null:r.boxOut)),ui.kpi('جعبه مانده',num(r.boxUnknown?null:r.boxLeft))),
      h('div.kpis.sm',ui.kpi('حق‌الحفاظ قبل از تخفیف',money(r.base)),ui.kpi('تخفیف',money(r.discount)),ui.kpi('حق‌الحفاظ نهایی',money(r.fee)),ui.kpi('خدمات جانبی',money(r.services)),ui.kpi('دریافتی کل',money(r.paid)),ui.kpi('مانده کل',money(r.balance))),
      r.alert?h('p.warn','خروج بیش از نصف؛ پیگیری حق‌الحفاظ یا تطبیق دریافت الزامی است.'):null,
      r.serviceAlert?h('p.warn','خدمات جانبی باید پیش از خروج تسویه یا تطبیق شود.'):null,
      r.unknownPaid?h('p.warn','دریافت بدون تفکیک خدمات و حق‌الحفاظ: '+money(r.unknownPaid)+'؛ بدون تخصیص خودکار.'):null,
      r.issues.length?h('p.warn',r.issues.join('؛ ')):null,
      p?h('p', 'پیش‌قرارداد باغدار: اعلام اولیه '+qty(p.originalKg)+' · ورود کل کدهای پیش‌قرارداد '+qty(p.actual)+' · اختلاف '+qty(p.variance)):null,
      h('h4','خدمات و تخفیف'),ui.table({rows:r.charges,empty:'موردی ثبت نشده',cols:[{label:'تاریخ',get:t=>J.fmt(t.date)},{label:'شرح',get:t=>t.note},{label:'نوع',get:t=>({service:'خدمات',discount:'تخفیف مبلغ',discountRate:'تخفیف نرخ/کیلو'})[t.kind]},{label:'تومان',get:t=>LD.money(t.amount)},{label:'',get:t=>h('button.btn.sm',{onclick:async()=>{if(await ui.confirm('این مورد با حفظ سابقه باطل شود؟','ابطال',false)){C.voidCharge(t.id);m.close();refresh();}}},'ابطال')}]}),
      h('h4','دریافت‌های گزارش'),ui.table({rows:r.receipts,empty:'دریافتی تخصیص‌یافته وجود ندارد',cols:[{label:'تاریخ',get:t=>J.fmt(t.date)},{label:'شرح',get:t=>t.desc||'—'},{label:'مبلغ',get:t=>money(t.amount)},{label:'نوع',get:t=>h('button.btn.sm',{onclick:()=>{m.close();ui.form({title:'تخصیص دریافت بدون تغییر مبلغ',value:{allocation:t.allocation},fields:[{k:'allocation',label:'بابت دریافت',type:'select',required:true,options:[['rent','حق‌الحفاظ'],['service','خدمات'],['unallocated','بدون تفکیک']]}],onSave:save(v=>C.allocateReceipt(r.year,r.code,r.name,t,v.allocation))});}},t.allocation==='rent'?'حق‌الحفاظ':t.allocation==='service'?'خدمات':'بدون تفکیک')}]}),
      h('h4','رسیدهای ورود و خروج'),ui.table({rows:r.movements||[],empty:'جزئیات گردش در گزارش فعلی موجود نیست',cols:[{label:'مدرک',get:t=>LD.faNum(t.id||'—')},{label:'تاریخ',get:t=>J.fmt(t.date)},{label:'نوع',get:t=>t.type},{label:'وزن (کیلو)',get:t=>num(t.kg)},{label:'جعبه',get:t=>num(t.box)}]})),
      actions:[h('button.btn',{disabled:r.issues.length>0,onclick:()=>{m.close();termsForm(r);}},'توافق تعرفه'),h('button.btn',{disabled:r.issues.length>0,onclick:()=>{m.close();chargeForm(r,'service');}},'ثبت خدمت'),h('button.btn',{disabled:r.issues.length>0,onclick:()=>{m.close();chargeForm(r,'discount');}},'ثبت تخفیف')]});
  }
  function table(rows){
    return ui.table({rows:rows.slice().sort((a,b)=>Number(b.alert||b.serviceAlert)-Number(a.alert||a.serviceAlert)||(b.balance??0)-(a.balance??0)||Number(a.code)-Number(b.code)),
      empty:'کد محصول یافت نشد',onRow:detail,cols:[
      {label:'کد محصول',get:r=>r.alert||r.serviceAlert?h('span.urgent-contract-code',{'aria-label':'کد محصول '+LD.faNum(r.code)+' — پیگیری فوری'},LD.faNum(r.code)):r.ratio>=.4&&r.ratio<=.5&&r.rentBalance!==0?ui.badge(LD.faNum(r.code),'warn'):LD.faNum(r.code)},
      {label:'باغدار',get:r=>r.name},{label:'محصول',get:r=>r.products.join('، ')||'رزرو'},
      {label:'ورود (تن)',num:true,get:r=>qty(r.initial)},{label:'خروج',get:r=>LD.fmt(r.ratio*100,1)+'٪'},{label:'مانده (تن)',num:true,get:r=>qty(r.remaining)},
      {label:'دریافتی',num:true,get:r=>money(r.paid)},{label:'مانده حساب',num:true,get:r=>r.reserved?'رزرو':money(r.balance)},
      {label:'وضعیت',get:r=>r.alert||r.serviceAlert?ui.badge('پیگیری فوری','bad'):r.review?ui.badge('رسیدگی','warn'):r.reserved?ui.badge('رزرو'):r.balance<=0?ui.badge('تسویه','good'):ui.badge('عادی')}]});
  }
  function panel(tab='codes',compact=false){
    const year=getYear(), a=C.accounts(year), p=C.reservations(year), rows=a.rows;
    if(compact&&!rows.length&&!a.unresolved.length&&!a.pending.length)return null;
    const known=rows.filter(r=>r.balance!==null), due=rows.filter(r=>r.alert||r.serviceAlert), unknown=rows.filter(r=>r.review);
    const unresolved=a.unresolved||[];
    const head=h('div.toolbar',selectYear(),h('span.spacer'),h('button.btn.primary',{onclick:()=>reservationForm(year)},'+ پیش‌قرارداد'));
    if(tab==='growers'){
      const groups=new Map();
      for(const r of rows){const g=groups.get(r.personId||r.name)||{name:r.name,rows:[]};g.rows.push(r);groups.set(r.personId||r.name,g);}
      const list=[...groups.values()];
      const search=h('input.search',{type:'search','aria-label':'جستجوی باغدار',placeholder:'نام باغدار یا کد محصول…'}),result=h('div');
      function draw(){const q=LD.normalize(search.value);result.replaceChildren(ui.table({rows:list.filter(g=>!q||LD.normalize(g.name+' '+g.rows.map(r=>r.code).join(' ')).includes(q)),onRow:g=>ui.modal({title:'پرونده '+g.name,wide:true,body:h('div',table(g.rows),h('h4','سوابق پیش‌قراردادهای فصل‌های گذشته'),ui.table({rows:C.records('reservation').filter(r=>LD.normalize(F.personName(r.personId))===LD.normalize(g.name)),cols:[{label:'فصل',get:r=>LD.faNum(r.year)},{label:'اعلام اولیه',get:r=>qty(r.originalKg)},{label:'رزرو نهایی',get:r=>qty(r.reservedKg)},{label:'وضعیت',get:r=>r.status==='complete'?'ورود پایان یافته':r.status==='cancelled'?'لغو':'باز'}]}))}),cols:[{label:'باغدار',get:g=>g.name},{label:'کدها',get:g=>g.rows.map(r=>LD.faNum(r.code)).join('، ')},{label:'ورودی',get:g=>qty(total(g.rows,'initial'))},{label:'موجودی',get:g=>qty(total(g.rows,'remaining'))},{label:'مانده مشخص',get:g=>money(total(g.rows.filter(r=>r.balance!==null),'balance'))},{label:'رسیدگی',get:g=>LD.faNum(g.rows.filter(r=>r.review||r.alert||r.serviceAlert).length)}]}));}search.addEventListener('input',draw);draw();return ui.card('پرونده باغداران',h('div',head,search,result));
    }
    if(tab==='reservations'){
      const capacity=LD.sum(LD.state.data.settings.coldRooms||[],r=>r.capacityKg), occupied=total(rows,'remaining')+total(unresolved,'remaining'), reserved=total(p,'unused');
      return ui.card('رزرو و تحقق تعهد',h('div',head,h('div.kpis.sm',ui.kpi('ظرفیت تعریف‌شده',capacity?qty(capacity):'تعریف نشده'),ui.kpi('موجودی گزارش',qty(occupied)),ui.kpi('رزرو در انتظار ورود',qty(reserved)),ui.kpi('ظرفیت آزاد برآوردی',capacity?qty(capacity-occupied-reserved):'نامشخص')),
        ui.table({rows:p,onRow:r=>reservationForm(year,r),empty:'پیش‌قرارداد ثبت نشده',cols:[{label:'باغدار',get:r=>F.personName(r.personId)},{label:'کد محصول',get:r=>r.codes.map(LD.faNum).join('، ')},{label:'اعلام اولیه',get:r=>qty(r.originalKg)},{label:'رزرو فعلی',get:r=>qty(r.reservedKg)},{label:'ورود واقعی',get:r=>qty(r.actual)},{label:'اختلاف با اعلام',get:r=>qty(r.variance)},{label:'تحقق',get:r=>LD.fmt(r.ratio*100,1)+'٪'},{label:'وضعیت',get:r=>r.status==='cancelled'?'لغو':r.uncertain?'نیازمند تطبیق':r.final?(r.variance<0?ui.badge('کسری نهایی','warn'):'ورود کامل'):'ورود ادامه دارد'},{label:'تاریخچه',get:r=>h('button.btn.sm',{onclick:()=>ui.modal({title:'سوابق رزرو',body:ui.table({rows:[...(r.history||[]),r],cols:[{label:'تاریخ رزرو',get:x=>J.fmt(x.date)},{label:'مقدار',get:x=>qty(x.reservedKg)},{label:'کدها',get:x=>x.codes.map(LD.faNum).join('، ')},{label:'شرح',get:x=>x.note||'—'}]})})},'مشاهده')}]})));
    }
    const body=h('div',compact?null:head,h('p.small.muted',(a.kind==='accounting'?'منبع: گزارش تطبیق‌یافته حسابداری؛ جدا از دفتر داخلی':'منبع: دفتر داخلی داشبورد')+' · انبار '+J.fmt(a.date)+' · دریافت '+J.fmt(a.receiptDate)+' · خدمات و تخفیف دستی تا امروز؛ برای مانده به‌روز، گزارش جدید وارد کنید.'),
      h('div.kpis.sm',ui.kpi('کدهای محصول',LD.fmt(rows.length)),ui.kpi('موجودی فیزیکی',qty(total(rows,'remaining')+total(unresolved,'remaining'))),ui.kpi('مطالبات مشخص',money(LD.sum(known,r=>Math.max(0,r.balance)))),ui.kpi('پیگیری فوری',LD.fmt(due.length)),ui.kpi('نیازمند رسیدگی',LD.fmt(unknown.length+a.pending.length+unresolved.length))));
    if(compact){body.append(table(due),h('a.link',{href:'#/coldstore',onclick:()=>sessionStorage.setItem('ld.cstab','codes')},'تمام کدهای محصول'));return ui.card('هشدار مدیریتی کد محصول',body);}
    const input=h('input.search',{type:'search','aria-label':'جستجوی کد محصول',placeholder:'کد محصول، باغدار یا شماره قرارداد…'}),out=h('div');let filter='all';
    const draw=()=>{const q=LD.normalize(input.value);out.replaceChildren(table(rows.filter(r=>(!q||LD.normalize([r.code,r.name,...r.products,...r.contracts].join(' ')).includes(q))&&(filter==='all'||filter==='due'&&(r.alert||r.serviceAlert)||filter==='review'&&r.review||filter==='stock'&&r.remaining>0))));};
    input.addEventListener('input',draw);draw();body.append(h('div.seg',[['all','همه'],['due','پیگیری فوری'],['review','رسیدگی'],['stock','موجودی']].map(([v,l])=>h('button',{onclick:()=>{filter=v;draw();}},l))),input,out);
    if(unresolved.length)body.append(h('p.warn','گزارش قدیمی قراردادهای چندکدی یا تکراری دارد؛ مبالغ تقسیم نشده‌اند. گزارش کامل جدید وارد کنید.'),ui.table({rows:unresolved,cols:[{label:'شماره قرارداد',get:r=>LD.faNum(r.code)},{label:'مشتری',get:r=>r.name},{label:'کدها',get:r=>(r.parts||[]).map(LD.faNum).join('، ')},{label:'موجودی',get:r=>qty(r.remaining)}]}));
    if(a.pending.length)body.append(h('h4','موارد نیازمند تطبیق'),ui.table({rows:a.pending,cols:[{label:'مشتری',get:r=>r.name||F.personName(r.personId)},{label:'شرح',get:r=>r.desc||'—'},{label:'مبلغ',get:r=>money(r.amount)},{label:'علت',get:r=>r.reasonReview}]}));
    return ui.card('کدهای محصول',body);
  }
  LD.coldstoreUI={panel,detail,reservationForm,reviewCount:()=>{const a=C.accounts(C.currentYear());return a.kind==='accounting'?a.rows.filter(r=>r.review).length+a.pending.length+a.unresolved.length:0;}};
  const old=LD.coldstoreCollectionPanel;
  LD.coldstoreCollectionPanel=(legacy=false)=>{if(legacy)return old();const p=panel('codes',true);return p?h('div',p,h('details.audit-panel',h('summary','گزارش‌های قبلی (مرجع حسابداری و دفتر داخلی)'),old())):old();};
})();

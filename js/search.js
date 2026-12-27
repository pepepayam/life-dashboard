/* جستجوی محلی فقط‌خواندنی در اطلاعات بازشده؛ بدون شبکه، ذخیره یا نمایه دائمی */
'use strict';
LD.search = (() => {
  const types = Object.freeze({
    people:'اشخاص و مشتریان',transactions:'تراکنش‌ها',accounts:'حساب‌ها',assets:'دارایی‌ها',
    cheques:'چک‌ها',loans:'وام‌ها و اقساط',debts:'طلب و بدهی',csLots:'محموله‌های سردخانه',
    cafeSales:'فروش کافه',projects:'پروژه‌ها',ideas:'ایده‌ها',vault:'اطلاعات کاربردی',
    reminders:'یادآورها',reports:'گزارش‌های ذخیره‌شده'
  });
  const normalize = value => LD.normalize(value).normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'')
    .replace(/ى/g,'ی').replace(/(\d)[,٬](?=\d)/g,'$1').replace(/٫/g,'.').toLowerCase().trim();
  const text = v => typeof v==='string'||typeof v==='number' ? String(v) : '';
  const join = (...v) => v.flat(Infinity).map(text).filter(Boolean).join(' · ');
  const dateText = d => { if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return ''; try{return LD.J.fmt(d);}catch{return '';} };
  const money = n => n!==''&&n!=null&&Number.isFinite(Number(n)) ? LD.money(Number(n))+' تومان' : '';
  const fields = (r,keys) => keys.flatMap(k=>Array.isArray(r[k])?r[k].map(text):[text(r[k])]);
  // Explicit allowlist: no raw record serialization, login tokens, internal IDs, bank info,
  // or confidential vault details. Non-secret document text is searchable but never previewed.
  function find(data, query, type='all') {
    const q=normalize(text(query).slice(0,180));
    if(!data||!q||type!=='all'&&!Object.hasOwn(types,type))return [];
    const terms=q.split(/\s+/).filter(Boolean);
    const rows=col=>Array.isArray(data[col])?data[col]:[];
    const refs=Object.fromEntries(['people','accounts','categories','units','projects'].map(col=>[col,new Map(rows(col).filter(r=>r&&typeof r==='object').map(r=>[r.id,r]))]));
    const ref=(col,id)=>refs[col].get(id)||{};
    const label=(col,id)=>ref(col,id).name||'';
    const person=id=>{const p=ref('people',id);return join(p.name,p.code?'کد '+p.code:'',p.aliases);};
    const result=[];
    for(const [collection,category] of Object.entries(types)){
      if(type!=='all'&&collection!==type)continue;
      for(const r of rows(collection)){
        if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id)continue;
        let title='', detail='', values=[], exact=[];
        const unit=label('units',r.unitId), date=dateText(r.date), account=label('accounts',r.accountId);
        switch(collection){
          case 'people':
            title=text(r.name);detail=join(r.code?'کد '+r.code:'',r.role==='customer'?'مشتری سردخانه':(LD.ROLES||[]).find(x=>x[0]===r.role)?.[1]);
            values=fields(r,['aliases','phone','phone2','address','note']);exact=fields(r,['code','phone','phone2']);break;
          case 'transactions':
            title=text(r.desc)||label('categories',r.categoryId)||'تراکنش';
            detail=join({income:'درآمد دریافت',expense:'هزینه پرداخت',transfer:'انتقال'}[r.type],date,money(r.amount),unit);
            values=[...fields(r,['tags','amount','accountAmount','toAmount']),r.date,account,label('accounts',r.toAccountId),label('categories',r.categoryId),label('projects',r.projectId),person(r.personId)];break;
          case 'accounts':
            title=text(r.name);detail=join(r.bank,unit,{IRT:'تومان',USD:'دلار',EUR:'یورو',GOLD:'طلا'}[r.currency],r.archived?'بایگانی':'');
            values=fields(r,['aliases','kind','currency']);break;
          case 'assets':
            title=text(r.name);detail=join(unit,dateText(r.buyDate),r.sold?'فروخته شده':'');values=fields(r,['kind','note','qty','value','buyPrice','currency']);break;
          case 'cheques':
            title=text(r.desc)||join('چک',label('people',r.personId));detail=join(dateText(r.dueDate),money(r.amount),unit,{pending:'در انتظار',cleared:'وصول شده',bounced:'برگشتی',cancelled:'باطل'}[r.status]);
            values=[...fields(r,['number','bank','amount','dueDate','clearedDate']),dateText(r.clearedDate),account,person(r.personId),label('projects',r.projectId)];exact=fields(r,['number']);break;
          case 'loans':
            title=text(r.title);detail=join(r.lender,unit,dateText(r.firstDue),money(r.installment),r.closed?'تسویه شده':'');
            values=[...fields(r,['note','principal','installment','count','paidCount','firstDue']),account];break;
          case 'debts':
            title=text(r.desc)||join(r.direction==='receivable'?'طلب':'بدهی',label('people',r.personId));
            detail=join(r.direction==='receivable'?'طلب':'بدهی',money(r.amount),date,dateText(r.dueDate),unit,r.settled?'تسویه شده':'');
            values=[person(r.personId),...fields(r,['amount','date','dueDate'])];break;
          case 'csLots': {
            const p=ref('people',r.personId),code=r.code||p.code;
            title=join(r.product,r.variety,p.name)||'محموله سردخانه';
            detail=join(code?'کد '+code:'',r.room,dateText(r.inDate),dateText(r.outDate),r.billing==='seasonal'?'دوره‌ای':null);
            values=[person(r.personId),...fields(r,['partition','weightKg','cartons','note','rate','seasonRate','seasonDailyRate','inDate','outDate','reportDate','inKg','inCartons','outKg','outCartons']),dateText(r.reportDate)];
            exact=[code,p.code,r.partition];break;
          }
          case 'cafeSales':
            title='فروش روزانه کافه';detail=join(date,money(LD.fin.saleTotal(r)));
            values=[...fields(r,['date','customers','cash','card','online','note']),account];break;
          case 'projects':
            title=text(r.name);detail=join(unit,dateText(r.startDate),dateText(r.endDate));
            values=[...fields(r,['desc','budget','expectedReturn','status','startDate','endDate']),...(Array.isArray(r.milestones)?r.milestones.flatMap(x=>x?[x.title,dateText(x.date)]:[]):[]),...(Array.isArray(r.partners)?r.partners.map(x=>x?.name):[])];break;
          case 'ideas':
            title=text(r.title);detail=join(r.domain,unit);values=fields(r,['desc','tags','status','estCost','estIncome']);break;
          case 'vault':
            title=text(r.title);detail=join(unit,dateText(r.expiry));
            values=fields(r,['kind','provider','tags']);
            if(!['secret','account'].includes(r.kind))values.push(...fields(r,['content','expiry','amount']));
            // No number/code or content for secret/account records; no content in any preview.
            break;
          case 'reminders':
            title=text(r.title);detail=join(date,unit,r.done?'انجام شده':'');values=fields(r,['note','date','amount']);break;
          case 'reports':
            title=text(r.name);detail='گزارش ذخیره‌شده';values=[r.config?.title];break;
        }
        title=title||category;
        const head=normalize(title), meta=normalize(join(detail,category)), extra=normalize(join(values,exact));
        const hay=join(head,meta,extra);
        const compact=hay.replace(/\s+/g,'');
        if(!terms.every(t=>hay.includes(t)||compact.includes(t)))continue;
        let score=terms.reduce((n,t)=>n+(head.includes(t)?5:meta.includes(t)?3:1),0);
        if(head===q)score+=30;else if(head.startsWith(q))score+=12;else if(head.includes(q))score+=6;
        if(exact.some(v=>normalize(v)===q||normalize('کد '+text(v))===q))score+=collection==='people'?50:40;
        result.push({collection,id:r.id,category,title,detail,score});
      }
    }
    return result.sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'fa')||a.id.localeCompare(b.id));
  }
  return {types,normalize,find};
})();

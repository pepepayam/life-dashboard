/* Pepe AI — deterministic, local, read-only analysis. No external model or network. */
'use strict';
LD.assistant = (() => {
  const F=LD.fin,J=LD.J;
  const topics=Object.freeze([
    ['finance','وضعیت مالی','درآمد و هزینه و جریان خالص ثبت‌شده'],
    ['compare','مقایسه ماهانه','این ماه تا امروز در برابر ماه قبل تا روز مشابه'],
    ['coldstore','سردخانه','موجودی فعلی، کرایه و مطالبات'],
    ['cafe','کافه','فروش و هزینه و میانگین فروش روزانه'],
    ['due','سررسیدها','معوق و تا ۳۰ روز آینده'],
    ['cash','پیش‌بینی نقدینگی','سه ماه شمسی جاری و بعد؛ برآورد نه تضمین'],
    ['accounts','حساب‌ها و ارز','مانده فعلی به واحد اصلی هر حساب'],
    ['projects','پروژه‌ها','پیشرفت، سرمایه و بازگشت ثبت‌شده'],
  ].map(Object.freeze));
  const money=(label,value)=>({label,value,kind:'money'});
  const count=(label,value)=>({label,value,kind:'number'});
  const within=(x,from,to)=>F.validDate(x)&&(!from||x>=from)&&x<=to;
  const sum=(rows,fn)=>LD.sum(rows,fn);
  const labelOf=id=>topics.find(x=>x[0]===id)?.[1];
  const cleanText=x=>String(x??'').slice(0,180);
  function guard(){
    if(!LD.state?.data||!LD.state.session||LD.state.restoring)throw new Error('ابتدا داشبورد را باز کنید؛ هنگام بازیابی دوباره تلاش کنید.');
    return LD.state.data;
  }
  function range(period,today){
    const p=J.toJalali(today),first=J.toISO(p.jy,p.jm,1),last=LD.addDays(first,-1),prev=J.toJalali(last);
    switch(period){
      case 'month': return [first,today,'این ماه تا امروز'];
      case 'prev': return [...J.monthRange(prev.jy,prev.jm),'ماه قبل'];
      case 'year': return [J.toISO(p.jy,1,1),today,'امسال تا امروز'];
      case '30': return [LD.addDays(today,-29),today,'۳۰ روز اخیر'];
      case 'all': return ['',today,'کل اطلاعات تا امروز'];
      default: throw new Error('بازه انتخاب‌شده معتبر نیست.');
    }
  }
  function analyze(topic,{unitId='all',period='month'}={}){
    const d=guard(),today=LD.todayISO();
    if(!labelOf(topic))throw new Error('این موضوع در نسخه محلی پشتیبانی نمی‌شود.');
    if(unitId!=='all'&&!d.units.some(u=>u.id===unitId))throw new Error('واحد انتخاب‌شده معتبر نیست.');
    if(topic==='coldstore'||topic==='cafe')unitId=topic;
    const [from,to,periodLabel]=range(period,today), inUnit=x=>unitId==='all'||x.unitId===unitId;
    const result={topic,title:labelOf(topic),scope:unitId==='all'?'همه واحدها':F.unitName(unitId),period:periodLabel,from,to,metrics:[],rows:[],notes:[],source:'',empty:false};
    const atToday=()=>{result.period='وضعیت تا امروز';result.from='';result.to=today;};
    const pnl=(a=from,b=to)=>F.pnl({from:a,to:b,unitId});
    const pMetrics=p=>[money('درآمد ثبت‌شده',p.income),money('هزینه ثبت‌شده',p.expense),money('جریان خالص',p.net)];
    const financeNotes=()=>{result.notes.push('این ارقام گردش ثبت‌شده هستند، نه سود حسابداری تعهدی؛ انتقال‌های داخلی در درآمد و هزینه نیستند.');};
    switch(topic){
      case 'finance': {
        const p=pnl();
        result.metrics=pMetrics(p);
        result.empty=!p.inc.length&&!p.exp.length;
        result.source='تراکنش‌ها، فروش روزانه کافه و چک‌های وصول/پاس‌شده';
        financeNotes();break;
      }
      case 'compare': {
        const j=J.toJalali(today),a=J.toISO(j.jy,j.jm,1),p=J.toJalali(LD.addDays(a,-1)),[b]=J.monthRange(p.jy,p.jm);
        const until=J.toISO(p.jy,p.jm,Math.min(j.jd,J.monthLength(p.jy,p.jm)));
        const cur=pnl(a,today),prev=pnl(b,until);
        result.period='مقایسه از ابتدای ماه تا روز مشابه';result.from=a;result.to=today;
        result.metrics=[money('درآمد این ماه',cur.income),money('درآمد دوره قبل',prev.income),money('هزینه این ماه',cur.expense),money('هزینه دوره قبل',prev.expense),money('تغییر جریان خالص',cur.net-prev.net)];
        result.notes.push('دوره قبل: '+J.fmt(b)+' تا '+J.fmt(until)+'. مقایسه با روز مشابه ماه قبل است.');
        result.empty=!cur.inc.length&&!cur.exp.length&&!prev.inc.length&&!prev.exp.length;
        result.source='گردش‌های ثبت‌شده مالی';financeNotes();break;
      }
      case 'coldstore': {
        atToday();
        const lots=F.activeLots(today),debt=F.coldstoreReceivables(),fees=sum(d.csLots,l=>F.lotFee(l,today).fee);
        result.metrics=[count('محموله فعال',lots.length),count('وزن فعال (کیلوگرم)',sum(lots,l=>l.weightKg)),money('کرایه محاسبه‌شده',fees),money('مطالبات مثبت مشتریان',sum(debt,x=>x.balance))];
        result.rows=debt.slice().sort((a,b)=>b.balance-a.balance).slice(0,10).map(x=>({label:cleanText(F.personName(x.personId)),value:x.balance,kind:'money'}));
        result.empty=!d.csLots.length;
        result.source='محموله‌ها، تعرفه ثبت‌شده و دریافت‌های سردخانه';
        if(d.csLots.some(l=>F.lotFee(l,today).invalid))result.notes.push('کرایه برخی قراردادهای دوره‌ای نامعتبر است و در جمع منظور نشده؛ مطالبات نیازمند تطبیق است.');
        if(d.csLots.some(l=>l.warehouseStock))result.notes.push('موجودی فیزیکی مستقل از مبنای مالی قبلی است؛ مطالبات قراردادهای پیوندخورده نیازمند تطبیق هستند.');
        result.notes.push('کرایه محاسبه‌شده تا امروز لزوماً درآمد وصول‌شده یا فاکتور نهایی نیست. محموله صرفاً آماری در مطالبات منظور نمی‌شود. حداکثر ۱۰ مشتری نمایش داده می‌شود.');break;
      }
      case 'cafe': {
        const sales=d.cafeSales.filter(x=>within(x.date,from,to)),days=F.dailySales(sales),total=sum(sales,s=>F.saleTotal(s)),p=pnl();
        result.metrics=[money('فروش روزانه ثبت‌شده',total),money('کل درآمد ثبت‌شده',p.income),money('هزینه ثبت‌شده',p.expense),money('جریان خالص',p.net),count('روز دارای فروش',days.length),money('میانگین فروش در روز ثبت‌شده',days.length?total/days.length:null)];
        result.empty=!sales.length&&!p.inc.length&&!p.exp.length;
        result.source='فروش‌های روزانه کافه و گردش‌های مالی';
        result.notes.push('فروش روزانه بخشی از کل درآمد است؛ این دو را دوباره با هم جمع نکنید. میانگین بر اساس روزهای دارای ثبت فروش است.');financeNotes();break;
      }
      case 'due': {
        atToday();result.period='معوق و ۳۰ روز آینده';result.to=LD.addDays(today,30);
        // Exclude vault: never display vault titles/expiry or secret records in assistant.
        const entries=F.upcoming(30,unitId,{includeVault:false}).filter(x=>F.validDate(x.date));
        result.metrics=[count('تعداد سررسید',entries.length),count('معوق',entries.filter(x=>x.overdue).length),money('پرداخت‌های پیش رو (اقلام ثبت‌شده)',sum(entries.filter(x=>x.sign===-1),x=>x.amount)),money('دریافت‌های پیش رو (اقلام ثبت‌شده)',sum(entries.filter(x=>x.sign===1),x=>x.amount))];
        result.rows=entries.slice(0,15).map(x=>({label:J.fmt(x.date)+' · '+cleanText(x.kind)+' · '+cleanText(x.title),value:x.amount==null?null:Number(x.amount),kind:'money'}));
        result.empty=!entries.length;result.source='چک‌ها، قسط بعدی هر وام، طلب و بدهی و یادآورها';
        result.notes.push('شامل موارد معوق است؛ برای هر وام فقط قسط بعدی نمایش می‌یابد، نه تمام اقساط دوره. موارد صندوق اطلاعات خصوصی نمایش داده نمی‌شوند.');break;
      }
      case 'cash': {
        atToday();const pred=F.cashForecast(unitId,today),n=pred.months;
        result.period='ماه جاری و دو ماه بعد';result.metrics=[money('میانگین خالص عادی سه ماه کامل گذشته',pred.avg),...n.map(x=>money('مانده برآوردی پایان '+x.label,x.closing))];
        result.rows=n.map(x=>({label:x.label+' · چک خروجی و اقساط',value:x.chOut+x.loans,kind:'money'}));
        result.empty=!F.flows().some(inUnit)&&!d.accounts.some(a=>inUnit(a)&&Number(a.opening));
        result.source='مانده حساب‌ها، میانگین گردش عادی گذشته، چک‌های باز و اقساط';
        result.notes.push('برآورد قطعی نیست؛ بدهی و مطالبات بدون چک/قسط و تغییرات آینده را جداگانه بررسی کنید.');break;
      }
      case 'accounts': {
        atToday();
        const accounts=d.accounts.filter(a=>!a.archived&&inUnit(a));
        const missing=accounts.some(a=>!F.rate(a.currency));
        result.metrics=[count('حساب فعال',accounts.length),money(missing?'معادل تومانی حساب‌های دارای نرخ':'معادل تومانی حساب‌ها',F.accountsTotal(unitId))];
        result.rows=accounts.slice(0,30).map(a=>({label:cleanText(a.name)+' · '+cleanText(a.currency||'IRT'),value:F.accountBalance(a,today),kind:(!a.currency||a.currency==='IRT')?'money':'number'}));
        if(missing)result.notes.push('نرخ برخی حساب‌های ارزی ثبت نشده؛ مجموع تومانی ناقص است.');
        result.empty=!accounts.length;result.source='مانده افتتاحیه، گردش‌ها و نرخ‌های ثبت‌شده (نه نرخ آنلاین)';break;
      }
      case 'projects': {
        atToday();
        result.period='کل گردش ثبت‌شده پروژه‌ها';
        const projects=d.projects.filter(inUnit),active=projects.filter(p=>!['done','dropped'].includes(p.status)),stats=projects.map(p=>[p,F.projectStats(p)]);
        result.metrics=[count('پروژه ثبت‌شده',projects.length),count('پروژه فعال',active.length),money('سرمایه ثبت‌شده',sum(stats,x=>x[1].invested)),money('بازگشت ثبت‌شده',sum(stats,x=>x[1].returned))];
        result.rows=stats.slice(0,15).map(([p,x])=>({label:cleanText(p.name)+' · پیشرفت '+LD.pct(x.progress),value:x.profit,kind:'money'}));
        result.empty=!projects.length;result.source='پروژه‌ها، مراحل و گردش‌های مالی پیوندخورده';
        result.notes.push('ارقام پروژه‌ها کل گردش ثبت‌شده‌اند (بازه انتخابی اعمال نمی‌شود)، شامل گردش آینده ثبت‌شده هم ممکن است باشند؛ تاریخ نمایش مبنای مرور است.');break;
      }
    }
    const issues=F.audit();
    if(issues.length)result.notes.push(LD.fmt(issues.length)+' مورد نیازمند تطبیق مالی در داشبورد وجود دارد؛ نتیجه را قطعی تلقی نکنید و گزارش مالی را بررسی کنید.');
    if(result.empty)result.notes.unshift('در این محدوده داده کافی ثبت نشده؛ اعداد صفر به معنی نبود تعهد یا دارایی واقعی نیست.');
    if(result.metrics.some(x=>typeof x.value==='number'&&!Number.isFinite(x.value)))throw new Error('محاسبه معتبر نیست؛ اطلاعات پایه را بررسی کنید.');
    return result;
  }
  function interpret(question,opts={}){
    guard();
    const q=LD.normalize(question).replace(/[؟?!،؛.]/g,' ').trim();
    if(!q||q.length>240)return {error:'سؤال کوتاه (حداکثر ۲۴۰ نویسه) و یکی از موضوع‌های پیشنهادی را انتخاب کنید.'};
    // Never execute commands; fail closed for requests to mutate or expose secret data.
    if(/حذف|پاک کن|ویرایش|اصلاح کن|تغییر بده|ثبت کن|اضافه کن|انتقال بده|ارسال کن|بارگذاری|رمز عبور|توکن|کلید api|شماره کارت|شماره حساب|اطلاعات محرمانه|password|secret|token/i.test(q))return {error:'دستیار فقط خواندنی است؛ تغییر، ارسال داده و نمایش اطلاعات محرمانه را انجام نمی‌دهد.'};
    // Narrow grammar rather than guessing intent from arbitrary keywords.
    // Reject unknown qualifiers (e.g. a category, customer, date, or scenario).
    let core=q.replace(/\s+/g,' ').replace(/^(لطفا|لطفاً) /,'').replace(/ (چقدر بود|چقدر است|چقدر شد|را بررسی کن|را نشان بده|را بگو|چیست)$/,'');
    let selectedPeriod=null;
    const suffix=core.match(/ (ماه قبل|ماه گذشته|امسال|سال جاری|30 روز اخیر|سی روز اخیر|کل دوره|این ماه|ماه جاری)$/);
    // Month comparison has a predefined equal-length interval.
    if(suffix&&!/نسبت به ماه (قبل|گذشته)$/.test(core)){
      const k=suffix[1];
      selectedPeriod=/ماه قبل|ماه گذشته/.test(k)?'prev':/امسال|سال جاری/.test(k)?'year':/30 روز|سی روز/.test(k)?'30':k==='کل دوره'?'all':'month';
      core=core.slice(0,-suffix[0].length);
    }
    const grammar=[
      ['finance',/^(وضعیت مالی( من)?|درآمد و هزینه( من)?|درآمد( من)?|هزینه( های من)?|سود( من)?|جریان خالص)$/],
      ['compare',/^(مقایسه ماهانه|مقایسه ماه ها|مقایسه درآمد و هزینه|تغییر هزینه نسبت به ماه (قبل|گذشته)|درآمد نسبت به ماه (قبل|گذشته))$/],
      ['coldstore',/^(سردخانه|سردخونه|وضعیت سردخانه|مطالبات سردخانه|موجودی سردخانه|بیشترین مطالبات سردخانه)$/],
      ['cafe',/^(کافه|کافه مەکۆ|وضعیت کافه|فروش کافه|هزینه کافه|سود کافه|عملکرد کافه)$/],
      ['due',/^(سررسیدها|تعهدات پیش رو|اقساط و سررسیدها|سررسید اقساط|یادآورها|تعهدات 30 روز آینده)$/],
      ['cash',/^(نقدینگی|پیش بینی نقدینگی|نقدینگی سه ماه آینده|برآورد نقدینگی)$/],
      ['accounts',/^(حساب ها|حساب های ارزی|مانده حساب ها|وضعیت حساب ها|حساب ها و ارز)$/],
      ['projects',/^(پروژه ها|وضعیت پروژه ها|پیشرفت پروژه ها|عملکرد پروژه ها)$/],
    ];
    const topic=grammar.find(([,re])=>re.test(core))?.[0];
    if(!topic)return {error:'این سؤال آزاد در نسخه محلی پشتیبانی نمی‌شود. یکی از موضوع‌های مشخص را انتخاب کنید.'};
    if(selectedPeriod&&!['finance','cafe'].includes(topic))return {error:'این موضوع بازه ثابت یا وضعیت فعلی دارد؛ بازه سؤال قابل اعمال نیست.'};
    return {topic,options:{...opts,period:selectedPeriod||opts.period||'month'}};

  }
  return Object.freeze({topics,analyze,interpret});
})();

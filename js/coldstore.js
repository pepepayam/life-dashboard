/* Product-code management. Operational overlay, never creates ledger transactions.
   Existing version-20 reports and lots remain intact. Each setting is independently
   merged by the existing three-way sync, and included in encrypted backups. */
'use strict';
LD.coldstore = (() => {
  const F=LD.fin, J=LD.J, prefix='cs21:', data=()=>LD.state.data;
  const norm=LD.normalize, sum=(xs,f)=>LD.sum(xs,f);
  const whole=v=>v!==null&&v!==''&&v!==undefined&&F.whole(v);
  const quantity=v=>v!==null&&v!==''&&v!==undefined&&F.nonnegative(v);
  const code=v=>{const s=norm(v);return /^\d{1,15}$/.test(s)?s.replace(/^0+(?=\d)/,''):'';};
  const season=v=>Number.isInteger(Number(v))&&Number(v)>=1300&&Number(v)<=1600;
  const currentYear=()=>J.toJalali(LD.todayISO()).jy-(J.toJalali(LD.todayISO()).jm<=5?1:0);
  const key=(year,c)=>JSON.stringify([Number(year),code(c)]);
  const field=(type,id)=>prefix+type+':'+id;
  const records=(type,d=data())=>Object.entries(d.settings||{}).filter(([k,v])=>k.startsWith(prefix+type+':')&&v&&typeof v==='object').map(([,v])=>v);
  const write=(type,id,v)=>LD.db.setSettings({[field(type,id)]:{...v,id,updatedAt:LD.now()}});
  const personName=id=>LD.db.get('people',id)?.name||'مشتری نامشخص';
  const codeList=v=>String(LD.enNum(v||'')).split(/[\s,،؛;]+/).filter(Boolean).map(code);
  const ownerMatches=(r,p)=>r.personId?r.personId===p.personId:norm(r.name)===norm(personName(p.personId))&&LD.db.list('people').filter(x=>norm(x.name)===norm(r.name)).length===1;

  // All receipts are matched by product code + customer, only falling back
  // to contract references if explicitly permitted and unambiguous.
  function reconcileCodes(stock, receipts, options, year) {
    const groups=new Map(), pending=[], divisor=options.unit==='rial'?10:1;
    for(const r of stock.rows) {
      const c=code(r.partition), id=key(year,c);
      if(!c)throw new Error('کد محصول نامعتبر در گزارش');
      let g=groups.get(id);
      if(!g)groups.set(id,g={key:id,year,code:c,name:r.name,products:[],contracts:[],initial:0,released:0,remaining:0,boxIn:0,boxOut:0,boxLeft:0,movements:[],receipts:[],issues:[]});
      if(norm(g.name)!==norm(r.name))g.issues.push('یک کد محصول به چند مشتری در یک فصل اختصاص یافته است');
      if(!g.products.includes(r.product))g.products.push(r.product);
      if(!g.contracts.includes(r.contract))g.contracts.push(r.contract);
      g.initial+=r.kgIn;g.released+=r.kgOut;g.remaining+=r.kgLeft;g.boxIn+=r.boxIn;g.boxOut+=r.boxOut;g.boxLeft+=r.boxLeft;
      g.movements.push(...r.movements);
    }
    const rows=[...groups.values()];
    for(const r of receipts.rows) {
      if(r.cash%divisor||r.cheque%divisor)throw new Error('مبلغ غیرصحیح پس از تبدیل ریال به تومان');
      const hints=[...norm(r.desc).matchAll(/کد\s*(\d+)/g)].map(x=>code(x[1]));
      const candidates=rows.filter(g=>norm(g.name)===norm(r.name)&&!g.issues.length);
      let match=hints.length?candidates.filter(g=>hints.every(c=>g.code===c)):candidates;
      // In the approved compatibility mode, a reference to a unique contract
      // is allowed only when it maps to exactly one product code.
      if(!match.length&&hints.length&&options.partition==='yes')match=candidates.filter(g=>hints.every(c=>g.contracts.some(n=>code(n)===c)));
      const reason=norm(r.reason).replace(/\s/g,'');
      const item={...r,amount:r.cash/divisor,chequeAmount:r.cheque/divisor,allocation:reason==='حقالحفاظ'?'rent':['خدمات','باسکول','سورت','سورتینگ','فروشجعبه','سولفورپد','خدماتبارگیری'].includes(reason)?'service':'unallocated'};
      if(match.length===1&&!r.cheque)match[0].receipts.push(item);
      else pending.push({...item,candidates:(match.length?match:candidates).map(g=>g.code),reasonReview:r.cheque?'وصول چک نیازمند تأیید':'کد محصول یا مشتری نیازمند تطبیق'});
    }
    return {rows,pending};
  }
  // Old snapshot: no per-partition movements in multi-code contracts. Never
  // divide weights, payments or fees by guesswork. Preserve those rows separately.
  function legacyCodes(s) {
    const rows=[],pending=(s.pending||[]).map(p=>({...p,candidates:(s.rows||[]).filter(r=>(p.candidates||[]).includes(r.code)||norm(r.name)===norm(p.name)).flatMap(r=>r.parts||[])})), unresolved=[];
    for(const r of s.rows||[]) {
      const parts=[...new Set((r.parts||[]).map(code).filter(Boolean))];
      if(parts.length!==1){unresolved.push(r);continue;}
      rows.push({key:key(s.year,parts[0]),year:s.year,code:parts[0],name:r.name,products:[r.product],contracts:[r.code],initial:r.initial,released:r.released,remaining:r.remaining,
        legacyFee:r.fee,receipts:(r.receipts||[]).map(t=>({...t,allocation:'rent'})),issues:(r.balance===null&&r.fee!==null||sum(r.receipts||[],t=>t.amount)!==r.paid)?['تخصیص دریافتی گزارش قبلی نامطمئن است']:[],legacy:true});
    }
    // A repeated code in the old format is deliberately unresolved.
    const dup=new Set(rows.filter((r,i)=>rows.some((x,j)=>i!==j&&x.key===r.key)).map(r=>r.key));
    return {rows:rows.filter(r=>!dup.has(r.key)),pending,unresolved:[...unresolved,...(s.rows||[]).filter(r=>(r.parts||[]).some(c=>dup.has(key(s.year,c))))]};
  }
  function localCodes(year) {
    const groups=new Map(), contracts=new Map(), pending=[];
    for(const l of data().csLots||[]) {
      const p=F.physicalLot(l), c=code(l.partition);
      // Explicit season is necessary for late-Shahrivar bookings. No migration
      // from contract number or customer code.
      const y=Number(l.productYear||l.importSeason||F.seasonBounds(l.inDate)?.year);
      if(y!==year||l.inDate>LD.todayISO())continue;
      if(!c){pending.push({name:personName(l.personId),reasonReview:'محموله بدون کد محصول',id:l.id});continue;}
      const k=key(y,c), g=groups.get(k)||{key:k,year:y,code:c,name:personName(l.personId),personId:l.personId,products:[],contracts:[],lots:[],initial:0,released:0,remaining:0,boxIn:0,boxOut:0,boxLeft:0,movements:[],receipts:[],issues:[]};
      if(g.personId!==l.personId)g.issues.push('کد محصول مشترک بین دو مشتری');
      if(!g.products.includes(p.product))g.products.push(p.product);
      if(!g.contracts.includes(l.code))g.contracts.push(l.code);
      const total=l.stockOnly||l.warehouseStock?Number(p.inKg):Number(p.weightKg);
      const left=p.outDate&&p.outDate<=LD.todayISO()?0:Number(p.weightKg);
      if(!quantity(total)||!quantity(left)||total<left)g.issues.push('وزن ورودی یا خروج نامشخص');
      else {g.initial+=total;g.released+=total-left;g.remaining+=left;}
      const boxes=l.stockOnly||l.warehouseStock?Number(p.inCartons):Number(p.cartons), leftBoxes=p.outDate&&p.outDate<=LD.todayISO()?0:Number(p.cartons);
      if(quantity(boxes)&&quantity(leftBoxes)&&boxes>=leftBoxes){g.boxIn+=boxes;g.boxOut+=boxes-leftBoxes;g.boxLeft+=leftBoxes;}else g.boxUnknown=true;
      if(p.importMovements?.length)g.movements.push(...p.importMovements);
      else if(!l.stockOnly&&!l.warehouseStock&&F.validDate(l.inDate)){g.movements.push({date:l.inDate,type:'ورود',kg:total});if(p.outDate&&p.outDate<=LD.todayISO())g.movements.push({date:p.outDate,type:'خروج',kg:total});}
      g.lots.push(l);groups.set(k,g);
      const old=F.coldstoreContractKey(l);if(old){if(!contracts.has(old))contracts.set(old,new Set());contracts.get(old).add(k);}
    }
    for(const t of F.flows().filter(t=>F.coldstoreRentPayment(t)&&t.date<=LD.todayISO())){
      if(t.csContractKey){try{if(JSON.parse(t.csContractKey)[1]!==year)continue;}catch(_){/* malformed reference remains unallocated */}}
      const matches=contracts.get(t.csContractKey), candidates=[...groups.values()].filter(g=>g.personId===t.personId);
      const g=matches?.size===1?groups.get([...matches][0]):null;
      if(g&&g.personId===t.personId&&!g.issues.length)g.receipts.push({...t,allocation:'rent'});
      else if(candidates.length)pending.push({...t,candidates:candidates.map(g=>g.code),reasonReview:'دریافت دفتر داخلی بدون کد محصول یکتا'});
    }
    return {rows:[...groups.values()],pending,unresolved:[]};
  }
  function source(year) {
    const s=data().settings.csAccountingSnapshot;
    const archived=data().settings[field('snapshot',year)];
    const snap=Number(s?.year)===year?s:archived;
    if(snap) {
      const p=snap.productCodes||legacyCodes(snap);
      return {...p,unresolved:p.unresolved||[],date:snap.stockDate,receiptDate:snap.receiptDate,options:snap.options||{},kind:'accounting'};
    }
    return {...localCodes(year),date:LD.todayISO(),receiptDate:LD.todayISO(),options:{},kind:'local'};
  }
  // Per-day kg exposure from chronological stock movements; exits are billed
  // through their day (inclusive). No FIFO or customer-level guesswork.
  function kgDays(g,from,to) {
    if(!F.validDate(from)||!F.validDate(to)||!g.movements?.length)return null;
    if(Math.abs(sum(g.movements.filter(m=>m.type==='ورود'),m=>m.kg)-g.initial)>1e-6||Math.abs(sum(g.movements.filter(m=>m.type==='خروج'),m=>m.kg)-g.released)>1e-6)return null;
    if(to<from)return 0;
    const byDay=new Map();
    for(const m of g.movements){
      if(!F.validDate(m.date)||!quantity(m.kg)||!['ورود','خروج'].includes(m.type))return null;
      if(m.date>to)continue;
      const d=byDay.get(m.date)||{in:0,out:0};d[m.type==='ورود'?'in':'out']+=Number(m.kg);byDay.set(m.date,d);
    }
    let stock=0,days=0,prev=null;
    for(const [date,v] of [...byDay].sort((a,b)=>a[0].localeCompare(b[0]))){
      if(prev&&date>from){const start=prev>=from?prev:from;days+=stock*Math.max(0,LD.daysBetween(start,date)-(prev>=from?1:0));}
      stock+=v.in;
      if(date>=from)days+=stock;
      stock-=v.out;if(stock< -1e-6)return null;
      prev=date;
    }
    if(prev&&to>prev){const start=prev>=from?prev:from;days+=stock*(LD.daysBetween(start,to)+(prev<from?1:0));}
    return Number.isFinite(days)?days:null;
  }
  function defaultRate(g,o){
    if(g.products.length!==1)return null;
    const product=norm(g.products[0]);
    if(F.isAppleProduct(product)){
      if(/درجه\s*2(?:$|\s)/.test(product))return o.grade2;
      if(/درجه\s*1(?:$|\s)/.test(product)||o.generic==='grade1')return o.grade1;
    } else if(/^انگور(?:$|\s)/.test(product))return o.grape;
    else if(/^خرما(?:$|\s)/.test(product))return o.dateRate;
    return null;
  }
  function fee(g,terms,src) {
    if(g.issues.length||!quantity(g.initial))return null;
    if(!g.initial)return null; // an empty reservation is not a charge
    const value=n=>Number.isSafeInteger(Math.round(n))&&n>=0?Math.round(n):null;
    if(!terms){
      if(g.legacy)return g.legacyFee??null;
      if(src.kind==='local'){
        if(g.lots?.some(l=>l.stockOnly||l.warehouseStock||l.basis!=='kg'||!F.lotRateKnown(l)||F.lotFee(l).invalid))return null;
        return g.lots?.length?value(sum(g.lots,l=>F.lotFee(l).fee)):null;
      }
      const r=defaultRate(g,src.options);
      if(!F.positive(r)||src.options.early!=='yes'&&g.movements?.some(m=>m.type==='ورود'&&m.date<J.toISO(g.year,7,1)))return null;
      const end=J.toISO(g.year,12,J.monthLength(g.year,12));
      if(src.date>end&&kgDays(g,J.toISO(g.year+1,1,1),src.date)!==0)return null;
      return value(g.initial*r);
    }
    if(!whole(terms.rate))return null;
    let amount;
    if(terms.mode==='fixed')amount=Number(terms.rate);
    else if(terms.mode==='daily'){
      const first=g.movements?.map(m=>m.date).sort()[0],days=kgDays(g,first,src.date);
      if(days===null)return null;amount=days*terms.rate;
    }else if(terms.mode==='seasonal'){
      amount=g.initial*terms.rate;
      const from=J.toISO(g.year+1,1,1);
      if(src.date>=from){const days=kgDays(g,from,src.date);if(days===null||days>0&&!whole(terms.dailyRate))return null;amount+=days*Number(terms.dailyRate||0);}
    }else if(terms.mode==='term'){
      amount=g.initial*terms.rate;
      const days=src.date>terms.end?kgDays(g,new Date(Date.parse(terms.end+'T00:00:00Z')+86400000).toISOString().slice(0,10),src.date):0;
      if(days!==0){if(!whole(terms.extraAmount)||!terms.extraNote||!F.validDate(terms.extraThrough)||terms.extraThrough<src.date)return null;amount+=Number(terms.extraAmount);}
    }else return null;
    return value(amount);
  }
  // Display-only metadata is keyed by season, code and owner. Never rewrite
  // the original accounting product, identity, stock movements or receipts.
  const profileId=r=>JSON.stringify([r.key,norm(r.name),r.personId||'']);
  function saveProfile(year,c,name,personId,v,expected=null){
    const rows=accounts(year).rows.filter(r=>r.code===c&&norm(r.name)===norm(name)&&(r.personId||'')===(personId||''));
    if(rows.length!==1||rows[0].issues.some(x=>/مشتری|مالک|پیش‌قرارداد/.test(x)))return 'مالک یا کد محصول نیازمند تطبیق است';
    const r=rows[0],id=profileId(r),old=records('profile').find(x=>x.id===id);
    if(JSON.stringify(old||null)!==JSON.stringify(expected||null))return 'مشخصات در این فاصله تغییر کرده؛ فرم را دوباره باز کنید';
    if(typeof v.label!=='string'||typeof v.note!=='string'||v.label.length>120||v.note.length>2000)return 'عنوان تکمیلی حداکثر ۱۲۰ و یادداشت حداکثر ۲۰۰۰ نویسه باشد';
    write('profile',id,{key:r.key,name:r.name,personId:r.personId||'',label:v.label.trim(),note:v.note.trim()});
    return null;
  }
  // Operational count corrections are separate from imported documents and financial quantities.
  const boxFingerprint=(r,src)=>JSON.stringify([src.kind,r.key,r.name,r.personId||'',r.boxUnknown||false,r.boxIn??null,r.boxOut??null,r.boxLeft??null,r.initial,r.released,r.remaining,r.contracts,r.movements||[],(r.lots||[]).map(l=>[l.id,l.cartons,l.inCartons,l.outDate||null])]);
  function saveBoxes(r,v){
    const a=accounts(r.year), fresh=a.rows.find(x=>x.key===r.key&&profileId(x)===profileId(r));
    if(!fresh||fresh.reserved||fresh.issues.some(x=>/مشتری|مالک|پیش‌قرارداد/.test(x)))return 'مالک یا کد محصول نیازمند تطبیق است';
    if(fresh.boxFingerprint!==r.boxFingerprint||JSON.stringify(fresh.boxCorrection)!==JSON.stringify(r.boxCorrection))return 'گزارش یا اصلاح قبلی تغییر کرده؛ فرم را دوباره باز کنید';
    if(!whole(v.boxIn)||!whole(v.boxOut)||Number(v.boxOut)>Number(v.boxIn)||typeof v.note!=='string'||!v.note.trim()||v.note.length>1000)return 'تعداد صحیح ورود و خروج (خروج حداکثر ورود) و توضیح اصلاح لازم است';
    const old=fresh.boxCorrection,id=profileId(fresh);
    write('boxes',id,{key:fresh.key,name:fresh.name,personId:fresh.personId||'',fingerprint:fresh.boxFingerprint,original:fresh.rawBoxes,
      boxIn:Number(v.boxIn),boxOut:Number(v.boxOut),boxLeft:Number(v.boxIn)-Number(v.boxOut),note:v.note.trim(),
      history:old?[...(old.history||[]),Object.fromEntries(Object.entries(old).filter(([k])=>k!=='history'))]:[]});
    return null;
  }
  function accounts(year=currentYear()){
    const src=source(year), reserves=records('reservation').filter(r=>r.year===year&&r.status!=='cancelled');
    const rows=src.rows.map(r=>({...r,issues:[...(r.issues||[])]}));
    for(const p of reserves)for(const c of p.codes){
      const r=rows.find(x=>x.code===c);
      if(r){if(r.reservationId&&r.reservationId!==p.id)r.issues.push('کد محصول هم‌زمان در دو پیش‌قرارداد ثبت شده است');else if(!ownerMatches(r,p))r.issues.push('مالک کد در پیش‌قرارداد و گزارش متفاوت است');else r.reservationId=p.id;}
      else rows.push({key:key(year,c),year,code:c,name:personName(p.personId),personId:p.personId,reservationId:p.id,products:[],contracts:[],initial:0,released:0,remaining:0,receipts:[],issues:[],reserved:true});
    }
    const profiles=new Map(records('profile').map(p=>[p.id,p])), boxes=new Map(records('boxes').map(p=>[p.id,p]));
    for(const r of rows){
      r.profile=profiles.get(profileId(r))||null;
      r.boxFingerprint=boxFingerprint(r,src);
      r.rawBoxes={boxIn:r.boxUnknown?null:r.boxIn??null,boxOut:r.boxUnknown?null:r.boxOut??null,boxLeft:r.boxUnknown?null:r.boxLeft??null};
      r.boxCorrection=boxes.get(profileId(r))||null;
      const validBoxes=[r.rawBoxes.boxIn,r.rawBoxes.boxOut,r.rawBoxes.boxLeft].every(whole)&&r.rawBoxes.boxIn-r.rawBoxes.boxOut===r.rawBoxes.boxLeft;
      r.boxStale=!!r.boxCorrection&&r.boxCorrection.fingerprint!==r.boxFingerprint;
      const corrected=r.boxCorrection&&!r.boxStale&&!r.issues.some(x=>/مشتری|مالک|پیش‌قرارداد/.test(x));
      r.boxReview=!r.reserved&&!corrected&&(!validBoxes||r.boxStale);
      if(corrected)Object.assign(r,{boxUnknown:false,boxIn:r.boxCorrection.boxIn,boxOut:r.boxCorrection.boxOut,boxLeft:r.boxCorrection.boxLeft});
      const terms=records('terms').find(t=>t.key===r.key);
      // A code can be reassigned; financial terms are owner-bound.
      const matches=t=>t.key===r.key&&norm(t.name)===norm(r.name);
      const verifiedTerms=terms&&matches(terms)?terms:null;
      if(terms&&!verifiedTerms)r.issues.push('مالک تعرفه توافقی با گزارش یکسان نیست');
      const charges=records('charge').filter(t=>matches(t)&&!t.void&&t.date<=LD.todayISO());
      const stale=records('charge').some(t=>t.key===r.key&&!matches(t)&&!t.void);
      if(stale)r.issues.push('خدمات یا تخفیف برای مالک قبلی این کد ثبت شده است');
      const base=fee(r,verifiedTerms,src),services=sum(charges.filter(t=>t.kind==='service'),t=>t.amount);
      const discount=Math.round(sum(charges.filter(t=>t.kind==='discount'),t=>t.amount)+sum(charges.filter(t=>t.kind==='discountRate'),t=>t.amount*r.initial));
      const discounted=base!==null&&discount<=base?base-Math.round(discount):null;
      r.receipts=r.receipts.map(t=>{const a=records('allocation').find(a=>a.key===r.key&&a.name===r.name&&a.fingerprint===receiptFingerprint(t));return a?{...t,allocation:a.allocation}:t;});
      const paid=sum(r.receipts,t=>t.amount),rentPaid=sum(r.receipts.filter(t=>t.allocation==='rent'),t=>t.amount),servicePaid=sum(r.receipts.filter(t=>t.allocation==='service'),t=>t.amount);
      const unknownPaid=paid-rentPaid-servicePaid;
      const pending=src.pending.some(t=>t.candidates?.map(code).includes(r.code)||(!t.candidates?.length&&norm(t.name)===norm(r.name)));
      const uncertain=r.issues.length>0||pending;
      const combined=discounted===null?null:discounted+services-paid;
      const balance=uncertain||!Number.isSafeInteger(combined)?null:combined;
      const rentBalance=discounted===null||uncertain||unknownPaid>0?null:Math.max(0,discounted-rentPaid);
      const serviceBalance=uncertain||unknownPaid>0?null:Math.max(0,services-servicePaid);
      const ratio=r.initial>0?r.released/r.initial:0;
      Object.assign(r,{terms:verifiedTerms,charges,base,discount:Math.round(discount),fee:discounted,services,paid,rentPaid,servicePaid,unknownPaid,balance,rentBalance,serviceBalance,ratio,
        alert:!r.reserved&&r.initial>0&&r.released-r.initial/2>Number.EPSILON*Math.max(1,r.initial)*8&&(rentBalance===null||rentBalance>0),
        serviceAlert:services>0&&(serviceBalance===null||serviceBalance>0),review:r.boxReview||uncertain||(!r.reserved&&discounted===null)||unknownPaid>0});
    }
    return {...src,rows};
  }
  // The accounting snapshot is an operational source, not a settlement of the
  // old ledger. Archive only duplicate alerts for unpriced historical imports.
  // A reversible source selection, not a settlement or deletion. Scope is
  // limited to a complete current-season report and frozen legacy notices.
  function reportContext(){
    const snap=data().settings.csAccountingSnapshot,year=currentYear();
    if(!snap?.productCodes||Number(snap.year)!==year||
      !F.validDate(snap.stockDate)||snap.stockDate>LD.todayISO()||
      !F.validDate(snap.receiptDate)||snap.receiptDate>snap.stockDate||
      !F.validDate(snap.receiptFrom)||snap.receiptFrom>snap.receiptDate||snap.receiptFrom>J.toISO(year,7,1))return null;
    const a=accounts(year);
    if(a.kind!=='accounting'||!a.rows.length||a.unresolved.length)return null;
    return {year,snap,rows:a.rows};
  }
  function sourceMode(ctx=reportContext()){
    const m=ctx&&data().settings[field('sourceMode',ctx.year)];
    return m?.enabled===true&&Array.isArray(m.notices)?m:null;
  }
  function legacyFingerprint(i){
    const g=i.group;
    const lots=(i.lotIds||[]).map(id=>LD.db.get('csLots',id)).filter(Boolean)
      .sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    return JSON.stringify([i.key,i.date,i.reasons,lots,g?.paid,g?.unallocated,g?.manualFee]);
  }
  function reportOnlyCandidate(i,ctx,flows,people){
    if(!ctx)return false;
    if(i.key==='import-issue')return i.reasons.every(r=>r.type==='import');
    const g=i.group,{year,snap,rows}=ctx;
    if(!g||g.year!==year||g.legacy||g.unallocated||g.paid!==0||g.manualFee!==null||
      !i.reasons.every(r=>['fee','weight'].includes(r.type)))return false;
    const owner=norm(personName(g.personId)),contract=code(g.code);
    if(!owner||!contract||!g.lots.length||people.filter(p=>norm(p.name)===owner).length!==1)return false;
    if(flows.some(t=>t.unitId==='coldstore'&&t.personId===g.personId&&
      (!F.validDate(t.date)||t.date>=J.toISO(year,6,1))))return false;
    const parts=new Set();
    for(const l of g.lots){
      const part=code(l.partition);
      if(!part||parts.has(part)||l.collectionFee||l.importKey!==l.code+'/'+l.partition||
        Number(l.importSeason??year)!==year||!F.validDate(l.reportDate)||l.reportDate>snap.stockDate||
        !F.validDate(l.inDate)||l.inDate>snap.stockDate||
        l.outDate&&(!F.validDate(l.outDate)||l.outDate>snap.stockDate)||
        l.warehouseStock&&(!F.validDate(l.warehouseStock.date)||l.warehouseStock.date>snap.stockDate))return false;
      const match=rows.filter(r=>r.code===part&&norm(r.name)===owner&&r.contracts.length===1&&code(r.contracts[0])===contract);
      if(match.length!==1||match[0].review||match[0].reserved)return false;
      parts.add(part);
    }
    const reportParts=rows.filter(r=>norm(r.name)===owner&&r.contracts.some(c=>code(c)===contract));
    return reportParts.length===parts.size&&reportParts.every(r=>parts.has(r.code));
  }
  function setReportOnly(enabled){
    const year=currentYear(),ctx=reportContext();
    if(enabled&&!ctx)return 'گزارش کامل فصل جاری برای انتخاب مرجع لازم است';
    const flows=F.flows(),people=LD.db.list('people');
    const notices=enabled?F.coldstoreReviewItems().filter(i=>reportOnlyCandidate(i,ctx,flows,people))
      .map(i=>({key:i.key,fingerprint:legacyFingerprint(i)})):[];
    LD.db.setSettings({[field('sourceMode',year)]:{enabled:!!enabled,notices,updatedAt:LD.now()}});
    return null;
  }
  function splitLegacyReviews(items=F.coldstoreReviewItems()){
    const active=[],covered=[],reference=[],inactive=[],cache=new Map(),snap=data().settings.csAccountingSnapshot;
    const flows=F.flows(),people=LD.db.list('people');
    const ctx=reportContext(),mode=sourceMode(ctx),frozen=new Map((mode?.notices||[]).map(n=>[n.key,n.fingerprint]));
    // Identity coverage and exact historical reconciliation are different.
    // A reference-backed old ledger is NOT a reconciled or settled ledger.
    function coverage(i){
      const g=i.group;
      if(!g||!snap?.productCodes||g.year!==Number(snap.year)||!F.validDate(snap.stockDate)||snap.stockDate>LD.todayISO()||
        !F.validDate(snap.receiptDate)||snap.receiptDate>snap.stockDate||!F.validDate(snap.receiptFrom)||snap.receiptFrom>snap.receiptDate||snap.receiptFrom>J.toISO(g.year,7,1)||
        !g.code||g.legacy||g.unallocated||g.manualFee!==null||g.paid!==0)return false;
      const owner=norm(personName(g.personId));
      if(!g.personId||!owner||people.filter(p=>norm(p.name)===owner).length!==1)return false;
      // Even receipts or services independently entered into the old ledger
      // must remain visible rather than assume they appear in the report.
      if(flows.some(t=>t.unitId==='coldstore'&&t.personId===g.personId&&
        (!F.validDate(t.date)||t.date>=J.toISO(g.year,6,1))))return false;
      if(!cache.has(g.year))cache.set(g.year,accounts(g.year));
      const a=cache.get(g.year);
      if(a.kind!=='accounting'||a.unresolved.length)return false;
      const contract=code(g.code),parts=new Set();let exact=true;
      if(!contract||!g.lots.length)return false;
      for(const l of g.lots){
        const part=code(l.partition);
        if(!part||parts.has(part)||l.collectionFee||
          !l.importKey||l.importKey!==l.code+'/'+l.partition||
          !F.validDate(l.reportDate)||l.reportDate>snap.stockDate||
          !F.validDate(l.inDate)||l.inDate>snap.stockDate||
          l.outDate&&(!F.validDate(l.outDate)||l.outDate>snap.stockDate)||
          l.warehouseStock&&(!F.validDate(l.warehouseStock.date)||l.warehouseStock.date>snap.stockDate)||
          Number(l.importSeason??g.year)!==g.year)return false;
        if(!l.stockOnly||l.warehouseStock||l.rate!==0)exact=false;
        parts.add(part);
        const matches=a.rows.filter(r=>r.code===part&&norm(r.name)===owner&&
          r.contracts.length===1&&code(r.contracts[0])===contract);
        if(matches.length!==1)return false;
        const r=matches[0];
        if(r.review||r.reserved||r.balance===null||r.fee===null||
          ![r.initial,r.released,r.remaining].every(quantity)||r.initial<=0||
          Math.abs(r.initial-r.released-r.remaining)>0.01||!r.movements?.length)return false;
        const identity=m=>JSON.stringify([String(m.id),m.type,m.date,m.box,m.kg]);
        const movements=new Set(r.movements.map(identity));
        if([...(l.importMovements||[]),...(l.warehouseStock?.movements||[])].some(m=>!movements.has(identity(m))))return false;
        // Differences in summaries or older tariff/product labels are not
        // evidence of exact reconciliation. Keep them inspectable separately.
        if(!r.products.some(p=>norm(p)===norm(l.product)))exact=false;
        if(quantity(l.inKg)&&r.initial+0.01<Number(l.inKg))return false;
        if(!l.outDate&&quantity(l.inKg)&&quantity(l.weightKg)&&
          r.released+0.01<Number(l.inKg)-Number(l.weightKg))return false;
      }
      const reportParts=a.rows.filter(r=>norm(r.name)===owner&&r.contracts.some(c=>code(c)===contract));
      if(reportParts.length!==parts.size||!reportParts.every(r=>parts.has(r.code)))return false;
      return exact?'covered':'reference';
    }
    for(const i of items){
      if(frozen.get(i.key)===legacyFingerprint(i)&&reportOnlyCandidate(i,ctx,flows,people)){inactive.push(i);continue;}
      const kind=i.reasons.every(r=>r.type==='fee'||r.type==='weight')&&coverage(i);
      if(kind==='covered')covered.push(i);
      else if(kind==='reference')reference.push(i);
      else active.push(i);
    }
    return {active,covered,reference,inactive};
  }
  // Review marks are view metadata only. An archive mark cannot exclude an
  // active warning; eligibility is always computed again from actual evidence.
  function reviewInbox(){
    const {active,covered,reference,inactive}=splitLegacyReviews(),snap=data().settings.csAccountingSnapshot,marks=data().settings;
    let reportRows;
    function decorate(i,isCovered){
      const lots=(i.lotIds||[]).map(id=>LD.db.get('csLots',id)).filter(Boolean).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
      let evidence=null;
      if(isCovered){
        if(!reportRows)reportRows=accounts(i.year).rows;
        const parts=new Set(lots.map(l=>code(l.partition)));
        evidence=[snap.year,snap.stockDate,snap.receiptDate,snap.receiptFrom,snap.options,
          reportRows.filter(r=>parts.has(r.code)).sort((a,b)=>a.code.localeCompare(b.code)).map(r=>[
            r.code,r.name,r.contracts,r.products,r.initial,r.released,r.remaining,r.boxIn,r.boxOut,r.boxLeft,
            r.movements,r.receipts,r.fee,r.paid,r.balance,r.terms,r.charges,r.boxCorrection])];
      }
      const g=i.group;
      const fingerprint=JSON.stringify([i.key,i.date,i.reasons,lots,g?.paid,g?.balance,g?.unallocated,evidence]);
      const mark=marks[field('reviewMark',i.key)];
      const status=mark?.fingerprint===fingerprint&&mark.mode===(isCovered?'archive':'seen')?mark.mode:null;
      return {...i,reviewFingerprint:fingerprint,reviewStatus:status,reviewDate:status?mark.updatedAt:null};
    }
    const a=active.map(i=>decorate(i,false)),c=covered.map(i=>decorate(i,true));
    return {active:a,covered:c.filter(i=>i.reviewStatus!=='archive'),archived:c.filter(i=>i.reviewStatus==='archive'),reference:reference.map(i=>decorate(i,false)),inactive:inactive.map(i=>decorate(i,false))};
  }
  // All-or-nothing: validate the complete selection against current state,
  // including after a sync or a confirmation dialog; do not write stale marks.
  function markReviews(selection,mode){
    if(!['seen','archive','restore'].includes(mode)||!Array.isArray(selection)||!selection.length||
      new Set(selection.map(x=>x?.key)).size!==selection.length)return 'انتخاب اعلان معتبر نیست';
    const inbox=reviewInbox(),allowed=mode==='archive'?inbox.covered:mode==='restore'?inbox.archived:inbox.active;
    const map=new Map(allowed.map(i=>[i.key,i])),patch={};
    for(const item of selection){
      const fresh=map.get(item?.key);
      if(!fresh||fresh.reviewFingerprint!==item?.reviewFingerprint)return 'وضعیت اعلان تغییر کرده است؛ دوباره بررسی کنید';
      patch[field('reviewMark',fresh.key)]={id:fresh.key,mode:mode==='restore'?'none':mode,fingerprint:fresh.reviewFingerprint,updatedAt:LD.now()};
    }
    LD.db.setSettings(patch);
    return null;
  }
  function reservations(year=currentYear()){
    const a=accounts(year);
    return records('reservation').filter(p=>p.year===year).map(p=>{
      const matches=a.rows.filter(r=>r.reservationId===p.id&&!r.issues.length), actual=sum(matches,r=>r.initial);
      return {...p,actual,variance:actual-p.originalKg,ratio:actual/p.originalKg,
        unused:p.status==='open'?Math.max(0,p.reservedKg-actual):0,final:p.status==='complete',uncertain:a.rows.some(r=>p.codes.includes(r.code)&&r.issues.length>0)||a.unresolved.some(r=>(r.parts||[]).some(c=>p.codes.includes(code(c))))};
    });
  }
  function saveReservation(v,id=null){
    const old=records('reservation').find(p=>p.id===id), year=Number(v.year), codes=codeList(v.codes), p=LD.db.get('people',v.personId);
    if(!season(year)||!p||!F.positive(v.reservedKg)||!codes.length||codes.some(c=>!c)||new Set(codes).size!==codes.length||!['open','complete','cancelled'].includes(v.status)||!F.validDate(v.date))return 'فصل، مشتری، وزن و کدهای معتبر و غیرتکراری لازم است';
    if(old&&(old.year!==year||old.personId!==v.personId))return 'فصل و مشتری پیش‌قرارداد قابل بازنویسی نیست';
    const other=records('reservation').filter(r=>r.year===year&&r.id!==id&&r.status!=='cancelled');
    if(other.some(r=>r.codes.some(c=>codes.includes(c))))return 'کد محصول در پیش‌قرارداد دیگری در این فصل رزرو شده است';
    const a=source(year);
    if(a.rows.some(r=>codes.includes(r.code)&&!ownerMatches(r,{personId:v.personId})))return 'کد موجود در گزارش متعلق به مشتری دیگری است';
    if(old&&a.rows.some(r=>old.codes.includes(r.code)&&r.initial>0&&(v.status==='cancelled'||!codes.includes(r.code))))return 'کد دارای ورود محصول قابل حذف یا لغو نیست';
    const entry={year,personId:v.personId,codes,reservedKg:Number(v.reservedKg),date:v.date,status:v.status,note:String(v.note||''),contractRef:String(v.contractRef||'')};
    write('reservation',id||LD.uid(),{...entry,originalKg:old?.originalKg??entry.reservedKg,history:old?[...(old.history||[]),Object.fromEntries(Object.entries(old).filter(([k])=>k!=='history'))]:[]});
    return null;
  }
  function saveTerms(year,c,name,v){
    const a=accounts(year),r=a.rows.find(r=>r.code===c&&norm(r.name)===norm(name));
    if(!r||r.issues.length||!['seasonal','daily','term','fixed'].includes(v.mode)||!whole(v.rate))return 'کد محصول یا تعرفه معتبر نیست';
    if(v.mode==='seasonal'&&v.dailyRate!==''&&v.dailyRate!=null&&!whole(v.dailyRate))return 'نرخ روزانه نامعتبر است';
    if(v.mode==='term'&&(!F.validDate(v.end)||(v.extraAmount!==''&&v.extraAmount!=null&&(!whole(v.extraAmount)||!F.validDate(v.extraThrough)||v.extraThrough<v.end||!String(v.extraNote||'').trim()))))return 'پایان دوره و مبلغ، تاریخ و توضیح توافق اضافه را بررسی کنید';
    write('terms',r.key,{key:r.key,name:r.name,mode:v.mode,rate:Number(v.rate),dailyRate:v.dailyRate??'',end:v.end??'',extraAmount:v.extraAmount??'',extraThrough:v.extraThrough??'',extraNote:String(v.extraNote||''),note:String(v.note||'')});return null;
  }
  function saveCharge(year,c,name,v){
    const r=accounts(year).rows.find(r=>r.code===c&&norm(r.name)===norm(name));
    if(!r||r.issues.length||!['service','discount','discountRate'].includes(v.kind)||!whole(v.amount)||!F.validDate(v.date)||!String(v.note||'').trim())return 'مبلغ، تاریخ و شرح خدمات یا تخفیف معتبر لازم است';
    write('charge',LD.uid(),{key:r.key,name:r.name,kind:v.kind,amount:Number(v.amount),date:v.date,note:String(v.note),void:false});return null;
  }
  const receiptFingerprint=t=>JSON.stringify([t.id,t.date,t.amount,t.desc||'',t.reason||'',t.src||'report']);
  function allocateReceipt(year,c,name,t,allocation){
    const r=accounts(year).rows.find(r=>r.code===c&&r.name===name);
    if(!r||!['rent','service','unallocated'].includes(allocation)||!r.receipts.some(x=>receiptFingerprint(x)===receiptFingerprint(t)))return 'دریافت یا کد محصول تغییر کرده است';
    write('allocation',JSON.stringify([r.key,t.src||'report',t.id]),{key:r.key,name:r.name,fingerprint:receiptFingerprint(t),allocation});return null;
  }
  function voidCharge(id){const r=records('charge').find(x=>x.id===id);if(r&&!r.void)write('charge',id,{...r,void:true});}
  return {currentYear,code,key,records,source,reconcileCodes,legacyCodes,kgDays,accounts,reservations,saveReservation,saveTerms,saveCharge,voidCharge,allocateReceipt,saveProfile,saveBoxes,field,splitLegacyReviews,reviewInbox,markReviews,sourceMode,setReportOnly};
})();

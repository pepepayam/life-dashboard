/* All fixtures synthetic; no network, real credentials or real data. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){
  const LD={}, forms=[], tables=[], chartCalls=[], messages=[], changes=[];
  const node=(tag,...args)=>({tag,args,append(){},addEventListener(){},classList:{add(){}}});
  const storage={getItem:()=>null,setItem(){}};
  const c=vm.createContext({LD,window:{LD,addEventListener(){}},Element:class{append(){} prepend(){}},Node:class{},document:{addEventListener(){}},localStorage:storage,sessionStorage:storage,requestAnimationFrame:f=>f(),setTimeout,clearTimeout,console});
  const load=f=>vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',f+'.js'),'utf8'),c,{filename:f});
  for(const f of ['util','jalali','store','finance'])load(f);
  LD.todayISO=()=> '2026-12-26';
  LD.state.data=LD.defaultData();const d=LD.state.data;
  LD.changed=()=>changes.push(plain(d));
  LD.router={pages:{},refresh(){},go(){}};
  LD.h=node;LD.toast=(...x)=>messages.push(x);
  LD.ui={form:o=>forms.push(o),table:o=>{tables.push(o);return node('table')},kpi:(...x)=>node('kpi',...x),card:(...x)=>node('card',...x),badge:node,icon:node};
  LD.chart={bars:(...args)=>chartCalls.push(args),donut(){},hbars(){},line(){}};
  for(const f of ['pages-core','pages-biz','reports','settings'])load(f);
  d.accounts=[{id:'cash',name:'صندوق آزمایشی',currency:'IRT',opening:1000,unitId:'personal'},{id:'bank',currency:'IRT',opening:500,unitId:'personal'},{id:'usd',name:'ارز آزمایشی',currency:'USD',opening:20,unitId:'personal'},{id:'eur',currency:'EUR',opening:0,unitId:'personal'}];
  d.settings.rates={USD:50000,EUR:60000,GOLD:0};
  const tx=(v={})=>({date:'2026-12-01',type:'income',amount:100,unitId:'personal',accountId:'cash',...v});
  const loan=(v={})=>({id:'loan',title:'وام آزمایشی',unitId:'personal',accountId:'cash',count:3,paidCount:0,installment:100,firstDue:LD.J.toISO(1405,6,31),...v});
  const lot=(v={})=>({id:'lot',personId:'p',inDate:'2026-11-27',basis:'kg',billing:'monthly',rate:10,weightKg:100,cartons:10,...v});
  return {LD,F:LD.fin,d,tx,loan,lot,forms,tables,chartCalls,changes,messages};
}
test('Persian/Arabic digits, strict decimal, negative and malformed inputs',()=>{
  const {LD}=fixture();
  for(const [s,n] of [['۱۲۳٬۴۵۶٫۷۵',123456.75],['−۱۲',-12],['-1,234.5',-1234.5],['١٢٣',123],['0',0]])assert.equal(LD.strictNum(s),n);
  for(const s of ['12x','1,23','3.4.5','Infinity','1e9','9007199254740992'])assert.ok(Number.isNaN(LD.strictNum(s)),s);
  assert.equal(LD.strictNum(''),null);
});
test('solar dates: leap Esfand, Nowruz and installment 31st clamp/recovery',()=>{
  const {LD}=fixture(),J=LD.J;
  assert.equal(J.parse('۱۴۰۳/۱۲/۳۰'),'2025-03-20');
  assert.equal(J.parse('۱۴۰۴/۱۲/۳۰'),null);
  assert.equal(J.parse('9999/12/01'),null);
  assert.equal(J.parse('۱۴۰۴/۰۱/۰۱'),'2025-03-21');
  const a=J.toISO(1405,6,31);
  assert.equal(J.fmt(J.addMonths(a,1)),'۱۴۰۵/۰۷/۳۰');
  assert.equal(J.fmt(J.addMonths(a,7)),'۱۴۰۶/۰۱/۳۱');
});
test('P&L and balance: income, expense, transfer, cleared versus pending cheque, café',()=>{
  const {F,d,tx}=fixture();
  d.transactions=[tx({amount:300}),tx({type:'expense',amount:80}),tx({type:'transfer',amount:100,toAccountId:'bank'})];
  d.cheques=[{status:'cleared',direction:'in',amount:70,clearedDate:'2026-12-04',accountId:'cash',unitId:'personal'},{status:'pending',direction:'out',amount:900,accountId:'cash'}];
  d.cafeSales=[{date:'2026-12-03',cash:20,card:30,online:40,accountId:'cash'}];
  assert.equal(F.accountBalance(d.accounts[0]),1280);
  assert.equal(F.accountBalance(d.accounts[1]),600);
  const p=F.pnl({});assert.deepEqual([p.income,p.expense,p.net],[460,80,380]);
  assert.equal(F.pnl({unitId:'cafe'}).income,90);
});
test('account balance at cutoff excludes future cash flows',()=>{
  const {F,d,tx}=fixture();d.transactions=[tx({amount:100}),tx({date:'2027-01-01',amount:200})];
  assert.equal(F.accountBalance(d.accounts[0]),1100);
  assert.equal(F.accountBalance(d.accounts[0],'2026-11-30'),1000);
  assert.equal(F.accountBalance(d.accounts[0],'2027-01-02'),1300);
});
test('FX transaction amounts in native units with historical IRT valuation',()=>{
  const {F,d,tx}=fixture();
  assert.equal(F.saveRecord('transactions',tx({accountId:'usd',amount:125000,accountAmount:2.5})),null);
  assert.equal(F.saveRecord('transactions',tx({type:'transfer',amount:100000,accountId:'usd',accountAmount:2,toAccountId:'eur',toAmount:1.7})),null);
  assert.equal(F.accountBalance(d.accounts[2]),20.5);
  assert.equal(F.accountBalance(d.accounts[3]),1.7);
  assert.equal(F.pnl({}).income,125000);
  d.settings.rates.USD=90000;
  assert.equal(F.accountBalance(d.accounts[2]),20.5);
  assert.equal(F.pnl({}).income,125000);
  assert.equal(F.accountsTotal(),1500+20.5*90000+1.7*60000);
});
test('FX missing quantities, self-transfer, incompatible same-currency amounts rejected',()=>{
  const {F,d,tx}=fixture();d.accounts.push({id:'usd2',currency:'USD'});
  for(const v of [tx({accountId:'usd'}),tx({type:'transfer',toAccountId:'cash'}),tx({type:'transfer',toAccountId:'eur'}),tx({type:'transfer',accountId:'usd',accountAmount:1,toAccountId:'usd2',toAmount:2}),tx({amount:-1}),tx({amount:Infinity}),tx({date:'2026-02-31'})])assert.ok(F.saveRecord('transactions',v));
  assert.equal(d.transactions.length,0);
});
test('IRT transfer ignores stale destination amounts in newly saved record',()=>{
  const {F,d,tx}=fixture();assert.equal(F.saveRecord('transactions',tx({type:'transfer',toAccountId:'bank',amount:100,toAmount:999})),null);
  assert.equal(F.accountBalance(d.accounts[0]),900);assert.equal(F.accountBalance(d.accounts[1]),600);
});
test('legacy FX entries are preserved and visibly flagged, missing rate also flagged',()=>{
  const {F,d,tx}=fixture();d.transactions=[tx({accountId:'usd',amount:5})];d.settings.rates.USD=0;
  const before=plain(d);assert.equal(F.accountBalance(d.accounts[2]),25);
  assert.ok(F.audit().some(x=>x.includes('قدیمی')));assert.ok(F.audit().some(x=>x.includes('نرخ')));
  assert.deepEqual(plain(d),before);
  assert.ok(F.saveRecord('accounts',{...d.accounts[2],currency:'IRT'}));
});
test('loan form opening/cancel does not mutate loan or transactions; save is atomic',()=>{
  const {LD,F,d,loan,forms,changes}=fixture();d.loans=[loan()];
  LD.pages.loans.payInstallment(d.loans[0]);
  assert.equal(d.loans[0].paidCount,0);assert.equal(d.transactions.length,0);assert.equal(changes.length,0);
  const form=forms.at(-1);assert.equal(form.value.amount,100);form.onSave(form.value);
  assert.equal(d.loans[0].paidCount,1);assert.equal(d.transactions.length,1);
  assert.equal(changes.length,1);assert.equal(changes[0].loans[0].paidCount,1);assert.equal(changes[0].transactions.length,1);
  assert.equal(form.onSave(form.value),false);assert.equal(d.transactions.length,1);
  assert.equal(F.loanInfo(d.loans[0]).remaining,200);
});
test('invalid or changed loan installments are not recorded; final payment closes loan',()=>{
  const {F,d,loan,tx}=fixture();d.loans=[loan({paidCount:2})];
  assert.ok(F.payInstallment('loan',2,tx({type:'expense',amount:99})));
  assert.ok(F.payInstallment('loan',1,tx({type:'expense'})));
  assert.equal(F.payInstallment('loan',2,tx({type:'expense'})),null);
  assert.equal(d.loans[0].closed,true);assert.equal(F.loanInfo(d.loans[0]).remaining,0);
  assert.ok(F.payInstallment('loan',3,tx({type:'expense'})));
  assert.ok(F.saveRecord('transactions',{...d.transactions[0],amount:200}));
  assert.ok(F.saveRecord('loans',{...d.loans[0],paidCount:1}));
});
test('loan validation rejects fractional or excessive counts and invalid amounts',()=>{
  const {F,loan}=fixture();for(const v of [loan({count:2.5}),loan({count:0}),loan({count:1201}),loan({paidCount:4}),loan({paidCount:-1}),loan({installment:-10})])assert.ok(F.validate('loans',v));
});
test('coldstore inclusive day, 30/31 day billing, fixed and carton and future arrivals',()=>{
  const {F,lot}=fixture();
  assert.deepEqual(plain(F.lotFee(lot())),{days:30,months:1,fee:1000});
  assert.equal(F.lotFee(lot(),'2026-12-27').fee,2000);
  assert.equal(F.lotFee(lot({billing:'daily'}),'2026-12-27').fee,1033);
  assert.equal(F.lotFee(lot({basis:'carton'})).fee,100);
  assert.equal(F.lotFee(lot({basis:'fixed'})).fee,10);
  assert.equal(F.lotFee(lot({inDate:'2026-12-27'})).fee,0);
  assert.equal(F.lotFee(lot({outDate:'2026-11-26'})).fee,0);
  assert.equal(F.lotFee(lot({outDate:'2026-11-27'})).fee,1000);
});
test('partial exits conserve stock and fees; invalid exits are nonmutating',()=>{
  const {F,d,lot,changes}=fixture();d.csLots=[lot()];
  for(const v of [{outDate:'2026-11-26',cartons:1,weightKg:10},{outDate:'2026-12-01',cartons:11,weightKg:110},{outDate:'2026-12-01',cartons:0,weightKg:0},{outDate:'2026-12-01',cartons:10,weightKg:10}])assert.ok(F.exitLot('lot',v));
  assert.equal(changes.length,0);
  assert.equal(F.exitLot('lot',{outDate:'2026-12-01',cartons:4,weightKg:40}),null);
  assert.equal(d.csLots.length,2);assert.equal(changes.length,1);
  assert.equal(F.activeLots()[0].weightKg,60);
  assert.equal(d.csLots.reduce((n,l)=>n+l.weightKg,0),100);
  assert.equal(d.csLots.reduce((n,l)=>n+F.lotFee(l).fee,0),1000);
});
test('coldstore fixed-rate partial exit cannot silently double bill',()=>{
  const {F,d,lot}=fixture();d.csLots=[lot({basis:'fixed'})];assert.ok(F.exitLot('lot',{outDate:'2026-12-01',cartons:1,weightKg:10}));assert.equal(d.csLots.length,1);
});
const row=(patch={})=>({contract:'123',partition:'1',name:'مشتری آزمایشی',boxLeft:10,kgLeft:100,boxOut:0,kgOut:0,boxIn:10,kgIn:100,...patch});
test('coldstore import preview is read-only; stock-only report does not invent fee; repeated report no duplicates',()=>{
  const {LD,F,d,changes}=fixture();const rep={date:'2026-12-01',rows:[row()]};
  assert.equal(LD.coldstoreImport.applyReport(rep,true).add,1);assert.equal(d.csLots.length,0);assert.equal(changes.length,0);
  LD.coldstoreImport.applyReport(rep,false);assert.equal(d.csLots.length,1);assert.equal(d.people.length,1);assert.equal(F.lotFee(d.csLots[0]).fee,0);
  LD.coldstoreImport.applyReport(rep,false);assert.equal(d.csLots.length,1);assert.equal(d.people.length,1);
  LD.coldstoreImport.applyReport({date:'2026-12-02',rows:[row({boxLeft:0,kgLeft:0,boxOut:10,kgOut:100})]},false);
  assert.equal(F.activeLots().length,0);assert.equal(d.csLots[0].weightKg,100);
});
test('coldstore import rejects inconsistent figures, duplicate keys and old report atomically',()=>{
  const {LD,d}=fixture();const run=rows=>LD.coldstoreImport.applyReport({date:'2026-12-01',rows},false);
  assert.throws(()=>run([row(),row()]));assert.throws(()=>run([row(),row({contract:'456',kgLeft:90})]));assert.equal(d.people.length,0);
  run([row()]);assert.throws(()=>LD.coldstoreImport.applyReport({date:'2026-11-30',rows:[row()]},false));
  assert.equal(d.csLots.length,1);
});
test('missing coldstore rows are not treated as exits; legacy billable record cannot be overwritten',()=>{
  const {LD,F,d,lot}=fixture();d.people=[{id:'p',name:'مشتری آزمایشی'}];d.csLots=[lot({importKey:'123/1'})];
  assert.throws(()=>LD.coldstoreImport.applyReport({date:'2026-12-01',rows:[row({boxLeft:0,kgLeft:0,boxOut:10,kgOut:100})]},false));
  assert.equal(F.lotFee(d.csLots[0]).fee,1000);
  LD.coldstoreImport.applyReport({date:'2026-12-01',rows:[row({contract:'456'})]},false);
  assert.equal(d.csLots[0].outDate,undefined);
});
test('customer statement excludes future payments and calculates remaining fee',()=>{
  const {F,d,lot,tx}=fixture();d.csLots=[lot()];
  d.transactions=[tx({unitId:'coldstore',personId:'p',amount:400}),tx({unitId:'coldstore',personId:'p',amount:100,date:'2027-01-01'})];
  const s=F.customerStatement('p');assert.deepEqual([s.fees,s.paid,s.balance],[1000,400,600]);
});
test('café multiple sales same date aggregate by actual day, invalid sale rejected',()=>{
  const {F}=fixture();const sales=[{date:'2026-12-01',cash:100,card:20,customers:3},{date:'2026-12-01',online:80,customers:2},{date:'2026-12-02',cash:50,customers:1}];
  assert.equal(F.saleTotal(sales[0]),120);
  const daily=F.dailySales(sales);assert.equal(daily.length,2);assert.equal(F.saleTotal(daily[0]),200);assert.equal(daily[0].customers,5);
  for(const v of [{date:'2026-12-01',cash:-1,card:10},{date:'2026-12-01',cash:10,customers:1.2},{date:'2026-12-01',cash:10,accountId:'usd'}])assert.ok(F.validate('cafeSales',v));
});
test('café report best days aggregate and match P&L',()=>{
  const {LD,d,tables,chartCalls}=fixture();d.cafeSales=[{date:'2026-12-01',cash:100},{date:'2026-12-01',card:200},{date:'2026-12-02',online:50}];
  LD.reports.REPORTS.cafe.run({from:'2026-12-01',to:'2026-12-02'});
  const days=tables.at(-1).rows;assert.equal(days.length,2);assert.equal(LD.fin.saleTotal(days[0]),300);
  assert.equal(LD.fin.pnl({unitId:'cafe'}).income,350);assert.equal(chartCalls.length,1);
});
test('report monthly filters honor partial-period edges and transfers are excluded',()=>{
  const {LD,F,d,tx,chartCalls}=fixture();
  d.transactions=[tx({date:'2026-11-25',amount:999}),tx({date:'2026-11-29',amount:100}),tx({date:'2026-12-23',type:'expense',amount:50}),tx({date:'2026-12-26',amount:999}),tx({date:'2026-12-23',type:'transfer',amount:100,toAccountId:'bank'})];
  const f={from:'2026-11-29',to:'2026-12-23',unitId:'personal'};
  const m=F.monthly(f,LD.reports.monthsBetween(f.from,f.to));
  assert.equal(m.reduce((n,x)=>n+x.net,0),50);
  LD.reports.REPORTS.pnl.run({from:f.from,to:f.to,unit:'personal'});
  assert.equal(chartCalls.at(-1)[1].series[0].values.reduce((a,b)=>a+b,0),100);
  assert.equal(chartCalls.at(-1)[1].series[1].values.reduce((a,b)=>a+b,0),50);
});
test('balance sheet zero quantity, debts, cheques and loan totals',()=>{
  const {F,d,loan}=fixture();d.assets=[{qty:0,value:100},{qty:2,value:30}];d.debts=[{direction:'receivable',amount:500},{direction:'payable',amount:200}];d.cheques=[{direction:'out',status:'pending',amount:100}];d.loans=[loan()];
  const b=F.balanceSheet();assert.equal(b.assets,60);assert.equal(b.totalL,600);assert.equal(b.net,b.totalA-b.totalL);
});
test('CSV parser validates dates/amount, preserves repeated rows but prevents reimport across same account only',()=>{
  const {LD,d}=fixture(),v={dateCol:'0',amountCol:'1',descCol:'2',accountId:'cash',unitId:'personal'};
  const rows=[['1405/09/01','۱٬۰۰۰','مشابه'],['1405/09/01','۱٬۰۰۰','مشابه'],['2026-02-31','100','bad'],['2026-12-02','12oops','bad']];
  let p=LD.bankCSV.planCSV(rows,v);assert.equal(p.entries.length,2);assert.equal(p.skip,2);assert.notEqual(p.entries[0].importKey,p.entries[1].importKey);
  d.transactions=p.entries;assert.equal(LD.bankCSV.planCSV(rows,v).entries.length,0);
  assert.equal(LD.bankCSV.planCSV(rows,{...v,accountId:'bank'}).entries.length,2);
  assert.throws(()=>LD.bankCSV.planCSV(rows,{...v,accountId:'usd'}));
});
test('grouping names equal to Object prototype keys is safe',()=>{
  const {LD}=fixture();const grouped=LD.groupBy(['__proto__','constructor','__proto__'],x=>x);
  assert.equal(grouped.__proto__.length,2);assert.equal(grouped.constructor.length,1);
});
test('cash forecast includes overdue commitments exactly once and excludes tagged/captured past commitments from baseline',()=>{
  const {LD,F,d,tx,loan}=fixture();
  const j=LD.J.toJalali(LD.todayISO()), first=LD.J.toISO(j.jy,j.jm,1), prior=LD.J.addMonths(first,-1);
  d.transactions=[tx({date:prior,amount:300}),tx({date:prior,type:'expense',amount:150,loanId:'old'}),tx({date:LD.todayISO(),amount:1000})];
  d.cheques=[{status:'pending',direction:'out',dueDate:prior,amount:50,unitId:'personal'}, {status:'pending',direction:'in',dueDate:LD.J.addMonths(first,1),amount:70,unitId:'personal'},{status:'cleared',direction:'in',clearedDate:prior,amount:500,unitId:'personal'}];
  d.loans=[loan({firstDue:prior,count:1})];
  const p=F.cashForecast('personal');
  assert.equal(p.avg,100);assert.equal(p.months[0].chOut,50);assert.equal(p.months[0].loans,100);
  assert.equal(p.months[1].chIn,70);assert.equal(p.months[1].loans,0);
  assert.ok(p.months[0].base<100);assert.equal(p.months[1].base,100);
  assert.equal(p.months[1].closing,p.months[0].closing+p.months[1].net);
});
test('XML report parser keeps actual report date and rejects missing dates or malformed quantities',()=>{
  const {LD}=fixture();
  const xml=(date,values)=>`<Workbook>${date}<Row>${values.map(x=>'<Cell><Data>'+x+'</Data></Cell>').join('')}</Row></Workbook>`;
  const cells=['۱۰','۱۰۰','۰','۰','۱۰','۱۰۰','1','مشتری آزمایشی','123'];
  const p=LD.coldstoreImport.parseReport(xml('تاریخ تهیه: ۱۴۰۵/۰۹/۱۰',cells));
  assert.equal(p.date,LD.J.parse('۱۴۰۵/۰۹/۱۰'));assert.equal(p.rows[0].kgLeft,100);
  assert.throws(()=>LD.coldstoreImport.parseReport(xml('',cells)));
  const broken=LD.coldstoreImport.parseReport(xml('تاریخ تهیه: ۱۴۰۵/۰۹/۱۰',['bad',...cells.slice(1)]));
  assert.throws(()=>LD.coldstoreImport.applyReport(broken,false));
});
test('cheques only enter cash on valid actual clearance; new FX cheque cannot corrupt balance',()=>{
  const {F}=fixture();const c={amount:100,accountId:'cash',dueDate:'2026-12-01',status:'cleared'};
  assert.ok(F.validate('cheques',c));assert.equal(F.validate('cheques',{...c,clearedDate:'2026-12-02'}),null);
  assert.ok(F.validate('cheques',{...c,clearedDate:'2026-12-02',accountId:'usd'}));
});
test('invariant: internal transfers conserve total toman balances for many synthetic transactions',()=>{
  const {F,d,tx}=fixture();for(let i=1;i<=50;i++)assert.equal(F.saveRecord('transactions',tx({type:'transfer',amount:i*3,accountId:i%2?'cash':'bank',toAccountId:i%2?'bank':'cash'})),null);
  assert.equal(F.accountBalance(d.accounts[0])+F.accountBalance(d.accounts[1]),1500);
  assert.equal(F.pnl({}).net,0);
});
test('batch validation does not partially mutate even if later collection invalid',()=>{
  const {LD,d,changes}=fixture();assert.throws(()=>LD.db.putMany([['transactions',{id:'one',amount:100}],['bad',{id:'two'}]]));assert.equal(d.transactions.length,0);assert.equal(changes.length,0);
});

test('seasonal coldstore full rate from Mehr through last Esfand even for short stay',()=>{
  const {LD,F,lot}=fixture(),J=LD.J;
  const seasonal=lot({billing:'seasonal',seasonRate:8000,seasonDailyRate:50,inDate:J.toISO(1405,7,1)});
  for(const asOf of [J.toISO(1405,7,1),J.toISO(1405,9,15),J.toISO(1405,12,J.monthLength(1405,12))]){
    const f=F.lotFee(seasonal,asOf);
    assert.equal(f.fee,800000);assert.equal(f.dailyDays,0);assert.equal(f.periodFee,800000);
  }
  const mid=F.lotFee({...seasonal,inDate:J.toISO(1405,9,1),outDate:J.toISO(1405,9,1)},J.toISO(1406,1,3));
  assert.equal(mid.fee,800000);assert.equal(mid.periodDays,1);assert.equal(mid.dailyDays,0);
  assert.equal(F.lotFee(seasonal,J.toISO(1405,6,31)).fee,0);
});
test('seasonal leap and ordinary Esfand boundaries; true daily starts precisely Farvardin 1',()=>{
  const {LD,F,lot}=fixture(),J=LD.J;
  for(const [year,last] of [[1403,30],[1404,29]]){
    const l=lot({billing:'seasonal',seasonRate:8000,seasonDailyRate:50,inDate:J.toISO(year,12,last)});
    const a=F.lotFee(l,J.toISO(year,12,last)),b=F.lotFee(l,J.toISO(year+1,1,1)),c=F.lotFee(l,J.toISO(year+1,1,3));
    assert.deepEqual([a.periodDays,a.dailyDays,a.fee],[1,0,800000]);
    assert.deepEqual([b.periodDays,b.dailyDays,b.fee],[1,1,805000]);
    assert.deepEqual([c.periodDays,c.dailyDays,c.periodFee,c.dailyFee,c.fee],[1,3,800000,15000,815000]);
    assert.equal(F.lotFee({...l,outDate:J.toISO(year+1,1,1)},J.toISO(year+1,1,5)).fee,805000);
  }
});
test('spring/summer arrivals are daily only; no automatic second season or duplicate period fee',()=>{
  const {LD,F,lot}=fixture(),J=LD.J;
  const l=lot({billing:'seasonal',seasonRate:8000,seasonDailyRate:50,inDate:J.toISO(1405,1,10)});
  assert.deepEqual([F.lotFee(l,J.toISO(1405,1,10)).periodFee,F.lotFee(l,J.toISO(1405,1,10)).fee],[0,5000]);
  const end=J.toISO(1405,7,2);
  assert.equal(F.lotFee(l,end).fee,(LD.daysBetween(l.inDate,end)+1)*5000);
  const old={...l,inDate:J.toISO(1404,12,29)};
  const x=F.lotFee(old,end);
  assert.equal(x.periodFee,800000);assert.equal(x.fee,800000+5000*(LD.daysBetween(J.toISO(1405,1,1),end)+1));
});
test('seasonal supports carton and fixed and excludes stock-only lots; no silent missing rate',()=>{
  const {LD,F,lot,d}=fixture(),J=LD.J;
  const l=lot({billing:'seasonal',seasonRate:8000,seasonDailyRate:50,inDate:J.toISO(1404,12,29)}),asOf=J.toISO(1405,1,3);
  assert.equal(F.lotFee({...l,basis:'carton'},asOf).fee,81500);
  assert.equal(F.lotFee({...l,basis:'fixed'},asOf).fee,8150);
  assert.equal(F.lotFee({...l,stockOnly:true,seasonRate:undefined},asOf).fee,0);
  for(const patch of [{seasonRate:''},{seasonDailyRate:undefined},{seasonDailyRate:-1},{seasonRate:Infinity},{seasonRate:Number.MAX_SAFE_INTEGER},{basis:'bad'},{weightKg:0}]){
    assert.ok(F.validate('csLots',{...l,...patch}),JSON.stringify(patch));
    assert.equal(F.lotFee({...l,...patch},asOf).invalid,true);
  }
  assert.equal(F.validate('csLots',{...l,seasonDailyRate:0,seasonRate:0}),null);
  d.csLots=[{...l,seasonDailyRate:undefined}];assert.ok(F.audit().some(s=>s.includes('دوره‌ای')));
});
test('seasonal partial exit charges daily only on retained quantities and preserves the original season fee',()=>{
  const {LD,F,lot,d,changes}=fixture(),J=LD.J;
  LD.todayISO=()=>J.toISO(1405,1,3);
  const l=lot({billing:'seasonal',seasonRate:8000,seasonDailyRate:50,inDate:J.toISO(1404,12,20)});
  d.csLots=[l];
  assert.equal(F.exitLot('lot',{outDate:J.toISO(1405,1,1),cartons:4,weightKg:40}),null);
  assert.equal(changes.length,1);
  const fees=d.csLots.map(x=>F.lotFee(x));
  assert.equal(fees.reduce((a,x)=>a+x.periodFee,0),800000);
  assert.equal(fees.reduce((a,x)=>a+x.dailyFee,0),40*50+60*50*3);
  assert.equal(F.customerStatement('p').fees,811000);
  d.transactions=[{id:'payment',personId:'p',unitId:'coldstore',date:LD.todayISO(),type:'income',amount:10000}];
  assert.equal(F.customerStatement('p').balance,801000);
});
test('seasonal form exposes new fields only for seasonal, old contracts unchanged',()=>{
  const {LD,F,lot,forms,d}=fixture();
  d.csLots=[lot()];
  const original=F.lotFee(d.csLots[0]).fee;
  LD.pages.coldstore.edit(d.csLots[0]);const form=forms.at(-1);
  const billing=form.fields.find(f=>f.k==='billing');
  assert.ok(billing.options.some(x=>x[0]==='seasonal'));
  for(const key of ['seasonRate','seasonDailyRate']){
    const f=form.fields.find(x=>x.k===key);assert.equal(f.required,true);assert.equal(f.show({billing:'monthly'}),false);assert.equal(f.show({billing:'seasonal'}),true);
  }
  assert.equal(F.lotFee(d.csLots[0]).fee,original);assert.equal(d.csLots[0].billing,'monthly');
});

test('annual apple tariffs are private, year-specific, validated, and apply only to seasonal kg apples',()=>{
  const {LD,F,d,lot}=fixture(), J=LD.J;
  assert.deepEqual(plain(d.settings.csAppleTariffs),[]);
  const rows=[{year:1405,grade1:9000,grade2:4000},{year:1406,grade1:9500,grade2:4500}];
  const l=lot({product:'سیب قرمز',billing:'seasonal',inDate:J.toISO(1405,7,1)});
  assert.equal(F.appleTariff(l,'grade1'),null);
  d.settings.csAppleTariffs=rows;
  assert.deepEqual(plain(F.appleTariff(l,'grade1')),{year:1405,rate:9000});
  assert.deepEqual(plain(F.appleTariff(l,'grade2')),{year:1405,rate:4000});
  assert.equal(F.appleTariff({...l,inDate:J.toISO(1406,7,1)},'grade1').rate,9500);
  for(const p of [{basis:'carton'},{billing:'monthly'},{product:'سیب‌زمینی'},{product:'گلابی'},{inDate:J.toISO(1406,1,1)},{inDate:J.toISO(1404,7,1)}]) assert.equal(F.appleTariff({...l,...p},'grade1'),null);
  for(const r of [[...rows,rows[0]],[{year:1405,grade1:1}],[{year:1405,grade1:null,grade2:1}],[{year:1405,grade1:-1,grade2:1}],[{year:1.5,grade1:1,grade2:2}],[{year:1405,grade1:1.5,grade2:2}],[{year:3177,grade1:1,grade2:2}]]) assert.ok(F.validateAppleTariffs(r));
  assert.equal(F.validateAppleTariffs(rows),null);
});
test('annual tariff settings form rejects duplicates and never changes recorded contract rates',()=>{
  const {LD,F,d,lot,forms,changes}=fixture(),J=LD.J;
  const l=lot({product:'سیب',billing:'seasonal',inDate:J.toISO(1405,7,1),seasonRate:9000,seasonDailyRate:50,appleGrade:'grade1',appleTariffYear:1405});
  d.csLots=[l];
  LD.pages.coldstore.tariffSettings();
  const f=forms.at(-1);
  assert.throws(()=>f.onSave({csAppleTariffs:[{year:1405,grade1:100,grade2:50},{year:1405,grade1:200,grade2:100}]}));
  assert.equal(changes.length,0);
  f.onSave({csAppleTariffs:[{year:1405,grade1:9500,grade2:4500},{year:1406,grade1:9900,grade2:5000}]});
  assert.equal(F.lotFee(l,J.toISO(1405,12,29)).fee,900000);
  assert.equal(d.csLots[0].seasonRate,9000);
  assert.equal(F.validate('csLots',l),null);
  assert.ok(F.validate('csLots',{...l,inDate:J.toISO(1406,7,1)}));
  assert.ok(F.validate('csLots',{...l,basis:'carton'}));
  assert.equal(F.validate('csLots',{...l,inDate:J.toISO(1406,7,1),appleTariffYear:null,appleGrade:null}),null);
});

test('collection alert: exact half exempt; cumulative partial releases trigger only above half',()=>{
  const {F,d,lot}=fixture();
  assert.equal(F.saveRecord('csLots',lot({id:undefined,code:'A',cartons:100,weightKg:100})),null);
  const id=d.csLots[0].id, key=F.coldstoreCollection()[0].key;
  for(const [cartons,weightKg,expected] of [[25,25,false],[25,25,false],[1,0.01,true],[49,49.99,true]]) {
    assert.equal(F.exitLot(id,{outDate:'2026-12-02',cartons,weightKg}),null);
    const g=F.coldstoreCollection()[0];assert.equal(g.key,key);assert.ok(Math.abs(g.initial-100)<1e-9);assert.equal(g.alert,expected);
  }
  assert.equal(F.coldstoreCollection()[0].ratio,1);
});
test('collection groups partitions of same contract; separate contracts and seasons remain separate',()=>{
  const {F,d,lot}=fixture();
  d.csLots=[lot({id:'a',code:'A',weightKg:100,outDate:'2026-12-01'}),
    lot({id:'b',code:'A',partition:'2',weightKg:100}),lot({id:'c',code:'B',weightKg:30,outDate:'2026-12-01'}),
    lot({id:'d',code:'A',inDate:'2025-11-01',weightKg:10,outDate:'2025-11-30'})];
  const gs=F.coldstoreCollection(), current=gs.find(g=>g.code==='A'&&g.year===1405);
  assert.equal(gs.length,3);assert.equal(current.ratio,.5);assert.equal(current.alert,false);
  assert.equal(gs.filter(g=>g.alert).length,2);
});
test('collection: only full allocated rent received settles; other contract, service, future, pending excluded',()=>{
  const {F,d,lot,tx}=fixture();d.csLots=[lot({code:'A',outDate:'2026-12-01'}),lot({id:'b',code:'B',outDate:'2026-12-01'})];
  const key=F.coldstoreCollection().find(g=>g.code==='A').key;
  const categoryId=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='کرایه نگهداری').id;
  const service=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='خدمات بارگیری').id;
  const payment=(v={})=>tx({unitId:'coldstore',personId:'p',categoryId,csContractKey:key,...v});
  d.transactions=[payment({amount:400}),payment({amount:9999,categoryId:service}),payment({amount:9999,date:'2027-01-01'}),
    payment({amount:9999,personId:'other'}),payment({amount:9000,csContractKey:''}),payment({amount:500,type:'expense'})];
  d.cheques=[{direction:'in',status:'pending',unitId:'coldstore',personId:'p',categoryId,csContractKey:key,amount:600,dueDate:'2026-12-10'}];
  let g=F.coldstoreCollection().find(g=>g.code==='A');
  assert.equal(g.paid,400);assert.equal(g.balance,600);assert.ok(g.alert&&g.unallocated);
  d.cheques[0].status='cleared';d.cheques[0].clearedDate='2026-12-10';
  g=F.coldstoreCollection().find(g=>g.code==='A');
  assert.equal(g.paid,1000);assert.equal(g.alert,false);
  assert.ok(F.coldstoreCollection().find(g=>g.code==='B').alert);
  d.cheques[0].status='bounced';assert.ok(F.coldstoreCollection().find(g=>g.code==='A').alert);
  assert.ok(F.saveRecord('transactions',payment({personId:'other'})));
});
test('collection: imported initial and remainder used, complete exits retained and verified full fee required',()=>{
  const {LD,F,d,tx,changes}=fixture();
  const report={date:'2026-12-01',rows:[row({kgLeft:49,kgOut:51,boxLeft:4,boxOut:6}),row({contract:'222',kgLeft:0,kgOut:100,boxLeft:0,boxOut:10})]};
  LD.coldstoreImport.applyReport(report,false);
  assert.equal(d.csLots.length,2);assert.equal(F.activeLots().length,1);
  let g=F.coldstoreCollection().find(g=>g.code==='123');
  assert.equal(g.ratio,.51);assert.equal(g.fee,null);assert.ok(g.alert);
  assert.equal(F.coldstoreCollection().find(g=>g.code==='222').ratio,1);
  assert.ok(F.setCollectionFee(g.key,g.fingerprint,''));
  assert.ok(F.setCollectionFee(g.key,'stale',1000));
  assert.equal(F.setCollectionFee(g.key,g.fingerprint,1000),null);
  const categoryId=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='کرایه نگهداری').id;
  d.transactions=[tx({unitId:'coldstore',categoryId,personId:g.personId,csContractKey:g.key,amount:999})];
  g=F.coldstoreCollection().find(g=>g.code==='123');assert.equal(g.balance,1);assert.ok(g.alert);
  d.transactions[0].amount=1000;assert.equal(F.coldstoreCollection().find(g=>g.code==='123').alert,false);
  const before=plain(d), count=changes.length;F.coldstoreCollection();assert.deepEqual(plain(d),before);assert.equal(changes.length,count);
  LD.coldstoreImport.applyReport({...report,date:'2026-12-02'},false);
  assert.equal(F.coldstoreCollection().find(g=>g.code==='123').alert,false);
  LD.coldstoreImport.applyReport({date:'2026-12-03',rows:[row({kgLeft:40,kgOut:60,boxLeft:4,boxOut:6})]},false);
  g=F.coldstoreCollection().find(g=>g.code==='123');assert.ok(g.alert);assert.equal(g.fee,null);
  assert.equal(F.customerStatement(g.personId).fees,0);
});
test('collection: unknown weight never implies overdue, old unnumbered split marked uncertain, no silent migration',()=>{
  const {F,d,lot}=fixture();
  d.csLots=[lot({id:'a',weightKg:60,outDate:'2026-12-01'}),lot({id:'b',weightKg:40}),lot({id:'c',code:'X',weightKg:0,basis:'carton',outDate:'2026-12-01'})];
  const before=plain(d), gs=F.coldstoreCollection();assert.deepEqual(plain(d),before);
  const g=gs.find(g=>g.legacy);assert.equal(g.ratio,.6);assert.ok(g.review&&g.alert);assert.equal(g.balance,null);
  assert.ok(gs.find(g=>g.code==='X').weightUnknown);assert.equal(gs.find(g=>g.code==='X').alert,false);
});

function warehouseXML(kind, change){
  const card=kind==='cardex';
  const h=card?['موجودی جعبه','وزن موجودی','پارتیشن','تعداد جعبه','وزن خالص','پربار','خالی بار','شماره قرارداد','تاریخ','کالا','مشتری','نوع','شماره مدرک']:['هزینه پربار','هزینه خالی بار','سالن','تعداد سبد','پارتیشن','وزن خالص','پربار','خالی بار','راننده','ماشین','قرارداد','تاریخ','کالا','مشتری','نوع','مدرک'];
  const moves=[
    ['ورود','1','778','1','1405/06/26','انگور','مشتری &amp; آزمایشی',10,100,10,100],
    ['ورود','2','778','2','1405/07/05','انگور','مشتری &amp; آزمایشی',10,100,20,200],
    ['خروج','3','778','1','1405/08/01','انگور','مشتری &amp; آزمایشی',8,80,12,120],
    ['خروج','4','778','2','1405/08/02','انگور','مشتری &amp; آزمایشی',4,40,8,80],
    ['ورود','5','779','3','1405/07/05','سیب درجه 2','مشتری دیگر آزمایشی',3,30,3,30],
    ['خروج','6','779','3','1405/08/02','سیب درجه 2','مشتری دیگر آزمایشی',3,30,0,0]
  ];
  change?.(moves);
  const body=moves.map(([t,id,code,part,date,p,n,b,k,rb,rk])=>card?[rb,rk,part,b,k,0,0,code,date,p,n,t,id]:[0,0,'سالن آزمایشی',b,part,k,0,0,'ناشناس','0',code,date,p,n,t,id]);
  const rows=[[card?'گزارش کاردکس مقداری انبار':'گزارش لیست مدارک انبار'],h,...body, card?[8,80,'جمع کل','']:[8,'مانده به جعبه',80,'مانده به کیلوگرم',15,'جمع جعبه خروجی',150,'جمع خروجی کیلوگرم',23,'جمع جعبه ورودی',230,'جمع ورودی کیلوگرم']];
  return '<Workbook>تاریخ تهیه : 1405/09/10'+rows.map(r=>'<Row>'+r.map(x=>'<Cell><Data>'+x+'</Data></Cell>').join('')+'</Row>').join('')+'</Workbook>';
}
test('warehouse: two XML reports reconcile document by document, preserve products, dates and partition rollup',()=>{
  const {LD,F,d,changes}=fixture();const imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  assert.equal(rep.verified,true);assert.equal(rep.documents.size,6);assert.equal(rep.rows.length,3);
  imp.applyReport(rep,true);assert.equal(d.csLots.length,0);assert.equal(changes.length,0);
  imp.applyReport(rep,false);assert.equal(d.csLots.length,3);assert.equal(d.people.length,2);
  const gs=F.coldstoreCollection(),g=gs.find(x=>x.code==='778');
  assert.equal(gs.length,2);assert.equal(g.year,1405);assert.equal(g.initial,200);assert.equal(g.released,120);assert.equal(g.alert,true);assert.equal(g.fee,null);
  assert.equal(F.activeLots().reduce((n,l)=>n+l.weightKg,0),80);assert.equal(d.csLots[0].product,'انگور');assert.equal(d.csLots[0].room,'سالن آزمایشی');
  assert.equal(d.csLots[0].inDate,LD.J.parse('1405/06/26'));assert.equal(d.csLots[0].importMovements.length,2);
  assert.equal(d.csLots.find(l=>l.code==='779').outDate,LD.J.parse('1405/08/02'));
  assert.equal(d.transactions.length,0);const before=plain(d);assert.equal(imp.applyReport(rep,false).upd,0);assert.deepEqual(plain(d),before);
});
test('warehouse: duplicate docs, wrong totals, mismatching details, unsafe XML and missing history rejected',()=>{
  const {LD,d}=fixture();const imp=LD.coldstoreImport;
  assert.throws(()=>imp.parseReport(warehouseXML('cardex').replace('جمع کل','جمع نامعتبر')));
  assert.throws(()=>imp.parseReport(warehouseXML('documents',m=>m[1]=[...m[0]])));
  assert.throws(()=>imp.parseReport(warehouseXML('cardex',m=>m[0][8]=99)));
  assert.throws(()=>imp.parseReport('<!DOCTYPE x>'+warehouseXML('cardex')));
  const a=imp.parseReport(warehouseXML('cardex')),b=imp.parseReport(warehouseXML('documents',m=>m[1][1]='99'));
  assert.throws(()=>imp.reconcileReports([a,b]));assert.equal(d.csLots.length,0);
  imp.applyReport(a,false);const before=plain(d);
  const bad=imp.parseReport(warehouseXML('documents',m=>m[1][1]='99'));
  assert.throws(()=>imp.applyReport(bad,false));assert.deepEqual(plain(d),before);
});

test('warehouse: verified operational reconciliation preserves rated ledger and receipts, projects actual stock and alert',()=>{
  const {LD,F,d,lot,tx,changes}=fixture(), imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'p',name:'مشتری & آزمایشی',role:'customer'}];
  d.csLots=[lot({code:'778',partition:'1',importKey:'778/1',reportDate:'2026-11-28',weightKg:100,cartons:10,rate:123})];
  const key=F.coldstoreContractKey(d.csLots[0]), categoryId=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='کرایه نگهداری').id;
  d.transactions=[tx({personId:'p',unitId:'coldstore',categoryId,csContractKey:key,amount:200})];
  const before=plain(d), feeBefore=F.customerStatement('p').fees;
  const preview=imp.applyReport(rep,true);assert.equal(preview.separate,1);assert.equal(preview.differences.length,1);
  assert.deepEqual(plain(d),before);assert.equal(changes.length,0);
  imp.applyReport(rep,false);
  assert.equal(d.csLots.length,3);assert.equal(changes.length,1);
  for(const [k,v] of Object.entries(before.csLots[0]))assert.deepEqual(d.csLots[0][k],v,k);
  assert.deepEqual(plain(d.transactions),before.transactions);
  assert.equal(F.customerStatement('p').fees,feeBefore);
  assert.equal(F.activeLots().reduce((n,l)=>n+l.weightKg,0),80);
  assert.equal(F.stockIntakeInPeriod('2026-01-01','2026-12-26'),230);
  const g=F.coldstoreCollection().find(g=>g.code==='778');
  assert.equal(g.key,key);assert.equal(g.initial,200);assert.equal(g.released,120);assert.equal(g.paid,200);assert.equal(g.fee,null);assert.ok(g.alert);
  assert.equal(F.setCollectionFee(key,g.fingerprint,200),null);
  assert.equal(F.coldstoreCollection().find(g=>g.key===key).alert,false);
  const after=plain(d);assert.equal(imp.applyReport(rep,false).upd,0);assert.deepEqual(plain(d),after);
  assert.ok(F.saveRecord('csLots',{...d.csLots[0],code:'different'}));
  assert.ok(F.exitLot('lot',{outDate:'2026-12-01',cartons:1,weightKg:10}));
});

test('warehouse: single source cannot change rated inventory; verified manual match unique, ambiguous or missing identity blocked',()=>{
  const {LD,F,d,lot}=fixture(), imp=LD.coldstoreImport;
  const card=imp.parseReport(warehouseXML('cardex')), rep=imp.reconcileReports([card,imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'p',name:'مشتری & آزمایشی',role:'customer'}];
  d.csLots=[lot({code:'778',partition:'1'})];const before=plain(d);
  assert.throws(()=>imp.applyReport(card,false));assert.deepEqual(plain(d),before);
  d.csLots[0].partition='';assert.throws(()=>imp.applyReport(rep,false));assert.equal(d.csLots.length,1);
  d.csLots[0].partition='1';imp.applyReport(rep,false);
  assert.equal(d.csLots.length,3);assert.equal(d.csLots[0].importKey,'778/1');assert.equal(F.activeLots()[0].weightKg,20);
});

test('warehouse: missing rows preserved, older or changed operational documents refused atomically',()=>{
  const {LD,F,d,lot}=fixture(), imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'p',name:'مشتری & آزمایشی',role:'customer'}];
  d.csLots=[lot({code:'778',partition:'1',importKey:'778/1'}),lot({id:'unmatched',code:'900',importKey:'900/9',weightKg:10})];
  assert.equal(imp.applyReport(rep,true).unmatched,1);imp.applyReport(rep,false);
  const before=plain(d);
  assert.throws(()=>imp.applyReport({...rep,date:'2026-10-01'},false));
  const changed=plain(rep);changed.rows[0].movements[0].id='changed';
  assert.throws(()=>imp.applyReport(changed,false));
  assert.deepEqual(plain(d),before);
  assert.equal(F.activeLots().find(l=>l.id==='unmatched').weightKg,10);
});

test('warehouse: full physical exit of rated lot preserves financial closure; exact half still exempt',()=>{
  const {LD,F,d,lot}=fixture(), imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'q',name:'مشتری دیگر آزمایشی',role:'customer'}];
  d.csLots=[lot({personId:'q',code:'779',partition:'3',importKey:'779/3',weightKg:30,cartons:3})];
  const fee=F.lotFee(d.csLots[0]).fee;
  imp.applyReport(rep,false);
  assert.equal(d.csLots[0].outDate,undefined);
  assert.equal(F.activeLots().some(l=>l.id==='lot'),false);
  assert.equal(F.lotFee(d.csLots[0]).fee,fee);
  const g=F.coldstoreCollection().find(g=>g.code==='779');assert.equal(g.ratio,1);assert.ok(g.alert);
  const w=d.csLots[0].warehouseStock;
  d.csLots[0].warehouseStock={...w,outDate:null,kgLeft:15,boxLeft:1};
  assert.equal(F.coldstoreCollection().find(g=>g.code==='779').alert,false);
});

test('review center groups multiple reasons, retains until resolved and never changes accounting when acknowledged',()=>{
  const {LD,F,d,lot,changes}=fixture(), imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'p',name:'مشتری & آزمایشی',role:'customer'}];
  d.csLots=[lot({code:'778',partition:'1',product:'انگور',importKey:'778/1',rate:123})];
  imp.applyReport(rep,false);
  const before=plain(d), count=changes.length;
  let items=F.coldstoreReviewItems(), i=items.find(x=>x.code==='778');
  assert.equal(items.filter(x=>x.code==='778').length,1);
  assert.ok(i.reasons.some(r=>r.type==='fee'));const r=i.reasons.find(r=>r.type==='warehouse');
  assert.ok(r);assert.deepEqual(plain(d),before);assert.equal(changes.length,count);
  assert.ok(F.acknowledgeWarehouseDiscrepancy(r.lotId,'stale'));
  assert.equal(F.acknowledgeWarehouseDiscrepancy(r.lotId,r.fingerprint),null);
  assert.equal(d.transactions.length,0);assert.equal(d.csLots[0].weightKg,before.csLots[0].weightKg);
  i=F.coldstoreReviewItems().find(x=>x.code==='778');assert.ok(i.reasons.some(x=>x.type==='fee'));assert.ok(!i.reasons.some(x=>x.type==='warehouse'));
  const g=F.coldstoreCollection().find(x=>x.code==='778');assert.equal(F.setCollectionFee(g.key,g.fingerprint,1000),null);
  assert.equal(F.coldstoreReviewItems().some(x=>x.code==='778'),false);
  assert.ok(F.coldstoreCollection().find(x=>x.code==='778').alert,'collection alert remains until full payment');
  d.csLots[0].warehouseStock={...d.csLots[0].warehouseStock,kgLeft:19};
  i=F.coldstoreReviewItems().find(x=>x.code==='778');assert.ok(i.reasons.some(x=>x.type==='warehouse'));
});
test('review center: verified omission marks only in-scope active rows and reappearance clears flag',()=>{
  const {LD,F,d,lot}=fixture(), imp=LD.coldstoreImport;
  const rep=imp.reconcileReports([imp.parseReport(warehouseXML('cardex')),imp.parseReport(warehouseXML('documents'))]);
  d.people=[{id:'p',name:'مشتری & آزمایشی',role:'customer'}];
  d.csLots=[lot({id:'missing',code:'778',partition:'1',product:'انگور',importKey:'778/1'}),lot({id:'old',code:'old',partition:'1',product:'انگور',importKey:'old/1',inDate:'2025-11-01'})];
  const subset={...rep,rows:rep.rows.filter(r=>r.partition!=='1')};
  const before=plain(d);
  assert.equal(imp.applyReport(subset,true).reviewMissing,1);assert.deepEqual(plain(d),before);
  imp.applyReport(subset,false);
  assert.ok(d.csLots.find(x=>x.id==='missing').warehouseMissing);
  assert.equal(d.csLots.find(x=>x.id==='old').warehouseMissing,undefined);
  assert.equal(d.csLots.find(x=>x.id==='missing').outDate,undefined);
  assert.ok(F.coldstoreReviewItems().find(x=>x.code==='778').reasons.some(x=>x.type==='missing'));
  imp.applyReport(rep,false);
  assert.equal(d.csLots.find(x=>x.id==='missing').warehouseMissing,null);
  assert.ok(!F.coldstoreReviewItems().find(x=>x.code==='778').reasons.some(x=>x.type==='missing'));
});
test('review center finds incomplete contracts even without group, includes failed import and unallocated rent, excludes pure debt',()=>{
  const {F,d,lot,tx}=fixture();
  d.people=[{id:'p',name:'آزمایشی'}];
  d.csLots=[lot({id:'incomplete',personId:'unknown',inDate:'bad',weightKg:0}),lot({id:'ok',code:'OK',product:'سیب'}),lot({id:'pay',code:'PAY',product:'سیب'})];
  d.settings.csWarehouseImportIssue={date:'2026-12-01',message:'گزارش نامعتبر'};
  const categoryId=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='کرایه نگهداری').id;
  const pay=tx({personId:'p',unitId:'coldstore',categoryId,amount:100});
  let items=F.coldstoreReviewItems();
  assert.equal(items.length,2);assert.ok(items.some(x=>x.key==='import-issue'));
  assert.ok(items.find(x=>x.key==='lot:incomplete').reasons.some(x=>x.type==='date'));
  assert.ok(items.find(x=>x.key==='lot:incomplete').reasons.some(x=>x.type==='customer'));
  d.transactions=[pay];
  items=F.coldstoreReviewItems();assert.ok(items.find(x=>x.code==='PAY').reasons.some(x=>x.type==='payment'));
  assert.ok(items.find(x=>x.code==='OK').reasons.some(x=>x.type==='payment'));
});

test('contract accounts: zero legacy rate is unknown, multiple partitions group by contract and receipts allocate once',()=>{
  const {F,d,lot,tx}=fixture();
  d.people=[{id:'p',name:'آزمایشی'}];
  d.csLots=[lot({id:'a',code:'5',rate:0,weightKg:100}),lot({id:'b',code:'5',rate:0,weightKg:50}),lot({id:'c',code:'6',rate:10})];
  const categoryId=d.categories.find(c=>c.unitId==='coldstore'&&c.name==='کرایه نگهداری').id;
  d.transactions=[tx({id:'r',personId:'p',unitId:'coldstore',categoryId,amount:200})];
  let groups=F.contractAccounts(), a=groups.find(g=>g.code==='5'), b=groups.find(g=>g.code==='6');
  assert.equal(a.initial,150);assert.equal(a.fee,null);assert.equal(a.accountBalance,null);
  assert.equal(b.accountBalance,null);assert.equal(F.contractTotals(groups).unallocated,200);
  assert.equal(F.setCollectionFee(a.key,a.fingerprint,900),null);
  const cash=F.pnl({unitId:'coldstore'}).income;
  assert.equal(F.assignColdstoreReceipt('r','tx',a.key),null);
  groups=F.contractAccounts();a=groups.find(g=>g.code==='5');b=groups.find(g=>g.code==='6');
  assert.equal(a.paid,200);assert.equal(a.accountBalance,700);assert.equal(b.paid,0);
  assert.equal(F.contractTotals(groups).unallocated,0);
  assert.equal(F.pnl({unitId:'coldstore'}).income,cash);
  assert.notEqual(F.assignColdstoreReceipt('r','tx',b.key),null);
});

test('contract tariff estimate uses verified initial kilograms and explicit grade only, never silently books revenue',()=>{
  const {F,d,lot,LD}=fixture();
  d.settings.csAppleTariffs=[{year:1405,grade1:8000,grade2:4000}];
  d.csLots=[lot({code:'5',product:'سیب',stockOnly:true,rate:0,inKg:100,weightKg:40,reportVerified:true,
    importSeason:1405,importMovements:[{id:'in',type:'ورود',date:'2026-11-27',kg:100},{id:'out',type:'خروج',date:'2026-12-01',kg:60}]})];
  let g=F.contractAccounts()[0];assert.equal(g.quote,null);assert.equal(g.fee,null);assert.ok(g.alert);
  assert.equal(F.setContractGrade('lot','grade2'),null);
  g=F.contractAccounts()[0];assert.equal(g.quote.amount,400000);assert.equal(g.fee,null);
  assert.equal(F.setCollectionFee(g.key,g.fingerprint,g.quote.amount,true),null);
  g=F.contractAccounts()[0];assert.equal(g.fee,400000);assert.equal(g.accountBalance,400000);
  assert.equal(d.transactions.length,0);
  const next=LD.J.toISO(1406,1,1);
  assert.equal(F.contractAccounts(next)[0].fee,null);
  assert.equal(F.contractAccounts(next)[0].quote,null);
  assert.equal(F.setContractGrade('lot','grade1'),null);
  assert.equal(F.contractAccounts()[0].fee,null);
  assert.equal(F.contractAccounts()[0].quote.amount,800000);
});

test('accounting reconciliation: rial conversion, name plus partition, whole-season early entries, no ledger writes',()=>{
  const {LD,F,d,changes}=fixture(),i=LD.coldstoreImport;
  const stock=i.reconcileReports(['cardex','documents'].map(k=>i.parseReport(warehouseXML(k))));
  const xml=rows=>'<Workbook>تاریخ تهیه : 1405/09/10'+[['لیست دریافت و پرداخت ها از تاریخ 1405/02/31 تا تاریخ 1406/02/31'],['مبلغ چک','مبلغ نقد','توضیحات','بابت','نوع','سفارش','مشتری','تاریخ','شماره'],...rows,[0,rows.reduce((a,r)=>a+r[1],0),'جمع دریافتی']].map(r=>'<Row>'+r.map(x=>'<Cell><Data>'+x+'</Data></Cell>').join('')+'</Row>').join('')+'</Workbook>';
  const receipts=[[0,3000,'کد 1','حق الحفاظ','دریافت',0,'مشتری &amp; آزمایشی','1405/08/10','1'],[0,2000,'کد 3','حق الحفاظ','دریافت',0,'مشتری دیگر آزمایشی','1405/08/11','2']];
  const receipt=i.parseReceiptReport(xml(receipts));
  const options={unit:'rial',grade1:100,grade2:50,grape:10,dateRate:20,generic:'grade1',early:'yes',partition:'yes'};
  const snap=i.reconcileAccounting(stock,receipt,options),first=snap.rows.find(r=>r.code==='778'),other=snap.rows.find(r=>r.code==='779');
  assert.equal(first.initial,200);assert.equal(first.fee,2000);assert.equal(first.paid,300);assert.equal(first.balance,1700);assert.equal(first.alert,true);
  assert.equal(other.paid,200);assert.equal(snap.pending.length,0);assert.equal(changes.length,0);
  i.saveAccountingSnapshot(snap);assert.equal(d.transactions.length,0);assert.equal(d.csLots.length,0);assert.equal(F.pnl({unitId:'coldstore'}).income,0);
  const count=changes.length;i.saveAccountingSnapshot(snap);assert.equal(changes.length,count);
  assert.throws(()=>i.saveAccountingSnapshot({...snap,sourceReceipts:[]}));
  const unresolved=i.reconcileAccounting(stock,receipt,{...options,partition:'no',early:'no'});
  assert.equal(unresolved.pending.length,2);assert.equal(unresolved.rows[0].balance,null);
  assert.throws(()=>i.parseReceiptReport(xml([receipts[0],receipts[0]])),/تکراری/);
  assert.throws(()=>i.parseReceiptReport(xml(receipts).replace('5000','5001')),/جمع/);
});

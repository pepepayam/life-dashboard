/* Synthetic business rules; no source data, network, or credentials. */
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
function fixture(){
 const LD={},c=vm.createContext({LD,window:{LD,addEventListener(){}},document:{addEventListener(){}},console,setTimeout,clearTimeout,Node:class{},Element:class{}});
 for(const f of ['util','jalali','store','finance','coldstore'])vm.runInContext(fs.readFileSync('js/'+f+'.js','utf8'),c);
 LD.todayISO=()=> '2026-12-26';LD.state.data=LD.defaultData();LD.changed=()=>{};const d=LD.state.data,C=LD.coldstore;
 d.people=[{id:'p',name:'باغدار آزمایشی',role:'customer'},{id:'q',name:'دیگر آزمایشی',role:'customer'}];
 const stock={rows:[{contract:'100',partition:'1',name:'باغدار آزمایشی',product:'سیب درجه 1',kgIn:100,kgOut:60,kgLeft:40,boxIn:10,boxOut:6,boxLeft:4,movements:[{id:'1',date:'2026-10-01',type:'ورود',kg:100},{id:'2',date:'2026-10-02',type:'خروج',kg:60}]},
 {contract:'100',partition:'2',name:'باغدار آزمایشی',product:'سیب درجه 2',kgIn:100,kgOut:50,kgLeft:50,boxIn:10,boxOut:5,boxLeft:5,movements:[{id:'3',date:'2026-10-01',type:'ورود',kg:100},{id:'4',date:'2026-10-02',type:'خروج',kg:50}]}]};
 const options={unit:'rial',partition:'yes',grade1:100,grade2:50,grape:100,dateRate:25,generic:'grade1',early:'yes'};
 const receipt=(id,desc,cash,reason='حق الحفاظ')=>({id,desc,cash,cheque:0,reason,name:'باغدار آزمایشی',date:'2026-10-03'});
 const snapshot=(rs=[])=>{d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-10-03',receiptDate:'2026-10-03',options,productCodes:C.reconcileCodes(stock,{rows:rs},options,1405),rows:[]};};
 const r=code=>C.accounts(1405).rows.find(r=>r.code===code);
 const reserve=(extra={})=>({personId:'p',year:1405,codes:'۱، ۲',reservedKg:400,date:'2026-09-01',status:'open',...extra});
 return {LD,C,d,stock,options,receipt,snapshot,r,reserve};
}
test('one contract multiple product codes: correct independent grade, payment, strict half threshold',()=>{
 const {C,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد ۱',20000),receipt('b','کد ۲',10000)]);
 // Persian numeral normalization happens in parser; direct code reconciliation should support it too
 assert.equal(r('1').fee,10000);assert.equal(r('2').fee,5000);
 assert.equal(r('1').paid,2000);assert.equal(r('2').paid,1000);
 assert.equal(r('1').alert,true);assert.equal(r('2').alert,false);
});
test('ambiguous contract-level and name-only receipts are not divided between product codes',()=>{
 const {C,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد 100',9000),receipt('b','',1000)]);
 assert.equal(C.accounts(1405).pending.length,2);assert.equal(r('1').paid,0);assert.equal(r('1').balance,null);assert.equal(r('2').balance,null);
});
test('reservation retains original requested weight, revised capacity, final shortfall, season reuse',()=>{
 const {C,snapshot,reserve}=fixture();snapshot();
 assert.equal(C.saveReservation(reserve()),null);let p=C.reservations(1405)[0];
 assert.equal(p.actual,200);assert.equal(p.originalKg,400);assert.equal(p.unused,200);assert.equal(p.final,false);
 assert.equal(C.saveReservation(reserve({reservedKg:300,status:'complete'}),p.id),null);p=C.reservations(1405)[0];
 assert.equal(p.originalKg,400);assert.equal(p.reservedKg,300);assert.equal(p.variance,-200);assert.equal(p.unused,0);assert.equal(p.history.length,1);
 assert.notEqual(C.saveReservation(reserve({personId:'q'})),null);
 assert.equal(C.saveReservation(reserve({year:1406,personId:'q'})),null);
 assert.notEqual(C.saveReservation(reserve({status:'cancelled'}),p.id),null);
});
test('fixed amount applied once per product code, flat and per-kg discounts, service debt and no ledger mutation',()=>{
 const {C,d,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد 1',80000),receipt('b','کد 1',10000,'باسکول')]);
 assert.equal(C.saveTerms(1405,'1',r('1').name,{mode:'fixed',rate:10000}),null);
 assert.equal(C.saveCharge(1405,'1',r('1').name,{kind:'service',amount:1500,date:'2026-10-02',note:'باسکول'}),null);
 assert.equal(C.saveCharge(1405,'1',r('1').name,{kind:'discountRate',amount:10,date:'2026-10-02',note:'توافق'}),null);
 assert.equal(C.saveCharge(1405,'1',r('1').name,{kind:'discount',amount:1000,date:'2026-10-02',note:'توافق دوم'}),null);
 assert.equal(r('1').fee,8000);assert.equal(r('1').rentBalance,0);assert.equal(r('1').serviceBalance,500);assert.equal(r('1').balance,500);assert.equal(r('1').alert,false);assert.equal(r('1').serviceAlert,true);assert.equal(d.transactions.length,0);
});
test('unclassified receipt reduces total balance without silently clearing service or rent components',()=>{
 const {C,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد 1',100000,'علی الحساب')]);
 assert.equal(r('1').balance,0);assert.equal(r('1').rentBalance,null);assert.ok(r('1').alert);assert.equal(r('1').unknownPaid,10000);
 assert.equal(C.allocateReceipt(1405,'1',r('1').name,r('1').receipts[0],'rent'),null);assert.equal(r('1').alert,false);
});
test('daily kg-days and agreed excess after fixed-duration term; no automatic extra rate',()=>{
 const {C,snapshot,r}=fixture();snapshot();
 assert.equal(C.kgDays(r('1'),'2026-10-01','2026-10-03'),240);
 assert.equal(C.kgDays(r('1'),'2026-10-02','2026-10-03'),140);
 assert.equal(C.kgDays(r('1'),'2026-10-03','2026-10-03'),40);
 assert.equal(C.saveTerms(1405,'1',r('1').name,{mode:'daily',rate:10}),null);assert.equal(r('1').fee,2400);
 assert.equal(C.saveTerms(1405,'1',r('1').name,{mode:'term',rate:25,end:'2026-10-02'}),null);assert.equal(r('1').fee,null);
 assert.equal(C.saveTerms(1405,'1',r('1').name,{mode:'term',rate:25,end:'2026-10-02',extraAmount:600,extraThrough:'2026-10-03',extraNote:'توافق فاکتور'}),null);assert.equal(r('1').fee,3100);
});
test('old single-code report readable, multi-code report not divided, read does not mutate data',()=>{
 const {C,d}=fixture();d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-10-03',receiptDate:'2026-10-03',rows:[{code:'101',parts:['2'],name:'باغدار آزمایشی',product:'سیب',initial:50,released:30,remaining:20,fee:5000,paid:0,balance:5000,receipts:[]},{code:'102',parts:['3','4'],name:'باغدار آزمایشی',product:'سیب',initial:100,released:30,remaining:70,fee:10000,paid:0,balance:10000,receipts:[]}],pending:[]};
 const before=JSON.stringify(d);const a=C.accounts(1405);assert.equal(a.rows.length,1);assert.equal(a.rows[0].code,'2');assert.equal(a.rows[0].fee,5000);assert.equal(a.unresolved.length,1);assert.equal(JSON.stringify(d),before);
});
test('different reservation edits survive existing three-way sync via independent settings keys',()=>{
 const {C,LD,d,reserve,snapshot}=fixture();snapshot();const base=LD.clone(d);
 assert.equal(C.saveReservation(reserve()),null);const local=LD.clone(d);
 LD.state.data=LD.clone(base);assert.equal(C.saveReservation(reserve({personId:'q',codes:'9'})),null);const remote=LD.clone(LD.state.data);
 const merged=LD.mergeThree(base,local,remote);LD.state.data=merged;assert.equal(C.records('reservation').length,2);
});

test('code profile edit changes display metadata only, keeps imported amounts and source intact',()=>{
 const {C,d,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد 1',20000)]);
 const before=JSON.stringify({s:d.settings.csAccountingSnapshot,l:d.csLots,t:d.transactions}),g=r('1');
 assert.equal(C.saveProfile(1405,'1',g.name,g.personId,{label:'باغ شمالی',note:'یادداشت آزمایشی'}),null);
 assert.equal(r('1').profile.label,'باغ شمالی');assert.equal(r('1').profile.note,'یادداشت آزمایشی');
 assert.equal(r('1').fee,10000);assert.equal(r('1').paid,2000);assert.equal(r('1').balance,8000);assert.equal(r('1').alert,true);
 assert.equal(JSON.stringify({s:d.settings.csAccountingSnapshot,l:d.csLots,t:d.transactions}),before);
 assert.notEqual(C.saveProfile(1405,'1',g.name,g.personId,{label:'ویرایش قدیمی',note:''},null),null);
 assert.equal(C.saveProfile(1405,'1',g.name,g.personId,{label:'باغ جدید',note:''},r('1').profile),null);
 assert.equal(r('1').profile.label,'باغ جدید');
});
test('code profile is owner and season bound and validates only text fields',()=>{
 const {C,snapshot,r,d}=fixture();snapshot();const g=r('1');
 assert.notEqual(C.saveProfile(1405,'1','مالک دیگر',g.personId,{label:'الف',note:''}),null);
 assert.notEqual(C.saveProfile(1405,'1',g.name,g.personId,{label:'x'.repeat(121),note:''}),null);
 assert.equal(C.saveProfile(1405,'1',g.name,g.personId,{label:'نام باغ',note:''}),null);
 const row=d.settings.csAccountingSnapshot.productCodes.rows[0];row.name='مشتری دیگر';
 assert.equal(r('1').profile,null);
 assert.notEqual(C.saveProfile(1405,'1',g.name,g.personId,{label:'تغییر',note:''}),null);
 assert.notEqual(C.saveProfile(1406,'1',g.name,g.personId,{label:'تغییر',note:''}),null);
});
test('box correction saves per product code; source, fee, weight, receipts and urgent alert unchanged',()=>{
 const {C,d,snapshot,receipt,r}=fixture();snapshot([receipt('a','کد 1',20000)]);
 const g=r('1'),before=JSON.stringify(d.settings.csAccountingSnapshot);
 assert.notEqual(C.saveBoxes(g,{boxIn:4,boxOut:5,note:'خطا'}),null);
 assert.notEqual(C.saveBoxes(g,{boxIn:10.5,boxOut:5,note:'خطا'}),null);
 assert.notEqual(C.saveBoxes(g,{boxIn:'',boxOut:0,note:'خطا'}),null);
 assert.equal(C.saveBoxes(g,{boxIn:12,boxOut:7,note:'رسید'}),null);
 const x=r('1');assert.deepEqual([x.boxIn,x.boxOut,x.boxLeft],[12,7,5]);assert.equal(x.rawBoxes.boxIn,10);
 assert.equal(x.balance,g.balance);assert.equal(x.alert,g.alert);assert.equal(x.initial,g.initial);assert.equal(r('2').boxIn,10);
 assert.equal(JSON.stringify(d.settings.csAccountingSnapshot),before);assert.equal(d.transactions.length,0);
 assert.notEqual(C.saveBoxes(g,{boxIn:13,boxOut:7,note:'قدیمی'}),null);
 assert.equal(C.saveBoxes(x,{boxIn:13,boxOut:7,note:'تصحیح'}),null);
 assert.equal(r('1').boxCorrection.history.length,1);
 d.settings.csAccountingSnapshot.productCodes.rows[0].boxIn=14;
 d.settings.csAccountingSnapshot.productCodes.rows[0].boxLeft=8;
 assert.equal(r('1').boxStale,true);assert.equal(r('1').boxReview,true);assert.equal(r('1').boxIn,14);
 assert.equal(r('1').balance,g.balance);
});
test('legacy report missing boxes: review resolves after correction and is not interpreted as zero',()=>{
 const {C,d,r}=fixture();d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-10-03',receiptDate:'2026-10-03',rows:[{code:'101',parts:['1'],name:'باغدار آزمایشی',product:'سیب',initial:50,released:30,remaining:20,fee:5000,paid:0,balance:5000,receipts:[]}],pending:[]};
 const g=r('1');assert.equal(g.boxReview,true);assert.equal(g.rawBoxes.boxIn,null);
 assert.equal(C.saveBoxes(g,{boxIn:5,boxOut:3,note:'کاردکس'}),null);
 assert.equal(r('1').boxReview,false);assert.equal(r('1').review,false);assert.equal(r('1').boxLeft,2);
 d.settings.csAccountingSnapshot.rows[0].name='دیگر آزمایشی';assert.equal(r('1').boxCorrection,null);assert.equal(r('1').boxReview,true);
});
test('legacy internal lot correction retains warehouse document and history, rejects stale and carton-rate changes',()=>{
 const {LD,d}=fixture(),F=LD.fin;
 const l={id:'test',personId:'p',code:'100',partition:'1',product:'سیب',inDate:'2026-10-01',weightKg:100,cartons:8,basis:'kg',billing:'monthly',rate:100,warehouseStock:{kgLeft:100,boxLeft:10,inDate:'2026-10-01',outDate:null,movements:[]}};
 d.csLots=[l];const before=JSON.stringify(l),fee=F.lotFee(l).fee;
 assert.notEqual(F.correctLotCartons(l.id,before,-1,'خطا'),null);
 assert.equal(F.correctLotCartons(l.id,before,10,'رسید'),null);
 const x=LD.db.get('csLots',l.id);assert.equal(x.cartons,10);assert.equal(x.cartonCorrections[0].from,8);assert.equal(F.warehouseDiscrepancy(x),null);assert.equal(F.lotFee(x).fee,fee);
 assert.equal(JSON.stringify(x.warehouseStock),JSON.stringify(l.warehouseStock));
 assert.notEqual(F.correctLotCartons(l.id,before,12,'قدیمی'),null);
 LD.db.put('csLots',{id:l.id,basis:'carton'});const y=LD.db.get('csLots',l.id);
 assert.notEqual(F.correctLotCartons(l.id,JSON.stringify(y),11,'رسید'),null);
});

function duplicateReviewFixture(){
 const f=fixture(),{d,LD}=f;
 f.snapshot();
 d.settings.csAccountingSnapshot.receiptFrom='2026-09-01';
 d.csLots=f.stock.rows.map((r,i)=>({id:'lot'+i,personId:'p',code:r.contract,partition:r.partition,product:r.product,
  stockOnly:true,importKey:r.contract+'/'+r.partition,importSeason:1405,reportDate:'2026-10-02',
  inDate:'2026-10-01',weightKg:r.kgLeft,inKg:r.kgIn,cartons:r.boxLeft,inCartons:r.boxIn,
  rate:0,basis:'kg',billing:'monthly',importMovements:r.movements}));
 return f;
}
test('only duplicate stock-only alert is archived; report amounts and urgent collection stay unchanged',()=>{
 const {C,LD,d,r}=duplicateReviewFixture();
 const raw=LD.fin.coldstoreReviewItems();assert.equal(raw.length,1);
 assert.ok(raw[0].reasons.some(x=>x.type==='fee'));
 const before=JSON.stringify(d),due=r('1').balance;
 const split=C.splitLegacyReviews(raw);
 assert.equal(split.covered.length,1);assert.equal(split.active.length,0);
 assert.equal(r('1').alert,true);assert.equal(r('1').balance,due);assert.equal(JSON.stringify(d),before);
});
test('keep alert when source mismatch, missing code, independent error or corrected historical movement',()=>{
 for(const mutate of [
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows[0].name='شخص دیگر';},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows.pop();},
  f=>{f.d.csLots[0].reportDate='2026-10-04';},
  f=>{f.d.csLots[0].importMovements[0]={...f.d.csLots[0].importMovements[0],id:'different'};},
  f=>{f.d.csLots[0].warehouseMissing={date:'2026-10-04'};},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows[0].boxLeft=3;},
  f=>{f.d.people.push({id:'duplicate',name:f.d.people[0].name});},
  f=>{f.d.transactions.push({id:'income',type:'income',unitId:'coldstore',personId:'p',amount:500,date:'2026-10-03'});}
 ]){
  const f=duplicateReviewFixture(); mutate(f);
  const split=f.C.splitLegacyReviews();assert.equal(split.covered.length,0);assert.equal(split.reference.length,0);assert.ok(split.active.length>0);
 }
});
test('previous import failure remains active even when duplicate old contract alerts are archived',()=>{
 const {C,d}=duplicateReviewFixture();
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'آزمون خطای ورود'};
 const s=C.splitLegacyReviews();
 assert.equal(s.covered.length,1);assert.equal(s.active.length,1);assert.equal(s.active[0].key,'import-issue');
});

test('archive and restore only resolved duplicates; seen active items remain open and urgent debt stays red',()=>{
 const {C,d,r}=duplicateReviewFixture();
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'خطای ساختگی'};
 const financial=()=>JSON.stringify([d.csLots,d.transactions,d.settings.csAccountingSnapshot,d.settings.csWarehouseImportIssue]);
 const before=financial(),i=C.reviewInbox();
 assert.equal(i.active.length,1);assert.equal(i.covered.length,1);assert.equal(i.archived.length,0);
 assert.ok(C.markReviews([i.active[0]],'archive'));assert.equal(financial(),before);
 assert.equal(C.markReviews([i.active[0]],'seen'),null);assert.equal(C.reviewInbox().active[0].reviewStatus,'seen');
 assert.equal(C.markReviews(i.covered,'archive'),null);
 assert.equal(C.reviewInbox().covered.length,0);assert.equal(C.reviewInbox().archived.length,1);
 assert.equal(C.reviewInbox().active.length,1);assert.equal(r('1').alert,true);assert.equal(r('1').balance,10000);
 assert.equal(C.markReviews(C.reviewInbox().archived,'restore'),null);
 assert.equal(C.reviewInbox().covered.length,1);assert.equal(financial(),before);
});
test('stale or mixed selection refuses the whole archive batch; later mismatches reopen automatically',()=>{
 const {C,d}=duplicateReviewFixture();
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'خطای ساختگی'};
 const i=C.reviewInbox(),before=JSON.stringify(d);
 assert.ok(C.markReviews([...i.covered,...i.active],'archive'));assert.equal(JSON.stringify(d),before);
 assert.ok(C.markReviews([{...i.covered[0],reviewFingerprint:'stale'}],'archive'));assert.equal(JSON.stringify(d),before);
 assert.equal(C.markReviews(i.covered,'archive'),null);assert.equal(C.reviewInbox().archived.length,1);
 d.settings.csAccountingSnapshot.stockDate='2026-10-05';
 assert.equal(C.reviewInbox().archived.length,0);assert.equal(C.reviewInbox().covered.length,1);
 assert.ok(C.markReviews(i.covered,'archive'));
 assert.equal(C.markReviews(C.reviewInbox().covered,'archive'),null);
 d.settings.csAccountingSnapshot.productCodes.rows[0].boxLeft=3;
 assert.equal(C.reviewInbox().archived.length,0);assert.equal(C.reviewInbox().active.length,2);
});
test('group archive works for multiple resolved contracts and does not write financial fields',()=>{
 const f=duplicateReviewFixture(),{C,d,stock,options}=f;
 stock.rows[1].contract='101';d.csLots[1].code='101';d.csLots[1].importKey='101/2';
 d.settings.csAccountingSnapshot.productCodes=C.reconcileCodes(stock,{rows:[]},options,1405);
 const i=C.reviewInbox(),before=JSON.stringify([d.csLots,d.transactions,d.settings.csAccountingSnapshot]);
 assert.equal(i.covered.length,2);assert.equal(C.markReviews(i.covered,'archive'),null);
 assert.equal(C.reviewInbox().archived.length,2);assert.equal(C.reviewInbox().covered.length,0);
 assert.equal(JSON.stringify([d.csLots,d.transactions,d.settings.csAccountingSnapshot]),before);
});

test('older rated imported records with a complete newer code reference are separate, never archived as reconciled',()=>{
 const {C,d,r}=duplicateReviewFixture();
 d.csLots[0].stockOnly=false;d.csLots[0].rate=100;d.csLots[0].product='سیب';
 d.csLots[0].variety='درجه ۱';
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'خطای ساختگی'};
 const before=JSON.stringify(d);
 const i=C.reviewInbox();
 assert.equal(i.active.length,1);assert.equal(i.active[0].key,'import-issue');
 assert.equal(i.covered.length,0);assert.equal(i.reference.length,1);assert.equal(i.archived.length,0);
 assert.notEqual(C.markReviews(i.reference,'archive'),null);
 assert.equal(JSON.stringify(d),before);assert.equal(r('1').alert,true);assert.equal(r('1').balance,10000);
});
test('reference-backed legacy warning reopens when a manual receipt, newer lot, mismatch or incomplete report occurs',()=>{
 for(const mutate of [
  f=>{f.d.transactions.push({id:'manual',type:'income',unitId:'coldstore',personId:'p',amount:500,date:'2026-10-04'});},
  f=>{f.d.csLots[0].reportDate='2026-10-04';},
  f=>{f.d.csLots[0].importKey='manual';},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows[0].name='دیگر';},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows.pop();},
  f=>{f.d.csLots[0].warehouseMissing={date:'2026-10-04'};},
  f=>{f.d.csLots[0].importMovements[0]={...f.d.csLots[0].importMovements[0],id:'changed'};}
 ]){
  const f=duplicateReviewFixture();f.d.csLots[0].stockOnly=false;f.d.csLots[0].rate=100;
  assert.equal(f.C.splitLegacyReviews().reference.length,1);
  mutate(f);const split=f.C.splitLegacyReviews();assert.equal(split.reference.length,0);assert.ok(split.active.length);
 }
});
test('realistic-size legacy ledger with rate and label differences remains inspectable separately from one genuine open issue',()=>{
 const {C,d,LD,options}=fixture();
 const year=1405,name='باغدار آزمایشی';
 const rows=Array.from({length:141},(_,i)=>({contract:String(Math.min(i+1,129)),partition:String(i+1),name,product:'سیب درجه 1',kgIn:100,kgOut:60,kgLeft:40,boxIn:10,boxOut:6,boxLeft:4,
  movements:[{id:'in'+i,date:'2026-10-01',type:'ورود',kg:100,box:10},{id:'out'+i,date:'2026-10-02',type:'خروج',kg:60,box:6}]}));
 d.settings.csAccountingSnapshot={year,stockDate:'2026-10-03',receiptDate:'2026-10-03',receiptFrom:'2026-09-01',options,productCodes:C.reconcileCodes({rows},{rows:[]},options,year),rows:[]};
 d.csLots=rows.map((r,i)=>({id:'lot'+i,personId:'p',code:r.contract,partition:r.partition,product:'سیب',stockOnly:false,importKey:r.contract+'/'+r.partition,importSeason:year,reportDate:'2026-10-02',inDate:'2026-10-01',weightKg:50,inKg:100,cartons:5,rate:0,basis:'kg',billing:'monthly'}));
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'خطای ساختگی'};
 const before=JSON.stringify(d),split=C.splitLegacyReviews();
 assert.equal(split.reference.length,129);assert.equal(split.active.length,1);assert.equal(split.covered.length,0);
 assert.equal(C.accounts(year).rows.filter(r=>r.alert).length,141);assert.equal(JSON.stringify(d),before);
 const financial=()=>JSON.stringify([d.csLots,d.transactions,d.settings.csAccountingSnapshot,d.settings.csWarehouseImportIssue]);
 const original=financial();
 assert.equal(C.setReportOnly(true),null);assert.ok(C.sourceMode());
 assert.equal(C.reviewInbox().inactive.length,130);assert.equal(C.reviewInbox().active.length,0);
 assert.equal(C.accounts(year).rows.filter(r=>r.alert).length,141);assert.equal(financial(),original);
 assert.notEqual(C.markReviews(C.reviewInbox().inactive,'archive'),null);
 assert.equal(C.setReportOnly(false),null);assert.equal(C.sourceMode(),null);
 assert.equal(C.reviewInbox().active.length,1);assert.equal(C.reviewInbox().reference.length,129);assert.equal(financial(),original);
});

test('report-only source selection does not suppress changed notices or independent errors',()=>{
 for(const mutate of [
  f=>{f.d.transactions.push({id:'manual',type:'income',unitId:'coldstore',personId:'p',amount:500,date:'2026-10-04'});},
  f=>{f.d.csLots[0].reportDate='2026-10-04';},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows[0].name='دیگر';},
  f=>{f.d.settings.csAccountingSnapshot.productCodes.rows.pop();},
  f=>{f.d.csLots[0].warehouseMissing={date:'2026-10-04'};},
  f=>{f.d.csLots[0].cartons=9;},
 ]){
  const f=duplicateReviewFixture();f.d.csLots[0].stockOnly=false;f.d.csLots[0].rate=100;
  assert.equal(f.C.setReportOnly(true),null);assert.equal(f.C.reviewInbox().inactive.length,1);
  mutate(f);assert.equal(f.C.reviewInbox().inactive.length,0);
 }
 const f=duplicateReviewFixture();f.d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'old'};
 assert.equal(f.C.setReportOnly(true),null);assert.equal(f.C.reviewInbox().inactive.length,2);
 f.d.settings.csWarehouseImportIssue.message='new';assert.ok(f.C.reviewInbox().active.some(i=>i.key==='import-issue'));
 f.d.settings.csAccountingSnapshot.receiptFrom=null;assert.equal(f.C.sourceMode(),null);assert.notEqual(f.C.setReportOnly(true),null);
});

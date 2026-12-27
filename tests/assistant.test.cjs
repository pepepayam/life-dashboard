const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const fixture=()=>{
  const LD={},blocked=()=>{throw Error('write/network not allowed');};
  const c=vm.createContext({LD,window:{LD,addEventListener(){}},Element:class{append(){}prepend(){}},fetch:blocked,localStorage:{setItem:blocked},sessionStorage:{setItem:blocked},document:{addEventListener(){}},setTimeout,clearTimeout});
  for(const f of ['util','jalali','store','finance','assistant'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',f+'.js'),'utf8'),c);
  LD.todayISO=()=> '2026-12-26';LD.state.data=LD.defaultData();LD.state.session={key:'synthetic'};
  LD.changed=blocked;for(const k of ['put','putMany','remove','setSettings'])LD.db[k]=blocked;
  return {LD,A:LD.assistant,F:LD.fin,d:LD.state.data};
};
const value=(r,label)=>r.metrics.find(x=>x.label===label)?.value;
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze);}return o;};
test('financial period and unit scope match tested engine; transfers and future excluded',()=>{
  const {LD,A,F,d}=fixture(),a=d.accounts[0].id;
  d.transactions=[{id:'a',date:'2026-12-24',type:'income',amount:1000,unitId:'personal',accountId:a},{id:'b',date:'2026-12-25',type:'expense',amount:300,unitId:'personal',accountId:a},{id:'c',date:'2026-12-25',type:'income',amount:900,unitId:'cafe'},{id:'d',date:'2026-12-30',type:'income',amount:8000,unitId:'personal'},{id:'e',date:'2026-12-25',type:'transfer',amount:100,unitId:'personal',accountId:a}];
  const r=A.analyze('finance',{unitId:'personal',period:'all'});
  assert.equal(value(r,'درآمد ثبت‌شده'),1000);assert.equal(value(r,'هزینه ثبت‌شده'),300);assert.equal(value(r,'جریان خالص'),700);
  assert.equal(r.to,LD.todayISO());assert.equal(value(r,'جریان خالص'),F.pnl({unitId:'personal',to:r.to}).net);
});
test('cafes aggregate same-day sales and no double counting; empty days not invented',()=>{
  const {A,d}=fixture();
  d.cafeSales=[{date:'2026-12-24',cash:100,card:100,customers:1},{date:'2026-12-24',cash:300,card:0,customers:2}];
  d.transactions=[{id:'ex',date:'2026-12-24',type:'expense',unitId:'cafe',amount:50}];
  const r=A.analyze('cafe',{unitId:'personal',period:'all'});
  assert.equal(value(r,'فروش روزانه ثبت‌شده'),500);assert.equal(value(r,'کل درآمد ثبت‌شده'),500);assert.equal(value(r,'روز دارای فروش'),1);assert.equal(value(r,'جریان خالص'),450);
});
test('coldstore includes active stock and excludes stock-only fees',()=>{
  const {A,d}=fixture();d.people=[{id:'p',name:'مشتری آزمایشی'}];
  d.csLots=[{id:'a',personId:'p',inDate:'2026-12-26',basis:'kg',weightKg:10,rate:100},{id:'b',personId:'p',inDate:'2026-12-26',basis:'kg',weightKg:20,rate:100,stockOnly:true}];
  const r=A.analyze('coldstore');assert.equal(value(r,'وزن فعال (کیلوگرم)'),30);assert.equal(value(r,'مطالبات مثبت مشتریان'),1000);assert.equal(r.rows[0].label,'مشتری آزمایشی');
});
test('due excludes private vault even if accessed via getter, includes overdue and next installment',()=>{
  const {A,d}=fixture();d.loans=[{id:'l',title:'قسط ساختگی',count:2,paidCount:0,installment:200,firstDue:'2026-12-25',unitId:'personal'}];
  Object.defineProperty(d,'vault',{get(){throw Error('vault must not be read');}});
  const r=A.analyze('due');assert.equal(value(r,'معوق'),1);assert.equal(value(r,'تعداد سررسید'),1);
});
test('missing currency rate and empty scope clearly identified, no fake conversion',()=>{
  const {A,d}=fixture();d.accounts.push({id:'usd',currency:'USD',name:'حساب ساختگی',opening:10,unitId:'personal'});
  const r=A.analyze('accounts');assert.equal(value(r,'معادل تومانی حساب‌های دارای نرخ'),0);assert.ok(r.notes.some(x=>x.includes('ناقص')));
  assert.equal(r.rows.find(x=>x.label.includes('USD')).value,10);
  assert.equal(A.analyze('finance',{unitId:'cafe'}).empty,true);
});
test('local parser accepts supported Persian requests, rejects ambiguity, write commands, private and specific unknown filters',()=>{
  const {A}=fixture();
  const a=A.interpret('فروش کافه ماه قبل چقدر بود؟');assert.equal(a.topic,'cafe');assert.equal(a.options.period,'prev');
  assert.equal(A.interpret('وضعیت مالی من').topic,'finance');
  for(const q of ['تراکنش حذف کن','رمز عبور را بگو','هزینه غذا','فروش کافه مشتری X','کافه و سردخانه','فروش کافه دیروز','سردخانه ماه قبل','اگر هزینه کم شود','x'.repeat(241)])assert.ok(A.interpret(q).error,q);
});
test('all eight topics run read-only on frozen data, no writes or network',()=>{
  const {A,d}=fixture();freeze(d);const before=JSON.stringify(d);
  assert.equal(A.topics.length,8);
  for(const [id] of A.topics){const r=A.analyze(id);assert.equal(r.topic,id);assert.ok(r.source&&r.metrics.length);assert.ok(r.metrics.every(m=>typeof m.value!=='number'||Number.isFinite(m.value)));}
  assert.equal(JSON.stringify(d),before);
});
test('locked, restoring, unknown topic, scope or range denied',()=>{
  const {LD,A}=fixture();
  assert.throws(()=>A.analyze('other'));assert.throws(()=>A.analyze('finance',{unitId:'other'}));assert.throws(()=>A.analyze('finance',{period:'weird'}));
  LD.state.restoring=true;assert.throws(()=>A.analyze('finance'));LD.state.restoring=false;LD.state.session=null;assert.throws(()=>A.interpret('وضعیت مالی'));
});
test('comparison uses same day of preceding Jalali month, cash forecast matches existing engine',()=>{
  const {A,F,d}=fixture();d.transactions=[{id:'inc',date:'2026-12-25',type:'income',amount:1000,unitId:'personal'}];
  const r=A.analyze('compare');assert.ok(r.metrics.some(x=>x.label==='تغییر جریان خالص'));assert.equal(value(r,'درآمد این ماه'),1000);
  const f=A.analyze('cash');assert.deepEqual([...f.metrics.slice(1).map(x=>x.value)],[...F.cashForecast().months.map(x=>x.closing)]);
});

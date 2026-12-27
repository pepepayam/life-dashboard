const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture(){
  const LD={},blocked=()=>{throw Error('write/network not allowed');};
  const c=vm.createContext({LD,window:{LD,addEventListener(){}},Element:class{append(){}prepend(){}},fetch:blocked,localStorage:{getItem:blocked,setItem:blocked},sessionStorage:{getItem:blocked,setItem:blocked},document:{addEventListener(){}},setTimeout,clearTimeout});
  for(const f of ['util','jalali','store','finance','search'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',f+'.js'),'utf8'),c);
  const d=LD.defaultData(),S=LD.search;
  d.people=[{id:'p',name:'رضایی آزمایشی',code:'117',role:'customer',phone:'09000001111',bankInfo:'BANK_TOKEN'}];
  d.csLots=[{id:'lot',personId:'p',product:'سیب قرمز',partition:'۴',room:'سالن الف',inDate:'2026-12-26',weightKg:50,note:'ورود آزمایشی'}];
  d.transactions=[{id:'tx',desc:'خرید قهوه آزمایشی',type:'expense',amount:123000,date:'2026-12-26',personId:'p',unitId:'cafe'}];
  d.vault=[{id:'v1',kind:'secret',title:'رمز آزمایشی',content:'SECRET_TOKEN',number:'SECRET_NUMBER'},{id:'v2',kind:'account',title:'حساب آزمایشی',content:'ACCOUNT_TOKEN',number:'ACCOUNT_NUMBER'},{id:'v3',kind:'contract',title:'قرارداد آزمایشی',content:'متن قرارداد نمونه',number:'DOCUMENT_NO'}];
  d.projects=[{id:'proj',name:'پروژه آزمایشی',milestones:[{title:'مرحله ساخت'}],partners:[{name:'شریک نمونه'}]}];
  d.reports=[{id:'rep',name:'گزارش سالانه آزمایشی',config:{title:'تحلیل نمونه'}}];
  LD.state.data=d;
  return {LD,d,S};
}
const ids=r=>Array.from(r,x=>x.id);
test('Persian/Arabic digits, letter variants, half space and multi-word queries',()=>{
  const {S,d}=fixture();
  assert.equal(S.normalize('  كد ١١٧ '),'کد 117');
  assert.equal(S.normalize('سرد‌خانه'),'سرد خانه');
  assert.equal(S.normalize('رِضايي'),'رضایی');
  assert.deepEqual(ids(S.find(d,'قرمز سیب','csLots')),['lot']);
  assert.deepEqual(ids(S.find(d,'قهوه خريد','transactions')),['tx']);
  d.people[0].note='خانه‌سازی';assert.deepEqual(ids(S.find(d,'خانهسازی','people')),['p']);
});
test('exact customer code ranks first and related lots and transactions are found',()=>{
  const {S,d}=fixture();
  const r=ids(S.find(d,'کد ۱۱۷'));
  assert.equal(r[0],'p');assert.ok(r.includes('lot'));assert.ok(r.includes('tx'));
  assert.deepEqual(ids(S.find(d,'١١٧','csLots')),['lot']);
  assert.deepEqual(ids(S.find(d,'۰۹۰۰۰۰۰۱۱۱۱','people')),['p']);
});
test('amounts, Jalali and ISO dates, links and saved reports are searchable',()=>{
  const {LD,S,d}=fixture();
  assert.deepEqual(ids(S.find(d,'۱۲۳٬۰۰۰ تومان','transactions')),['tx']);
  assert.deepEqual(ids(S.find(d,LD.J.fmt('2026-12-26'),'transactions')),['tx']);
  assert.deepEqual(ids(S.find(d,'2026-12-26','transactions')),['tx']);
  assert.deepEqual(ids(S.find(d,'مرحله ساخت','projects')),['proj']);
  assert.deepEqual(ids(S.find(d,'تحلیل نمونه','reports')),['rep']);
});
test('secret values, private account and bank numbers never searchable or in previews',()=>{
  const {S,d}=fixture();
  for(const token of ['SECRET_TOKEN','SECRET_NUMBER','ACCOUNT_TOKEN','ACCOUNT_NUMBER','BANK_TOKEN','DOCUMENT_NO'])assert.equal(S.find(d,token).length,0);
  const hits=S.find(d,'متن قرارداد نمونه');assert.deepEqual(ids(hits),['v3']);assert.doesNotMatch(JSON.stringify(hits),/متن قرارداد نمونه/);
  assert.deepEqual(ids(S.find(d,'رمز آزمایشی','vault')),['v1']);
});
test('empty/locked/unknown filter returns no results and search never changes data',()=>{
  const {S,d}=fixture(),before=JSON.stringify(d);
  assert.equal(S.find(null,'آزمایشی').length,0);
  assert.equal(S.find(d,'   ').length,0);
  assert.equal(S.find(d,'آزمایشی','settings').length,0);
  S.find(d,'آزمایشی');
  assert.equal(JSON.stringify(d),before);
  assert.deepEqual(ids(S.find(d,'قهوه','transactions')),['tx']);
  d.transactions[0].desc='خرید تازه';assert.equal(S.find(d,'قهوه','transactions').length,0);
  assert.deepEqual(ids(S.find(d,'تازه','transactions')),['tx']);
});
test('all supported record categories return existing ids; incorrect records ignored',()=>{
  const {S,d}=fixture();
  for(const col of Object.keys(S.types)){
    const r={id:'case-'+col,name:'هدف جستجو',title:'هدف جستجو',desc:'هدف جستجو',note:'هدف جستجو',product:'هدف جستجو'};
    d[col]=[null,{},r];
    assert.deepEqual(ids(S.find(d,'هدف جستجو',col)),[r.id],col);
  }
});
test('literal markup and long lines remain plain search result text, no regex evaluation',()=>{
  const {S,d}=fixture();d.people=[{id:'markup',name:'<img onerror=synthetic>'}];
  assert.deepEqual(ids(S.find(d,'<img')),['markup']);
  assert.equal(S.find(d,'[.*()+]','people').length,0);
});

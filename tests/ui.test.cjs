/* Synthetic DOM event harness, no real account or storage. It does not do layout. */
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function fixture(){
  let document;
  class Node {
    constructor(tag='text',text=''){this.tagName=tag;this.children=[];this.attrs={};this.events={};this.style={};this.dataset={};this.value='';this.disabled=false;this.hidden=false;this.checked=false;this.tabIndex=['button','input','select','textarea','a'].includes(tag)?0:-1;this._text=text;const classes=new Set();this.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle:(x,v)=>{v=v??!classes.has(x);if(v)classes.add(x);else classes.delete(x);return v;}};}
    get isConnected(){return this===document.body||!!this.parentElement?.isConnected;}
    get textContent(){return this._text+this.children.map(x=>x.textContent).join('');} set textContent(v){this.replaceChildren();this._text=String(v);}
    set innerHTML(v){this.replaceChildren();this._text=String(v);} get innerHTML(){return this.textContent;}
    setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=v;if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v);}
    getAttribute(k){return this.attrs[k]??null;} removeAttribute(k){delete this.attrs[k];}
    appendChild(n){if(n==null)return;n=n instanceof Node?n:new Node('text',String(n));if(n.parentElement)n.remove();n.parentElement=this;this.children.push(n);return n;}
    append(...xs){xs.forEach(x=>this.appendChild(x));} prepend(...xs){xs.reverse().forEach(x=>{this.appendChild(x);this.children.unshift(this.children.pop());});}
    replaceChildren(...xs){for(const c of this.children)c.parentElement=null;this.children=[];this._text='';this.append(...xs);}
    remove(){if(this.parentElement){const p=this.parentElement;p.children=p.children.filter(x=>x!==this);this.parentElement=null;}}
    addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
    fire(k,extra={}){return Promise.all((this.events[k]||[]).map(fn=>fn({target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...extra})));}
    click(){if(!this.disabled)return this.fire('click');}
    focus(){document.activeElement=this;} scrollIntoView(){} getClientRects(){return this.style.display==='none'?[]:[{}];}
    contains(x){return this===x||this.children.some(c=>c.contains(x));}
    matches(s){return s.split(',').some(t=>{t=t.trim();if(t.includes(' ')){const i=t.lastIndexOf(' ');return this.matches(t.slice(i+1))&&!!this.parentElement?.closest(t.slice(0,i));}const tag=t.match(/^[a-z]+/i)?.[0];if(tag&&tag!==this.tagName)return false;
      for(const m of t.matchAll(/\.([\w-]+)/g))if(!this.classList.contains(m[1]))return false;
      const id=t.match(/#([\w-]+)/);if(id&&id[1]!==this.id)return false;
      for(const m of t.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)){const v=this.getAttribute(m[1]);if(v===null||(m[2]!==undefined&&v!==m[2]))return false;}return true;});}
    querySelectorAll(s){return this.children.flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)]);}
    querySelector(s){return this.querySelectorAll(s)[0]||null;}
    closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null;}
  }
  document={body:new Node('body'),createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:s=>new Node('text',String(s)),getElementById:id=>document.body.querySelector('#'+id),querySelector:s=>document.body.querySelector(s),querySelectorAll:s=>document.body.querySelectorAll(s),events:{},addEventListener(k,f){(this.events[k]??=[]).push(f);},removeEventListener(){},fire(k,e){for(const fn of this.events[k]||[])fn(e);}};
  for(const id of ['app','gate','main','page-title']){const n=new Node('div');n.id=id;document.body.append(n);}
  const LD={},map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const c=vm.createContext({LD,window:{LD,innerWidth:390,addEventListener(){},scrollTo(){},scrollY:0},document,Node,Element:Node,localStorage:storage,sessionStorage:storage,location:{hash:''},setTimeout,clearTimeout,requestAnimationFrame:fn=>fn(),console});
  for(const f of ['util','jalali','store','finance','ui','pages-core','pages-biz','reports'])vm.runInContext(source('js/'+f+'.js'),c);
  LD.state.data=LD.defaultData();LD.todayISO=()=> '2026-12-26';LD.changed=()=>{};LD.toast=()=>{};LD.voice={micButton:()=>null};LD.chart={hideTip(){},S:()=> '#123456',bars(){},hbars(){},donut(){},line(){},gantt(){},spark:()=>null};
  const find=(selector,root=document.body)=>root.querySelector(selector);
  const field=(m,k)=>m.box.querySelectorAll('.field').find(x=>x.dataset.k===k)._input;
  const press=(m,text)=>m.box.querySelectorAll('button').find(b=>b.textContent===text).click();
  return {LD,document,find,field,press,Node,storage,load:f=>vm.runInContext(source('js/'+f+'.js'),c)};
}
test('real form builder opens select/reference fields, preserves archived selection, resets dependent reference',async()=>{
  const {LD,field,press}=fixture(); const d=LD.state.data;d.accounts.push({id:'archive',name:'Archived',archived:true});
  let saved;const m=LD.ui.form({title:'آزمون',fields:[{k:'type',label:'نوع',type:'select',required:true,options:[['a','A'],['b','B']]},{k:'acc',label:'حساب',type:'ref',ref:'accounts',filter:a=>!a.archived},{k:'cat',label:'دسته',type:'select',options:v=>v.type==='a'?[['one','One']]:[['two','Two']],deps:['type']}],value:{type:'a',acc:'archive',cat:'one'},onSave:v=>{saved=v;}});
  assert.equal(field(m,'acc').value,'archive');field(m,'type').value='b';await field(m,'type').fire('change');assert.equal(field(m,'cat').value,'');
  await press(m,'ذخیره');assert.equal(saved.acc,'archive');assert.equal(saved.cat,'');assert.equal(m.box.isConnected,false);
});
test('invalid numeric and optional malformed date never reach save; successful fix saves',async()=>{
  const {LD,field,press,document}=fixture();let saved;
  const m=LD.ui.form({title:'آزمون',fields:[{k:'amount',label:'مبلغ',type:'money',required:true},{k:'date',label:'تاریخ',type:'date'}],onSave:v=>{saved=v;}});
  const n=field(m,'amount'),dt=field(m,'date');n.value='12bad';await n.fire('input');await press(m,'ذخیره');assert.equal(saved,undefined);assert.equal(document.activeElement,n);assert.equal(n.getAttribute('aria-invalid'),'true');
  n.value='۱۲۳٬۰۰۰';await n.fire('input');dt.value='۱۴۰۴/۱۲/۳۰';await dt.fire('input');await press(m,'ذخیره');assert.equal(saved,undefined);
  dt.value='۱۴۰۵/۰۱/۰۱';await dt.fire('input');await press(m,'ذخیره');assert.equal(saved.amount,123000);assert.equal(saved.date,LD.J.parse('1405/01/01'));
});
test('form save is guarded against repeat and closing while pending',async()=>{
  const {LD,press,find}=fixture();let unlock,count=0;
  const m=LD.ui.form({title:'آزمون',fields:[],onSave:()=>{count++;return new Promise(r=>unlock=r);}});
  const p=press(m,'ذخیره');assert.equal(m.box.getAttribute('aria-busy'),'true');m.close();assert.equal(m.box.isConnected,true);
  await find('.btn.primary',m.box).click();assert.equal(count,1);unlock();await p;assert.equal(m.box.isConnected,false);
});
test('nested dialogs isolate background and restore it after cancellation',async()=>{
  const {LD,document,find}=fixture();const a=LD.ui.modal({title:'اول',body:'اول'});const b=LD.ui.modal({title:'دوم',body:'دوم'});
  assert.equal(document.getElementById('app').inert,true);assert.equal(a.box.parentElement.inert,true);assert.equal(b.box.parentElement.inert,false);
  b.close();assert.equal(a.box.parentElement.inert,false);a.close();assert.equal(document.getElementById('app').inert,false);assert.equal(find('.modal-back'),null);
});
test('calendar button creates only one picker, selects date and clears invalid styling',async()=>{
  const {LD,field,press}=fixture();let saved;
  const m=LD.ui.form({title:'آزمون',fields:[{k:'date',label:'تاریخ',type:'date',required:true}],value:{date:'2026-12-01'},onSave:v=>{saved=v;}});
  const input=field(m,'date');input.value='bad';await input.fire('input');
  const button=m.box.querySelector('.calendar-btn');await button.click();await button.click();assert.equal(m.box.querySelectorAll('.datepop').length,1);
  await press(m,'امروز');assert.equal(input.classList.contains('invalid'),false);await press(m,'ذخیره');assert.equal(saved.date,'2026-12-26');
});
test('table row keyboard activation works and nested button does not activate row',async()=>{
  const {LD,Node}=fixture();let count=0;const button=new Node('button');
  const t=LD.ui.table({cols:[{label:'عملیات',get:()=>button}],rows:[{}],onRow:()=>count++});const row=t.querySelector('.click');assert.equal(row.tabIndex,0);
  await row.fire('keydown',{key:'Enter'});assert.equal(count,1);await row.fire('click',{target:button});assert.equal(count,1);
});
test('dashboard due reminders respect selected unit, global reminders remain',()=>{
  const {LD}=fixture();const d=LD.state.data;
  d.cheques=[{unitId:'cafe',status:'pending',direction:'out',dueDate:'2026-12-27'},{unitId:'personal',status:'pending',direction:'out',dueDate:'2026-12-27'}];
  d.reminders=[{title:'global',date:'2026-12-27'}];
  assert.equal(LD.fin.upcoming(30,'cafe').length,2);assert.equal(LD.fin.upcoming(30,'all').length,3);
});
test('custom report requires both valid ordered dates',()=>{
  const {LD}=fixture();assert.throws(()=>LD.reports.validateRange('','2026-12-01'));assert.throws(()=>LD.reports.validateRange('2026-12-02','2026-12-01'));assert.throws(()=>LD.reports.validateRange('2026-02-31','2026-03-01'));
  assert.equal(LD.reports.validateRange('2026-12-01','2026-12-02')[0],'2026-12-01');
});
test('transaction pagination makes more than 500 existing records accessible',async()=>{
  const {LD,Node,storage}=fixture();storage.setItem('ld.txf',JSON.stringify({period:'all',type:'',q:''}));
  LD.state.data.transactions=Array.from({length:501},(_,i)=>({id:String(i),date:'2026-12-01',amount:1,type:'income',unitId:'personal',desc:'row'+i}));
  const out=new Node('div');LD.pages.transactions.render(out);
  assert.equal(out.querySelectorAll('tbody tr').length,50);for(let i=0;i<10;i++)await out.querySelectorAll('button').find(b=>b.textContent==='بعدی').click();
  assert.equal(out.querySelectorAll('tbody tr').length,1);assert.match(out.textContent,/row500/);
});
test('asset paths and PWA RTL and offline cache preserved, responsive overrides screen-only',()=>{
  const html=source('index.html'),css=source('styles.css'),sw=source('sw.js'),manifest=JSON.parse(source('manifest.webmanifest'));
  assert.match(html,/lang="fa" dir="rtl"/);assert.equal(manifest.lang,'fa');assert.equal(manifest.dir,'rtl');assert.match(sw,/qa-v25-accounting-reference/);assert.match(sw,/styles.css/);assert.match(css,/@media screen and \(max-width:900px\)/);assert.match(css,/@media print/);assert.match(css,/prefers-reduced-motion/);
});
test('dashboard and built-in report routes render using production UI with synthetic data',()=>{
  const {LD,Node}=fixture();
  const d=LD.state.data;
  d.transactions=[{id:'t',date:'2026-12-01',type:'income',amount:120000,unitId:'personal',desc:'سند آزمایشی'}];
  const out=new Node('div');LD.pages.dashboard.render(out);
  assert.match(out.textContent,/نمای کلی/);assert.ok(out.querySelector('.balance-card'));assert.equal(out.querySelectorAll('.quick-action').length,5);
  for(const id of Object.keys(LD.reports.REPORTS)){
    const node=new Node('div');LD.pages.reports.render(node,[id]);assert.ok(node.querySelector('.paper'));assert.equal(node.querySelector('.err'),null,id);
  }
});

test('mobile step form preserves drafts, validates each step and reveals invalid hidden fields on save',async()=>{
  const {LD,field,press,document}=fixture();let saved;
  const m=LD.ui.form({title:'آزمون مرحله‌ای',fields:[{k:'name',label:'نام',required:true},{k:'amount',label:'مبلغ',type:'money',required:true}],steps:[{title:'مشخصات',keys:['name']},{title:'مبلغ',keys:['amount']}],onSave:v=>saved=v});
  const name=field(m,'name'),amount=field(m,'amount');
  assert.equal(amount.closest('.field').hidden,true);
  await press(m,'مرحله بعد');assert.equal(document.activeElement,name);assert.equal(amount.closest('.field').hidden,true);
  name.value='ساختگی';await name.fire('input');await press(m,'مرحله بعد');
  assert.equal(amount.closest('.field').hidden,false);assert.equal(name.closest('.field').hidden,true);
  amount.value='۵۰۰۰';await amount.fire('input');await press(m,'مرحله قبل');
  assert.equal(name.value,'ساختگی');assert.equal(amount.value,'۵۰۰۰');
  name.value='';await name.fire('input');await press(m,'نمای همه فیلدها');
  assert.equal(amount.closest('.field').hidden,false);await press(m,'نمای مرحله‌ای');
  await press(m,'ذخیره');assert.equal(saved,undefined);assert.equal(document.activeElement,name);
  name.value='نمونه';await name.fire('input');await press(m,'ذخیره');assert.equal(saved.amount,5000);assert.equal(saved.name,'نمونه');
});
test('mobile bars preserve all periods, signed exact values, and expand older periods without changing data',async()=>{
  const {LD,load,Node}=fixture();load('charts');const root=new Node('div');root.clientWidth=320;
  const labels=Array.from({length:9},(_,i)=>'دوره '+i),values=[-1250,0,100,200,300,400,500,600,700];
  LD.chart.bars(root,{recent:true,labels,series:[{name:'جریان',values}]});
  assert.ok(root.querySelector('.desktop-bars'));const older=root.querySelector('.mobile-bar-older');
  assert.equal(root.querySelectorAll('.mobile-bar-group').length,9);
  assert.equal(older.querySelectorAll('.mobile-bar-group').length,3);assert.match(older.textContent,/۱,۲۵۰/);
  const toggle=root.querySelector('.mobile-bar-toggle');await toggle.click();assert.equal(older.hidden,false);assert.equal(toggle.getAttribute('aria-expanded'),'true');
  await toggle.click();assert.equal(older.hidden,true);assert.equal(values[0],-1250);
});
test('mobile chart count and coldstore weight display correct units instead of toman',()=>{
  const {LD,load,Node}=fixture();load('charts');
  const count=new Node('div');LD.chart.bars(count,{labels:['نمونه'],series:[{name:'تعداد',values:[7]}],format:n=>LD.fmt(n),unit:'مورد'});
  assert.match(count.querySelector('.mobile-bars').textContent,/۷ مورد/);
  assert.doesNotMatch(count.querySelector('.mobile-bars').textContent,/تومان/);
  const weight=new Node('div');LD.chart.hbars(weight,{items:[{label:'سیب',value:1234.125}],format:n=>LD.fmt(n,3)+' کیلوگرم',unit:'کیلوگرم'});
  assert.match(weight.textContent,/۱,۲۳۴\.۱۲۵ کیلوگرم/);assert.doesNotMatch(weight.textContent,/تومان/);
});

test('review page renders grouped actionable items and search without touching data',async()=>{
  const {LD,Node}=fixture(),d=LD.state.data;
  d.people=[{id:'p',name:'مشتری تستی'}];
  d.csLots=[{id:'l',personId:'p',code:'42',partition:'1',product:'سیب',inDate:'2026-10-01',stockOnly:true,inKg:100,weightKg:20,cartons:2}];
  d.settings.csWarehouseImportIssue={date:'2026-12-01',message:'گزارش نامعتبر'};
  const before=JSON.stringify(d),out=new Node('div');
  LD.pages['coldstore-review'].render(out);
  assert.equal(out.querySelectorAll('.review-item').length,2);
  assert.match(out.textContent,/تطبیق مبلغ کامل/);
  assert.match(out.textContent,/ورود گزارش اصلاح‌شده/);
  const input=out.querySelector('input.search');input.value='مشتری تستی';await input.fire('input');
  assert.equal(out.querySelectorAll('.review-item').length,1);
  assert.match(out.textContent,/مشتری تستی/);assert.equal(JSON.stringify(d),before);
});

test('accounting contract codes highlight only urgent alerts, in dashboard and full report, without changing data',async()=>{
  const {LD}=fixture(),d=LD.state.data;
  const common={name:'مشتری ساختگی',product:'سیب',parts:['1'],initial:100,fee:1000,overpaid:0,receipts:[]};
  const rows=[
    {...common,code:'5',released:60,remaining:40,ratio:.6,paid:200,balance:800,alert:true},
    {...common,code:'6',released:50,remaining:50,ratio:.5,paid:0,balance:1000,alert:false},
    {...common,code:'7',released:75,remaining:25,ratio:.75,paid:1000,balance:0,alert:false},
    {...common,code:'8',released:80,remaining:20,ratio:.8,paid:0,balance:null,alert:true},
  ];
  d.settings.csAccountingSnapshot={rows,pending:[],stockDate:'2026-12-26',receiptDate:'2026-12-26'};
  const before=JSON.stringify(d);
  for(const panel of [LD.coldstoreCollectionPanel(),LD.accountingSnapshotPanel(false)]){
    const codes=panel.querySelectorAll('.urgent-contract-code');
    assert.deepEqual(codes.map(c=>c.textContent).sort(),['۵','۸']);
    assert.match(codes.find(c=>c.textContent==='۸').getAttribute('aria-label'),/تطبیق مبلغ/);
  }
  const full=LD.accountingSnapshotPanel(false),search=full.querySelector('input.search');
  search.value='۶';await search.fire('input');
  assert.equal(full.querySelectorAll('.urgent-contract-code').length,0);
  rows[0].paid=1000;rows[0].balance=0;rows[0].alert=false;
  assert.deepEqual(LD.accountingSnapshotPanel(true).querySelectorAll('.urgent-contract-code').map(c=>c.textContent),['۸']);
  rows[0].paid=200;rows[0].balance=800;rows[0].alert=true;
  assert.equal(JSON.stringify(d),before);
});

test('tab title displays loaded release on gate and all routes; static HTML agrees',()=>{
  const {LD,load}=fixture();load('updates');
  const v=LD.updates.version,base='نسخه '+v+' | داشبورد زندگی';
  assert.ok(source('index.html').includes('<title>'+base+'</title>'));
  assert.equal(LD.updates.tabTitle(),base);
  assert.equal(LD.updates.tabTitle('داشبورد'),base);
  assert.equal(LD.updates.tabTitle('سردخانه'),base+' — سردخانه');
  assert.match(source('js/ui.js'),/document\.title = LD\.updates\.tabTitle\(page\.title\)/);
  assert.match(source('js/app.js'),/document\.title = LD\.updates\.tabTitle\(\)/);
});

test('verified accounting report is the default coldstore page; internal ledger stays separate and priority filter works',async()=>{
  const {LD,Node}=fixture(),d=LD.state.data;
  const base={name:'مشتری ساختگی',product:'سیب',parts:['1'],initial:100,released:60,remaining:40,ratio:.6,fee:1000,paid:100,overpaid:0,receipts:[]};
  d.settings.csAccountingSnapshot={stockDate:'2026-12-26',receiptDate:'2026-12-20',pending:[],sourceReceipts:[{}],rows:[
    {...base,code:'1',balance:900,alert:false,released:50,remaining:50,ratio:.5},
    {...base,code:'2',balance:900,alert:true},
    {...base,code:'3',balance:0,paid:1000,alert:false},
    {...base,code:'4',balance:null,alert:true}
  ]};
  const before=JSON.stringify(d),out=new Node('div');
  LD.pages.coldstore.render(out);
  assert.match(out.textContent,/موجودی واقعی \(کیلو\)/);
  assert.doesNotMatch(out.textContent,/سود سردخانه این ماه|مطالبات مشخص/);
  const bodyRows=()=>out.querySelectorAll('tbody tr');
  assert.equal(bodyRows().length,4);
  assert.ok(bodyRows()[0].querySelector('.urgent-contract-code'));
  await out.querySelectorAll('button').find(b=>b.textContent==='پیگیری فوری').click();
  assert.equal(bodyRows().length,2);
  assert.ok(bodyRows().every(r=>r.querySelector('.urgent-contract-code')));
  await out.querySelectorAll('button').find(b=>b.textContent==='تسویه‌شده').click();
  assert.equal(bodyRows().length,1);
  assert.equal(bodyRows()[0].querySelector('.urgent-contract-code'),null);
  const main=LD.coldstoreCollectionPanel();
  assert.match(main.querySelector('details.audit-panel').textContent,/دفتر داخلی داشبورد/);
  assert.equal(JSON.stringify(d),before);
});

test('review card mounts actionable accounting-code rows and saves box correction through real form',async()=>{
  const {LD,Node,load,document}=fixture(),d=LD.state.data;
  load('coldstore');load('coldstore-ui');
  d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-12-26',receiptDate:'2026-12-26',rows:[{code:'42',parts:['1'],name:'باغدار تستی',product:'سیب',initial:100,released:60,remaining:40,fee:1000,paid:0,balance:1000,receipts:[]}],pending:[]};
  const before=JSON.stringify(d.settings.csAccountingSnapshot),out=new Node('div');
  LD.pages['coldstore-review'].render(out);
  const row=out.querySelectorAll('tr').find(x=>x.textContent.includes('باغدار تستی'));
  assert.ok(row,'review code row must exist in mounted card body');
  const btn=row.querySelectorAll('button').find(b=>b.textContent==='اصلاح تعداد جعبه');assert.ok(btn);await btn.click();
  const modal=document.body.querySelector('.modal');assert.ok(modal);
  for(const [k,v] of [['boxIn','۱۰'],['boxOut','۶'],['note','رسید تستی']]){
    const input=modal.querySelectorAll('.field').find(x=>x.dataset.k===k)._input;input.value=v;await input.fire('input');
  }
  await modal.querySelectorAll('button').find(b=>b.textContent==='ذخیره').click();
  assert.equal(LD.coldstore.accounts(1405).rows[0].boxLeft,4);
  assert.equal(JSON.stringify(d.settings.csAccountingSnapshot),before);
});

test('review inbox supports seen, individual archive and restore without changing financial data',async()=>{
 const {LD,Node,load}=fixture(),d=LD.state.data;load('coldstore');load('coldstore-ui');
 const name='باغدار ساختگی';
 d.people=[{id:'p',name}];
 const movements=[{id:'1',date:'2026-10-01',type:'ورود',kg:100,box:10},{id:'2',date:'2026-10-02',type:'خروج',kg:60,box:6}];
 const options={unit:'toman',partition:'yes',grade1:100,grade2:50,grape:100,dateRate:25,generic:'grade1',early:'yes'};
 const stock={rows:[{contract:'42',partition:'1',name,product:'سیب',kgIn:100,kgOut:60,kgLeft:40,boxIn:10,boxOut:6,boxLeft:4,movements}]};
 d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-10-03',receiptDate:'2026-10-03',receiptFrom:'2026-09-01',options,productCodes:LD.coldstore.reconcileCodes(stock,{rows:[]},options,1405)};
 d.csLots=[{id:'l',personId:'p',code:'42',partition:'1',product:'سیب',inDate:'2026-10-01',stockOnly:true,importKey:'42/1',importSeason:1405,reportDate:'2026-10-02',inKg:100,weightKg:40,cartons:4,rate:0,billing:'monthly',basis:'kg',importMovements:movements}];
 d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'گزارش نامعتبر ساختگی'};
 const financial=()=>JSON.stringify({lots:d.csLots,transactions:d.transactions,snapshot:d.settings.csAccountingSnapshot,issue:d.settings.csWarehouseImportIssue});
 const before=financial(),out=new Node('div');LD.pages['coldstore-review'].render(out);
 const btn=t=>out.querySelectorAll('button').find(b=>b.textContent.startsWith(t));
 assert.equal(out.querySelectorAll('.review-item').length,1);
 assert.match(out.querySelector('.review-item').textContent,/گزارش نامعتبر ساختگی/);
 await btn('مشاهده شد (باز بماند)').click();
 assert.match(out.querySelector('.review-item').textContent,/مشاهده‌شده؛ باز/);
 await btn('سوابق تطبیق‌یافته').click();assert.match(out.querySelector('.review-item').textContent,/باغدار ساختگی/);
 assert.equal(out.querySelector('.review-item').querySelectorAll('button').length,1);
 await btn('بررسی شد؛ بایگانی').click();assert.equal(out.querySelectorAll('.review-item').length,0);
 await btn('بایگانی (').click();assert.match(out.querySelector('.review-item').textContent,/بایگانی‌شده/);
 await btn('بازگرداندن به سوابق تطبیق‌یافته').click();assert.equal(out.querySelectorAll('.review-item').length,0);
 await btn('سوابق تطبیق‌یافته').click();
 await btn('بایگانی همه موارد تطبیق‌یافته').click();
 await btn('بایگانی (').click();assert.equal(out.querySelectorAll('.review-item').length,1);
 await btn('باز (').click();assert.match(out.querySelector('.review-item').textContent,/گزارش نامعتبر ساختگی/);
 assert.equal(financial(),before);
 // Rate-bearing imported summaries are separated but not called reconciled.
 d.csLots[0].stockOnly=false;
 const referencePage=new Node('div');LD.pages['coldstore-review'].render(referencePage);
 await referencePage.querySelectorAll('button').find(b=>b.textContent.startsWith('دفتر قدیمی دارای مرجع')).click();
 assert.equal(referencePage.querySelectorAll('.review-item').length,1);
 assert.match(referencePage.querySelector('.review-item').textContent,/دارای مرجع؛ دفتر قدیمی/);
 assert.ok(referencePage.querySelectorAll('button').some(b=>b.textContent==='صورت‌حساب دفتر قدیمی'));
 assert.ok(!referencePage.querySelector('.review-item').querySelectorAll('button').some(b=>b.textContent.includes('بایگانی')));
});

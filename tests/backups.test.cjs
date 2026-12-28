const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const pass='synthetic-password-2026';
function env(shared){
  const LD={},m=shared||new Map(),events={},ls=new Map();
  class Element{append(){}prepend(){}}
  const c=vm.createContext({LD,Element,window:{LD,addEventListener:(n,f)=>events[n]=f},document:{addEventListener(){},getElementById(){return null;}},navigator:{onLine:true},
    crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,btoa,atob,Blob,Response,Request,CompressionStream,DecompressionStream,URL,URLSearchParams,setTimeout,clearTimeout,setInterval,
    localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,String(v))},console:{warn(){},error(){},log(){}}});
  for(const f of ['js/util.js','js/jalali.js','js/crypto.js','js/store.js','js/finance.js','js/backups.js'])vm.runInContext(read(f),c,{filename:f});
  LD.idb={get:async k=>m.get(k),set:async(k,v)=>m.set(k,v),del:async k=>m.delete(k),keys:async()=>[...m.keys()],getOrCreate:async(k,v)=>{if(!m.has(k))m.set(k,v);return m.get(k);},compareAndSet:async(k,e,v)=>{if((m.get(k)?.stamp??null)!==e)return false;m.set(k,v);return true;}};
  LD.toast=()=>{};LD.scheduleSave=()=>{};LD.router={refresh(){}};
  return {LD,m,c,events};
}
async function setup(){
  const e=env(),LD=e.LD;
  await LD.openReplica({backend:'local',scope:'local',record:null,remoteText:null,password:pass,create:true});
  const cp=await LD.checkpoint();await LD.backups.afterCheckpoint('local',cp.text,LD.state.session);
  return {...e,cp,session:LD.state.session};
}
async function snapshot(LD,session,amount=1){
  const d=LD.defaultData();d.transactions=[{id:'synthetic',amount,updatedAt:LD.now()}];return LD.crypto.encrypt(session,d);
}
function target(id='github:synthetic/repo'){
  const map=new Map();let current=id,fail=false,corrupt=false,lost=false,writes=0;
  const b={backupScope:async()=>current,backupPut:async(name,text,t)=>{
    assert.equal(t,current);if(fail)throw Error('offline');
    if(map.has(name)&&map.get(name)!==text)throw Error('immutable');
    if(!map.has(name)){map.set(name,text);writes++;}
    if(lost){lost=false;throw Error('lost ack');}
  },backupRead:async(name,t)=>{assert.equal(t,current);return corrupt?'damaged':map.get(name)??null;},backupList:async()=>[...map.keys()].map(name=>({name}))};
  return {b,map,id,get writes(){return writes;},set fail(v){fail=v;},set corrupt(v){corrupt=v;},set lost(v){lost=v;},set current(v){current=v;}};
}
test('periods use UTC calendar day, Saturday week and month, including year boundary',()=>{
  const {LD}=env();const p=LD.backups.periods('2027-01-01T23:59:59Z');
  assert.equal(p.daily,'2027-01-01');assert.equal(p.weekly,'2026-12-26');assert.equal(p.monthly,'2027-01-01');
  assert.equal(LD.backups.periods('2027-01-02T00:00:00Z').weekly,'2027-01-02');
});
test('automatic local checkpoint creates three independent schedule entries while offline',async()=>{
  const {LD}=await setup();const rows=await LD.backups.list('local');assert.equal(rows.length,3);
  assert.deepEqual([...rows.map(r=>r.kind)].sort(),['daily','monthly','weekly']);
  for(const row of rows){assert.equal(await LD.backups.digest(row.text),row.hash);assert.equal((await LD.backups.inspect(row.text)).complete,true);}
});
test('same period never overwrites first snapshot even under concurrent calls',async()=>{
  const {LD,session}=await setup();const a=await snapshot(LD,session,10),b=await snapshot(LD,session,20);
  await Promise.all([LD.backups.capture('other',a,session,'2027-03-20T00:00:00Z'),LD.backups.capture('other',b,session,'2027-03-20T02:00:00Z')]);
  const rows=await LD.backups.list('other');assert.equal(rows.length,3);const old=rows.map(x=>x.hash);
  await LD.backups.capture('other',b,session,'2027-03-20T23:00:00Z');assert.deepEqual((await LD.backups.list('other')).map(x=>x.hash),old);
  assert.equal((await LD.backups.list('local')).length,3);
});
test('new day adds daily entry without replacing old week/month',async()=>{
  const {LD,session}=await setup(),a=await snapshot(LD,session);
  await LD.backups.capture('x',a,session,'2027-03-20T00:00:00Z');await LD.backups.capture('x',a,session,'2027-03-21T00:00:00Z');
  assert.equal((await LD.backups.list('x')).length,4);
});
test('manual backup is pinned, distinct in local history and valid filename',async()=>{
  const {LD}=await setup();await LD.backups.createManual();await LD.backups.createManual();
  const rows=await LD.backups.list('local');assert.equal(rows.filter(x=>x.kind==='manual').length,2);
  assert.ok(rows.every(x=>LD.backups.validName(x.name)));
  assert.equal(LD.backups.validName('../life-data.ldb'),false);
});
test('remote failure retains pending, recovery retries, readback only acknowledges exact bytes',async()=>{
  const {LD}=await setup(),t=target();t.fail=true;
  let r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.failed,3);assert.equal(t.writes,0);
  t.fail=false;t.corrupt=true;r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.failed,3);
  const rows=await LD.backups.list('local');assert.equal((await LD.backups.copies(rows[0])).length,0);
  t.corrupt=false;r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.sent,3);assert.equal(t.writes,3);
  assert.equal((await LD.backups.publish('local',t.b,t.id)).sent,0);
});
test('lost acknowledgment retries idempotently, target switch prevents upload',async()=>{
  const {LD}=await setup(),t=target();t.lost=true;let r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.failed,1);
  r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.sent,1);assert.equal(t.writes,3);
  const other=target('different');r=await LD.backups.publish('local',other.b,t.id+'-new');assert.equal(r.failed,3);assert.equal(other.writes,0);
});
test('tampered local ciphertext never published; remote filename hash detects alteration',async()=>{
  const {LD,m}=await setup(),t=target(),rows=await LD.backups.list('local');
  m.set(rows[0].key,{...rows[0],text:'damaged'});
  const r=await LD.backups.publish('local',t.b,t.id);assert.equal(r.failed,1);assert.equal(t.writes,2);
  const name=[...t.map.keys()][0];t.map.set(name,'damaged');
  await assert.rejects(LD.backups.remoteRead(t.b,name,t.id));
  await assert.rejects(LD.backups.remoteRead(t.b,'../life-data.ldb',t.id));
});
test('cleanup retention keeps latest 30 daily, pinned, other scopes and unverifiable remote copies',async()=>{
  const {LD,session}=await setup(),t=target(),a=await snapshot(LD,session);
  for(let i=0;i<33;i++)await LD.backups.capture('old',a,session,new Date(Date.UTC(2025,0,1+i)).toISOString());
  await LD.backups.capture('old',a,session,'2024-01-01T00:00:00Z','manual');
  assert.equal((await LD.backups.cleanupPlan('old')).length,0);
  for(let i=0;i<8;i++)await LD.backups.publish('old',t.b,t.id);
  let plan=await LD.backups.cleanupPlan('old');assert.equal(plan.filter(r=>r.kind==='daily').length,3);
  t.corrupt=true;assert.equal(await LD.backups.cleanup('old',plan.map(r=>r.key),[{backend:t.b,target:t.id}]),0);
  t.corrupt=false;assert.equal(await LD.backups.cleanup('old',plan.map(r=>r.key),[{backend:t.b,target:t.id}]),3);
  assert.equal((await LD.backups.list('old')).filter(r=>r.kind==='daily').length,30);
  assert.equal((await LD.backups.list('old')).filter(r=>r.kind==='manual').length,1);
  assert.equal((await LD.backups.list('local')).length,3);
});
test('restore replace archives current data and source, tombstones removed records, persists locally',async()=>{
  const {LD,session}=await setup();LD.db.put('transactions',{id:'removed',amount:999});await LD.checkpoint();
  const text=await snapshot(LD,session,123);
  assert.equal(await LD.backups.restore(text,'replace'),true);
  assert.deepEqual([...LD.state.data.transactions.map(x=>x.id)],['synthetic']);
  assert.ok(LD.state.data.tombstones.removed);assert.equal(LD.state.data.transactions[0].amount,123);
  const safety=(await LD.backups.list('local')).find(r=>r.kind==='safety');
  assert.equal((await LD.backups.inspect(safety.text)).data.transactions[0].id,'removed');
  assert.ok((await LD.listRecovery()).some(r=>r.reason==='restore-source'));
});
test('restore rejects wrong password, corruption, incomplete source and stale review',async()=>{
  const {LD,session}=await setup(),start=LD.state.generation;
  const other=await LD.crypto.newSession('different-password'),text=await snapshot(LD,other);
  await assert.rejects(LD.backups.restore(text,'replace','wrong'));
  await assert.rejects(LD.backups.restore('not-json','replace'));
  const d=LD.defaultData();delete d.transactions;
  await assert.rejects(LD.backups.restore(await LD.crypto.encrypt(session,d),'replace'));
  LD.db.put('transactions',{id:'new',amount:4});await LD.checkpoint();
  await assert.rejects(LD.backups.restore(await snapshot(LD,session),'replace',undefined,'local',start));
  assert.equal(LD.state.data.transactions[0].id,'new');
});
test('restore with old key works without changing active encryption key',async()=>{
  const {LD}=await setup(),old=await LD.crypto.newSession('older-passphrase'),text=await snapshot(LD,old,777);
  const active=LD.state.session;
  await LD.backups.restore(text,'replace','older-passphrase');
  assert.equal(LD.state.session,active);assert.equal(LD.state.data.transactions[0].amount,777);
});
test('failed safety archive prevents restore and leaves data intact',async()=>{
  const {LD,session}=await setup();LD.db.put('transactions',{id:'keep',amount:111});await LD.checkpoint();
  const original=LD.idb.getOrCreate;LD.idb.getOrCreate=async(k,v)=>{if(k.includes(':safety:'))throw Error('quota');return original(k,v);};
  await assert.rejects(LD.backups.restore(await snapshot(LD,session),'replace'));
  assert.equal(LD.state.data.transactions[0].id,'keep');
});
test('atomic restore checkpoint failure never mutates active data or journal',async()=>{
  const {LD,session}=await setup();LD.db.put('transactions',{id:'keep',amount:111});await LD.checkpoint();
  const original=LD.idb.compareAndSet;let calls=0;
  LD.idb.compareAndSet=async(k,e,v)=>{if(++calls===2)throw Error('quota at restore commit');return original(k,e,v);};
  await assert.rejects(LD.backups.restore(await snapshot(LD,session,999),'replace'));
  assert.equal(LD.state.data.transactions[0].id,'keep');
  assert.equal((await LD.backups.inspect((await LD.getReplica('local')).text)).data.transactions[0].id,'keep');
});
test('restore merge preserves independent current records and adds imported records',async()=>{
  const {LD,session}=await setup();LD.db.put('transactions',{id:'keep',amount:111});await LD.checkpoint();
  await LD.backups.restore(await snapshot(LD,session,999),'merge');
  assert.deepEqual([...LD.state.data.transactions.map(x=>x.id)].sort(),['keep','synthetic']);
});
test('folder adapter uses create-only names, verifies readback and lists legacy files',async()=>{
  const {LD,session,m}=await setup();const map=new Map(),folder=LD.backends.folder;
  const old='life-data-2025-01-01.ldb';map.set(old,'legacy-ciphertext');
  const dir={getFileHandle:async(name,{create=false}={})=>{
    if(!map.has(name)&&!create)throw Object.assign(Error('missing'),{name:'NotFoundError'});
    if(!map.has(name))map.set(name,'');
    return {getFile:async()=>({text:async()=>map.get(name)}),createWritable:async()=>{let buf;return{write:async t=>buf=t,close:async()=>map.set(name,buf),abort:async()=>{}};}};
  },async *entries(){for(const name of map.keys())yield [name,{kind:'file'}];}};
  m.set('dirScope','fake-folder');folder.ensurePermission=async()=>({getDirectoryHandle:async()=>dir});
  const t='folder:fake-folder',r=(await LD.backups.list('local'))[0];
  await folder.backupPut(r.name,r.text,t);assert.equal(await folder.backupRead(r.name,t),r.text);
  assert.ok((await folder.backupList(t)).some(x=>x.name===old));
  map.set(r.name,'unrelated');await assert.rejects(folder.backupPut(r.name,r.text,t));
  assert.equal(map.get(r.name),'unrelated');assert.equal(map.get(old),'legacy-ciphertext');
});
test('GitHub adapter lists permitted archive, creates without SHA, never touches main data or existing backup',async()=>{
  const {LD,c}=await setup(),map=new Map(),requests=[];
  const r=(await LD.backups.list('local'))[0],old='life-data-2025-01-01.ldb';map.set(old,'legacy');
  LD.credentials={get:async()=> 'synthetic-token'};
  c.fetch=async(url,opts)=>{
    requests.push([url,opts.method]);
    if(url.endsWith('/repos/test/private'))return Response.json({private:true});
    if(url.endsWith('/contents/backups'))return Response.json([...map.keys()].map(name=>({type:'file',name})));
    const name=decodeURIComponent(url.split('/').at(-1).split('?')[0]);
    if(opts.method==='PUT'){
      const body=JSON.parse(opts.body);assert.equal(body.sha,undefined);
      if(map.has(name))return Response.json({message:'exists'},{status:409});
      map.set(name,Buffer.from(body.content,'base64').toString('utf8'));return Response.json({content:{sha:'sha'}});
    }
    if(!map.has(name))return new Response('',{status:404});
    return Response.json({sha:'file-sha',type:'file',content:Buffer.from(map.get(name)).toString('base64'),encoding:'base64'});
  };
  vm.runInContext(read('js/github.js'),c);
  LD.github.setCfg({owner:'test',repo:'private'});
  const scope='github:test/private';await LD.github.backupPut(r.name,r.text,scope);
  assert.equal(await LD.github.backupRead(r.name,scope),r.text);
  assert.ok((await LD.github.backupList(scope)).some(x=>x.name===old));
  map.set(r.name,'unrelated');await assert.rejects(LD.github.backupPut(r.name,r.text,scope));
  assert.equal(map.get(r.name),'unrelated');
  assert.ok(requests.every(([u])=>!u.includes('/contents/life-data.ldb')));
});
test('OneDrive archive adapter creates only archive directory and new conditional file, supports listing/readback',async()=>{
  const {LD,c}=await setup(),r=(await LD.backups.list('local'))[0],map=new Map();
  let folder=false,posts=0,puts=0;
  LD.credentials={get:async()=> 'fake-refresh',set:async()=>{}};
  c.fetch=async(url,opts)=>{
    if(url.includes('/token'))return Response.json({access_token:'fake',expires_in:3600});
    if(url.includes('/me/drive?$'))return Response.json({id:'drive1'});
    if(opts.method==='POST'&&url.includes(':/children')){folder=true;posts++;return Response.json({id:'folder'});}
    if(url.includes('/backups?$select=id,folder'))return folder?Response.json({id:'folder',folder:{}}):new Response('',{status:404});
    if(url.includes('/backups:/children'))return Response.json({value:[...map.keys()].map(name=>({name,file:{}}))});
    const name=decodeURIComponent(url.split('/backups/')[1]?.split(':')[0].split('?')[0]||'');
    if(opts.method==='PUT'){assert.equal(opts.headers['If-None-Match'],'*');assert.ok(!map.has(name));map.set(name,opts.body);puts++;return Response.json({id:'file'});}
    if(!map.has(name))return new Response('',{status:404});
    if(url.includes(':/content'))return new Response(map.get(name));
    return Response.json({id:'file',eTag:'"one"'});
  };
  vm.runInContext(read('js/onedrive.js'),c);
  LD.onedrive.setCfg({clientId:'synthetic',scopeId:'fake',driveId:'drive1'});
  const scope='onedrive:fake';
  await LD.onedrive.backupPut(r.name,r.text,scope);
  assert.equal(posts,1);assert.equal(puts,1);
  assert.equal(await LD.onedrive.backupRead(r.name,scope),r.text);
  assert.ok((await LD.onedrive.backupList(scope)).some(x=>x.name===r.name));
  await LD.onedrive.backupPut(r.name,r.text,scope);assert.equal(puts,1);
  map.set(r.name,'unrelated');await assert.rejects(LD.onedrive.backupPut(r.name,r.text,scope));
});
test('phase integration: financial installment, encrypted checkpoint, backup, restore and reopen',async()=>{
  const {LD,m}=await setup(),accountId=LD.state.data.accounts[0].id;
  assert.equal(LD.fin.saveRecord('loans',{id:'qa-loan',title:'Synthetic loan',unitId:'personal',count:2,paidCount:0,installment:100,principal:200,firstDue:'2026-12-01'}),null);
  const payment={type:'expense',amount:100,date:'2026-12-01',unitId:'personal',accountId,desc:'SYNTHETIC-SECRET-TEST'};
  assert.equal(LD.fin.payInstallment('qa-loan',0,payment),null);
  await LD.backups.createManual();
  const manual=(await LD.backups.list('local')).find(r=>r.kind==='manual');
  assert.ok(!manual.text.includes(payment.desc));
  const inspected=await LD.backups.inspect(manual.text);
  assert.equal(inspected.data.loans[0].paidCount,1);
  assert.equal(inspected.data.transactions[0].loanId,'qa-loan');
  assert.equal(LD.fin.pnl({}).net,-100);
  assert.equal(LD.fin.payInstallment('qa-loan',1,payment),null);
  await LD.checkpoint();assert.equal(LD.fin.pnl({}).net,-200);
  await LD.backups.restore(manual.text,'replace');
  assert.equal(LD.fin.pnl({}).net,-100);
  assert.equal(LD.state.data.loans[0].paidCount,1);
  const safety=(await LD.backups.list('local')).find(r=>r.kind==='safety');
  assert.equal((await LD.backups.inspect(safety.text)).data.loans[0].paidCount,2);
  const reopened=env(m).LD;
  await reopened.openReplica({backend:'local',scope:'local',record:await reopened.getReplica('local'),remoteText:null,password:pass});
  assert.equal(reopened.fin.pnl({}).net,-100);
  assert.equal(reopened.fin.accountBalance(reopened.state.data.accounts[0]),-100);
  assert.equal(reopened.state.data.loans[0].paidCount,1);
});

test('pre-update backup is independently read back and a corrupted copy prevents activation',async()=>{
  const {LD,m}=await setup();assert.equal(await LD.backups.beforeUpdate(),true);
  const manual=(await LD.backups.list('local')).filter(x=>x.kind==='manual');
  assert.equal(manual.length,1);assert.equal((await LD.backups.inspect(manual[0].text)).complete,true);
  const get=LD.idb.get;LD.idb.get=async key=>{const r=await get(key);return key.startsWith('backup:v3:')&&key.includes(':manual:')&&r?{...r,text:'corrupt'}:r;};
  await assert.rejects(LD.backups.beforeUpdate(),/پشتیبان/);
  assert.ok(m.has(LD.replicaKey('local')));
});
test('emergency encrypted export works when all IDB operations fail and does not claim durable storage',async()=>{
  const {LD}=await setup();let file;
  LD.db.put('transactions',{type:'expense',amount:123456,date:LD.todayISO(),desc:'synthetic emergency'});
  await LD.checkpoint();LD.state.cacheError=true;LD.state.durable=-1;
  LD.idb.get=LD.idb.set=LD.idb.compareAndSet=async()=>{throw Error('database closed');};
  LD.downloadFile=(name,text)=>file={name,text};
  const r=await LD.backups.emergencyDownload();
  assert.equal(r.complete,true);assert.equal(r.current,true);assert.match(file.name,/\.ldb$/);
  assert.doesNotMatch(file.text,/synthetic emergency/);
  assert.equal((await LD.crypto.decrypt(file.text,{session:LD.state.session})).data.transactions[0].amount,123456);
  assert.equal(LD.state.cacheError,true);assert.equal(LD.state.durable,-1);
});

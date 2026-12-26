/* Node >=20; no external calls, no real repositories or credentials. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
const read=p=>fs.readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
const pass='synthetic-passphrase-2026', newer='synthetic-new-passphrase';
const plain=x=>JSON.parse(JSON.stringify(x));
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const idb=()=>{
  const m=new Map();
  return {m, get:async k=>m.get(k),set:async(k,v)=>m.set(k,plain(v)),del:async k=>m.delete(k),keys:async()=>[...m.keys()],
    getOrCreate:async(k,v)=>{if(!m.has(k))m.set(k,v);return m.get(k);},compareAndSet:async(k,expected,v)=>{if((m.get(k)?.stamp??null)!==expected)return false;m.set(k,plain(v));return true;}};
};
function environment(db=idb(),extra={}){
  const LD={},events={},messages=[];
  class Element{append(){}prepend(){}}
  const c=vm.createContext({LD,Element,window:{LD,addEventListener:(n,f)=>events[n]=f},document:{addEventListener:(n,f)=>events[n]=f,getElementById(){return null;}},
    navigator:{onLine:true},crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,btoa,atob,Blob,Response,Request,CompressionStream,DecompressionStream,
    URL,URLSearchParams,localStorage:storage(),sessionStorage:storage(),setTimeout,clearTimeout,setInterval,console:{warn(){},error(){},log(){}},...extra});
  for(const f of ['js/util.js','js/jalali.js','js/crypto.js','js/store.js'])vm.runInContext(read(f),c,{filename:f});
  LD.idb=db;LD.toast=(...x)=>messages.push(x);LD.scheduleSave=()=>{};LD.router={refresh(){}};
  LD.github={cfg:()=>({owner:'test',repo:'private-data'})};LD.onedrive={cfg:()=>({scopeId:'fake-drive'})};LD.cloud={schedule(){},ready:async()=>false};
  return {LD,c,events,messages,db,load:f=>vm.runInContext(read(f),c,{filename:f})};
}
function server(){
  return {text:null,version:0,writes:0,failRead:false,failWrite:false,loseAck:false,hook:null,
    backend(){const s=this;return {read:async()=>{if(s.failRead)throw Error('offline');return s.text;},readVersion:async()=>{if(s.failRead)throw Error('offline');return {text:s.text,version:s.version};},
      write:async(text,version)=>{if(s.hook)await s.hook();if(s.failWrite)throw Error('write failed');if(version!==s.version)throw Error('412 conflict');s.text=text;s.version++;s.writes++;if(s.loseAck){s.loseAck=false;throw Error('lost response');}},
      backup:async()=>{},name:async()=> 'synthetic'};},
    set(text){this.text=text;this.version++;}};
}
async function fixture(){
  const e=environment(),s=server(),LD=e.LD;
  const session=await LD.crypto.newSession(pass),d=LD.defaultData();
  d.transactions=[{id:'same',amount:100,desc:'قدیمی',updatedAt:LD.now()}];
  s.set(await LD.crypto.encrypt(session,d));
  await open(e,s);
  return {e,s,LD,session,base:plain(d)};
}
const scope='github:test/private-data';
async function open(e,s,remoteText=s.text){
  const {LD}=e;LD.backends.github=s.backend();
  await LD.openReplica({backend:'github',scope,record:await LD.getReplica(scope),remoteText,password:pass});
}
async function decoded(LD,text,session=LD.state.session){return plain((await LD.crypto.decrypt(text,{session})).data);}
async function mutateRemote(LD,s,fn,session=LD.state.session){
  const d=await decoded(LD,s.text,session);fn(d);d.meta.rev=LD.uid();d.meta.savedAt=LD.now();
  s.set(await LD.crypto.encrypt(session,d));return d;
}
const ids=d=>d.transactions.map(x=>x.id).sort();
const add=(LD,id,amount=500)=>LD.db.put('transactions',{id,amount,desc:'آزمون'});
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}

test('offline checkpoint persists across restart and merges independent remote edits',async()=>{
  const {e,s,LD}=await fixture();
  s.failRead=true;add(LD,'offline',12000);
  assert.equal(await LD.save(true),false);
  const r=await LD.getReplica(scope);assert.equal(r.pending,true);assert.deepEqual(ids(await decoded(LD,r.text)),['offline','same']);
  const resumed=environment(e.db);
  await open(resumed,s,null);assert.equal(resumed.LD.state.dirty,true);
  s.failRead=false;await mutateRemote(LD,s,d=>d.transactions.push({id:'remote',amount:700,updatedAt:LD.now()}));
  assert.equal(await resumed.LD.save(true),true);
  assert.deepEqual(ids(await decoded(resumed.LD,s.text)),['offline','remote','same']);
  assert.equal((await resumed.LD.getReplica(scope)).pending,false);
});
test('new edit during upload remains pending, durable, and sent in next sync',async()=>{
  const {LD,s}=await fixture(),entered=deferred(),release=deferred();
  add(LD,'first');s.hook=async()=>{entered.resolve();await release.promise;};
  const saving=LD.save(true);await entered.promise;
  add(LD,'second');await LD.checkpoint();
  assert.deepEqual(ids(await decoded(LD,(await LD.getReplica(scope)).text)),['first','same','second']);
  release.resolve();assert.equal(await saving,false);
  assert.deepEqual(ids(await decoded(LD,s.text)),['first','same']);assert.equal((await LD.getReplica(scope)).pending,true);
  s.hook=null;assert.equal(await LD.save(true),true);
  assert.deepEqual(ids(await decoded(LD,s.text)),['first','same','second']);
});
test('same-record conflicting edits stop upload and keep both recovery snapshots',async()=>{
  const {LD,s}=await fixture();LD.db.put('transactions',{id:'same',amount:200});
  await mutateRemote(LD,s,d=>{d.transactions[0].amount=300;d.transactions[0].updatedAt=LD.now();});
  assert.equal(await LD.save(true),false);assert.equal(s.writes,0);
  assert.equal((await decoded(LD,s.text)).transactions[0].amount,300);
  assert.equal((await decoded(LD,(await LD.getReplica(scope)).text)).transactions[0].amount,200);
  const recovery=await LD.listRecovery();
  assert.ok(recovery.some(x=>x.reason==='conflict-local'));assert.ok(recovery.some(x=>x.reason==='conflict-remote'));
});
test('edit versus deletion is a conflict, no resurrection or silent erase',async()=>{
  const {LD,s}=await fixture();LD.db.remove('transactions','same');
  await mutateRemote(LD,s,d=>{d.transactions[0].amount=333;d.transactions[0].updatedAt=LD.now();});
  assert.equal(await LD.save(true),false);assert.equal(s.writes,0);
  assert.deepEqual(ids(await decoded(LD,(await LD.getReplica(scope)).text)),[]);
});
test('clean pull authenticates remote and changes no remote revision',async()=>{
  const {LD,s}=await fixture();await mutateRemote(LD,s,d=>d.transactions[0].amount=345);
  assert.equal(await LD.save(true),true);assert.equal(s.writes,0);
  assert.equal(LD.state.data.transactions[0].amount,345);
  assert.equal((await LD.getReplica(scope)).pending,false);
});
test('new edit during remote read is merged instead of being replaced',async()=>{
  const {LD,s}=await fixture();await mutateRemote(LD,s,d=>d.transactions.push({id:'remote',amount:5,updatedAt:LD.now()}));
  const entered=deferred(),release=deferred(),original=LD.backends.github.readVersion;
  LD.backends.github.readVersion=async()=>{entered.resolve();await release.promise;return original();};
  const saving=LD.save(true);await entered.promise;add(LD,'during-read');release.resolve();
  assert.equal(await saving,true);assert.deepEqual(ids(await decoded(LD,s.text)),['during-read','remote','same']);
});
test('another tab cannot overwrite local journal; losing tab recovery retained',async()=>{
  const {e,LD,s}=await fixture();const stale=environment(e.db);await open(stale,s);
  // Opening second tab advanced journal stamp; old tab is stale.
  add(LD,'old-tab');add(stale.LD,'new-tab');assert.equal(await stale.LD.save(true),true);
  assert.equal(await LD.save(true),false);assert.deepEqual(ids(await decoded(stale.LD,s.text)),['new-tab','same']);
  const recovered=(await LD.listRecovery()).filter(x=>x.reason==='other-tab');
  assert.ok(recovered.length);assert.ok((await decoded(LD,recovered.at(-1).text)).transactions.some(x=>x.id==='old-tab'));
});
test('missing previously seen remote file never silently recreated',async()=>{
  const {LD,s}=await fixture();s.set(null);add(LD,'pending');
  assert.equal(await LD.save(true),false);assert.equal(s.text,null);assert.equal(s.writes,0);
  assert.equal((await LD.getReplica(scope)).pending,true);
});
test('forged remote header with unchanged revision cannot skip authentication',async()=>{
  const {LD,s}=await fixture();const h=JSON.parse(s.text),b=LD.crypto.unb64(h.data);b[0]^=1;h.data=LD.crypto.b64(b);s.set(JSON.stringify(h));
  add(LD,'pending');assert.equal(await LD.save(true),false);assert.equal(s.writes,0);
  assert.ok((await decoded(LD,(await LD.getReplica(scope)).text)).transactions.some(x=>x.id==='pending'));
});
test('lost PUT acknowledgment and later edit of same record reconcile via attempt journal',async()=>{
  const {e,LD,s}=await fixture();LD.db.put('transactions',{id:'same',amount:200});s.loseAck=true;
  assert.equal(await LD.save(true),false);assert.equal((await decoded(LD,s.text)).transactions[0].amount,200);
  LD.db.put('transactions',{id:'same',amount:250});await LD.checkpoint();
  const reopened=environment(e.db);await open(reopened,s,null);
  assert.equal(await reopened.LD.save(true),true);
  assert.equal((await decoded(reopened.LD,s.text)).transactions[0].amount,250);
});
test('legacy cache bound once, destinations separated, explicit copy preserves source',async()=>{
  const {e,LD,s}=await fixture();
  await e.db.set('cache',s.text);await LD.bindLegacy('local');await LD.bindLegacy('github:other/repo');
  assert.ok((await LD.getReplica('local')).legacy);assert.equal(await LD.getReplica('github:other/repo'),null);
  const target=environment(e.db);await target.LD.openReplica({backend:'local',scope:'local',record:await target.LD.getReplica('local'),remoteText:null,password:pass});
  const source=await target.LD.getReplica('local');
  assert.ok(source.text);assert.equal(await e.db.get('cache'),s.text);
  await target.LD.openReplica({backend:'github',scope:'github:other/repo',record:null,remoteText:null,importText:source.text,password:pass});
  assert.equal((await target.LD.getReplica('local')).text,source.text);
  assert.equal((await target.LD.getReplica('github:other/repo')).pending,true);
});
test('storage write failure stops any cloud PUT and leaves beforeunload warning',async()=>{
  const {e,LD,s}=await fixture();e.db.compareAndSet=async()=>{throw Error('quota');};add(LD,'unsaved');
  assert.equal(await LD.save(true),false);assert.equal(s.writes,0);assert.equal(LD.state.cacheError,true);
  let warned=false;e.events.beforeunload({preventDefault(){warned=true;}});assert.equal(warned,true);
});
test('password rotation never force overwrites; rejected PUT leaves old password valid',async()=>{
  const {LD,s}=await fixture();s.failWrite=true;
  await assert.rejects(LD.rotatePassword(newer));
  assert.equal((await LD.crypto.decrypt(s.text,{password:pass})).data.transactions[0].amount,100);
  assert.ok((await LD.getReplica(scope)).attemptText);assert.equal(s.writes,0);
  s.failWrite=false;
  assert.equal(await LD.rotatePassword(newer),true);
  assert.equal((await LD.crypto.decrypt(s.text,{password:newer})).data.transactions[0].amount,100);
  assert.equal((await LD.crypto.decrypt((await LD.getReplica(scope)).text,{password:newer})).data.transactions[0].amount,100);
});
test('local password rotation leaves encrypted recovery with previous password',async()=>{
  const e=environment(),LD=e.LD;
  await LD.openReplica({backend:'local',scope:'local',record:null,remoteText:null,password:pass,create:true});
  add(LD,'local',4242);await LD.checkpoint();
  assert.equal(await LD.rotatePassword(newer),true);
  const r=await LD.getReplica('local');
  assert.equal((await LD.crypto.decrypt(r.text,{password:newer})).data.transactions[0].amount,4242);
  const old=(await LD.listRecovery()).find(x=>x.reason==='before-password-change');
  assert.equal((await LD.crypto.decrypt(old.text,{password:pass})).data.transactions[0].amount,4242);
});
test('GitHub PUT uses captured SHA, rejects changed target and handles repository 404',async()=>{
  let sha='aaa',seen,allowed=true;
  const fetch=async(url,opts)=>{
    if(url.endsWith('/repos/test/private-data'))return allowed?Response.json({private:true}):new Response('',{status:404});
    if(opts.method==='PUT'){seen=JSON.parse(opts.body);return seen.sha===sha?Response.json({content:{sha:'next'}}):Response.json({message:'conflict'},{status:409});}
    return Response.json({sha,type:'file',content:btoa('synthetic'),encoding:'base64'});
  };
  const e=environment(idb(),{fetch});e.LD.credentials={get:async()=> 'fake'};
  e.load('js/github.js');e.LD.github.setCfg({owner:'test',repo:'private-data'});
  const observed=await e.LD.github.readVersion('life-data.ldb');sha='bbb';
  await assert.rejects(e.LD.github.write('life-data.ldb','new',observed.version),{code:'SYNC_CONFLICT'});
  assert.equal(seen.sha,'aaa');
  await assert.rejects(e.LD.github.write('life-data.ldb','new'));
  allowed=false;await assert.rejects(e.LD.github.readVersion('life-data.ldb'));
});
test('OneDrive sends observed ETag and rejects conflict or drive identity change',async()=>{
  let etag='"one"',driveId='drive-1',seen,metadataCalls=0,mutateRead=false,rejectPut=true;
  const fetch=async(url,opts)=>{
    if(url.includes('/token'))return Response.json({access_token:'fake',expires_in:3600});
    if(url.includes('/me/drive?'))return Response.json({id:driveId});
    if(opts.method==='PUT'){seen=opts.headers;return !rejectPut && opts.headers['If-Match']===etag?Response.json({id:'id'}):new Response('',{status:412});}
    if(url.includes('/content')){if(mutateRead)etag='"changed-during-read"';return new Response('ciphertext');}
    metadataCalls++;return Response.json({id:'id',eTag:etag});
  };
  const e=environment(idb(),{fetch,location:{origin:'https://example.invalid',pathname:'/app/'}});
  e.LD.credentials={get:async()=> 'fake',set:async()=>{},del:async()=>{}};
  e.load('js/onedrive.js');e.LD.onedrive.setCfg({scopeId:'scope',driveId:'drive-1',clientId:'fake'});
  const v=await e.LD.onedrive.readVersion('life-data.ldb');assert.equal(metadataCalls,2);
  await assert.rejects(e.LD.onedrive.write('life-data.ldb','new',v.version),{code:'SYNC_CONFLICT'});
  assert.equal(seen['If-Match'],'"one"');
  etag='"two"';seen=null;await assert.rejects(e.LD.onedrive.write('life-data.ldb','new',v.version),{code:'SYNC_CONFLICT'});assert.equal(seen,null);
  mutateRead=true;await assert.rejects(e.LD.onedrive.readVersion('life-data.ldb'),{code:'SYNC_CONFLICT'});
  driveId='drive-2';await assert.rejects(e.LD.onedrive.write('life-data.ldb','new',v.version));
});
test('manual conflict choice merges independent changes and archives both sides',async()=>{
  const {LD,s}=await fixture();
  LD.db.put('transactions',{id:'same',amount:200});add(LD,'local');
  await mutateRemote(LD,s,d=>{d.transactions[0].amount=300;d.transactions.push({id:'remote',amount:1,updatedAt:LD.now()});});
  LD.ui={chooseSyncConflict:async()=> 'remote'};
  assert.equal(await LD.syncNow(),true);
  const d=await decoded(LD,s.text);assert.equal(d.transactions.find(x=>x.id==='same').amount,300);
  assert.deepEqual(ids(d),['local','remote','same']);
  assert.ok((await LD.listRecovery()).some(x=>x.reason==='conflict-local'));
});
test('cloud folder synchronization merges independent edits using per-pair ancestor, not stale cache',async()=>{
  const e=environment(),LD=e.LD,folder=server(),cloud=server();
  const sess=await LD.crypto.newSession(pass),d=LD.defaultData();
  d.transactions=[{id:'same',amount:1,updatedAt:LD.now()}];
  const text=await LD.crypto.encrypt(sess,d);folder.set(text);cloud.set(text);
  await e.db.set('dirScope','test-folder');
  LD.backends.folder=folder.backend();
  e.load('js/github.js');
  const gh=LD.github;gh.setCfg({owner:'test',repo:'private-data',connected:true});
  LD.credentials={get:async()=> 'fake'};
  gh.readVersion=async()=>({text:cloud.text,version:cloud.version});
  gh.write=async(name,text,version)=>{if(name===LD.DATA_FILE)await cloud.backend().write(text,version);};
  // skip actual debounce in this mocked environment
  LD.cloud.schedule=()=>{};
  const folderScope=await LD.scopeFor('folder');
  await LD.openReplica({backend:'folder',scope:folderScope,record:null,remoteText:folder.text,password:pass});
  assert.equal(await LD.cloud.run(false),true);
  add(LD,'folder-only');
  await mutateRemote(LD,cloud,d=>d.transactions.push({id:'cloud-only',amount:2,updatedAt:LD.now()}));
  assert.equal(await LD.cloud.run(false),true);
  assert.deepEqual(ids(await decoded(LD,folder.text)),['cloud-only','folder-only','same']);
  assert.deepEqual(ids(await decoded(LD,cloud.text)),['cloud-only','folder-only','same']);
});
test('folder preflight stops replacement when another writer changes the file',async()=>{
  const e=environment(),LD=e.LD;
  let content='old',commits=0,aborts=0,mutate=true;
  const fh={getFile:async()=>({text:async()=>content}),createWritable:async()=>({
    write:async()=>{if(mutate)content='other-writer';},
    close:async()=>{commits++;content='new';},
    abort:async()=>{aborts++;}
  })};
  const folder=LD.backends.folder;
  folder.ensurePermission=async()=>({getFileHandle:async()=>fh});
  await assert.rejects(folder.write('new','old'),{code:'SYNC_CONFLICT'});
  assert.equal(content,'other-writer');assert.equal(commits,0);assert.equal(aborts,1);
  mutate=false;await folder.write('new','other-writer');assert.equal(commits,1);
});
test('GitHub mirror must not overwrite independently modified folder',async()=>{
  const e=environment(),LD=e.LD;
  await e.db.set('dirScope','mirror-folder');await e.db.set('dirHandle','mock-handle');
  LD.state.scope=scope;LD.state.baseText='last-primary';
  const folder=LD.backends.folder;
  let content='independent-folder',writes=0;
  folder.ensurePermission=async()=>true;folder.read=async()=>content;
  folder.write=async(t,v)=>{assert.equal(v,content);content=t;writes++;};
  e.load('js/github.js');
  await LD.backends.github.mirror('new-primary');
  assert.equal(writes,0);assert.equal(content,'independent-folder');
  content='last-primary';
  await LD.backends.github.mirror('new-primary');
  assert.equal(writes,1);assert.equal(content,'new-primary');
});

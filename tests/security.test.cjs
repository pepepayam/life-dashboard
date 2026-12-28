/* Node >= 20 — no real accounts, network or data files. */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {webcrypto} = require('node:crypto');
const read = path => fs.readFileSync(require('node:path').join(__dirname, '..', path), 'utf8');
const storage = () => {
  const map = new Map();
  return {getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,String(v)), removeItem:k => map.delete(k)};
};
function context(extra = {}) {
  const LD = {COLLECTIONS:['transactions'], backends:{}, debounce: f => f};
  const c = vm.createContext({LD, crypto:webcrypto, TextEncoder, TextDecoder, btoa, atob, Uint8Array, Blob, Response,
    CompressionStream, DecompressionStream, URL, URLSearchParams, localStorage:storage(), sessionStorage:storage(), console, setTimeout,
    ...extra});
  return c;
}
function load(c, ...paths) { for (const path of paths) vm.runInContext(read(path), c, {filename:path}); return c.LD; }
const data = () => ({meta:{version:1,rev:'synthetic-1',savedAt:'2026-01-01T00:00:00.000Z'},transactions:[{id:'t1',desc:'آزمون فارسی',amount:12000}]});
const pass = 'synthetic passphrase 123';
const edit = (s, patch) => JSON.stringify({...JSON.parse(s), ...patch});
test('LDB1 round trip: Persian, amount, 600k KDF and random IV', async () => {
  const {crypto} = load(context(), 'js/crypto.js');
  const s = await crypto.newSession(pass);
  assert.equal(s.key.extractable,false);
  assert.equal(s.iter,600000);
  const a = await crypto.encrypt(s,data()), b = await crypto.encrypt(s,data());
  assert.notEqual(JSON.parse(a).iv,JSON.parse(b).iv);
  assert.deepEqual(JSON.parse(JSON.stringify((await crypto.decrypt(a,{password:pass})).data)),data());
  assert.equal((await crypto.decrypt(a,{session:s})).data.transactions[0].amount,12000);
});
test('legacy 250k LDB1 and uncompressed payload remain readable', async () => {
  const {crypto} = load(context(), 'js/crypto.js');
  const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const key = await webcrypto.subtle.importKey('raw',new TextEncoder().encode('old-pass'),'PBKDF2',false,['deriveKey']);
  const aes = await webcrypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt']);
  const cipher = await webcrypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(JSON.stringify(data())));
  const s = JSON.stringify({format:'LDB1',kdf:'PBKDF2-SHA256',iter:250000,salt:crypto.b64(salt),iv:crypto.b64(iv),rev:data().meta.rev,savedAt:data().meta.savedAt,data:crypto.b64(cipher)});
  assert.equal((await crypto.decrypt(s,{password:'old-pass'})).session.iter,250000);
});
test('reject malformed headers, excessive work, wrong password, corrupted ciphertext, forged revisions and schema', async () => {
  const {crypto} = load(context(), 'js/crypto.js');
  const s = await crypto.newSession(pass), a = await crypto.encrypt(s,data());
  for(const patch of [{iter:1},{iter:1e9},{iter:250000.5},{kdf:'other'},{iv:'AA=='},{salt:'AA=='},{data:'bogus'},{z:2}])
    assert.throws(()=>crypto.header(edit(a,patch)));
  await assert.rejects(crypto.decrypt(a,{password:'wrong'}),{code:'BAD_PASSWORD'});
  const bytes = crypto.unb64(JSON.parse(a).data); bytes[0]^=1;
  await assert.rejects(crypto.decrypt(edit(a,{data:crypto.b64(bytes)}),{session:s}),{code:'BAD_PASSWORD'});
  await assert.rejects(crypto.decrypt(edit(a,{rev:'forged'}),{session:s}));
  await assert.rejects(crypto.decrypt(edit(a,{iter:250000}),{session:s}),{code:'NEED_PASSWORD'});
  await assert.rejects(crypto.decrypt(await crypto.encrypt(s,{...data(),transactions:{}}),{session:s}));
  await assert.rejects(crypto.decrypt(await crypto.encrypt(s,{...data(),settings:JSON.parse('{"__proto__":{"bad":true}}')}),{session:s}));
});
function mockIdb() {
  const map = new Map();
  let queue = Promise.resolve();
  const db = {transaction(){
    const tx = {}; let next;
    const done = new Promise(r=>next=r), prior = queue; queue=done;
    const store = {get(k){const req={}; prior.then(()=>{req.result=map.get(k);req.onsuccess();tx.oncomplete();next();});return req;},put(v,k){map.set(k,v);}};
    tx.objectStore=()=>store; return tx;
  }};
  return {map, get:async k=>map.get(k),set:async(k,v)=>map.set(k,v),del:async k=>map.delete(k),open:async()=>db,withTransaction:async(mode,work)=>work(db.transaction('kv',mode)),keys:async()=>[...map.keys()],compareAndSet:async(k,expected,v)=>{if((map.get(k)?.stamp??null)!==expected)return false;map.set(k,v);return true;}};
}
test('credential migration, non-extractable key, encrypted records, tamper and logout', async () => {
  const c=context(), LD=load(c,'js/crypto.js','js/credentials.js');LD.idb=mockIdb();
  await LD.idb.set('gh.token','fake-pat');await LD.idb.set('od.refresh','fake-refresh');
  await LD.credentials.migrate();
  assert.equal((await LD.idb.get('credentials.deviceKey.v1')).extractable,false);
  assert.equal(await LD.credentials.get('gh.token'),'fake-pat');
  assert.equal(await LD.credentials.get('od.refresh'),'fake-refresh');
  assert(!JSON.stringify(await LD.idb.get('gh.token')).includes('fake-pat'));
  await LD.idb.set('od.refresh',await LD.idb.get('gh.token'));
  await assert.rejects(LD.credentials.get('od.refresh'));
  await LD.credentials.del('gh.token');assert.equal(await LD.credentials.get('gh.token'),null);
});
test('GitHub candidate rejected without replacing previous credentials; private checked before writes', async () => {
  let privateRepo=true, writes=0;
  const fetch=async (url,opts)=>{
    if(url.endsWith('/user'))return Response.json({login:'synthetic'});
    if(url.endsWith('/repos/synthetic/data'))return Response.json({private:privateRepo});
    if(opts.method==='PUT'){writes++; return Response.json({content:{sha:'new-sha'}});}
    return new Response('',{status:404});
  };
  const c=context({fetch}),LD=load(c,'js/crypto.js','js/credentials.js','js/github.js');LD.idb=mockIdb();
  await LD.github.connect('fake-good','synthetic/data');
  privateRepo=false;
  await assert.rejects(LD.github.connect('fake-bad','synthetic/data'));
  assert.equal(await LD.credentials.get('gh.token'),'fake-good');
  await assert.rejects(LD.github.write('life-data.ldb','synthetic'));
  assert.equal(writes,0);
  privateRepo=true;
  await LD.github.write('life-data.ldb','synthetic');
  assert.equal(writes,1);
  await LD.github.logout();assert.equal(await LD.credentials.get('gh.token'),null);
});
test('OAuth callback validates state, age and client, erases code and verifier before exchange', async () => {
  let exchanges=0, replaced='';
  const location={origin:'https://example.invalid',pathname:'/dashboard/',search:'?code=fake&state=wrong'};
  const c=context({location,history:{replaceState:(a,b,u)=>replaced=u},fetch:async url=>{if(url.includes('/me/drive'))return Response.json({id:'test-drive'});exchanges++;return Response.json({access_token:'fake-access',refresh_token:'fake-refresh',expires_in:3600});}});
  const LD=load(c,'js/crypto.js','js/credentials.js','js/onedrive.js');LD.idb=mockIdb();
  LD.onedrive.setCfg({clientId:'test-client'});
  const set=(patch={})=>c.sessionStorage.setItem('ld.pkce',JSON.stringify({state:'expected',verifier:'fake-verifier',clientId:'test-client',createdAt:Date.now(),...patch}));
  set();await assert.rejects(LD.onedrive.handleRedirect());
  assert.equal(exchanges,0);assert.equal(c.sessionStorage.getItem('ld.pkce'),null);assert.equal(replaced,'https://example.invalid/dashboard/');
  location.search='?code=fake&state=expected';set({createdAt:Date.now()-3600000});await assert.rejects(LD.onedrive.handleRedirect());
  set({clientId:'different'});await assert.rejects(LD.onedrive.handleRedirect());
  set();assert.equal(await LD.onedrive.handleRedirect(),true);
  assert.equal(exchanges,1);assert.equal(await LD.credentials.get('od.refresh'),'fake-refresh');
  await assert.rejects(LD.onedrive.handleRedirect());assert.equal(exchanges,1);
});
test('service worker only handles known static assets or shell query navigation; unrelated caches retained', async () => {
  const events={},deleted=[],scope='https://example.invalid/app/', cache={addAll:async()=>{},match:async()=>null};
  const c=vm.createContext({self:{registration:{scope},location:{origin:'https://example.invalid'},clients:{claim:async()=>{}},addEventListener:(n,f)=>events[n]=f},
    URL,Request,fetch:async()=>new Response('mock'),caches:{open:async()=>cache,keys:async()=>['other-app','lifedashboard-202610220338','lifedashboard-/app/-old','lifedashboard-/other/-old'],delete:async k=>deleted.push(k)}});
  vm.runInContext(read('sw.js'),c);
  let pending;events.install({waitUntil:p=>pending=p});await pending;
  events.activate({waitUntil:p=>pending=p});await pending;
  assert.deepEqual(deleted,['lifedashboard-202610220338','lifedashboard-/app/-old']);
  function request(url,mode='cors',method='GET'){let result;events.fetch({request:{url,mode,method,headers:new Headers()},respondWith:p=>result=p});return result;}
  assert.equal(request(scope+'life-data.ldb'),undefined);
  assert.equal(request(scope+'js/app.js?secret=fake'),undefined);
  assert.equal(request(scope+'js/app.js','cors','POST'),undefined);
  assert.equal(request('https://api.github.com/example'),undefined);
  assert.ok(await request(scope+'js/app.js'));
  assert.ok(await request(scope+'?code=fake','navigate'));
});
test('CSP prohibits inline scripts and service worker covers every loaded script',()=>{
  const html=read('index.html'), sw=read('sw.js');
  assert.match(html,/script-src 'self';/);assert.match(html,/object-src 'none'/);
  assert.match(html,/name="referrer" content="no-referrer"/);
  for(const [,path] of html.matchAll(/<script src="([^"]+)"/g))assert.ok(sw.includes('./'+path),path);
});
test('confirmation OK resolves true and cancellation resolves false; password is cleared and resolves correctly', async()=>{
  const dialogs=[];
  const node=(sel,attrs={},...children)=>({sel,attrs,children, value:'',addEventListener(){},setAttribute(){},appendChild(){},remove(){},querySelector(){return null;}});
  const h=(sel,...args)=>{const attr=args[0] && typeof args[0]==='object' && !Array.isArray(args[0]) && !args[0].sel ? args.shift():{};return node(sel,attr,...args);};
  const document={createElementNS:(_,tag)=>node(tag),body:{appendChild:n=>dialogs.push(n),classList:{toggle(){}}},getElementById(){return null;},addEventListener(){}};
  const c=context({document,window:{addEventListener(){},innerWidth:0}});
  c.LD.h=h;c.LD.chart={hideTip(){}};
  const {ui}=load(c,'js/ui.js');
  const walk=(n,match)=>{if(!n||typeof n!=='object')return; if(match(n))return n;for(const child of (Array.isArray(n)?n:n.children||[])){const found=walk(child,match);if(found)return found;}};
  const find=match=>walk(dialogs.at(-1),match);
  const a=ui.confirm('test');find(n=>n.sel==='button.btn.danger').attrs.onclick();assert.equal(await a,true);
  const b=ui.confirm('test');find(n=>n.sel==='button.btn').attrs.onclick();assert.equal(await b,false);
  const pwd=ui.askPassword('test'),inp=find(n=>n.sel==='input');inp.value='test-secret';
  find(n=>n.sel==='button.btn.primary').attrs.onclick();assert.equal(await pwd,'test-secret');assert.equal(inp.value,'');
  const cancel=ui.askPassword('test');find(n=>n.sel==='button.icon-btn').attrs.onclick();await assert.rejects(cancel);
});
test('invalid import never replaces cache; local storage and Jalali/toman formatting',async()=>{
  class Element {append(){} prepend(){}}
  const c=context({Element,window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null;}}});
  vm.runInContext('window.LD = LD;',c);
  const LD=load(c,'js/util.js','js/jalali.js','js/crypto.js','js/store.js');LD.idb=mockIdb();
  const session=await LD.crypto.newSession(pass);
  const old=await LD.crypto.encrypt(session,LD.defaultData());
  await LD.idb.set('cache',old);
  await assert.rejects(LD.openText(edit(old,{iv:'AA=='}),pass));
  assert.equal(await LD.idb.get('cache'),old);
  await LD.openText(old,pass);
  LD.state.backend='local';LD.state.data.transactions.push({id:'t1',amount:12345,desc:'آزمایش',date:'2026-03-21'});
  LD.touch();await LD.save(true);
  const saved=await LD.crypto.decrypt((await LD.getReplica('local')).text,{password:pass});
  assert.equal(saved.data.transactions[0].amount,12345);
  assert.equal(LD.J.parse('۱۴۰۵/۰۱/۰۱'),'2026-03-21');
  assert.equal(LD.money(12345),'۱۲,۳۴۵');
});
test('CSV export safely treats text formulas as text, preserves actual numbers',()=>{
  const c=context();c.LD.pages={};
  const LD=load(c,'js/settings.js'),cell=LD.settingsTools.csvCell;
  for(const value of ['=1+1',' +1','-1+2','@test','\ttext','\rfoo'])assert.ok(cell(value).includes("'"));
  assert.equal(cell(-120),'-120');assert.equal(cell('متن, فارسی'),'"متن, فارسی"');
});

test('GitHub diagnostic validates private repository using GET only without deleting token or changing configuration',async()=>{
  let privateRepo=true,invalid=false;const calls=[];
  const fetch=async(url,opts)=>{
    calls.push(opts.method);
    if(invalid)return Response.json({message:'expired'},{status:401});
    if(url.endsWith('/user'))return Response.json({login:'synthetic'});
    if(url.endsWith('/repos/synthetic/data'))return Response.json({private:privateRepo});
    throw Error('unexpected network');
  };
  const c=context({fetch}),LD=load(c,'js/crypto.js','js/credentials.js','js/github.js');LD.idb=mockIdb();
  await LD.github.connect('synthetic-pat','synthetic/data');
  const before=JSON.stringify(LD.github.cfg());
  assert.equal(await LD.github.verifyConnection(),true);
  privateRepo=false;await assert.rejects(LD.github.verifyConnection(),/مخزن خصوصی/);
  privateRepo=true;invalid=true;await assert.rejects(LD.github.verifyConnection(),/منقضی/);
  assert.equal(await LD.credentials.get('gh.token'),'synthetic-pat');
  assert.equal(JSON.stringify(LD.github.cfg()),before);assert.ok(calls.every(x=>x==='GET'));
});

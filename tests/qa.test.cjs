/* Integration checks: actual loopback HTTP, simulated service worker, synthetic state only. */
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {createPreview}=require('../tools/preview.cjs');
const src=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('transient private view state migrates out of plaintext storage, is not persisted',()=>{
  const map=new Map([['ld.txf','synthetic search'],['ld.shared','synthetic SMS'],['ld.theme','dark']]);
  const LD={};class Element{append(){}prepend(){}}
  const c=vm.createContext({LD,Element,window:{LD},sessionStorage:{getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k)}});
  vm.runInContext(src('js/util.js'),c);
  LD.viewState.migrate();
  assert.equal(LD.viewState.get('ld.txf'),'synthetic search');
  assert.equal(LD.viewState.take('ld.shared'),'synthetic SMS');
  assert.equal(LD.viewState.take('ld.shared'),null);
  LD.viewState.set('ld.custom','synthetic report');
  assert.equal(LD.viewState.get('ld.custom'),'synthetic report');
  assert.deepEqual([...map],[['ld.theme','dark']]);
});
test('actual trial server serves every offline asset and isolates data and network access policy',async()=>{
  const server=createPreview();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    const assets=vm.runInNewContext(src('sw.js')+'\nFILES',{self:{registration:{scope:origin+'/'},addEventListener(){}},URL});
    for(const file of assets){
      const r=await fetch(new URL(file,origin+'/'));
      assert.equal(r.status,200,file);
      assert.match(r.headers.get('content-security-policy'),/connect-src 'self';/);
      assert.match(r.headers.get('permissions-policy'),/microphone=\(\)/);
      assert.equal(r.headers.get('cache-control'),'no-store');
      const body=await r.text();
      if(file==='./'||file==='./index.html'){
        assert.match(body,/data-trial="local"/);assert.doesNotMatch(body,/<link[^>]*https:\/\/fonts\./);
        assert.match(body,/lang="fa" dir="rtl"/);
      }
    }
    for(const p of ['/.git/config','/life-data.ldb','/docs/security-phase-1.md','/tools/preview.cjs','/tests/qa.test.cjs'])assert.equal((await fetch(origin+p)).status,404,p);
    assert.equal((await fetch(origin+'/',{method:'POST',body:'synthetic'})).status,405);
    const status=await new Promise((resolve,reject)=>http.get(origin+'/',{headers:{Host:'untrusted.example'}},r=>{r.resume();resolve(r.statusCode);}).on('error',reject));
    assert.equal(status,403);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
test('simulated service worker lifecycle, offline shell, sensitive requests and scope isolation',async()=>{
  const origin='https://synthetic.invalid',scope=origin+'/trial/',events={},all=new Map(),network=[];
  let online=true,claimed=false,activated=0;
  const caches={open:async name=>{
    if(!all.has(name))all.set(name,new Map());
    const cache=all.get(name);
    return {addAll:async requests=>{for(const r of requests)cache.set(r.url,'static:'+r.url);},match:async req=>cache.get(typeof req==='string'?req:req.url)};
  },keys:async()=>[...all.keys()],delete:async k=>all.delete(k)};
  all.set('lifedashboard-/trial/-old',new Map());all.set('lifedashboard-/other/-keep',new Map());
  const self={registration:{scope},location:{origin},addEventListener:(n,f)=>events[n]=f,clients:{claim:()=>{claimed=true;}},skipWaiting:async()=>{activated++;}};
  const c=vm.createContext({self,URL,Request,caches,fetch:async(req,opts)=>{network.push([req.url,opts]);if(!online)throw Error('offline');return 'network';}});
  vm.runInContext(src('sw.js'),c);
  for(const name of ['install','activate']){let p;events[name]({waitUntil:v=>p=v});await p;}
  assert.equal(activated,0,'installation must not force activation');
  for(const source of [{type:'window',url:origin+'/unrelated/'},{type:'serviceworker',url:scope}])events.message({data:{type:'LD_ACTIVATE_UPDATE'},source,waitUntil:()=>assert.fail('untrusted sender')});
  events.message({data:{type:'OTHER'},source:{type:'window',url:scope},waitUntil:()=>assert.fail('unrecognized message')});
  let activation;events.message({data:{type:'LD_ACTIVATE_UPDATE'},source:{type:'window',url:scope},waitUntil:p=>activation=p});await activation;
  assert.equal(activated,1);
  assert.equal(claimed,true);assert.ok(all.has('lifedashboard-/other/-keep'));assert.ok(!all.has('lifedashboard-/trial/-old'));
  const request=(url,mode='cors',headers=new Headers(),method='GET')=>({url,mode,headers,method});
  const fetchEvent=req=>{let p;events.fetch({request:req,respondWith:v=>p=v});return p;};
  online=false;
  assert.equal(await fetchEvent(request(scope+'styles.css')),'static:'+scope+'styles.css');
  assert.equal(await fetchEvent(request(scope+'?text=synthetic','navigate')),'static:'+scope+'index.html');
  assert.equal(network.at(-1)[1].cache,'no-store');
  for(const req of [request(scope+'?code=synthetic','navigate',new Headers({Authorization:'synthetic'})),request(scope+'life-data.ldb'),request(scope+'styles.css?token=synthetic'),request('https://other.invalid/styles.css'),request(scope,'cors',new Headers(),'POST')])assert.equal(fetchEvent(req),undefined);
  const active=all.get('lifedashboard-/trial/-qa-v19-urgent-contract-codes-tab-title');assert.ok([...active.keys()].every(k=>!k.includes('?')&&!k.includes('.ldb')));
});

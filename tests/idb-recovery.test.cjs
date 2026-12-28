/* Synthetic IndexedDB connection lifecycle; no real storage or network. */
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture(){
  const LD={},calls={opens:0,transactions:0,closed:0},connections=[],status=[];
  let failOpen=false,alwaysClosed=false,blocked=false;
  class Element{append(){}prepend(){}}
  const indexedDB={open(name,version){
    assert.equal(name,'lifedashboard');assert.equal(version,1);calls.opens++;
    const request={};queueMicrotask(()=>{
      if(failOpen){failOpen=false;request.error=Error('open unavailable');request.onerror();return;}
      if(blocked){blocked=false;request.onblocked();return;}
      const db={closing:alwaysClosed,close(){calls.closed++;this.closing=true;},transaction(store,mode){
        assert.equal(store,'kv');calls.transactions++;
        if(this.closing){const e=Error('The database connection is closing.');e.name='InvalidStateError';throw e;}
        return {db,mode};
      }};
      connections.push(db);request.result=db;request.onsuccess();
    });return request;
  }};
  const c=vm.createContext({LD,window:{LD},Element,indexedDB,setTimeout,clearTimeout,console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/util.js'),'utf8'),c);
  LD.state={data:{}};LD.setSaveStatus=(...s)=>status.push(s);
  return {LD,calls,connections,status,failOpen(){failOpen=true},alwaysClosed(v){alwaysClosed=v},blocked(){blocked=true}};
}
test('concurrent IndexedDB opens share one connection; versionchange closes it; stale close cannot invalidate newer connection',async()=>{
  const {LD,calls,connections}=fixture();
  const [a,b]=await Promise.all([LD.idb.open(),LD.idb.open()]);
  assert.equal(a,b);assert.equal(calls.opens,1);
  a.onversionchange();assert.equal(a.closing,true);assert.equal(LD.idb.db,null);
  const next=await LD.idb.open();assert.equal(calls.opens,2);assert.notEqual(next,a);
  a.onclose();assert.equal(LD.idb.db,next);
  next.onclose();assert.equal(LD.idb.db,null);
  await LD.idb.open();assert.equal(connections.length,3);
});
test('closed cached connection transparently reconnects once before starting work',async()=>{
  const {LD,calls,status}=fixture(),old=await LD.idb.open();
  old.close();let work=0;
  const value=await LD.idb.withTransaction('readwrite',tx=>{work++;assert.notEqual(tx.db,old);return 42;});
  assert.equal(value,42);assert.equal(work,1);assert.equal(calls.opens,2);assert.equal(calls.transactions,2);
  assert.equal(status[0][0],'recovering');
});
test('a second closing connection fails safely without starting any write',async()=>{
  const f=fixture();f.alwaysClosed(true);let work=0;
  await assert.rejects(f.LD.idb.withTransaction('readwrite',()=>work++),{name:'InvalidStateError'});
  assert.equal(work,0);assert.equal(f.calls.opens,2);
  assert.equal(f.LD.idb.db,null);
  f.alwaysClosed(false);assert.equal(await f.LD.idb.withTransaction('readonly',()=>7),7);
});
test('after a transaction starts, a rejection is propagated and never replayed',async()=>{
  const {LD,calls}=fixture();let work=0;
  const e=Object.assign(Error('aborted after start'),{name:'InvalidStateError'});
  await assert.rejects(LD.idb.withTransaction('readwrite',async()=>{work++;throw e;}),/aborted after start/);
  assert.equal(work,1);assert.equal(calls.transactions,1);assert.equal(calls.opens,1);
});
test('failed or blocked open releases pending promise for a later explicit attempt',async()=>{
  const f=fixture();f.failOpen();await assert.rejects(f.LD.idb.open(),/open unavailable/);
  f.blocked();await assert.rejects(f.LD.idb.open(),/تب دیگری/);assert.equal(f.LD.idb.opening,null);
  assert.ok(await f.LD.idb.open());assert.equal(f.calls.opens,3);
});

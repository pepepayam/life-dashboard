const {test}=require('node:test'),assert=require('node:assert/strict');
const {createPreview}=require('../tools/preview.cjs'),{createAssistantHandler}=require('../tools/assistant-api.cjs'),{makeSummary,validate}=require('../js/assistant-cloud.js');
const p=()=>({question:'چه نکته‌ای را بررسی کنم؟',summary:{topic:'finance',period:'month',from:'2026-12-22',to:'2026-12-26',scope:'all',incomplete:false,numbers:{income:200,expense:100,net:100}}});
const fakeResponse=()=>Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'پاسخ ساختگی'}]}]});
async function harness(fn,options={}){
  const calls=[];const server=createPreview({assistantHandler:createAssistantHandler({apiKey:'synthetic-server-key',fetchImpl:async(...args)=>{calls.push(args);return fakeResponse();},...options})});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(body=p(),headers={},method='POST')=>fetch(origin+'/api/assistant',{method,headers:{Origin:origin,'Content-Type':'application/json','X-Pepe-Consent':'reviewed',...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
  try{await fn({origin,post,calls});}finally{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
}
test('projection shares only allowed aggregate numbers and codes, no names, notes, rows or raw records',()=>{
  const summary=makeSummary({topic:'finance',scope:'نام شخص ساختگی',from:'2026-12-22',to:'2026-12-26',empty:false,metrics:[{label:'secret label',value:40},{value:20},{value:20}],rows:[{label:'synthetic customer',value:5}],notes:['synthetic note']},'month');
  assert.deepEqual(summary,{topic:'finance',period:'month',from:'2026-12-22',to:'2026-12-26',scope:'selected',incomplete:false,numbers:{income:40,expense:20,net:20}});
  assert.equal(validate({question:'تحلیل کن',summary}),true);
  for(const q of ['رمز عبور چیست','api key','sk-fake123456789','12345678901','شماره تماس مشتری',''])assert.equal(validate({question:q,summary}),false,q);
});
test('server requires explicit same origin+consent; rejects unknown fields, fake paths, secrets and huge payload',async()=>{
  await harness(async({origin,post,calls})=>{
    let r=await fetch(origin);assert.match(await r.text(),/data-assistant-cloud="enabled"/);
    for(const [headers,status] of [[{Origin:'https://evil.invalid'},403],[{'X-Pepe-Consent':''},403],[{'Sec-Fetch-Site':'cross-site'},403],[{'Content-Type':'text/plain'},415]])assert.equal((await post(p(),headers)).status,status);
    const extra=p();extra.summary.names=['customer'];assert.equal((await post(extra)).status,400);
    const extra2=p();extra2.summary.numbers.customer=123;assert.equal((await post(extra2)).status,400);
    const secret=p();secret.question='رمز عبور چیست';assert.equal((await post(secret)).status,400);
    assert.equal((await post('a'.repeat(9000))).status,413);
    assert.equal((await post(p(),{},'GET')).status,405);
    assert.equal((await fetch(origin+'/tools/assistant-api.cjs')).status,404);
    assert.equal(calls.length,0);
  });
});
test('exact confirmed payload sent to fixed OpenAI endpoint with server-only key, stateless, no tools and no response cache',async()=>{
  await harness(async({post,calls})=>{
    const r=await post();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    assert.deepEqual(await r.json(),{answer:'پاسخ ساختگی'});
    assert.equal(calls.length,1);
    const [url,opts]=calls[0];assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.headers.Authorization,'Bearer synthetic-server-key');
    const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.equal(body.max_output_tokens,1000);assert.equal(body.model,'gpt-6.2-sol');
    assert.equal(body.tools,undefined);assert.equal(body.previous_response_id,undefined);assert.deepEqual(JSON.parse(body.input),p());
  });
});
test('API errors do not expose keys or upstream details, no retry',async()=>{
  let n=0;await harness(async({post})=>{
    const r=await post();assert.equal(r.status,502);const t=await r.text();assert.doesNotMatch(t,/SENSITIVE|synthetic-server-key/);assert.equal(n,1);
  },{fetchImpl:async()=>{n++;return new Response('SENSITIVE upstream', {status:401});}});
});
test('process budget limits calls and rate limiter fails closed',async()=>{
  await harness(async({post,calls})=>{assert.equal((await post()).status,200);assert.equal((await post()).status,429);assert.equal(calls.length,1);},{maxCalls:1});
  await harness(async({post,calls})=>{for(let i=0;i<5;i++)assert.equal((await post()).status,200);assert.equal((await post()).status,429);assert.equal(calls.length,5);});
});
test('missing key fails closed and default offline preview does not accept API calls',async()=>{
  assert.throws(()=>createAssistantHandler({apiKey:''}));
  const s=createPreview();await new Promise(r=>s.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+s.address().port;
  try{assert.doesNotMatch(await (await fetch(origin)).text(),/data-assistant-cloud/);assert.equal((await fetch(origin+'/api/assistant',{method:'POST',body:'{}'})).status,405);}finally{await new Promise(r=>{s.close(r);s.closeAllConnections();});}
});

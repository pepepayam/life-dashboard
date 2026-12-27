/* Explicit opt-in local API trial; no production access or credentials in browser. */
'use strict';
const {createPreview}=require('./preview.cjs');
const {createAssistantHandler}=require('./assistant-api.cjs');
try{
  const assistantHandler=createAssistantHandler({apiKey:process.env.OPENAI_API_KEY,model:process.env.OPENAI_MODEL||'gpt-6.2-sol'});
  const server=createPreview({assistantHandler});
  server.requestTimeout=60000;server.headersTimeout=10000;
  server.listen(0,'127.0.0.1',()=>{
    console.log('Pepe AI API trial — SYNTHETIC DATA ONLY. Local loopback. API usage is billed.');
    console.log('Review each payload before sending. Up to 20 requests per process, 5 per minute.');
    console.log('Open http://127.0.0.1:'+server.address().port+'/ (Ctrl+C to stop)');
  });
}catch(e){console.error(e.message);process.exitCode=1;}

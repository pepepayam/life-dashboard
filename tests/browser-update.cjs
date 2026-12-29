/* Real service worker update + encrypted data survival, synthetic profile only. */
const assert=require('node:assert/strict');
const {createPreview}=require('../tools/preview.cjs');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const version='qa-v25-accounting-reference', next='qa-v26-synthetic-only';
let release=false;
const server=createPreview({assetTransform:(name,bytes)=>{
  if(!release)return bytes;
  if(name==='sw.js')return bytes.toString().replace(version,next);
  if(name==='index.html')return bytes.toString().replace('نسخه ۲۵ | داشبورد زندگی','نسخه ۲۶ | داشبورد زندگی');
  if(name==='js/updates.js')return bytes.toString().replace("const version = '۲۵'","const version = '۲۶'");
  return bytes;
}});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await playwright[engine].launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  await context.route(url=>url.origin!==origin,r=>r.abort());
  const page=await context.newPage();
  await page.goto(origin);
  assert.equal(await page.title(),'نسخه ۲۵ | داشبورد زندگی');
  await page.getByRole('button',{name:/فقط همین دستگاه/}).click();
  await page.getByRole('heading',{name:'ساخت داشبورد جدید'}).waitFor();
  // Let the completed gate render focus the password field before filling both inputs.
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#gate input[placeholder="رمز عبور"]'));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-update-123!');
  await page.getByPlaceholder('تکرار رمز عبور',{exact:true}).fill('Synthetic-update-123!');
  assert.equal(await page.getByPlaceholder('رمز عبور',{exact:true}).inputValue(),'Synthetic-update-123!');
  assert.equal(await page.getByPlaceholder('تکرار رمز عبور',{exact:true}).inputValue(),'Synthetic-update-123!');
  await page.getByRole('button',{name:'ساخت',exact:true}).click();
  try{await page.locator('.balance-card').waitFor();}
  catch(e){throw Error('Synthetic initial setup failed: '+await page.locator('#gate .err').allTextContents()+'; '+e.message);}
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(async()=>{LD.db.put('transactions',{type:'expense',amount:654321,date:LD.todayISO(),note:'synthetic update'});await LD.checkpoint();await LD.save(true);});
  const other=await context.newPage(); await other.goto(origin);
  await other.getByRole('heading',{name:'ورود',exact:true}).waitFor();
  await other.waitForFunction(()=>!!navigator.serviceWorker.controller);
  release=true;
  await page.evaluate(()=>LD.updates.check(true));
  await page.locator('#update-notice').waitFor();
  assert.equal(await page.title(),'نسخه ۲۵ | داشبورد زندگی');
  assert.equal(await page.evaluate(()=>LD.db.list('transactions')[0].amount),654321);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  // A failed durable checkpoint must not activate or reload the waiting worker.
  await page.evaluate(()=>{window.syntheticOriginalCheckpoint=LD.checkpoint; LD.state.durable=-1;LD.checkpoint=async()=>{throw Error('synthetic checkpoint failure');};});
  await page.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await page.locator('#update-notice').filter({hasText:'synthetic checkpoint failure'}).waitFor();
  assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),true);
  assert.equal(await page.evaluate(()=>LD.db.list('transactions').length),1);
  await page.evaluate(async()=>{LD.checkpoint=window.syntheticOriginalCheckpoint;await LD.checkpoint();});
  // Even if the journal is durable, a verified independent backup is required.
  await page.evaluate(()=>{window.syntheticOriginalSafety=LD.backups.beforeUpdate;LD.backups.beforeUpdate=async()=>{throw Error('synthetic backup failure');};});
  await page.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await page.locator('#update-notice').filter({hasText:'synthetic backup failure'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'دانلود پشتیبان رمزدار',exact:true}).isVisible(),true);
  assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),true);
  await page.evaluate(()=>{LD.backups.beforeUpdate=window.syntheticOriginalSafety;});
  // A busy save or open form blocks upgrade; no auto-reload even when another tab exists.
  await page.evaluate(()=>{LD.state.saving=true;});
  await page.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await page.locator('#update-notice').filter({hasText:'همگام‌سازی'}).waitFor();
  await page.evaluate(()=>{LD.state.saving=false;});
  await page.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await page.getByRole('heading',{name:'ورود',exact:true}).waitFor();
  assert.equal(await page.title(),'نسخه ۲۶ | داشبورد زندگی');
  // The second tab is not reloaded automatically.
  await other.locator('#update-notice').waitFor();
  assert.equal(await other.getByRole('heading',{name:'ورود',exact:true}).isVisible(),true);
  assert.equal(await other.title(),'نسخه ۲۵ | داشبورد زندگی');
  await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-update-123!');
  await page.getByRole('button',{name:'باز کردن',exact:true}).click();
  await page.locator('.balance-card').waitFor();
  assert.equal(await page.evaluate(()=>LD.db.list('transactions')[0].amount),654321);
  assert.ok(await page.evaluate(async()=>(await LD.backups.list(LD.state.scope)).some(r=>r.kind==='manual'&&r.restoreReady)));
  assert.equal(await page.evaluate(async()=>{const ks=await caches.keys();return ks.includes('lifedashboard-/-'+ 'qa-v26-synthetic-only')&&!ks.includes('lifedashboard-/-qa-v25-accounting-reference');}),true);
  await new Promise(r=>{server.close(r);server.closeAllConnections();});
  await page.goto(origin+'/index.html');
  assert.equal(await page.title(),'نسخه ۲۶ | داشبورد زندگی');
  await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-update-123!');
  await page.getByRole('button',{name:'باز کردن',exact:true}).click();
  await page.locator('.balance-card').waitFor();
  assert.equal(await page.evaluate(()=>LD.db.list('transactions')[0].amount),654321);
  console.log(engine+' controlled update, checkpoint failure, busy sync, multiple tabs, encrypted data and offline restart passed');
 }finally{if(browser)await browser.close();if(server.listening)server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

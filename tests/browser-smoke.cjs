/* Optional real-browser smoke test. Run with Playwright and a Chromium binary.
   Only temporary localhost, an isolated profile and synthetic local data. */
const assert=require('node:assert/strict');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine),'unsupported browser engine');
const browserType=playwright[engine];
const {createPreview}=require('../tools/preview.cjs');
const {createAssistantHandler}=require('../tools/assistant-api.cjs');
const cloudCalls=[];
const server=createPreview({assistantHandler:createAssistantHandler({apiKey:'synthetic-server-key',fetchImpl:async(url,opts)=>{
  cloudCalls.push(JSON.parse(opts.body));
  return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'پاسخ ساختگی API'}]}]});
}})});
(async()=>{
  let browser;
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await browserType.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
    const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'allow'});
    await context.route(url=>url.origin!==origin,route=>route.abort());
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin);
    assert.equal(await page.title(),'نسخه ۲۶ | داشبورد زندگی');
    await page.getByRole('button',{name:/فقط همین دستگاه/}).click();
    await page.getByRole('heading',{name:'ساخت داشبورد جدید'}).waitFor();
    await page.waitForFunction(()=>document.activeElement===document.querySelector('#gate input[placeholder="رمز عبور"]'));
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-local-only-123!');
    await page.getByPlaceholder('تکرار رمز عبور',{exact:true}).fill('Synthetic-local-only-123!');
    await page.getByRole('button',{name:'ساخت',exact:true}).click();
    try{await page.locator('.balance-card').waitFor();}catch(e){throw Error('Initial setup: '+await page.locator('#gate .err').allTextContents()+'; '+errors.join('; ')+'; '+e.message);}
    assert.equal(await page.title(),'نسخه ۲۶ | داشبورد زندگی');
    assert.equal(await page.evaluate(()=>LD.state.backend),'local');
    assert.equal(await page.evaluate(()=>document.body.dataset.trial),'local');
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.getByRole('button',{name:'ثبت هزینه',exact:true}).click();
    await page.locator('[data-k="amount"] input').fill('۱۲۳abc');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.form-error').filter({hasText:'معتبر نیست'}).waitFor();
    await page.locator('[data-k="amount"] input').fill('۱۲۳۰۰۰');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.db.list('transactions').length),1);
    assert.equal(await page.evaluate(()=>LD.db.list('transactions')[0].amount),123000);
    await page.evaluate(()=>LD.checkpoint());
    // Real IndexedDB close (normal close does not send onclose). Credential key and
    // ciphertext must survive reconnect; then do another close immediately before checkpoint.
    assert.equal(await page.evaluate(async()=>{
      await LD.credentials.set('synthetic.recovery','fake-only-value');
      const old=await LD.idb.open();old.close();
      const value=await LD.credentials.get('synthetic.recovery');
      const reopened=LD.idb.db!==old;
      const second=LD.idb.db;second.close();
      await LD.checkpoint();
      const local=await LD.idb.get(LD.replicaKey(LD.state.scope));
      const decoded=await LD.crypto.decrypt(local.text,{session:LD.state.session});
      return reopened&&LD.idb.db!==second&&value==='fake-only-value'&&decoded.data.transactions[0].amount===123000&&!LD.state.cacheError;
    }),true,'closed IndexedDB reconnect preserves encrypted journal and credential key');
    // Real same-origin browser request against a fake upstream; no real API access.
    await page.locator('#nav .nav-link[data-nav="assistant"]').click();
    await page.getByRole('button',{name:/^وضعیت مالی/}).click();
    assert.match(await page.title(),/^نسخه ۲۶ \| داشبورد زندگی — /);
    const cloudQuestion=page.getByLabel('سؤال ابری',{exact:true});
    await cloudQuestion.fill('خلاصه را بررسی کن');
    await page.getByRole('button',{name:'پیش‌نمایش اطلاعات ارسالی',exact:true}).click();
    await page.locator('.pepe-payload').waitFor();
    assert.equal(cloudCalls.length,0,'preview must not contact API');
    await page.getByRole('button',{name:'انصراف',exact:true}).click();
    assert.equal(cloudCalls.length,0,'cancel must not contact API');
    await page.getByRole('button',{name:'پیش‌نمایش اطلاعات ارسالی',exact:true}).click();
    const shown=JSON.parse(await page.locator('.pepe-payload').textContent());
    assert.equal(shown.summary.numbers.expense,123000);
    await page.getByRole('button',{name:'تأیید و ارسال به OpenAI',exact:true}).click();
    await page.locator('.pepe-answer').filter({hasText:'پاسخ ساختگی API'}).waitFor();
    assert.equal(cloudCalls.length,1);
    assert.deepEqual(JSON.parse(cloudCalls[0].input),shown,'only reviewed payload sent');
    assert.equal(cloudCalls[0].store,false);
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('خلاصه را بررسی کن')||JSON.stringify(sessionStorage).includes('خلاصه را بررسی کن')),false);
    await page.locator('#nav .nav-link[data-nav="dashboard"]').click();
    console.log(engine+' explicit cloud consent and mocked upstream validated');
    console.log(engine+' local synthetic transaction saved; checking offline cache');
    const cached=await page.evaluate(async()=>{const c=await caches.open('lifedashboard-/-qa-v26-report-only');return !!(await c.match(location.origin+'/index.html'))&&!!(await c.match(location.origin+'/js/app.js'));});
    assert.equal(cached,true,'offline shell and app script are cached');
    // Stop the actual server, not just Playwright's network emulation (which
    // can bypass service workers in some engines). No HTTP response is possible.
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    const unreachable=await page.evaluate(async()=>{try{await fetch('/__qa-network-probe',{cache:'no-store'});return false;}catch{return true;}});
    assert.equal(unreachable,true,'server is actually unavailable');
    await page.goto(origin+'/index.html');
    console.log(engine+' offline navigation successful; checking unlock');
    assert.equal(await page.title(),'نسخه ۲۶ | داشبورد زندگی');
    await page.getByRole('heading',{name:'ورود',exact:true}).waitFor();
    await page.getByPlaceholder('رمز عبور',{exact:true}).fill('wrong-synthetic-pass');
    await page.getByRole('button',{name:'باز کردن',exact:true}).click();
    await page.locator('#gate .err').filter({hasText:'رمز عبور اشتباه'}).waitFor();
    await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-local-only-123!');
    await page.getByRole('button',{name:'باز کردن',exact:true}).click();
    await page.locator('.balance-card').waitFor();
    assert.equal(await page.evaluate(()=>LD.db.list('transactions').length),1);
    assert.equal(await page.evaluate(()=>LD.db.list('transactions')[0].amount),123000);
    assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true,'offline page controlled by service worker');
    console.log(engine+' encrypted data recovered while server is stopped');
    await page.setViewportSize({width:390,height:844});
    await page.locator('#bottombar').waitFor();
    await page.locator('.mobile-bars').first().waitFor();
    assert.equal(await page.locator('.desktop-bars').first().isVisible(),false);
    assert.equal(await page.locator('.mobile-business-links').isVisible(),true);
    const mobileChart=page.locator('.mobile-bars').first();
    const toggle=mobileChart.locator('.mobile-bar-toggle');
    await toggle.click();
    await mobileChart.locator('.mobile-bar-older').waitFor();
    assert.equal(await mobileChart.locator('.mobile-bar-group:visible').count(),12);
    await toggle.click();
    assert.equal(await mobileChart.locator('.mobile-bar-group:visible').count(),6);
    assert.equal(await page.locator('#bottombar .fab').evaluate(e=>e.getBoundingClientRect().height>=44),true);
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="reports"]').click();
    await page.getByRole('combobox',{name:'انتخاب گزارش'}).waitFor();
    await page.getByRole('combobox',{name:'بازه گزارش'}).selectOption('custom');
    const date=await page.evaluate(()=>LD.J.fmt(LD.db.list('transactions')[0].date));
    await page.getByLabel('از تاریخ',{exact:true}).fill(date);
    await page.getByLabel('از تاریخ',{exact:true}).press('Tab');
    await page.getByLabel('تا تاریخ',{exact:true}).fill(date);
    await page.getByLabel('تا تاریخ',{exact:true}).press('Tab');
    await page.locator('.paper .kpis').waitFor();
    assert.match(await page.locator('.paper .kpis').innerText(),/۱۲۳[,٬]۰۰۰/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'overflow at '+width);
    }
    // Phase 7: open and use the assistant with the server still stopped.
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="assistant"]').click();
    const question=page.getByLabel('سؤال از دستیار',{exact:true});
    await question.waitFor();
    const before=await page.evaluate(()=>JSON.stringify(LD.state.data));
    await question.fill('وضعیت مالی من');
    await page.getByRole('button',{name:'بررسی',exact:true}).click();
    await page.locator('.pepe-result .pepe-metrics').waitFor();
    assert.match(await page.locator('.pepe-result').innerText(),/۱۲۳[,٬]۰۰۰/);
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'assistant overflow at '+width);
    }
    await question.fill('تراکنش حذف کن');
    await page.getByRole('button',{name:'بررسی',exact:true}).click();
    assert.match(await page.locator('.pepe-result').innerText(),/فقط خواندنی/);
    assert.equal(await page.evaluate(()=>JSON.stringify(LD.state.data)),before,'assistant must not mutate real state');
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('تراکنش حذف کن')||JSON.stringify(sessionStorage).includes('تراکنش حذف کن')),false);
    await page.getByRole('button',{name:'پاک کردن',exact:true}).click();
    assert.equal(await question.inputValue(),'');
    console.log(engine+' assistant read-only analysis successful offline');
    // Global search must work on mobile after actual network shutdown.
    await page.locator('.top-search').click();
    const search=page.getByRole('searchbox',{name:'جستجوی همه اطلاعات'});
    await search.waitFor();
    const dataBefore=await page.evaluate(()=>JSON.stringify(LD.state.data));
    await search.fill('۱۲۳٬۰۰۰ تومان');
    await page.locator('.search-result').filter({hasText:'۱۲۳,۰۰۰'}).waitFor();
    await page.getByRole('combobox',{name:'نوع اطلاعات'}).selectOption('people');
    await page.getByText('موردی پیدا نشد.',{exact:false}).waitFor();
    await page.getByRole('combobox',{name:'نوع اطلاعات'}).selectOption('transactions');
    await page.locator('.search-result').click();
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('[data-k="amount"] input').inputValue().then(v=>v.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,٬]/g,'')), '123000');
    await page.getByRole('button',{name:'بستن',exact:true}).click();
    await page.locator('.search-result').waitFor();
    assert.equal(await page.evaluate(()=>JSON.stringify(LD.state.data)),dataBefore,'search and opening must not mutate records');
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('۱۲۳٬۰۰۰ تومان')||JSON.stringify(sessionStorage).includes('۱۲۳٬۰۰۰ تومان')||location.href.includes(encodeURIComponent('۱۲۳٬۰۰۰ تومان'))),false);
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'search overflow at '+width);
    }
    await page.getByRole('button',{name:'پاک کردن',exact:true}).click();
    assert.equal(await search.inputValue(),'');
    console.log(engine+' global offline search, filter, direct record, privacy and mobile widths validated');
    // Create a seasonal coldstore contract through the existing offline form.
    const pid=await page.evaluate(()=>LD.db.put('people',{name:'مشتری دوره‌ای ساختگی',role:'customer',code:'999'}));
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="coldstore"]').click();
    await page.getByRole('button',{name:'موجودی فعلی',exact:true}).click();
    const fld=k=>page.locator('[data-k="'+k+'"]');
    // Configure synthetic annual rates through the private settings form while offline.
    await page.getByRole('button',{name:'تعرفه‌های سالانه',exact:true}).click();
    await page.getByRole('button',{name:/افزودن فصل/}).click();
    await fld('year').locator('input').fill('۱۴۰۴');
    await fld('grade1').locator('input').fill('۸۰۰۰');
    await fld('grade2').locator('input').fill('۴۰۰۰');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    await page.getByRole('button',{name:/ورود محموله/}).click();
    await fld('personId').locator('select').selectOption(pid);
    await fld('product').locator('input').fill('سیب آزمایشی');
    assert.equal(await fld('weightKg').isVisible(),false);
    await page.getByRole('button',{name:'مرحله بعد',exact:true}).click();
    await fld('weightKg').waitFor();
    await fld('weightKg').locator('input').fill('۱۰۰');
    await fld('cartons').locator('input').fill('۱۰');
    await fld('inDate').locator('input').fill('۱۴۰۴/۱۲/۲۰');
    await fld('outDate').locator('input').fill('۱۴۰۵/۰۱/۰۳');
    await page.getByRole('button',{name:'مرحله قبل',exact:true}).click();
    await fld('product').waitFor();assert.equal(await fld('product').locator('input').inputValue(),'سیب آزمایشی');
    await page.getByRole('button',{name:'مرحله بعد',exact:true}).click();
    await fld('weightKg').waitFor();
    assert.equal(await fld('weightKg').locator('input').inputValue(),'۱۰۰');
    await page.getByRole('button',{name:'مرحله بعد',exact:true}).click();
    await fld('billing').waitFor();
    await fld('billing').locator('select').selectOption('seasonal');
    await fld('basis').locator('select').selectOption('kg');
    const grade1=page.getByRole('button',{name:/سیب درجه ۱ —/});
    const grade2=page.getByRole('button',{name:/سیب درجه ۲ —/});
    await grade2.click();
    await page.waitForFunction(()=>LD.strictNum(document.querySelector('[data-k="seasonRate"] input').value)===4000);
    await grade1.click();
    await page.waitForFunction(()=>LD.strictNum(document.querySelector('[data-k="seasonRate"] input').value)===8000);
    assert.equal(await fld('seasonDailyRate').locator('input').inputValue(),'');
    await fld('seasonDailyRate').locator('input').fill('۵۰');
    await page.locator('.modal .hint-box').filter({hasText:'۸۱۵,۰۰۰'}).waitFor();
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.fin.lotFee(LD.db.list('csLots')[0],'2026-12-26').fee),815000);
    assert.equal(await page.evaluate(()=>LD.db.list('csLots')[0].appleGrade),'grade1');
    await page.getByRole('button',{name:'تعرفه‌های سالانه',exact:true}).click();
    await fld('grade1').locator('input').fill('۹۰۰۰');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.db.list('csLots')[0].seasonRate),8000);
    await page.getByRole('button',{name:'همه محموله‌ها',exact:true}).click();
    await page.getByText('کرایه دوره: ۸۰۰,۰۰۰ تومان؛ ۳ روز اضافه: ۱۵,۰۰۰ تومان؛ جمع: ۸۱۵,۰۰۰ تومان',{exact:true}).waitFor();
    await page.evaluate(()=>LD.checkpoint());
    console.log(engine+' seasonal tariff form, Nowruz split, exact daily fee and offline save validated');
    // Collection card, same-contract receipt allocation, and full-payment closure offline.
    await page.locator('.collection-alerts .collection-row').filter({hasText:'مشتری دوره‌ای ساختگی'}).waitFor();
    await page.locator('.collection-alerts').getByRole('button',{name:'ثبت دریافت',exact:true}).click();
    await page.getByRole('button',{name:'نمای همه فیلدها',exact:true}).click();
    assert.equal(await fld('csContractKey').locator('select').inputValue(),await page.evaluate(()=>LD.fin.coldstoreCollection()[0].key));
    await fld('amount').locator('input').fill('۸۱۴۹۹۹');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.fin.coldstoreCollection()[0].balance),1);
    await page.locator('.collection-alerts').getByRole('button',{name:'ثبت دریافت',exact:true}).click();
    await page.getByRole('button',{name:'نمای همه فیلدها',exact:true}).click();
    assert.equal(await fld('amount').locator('input').inputValue(),'۱');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    await page.locator('.collection-alerts').getByText('موردی برای پیگیری دریافت ثبت نشده است.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>LD.fin.coldstoreCollection()[0].alert),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    console.log(engine+' coldstore full payment alert and allocation validated offline');
    // Mobile café: switch staged/all view without losing values, save in offline mode.
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="cafe"]').click();
    await page.getByRole('button',{name:/فروش امروز/}).click();
    await fld('cash').locator('input').fill('۱۲۵۰۰');
    await fld('card').locator('input').fill('۳۷۵۰۰');
    assert.equal(await fld('note').isVisible(),false);
    await page.getByRole('button',{name:'نمای همه فیلدها',exact:true}).click();
    await fld('note').waitFor();assert.equal(await fld('cash').locator('input').inputValue(),'۱۲۵۰۰');
    await fld('note').locator('input').fill('تست آفلاین موبایل');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.fin.saleTotal(LD.db.list('cafeSales')[0])),50000);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    console.log(engine+' mobile chart values, touch targets, staged coldstore and cafe forms validated');



    // Two independent synthetic warehouse exports: upload through the actual offline file chooser.
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="coldstore"]').click();
    const xml=card=>{
      const head=card?['موجودی جعبه','وزن موجودی','پارتیشن','تعداد جعبه','وزن خالص','پربار','خالی بار','شماره قرارداد','تاریخ','کالا','مشتری','نوع','شماره مدرک']:['هزینه پربار','هزینه خالی بار','سالن','تعداد سبد','پارتیشن','وزن خالص','پربار','خالی بار','راننده','ماشین','قرارداد','تاریخ','کالا','مشتری','نوع','مدرک'];
      const a=card?[10,100,'1',10,100,0,0,'1234','1404/07/01','انگور','مشتری وارداتی ساختگی','ورود','1']:[0,0,'سالن آزمایشی',10,'1',100,0,0,'ناشناس','0','1234','1404/07/01','انگور','مشتری وارداتی ساختگی','ورود','1'];
      const b=card?[4,40,'1',6,60,0,0,'1234','1404/08/01','انگور','مشتری وارداتی ساختگی','خروج','2']:[0,0,'سالن آزمایشی',6,'1',60,0,0,'ناشناس','0','1234','1404/08/01','انگور','مشتری وارداتی ساختگی','خروج','2'];
      const foot=card?[4,40,'جمع کل','']:[4,'مانده به جعبه',40,'مانده به کیلوگرم',6,'جمع جعبه خروجی',60,'جمع خروجی کیلوگرم',10,'جمع جعبه ورودی',100,'جمع ورودی کیلوگرم'];
      return '<Workbook>تاریخ تهیه : 1404/09/10'+[[card?'گزارش کاردکس مقداری انبار':'گزارش لیست مدارک انبار'],head,a,b,foot].map(r=>'<Row>'+r.map(v=>'<Cell><Data>'+v+'</Data></Cell>').join('')+'</Row>').join('')+'</Workbook>';
    };
    const upload=async()=>{
      const chooser=page.waitForEvent('filechooser');
      await page.getByRole('button',{name:/ورود آمار نرم‌افزار سردخانه/}).click();
      await (await chooser).setFiles([true,false].map((card,i)=>({name:'warehouse-'+i+'.xls',mimeType:'application/xml',buffer:Buffer.from(xml(card))})));
      await page.getByText(/دو گزارش با هم تطبیق داده شدند/).waitFor();
      await page.getByRole('button',{name:'ورود آمار',exact:true}).click();
      await page.locator('.modal-back').waitFor({state:'detached'});
    };
    await upload();
    assert.equal(await page.evaluate(()=>LD.db.list('csLots').filter(l=>l.code==='1234').length),1);
    assert.equal(await page.evaluate(()=>LD.fin.coldstoreCollection().find(g=>g.code==='1234').ratio),.6);
    await page.locator('.collection-alerts .collection-row').filter({hasText:'مشتری وارداتی ساختگی'}).waitFor();
    await upload();
    assert.equal(await page.evaluate(()=>LD.db.list('csLots').filter(l=>l.code==='1234').length),1);
    // Legacy rated record: the report changes physical quantities only.
    const oldFinancial=await page.evaluate(()=>{
      const l=LD.db.list('csLots').find(l=>l.code==='1234');
      LD.db.put('csLots',{id:l.id,stockOnly:false,weightKg:100,cartons:10,rate:123});
      return {fee:LD.fin.lotFee(LD.db.get('csLots',l.id)).fee,transactions:JSON.stringify(LD.db.list('transactions'))};
    });
    await upload();
    const result=await page.evaluate(()=>{
      const l=LD.db.list('csLots').find(l=>l.code==='1234'),g=LD.fin.coldstoreCollection().find(g=>g.code==='1234');
      return {weight:l.weightKg,physical:LD.fin.activeLots().find(x=>x.id===l.id).weightKg,fee:LD.fin.lotFee(l).fee,transactions:JSON.stringify(LD.db.list('transactions')),alert:g.alert,ratio:g.ratio,needsFee:g.needsFee};
    });
    assert.deepEqual(result,{weight:100,physical:40,fee:oldFinancial.fee,transactions:oldFinancial.transactions,alert:true,ratio:.6,needsFee:true});
    await page.getByText('موجودی گزارش؛ تطبیق مالی',{exact:true}).waitFor();
    await page.getByRole('row').filter({hasText:'موجودی گزارش؛ تطبیق مالی'}).first().click();
    // The warehouse record remains read-only; the financial form uses the original record.
    await page.getByRole('button',{name:'مشاهده / ویرایش اطلاعات مالی'}).waitFor();
    await page.getByRole('button',{name:'مشاهده / ویرایش اطلاعات مالی'}).click();
    await page.locator('.modal-back').waitFor();
    await page.getByRole('button',{name:'انصراف',exact:true}).click();
    // The global review bell works offline on mobile and counts contracts, not reasons.
    const bell=page.locator('#review-notification');
    await bell.waitFor();
    const reviewCount=await page.evaluate(()=>LD.fin.coldstoreReviewItems().length);
    assert.ok(reviewCount>0);
    assert.equal(await bell.locator('.review-count').textContent(),await page.evaluate(()=>LD.faNum(LD.fin.coldstoreReviewItems().length+LD.coldstoreUI.reviewCount())));
    await bell.click();
    await page.getByRole('heading',{name:'نیازمند رسیدگی',exact:true}).waitFor();
    const item=page.locator('.review-item').filter({hasText:'مشتری وارداتی ساختگی'});
    await item.waitFor();
    await item.getByRole('button',{name:'تأیید رسیدگی',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'تأیید رسیدگی',exact:true}).click();
    await expectReviewNoMismatch();
    async function expectReviewNoMismatch(){
      await page.waitForFunction(()=>!LD.fin.coldstoreReviewItems().find(x=>x.code==='1234').reasons.some(r=>r.type==='warehouse'));
      assert.equal(await item.getByRole('button',{name:'تأیید رسیدگی',exact:true}).count(),0);
    }
    await item.getByRole('button',{name:'تطبیق مبلغ کامل',exact:true}).click();
    await page.locator('[data-k="amount"] input').fill('1000');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await item.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.fin.coldstoreCollection().find(g=>g.code==='1234').alert),true);
    assert.equal(await page.evaluate(()=>LD.db.list('csLots').find(l=>l.code==='1234').weightKg),100);
    await page.getByRole('button',{name:'بازگشت به سردخانه',exact:true}).click();
    const badChooser=page.waitForEvent('filechooser');
    await page.getByRole('button',{name:/ورود آمار نرم‌افزار سردخانه/}).click();
    await (await badChooser).setFiles({name:'invalid.xls',mimeType:'application/xml',buffer:Buffer.from('<bad/>')});
    await page.waitForFunction(()=>!!LD.state.data.settings.csWarehouseImportIssue);
    await bell.click();
    await page.getByText('آخرین ورود ناموفق گزارش انبار',{exact:true}).waitFor();
    await page.getByRole('button',{name:'بازگشت به سردخانه',exact:true}).click();
    await upload();
    assert.equal(await page.evaluate(()=>LD.state.data.settings.csWarehouseImportIssue),null);
    await bell.click();
    await page.getByRole('heading',{name:'نیازمند رسیدگی',exact:true}).waitFor();
    assert.equal(await page.getByText('آخرین ورود ناموفق گزارش انبار',{exact:true}).count(),0);
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.equal(await bell.isVisible(),true);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'review page horizontal overflow at '+width);
    }
    await page.getByRole('button',{name:'بازگشت به سردخانه',exact:true}).click();
    await page.getByRole('button',{name:'صورت‌حساب قراردادها',exact:true}).click();
    await page.getByRole('searchbox',{name:'جستجوی قرارداد'}).fill('۱۲۳۴');
    await page.getByRole('row').filter({hasText:'مشتری وارداتی ساختگی'}).click();
    await page.getByRole('dialog').getByText('حق‌الحفاظ کامل',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>LD.fin.contractAccounts().find(g=>g.code==='1234').accountBalance),1000);
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'contract page horizontal overflow at '+width);
    }
    await page.getByRole('dialog').getByRole('button',{name:'بستن'}).click();
    // A synthetic accounting snapshot remains separate from the wallet ledger.
    await page.evaluate(()=>{
      const groups=LD.fin.coldstoreCollection(),g=groups.find(x=>x.code==='1234'),before=JSON.stringify(LD.db.list('transactions'));
      LD.coldstoreImport.saveAccountingSnapshot({version:1,year:g.year,stockDate:LD.todayISO(),receiptDate:LD.todayISO(),receiptFrom:LD.todayISO(),sourceReceipts:[],pending:[],rows:[{code:'1234',name:'مشتری وارداتی ساختگی',product:'سیب',grade:'درجه ۱',parts:['1'],initial:100,released:60,remaining:40,ratio:.6,fee:5000,paid:2000,balance:3000,overpaid:0,alert:true,receipts:[]}]});
      if(before!==JSON.stringify(LD.db.list('transactions')))throw Error('ledger changed');
      LD.router.refresh();
    });
    await page.getByRole('button',{name:'مطالبات حسابداری',exact:true}).click();
    await page.getByRole('searchbox',{name:'جستجوی قراردادهای حسابداری'}).fill('۱۲۳۴');
    const urgentCode=page.locator('.urgent-contract-code');
    assert.equal(await urgentCode.count(),1);
    assert.equal(await urgentCode.textContent(),'۱۲۳۴');
    assert.ok(await urgentCode.evaluate(el=>{const [r,g,b]=getComputedStyle(el).color.match(/\d+/g).map(Number);return r>g&&r>b;}));
    await page.getByRole('row').filter({hasText:'مشتری وارداتی ساختگی'}).click();
    await page.getByRole('dialog').getByText('مانده مطالبه',{exact:true}).waitFor();
    await page.getByRole('dialog').getByRole('button',{name:'بستن'}).click();
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'accounting snapshot horizontal overflow at '+width);
    }
    // New code-based management view (v21), preserving older report as reference.
    await page.getByRole('button',{name:'کدهای محصول',exact:true}).click();
    await page.getByLabel('فصل کاری سردخانه').selectOption(String(await page.evaluate(()=>LD.state.data.settings.csAccountingSnapshot.year)));
    await page.getByRole('searchbox',{name:'جستجوی کد محصول'}).fill('مشتری وارداتی ساختگی');
    await page.getByRole('row').filter({hasText:'مشتری وارداتی ساختگی'}).click();
    await page.getByRole('dialog').getByText('حق‌الحفاظ قبل از تخفیف',{exact:true}).waitFor();
    await page.getByRole('dialog').getByRole('button',{name:'بستن'}).click();
    await bell.click();
    await page.getByRole('row').filter({hasText:'مشتری وارداتی ساختگی'}).getByRole('button',{name:'اصلاح تعداد جعبه',exact:true}).click();
    await page.getByRole('dialog').getByRole('heading',{name:/اصلاح تعداد جعبه کد محصول/}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.closest('.modal'));
    await fld('boxIn').locator('input').fill('۱۰');
    await fld('boxOut').locator('input').fill('۶');
    await fld('note').locator('textarea').fill('رسید ساختگی');
    await page.getByRole('dialog').getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.coldstore.accounts(LD.state.data.settings.csAccountingSnapshot.year).rows.find(r=>r.code==='1').boxLeft),4);
    await page.getByRole('button',{name:'بازگشت به سردخانه',exact:true}).click();
    await page.getByRole('button',{name:'رزرو ظرفیت',exact:true}).click();
    await page.getByLabel('فصل کاری سردخانه').selectOption(String(await page.evaluate(()=>LD.coldstore.currentYear())));
    await page.getByRole('button',{name:'+ پیش‌قرارداد',exact:true}).click();
    await page.getByRole('dialog').getByRole('heading',{name:'پیش‌قرارداد و رزرو ظرفیت'}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.closest('.modal'));
    await fld('personId').locator('select').selectOption(pid);
    await fld('reservedKg').locator('input').fill('۱۰۰۰۰۰');
    await fld('codes').locator('input').fill('۹۹، ۹۸');
    await fld('year').locator('input').fill(String(await page.evaluate(()=>LD.coldstore.currentYear())));
    await fld('date').locator('input').fill(await page.evaluate(()=>LD.J.fmt(LD.todayISO())));
    await fld('status').locator('select').selectOption('open');
    assert.equal(await fld('personId').locator('select').inputValue(),pid);
    assert.equal(await fld('reservedKg').locator('input').inputValue(),'۱۰۰۰۰۰');
    assert.equal(await fld('codes').locator('input').inputValue(),'۹۹، ۹۸');
    await page.getByRole('dialog').getByRole('button',{name:'ذخیره',exact:true}).click();
    try{await page.locator('.modal-back').waitFor({state:'detached'});}catch(e){throw Error('Reservation form errors: '+await page.locator('.form-error,.toast').allTextContents()+'; '+errors.join('; ')+'; '+e.message);}
    assert.equal(await page.evaluate(()=>LD.coldstore.reservations(LD.coldstore.currentYear())[0].originalKg),100000);
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'reservation horizontal overflow at '+width);
    }
    await page.getByRole('button',{name:'کدهای محصول',exact:true}).click();
    await page.getByRole('searchbox',{name:'جستجوی کد محصول'}).fill('۹۹');
    const beforeEditor=await page.evaluate(()=>JSON.stringify({lots:LD.state.data.csLots,transactions:LD.state.data.transactions,snapshot:LD.state.data.settings.csAccountingSnapshot}));
    await page.getByRole('button',{name:'ویرایش کد محصول ۹۹',exact:true}).click();
    await page.getByRole('dialog').getByRole('heading',{name:/ویرایش کد محصول ۹۹/}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.closest('.modal'));
    await fld('label').locator('input').fill('باغ آزمایشی شمالی');
    await fld('note').locator('textarea').fill('یادداشت آزمایشی کد');
    await page.getByRole('dialog').getByRole('button',{name:'ذخیره',exact:true}).click();
    try{await page.locator('.modal-back').waitFor({state:'detached'});}catch(e){throw Error('Product code form: '+await page.locator('.form-error').allTextContents()+'; '+e.message);}
    assert.equal(await page.evaluate(()=>LD.coldstore.accounts(LD.coldstore.currentYear()).rows.find(r=>r.code==='99').profile.note),'یادداشت آزمایشی کد');
    assert.equal(await page.evaluate(()=>JSON.stringify({lots:LD.state.data.csLots,transactions:LD.state.data.transactions,snapshot:LD.state.data.settings.csAccountingSnapshot})),beforeEditor);
    await page.getByRole('searchbox',{name:'جستجوی کد محصول'}).fill('باغ آزمایشی شمالی');
    await page.getByRole('button',{name:'ویرایش کد محصول ۹۹',exact:true}).waitFor();
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'code editor horizontal overflow at '+width);
    }
    // Review inbox: fresh isolated synthetic records; no production data.
    const beforeReview=await page.evaluate(()=>{
      LD.todayISO=()=> '2026-12-26';
      const d=LD.state.data, C=LD.coldstore, name='باغدار بایگانی ساختگی', personId='qa-review-archive';
      d.people.push({id:personId,name,role:'customer'});
      const rows=['701','702'].map((partition,i)=>({contract:String(9870+i),partition,name,product:'سیب',kgIn:100,kgOut:60,kgLeft:40,boxIn:10,boxOut:6,boxLeft:4,
        movements:[{id:'in'+i,type:'ورود',date:'2026-10-01',kg:100,box:10},{id:'out'+i,type:'خروج',date:'2026-10-02',kg:60,box:6}]}));
      const options={unit:'toman',partition:'yes',grade1:100,grade2:50,grape:100,dateRate:25,generic:'grade1',early:'yes'};
      d.settings.csAccountingSnapshot={year:1405,stockDate:'2026-10-03',receiptDate:'2026-10-03',receiptFrom:'2026-09-01',options,rows:[],pending:[],sourceReceipts:[],productCodes:C.reconcileCodes({rows},{rows:[]},options,1405)};
      d.csLots.push(...rows.map((r,i)=>({id:'qa-review-lot'+i,personId,code:r.contract,partition:r.partition,product:r.product,inDate:'2026-10-01',reportDate:'2026-10-02',importSeason:1405,
        stockOnly:true,importKey:r.contract+'/'+r.partition,weightKg:40,inKg:100,cartons:4,inCartons:10,rate:0,billing:'monthly',basis:'kg',importMovements:r.movements})));
      d.settings.csWarehouseImportIssue={date:'2026-10-04',message:'خطای باز ساختگی'};
      LD.router.go('coldstore-review');
      return JSON.stringify([d.csLots,d.transactions,d.settings.csAccountingSnapshot]);
    });
    await page.getByRole('button',{name:/سوابق تطبیق‌یافته \(/}).click();
    const duplicate=page.locator('.review-item').filter({hasText:'باغدار بایگانی ساختگی'});
    assert.equal(await duplicate.count(),2);
    await page.getByRole('button',{name:'بایگانی همه موارد تطبیق‌یافته',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'بایگانی همه',exact:true}).click();
    await page.getByRole('button',{name:/^بایگانی \(/}).click();
    assert.equal(await duplicate.count(),2);
    await duplicate.first().getByRole('button',{name:'بازگرداندن به سوابق تطبیق‌یافته'}).click();
    assert.equal(await duplicate.count(),1);
    await page.getByRole('button',{name:/^باز \(/}).click();
    const importWarning=page.locator('.review-item').filter({hasText:'خطای باز ساختگی'});
    await importWarning.getByRole('button',{name:'مشاهده شد (باز بماند)'}).click();
    assert.match(await importWarning.innerText(),/مشاهده‌شده؛ باز/);
    assert.equal(await page.evaluate(()=>JSON.stringify([LD.state.data.csLots,LD.state.data.transactions,LD.state.data.settings.csAccountingSnapshot])),beforeReview);
    assert.equal(await page.evaluate(()=>LD.coldstore.accounts(1405).rows.filter(r=>['701','702'].includes(r.code)&&r.alert).length),2);
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'review inbox horizontal overflow at '+width);
    }
    // A rated imported legacy entry is not falsely marked reconciled or paid.
    await page.evaluate(()=>{LD.state.data.csLots.find(l=>l.id==='qa-review-lot0').stockOnly=false;LD.router.refresh();});
    await page.getByRole('button',{name:/^دفتر قدیمی دارای مرجع \(/}).click();
    const legacyReference=page.locator('.review-item').filter({hasText:'باغدار بایگانی ساختگی'});
    assert.equal(await legacyReference.count(),1);
    assert.equal(await legacyReference.getByRole('button',{name:'صورت‌حساب دفتر قدیمی',exact:true}).count(),1);
    assert.equal(await legacyReference.getByRole('button',{name:/بایگانی/}).count(),0);
    assert.equal(await page.evaluate(()=>LD.coldstore.accounts(1405).rows.filter(r=>['701','702'].includes(r.code)&&r.alert).length),2);
    const beforeSwitch=await page.evaluate(()=>JSON.stringify([LD.state.data.csLots,LD.state.data.transactions,LD.state.data.settings.csAccountingSnapshot,LD.state.data.settings.csWarehouseImportIssue]));
    await page.getByRole('button',{name:'غیرفعال‌کردن دفتر قدیمی',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'مدیریت مرجع اطلاعات',exact:true}).click();
    await page.getByRole('button',{name:/^منبع غیرفعال \(/}).click();
    assert.equal(await page.locator('.review-item').filter({hasText:'باغدار بایگانی ساختگی'}).count(),2);
    assert.equal(await page.locator('.review-item').filter({hasText:'خطای باز ساختگی'}).count(),1);
    assert.equal(await page.evaluate(()=>LD.coldstore.accounts(1405).rows.filter(r=>['701','702'].includes(r.code)&&r.alert).length),2);
    await page.getByRole('button',{name:'بازگشت به سردخانه',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'همه محموله‌ها',exact:true}).count(),0);
    await page.getByRole('button',{name:'مدیریت منبع اطلاعات',exact:true}).click();
    await page.getByRole('button',{name:'بازگرداندن دفتر قدیمی',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'مدیریت مرجع اطلاعات',exact:true}).click();
    assert.equal(await page.evaluate(()=>!!LD.coldstore.sourceMode()),false);
    assert.equal(await page.evaluate(()=>JSON.stringify([LD.state.data.csLots,LD.state.data.transactions,LD.state.data.settings.csAccountingSnapshot,LD.state.data.settings.csWarehouseImportIssue])),beforeSwitch);
    console.log(engine+' reversible report-only source switch and unchanged financial data validated offline');
    console.log(engine+' dedicated code editor, saved metadata, search and unmodified source records validated offline');
    console.log(engine+' new product-code views and capacity reservation form validated offline');
    console.log(engine+' independent accounting snapshot and search validated offline');
    console.log(engine+' contract statement, Persian search and verified fee validated offline');
    console.log(engine+' review notification, resolution, search route and failed import validated offline');
    console.log(engine+' rated contract physical reconciliation and financial preservation validated offline');
    console.log(engine+' dual warehouse import, preview, dedupe and 60% alert validated offline');
    assert.equal(errors.length,0,errors.join('\n'));
    console.log(engine+' browser smoke passed (desktop, mobile widths, form, report, offline; synthetic only).');
    await context.close();
  } finally {if(browser)await browser.close();if(server.listening)server.close();}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});

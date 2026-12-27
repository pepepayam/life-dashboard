/* Optional real-browser smoke test. Run with Playwright and a Chromium binary.
   Only temporary localhost, an isolated profile and synthetic local data. */
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'), file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
  let browser;
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
    const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin);
    await page.getByRole('button',{name:/فقط همین دستگاه/}).click();
    await page.getByRole('heading',{name:'ساخت داشبورد جدید'}).waitFor();
    await page.getByPlaceholder('رمز عبور',{exact:true}).fill('Synthetic-local-only-123!');
    await page.getByPlaceholder('تکرار رمز عبور',{exact:true}).fill('Synthetic-local-only-123!');
    await page.getByRole('button',{name:'ساخت',exact:true}).click();
    await page.locator('.balance-card').waitFor();
    assert.equal(await page.evaluate(()=>LD.state.backend),'local');
    await page.getByRole('button',{name:'ثبت هزینه',exact:true}).click();
    await page.locator('[data-k="amount"] input').fill('۱۲۳abc');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.form-error').filter({hasText:'معتبر نیست'}).waitFor();
    await page.locator('[data-k="amount"] input').fill('۱۲۳۰۰۰');
    await page.getByRole('button',{name:'ذخیره',exact:true}).click();
    await page.locator('.modal-back').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>LD.db.list('transactions').length),1);
    await page.setViewportSize({width:390,height:844});
    await page.locator('#bottombar').waitFor();
    await page.getByRole('button',{name:'بیشتر',exact:true}).click();
    await page.locator('#nav .nav-link[data-nav="reports"]').click();
    await page.getByRole('combobox',{name:'انتخاب گزارش'}).waitFor();
    await page.getByRole('combobox',{name:'بازه گزارش'}).selectOption('custom');
    await page.getByLabel('از تاریخ',{exact:true}).fill('۱۴۰۵/۰۱/۰۱');
    await page.getByLabel('از تاریخ',{exact:true}).press('Tab');
    await page.getByLabel('تا تاریخ',{exact:true}).fill('۱۴۰۵/۱۲/۲۹');
    await page.getByLabel('تا تاریخ',{exact:true}).press('Tab');
    await page.locator('.paper .kpis').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.equal(errors.length,0,errors.join('\n'));
    console.log('Browser smoke passed (desktop, mobile, form, report; synthetic only).');
    await context.close();
  } finally {if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});

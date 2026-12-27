/* Assistant route: all user questions and answers are held only in the active DOM. */
'use strict';
LD.pages.assistant = {
  title:'دستیار Pepe AI',
  render(el){
    const h=LD.h,ui=LD.ui,A=LD.assistant;
    const d=LD.state.data;
    const units=[['all','همه واحدها'],...d.units.map(u=>[u.id,u.name])];
    const scope=h('select',{'aria-label':'واحد تحلیل'},units.map(([k,name])=>h('option',{value:k},name)));
    const period=h('select',{'aria-label':'بازه تحلیل'},[['month','این ماه تا امروز'],['prev','ماه قبل'],['year','امسال تا امروز'],['30','۳۰ روز اخیر'],['all','کل اطلاعات تا امروز']].map(([k,name])=>h('option',{value:k},name)));
    const input=h('input.pepe-question',{type:'text',maxLength:240,autocomplete:'off','aria-label':'سؤال از دستیار',placeholder:'مثلاً فروش کافه ماه قبل چقدر بود؟'});
    const output=h('section.pepe-result',{'aria-live':'polite','aria-atomic':'true'});
    const opts=()=>({unitId:scope.value||'all',period:period.value||'month'});
    const display=x=>x.value==null?'—':x.kind==='money'?LD.money(x.value)+' تومان':x.kind==='percent'?LD.pct(x.value):x.kind==='number'?LD.fmt(x.value,2):String(x.value);
    let activeRequest=null;
    const resetResult=()=>{if(activeRequest)activeRequest.abort();activeRequest=null;output.replaceChildren();};
    const clear=()=>{resetResult();input.value='';};
    const cloudEnabled=document.body.dataset.assistantCloud==='enabled'&&location.hostname==='127.0.0.1'&&location.protocol==='http:';
    function cloudPanel(r,options){
      const generation=LD.state.generation;
      const q=h('textarea',{rows:3,maxLength:500,autocomplete:'off','aria-label':'سؤال ابری',placeholder:'مثلاً از روی این خلاصه چه نکته‌ای برای بررسی بیشتر می‌بینی؟'});
      const review=h('div.pepe-cloud-review'),response=h('div.pepe-cloud-response',{'aria-live':'polite'});
      let prepared=null;
      const invalidate=()=>{if(activeRequest)activeRequest.abort();activeRequest=null;prepared=null;review.replaceChildren();response.replaceChildren();};
      q.addEventListener('input',invalidate);
      const prepare=()=>{
        invalidate();
        try{
          const question=q.value.trim();
          const summary=LD.assistantCloud.makeSummary(r,options.period||'month');
          const body={question,summary};
          if(!LD.assistantCloud.validate(body))throw Error('سؤال کوتاه و بدون رمز، توکن، شماره یا اطلاعات شناسایی وارد کنید.');
          prepared=JSON.stringify(body);
          const exact=prepared;
          const sendBtn=h('button.btn.primary',{type:'button',onclick:async()=>{
            if(prepared!==exact||!review.isConnected||!LD.state.session||LD.state.restoring||LD.state.generation!==generation){
              invalidate();response.replaceChildren(h('p.err','خلاصه تغییر کرده است؛ تحلیل محلی را دوباره اجرا کنید.'));return;
            }
            prepared=null;sendBtn.disabled=true;
            if(activeRequest)activeRequest.abort();
            const controller=new AbortController();activeRequest=controller;
            response.replaceChildren(h('p.muted','در حال دریافت پاسخ…'));
            try{
              const res=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json','X-Pepe-Consent':'reviewed'},body:exact,cache:'no-store',signal:controller.signal,credentials:'same-origin'});
              const json=await res.json();
              if(controller.signal.aborted||!response.isConnected)return;
              if(!res.ok||typeof json.answer!=='string')throw Error(typeof json.error==='string'?json.error:'پاسخ معتبر نیست.');
              response.replaceChildren(h('h3','پاسخ مدل ابری'),h('p.pepe-answer',json.answer),h('p.small.muted','پاسخ پیشنهادی مدل است؛ برای تصمیم مهم به اعداد و گزارش اصلی رجوع کنید.'));
            }catch(e){if(!controller.signal.aborted&&response.isConnected)response.replaceChildren(h('p.err','اتصال یا پاسخ ناموفق: '+e.message));}
            finally{if(activeRequest===controller)activeRequest=null;}
          }},'تأیید و ارسال به OpenAI');
          review.append(h('p.small','فقط سؤال و خلاصه عددی زیر ارسال می‌شوند. متن را کامل بررسی کنید؛ حتی ارقام مجموع ممکن است محرمانه باشند.'),h('pre.pepe-payload',JSON.stringify(body,null,2)),h('div.btn-row',sendBtn,h('button.btn',{type:'button',onclick:invalidate},'انصراف')));
        }catch(e){response.replaceChildren(h('p.err',e.message));}
      };
      return h('section.pepe-cloud',h('h3','تحلیل با OpenAI (آزمایشی)'),
        h('p.small.muted','فقط داده ساختگی. پیش از ارسال، متن و خلاصه را تأیید کنید. درخواست هزینه API دارد؛ تنظیم عدم ذخیره پاسخ، حذف همه لاگ‌های سرویس را تضمین نمی‌کند.'),
        q,h('button.btn',{type:'button',onclick:prepare},'پیش‌نمایش اطلاعات ارسالی'),review,response);
    }
    const explain=(r,options)=>{
      resetResult();
      output.replaceChildren(
        h('div.pepe-result-head',h('div',h('h2',r.title),h('p.muted',r.scope+' · '+r.period)),
          h('span.pepe-status','تحلیل محلی')),
        h('p.small.muted',r.from?LD.J.fmt(r.from)+' تا '+LD.J.fmt(r.to):'تا '+LD.J.fmt(r.to)),
        h('div.pepe-metrics',r.metrics.map(m=>h('div.pepe-metric',h('span.muted.small',m.label),h('strong',display(m))))),
        r.rows.length?h('ul.pepe-details',r.rows.map(row=>h('li',h('span',row.label),h('strong',display(row))))):null,
        h('div.pepe-notes',r.notes.map(n=>h('p',n))),
        h('p.small.muted','منبع: '+r.source),cloudEnabled?cloudPanel(r,options):null
      );
    };
    const showError=message=>{resetResult();output.replaceChildren(h('p.err',{role:'alert'},message));};
    const run=(topic,options=opts())=>{try{explain(A.analyze(topic,options),options);}catch(e){showError(e.message);}};
    const ask=()=>{try{const r=A.interpret(input.value,opts());if(r.error)showError(r.error);else run(r.topic,r.options);}catch(e){showError(e.message);}};
    const shortcuts=h('div.pepe-topics',A.topics.map(([id,label,desc])=>h('button.pepe-topic',{type:'button',onclick:()=>{input.value='';run(id);}},h('strong',label),h('span.small.muted',desc))));
    el.append(h('div.pepe-layout',
      h('section.pepe-intro',h('div.pepe-ident',h('span.pepe-mark',ui.icon('bulb',26)),h('div',h('h2','Pepe AI'),h('p','دستیار مرور زندگی و کسب‌وکار'))),h('span.pepe-status','آفلاین · فقط خواندنی'),
        h('p',cloudEnabled?'تحلیل محلی به‌صورت پیش‌فرض آفلاین؛ تحلیل ابری فقط پس از پیش‌نمایش و تأیید جداگانه.':'اطلاعات را همین‌جا مرور کنید. این نسخه از محاسبات داخلی استفاده می‌کند؛ هیچ سؤال یا داده‌ای به مدل ابری ارسال نمی‌شود.')),
      h('div.pepe-controls',h('label',h('span.lbl','واحد'),scope),h('label',h('span.lbl','بازه'),period)),
      h('p.small.muted','موضوع‌های وضعیت فعلی و سررسیدها بازه اختصاصی دارند؛ محدوده واقعی در نتیجه نمایش داده می‌شود.'),
      shortcuts,
      h('div.pepe-ask',h('label',{className:'pepe-ask-label'},h('span.lbl','سؤال کوتاه (موضوع‌های بالا)'),input),h('button.btn.primary',{type:'button',onclick:ask},'بررسی'),h('button.btn.ghost',{type:'button',onclick:clear},'پاک کردن')),
      h('p.small.muted','پاسخ‌ها قاعده‌محور هستند، نه گفت‌وگوی آزاد هوش مصنوعی. برای سؤال‌های خارج از موضوع‌های مشخص، نتیجه حدسی ارائه نمی‌شود.'),
      output));
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ask();}});
    scope.addEventListener('change',resetResult);
    period.addEventListener('change',resetResult);
  }
};

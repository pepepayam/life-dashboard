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
    const clear=()=>{output.replaceChildren();input.value='';};
    const explain=r=>{
      output.replaceChildren(
        h('div.pepe-result-head',h('div',h('h2',r.title),h('p.muted',r.scope+' · '+r.period)),
          h('span.pepe-status','تحلیل محلی')),
        h('p.small.muted',r.from?LD.J.fmt(r.from)+' تا '+LD.J.fmt(r.to):'تا '+LD.J.fmt(r.to)),
        h('div.pepe-metrics',r.metrics.map(m=>h('div.pepe-metric',h('span.muted.small',m.label),h('strong',display(m))))),
        r.rows.length?h('ul.pepe-details',r.rows.map(row=>h('li',h('span',row.label),h('strong',display(row))))):null,
        h('div.pepe-notes',r.notes.map(n=>h('p',n))),
        h('p.small.muted','منبع: '+r.source)
      );
    };
    const showError=message=>output.replaceChildren(h('p.err',{role:'alert'},message));
    const run=(topic,options=opts())=>{try{explain(A.analyze(topic,options));}catch(e){showError(e.message);}};
    const ask=()=>{try{const r=A.interpret(input.value,opts());if(r.error)showError(r.error);else run(r.topic,r.options);}catch(e){showError(e.message);}};
    const shortcuts=h('div.pepe-topics',A.topics.map(([id,label,desc])=>h('button.pepe-topic',{type:'button',onclick:()=>{input.value='';run(id);}},h('strong',label),h('span.small.muted',desc))));
    el.append(h('div.pepe-layout',
      h('section.pepe-intro',h('div.pepe-ident',h('span.pepe-mark',ui.icon('bulb',26)),h('div',h('h2','Pepe AI'),h('p','دستیار مرور زندگی و کسب‌وکار'))),h('span.pepe-status','آفلاین · فقط خواندنی'),
        h('p','اطلاعات را همین‌جا مرور کنید. این نسخه از محاسبات داخلی استفاده می‌کند؛ هیچ سؤال یا داده‌ای به مدل ابری ارسال نمی‌شود.')),
      h('div.pepe-controls',h('label',h('span.lbl','واحد'),scope),h('label',h('span.lbl','بازه'),period)),
      h('p.small.muted','موضوع‌های وضعیت فعلی و سررسیدها بازه اختصاصی دارند؛ محدوده واقعی در نتیجه نمایش داده می‌شود.'),
      shortcuts,
      h('div.pepe-ask',h('label',{className:'pepe-ask-label'},h('span.lbl','سؤال کوتاه (موضوع‌های بالا)'),input),h('button.btn.primary',{type:'button',onclick:ask},'بررسی'),h('button.btn.ghost',{type:'button',onclick:clear},'پاک کردن')),
      h('p.small.muted','پاسخ‌ها قاعده‌محور هستند، نه گفت‌وگوی آزاد هوش مصنوعی. برای سؤال‌های خارج از موضوع‌های مشخص، نتیجه حدسی ارائه نمی‌شود.'),
      output));
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ask();}});
    scope.addEventListener('change',()=>output.replaceChildren());
    period.addEventListener('change',()=>output.replaceChildren());
  }
};

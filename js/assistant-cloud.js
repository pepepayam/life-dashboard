/* Shared allowlist for client preview and the local server. No database access. */
'use strict';
(() => {
  const fields=Object.freeze({
    finance:['income','expense','net'],
    compare:['income_current','income_previous','expense_current','expense_previous','net_change'],
    coldstore:['active_lots','active_kg','estimated_fees','positive_receivables'],
    cafe:['recorded_sales','income','expense','net','sales_days','average_sales'],
    due:['due_count','overdue_count','listed_payments','listed_receipts'],
    cash:['past_average_net','closing_month_1','closing_month_2','closing_month_3'],
    accounts:['active_accounts','known_toman_equivalent'],
    projects:['project_count','active_projects','invested','returned']
  });
  Object.values(fields).forEach(Object.freeze);
  const periods=new Set(['month','prev','year','30','all','fixed']);
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const valueOK=v=>v===null||(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER);
  // Only a heuristic. User must review question; never assume free text is anonymous.
  const sensitive=q=>/رمز\s*(عبور|حساب)|توکن|کلید\s*(api|دسترسی)|شماره\s*(کارت|شبا|حساب|ملی|تماس)|password|api[_ -]?key|bearer\s|secret|sk-[\w-]{8,}|(?:[0-9۰-۹٠-٩][\s-]*){10,}/iu.test(q);
  function makeSummary(result,period){
    if(!result||!Object.hasOwn(fields,result.topic))throw Error('موضوع مجاز نیست.');
    const keys=fields[result.topic];
    if(!Array.isArray(result.metrics)||result.metrics.length!==keys.length)throw Error('ساختار خلاصه نامعتبر است.');
    const numbers={};
    keys.forEach((k,i)=>{const value=result.metrics[i].value;if(!valueOK(value))throw Error('مبلغ نامعتبر است.');numbers[k]=value;});
    return {topic:result.topic,period:['finance','cafe'].includes(result.topic)?period:'fixed',
      from:result.from||null,to:result.to,scope:result.scope==='همه واحدها'?'all':'selected',
      incomplete:!!result.empty||result.notes.some(n=>/تطبیق|ناقص|داده کافی/.test(n)),numbers};
  }
  function validate(payload){
    if(!exact(payload,['question','summary']))return false;
    const {question:q,summary:s}=payload;
    if(typeof q!=='string'||q.length<1||q.length>500||!q.trim()||sensitive(q))return false;
    if(!exact(s,['topic','period','from','to','scope','incomplete','numbers']))return false;
    if(!Object.hasOwn(fields,s.topic)||!periods.has(s.period)||!['all','selected'].includes(s.scope)||typeof s.incomplete!=='boolean')return false;
    if((s.from!==null&&!validDate(s.from))||!validDate(s.to)||(s.from!==null&&s.from>s.to))return false;
    if(['finance','cafe'].includes(s.topic)===(s.period==='fixed'))return false;
    return exact(s.numbers,fields[s.topic])&&Object.values(s.numbers).every(valueOK);
  }
  const api=Object.freeze({makeSummary,validate,sensitive});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else LD.assistantCloud=api;
})();

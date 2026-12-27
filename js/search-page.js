/* صفحه جستجوی همه اطلاعات: مسیر بدون متن جستجو، باز کردن رکورد موجود */
'use strict';
(() => {
  const h=LD.h, ui=LD.ui, S=LD.search;
  const edit = Object.freeze({
    people:['people','edit'],transactions:['transactions','edit'],accounts:['accounts','edit'],
    assets:['assets','edit'],cheques:['cheques','edit'],loans:['loans','edit'],debts:['debtItems','edit'],
    csLots:['coldstore','edit'],cafeSales:['cafe','editSale'],projects:['projects','edit'],
    ideas:['ideas','edit'],vault:['vault','edit'],reminders:['reminders','edit']
  });
  function open(hit) {
    if(!LD.state.data)return;
    const record=LD.db.get(hit.collection,hit.id);
    if(!record){LD.toast('این مورد دیگر موجود نیست','warn');LD.router.refresh();return;}
    if(hit.collection==='reports'){LD.router.go('reports/s:'+encodeURIComponent(hit.id));return;}
    const route=edit[hit.collection];
    if(route)LD.pages[route[0]][route[1]](record);
  }
  LD.pages.search={
    title:'جستجوی اطلاعات',
    render(el){
      let visible=30, timer;
      const q=h('input.global-search-input',{type:'search','aria-label':'جستجوی همه اطلاعات',placeholder:'نام، کد مشتری، شرح، مبلغ یا تاریخ…',maxLength:180,autocomplete:'off',spellcheck:false});
      const filter=h('select',{'aria-label':'نوع اطلاعات'},h('option',{value:'all'},'همه بخش‌ها'),Object.entries(S.types).map(([k,v])=>h('option',{value:k},v)));
      const list=h('div.search-results'),status=h('p.small.muted.search-status',{role:'status','aria-live':'polite'});
      const clear=h('button.btn',{type:'button',onclick:()=>{q.value='';visible=30;draw();q.focus();}},'پاک کردن');
      function draw(){
        clearTimeout(timer);
        if(!el.isConnected||!LD.state.data)return;
        list.replaceChildren();
        if(!S.normalize(q.value)){status.textContent='عبارتی برای جستجو وارد کنید.';return;}
        const matches=S.find(LD.state.data,q.value,filter.value);
        status.textContent=LD.faNum(matches.length)+' نتیجه در '+(filter.value==='all'?'همه بخش‌ها':S.types[filter.value]);
        if(!matches.length){list.append(h('div.empty','موردی پیدا نشد. عبارت کوتاه‌تر یا بخش دیگری را امتحان کنید.'));return;}
        list.append(...matches.slice(0,visible).map(hit=>h('button.search-result',{type:'button',onclick:()=>open(hit)},
          h('span.search-result-copy',h('span.search-result-type',hit.category),h('strong',hit.title),hit.detail?h('span.small.muted',hit.detail):null),
          ui.icon('edit',18))));
        if(matches.length>visible)list.append(h('button.btn.search-more',{onclick:()=>{visible+=30;draw();}},'نمایش نتایج بیشتر'));
      }
      const schedule=()=>{visible=30;clearTimeout(timer);timer=setTimeout(draw,120);};
      q.addEventListener('input',schedule);filter.addEventListener('change',()=>{visible=30;draw();});
      q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();draw();list.querySelector('.search-result')?.focus();}});
      el.append(h('section.card.search-panel',h('div.search-controls',h('label.lbl.search-input-label','عبارت جستجو',q),h('label.lbl','نوع اطلاعات',filter),clear),
        h('p.small.muted','جستجو فقط روی همین دستگاه و پس از باز کردن داشبورد انجام می‌شود. محتوای رمزها و کدهای محرمانه جستجو نمی‌شود.'),status,list));
      draw();
      if(window.innerWidth>900)requestAnimationFrame(()=>{if(q.isConnected)q.focus({preventScroll:true});});
    }
  };
})();

/* اجزای رابط کاربری: مودال، فرم‌ساز، جدول، تقویم شمسی، مسیریاب */
'use strict';
LD.ui = (() => {
  const h = LD.h;

  /* ---- آیکن‌ها (stroke) ---- */
  const ICONS = {
    search: 'M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    wallet: 'M3 7h18v13H3zM3 7l3-4h12l3 4M16 13h2',
    cheque: 'M3 6h18v12H3zM7 10h6M7 14h10',
    box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    cup: 'M4 8h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM17 10h2a2 2 0 010 4h-2M8 2v3M12 2v3',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    bulb: 'M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z',
    vault: 'M4 4h16v16H4zM12 9a3 3 0 100 6 3 3 0 000-6zM12 9V7M12 17v-2',
    report: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8',
    gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
    plus: 'M12 5v14M5 12h14',
    mic: 'M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3zM19 10v2a7 7 0 01-14 0v-2M12 19v3',
    folder: 'M3 7h6l2 2h10v11H3z',
    users: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
    asset: 'M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z',
    bell: 'M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
    project: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    calendar: 'M3 5h18v16H3zM7 3v4M17 3v4M3 11h18',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
    sync: 'M21 12a9 9 0 01-15 6.7L3 16M3 12a9 9 0 0115-6.7L21 8M21 3v5h-5M3 21v-5h5',
    print: 'M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z',
    menu: 'M3 6h18M3 12h18M3 18h18',
    x: 'M18 6L6 18M6 6l12 12',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
    money: 'M2 6h20v12H2zM12 15a3 3 0 100-6 3 3 0 000 6zM6 12h.01M18 12h.01',
  };
  const icon = (name, size = 20) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('class', 'ic');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); s.appendChild(p);
    return s;
  };

  /* ---- مودال ---- */
  const modalStack = [];
  let modalSeq = 0;
  function updateModalLayers() {
    const active = modalStack.at(-1);
    for (const back of modalStack) { back.inert = back !== active; back.setAttribute('aria-hidden', String(back !== active)); }
    for (const id of ['app','gate']) { const el = document.getElementById(id); if (el) el.inert = !!active; }
    document.body.classList.toggle('modal-open', !!active);
  }
  function modal({ title, body, actions = [], wide = false, onClose, dismissOutside = true }) {
    const previous = document.activeElement, titleId = 'dialog-title-' + (++modalSeq);
    const box = h('div.modal' + (wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabIndex: -1 },
      h('div.modal-head', h('h3', { id: titleId }, title), h('button.icon-btn', { type:'button', 'aria-label': 'بستن', onclick: () => close() }, icon('x'))),
      h('div.modal-body', body),
      actions.length ? h('div.modal-foot', actions) : null);
    const back = h('div.modal-back', box);
    let busy = false;
    back.addEventListener('mousedown', (e) => { if (dismissOutside && e.target === back) close(); });
    document.body.appendChild(back);
    modalStack.push(back); updateModalLayers();
    setTimeout(() => {
      if (modalStack.at(-1) !== back) return;
      const f = window.innerWidth > 700 && box.querySelector('input:not([type=hidden]),select,textarea');
      (f || box).focus({preventScroll:true});
    }, 30);
    function close(force=false) {
      if (busy && !force) return;
      const i = modalStack.indexOf(back); if (i < 0) return;
      closeDatePicker(); back.remove(); modalStack.splice(i, 1); updateModalLayers();
      LD.chart.hideTip(); if (previous?.isConnected) previous.focus({preventScroll:true});
      else (modalStack.at(-1)?.querySelector('.modal') || document.getElementById('main'))?.focus({preventScroll:true});
      onClose && onClose();
    }
    return { close, box, setBusy(value) { busy=value; box.setAttribute('aria-busy',String(value)); } };
  }
  document.addEventListener('keydown', (e) => {
    const active = modalStack.at(-1);
    if (!active) { if(e.key==='Escape'&&activePicker){e.preventDefault();closeDatePicker();} return; }
    if (e.key === 'Escape') { e.preventDefault(); if (activePicker) closeDatePicker(); else active.querySelector('.modal-head button').click(); return; }
    if (e.key === 'Tab') {
      const box=active.querySelector('.modal');
      const items=[...box.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.getClientRects().length);
      const first=items[0], last=items.at(-1);
      if (!first) { e.preventDefault(); box.focus(); }
      else if (e.shiftKey && (document.activeElement===first || !items.includes(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement===last || !items.includes(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  const confirm = (msg, okLabel = 'تأیید', danger = true) => new Promise((res) => {
    let m; const done = (v) => { res(v); m.close(); };
    m = modal({ title: 'تأیید', body: h('p', {style:{whiteSpace:'pre-wrap'}}, msg), actions: [h('button.btn', { onclick: () => done(false) }, 'انصراف'), h('button.btn' + (danger ? '.danger' : '.primary'), { onclick: () => done(true) }, okLabel)], onClose: () => res(false) });
  });

  const askPassword = (msg) => new Promise((res, rej) => {
    const inp = h('input', { type: 'password', autocomplete: 'current-password' });
    let m; const ok = () => { const value = inp.value; inp.value = ''; res(value); m.close(); };
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
    m = modal({ title: 'رمز عبور', body: [h('p', msg), inp], actions: [h('button.btn.primary', { onclick: ok }, 'تأیید')], onClose: () => { inp.value = ''; rej(new Error('لغو شد')); } });
  });

  const chooseSyncConflict = (conflicts=[]) => new Promise(res => {
    let m; const done=value=>{res(value);m.close();};
    m=modal({title:'تعارض همگام‌سازی',body:h('div',
      h('p','یک یا چند رکورد در دو دستگاه تغییر متفاوت داشته‌اند. هر دو نسخه رمزدار در تنظیمات ← نسخه‌های محلی و بازیابی محفوظ‌اند.'),
      conflicts.length?h('ul',conflicts.map(x=>h('li',h('code',{dir:'ltr'},x)))):null,
      h('p','فقط برای رکوردهای متعارض، کدام نسخه انتخاب شود؟ تغییرات مستقل همچنان ادغام می‌شوند.')),
      actions:[h('button.btn',{onclick:()=>done(null)},'بعداً'),
        h('button.btn.danger',{onclick:()=>done('remote')},'نسخه مقصد'),
        h('button.btn.primary',{onclick:()=>done('local')},'نسخه این دستگاه')],
      onClose:()=>res(null)});
  });

  /* ---- تقویم شمسی بازشو ---- */
  let activePicker = null;
  function closeDatePicker() { if(activePicker) { activePicker.remove(); activePicker=null; } }
  document.addEventListener('mousedown',e=>{ if(activePicker && !activePicker.contains(e.target) && !activePicker.parentElement?.contains(e.target)) closeDatePicker(); },true);
  function datePicker(input, onPick) {
    if (activePicker?.parentElement === input.parentElement) return;
    closeDatePicker();
    const cur = LD.J.parse(input.value) || LD.todayISO();
    let { jy, jm } = LD.J.toJalali(cur);
    const pop = h('div.datepop', { role:'group', 'aria-label':'تقویم شمسی' });
    const draw = () => {
      pop.innerHTML = '';
      const first = LD.J.toISO(jy, jm, 1), wd = (new Date(first + 'T12:00:00').getDay() + 1) % 7; // شنبه = 0
      const today = LD.todayISO(), sel = LD.J.parse(input.value);
      pop.append(
        h('div.dp-head',
          h('button.icon-btn', { type: 'button', 'aria-label':'ماه بعد', onclick: () => { jm++; if (jm > 12) { jm = 1; jy++; } draw(); } }, '›'),
          h('b', LD.J.MONTHS[jm - 1] + ' ' + LD.faNum(jy)),
          h('button.icon-btn', { type: 'button', 'aria-label':'ماه قبل', onclick: () => { jm--; if (jm < 1) { jm = 12; jy--; } draw(); } }, '‹')),
        h('div.dp-grid', ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map((d) => h('span.dp-wd', d)),
          Array.from({ length: wd }, () => h('span')),
          Array.from({ length: LD.J.monthLength(jy, jm) }, (_, i) => {
            const iso = LD.J.toISO(jy, jm, i + 1);
            return h('button.dp-day' + (iso === today ? '.today' : '') + (iso === sel ? '.sel' : ''), { type: 'button', 'aria-label': LD.J.fmt(iso,true), 'aria-pressed':String(iso===sel), onclick: () => { input.value = LD.J.fmt(iso); input.classList.remove('invalid'); onPick(iso); close(); if(input.isConnected)input.focus({preventScroll:true}); } }, LD.faNum(i + 1));
          })),
        h('div.dp-foot', h('button.btn.sm', { type: 'button', onclick: () => { input.value = LD.J.fmt(today); input.classList.remove('invalid'); onPick(today); close(); if(input.isConnected)input.focus({preventScroll:true}); } }, 'امروز'), h('button.btn.sm', { type: 'button', onclick: () => { input.value = ''; input.classList.remove('invalid'); onPick(''); close(); } }, 'پاک کردن')));
    };
    const close = () => { pop.remove(); if(activePicker===pop)activePicker=null; };
    draw();
    input.parentElement.appendChild(pop);
    activePicker = pop;
  }

  /* ---- فرم‌ساز ---- */
  function resolveOptions(f, val) {
    let opts = typeof f.options === 'function' ? f.options(val) : f.options;
    if (f.ref) {
      let rows = LD.db.list(f.ref);
      if (f.filter) rows = rows.filter((r) => f.filter(r, val));
      opts = rows.map((r) => [r.id, f.optLabel ? f.optLabel(r) : r.name || r.title]);
    }
    return opts || [];
  }

  function buildField(f, val, onChange) {
    const v = val[f.k];
    const set = (x) => { val[f.k] = x; onChange(f.k); };
    let input;
    switch (f.type) {
      case 'textarea': input = h('textarea', { rows: f.rows || 3, value: v || '', oninput: (e) => set(e.target.value) }); break;
      case 'money': case 'number': {
        const hint = h('small.hint');
        const showHint = (n) => { hint.textContent = f.type === 'money' && n ? LD.money(n, true) + ' تومان' : ''; };
        input = h('input', { type: 'text', inputMode: 'decimal', value: v == null || v === '' ? '' : LD.fmt(v, 8), placeholder: f.placeholder || '' });
        input.addEventListener('input', () => {
          const n = LD.strictNum(input.value); set(input.value.trim() === '' ? '' : n);
          input.classList.toggle('invalid', Number.isNaN(n)); showHint(n);

        });
        showHint(v);
        return wrap(f, input, hint);
      }
      case 'date': {
        input = h('input.date-input', { type: 'text', inputMode: 'numeric', value: v ? LD.J.fmt(v) : '', placeholder: '۱۴۰۵/۰۱/۰۱', autocomplete: 'off' });
        input.addEventListener('input', () => { const iso = LD.J.parse(input.value); input.classList.toggle('invalid', !!input.value && !iso); set(iso || ''); });
        input._calendar = () => datePicker(input, (iso) => set(iso));
        break;
      }
      case 'select': case 'ref': {
        input = h('select', { onchange: (e) => set(e.target.value) });
        const fill = (dependent=false) => {
          const opts = resolveOptions(f, val).slice();
          let current = val[f.k] ?? '';
          if (current !== '' && !opts.some(([k])=>String(k)===String(current))) {
            if (dependent) current = '';
            else {
              const record=f.ref && LD.db.get(f.ref,current);
              opts.push([current, (record?.name || record?.title || String(current)) + ' (خارج از گزینه‌های جاری)']);
            }
          }
          if (current === '' && f.required && !f.empty && opts.length) current=opts[0][0];
          val[f.k]=current;
          input.innerHTML = '';
          if (!f.required || f.empty || !opts.length) input.append(h('option', { value: '' }, f.empty || '—'));
          opts.forEach(([k, l]) => input.append(h('option', { value: k }, l)));
          input.value=String(current);
        };
        fill(); input._refill = fill;
        break;
      }
      case 'bool': input = h('label.switch', h('input', { type: 'checkbox', checked: !!v, onchange: (e) => set(e.target.checked) }), h('span', f.text || '')); break;
      case 'rating': {
        input = h('div.rating', Array.from({ length: 5 }, (_, i) => h('button' + ((v || 0) > i ? '.on' : ''), { type: 'button', 'aria-label': i + 1, onclick: (e) => { set(i + 1); [...e.target.parentElement.children].forEach((b, j) => b.classList.toggle('on', j <= i)); } }, LD.faNum(i + 1))));
        break;
      }
      case 'tags': input = h('input', { type: 'text', value: (v || []).join('، '), placeholder: 'با ویرگول جدا کنید', oninput: (e) => set(e.target.value.split(/[,،]/).map((s) => s.trim()).filter(Boolean)) }); break;
      case 'list': {
        const rows = (val[f.k] = (v || []).map((x) => Object.assign({}, x)));
        const box = h('div.sublist');
        const draw = () => {
          box.innerHTML = '';
          rows.forEach((r, i) => box.append(h('div.sub-row', f.fields.map((sf) => { const fe = buildField(Object.assign({}, sf, { compact: sf.compact !== false }), r, () => onChange(f.k)); fe.classList.add('sub-f'); return fe; }),
            h('button.icon-btn', { type: 'button', 'aria-label': 'حذف', onclick: () => { rows.splice(i, 1); draw(); onChange(f.k); } }, icon('trash', 16)))));
          box.append(h('button.btn.sm', { type: 'button', onclick: () => { rows.push(Object.assign({ id: LD.uid() }, f.newRow ? f.newRow() : {})); draw(); } }, '+ ' + (f.addLabel || 'افزودن')));
        };
        draw();
        return wrap(f, box);
      }
      default: input = h('input', { type: f.inputType || 'text', value: v ?? '', placeholder: f.placeholder || '', autocomplete: f.autocomplete || 'off', oninput: (e) => set(e.target.value) });
        if (f.datalist) { const id = 'dl' + LD.uid(); input.setAttribute('list', id); input.after && setTimeout(() => input.parentElement.append(h('datalist', { id }, f.datalist().map((x) => h('option', { value: x })))), 0); }
    }
    return wrap(f, input);
  }
  function wrap(f, input, hint) {
    const mic = (f.voice !== false && ['text', undefined, 'textarea'].includes(f.type) && !f.compact) ? LD.voice.micButton(input) : null;
    const calendar=input._calendar ? h('button.calendar-btn.icon-btn',{type:'button','aria-label':'انتخاب تاریخ شمسی',onclick:input._calendar},icon('calendar')) : null;
    const id='field-'+LD.uid(); input.id=id;
    const el = h('div.field' + (f.half ? '.half' : '') + (f.type === 'list' ? '.full' : ''), h('label.lbl', {htmlFor:id}, f.label + (f.required ? ' *' : '')), h('div.inp' + (mic ? '.has-mic' : '') + (calendar ? '.has-calendar' : ''), input, mic, calendar), hint || null);
    if(f.required)input.setAttribute('aria-required','true');
    el.dataset.k = f.k; el._input = input;
    if (f.compact) el.querySelector('.lbl').classList.add('sr');
    return el;
  }

  /* form({title, fields, value, onSave(val), onDelete, extra}) */
  function form({ title, fields, value = {}, onSave, onDelete, extra, wide, steps }) {
    const val = JSON.parse(JSON.stringify(value));
    fields.forEach((f) => { if (val[f.k] === undefined && f.def !== undefined) val[f.k] = typeof f.def === 'function' ? f.def(val) : f.def; });
    const box = h('div.form-grid');
    const els = {};
    // A single live form: step navigation never recreates inputs or persists drafts.
    const grouped=Array.isArray(steps)&&steps.length>1&&fields.every(f=>steps.filter(g=>g.keys.includes(f.k)).length===1);
    let staged=grouped&&window.innerWidth<=520, step=0, extraBox;
    const stepOf=f=>grouped?steps.findIndex(g=>g.keys.includes(f.k)):0;
    const progress=h('p.form-progress',{'aria-live':'polite'});
    const mode=h('button.btn.sm',{type:'button',onclick:()=>{if(saving)return;staged=!staged;showStep();}});
    const previous=h('button.btn',{type:'button',onclick:()=>{if(!saving&&step>0){step--;showStep(true);}}},'مرحله قبل');
    const next=h('button.btn.primary',{type:'button',onclick:()=>{if(!saving&&validateFields(fields.filter(f=>stepOf(f)===step))&&step<steps.length-1){step++;showStep(true);}}},'مرحله بعد');
    const stepsHead=h('div.form-steps',progress,mode);
    const stepControls=h('div.step-controls',previous,next);
    const showStep=(scroll=false)=>{
      if(!grouped)return;
      for(const f of fields)els[f.k].hidden=staged&&stepOf(f)!==step;
      progress.textContent=staged?'مرحله '+LD.faNum(step+1)+' از '+LD.faNum(steps.length)+' · '+steps[step].title:'همه فیلدها';
      mode.textContent=staged?'نمای همه فیلدها':'نمای مرحله‌ای';
      previous.hidden=!staged||step===0;
      next.hidden=!staged||step===steps.length-1;
      stepControls.hidden=!staged||(previous.hidden&&next.hidden);
      if(extraBox)extraBox.hidden=staged&&step!==steps.length-1;
      if(scroll){closeDatePicker();if(box.parentElement)box.parentElement.scrollTop=0;progress.setAttribute('tabindex','-1');progress.focus({preventScroll:true});}
    };
    const refresh = (changedKey) => {
      fields.forEach((f) => {
        const el = els[f.k];
        if (changedKey && f.clearOn?.includes(changedKey)) { val[f.k]=''; el._input.value=''; el._input.classList.remove('invalid'); }
        if (f.show) el.style.display = f.show(val) ? '' : 'none';
        if (changedKey && f.deps && f.deps.includes(changedKey) && el._input._refill) el._input._refill(true);
      });
    };
    fields.forEach((f) => { els[f.k] = buildField(f, val, (k) => refresh(k)); box.append(els[f.k]); });
    refresh();
    const err = h('p.err.form-error', { role:'alert' });
    let m, saving = false;
    const invalid = (f, text) => {
      if(staged){step=stepOf(f);showStep();}
      err.textContent=text; const el=els[f.k], input=el._input;
      input.setAttribute('aria-invalid','true'); el.scrollIntoView({block:'nearest'});
      input.focus({preventScroll:true});
    };
    const validateFields = (list) => {
      err.textContent='';
      for (const f of list) {
        const input=els[f.k]._input; input.removeAttribute('aria-invalid');
        if (f.show && !f.show(val)) continue;
        if (input.classList.contains('invalid') || (['number','money'].includes(f.type) && val[f.k] !== '' && val[f.k]!=null && !Number.isFinite(Number(val[f.k])))) { invalid(f,'«'+f.label+'» معتبر نیست'); return false; }
        if (f.required && (val[f.k] === undefined || val[f.k] === '' || val[f.k] === null)) { invalid(f,'«' + f.label + '» را وارد کنید'); return false; }
        const nested=input.querySelector('.invalid'); if(nested){ invalid(f,'مقدار نامعتبر در «'+f.label+'»'); nested.focus(); return false; }
      }
      return true;
    };
    const save = async () => {
      if (saving || !validateFields(fields)) return;
      saving=true; m.setBusy(true); saveBtn.disabled=true; saveBtn.textContent='در حال ثبت…';
      try { const r=await onSave(val); if(r!==false) m.close(true); }
      catch(e){ err.textContent=e.message || 'ثبت ناموفق بود'; }
      finally { saving=false; m.setBusy(false); saveBtn.disabled=false; saveBtn.textContent='ذخیره'; }
    };
    const saveBtn=h('button.btn.primary',{type:'button',onclick:save},'ذخیره');
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); });
    extraBox=extra?h('div.form-extra',extra(val, (key, value) => {
        const input=els[key]?._input;
        if(!input || !fields.some(f=>f.k===key && ['number','money'].includes(f.type))) return false;
        input.value=LD.fmt(value,8); input.dispatchEvent(new Event('input', {bubbles:true})); return true;
      })):null;
    showStep();
    m = modal({
      title, wide, dismissOutside:false, body: [grouped?stepsHead:null, box, extraBox, err, grouped?stepControls:null],
      actions: [
        onDelete ? h('button.btn.danger.ghost', { onclick: async () => { if (saving) return; if (await confirm('این مورد حذف شود؟', 'حذف')) { if (await onDelete(val) !== false) m.close(); } } }, 'حذف') : null,
        h('span.spacer'),
        h('button.btn', { onclick: () => m.close() }, 'انصراف'),
        saveBtn,
      ],
    });
    return m;
  }

  /* ---- جدول پاسخ‌گو (روی موبایل کارت می‌شود) ---- */
  function table({ cols, rows, onRow, empty = 'هنوز موردی ثبت نشده', footer }) {
    if (!rows.length) return h('div.empty', empty);
    return h('div.table-wrap', h('table.tbl',
      h('thead', h('tr', cols.map((c) => h('th' + (c.num ? '.num' : ''), {scope:'col'}, c.label)))),
      h('tbody', rows.map((r) => h('tr' + (onRow ? '.click' : ''), { tabIndex:onRow?0:null, onclick: onRow ? (e) => { if (!e.target.closest('button,a,input,select,textarea')) onRow(r); } : null, onkeydown:onRow ? e=>{ if(e.target===e.currentTarget && ['Enter',' '].includes(e.key)){e.preventDefault();onRow(r);} }:null },
        cols.map((c) => { const v = c.get(r); return h('td' + (c.num ? '.num' : '') + (c.cls ? '.' + c.cls(r) : ''), { 'data-label': c.label }, v instanceof Node ? v : (v ?? '—')); })))),
      footer ? h('tfoot', h('tr', cols.map((c) => h('td' + (c.num ? '.num' : ''), { 'data-label':c.label }, footer[c.label] ?? '')))) : null));
  }

  const kpi = (label, value, sub, cls = '') => h('div.kpi' + (cls ? '.' + cls : ''), h('span.kpi-l', label), h('b.kpi-v', value), sub ? h('span.kpi-s', sub) : null);
  const card = (title, body, actions) => h('section.card', title ? h('div.card-head', h('h3', title), actions || null) : null, h('div.card-body', body));
  const badge = (text, kind = '') => h('span.badge' + (kind ? '.' + kind : ''), text);
  const unitColor = (id) => { const u = LD.db.get('units', id); return LD.chart.S(((u && u.color) || 1) - 1); };

  /* ---- مسیریاب ---- */
  const router = {
    pages: {},
    current: null,
    go(path) { location.hash = '#/' + path; },
    refresh() { this.render(true); },
    render(preserveScroll=false) {
      if (!LD.state.data) return;
      LD.refreshReviewBadge?.();
      const [name, ...rest] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
      const page = this.pages[name] || this.pages.dashboard;
      this.current = this.pages[name] ? name : 'dashboard';
      const scroll=window.scrollY; closeDatePicker();
      const main = document.getElementById('main');
      main.innerHTML = '';
      document.querySelectorAll('[data-nav]').forEach(a=>{const active=a.dataset.nav===this.current || (this.current==='loans'&&a.dataset.nav==='debts'); a.classList.toggle('active',active); if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
      document.getElementById('page-title').textContent = page.title;
      document.title = LD.updates.tabTitle(page.title);
      LD.chart.hideTip();
      try { page.render(main, rest.map(decodeURIComponent)); } catch (e) { console.error(e); main.append(h('div.empty.err', 'خطا در نمایش صفحه: ' + e.message)); }
      if(LD.app?.closeMenu)LD.app.closeMenu(false); else document.body.classList.remove('nav-open');
      if(!modalStack.length)main.focus({ preventScroll: true });
      window.scrollTo(0, preserveScroll?scroll:0);
    },
  };
  window.addEventListener('hashchange', () => router.render());
  LD.router = router;

  /* انتخابگر واحد (فیلتر سراسری) */
  const unitSel = (value, onchange, withAll = true) => h('div.seg', [withAll ? ['all', 'همه'] : null, ...LD.db.list('units').map((u) => [u.id, u.name])].filter(Boolean)
    .map(([id, n]) => h('button' + (value === id ? '.on' : ''), { type: 'button', 'aria-pressed':String(value===id), onclick: () => onchange(id) }, id !== 'all' ? h('i.dot', { style: { background: unitColor(id) } }) : null, n)));

  return { icon, modal, closeModal:()=>modalStack.at(-1)?.querySelector('.modal-head button')?.click(), confirm, askPassword, chooseSyncConflict, form, table, kpi, card, badge, unitColor, unitSel, datePicker };
})();

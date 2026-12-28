/* ابزارهای عمومی */
'use strict';
window.LD = window.LD || {};

/* append/prepend مقادیر null/false را نادیده بگیرد (به‌جای درج متن «null») */
['append', 'prepend'].forEach((fn) => {
  const orig = Element.prototype[fn];
  Element.prototype[fn] = function (...a) { return orig.apply(this, a.filter((x) => x !== null && x !== undefined && x !== false)); };
});
/* عدد منفی را در جهت چپ‌به‌راست ایزوله می‌کند تا علامت منفی جابه‌جا نشود */
LD.ltr = (s) => '⁦' + s + '⁩';

LD.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
LD.now = () => new Date().toISOString();
LD.todayISO = () => LD.isoOf(new Date());
LD.isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
LD.addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return LD.isoOf(d); };
LD.daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹', AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
LD.faNum = (s) => String(s).replace(/\d/g, (d) => FA_DIGITS[d]);
LD.enNum = (s) => String(s ?? '').replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d)).replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d));
LD.normalize = (s) => LD.enNum(String(s ?? '')).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/\s+/g, ' ').trim();

/* عدد با جداکننده هزارگان */
LD.fmt = (n, dec = 0) => {
  if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
  return LD.faNum(Number(n).toLocaleString('en-US', { maximumFractionDigits: dec, minimumFractionDigits: 0 }));
};
/* مبلغ کوتاه: ۱٫۲ میلیون، ۳٫۴ میلیارد */
LD.money = (n, short = false) => {
  if (n === null || n === undefined || isNaN(n)) return '—';
  const a = Math.abs(n), neg = n < 0;
  const sg = (s) => neg ? LD.ltr('−' + s) : s;
  if (short) {
    if (a >= 1e9) return sg(LD.fmt(a / 1e9, 2)) + ' میلیارد';
    if (a >= 1e6) return sg(LD.fmt(a / 1e6, 1)) + ' میلیون';
    if (a >= 1e3) return sg(LD.fmt(a / 1e3, 0)) + ' هزار';
  }
  return sg(LD.fmt(a));
};
LD.strictNum = (s) => {
  if (s === '' || s == null) return null;
  const raw = LD.enNum(s).trim().replace(/٫/g, '.').replace(/−/g, '-');
  if (!/^[+-]?(?:\d+|\d{1,3}(?:[,٬]\d{3})+)(?:\.\d+)?$/.test(raw)) return NaN;
  const n = Number(raw.replace(/[,٬]/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? n : NaN;
};
LD.parseNum = (s) => { const n = LD.strictNum(s); return Number.isFinite(n) ? n : 0; };
LD.pct = (n) => (n === null || !isFinite(n)) ? '—' : (n < -0.005 ? LD.ltr('−' + LD.faNum(Math.abs(n * 100).toFixed(0)) + '٪') : LD.faNum(Math.abs(n * 100).toFixed(0)) + '٪');

LD.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ساخت سریع DOM: h('div.cls#id', {attrs}, ...children) */
LD.h = (sel, attrs, ...kids) => {
  const m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m[1] || 'div');
  (m[2].match(/[.#][\w-]+/g) || []).forEach((p) => p[0] === '.' ? el.classList.add(p.slice(1)) : (el.id = p.slice(1)));
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && k !== 'list' && k !== 'type') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  };
  kids.forEach(add);
  return el;
};

/* Sensitive transient view state is kept only in memory, never persisted in browser storage.
   Older unsaved drafts are consumed once, then removed from plaintext sessionStorage. */
LD.viewState = (() => {
  const values = new Map();
  const keys = ['ld.txf','ld.custom','ld.idom','ld.iq','ld.rep','ld.repst','ld.shared'];
  function migrate() {
    for (const key of keys) {
      try {
        const old=sessionStorage.getItem(key);
        if(old!==null && !values.has(key))values.set(key,old);
        sessionStorage.removeItem(key);
      } catch (_) { /* browser storage unavailable */ }
    }
  }
  return {
    migrate,
    get(key){ if(!values.has(key))migrate(); return values.get(key)??null; },
    set(key,value){values.set(key,String(value));},
    take(key){const value=this.get(key);values.delete(key);return value;},
  };
})();

LD.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
LD.groupBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); (m[k] = m[k] || []).push(x); return m; }, Object.create(null));
LD.sum = (arr, fn = (x) => x) => arr.reduce((s, x) => s + (Number(fn(x)) || 0), 0);

LD.toast = (msg, kind = '') => {
  const t = LD.h('div.toast' + (kind ? '.' + kind : ''), msg);
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3200);
};

/* IndexedDB کوچک برای کش و نگهداری handle پوشه */
LD.idb = {
  db: null,
  opening: null,
  // A closed IDBDatabase must never be reused. Do not delete or upgrade the database.
  invalidate(db) {
    if (this.db === db) this.db = null;
    try { db.close(); } catch (_) {}
  },
  open() {
    if (this.db) return Promise.resolve(this.db);
    if (this.opening) return this.opening;
    const request = new Promise((res, rej) => {
      const r = indexedDB.open('lifedashboard', 1);
      let abandoned = false;
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
      r.onblocked = () => { abandoned = true; rej(new Error('پایگاه داده توسط تب دیگری در حال استفاده است؛ تب دیگر را بررسی کنید.')); };
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const db = r.result;
        if (abandoned) { db.close(); return; }
        db.onclose = () => { if (this.db === db) this.db = null; };
        db.onversionchange = () => this.invalidate(db);
        this.db = db;
        res(db);
      };
    });
    this.opening = request.finally(() => { this.opening = null; });
    return this.opening;
  },
  async withTransaction(mode, work) {
    // Retry only a synchronous failure BEFORE a transaction began. Never replay a write
    // or CAS after it may have committed, and never recreate missing credentials on error.
    for (let attempt = 0; attempt < 2; attempt++) {
      const db = await this.open();
      let tx;
      try { tx = db.transaction('kv', mode); }
      catch (e) {
        if (e.name !== 'InvalidStateError') throw e;
        this.invalidate(db);
        if (attempt) throw e;
        if (LD.state?.data) LD.setSaveStatus?.('recovering','در حال بازیابی اتصال ذخیره محلی…');
        continue;
      }
      try { return await work(tx); }
      catch(e) { try { tx.abort(); } catch (_) {} throw e; }
    }
  },
  get(k) { return this.withTransaction('readonly',tx=>new Promise((res,rej)=>{
    const q=tx.objectStore('kv').get(k); let result;
    q.onsuccess=()=>{result=q.result;};tx.oncomplete=()=>res(result);tx.onerror=tx.onabort=()=>rej(tx.error??q.error??new Error('خواندن محلی ناموفق بود'));
  })); },
  set(k,v) { return this.withTransaction('readwrite',tx=>new Promise((res,rej)=>{
    tx.objectStore('kv').put(v,k);tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error??new Error('ذخیره محلی ناموفق بود'));
  })); },
  getOrCreate(k,value) { return this.withTransaction('readwrite',tx=>new Promise((res,rej)=>{
    const store=tx.objectStore('kv'),q=store.get(k);let result;
    q.onsuccess=()=>{result=q.result??value;if(q.result==null)store.put(value,k);};
    tx.oncomplete=()=>res(result);tx.onerror=tx.onabort=()=>rej(tx.error??new Error('تراکنش محلی کامل نشد'));
  })); },
  setMany(values) { return this.withTransaction('readwrite',tx=>new Promise((res,rej)=>{
    const store=tx.objectStore('kv');for(const [key,value] of Object.entries(values))store.put(value,key);
    tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error??new Error('تراکنش محلی کامل نشد'));
  })); },
  compareAndSet(k,expected,value) { return this.withTransaction('readwrite',tx=>new Promise((res,rej)=>{
    const store=tx.objectStore('kv'),q=store.get(k);let matched=false;
    q.onsuccess=()=>{if((q.result?.stamp??null)===expected){matched=true;store.put(value,k);}};
    tx.oncomplete=()=>res(matched);tx.onerror=tx.onabort=()=>rej(tx.error??new Error('تراکنش محلی کامل نشد'));
  })); },
  keys() { return this.withTransaction('readonly',tx=>new Promise((res,rej)=>{
    const q=tx.objectStore('kv').getAllKeys();let result;
    q.onsuccess=()=>{result=q.result;};tx.oncomplete=()=>res(result);tx.onerror=tx.onabort=()=>rej(tx.error??q.error??new Error('خواندن محلی ناموفق بود'));
  })); },
  del(k) { return this.withTransaction('readwrite',tx=>new Promise((res,rej)=>{
    tx.objectStore('kv').delete(k);tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error??new Error('تراکنش محلی کامل نشد'));
  })); },
};

LD.downloadFile = (name, content, type = 'text/plain') => {
  const a = LD.h('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

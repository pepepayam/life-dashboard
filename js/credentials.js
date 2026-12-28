/* اعتبارنامه‌ها: رمزگذاری محلی با کلید غیرقابل استخراج Web Crypto.
   کلید در IndexedDB همین مرورگر است؛ این لایه در برابر JS مخرب همان origin محافظت نمی‌کند. */
'use strict';
LD.credentials = (() => {
  const KEY = 'credentials.deviceKey.v1';
  const enc = new TextEncoder(), dec = new TextDecoder();
  let keyPromise;
  async function deviceKey() {
    if (!keyPromise) keyPromise = (async () => {
      const existing = await LD.idb.get(KEY);
      if (existing) return existing;
      const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      // تراکنش اتمیک، برای جلوگیری از ایجاد دو کلید در دو تب.
      return LD.idb.withTransaction('readwrite',tx=>new Promise((resolve, reject) => {
        const store = tx.objectStore('kv');
        let selected;
        const req = store.get(KEY);
        req.onsuccess = () => { selected = req.result || candidate; if (!req.result) store.put(candidate, KEY); };
        tx.oncomplete = () => resolve(selected);
        tx.onerror = tx.onabort = () => reject(tx.error??new Error("تراکنش اعتبارنامه کامل نشد"));
      }));
    })().catch(e => { keyPromise = null; throw e; });
    return keyPromise;
  }
  async function wrap(name, value) {
    if (typeof value !== 'string' || !value) throw new Error('اعتبارنامه نامعتبر است');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, await deviceKey(), enc.encode(value));
    return { v: 1, iv: LD.crypto.b64(iv), data: LD.crypto.b64(data) };
  }
  async function set(name, value) { await LD.idb.set(name, await wrap(name, value)); }
  async function migrateValue(name, value) {
    const wrapped = await wrap(name, value);
    return LD.idb.withTransaction('readwrite',tx=>new Promise((resolve, reject) => {
      const store = tx.objectStore('kv');
      let replaced = false;
      const req = store.get(name);
      req.onsuccess = () => {
        if (req.result === value) { store.put(wrapped, name); replaced = true; }
      };
      tx.oncomplete = () => resolve(replaced);
      tx.onerror = tx.onabort = () => reject(tx.error??new Error("تراکنش اعتبارنامه کامل نشد"));
    }));
  }
  async function get(name) {
    const value = await LD.idb.get(name);
    if (value === undefined || value === null || value === '') return null;
    // تبدیل امن مقدار قدیمی بدون حذف آن پیش از موفقیت ذخیره.
    if (typeof value === 'string') return (await migrateValue(name, value)) ? value : get(name);
    if (value.v !== 1) throw new Error('فرمت اعتبارنامه نامعتبر است؛ دوباره متصل شوید');
    try {
      const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: LD.crypto.unb64(value.iv), additionalData: enc.encode(name) }, await deviceKey(), LD.crypto.unb64(value.data));
      return dec.decode(data);
    } catch (e) { throw new Error('اعتبارنامه خوانده نشد؛ دوباره متصل شوید'); }
  }
  async function migrate() {
    for (const name of ['gh.token', 'od.refresh']) {
      const value = await LD.idb.get(name);
      if (typeof value === 'string' && value) await migrateValue(name, value);
    }
  }
  const del = name => LD.idb.del(name);
  return { get, set, del, migrate };
})();

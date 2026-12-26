/* رمزنگاری فایل داده: PBKDF2-SHA256 + AES-GCM-256 */
'use strict';
LD.crypto = (() => {
  const ITER = 600000, MIN_ITER = 250000, MAX_ITER = 2000000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  const decodeField = (value, size) => {
    if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4)
      throw new Error('ساختار فایل رمزدار نامعتبر است');
    const bytes = unb64(value);
    if (b64(bytes) !== value || (size !== undefined && bytes.length !== size))
      throw new Error('ساختار فایل رمزدار نامعتبر است');
    return bytes;
  };
  const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const validMeta = (m) => record(m) && typeof m.rev === 'string' && m.rev.length > 0 &&
    typeof m.savedAt === 'string' && Number.isFinite(Date.parse(m.savedAt));
  function validateData(data, f) {
    if (!record(data) || !validMeta(data.meta) || data.meta.rev !== f.rev || data.meta.savedAt !== f.savedAt ||
        !Number.isInteger(data.meta.version) || data.meta.version !== 1)
      throw new Error('ساختار داده یا نسخه فایل نامعتبر است');
    for (const col of LD.COLLECTIONS || []) {
      if (data[col] !== undefined && (!Array.isArray(data[col]) || data[col].some(x => !record(x) || typeof x.id !== 'string' || !x.id)))
        throw new Error('ساختار مجموعه داده نامعتبر است');
    }
    for (const k of ['settings', 'tombstones']) {
      if (data[k] !== undefined && !record(data[k])) throw new Error('ساختار داده نامعتبر است');
    }
    // جلوگیری از تزریق کلیدهای خطرناک در ادغام و تنظیمات
    const inspect = (v) => {
      if (!v || typeof v !== 'object') return;
      for (const k of Object.keys(v)) {
        if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new Error('کلید داده نامعتبر است');
        inspect(v[k]);
      }
    };
    inspect(data);
  }

  async function deriveKey(password, salt, iter = ITER) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  /* session: {key, salt, iter} — رمز عبور در حافظه نگه داشته نمی‌شود، فقط کلید مشتق‌شده */
  async function newSession(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { key: await deriveKey(password, salt), salt, iter: ITER };
  }

  /* فشرده‌سازی gzip پیش از رمزنگاری تا فایل کوچک‌تر و همگام‌سازی روی اینترنت ضعیف پایدارتر باشد */
  const canZip = typeof CompressionStream !== 'undefined';
  const pipe = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());

  async function encrypt(session, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    let pt = enc.encode(JSON.stringify(obj));
    if (canZip) pt = await pipe(pt, new CompressionStream('gzip'));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, session.key, pt);
    return JSON.stringify({
      format: 'LDB1', kdf: 'PBKDF2-SHA256', iter: session.iter, salt: b64(session.salt), iv: b64(iv), z: canZip ? 1 : 0,
      rev: obj.meta.rev, savedAt: obj.meta.savedAt, data: b64(ct),
    });
  }

  function header(text) {
    const f = JSON.parse(text);
    if (!record(f) || f.format !== 'LDB1' || f.kdf !== 'PBKDF2-SHA256') throw new Error('فرمت فایل ناشناخته است');
    if (!Number.isInteger(f.iter) || f.iter < MIN_ITER || f.iter > MAX_ITER ||
        ![undefined, 0, 1].includes(f.z) || !validMeta(f))
      throw new Error('پارامترهای فایل رمزدار نامعتبر است');
    decodeField(f.salt, 16);
    decodeField(f.iv, 12);
    // در خواندن فقط سربرگ، از تبدیل کل ciphertext به بایت خودداری کن.
    if (typeof f.data !== 'string' || f.data.length < 24 || f.data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(f.data))
      throw new Error('داده رمزدار ناقص یا نامعتبر است');
    return f;
  }

  /* اگر session با salt فایل سازگار باشد از آن استفاده می‌کند؛ وگرنه با password کلید جدید می‌سازد */
  async function decrypt(text, { session, password } = {}) {
    const f = header(text);
    const salt = unb64(f.salt);
    let s = session;
    if (!s || b64(s.salt) !== f.salt || s.iter !== f.iter) {
      if (!password) { const e = new Error('NEED_PASSWORD'); e.code = 'NEED_PASSWORD'; throw e; }
      s = { key: await deriveKey(password, salt, f.iter), salt, iter: f.iter };
    }
    let pt;
    try { pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, s.key, unb64(f.data))); }
    catch (e) { const err = new Error('رمز عبور اشتباه است یا فایل آسیب دیده'); err.code = 'BAD_PASSWORD'; throw err; }
    if (f.z) {
      if (typeof DecompressionStream === 'undefined') throw new Error('این مرورگر قدیمی است و فایل فشرده را باز نمی‌کند؛ مرورگر را به‌روز کنید');
      pt = await pipe(pt, new DecompressionStream('gzip'));
    }
    const data = JSON.parse(dec.decode(pt));
    validateData(data, f);
    return { data, session: s };
  }

  return { newSession, encrypt, decrypt, header, b64, unb64 };
})();

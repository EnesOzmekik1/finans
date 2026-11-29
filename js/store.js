/* Kalıcılık: localStorage sarmalayıcı + JSON yedek. Depo enjekte edilebilir (testte sahte depo). */
(function (root) {
  'use strict';
  const calc = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.FT.calc;

  const KEY = 'ft.v2';
  const APP = 'finans';

  const defaults = () => ({ v: 2, items: [], payments: [], settings: { theme: 'auto', lastBackup: null } });

  /** Geçerli kayıtları süzer, tekrar eden id'leri atar. */
  function clean(list, validate) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(validate).filter((r) => r.ok && !seen.has(r.value.id) && seen.add(r.value.id)).map((r) => r.value);
  }

  /** Bozuk/eksik veriyi güvenli şekle getirir; asla fırlatmaz. */
  function sanitize(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    d.items = clean(raw.items, calc.validateItem);
    d.payments = clean(raw.payments, calc.validatePayment);
    const s = raw.settings || {};
    if (['light', 'dark', 'auto'].includes(s.theme)) d.settings.theme = s.theme;
    if (calc.isDate(s.lastBackup)) d.settings.lastBackup = s.lastBackup;
    return d;
  }

  /** Yedek dosyasının metni (okunaklı JSON). */
  const toBackup = (data, date) => JSON.stringify({ app: APP, v: 2, exported: date, items: data.items, payments: data.payments }, null, 1);

  /** Yedek metnini okur; geçersizse Error fırlatır. Ayarlar (tema) korunur, çağıran birleştirir. */
  function parseBackup(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('Dosya JSON değil'); }
    if (!o || o.app !== APP || o.v !== 2) throw new Error('Bu bir Finans v2 yedeği değil');
    const d = sanitize(o);
    const dropped = (Array.isArray(o.items) ? o.items.length : 0) + (Array.isArray(o.payments) ? o.payments.length : 0) - d.items.length - d.payments.length;
    return { items: d.items, payments: d.payments, dropped };
  }

  function createStore(storage) {
    return {
      load() {
        try {
          const s = storage.getItem(KEY);
          return s ? sanitize(JSON.parse(s)) : defaults();
        } catch (e) {
          return defaults();
        }
      },
      /** true = kaydedildi; kota dolu/izin yok ise false. */
      save(data) {
        try { storage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
      },
      clear() {
        try { storage.removeItem(KEY); return true; } catch (e) { return false; }
      },
    };
  }

  const api = { createStore, sanitize, defaults, toBackup, parseBackup, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).store = api;
})(typeof window !== 'undefined' ? window : globalThis);

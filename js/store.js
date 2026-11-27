/* Kalıcılık: localStorage sarmalayıcı. Depo enjekte edilebilir (testte sahte depo). */
(function (root) {
  'use strict';
  const calc = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.FT.calc;

  const KEY = 'ft.data.v1';
  // iOS sistem renklerine yakın, sade bir palet
  const PALETTE = ['#ff9500', '#007aff', '#af52de', '#ff3b30', '#5ac8fa', '#ffcc00', '#ff2d55', '#a2845e', '#34c759', '#8e8e93'];
  const colorAt = (i) => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];

  const DEFAULT_CATS = [
    ['food', 'Market ve yemek', 'expense'], ['rent', 'Kira', 'expense'], ['transport', 'Ulaşım', 'expense'],
    ['bills', 'Faturalar', 'expense'], ['health', 'Sağlık', 'expense'], ['fun', 'Eğlence', 'expense'],
    ['shopping', 'Alışveriş', 'expense'], ['other-exp', 'Diğer', 'expense'],
    ['salary', 'Maaş', 'income'], ['extra', 'Ek gelir', 'income'], ['other-inc', 'Diğer gelir', 'income'],
  ].map(([id, name, kind], i) => ({ id, name, kind, color: colorAt(i) }));

  const defaults = () => ({
    v: 1,
    transactions: [],
    categories: DEFAULT_CATS.map((c) => ({ ...c })),
    budgets: {},
    settings: { theme: 'auto', lastBackup: null },
  });

  /** Bozuk/eksik veriyi güvenli şekle getirir; asla fırlatmaz. */
  function sanitize(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    if (Array.isArray(raw.categories)) {
      const seen = new Set();
      const cats = raw.categories
        .filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim() && !seen.has(c.id) && seen.add(c.id))
        .map((c, i) => ({
          id: c.id,
          name: c.name.trim().slice(0, 40),
          kind: c.kind === 'income' ? 'income' : 'expense',
          color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : colorAt(i),
        }));
      if (cats.length) d.categories = cats;
    }
    const ids = new Set(d.categories.map((c) => c.id));
    if (Array.isArray(raw.transactions)) {
      d.transactions = raw.transactions
        .map((t) => calc.validateTx(t))
        .filter((r) => r.ok && ids.has(r.value.category))
        .map((r) => r.value);
    }
    if (raw.budgets && typeof raw.budgets === 'object') {
      for (const [k, v] of Object.entries(raw.budgets)) if (ids.has(k) && Number(v) > 0) d.budgets[k] = calc.round2(Number(v));
    }
    const s = raw.settings || {};
    if (['light', 'dark', 'auto'].includes(s.theme)) d.settings.theme = s.theme;
    if (calc.isDate(s.lastBackup)) d.settings.lastBackup = s.lastBackup;
    return d;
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

  const api = { createStore, sanitize, defaults, colorAt, KEY, PALETTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).store = api;
})(typeof window !== 'undefined' ? window : globalThis);

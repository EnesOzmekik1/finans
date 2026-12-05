/* Kalıcılık: localStorage sarmalayıcı + JSON yedek. Depo enjekte edilebilir (testte sahte depo). */
(function (root) {
  'use strict';
  const calc = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.FT.calc;

  const KEY = 'ft.v2';
  const APP = 'finans';

  const defaults = () => ({ v: 2, items: [], payments: [], cards: [], scores: [], loans: [], goals: [], expenses: [], incomes: [], extras: [], cardPays: [], flows: [], settings: { theme: 'auto', lastBackup: null, rate: null, rateDate: null, rateSrc: null, hide: false, onboarded: false }, market: null });

  /** Puanlar: geçerliler, tarih başına bir (son yazılan), sıralı. */
  const cleanScores = (list) => (Array.isArray(list) ? list : []).map(calc.validateScore).filter((r) => r.ok)
    .reduce((acc, r) => calc.upsertEntry(acc, r.value), []);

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
    d.cards = clean(raw.cards, calc.validateCard);
    d.scores = cleanScores(raw.scores);
    d.loans = clean(raw.loans, calc.validateLoan);
    d.goals = clean(raw.goals, calc.validateGoal);
    d.expenses = clean(raw.expenses, calc.validateExpense);
    d.incomes = clean(raw.incomes, calc.validateIncome);
    d.extras = clean(raw.extras, calc.validateExtra);
    d.cardPays = clean(raw.cardPays, calc.validateCardPay);
    d.flows = clean(raw.flows, calc.validateFlow);
    const s = raw.settings || {};
    if (Number(s.rate) > 1 && Number(s.rate) < 10000 && calc.isDate(s.rateDate)) {
      Object.assign(d.settings, { rate: Number(s.rate), rateDate: s.rateDate, rateSrc: s.rateSrc === 'manual' ? 'manual' : 'api' });
    }
    // Son çekilen piyasa fiyatları (yalnızca bilinen semboller ve sayılar)
    const mk = raw.market;
    if (mk && Array.isArray(mk.rows) && typeof mk.fetched === 'string') {
      try {
        const r = calc.parseMarket(Object.fromEntries(mk.rows.map((x) => [x && x.id, { Selling: x && x.price, Change: x && x.change }])));
        d.market = { fetched: mk.fetched.slice(0, 30), updated: typeof mk.updated === 'string' ? mk.updated.slice(0, 16) : null, rows: r.rows };
      } catch (e) { /* bozuk → yok say */ }
    }
    if (['light', 'dark', 'auto'].includes(s.theme)) d.settings.theme = s.theme;
    if (s.style === 'wallet' || s.style === 'classic') d.settings.style = s.style; // yoksa koyu premium
    d.settings.hide = s.hide === true;
    if (s.hideNet === true) d.settings.hideNet = true; // yalnız büyük toplamlar
    if (s.lock && /^[0-9a-f]{32}$/.test(s.lock.salt) && /^[0-9a-f]{64}$/.test(s.lock.hash)) d.settings.lock = { salt: s.lock.salt, hash: s.lock.hash };
    if (s.usd === true) d.settings.usd = true; // net serveti $ göster
    if (typeof s.lastSrc === 'string' && /^(cash|bank|card):[\w-]{1,40}$|^dad(:debt)?$/.test(s.lastSrc)) d.settings.lastSrc = s.lastSrc; // son kullanılan ödeme kaynağı
    if (s.quickDad === true) d.settings.quickDad = true; // hızlı harcama: babamın kartı açık
    // Kategori limitleri: {kategori: aylık ₺}
    if (s.limits && typeof s.limits === 'object') {
      const lim = {};
      for (const c of calc.EXP_CATS) { const v = Number(s.limits[c.id]); if (v > 0 && v < 1e10) lim[c.id] = v; }
      if (Object.keys(lim).length) d.settings.limits = lim;
    }
    // Borç kapatma planı ayarları: para birimi başına aylık bütçe ve yöntem
    if (s.payoff && typeof s.payoff === 'object') {
      d.settings.payoff = {};
      for (const cur of ['USD', 'TRY']) {
        const p = s.payoff[cur];
        if (p && Number(p.budget) > 0 && Number(p.budget) < 1e10) d.settings.payoff[cur] = { budget: Number(p.budget), method: p.method === 'snowball' ? 'snowball' : 'avalanche' };
      }
    }
    d.settings.onboarded = s.onboarded === true;
    if (calc.isDate(s.lastBackup)) d.settings.lastBackup = s.lastBackup;
    return d;
  }

  /** Yedek dosyasının metni (okunaklı JSON). */
  const toBackup = (data, date) => JSON.stringify({ app: APP, v: 2, exported: date, items: data.items, payments: data.payments, cards: data.cards, scores: data.scores, loans: data.loans, goals: data.goals, expenses: data.expenses, incomes: data.incomes, extras: data.extras, cardPays: data.cardPays, flows: data.flows,
    // tercihler: kategori limitleri, borç planı, kur (tema hariç)
    prefs: { limits: data.settings.limits, payoff: data.settings.payoff, rate: data.settings.rate, rateDate: data.settings.rateDate, rateSrc: data.settings.rateSrc } }, null, 1);

  /** Yedek metnini okur; geçersizse Error fırlatır. Ayarlar (tema) korunur, çağıran birleştirir. */
  function parseBackup(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('Dosya JSON değil'); }
    if (!o || o.app !== APP || o.v !== 2) throw new Error('Bu bir Finans v2 yedeği değil');
    const d = sanitize({ ...o, settings: o.prefs || {} });
    const n = (k) => (Array.isArray(o[k]) ? o[k].length : 0);
    const K = ['items', 'payments', 'cards', 'scores', 'loans', 'goals', 'expenses', 'incomes', 'extras', 'cardPays', 'flows'];
    const dropped = K.reduce((a, k) => a + n(k) - d[k].length, 0);
    const st = d.settings;
    const prefs = {};
    for (const k of ['limits', 'payoff', 'rate', 'rateDate', 'rateSrc']) if (st[k] != null) prefs[k] = st[k];
    const out = { dropped, prefs };
    for (const k of K) out[k] = d[k];
    return out;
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

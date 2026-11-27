/* Saf hesaplama mantığı — DOM'a dokunmaz, Node'da test edilir. */
(function (root) {
  'use strict';

  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  const isDate = (s) => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };

  const monthKey = (date) => date.slice(0, 7);

  function shiftMonth(key, n) {
    const [y, m] = key.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  }

  const todayStr = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** İki YYYY-AA-GG arasındaki gün farkı (b - a). */
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

  let seq = 0;
  const makeId = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);

  /** Tutar "1.234,56" / "12,5" / 12.5 kabul eder; geçersizse NaN. */
  function parseAmount(v) {
    if (typeof v === 'number') return v;
    let s = String(v ?? '').trim().replace(/\s/g, '');
    if (!s) return NaN;
    // Türkçe yazım: "1.234,56" → virgül ondalık; "1.000" / "1.234.567" → nokta binlik ayraç
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  /** Ham girdiyi doğrular; {ok, errors, value} döner. */
  function validateTx(raw) {
    const errors = [];
    const type = raw && raw.type;
    if (type !== 'income' && type !== 'expense') errors.push('Tür gelir veya gider olmalı');
    const amount = parseAmount(raw && raw.amount);
    if (!Number.isFinite(amount) || amount <= 0) errors.push('Tutar sıfırdan büyük bir sayı olmalı');
    else if (amount > 1e12) errors.push('Tutar çok büyük');
    if (!raw || !raw.category) errors.push('Kategori seçilmeli');
    if (!raw || !isDate(raw.date)) errors.push('Tarih geçersiz');
    if (errors.length) return { ok: false, errors };
    return {
      ok: true,
      errors,
      value: {
        id: raw.id || makeId(),
        type,
        amount: round2(amount),
        category: String(raw.category),
        date: raw.date,
        note: String(raw.note || '').trim().slice(0, 200),
      },
    };
  }

  // Değişmez (immutable) liste işlemleri
  const addTx = (list, tx) => [...list, tx];
  const updateTx = (list, id, patch) => list.map((t) => (t.id === id ? { ...t, ...patch, id } : t));
  const removeTx = (list, id) => list.filter((t) => t.id !== id);

  /** Bir ayın özeti: gelir, gider, net ve gider kategori kırılımı (büyükten küçüğe). */
  function summarize(txs, month) {
    let income = 0, expense = 0;
    const cat = new Map();
    for (const t of txs) {
      if (monthKey(t.date) !== month) continue;
      if (t.type === 'income') income += t.amount;
      else {
        expense += t.amount;
        cat.set(t.category, (cat.get(t.category) || 0) + t.amount);
      }
    }
    expense = round2(expense);
    const byCategory = [...cat]
      .map(([category, total]) => ({ category, total: round2(total), share: expense ? total / expense : 0 }))
      .sort((a, b) => b.total - a.total);
    return { month, income: round2(income), expense, net: round2(income - expense), byCategory };
  }

  /** endMonth dahil, geriye doğru n aylık gelir/gider serisi (eskiden yeniye). */
  function monthlySeries(txs, endMonth, n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const m = shiftMonth(endMonth, -i);
      const s = summarize(txs, m);
      out.push({ month: m, income: s.income, expense: s.expense });
    }
    return out;
  }

  const lc = (s) => String(s).toLocaleLowerCase('tr');

  /** Filtre: {month, type, category, q, from, to, min, max}; boş alanlar yok sayılır. cats: [{id,name}] */
  function filterTx(txs, f = {}, cats = []) {
    const names = new Map(cats.map((c) => [c.id, c.name]));
    const q = f.q ? lc(f.q.trim()) : '';
    const min = f.min === '' || f.min == null ? null : Number(f.min);
    const max = f.max === '' || f.max == null ? null : Number(f.max);
    return txs.filter((t) => {
      if (f.month && monthKey(t.date) !== f.month) return false;
      if (f.type && t.type !== f.type) return false;
      if (f.category && t.category !== f.category) return false;
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
      if (min !== null && t.amount < min) return false;
      if (max !== null && t.amount > max) return false;
      if (q && !lc(t.note).includes(q) && !lc(names.get(t.category) || '').includes(q)) return false;
      return true;
    });
  }

  /** by: 'date' | 'amount'; dir: 'desc' | 'asc'. Yeni dizi döner. */
  function sortTx(txs, by = 'date', dir = 'desc') {
    const k = dir === 'asc' ? 1 : -1;
    return [...txs].sort((a, b) => {
      const d = by === 'amount' ? a.amount - b.amount : a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      return d !== 0 ? k * d : k * (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
  }

  /** Sıralı listeyi ardışık günlere böler: [{date, net, items}] */
  function groupByDay(txs) {
    const out = [];
    let g = null;
    for (const t of txs) {
      if (!g || g.date !== t.date) out.push((g = { date: t.date, net: 0, items: [] }));
      g.items.push(t);
      g.net += t.type === 'income' ? t.amount : -t.amount;
    }
    for (const x of out) x.net = round2(x.net);
    return out;
  }

  const WARN_RATIO = 0.8;

  /** Limit yoksa 'none'; <%80 'ok'; %80–%100 'warn'; >%100 'over'. */
  function budgetStatus(spent, limit) {
    if (!(limit > 0)) return { level: 'none', ratio: 0, remaining: null };
    const ratio = spent / limit;
    const level = ratio > 1 ? 'over' : ratio >= WARN_RATIO ? 'warn' : 'ok';
    return { level, ratio, remaining: round2(limit - spent) };
  }

  /** Limiti olan her kategori için ay durumu. budgets: {kategoriId: limit} */
  function budgetReport(txs, month, budgets) {
    const spent = new Map(summarize(txs, month).byCategory.map((c) => [c.category, c.total]));
    return Object.entries(budgets || {})
      .filter(([, limit]) => limit > 0)
      .map(([category, limit]) => {
        const s = spent.get(category) || 0;
        return { category, limit, spent: s, ...budgetStatus(s, limit) };
      })
      .sort((a, b) => b.ratio - a.ratio);
  }

  /** Silinen kategorinin işlemlerini başka kategoriye taşır. */
  const reassign = (txs, from, to) => txs.map((t) => (t.category === from ? { ...t, category: to } : t));

  const api = {
    round2, isDate, monthKey, shiftMonth, todayStr, daysBetween, makeId, parseAmount, validateTx,
    addTx, updateTx, removeTx, summarize, monthlySeries, filterTx, sortTx, groupByDay,
    budgetStatus, budgetReport, reassign, WARN_RATIO,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).calc = api;
})(typeof window !== 'undefined' ? window : globalThis);

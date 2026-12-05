/* Saf hesaplama mantığı — DOM'a dokunmaz, Node'da test edilir.
   Model: varlık/borç kalemleri (değer geçmişiyle) + aylık sabit ödemeler. */
(function (root) {
  'use strict';

  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  const isDate = (s) => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };
  const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const monthKey = (date) => date.slice(0, 7);

  function shiftMonth(key, n) {
    const [y, m] = key.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  }
  const daysInMonth = (key) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const monthEnd = (key) => `${key}-${daysInMonth(key)}`;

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
  const blank = (v) => v == null || String(v).trim() === '';

  // ---- Türler ----
  // qty: "miktar × birim fiyat" girişi önerilir
  const TYPES = [
    { id: 'cash', kind: 'asset', name: 'Nakit', color: '#34c759' },
    { id: 'bank', kind: 'asset', name: 'Banka', color: '#007aff' },
    { id: 'gold', kind: 'asset', name: 'Altın', color: '#ffcc00', qty: true },
    { id: 'fx', kind: 'asset', name: 'Döviz', color: '#5ac8fa', qty: true },
    { id: 'stock', kind: 'asset', name: 'Hisse/Fon', color: '#af52de', qty: true },
    { id: 'crypto', kind: 'asset', name: 'Kripto', color: '#ff9500', qty: true },
    { id: 'estate', kind: 'asset', name: 'Gayrimenkul', color: '#a2845e' },
    { id: 'vehicle', kind: 'asset', name: 'Araç', color: '#30b0c7' },
    { id: 'receivable', kind: 'asset', name: 'Alacak', color: '#00c7be' }, // başkasının size borcu
    { id: 'other', kind: 'asset', name: 'Diğer', color: '#8e8e93' },
    { id: 'loan', kind: 'debt', name: 'Kredi', color: '#ff3b30' },
    { id: 'card', kind: 'debt', name: 'Kredi kartı', color: '#ff6961', hidden: true }, // kartlar artık Kartlar bölümünde
    { id: 'debt-other', kind: 'debt', name: 'Diğer borç', color: '#c7254e' },
  ];
  const typeInfo = (id) => TYPES.find((t) => t.id === id) || TYPES.find((t) => t.id === 'other');
  const typesOf = (kind) => TYPES.filter((t) => t.kind === kind && !t.hidden);

  // ---- Para birimi ----
  const CURS = ['TRY', 'USD'];
  /** ₺ karşılığı; $ için kur yoksa 0 (hesaba katılamaz). */
  const toTry = (v, cur, rate) => (cur === 'USD' ? (rate > 0 ? round2(v * rate) : 0) : v);
  /** open.er-api.com yanıtından USD→TRY kuru; geçersizse Error. */
  function parseRate(json) {
    const r = json && json.result === 'success' && json.rates && Number(json.rates.TRY);
    if (!(r > 1 && r < 10000)) throw new Error('Kur yanıtı geçersiz');
    return Math.round(r * 1e4) / 1e4;
  }

  // ---- Değer kaydı ----
  /** {date, value} ya da {date, qty, price} → {ok, errors, value:{date, value, qty?, price?}} */
  function validateEntry(raw) {
    const errors = [];
    const r = raw || {};
    if (!isDate(r.date)) errors.push('Tarih geçersiz');
    let value, qty, price;
    if (!blank(r.qty) || !blank(r.price)) {
      qty = parseAmount(r.qty); price = parseAmount(r.price);
      if (!(qty > 0) || !(price > 0)) errors.push('Miktar ve birim fiyat sıfırdan büyük olmalı');
      else value = round2(qty * price);
    } else {
      value = parseAmount(r.value);
      if (!Number.isFinite(value) || value < 0) errors.push('Değer sıfır veya daha büyük bir sayı olmalı');
    }
    if (!errors.length && value > 1e12) errors.push('Değer çok büyük');
    if (errors.length) return { ok: false, errors };
    const e = { date: r.date, value: round2(value) };
    if (qty !== undefined) { e.qty = qty; e.price = round2(price); }
    if (Number.isFinite(r.t) && r.t > 0) e.t = r.t; // oluşturulma zamanı: aynı gün sıralaması için
    return { ok: true, errors, value: e };
  }

  /** Geçmişe kayıt ekler; aynı gün varsa üzerine yazar. Tarih sıralı yeni dizi döner. */
  function upsertEntry(history, entry) {
    return [...(history || []).filter((e) => e.date !== entry.date), entry].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  /** Beklemede (satışta / yatacağı belirsiz) varlık toplamlara girmez. Alacak ve Diğer varsayılan beklemededir. */
  const waitsByDefault = (type) => type === 'receivable' || type === 'other';
  function waitField(kind, r) {
    if (kind !== 'asset') return {};
    const w = typeof r.wait === 'boolean' ? r.wait : waitsByDefault(r.type);
    return w || waitsByDefault(r.type) ? { wait: w } : {};
  }

  /** Varlık/borç kalemini doğrular. raw.history: değer kayıtları (en az bir geçerli). */
  function validateItem(raw) {
    const errors = [];
    const r = raw || {};
    const kind = r.kind;
    if (kind !== 'asset' && kind !== 'debt') errors.push('Varlık veya borç seçilmeli');
    const t = TYPES.find((x) => x.id === r.type);
    if (!t || t.kind !== kind) errors.push('Tür seçilmeli');
    const name = String(r.name ?? '').trim().slice(0, 40);
    if (!name) errors.push('Ad boş olamaz');
    let history = [];
    for (const e of Array.isArray(r.history) ? r.history : []) {
      const v = validateEntry(e);
      if (v.ok) history = upsertEntry(history, v.value);
    }
    if (!history.length) errors.push('Geçerli bir değer girilmeli');
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), kind, type: r.type, cur: r.cur === 'USD' ? 'USD' : 'TRY', name, note: String(r.note || '').trim().slice(0, 200), history,
      ...(LINKS.includes(r.link) && r.cur !== 'USD' ? { link: r.link } : {}), ...waitField(kind, r) } };
  }

  const lastEntry = (item) => item.history[item.history.length - 1];

  /** Tarihteki değer: o tarihe kadarki son kayıt; kayıt yoksa 0 (henüz yoktu). */
  function valueAt(item, date) {
    let v = 0;
    for (const e of item.history) { if (e.date > date) break; v = e.value; }
    return v;
  }

  /** {assets, debts, net} — borçlar pozitif toplanır, nette düşülür. */
  /** list: varlık/borç kalemleri (+ asDebt(kart)); $ kalemler rate ile ₺'ye çevrilir. */
  function netWorthAt(items, date, rate) {
    let assets = 0, debts = 0;
    for (const it of items) { if (it.wait) continue; const v = toTry(valueAt(it, date), it.cur, rate); if (it.kind === 'debt') debts += v; else assets += v; }
    return { assets: round2(assets), debts: round2(debts), net: round2(assets - debts) };
  }

  /** endMonth dahil geriye doğru n ay; her ayın son günündeki net servet (eskiden yeniye). */
  function monthlyNetWorth(items, endMonth, n, rate) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) { const m = shiftMonth(endMonth, -i); out.push({ month: m, net: netWorthAt(items, monthEnd(m), rate).net }); }
    return out;
  }

  /** Varlıkların türe göre dağılımı (borçlar hariç), büyükten küçüğe. */
  function byType(items, date, rate) {
    const map = new Map();
    for (const it of items) if (it.kind === 'asset' && !it.wait) map.set(it.type, (map.get(it.type) || 0) + toTry(valueAt(it, date), it.cur, rate));
    const total = [...map.values()].reduce((a, b) => a + b, 0);
    return [...map].filter(([, v]) => v > 0)
      .map(([type, v]) => ({ type, total: round2(v), share: total ? v / total : 0 }))
      .sort((a, b) => b.total - a.total);
  }

  /** Bugünkü net servet vs geçen ayın son günü. pct: önceki 0 ise null. */
  function change(items, today, rate) {
    const prevDate = monthEnd(shiftMonth(monthKey(today), -1));
    const now = netWorthAt(items, today, rate).net, prev = netWorthAt(items, prevDate, rate).net;
    const hasPrev = items.some((it) => !it.wait && it.history.length && it.history[0].date <= prevDate);
    const diff = round2(now - prev);
    return { now, prev, diff, pct: hasPrev && prev !== 0 ? diff / Math.abs(prev) : null, hasPrev };
  }

  // ---- Sabit ödemeler ----
  function validatePayment(raw) {
    const errors = [];
    const r = raw || {};
    const name = String(r.name ?? '').trim().slice(0, 40);
    if (!name) errors.push('Ad boş olamaz');
    const amount = parseAmount(r.amount);
    if (!Number.isFinite(amount) || amount <= 0) errors.push('Tutar sıfırdan büyük bir sayı olmalı');
    else if (amount > 1e12) errors.push('Tutar çok büyük');
    const day = Number(r.day);
    if (!Number.isInteger(day) || day < 1 || day > 31) errors.push('Gün 1 ile 31 arasında olmalı');
    if (errors.length) return { ok: false, errors };
    if (r.trial && !isDate(r.trial)) return { ok: false, errors: ['Deneme bitiş tarihi geçersiz'] };
    const paid = [...new Set((Array.isArray(r.paid) ? r.paid : []).filter(isMonth))].sort();
    const v = { id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, amount: round2(amount), day, note: String(r.note || '').trim().slice(0, 200), paid };
    if (r.sub === true) { v.sub = true; v.trial = r.trial || null; }
    if (validFrom(r.from) && r.from.k !== 'person') v.from = { k: r.from.k, id: r.from.id };
    return { ok: true, errors, value: v };
  }

  const monthTotal = (payments) => round2(payments.reduce((a, p) => a + p.amount, 0));
  /** Ödeme günü; 31 gibi günler kısa aylarda ayın son gününe kayar. */
  const dueDate = (p, month) => `${month}-${String(Math.min(p.day, daysInMonth(month))).padStart(2, '0')}`;
  const isPaid = (p, month) => p.paid.includes(month);
  const togglePaid = (p, month) => ({ ...p, paid: isPaid(p, month) ? p.paid.filter((m) => m !== month) : [...p.paid, month].sort() });

  /** Bu ay ödenmemişler (geçmişse overdue), ödenmişler için gelecek ay. Tarihe göre sıralı. */
  function upcoming(payments, today) {
    const m = monthKey(today);
    return payments.map((p) => {
      const date = isPaid(p, m) ? dueDate(p, shiftMonth(m, 1)) : dueDate(p, m);
      const days = daysBetween(today, date);
      return { payment: p, date, days, overdue: days < 0 };
    }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.payment.name.localeCompare(b.payment.name, 'tr')));
  }

  /** Ay özeti: toplam, ödenen, kalan. */
  function paidSummary(payments, month) {
    const paid = round2(payments.filter((p) => isPaid(p, month)).reduce((a, p) => a + p.amount, 0));
    const total = monthTotal(payments);
    return { total, paid, left: round2(total - paid) };
  }

  // ---- Piyasa (finans.truncgil.com/v4/today.json) ----
  /** Varlığın değerini piyasadan alabileceği semboller (₺ fiyatlı). */
  const LINKS = ['GRA', 'CEYREKALTIN', 'USD', 'EUR'];
  /**
   * Piyasaya bağlı, miktarı girilmiş ₺ varlıkları güncel fiyatla yeniden değerler (o günün kaydı).
   * rows: parseMarket satırları. Döner: {items, changed: [ad]}.
   */
  function revalue(items, rows, date) {
    const price = new Map(rows.map((r) => [r.id, r.price]));
    const changed = [];
    const out = items.map((it) => {
      const p = it.link && price.get(it.link), e = it.history[it.history.length - 1];
      if (!p || !e || !(e.qty > 0)) return it;
      const v = { date, qty: e.qty, price: round2(p), value: round2(e.qty * p) };
      if (e.value === v.value && e.price === v.price) return it;
      changed.push(it.name);
      return { ...it, history: upsertEntry(it.history, v) };
    });
    return { items: out, changed };
  }
  const MARKET = [
    { id: 'USD', name: 'Dolar', unit: '₺' }, { id: 'EUR', name: 'Euro', unit: '₺' },
    { id: 'GRA', name: 'Gram altın', unit: '₺' }, { id: 'CEYREKALTIN', name: 'Çeyrek altın', unit: '₺' },
    { id: 'XU100', name: 'BIST 100', unit: 'puan' },
  ];
  /** Yanıttan satış fiyatı ve günlük % değişim; hiç geçerli satır yoksa Error. */
  function parseMarket(json) {
    const rows = [];
    for (const m of MARKET) {
      const x = json && json[m.id], price = x && Number(x.Selling), ch = x && Number(x.Change);
      if (price > 0 && price < 1e9) rows.push({ id: m.id, price, change: Number.isFinite(ch) ? ch : null });
    }
    if (!rows.length) throw new Error('Piyasa yanıtı geçersiz');
    const upd = json && typeof json.Update_Date === 'string' ? json.Update_Date.slice(0, 16) : '';
    return { updated: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(upd) ? upd : null, rows };
  }

  // ---- Kredi kartları ----
  const dayOk = (d) => Number.isInteger(d) && d >= 1 && d <= 31;
  /** Kart: ad, para birimi, limit, borç geçmişi (history), kesim/son ödeme günü, açılış tarihi, ödendi ayları. */
  function validateCard(raw) {
    const errors = [];
    const r = raw || {};
    const name = String(r.name ?? '').trim().slice(0, 40);
    if (!name) errors.push('Ad boş olamaz');
    const limit = parseAmount(r.limit);
    if (!(limit > 0) || limit > 1e12) errors.push('Limit sıfırdan büyük olmalı');
    const closeDay = Number(r.closeDay), dueDay = Number(r.dueDay);
    if (!dayOk(closeDay)) errors.push('Hesap kesim günü 1–31 olmalı');
    if (!dayOk(dueDay)) errors.push('Son ödeme günü 1–31 olmalı');
    if (r.opened && !isDate(r.opened)) errors.push('Açılış tarihi geçersiz');
    const rate = blank(r.rate) ? null : parseAmount(r.rate);
    if (rate !== null && !(rate >= 0 && rate <= 20)) errors.push('Aylık faiz 0–20 arasında olmalı');
    let history = [];
    for (const e of Array.isArray(r.history) ? r.history : []) {
      const v = validateEntry({ date: e && e.date, value: e && e.value, t: e && e.t });
      if (v.ok) history = upsertEntry(history, v.value);
    }
    if (!history.length) errors.push('Güncel borç girilmeli (borç yoksa 0)');
    if (errors.length) return { ok: false, errors };
    const paid = [...new Set((Array.isArray(r.paid) ? r.paid : []).filter(isMonth))].sort();
    return { ok: true, errors, value: {
      id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, cur: r.cur === 'USD' ? 'USD' : 'TRY', limit: round2(limit),
      closeDay, dueDay, keep: typeof r.keep === 'boolean' ? r.keep : r.cur === 'USD', opened: r.opened || null, rate: rate === null ? null : Math.round(rate * 1e4) / 1e4, note: String(r.note || '').trim().slice(0, 200), history, paid,
    } };
  }
  /** Kartı net servet hesabı için borç kalemine çevirir. */
  const asDebt = (c) => ({ kind: 'debt', type: 'card', cur: c.cur, history: c.history });

  /** Borç oranı seviyesi: <%10 çok iyi, <%30 iyi, <%50 dikkat, üstü yüksek. */
  const utilLevel = (ratio) => (ratio < 0.1 ? 'great' : ratio < 0.3 ? 'good' : ratio < 0.5 ? 'warn' : 'bad');
  /** Bir para birimindeki kartların toplam borç/limit oranı. */
  function utilization(cards, cur, date) {
    let balance = 0, limit = 0;
    for (const c of cards) if (c.cur === cur) { balance += valueAt(c, date); limit += c.limit; }
    return { balance: round2(balance), limit: round2(limit), ratio: limit ? balance / limit : 0 };
  }
  /** Oranı target'ın altına indirmek için ödenecek tutar (0 = gerek yok). */
  const payDownTo = (balance, limit, target) => Math.max(0, Math.ceil((balance - target * limit) * 100) / 100);

  /** Sıradaki hesap kesim tarihi (bugün dahil) ve kalan gün. */
  function nextClose(card, today) {
    const m = monthKey(today);
    let date = dueDate({ day: card.closeDay }, m);
    if (date < today) date = dueDate({ day: card.closeDay }, shiftMonth(m, 1));
    return { date, days: daysBetween(today, date) };
  }
  /** Ekstre dönemi: önceki kesimden sonraki gün → sıradaki kesim (bugün dahil). */
  function cycleOf(card, today) {
    const nc = nextClose(card, today), prev = dueDate({ day: card.closeDay }, shiftMonth(monthKey(nc.date), -1));
    return { start: calcNext(prev), end: nc.date, days: nc.days };
  }
  /** Bu dönemde karta yazılan harcamalar (kartın para biriminde). */
  function cycleSpend(card, expenses, today) {
    const c = cycleOf(card, today);
    // yalnızca kartın para birimindeki harcamalar (farklı birimdekiler toplanmaz)
    return round2(expenses.filter((e) => e.card === card.id && e.cur === card.cur && e.date >= c.start && e.date <= today).reduce((a, e) => a + e.amount, 0));
  }
  /**
   * "Puan için aktif tut" durumu: spent > 0 → 'ok'; harcama yok ve kesime ≤ 7 gün → 'urgent'; değilse 'none'.
   * keep kapalıysa null.
   */
  function keepStatus(card, expenses, today) {
    if (!card.keep) return null;
    const spent = cycleSpend(card, expenses, today), c = cycleOf(card, today);
    return { spent, days: c.days, close: c.end, level: spent > 0 ? 'ok' : c.days <= 7 ? 'urgent' : 'none' };
  }
  /** Son ödeme takibi için sabit ödeme şekli (upcoming/isPaid ile çalışır). */
  const asPayment = (c) => ({ id: c.id, name: c.name, amount: 0, day: c.dueDay, paid: c.paid });

  /** Ard arda zamanında ödenen ay sayısı: bu ay ödendiyse bu aydan, değilse geçen aydan geriye. */
  function onTimeStreak(card, today) {
    let m = monthKey(today);
    if (!card.paid.includes(m)) m = shiftMonth(m, -1);
    let n = 0;
    while (card.paid.includes(m)) { n++; m = shiftMonth(m, -1); }
    return n;
  }
  /** Açılış tarihi girilen kartların ortalama yaşı (yıl); yoksa null. */
  function avgAgeYears(cards, today) {
    const ds = cards.filter((c) => c.opened && c.opened <= today).map((c) => daysBetween(c.opened, today));
    return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length / 365.25 : null;
  }

  /**
   * Borç kapatma planı (aynı para birimindeki kartlar). debts: [{id, name, balance, rate(aylık %)}].
   * Her ay: faiz eklenir → her karta asgari (faiz + bakiyenin %1'i) → kalan bütçe sıradaki hedefe.
   * method: 'avalanche' (yüksek faiz önce) | 'snowball' (küçük borç önce).
   */
  function payoffPlan(debts, budget, method) {
    const ds = debts.filter((d) => d.balance > 0).map((d) => ({ ...d, bal: d.balance, r: (d.rate || 0) / 100, done: null }));
    if (!ds.length) return { ok: true, months: 0, interest: 0, order: [], first: [] };
    const minOf = (d) => Math.min(d.bal, d.bal * d.r + d.bal * 0.01);
    let interest = 0, month = 0, first = null;
    const rank = (a, b) => (method === 'snowball' ? a.bal - b.bal || b.r - a.r : b.r - a.r || a.bal - b.bal);
    while (ds.some((d) => d.bal > 0.005) && month < 600) {
      month++;
      const pays = new Map();
      for (const d of ds) if (d.bal > 0) { const i = d.bal * d.r; d.bal += i; interest += i; }
      const live = ds.filter((d) => d.bal > 0.005);
      const need = live.reduce((a, d) => a + minOf(d), 0);
      if (budget + 1e-9 < need) return { ok: false, need: round2(need), months: null, interest: null, order: [], first: [] };
      let extra = budget;
      for (const d of live) { const m = minOf(d); d.bal -= m; extra -= m; pays.set(d.id, m); }
      for (const d of live.sort(rank)) {
        if (extra <= 0) break;
        const p = Math.min(extra, d.bal); d.bal -= p; extra -= p; pays.set(d.id, (pays.get(d.id) || 0) + p);
      }
      for (const d of ds) if (d.done === null && d.bal <= 0.005) { d.bal = 0; d.done = month; }
      if (!first) first = ds.map((d) => ({ id: d.id, pay: round2(pays.get(d.id) || 0) }));
    }
    if (month >= 600) return { ok: false, need: null, months: null, interest: null, order: [], first: [] };
    return { ok: true, months: month, interest: round2(interest), order: [...ds].sort((a, b) => a.done - b.done).map((d) => ({ id: d.id, name: d.name, month: d.done })), first };
  }

  /**
   * Kredi puanı karnesi (bir para birimindeki kartlar için). Her madde: {id, level: good|warn|bad, value}.
   * active: puan için takip edilen kartların hepsi bu dönem kullanıldı mı; util: toplam oran;
   * ontime: son ödemesi geçmiş kartlarda bu ay ödendi işareti; age: ortalama hesap yaşı (yıl).
   */
  function creditReport(cards, expenses, today, cur) {
    const cs = cards.filter((c) => c.cur === cur);
    if (!cs.length) return null;
    const keep = cs.filter((c) => c.keep).map((c) => keepStatus(c, expenses, today));
    const unused = keep.filter((k) => k.level !== 'ok').length, urgent = keep.some((k) => k.level === 'urgent');
    const u = utilization(cs, cur, today);
    const m = monthKey(today);
    const late = cs.filter((c) => dueDate({ day: c.dueDay }, m) < today && !isPaid(c, m) && valueAt(c, today) > 0).length;
    const age = avgAgeYears(cs, today);
    return [
      { id: 'active', level: !keep.length ? 'warn' : unused === 0 ? 'good' : urgent ? 'bad' : 'warn', value: keep.length ? keep.length - unused + '/' + keep.length : null },
      { id: 'util', level: u.ratio < 0.1 ? 'good' : u.ratio < 0.3 ? 'warn' : 'bad', value: u.ratio },
      { id: 'ontime', level: late ? 'bad' : 'good', value: late },
      { id: 'age', level: age === null ? 'warn' : age >= 2 ? 'good' : age >= 1 ? 'warn' : 'bad', value: age },
    ];
  }

  // ---- Kredi puanı (elle girilir) ----
  function validateScore(raw) {
    const r = raw || {};
    const value = Number(String(r.value ?? '').trim());
    const errors = [];
    if (!isDate(r.date)) errors.push('Tarih geçersiz');
    if (!Number.isInteger(value) || value < 300 || value > 850) errors.push('Puan 300–850 arasında bir tam sayı olmalı');
    return errors.length ? { ok: false, errors } : { ok: true, errors, value: { date: r.date, value } };
  }

  // ---- Krediler ----
  // Vergiler faiz üzerinden; varsayılanlar arama özetinden, kullanıcı değiştirebilir (KARARLAR K-18)
  const LOAN_TYPES = [
    { id: 'ihtiyac', name: 'İhtiyaç', kkdf: 15, bsmv: 15 }, { id: 'tasit', name: 'Taşıt', kkdf: 15, bsmv: 15 },
    { id: 'konut', name: 'Konut', kkdf: 0, bsmv: 0 }, { id: 'diger', name: 'Diğer', kkdf: 0, bsmv: 0 },
  ];
  /** Aylık efektif oran (vergiler dahil), ondalık. */
  const effRate = (rate, kkdf, bsmv) => (rate / 100) * (1 + (kkdf + bsmv) / 100);
  /** Eşit taksit (annüite). */
  const installment = (P, r, n) => (r > 0 ? (P * r) / (1 - Math.pow(1 + r, -n)) : P / n);
  const addMonths = (date, k) => dueDate({ day: Number(date.slice(8)) }, shiftMonth(monthKey(date), k));

  function validateLoan(raw) {
    const r = raw || {}, errors = [];
    const name = String(r.name ?? '').trim().slice(0, 40);
    if (!name) errors.push('Ad boş olamaz');
    if (!LOAN_TYPES.some((t) => t.id === r.type)) errors.push('Kredi türü seçilmeli');
    const principal = parseAmount(r.principal), rate = parseAmount(r.rate), months = Number(r.months);
    const kkdf = blank(r.kkdf) ? 0 : parseAmount(r.kkdf), bsmv = blank(r.bsmv) ? 0 : parseAmount(r.bsmv);
    if (!(principal > 0) || principal > 1e12) errors.push('Kredi tutarı sıfırdan büyük olmalı');
    if (!(rate >= 0) || rate > 20) errors.push('Aylık faiz 0 ile 20 arasında olmalı (ör. 3,49)');
    if (!Number.isInteger(months) || months < 1 || months > 360) errors.push('Vade 1–360 ay olmalı');
    if (!(kkdf >= 0 && kkdf <= 100) || !(bsmv >= 0 && bsmv <= 100)) errors.push('Vergi oranları 0–100 olmalı');
    if (!isDate(r.first)) errors.push('İlk taksit tarihi geçersiz');
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, type: r.type, bank: String(r.bank || '').trim().slice(0, 40),
      principal: round2(principal), rate, months, kkdf, bsmv, first: r.first } };
  }

  /** Ödeme planı: [{no, date, payment, interest, tax, principal, remaining}] + toplamlar. */
  function loanPlan(l) {
    const rr = l.rate / 100, r = effRate(l.rate, l.kkdf, l.bsmv), pay = round2(installment(l.principal, r, l.months));
    const rows = [];
    let rem = l.principal, ti = 0, tt = 0;
    for (let i = 1; i <= l.months; i++) {
      const interest = round2(rem * rr), tax = round2(interest * (l.kkdf + l.bsmv) / 100);
      let principal = round2(pay - interest - tax), payment = pay;
      if (i === l.months || principal > rem) { principal = round2(rem); payment = round2(principal + interest + tax); }
      rem = round2(rem - principal); ti += interest; tt += tax;
      rows.push({ no: i, date: addMonths(l.first, i - 1), payment, interest, tax, principal, remaining: Math.max(0, rem) });
    }
    const total = round2(rows.reduce((a, x) => a + x.payment, 0));
    return { payment: pay, total, interest: round2(ti), tax: round2(tt), cost: round2(total - l.principal), rows };
  }
  /** Bugüne göre: ödenen taksit (vadesi gelmiş), kalan anapara, sıradaki taksit, bitiş. */
  function loanStatus(l, today) {
    // vadesi bugün olan taksit henüz ödenmemiş sayılır
    const p = loanPlan(l), done = p.rows.filter((x) => x.date < today);
    const last = done[done.length - 1], next = p.rows[done.length] || null;
    return { paid: done.length, months: l.months, remaining: last ? last.remaining : l.principal, next, end: p.rows[p.rows.length - 1].date, payment: p.payment,
      paidTotal: round2(done.reduce((a, x) => a + x.payment, 0)), plan: p };
  }
  /** Net servet için borç kalemi: çekildiği ay anapara, her taksitte kalan anapara. */
  function loanAsDebt(l) {
    const p = loanPlan(l);
    return { kind: 'debt', type: 'loan', cur: 'TRY', history: [{ date: addMonths(l.first, -1), value: l.principal }, ...p.rows.map((x) => ({ date: x.date, value: x.remaining }))] };
  }

  // ---- Hedefler ----
  // type: net (net servet ≥ hedef), item (bir varlık ≥ hedef), debt (toplam borç → 0; base: başlangıç borcu)
  function validateGoal(raw) {
    const r = raw || {}, errors = [];
    const name = String(r.name ?? '').trim().slice(0, 40);
    if (!name) errors.push('Ad boş olamaz');
    if (!['net', 'item', 'debt'].includes(r.type)) errors.push('Hedef türü seçilmeli');
    const target = r.type === 'debt' ? 0 : parseAmount(r.target);
    if (r.type !== 'debt' && !(target > 0)) errors.push('Hedef tutar sıfırdan büyük olmalı');
    if (r.type === 'item' && !r.item) errors.push('Bir varlık seçilmeli');
    if (r.by && !isDate(r.by)) errors.push('Hedef tarihi geçersiz');
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, type: r.type, target: round2(target),
      item: r.type === 'item' ? String(r.item) : null, base: Number(r.base) > 0 ? round2(Number(r.base)) : 0, by: r.by || null, created: isDate(r.created) ? r.created : null } };
  }
  /** İlerleme 0..1, şu anki değer, kalan; tarih varsa ayda gereken artış. now: ilgili güncel değer (₺). */
  function goalProgress(g, now, today) {
    const p = g.type === 'debt' ? (g.base > 0 ? 1 - now / g.base : now <= 0 ? 1 : 0) : now / g.target;
    const left = g.type === 'debt' ? Math.max(0, now) : Math.max(0, g.target - now);
    let monthly = null;
    if (g.by && left > 0) {
      const months = Math.max(1, (Number(g.by.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(g.by.slice(5, 7)) - Number(today.slice(5, 7)));
      monthly = round2(left / months);
    }
    return { progress: Math.max(0, Math.min(1, p)), left: round2(left), monthly, done: left <= 0 };
  }

  // ---- Harcamalar ----
  const EXP_CATS = [
    { id: 'market', name: 'Market', color: '#34c759', kw: ['migros', 'a101', 'bim ', 'bim a', 'şok', 'sok market', 'carrefour', 'file market', 'macro', 'getir', 'walmart', 'costco', 'kroger', 'whole foods', 'trader joe', 'target', 'aldi', 'safeway', 'publix', 'grocery'] },
    { id: 'food', name: 'Yemek', color: '#ff9500', kw: ['yemeksepeti', 'trendyol yemek', 'restoran', 'restaurant', 'cafe', 'kafe', 'starbucks', 'burger', 'pizza', 'mcdonald', 'kfc', 'doordash', 'uber eats', 'grubhub', 'chipotle', 'dunkin', 'kahve', 'coffee'] },
    { id: 'transport', name: 'Ulaşım', color: '#5ac8fa', kw: ['shell', 'opet', 'bp ', 'petrol ofisi', 'total', 'aytemiz', 'akaryakıt', 'uber', 'lyft', 'bitaksi', 'istanbulkart', 'otopark', 'parking', 'chevron', 'exxon', 'gas', 'fuel', 'hgs', 'ogs'] },
    { id: 'bills', name: 'Fatura', color: '#ffcc00', kw: ['turkcell', 'vodafone', 'türk telekom', 'turk telekom', 'superonline', 'enerjisa', 'elektrik', 'doğalgaz', 'igdaş', 'iski', 'su idaresi', 'at&t', 'verizon', 't-mobile', 'comcast', 'xfinity', 'electric', 'utility'] },
    { id: 'subs', name: 'Abonelik', color: '#af52de', kw: ['netflix', 'spotify', 'youtube', 'apple.com', 'icloud', 'disney', 'amazon prime', 'blutv', 'exxen', 'hbo', 'chatgpt', 'openai', 'claude', 'anthropic', 'google storage'] },
    { id: 'shopping', name: 'Alışveriş', color: '#ff2d55', kw: ['trendyol', 'hepsiburada', 'amazon', 'n11', 'zara', 'h&m', 'lcw', 'koton', 'mavi', 'boyner', 'ikea', 'teknosa', 'mediamarkt', 'best buy', 'ebay', 'etsy'] },
    { id: 'health', name: 'Sağlık', color: '#ff3b30', kw: ['eczane', 'pharmacy', 'hastane', 'hospital', 'cvs', 'walgreens', 'klinik', 'clinic', 'diş', 'dental'] },
    { id: 'fun', name: 'Eğlence', color: '#5856d6', kw: ['sinema', 'cinema', 'biletix', 'passo', 'steam', 'playstation', 'xbox', 'ticketmaster', 'amc', 'bar ', 'pub'] },
    { id: 'travel', name: 'Seyahat', color: '#30b0c7', kw: ['thy', 'turkish airlines', 'pegasus', 'ajet', 'airbnb', 'booking', 'hotel', 'otel', 'delta', 'united', 'american air', 'southwest', 'expedia'] },
    { id: 'other', name: 'Diğer', color: '#8e8e93', kw: [] },
  ];
  const lcTr = (x) => String(x).toLocaleLowerCase('tr');
  /** Açıklamadan kategori tahmini; bulamazsa 'other'. */
  function guessCat(desc) {
    // Türkçe küçültmede I → ı olur (MIGROS → mıgros); anahtarlarla eşleşsin diye ı → i
    const d = ' ' + lcTr(desc).replace(/ı/g, 'i') + ' ';
    for (const c of EXP_CATS) if (c.kw.some((k) => d.includes(k))) return c.id;
    return 'other';
  }
  /** Ödeme kaynağı: nakit/banka varlığı, kredi kartı ya da (borç olarak yazılan) kişi kalemi. */
  const validFrom = (f) => !!f && ['cash', 'bank', 'card', 'person'].includes(f.k) && typeof f.id === 'string' && f.id.length > 0;
  function validateExpense(raw) {
    const r = raw || {}, errors = [];
    const amount = parseAmount(r.amount);
    if (!(amount > 0) || amount > 1e10) errors.push('Tutar sıfırdan büyük olmalı');
    if (!isDate(r.date)) errors.push('Tarih geçersiz');
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), date: r.date, amount: round2(amount), cur: r.cur === 'USD' ? 'USD' : 'TRY',
      cat: EXP_CATS.some((c) => c.id === r.cat) ? r.cat : 'other', note: String(r.note || '').trim().slice(0, 80), src: r.src === 'import' ? 'import' : 'manual',
      card: typeof r.card === 'string' && r.card ? r.card : null, ...(r.dad === true ? { dad: true } : {}),
      ...(validFrom(r.from) ? { from: { k: r.from.k, id: r.from.id } } : {}), ...(Number.isFinite(r.t) && r.t > 0 ? { t: r.t } : {}) } };
  }
  /** Hızlı harcama önerileri: elle girilmiş notlu ₺ harcamalar; en sık, sonra en yeni. Tutar ve kategori son kayıttan. */
  function quickNotes(expenses, n = 4) {
    const map = new Map();
    for (const e of [...expenses].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t || 0) - (b.t || 0)))) {
      if (!e.note || e.src !== 'manual' || e.dad || e.cur !== 'TRY') continue;
      const k = lcTr(e.note), old = map.get(k);
      map.delete(k); map.set(k, { note: e.note, amount: e.amount, cat: e.cat, count: old ? old.count + 1 : 1 });
    }
    return [...map.values()].reverse().sort((a, b) => b.count - a.count).slice(0, n);
  }
  const expKey = (e) => `${e.date}|${e.cur}|${e.amount}|${lcTr(e.note)}`;
  /**
   * Ayın harcamaları (₺'ye çevrilmiş) kategoriye göre, büyükten küçüğe.
   * dad=false (varsayılan): yalnızca kendi harcamalarım; dad=true: babamın kartından yapılanlar
   * (o kartı babam ödediği için bütçeye, rapora ve limitlere girmez).
   */
  function monthExpenses(list, month, rate, dad = false) {
    return periodExpenses(list, month + '-01', monthEnd(month), rate, dad);
  }
  /** from..to (dahil) arası harcamalar; monthExpenses ile aynı biçimde. */
  function periodExpenses(list, from, to, rate, dad = false) {
    const m = new Map(); let total = 0;
    for (const e of list) if (e.date >= from && e.date <= to && !!e.dad === dad) { const v = toTry(e.amount, e.cur, rate); total += v; m.set(e.cat, (m.get(e.cat) || 0) + v); }
    return { total: round2(total), cats: [...m].map(([cat, v]) => ({ cat, total: round2(v), share: total ? v / total : 0 })).sort((a, b) => b.total - a.total) };
  }

  /** "1,234.56" (ABD) ve "1.234,56" (TR), "(12.50)", "$12", "-12" → sayı (işaretli); olmazsa NaN. */
  function parseMoneyFlex(v) {
    let s = String(v ?? '').trim();
    const neg = /^\(.*\)$/.test(s) || /^-|-$/.test(s.replace(/[^\d,.\-()]/g, ''));
    s = s.replace(/[^\d.,]/g, '');
    if (!s) return NaN;
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (lc > -1) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (ld > -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? (neg ? -n : n) : NaN;
  }
  /** Tarih: YYYY-AA-GG, GG.AA.YYYY, AA/GG/YYYY (us) veya GG/AA/YYYY. */
  function parseDateFlex(v, us) {
    const s = String(v ?? '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    let y, mo, d;
    if (m) [, y, mo, d] = m;
    else if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/))) {
      [, d, mo, y] = m;
      if (s.includes('/') && us) [d, mo] = [mo, d];
      if (y.length === 2) y = '20' + y;
    } else return null;
    const out = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return isDate(out) ? out : null;
  }
  /** Basit CSV satır ayırıcı (tırnak destekli). */
  function csvRows(text, sep) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  const H_DATE = /^(transaction date|trans\.? date|date|posted date|post date|işlem tarihi|tarih)$/i;
  const H_DESC = /^(description|merchant|payee|name|açıklama|aciklama|işlem açıklaması|işlem|islem|detay)$/i;
  const H_AMT = /^(amount|tutar|işlem tutarı|tutar \(tl\)|tutar\(tl\)|debit|harcama)$/i;
  const SKIP = /(payment|autopay|ödeme|odeme|iade|refund|return|credit adj|faiz|interest charge|thank you)/i;
  /**
   * Kart ekstresi CSV'sinden harcamalar. Başlıktan tarih/açıklama/tutar sütunlarını bulur;
   * harcama işaretini çoğunluktan çıkarır, ödeme/iade satırlarını atlar. cur: 'USD' | 'TRY'.
   */
  function parseStatement(text, cur) {
    text = String(text).replace(/^﻿/, '');
    const first = text.split(/\r?\n/).find((l) => l.trim()) || '';
    const sep = [';', '\t', ','].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = csvRows(text, sep);
    const hi = rows.findIndex((r) => r.some((c) => H_DATE.test(c.trim())) && r.some((c) => H_AMT.test(c.trim())));
    if (hi < 0) throw new Error('Başlık satırı bulunamadı (Tarih, Açıklama, Tutar sütunları gerekli)');
    const head = rows[hi].map((c) => c.trim());
    const iD = head.findIndex((c) => H_DATE.test(c)), iA = head.findIndex((c) => H_AMT.test(c)), iN = head.findIndex((c) => H_DESC.test(c));
    const us = cur === 'USD', raw = [];
    for (const r of rows.slice(hi + 1)) {
      const date = parseDateFlex(r[iD], us), amt = parseMoneyFlex(r[iA]), desc = iN >= 0 ? (r[iN] || '').trim() : '';
      if (date && Number.isFinite(amt) && amt !== 0) raw.push({ date, amt, desc });
    }
    if (!raw.length) throw new Error('Dosyada harcama satırı bulunamadı');
    const pos = raw.filter((x) => x.amt > 0).length, sign = pos >= raw.length - pos ? 1 : -1;
    const out = [], skipped = { payments: 0 };
    for (const x of raw) {
      if (Math.sign(x.amt) !== sign || SKIP.test(x.desc)) { skipped.payments++; continue; }
      out.push({ date: x.date, amount: round2(Math.abs(x.amt)), cur: us ? 'USD' : 'TRY', cat: guessCat(x.desc), note: x.desc.slice(0, 80), src: 'import' });
    }
    return { expenses: out, skipped: skipped.payments };
  }
  /** Yinelenenleri atarak ekler: {list, added, dup}. */
  function mergeExpenses(list, incoming) {
    const keys = new Set(list.map(expKey)); let added = 0, dup = 0; const out = [...list];
    for (const e of incoming) {
      const v = validateExpense(e); if (!v.ok) continue;
      const k = expKey(v.value); if (keys.has(k)) { dup++; continue; }
      keys.add(k); out.push(v.value); added++;
    }
    return { list: out, added, dup };
  }

  // ---- Gelirler ----
  const INC_CATS = [
    { id: 'salary', name: 'Maaş', color: '#34c759' }, { id: 'grant', name: 'Burs', color: '#5e5ce6' },
    { id: 'gig', name: 'Günlük iş', color: '#ff9500' }, { id: 'sale', name: 'Satış', color: '#30b0c7' },
    { id: 'gift', name: 'Hediye', color: '#ff2d55' }, { id: 'other', name: 'Diğer', color: '#8e8e93' },
  ];
  /** Düzenli gelir: sabit ödeme gibi (ad, tutar, ayın günü, alındı ayları) + para birimi. */
  function validateIncome(raw) {
    const v = validatePayment(raw);
    if (v.ok) { v.value.cur = raw && raw.cur === 'USD' ? 'USD' : 'TRY'; cashBankOnly(v.value); }
    return v;
  }
  /** Gelir yalnızca nakit/banka hesabına yatar. */
  const cashBankOnly = (v) => { if (v.from && v.from.k !== 'cash' && v.from.k !== 'bank') delete v.from; };

  /**
   * "Ödendi/alındı" işaretinin para hareketi. flows'tan bu kaydın o ayki hareketini çıkarır; on ve kayıtta kaynak
   * varsa yenisini ekler. Hareket kayıttan ayrı durur: kayıt sonradan silinse de ödenen para geri gelmez.
   */
  function setFlow(flows, rec, month, on, date, t, inc) {
    const id = `${rec.id}:${month}`, rest = flows.filter((f) => f.id !== id);
    if (!on || !rec.from) return rest;
    return [...rest, { id, date, t, amount: rec.amount, cur: rec.cur || 'TRY', from: rec.from, ...(inc ? { inc: true } : {}) }];
  }
  function validateFlow(raw) {
    const v = validateExpense(raw);
    if (!v.ok || !v.value.from || typeof raw.id !== 'string') return { ok: false, errors: ['Hareket geçersiz'] };
    const { id, date, t, amount, cur, from } = v.value;
    return { ok: true, errors: [], value: { id, date, t, amount, cur, from, ...(raw.inc === true ? { inc: true } : {}) } };
  }

  /** Tek seferlik (ek) gelir. */
  function validateExtra(raw) {
    const v = validateExpense({ ...(raw || {}), cat: 'other' });
    if (v.ok) { v.value.cat = INC_CATS.some((c) => c.id === (raw && raw.cat)) ? raw.cat : 'other'; delete v.value.src; delete v.value.card; cashBankOnly(v.value); }
    return v;
  }

  /**
   * Aylık rapor (ekstre). d: {incomes, extras, expenses, payments, loans}; tutarlar ₺.
   * Gider = harcamalar + sabit ödemeler + o ay vadesi gelen kredi taksitleri.
   */
  function monthReport(d, month, rate, nowMonth) {
    const T = (v, cur) => toTry(v, cur, rate);
    // Geçmiş aylarda yalnızca "alındı" işaretli düzenli gelir sayılır; bu ay ve sonrası beklenen gelirdir
    const rec = (d.incomes || []).map((i) => ({ name: i.name, amount: T(i.amount, i.cur), got: isPaid(i, month) }))
      .filter((x) => x.got || !nowMonth || month >= nowMonth);
    const ext = (d.extras || []).filter((e) => e.date.slice(0, 7) === month).map((e) => ({ name: e.note || e.cat, cat: e.cat, date: e.date, amount: T(e.amount, e.cur) }));
    const ex = monthExpenses(d.expenses || [], month, rate);
    const fixed = monthTotal(d.payments || []);
    const loans = (d.loans || []).flatMap((l) => loanPlan(l).rows.filter((r) => r.date.slice(0, 7) === month).map((r) => ({ name: l.name, amount: r.payment })));
    const sum = (a) => round2(a.reduce((x, y) => x + y.amount, 0));
    const income = round2(sum(rec) + sum(ext)), loanTotal = sum(loans);
    const spend = round2(ex.total + fixed + loanTotal);
    return { month, income, recurring: sum(rec), extra: sum(ext), rec, ext, expenses: ex.total, cats: ex.cats, fixed, loans, loanTotal, spend,
      net: round2(income - spend), saving: income > 0 ? (income - spend) / income : null };
  }
  /**
   * Yıl özeti, yalnız gerçekleşenler: alındı gelirler + ek gelirler; harcamalar + ödendi sabit ödemeler + vadesi gelmiş
   * taksitler. İlk kayıt ayından önceki ve gelecek aylar yok. d: store verisi; tutarlar ₺.
   */
  function yearReport(d, year, rate, today) {
    const marks = [...(d.expenses || []), ...(d.extras || [])].map((e) => monthKey(e.date))
      .concat([...(d.incomes || []), ...(d.payments || [])].flatMap((x) => x.paid));
    const now = monthKey(today), first = marks.sort()[0] || now, months = [], cats = new Map();
    for (let i = 1; i <= 12; i++) {
      const m = `${year}-${String(i).padStart(2, '0')}`;
      if (m < first || m > now) continue;
      const T = (list) => list.reduce((a, x) => a + toTry(x.amount, x.cur || 'TRY', rate), 0);
      const ex = monthExpenses(d.expenses || [], m, rate);
      for (const c of ex.cats) cats.set(c.cat, (cats.get(c.cat) || 0) + c.total);
      const income = round2(T((d.incomes || []).filter((x) => isPaid(x, m))) + T((d.extras || []).filter((e) => monthKey(e.date) === m)));
      const loans = (d.loans || []).flatMap((l) => loanPlan(l).rows.filter((r) => monthKey(r.date) === m && r.date <= today)).reduce((a, r) => a + r.payment, 0);
      const spend = round2(ex.total + T((d.payments || []).filter((p) => isPaid(p, m))) + loans);
      months.push({ month: m, income, spend, net: round2(income - spend) });
    }
    const sum = (k) => round2(months.reduce((a, x) => a + x[k], 0));
    const top = months.reduce((a, x) => (x.spend > (a ? a.spend : 0) ? x : a), null);
    return { year, firstYear: Number(first.slice(0, 4)), months, income: sum('income'), spend: sum('spend'), net: sum('net'), top,
      cats: [...cats].map(([cat, total]) => ({ cat, total: round2(total) })).sort((a, b) => b.total - a.total) };
  }
  /** Raporu CSV'ye çevirir (Excel/Numbers açar; ; ayraç, UTF-8 BOM). */
  function reportCSV(r, labels) {
    const q = (x) => (/[;"\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
    const n = (v) => String(round2(v)).replace('.', ',');
    const L = [['Bölüm', 'Kalem', 'Tutar (TL)']];
    for (const x of r.rec) L.push(['Düzenli gelir', x.name + (x.got ? '' : ' (alınmadı)'), n(x.amount)]);
    for (const x of r.ext) L.push(['Ek gelir', `${x.date} ${x.name}`, n(x.amount)]);
    for (const x of r.cats) L.push(['Harcama', (labels && labels[x.cat]) || x.cat, n(-x.total)]);
    if (r.fixed) L.push(['Sabit ödemeler', 'Toplam', n(-r.fixed)]);
    for (const x of r.loans) L.push(['Kredi taksiti', x.name, n(-x.amount)]);
    L.push(['Toplam', 'Gelir', n(r.income)], ['Toplam', 'Gider', n(-r.spend)], ['Toplam', 'Net', n(r.net)]);
    return '﻿' + L.map((row) => row.map(q).join(';')).join('\r\n') + '\r\n';
  }

  // ---- Abonelikler ----
  /** Abonelik özeti ve 3 gün içinde biten denemeler. */
  function subsSummary(payments, today) {
    const subs = payments.filter((p) => p.sub);
    const monthly = round2(subs.reduce((a, p) => a + p.amount, 0));
    const trials = subs.filter((p) => p.trial).map((p) => ({ p, days: daysBetween(today, p.trial) })).filter((x) => x.days >= 0 && x.days <= 3);
    return { count: subs.length, monthly, yearly: round2(monthly * 12), trials };
  }

  /**
   * Harcama içgörüsü: bu ay (bugüne kadar) vs geçen ayın aynı günlerine kadar, kategori başına.
   * Adil karşılaştırma için geçen ayın ilk N günü alınır. En büyük artış/azalış (≥ ₺100 ve ≥ %20) döner.
   */
  function spendInsight(expenses, today, rate) {
    const m = monthKey(today), pm = shiftMonth(m, -1), day = Number(today.slice(8));
    const cut = `${pm}-${String(Math.min(day, daysInMonth(pm))).padStart(2, '0')}`;
    const sum = (f) => { const map = new Map(); for (const e of expenses) if (!e.dad && f(e)) map.set(e.cat, (map.get(e.cat) || 0) + toTry(e.amount, e.cur, rate)); return map; };
    const now = sum((e) => e.date.slice(0, 7) === m && e.date <= today), prev = sum((e) => e.date.slice(0, 7) === pm && e.date <= cut);
    const out = [];
    for (const cat of new Set([...now.keys(), ...prev.keys()])) {
      const a = now.get(cat) || 0, b = prev.get(cat) || 0, d = a - b;
      if (b > 0 && Math.abs(d) >= 100 && Math.abs(d) / b >= 0.2) out.push({ cat, now: round2(a), prev: round2(b), diff: round2(d), pct: d / b });
    }
    return out.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))[0] || null;
  }

  // ---- Kategori limitleri ----
  /** limits: {kategori: aylık ₺}. level: ok (<%80), warn (%80–100), over (>%100). */
  function categoryBudgets(expenses, month, rate, limits) {
    const spent = new Map(monthExpenses(expenses, month, rate).cats.map((c) => [c.cat, c.total]));
    return Object.entries(limits || {}).filter(([, l]) => l > 0).map(([cat, limit]) => {
      const s = spent.get(cat) || 0, ratio = s / limit;
      return { cat, limit, spent: s, ratio, left: round2(limit - s), level: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok' };
    }).sort((a, b) => b.ratio - a.ratio);
  }

  // ---- Ay sonu tahmini ("bugün ne kadar harcayabilirim") ----
  /**
   * Bu ay: beklenen gelir − sabit ödemeler − kredi taksitleri − şimdiye kadarki harcama = kalan;
   * kalan / kalan gün (bugün dahil) = günlük harcanabilir. Ortalama günlük harcamayla ay sonu neti tahmin edilir.
   */
  function forecast(d, today, rate) {
    const m = monthKey(today), dim = daysInMonth(m), day = Number(today.slice(8)), left = dim - day + 1;
    const r = monthReport(d, m, rate, m);
    const spent = r.expenses, avg = spent / day;
    const free = round2(r.income - r.fixed - r.loanTotal - spent);
    return { income: r.income, committed: round2(r.fixed + r.loanTotal), spent, daysLeft: left, dailyAvg: round2(avg),
      safeDaily: left > 0 ? round2(Math.max(0, free) / left) : 0, free,
      projectedSpend: round2(spent + avg * (dim - day)), projectedNet: round2(r.income - r.fixed - r.loanTotal - (spent + avg * (dim - day))) };
  }

  // ---- Uygulama kilidi ----
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const validPin = (pin) => /^\d{4}$/.test(String(pin));
  /** Şifre özeti: SHA-256(tuz + şifre), 1000 tur. Veriyi şifrelemez; yalnızca şifreyi düz saklamamak için. */
  async function hashPin(pin, salt) {
    let h = new TextEncoder().encode(salt + ':' + pin);
    for (let i = 0; i < 1000; i++) h = await crypto.subtle.digest('SHA-256', h);
    return hex(h);
  }
  const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

  // ---- Dönemler: gün / hafta (Pazartesi başlar) / ay ----
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const weekday = (d) => (new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay() + 6) % 7; // Pzt=0 … Paz=6
  const weekStart = (d) => addDays(d, -weekday(d));
  /** period: 'day' | 'week' | 'month'; date içinde bulunduğu dönemin {from, to} aralığı (dahil). */
  function periodRange(period, date) {
    if (period === 'day') return { from: date, to: date };
    if (period === 'week') { const f = weekStart(date); return { from: f, to: addDays(f, 6) }; }
    const m = monthKey(date);
    return { from: m + '-01', to: monthEnd(m) };
  }
  /** Dönemi n adım ileri/geri kaydırır (ay: gün kısa aya sığdırılır). */
  function shiftPeriod(period, date, n) {
    if (period === 'day') return addDays(date, n);
    if (period === 'week') return addDays(date, 7 * n);
    const m = shiftMonth(monthKey(date), n);
    return `${m}-${String(Math.min(Number(date.slice(8)), daysInMonth(m))).padStart(2, '0')}`;
  }

  // ---- Ödeme kaynağı: bakiyeler harcamalardan türetilir ----
  // Harcamanın etkisi değer geçmişine YAZILMAZ; kaynağın "etkin" geçmişi = elle girilen son değer + ondan sonraki
  // harcamaların etkisi. Böylece düzenleme / silme / geri al / kaynak değiştirme kendiliğinden doğru olur ve
  // geçmişe tarihli harcamalar net servet grafiğinde tutarlı kalır. (KARARLAR K-27)
  const conv = (a, from, to, rate) => (from === to ? a : from === 'TRY' ? (rate > 0 ? a / rate : 0) : a * (rate > 0 ? rate : 0));
  /** x (etki), b (elle girilen kayıt)ten sonra mı? Aynı günde oluşturulma zamanına (t) bakılır. */
  const laterThan = (b, x) => x.date > b.date || (x.date === b.date && (x.t || 0) > (b.t || 0));
  function deriveHistory(base, deltas, clamp) {
    const dates = [...new Set([...base.map((e) => e.date), ...deltas.map((x) => x.date)])].sort();
    const out = [];
    for (const d of dates) {
      let b = null;
      for (const e of base) if (e.date <= d) b = e;
      if (!b) continue; // kalem o tarihte henüz yoktu
      let v = b.value;
      for (const x of deltas) if (x.date <= d && laterThan(b, x)) v += x.delta;
      v = round2(clamp ? Math.max(0, v) : v);
      out.push(b.date === d ? { ...b, value: v } : { date: d, value: v });
    }
    return out.length ? out : base;
  }
  /**
   * Harcama (from) ve kart ödemeleri (cardPays) etkisini uygular; yeni {items, cards} döner (girdi değişmez).
   * gelir (extras, inc hareketi): + tutar; nakit/banka: − tutar; kredi kartı: + tutar (borç artar); kişi (borç kalemi): + tutar; kart ödemesi: banka −, kart −.
   */
  function applyEffects(items, cards, expenses, cardPays, rate, flows, extras) {
    const D = new Map();
    const add = (key, x) => { if (!D.has(key)) D.set(key, []); D.get(key).push(x); };
    const itemCur = new Map(items.map((i) => [i.id, i.cur])), cardCur = new Map(cards.map((c) => [c.id, c.cur]));
    const incoming = (extras || []).map((e) => ({ ...e, inc: true }));
    for (const e of [...(expenses || []), ...(flows || []), ...incoming]) {
      const f = e.from; if (!f) continue;
      const ev = { date: e.date, t: e.t };
      if (e.inc) { if (itemCur.has(f.id)) add('i:' + f.id, { ...ev, delta: conv(e.amount, e.cur, itemCur.get(f.id), rate) }); }
      else if ((f.k === 'cash' || f.k === 'bank' || f.k === 'person') && itemCur.has(f.id)) add('i:' + f.id, { ...ev, delta: (f.k === 'person' ? 1 : -1) * conv(e.amount, e.cur, itemCur.get(f.id), rate) });
      else if (f.k === 'card' && cardCur.has(f.id)) add('c:' + f.id, { ...ev, delta: conv(e.amount, e.cur, cardCur.get(f.id), rate) });
    }
    for (const p of cardPays || []) {
      const ev = { date: p.date, t: p.t }, cc = cardCur.get(p.card);
      if (!cc) continue;
      add('c:' + p.card, { ...ev, delta: -p.amount });
      if (itemCur.has(p.bank)) add('i:' + p.bank, { ...ev, delta: -conv(p.amount, cc, itemCur.get(p.bank), rate) });
    }
    const wrap = (list, key, debt) => list.map((x) => (D.has(key(x)) ? { ...x, history: deriveHistory(x.history, D.get(key(x)), debt(x)) } : x));
    return { items: wrap(items, (i) => 'i:' + i.id, (i) => i.kind === 'debt'), cards: wrap(cards, (c) => 'c:' + c.id, () => true) };
  }
  /** Kart ödemesi: bankadan karta (iki kalem birlikte). amount kartın para biriminde. */
  function validateCardPay(raw) {
    const r = raw || {}, errors = [];
    const amount = parseAmount(r.amount);
    if (!(amount > 0) || amount > 1e10) errors.push('Tutar sıfırdan büyük olmalı');
    if (!isDate(r.date)) errors.push('Tarih geçersiz');
    if (typeof r.card !== 'string' || !r.card) errors.push('Kart seçilmeli');
    if (typeof r.bank !== 'string' || !r.bank) errors.push('Banka hesabı seçilmeli');
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), date: r.date, amount: round2(amount), card: r.card, bank: r.bank, ...(Number.isFinite(r.t) && r.t > 0 ? { t: r.t } : {}) } };
  }

  // ---- Takvim (.ics) ----
  const icsText = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\r?\n/g, ' ');
  const ymd = (d) => d.replace(/-/g, '');
  /** Ayın d. günü; kısa aylarda son gün (RRULE: d>28 ise 28..d içinden en büyüğü). */
  function monthlyRule(d) {
    if (d <= 28) return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${d}`;
    const days = []; for (let x = 28; x <= d; x++) days.push(x);
    return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${days.join(',')};BYSETPOS=-1`;
  }
  /** Bugünden itibaren ayın d. gününe denk gelen ilk tarih (bugün dahil). */
  function firstOn(d, today) {
    const m = monthKey(today), x = dueDate({ day: d }, m);
    return x >= today ? x : dueDate({ day: d }, shiftMonth(m, 1));
  }
  /**
   * Her ay tekrarlayan tüm gün etkinlikleri: sabit ödemeler, kart son ödeme ve hesap kesim günleri.
   * Uyarılar: bir gün önce 09:00 ve o gün 09:00. events: [{uid, day, title, note}]
   */
  function buildICS(events, today, stamp) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Finans//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Finans ödemeleri'];
    for (const e of events) {
      const start = firstOn(e.day, today), end = calcNext(start);
      L.push('BEGIN:VEVENT', `UID:${e.uid}@finans`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
        monthlyRule(e.day), `SUMMARY:${icsText(e.title)}`);
      if (e.note) L.push(`DESCRIPTION:${icsText(e.note)}`);
      L.push('TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, 'TRIGGER:-PT15H', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, 'TRIGGER:PT9H', 'END:VALARM',
        'END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  /** RFC 5545: 75 bayttan uzun satırlar CRLF + boşlukla katlanır. */
  function fold(line) {
    const enc = new TextEncoder(), out = [];
    let cur = '', n = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  /** Bir sonraki gün (YYYY-AA-GG). */
  function calcNext(d) {
    const t = new Date(Date.parse(d + 'T00:00:00Z') + 864e5);
    return t.toISOString().slice(0, 10);
  }

  // Değişmez liste işlemleri
  const add = (list, x) => [...list, x];
  const replace = (list, id, x) => list.map((t) => (t.id === id ? { ...x, id } : t));
  const remove = (list, id) => list.filter((t) => t.id !== id);

  const api = {
    round2, isDate, isMonth, monthKey, shiftMonth, daysInMonth, monthEnd, todayStr, daysBetween, makeId, parseAmount,
    TYPES, typeInfo, typesOf, waitsByDefault, CURS, toTry, parseRate, MARKET, parseMarket, LINKS, revalue, validateEntry, upsertEntry, validateItem, lastEntry, valueAt, netWorthAt, monthlyNetWorth, byType, change,
    validatePayment, monthTotal, dueDate, isPaid, togglePaid, upcoming, paidSummary, add, replace, remove,
    addDays, weekStart, periodRange, shiftPeriod, periodExpenses, applyEffects, setFlow, validateFlow, validateCardPay, buildICS, monthlyRule, hashPin, newSalt, validPin, subsSummary, spendInsight, categoryBudgets, forecast, INC_CATS, validateIncome, validateExtra, monthReport, yearReport, reportCSV, LOAN_TYPES, effRate, installment, addMonths, validateLoan, loanPlan, loanStatus, loanAsDebt, validateGoal, goalProgress, EXP_CATS, guessCat, validateExpense, quickNotes, expKey, monthExpenses, parseMoneyFlex, parseDateFlex, csvRows, parseStatement, mergeExpenses, validateCard, cycleOf, cycleSpend, keepStatus, creditReport, payoffPlan, asDebt, utilLevel, utilization, payDownTo, nextClose, asPayment, onTimeStreak, avgAgeYears, validateScore,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).calc = api;
})(typeof window !== 'undefined' ? window : globalThis);

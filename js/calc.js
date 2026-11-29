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
    return { ok: true, errors, value: e };
  }

  /** Geçmişe kayıt ekler; aynı gün varsa üzerine yazar. Tarih sıralı yeni dizi döner. */
  function upsertEntry(history, entry) {
    return [...(history || []).filter((e) => e.date !== entry.date), entry].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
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
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), kind, type: r.type, cur: r.cur === 'USD' ? 'USD' : 'TRY', name, note: String(r.note || '').trim().slice(0, 200), history } };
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
    for (const it of items) { const v = toTry(valueAt(it, date), it.cur, rate); if (it.kind === 'debt') debts += v; else assets += v; }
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
    for (const it of items) if (it.kind === 'asset') map.set(it.type, (map.get(it.type) || 0) + toTry(valueAt(it, date), it.cur, rate));
    const total = [...map.values()].reduce((a, b) => a + b, 0);
    return [...map].filter(([, v]) => v > 0)
      .map(([type, v]) => ({ type, total: round2(v), share: total ? v / total : 0 }))
      .sort((a, b) => b.total - a.total);
  }

  /** Bugünkü net servet vs geçen ayın son günü. pct: önceki 0 ise null. */
  function change(items, today, rate) {
    const prevDate = monthEnd(shiftMonth(monthKey(today), -1));
    const now = netWorthAt(items, today, rate).net, prev = netWorthAt(items, prevDate, rate).net;
    const hasPrev = items.some((it) => it.history.length && it.history[0].date <= prevDate);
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
    const paid = [...new Set((Array.isArray(r.paid) ? r.paid : []).filter(isMonth))].sort();
    return { ok: true, errors, value: { id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, amount: round2(amount), day, note: String(r.note || '').trim().slice(0, 200), paid } };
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
    let history = [];
    for (const e of Array.isArray(r.history) ? r.history : []) {
      const v = validateEntry({ date: e && e.date, value: e && e.value });
      if (v.ok) history = upsertEntry(history, v.value);
    }
    if (!history.length) errors.push('Güncel borç girilmeli (borç yoksa 0)');
    if (errors.length) return { ok: false, errors };
    const paid = [...new Set((Array.isArray(r.paid) ? r.paid : []).filter(isMonth))].sort();
    return { ok: true, errors, value: {
      id: typeof r.id === 'string' && r.id ? r.id : makeId(), name, cur: r.cur === 'USD' ? 'USD' : 'TRY', limit: round2(limit),
      closeDay, dueDay, opened: r.opened || null, note: String(r.note || '').trim().slice(0, 200), history, paid,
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

  // ---- Kredi puanı (elle girilir) ----
  function validateScore(raw) {
    const r = raw || {};
    const value = Number(String(r.value ?? '').trim());
    const errors = [];
    if (!isDate(r.date)) errors.push('Tarih geçersiz');
    if (!Number.isInteger(value) || value < 300 || value > 850) errors.push('Puan 300–850 arasında bir tam sayı olmalı');
    return errors.length ? { ok: false, errors } : { ok: true, errors, value: { date: r.date, value } };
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
    TYPES, typeInfo, typesOf, CURS, toTry, parseRate, MARKET, parseMarket, validateEntry, upsertEntry, validateItem, lastEntry, valueAt, netWorthAt, monthlyNetWorth, byType, change,
    validatePayment, monthTotal, dueDate, isPaid, togglePaid, upcoming, paidSummary, add, replace, remove,
    buildICS, monthlyRule, validateCard, asDebt, utilLevel, utilization, payDownTo, nextClose, asPayment, onTimeStreak, avgAgeYears, validateScore,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).calc = api;
})(typeof window !== 'undefined' ? window : globalThis);

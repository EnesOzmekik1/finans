const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../js/calc.js');


test('round2 kayan nokta hatasını düzeltir', () => {
  assert.equal(c.round2(0.1 + 0.2), 0.3);
  assert.equal(c.round2(1.005), 1.01);
});

test('isDate gerçek tarihleri ayırt eder', () => {
  assert.ok(c.isDate('2024-02-29'));
  assert.ok(!c.isDate('2025-02-29'));
  assert.ok(!c.isDate('2025-13-01'));
  assert.ok(!c.isDate('2025-1-1'));
  assert.ok(!c.isDate(null));
});

test('shiftMonth yıl sınırlarını geçer', () => {
  assert.equal(c.shiftMonth('2025-01', -1), '2024-12');
  assert.equal(c.shiftMonth('2025-12', 1), '2026-01');
  assert.equal(c.shiftMonth('2025-03', -15), '2023-12');
  assert.equal(c.shiftMonth('2025-03', 0), '2025-03');
});

test('daysBetween', () => {
  assert.equal(c.daysBetween('2025-03-01', '2025-03-01'), 0);
  assert.equal(c.daysBetween('2025-02-27', '2025-03-01'), 2);
  assert.equal(c.daysBetween('2024-12-31', '2025-12-31'), 365);
  assert.equal(c.daysBetween('2025-03-05', '2025-03-01'), -4);
});

test('parseAmount Türkçe ve düz biçimleri okur', () => {
  assert.equal(c.parseAmount('1.234,56'), 1234.56);
  assert.equal(c.parseAmount('12,5'), 12.5);
  assert.equal(c.parseAmount('12.5'), 12.5);
  assert.equal(c.parseAmount('1.000'), 1000);
  assert.equal(c.parseAmount('1.234.567'), 1234567);
  assert.equal(c.parseAmount('1234.56'), 1234.56);
  assert.equal(c.parseAmount('0.125'), 0.125);
  assert.ok(Number.isNaN(c.parseAmount('1.2.3')));
  assert.equal(c.parseAmount(7), 7);
  assert.ok(Number.isNaN(c.parseAmount('abc')));
  assert.ok(Number.isNaN(c.parseAmount('')));
  assert.ok(Number.isNaN(c.parseAmount('-5')));
});

const item = (kind, type, hist, extra = {}) => c.validateItem({ kind, type, name: 'X', history: hist, ...extra }).value;
const E = (date, value) => ({ date, value });

test('ay yardımcıları: daysInMonth, monthEnd, isMonth', () => {
  assert.equal(c.daysInMonth('2024-02'), 29);
  assert.equal(c.daysInMonth('2025-02'), 28);
  assert.equal(c.monthEnd('2025-04'), '2025-04-30');
  assert.ok(c.isMonth('2025-12'));
  assert.ok(!c.isMonth('2025-13'));
});

test('validateEntry doğrudan değer ve miktar × fiyat', () => {
  assert.deepEqual(c.validateEntry({ date: '2025-01-01', value: '1.500' }).value, { date: '2025-01-01', value: 1500 });
  assert.deepEqual(c.validateEntry({ date: '2025-01-01', value: 0 }).value, { date: '2025-01-01', value: 0 });
  const g = c.validateEntry({ date: '2025-01-01', qty: '10', price: '3.000', value: '5' }).value;
  assert.deepEqual(g, { date: '2025-01-01', value: 30000, qty: 10, price: 3000 });
  assert.equal(c.validateEntry({ date: '2025-01-01', qty: '2,5', price: '' }).ok, false);
  assert.equal(c.validateEntry({ date: 'x', value: '-1' }).errors.length, 2);
  assert.equal(c.validateEntry({ date: '2025-01-01', value: 2e12 }).ok, false);
});

test('upsertEntry aynı günü üzerine yazar, sıralı tutar', () => {
  let h = [];
  h = c.upsertEntry(h, E('2025-03-01', 10));
  h = c.upsertEntry(h, E('2025-01-01', 5));
  h = c.upsertEntry(h, E('2025-03-01', 20));
  assert.deepEqual(h, [E('2025-01-01', 5), E('2025-03-01', 20)]);
});

test('validateItem: tür/kind uyumu, ad, geçmiş', () => {
  const ok = c.validateItem({ kind: 'asset', type: 'gold', name: '  Bilezik ', note: ' n ', history: [E('2025-02-01', 1), E('2025-01-01', 2), { date: 'bad', value: 1 }] });
  assert.ok(ok.ok);
  assert.equal(ok.value.name, 'Bilezik');
  assert.equal(ok.value.note, 'n');
  assert.deepEqual(ok.value.history.map((e) => e.date), ['2025-01-01', '2025-02-01']);
  assert.equal(c.validateItem({ kind: 'debt', type: 'gold', name: 'a', history: [E('2025-01-01', 1)] }).ok, false);
  const bad = c.validateItem({ kind: 'x', type: 'cash', name: ' ', history: [] });
  assert.equal(bad.errors.length, 4);
});

test('valueAt ve netWorthAt borcu düşer', () => {
  const a = item('asset', 'bank', [E('2025-01-10', 100), E('2025-02-10', 150)]);
  const d = item('debt', 'loan', [E('2025-01-05', 40)]);
  assert.equal(c.valueAt(a, '2025-01-01'), 0);
  assert.equal(c.valueAt(a, '2025-01-10'), 100);
  assert.equal(c.valueAt(a, '2025-02-09'), 100);
  assert.equal(c.valueAt(a, '2025-12-31'), 150);
  assert.deepEqual(c.netWorthAt([a, d], '2025-02-15'), { assets: 150, debts: 40, net: 110 });
  assert.deepEqual(c.netWorthAt([], '2025-02-15'), { assets: 0, debts: 0, net: 0 });
});

test('monthlyNetWorth ay sonlarını kullanır', () => {
  const a = item('asset', 'cash', [E('2025-01-31', 100), E('2025-02-01', 200), E('2025-03-31', 50)]);
  const s = c.monthlyNetWorth([a], '2025-03', 4);
  assert.deepEqual(s, [{ month: '2024-12', net: 0 }, { month: '2025-01', net: 100 }, { month: '2025-02', net: 200 }, { month: '2025-03', net: 50 }]);
});

test('byType borçları dışlar, payları hesaplar', () => {
  const items = [
    item('asset', 'gold', [E('2025-01-01', 300)]), item('asset', 'bank', [E('2025-01-01', 100)]),
    item('asset', 'gold', [E('2025-01-01', 100)]), item('debt', 'card', [E('2025-01-01', 999)]),
    item('asset', 'cash', [E('2025-01-01', 0)]),
  ];
  const r = c.byType(items, '2025-01-02');
  assert.deepEqual(r.map((x) => [x.type, x.total]), [['gold', 400], ['bank', 100]]);
  assert.equal(r[0].share, 0.8);
});

test('change: geçen ayın sonuna göre ₺ ve %', () => {
  const a = item('asset', 'bank', [E('2025-01-15', 1000), E('2025-02-10', 1200)]);
  const r = c.change([a], '2025-02-20');
  assert.deepEqual(r, { now: 1200, prev: 1000, diff: 200, pct: 0.2, hasPrev: true });
  const yeni = c.change([item('asset', 'bank', [E('2025-02-01', 5)])], '2025-02-20');
  assert.equal(yeni.pct, null);
  assert.equal(yeni.hasPrev, false);
  const neg = c.change([item('debt', 'loan', [E('2025-01-01', 100), E('2025-02-01', 50)])], '2025-02-02');
  assert.equal(neg.pct, 0.5); // -100 → -50: %50 iyileşme
});

const pay = (o) => c.validatePayment({ name: 'Kira', amount: 100, day: 5, ...o }).value;

test('validatePayment', () => {
  const p = c.validatePayment({ name: ' Kira ', amount: '12.000', day: '31', paid: ['2025-01', 'x', '2025-01'] });
  assert.ok(p.ok);
  assert.deepEqual([p.value.name, p.value.amount, p.value.day, p.value.paid], ['Kira', 12000, 31, ['2025-01']]);
  assert.equal(c.validatePayment({ name: '', amount: 0, day: 32 }).errors.length, 3);
  assert.equal(c.validatePayment({ name: 'a', amount: 1, day: 2.5 }).ok, false);
});

test('dueDate kısa aylarda son güne kayar', () => {
  assert.equal(c.dueDate(pay({ day: 31 }), '2025-02'), '2025-02-28');
  assert.equal(c.dueDate(pay({ day: 31 }), '2024-02'), '2024-02-29');
  assert.equal(c.dueDate(pay({ day: 31 }), '2025-04'), '2025-04-30');
  assert.equal(c.dueDate(pay({ day: 7 }), '2025-04'), '2025-04-07');
});

test('togglePaid, isPaid, paidSummary, monthTotal', () => {
  let p = pay({ amount: 100 });
  p = c.togglePaid(p, '2025-03');
  assert.ok(c.isPaid(p, '2025-03'));
  assert.ok(!c.isPaid(p, '2025-04'));
  const q = pay({ amount: 50.5 });
  assert.equal(c.monthTotal([p, q]), 150.5);
  assert.deepEqual(c.paidSummary([p, q], '2025-03'), { total: 150.5, paid: 100, left: 50.5 });
  assert.ok(!c.isPaid(c.togglePaid(p, '2025-03'), '2025-03'));
});

test('upcoming: ödenmemiş bu ay (gecikmiş dahil), ödenmiş gelecek ay', () => {
  const a = pay({ id: 'a', name: 'A', day: 3 });
  const b = c.togglePaid(pay({ id: 'b', name: 'B', day: 10 }), '2025-03');
  const d = pay({ id: 'd', name: 'D', day: 20 });
  const u = c.upcoming([d, b, a], '2025-03-05');
  assert.deepEqual(u.map((x) => [x.payment.id, x.date, x.days, x.overdue]), [
    ['a', '2025-03-03', -2, true], ['d', '2025-03-20', 15, false], ['b', '2025-04-10', 36, false],
  ]);
});

test('liste işlemleri değişmez', () => {
  const l = [{ id: 'a', v: 1 }];
  const l2 = c.add(l, { id: 'b' });
  assert.equal(l.length, 1);
  assert.deepEqual(c.replace(l2, 'a', { v: 2 }), [{ v: 2, id: 'a' }, { id: 'b' }]);
  assert.deepEqual(c.remove(l2, 'a'), [{ id: 'b' }]);
});

// ---- v3: para birimi, kur, kartlar, puan ----
test('toTry ve $ kalemlerin net servete kurla girmesi', () => {
  assert.equal(c.toTry(10, 'USD', 50), 500);
  assert.equal(c.toTry(10, 'USD', null), 0);
  assert.equal(c.toTry(10, 'TRY', 50), 10);
  const usd = c.validateItem({ kind: 'asset', type: 'fx', cur: 'USD', name: 'Dolar', history: [E('2025-01-01', 100)] }).value;
  assert.equal(usd.cur, 'USD');
  assert.equal(item('asset', 'cash', [E('2025-01-01', 1)]).cur, 'TRY');
  assert.deepEqual(c.netWorthAt([usd], '2025-01-02', 40), { assets: 4000, debts: 0, net: 4000 });
  assert.deepEqual(c.byType([usd], '2025-01-02', 40), [{ type: 'fx', total: 4000, share: 1 }]);
});

test('parseRate', () => {
  assert.equal(c.parseRate({ result: 'success', rates: { TRY: 50.793836 } }), 50.7938);
  assert.throws(() => c.parseRate({ result: 'error' }));
  assert.throws(() => c.parseRate({ result: 'success', rates: { TRY: 0 } }));
  assert.throws(() => c.parseRate(null));
});

test('kart türü seçicide gizli ama eski kayıtlar geçerli', () => {
  assert.ok(!c.typesOf('debt').some((t) => t.id === 'card'));
  assert.ok(c.validateItem({ kind: 'debt', type: 'card', name: 'Eski kart', history: [E('2025-01-01', 5)] }).ok);
});

const card = (o) => c.validateCard({ name: 'Chase', cur: 'USD', limit: 5000, closeDay: 15, dueDay: 10, history: [E('2025-01-01', 1000)], ...o }).value;

test('validateCard', () => {
  const k = card({ limit: '5.000', opened: '2020-01-01', paid: ['2025-01', 'x'] });
  assert.deepEqual([k.cur, k.limit, k.closeDay, k.dueDay, k.opened, k.paid], ['USD', 5000, 15, 10, '2020-01-01', ['2025-01']]);
  assert.equal(card({ cur: 'EUR' }).cur, 'TRY');
  const bad = c.validateCard({ name: '', limit: 0, closeDay: 0, dueDay: 40, opened: 'dün', history: [] });
  assert.equal(bad.errors.length, 6);
  assert.ok(c.validateCard({ name: 'a', limit: 1, closeDay: 1, dueDay: 1, history: [E('2025-01-01', 0)] }).ok);
});

test('kart borcu net servette borç (kurla)', () => {
  const k = card({});
  assert.deepEqual(c.netWorthAt([c.asDebt(k)], '2025-02-01', 50), { assets: 0, debts: 50000, net: -50000 });
});

test('utilization para birimine göre ayrı, utilLevel eşikleri', () => {
  const ks = [card({ limit: 5000 }), card({ limit: 5000, history: [E('2025-01-01', 0)] }), card({ cur: 'TRY', limit: 100, history: [E('2025-01-01', 90)] })];
  assert.deepEqual(c.utilization(ks, 'USD', '2025-02-01'), { balance: 1000, limit: 10000, ratio: 0.1 });
  assert.equal(c.utilization(ks, 'TRY', '2025-02-01').ratio, 0.9);
  assert.deepEqual(c.utilization([], 'USD', '2025-02-01'), { balance: 0, limit: 0, ratio: 0 });
  assert.deepEqual([0, 0.0999, 0.1, 0.29, 0.3, 0.49, 0.5, 1.2].map(c.utilLevel), ['great', 'great', 'good', 'good', 'warn', 'warn', 'bad', 'bad']);
});

test('payDownTo hedef orana inmek için ödenecek tutar', () => {
  assert.equal(c.payDownTo(1000, 5000, 0.09), 550);
  assert.equal(c.payDownTo(100, 5000, 0.09), 0);
  assert.equal(c.payDownTo(1000.004, 3000, 0.29), 130.01);
});

test('nextClose bugün dahil, geçtiyse gelecek ay; kısa ay', () => {
  assert.deepEqual(c.nextClose(card({ closeDay: 15 }), '2025-03-15'), { date: '2025-03-15', days: 0 });
  assert.deepEqual(c.nextClose(card({ closeDay: 15 }), '2025-03-16'), { date: '2025-04-15', days: 30 });
  assert.equal(c.nextClose(card({ closeDay: 31 }), '2025-02-10').date, '2025-02-28');
});

test('kart son ödemesi upcoming ile çalışır', () => {
  const u = c.upcoming([c.asPayment(card({ dueDay: 10 }))], '2025-03-05');
  assert.deepEqual([u[0].date, u[0].days], ['2025-03-10', 5]);
});

test('onTimeStreak', () => {
  assert.equal(c.onTimeStreak(card({ paid: ['2025-01', '2025-02', '2025-03'] }), '2025-03-20'), 3);
  assert.equal(c.onTimeStreak(card({ paid: ['2025-01', '2025-02'] }), '2025-03-20'), 2); // bu ay henüz ödenmedi
  assert.equal(c.onTimeStreak(card({ paid: ['2024-12', '2025-02'] }), '2025-03-20'), 1);
  assert.equal(c.onTimeStreak(card({}), '2025-03-20'), 0);
});

test('avgAgeYears', () => {
  const ks = [card({ opened: '2023-01-01' }), card({ opened: '2021-01-01' }), card({})];
  assert.ok(Math.abs(c.avgAgeYears(ks, '2025-01-01') - 3) < 0.01);
  assert.equal(c.avgAgeYears([card({})], '2025-01-01'), null);
});

test('validateScore', () => {
  assert.deepEqual(c.validateScore({ date: '2025-01-01', value: ' 742 ' }).value, { date: '2025-01-01', value: 742 });
  assert.equal(c.validateScore({ date: '2025-01-01', value: 900 }).ok, false);
  assert.equal(c.validateScore({ date: 'x', value: 70.5 }).errors.length, 2);
});

test('parseMarket bilinen sembolleri alır, bozukları atlar', () => {
  const r = c.parseMarket({ Update_Date: '2026-11-29 17:12:01', USD: { Selling: 50.78, Change: 0.2 }, EUR: { Selling: 0 },
    GRA: { Selling: 5964.82, Change: 2.58 }, XU100: { Selling: 10977.01, Change: 'x' }, GBP: { Selling: 66 } });
  assert.equal(r.updated, '2026-11-29 17:12');
  assert.deepEqual(r.rows, [{ id: 'USD', price: 50.78, change: 0.2 }, { id: 'GRA', price: 5964.82, change: 2.58 }, { id: 'XU100', price: 10977.01, change: null }]);
  assert.throws(() => c.parseMarket({ GBP: { Selling: 1 } }));
  assert.throws(() => c.parseMarket(null));
  assert.equal(c.parseMarket({ USD: { Selling: 1 } }).updated, null);
});

test('monthlyRule kısa aylar için son gün', () => {
  assert.equal(c.monthlyRule(5), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=5');
  assert.equal(c.monthlyRule(28), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28');
  assert.equal(c.monthlyRule(30), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1');
  assert.equal(c.monthlyRule(31), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
});

test('buildICS: geçerli takvim, sıradaki tarih, uyarılar, kaçış', () => {
  const ics = c.buildICS([
    { uid: 'p1', day: 5, title: 'Kira; ödeme, ₺15.000', note: 'satır1\nsatır2' },
    { uid: 'c1', day: 31, title: 'Kart son ödeme' },
  ], '2025-02-10', '20250210T000000Z');
  const lines = ics.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal(lines.filter((l) => l === 'BEGIN:VEVENT').length, 2);
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20250305'), 'gün geçtiyse gelecek ay');
  assert.ok(lines.includes('DTEND;VALUE=DATE:20250306'));
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20250228'), '31 → şubat sonu');
  assert.ok(lines.includes('SUMMARY:Kira\\; ödeme\\, ₺15.000'));
  assert.ok(lines.includes('DESCRIPTION:satır1 satır2'));
  assert.equal(lines.filter((l) => l.startsWith('TRIGGER:')).length, 4);
  assert.ok(lines.includes('UID:p1@finans'));
});

test('buildICS uzun satırları 75 bayta katlar', () => {
  const ics = c.buildICS([{ uid: 'x', day: 1, title: 'Ç'.repeat(60) }], '2025-01-01', '20250101T000000Z');
  const enc = new TextEncoder();
  for (const l of ics.split('\r\n')) assert.ok(enc.encode(l).length <= 75, l);
  assert.ok(ics.includes('\r\n Ç'));
  assert.ok(ics.replace(/\r\n /g, '').includes('SUMMARY:' + 'Ç'.repeat(60)));
});

// ---- v9: kredi, hedef, harcama ----
const loan = (o) => c.validateLoan({ name: 'Kredi', type: 'tasit', principal: 100000, rate: 3, months: 12, kkdf: 15, bsmv: 15, first: '2026-01-15', ...o });

test('validateLoan', () => {
  assert.ok(loan({}).ok);
  assert.equal(loan({ principal: '100.000' }).value.principal, 100000);
  assert.equal(c.validateLoan({ name: '', type: 'x', principal: 0, rate: 30, months: 0, kkdf: -1, first: 'x' }).errors.length, 7);
  assert.equal(loan({ months: 2.5 }).ok, false);
  assert.equal(loan({ kkdf: '', bsmv: '' }).value.kkdf, 0);
});

test('loanPlan: annüite, vergiler faize eklenir, son taksitte kalan 0', () => {
  const p = c.loanPlan(loan({}).value);
  assert.equal(p.payment, c.round2(c.installment(100000, 0.039, 12)));
  assert.equal(p.rows.length, 12);
  assert.deepEqual([p.rows[0].interest, p.rows[0].tax, p.rows[0].date], [3000, 900, '2026-01-15']);
  assert.equal(p.rows[11].remaining, 0);
  assert.equal(p.rows[11].date, '2026-12-15');
  assert.ok(Math.abs(p.rows.reduce((a, x) => a + x.principal, 0) - 100000) < 0.05);
  assert.ok(Math.abs(p.total - (100000 + p.interest + p.tax)) < 0.05);
  const z = c.loanPlan(loan({ rate: 0 }).value);
  assert.equal(z.payment, c.round2(100000 / 12));
  assert.equal(z.cost, 0);
});

test('loanPlan konut: vergisiz; ay sonu taksit günü kısa ayda kayar', () => {
  const p = c.loanPlan(loan({ type: 'konut', kkdf: 0, bsmv: 0, first: '2026-01-31', months: 3 }).value);
  assert.equal(p.tax, 0);
  assert.deepEqual(p.rows.map((x) => x.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('loanStatus ve loanAsDebt', () => {
  const l = loan({}).value, st = c.loanStatus(l, '2026-04-20');
  assert.equal(st.paid, 4);
  assert.equal(st.next.no, 5);
  assert.equal(st.remaining, st.plan.rows[3].remaining);
  assert.equal(c.loanStatus(l, '2025-12-01').remaining, 100000);
  assert.equal(c.loanStatus(l, '2026-01-15').paid, 0, 'vadesi bugün: henüz ödenmedi');
  assert.equal(c.loanStatus(l, '2026-01-16').paid, 1);
  assert.equal(c.loanStatus(l, '2027-06-01').remaining, 0);
  const d = c.loanAsDebt(l);
  assert.equal(c.valueAt(d, '2025-12-20'), 100000);
  assert.equal(c.valueAt(d, '2025-12-01'), 0);
  assert.equal(c.netWorthAt([d], '2026-04-20', 50).debts, st.remaining);
});

test('hedefler: doğrulama ve ilerleme', () => {
  const g = c.validateGoal({ name: 'Milyoner', type: 'net', target: '1.000.000', by: '2027-11-29' }).value;
  const p = c.goalProgress(g, 400000, '2026-11-29');
  assert.deepEqual([p.progress, p.left, p.monthly, p.done], [0.4, 600000, 50000, false]);
  assert.equal(c.goalProgress(g, 1200000, '2026-11-29').done, true);
  const d = c.validateGoal({ name: 'Borçsuz', type: 'debt', base: 200000 }).value;
  assert.equal(c.goalProgress(d, 50000, '2026-11-29').progress, 0.75);
  assert.equal(c.validateGoal({ name: 'x', type: 'item', target: 5 }).ok, false);
  assert.equal(c.validateGoal({ name: '', type: 'zz', target: 0 }).errors.length, 3);
});

test('harcamalar: guessCat, doğrulama, aylık toplam', () => {
  assert.equal(c.guessCat('MIGROS SANAL MARKET'), 'market');
  assert.equal(c.guessCat('SHELL OIL 123'), 'transport');
  assert.equal(c.guessCat('NETFLIX.COM'), 'subs');
  assert.equal(c.guessCat('Bilinmeyen yer'), 'other');
  assert.equal(c.guessCat('IGDAŞ FATURA'), 'bills');
  const e = c.validateExpense({ amount: '45,90', date: '2026-11-03', cat: 'zzz' }).value;
  assert.deepEqual([e.amount, e.cat, e.cur, e.src], [45.9, 'other', 'TRY', 'manual']);
  const list = [e, c.validateExpense({ amount: 10, cur: 'USD', date: '2026-11-04', cat: 'food' }).value, c.validateExpense({ amount: 99, date: '2026-10-01', cat: 'food' }).value];
  const m = c.monthExpenses(list, '2026-11', 50);
  assert.equal(m.total, 545.9);
  assert.deepEqual(m.cats.map((x) => x.cat), ['food', 'other']);
});

test('parseMoneyFlex ve parseDateFlex', () => {
  assert.equal(c.parseMoneyFlex('1,234.56'), 1234.56);
  assert.equal(c.parseMoneyFlex('1.234,56 TL'), 1234.56);
  assert.equal(c.parseMoneyFlex('-$12.50'), -12.5);
  assert.equal(c.parseMoneyFlex('(12.50)'), -12.5);
  assert.equal(c.parseMoneyFlex('1,234'), 1234);
  assert.equal(c.parseMoneyFlex('12,5'), 12.5);
  assert.ok(Number.isNaN(c.parseMoneyFlex('abc')));
  assert.equal(c.parseDateFlex('11/03/2026', true), '2026-11-03');
  assert.equal(c.parseDateFlex('03/11/2026', false), '2026-11-03');
  assert.equal(c.parseDateFlex('03.11.2026'), '2026-11-03');
  assert.equal(c.parseDateFlex('2026-11-03'), '2026-11-03');
  assert.equal(c.parseDateFlex('31/02/2026'), null);
});

test('parseStatement: Chase tarzı (harcama eksi), ödeme atlanır', () => {
  const csv = 'Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n' +
    '11/03/2026,11/04/2026,WHOLE FOODS #123,Groceries,Sale,-54.20,\n' +
    '11/05/2026,11/06/2026,"STARBUCKS, NYC",Food,Sale,-6.75,\n' +
    '11/10/2026,11/10/2026,Payment Thank You-Mobile,,Payment,500.00,\n';
  const r = c.parseStatement(csv, 'USD');
  assert.equal(r.expenses.length, 2);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.expenses[0], { date: '2026-11-03', amount: 54.2, cur: 'USD', cat: 'market', note: 'WHOLE FOODS #123', src: 'import' });
  assert.equal(r.expenses[1].cat, 'food');
});

test('parseStatement: TR noktalı virgüllü, harcama artı, BOM', () => {
  const csv = '﻿Kart Ekstresi\nTarih;Açıklama;Tutar\n03.11.2026;MİGROS ATAŞEHİR;1.250,40\n05.11.2026;OPET ;850,00\n07.11.2026;ÖDEME - TEŞEKKÜRLER;-2.000,00\n';
  const r = c.parseStatement(csv, 'TRY');
  assert.deepEqual(r.expenses.map((x) => [x.date, x.amount, x.cat]), [['2026-11-03', 1250.4, 'market'], ['2026-11-05', 850, 'transport']]);
  assert.throws(() => c.parseStatement('a,b\n1,2', 'TRY'), /Başlık/);
});

test('mergeExpenses yinelenenleri atar', () => {
  const r1 = c.mergeExpenses([], [{ date: '2026-11-03', amount: 5, cat: 'food', note: 'A' }, { date: '2026-11-03', amount: 5, cat: 'food', note: 'a' }]);
  assert.deepEqual([r1.added, r1.dup], [1, 1]);
  const r2 = c.mergeExpenses(r1.list, [{ date: '2026-11-03', amount: 5, note: 'A' }, { date: '2026-11-04', amount: 5, note: 'A' }]);
  assert.deepEqual([r2.added, r2.dup, r2.list.length], [1, 1, 2]);
});

test('alacak varlık türü', () => {
  assert.ok(c.typesOf('asset').some((t) => t.id === 'receivable'));
  const a = c.validateItem({ kind: 'asset', type: 'receivable', name: "Ahmet'in borcu", history: [E('2026-11-29', '2.500')] });
  assert.ok(a.ok);
  assert.equal(c.netWorthAt([a.value], '2026-11-29').net, 0, 'beklemede: toplama girmez');
  assert.equal(c.netWorthAt([{ ...a.value, wait: false }], '2026-11-29').net, 2500);
});

test('validateIncome / validateExtra', () => {
  assert.equal(c.validateIncome({ name: 'Maaş', amount: '2.000', day: 1, cur: 'USD' }).value.cur, 'USD');
  assert.equal(c.validateIncome({ name: 'x', amount: 1, day: 40 }).ok, false);
  const x = c.validateExtra({ amount: '1.500', date: '2026-11-20', cat: 'gig', note: 'Günlük iş' }).value;
  assert.deepEqual([x.amount, x.cat, x.cur, 'src' in x], [1500, 'gig', 'TRY', false]);
  assert.equal(c.validateExtra({ amount: 5, date: '2026-11-20', cat: 'market' }).value.cat, 'other');
});

test('monthReport: gelir, gider (harcama + sabit + taksit), net, tasarruf', () => {
  const d = {
    incomes: [c.validateIncome({ name: 'Burs', amount: 3000, day: 15, paid: ['2026-11'] }).value, c.validateIncome({ name: 'İş', amount: 100, day: 1, cur: 'USD' }).value],
    extras: [c.validateExtra({ amount: 1500, date: '2026-11-20', cat: 'gig' }).value, c.validateExtra({ amount: 999, date: '2026-10-20' }).value],
    expenses: [c.validateExpense({ amount: 2000, date: '2026-11-03', cat: 'market' }).value],
    payments: [c.validatePayment({ name: 'Kira', amount: 4000, day: 1 }).value],
    loans: [loan({ principal: 12000, rate: 0, months: 12, kkdf: 0, bsmv: 0, first: '2026-01-10' }).value],
  };
  const r = c.monthReport(d, '2026-11', 50);
  assert.deepEqual([r.recurring, r.extra, r.income], [8000, 1500, 9500]);
  assert.deepEqual([r.expenses, r.fixed, r.loanTotal, r.spend, r.net], [2000, 4000, 1000, 7000, 2500]);
  assert.ok(Math.abs(r.saving - 2500 / 9500) < 1e-9);
  assert.deepEqual(r.rec.map((x) => x.got), [true, false]);
  assert.equal(c.monthReport({}, '2026-11', 50).saving, null);
  assert.equal(c.monthReport(d, '2026-11', 50, '2026-12').recurring, 3000, 'geçmiş ay: yalnızca alınan');
  assert.equal(c.monthReport(d, '2026-11', 50, '2026-11').recurring, 8000, 'bu ay: beklenen dahil');
  const csv = c.reportCSV(r, { market: 'Market' });
  assert.ok(csv.startsWith('\uFEFFBölüm;Kalem;Tutar (TL)'));
  assert.ok(csv.includes('Harcama;Market;-2000'));
  assert.ok(csv.includes('Toplam;Net;2500'));
});

test('kart faizi isteğe bağlı', () => {
  assert.equal(card({}).rate, null);
  assert.equal(card({ rate: '4,25' }).rate, 4.25);
  assert.equal(c.validateCard({ name: 'a', limit: 1, closeDay: 1, dueDay: 1, rate: 30, history: [E('2026-01-01', 0)] }).ok, false);
});

test('payoffPlan: faizsiz basit, sıra ve ilk ay ödemeleri', () => {
  const p = c.payoffPlan([{ id: 'a', name: 'A', balance: 1000, rate: 0 }, { id: 'b', name: 'B', balance: 500, rate: 0 }], 500, 'snowball');
  assert.ok(p.ok);
  assert.equal(p.interest, 0);
  assert.equal(p.months, 3);
  assert.deepEqual(p.order.map((x) => [x.id, x.month]), [['b', 2], ['a', 3]]); // ilk ay A'ya asgari %1 gider
  const f = Object.fromEntries(p.first.map((x) => [x.id, x.pay]));
  assert.equal(c.round2(f.a + f.b), 500);
  assert.deepEqual([f.a, f.b], [10, 490]); // küçük borç önce, diğerine asgari
});

test('payoffPlan: avalanche yüksek faizi önce kapatır ve daha az faiz öder', () => {
  const ds = [{ id: 'lo', name: 'Düşük', balance: 3000, rate: 1 }, { id: 'hi', name: 'Yüksek', balance: 5000, rate: 4 }];
  const av = c.payoffPlan(ds, 1000, 'avalanche'), sn = c.payoffPlan(ds, 1000, 'snowball');
  assert.equal(av.order[0].id, 'hi');
  assert.equal(sn.order[0].id, 'lo');
  assert.ok(av.interest < sn.interest);
  assert.ok(av.months > 0 && av.months < 20);
});

test('payoffPlan: bütçe asgariyi karşılamıyorsa ok=false ve gereken tutar', () => {
  const p = c.payoffPlan([{ id: 'a', name: 'A', balance: 10000, rate: 5 }], 300, 'avalanche');
  assert.equal(p.ok, false);
  assert.equal(p.need, 630); // faiz 500 + yeni bakiyenin %1'i 105 → yuvarlanmış
  assert.deepEqual(c.payoffPlan([{ id: 'a', balance: 0 }], 100, 'avalanche').months, 0);
});

test('kart dönemi ve "aktif tut" durumu', () => {
  const k = c.validateCard({ id: 'k1', name: 'Chase', cur: 'USD', limit: 5000, closeDay: 15, dueDay: 10, history: [E('2026-11-01', 0)] }).value;
  assert.equal(k.keep, true, 'ABD kartında varsayılan açık');
  assert.equal(c.validateCard({ name: 'B', cur: 'TRY', limit: 1, closeDay: 1, dueDay: 1, history: [E('2026-11-01', 0)] }).value.keep, false);
  assert.equal(c.validateCard({ name: 'B', cur: 'USD', keep: false, limit: 1, closeDay: 1, dueDay: 1, history: [E('2026-11-01', 0)] }).value.keep, false);
  assert.deepEqual(c.cycleOf(k, '2026-11-29'), { start: '2026-11-16', end: '2026-12-15', days: 16 });
  assert.deepEqual(c.cycleOf(k, '2026-12-15'), { start: '2026-11-16', end: '2026-12-15', days: 0 });
  const ex = [
    c.validateExpense({ amount: 12, cur: 'USD', date: '2026-11-20', card: 'k1' }).value,
    c.validateExpense({ amount: 30, cur: 'USD', date: '2026-11-10', card: 'k1' }).value, // önceki dönem
    c.validateExpense({ amount: 99, cur: 'USD', date: '2026-11-21' }).value, // kartsız
  ];
  assert.equal(c.cycleSpend(k, ex, '2026-11-29'), 12);
  assert.equal(c.cycleSpend(k, [...ex, c.validateExpense({ amount: 500, cur: 'TRY', date: '2026-11-22', card: 'k1' }).value], '2026-11-29'), 12, '₺ harcama $ karta toplanmaz');
  assert.equal(c.keepStatus(k, ex, '2026-11-29').level, 'ok');
  assert.equal(c.keepStatus(k, [], '2026-11-29').level, 'none');
  assert.deepEqual(c.keepStatus(k, [], '2026-12-10'), { spent: 0, days: 5, close: '2026-12-15', level: 'urgent' });
  assert.equal(c.keepStatus({ ...k, keep: false }, [], '2026-12-10'), null);
  assert.equal(c.validateExpense({ amount: 1, date: '2026-11-01' }).value.card, null);
});

test('abonelik: alan, özet, deneme uyarısı', () => {
  const n = c.validatePayment({ name: 'Netflix', amount: 230, day: 5, sub: true, trial: '2026-12-01' }).value;
  assert.deepEqual([n.sub, n.trial], [true, '2026-12-01']);
  assert.equal('sub' in c.validatePayment({ name: 'Kira', amount: 1, day: 1 }).value, false);
  assert.equal(c.validatePayment({ name: 'x', amount: 1, day: 1, sub: true, trial: 'yarın' }).ok, false);
  const s = c.subsSummary([n, c.validatePayment({ name: 'Spotify', amount: 70, day: 9, sub: true }).value, c.validatePayment({ name: 'Kira', amount: 9000, day: 1 }).value], '2026-11-29');
  assert.deepEqual([s.count, s.monthly, s.yearly, s.trials.length, s.trials[0].days], [2, 300, 3600, 1, 2]);
});

test('kategori limitleri', () => {
  const ex = [c.validateExpense({ amount: 850, date: '2026-11-03', cat: 'food' }).value, c.validateExpense({ amount: 1200, date: '2026-11-04', cat: 'market' }).value];
  const b = c.categoryBudgets(ex, '2026-11', 50, { food: 1000, market: 1000, fun: 500, bills: 0 });
  assert.deepEqual(b.map((x) => [x.cat, x.level]), [['market', 'over'], ['food', 'warn'], ['fun', 'ok']]);
  assert.equal(b[0].left, -200);
});

test('forecast: günlük harcanabilir ve ay sonu tahmini', () => {
  const d = { incomes: [c.validateIncome({ name: 'Burs', amount: 30000, day: 1 }).value], extras: [],
    expenses: [c.validateExpense({ amount: 3000, date: '2026-11-05', cat: 'market' }).value], payments: [c.validatePayment({ name: 'Kira', amount: 12000, day: 1 }).value], loans: [] };
  const f = c.forecast(d, '2026-11-10', 50);
  // kalan = 30000 − 12000 − 3000 = 15000; kalan gün = 21 (10 dahil)
  assert.deepEqual([f.free, f.daysLeft, f.safeDaily, f.dailyAvg], [15000, 21, c.round2(15000 / 21), 300]);
  assert.equal(f.projectedSpend, 9000);
  assert.equal(f.projectedNet, 9000);
  assert.equal(c.forecast({ ...d, expenses: [c.validateExpense({ amount: 40000, date: '2026-11-05' }).value] }, '2026-11-10', 50).safeDaily, 0);
});

test('piyasaya bağlı varlık yeniden değerlenir', () => {
  const g = c.validateItem({ kind: 'asset', type: 'gold', name: 'Gram', link: 'GRA', history: [{ date: '2026-11-01', qty: 10, price: 3000 }] }).value;
  const u = c.validateItem({ kind: 'asset', type: 'fx', cur: 'USD', name: '$', link: 'USD', history: [E('2026-11-01', 100)] }).value;
  const m = c.validateItem({ kind: 'asset', type: 'gold', name: 'Elle', history: [{ date: '2026-11-01', qty: 5, price: 3000 }] }).value;
  assert.equal(g.link, 'GRA');
  assert.equal(u.link, undefined, '$ varlık zaten kurla çevriliyor');
  const r = c.revalue([g, u, m], [{ id: 'GRA', price: 5964.82 }], '2026-11-30');
  assert.deepEqual(r.changed, ['Gram']);
  assert.deepEqual(r.items[0].history.at(-1), { date: '2026-11-30', qty: 10, price: 5964.82, value: 59648.2 });
  assert.equal(r.items[2], m);
  assert.deepEqual(c.revalue(r.items, [{ id: 'GRA', price: 5964.82 }], '2026-11-30').changed, []);
});

test('şifre özeti: tuzlu, kararlı, farklı şifrede farklı', async () => {
  const salt = c.newSalt();
  assert.match(salt, /^[0-9a-f]{32}$/);
  const a = await c.hashPin('1234', salt), b = await c.hashPin('1234', salt), d = await c.hashPin('1235', salt);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, d);
  assert.notEqual(a, await c.hashPin('1234', c.newSalt()));
  assert.ok(c.validPin('0007') && !c.validPin('123') && !c.validPin('12a4'));
});

test('kredi puanı karnesi', () => {
  const mk = (o) => c.validateCard({ name: 'K', cur: 'USD', limit: 1000, closeDay: 15, dueDay: 10, history: [E('2026-10-01', 50)], ...o }).value;
  const a = mk({ id: 'a', opened: '2023-01-01', paid: ['2026-11'] }), b = mk({ id: 'b', opened: '2025-06-01' });
  const ex = [c.validateExpense({ amount: 5, cur: 'USD', date: '2026-11-20', card: 'a' }).value];
  const r = Object.fromEntries(c.creditReport([a, b], ex, '2026-11-29', 'USD').map((x) => [x.id, x]));
  assert.deepEqual([r.active.level, r.active.value], ['warn', '1/2']); // b kullanılmadı, kesime 16 gün
  assert.deepEqual([r.util.level, r.util.value], ['good', 0.05]);
  assert.deepEqual([r.ontime.level, r.ontime.value], ['bad', 1]); // b'nin 10 Kasım ödemesi işaretlenmemiş
  assert.equal(r.age.level, 'good'); // (3,9 + 1,5) / 2 ≈ 2,7 yıl
  assert.equal(c.creditReport([a], [], '2026-11-29', 'TRY'), null);
  assert.equal(c.creditReport([a, b], [], '2026-12-12', 'USD')[0].level, 'bad', 'kesime 3 gün, harcama yok');
});

test('harcama içgörüsü: geçen ayın aynı dönemine göre', () => {
  const X = (amount, date, cat) => c.validateExpense({ amount, date, cat }).value;
  const ex = [X(500, '2026-10-05', 'food'), X(900, '2026-10-25', 'food'), X(800, '2026-11-06', 'food'), X(300, '2026-10-03', 'market'), X(320, '2026-11-02', 'market')];
  const r = c.spendInsight(ex, '2026-11-10', 50); // geçen ay 1–10: yemek 500, bu ay 800 → +%60
  assert.deepEqual([r.cat, r.now, r.prev, r.diff], ['food', 800, 500, 300]);
  assert.ok(Math.abs(r.pct - 0.6) < 1e-9);
  assert.equal(c.spendInsight([X(300, '2026-10-03', 'market'), X(320, '2026-11-02', 'market')], '2026-11-10', 50), null, 'küçük değişim yok sayılır');
});

test('babamın kartı harcamaları bütçeden ayrı', () => {
  const me = c.validateExpense({ amount: 100, date: '2026-11-03', cat: 'food' }).value;
  const dad = c.validateExpense({ amount: 400, date: '2026-11-04', cat: 'shopping', dad: true }).value;
  assert.equal(dad.dad, true);
  assert.equal('dad' in me, false);
  assert.equal(c.monthExpenses([me, dad], '2026-11', 50).total, 100);
  assert.equal(c.monthExpenses([me, dad], '2026-11', 50, true).total, 400);
  assert.equal(c.monthReport({ expenses: [me, dad] }, '2026-11', 50).expenses, 100);
  assert.deepEqual(c.categoryBudgets([me, dad], '2026-11', 50, { shopping: 300 })[0].spent, 0);
  assert.equal(c.spendInsight([c.validateExpense({ amount: 1000, date: '2026-10-02', cat: 'shopping', dad: true }).value, dad], '2026-11-10', 50), null);
});

// ---- v23: gün/hafta dönemleri ve ödeme kaynağı ----
test('weekStart / periodRange / shiftPeriod (hafta Pazartesi başlar)', () => {
  assert.equal(c.weekStart('2026-12-02'), '2026-11-30'); // Çarşamba → Pazartesi
  assert.equal(c.weekStart('2026-11-30'), '2026-11-30'); // Pazartesi kendisi
  assert.equal(c.weekStart('2026-12-06'), '2026-11-30'); // Pazar hâlâ aynı hafta
  assert.equal(c.weekStart('2026-12-07'), '2026-12-07');
  assert.deepEqual(c.periodRange('week', '2026-12-02'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(c.periodRange('day', '2026-12-02'), { from: '2026-12-02', to: '2026-12-02' });
  assert.deepEqual(c.periodRange('month', '2026-02-10'), { from: '2026-02-01', to: '2026-02-28' });
  assert.equal(c.shiftPeriod('day', '2026-12-01', -1), '2026-11-30');
  assert.equal(c.shiftPeriod('week', '2026-12-02', 1), '2026-12-09');
  assert.equal(c.shiftPeriod('month', '2026-03-31', -1), '2026-02-28');
  assert.equal(c.shiftPeriod('month', '2026-12-15', 1), '2027-01-15');
});

test('periodExpenses: gün/hafta aralığı, kendi vs babam, monthExpenses ile tutarlı', () => {
  const X = (amount, date, cat, o = {}) => c.validateExpense({ amount, date, cat, ...o }).value;
  const ex = [X(10, '2026-11-29', 'food'), X(20, '2026-11-30', 'food'), X(30, '2026-12-02', 'market'), X(40, '2026-12-06', 'food'), X(50, '2026-12-07', 'food'), X(99, '2026-12-02', 'food', { dad: true })];
  const w = c.periodExpenses(ex, '2026-11-30', '2026-12-06', 50);
  assert.equal(w.total, 90);
  assert.deepEqual(w.cats.map((x) => x.cat), ['food', 'market']);
  assert.equal(c.periodExpenses(ex, '2026-12-02', '2026-12-02', 50).total, 30);
  assert.equal(c.periodExpenses(ex, '2026-12-02', '2026-12-02', 50, true).total, 99);
  assert.equal(c.periodExpenses(ex, '2026-12-01', '2026-12-31', 50).total, c.monthExpenses(ex, '2026-12', 50).total);
});

// kalem yardımcıları
const cashItem = (id, value, date = '2026-12-01', t) => c.validateItem({ id, kind: 'asset', type: id.startsWith('b') ? 'bank' : 'cash', name: id, history: [{ date, value, t }] }).value;
const X2 = (o) => c.validateExpense({ cat: 'food', ...o }).value;
const eff = (items, cards, ex, pays = [], rate = 50) => c.applyEffects(items, cards, ex, pays, rate);
const last = (h) => h[h.length - 1].value;

test('ödeme kaynağı: nakit ve banka azalır, kayıt değişmez (türetilmiş)', () => {
  const cash = cashItem('cash1', 1000), bank = cashItem('bank1', 5000);
  const ex = [X2({ amount: 100, date: '2026-12-02', from: { k: 'cash', id: 'cash1' } }), X2({ amount: 250, date: '2026-12-03', from: { k: 'bank', id: 'bank1' } })];
  const r = eff([cash, bank], [], ex);
  assert.equal(last(r.items[0].history), 900);
  assert.equal(last(r.items[1].history), 4750);
  assert.equal(last(cash.history), 1000, 'girdi değişmedi');
  assert.equal(c.valueAt(r.items[0], '2026-12-01'), 1000, 'harcamadan önce değişmez');
  assert.equal(c.valueAt(r.items[0], '2026-12-02'), 900);
});

test('ödeme kaynağı: kredi kartı borcu artar; kişi (borç kalemi) artar', () => {
  const card = c.validateCard({ id: 'k1', name: 'Chase', cur: 'USD', limit: 5000, closeDay: 15, dueDay: 10, history: [{ date: '2026-12-01', value: 200 }] }).value;
  const debt = c.validateItem({ id: 'p1', kind: 'debt', type: 'debt-other', name: 'Babama borç', history: [{ date: '2026-12-01', value: 0 }] }).value;
  const ex = [X2({ amount: 30, cur: 'USD', date: '2026-12-02', from: { k: 'card', id: 'k1' } }), X2({ amount: 500, date: '2026-12-03', from: { k: 'person', id: 'p1' } })];
  const r = eff([debt], [card], ex);
  assert.equal(last(r.cards[0].history), 230);
  assert.equal(last(r.items[0].history), 500);
  assert.equal(c.netWorthAt([...r.items, c.asDebt(r.cards[0])], '2026-12-05', 50).debts, 500 + 230 * 50);
});

test('ödeme kaynağı: kur çevrimi ($ harcama ₺ nakitten, ₺ harcama $ bankadan)', () => {
  const tl = cashItem('cash1', 10000);
  const usd = c.validateItem({ id: 'b2', kind: 'asset', type: 'bank', cur: 'USD', name: 'ABD banka', history: [{ date: '2026-12-01', value: 1000 }] }).value;
  const r = eff([tl, usd], [], [X2({ amount: 10, cur: 'USD', date: '2026-12-02', from: { k: 'cash', id: 'cash1' } }), X2({ amount: 500, date: '2026-12-02', from: { k: 'bank', id: 'b2' } })], [], 50);
  assert.equal(last(r.items[0].history), 9500); // 10 $ × 50
  assert.equal(last(r.items[1].history), 990); // 500 ₺ / 50
});

test('ödeme kaynağı: düzenle / sil / kaynak değiştir / geri al kendiliğinden doğru', () => {
  const cash = cashItem('cash1', 1000), bank = cashItem('bank1', 5000);
  const e = X2({ id: 'e1', amount: 100, date: '2026-12-02', from: { k: 'cash', id: 'cash1' } });
  const at = (ex) => { const r = eff([cash, bank], [], ex); return [last(r.items[0].history), last(r.items[1].history)]; };
  assert.deepEqual(at([e]), [900, 5000]);
  assert.deepEqual(at([{ ...e, amount: 250 }]), [750, 5000], 'tutar düzenlendi');
  assert.deepEqual(at([{ ...e, from: { k: 'bank', id: 'bank1' } }]), [1000, 4900], 'kaynak değişti: eskisi geri, yenisi uygulandı');
  assert.deepEqual(at([{ ...e, from: undefined }]), [1000, 5000], 'kaynaksız');
  assert.deepEqual(at([]), [1000, 5000], 'silindi');
  assert.deepEqual(at([e]), [900, 5000], 'geri al = harcamayı geri koy');
});

test('ödeme kaynağı: elle girilen değer gerçektir; aynı günde zaman damgası sıralar', () => {
  const t0 = 1000;
  const cash = cashItem('cash1', 1000, '2026-12-01', t0);
  // aynı gün, kayıttan SONRA oluşturulan harcama uygulanır; ÖNCE oluşturulan zaten kayda dahildir
  const after = X2({ amount: 100, date: '2026-12-01', t: t0 + 1, from: { k: 'cash', id: 'cash1' } });
  const before = X2({ amount: 100, date: '2026-12-01', t: t0 - 1, from: { k: 'cash', id: 'cash1' } });
  assert.equal(last(eff([cash], [], [after]).items[0].history), 900);
  assert.equal(last(eff([cash], [], [before]).items[0].history), 1000);
  // kayıttan önceki tarihli harcama (kayıt gerçeği içerir) yok sayılır
  assert.equal(last(eff([cash], [], [X2({ amount: 100, date: '2026-11-20', t: t0 + 5, from: { k: 'cash', id: 'cash1' } })]).items[0].history), 1000);
  // kullanıcı değeri sonradan günceller: önceki harcamalar tekrar düşülmez
  const upd = c.validateItem({ id: 'cash1', kind: 'asset', type: 'cash', name: 'c', history: [{ date: '2026-12-01', value: 1000, t: t0 }, { date: '2026-12-05', value: 700, t: t0 + 99 }] }).value;
  const spend = X2({ amount: 100, date: '2026-12-02', t: t0 + 10, from: { k: 'cash', id: 'cash1' } });
  assert.equal(last(eff([upd], [], [spend]).items[0].history), 700);
  assert.equal(c.valueAt(eff([upd], [], [spend]).items[0], '2026-12-03'), 900, 'güncellemeden önce etki görünür');
});

test('ödeme kaynağı: geçmişe tarihli harcama net servet grafiğinde tutarlı', () => {
  const cash = cashItem('cash1', 1000, '2026-10-01', 1);
  const ex = [X2({ amount: 300, date: '2026-10-20', t: 5, from: { k: 'cash', id: 'cash1' } })];
  const r = eff([cash], [], ex);
  const series = c.monthlyNetWorth(r.items, '2026-12', 3, 50).map((m) => m.net);
  assert.deepEqual(series, [700, 700, 700]); // Ekim sonu ve sonrası
  assert.equal(c.monthlyNetWorth([cash], '2026-12', 3, 50)[0].net, 1000, 'kaynaksız karşılaştırma');
  // kaynak kalemi harcama tarihinden sonra oluşturulduysa etkisi yok sayılır (kalem o tarihte yoktu)
  const late = cashItem('cash1', 1000, '2026-11-15', 1);
  assert.equal(last(eff([late], [], ex).items[0].history), 1000);
});

test('ödeme kaynağı: borç kalemleri 0\'ın altına inmez; bilinmeyen kaynak yok sayılır', () => {
  const card = c.validateCard({ id: 'k1', name: 'K', cur: 'TRY', limit: 1000, closeDay: 1, dueDay: 2, history: [{ date: '2026-12-01', value: 100 }] }).value;
  const r = eff([], [card], [], [{ id: 'p', date: '2026-12-02', amount: 500, card: 'k1', bank: 'yok' }]);
  assert.equal(last(r.cards[0].history), 0);
  const r2 = eff([cashItem('cash1', 50)], [], [X2({ amount: 10, date: '2026-12-02', from: { k: 'cash', id: 'olmayan' } })]);
  assert.equal(last(r2.items[0].history), 50);
});

test('kart ödemesi bankadan: banka ve kart birlikte değişir', () => {
  const bank = cashItem('bank1', 8000);
  const card = c.validateCard({ id: 'k1', name: 'Bonus', cur: 'TRY', limit: 60000, closeDay: 20, dueDay: 30, history: [{ date: '2026-12-01', value: 5000 }] }).value;
  const p = c.validateCardPay({ amount: '2.000', date: '2026-12-03', card: 'k1', bank: 'bank1', t: 9 });
  assert.ok(p.ok);
  const r = eff([bank], [card], [], [p.value]);
  assert.deepEqual([last(r.items[0].history), last(r.cards[0].history)], [6000, 3000]);
  const none = eff([bank], [card], [], []);
  assert.deepEqual([last(none.items[0].history), last(none.cards[0].history)], [8000, 5000], 'ödeme silinince eski hâl');
  assert.equal(c.validateCardPay({ amount: 0, date: 'x', card: '', bank: '' }).errors.length, 4);
});

test('değer kaydı ve harcama zaman damgası/kaynak doğrulanır', () => {
  assert.equal(c.validateEntry({ date: '2026-12-01', value: 5, t: 123 }).value.t, 123);
  assert.equal('t' in c.validateEntry({ date: '2026-12-01', value: 5 }).value, false);
  assert.deepEqual(c.validateExpense({ amount: 1, date: '2026-12-01', from: { k: 'cash', id: 'a' }, t: 7 }).value.from, { k: 'cash', id: 'a' });
  assert.equal('from' in c.validateExpense({ amount: 1, date: '2026-12-01', from: { k: 'zzz', id: 'a' } }).value, false);
  assert.equal(c.validateItem({ kind: 'asset', type: 'cash', name: 'x', history: [{ date: '2026-12-01', value: 5, t: 9 }] }).value.history[0].t, 9);
});

test('ödendi/alındı: kaynak bakiyesi, kart borcu, geri alma, ek gelir', () => {
  const bank = c.validateItem({ kind: 'asset', type: 'bank', name: 'B', history: [{ date: '2026-12-01', value: 8000 }] }).value;
  const card = c.validateCard({ name: 'K', limit: 10000, closeDay: 1, dueDay: 10, history: [{ date: '2026-12-01', value: 5000 }] }).value;
  const kira = c.validatePayment({ name: 'Kira', amount: 1000, day: 1, from: { k: 'bank', id: bank.id } }).value;
  const net = c.validatePayment({ name: 'Net', amount: 200, day: 1, from: { k: 'card', id: card.id } }).value;
  const burs = c.validateIncome({ name: 'Burs', amount: 3000, day: 1, from: { k: 'bank', id: bank.id } }).value;
  const ek = c.validateExtra({ amount: 500, date: '2026-12-02', from: { k: 'bank', id: bank.id } }).value;
  let f = c.setFlow([], kira, '2026-12', true, '2026-12-03', 1, false);
  f = c.setFlow(f, net, '2026-12', true, '2026-12-03', 2, false);
  f = c.setFlow(f, burs, '2026-12', true, '2026-12-03', 3, true);
  const now = (fl, ex) => { const r = c.applyEffects([bank], [card], [], [], 50, fl, ex); return [r.items[0].history.at(-1).value, r.cards[0].history.at(-1).value]; };
  assert.deepEqual(now(f, [ek]), [10500, 5200]);
  assert.deepEqual(now(c.setFlow(f, kira, '2026-12', false), []), [11000, 5200]);
  assert.deepEqual(f.map((x) => c.validateFlow(x).value), f);
  assert.equal(c.setFlow([], { id: 'x', amount: 1 }, '2026-12', true, '2026-12-03', 1).length, 0);
  assert.equal('from' in c.validateIncome({ ...burs, from: { k: 'card', id: card.id } }).value, false);
});

test('beklemedeki varlık toplama girmez; satılınca hesaba eklenir', () => {
  const mk = (type, value, extra) => c.validateItem({ kind: 'asset', type, name: type, history: [{ date: '2026-12-01', value }], ...extra }).value;
  const bank = mk('bank', 1000), car = mk('vehicle', 500, { wait: true }), bonus = mk('receivable', 200), own = mk('other', 50, { wait: false });
  assert.deepEqual([bank.wait, car.wait, bonus.wait, own.wait], [undefined, true, true, false]);
  assert.equal(c.validateItem(own).value.wait, false);
  const all = [bank, car, bonus, own];
  assert.equal(c.netWorthAt(all, '2026-12-05').assets, 1050);
  assert.deepEqual(c.byType(all, '2026-12-05').map((x) => x.type), ['bank', 'other']);
  const flow = { id: 'sold:' + car.id, date: '2026-12-05', t: 1, amount: 450, cur: 'TRY', from: { k: 'bank', id: bank.id }, inc: true };
  assert.deepEqual(c.validateFlow(flow).value, flow);
  assert.equal(c.netWorthAt(c.applyEffects([bank], [], [], [], 50, [flow]).items, '2026-12-05').assets, 1450);
});

test('hızlı harcama önerileri: sıklık, son tutar, ekstre ve notsuzlar hariç', () => {
  const e = (note, amount, date, x) => c.validateExpense({ note, amount, date, cat: 'food', ...x }).value;
  const q = c.quickNotes([e('Kahve', 100, '2026-12-01'), e('kahve', 120, '2026-12-03'), e('Simit', 20, '2026-12-04'),
    e('', 5, '2026-12-04'), e('OPET', 900, '2026-12-04', { src: 'import' })]);
  assert.deepEqual(q.map((x) => [x.note, x.amount, x.count]), [['kahve', 120, 2], ['Simit', 20, 1]]);
});

test('yıl özeti: yalnız gerçekleşenler, ilk kayıttan bugüne', () => {
  const d = {
    incomes: [c.validateIncome({ name: 'Burs', amount: 3000, day: 1, paid: ['2026-11'] }).value],
    payments: [c.validatePayment({ name: 'Kira', amount: 1000, day: 1, paid: ['2026-11'] }).value],
    expenses: [c.validateExpense({ amount: 200, date: '2026-11-03', cat: 'food' }).value, c.validateExpense({ amount: 50, date: '2026-12-02', cat: 'market' }).value,
      c.validateExpense({ amount: 999, date: '2026-12-02', dad: true }).value],
    extras: [], loans: [],
  };
  const r = c.yearReport(d, 2026, null, '2026-12-05');
  assert.deepEqual(r.months.map((m) => [m.month, m.income, m.spend, m.net]), [['2026-11', 3000, 1200, 1800], ['2026-12', 0, 50, -50]]);
  assert.deepEqual([r.net, r.top.month, r.cats[0].cat], [1750, '2026-11', 'food']);
  assert.equal(c.yearReport(d, 2025, null, '2026-12-05').months.length, 0);
});

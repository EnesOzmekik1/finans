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

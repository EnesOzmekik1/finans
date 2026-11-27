const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../js/calc.js');

const T = (o) => ({ id: o.id || c.makeId(), type: 'expense', amount: 10, category: 'food', date: '2025-03-10', note: '', ...o });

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

test('validateTx geçerli girdiyi normalize eder', () => {
  const r = c.validateTx({ type: 'expense', amount: '12,345', category: 'food', date: '2025-03-01', note: '  market ' });
  assert.ok(r.ok);
  assert.equal(r.value.amount, 12.35);
  assert.equal(r.value.note, 'market');
  assert.ok(r.value.id);
});

test('validateTx hataları toplar', () => {
  const r = c.validateTx({ type: 'x', amount: 0, category: '', date: 'bad' });
  assert.ok(!r.ok);
  assert.equal(r.errors.length, 4);
  assert.ok(!c.validateTx({ type: 'income', amount: -3, category: 'a', date: '2025-01-01' }).ok);
  assert.ok(!c.validateTx(null).ok);
});

test('add/update/remove değişmezdir', () => {
  const a = T({ id: 'a' });
  const l1 = [a];
  const l2 = c.addTx(l1, T({ id: 'b' }));
  assert.equal(l1.length, 1);
  assert.equal(l2.length, 2);
  const l3 = c.updateTx(l2, 'a', { amount: 99, id: 'zzz' });
  assert.equal(l3[0].amount, 99);
  assert.equal(l3[0].id, 'a');
  assert.equal(l2[0].amount, 10);
  assert.deepEqual(c.removeTx(l3, 'a').map((t) => t.id), ['b']);
  assert.equal(c.removeTx(l3, 'yok').length, 2);
});

test('summarize ay bazında gelir/gider/net ve kırılım', () => {
  const txs = [
    T({ type: 'income', amount: 5000, category: 'salary' }),
    T({ amount: 0.1, category: 'food' }),
    T({ amount: 0.2, category: 'food' }),
    T({ amount: 100, category: 'rent' }),
    T({ amount: 999, date: '2025-04-01' }),
  ];
  const s = c.summarize(txs, '2025-03');
  assert.equal(s.income, 5000);
  assert.equal(s.expense, 100.3);
  assert.equal(s.net, 4899.7);
  assert.deepEqual(s.byCategory.map((x) => x.category), ['rent', 'food']);
  assert.equal(s.byCategory[1].total, 0.3);
  assert.ok(Math.abs(s.byCategory.reduce((a, x) => a + x.share, 0) - 1) < 1e-9);
});

test('summarize boş ay sıfır döner', () => {
  const s = c.summarize([], '2025-01');
  assert.deepEqual([s.income, s.expense, s.net, s.byCategory.length], [0, 0, 0, 0]);
});

test('monthlySeries eskiden yeniye n ay verir', () => {
  const txs = [T({ date: '2025-01-05', amount: 5 }), T({ type: 'income', date: '2025-03-05', amount: 7 })];
  const s = c.monthlySeries(txs, '2025-03', 3);
  assert.deepEqual(s.map((x) => x.month), ['2025-01', '2025-02', '2025-03']);
  assert.deepEqual(s.map((x) => x.expense), [5, 0, 0]);
  assert.deepEqual(s.map((x) => x.income), [0, 0, 7]);
});

test('filterTx: ay, tür, kategori, aralık, tutar', () => {
  const txs = [
    T({ id: '1', date: '2025-03-01', amount: 10 }),
    T({ id: '2', date: '2025-03-15', amount: 50, category: 'rent' }),
    T({ id: '3', date: '2025-04-01', type: 'income', amount: 70, category: 'salary' }),
  ];
  const ids = (f) => c.filterTx(txs, f).map((t) => t.id);
  assert.deepEqual(ids({}), ['1', '2', '3']);
  assert.deepEqual(ids({ month: '2025-03' }), ['1', '2']);
  assert.deepEqual(ids({ type: 'income' }), ['3']);
  assert.deepEqual(ids({ category: 'rent' }), ['2']);
  assert.deepEqual(ids({ from: '2025-03-10', to: '2025-03-31' }), ['2']);
  assert.deepEqual(ids({ min: 20, max: 60 }), ['2']);
  assert.deepEqual(ids({ min: '', max: '' }), ['1', '2', '3']);
});

test('filterTx arama: not + kategori adı, Türkçe büyük/küçük harf', () => {
  const cats = [{ id: 'food', name: 'Yiyecek' }, { id: 'rent', name: 'Kira' }];
  const txs = [T({ id: '1', note: 'İstanbul market' }), T({ id: '2', category: 'rent', note: '' })];
  assert.deepEqual(c.filterTx(txs, { q: 'istanbul' }, cats).map((t) => t.id), ['1']);
  assert.deepEqual(c.filterTx(txs, { q: 'KİRA' }, cats).map((t) => t.id), ['2']);
  assert.deepEqual(c.filterTx(txs, { q: 'yiyecek' }, cats).map((t) => t.id), ['1']);
  assert.deepEqual(c.filterTx(txs, { q: 'yok' }, cats), []);
});

test('sortTx girdiyi bozmaz, tarih ve tutara göre sıralar', () => {
  const txs = [T({ id: 'a', date: '2025-01-02', amount: 5 }), T({ id: 'b', date: '2025-01-03', amount: 1 }), T({ id: 'c', date: '2025-01-01', amount: 9 })];
  assert.deepEqual(c.sortTx(txs).map((t) => t.id), ['b', 'a', 'c']);
  assert.deepEqual(c.sortTx(txs, 'date', 'asc').map((t) => t.id), ['c', 'a', 'b']);
  assert.deepEqual(c.sortTx(txs, 'amount', 'desc').map((t) => t.id), ['c', 'a', 'b']);
  assert.deepEqual(txs.map((t) => t.id), ['a', 'b', 'c']);
});

test('groupByDay ardışık günleri gruplar ve günlük net hesaplar', () => {
  const txs = c.sortTx([
    T({ id: 'a', date: '2025-03-02', amount: 0.1 }),
    T({ id: 'b', date: '2025-03-02', amount: 0.2 }),
    T({ id: 'c', date: '2025-03-01', type: 'income', amount: 100 }),
    T({ id: 'd', date: '2025-03-01', amount: 40 }),
  ]);
  const g = c.groupByDay(txs);
  assert.deepEqual(g.map((x) => x.date), ['2025-03-02', '2025-03-01']);
  assert.deepEqual(g.map((x) => x.net), [-0.3, 60]);
  assert.deepEqual(g.map((x) => x.items.length), [2, 2]);
  assert.deepEqual(c.groupByDay([]), []);
});

test('budgetStatus eşikleri', () => {
  assert.equal(c.budgetStatus(10, 0).level, 'none');
  assert.equal(c.budgetStatus(10, undefined).level, 'none');
  assert.equal(c.budgetStatus(79, 100).level, 'ok');
  assert.equal(c.budgetStatus(80, 100).level, 'warn');
  assert.equal(c.budgetStatus(100, 100).level, 'warn');
  assert.equal(c.budgetStatus(100.01, 100).level, 'over');
  assert.equal(c.budgetStatus(130, 100).remaining, -30);
});

test('budgetReport sadece limitli kategoriler, en doluya göre', () => {
  const txs = [T({ category: 'food', amount: 90 }), T({ category: 'rent', amount: 10 }), T({ category: 'fun', amount: 5 })];
  const r = c.budgetReport(txs, '2025-03', { food: 100, rent: 100, fun: 0, empty: 50 });
  assert.deepEqual(r.map((x) => x.category), ['food', 'rent', 'empty']);
  assert.equal(r[0].level, 'warn');
  assert.equal(r[2].spent, 0);
});

test('reassign kategori taşır', () => {
  const r = c.reassign([T({ category: 'a' }), T({ category: 'b' })], 'a', 'z');
  assert.deepEqual(r.map((t) => t.category), ['z', 'b']);
});

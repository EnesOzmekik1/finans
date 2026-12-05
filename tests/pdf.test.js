const test = require('node:test'), assert = require('node:assert/strict');
const c = require('../js/calc.js'), pdf = require('../js/pdf.js'), S = require('../js/store.js');

test('ekstre satırları: toplamlar, durumlar, babamın kartı ayrı', () => {
  const d = S.defaults();
  d.payments = [c.validatePayment({ name: 'Kira', amount: 1000, day: 1, paid: ['2026-12'] }).value];
  d.incomes = [c.validateIncome({ name: 'Burs', amount: 3000, day: 15 }).value];
  d.expenses = [c.validateExpense({ amount: 200, date: '2026-12-03', note: 'MİGROS', cat: 'market' }).value,
    c.validateExpense({ amount: 90, date: '2026-12-04', dad: true }).value, c.validateExpense({ amount: 5, date: '2026-11-04' }).value];
  const rows = pdf.statement(d, '2026-12', null, '2026-12');
  const find = (t) => rows.find((x) => x.text === t);
  assert.match(find('Gider').amt, /1\.200,00/);
  assert.equal(find('Kira').sub, 'Ödendi');
  assert.equal(find('Burs').sub, 'Düzenli · alınmadı');
  assert.equal(find('MİGROS').date, '03.12.2026');
  assert.ok(find('Babamın kartı (gidere eklenmez)'));
  assert.equal(rows.filter((x) => x.date && x.date.endsWith('11.2026')).length, 0);
});

test('sayfalama ve PDF yapısı: xref konumları nesnelere denk gelir', () => {
  const rows = Array.from({ length: 50 }, () => ({ k: 'r' }));
  const pages = pdf.paginate(rows, 660);
  assert.deepEqual([pages.length, pages.flat().length], [5, 50]);
  const text = Buffer.from(pdf.buildPdf([new Uint8Array([1, 2]), new Uint8Array([3])], 10, 10)).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.endsWith('%%EOF\n') && text.includes('/Count 2'));
  const offs = [...text.matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(text.slice(o).startsWith(`${i + 1} 0 obj`)));
  assert.equal(offs.length, 8);
  assert.ok(text.slice(Number(text.match(/startxref\n(\d+)/)[1])).startsWith('xref'));
});

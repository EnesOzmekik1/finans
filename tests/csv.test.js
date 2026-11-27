const test = require('node:test');
const assert = require('node:assert/strict');
const csv = require('../js/csv.js');

const cats = [
  { id: 'food', name: 'Yiyecek', kind: 'expense', color: '#111111' },
  { id: 'salary', name: 'Maaş', kind: 'income', color: '#222222' },
];
const tx = (o) => ({ id: 'i' + Math.random(), type: 'expense', amount: 10, category: 'food', date: '2025-03-01', note: '', ...o });

test('escapeCell tırnak, ayraç, satır sonu ve formül enjeksiyonu', () => {
  assert.equal(csv.escapeCell('düz', ';'), 'düz');
  assert.equal(csv.escapeCell('a;b', ';'), '"a;b"');
  assert.equal(csv.escapeCell('a,b', ';'), 'a,b');
  assert.equal(csv.escapeCell('o "x"', ';'), '"o ""x"""');
  assert.equal(csv.escapeCell('a\nb', ';'), '"a\nb"');
  assert.equal(csv.escapeCell('=1+1', ';'), "'=1+1");
  assert.equal(csv.escapeCell(12.5, ';'), '12.5');
  assert.equal(csv.escapeCell(null, ';'), '');
});

test('parseCSV tırnaklı alan, kaçış ve alan içi satır sonu', () => {
  const rows = csv.parseCSV('a;b;c\r\n"x;y";"he said ""hi""";"l1\nl2"\r\n', ';');
  assert.deepEqual(rows.map((r) => r.cells), [['a', 'b', 'c'], ['x;y', 'he said "hi"', 'l1\nl2']]);
  assert.deepEqual(rows.map((r) => r.line), [1, 2]);
});

test('parseCSV boş satırları atlar, BOM ve son satır sonu olmayan girdi', () => {
  const rows = csv.parseCSV('﻿a;b\n\n\nc;d');
  assert.deepEqual(rows.map((r) => r.cells), [['a', 'b'], ['c', 'd']]);
  assert.equal(rows[1].line, 4);
});

test('parseCSV boş ama tırnaklı alanı korur', () => {
  assert.deepEqual(csv.parseCSV('""\n', ';').map((r) => r.cells), [['']]);
  assert.deepEqual(csv.parseCSV('a;;c', ';')[0].cells, ['a', '', 'c']);
});

test('detectDelimiter', () => {
  assert.equal(csv.detectDelimiter('a;b;c'), ';');
  assert.equal(csv.detectDelimiter('a,b,c'), ',');
  assert.equal(csv.detectDelimiter('a\tb'), '\t');
  assert.equal(csv.detectDelimiter('"a;b",c,d'), ',');
  assert.equal(csv.detectDelimiter('tek'), ';');
});

test('toCSV başlık, BOM, kategori adı ve tür kelimeleri', () => {
  const out = csv.toCSV([tx({ note: 'a;b' }), tx({ type: 'income', category: 'salary', amount: 5000.5 })], cats);
  assert.ok(out.startsWith('﻿tarih;tür;kategori;tutar;not\r\n'));
  assert.ok(out.includes('2025-03-01;gider;Yiyecek;10;"a;b"\r\n'));
  assert.ok(out.includes('2025-03-01;gelir;Maaş;5000.5;\r\n'));
});

test('dışa → içe aktarma gidiş dönüşü veriyi korur', () => {
  const orig = [
    tx({ note: 'virgül, ;noktalı "tırnak"\nikinci satır', amount: 1234.56 }),
    tx({ type: 'income', category: 'salary', amount: 7000, date: '2025-02-28', note: '=HYPERLINK("x")' }),
    tx({ amount: 0.07, date: '2024-12-31', note: '-5 indirim' }),
  ];
  const r = csv.importCSV(csv.toCSV(orig, cats), cats);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.newCategories, []);
  assert.deepEqual(r.transactions.map(({ id, ...t }) => t), orig.map(({ id, ...t }) => t));
});

test('importCSV: bilinmeyen kategori yaratılır, aynı isim tekrar kullanılır', () => {
  const r = csv.importCSV('tarih;tür;kategori;tutar;not\n2025-01-01;gider;Spor;50;a\n2025-01-02;gider;spor;20;b\n', cats, [], () => '#abcdef');
  assert.equal(r.newCategories.length, 1);
  assert.equal(r.newCategories[0].name, 'Spor');
  assert.equal(r.newCategories[0].kind, 'expense');
  assert.equal(r.newCategories[0].color, '#abcdef');
  assert.equal(new Set(r.transactions.map((t) => t.category)).size, 1);
  assert.equal(r.transactions[0].category, r.newCategories[0].id);
});

test('importCSV: aynı ad farklı türde ayrı kategori olur', () => {
  const r = csv.importCSV('2025-01-01;gelir;Yiyecek;5;\n', cats);
  assert.equal(r.newCategories.length, 1);
  assert.equal(r.newCategories[0].kind, 'income');
});

test('importCSV: hatalı satırlar satır numarasıyla raporlanır, geçerliler alınır', () => {
  const text = [
    'tarih;tür;kategori;tutar;not',
    '2025-01-01;gider;Yiyecek;10;ok',
    'bozuk;gider;Yiyecek;10;',
    '2025-01-02;harcama;Yiyecek;10;',
    '2025-01-03;gider;Yiyecek;-5;',
    '2025-01-04;gider;;5;',
    '2025-01-05;gider',
    '2025-02-30;gider;Yiyecek;1;',
  ].join('\n');
  const r = csv.importCSV(text, cats);
  assert.equal(r.transactions.length, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 4, 5, 6, 7, 8]);
});

test('importCSV: başlıksız, virgüllü, GG.AA.YYYY tarihli, Türkçe sayılı dosya', () => {
  const r = csv.importCSV('05.03.2025,Gider,Yiyecek,"1.234,50",market\n', cats);
  assert.deepEqual(r.errors, []);
  assert.equal(r.transactions[0].date, '2025-03-05');
  assert.equal(r.transactions[0].amount, 1234.5);
  assert.equal(r.transactions[0].note, 'market');
});

test('importCSV: mevcut ve dosya içi tekrarlar atlanır', () => {
  const existing = [tx({ note: 'a' })];
  const r = csv.importCSV('2025-03-01;gider;Yiyecek;10;a\n2025-03-01;gider;Yiyecek;10;b\n2025-03-01;gider;Yiyecek;10;b\n', cats, existing);
  assert.equal(r.transactions.length, 1);
  assert.equal(r.skipped, 2);
});

test('importCSV: boş girdi', () => {
  const r = csv.importCSV('', cats);
  assert.deepEqual([r.transactions.length, r.errors.length], [0, 0]);
});

test('normalizeDate', () => {
  assert.equal(csv.normalizeDate('5.3.2025'), '2025-03-05');
  assert.equal(csv.normalizeDate('05/03/2025'), '2025-03-05');
  assert.equal(csv.normalizeDate('2025-03-05'), '2025-03-05');
  assert.equal(csv.normalizeDate('31.02.2025'), null);
  assert.equal(csv.normalizeDate('x'), null);
});

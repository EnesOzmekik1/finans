const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/store.js');

const fake = (init = {}, fail = false) => {
  const m = { ...init };
  return {
    m,
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { if (fail) throw new Error('quota'); m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
  };
};

test('boş depo varsayılanları verir', () => {
  const d = S.createStore(fake()).load();
  assert.equal(d.transactions.length, 0);
  assert.ok(d.categories.some((c) => c.kind === 'income'));
  assert.ok(d.categories.some((c) => c.kind === 'expense'));
  assert.deepEqual(d.settings, { theme: 'auto', lastBackup: null });
});

test('varsayılanlar paylaşılan durumu değiştirmez', () => {
  const a = S.defaults(); a.categories[0].name = 'X';
  assert.notEqual(S.defaults().categories[0].name, 'X');
});

test('kaydet → yükle gidiş dönüşü', () => {
  const st = S.createStore(fake());
  const d = S.defaults();
  d.transactions.push({ id: 't1', type: 'expense', amount: 12.5, category: 'food', date: '2025-03-01', note: 'x' });
  d.budgets.food = 300;
  d.settings = { theme: 'dark', lastBackup: '2025-03-02' };
  assert.equal(st.save(d), true);
  assert.deepEqual(st.load(), d);
});

test('bozuk JSON varsayılana düşer, fırlatmaz', () => {
  assert.equal(S.createStore(fake({ [S.KEY]: '{bozuk' })).load().transactions.length, 0);
  assert.equal(S.createStore(fake({ [S.KEY]: 'null' })).load().categories.length > 0, true);
});

test('sanitize geçersiz işlem, bilinmeyen kategori, kötü bütçe ve ayarı eler', () => {
  const d = S.sanitize({
    transactions: [
      { id: 'a', type: 'expense', amount: 5, category: 'food', date: '2025-01-01' },
      { id: 'b', type: 'expense', amount: -5, category: 'food', date: '2025-01-01' },
      { id: 'c', type: 'expense', amount: 5, category: 'yokkategori', date: '2025-01-01' },
      null, 7,
    ],
    budgets: { food: 100, rent: -1, yok: 50, fun: 'abc' },
    settings: { theme: 'neon', lastBackup: 'dün' },
  });
  assert.deepEqual(d.transactions.map((t) => t.id), ['a']);
  assert.deepEqual(d.budgets, { food: 100 });
  assert.deepEqual(d.settings, { theme: 'auto', lastBackup: null });
});

test('sanitize kategorileri temizler: tekrar id, boş ad, kötü renk', () => {
  const d = S.sanitize({ categories: [
    { id: 'a', name: ' Ad ', kind: 'income', color: 'red' },
    { id: 'a', name: 'Tekrar' },
    { id: 'b', name: '  ' },
    { id: 5, name: 'x' },
  ] });
  assert.equal(d.categories.length, 1);
  assert.equal(d.categories[0].name, 'Ad');
  assert.match(d.categories[0].color, /^#[0-9a-f]{6}$/i);
});

test('kota hatası save()de false döner', () => {
  assert.equal(S.createStore(fake({}, true)).save(S.defaults()), false);
});

test('clear veriyi siler', () => {
  const f = fake();
  const st = S.createStore(f);
  st.save(S.defaults());
  assert.ok(S.KEY in f.m);
  st.clear();
  assert.ok(!(S.KEY in f.m));
});

test('colorAt döngüsel', () => {
  assert.equal(S.colorAt(0), S.colorAt(S.PALETTE.length));
  assert.equal(S.colorAt(-1), S.PALETTE[S.PALETTE.length - 1]);
});

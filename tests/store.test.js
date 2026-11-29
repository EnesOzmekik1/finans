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
const IT = { id: 'i1', kind: 'asset', type: 'gold', name: 'Altın', note: '', history: [{ date: '2025-01-01', value: 30000, qty: 10, price: 3000 }] };
const PY = { id: 'p1', name: 'Kira', amount: 12000, day: 5, note: '', paid: ['2025-01'] };

test('boş depo varsayılanları verir; anahtar ft.v2', () => {
  assert.equal(S.KEY, 'ft.v2');
  assert.deepEqual(S.createStore(fake()).load(), { v: 2, items: [], payments: [], settings: { theme: 'auto', lastBackup: null } });
});

test('eski v1 verisi okunmaz (taşınmaz)', () => {
  assert.equal(S.createStore(fake({ 'ft.data.v1': '{"transactions":[1]}' })).load().items.length, 0);
});

test('kaydet → yükle gidiş dönüşü', () => {
  const st = S.createStore(fake());
  const d = S.defaults();
  d.items.push(IT); d.payments.push(PY);
  d.settings = { theme: 'dark', lastBackup: '2025-03-02' };
  assert.equal(st.save(d), true);
  assert.deepEqual(st.load(), d);
});

test('bozuk JSON varsayılana düşer, fırlatmaz', () => {
  assert.equal(S.createStore(fake({ [S.KEY]: '{bozuk' })).load().items.length, 0);
  assert.equal(S.createStore(fake({ [S.KEY]: 'null' })).load().payments.length, 0);
});

test('sanitize geçersiz kayıtları, tekrar id ve kötü ayarı eler', () => {
  const d = S.sanitize({
    items: [IT, { ...IT }, { ...IT, id: 'i2', kind: 'debt' }, null, 7, { ...IT, id: 'i3', history: [] }],
    payments: [PY, { ...PY, id: 'p2', day: 0 }, 'x'],
    settings: { theme: 'neon', lastBackup: 'dün' },
  });
  assert.deepEqual(d.items.map((x) => x.id), ['i1']);
  assert.deepEqual(d.payments.map((x) => x.id), ['p1']);
  assert.deepEqual(d.settings, { theme: 'auto', lastBackup: null });
});

test('yedek: toBackup → parseBackup gidiş dönüşü', () => {
  const d = S.defaults(); d.items.push(IT); d.payments.push(PY);
  const r = S.parseBackup(S.toBackup(d, '2025-03-01'));
  assert.deepEqual(r, { items: [IT], payments: [PY], dropped: 0 });
});

test('parseBackup yanlış dosyayı reddeder, bozuk kayıtları sayar', () => {
  assert.throws(() => S.parseBackup('tarih;tür'), /JSON değil/);
  assert.throws(() => S.parseBackup('{"v":1}'), /v2 yedeği değil/);
  const r = S.parseBackup(JSON.stringify({ app: 'finans', v: 2, items: [IT, { kind: 'x' }], payments: [{}] }));
  assert.equal(r.items.length, 1);
  assert.equal(r.dropped, 2);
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

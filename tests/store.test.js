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
const IT = { id: 'i1', kind: 'asset', type: 'gold', cur: 'TRY', name: 'Altın', note: '', history: [{ date: '2025-01-01', value: 30000, qty: 10, price: 3000 }] };
const PY = { id: 'p1', name: 'Kira', amount: 12000, day: 5, note: '', paid: ['2025-01'] };
const CD = { id: 'c1', name: 'Chase', cur: 'USD', limit: 5000, closeDay: 15, dueDay: 10, keep: true, opened: '2020-01-01', rate: null, note: '', history: [{ date: '2025-01-01', value: 400 }], paid: ['2025-01'] };
const SC = { date: '2025-01-01', value: 742 };

test('boş depo varsayılanları verir; anahtar ft.v2', () => {
  assert.equal(S.KEY, 'ft.v2');
  assert.deepEqual(S.createStore(fake()).load(), S.defaults());
  assert.deepEqual(S.defaults().settings, { theme: 'auto', lastBackup: null, rate: null, rateDate: null, rateSrc: null, hide: false, onboarded: false });
});

test('eski v1 verisi okunmaz (taşınmaz)', () => {
  assert.equal(S.createStore(fake({ 'ft.data.v1': '{"transactions":[1]}' })).load().items.length, 0);
});

test('kaydet → yükle gidiş dönüşü', () => {
  const st = S.createStore(fake());
  const d = S.defaults();
  d.items.push(IT); d.payments.push(PY); d.cards.push(CD); d.scores.push(SC);
  d.settings = { theme: 'dark', lastBackup: '2025-03-02', rate: 50.79, rateDate: '2025-03-02', rateSrc: 'api', hide: true, onboarded: true, usd: true };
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
  assert.deepEqual(d.settings, S.defaults().settings);
});

test('yedek: toBackup → parseBackup gidiş dönüşü', () => {
  const d = S.defaults(); d.items.push(IT); d.payments.push(PY); d.cards.push(CD); d.scores.push(SC);
  const r = S.parseBackup(S.toBackup(d, '2025-03-01'));
  assert.deepEqual(r, { items: [IT], payments: [PY], cards: [CD], scores: [SC], loans: [], goals: [], expenses: [], incomes: [], extras: [], cardPays: [], flows: [], dropped: 0, prefs: {} });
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

test('v2 verisi (kartsız, kursuz) sorunsuz yüklenir', () => {
  const d = S.sanitize({ items: [{ ...IT, cur: undefined }], payments: [PY], settings: { theme: 'dark' } });
  assert.equal(d.items[0].cur, 'TRY');
  assert.deepEqual([d.cards, d.scores, d.settings.rate], [[], [], null]);
});

test('sanitize kartları, puanları ve kuru temizler', () => {
  const d = S.sanitize({
    cards: [CD, { ...CD }, { ...CD, id: 'c2', limit: 0 }],
    scores: [SC, { date: '2025-01-01', value: 750 }, { date: '2025-02-01', value: 999 }, { date: '2024-12-01', value: 700 }],
    settings: { rate: 0.5, rateDate: '2025-01-01' },
  });
  assert.deepEqual(d.cards.map((c) => c.id), ['c1']);
  assert.deepEqual(d.scores, [{ date: '2024-12-01', value: 700 }, { date: '2025-01-01', value: 750 }]);
  assert.equal(d.settings.rate, null);
  assert.equal(S.sanitize({ settings: { rate: 40, rateDate: '2025-01-01', rateSrc: 'x' } }).settings.rateSrc, 'api');
});

test('sanitize piyasa kaydını temizler', () => {
  const mk = { fetched: '2026-11-29T14:00:00Z', updated: '2026-11-29 17:12', rows: [{ id: 'USD', price: 50.7, change: 0.1 }, { id: 'KÖTÜ', price: 1 }, null] };
  assert.deepEqual(S.sanitize({ market: mk }).market, { fetched: mk.fetched, updated: mk.updated, rows: [{ id: 'USD', price: 50.7, change: 0.1 }] });
  assert.equal(S.sanitize({ market: { fetched: 'x', rows: [] } }).market, null);
  assert.equal(S.defaults().market, null);
});

test('hide ve onboarded yalnızca true kabul eder', () => {
  const d = S.sanitize({ settings: { hide: 'evet', onboarded: 1 } });
  assert.deepEqual([d.settings.hide, d.settings.onboarded], [false, false]);
  assert.equal(S.sanitize({ settings: { hide: true } }).settings.hide, true);
});

test('kredi, hedef, harcama gidiş dönüşü ve temizlik', () => {
  const LN = { id: 'l1', name: 'Taşıt', type: 'tasit', bank: 'X Bank', principal: 100000, rate: 3, months: 12, kkdf: 15, bsmv: 15, first: '2026-01-15' };
  const GL = { id: 'g1', name: 'Milyon', type: 'net', target: 1000000, item: null, base: 0, by: null, created: '2026-11-29' };
  const EX = { id: 'e1', date: '2026-11-03', amount: 54.2, cur: 'USD', cat: 'market', note: 'WF', src: 'import', card: null };
  const d = S.sanitize({ loans: [LN, { ...LN, id: 'l2', months: 0 }], goals: [GL, { id: 'g2' }], expenses: [EX, { id: 'e2', amount: -1 }] });
  assert.deepEqual([d.loans, d.goals, d.expenses], [[LN], [GL], [EX]]);
  const r = S.parseBackup(S.toBackup(d, '2026-11-29'));
  assert.deepEqual([r.loans, r.goals, r.expenses, r.dropped], [[LN], [GL], [EX], 0]);
});

test('gelirler gidiş dönüşü', () => {
  const IN = { id: 'i1', name: 'Burs', amount: 3000, day: 15, note: '', paid: ['2026-11'], cur: 'TRY' };
  const XT = { id: 'x1', date: '2026-11-20', amount: 120, cur: 'USD', cat: 'gig', note: 'Taşıma işi' };
  const d = S.sanitize({ incomes: [IN, { id: 'i2', amount: 0 }], extras: [XT, { id: 'x2', date: 'x' }] });
  assert.deepEqual([d.incomes, d.extras], [[IN], [XT]]);
  const r = S.parseBackup(S.toBackup(d, '2026-11-29'));
  assert.deepEqual([r.incomes, r.extras, r.dropped], [[IN], [XT], 0]);
});

test('borç planı ayarları temizlenir', () => {
  const d = S.sanitize({ settings: { payoff: { USD: { budget: 800, method: 'snowball' }, TRY: { budget: -5 }, EUR: { budget: 1 } } } });
  assert.deepEqual(d.settings.payoff, { USD: { budget: 800, method: 'snowball' } });
  assert.equal(S.defaults().settings.payoff, undefined);
});

test('kategori limitleri ve abonelik alanları temizlenir', () => {
  const d = S.sanitize({ settings: { limits: { food: 3000, zzz: 5, market: -1 } }, payments: [{ id: 'p', name: 'Netflix', amount: 230, day: 5, sub: true, trial: '2026-12-01' }] });
  assert.deepEqual(d.settings.limits, { food: 3000 });
  assert.deepEqual([d.payments[0].sub, d.payments[0].trial], [true, '2026-12-01']);
  assert.equal(S.sanitize({ settings: { limits: { x: 1 } } }).settings.limits, undefined);
});

test('yedek tercihleri taşır (limitler, plan, kur)', () => {
  const d = S.defaults(); d.settings.limits = { food: 3000 }; d.settings.payoff = { USD: { budget: 500, method: 'avalanche' } };
  Object.assign(d.settings, { rate: 50.78, rateDate: '2026-11-30', rateSrc: 'api' });
  const r = S.parseBackup(S.toBackup(d, '2026-11-30'));
  assert.deepEqual(r.prefs, { limits: { food: 3000 }, payoff: { USD: { budget: 500, method: 'avalanche' } }, rate: 50.78, rateDate: '2026-11-30', rateSrc: 'api' });
});

test('kilit ayarı yalnızca geçerli biçimde kabul edilir', () => {
  const ok = { salt: 'a'.repeat(32), hash: 'b'.repeat(64) };
  assert.deepEqual(S.sanitize({ settings: { lock: ok } }).settings.lock, ok);
  assert.equal(S.sanitize({ settings: { lock: { salt: 'x', hash: '1234' } } }).settings.lock, undefined);
});

test('kart ödemesi, son kaynak ve harcama kaynağı gidiş dönüşü', () => {
  const CP = { id: 'cp1', date: '2026-12-03', amount: 2000, card: 'k1', bank: 'b1', t: 9 };
  const EX = { id: 'e1', date: '2026-12-02', amount: 40, cur: 'TRY', cat: 'food', note: '', src: 'manual', card: null, from: { k: 'cash', id: 'c1' }, t: 5 };
  const d = S.sanitize({ cardPays: [CP, { id: 'x', amount: -1 }], expenses: [EX, { ...EX, id: 'e2', from: { k: 'zzz', id: 'a' } }], settings: { lastSrc: 'cash:c1' } });
  assert.deepEqual([d.cardPays, d.expenses[0], 'from' in d.expenses[1], d.settings.lastSrc], [[CP], EX, false, 'cash:c1']);
  assert.equal(S.sanitize({ settings: { lastSrc: 'rastgele' } }).settings.lastSrc, undefined);
  const r = S.parseBackup(S.toBackup(d, '2026-12-02'));
  assert.deepEqual([r.cardPays, r.expenses[0].from], [[CP], { k: 'cash', id: 'c1' }]);
});

test('stil ayarı yalnızca bilinen değerleri tutar', () => {
  assert.equal(S.sanitize({ settings: { style: 'wallet' } }).settings.style, 'wallet');
  assert.equal('style' in S.sanitize({ settings: { style: 'x' } }).settings, false);
});

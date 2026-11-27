const test = require('node:test');
const assert = require('node:assert/strict');
const ch = require('../js/charts.js');

test('niceMax güzel üst sınır verir', () => {
  assert.equal(ch.niceMax(0), 1);
  assert.equal(ch.niceMax(-5), 1);
  assert.equal(ch.niceMax(7), 10);
  assert.equal(ch.niceMax(10), 10);
  assert.equal(ch.niceMax(11), 20);
  assert.equal(ch.niceMax(21), 25);
  assert.equal(ch.niceMax(26), 50);
  assert.equal(ch.niceMax(51), 100);
  assert.equal(ch.niceMax(1234.5), 2000);
  assert.equal(ch.niceMax(2300), 2500);
  assert.equal(ch.niceMax(0.3), 0.5);
});

test('niceMax her zaman değeri kapsar', () => {
  for (let v = 0.01; v < 1e7; v *= 1.37) assert.ok(ch.niceMax(v) >= v, String(v));
});

test('compact', () => {
  assert.equal(ch.compact(0), '0');
  assert.equal(ch.compact(999), '999');
  assert.equal(ch.compact(1500), '1.5 B');
  assert.equal(ch.compact(2500000), '2.5 Mn');
});

test('monthLabel ve monthLong', () => {
  assert.equal(ch.monthLabel('2025-01'), 'Oca');
  assert.equal(ch.monthLabel('2025-12'), 'Ara');
  assert.equal(ch.monthLong('2026-11'), 'Kasım 2026');
});

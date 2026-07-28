import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../logic.js');

test('localKey formats local dates zero-padded', () => {
  assert.equal(L.localKey(new Date(2026, 6, 27)), '2026-07-27');
  assert.equal(L.localKey(new Date(2026, 0, 3)), '2026-01-03');
});

test('localKey stays on the local date late at night', () => {
  // 23:30 local on 27 July must be 27 July, even in UTC-negative zones
  assert.equal(L.localKey(new Date(2026, 6, 27, 23, 30)), '2026-07-27');
});

test('parseKey roundtrips through localKey', () => {
  assert.equal(L.localKey(L.parseKey('2026-02-28')), '2026-02-28');
});

test('addDays crosses month boundaries', () => {
  assert.equal(L.addDays('2026-07-31', 1), '2026-08-01');
  assert.equal(L.addDays('2026-08-01', -1), '2026-07-31');
});

test('addMonths pages across years', () => {
  assert.equal(L.addMonths('2026-07', 1), '2026-08');
  assert.equal(L.addMonths('2026-01', -1), '2025-12');
});

test('weekNumber counts weeks from the start date', () => {
  assert.equal(L.weekNumber('2026-07-26', '2026-07-26', false), 1);
  assert.equal(L.weekNumber('2026-07-26', '2026-08-01', false), 1);
  assert.equal(L.weekNumber('2026-07-26', '2026-08-02', false), 2);
  assert.equal(L.weekNumber('2026-07-26', '2026-08-20', false), 4);
});

test('weekNumber clamps dates before the start to week 1', () => {
  assert.equal(L.weekNumber('2026-07-26', '2026-07-20', false), 1);
});

test('weekNumber returns 99 for full-routine mode or a missing start', () => {
  assert.equal(L.weekNumber('2026-07-26', '2026-08-02', true), 99);
  assert.equal(L.weekNumber(null, '2026-08-02', false), 99);
});

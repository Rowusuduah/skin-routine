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

test('week 1 mornings: cleanse and sunscreen only', () => {
  assert.deepEqual(L.routine(1, 'am', 1), ['cleanse', 'sunscreen']);
});

test('week 2+ mornings add niacinamide', () => {
  assert.deepEqual(L.routine(1, 'am', 2), ['cleanse', 'niacinamide', 'sunscreen']);
});

test('weekend evenings are recovery nights regardless of week', () => {
  assert.deepEqual(L.routine(0, 'pm', 4), ['cleanse', 'moisturiser']);
  assert.deepEqual(L.routine(6, 'pm', 4), ['cleanse', 'moisturiser']);
});

test('Thursday evening from week 4 is acid night', () => {
  assert.deepEqual(L.routine(4, 'pm', 4), ['cleanse', 'dry', 'glycolic', 'moisturiser']);
});

test('Thursday evening before week 4 is a normal night', () => {
  assert.deepEqual(L.routine(4, 'pm', 3), ['cleanse', 'niacinamide', 'moisturiser']);
});

test('labelFor tags acid and recovery nights', () => {
  assert.equal(L.labelFor(4, 'pm', 4).tag, 'Acid night');
  assert.equal(L.labelFor(0, 'pm', 2).tag, 'Recovery night');
  assert.equal(L.labelFor(2, 'pm', 2).tag, null);
  assert.equal(L.labelFor(2, 'am', 2).name, 'Morning');
});

const START = '2026-07-26';
// 2026-07-27 is a week-1 Monday: AM needs cleanse+sunscreen, PM needs cleanse+moisturiser
const week1Complete = { '2026-07-27': { am: ['cleanse','sunscreen'], pm: ['cleanse','moisturiser'] } };

test('REGRESSION: a complete week-1 day stays complete when evaluated later', () => {
  // The old renderHistory used *today's* week number, so week-1 days broke once week 2 began.
  assert.equal(L.dayStatus('2026-07-27', START, false, week1Complete), 'complete');
});

test('dayStatus: partial when anything is ticked, none when nothing is', () => {
  assert.equal(L.dayStatus('2026-07-27', START, false, { '2026-07-27': { am: ['cleanse'], pm: [] } }), 'partial');
  assert.equal(L.dayStatus('2026-07-27', START, false, {}), 'none');
});

test('dayStatus: days before the start date are excluded', () => {
  assert.equal(L.dayStatus('2026-07-25', START, false, {}), 'before');
});

test('dayStatus: extra ticks beyond the required set still count as complete', () => {
  const log = { '2026-07-27': { am: ['cleanse','niacinamide','sunscreen'], pm: ['cleanse','moisturiser'] } };
  assert.equal(L.dayStatus('2026-07-27', START, false, log), 'complete');
});

function completeDay(k) {
  const dow = L.parseKey(k).getDay();
  const wk = L.weekNumber(START, k, false);
  return { am: L.routine(dow, 'am', wk), pm: L.routine(dow, 'pm', wk) };
}

test('streaks count consecutive complete days ending today', () => {
  const log = {};
  for (const k of ['2026-07-26','2026-07-27','2026-07-28']) log[k] = completeDay(k);
  assert.deepEqual(L.streaks('2026-07-28', START, false, log), { current: 3, best: 3 });
});

test('an in-progress today does not break the streak', () => {
  const log = { '2026-07-26': completeDay('2026-07-26'), '2026-07-27': completeDay('2026-07-27') };
  assert.deepEqual(L.streaks('2026-07-28', START, false, log), { current: 2, best: 2 });
});

test('a missed day resets current but not best', () => {
  const log = {};
  for (const k of ['2026-07-26','2026-07-27','2026-07-28']) log[k] = completeDay(k);
  log['2026-07-30'] = completeDay('2026-07-30');   // 29th missed
  assert.deepEqual(L.streaks('2026-07-30', START, false, log), { current: 1, best: 3 });
});

test('no ticks means no streak', () => {
  assert.deepEqual(L.streaks('2026-07-28', START, false, {}), { current: 0, best: 0 });
});

test('monthGrid is a Monday-start 42-cell grid', () => {
  const cells = L.monthGrid('2026-07');           // 1 July 2026 is a Wednesday
  assert.equal(cells.length, 42);
  assert.equal(cells[0].key, '2026-06-29');       // the Monday before
  assert.equal(cells[0].inMonth, false);
  assert.equal(cells[2].key, '2026-07-01');
  assert.equal(cells[2].inMonth, true);
  assert.equal(cells.filter(c => c.inMonth).length, 31);
});

test('monthGrid handles a month that starts on Monday', () => {
  const cells = L.monthGrid('2026-06');           // 1 June 2026 is a Monday
  assert.equal(cells[0].key, '2026-06-01');
  assert.equal(cells[0].inMonth, true);
});

test('supplyState is unset without an opened date', () => {
  assert.deepEqual(L.supplyState(null, 'sunscreen', '2026-07-27'), { state: 'unset', daysLeft: null });
});

test('sunscreen opened today has 25 days left', () => {
  assert.deepEqual(L.supplyState('2026-07-27', 'sunscreen', '2026-07-27'), { state: 'ok', daysLeft: 25 });
});

test('sunscreen goes low at 7 days left', () => {
  assert.deepEqual(L.supplyState('2026-07-09', 'sunscreen', '2026-07-27'), { state: 'low', daysLeft: 7 });
});

test('sunscreen is empty at or past its lifespan', () => {
  assert.deepEqual(L.supplyState('2026-07-02', 'sunscreen', '2026-07-27'), { state: 'empty', daysLeft: 0 });
});

test('lifespans match the spec', () => {
  assert.deepEqual(L.LIFESPANS, { sunscreen: 25, cleanser: 150, niacinamide: 90, cream: 120, glycolic: 365 });
});

/* Pure routine logic — no DOM access. Loads as window.RoutineLogic in the
   browser and via require() under node --test. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoutineLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MS_DAY = 86400000;

  function localKey(d) {
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }
  function parseKey(k) {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(k, n) {
    const d = parseKey(k);
    d.setDate(d.getDate() + n);
    return localKey(d);
  }
  function addMonths(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    return localKey(new Date(y, m - 1 + n, 1)).slice(0, 7);
  }
  function weekNumber(startKey, dateKey, full) {
    if (full || !startKey) return 99;
    // Math.round tolerates DST-shifted local midnights
    const days = Math.round((parseKey(dateKey) - parseKey(startKey)) / MS_DAY);
    return days < 0 ? 1 : Math.floor(days / 7) + 1;
  }

  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  /* which steps apply, given the day of week and how far into the ramp you are */
  function routine(dow, session, week) {
    if (session === 'am') {
      return week >= 2 ? ['cleanse','niacinamide','sunscreen'] : ['cleanse','sunscreen'];
    }
    if (dow === 0 || dow === 6) return ['cleanse','moisturiser'];       // recovery nights
    if (dow === 4 && week >= 4) return ['cleanse','dry','glycolic','moisturiser'];
    return week >= 2 ? ['cleanse','niacinamide','moisturiser'] : ['cleanse','moisturiser'];
  }
  function labelFor(dow, session, week) {
    if (session === 'am') return { name:'Morning', accent:'var(--gold)', tag:null };
    if (dow === 0 || dow === 6) return { name:'Evening', accent:'var(--sage)', tag:'Recovery night' };
    if (dow === 4 && week >= 4) return { name:'Evening', accent:'var(--acid)', tag:'Acid night' };
    return { name:'Evening', accent:'var(--cobalt)', tag:null };
  }

  function dayStatus(dateKey, startKey, full, log) {
    if (startKey && dateKey < startKey) return 'before';
    const wk = weekNumber(startKey, dateKey, full);      // that day's own week
    const dow = parseKey(dateKey).getDay();
    const rec = log[dateKey] || {};
    const am = rec.am || [], pm = rec.pm || [];
    const covered = (need, done) => need.every(id => done.includes(id));
    if (covered(routine(dow, 'am', wk), am) && covered(routine(dow, 'pm', wk), pm)) return 'complete';
    if (am.length + pm.length > 0) return 'partial';
    return 'none';
  }

  function streaks(todayKey, startKey, full, log) {
    if (!startKey) return { current: 0, best: 0 };
    let current = 0;
    let k = dayStatus(todayKey, startKey, full, log) === 'complete' ? todayKey : addDays(todayKey, -1);
    while (k >= startKey && dayStatus(k, startKey, full, log) === 'complete') {
      current++;
      k = addDays(k, -1);
    }
    let best = 0, run = 0;
    for (let d = startKey; d <= todayKey; d = addDays(d, 1)) {
      if (dayStatus(d, startKey, full, log) === 'complete') { run++; if (run > best) best = run; }
      else run = 0;
    }
    return { current, best };
  }

  function monthGrid(ym) {
    const [y, m] = ym.split('-').map(Number);
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;   // days shown before the 1st (Monday start)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(y, m - 1, 1 - lead + i);
      return { key: localKey(d), inMonth: d.getMonth() === m - 1 };
    });
  }

  /* estimated days of product at the correct dose */
  const LIFESPANS = { sunscreen: 25, cleanser: 150, niacinamide: 90, cream: 120, glycolic: 365 };

  function supplyState(openedKey, productId, todayKey) {
    if (!openedKey) return { state: 'unset', daysLeft: null };
    const used = Math.round((parseKey(todayKey) - parseKey(openedKey)) / MS_DAY);
    const daysLeft = LIFESPANS[productId] - used;
    if (daysLeft <= 0) return { state: 'empty', daysLeft: 0 };
    if (daysLeft <= 7) return { state: 'low', daysLeft };
    return { state: 'ok', daysLeft };
  }

  return { DAYS, LIFESPANS, localKey, parseKey, addDays, addMonths, weekNumber,
           routine, labelFor, dayStatus, streaks, monthGrid, supplyState };
});

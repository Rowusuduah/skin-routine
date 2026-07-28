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

  return { DAYS, localKey, parseKey, addDays, addMonths, weekNumber, routine, labelFor };
});

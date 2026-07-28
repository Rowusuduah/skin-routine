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

  return { localKey, parseKey, addDays, addMonths, weekNumber };
});

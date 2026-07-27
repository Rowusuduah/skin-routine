# Skin Routine Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing single-file skin-routine PWA into a hosted, installable website whose tracking persists, with streaks, calendar history, skin-condition notes, and product supply tracking.

**Architecture:** Keep `index.html` self-contained (inline CSS/JS + inlined product photos). Extract all pure logic (schedule, week math, day status, streaks, calendar grid, supply math) into a new DOM-free `logic.js` loaded via `<script src>` and testable with `node --test`. Add real PWA plumbing (`manifest.json`, icon files, rewritten `sw.js`, self-hosted fonts). Deploy as a static site: GitHub public repo → Vercel auto-deploy.

**Tech Stack:** Vanilla JS (no build step, no TypeScript syntax anywhere), `node --test` + `node:assert/strict`, Service Worker, Vercel static hosting.

## Global Constraints

- Repo root: `E:\New folder (2)\skin-routine` (Git Bash path: `/e/New folder (2)/skin-routine`). Always quote the path — it contains spaces and parentheses.
- No build step. Files are served exactly as committed.
- `logic.js` must contain **zero DOM/browser API access** and must be loadable both as a browser global (`RoutineLogic`) and via Node `require()` (UMD-lite guard).
- localStorage keys, exactly: `routine-config`, `routine-log`, `routine-skin`, `routine-supply`.
- Default routine start date: `'2026-07-26'`.
- All date keys are **local** `YYYY-MM-DD` strings produced by `RoutineLogic.localKey`. Never use `toISOString()` for date keys (the current code does — it flips to tomorrow's date at 8 pm in UTC-4; this gets fixed in Task 6).
- Product lifespans (days): sunscreen 25, cleanser 150, niacinamide 90, cream 120, glycolic 365.
- Keep the existing visual design; new UI must reuse the existing CSS custom properties (`--card`, `--line`, `--ink`, `--mist`, `--graphite`, `--sage`, `--ok`, `--acid`, `--gold`, `--cobalt`, `--base`, `--mono`, `--sans`, `--r`).
- Tests run with `node --test` from the repo root (it auto-discovers `test/*.test.mjs`). Never leave a live timer in test code (unref it) — `node --test` hangs otherwise.
- Routine facts used in tests: 2026-07-26 is a Sunday; 2026-08-20 is a Thursday; day-of-week numbering is JS `getDay()` (0=Sunday, 4=Thursday, 6=Saturday).
- Commit after every task with a message ending in the Claude co-author trailer.

## Existing code map (index.html, one inline `<script>` near the bottom)

The engineer will find these in the inline script, in this order:

- `const mem = {}; const store = {...}` — storage adapter targeting `window.storage` (claude.ai artifact host; dead in a real browser). **Replaced in Task 6.**
- `const THUMB = {...}; const SHOT = {...}` — inlined base64 product photos. Untouched.
- `const KIT = [...]` — 6 rows `[id, name, size, role, cssColor, note]`; ids: `cleanser, niacinamide, glycolic, cream, sunscreen, brush`. Untouched.
- `const STEP = {...}` — step definitions keyed by `cleanse, niacinamide, moisturiser, sunscreen, dry, glycolic` with `{img, label, dose, accent, timer?, detail, avoid?}`. Stays in index.html (rendering data).
- `const DAYS = [...]`, `function routine(dow, session, week)`, `function labelFor(dow, session, week)` — **moved to logic.js in Task 2, deleted from index.html in Task 6.**
- `const RAMP/RULES/FIXES` — content arrays. Untouched.
- State: `let cfg = { start:null, pxmm:3.7795, full:false }; let log = {}; let session; let today = new Date(); const key = d => d.toISOString().slice(0,10);` — **`key` replaced in Task 6.**
- `function weekNumber()` — **replaced by a thin wrapper in Task 6.**
- `doneList(dateKey, sess)`, `toggle(id)` — tick handling. Untouched.
- `renderToday()` — main checklist render; ends by calling `renderHistory()`.
- `renderHistory()` — 14-day strip; **has the week bug (judges past days by today's week); patched in Task 6, fully replaced by the calendar in Task 7.**
- `renderFigures()`, `renderWeek()`, `renderKit()`, `renderNotes()`, `renderInstall()`, `runTimer()`.
- Wiring section: tab clicks, `btn-am`/`btn-pm`, `cal` slider, `startdate`, `fullnow` listeners.
- `init()` async IIFE at the bottom: loads `routine-config` and `routine-log`, defaults `cfg.start` to today, calls all renderers.

In the HTML body: panes `#pane-today`, `#pane-kit`, `#pane-doses`, `#pane-week`, `#pane-notes`; the Today pane contains `.seg` (AM/PM), `.meter` (`#pips`, `#mread`), `#steps`, `#tnote`, and a `.panel` holding the `#hist` strip + `#histread`.

---

### Task 1: logic.js — UMD shell, date helpers, weekNumber

**Files:**
- Create: `logic.js`
- Test: `test/logic.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces (used by every later task):
  - `localKey(date: Date) -> 'YYYY-MM-DD'` (local time, zero-padded)
  - `parseKey(key: string) -> Date` (local midnight)
  - `addDays(key: string, n: number) -> string`
  - `addMonths(ym: 'YYYY-MM', n: number) -> 'YYYY-MM'`
  - `weekNumber(startKey: string|null, dateKey: string, full: boolean) -> number` (99 when `full` or no start; dates before start clamp to week 1; otherwise `floor(days/7)+1`)

- [ ] **Step 1: Write the failing test**

Create `test/logic.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

Expected: FAIL — `Cannot find module '../logic.js'`.

- [ ] **Step 3: Write the minimal implementation**

Create `logic.js`:

```js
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
```

- [ ] **Step 4: Run the tests to verify they pass**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

Expected: all tests PASS, process exits cleanly (no hang).

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add logic.js test/logic.test.mjs && git commit -m "feat: add logic.js with date helpers and weekNumber

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: logic.js — routine schedule and session labels

**Files:**
- Modify: `logic.js`
- Test: `test/logic.test.mjs` (append)

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `DAYS: string[]` — `['Sunday',...,'Saturday']`
  - `routine(dow: 0-6, session: 'am'|'pm', week: number) -> string[]` of step ids from `cleanse, niacinamide, moisturiser, sunscreen, dry, glycolic`
  - `labelFor(dow, session, week) -> { name: 'Morning'|'Evening', accent: string, tag: string|null }` (tag is `'Recovery night'`, `'Acid night'`, or `null`)

- [ ] **Step 1: Write the failing tests**

Append to `test/logic.test.mjs`:

```js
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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

Expected: the 6 new tests FAIL (`L.routine is not a function`); Task 1 tests still pass.

- [ ] **Step 3: Implement**

Inside the factory in `logic.js`, after `weekNumber`, add (this is a verbatim move of the logic currently in `index.html` — do not change the schedules):

```js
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
```

Extend the return statement:

```js
  return { DAYS, localKey, parseKey, addDays, addMonths, weekNumber, routine, labelFor };
```

- [ ] **Step 4: Run tests — all pass**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add logic.js test/logic.test.mjs && git commit -m "feat: move routine schedule and labels into logic.js

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: logic.js — dayStatus and streaks (fixes the week-history bug)

**Files:**
- Modify: `logic.js`
- Test: `test/logic.test.mjs` (append)

**Interfaces:**
- Consumes: `weekNumber`, `routine`, `parseKey`, `addDays` from Tasks 1–2.
- Produces:
  - `dayStatus(dateKey, startKey, full, log) -> 'before'|'none'|'partial'|'complete'` where `log` is `{ 'YYYY-MM-DD': { am: string[], pm: string[] } }`. Evaluates the day against **its own** week number — this is the fix for the retroactive-history bug.
  - `streaks(todayKey, startKey, full, log) -> { current: number, best: number }`. A day counts when `dayStatus` is `'complete'`. An in-progress today never breaks the current streak (if today isn't complete, counting starts from yesterday).

- [ ] **Step 1: Write the failing tests**

Append to `test/logic.test.mjs`:

```js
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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

Expected: new tests FAIL (`L.dayStatus is not a function`).

- [ ] **Step 3: Implement**

Inside the factory in `logic.js`, after `labelFor`, add:

```js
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
```

Extend the return statement:

```js
  return { DAYS, localKey, parseKey, addDays, addMonths, weekNumber, routine, labelFor, dayStatus, streaks };
```

- [ ] **Step 4: Run tests — all pass**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add logic.js test/logic.test.mjs && git commit -m "feat: add week-correct dayStatus and streaks to logic.js

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: logic.js — month calendar grid

**Files:**
- Modify: `logic.js`
- Test: `test/logic.test.mjs` (append)

**Interfaces:**
- Consumes: `localKey` from Task 1.
- Produces: `monthGrid(ym: 'YYYY-MM') -> Array<{ key: string, inMonth: boolean }>` — always 42 cells (6 rows × 7 columns), Monday-start.

- [ ] **Step 1: Write the failing tests**

Append to `test/logic.test.mjs`:

```js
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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 3: Implement**

Inside the factory in `logic.js`, after `streaks`, add:

```js
  function monthGrid(ym) {
    const [y, m] = ym.split('-').map(Number);
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;   // days shown before the 1st (Monday start)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(y, m - 1, 1 - lead + i);
      return { key: localKey(d), inMonth: d.getMonth() === m - 1 };
    });
  }
```

Add `monthGrid` to the return object.

- [ ] **Step 4: Run tests — all pass**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add logic.js test/logic.test.mjs && git commit -m "feat: add monthGrid calendar helper to logic.js

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: logic.js — product supply state

**Files:**
- Modify: `logic.js`
- Test: `test/logic.test.mjs` (append)

**Interfaces:**
- Consumes: `parseKey` from Task 1.
- Produces:
  - `LIFESPANS: { sunscreen:25, cleanser:150, niacinamide:90, cream:120, glycolic:365 }`
  - `supplyState(openedKey: string|null, productId: string, todayKey: string) -> { state: 'unset'|'ok'|'low'|'empty', daysLeft: number|null }` — `low` at ≤7 days left, `empty` at ≤0 (daysLeft reported as 0).

- [ ] **Step 1: Write the failing tests**

Append to `test/logic.test.mjs`:

```js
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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 3: Implement**

Inside the factory in `logic.js`, after `monthGrid`, add:

```js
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
```

Add `LIFESPANS` and `supplyState` to the return object. Final return:

```js
  return { DAYS, LIFESPANS, localKey, parseKey, addDays, addMonths, weekNumber,
           routine, labelFor, dayStatus, streaks, monthGrid, supplyState };
```

- [ ] **Step 4: Run tests — all pass**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add logic.js test/logic.test.mjs && git commit -m "feat: add product supply tracking logic

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: index.html — localStorage persistence, local dates, wire up logic.js

This task makes the app actually save, fixes the UTC date-key bug and the history-week bug in the running app, and deletes the logic that moved to `logic.js`. UI additions come in Tasks 7–9.

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: everything `logic.js` exports.
- Produces (globals in the inline script that Tasks 7–9 rely on):
  - `const { DAYS, routine, labelFor } = RoutineLogic;`
  - `const key = d => RoutineLogic.localKey(d);`
  - `function weekNumber(dateKey = key(today)) -> number`
  - `let skin = {}` (shape `{ 'YYYY-MM-DD': { tags: string[], note: string } }`) and `let supply = {}` (shape `{ productId: 'YYYY-MM-DD' }`), both loaded in `init()`.
  - `store.get/set` backed by localStorage.

- [ ] **Step 1: Load logic.js before the inline script**

In `index.html`, directly after the closing `</nav>` tag and before the inline `<script>`, insert:

```html
<script src="logic.js"></script>
```

- [ ] **Step 2: Replace the storage adapter**

Replace the entire block from `const mem = {};` through the closing `};` of `const store = {...}` (the adapter that mentions `window.storage`) with:

```js
/* ============================================================
   storage — localStorage with an in-memory fallback so a
   storage failure can never crash the app.
   ============================================================ */
const mem = {};
const store = {
  async get(k){
    try {
      const v = localStorage.getItem(k);
      if (v !== null) return JSON.parse(v);
    } catch(e){}
    return k in mem ? mem[k] : null;
  },
  async set(k,v){
    mem[k] = v;
    try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){}
  }
};
```

- [ ] **Step 3: Delete the moved logic and destructure from RoutineLogic**

Delete these three definitions from the inline script (they now live in `logic.js`): the `const DAYS = [...]` line, `function routine(dow, session, week){...}`, and `function labelFor(dow, session, week){...}` (including the two comment lines above `routine`). In their place put:

```js
const { DAYS, routine, labelFor } = RoutineLogic;
```

- [ ] **Step 4: Fix the date key and weekNumber**

Replace `const key = d => d.toISOString().slice(0,10);` with:

```js
const key = d => RoutineLogic.localKey(d);   // local date, never UTC
```

Replace the whole `function weekNumber(){...}` with:

```js
function weekNumber(dateKey = key(today)){
  return RoutineLogic.weekNumber(cfg.start, dateKey, cfg.full);
}
```

- [ ] **Step 5: Fix renderHistory to judge each day by its own week**

Inside `renderHistory()`, replace the body of the `Array.from({length:14}, ...)` callback with:

```js
    const d = new Date(today); d.setDate(d.getDate() - (13-i));
    const k = key(d);
    const st = RoutineLogic.dayStatus(k, cfg.start, cfg.full, log);
    let cls = '';
    if (st === 'complete'){ cls = 'f'; full++; }
    else if (st === 'partial'){ cls = 'p'; part++; }
    return '<span class="hcell '+cls+'" title="'+k+'"></span>';
```

(The old body computed `am/pm/needAm/needPm` with today's `weekNumber()` — delete all of that.)

- [ ] **Step 6: New state + default start date in init()**

Near the other state declarations (`let cfg = ...; let log = {};`), add:

```js
let skin = {};      // routine-skin:   { 'YYYY-MM-DD': { tags:[], note:'' } }
let supply = {};    // routine-supply: { productId: 'YYYY-MM-DD' }
```

In the `init()` IIFE, after `if (l) log = l;`, add:

```js
  skin = (await store.get('routine-skin')) || {};
  supply = (await store.get('routine-supply')) || {};
```

And replace `if (!cfg.start){ cfg.start = key(today); await store.set('routine-config', cfg); }` with:

```js
  if (!cfg.start){ cfg.start = '2026-07-26'; await store.set('routine-config', cfg); }
```

- [ ] **Step 7: Run the node tests (must still pass) and smoke-test in a browser**

```bash
cd "/e/New folder (2)/skin-routine" && node --test
```

Then open `index.html` directly in a browser (double-click or `start index.html` from PowerShell). Verify: the app renders, header shows "Week 1", tick two steps, reload the page — **the ticks are still there**. Change the start date in the Week tab, reload, it sticks.

- [ ] **Step 8: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html && git commit -m "fix: persist to localStorage, use local date keys, week-correct history

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: index.html — streak chips + month calendar with day detail

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: `RoutineLogic.streaks/monthGrid/dayStatus/addMonths/parseKey`, globals from Task 6 (`skin`, `log`, `cfg`, `key`, `weekNumber`, `routine`, `doneList`, `STEP`).
- Produces: `renderCal()` — later tasks call it after data changes. Globals `calMonth` (`'YYYY-MM'`), `selDay` (`'YYYY-MM-DD'|null`).

- [ ] **Step 1: Replace the history panel HTML**

In `#pane-today`, replace this block:

```html
    <div class="panel">
      <span class="data">Last 14 days</span>
      <div class="hist" id="hist"></div>
      <p style="margin-top:10px" id="histread"></p>
    </div>
```

with:

```html
    <div class="panel">
      <div class="calhead">
        <button id="calprev" aria-label="Previous month">&#8249;</button>
        <span class="data" id="calmon"></span>
        <button id="calnext" aria-label="Next month">&#8250;</button>
      </div>
      <div id="calgrid"></div>
      <div id="caldetail"></div>
    </div>
```

- [ ] **Step 2: Add streak chip to the meter**

In the `.meter` div, after `<span class="data" id="mread"></span>`, add:

```html
      <span class="data" id="streak"></span>
```

- [ ] **Step 3: Swap the CSS**

Delete the history-strip CSS rules (`.hist{...}`, `.hcell{...}`, `.hcell.p{...}`, `.hcell.f{...}`) and add in their place:

```css
  /* month calendar */
  .calhead{display:flex;align-items:center;justify-content:space-between;margin:2px 0 10px}
  .calhead .data{font-size:12px;letter-spacing:.06em;text-transform:uppercase}
  .calhead button{background:transparent;border:1px solid var(--line);border-radius:7px;
    width:30px;height:30px;cursor:pointer;color:var(--graphite);font-size:15px;line-height:1}
  .calhead button:disabled{opacity:.35;cursor:default}
  #calgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
  .cdow{font-family:var(--mono);font-size:9px;color:var(--mist);text-align:center;
    text-transform:uppercase;letter-spacing:.06em;padding:2px 0}
  .cday{position:relative;aspect-ratio:1;border-radius:7px;background:var(--base);
    border:1px solid var(--line);font-family:var(--mono);font-size:11px;color:var(--graphite);
    cursor:pointer;padding:0}
  .cday.out{background:transparent;border:0}
  .cday:disabled{opacity:.4;cursor:default}
  .cday.c-part{background:color-mix(in srgb,var(--sage) 38%,var(--card));border-color:var(--sage)}
  .cday.c-full{background:var(--ok);border-color:var(--ok);color:#fff}
  .cday.c-today{outline:2px solid var(--ink);outline-offset:1px}
  .cday.sel{box-shadow:0 0 0 2px var(--cobalt)}
  .cday i{position:absolute;right:3px;top:3px;width:5px;height:5px;border-radius:50%;background:var(--acid)}
  .cstep{display:inline-block;font-family:var(--mono);font-size:10px;padding:2px 7px;border-radius:5px;
    background:var(--line);color:var(--graphite);margin:2px 2px 0 0}
  .cstep.on{background:var(--ok);color:#fff}
  .cskin{font-size:13px;color:var(--acid);margin:8px 0 0;text-transform:capitalize}
  #caldetail:not(:empty){border-top:1px solid var(--line);margin-top:12px;padding-top:10px}
  #caldetail p{font-size:13px;color:var(--graphite);margin:6px 0 0}
  #caldetail b{font-family:var(--mono);font-size:10px;letter-spacing:.08em;margin-right:4px}
```

- [ ] **Step 4: Replace renderHistory with renderCal + renderCalDetail**

Directly **after** the `const key = d => RoutineLogic.localKey(d);` line (it must come after — `key` is a `const` and is not usable before its declaration), add:

```js
let calMonth = key(new Date()).slice(0,7);
let selDay = null;
```

Delete `function renderHistory(){...}` entirely and add:

```js
function renderCal(){
  const startYM = (cfg.start || key(today)).slice(0,7), nowYM = key(today).slice(0,7);
  if (calMonth < startYM) calMonth = startYM;
  if (calMonth > nowYM) calMonth = nowYM;
  const [y,m] = calMonth.split('-').map(Number);
  document.getElementById('calmon').textContent =
    new Date(y, m-1, 1).toLocaleString('en-GB', { month:'long', year:'numeric' });
  document.getElementById('calprev').disabled = calMonth <= startYM;
  document.getElementById('calnext').disabled = calMonth >= nowYM;

  const tk = key(today);
  document.getElementById('calgrid').innerHTML =
    ['M','T','W','T','F','S','S'].map(d=>`<span class="cdow">${d}</span>`).join('') +
    RoutineLogic.monthGrid(calMonth).map(c=>{
      if (!c.inMonth) return '<span class="cday out"></span>';
      const dead = c.key > tk || c.key < cfg.start;
      const st = dead ? null : RoutineLogic.dayStatus(c.key, cfg.start, cfg.full, log);
      const cls = (st==='complete'?' c-full':st==='partial'?' c-part':'')
        + (c.key===tk?' c-today':'') + (c.key===selDay?' sel':'');
      return `<button class="cday${cls}"${dead?' disabled':''} data-day="${c.key}">`
        + (+c.key.slice(8)) + (skin[c.key]?'<i></i>':'') + '</button>';
    }).join('');

  document.querySelectorAll('#calgrid button[data-day]').forEach(b=>
    b.addEventListener('click', ()=>{ selDay = (selDay === b.dataset.day) ? null : b.dataset.day; renderCal(); }));
  renderCalDetail();
}

function renderCalDetail(){
  const el = document.getElementById('caldetail');
  if (!selDay){ el.innerHTML = ''; return; }
  const d = RoutineLogic.parseKey(selDay), wk = weekNumber(selDay);
  const line = (sess, tag) => {
    const done = doneList(selDay, sess);
    return `<p><b>${tag}</b>` + routine(d.getDay(), sess, wk).map(id =>
      `<span class="cstep${done.includes(id)?' on':''}">${STEP[id].label}</span>`).join('') + '</p>';
  };
  const s = skin[selDay];
  el.innerHTML =
    `<span class="data">${d.toLocaleDateString('en-GB',{weekday:'long', day:'numeric', month:'long'})}</span>`
    + line('am','AM') + line('pm','PM')
    + (s ? `<p class="cskin">${(s.tags||[]).join(' · ')}${s.note ? ' — ' + s.note : ''}</p>` : '');
}
```

- [ ] **Step 5: Wire the pager and hook into renderToday**

In `renderToday()`, replace the final `renderHistory();` call with:

```js
  const st = RoutineLogic.streaks(key(today), cfg.start, cfg.full, log);
  document.getElementById('streak').textContent =
    st.current ? `streak ${st.current}d · best ${st.best}d` : '';
  renderCal();
```

In the wiring section (near the other `addEventListener` calls), add:

```js
document.getElementById('calprev').addEventListener('click', ()=>{
  calMonth = RoutineLogic.addMonths(calMonth, -1); selDay = null; renderCal();
});
document.getElementById('calnext').addEventListener('click', ()=>{
  calMonth = RoutineLogic.addMonths(calMonth, 1); selDay = null; renderCal();
});
```

- [ ] **Step 6: Verify**

`node --test` still green. Open `index.html` in the browser: calendar shows July 2026 with today outlined; days before the 26th are dimmed/disabled; tick all steps for both sessions → today turns green and the streak chip shows `streak 1d · best 1d`; click today's cell → detail lists AM/PM steps with done ones highlighted; pager arrows are disabled outside July 2026 (start month = current month).

- [ ] **Step 7: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html && git commit -m "feat: streak chips and month-calendar history with day detail

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: index.html — evening skin-condition notes

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: `skin`, `store`, `key`, `today`, `session`, `renderToday`, `renderCal` (Task 7).
- Produces: `#skinlog` panel; writes `routine-skin` via `store`; calendar dots appear automatically (Task 7 reads `skin`).

- [ ] **Step 1: Add the panel HTML**

In `#pane-today`, directly after `<div class="note" id="tnote"></div>`, add:

```html
    <div class="panel" id="skinlog" style="display:none">
      <span class="data">Tonight's skin</span>
      <div class="chips">
        <button class="chip" data-tag="calm" aria-pressed="false">Calm</button>
        <button class="chip" data-tag="oily" aria-pressed="false">Oily</button>
        <button class="chip" data-tag="dry" aria-pressed="false">Dry</button>
        <button class="chip" data-tag="breakout" aria-pressed="false">Breakout</button>
        <button class="chip" data-tag="irritated" aria-pressed="false">Irritated</button>
      </div>
      <input type="text" id="skinnote" maxlength="120" placeholder="Optional note — one line">
    </div>
```

- [ ] **Step 2: Add the CSS**

Next to the calendar CSS from Task 7, add:

```css
  /* skin log */
  .chips{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 10px}
  .chip{font-family:var(--mono);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;
    border:1px solid var(--line);background:transparent;color:var(--graphite);
    border-radius:999px;padding:6px 12px;cursor:pointer;transition:.15s}
  .chip[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--card)}
  #skinnote{width:100%;border:1px solid var(--line);background:var(--base);border-radius:7px;
    padding:8px 10px;font-family:var(--sans);font-size:14px;color:var(--ink)}
```

- [ ] **Step 3: Render state in renderToday**

In `renderToday()`, just before the new streak/`renderCal()` block from Task 7, add:

```js
  const sl = document.getElementById('skinlog');
  if (session === 'pm'){
    sl.style.display = '';
    const cur = skin[key(today)] || { tags: [], note: '' };
    sl.querySelectorAll('.chip').forEach(c =>
      c.setAttribute('aria-pressed', String(cur.tags.includes(c.dataset.tag))));
    const noteEl = document.getElementById('skinnote');
    if (document.activeElement !== noteEl) noteEl.value = cur.note || '';
  } else {
    sl.style.display = 'none';
  }
```

- [ ] **Step 4: Wire the chips and note input (once, in the wiring section)**

```js
document.querySelectorAll('#skinlog .chip').forEach(c =>
  c.addEventListener('click', async ()=>{
    const k = key(today);
    const cur = skin[k] || { tags: [], note: '' };
    const i = cur.tags.indexOf(c.dataset.tag);
    if (i === -1) cur.tags.push(c.dataset.tag); else cur.tags.splice(i,1);
    if (cur.tags.length || cur.note) skin[k] = cur; else delete skin[k];
    await store.set('routine-skin', skin);
    renderToday();
  }));

let skinNoteTimer;
document.getElementById('skinnote').addEventListener('input', e=>{
  clearTimeout(skinNoteTimer);
  skinNoteTimer = setTimeout(async ()=>{
    const k = key(today);
    const cur = skin[k] || { tags: [], note: '' };
    cur.note = e.target.value.trim();
    if (cur.tags.length || cur.note) skin[k] = cur; else delete skin[k];
    await store.set('routine-skin', skin);
    renderCal();
  }, 400);
});
```

- [ ] **Step 5: Verify**

`node --test` green. In the browser: switch to Evening → panel appears; Morning → hidden. Tap "Calm" and "Oily" → both fill dark; a red dot appears on today's calendar cell. Type a note, wait a beat, reload → chips, note, and dot survive. Untoggle everything and clear the note → dot disappears.

- [ ] **Step 6: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html && git commit -m "feat: evening skin-condition chips and note

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: index.html — product supply tracking

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: `supply`, `store`, `key`, `today`, `RoutineLogic.supplyState`, `renderKit`, `renderToday`.
- Produces: "Opened" date + status on 5 kit cards; `#supplybanner` on Today when sunscreen is low/empty.

- [ ] **Step 1: Add the banner element**

Make `#supplybanner` the first child of `#pane-today` (before the `.seg` toggle):

```html
    <div id="supplybanner"></div>
```

- [ ] **Step 2: Add the CSS**

```css
  /* supply */
  .supply{border-top:1px dashed var(--line);margin-top:9px;padding-top:8px;
    display:flex;flex-direction:column;gap:5px}
  .supply label{font-family:var(--mono);font-size:9.5px;letter-spacing:.08em;
    text-transform:uppercase;color:var(--mist);display:flex;align-items:center;gap:6px}
  .supply input{font-family:var(--mono);font-size:11px;border:1px solid var(--line);
    background:var(--base);border-radius:6px;padding:4px 6px;color:var(--ink);min-width:0;width:100%}
  .supply span{font-size:11.5px;color:var(--graphite)}
  .supply.low span{color:var(--acid);font-weight:600}
  #supplybanner:not(:empty){background:color-mix(in srgb,var(--gold) 14%,var(--card));
    border:1px solid var(--gold);border-radius:var(--r);padding:11px 13px;
    font-size:13.5px;color:var(--ink);margin:0 0 14px}
```

- [ ] **Step 3: Extend renderKit**

Replace the whole `renderKit()` function with:

```js
function renderKit(){
  document.getElementById('kitgrid').innerHTML = KIT.map(([id,name,size,role,c,note])=>{
    let sup = '';
    if (id !== 'brush'){
      const s = RoutineLogic.supplyState(supply[id] || null, id, key(today));
      const msg =
        s.state === 'unset' ? 'Set the date you opened it' :
        s.state === 'empty' ? 'Likely empty — replace it' :
        s.state === 'low'   ? `≈ ${s.daysLeft} day${s.daysLeft===1?'':'s'} left — buy the next one` :
        id === 'glycolic'   ? 'Lasts over a year' :
                              `≈ ${s.daysLeft} days left`;
      sup = `<div class="supply${(s.state==='low'||s.state==='empty')?' low':''}">
        <label>Opened <input type="date" data-supply="${id}" value="${supply[id]||''}" max="${key(today)}"></label>
        <span>${msg}</span></div>`;
    }
    return `<article class="kitcard" style="--c:${c}">
       <div class="shot"><img src="${SHOT[id]}" alt="${name}"></div>
       <b>${name}</b><span class="size">${size}</span>
       <span class="role">${role}</span>
       <span class="note">${note}</span>${sup}
     </article>`;
  }).join('');

  document.querySelectorAll('[data-supply]').forEach(inp =>
    inp.addEventListener('change', async e=>{
      const id = e.target.dataset.supply;
      if (e.target.value) supply[id] = e.target.value; else delete supply[id];
      await store.set('routine-supply', supply);
      renderKit(); renderToday();
    }));
}
```

- [ ] **Step 4: Banner in renderToday**

At the top of `renderToday()`, add:

```js
  const sun = RoutineLogic.supplyState(supply.sunscreen || null, 'sunscreen', key(today));
  document.getElementById('supplybanner').innerHTML =
    sun.state === 'low'   ? `Sunscreen runs out in about ${sun.daysLeft} day${sun.daysLeft===1?'':'s'} — buy the next one now.` :
    sun.state === 'empty' ? 'Sunscreen is likely finished — replace it before tomorrow morning.' : '';
```

- [ ] **Step 5: Verify**

`node --test` green. Browser: Kit tab shows an "Opened" date on five cards (not the brush). Set sunscreen's opened date to ~20 days ago → card shows a red "≈ 5 days left — buy the next one" and Today shows the gold banner. Clear the date → back to "Set the date you opened it", banner gone. Reload → dates survive.

- [ ] **Step 6: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html && git commit -m "feat: product supply tracking with sunscreen low-stock banner

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 10: Real PWA files — icons, manifest.json, rewritten sw.js

**Files:**
- Create: `manifest.json`, `icon-192.png`, `icon-512.png`
- Modify: `index.html` (manifest link), `sw.js` (full rewrite)

**Interfaces:**
- Consumes: the base64 manifest data URI currently in `index.html`'s `<head>`.
- Produces: installable PWA served over HTTP; Task 11 appends font files to `ASSETS` and bumps `CACHE`.

- [ ] **Step 1: Extract the icon PNGs from the data-URI manifest**

Write this one-off script to the session scratchpad directory (do NOT commit it) as `extract-icons.mjs`, then run it **from the repo root**:

```js
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('index.html', 'utf8');
const m = html.match(/rel="manifest" href="data:application\/manifest\+json;base64,([^"]+)"/);
const manifest = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
for (const icon of manifest.icons) {
  const file = icon.sizes === '192x192' ? 'icon-192.png' : 'icon-512.png';
  writeFileSync(file, Buffer.from(icon.src.replace(/^data:image\/png;base64,/, ''), 'base64'));
  console.log(file, icon.sizes, icon.purpose);
}
```

```bash
cd "/e/New folder (2)/skin-routine" && node "<scratchpad>/extract-icons.mjs"
```

Expected output: `icon-192.png 192x192 any` and `icon-512.png 512x512 maskable`. Sanity-check both files start with the PNG magic bytes (`89 50 4E 47`).

- [ ] **Step 2: Create manifest.json**

```json
{
  "name": "Skin Routine",
  "short_name": "Routine",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "background_color": "#E7E9E3",
  "theme_color": "#E7E9E3",
  "orientation": "portrait",
  "icons": [
    { "src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

- [ ] **Step 3: Point index.html at it**

Replace the entire `<link rel="manifest" href="data:application/manifest+json;base64,...">` line (a single very long line in `<head>`) with:

```html
<link rel="manifest" href="manifest.json">
```

Leave the `apple-touch-icon` data-URI link alone — iOS reads it from the page, not the manifest.

- [ ] **Step 4: Rewrite sw.js**

Replace the full contents of `sw.js` with:

```js
/* Offline cache. Bump CACHE on every deploy that changes any asset. */
const CACHE = 'routine-v2';
const ASSETS = [
  './',
  'index.html',
  'logic.js',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'Marvin_Skin_Routine.pdf'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }))
  );
});
```

- [ ] **Step 5: Verify over HTTP**

Service workers need HTTP, not `file://`. Write this static server to the scratchpad as `serve.mjs` (do NOT commit):

```js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const types = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json',
  '.png':'image/png', '.pdf':'application/pdf', '.woff2':'font/woff2' };
createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  try {
    const buf = await readFile(join(process.cwd(), p));
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(8000, () => console.log('http://localhost:8000'));
```

Run `node "<scratchpad>/serve.mjs"` from the repo root (background it), open `http://localhost:8000` in Chrome. DevTools → Application: manifest parses with both icons; service worker is activated; Cache Storage shows `routine-v2` with all ASSETS. Then stop the server and reload the page — it still loads (offline from cache). Restart the server for later tasks if needed.

- [ ] **Step 6: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html sw.js manifest.json icon-192.png icon-512.png && git commit -m "feat: real manifest, icon files, and rewritten offline service worker

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 11: Self-hosted fonts

**Files:**
- Create: `fonts/*.woff2` (4 files expected)
- Modify: `index.html` (font links → @font-face), `sw.js` (ASSETS + cache bump)

**Interfaces:**
- Consumes: Google Fonts CSS API (network needed once, at build time).
- Produces: fully offline typography.

- [ ] **Step 1: Download the woff2 files**

Write to the scratchpad as `get-fonts.mjs` (do NOT commit), run **from the repo root**:

```js
import { writeFileSync, mkdirSync } from 'node:fs';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const cssUrl = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&family=IBM+Plex+Mono:wght@400;500;600&display=swap';
const css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA } })).text();
mkdirSync('fonts', { recursive: true });
const seen = new Set();
for (const block of css.split('@font-face').slice(1)) {
  if (!/U\+0000-00FF/.test(block)) continue;               // latin subset only
  const fam = block.match(/font-family:\s*'([^']+)'/)[1];
  const wght = block.match(/font-weight:\s*([\d ]+);/)[1].trim().replace(/ /g, '-');
  const url = block.match(/url\((https:[^)]+\.woff2)\)/)[1];
  const name = (fam === 'Archivo' ? 'archivo-' : 'plex-mono-') + wght + '.woff2';
  if (seen.has(name)) continue;
  seen.add(name);
  writeFileSync('fonts/' + name, Buffer.from(await (await fetch(url)).arrayBuffer()));
  console.log(name);
}
```

Expected files: `fonts/archivo-400-800.woff2` (variable), `fonts/plex-mono-400.woff2`, `fonts/plex-mono-500.woff2`, `fonts/plex-mono-600.woff2`. If the script prints different names, use the printed names consistently in the next two steps.

- [ ] **Step 2: Replace the Google Fonts links**

In `<head>`, delete these three lines:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
```

and add, at the very top of the existing `<style>` block:

```css
  @font-face{font-family:'Archivo';src:url('fonts/archivo-400-800.woff2') format('woff2');
    font-weight:400 800;font-stretch:62% 125%;font-style:normal;font-display:swap}
  @font-face{font-family:'IBM Plex Mono';src:url('fonts/plex-mono-400.woff2') format('woff2');
    font-weight:400;font-style:normal;font-display:swap}
  @font-face{font-family:'IBM Plex Mono';src:url('fonts/plex-mono-500.woff2') format('woff2');
    font-weight:500;font-style:normal;font-display:swap}
  @font-face{font-family:'IBM Plex Mono';src:url('fonts/plex-mono-600.woff2') format('woff2');
    font-weight:600;font-style:normal;font-display:swap}
```

- [ ] **Step 3: Cache the fonts**

In `sw.js`: change `const CACHE = 'routine-v2';` to `'routine-v3'` and append to `ASSETS`:

```js
  'fonts/archivo-400-800.woff2',
  'fonts/plex-mono-400.woff2',
  'fonts/plex-mono-500.woff2',
  'fonts/plex-mono-600.woff2'
```

- [ ] **Step 4: Verify**

Serve again (`node "<scratchpad>/serve.mjs"`), hard-reload with DevTools open → Network shows the woff2 files loading from `/fonts/`, zero requests to `fonts.googleapis.com` or `fonts.gstatic.com`. Header wordmark still renders in Archivo (wide bold), mono labels in IBM Plex Mono. Cache Storage shows `routine-v3` including the fonts.

- [ ] **Step 5: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add index.html sw.js fonts && git commit -m "feat: self-host Archivo and IBM Plex Mono for offline-first fonts

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 12: README rewrite + full local verification pass

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Rewrite README.md**

Replace the full contents with:

```markdown
# Skin Routine

Marvin's skincare routine and tracker. A single-page PWA: daily AM/PM checklists
with timers, true-physical-size dose figures, a month-calendar history with
streaks, evening skin-condition notes, and product supply countdowns.

Routine start date: **26 July 2026**. Niacinamide from week 2, glycolic acid from
week 4 (Thursdays only, patch test 18–19 Aug, first acid night Thu 20 Aug).

## Stack

Static site, no build step. `index.html` (all styles/UI inline), `logic.js`
(pure schedule/streak/supply logic, DOM-free), `sw.js` (offline cache),
`manifest.json` + icons, self-hosted fonts in `fonts/`.

## Develop

Open `index.html` in a browser, or serve the folder over HTTP for service-worker
testing. Data lives in localStorage under `routine-config`, `routine-log`,
`routine-skin`, `routine-supply`.

## Test

    node --test

Pure logic is covered in `test/logic.test.mjs` (schedule, week math, day
completeness, streaks, calendar grid, supply states).

## Deploy

Pushed to GitHub, auto-deployed by Vercel on every push to `main`. When any
asset changes, bump `CACHE` in `sw.js` so installed phones pick it up.

## Files

- `Marvin_Skin_Routine.pdf` — 7-page printable reference. Print at 100% scale,
  not "fit to page" (page 2 draws doses at true physical size).
```

- [ ] **Step 2: Full manual pass in the browser (served over HTTP)**

Run through every feature once, at a phone-ish viewport (~390px wide):

1. Today: AM/PM toggle, tick steps, timers run and auto-tick, progress pips update.
2. Reload → everything persists.
3. Complete both sessions → streak chip appears, today goes green on the calendar.
4. Calendar: page prev/next within bounds, tap a day, detail shows steps + note.
5. Evening: skin chips + note save; dot on calendar.
6. Kit: opened dates save; back-date sunscreen ~20 days → low warning + Today banner.
7. Doses: calibration slider still resizes the figures and persists.
8. Week: grid + ramp highlight the right week for a 2026-07-26 start.
9. Notes: rules/fixes render; install panel shows instructions.
10. DevTools console: zero errors across all tabs.

Fix anything broken before committing.

- [ ] **Step 3: Commit**

```bash
cd "/e/New folder (2)/skin-routine" && git add README.md && git commit -m "docs: rewrite README for the hosted tracker

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 13: GitHub repo + Vercel deploy

**Files:** none (repo operations).

- [ ] **Step 1: Create the public GitHub repo and push**

```bash
cd "/e/New folder (2)/skin-routine" && gh repo create skin-routine --public --source . --push --description "Marvin's skincare routine and tracking PWA"
```

If `gh` is not installed or not authenticated: create `skin-routine` (public, empty — no README/license) at github.com/new, then:

```bash
cd "/e/New folder (2)/skin-routine" && git remote add origin https://github.com/<username>/skin-routine.git && git push -u origin main
```

- [ ] **Step 2: Connect Vercel**

Vercel's GitHub app is already installed (time-tracker/MoneyTrack use it), but each project needs a one-time import. Marvin: open https://vercel.com/new, pick `skin-routine`, framework preset **Other**, no build command, no output directory override, Deploy.

- [ ] **Step 3: Post-deploy verification (on the deployed HTTPS URL)**

1. Page loads, fonts and product photos render.
2. DevTools → Application: service worker active, manifest OK.
3. Tick a step, reload → persists.
4. Toggle airplane mode / DevTools offline → reload still works.
5. On the phone: open the URL, Notes tab → install panel; add to home screen; open from the icon → full-screen standalone.

- [ ] **Step 4: Confirm auto-deploy**

Make a trivial commit (e.g. touch a comment in README), `git push`, and confirm Vercel redeploys automatically.

# Skin Routine

Richmond's skincare routine and tracker. A single-page PWA: daily AM/PM checklists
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

# Skin Routine Website — Design

**Date:** 2026-07-27
**Status:** Approved by Marvin
**Goal:** Turn the existing single-file skin-routine PWA (claude.ai artifact export) into a properly hosted, installable website whose tracking actually persists, with streaks, full history, skin-condition notes, and product supply tracking.

## Context

The existing `index.html` (163 KB, self-contained: inline CSS/JS + six inlined product photos) is a 5-tab PWA:

- **Today** — AM/PM step checklist with timers, progress pips, 14-day history strip
- **Kit** — six product cards with photos
- **Doses** — true-physical-size dose drawings, bank-card screen calibration
- **Week** — weekly schedule grid + 4-week ramp
- **Notes** — rules, troubleshooting, install instructions

Routine facts: started **26 July 2026**; niacinamide from week 2 (Mon 3 Aug); glycolic acid from week 4, Thursdays only, patch test 18–19 Aug, first acid night Thu 20 Aug.

Known defects:

1. **No persistence.** The `store` adapter targets `window.storage` (the claude.ai artifact host API) and falls back to memory — every reload wipes ticks, calibration, and start date.
2. **History judged against the wrong week.** `renderHistory()` evaluates past days against *today's* `weekNumber()`, so week-1 days retroactively look incomplete once week 2 adds niacinamide.
3. **Fragile PWA plumbing.** Manifest is a base64 data URI (flaky for install prompts); fonts load from Google Fonts (cold offline open falls back to system faces); not hosted, so no HTTPS and no home-screen install.

## Decisions (user-confirmed)

- **Build on the existing app.** Keep the visual design (bottle-derived palette, Archivo/IBM Plex Mono, true-size dose figures), routine content, ramp logic, timers, and 5-tab layout unchanged.
- **Tracking scope:** ticks + streaks + full calendar history, skin-condition notes, product supply tracking. No progress photos.
- **Hosting:** new public GitHub repo → Vercel auto-deploy (same pattern as time-tracker and MoneyTrack). Public repo is a knowing choice.
- **Structure — Option A:** keep single `index.html` with inlined styles/images; extract pure logic into `logic.js` (loaded via `<script src>`, also importable by `node --test`). No build step.

## Architecture

```
skin-routine/
  index.html          # UI: inline CSS, inline images, DOM/render code
  logic.js            # pure functions: schedule, week math, streaks, history, supply
  sw.js               # service worker: precache app shell + fonts
  manifest.json       # real manifest file (name, icons, standalone, theme color)
  icon-192.png        # extracted from current base64 manifest
  icon-512.png        # extracted from current base64 manifest (maskable)
  fonts/              # self-hosted Archivo + IBM Plex Mono woff2 (referenced by @font-face rules in index.html)
  test/logic.test.mjs # node --test suite for logic.js
  docs/superpowers/specs/  # this spec
  Marvin_Skin_Routine.pdf  # kept in repo for download link
  README.md
```

`logic.js` exposes a plain global (`RoutineLogic`) in the browser and `module.exports` when required by Node (UMD-lite guard). It contains no DOM access. `index.html` keeps all rendering and event wiring.

## Components

### 1. Storage (fix)

Replace the adapter internals with `localStorage`, keeping the same async `get/set` signatures so no call sites change. Wrap both methods in try/catch; on failure (quota, disabled storage, corrupt JSON) fall back to the in-memory map so the app never crashes — worst case it behaves like today. Keys:

- `routine-config` — `{ start, pxmm, full }` (existing shape; default `start` becomes `'2026-07-26'`)
- `routine-log` — `{ 'YYYY-MM-DD': { am: [stepIds], pm: [stepIds] } }` (existing shape)
- `routine-skin` — `{ 'YYYY-MM-DD': { tags: ['calm'|'oily'|'dry'|'breakout'|'irritated'], note: string } }`
- `routine-supply` — `{ [productId]: openedDateISO }`

No migration needed — nothing ever persisted before.

### 2. Week-correct history (fix)

`weekNumber(date)` takes the date it is asked about (defaulting to today). All history/streak evaluation of a past day uses that day's own week number, so a completed week-1 day stays complete forever. Days before `cfg.start` are excluded from history and streaks entirely.

### 3. Streaks + calendar history (Today tab)

- A day is **complete** when both its AM and PM required steps are all ticked; **partial** when any tick exists.
- **Current streak** = consecutive complete days ending today (or yesterday, if today is not yet complete — an in-progress today never breaks the streak). **Best streak** = longest run since start. Both shown as compact chips beside the existing progress meter.
- The 14-day strip becomes a **month calendar** (Mon-start grid): cells colored empty / partial / complete, small dot when a skin note exists, today outlined. Pager arrows go back only to the start-date month and forward only to the current month. Tapping a day opens a small detail panel: date, which steps were done per session, skin tags/note. Read-only for past days.

### 4. Skin condition notes (Today tab)

Below the evening steps (PM session only): five one-tap chips — Calm, Oily, Dry, Breakout, Irritated (multi-select, toggling) — plus one optional single-line text input, saved on change (debounced). Editable for today only; past notes are viewed via the calendar. Note entry is optional and never affects completeness/streaks.

### 5. Product supply tracking (Kit tab)

Each of the five non-optional product cards gains an "Opened" date input and a remaining estimate computed as `openedDate + lifespanDays − today`. Fixed lifespan assumptions (constants in `logic.js`):

| Product | Lifespan |
|---|---|
| Sunscreen 2 fl oz | 25 days |
| Cleanser 19 fl oz | 150 days |
| Niacinamide 30 mL | 90 days |
| Moisturising cream 8 fl oz | 120 days |
| Glycolic 240 mL | 365 days (capped display: "over a year") |

States: no opened date → "Set the date you opened it"; >7 days left → "≈ N days left"; ≤7 days → **running-low warning** on the card; ≤0 → "likely empty". The sunscreen's running-low state also renders a slim banner at the top of the Today pane ("Sunscreen runs out in ~N days — buy the next one now"). Lifespans are estimates at correct dose; the UI wording says "≈".

### 6. PWA + hosting

- **manifest.json** as a real file; icons extracted from the current base64 data URIs to `icon-192.png` / `icon-512.png`. Theme/background colors unchanged (`#E7E9E3`).
- **Fonts self-hosted:** download Archivo (variable, wdth+wght) and IBM Plex Mono (400/500/600) woff2 once, replace the Google Fonts `<link>` with `@font-face` rules. Fully offline on first install.
- **sw.js:** versioned cache name; precache `index.html`, `logic.js`, `manifest.json`, icons, fonts, PDF; cache-first with network fallback. Bump version string on each deploy.
- **Deploy:** `git init` → GitHub public repo `skin-routine` → Vercel import with auto-deploy on push (static site, no build command). If Vercel linking can't be done from the CLI, Marvin clicks "Import" in the Vercel dashboard once; everything after is push-to-deploy.

## Error handling

- Storage failures: silent fallback to memory (app stays usable within the session).
- Corrupt stored JSON: treated as absent; overwritten on next save.
- Date math uses local dates via the existing `key()` (`YYYY-MM-DD`) convention everywhere; no UTC/local mixing in new code (`new Date(key)` parsing is normalized through one helper in `logic.js`).
- Supply and skin-note features never block or alter the core checklist if their data is missing.

## Testing

- `test/logic.test.mjs` with `node --test` (timers unref'd per the MoneyTrack lesson, though no timers are expected in pure logic): schedule per day/session/week, week numbering around the start date and ramp boundaries, complete/partial day evaluation across a week-1→week-2 boundary (regression for defect 2), streak edge cases (today in progress, gap days, day before start), supply-state thresholds.
- Manual browser pass at phone width: tabs, ticks persisting across reload, calendar paging, note entry, supply warnings, install prompt on the deployed HTTPS URL.

## Out of scope

Progress photos, reminders/notifications, multi-user anything, NGN/auto-FX-style extensions, redesign of existing tabs, changing the routine itself.

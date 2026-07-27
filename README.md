# Skin routine — file set

Prepared 26 July 2026. Routine start date: **26 July 2026**.

## Files

| File | What it is |
|---|---|
| `Marvin_Skin_Routine.pdf` | 7 pages. The printable reference. |
| `index.html` | The web app. Self-contained — styles, script and all six product photos are inlined. |
| `sw.js` | Offline cache for the web app. Must sit in the same folder as `index.html`. |

## Printing the PDF

Page 2 draws every dose at true physical size. **Print at 100% scale, not "fit to page"**, or the measurements are wrong. Page 6 (the timetable) is the one worth putting where you get dressed.

## Running the web app

**Simplest — no hosting.** Save `index.html` to your phone and open it from Files. It needs no network. You lose the home-screen icon and saved progress, nothing else.

**Hosted — full version.** Put `index.html` and `sw.js` in the same folder on any HTTPS host (GitHub Pages works). Open it, go to **Notes**, and follow the install panel:

- Android: an **Install** button appears.
- iOS: Share → **Add to Home Screen**. Open it from the icon, not from Safari.

Once installed it runs full screen and loads with no signal.

### Two things to know

**Saved progress.** Ticks, calibration and start date are stored through a `store` adapter at the top of the `<script>` block. It uses the host page's storage API when one exists, and falls back to memory otherwise — so on your own hosting, swap the two methods for `localStorage`:

```js
const store = {
  async get(k){ const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; },
  async set(k,v){ localStorage.setItem(k, JSON.stringify(v)); }
};
```

**Fonts.** Archivo and IBM Plex Mono load from Google Fonts, so a cold first open with no signal falls back to system faces. To make it airtight, drop the two `.woff2` files next to `index.html` and replace the `<link>` in `<head>` with `@font-face` rules.

## The routine

Start date 26 July 2026, so:

- **Week 2** — Sun 2 Aug. Niacinamide appears (evenings from Mon 3 Aug).
- **Week 3** — Sun 9 Aug. Hold steady, nothing new.
- **Week 4** — Sun 16 Aug. Glycolic acid unlocks, Thursdays only.
- **Patch test** — Tue 18 and Wed 19 Aug, forearm or jawline, two nights running.
- **First acid night** — Thu 20 Aug.

The app advances on the calendar, not on how your skin is doing. If anything is flaring in mid-August, push the acid back a week rather than starting on schedule.

## Caveat

This is ordinary skin housekeeping, not medical advice. If redness, burning or flaking doesn't settle within a few days of stopping the acid, that's a dermatologist visit rather than something to push through.

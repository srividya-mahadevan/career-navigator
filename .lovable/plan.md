# Broaden GTA filter + add 24h time filter and item limit

## Current state (`supabase/functions/scan-jobs/index.ts`)
- **Filter 1 (Remote NA):** US + Canada, `workType: "2"` (Remote) — already correct.
- **Filter 2 (Local GTA):** Currently `workType: "1,3"` (On-site + Hybrid) — **excludes Remote roles based in the GTA**.
- Dedup: already done by URL via a `Map` keyed on `r.url`.
- No 24-hour filter today; uses `rows/count: 50`.

## Changes (single file: `supabase/functions/scan-jobs/index.ts`)

### Filter 1 — Remote NA (lines ~100-109)
Keep US+Canada Remote, add 24h + cap to 40 items.
```ts
{
  searchQuery: title,
  locationName: "United States,Canada",
  location: "United States",
  country: "US",
  workType: "2",
  remoteFilter: "remote",
  publishedAt: "r86400",
  f_TPR: "r86400",
  datePosted: "past-24-hours",
  rows: 40,
  count: 40,
  maxItems: 40,
}
```

### Filter 2 — Local GTA (lines ~120-129)
Drop the work-type restriction so Remote, Hybrid, and On-site roles in the GTA are all included. Add 24h + 40-item cap.
```ts
{
  searchQuery: title,
  locationName: "Greater Toronto Area, Canada",
  location: "Greater Toronto Area",
  country: "CA",
  // no workType / remoteFilter — include all
  publishedAt: "r86400",
  f_TPR: "r86400",
  datePosted: "past-24-hours",
  rows: 40,
  count: 40,
  maxItems: 40,
}
```

### Dedup (no change required)
The existing `byUrl` map already merges duplicates across both scans (a GTA-based remote role found by both filters will appear once). No edit needed.

## Notes
- Time-filter keys are sent under three names (`publishedAt`, `f_TPR`, `datePosted`) because Apify's various LinkedIn scraper actors use different parameter names; the actor ignores keys it doesn't recognize.
- `maxItems: 40` is the canonical Apify cap; `rows`/`count` mirror it for actor-specific compatibility.
- Per-title cost ceiling: 40 (Remote NA) + 40 (GTA) = 80 items × number of target titles.

## Out of scope
- No DB changes.
- No UI changes.
- `daily-scan` invokes `scan-jobs` and inherits these changes automatically.

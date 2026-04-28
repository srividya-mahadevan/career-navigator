## Diagnosis

The scan **isn't broken** — it's running too long, so the client times out before any rows are inserted.

Evidence from edge-function logs (run started 16:54:59):
- 6 LinkedIn URLs built (2 titles × 3 locations) ✅
- All 6 returned ~100 items each (600 raw items total)
- Run never reached the strict-filter / insert step before the client request closed
- `scan_runs` row for this run still has `finished_at = NULL` and `total_count = 0`

Two root causes:

1. **Wrong cap field.** The valig actor's input schema uses `limit` (default 100), not `count` / `maxItems`. We've been pulling 100 items per branch instead of the intended cap, blowing past the edge function's wall-clock budget.
2. **Scan runs sequentially.** 6 Apify calls × ~30 s each = ~3 min, beyond the typical edge-function client timeout.

## Fix

### `supabase/functions/scan-jobs/index.ts`

1. **Use the correct cap field.** Replace `count: 40` with `limit: 25` in the Apify input. (25 is plenty since we strict-filter afterward, and it cuts per-call latency.)

2. **Run branches in parallel.** Replace the sequential `for (const location of locations)` await loop with `Promise.all(...)` over all `title × location` combos. Six concurrent Apify calls finish in ~the time of one, well under the timeout.

3. **Keep the strict post-filter exactly as-is** — it's correct and is the "double lock" the user asked for. Just add a per-row console log of dropped titles (capped at 10) so it's easy to verify in logs.

4. **Add a hard time budget**: wrap each Apify call in `Promise.race` with a 60 s timeout so one slow branch can't sink the whole scan.

5. **Cleanup.** Mark the lingering `scan_runs` row (the 16:54:59 one with no `finished_at`) as errored so the Job Feed's "last scan" indicator doesn't get stuck on it. Done via a small one-shot insert/update at the start of the next run if a previous run is older than 5 min and still unfinished.

### Verification

1. Trigger a manual scan from the Job Feed.
2. Edge-function logs should show all 6 branches starting within a second of each other and the whole run completing in under 60 s.
3. Look for the `strict filter dropped X of Y` log line.
4. Confirm new rows appear in `public.jobs` whose `title` (lowercased) contains `product marketing` or `customer success`.

### Out of scope

No UI changes, no DB schema changes — settings, Clear Feed button, and Job Feed all stay as-is.
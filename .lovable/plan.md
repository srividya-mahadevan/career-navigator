## Goal

Make Apify scrape only jobs that match the user's Target Titles by feeding the scraper a LinkedIn search URL with quoted exact-title keywords, instead of relying on the actor's loose `searchQuery` parameter (which is currently being ignored — returning unrelated roles like "Merchandiser" and "Inside Sales Rep").

## Changes

### `supabase/functions/scan-jobs/index.ts`

1. **Build a LinkedIn search URL per title + scope.** Use `https://www.linkedin.com/jobs/search/` with:
   - `keywords` = the title wrapped in quotes for an exact phrase match (e.g. `"Senior Product Marketing"`), URL-encoded.
   - `f_TPR=r86400` → past 24 hours (preserves the 24h limit).
   - **Remote NA branch:** `location=United States`, `f_WT=2` (Remote), and we'll also run a second URL for `location=Canada` so North America is covered.
   - **Local GTA branch:** `location=Greater Toronto Area, Canada` with no `f_WT` filter (keeps Remote + Hybrid + On-site).
   - `sortBy=DD` (date descending) so newest results come first within the 24h window.

2. **Switch the Apify input** to the URL-driven shape the `valig~linkedin-jobs-scraper` actor accepts:
   ```json
   {
     "urls": ["<linkedin search url>"],
     "count": 40,
     "proxy": { "useApifyProxy": true }
   }
   ```
   Drop `searchQuery`, `keyword`, `locationName`, `workType`, `remoteFilter`, `publishedAt`, `datePosted`, `f_TPR`, `rows`, `maxItems` — all filtering now lives in the URL itself, which is what the actor actually obeys.

3. **Loop structure stays the same** — for each target title, run Remote-NA branch (US + CA URLs) and Local-GTA branch (one URL). Cap at 40 items per call. Continue to dedupe by URL before insert.

4. **Defensive title sanitation**: trim whitespace, skip empties, strip stray quotes before wrapping in `"…"` so the encoded `keywords` stays valid.

5. **Logging**: log the final URL and the raw item count returned per branch so future "0 results" issues are diagnosable from edge function logs.

6. **Keep**: error tracking (`attempts`/`failures`/`lastError`), `scan_runs` insert/update, and the existing `toRow()` mapping (it already handles the actor's response fields).

### No other files change

- `Settings.tsx`, `JobFeed.tsx`, DB schema, and `daily-scan` continue to work unchanged — they just see better-targeted results in the `jobs` table.

## Verification

1. Deploy `scan-jobs`.
2. Trigger a manual scan from the Job Feed.
3. Check edge function logs for the constructed LinkedIn URLs and per-branch item counts.
4. Query `public.jobs` to confirm the newest rows actually contain the target title keywords (e.g. "Product Marketing", "Customer Success").
## Problem
Apify scans return 0 jobs. Edge function logs show `403 actor-is-not-rented` for `bebity~linkedin-jobs-scraper` — its free trial has expired. Switch the default to the free `valig~linkedin-jobs-scraper` actor, which accepts a payload shape compatible with what we already send.

## Changes

### 1. Migration: update default + migrate existing row
New file `supabase/migrations/<timestamp>_switch_apify_actor.sql`:
```sql
ALTER TABLE public.settings
  ALTER COLUMN apify_actor_id SET DEFAULT 'valig~linkedin-jobs-scraper';

UPDATE public.settings
  SET apify_actor_id = 'valig~linkedin-jobs-scraper'
  WHERE id = 1
    AND (apify_actor_id IS NULL
         OR apify_actor_id = ''
         OR apify_actor_id = 'bebity~linkedin-jobs-scraper');
```

### 2. `supabase/functions/scan-jobs/index.ts`
Make the payload tolerant of valig's input schema (and keep working with bebity-style fields):

For both Remote NA and Local GTA payloads, add the following keys alongside the existing ones:
- `keyword: title` (valig uses `keyword` instead of `searchQuery`)
- `proxy: { useApifyProxy: true }` (required by valig)

Keep the existing keys (`searchQuery`, `location`, `country`, `workType`/none, `publishedAt`, `f_TPR`, `datePosted`, `rows`, `count`, `maxItems: 40`) — extra keys are ignored by actors that don't recognize them.

Broaden `toRow()` parser to handle valig's output field names:
- title fallback: add `position` (valig sometimes uses this)
- company fallback: already covers `companyName` / `company`
- url fallback: already covers `link` / `url` / `jobUrl`
- date fallback: already covers `postedAt` / `postedTime` / `publishedAt`

No other logic changes — dedup, time filter, scope filtering, and cron all stay the same.

### 3. No UI change
`Settings.tsx` already lets the user override the actor ID; the new default just appears for fresh installs and the migration updates existing rows.

## Verification
1. Migration applies; `settings.apify_actor_id` reads `valig~linkedin-jobs-scraper`.
2. Click **Scan for Jobs** on the Job Feed.
3. Edge function logs no longer show `actor-is-not-rented`.
4. Jobs appear in the feed with titles, URLs, and locations populated.

## Out of scope
- No DB schema changes beyond the default + one-row update.
- No changes to dedup, time-filter logic, or cron schedule.
- No UI redesign.

## Goal

Replace the hardcoded Remote-NA / Local-GTA scopes with user-configurable Locations, Work Types, and Exact Titles, then enforce a strict client-side title filter in the edge function so only jobs whose titles literally contain one of the user's exact strings get inserted. (The "Clear Feed" button already exists from the prior turn — verifying and keeping it.)

## 1. Database migration

Add three new columns to `public.settings` to back the new UI:

- `locations text[]` default `ARRAY['United States','Canada','Greater Toronto Area']`
- `work_types text[]` default `ARRAY['remote','hybrid','onsite']` (lowercase tokens)
- `exact_titles text[]` default `ARRAY['Product Marketing','Customer Success']`

Keep `target_titles` for now (no breaking change); the edge function will prefer `exact_titles` and fall back to `target_titles`.

Also drop the `scope` NOT-NULL default issue: change `public.jobs.scope` to nullable text (since location/scope is now free-form). Existing rows keep their values. The Job Feed scope toggle will be hidden in step 4.

## 2. Settings UI (`src/pages/Settings.tsx` + `src/lib/types.ts`)

- Add to the `Settings` type: `locations: string[]`, `work_types: ("remote"|"hybrid"|"onsite")[]`, `exact_titles: string[]`.
- New "Search Filters" card containing:
  - **Locations** — `TagInput` with placeholder "Add a location and press Enter…" plus quick-add buttons for `United States`, `Canada`, `Greater Toronto Area`.
  - **Work Type** — three shadcn `Checkbox`es (Remote / Hybrid / On-site) bound to `work_types`.
  - **Exact Job Titles** — `TagInput` (each chip is one exact phrase). Help text: "A scraped job is kept only if its title contains one of these phrases (case-insensitive)."
- Keep the Master Resume + Notifications + AI/Apify credentials cards.
- Rename or remove the old "Target Job Titles" card (consolidate into Exact Titles to avoid duplication).
- Save handler upserts the new columns alongside the existing ones.

## 3. Edge function (`supabase/functions/scan-jobs/index.ts`)

**Step 1 — Read new settings.** Select `apify_token, apify_actor_id, exact_titles, target_titles, locations, work_types`. Use `exact_titles` if non-empty, else fall back to `target_titles`. Throw a clear error if any of titles / locations / work_types is empty.

**Step 2 — Build LinkedIn search URLs.** For each combination of `title × location`:
- `keywords` = `"<title>"` (quoted exact phrase, URL-encoded)
- `location` = the user's location string
- `f_TPR=r86400` (24h)
- `sortBy=DD`
- `f_WT` = comma-joined LinkedIn codes derived from `work_types`: `remote→2`, `hybrid→3`, `onsite→1`. If all three are selected, omit `f_WT` (any work type).

Pass the URL to Apify as `{ urls: [url], count: 40, proxy: { useApifyProxy: true } }`.

**Step 3 — STRICT post-filter (the double lock).** After all branches return:
```ts
const needles = exact_titles.map(t => t.toLowerCase().trim()).filter(Boolean);
const strict = allRows.filter(r =>
  needles.some(n => r.title.toLowerCase().includes(n))
);
```
Log how many were dropped (`allRows.length - strict.length`) so the diagnostic appears in function logs.

**Step 4 — Insert only `strict`.** Dedupe by URL, look up existing URLs, insert truly-new strict rows. Update `scan_runs.new_count` / `total_count` based on the strict counts.

**Scope mapping.** Since the user now controls locations directly, set `scope` on each row from a simple rule: if the location string contains "Toronto" or "GTA" or "Ontario" → `local_gta`; otherwise → `remote_na`. (This keeps the existing Job Feed scope toggle working without UI churn.)

## 4. Job Feed (`src/pages/JobFeed.tsx`)

- "Clear Feed" button already exists — leave it as-is.
- No other UI changes required; the scope toggle keeps working via the mapping above.

## 5. Verification

1. Apply migration; reload Settings, see the three new fields with sensible defaults.
2. Save with `exact_titles = ["Product Marketing", "Customer Success"]`, `locations = ["United States", "Canada", "Greater Toronto Area"]`, `work_types = ["remote","hybrid","onsite"]`.
3. Click "Clear Feed" → confirm jobs table empties.
4. Click "Scan for Jobs" → check edge function logs for: built URLs, raw item count per branch, "strict filter dropped X of Y" line.
5. Query `public.jobs` → every row's `title` (lowercased) contains one of the exact phrases.

## Technical notes

- Strict filter is purely substring + case-insensitive, exactly as requested. No regex word boundaries (so "Senior Product Marketing Manager" matches "Product Marketing", as expected).
- LinkedIn URL params: `f_WT` accepts comma-separated values (e.g. `2,3` for Remote+Hybrid).
- Edge function continues to use the service role key; RLS unaffected.
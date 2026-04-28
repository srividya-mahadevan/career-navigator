## Plan

Fix the scan by correcting the Apify input for the `valig~linkedin-jobs-scraper` actor.

### What I’ll change

1. **Replace the invalid date filter**
   - Change `datePosted: "past-24-hours"` to `datePosted: "r86400"` for both Remote NA and Local GTA scans.
   - The latest function logs show the actor rejects `past-24-hours`, so both scrapes fail before returning jobs.

2. **Keep the existing actor and scan behavior**
   - Keep `valig~linkedin-jobs-scraper`.
   - Keep the same target titles, remote/local scopes, row limits, proxy config, and 24-hour freshness intent.

3. **Improve scan visibility slightly**
   - If both Apify calls fail for all titles, record a scan error instead of silently ending with `0 new jobs`.
   - This will make future actor/input issues visible in the UI/history instead of looking like a successful empty scan.

### Technical details

- File to update: `supabase/functions/scan-jobs/index.ts`
- No database schema changes needed.
- The current bug is caused by the actor validation error:

```text
Field input.datePosted must be equal to one of: "", "r2592000", "r604800", "r86400"
```

Using `r86400` matches the actor’s accepted value for “past 24 hours.”
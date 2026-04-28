## Plan

The latest scan completed successfully, but the strict filter removed every result: `150 of 150` scraped jobs were dropped. The current settings are searching for `Product Marketing` and `Customer Success`, but the actor is returning broad unrelated titles, so the code needs to stop trusting the LinkedIn URL query alone and use the actor input more directly.

## Changes to implement

1. **Update the scan input sent to Apify**
   - For each configured title/location pair, send explicit actor fields in addition to the LinkedIn URL, such as:
     - `title`
     - `location`
     - `rows` / `limit`
     - `proxy`
   - Keep the URL fallback, but no longer rely on only `urls: [linkedinUrl]` because the actor appears to ignore the quoted LinkedIn keyword URL.

2. **Improve title matching without making it broad again**
   - Keep the strict “title must contain configured phrase” rule.
   - Normalize punctuation, spacing, and separators before comparing.
   - Add support for multiple acceptable title phrases, so settings like `Customer Success Manager`, `Customer Success Specialist`, `Product Marketing Manager`, and `Senior Product Marketing Manager` can match exactly enough without accepting unrelated roles.

3. **Add diagnostics to the scan result**
   - Store/use scan counts that distinguish:
     - scraped rows
     - rows dropped by strict title filter
     - rows inserted
   - Log the search branches and sampled returned titles so the issue is visible immediately if Apify returns unrelated jobs again.

4. **Adjust Settings copy/defaults**
   - Make the Exact Job Titles field clearer: it should contain job-title phrases that must literally appear in the returned job title.
   - Update the current default/examples to more realistic phrases that match actual LinkedIn titles, rather than broad department terms.

## Technical notes

- Primary file: `supabase/functions/scan-jobs/index.ts`
- Supporting file: `src/pages/Settings.tsx` only if copy/default examples need adjustment.
- No database schema change is required unless we decide to persist extra diagnostic fields later; the first fix can be done in code/logging only.
- After implementation, deploy `scan-jobs`, run a test scan, and verify from backend logs/database rows that the filter is no longer dropping every scraped job.
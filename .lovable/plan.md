# UX Review & Polished Flow

After walking the entire app — Job Feed → Tailor → Settings, plus the sidebar and scan flow — here are the friction points I found and a concrete plan to fix them. Goal: zero "what do I do next?" moments.

## What works today
- Three clear sections (Feed / Tailor / Settings).
- Realtime job updates.
- Scan runs in parallel and post-filters strictly.

## Friction points found

1. **Sidebar still has the old `w-60` width**, no Search Filters yet. Filters live in a collapsible Card on the Job Feed — clicks needed before you can change anything.
2. **Filters require a "Save" button** — easy to forget, then you scan with stale settings.
3. **Redundant "All locations / Remote NA / Local GTA" toggle** in the Job Feed header duplicates what the Locations filter already does.
4. **Tailor tab has two very different views** (`/tailor` master resume, `/tailor/:jobId` per-job) with no breadcrumb or visible link between them. From a job, there's no obvious "edit my master resume" affordance — only a toast.
5. **Master resume requires manual Save**, inconsistent with the autosaving filters we want.
6. **Scan failure modes are invisible** until you click Scan — e.g. "no exact titles configured" only surfaces as a toast after a failed scan.
7. **No "Open in new" or copy-link** on the job card title — only the small icon at the right.
8. **Tailor "Save" button** saves a tailored resume row but gives no list/history of past tailored resumes per job.
9. **Print-to-PDF prints the whole page chrome**, not just the final resume (the `.resume-print` class exists but no `@media print` rules narrow it down).
10. **Settings page** still mentions "single-user mode" warning — fine, but the credential fields have no "test connection" affordance, so a bad Apify token is only discovered via a failed scan.
11. **Empty states** on Feed say "Adjust your search filters above" — but with sidebar filters, "above" is wrong.

## Proposed flow

```text
┌────────────────────┬────────────────────────────────────┐
│ Digital IQ         │  Job Feed         [Scan for Jobs]  │
│                    │  3 new · last scan 2h ago          │
│ • Job Feed         │  ─────────────────────────────────│
│ • Tailor           │  [All] [New] [Reviewed] [Archived]│
│ • Settings         │                                    │
│ ─────────────────  │  ┌─ Senior PMM · Acme · Remote ─┐│
│ Search Filters     │  │ NEW · Posted 1d ago          ││
│                    │  └──────────────────────────────┘│
│ Locations          │  ┌─ CS Lead · Globex · GTA ─────┐│
│  [tags + presets]  │  │ Posted 3d ago                ││
│                    │  └──────────────────────────────┘│
│ Work Type          │                                    │
│  ☑ Remote ☑ Hybrid │                                    │
│  ☐ On-site         │                                    │
│                    │                                    │
│ Exact Titles       │                                    │
│  [tags]            │                                    │
│                    │                                    │
│ ✓ Saved · just now │                                    │
└────────────────────┴────────────────────────────────────┘
```

## Specific changes

### A. Sidebar (`AppLayout.tsx`)
- Widen to `w-72`.
- Add `<SearchFiltersPanel />` below nav, separated by a divider; nav `shrink-0`, filters `flex-1 overflow-y-auto`.
- On mobile: turn sidebar into a Sheet (hamburger in page header) so filters stay accessible.

### B. New `SearchFiltersPanel.tsx` (replaces `SearchFiltersCard`)
- No collapsible header, no Save button.
- **Autosave** with 500 ms debounce on every change. Status line at bottom: `Saving…` / `✓ Saved · 12s ago` / `⚠ Save failed — retry`.
- Inline validation: if 0 titles or 0 locations or 0 work types, show a subtle warning + disable the Scan button (with tooltip "Add at least one title, location, and work type").
- Delete `src/components/SearchFiltersCard.tsx`.

### C. Job Feed (`JobFeed.tsx`)
- **Remove** the `ToggleGroup` (All/Remote NA/Local GTA) entirely + remove `scope` state.
- Keep status tabs (All/New/Reviewed/Archived).
- Move Scan button into the header right side, keep Clear in an overflow menu (•••) so the header is calmer.
- Update empty-state copy: "Adjust filters in the sidebar and run a scan."
- Disable Scan if filters incomplete (tooltip explains why).
- Show a small inline summary chip beside the title: `12 jobs · 3 new`.

### D. Tailor — unify the two routes
- `/tailor` (no job): show the master resume editor **plus** a "Recent jobs to tailor" list (last 5 new/reviewed). One click → `/tailor/:jobId`.
- `/tailor/:jobId`: add a small **"Edit master resume"** link in the header (next to "Job Feed" back-button) so users always have a path back to the source of truth.
- **Autosave master resume** (1 s debounce), same status pattern as filters. Remove the "Save resume" button.

### E. Tailor per-job page
- Replace the right-column empty state with a one-line CTA card pinned at top: "Click Generate to get tailored suggestions" with the Generate button moved into it (so the action is co-located with the explanation when the page is empty).
- Show **previously saved tailored versions** for this job in a collapsible at the bottom (timestamped list, click to load).
- Add `@media print` rules to `index.css` so "Save as PDF" prints only `.resume-print` (hide sidebar, headers, suggestion column).

### F. Settings (`Settings.tsx`)
- Add a **"Test Apify connection"** button next to the token: pings Apify's `/users/me` endpoint via a tiny edge function or direct fetch, returns ✓/✗.
- Remove the single-user warning Card (already shown elsewhere or implicit) — or fold into a small footnote.
- Keep credentials and notifications only.

### G. Scan feedback
- After scan, the toast already shows new count. Also surface **`total_scraped` vs `after_strict`** in a secondary line so users understand why "200 scraped → 3 kept" (helps them tune exact titles).

### H. Tiny polish
- Job card: make the whole card a link (currently a div with onClick), so middle-click opens in new tab and accessibility improves. The `<ExternalLink>` icon stays as a secondary action stopping propagation.
- Format `date_posted` using `date-fns` format `MMM d` instead of "Posted X ago" when older than 7 days (less noisy).
- Sidebar: highlight active route with the existing pattern but also add a subtle left accent bar for clarity at the new wider width.

## Order of implementation (single pass)
1. Sidebar widening + `SearchFiltersPanel` with autosave.
2. Strip `ToggleGroup` and `SearchFiltersCard` from Job Feed; tighten header.
3. Autosave master resume + cross-link Tailor views + recent jobs list on `/tailor`.
4. Print CSS + previous tailored resumes list on `/tailor/:jobId`.
5. Settings: Test Apify connection button.
6. Empty-state copy + scan summary line + minor card a11y.

Nothing here changes the database schema or scan logic — purely UX/frontend polish on top of what's already wired up.

# Digital IQ Career Agent — Build Plan

A single-user SaaS that scrapes targeted LinkedIn roles via Apify on demand and on a daily schedule, lets an AI rewrite your resume per job with an approval workflow, and exports an ATS-clean PDF.

## Pages & Layout

Enterprise shell: white background, slate text, subtle blue accents. Collapsible left sidebar (icons + labels) with three routes:

- **Job Feed** (`/`) — command center
- **Tailor** (`/tailor/:jobId`) — resume editing workspace
- **Settings** (`/settings`) — keys, master resume, target titles

## Page Details

### Job Feed
- Header: **Scan for Jobs** button (manual trigger) + last-scan timestamp + "X new since last visit" pill
- Filters: All / New / Reviewed / Archived; segmented control **Remote North America** vs **Local GTA**
- Job cards table: title, company, location, work type badge, posted date, scope badge (Remote NA / Local GTA), status
  - Rows with `status='new'` get a left blue accent bar, bold title, and a "NEW" badge; auto-flip to `reviewed` when opened
- Optional browser notification on daily-scan completion (asks permission once; toggle in Settings)
- Empty state with CTA to configure Settings if keys/titles missing

### Tailor Interface
- Two-column: left = job details (title, company, description, link out); right = AI suggestion stack
- **Generate Suggestions** calls AI with the executive-editor system prompt, returns JSON array
- Each suggestion: section label, original_text (red strikethrough), new_text (green, editable), Accept / Reject buttons
- Live preview pane: master resume with accepted suggestions merged in
- **Save Tailored Resume** persists to `tailored_resumes`
- **Save as PDF** triggers print with ATS stylesheet (Times New Roman 11pt, 1" margins, black text, bold headers, no colors/backgrounds)

### Settings
- **API & Scraper**: Gemini API key (password), Apify token (password), Apify actor ID
- **Target Job Titles**: tag-input field (chips you can add/remove) — defaults to "Senior Product Marketing", "Customer Success". Stored as a string array.
- **Master Resume**: large monospace textarea
- **Notifications**: toggle for browser notification on new jobs
- Note: "Lovable AI is used by default; your Gemini key is the fallback if AI quota is exceeded."

## Backend (Lovable Cloud)

### Tables
- `settings` — singleton: gemini_key, apify_token, apify_actor_id, target_titles (text[]), base_resume, notify_enabled (bool), updated_at
- `jobs` — id, title, company, location, description, url (unique), work_type, date_posted, scope ('remote_na' | 'local_gta'), status (default 'new'), first_seen_at, created_at
- `tailored_resumes` — id, job_id (FK), tailored_text, accepted_suggestions (jsonb), created_at
- `scan_runs` — id, started_at, finished_at, scope, new_count, total_count, error (for cron observability + "X new" pill)

Single-user mode: tables are open (no auth). Security note surfaced in Settings.

### Edge Functions

**`scan-jobs`** — Loads `target_titles` from settings, then for each title runs Apify actor twice:
1. Remote NA: location ∈ ["United States","Canada"], workType=REMOTE → scope `remote_na`
2. Local GTA: location = "Greater Toronto Area", workType ∈ [HYBRID, ONSITE] → scope `local_gta`

Upserts into `jobs` deduped by URL (existing rows keep their status; only truly new URLs are inserted with `status='new'`). Writes a `scan_runs` row with counts. Returns `{ remote_na: {new, total}, local_gta: {new, total} }`.

**`tailor-resume`** — Accepts job_id. Loads base_resume + job description. Calls Lovable AI (`google/gemini-3-flash-preview`) via the gateway with a JSON tool-call schema for `[{id, section, original_text, new_text}]`. On 429/402 or gateway failure, falls back to the user's Gemini key (`generativelanguage.googleapis.com`). Returns suggestions array with surfaced error type so UI can toast appropriately.

**`daily-scan`** — Scheduled via `pg_cron` daily at 08:00 America/Toronto. Calls the same scan logic as `scan-jobs`. If `notify_enabled` and new jobs exist, sets a flag the frontend reads on load to fire a `Notification(...)` (browser notifications can only be triggered from a foreground page; cron updates the badge/pill and notification fires on next visit).

### Error Handling
- 429/402 from AI → toast: "AI quota exceeded — falling back to your Gemini key" or guidance to add credits
- Missing keys/titles block scan with inline guidance linking to Settings
- Apify failures show actor error message + retry button
- `scan_runs` table powers the "last scan" timestamp and surfaces cron failures

## Technical Notes

- React + Vite + Tailwind + shadcn (sidebar, card, button, badge, textarea, dialog, sonner)
- React Query for jobs/settings/scan_runs
- Tag input: shadcn-style controlled chip component (Enter/comma to add, backspace to remove)
- Print stylesheet scoped to `.resume-print`; hides chrome on `@media print`
- All AI/Apify calls server-side; no secrets in client bundle
- Cron via `pg_cron` + `net.http_post` invoking `daily-scan`
- Browser notification permission requested from Settings toggle; daily-scan results surface on next page load

## Out of Scope (v1)
- Multi-user accounts / per-user RLS
- Cover letter generation
- Direct LinkedIn apply
- Push notifications when app is closed (would require service worker + push subscription infra)

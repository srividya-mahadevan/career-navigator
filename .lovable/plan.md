## Goal

Implement the three behavior changes (UI date filter, wider Apify fetch, strict GTA bouncer) **and** restyle the entire app — sidebar, Job Feed, Tailor, Settings — to match the JobTailor mockups, including the new Settings sub-pages.

---

## 1. Global shell & branding (`AppLayout.tsx`)

- Rename **"Digital IQ / Career Agent"** → **"JobTailor"** with a dark slate rounded-square document icon (Lucide `FileText` on `bg-slate-900` tile).
- Sidebar `NAVIGATION` group: `Job Feed` (briefcase) · `Tailor Resume` (sparkles) · `Settings` (gear). Active item gets a soft-blue pill (`bg-primary-soft text-primary`).
- Numeric badge on `Job Feed` showing count of `status='new'` jobs (live via realtime).
- Pinned bottom card: **SM avatar circle + "Srividya Mahadevan / Single-user mode"**, plus a small lightning circle and a `< Collapse` link (collapse hides labels, keeps icons; persisted in `localStorage`).
- Remove the embedded `SearchFiltersPanel` from the sidebar — those filters move to Settings → Scraping.

---

## 2. Job Feed redesign (`src/pages/JobFeed.tsx`)

### Header strip
- Title `Job Feed` (left) + inline meta with bullet separators:
  - clock + "Last scan {relative}"
  - lightning (amber) + "{n} new"
  - "{total} total in DB"
  - check (green) + "Auto scan OK" (or red "Auto scan off" when `notify_enabled=false`)
- Right: prominent blue **"Scan Now"** pill with refresh icon.
- Below: "{filtered} jobs shown" caption.

### Filter row (sticky)
1. **Scope tabs (with counts)**: `All Scopes {n}` · `Remote NA {n}` · `Local GTA {n}`.
2. **Status tabs (with counts)**: `All {n}` · `New {n}` · `Reviewed {n}` · `Archived {n}`.
3. **Search** (right-aligned): rounded input with leading magnifier — filters title + company.
4. **Date Posted** dropdown: `All time` (default) · `Past 24 hours` · `Past week` · `Past month` — filters on `date_posted ?? first_seen_at`.
5. **Sort** dropdown: `Newest first` (default) · `Oldest first`.

### Card redesign
- Soft slate **letter avatar** (first letter of `company`) on the left.
- Title (bold, larger) + right-aligned pill cluster:
  - **Scope pill**: `Remote NA` (globe, blue-soft) or `GTA` (maple-leaf, green-soft).
  - **Work-type pill**: `Remote` (violet), `Hybrid` (amber), `On-site` (slate).
  - `New` pill (blue-soft) when `status='new'`.
  - `Resume ready` pill (green-soft, file icon) when a `tailored_resumes` row exists.
- Meta row: building + company · pin + location · clock + "{relative} ago".
- 2-line clamped description preview.
- **Action row**: `Tailor Resume` (primary), `View on LinkedIn` (outline), `Mark Reviewed` (ghost, hidden if reviewed), `Archive` (ghost, right-aligned).

### Data
- Initial load also fetches `tailored_resumes(job_id)` → `Set<string>` for the resume-ready badge. Realtime channel subscribes to `jobs` + `settings` + `tailored_resumes`.
- Tab counts derived from the unfiltered `jobs` array.

---

## 3. Tailor screen polish (`src/pages/Tailor.tsx`)

- **Breadcrumbs**: `Job Feed / {job.title} — {company}` (text trail, not buttons).
- Sub-line: amber pill `{n} suggestions pending` (only when applicable).
- Header buttons in this order: `Save` · `PDF` · `DOCX` · primary `Regenerate` (or `Generate Tailored Resume` first time).
- Job Description card: `Source: LinkedIn` subtitle + small pill row (Company, Location, work-type, scope, New) + clamped 3-line preview with `Read more` toggle.
- AI Suggestions card: header "AI Suggestions" + amber `{n} pending`. Each suggestion is a compact row with red strikethrough original above green new text + circular ✓/✕ in the corner (drop the textarea, use inline `contentEditable`).
- Resume Preview card: keep existing page-fit overlay; subtitle "Click any text to edit inline · Changes auto-sanitize name and location"; top-right pill `Fits 1 page ✓` (green) / `Exceeds one page` (red).
- "Saved versions for this job {n}" rendered as a collapsed strip with chevron toggle at the bottom.

---

## 4. Settings page rebuild (`src/pages/Settings.tsx`)

### Layout
- Header: `Settings` + subtitle "Configure API keys, scraping parameters, and your master resume."
- Two-column body: left **sub-nav card** (~w-64, sticky), right **content card**.
- Sub-nav items (icon + label, active = blue pill):
  - `API Keys` (key)
  - `Scraping` (search)
  - `Master Resume` (document)
  - `Notifications` (bell)
- Each section has its own footer save button (`Save API Keys` / `Save Scraping Settings` / `Save Master Resume` / `Save Notification Settings`).

### API Keys section
- Subtitle: "Keys are stored in your backend settings row and never exposed to the browser after saving."
- For each credential row:
  - Label, helper text, optional **"Get token"/"Get key"** external link (top-right of the row).
  - Password input + eye toggle + **`Test`** button (outline, with check icon when verified).
  - On success show a small green chip below: `✓ Token verified` / `✓ Key verified — gemini-2.5-pro`.
- Rows: **Apify API Token** (test calls `/v2/users/me`), **Apify Actor ID** (read-only feel, monospace), **Google Gemini API Key** (test pings `gemini-2.5-pro` with a 1-token prompt via the existing `tailor-resume` edge function in a new `?probe=1` mode, or a tiny new `verify-gemini` function — see Technical notes).

### Scraping section
- Card titled `Scraping Parameters` + subtitle "These parameters are passed to the Apify LinkedIn Jobs scraper actor on every scan."
- Four `TagInput` groups, each with its own helper line:
  - **Target Titles (broad)** — "Keyword-based title matching."
  - **Exact Titles** — "Strict title matching. Jobs must match these titles exactly to be included."
  - **Locations** — "Geographic filters. Scope classification (Remote NA vs Local GTA) is applied automatically."
  - **Work Types** — only `remote` / `hybrid` / `onsite` (TagInput with restricted suggestions).
- Blue-soft callout at the bottom titled **"Scope Auto-Classification"** explaining the Remote NA vs Local GTA derivation, including the GTA token list used by the new bouncer.

### Master Resume section
- Card titled `Master Resume` + subtitle "This is the base resume Gemini uses for all tailoring. Paste the plain-text version here."
- **Amber warning callout** "India references detected" (only renders when `INDIA_TERMS` regex matches the textarea content). Wording matches the screenshot.
- Large monospace `Textarea` with live char count in the top-right.
- **Blue "Identity Lock Active" callout** at the bottom ("The candidate name is locked to **Srividya Mahadevan** at all times…").
- Footer row: outline `Preview Sanitized Version` button (opens a Dialog showing the textarea piped through a new `sanitizeBaseResume()` helper) + primary `Save Master Resume`.

### Notifications section
- Toggle for browser notifications + `Grant browser permission` (current behavior, restyled card).

The old sidebar autosave is removed in favor of explicit per-section save buttons.

---

## 5. Backend behavior changes (`supabase/functions/scan-jobs/index.ts`)

### Widen Apify fetch
- Remove `datePosted: "r86400"` from the actor input.

### Strict location/work-type bouncer
After the existing exact-title strict filter, before dedupe-by-URL:

```text
GTA_TOKENS = ["toronto", "greater toronto", "gta", "mississauga"]

normalize work_type → "remote" | "hybrid" | "onsite" | "unknown"

keep IF:
  - kind == "remote"   → ACCEPT
  - kind in (hybrid, onsite) → ACCEPT only if location.toLowerCase()
                                 contains any GTA_TOKENS
  - kind == "unknown"  → fall back to scope == "local_gta" only
```

- Re-derive `scope` after the bouncer.
- Log first 10 rejections `{title} @ {location} [{work_type}]`.
- Add `after_bouncer` to the response counts.

---

## 6. Style tokens

Reuse existing semantic tokens. Add minimal utility classes for the colored work-type pills (violet/amber/slate). No theme overhaul — the current blue primary + slate neutrals already match the mockups.

---

## Out of scope

- No DB schema changes.
- No changes to AI prompts, DOCX export, or the resume sanitization library.
- No new pages beyond what's in the mockups.

---

## Technical notes

- **Date filter**: `date-fns` `subDays` + `isAfter` against `date_posted ?? first_seen_at`.
- **Resume-ready Set**: `select('job_id').not('job_id','is',null)` once on load, refreshed via realtime.
- **Sidebar collapse**: `useState` synced to `localStorage["jobtailor.sidebar.collapsed"]`.
- **API key verification**:
  - Apify: client-side `GET https://api.apify.com/v2/users/me?token=…` (already implemented).
  - Gemini: add a tiny new edge function `verify-gemini` (POST `{ key }` → calls `gemini-2.5-pro` with a 1-token prompt) so the user's key is never sent through the browser to Google directly. Return `{ ok: true, model: "gemini-2.5-pro" }` or `{ ok: false, error }`.
- **Sanitized preview**: factor `sanitizeBaseResume(text)` out of the existing `sanitizeResume` so it can run on plain text too (apply `INDIA_TERMS` scrubbing + force `Srividya Mahadevan` in the header line).
- **Settings sub-nav**: simple `useState`, no nested router — keeps `/settings` URL stable.
- **Inline ✓/✕ on suggestions**: mirrors today's accept/reject decisions map; the inline editable text replaces the textarea but writes back to the same `edited[s.id]` state.

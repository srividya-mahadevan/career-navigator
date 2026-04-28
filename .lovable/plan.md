## Goal

Restyle the **Tailor Resume** screen (`src/pages/Tailor.tsx`) to match the uploaded mockup pixel-by-pixel, and have it automatically load the **most recently scraped job** when the user clicks "Tailor Resume" in the sidebar (no jobId in URL needed).

The latest scraped job (verified in DB) is:
- **Senior Manager — Solution & Product Marketing** at **Beghou**, Toronto, ON · `local_gta` scope.

## Routing change

- `/tailor` (currently shows `TailorIndex`, the master-resume editor) → becomes the new tailor workspace, defaulting to the most recent job.
- Move the master-resume editor out of the navigation entry-point. Keep `TailorIndex` reachable only as a fallback "no jobs yet" state inside the workspace.
- `/tailor/:jobId` keeps working for direct deep-links to a specific job (e.g. from the Job Feed "Tailor" button).
- The sidebar "Tailor Resume" link continues to point at `/tailor`.

In `Tailor.tsx`, when `jobId` is missing, query the latest job:
```ts
supabase.from("jobs")
  .select("*")
  .order("first_seen_at", { ascending: false })
  .limit(1).maybeSingle()
```
If none exists, render a friendly "No jobs scraped yet — run a scan in Job Feed" empty state.

## Visual redesign of `Tailor.tsx`

Match the screenshot exactly. Light theme, white cards with subtle border, rounded-xl, soft shadow.

### Header bar (sticky, white, no border on left/right — only bottom)
- Breadcrumb row (small, gray): `Job Feed › {title} — {company}` with Job Feed as a link.
- H1 (`text-2xl font-semibold`): job title.
- Sub-row: company name (gray), then amber pill `⏱ {N} suggestions pending` (only if `pendingCount > 0`).
- Right-side action group: outlined `Save` (save icon), outlined `PDF` (file-text icon), outlined `DOCX` (file-down icon), filled blue `↻ Regenerate` (refresh-cw icon) — all `rounded-md`, ~36px tall, icon + label.

### Two-column workspace (`grid lg:grid-cols-2 gap-6`)

**Left card — "Job Description"**
- Card header row:
  - Left: bold "Job Description" + tiny subtitle "Source: LinkedIn" beneath it.
  - Right: outlined `↗ Open` button linking to `job.url` (target=_blank).
- Meta row: small icons inline — `🏢 {company}` · `📍 {location}` · pink rounded pill **work_type** (capitalised: "Remote"/"Hybrid"/"On-site") · blue rounded pill with globe icon `Remote NA` or amber pill `Local GTA` (driven by `job.scope`).
- Tag row below: light-blue "New" pill if `job.status === "new"`.
- Description: clamp to ~6 lines with CSS line-clamp; show "▾ Read more" / "▴ Show less" toggle.

**Right card — "AI Suggestions"**
- Card header: sparkles icon + "AI Suggestions" + amber "{N} pending" badge on the right.
- Stack of nested suggestion cards (one per `Suggestion`), each:
  - Tiny caps section label (gray, tracking-wide) e.g. `SUMMARY`, `EXPERIENCE — SHOPIFY`.
  - Top-right pair of small icon buttons: green ✓ (accept) and red ✕ (reject) — both ~28px circles. Active state uses solid color background, inactive is outlined.
  - "Original" line: red strikethrough text on `bg-red-50` rounded box.
  - "Suggested" line: green text on `bg-green-50` rounded box. **Inline contentEditable** (not a textarea) so users can tweak in place — commit on blur.
- Empty state (no suggestions yet): keep the existing "Ready to tailor" card with the Generate button.

### Resume Preview card (full-width, below the two columns)
- Card header:
  - Left: bold "Resume Preview" + small gray subtitle "Click any text to edit inline · Changes auto-sanitize name and location".
  - Right: red pill `⚠ Exceeds one page` when `overflowPx > 0`, green pill `✓ Fits one page` otherwise.
- Backdrop: `bg-slate-100 rounded-lg p-8` containing the centered US-Letter white page with shadow (already implemented).
- Resume body styling tweaks to match the screenshot:
  - Centered name, centered role subtitle, centered contact row with `·` separators.
  - Section headers (`SUMMARY`, `EXPERIENCE`, etc.) in caps, blue color, with blue underline that spans the full content width.
  - Company line: blue (`text-blue-600`) "Company · Location".
  - Dates right-aligned on the same row as job title.
  - "+ Add bullet" link in blue.
- Page-break dashed red line + "Page 2 →" marker stays as-is.

### Saved versions section
- Collapse into a single bar at the bottom: `🕒 Saved versions for this job  [count badge]  ▾`.
- Click to expand into the existing list of `<details>` items.

## Files to change

1. **`src/pages/Tailor.tsx`** — full rewrite of the JSX/layout per above. Logic (generate, save, exportDocx, suggestion decisions, sanitize, page-fit measurement) is reused as-is.
2. **`src/App.tsx`** — change `/tailor` route to render `Tailor` (instead of `TailorIndex`). Keep `/tailor/:jobId`.
3. **`src/index.css`** — add small additions for resume-print: centered header (`r-header { text-align: center }`), blue caps section headers with blue underline, blue company text. Plus utility classes for the suggestion accept/reject pill buttons if not covered by Tailwind already.
4. **`src/components/ResumeDocument.tsx`** — minor: ensure header/contact row centered alignment uses the new CSS; no behavior change. Make company line render in blue and put the date on the right of the role title row (already does — just style adjustment).
5. **Master Resume editor** — keep accessible via the **Settings → Master Resume** sub-tab (already exists). No nav entry needed since `/tailor` no longer routes there. `TailorIndex` file kept for now (used as deep-link fallback target inside the empty state CTA).

## Acceptance criteria

- Visiting `/tailor` automatically loads the most recent scraped job (Beghou — Senior Manager Solution & Product Marketing) and shows it in the new layout.
- Header shows breadcrumb, title, company, amber "pending" pill (when suggestions exist), and the four action buttons in the order Save · PDF · DOCX · Regenerate.
- Job Description and AI Suggestions sit side-by-side on `lg:` breakpoint, stacked on mobile.
- Each AI Suggestion card shows the section label, ✓/✕ buttons, red strikethrough original, and editable green suggestion — exactly like the screenshot.
- Resume Preview retains current functionality (inline edit, sanitize, page-fit badge, dashed page-break line, DOCX/PDF export).
- Saved versions collapse into a single expandable bar at the bottom.
- No backend, schema, or edge-function changes.

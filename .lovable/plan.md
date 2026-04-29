## 1. AI generation: single-line bullets + skills compression

Update `supabase/functions/tailor-resume/index.ts` `SYSTEM_PROMPT`:

- **Single-line bullet rule** (replace the current "max ~140 chars / ~25 words" line):
  - Hard cap: every bullet ≤ **90 characters** (including spaces and punctuation), ≤ ~16 words.
  - Brevity beats elegance — drop articles ("the", "a"), use "→", "&", and active verbs to compress.
  - **Quantified metric must be preserved**: when a bullet contains a $/%/timeframe, that token is non-negotiable; cut adjectives and connective phrases instead.
  - Same cap applies to `simplify-bullet` and the `mode: "trim"` branch.
- **Skills compression rule** (new dedicated block):
  - Skills section MAX **180 characters total** across all comma-joined items (≈ 2 rendered lines at 11pt).
  - **Banned baseline skills** (auto-cull, never emit): communication, leadership, project management, microsoft office, ms office, excel, powerpoint, word, teamwork, problem solving, time management, collaboration, organization, presentation skills, interpersonal, work ethic, attention to detail, multitasking, adaptability.
  - Populate **only** with high-value hard skills drawn from `STRATEGIC_KEYWORDS` (heatmap pool), ordered by JD relevance. If `STRATEGIC_KEYWORDS` is empty, fall back to domain-specific PMM hard skills (GTM Strategy, Pricing & Packaging, Sales Enablement, Lifecycle Marketing, Product Analytics, A/B Testing, RAG/LLM, Cloud Infrastructure, etc.) — never the banned list.
  - Existing 18-item cap stays as a secondary safety net; the 180-char cap is primary.

Also update `supabase/functions/simplify-bullet/index.ts` `SYSTEM`:
- Cap output at **90 characters** (and ≤ 16 words). Preserve facts, numbers, and named tools/products. Add a new "TRIM MODE" note: when the original is over-cap, ruthlessly compress; never invent metrics.

## 2. Add a per-bullet "Trim" endpoint reuse

Reuse the existing `simplify-bullet` edge function — no new function. Pass the same shape (`{ bullet, jobTitle, jobDescription }`); the tightened SYSTEM prompt above will return a ≤90-char rewrite. Client treats the response as the trimmed bullet.

## 3. Client safety net: caps in `sanitizeResume`

`src/lib/sanitizeResume.ts`:

- Add `BANNED_SKILLS` regex matching the banned baseline list above (case-insensitive, whole-word).
- New `compressSkills(skills: string[])`:
  1. Filter out banned skills.
  2. Dedupe case-insensitive.
  3. Greedily pack into a buffer until the comma-joined string is > **180 chars**; drop overflow.
  4. Return at most 18 items as a final safety net.
- Wire it into `sanitizeResume` (replaces the current `slice(0, 18)`).
- Bullets: do **not** auto-truncate (would cut metrics). Instead, expose a helper `bulletCharCount(b: string)` so the UI can flag overflow.

Export from the same file:
- `BULLET_LIMIT = 90`
- `BULLET_WARN = 95`

## 4. UI: character counter + spillover warning + per-bullet Trim

`src/components/ResumeDocument.tsx`:

- Each bullet `<li>` gains:
  - A `data-overflow="true"` attribute when `bullet.length > 95`.
  - A small inline counter `<span class="r-bullet-count">87/90</span>` shown only on hover/focus when `editable`. Color: muted ≤90, warning 91–95, destructive >95.
  - A new `Trim` button (icon-only `Scissors` from `lucide-react`) next to the existing `r-bullet-remove`. Visible only when `bullet.length > 95` AND a new optional `onTrim?: (ri, bi) => Promise<void>` prop is provided. Shows a spinner while in-flight.
- New CSS in `src/index.css` (under the existing resume-print block):
  - `.resume-print li[data-overflow="true"]` → `background: hsl(0 90% 96%); border-radius: 3px;` (subtle red spillover).
  - `.resume-print .r-bullet-count` styled like the existing affordance buttons; `position: absolute; right: 24px;`.
  - `.r-bullet-trim` mirrors `.r-bullet-remove` positioning at `right: -44px`.
  - All counter/trim affordances hidden under `@media print`.

`src/pages/Tailor.tsx`:

- Add `handleTrimBullet(ri, bi)`:
  1. Read current bullet from `resume.experience[ri].bullets[bi]`.
  2. Call `supabase.functions.invoke("simplify-bullet", { body: { bullet, jobTitle: job.title, jobDescription: job.description } })`.
  3. On success, replace the bullet via existing `handleApplyBullet(ri, bi, rewritten)` (which already routes through `sanitizeResume`).
  4. Toast: `"Trimmed to N chars"`.
- Pass the new `onTrim={handleTrimBullet}` into `<ResumeDocument>` in `ResumePanel`.

## 5. Export layout: WYSIWYG with Word

`src/index.css` — keep the screen preview CSS but tighten the `@media print` block and the on-screen `.resume-print` so 1 line in the browser = 1 line in Word/PDF:

- Switch `.resume-print` `font-family` to **`"Calibri", "Arial", "Helvetica", sans-serif`** (matches `exportDocx.ts` which already uses Calibri 11pt). Drop `Inter` so the browser doesn't measure with a different metric than Word.
- Set `.resume-print { font-size: 11pt; line-height: 1.15; }` (Calibri 11/1.15 matches the `BASE = 22` half-points and `line: 276` in `exportDocx.ts`).
- `@media print` already sets `@page { size: letter; margin: 1in; }` — keep that. Update the print font-family to `"Calibri", "Arial", sans-serif` to match.
- The on-screen page mock in `ResumePanel` currently uses `${0.35 * 96}px` padding. Change to **`${1 * 96}px`** padding (1-inch margins), and set the inner doc width to `${(8.5 - 2) * 96}px` so the visible content area = 6.5in (matches a 1-inch-margin Word doc). This makes browser line breaks align with the exported DOCX.
- Adjust `PAGE_HEIGHT_PX` in `Tailor.tsx` from `(11 - 0.35 * 2) * 96` to `(11 - 1 * 2) * 96` (= 9 in content height).

## 6. Files touched

- `supabase/functions/tailor-resume/index.ts` — new bullet/skills caps in SYSTEM_PROMPT, banned-skills block.
- `supabase/functions/simplify-bullet/index.ts` — 90-char cap, preserve metrics, used as the Trim endpoint.
- `src/lib/sanitizeResume.ts` — `BANNED_SKILLS`, `compressSkills`, `BULLET_LIMIT`/`BULLET_WARN`, `bulletCharCount` helper.
- `src/components/ResumeDocument.tsx` — per-bullet counter + Trim button, `data-overflow` flag, optional `onTrim` prop.
- `src/pages/Tailor.tsx` — `handleTrimBullet`, wire `onTrim`, update `PAGE_HEIGHT_PX` and inner doc padding/width.
- `src/index.css` — Calibri/11pt/1.15 for resume-print, spillover background, counter/trim button styles, print font sync.

## Out of scope

- Changing `exportDocx.ts` (already Calibri 11pt with 1-inch margins — it's the source of truth).
- A separate "Trim All" sweep button (the existing "Trim Fat" button covers global tightening).
- Persisting per-bullet trim history.

## Acceptance

- AI returns bullets all ≤ 90 characters; metrics preserved.
- Bullets > 95 chars get a subtle red spillover background and show a "Trim" scissors button on hover; clicking it rewrites the bullet to ≤ 90 chars in place.
- Skills section renders on ≤ 2 lines (≤ 180 chars), with no "communication / leadership / Microsoft Office" type entries.
- The on-screen resume preview at Calibri 11pt / 6.5in width line-breaks identically to the exported DOCX.

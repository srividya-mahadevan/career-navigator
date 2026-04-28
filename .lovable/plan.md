# Polish Tailor preview: editable, DOCX export, cleaner UI

## 1. Editable preview (in-place)

Make the Final Preview directly editable instead of read-only.

- Wrap each field in `ResumeDocument` with `contentEditable` + `suppressContentEditableWarning`, and bubble changes up through an `onChange(updatedResume)` prop.
- Editable fields: header (name, title, contact items), summary, each role's title/company/dates/location, every bullet, education entries, skills (comma list), extras.
- Add small "+ Add bullet", "+ Add role", "+ Add education" buttons that appear on hover for each section. Each role gets a hover-only "Remove" trash icon. Bullets get inline ✕ to delete.
- Keep the live page-fit badge and dashed page-break line — they recalc as you edit.
- All edits are saved to local state `resume` so Save / Save as PDF / Export DOCX always use the edited version.

## 2. DOCX export

Add an "Export DOCX" button next to "Save as PDF".

- Install `docx` (browser-compatible) and `file-saver`.
- New helper `src/lib/exportDocx.ts` builds a `Document` from the structured `TailoredResume`:
  - US Letter, 0.35in margins, Calibri 11.5pt default, 1.15 line spacing.
  - Name = 24pt bold; section headings = 13pt bold uppercase with bottom border paragraph (`border: { bottom: { style: SINGLE, size: 6, color: "000000" } }`).
  - Roles use a 2-column borderless table for left (title, company) and right (dates • location) alignment so it matches the on-screen layout.
  - Bullets use `numbering` config with `LevelFormat.BULLET` (never unicode •).
  - Skills as a single comma-joined paragraph.
- Filename: `Srividya Mahadevan — {Job Title} — {Company}.docx`.

## 3. Personal defaults: name + no India

Hard requirements applied everywhere the resume is generated or rendered:

- Update `supabase/functions/tailor-resume/index.ts` system prompt:
  - "The candidate's name is **Srividya Mahadevan**. Always use this exact full name in `header.name`. Never abbreviate, swap, or replace it."
  - "Never mention 'India', 'Indian', or any Indian city/state/region anywhere in the resume — not in header location, not in experience locations, not in summary, not in bullets. If the base resume contains such references, omit or generalize them (e.g., drop the location entirely, or use the country/region the user is targeting based on the job)."
- Client-side safety net in `Tailor.tsx` after the AI returns:
  - Force `resume.header.name = "Srividya Mahadevan"`.
  - Run a sanitizer that strips `India|Indian|Bengaluru|Bangalore|Mumbai|Delhi|Hyderabad|Chennai|Kolkata|Pune|...` (case-insensitive) from header.location, every experience.location, summary, and bullets. If a location becomes empty, drop it.
- Same sanitizer runs on edits before Save / PDF / DOCX, so manual typos are caught too.

## 4. UI + typography polish

Goal: feel like a clean, modern document app — not a form.

- **Preview chrome**: replace the muted gray wrapper with a soft neutral background (`bg-slate-100`), add a subtle page shadow (`shadow-[0_2px_16px_rgba(0,0,0,0.08)]`), 1px border, and rounded corners only on the wrapper (page itself stays square).
- **Toolbar above preview**: floating pill toolbar with Page-fit badge, "Reset to AI version", Save, Export PDF, Export DOCX — sticky to preview top so actions are always one click away.
- **Typography**:
  - Switch resume font stack to `"Inter", "Calibri", "Arial", sans-serif` on screen for a more polished look; DOCX/PDF still use Calibri for ATS.
  - Tighten name letter-spacing to `-0.02em`, weight 600 (less heavy than 700).
  - Section headings: drop uppercase + heavy border for a thinner `1px solid #d4d4d8` border and `letter-spacing: 0.08em`, `font-weight: 600`, `font-size: 11pt` — more editorial, less "Word 2003".
  - Contact line: replace `•` separators with thin `|` and lighter color `#52525b`.
  - Bullets: switch to `list-style: square` at 0.6em, tighter left padding (12px), bullet color `#71717a`.
- **Hover affordances on edit**: editable fields get a faint `hover:bg-slate-50` and `focus:bg-amber-50/40` ring so the user knows what's editable without it looking like a form.
- **Suggestions panel**: collapse by default once user starts editing the preview directly; add a small "Hide suggestions" toggle so the preview can go full-width.

## Technical notes

- New file: `src/lib/sanitizeResume.ts` exporting `sanitizeResume(r: TailoredResume): TailoredResume` and `INDIA_TERMS` regex.
- New file: `src/lib/exportDocx.ts` exporting `exportResumeDocx(resume, filename)`.
- `ResumeDocument.tsx` becomes controlled: `({ resume, onChange })`. Internal `EditableText` helper component wraps a `span`/`div` with `contentEditable` and a debounced `onInput` → `onChange` of the patched resume.
- `Tailor.tsx`:
  - Keep `resume` in state (already does); pass `onChange={setResume}` to `ResumeDocument`.
  - Add `Export DOCX` button calling `exportResumeDocx(sanitizeResume(resume), ...)`.
  - On AI response, run `sanitizeResume(forceName(result.resume))` before `setResume`.
- No DB schema changes required.
- No changes to scan/edge functions other than the tailor prompt.

## Out of scope

- Multi-page resumes, template switching, cover letters, drag-to-reorder roles. Can be follow-ups if you want them.

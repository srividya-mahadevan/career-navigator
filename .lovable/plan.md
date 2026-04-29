## Goal

Turn the Tailor results page into a true live feedback loop: every accepted suggestion or inline edit instantly recomputes Match Grade, Heat Map, Simplicity Audit, and the Suggestions list — with progress bars, an A+ badge, and a gated Executive Export.

---

## 1. Single source of truth for the resume

The `resume` state in `Tailor.tsx` is already the authoritative source — `MatchGrade`, `KeywordGap`, `SimplicityAudit`, and the preview all read from it. We will keep that and make every mutation flow through it.

- **Accepting a suggestion** will no longer just toggle a decision flag. It will call a new `applySuggestionToResume(s)` helper that finds `s.original_text` inside the structured resume (summary, a bullet, a skill, an extra item) and replaces it with `edited[s.id] ?? s.new_text`, then `setResume(sanitizeResume(next))`.
- **Inline edits in the preview** already call `setResume(...)` via `ResumeDocument onChange` — no change needed; downstream panels already react via `useMemo`.
- **One-click Simplify "Apply"** already mutates `resume` — no change needed.

Result: a single `setResume` call propagates to every panel automatically.

## 2. Auto-resolve & "Zero-Inbox" with a Resolved tray

Add a derived `isResolved(s, resume)` check that returns true when:
- `s.original_text` is no longer present anywhere in the resume text (it has been replaced/edited away), **or**
- the suggestion was explicitly Accepted/Rejected.

Suggestions list rendering changes:
- The active list shows only **unresolved + pending** items, grouped by Critical / Strategic / Refinement as today.
- A new collapsible **"Resolved (N)"** section at the bottom of the AI Suggestions card lets the user expand to review or undo (clicking "Undo" flips the decision back to pending; if it was auto-resolved by an edit, undo is hidden because the text is already gone).
- Counters in the header reflect only unresolved items.

Same pattern applies inside `SimplicityAudit`: flagged bullets disappear from the active list as soon as the underlying bullet text changes (the recompute already drops them — we just remove the visual lingering by keying on bullet content). `KeywordGap` already moves terms from red → green via `compareToResume`; no extra work.

## 3. Coverage Progress strip

A new `CoverageProgress` component placed directly above the Match Grade card. Three thin progress bars side-by-side:

| Pillar | Formula |
| --- | --- |
| Keyword Coverage | `present + 0.5·partial` over total JD keywords (from `compareToResume`) |
| Simplicity Score | `1 − issues / bullets` from `computeFlags` |
| Impact Metrics | share of bullets that (a) start with a strong verb **and** (b) contain a number, %, or `$` |

Each bar uses the existing semantic tokens (`bg-primary`, `bg-muted`) plus the Match Grade color tones already defined. When **all three ≥ 95%**, render an "A+ Optimized" badge (emerald) next to the strip.

## 4. Gate the Executive Export

The header DOCX/PDF buttons stay enabled (users can always download a draft), but a new prominent **"Executive Export"** button appears in the Coverage strip. It is `disabled` until the A+ Optimized condition is met; on click it calls the existing `exportDocx()` flow. A subtle helper line ("Hit 95%+ on all three pillars to unlock") shows when locked.

## 5. Local recompute (Gemini stays where it is)

Per your choice, all live re-scoring stays client-side via the existing `jdAnalysis.ts` + `computeFlags` helpers — instant, zero API cost. Gemini continues to power **Generate / Regenerate / Simplify** only.

## 6. Files touched

- `src/pages/Tailor.tsx` — wire accept → mutate resume; derive resolved set; render Resolved tray; mount Coverage strip.
- `src/components/CoverageProgress.tsx` *(new)* — three bars + A+ badge + Executive Export button.
- `src/components/SimplicityAudit.tsx` — minor: key flags by bullet content so resolved items drop cleanly (mostly already correct).
- `src/lib/applySuggestion.ts` *(new, small)* — pure helper to locate and replace `original_text` inside a `TailoredResume` (summary → bullets → skills → extras), used on Accept.

No backend, schema, or edge-function changes.

---

## Acceptance check

After implementation, accepting a "Add multi-tenant SaaS" suggestion should:
1. Insert the new sentence into the right resume section.
2. Move "multi-tenant saas" from red → green in the Heat Map.
3. Drop the corresponding flag from the Simplicity Audit if it was a length/jargon fix.
4. Recompute Match Grade letter and the three Coverage bars.
5. Remove the suggestion from the active list and surface it under "Resolved".
6. Unlock Executive Export when all three bars cross 95%.
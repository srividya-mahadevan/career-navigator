# 1-Page Executive Constraint

Lock the tailored resume to a true one-pager by tightening the AI rules and adding a word-count guardrail with a "Trim Fat" action in the UI.

## 1. AI rules: One-In, One-Out + length caps

Update `supabase/functions/tailor-resume/index.ts` `SYSTEM_PROMPT` and `userPrompt(...)`:

- **One-In, One-Out**: For every NEW bullet (fabricated to close a Keyword Gap or appended), the AI must also emit a paired removal suggestion that deletes the weakest existing bullet (lowest keyword density, oldest role, weakest verb, no metric). Net bullet count must be ≤ original. Encode the removal as a suggestion with `new_text: ""` and a `target` pointing at the exact bullet to drop, plus a new optional field `action: "remove" | "replace" | "append"` on the suggestion schema.
- **Hard length caps in the structured resume**:
  - Most-recent role: max 4 bullets.
  - All other roles: max 2–3 bullets (older = closer to 2).
  - Summary: max 3 lines / ~40 words / ~240 chars.
  - Skills: keep current 18 cap.
- **Prioritization rubric** (what the AI keeps vs. cuts):
  1. Bullets containing strategic Heatmap keywords AND a quantified metric (newly fabricated ones included).
  2. Experience from the last 5–7 years (relative to the most-recent role's `end` date).
  3. Older experience: aggressively truncate, OR roll up roles older than ~7 years into a single "Previous Experience" line in the `extras` section (`heading: "Previous Experience"`, one item summarizing titles + companies + date range).
- Update the existing "Hard rules" block to reflect the new caps (currently says "4-5" for recent and "2-3" for older — tighten to 4 / 2-3 and add the rollup rule and 40-word summary cap).

## 2. Apply the new caps to client-side state

`src/lib/sanitizeResume.ts` already runs on every AI return and on every accepted suggestion. Extend it (or add a small helper called from there) to enforce the caps as a safety net regardless of what the AI returns:

- Trim each role's bullets to the cap (4 for index 0, 3 for index 1, 2 for the rest).
- Trim summary to ~40 words.
- If more than ~4 roles exist after trimming, fold the tail into a "Previous Experience" extras item.

This guarantees the 1-page contract even if the AI misbehaves.

## 3. Length Warning Indicator + "Trim Fat" sweep

In `src/pages/Tailor.tsx`, add a small word-count badge to the existing top toolbar (next to the Match Grade chip):

- Compute total words from `resume` (header line + summary + every bullet + skills + education + extras). Memoize.
- Threshold: **450 words**.
  - ≤ 450: neutral page icon + count, e.g. `📄 412 words`.
  - > 450: red destructive variant + count + a `Trim Fat` button.
- `Trim Fat` action: call a new edge function path (reuse `tailor-resume` with a new flag `mode: "trim"` in the body) that returns ONLY a tightened `resume` (no suggestions, no talking_points). Server-side: when `mode === "trim"`, swap to a focused TRIM_PROMPT that says "remove the weakest bullet from each over-cap role and shorten over-long bullets to ≤ 20 words, preserving every strategic keyword already present. Return the resume only." Client replaces `resume` and re-runs `sanitizeResume`.
- Toast result: `"Trimmed to N words"`.

Use `lucide-react` `FileText` (already imported) for the page icon and the existing `Badge` destructive variant for the warning state — no new design tokens.

## 4. Wire-up details

- Extend `Suggestion` in `src/lib/types.ts` and the edge function's interface with optional `action?: "remove" | "replace" | "append"`. Default behavior stays "replace" so existing data is unaffected.
- `src/lib/applySuggestion.ts`: if `action === "remove"` and a `target` with `role_index` + `bullet_index` is present, splice the bullet out instead of replacing text. If `action === "append"`, push to that role's `bullets`. Keep the current fuzzy-match path as the fallback for legacy suggestions.
- The existing "Resume optimized." empty-state stays untouched.

## Files touched

- `supabase/functions/tailor-resume/index.ts` — prompt updates, schema `action` field, new `mode: "trim"` branch with `TRIM_PROMPT`.
- `src/lib/types.ts` — add `action` to `Suggestion`.
- `src/lib/sanitizeResume.ts` — enforce caps + roll-up older roles.
- `src/lib/applySuggestion.ts` — handle `remove` / `append` actions.
- `src/pages/Tailor.tsx` — word-count badge, `Trim Fat` button + handler.

## Out of scope

- Changing the print/page-fit measurement (the existing `PAGE_HEIGHT_PX` overflow check stays as the visual fallback).
- Visual redesign of the toolbar — the badge slots into the current layout.
- Persisting per-job word-count history.

## Acceptance

- Generating a resume from a long base produces a structured resume with ≤ 4 bullets on the most recent role, ≤ 3 on the next, ≤ 2 on older roles, and any 7+ year-old roles rolled into "Previous Experience".
- Each fabricated/append suggestion is paired with a removal suggestion targeting an existing weak bullet.
- The Tailor toolbar shows a word count; > 450 turns it red and reveals "Trim Fat".
- Clicking "Trim Fat" returns a tighter resume and the badge drops back below 450.

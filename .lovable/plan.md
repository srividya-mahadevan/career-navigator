# Suggestions Engine Overhaul

Transform the flat 3–7 suggestion list into a **categorized, type-diverse, grade-aware command center** for tailoring.

---

## 1. Schema Changes (Edge Function)

**File:** `supabase/functions/tailor-resume/index.ts`

Extend each suggestion with two new required fields:

- `category`: `"Critical" | "Strategic" | "Refinement"`
- `type`: `"Keyword Gap" | "Messaging Simplicity" | "Executive Impact" | "Narrative Pivot"`

Update the `COMBINED_TOOL` JSON schema (and the duplicate Gemini fallback schema lower in the file) to include both as enums in the `suggestions[]` items, and add them to `required`.

Update the `Suggestion` TypeScript interface and the client-side `Suggestion` type in `src/lib/types.ts` to match.

---

## 2. Prompt Overhaul (System + User)

**SYSTEM_PROMPT changes:**

- Remove the "3-7 high-impact verbatim edits" cap. Replace with:  
  *"Return as many suggestions as the gap analysis warrants — typically 8–12. Stop only when no further high-value edits remain."*
- Add a **Diversity Mandate** block requiring at least one of each `type`:
  - **Keyword Gap** — inject a missing JD phrase verbatim into a real resume sentence.
  - **Messaging Simplicity** — rewrite a flagged long/jargon bullet to ≤25 words.
  - **Executive Impact** — replace a task-led bullet with a metric/$-led version.
  - **Narrative Pivot** — reframe an HP/Oracle bullet for the target company's industry.
- Add a **Categorization Rubric**:
  - `Critical` — missing must-have keyword, broken simplicity rule, or weak verb on top-3 bullet.
  - `Strategic` — narrative pivot, executive metric reframing, summary realignment.
  - `Refinement` — polish, ordering, minor phrasing.

**User prompt (`userPrompt`)** — pass a new `matchGradeHint` arg derived client-side:

- If hint is `"A"` or `"A+"` → instruct: *"Match Grade is already high. Focus exclusively on **High-Level Polishing** (Refinement-tier suggestions, Narrative Pivot, executive metrics). Skip basic keyword/simplicity fixes."*
- If hint is `"C"`, `"D"`, `"F"` → instruct: *"Match Grade is low. Focus exclusively on **Heavy Structural Changes** (Critical-tier only — keyword bridges and simplicity rewrites). Skip refinements."*
- Otherwise (B-tier) → balanced mix.

Update `Return:` footer to say *"8–12 suggestion objects across all 4 types, each tagged with category + type."*

---

## 3. Client Wiring

**File:** `src/pages/Tailor.tsx`

- Before invoking the edge function, compute a preliminary match grade from existing `jdAnalysis` + `MatchGrade` logic against the **base resume** (not the tailored one) and pass it as `matchGradeHint` in the request body.
- Update the edge function handler to read `match_grade_hint` from the request and forward it into `userPrompt`.

---

## 4. UI: Categorized + Scrollable Suggestions Panel

**File:** `src/pages/Tailor.tsx` (Suggestions card, lines ~437–535)

- Group suggestions by `category` in this order: **Critical → Strategic → Refinement**.
- Render each group with a small section header (label + count badge, color-coded: red / blue / slate).
- Each suggestion card adds a small `type` chip (top-left, next to the section label) with a distinct color per type.
- Wrap the suggestion list in a **scrollable container**: `max-h-[640px] overflow-y-auto pr-1` with a thin scrollbar.
- Add a **"Show all (N)" / "Show less"** toggle when more than 6 suggestions exist; default collapsed view shows top 6 (Critical first), expanded shows all inside the scroll area.
- Pending count badge updates to reflect total across all categories.

---

## 5. Visual System (Executive Style)

| Element | Color |
|---|---|
| Critical category | red-600 / red-50 bg |
| Strategic category | blue-600 / blue-50 bg |
| Refinement category | slate-600 / slate-50 bg |
| Keyword Gap chip | amber |
| Messaging Simplicity chip | violet |
| Executive Impact chip | emerald |
| Narrative Pivot chip | indigo |

Keep existing accept/reject controls and inline-edit behavior unchanged.

---

## Files Touched

- `supabase/functions/tailor-resume/index.ts` — schema, prompt, grade hint, both tool definitions
- `src/lib/types.ts` — extend `Suggestion`
- `src/pages/Tailor.tsx` — pass match grade, group + scrollable UI, type chips

## Out of Scope

- No DB migration (suggestions remain inside `tailored_resumes.tailored_json` as today).
- `simplify-bullet` function and Match Grade component unchanged.
- DOCX/PDF export untouched.

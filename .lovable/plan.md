## Intelligence Layer: actionable audit, match grade, ATS view, gap injection, smarter AI

This turns the tailoring page from a passive viewer into an interactive PMM command center. All work is scoped to the Tailor page, the existing audit/heatmap components, and the `tailor-resume` edge function. No schema changes required.

### 1. One-Click "✨ Simplify" on flagged bullets

- Extend `SimplicityAudit.tsx`:
  - Accept new props `onSimplify(bullet, ri, bi) → Promise<string>` and `onApply(ri, bi, newText)`.
  - Each long-sentence or jargon row gets a `✨ Simplify` button. While loading, show a spinner; once a draft returns, render it inline in green with **Apply** / **Discard**.
- New tiny edge function **`simplify-bullet`** (`supabase/functions/simplify-bullet/index.ts`):
  - Input: `{ bullet: string, jobTitle?: string, jobDescription?: string }`.
  - Calls Lovable AI (`google/gemini-3-flash-preview`) with a focused system prompt: "Rewrite this resume bullet. Hard rules: ≤25 words, lead with strong past-tense verb, outcome-led, plain English, no jargon (synergy/leverage/holistic/ideate/paradigm/robust/seamless/best-in-class/etc). Return ONLY the rewritten bullet."
  - Tool call returns `{ rewritten: string }`.
- In `Tailor.tsx`, wire `onSimplify` to call `supabase.functions.invoke("simplify-bullet", …)` and `onApply` to mutate `resume.experience[ri].bullets[bi]` (then re-`sanitizeResume`). Bullets are tracked by `(ri, bi)` indices the audit already iterates.
- The audit component currently flattens bullets — refactor it to keep `(roleIndex, bulletIndex)` alongside each flagged item so Apply targets the right line.

### 2. Competitive Match Grade (A+ → F)

- New `src/components/MatchGrade.tsx` rendered as the first card under the workspace (above Resume Preview).
- Computation (pure client, reuses logic from `KeywordGap` + `SimplicityAudit`):
  - **Keyword score (70%)**: `presentKeywords / totalTopKeywords` from the Keyword Gap (top 25 JD terms).
  - **Simplicity score (30%)**: `1 − (issues / max(bullets,1))` clamped to `[0,1]`, then averaged with `strongVerbStartPct`.
  - Composite → letter grade: `≥97 A+`, `≥93 A`, `≥87 B+`, `≥80 B`, `≥73 C+`, `≥65 C`, `≥55 D`, else `F`.
- To avoid duplicating tokenization, extract the existing `KeywordGap` extract logic into `src/lib/jdAnalysis.ts` (`extractTopKeywords`, `compareToResume`) and import from both `KeywordGap` and `MatchGrade`.
- Show the grade as a large pill plus a 3-item "Top 3 Actions to hit A+" list, generated deterministically:
  1. If missing keywords > 0 → "Add `<top 1–2 missing keywords>` to Summary or Skills."
  2. If long bullets > 0 → "Shorten N bullets in Experience to ≤25 words."
  3. If jargon hits > 0 → "Replace jargon (`<word>`) with plain language."
  4. If strong-verb % < 80 → "Start more bullets with a strong past-tense verb."
  5. Fallback → "Add a quantified outcome to your top role's first bullet."

### 3. ATS Plain-Text Preview toggle

- In the Resume Preview card header, add a `Switch` (shadcn) labeled **ATS View**.
- When on, replace `<ResumeDocument />` with a new `<AtsPlainText resume={resume} />` component that renders a monospaced `<pre>`:
  ```
  SRIVIDYA MAHADEVAN
  Toronto · email · phone · linkedin

  SUMMARY
  …

  EXPERIENCE
  Title — Company (Start – End)
  - bullet
  - bullet

  EDUCATION
  …

  SKILLS
  skill, skill, skill
  ```
  No colors, no borders, no icons, single column, left-aligned, plain ASCII. This guarantees keyword visibility for ATS parsers.

### 4. Interactive Keyword Injection (clickable Red Gaps)

- In `KeywordGap.tsx`, wrap each `missing` (red) pill in shadcn `HoverCard` (already in the project).
- On hover/click, compute a "best-fit" suggestion:
  - Source pool = original `baseResume` text (passed as new prop `baseResume`) plus any of the existing tailored bullets.
  - Find sentences that share the highest count of co-occurring nouns/skills with the missing keyword (simple bag-of-words similarity, no AI call).
  - Show: target sentence + "Suggested rewrite: insert `<keyword>` near `<noun>`."
- Add a small "Copy suggestion" button inside the hover card.

### 5. Advanced AI Feedback Loop (gap-driven prompts)

- `Tailor.tsx`: before calling `tailor-resume`, compute `redGaps[]` (top missing keywords from the current resume vs JD) and `simplicityFlags[]` (long bullets + jargon hits). Pass both in the invoke body.
- `supabase/functions/tailor-resume/index.ts`:
  - Accept new optional fields `red_gaps: string[]`, `simplicity_flags: { bullet: string; issue: "long"|"jargon"; word?: string }[]`.
  - Inject a new top-priority block in `userPrompt`:
    ```
    === GAP-DRIVEN PRIORITY (must address before anything else) ===
    Missing JD keywords to bridge: a, b, c
    Bullets to fix (length/jargon): "..."
    DO NOT provide generic career advice, soft skills, or coaching tips.
    Every suggestion MUST either inject one of the missing keywords or rewrite one of the flagged bullets.
    ```
  - Strengthen `SYSTEM_PROMPT`: "Suggestions are ONLY allowed to (a) bridge a listed keyword gap or (b) fix a listed simplicity flag. Reject generic tips, soft-skill advice, and resume-coaching platitudes."

### 6. UI & Export polish

- Confirm `@media print` already strips chrome (it does); add `.ats-only` and `.no-print` classes so the ATS toggle and new Match Grade do not appear in the printed PDF.
- `exportDocx.ts`: ensure `creator`, `description`, `lastModifiedBy` are `"PMM Career Agent"` (already set) and explicitly set `title: "${candidate} — ${role}"` so Word's document properties show no tooling reference.
- **Live Instructions sidebar visibility**: in `Tailor.tsx`, when `instructions` is non-empty after generating, render a sticky, slim "Lens used: …" badge at the top of the right-hand column (and inside the saved-versions list, show the per-version `live_instructions` from the DB so historical context is visible).

### Files

**New**
- `supabase/functions/simplify-bullet/index.ts`
- `src/components/MatchGrade.tsx`
- `src/components/AtsPlainText.tsx`
- `src/lib/jdAnalysis.ts`

**Edited**
- `src/pages/Tailor.tsx` — match grade card, ATS toggle, sticky lens badge, per-version live_instructions, gap-driven invoke payload, simplify wiring
- `src/components/SimplicityAudit.tsx` — Simplify/Apply buttons, role/bullet indices
- `src/components/KeywordGap.tsx` — clickable red pills via HoverCard, refactored to use `jdAnalysis.ts`
- `src/lib/exportDocx.ts` — title metadata
- `src/index.css` — `.no-print` for new UI; ATS-view print rule
- `supabase/functions/tailor-resume/index.ts` — accept `red_gaps`/`simplicity_flags`, hardened system prompt

No DB migration. No new secrets (uses existing `LOVABLE_API_KEY`).

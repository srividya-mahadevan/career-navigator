
## Goal

Turn the app into a one-shot "Executive Auto-Generation" engine: the AI drafts a perfect 1-page Word-style PMM resume on the first try, the UI displays it identically to the export, and the suggestion inbox is a pure click-to-apply system with zero coaching.

---

## 1. The 105-Character Rule (AI + sanitizer + UI)

Bump the single-line cap from 90 → **105 characters** everywhere it lives:

- `src/lib/sanitizeResume.ts`
  - `BULLET_LIMIT = 105`, `BULLET_WARN = 110`.
- `supabase/functions/tailor-resume/index.ts` `SYSTEM_PROMPT`
  - Replace every "≤ 90 characters" / "90-character" reference in the SINGLE-LINE BULLET RULE with **"≤ 105 characters (and ≤ 18 words)"**.
  - Keep the "metrics non-negotiable, cut adjectives" language; add: *"Within 105 chars, you MUST combine: strong past-tense verb + strategic context (1 keyword from STRATEGIC_KEYWORDS) + a quantified metric ($/%/timeframe). If you cannot fit all three, drop the bullet and propose a tighter `replace`."*
  - Add an **autonomous prioritization clause** to the LENGTH CAPS block: *"You are authorized to silently drop the lowest-value existing bullet (no metric, no strategic keyword, weakest verb, oldest role) without an explicit `remove` suggestion when it is necessary to enforce the 1-page contract. The final `resume` object is the source of truth — keep it ≤ caps no matter what suggestions you emit."*
- `supabase/functions/simplify-bullet/index.ts` `SYSTEM`
  - Same 90→105 swap (and ≤18 words). Keep "preserve facts, never invent metrics" — that function is reactive trim only.

## 2. The 90+ "No Coaching" Rule (real this time)

`src/components/MatchGrade.tsx`:
- Remove the local `actions` heuristic that emits coaching strings ("Shorten N bullets…", "Replace jargon…", "Start more bullets with a strong verb…"). The AI inbox is the only place edits are proposed.
- Replace the "Top N actions to hit A+" block with a compact **status panel**:
  - If `score >= 90` AND no missing-keyword pills: render a single success row "Resume optimized." (CheckCircle2, success tone).
  - Otherwise: render a one-liner pointing at the inbox: `"{missingCount} keyword gap(s) — see Suggestions inbox"` plus a single CTA button "Regenerate with AI" wired via a new optional `onRegenerate` prop (Tailor passes `generate`).
- Keep the grade letter, score, and the two density bars — that's status, not coaching.

## 3. Smart Filter v2 (better N-grams, hard blocklist)

`src/lib/jdAnalysis.ts`:
- Extend `BOILERPLATE` with the user's named offenders: `salary`, `office`, `remote`, `miles`, `stripe`, `apply`, plus: `usd`, `cad`, `range`, `hour`, `hourly`, `month`, `year`, `full`, `time`, `part`, `contract`, `permanent`, `temporary`, `eligible`, `eligibility`, `position`, `posting`, `requisition`, `req`.
- In `extractTopKeywords`, also collect **trigrams** (`t1 t2 t3`) using the same stopword/digit guard. Weight: unigram 1, bigram 1.5, trigram 2 in the freq map.
- Update `isNoise` to additionally drop a phrase if **any** token is in `BOILERPLATE` (currently requires all). Phrases with even one boilerplate token are noise.
- Add a small `STRATEGIC_NOUNS` allowlist boost (e.g. "gtm", "pricing", "lifecycle", "rag", "llm", "saas", "b2b", "enablement", "analytics", "experimentation", "positioning", "messaging", "segmentation", "retention", "activation", "monetization", "pipeline", "velocity"): if a candidate term contains one of these tokens, multiply its score by 1.4 before the final sort.

No API change — `extractStrategicKeywords` stays the same shape.

## 4. Robust Apply Edit (already mostly there — harden it)

`src/lib/applySuggestion.ts`:
- Add an **aggressive fuzzy** fallback after the existing first-5/last-5 word fuzzy step:
  - `function squash(s) => s.toLowerCase().replace(/[^a-z0-9]/g, "")` — strip all spaces/punctuation/symbols.
  - Walk slots; if `squash(slot.value).includes(squash(from))`, replace whole slot with `to`. Reason `"fuzzy"`.
- The "Apply Edit" button label is already wired (`handleAccept` calls `applySuggestionToResume`); no change in `Tailor.tsx` beyond what's there. The accepted suggestion already vanishes from the active list and shows under the "Resolved" tab — keep as-is.
- Keep the manual-copy dialog as the last-resort fallback (rare with the new squash fallback).

## 5. Executive Word-style layout (preview = export)

This is the visible overhaul. Both screen and DOCX must look like a high-end Word template.

### 5a. `src/index.css` — `.resume-print` rewrite

- Header (`.r-header`):
  - Center, `h1` 22pt bold (was 24pt — tighter executive scale), `letter-spacing: 0`.
  - `.r-contact`: replace the `·` `::before` separator with a real **vertical pipe** `|`:
    ```css
    .resume-print .r-contact > * + *::before {
      content: "|";
      margin: 0 8px;
      color: #a1a1aa;
    }
    ```
  - Center contact line, 10pt, `#52525b`.
- Section headings (`h2`): keep small caps + bottom border, but switch color to neutral (`#1f2937` text, `#cbd5e1` border) so it reads like a Word template, not a webapp. Remove the blue.
- Role row (`.r-role-head`): keep `display: flex; justify-content: space-between` — already there. Add `flex-wrap: nowrap` and `min-width: 0` on `.r-role-left`, plus `flex-shrink: 0` and `text-align: right` on `.r-role-right`, so dates **never wrap** even on long titles. Use tabular-nums (already there).
- `.r-role-sub`: drop the blue color → `#3f3f46`, normal weight, 10.5pt. The current bright-blue subtitle reads "web app", not "Word".
- Bullets (`.resume-print ul`):
  - Replace the negative-positioned `::before` with a real **0.25in hanging indent** structure:
    ```css
    .resume-print ul { padding-left: 0.25in; margin: 3px 0 0; list-style: none; }
    .resume-print li { position: relative; padding-left: 0; text-indent: 0; margin: 0 0 3px; }
    .resume-print li::before {
      content: "•";
      position: absolute;
      left: -0.18in;
      top: 0;
      color: #18181b;
      font-weight: 400;
    }
    ```
  - Keeps text wrapping aligned under the first character (true hanging indent), matches Word's default round bullet.
- Skills (`.r-skills`): render as **pipe-separated, single line**. Add a CSS class but the join character lives in `ResumeDocument` (see 5c).

### 5b. `src/lib/exportDocx.ts` — match the new on-screen layout

- Contact line: change separator from `"  |  "` (two spaces) to a clean `" | "` (single spaces) so the centered line matches the preview. Already pipes — just tighten.
- Heading colors: change `sectionHeading` `color: "000000"` border (already black) and TextRun `color` → drop the implicit. Confirm no blue. Already neutral — no change required.
- Role row: `roleHeader` already uses a right-aligned tab stop — perfect. Verify `right` text uses `" • "` separator (already does). Keep.
- Bullets: bump numbering indent to `{ left: 360, hanging: 220 }` → change to **`{ left: 360, hanging: 360 }`** so the hanging indent is a clean 0.25in matching CSS.
- No font change — already Calibri 11pt.

### 5c. `src/components/ResumeDocument.tsx` — pipe-separated skills

- Skills section: render `resume.skills.join(" | ")` instead of `", "`. The `Editable` field still parses on commit by splitting on `,` OR `|`:
  ```ts
  v.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
  ```
- Header contact pipes are pure CSS (5a) — no JSX change needed.
- Role header markup is already left/right flex — no change beyond CSS.

### 5d. `src/pages/Tailor.tsx`

- The `<div>` wrapping `ResumeDocument` already uses `padding: 1in` and width 8.5in. No change.
- Update the score-sheet text in `MatchGrade` per §2.

---

## 6. Files touched

- `supabase/functions/tailor-resume/index.ts` — 105-char cap, autonomous-drop clause, "verb+keyword+metric" mandate.
- `supabase/functions/simplify-bullet/index.ts` — 105-char cap.
- `src/lib/sanitizeResume.ts` — `BULLET_LIMIT = 105`, `BULLET_WARN = 110`.
- `src/lib/jdAnalysis.ts` — extended BOILERPLATE, trigrams + score weighting, stricter `isNoise`, strategic-noun boost.
- `src/lib/applySuggestion.ts` — `squash` fallback for aggressive fuzzy match.
- `src/components/MatchGrade.tsx` — strip coaching actions; show "Resume optimized" / inbox pointer + Regenerate CTA.
- `src/components/ResumeDocument.tsx` — skills joined with ` | `, parser accepts `|` or `,`.
- `src/index.css` — pipe contact separator, neutral heading color, real 0.25in hanging-indent bullet, drop blue subtitle, tighten name to 22pt.
- `src/lib/exportDocx.ts` — bullet hanging indent → 360 DXA, contact pipe spacing tightened.

## Out of scope

- Changing the suggestion inbox shape (Apply Edit / Dismiss / Resolved tray) — already meets spec.
- Per-bullet trim button — already shipped; cap value just changes from 90 → 105.
- Storage / persistence changes.

## Acceptance

- AI returns bullets all ≤ 105 chars, every one carrying a strong verb + a strategic keyword + a quantified metric.
- `MatchGrade` shows zero generic coaching strings; at score ≥ 90 with no gaps it shows only "Resume optimized."
- Heatmap pills no longer surface "salary", "office", "remote", "miles", "stripe", "apply" or similar boilerplate.
- The on-screen preview shows: centered name + pipe-separated centered contact line, neutral grey section headings, left-aligned title/company with right-aligned dates on the same line, round-bullet 0.25in hanging-indent items, pipe-separated 1–2 line skills row.
- The exported `.docx` matches the preview: same fonts, same alignment, same hanging indent, same pipe separators.
- "Apply Edit" succeeds even when the AI's `original_text` differs from the resume by punctuation/spacing (squash fallback). The accepted item moves to "Resolved" and Match Grade refreshes immediately.

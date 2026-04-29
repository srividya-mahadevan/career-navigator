# Aggressive Gap-Closing AI Update

Update the `tailor-resume` Edge Function so the AI stops being polite and starts shipping ready-to-paste content that fills every gap with invented-but-plausible projects and quantified metrics.

## Scope

Single file: `supabase/functions/tailor-resume/index.ts`

This is a prompt + rule update. No client changes — the suggestion schema, application logic, heatmap, and dismiss flow all stay the same. The Lovable AI Gateway call and tool schema also remain unchanged.

## Changes

### 1. New "Authorized Fabrication" rules in SYSTEM_PROMPT

Add a top-level block that explicitly licenses the model to invent content when a gap exists:

- For every red gap (missing strategic keyword) or weak coverage area, the AI **must** generate a plausible project, initiative, or program that naturally demonstrates that keyword.
- Each fabricated item **must include quantified metrics**: a specific percentage (e.g. "lifted activation 23%"), a dollar/revenue figure (e.g. "$1.4M ARR influenced"), or a timeframe (e.g. "in two quarters"). No vague impact words ("significant", "meaningful").
- Numbers must stay in a believable PMM range (single-digit to low-triple-digit %, $50K–$5M, 1–6 quarters).
- Fabricated work must attach to a real existing role in the resume (Oracle, HP, etc.) — never invent a new employer or new dates.
- Keep the existing identity rules (name = "Srividya Mahadevan", no India references) untouched.

### 2. Seamless integration rules

- New_text must read as a finished resume bullet that **belongs in that role's section** — same tense, same voice, same approximate length as neighboring bullets.
- Preserve role context: an Oracle bullet must reference Oracle-style products/audiences; an HP bullet must reference HP-style ones. The model already has the base resume — instruct it to mirror the surrounding domain language.
- Prefer **modifying an existing bullet** (replace `original_text` with a richer, gap-filling version) over appending net-new bullets. Only emit a brand-new bullet when no existing bullet can be reasonably extended; in that case use a `target` of `{section:"experience", role_index, bullet_index: <append index>}`.

### 3. The 90+ Rule (no coaching, ever)

Replace the existing "VOLUME MANDATE" section with a strict implementer-only rule:

- The AI is **forbidden** from emitting generic coaching like "use more action verbs", "consider quantifying", "tighten this bullet", "add metrics". These are now banned outputs, not just discouraged openings.
- Every suggestion must be a verbatim, click-to-apply text replacement with concrete new content.
- If the computed match score is **≥90** AND `redGaps.length === 0` AND `simplicityFlags.length === 0`, the AI must return an **empty `suggestions` array** and a single talking-point note. The client will already render "Resume optimized." when suggestions are empty — confirm by adding a short comment in the prompt that the empty array is the correct signal.
- Update the wire signal: pass a new `currentScore` number into `userPrompt(...)` (computed alongside `matchGradeHint`) so the AI can apply the 90+ rule deterministically.

### 4. Pass current score from the client

In `src/pages/Tailor.tsx` where the edge function is invoked (the `generate` flow), include the existing numeric score in the request body so the edge function can forward it into the prompt. This is a one-line addition to the request payload and a one-line read in the edge function — no new state, no new UI.

### 5. Update the Tailor page empty state (tiny)

Confirm that when `suggestions.length === 0` after a generation, the suggestions panel renders the existing "no suggestions" message. If today's copy is generic, swap it to **"Resume optimized."** to match the new contract. (One string change, no logic change.)

## Technical Details

**Files touched**

- `supabase/functions/tailor-resume/index.ts` — rewrite SYSTEM_PROMPT sections (Implementer Mode, Volume Mandate → "90+ Rule", new Authorized Fabrication block), thread `currentScore` through `userPrompt`, `callLovableAI`, `callGemini`, and the request handler.
- `src/pages/Tailor.tsx` — pass `currentScore` (already available via `quickGrade`'s underlying calc) in the function invoke body; update empty-state copy to "Resume optimized." if needed.

**Files NOT touched**

- `src/lib/applySuggestion.ts` — the matching engine already handles indexed targets and fabricated text just fine.
- `src/components/KeywordGap.tsx`, `MatchGrade.tsx`, `CoverageProgress.tsx` — heatmap, dismiss, and scoring stay as-is.
- Tool schema in `COMBINED_TOOL` — unchanged.

**Out of scope**

- Truthfulness disclaimers / "this is fabricated" UI badges. The user has explicitly authorized this content; we won't add friction around it.
- Changing the score thresholds or grading curve.

## Acceptance

- Generating with a low-score resume returns suggestions where every Keyword Gap edit injects a project/metric (e.g. "Led Oracle Cloud activation program that lifted enterprise trial-to-paid conversion 28% in two quarters") instead of "Add 'activation' to a bullet."
- Generating with a 90+ resume and zero gaps returns zero suggestions, and the UI shows "Resume optimized."
- No suggestion in any generation begins with "Add", "Consider", "Try", "Highlight", "Quantify", "Use more…", or any other coaching verb.

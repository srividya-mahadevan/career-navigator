## Goal

Layer four behavioral fixes onto the existing 3-pane "Calm Executive" Tailor workspace: stop suggestions from auto-resolving on load, remove suggestion caps, turn the AI into a true "Implementer" with a one-click Apply, feed AI only Smart-Filtered keywords, and let the user dismiss noisy keywords with a live re-grade.

## 1. Fix auto-resolve & remove caps

**Problem:** `autoResolvedIds` (Tailor.tsx ~286–295) runs `isAutoResolved(s, resume)` immediately after generation. Because the AI's tailored `resume` already contains the `new_text`, every fresh suggestion matches as "auto-resolved" and skips Pending. Also, the "Top actions" list and AI volume have hard caps.

**Changes:**
- `src/pages/Tailor.tsx`
  - Add a `manuallyTouched: Set<string>` state. A suggestion is only eligible for auto-resolve if its target sentence was edited *after* generation (track via a baseline snapshot of the resume taken in `generate()`).
  - Replace `autoResolvedIds` logic: compare against `baselineResume` (snapshot at generation time), not the current `resume`. If the new_text already exists in the baseline, it is NOT auto-resolved — it stays Pending.
  - Audit every action button (Apply / Dismiss / Undo / Apply Edit) and confirm `onClick={() => handler(s)}` form (never `onClick={handler(s)}`). Current bindings at lines 707–722 already use the arrow form; verify after refactor.
- `src/components/MatchGrade.tsx`
  - Remove `actions.slice(0, 3)` cap (line 79). Render every action the engine produces.
- `supabase/functions/tailor-resume/index.ts`
  - Remove `red_gaps.slice(0, 15)` and `simplicity_flags.slice(0, 15)` caps (lines 422–423). Pass full arrays.
  - Strengthen system prompt: "Return one suggestion for EVERY red gap and EVERY simplicity flag provided. Do not cap the count."

## 2. AI as Implementer (verbatim replacement + Apply Edit)

**Changes:**
- `supabase/functions/tailor-resume/index.ts`
  - Tighten the tool schema: `original_text` MUST be an exact substring of base resume; `new_text` MUST be the final, ready-to-paste sentence (no advice, no "consider…", no placeholder brackets).
  - Add prompt guardrails: reject any suggestion whose `new_text` reads as advice (starts with "Add", "Consider", "Highlight", "Try"). Phrasing must be PMM-tone, past-tense, ≤25 words, quantified where possible.
- `src/pages/Tailor.tsx` — `handleAccept`
  - Already calls `applySuggestionToResume`; rename the inbox button label from **Apply** to **Apply Edit**, keep behavior: replace `original_text` → `edited[s.id] ?? s.new_text` in the structured resume, then mark `decisions[s.id] = "accepted"` so the row moves to the Resolved tray automatically.
  - If `applySuggestionToResume` returns no change (target not found), surface a toast and leave the row Pending instead of silently resolving.

## 3. Smart-Filter synchronization (no boilerplate keywords)

**Problem:** `MatchGrade`, `KeywordGap`, `CoverageProgress` all call `compareToResume(jobDescription, …)` which runs `extractTopKeywords` directly on raw JD text — pulling in noise like "stripe", "office", "salary".

**Changes:**
- `src/lib/jdAnalysis.ts`
  - Add a curated `BOILERPLATE` blocklist (company perks, comp, logistics, legal): `office, salary, equity, benefits, pto, remote, hybrid, onsite, eeo, visa, sponsorship, compensation, bonus, insurance, 401k, healthcare, vacation, holiday, lunch, snacks, etc.` Plus a list of common payment-vendor / company nouns the user flagged (e.g., `stripe`, when used as a brand outside the candidate's domain — guarded by JD context).
  - Extend `STOPWORDS` with these and filter inside `extractTopKeywords`.
  - Add a new export `extractStrategicKeywords(jd)` that returns the Smart-Filter output (n-grams + nouns + strategic terms minus boilerplate). Make `compareToResume` use this internally so all three scorecards share one filtered source.
- `src/pages/Tailor.tsx` — `generate()`
  - Replace the `compareToResume(job.description, …)` call (line 160) with the strategic version, so `red_gaps` sent to the edge function are pre-filtered.
- `supabase/functions/tailor-resume/index.ts`
  - The edge function's "Top 3 Actions to hit A+" prompt section currently has access to the raw JD; restrict it to only the `red_gaps` + `simplicity_flags` arrays. Update the prompt to say: "You may ONLY reference terms present in the provided red_gaps array. Do NOT mine the JD for additional terms."

## 4. Dismiss Keyword override (live re-grade)

**Changes:**
- `src/pages/Tailor.tsx`
  - Add new state: `const [ignoredKeywords, setIgnoredKeywords] = useState<Set<string>>(new Set())`.
  - Persist per-job in `localStorage` key `ignored-kw:<job_id>` so dismissals survive a re-generate.
  - Pass `ignoredKeywords` and `onDismiss` / `onRestore` down to `KeywordGap`, `MatchGrade`, `CoverageProgress`.
- `src/lib/jdAnalysis.ts`
  - `compareToResume(jd, resume, limit, ignored?: Set<string>)` filters out ignored terms BEFORE computing length/denominator, so coverage = present / (total − ignored).
- `src/components/KeywordGap.tsx`
  - Render a small `×` button on every pill (present, partial, missing). Click → `onDismiss(term)`. Already-ignored terms render in a collapsed "Ignored (n)" row with a "Restore" affordance.
- `src/components/MatchGrade.tsx` & `src/components/CoverageProgress.tsx`
  - Accept `ignoredKeywords` prop, forward to `compareToResume`. Grade and bars recompute via `useMemo` automatically.
- Add a tiny inline note under each scorecard: "n keyword(s) ignored — affecting score." with a "Reset" link.

## Files touched

- `src/pages/Tailor.tsx` — state for ignored keywords + baseline snapshot, button label, prop wiring
- `src/lib/jdAnalysis.ts` — boilerplate blocklist, `extractStrategicKeywords`, `ignored` parameter
- `src/lib/applySuggestion.ts` — return `{ changed: boolean, resume }` so we can detect no-op applies
- `src/components/KeywordGap.tsx` — dismiss/restore UI, ignored prop
- `src/components/MatchGrade.tsx` — remove slice cap, accept ignored prop
- `src/components/CoverageProgress.tsx` — accept ignored prop
- `supabase/functions/tailor-resume/index.ts` — remove caps, tighten Implementer prompt, restrict to filtered keywords

## Out of scope

- No changes to the visual design system (Calm Executive tokens stay).
- No new pages or routes.
- No DB schema changes.

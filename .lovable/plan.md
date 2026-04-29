## Goal

Make "Apply Edit" reliable by replacing fragile exact-string matching with normalized + fuzzy matching, an AI-supplied index path, and a graceful manual-copy fallback modal.

## Changes

### 1. `src/lib/applySuggestion.ts` — robust replacement engine

Rewrite `applySuggestionToResume` to try locations in this order and return a richer result:

```text
{ changed: boolean, resume: TailoredResume, reason: "exact" | "normalized" | "fuzzy" | "indexed" | "appended" | "not_found" }
```

Helpers:
- `normalize(s)` — strip bullet glyphs (`• ◦ ▪ – — - *`), collapse all whitespace/newlines to single spaces, trim, lowercase.
- `firstNWords(s, n)` / `lastNWords(s, n)` — for fuzzy anchor.
- `walkResumeStrings(resume, visit)` — central iterator yielding `{ path, value, set(newValue) }` for summary, every skill, every experience bullet, and every extras item (skip header/dates/role titles to avoid mis-edits).

Match strategy per suggestion:
1. **Indexed target** (new): if suggestion provides `target` (see §3), set `resumeData[section][index] = newText` directly.
2. **Exact substring** on raw value (current behavior).
3. **Normalized substring**: when a value's normalized form contains the normalized `original_text`, locate the corresponding raw slice via a normalized→raw offset map and replace it. For whole-bullet matches (the common case), replace the entire bullet string with `new_text`.
4. **Fuzzy fallback**: build `head = firstNWords(originalNormalized, 5)` and `tail = lastNWords(originalNormalized, 5)`. Pick the value whose normalized form contains both `head` and `tail` (head before tail). Replace that whole value with `new_text`.
5. **Section-aware append** (only when no anchor was provided): keep existing behavior (skills push, summary append, first-role bullet push).
6. Otherwise return `{ changed: false, reason: "not_found" }`.

Update `isAutoResolved` to use the same normalizer so trivial whitespace changes don't accidentally mark items resolved.

### 2. Tailor page — graceful fallback modal

In `src/pages/Tailor.tsx` around the existing `applySuggestionToResume(...)` call (line ~399):

- Replace the `toast.error("Couldn't locate the original sentence …")` with opening a new dialog.
- Add state: `const [manualCopy, setManualCopy] = useState<{ open: boolean; suggestion: Suggestion | null; text: string }>(...)`.
- Render a `<Dialog>` (existing `@/components/ui/dialog`) titled **"Could not auto-apply"** with body **"Copy this text to paste manually:"**, a read-only textarea showing `new_text`, and a primary **Copy** button using `navigator.clipboard.writeText(...)` plus a sonner success toast. The suggestion stays in `pending` so the user can act on it.
- On successful apply (any reason other than `not_found`), keep current accepted/resolved flow.

### 3. Edge function — emit index targets

In `supabase/functions/tailor-resume/index.ts`:

- Extend the `suggestions` schema (both `COMBINED_TOOL` and the Gemini `responseSchema`) with an optional `target` object:
  ```text
  target: { section: "summary" | "skills" | "experience" | "extras",
            role_index?: number,    // for experience
            bullet_index?: number,  // for experience bullets
            item_index?: number,    // for skills / extras items
            extras_index?: number } // which extras section
  ```
- Update `SYSTEM_PROMPT` to instruct the model to return `target` whenever `original_text` corresponds to a discrete array item (bullet, skill, extras item) so the client can apply by index without string search. `original_text` remains required as a fallback.
- Mirror the `Suggestion` TS interface and propagate `target` through to the response payload.

Add `target?: { ... }` to `Suggestion` in `src/lib/types.ts`.

### 4. Tests / verification

- Manual: trigger an "Apply" on a suggestion whose `original_text` differs from the live bullet only by a leading "• " or trailing whitespace — should now succeed via the normalized path.
- Manual: edit a bullet to scramble middle words but keep first/last 5 — Apply should succeed via fuzzy.
- Manual: rewrite the bullet entirely → modal opens with copyable text; suggestion stays pending.

## Out of scope

- No changes to scoring, keyword dismissal, suggestion filtering, or the 3-pane layout.
- No design-token or styling changes beyond using existing `Dialog` + `Button` primitives.

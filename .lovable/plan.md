## Production polish: PIN lock, smart tailoring, exports, insights, branding

### 1. PIN lock screen (gates everything)

- New `src/components/PinGate.tsx`: full-screen 4-digit PIN UI. Default PIN `1234` (constant; no env needed).
- Wrap `<App />` in `src/main.tsx` so the gate runs **before** `QueryClientProvider`/`BrowserRouter`. While locked, none of the route components mount → no Supabase calls fire.
- Persist `localStorage["pmm.unlocked"] = "1"` on success. Add a small "Lock" button in the sidebar footer to clear it.

### 2. SPA fallback

- Add `vercel.json` at the repo root:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
  ```

### 3. Smart tailoring (instructions + simplicity audit)

- **DB migration**: `ALTER TABLE tailored_resumes ADD COLUMN live_instructions text;`
- **Tailor.tsx**:
  - Add a `<Textarea>` "Specific Instructions for this Version" above AI Suggestions, placeholder "e.g. Focus on RAG experience".
  - Pass `instructions` in the `supabase.functions.invoke("tailor-resume", { body: { job_id, instructions } })` call.
  - Save into `live_instructions` on `Save`.
  - Render a **Simplicity Audit** card: scans final resume bullets; flags any sentence > 25 words or containing jargon list (`synergy, leverage, stakeholder alignment, holistic, ideate, unlock, paradigm, robust, seamless, mission-critical, …`). Also surfaces % of bullets starting with a strong verb.
- **Edge function `tailor-resume`**: accept `instructions`, inject a `USER PRIORITY CONSTRAINT` block at the top of the user prompt + add a system rule: "Sentences ≤25 words; outcome-led; no jargon (synergy/leverage/holistic/etc.); strong past-tense verbs."

### 4. Job feed — date filter + GTA enforcement

- `JobFeed.tsx` already has Date Posted dropdown + Newest/Oldest sort — keep as-is, just verify wiring.
- `supabase/functions/scan-jobs/index.ts` already enforces: Remote → accept across NA; Hybrid/On-site → only if location matches GTA tokens. Extend the GTA token list to include `north york, scarborough, etobicoke, vaughan, markham, brampton` (still treats "GTA" / "Toronto" / "Mississauga" as required tokens per spec). Re-derive scope after filtering (already done).

### 5. Executive export overhaul

- **PDF (browser print)**: rewrite `@media print` block in `src/index.css` to:
  - Single column, 1-inch margins (`@page { size: Letter; margin: 1in; }`).
  - Body font: `Inter, "Helvetica Neue", Arial, sans-serif` (with serif fallback option `Source Serif Pro, Georgia` controlled by a class on `.resume-print`).
  - Hide everything except `.resume-print` when printing.
  - Strip any "Lovable" / footer / chrome.
- **DOCX (`src/lib/exportDocx.ts`)**: keep the current docx-js approach but:
  - Define real **paragraph styles** with IDs `Heading1`, `Heading2`, `Normal` so Word's Styles pane shows them.
  - Apply `heading: HeadingLevel.HEADING_1` to section titles instead of manual bold runs.
  - 1" page margins (`1440` DXA on all sides).
  - Single column, no tables-as-layout, no author metadata mentioning Lovable (set `creator: "PMM Career Agent"`, `description: ""`).
- **index.html**: replace `<title>`, meta description, author, og tags with neutral PMM Career Agent copy. Remove Lovable og image.

### 6. Strategic insights (post-tailoring cards)

In `Tailor.tsx`, after a successful generate, render two new cards below the workspace:

- **Keyword Gap Heatmap**: tokenize JD (lowercase, drop stopwords, keep n-grams 1–2), compare against resume text, render top ~25 keywords as colored pills — green (present), amber (partial/synonym), red (missing). Pure client-side, no extra AI call.
- **Interview Cheat Sheet**: a second tool call (or extend `return_tailored` schema) returning `{ pitch_30s: string, behavioral_questions: string[3] }`. Render as a compact card with copy buttons.

Schema extension on `return_tailored`:
```ts
talking_points: {
  pitch_30s: string,
  behavioral_questions: string[]   // exactly 3
}
```

### 7. Branding

- Generate a minimalist circular "IQ" mark at `public/favicon.png` (transparent PNG, 512×512) and link from `index.html`:
  ```html
  <link rel="icon" type="image/png" href="/favicon.png" />
  ```
- Update sidebar logo text from "JobTailor" to "PMM Career Agent".

### Files touched

- New: `src/components/PinGate.tsx`, `src/components/SimplicityAudit.tsx`, `src/components/KeywordGap.tsx`, `src/components/InterviewCheatSheet.tsx`, `vercel.json`, `public/favicon.png`
- Edited: `src/main.tsx`, `src/App.tsx`, `src/components/AppLayout.tsx`, `src/pages/Tailor.tsx`, `src/pages/JobFeed.tsx` (verify only), `src/lib/exportDocx.ts`, `src/index.css`, `index.html`, `supabase/functions/tailor-resume/index.ts`, `supabase/functions/scan-jobs/index.ts`
- Migration: add `live_instructions text` to `tailored_resumes`

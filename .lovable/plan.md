# One-Page ATS Resume: Structured Output + Tight Print Layout

## Goal

Make the tailored resume reliably fit on a single US Letter page at 11.5pt, with a clean executive layout (single-line contact header, flex-aligned title vs. dates, comma-separated skills), and give the user a live page-fit indicator before they export.

## 1. AI returns structured JSON (edge function)

Update `supabase/functions/tailor-resume/index.ts` so that, in addition to the existing per-suggestion edits, it also returns a fully structured tailored resume.

New tool schema (single tool call returning both):

```ts
{
  suggestions: Suggestion[],            // unchanged - drives the accept/reject UI
  resume: {
    header: {
      name: string,
      title?: string,                   // e.g. "Senior Product Marketing Leader"
      location?: string,
      email?: string,
      phone?: string,
      linkedin?: string,
      website?: string,
    },
    summary?: string,                   // 2-3 lines max
    experience: Array<{
      title: string,
      company: string,
      location?: string,
      start: string,                    // "Jan 2022"
      end: string,                      // "Present" or "Mar 2024"
      bullets: string[],
    }>,
    education: Array<{ degree: string, school: string, year?: string, location?: string }>,
    skills: string[],                   // flat list, comma-rendered
    extras?: Array<{ heading: string, items: string[] }>,  // certs, awards, etc.
  }
}
```

System prompt additions (verbatim user instruction):

> To ensure the output fits on a single page with larger typography, condense the Experience section. Limit older roles to 2-3 bullets and recent roles to 4-5 high-impact bullets. Frame any independent or freelance work strictly as a personal, professional narrative, avoiding 'agency' or 'consultancy' language to keep the messaging tight and executive-focused.

Plus:
- Summary ≤ 3 lines.
- Skills ≤ 18 items, sorted by relevance to the job.
- Bullets start with a strong verb, ≤ ~140 chars.
- Most-recent role first; older roles auto-trimmed to 2 bullets.

Both Lovable AI and the Gemini fallback get the same schema (Gemini path uses `responseSchema`).

## 2. Persist the structured resume

Add `tailored_json jsonb` to `tailored_resumes` (migration). On Save, write both `tailored_text` (existing, preserved for backward compat) and `tailored_json`.

## 3. Tailor page rewrite of the preview (`src/pages/Tailor.tsx`)

- Keep the existing suggestion cards (left/right columns) unchanged.
- Replace the `<pre>` Final Preview with a new `<ResumeDocument resume={...} />` component that renders semantic HTML inside a `.resume-print` container.
- The component is what prints; it's also what the page-fit badge measures.
- Add a "Page-fit" badge in the Final Preview card header:
  - Green `Fits 1 page ✓` when content height ≤ printable area.
  - Red `Overflows by ~N lines` otherwise (computed from `scrollHeight` vs. one-page pixel height at preview scale).
- Overlay a dashed red horizontal line on the preview at the 1-page mark, with a small `Page 2 →` label if content overflows. Implemented as an absolutely-positioned divider inside a relatively-positioned wrapper around `<ResumeDocument />`.

## 4. New `ResumeDocument` component (`src/components/ResumeDocument.tsx`)

Semantic structure:

```text
<article class="resume-print">
  <header class="r-header">
    <h1>{name}</h1>
    {title && <div class="r-title">{title}</div>}
    <div class="r-contact">
      <span>{location}</span>
      <span>{email}</span>
      <span>{phone}</span>
      <a>{linkedin}</a>
    </div>           // separators rendered via ::after "•"
  </header>

  {summary && <section><h2>Summary</h2><p>{summary}</p></section>}

  <section>
    <h2>Experience</h2>
    {experience.map(role => (
      <div class="r-role">
        <div class="r-role-head">
          <div class="r-role-left"><strong>{title}</strong>, {company}</div>
          <div class="r-role-right">{start} – {end}{location && ` • ${location}`}</div>
        </div>
        <ul>{bullets.map(b => <li>{b}</li>)}</ul>
      </div>
    ))}
  </section>

  <section><h2>Education</h2>...</section>
  <section><h2>Skills</h2><p class="r-skills">{skills.join(", ")}</p></section>
  {extras…}
</article>
```

## 5. Print & screen CSS (`src/index.css`)

Replace the current `@media print` block. Apply the same typographic rules on screen inside `.resume-print` so the preview is WYSIWYG.

```css
@page { size: letter; margin: 0.35in; }

.resume-print {
  font-family: "Calibri", "Arial", "Helvetica", sans-serif;
  font-size: 11.5pt;
  line-height: 1.15;
  color: #000;
  background: #fff;
}

.resume-print h1 { font-size: 24pt; font-weight: 700; margin: 0; letter-spacing: -0.01em; }
.resume-print .r-title { font-size: 12pt; margin-top: 2px; }
.resume-print .r-contact {
  display: flex; flex-wrap: wrap; gap: 0 10px;
  font-size: 10.5pt; margin-top: 4px;
}
.resume-print .r-contact > * + *::before { content: "• "; margin-right: 6px; color: #000; }

.resume-print h2 {
  font-size: 13pt; font-weight: 700; text-transform: uppercase;
  border-bottom: 1px solid #000;
  margin: 8px 0 4px; padding-bottom: 1px; letter-spacing: 0.02em;
}

.resume-print .r-role { margin-bottom: 6px; }
.resume-print .r-role-head { display: flex; justify-content: space-between; gap: 12px; }
.resume-print .r-role-left { font-weight: 600; }
.resume-print .r-role-right { white-space: nowrap; font-size: 11pt; }

.resume-print ul { margin: 2px 0 0; padding-left: 16px; list-style: disc; }
.resume-print li { margin: 0 0 2px; }

.resume-print .r-skills { margin: 0; }

@media print {
  body * { visibility: hidden; }
  .resume-print, .resume-print * { visibility: visible; }
  .resume-print { position: absolute; inset: 0; padding: 0; }
  .page-break-indicator, .page-fit-badge { display: none !important; }
}
```

## 6. Page-break overlay & live badge

In `Tailor.tsx`, wrap the document:

```tsx
<div ref={wrapRef} className="relative bg-white shadow-sm">
  <ResumeDocument ref={docRef} resume={resume} />
  {/* dashed line at 1 page */}
  <div className="page-break-indicator" style={{ top: pageHeightPx }} />
</div>
```

- `pageHeightPx` = (11in − 2 × 0.35in) × 96 = ~998px (computed once).
- A small `useLayoutEffect` measures `docRef.current.scrollHeight` after every render of `resume`/edits and computes `overflowLines = Math.ceil((scrollHeight - pageHeightPx) / lineHeightPx)`.
- Badge in Final Preview header: `Fits 1 page ✓` (green) or `Overflows by ~N lines` (red).
- The dashed line is `border-top: 2px dashed #dc2626;` with an absolutely-positioned `Page 2 →` label that only shows when `overflowLines > 0`.

## 7. Backward compatibility

- If the edge function's structured `resume` is missing (older saved versions / failures), fall back to rendering `finalResume` inside a `<pre>` with the same `.resume-print` container so print still works.
- Saved versions list keeps showing `tailored_text`; if `tailored_json` exists on a saved row, allow expanding it into the structured view.

## Technical Details

Files touched:
- `supabase/functions/tailor-resume/index.ts` — extend tool schema, update prompts, return `{ suggestions, resume }`.
- `src/lib/types.ts` — add `TailoredResume` type.
- `src/components/ResumeDocument.tsx` — new.
- `src/pages/Tailor.tsx` — use structured resume in preview; add page-break overlay + badge; keep suggestion UI as-is.
- `src/index.css` — replace print block with the rules above; mirror on screen via `.resume-print`.
- New migration: `alter table tailored_resumes add column tailored_json jsonb;`

Out of scope: changing the Master Resume editor (still plain text in `settings.base_resume`).

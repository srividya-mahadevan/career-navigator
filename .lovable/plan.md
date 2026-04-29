## Goal

Restructure `Tailor.tsx` from a long vertical scroll of 6+ cards into a calm, executive-grade **three-pane workspace** that keeps the job, the live resume, and the scorecard visible at all times. Other pages and the sidebar shell stay intact; only their visual tokens are gently refined for consistency.

---

## 1. Visual language: "Calm Executive"

A small, focused token refresh in `src/index.css` and `tailwind.config.ts` — no rewrite of components.

- **Canvas**: warm off-white `#FAF9F6` (HSL `40 25% 97%`) replacing pure white. Cards stay `#FFFFFF` so they float gently.
- **Ink**: deepen foreground to graphite `215 30% 12%`; mute body text further to `215 12% 42%`.
- **Accent**: shift primary from bright royal blue to a calmer ink blue `218 70% 32%` with a `218 60% 96%` soft tint. Keep semantic green/amber/red for status only.
- **Borders**: `215 20% 92%` → `215 18% 90%` and reduce default card border to a single 1px hairline.
- **Radius**: bump `--radius` from `0.5rem` to `0.75rem` for a softer, more editorial feel.
- **Type**: load **Fraunces** (display, optical-size 600) for h1/h2 and **Inter** (already shipped) for body. One serif accent on section titles is what carries the "executive editorial" feel.
- **Density**: a global `--space-unit` scale (4/8/12/16/24/32/48) and convert the page padding from `p-8` to a max-width `1440px` centered shell with `px-10`.

All token edits — no design-system overhaul, no new component library.

## 2. Tailor.tsx three-pane workspace

Replace the current single scrolling stack with a fixed-height workspace (`h-[calc(100vh-4rem)]`) and three resizable columns powered by the existing `@/components/ui/resizable`.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Sticky header: breadcrumb · job title · Save · PDF · DOCX · Regenerate     │
├──────────────────┬───────────────────────────────────┬──────────────────────┤
│ LEFT 28%         │ CENTER 44%                        │ RIGHT 28%            │
│                  │                                   │                      │
│ • Job summary    │  Live Resume Preview              │ Match Grade (A-F)    │
│   (collapsible   │  (existing ResumeDocument,        │ + score number       │
│    description)  │   ATS toggle in toolbar above)    │                      │
│                  │                                   │ Coverage Progress    │
│ • Lens / instr.  │  ── divider ──                    │ (3 thin bars)        │
│   textarea       │                                   │                      │
│                  │  Page-fit indicator stays bottom- │ Keyword Heatmap      │
│ • AI Suggestions │  right of the document, as today. │ (compact pills)      │
│   Inbox          │                                   │                      │
│   - Critical (n) │                                   │ Simplicity Audit     │
│   - Strategic(n) │                                   │ (collapsed by        │
│   - Refinement   │                                   │  default, badge      │
│   - Resolved     │                                   │  shows issue count)  │
└──────────────────┴───────────────────────────────────┴──────────────────────┘
```

Behaviour notes:
- All three panes scroll independently; the page itself does not scroll.
- The center pane is always visible — the resume is the hero.
- Each side pane uses a quiet **section header** (Fraunces, small caps) + thin divider, no nested card chrome. This removes the "card inside card" look.
- The resizable handles let the user widen the resume preview when polishing or widen the inbox when triaging suggestions.
- Below 1280px, the right pane collapses into a slide-out panel toggled from the header (button: "Score & Coverage"). Below 1024px, the layout falls back to the existing tabbed stack so mobile/tablet still work.

## 3. Suggestion Inbox (left pane)

The current accept/reject card UI is preserved internally, but framed as an **inbox**:
- A small filter bar at the top: `All · Critical · Strategic · Refinement · Resolved`. One click filters the list — no separate sections that double-render.
- Each suggestion becomes a tighter row (single line section/type, two-line diff, footer with Apply / Reject). No bordered card-in-card; just hairline dividers between rows.
- A persistent header strip shows `n pending · n resolved` with a quiet "Mark all reviewed" link.

## 4. Header refinement

- Breadcrumb stays.
- Title typesets in Fraunces 28pt to anchor the page editorially.
- The export buttons (`Save / PDF / DOCX / Regenerate`) collapse into a compact action group: a single primary "Regenerate" pill and a `…` overflow menu for Save / PDF / DOCX. Reduces the noisy button row.

## 5. Other pages

- `JobFeed.tsx`, `Settings.tsx`, `TailorIndex.tsx`, `AppLayout.tsx`: **no structural change**. They will simply inherit the new tokens (background, fonts, border, radius). I'll spot-check each to make sure nothing relies on a hardcoded `#fff` or removed token.

## 6. Files touched

| File | Change |
| --- | --- |
| `src/index.css` | new token values, Fraunces import, `.resume-print` colors retuned to new accent |
| `tailwind.config.ts` | add `fontFamily.serif` (Fraunces) and `fontFamily.sans` (Inter), keep token names |
| `src/pages/Tailor.tsx` | full structural rewrite into three resizable panes, section components extracted inline |
| `src/components/ResumeDocument.tsx` | minor: ATS toggle moves from page header into a tiny toolbar above the document inside the center pane |
| Spot fixes | `JobFeed.tsx` / `Settings.tsx` only if a hardcoded color breaks visually |

No new dependencies (`react-resizable-panels` already powers `@/components/ui/resizable`). No backend, schema, or edge-function changes. No new routes.

---

## Acceptance check

1. Open a tailored job → see three columns, no page scroll, resume centered.
2. Drag the divider — left pane widens, center pane reflows; preference persists in localStorage.
3. Accept a suggestion → it instantly disappears from the Inbox and the Match Grade in the right pane recomputes without any layout shift.
4. Resize browser to 1100px wide → right pane collapses into a slide-out; resume still fills available width.
5. Visit Job Feed and Settings → same warm canvas, same Fraunces section headers, no broken cards.

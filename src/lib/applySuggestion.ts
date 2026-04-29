import type { Suggestion, TailoredResume } from "./types";

/** Returns the full text of the resume (used for "is this still present?" checks). */
export function resumeFullText(r: TailoredResume): string {
  const parts: string[] = [];
  if (r.summary) parts.push(r.summary);
  parts.push(r.skills.join(" "));
  r.experience.forEach((e) => {
    parts.push(e.title, e.company, ...e.bullets);
  });
  r.education.forEach((e) => parts.push(e.degree, e.school));
  r.extras?.forEach((x) => parts.push(x.heading, ...x.items));
  return parts.join("\n");
}

/**
 * Replace the first occurrence of `from` with `to` inside the resume's
 * structured fields. Returns { changed, resume }. `changed` is false when
 * the anchor text could not be located AND no safe append target exists.
 */
export function applySuggestionToResume(
  resume: TailoredResume,
  s: Suggestion,
  newText: string,
): { changed: boolean; resume: TailoredResume } {
  const from = (s.original_text ?? "").trim();
  const to = (newText ?? "").trim();
  const next: TailoredResume = JSON.parse(JSON.stringify(resume));

  if (!to) return { changed: false, resume: next };

  if (!from) {
    // No anchor — append intelligently
    if (/skill/i.test(s.section)) {
      if (!next.skills.some((k) => k.toLowerCase() === to.toLowerCase())) {
        next.skills.push(to);
        return { changed: true, resume: next };
      }
      return { changed: false, resume: next };
    }
    if (/summary/i.test(s.section)) {
      next.summary = (next.summary ? next.summary + " " : "") + to;
      return { changed: true, resume: next };
    }
    if (next.experience[0]) {
      next.experience[0].bullets.push(to);
      return { changed: true, resume: next };
    }
    return { changed: false, resume: next };
  }

  // Try summary
  if (next.summary && next.summary.includes(from)) {
    next.summary = next.summary.replace(from, to);
    return { changed: true, resume: next };
  }
  // Skills
  for (let i = 0; i < next.skills.length; i++) {
    if (next.skills[i] === from) {
      next.skills[i] = to;
      return { changed: true, resume: next };
    }
  }
  // Experience bullets
  for (const role of next.experience) {
    for (let i = 0; i < role.bullets.length; i++) {
      if (role.bullets[i].includes(from)) {
        role.bullets[i] = role.bullets[i].replace(from, to);
        return { changed: true, resume: next };
      }
    }
  }
  // Extras
  if (next.extras) {
    for (const ex of next.extras) {
      for (let i = 0; i < ex.items.length; i++) {
        if (ex.items[i].includes(from)) {
          ex.items[i] = ex.items[i].replace(from, to);
          return { changed: true, resume: next };
        }
      }
    }
  }
  // Anchor not found — caller decides whether to fall back. Do NOT silently mutate.
  return { changed: false, resume: next };
}

/** True when the suggestion's original_text no longer appears in the resume. */
export function isAutoResolved(s: Suggestion, resume: TailoredResume): boolean {
  const from = (s.original_text ?? "").trim();
  if (!from) return false;
  return !resumeFullText(resume).includes(from);
}

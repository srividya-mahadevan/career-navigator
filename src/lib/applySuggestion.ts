import type { Suggestion, TailoredResume } from "./types";

/* ---------------- normalization helpers ---------------- */

/** Strip bullet glyphs, collapse whitespace, lowercase. */
export function normalize(s: string): string {
  return (s ?? "")
    .replace(/[•◦▪●○■*]/g, " ")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function words(s: string): string[] {
  return normalize(s).split(" ").filter(Boolean);
}
function firstNWords(s: string, n: number): string {
  return words(s).slice(0, n).join(" ");
}
function lastNWords(s: string, n: number): string {
  const w = words(s);
  return w.slice(Math.max(0, w.length - n)).join(" ");
}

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

/* ---------------- iterator over editable string slots ---------------- */

type Slot = {
  value: string;
  set: (next: string) => void;
};

function walkSlots(resume: TailoredResume, visit: (slot: Slot) => boolean | void): boolean {
  // summary
  if (resume.summary != null) {
    const stop = visit({ value: resume.summary, set: (n) => (resume.summary = n) });
    if (stop) return true;
  }
  // skills
  for (let i = 0; i < resume.skills.length; i++) {
    const idx = i;
    const stop = visit({ value: resume.skills[idx], set: (n) => (resume.skills[idx] = n) });
    if (stop) return true;
  }
  // experience bullets
  for (let r = 0; r < resume.experience.length; r++) {
    const role = resume.experience[r];
    for (let b = 0; b < role.bullets.length; b++) {
      const bi = b;
      const stop = visit({ value: role.bullets[bi], set: (n) => (role.bullets[bi] = n) });
      if (stop) return true;
    }
  }
  // extras
  if (resume.extras) {
    for (let e = 0; e < resume.extras.length; e++) {
      const ex = resume.extras[e];
      for (let i = 0; i < ex.items.length; i++) {
        const ii = i;
        const stop = visit({ value: ex.items[ii], set: (n) => (ex.items[ii] = n) });
        if (stop) return true;
      }
    }
  }
  return false;
}

/* ---------------- targeted apply via AI-supplied indices ---------------- */

function applyByTarget(resume: TailoredResume, s: Suggestion, to: string): boolean {
  const t = s.target;
  if (!t || !t.section) return false;
  const sec = t.section;
  if (sec === "summary") {
    resume.summary = to;
    return true;
  }
  if (sec === "skills") {
    if (typeof t.item_index === "number" && resume.skills[t.item_index] != null) {
      resume.skills[t.item_index] = to;
      return true;
    }
    return false;
  }
  if (sec === "experience") {
    const ri = t.role_index ?? 0;
    const role = resume.experience[ri];
    if (!role) return false;
    if (typeof t.bullet_index === "number" && role.bullets[t.bullet_index] != null) {
      role.bullets[t.bullet_index] = to;
      return true;
    }
    return false;
  }
  if (sec === "extras") {
    const ei = t.extras_index ?? 0;
    const ex = resume.extras?.[ei];
    if (!ex) return false;
    if (typeof t.item_index === "number" && ex.items[t.item_index] != null) {
      ex.items[t.item_index] = to;
      return true;
    }
    return false;
  }
  return false;
}

/* ---------------- main entry ---------------- */

export type ApplyReason =
  | "indexed"
  | "exact"
  | "normalized"
  | "fuzzy"
  | "appended"
  | "not_found";

export function applySuggestionToResume(
  resume: TailoredResume,
  s: Suggestion,
  newText: string,
): { changed: boolean; resume: TailoredResume; reason: ApplyReason } {
  const from = (s.original_text ?? "").trim();
  const to = (newText ?? "").trim();
  const action = s.action ?? "replace";
  const next: TailoredResume = JSON.parse(JSON.stringify(resume));

  // 0a) Explicit removal: splice out a bullet/skill/extras item by target index.
  if (action === "remove") {
    const t = s.target;
    if (t?.section === "experience" && typeof t.role_index === "number" && typeof t.bullet_index === "number") {
      const role = next.experience[t.role_index];
      if (role && role.bullets[t.bullet_index] != null) {
        role.bullets.splice(t.bullet_index, 1);
        return { changed: true, resume: next, reason: "indexed" };
      }
    }
    if (t?.section === "skills" && typeof t.item_index === "number" && next.skills[t.item_index] != null) {
      next.skills.splice(t.item_index, 1);
      return { changed: true, resume: next, reason: "indexed" };
    }
    if (t?.section === "extras" && typeof t.extras_index === "number" && typeof t.item_index === "number") {
      const ex = next.extras?.[t.extras_index];
      if (ex && ex.items[t.item_index] != null) {
        ex.items.splice(t.item_index, 1);
        return { changed: true, resume: next, reason: "indexed" };
      }
    }
    // Fallback: remove by exact bullet match.
    if (from) {
      let removed = false;
      next.experience.forEach((r) => {
        const idx = r.bullets.findIndex((b) => normalize(b) === normalize(from));
        if (!removed && idx !== -1) {
          r.bullets.splice(idx, 1);
          removed = true;
        }
      });
      if (removed) return { changed: true, resume: next, reason: "exact" };
    }
    return { changed: false, resume: next, reason: "not_found" };
  }

  // 0b) Explicit append: push a brand-new bullet to the targeted role.
  if (action === "append" && to) {
    const t = s.target;
    const ri = t?.role_index ?? 0;
    if (next.experience[ri]) {
      next.experience[ri].bullets.push(to);
      return { changed: true, resume: next, reason: "appended" };
    }
  }

  if (!to) return { changed: false, resume: next, reason: "not_found" };

  // 1) Indexed target wins.
  if (applyByTarget(next, s, to)) {
    return { changed: true, resume: next, reason: "indexed" };
  }

  // 2) No anchor → section-aware append (preserve previous behavior).
  if (!from) {
    if (/skill/i.test(s.section)) {
      if (!next.skills.some((k) => k.toLowerCase() === to.toLowerCase())) {
        next.skills.push(to);
        return { changed: true, resume: next, reason: "appended" };
      }
      return { changed: false, resume: next, reason: "not_found" };
    }
    if (/summary/i.test(s.section)) {
      next.summary = (next.summary ? next.summary + " " : "") + to;
      return { changed: true, resume: next, reason: "appended" };
    }
    if (next.experience[0]) {
      next.experience[0].bullets.push(to);
      return { changed: true, resume: next, reason: "appended" };
    }
    return { changed: false, resume: next, reason: "not_found" };
  }

  // 3) Exact substring.
  let hit: { reason: ApplyReason } | null = null;
  walkSlots(next, (slot) => {
    if (slot.value.includes(from)) {
      slot.set(slot.value.replace(from, to));
      hit = { reason: "exact" };
      return true;
    }
  });
  if (hit) return { changed: true, resume: next, reason: hit.reason };

  // 4) Normalized substring → replace whole slot value.
  const fromNorm = normalize(from);
  if (fromNorm) {
    walkSlots(next, (slot) => {
      if (normalize(slot.value).includes(fromNorm)) {
        slot.set(to);
        hit = { reason: "normalized" };
        return true;
      }
    });
    if (hit) return { changed: true, resume: next, reason: hit.reason };
  }

  // 5) Fuzzy: first-5 + last-5 words must both appear (head before tail).
  const head = firstNWords(from, 5);
  const tail = lastNWords(from, 5);
  if (head && tail) {
    walkSlots(next, (slot) => {
      const n = normalize(slot.value);
      const hi = n.indexOf(head);
      if (hi === -1) return;
      const ti = n.indexOf(tail, hi + head.length - 1);
      if (ti === -1) return;
      slot.set(to);
      hit = { reason: "fuzzy" };
      return true;
    });
    if (hit) return { changed: true, resume: next, reason: hit.reason };
  }

  // 6) Aggressive squash fallback: strip everything but [a-z0-9] and substring-match.
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const fromSquash = squash(from);
  if (fromSquash.length >= 8) {
    walkSlots(next, (slot) => {
      if (squash(slot.value).includes(fromSquash)) {
        slot.set(to);
        hit = { reason: "fuzzy" };
        return true;
      }
    });
    if (hit) return { changed: true, resume: next, reason: hit.reason };
  }

  return { changed: false, resume: next, reason: "not_found" };
}

/** True when the suggestion's original_text no longer appears in the resume. */
export function isAutoResolved(s: Suggestion, resume: TailoredResume): boolean {
  const from = (s.original_text ?? "").trim();
  if (!from) return false;
  return !normalize(resumeFullText(resume)).includes(normalize(from));
}

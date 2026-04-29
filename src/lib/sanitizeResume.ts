import type { TailoredResume } from "./types";

export const FULL_NAME = "Srividya Mahadevan";

// Strip India + major Indian cities/states from any free-text field.
export const INDIA_TERMS = /\b(india|indian|bengaluru|bangalore|mumbai|new\s*delhi|delhi|hyderabad|chennai|kolkata|pune|gurgaon|gurugram|noida|ahmedabad|jaipur|kerala|karnataka|tamil\s*nadu|maharashtra|telangana|andhra\s*pradesh|west\s*bengal|uttar\s*pradesh|punjab|gujarat|rajasthan)\b/gi;

export function hasIndiaReferences(text: string): boolean {
  if (!text) return false;
  // .test on a /g regex is stateful — reset after use.
  INDIA_TERMS.lastIndex = 0;
  const result = INDIA_TERMS.test(text);
  INDIA_TERMS.lastIndex = 0;
  return result;
}

/** Sanitize a free-text master resume: scrub India terms and force the candidate name on the first line. */
export function sanitizeBaseResume(text: string): string {
  if (!text) return text;
  const lines = text.split("\n");
  // Replace the first non-empty line with FULL_NAME
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim()) {
      lines[i] = FULL_NAME;
      break;
    }
  }
  let out = lines.join("\n").replace(INDIA_TERMS, "");
  out = out
    .replace(/\(\s*[,•|\-]?\s*\)/g, "")
    .replace(/[ \t]*,[ \t]*,+/g, ", ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n");
  return out;
}

function clean(text: string | undefined): string | undefined {
  if (!text) return text;
  let out = text.replace(INDIA_TERMS, "");
  // Tidy: collapse leftover punctuation/whitespace artifacts like ", ,"  " ,"  "()"
  out = out
    .replace(/\(\s*[,•|\-]?\s*\)/g, "")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/^\s*[,•|]\s*/, "")
    .replace(/\s*[,•|]\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return out;
}

function cleanRequired(text: string): string {
  return clean(text) ?? "";
}

/** Bullet caps: most-recent role 4, second 3, all older 2. */
function bulletCapForIndex(i: number): number {
  if (i === 0) return 4;
  if (i === 1) return 3;
  return 2;
}

/** Truncate summary to ~40 words. */
function trimSummary(s: string | undefined): string | undefined {
  const c = clean(s);
  if (!c) return c;
  const words = c.split(/\s+/);
  if (words.length <= 40) return c;
  return words.slice(0, 40).join(" ").replace(/[,;:.\-]+$/, "") + ".";
}

/** If more than 4 roles remain, fold roles 4..n into a Previous Experience extras item. */
function rollupOlderRoles(
  experience: TailoredResume["experience"],
  extras: TailoredResume["extras"],
): { experience: TailoredResume["experience"]; extras: TailoredResume["extras"] } {
  if (experience.length <= 4) return { experience, extras };
  const kept = experience.slice(0, 4);
  const tail = experience.slice(4);
  const summaryLine = tail
    .map((r) => `${r.title}, ${r.company} (${r.start}${r.end ? "–" + r.end : ""})`)
    .join(" • ");
  const nextExtras = (extras ?? []).filter((e) => e.heading.toLowerCase() !== "previous experience");
  nextExtras.push({ heading: "Previous Experience", items: [summaryLine] });
  return { experience: kept, extras: nextExtras };
}

export function sanitizeResume(r: TailoredResume): TailoredResume {
  const experienceCleaned = r.experience.map((e, i) => ({
    ...e,
    title: cleanRequired(e.title),
    company: cleanRequired(e.company),
    location: clean(e.location) || undefined,
    bullets: e.bullets
      .map((b) => cleanRequired(b))
      .filter(Boolean)
      .slice(0, bulletCapForIndex(i)),
  }));
  const { experience, extras: rolledExtras } = rollupOlderRoles(experienceCleaned, r.extras);
  const extrasClean = rolledExtras?.map((ex) => ({
    heading: cleanRequired(ex.heading),
    items: ex.items.map((i) => cleanRequired(i)).filter(Boolean),
  }));

  return {
    ...r,
    header: {
      ...r.header,
      name: FULL_NAME,
      title: clean(r.header.title),
      location: clean(r.header.location) || undefined,
      email: r.header.email,
      phone: r.header.phone,
      linkedin: r.header.linkedin,
      website: r.header.website,
    },
    summary: trimSummary(r.summary),
    experience,
    education: r.education.map((ed) => ({
      ...ed,
      degree: cleanRequired(ed.degree),
      school: cleanRequired(ed.school),
      location: clean(ed.location) || undefined,
      year: clean(ed.year),
    })),
    skills: r.skills.map((s) => cleanRequired(s)).filter(Boolean).slice(0, 18),
    extras: extrasClean,
  };
}

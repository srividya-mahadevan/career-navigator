import type { TailoredResume } from "./types";

export const FULL_NAME = "Srividya Mahadevan";

// Strip India + major Indian cities/states from any free-text field.
const INDIA_TERMS = /\b(india|indian|bengaluru|bangalore|mumbai|new\s*delhi|delhi|hyderabad|chennai|kolkata|pune|gurgaon|gurugram|noida|ahmedabad|jaipur|kerala|karnataka|tamil\s*nadu|maharashtra|telangana|andhra\s*pradesh|west\s*bengal|uttar\s*pradesh|punjab|gujarat|rajasthan)\b/gi;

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

export function sanitizeResume(r: TailoredResume): TailoredResume {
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
    summary: clean(r.summary),
    experience: r.experience.map((e) => ({
      ...e,
      title: cleanRequired(e.title),
      company: cleanRequired(e.company),
      location: clean(e.location) || undefined,
      bullets: e.bullets.map((b) => cleanRequired(b)).filter(Boolean),
    })),
    education: r.education.map((ed) => ({
      ...ed,
      degree: cleanRequired(ed.degree),
      school: cleanRequired(ed.school),
      location: clean(ed.location) || undefined,
      year: clean(ed.year),
    })),
    skills: r.skills.map((s) => cleanRequired(s)).filter(Boolean),
    extras: r.extras?.map((ex) => ({
      heading: cleanRequired(ex.heading),
      items: ex.items.map((i) => cleanRequired(i)).filter(Boolean),
    })),
  };
}

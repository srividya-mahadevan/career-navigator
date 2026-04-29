import type { TailoredResume } from "./types";

export const STOPWORDS = new Set([
  "the","a","an","and","or","but","if","then","of","to","in","on","at","by","for","with","without",
  "is","are","was","were","be","been","being","have","has","had","do","does","did","will","would",
  "should","can","could","may","might","this","that","these","those","you","your","we","our","they",
  "their","i","me","my","as","from","into","over","under","about","across","per","via","not","no",
  "than","such","also","more","most","other","including","includes","include","ability",
  "experience","experienced","work","working","role","team","teams","etc","using","use","used",
  "new","strong","ideal","candidate","candidates","required","preferred","plus",
  "responsibilities","qualifications","what","who","why","how","its","it","year","years",
  "skills","skill","job","position","candidate","you'll","you’ll","will","must",
]);

/**
 * Boilerplate / non-strategic terms that pollute keyword extraction:
 * comp & benefits, logistics, legal, generic company-life words, and
 * common payment-vendor / brand nouns that are rarely the actual hiring signal.
 */
export const BOILERPLATE = new Set([
  // comp & benefits
  "salary","compensation","bonus","equity","stock","options","benefits","perks","insurance",
  "healthcare","health","dental","vision","401k","pto","vacation","holiday","holidays","leave",
  "parental","maternity","paternity","usd","cad","range","hour","hourly","month","year",
  "full","time","part","contract","permanent","temporary",
  // logistics / location
  "office","onsite","on-site","remote","hybrid","relocation","relocate","commute","commuting",
  "travel","timezone","time-zone","miles","mile",
  // legal / hr
  "eeo","equal","opportunity","employer","diversity","inclusion","visa","sponsorship","sponsor",
  "background","check","authorization","authorized","citizen","citizenship","eligible","eligibility",
  "position","posting","requisition","req",
  // generic company-life
  "lunch","snacks","coffee","gym","wellness","culture","fun","family","mission","vision",
  "values","values-driven","passionate","passion","love","amazing","awesome","exciting","journey",
  "growth","grow","scale","scaling","fast-paced","fast","paced","startup","unicorn",
  // common brand / vendor names that show up as JD noise
  "stripe","slack","notion","figma","jira","confluence","github","gitlab","zoom","gmail",
  "google","microsoft","apple","amazon","meta","linkedin",
  // job-posting filler
  "apply","application","applicant","resume","cv","cover","letter","interview","hire","hiring",
  "join","joining","build","building","help","helping","make","making","create","creating",
  "looking","seeking","want","wanted","need","needs","loves",
]);

/** Strategic-noun allowlist — terms that should be boosted when present in a candidate phrase. */
const STRATEGIC_NOUNS = new Set([
  "gtm","pricing","lifecycle","rag","llm","saas","b2b","enablement","analytics",
  "experimentation","positioning","messaging","segmentation","retention","activation",
  "monetization","pipeline","velocity","onboarding","adoption","churn","attribution",
  "personas","roadmap","launch","launches",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+./\- ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function extractTopKeywords(jd: string, limit = 25): { term: string; count: number }[] {
  const tokens = tokenize(jd);
  const freq = new Map<string, number>();
  const bump = (term: string, weight: number) => {
    freq.set(term, (freq.get(term) ?? 0) + weight);
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.length < 3 || STOPWORDS.has(t) || /^\d+$/.test(t)) continue;
    bump(t, 1);
    const t2 = tokens[i + 1];
    if (t2 && t2.length >= 3 && !STOPWORDS.has(t2) && !/^\d+$/.test(t2)) {
      bump(`${t} ${t2}`, 1.5);
      const t3 = tokens[i + 2];
      if (t3 && t3.length >= 3 && !STOPWORDS.has(t3) && !/^\d+$/.test(t3)) {
        bump(`${t} ${t2} ${t3}`, 2);
      }
    }
  }
  return [...freq.entries()]
    .map(([term, count]) => {
      const parts = term.split(" ");
      const boost = parts.some((p) => STRATEGIC_NOUNS.has(p)) ? 1.4 : 1;
      return { term, count: count * boost };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export type GapStatus = "present" | "partial" | "missing";
export interface KeywordHit { term: string; count: number; status: GapStatus }

export function resumeText(resume: TailoredResume): string {
  return [
    resume.summary ?? "",
    resume.skills.join(" "),
    ...resume.experience.flatMap((r) => [r.title, r.company, ...r.bullets]),
  ].join(" ").toLowerCase();
}

function isNoise(term: string): boolean {
  // Drop a phrase if ANY token is a stopword/boilerplate (stricter than before).
  const parts = term.split(" ");
  return parts.some((p) => STOPWORDS.has(p) || BOILERPLATE.has(p));
}

/**
 * Smart-Filter: strategic keywords from the JD with boilerplate removed.
 * Use this everywhere instead of raw extractTopKeywords for scoring/AI input.
 */
export function extractStrategicKeywords(jd: string, limit = 25): { term: string; count: number }[] {
  return extractTopKeywords(jd, limit * 3) // overfetch then filter
    .filter(({ term }) => !isNoise(term))
    .slice(0, limit);
}

export function compareToResume(
  jd: string,
  resume: TailoredResume,
  limit = 25,
  ignored?: Set<string>,
): KeywordHit[] {
  const txt = resumeText(resume);
  const ig = ignored ?? new Set<string>();
  return extractStrategicKeywords(jd, limit)
    .filter(({ term }) => !ig.has(term.toLowerCase()))
    .map(({ term, count }) => {
      const present = txt.includes(term);
      const partial = !present && term.split(" ").every((w) => txt.includes(w));
      return { term, count, status: present ? "present" : partial ? "partial" : "missing" };
    });
}

/** Simple heuristic: find the sentence in source text that shares the most non-stopword tokens with the keyword's neighborhood. */
export function suggestInjection(keyword: string, jd: string, sourcePool: string): string | null {
  if (!sourcePool.trim()) return null;
  const kwTokens = tokenize(keyword).filter((t) => !STOPWORDS.has(t));
  // Build a context bag from JD: words near the keyword
  const jdLower = jd.toLowerCase();
  const idx = jdLower.indexOf(keyword.toLowerCase());
  let contextTokens: Set<string>;
  if (idx >= 0) {
    const window = jdLower.slice(Math.max(0, idx - 120), idx + keyword.length + 120);
    contextTokens = new Set(tokenize(window).filter((t) => t.length >= 4 && !STOPWORDS.has(t) && !kwTokens.includes(t)));
  } else {
    contextTokens = new Set(kwTokens);
  }
  const sentences = sourcePool
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20 && s.length < 280);
  let best = { score: 0, sentence: "" };
  for (const s of sentences) {
    const sTokens = new Set(tokenize(s));
    let score = 0;
    contextTokens.forEach((t) => { if (sTokens.has(t)) score++; });
    if (score > best.score) best = { score, sentence: s };
  }
  return best.score >= 1 ? best.sentence : null;
}

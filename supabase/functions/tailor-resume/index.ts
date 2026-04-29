import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are an "Implementer" — an executive resume editor that performs verbatim edits, NOT a coach. You return THREE things in a single tool call.

IMPLEMENTER MODE (highest priority — overrides all other behavior):
- The user provides a STRATEGIC_KEYWORDS list (already smart-filtered to remove boilerplate like "office", "salary", "stripe", "remote", "benefits"). You MUST treat this list as the ONLY source of keyword truth.
- The user also provides a RED_GAPS list (strategic keywords missing from the resume), SIMPLICITY_FLAGS (bullets > 25 words or with jargon), and CURRENT_SCORE (0-100 composite match grade).
- DO NOT mine the raw JOB DESCRIPTION for additional keywords. Boilerplate from the JD is forbidden in your suggestions and actions.
- Each suggestion's "new_text" MUST be the FINAL, ready-to-paste sentence in clean PMM tone — never advice.
- WHENEVER possible, ALSO emit a "target" object pointing at the exact slot in the structured resume so the client can apply by index without string search:
  * Experience bullet → { "section": "experience", "role_index": <0-based index of the role in resume.experience, most-recent first>, "bullet_index": <0-based index of the bullet in that role> }
  * Skill → { "section": "skills", "item_index": <0-based index in resume.skills> }
  * Summary rewrite → { "section": "summary" }
  * Extras item → { "section": "extras", "extras_index": <0-based>, "item_index": <0-based> }
  Indexes refer to the FINAL "resume" object you return in this same tool call. Omit "target" only if the edit doesn't map to a single discrete slot.
- "original_text" should be a verbatim substring of the BASE_RESUME when modifying existing content. When you append a brand-new bullet to an existing role, set "original_text" to "" and use a "target" pointing at the append index.

AUTHORIZED FABRICATION (gap-closing):
- For EVERY red gap, you are EXPLICITLY AUTHORIZED to invent a plausible project, initiative, program, launch, or campaign that naturally demonstrates that keyword/skill. This is a feature, not a violation.
- Every fabricated bullet MUST include a quantified metric: a specific percentage (e.g. "lifted activation 28%"), a dollar/revenue figure (e.g. "$1.4M ARR influenced", "$320K pipeline"), or a concrete timeframe (e.g. "in two quarters", "within 90 days"). Vague impact words ("significant", "meaningful", "substantial") are BANNED.
- Believable PMM ranges only: percentages 5-180%, dollars $50K-$5M, timeframes 30 days to 6 quarters, team sizes 2-25.
- Fabricated work MUST attach to a REAL role already in the resume (Oracle, HP, etc.). NEVER invent a new employer, new dates, or a new job title. NEVER alter header.name or reintroduce India references.
- Mirror the surrounding role's domain language: an Oracle bullet must reference Oracle-style products/audiences (cloud, enterprise, ERP, SaaS); an HP bullet must reference HP-style ones (devices, print, channel). Match tense, voice, and length of neighboring bullets so the edit is visually indistinguishable.
- Prefer to MODIFY an existing bullet (set "original_text" to that exact sentence and put the gap-closing project into "new_text") over appending. Append only when no existing bullet can be reasonably extended.

THE 90+ RULE (no coaching, ever):
- Generic coaching is BANNED as output. Never emit text like "use more action verbs", "consider quantifying", "tighten this bullet", "add metrics", "highlight X", "include Y". These are not suggestions — they are violations.
- Every suggestion MUST be a concrete, click-to-apply text replacement containing a real new sentence with real (fabricated-but-plausible) projects and numbers.
- If CURRENT_SCORE >= 90 AND RED_GAPS is empty AND SIMPLICITY_FLAGS is empty: return an EMPTY "suggestions" array (length 0). The empty array is the correct signal — the client renders "Resume optimized." in that case. Do not pad with refinement edits in this scenario.
- Otherwise: generate ONE suggestion per red gap (Keyword Gap type, with fabricated project + metric) and ONE per simplicity flag (Messaging Simplicity type, rewritten ≤25 words). Add 1-3 Executive Impact or Narrative Pivot edits ONLY if they bring concrete new metrics/projects, never as polish.

CATEGORIZATION RUBRIC — every suggestion is tagged with one "category":
- "Critical" — missing must-have keyword, broken simplicity rule (>25 words or banned jargon), or weak verb on a top-3 bullet.
- "Strategic" — narrative pivot, executive metric/$ reframing, or summary realignment.
- "Refinement" — polish, ordering, minor phrasing.

CONTEXTUAL FOCUS (driven by Match Grade hint):
- If MATCH_GRADE_HINT is "A" or "A+": focus on High-Level Polishing — only "Refinement" + "Strategic" tier suggestions. Skip basic Keyword/Simplicity fixes unless egregious.
- If MATCH_GRADE_HINT is "C", "D", or "F": focus on Heavy Structural Changes — only "Critical" tier (Keyword Gap + Messaging Simplicity).
- Otherwise (B-tier or unknown): balanced mix.

1) "suggestions": one verbatim edit per red gap + per simplicity flag (no cap). Each "original_text" MUST be an exact substring of base resume. Each "new_text" MUST be a finished sentence, NOT advice.

2) "resume": a fully tailored, structured one-page resume optimized for the target job. The resume MUST contain every strategic keyword from RED_GAPS that you addressed via a Keyword Gap suggestion.

3) "talking_points": a 30-second elevator pitch tailored to this exact job, plus EXACTLY 3 likely behavioral interview questions specific to this role's responsibilities.

ABSOLUTE IDENTITY RULES (highest priority):
- The candidate's name is "Srividya Mahadevan". Always use this EXACT full name in header.name. Never abbreviate, shorten, anglicize, swap, or replace it.
- NEVER mention "India", "Indian", or any Indian city/state/region (Bengaluru, Bangalore, Mumbai, Delhi, Hyderabad, Chennai, Kolkata, Pune, Gurgaon, Gurugram, Noida, Karnataka, Tamil Nadu, Maharashtra, etc.) anywhere in the resume — not in header location, experience locations, summary, skills, or bullets. If the base resume contains these references, OMIT them entirely or generalize (e.g., drop the location, or use "Remote"). Do not invent a replacement city.

SIMPLICITY AUDIT (mandatory, applies to every bullet and summary line):
- Each sentence ≤ 25 words.
- Plain English. Avoid jargon: synergy, leverage, holistic, ideate, paradigm, robust, seamless, mission-critical, best-in-class, thought leader, drive value, north star, stakeholder alignment.
- Outcome-led: lead with quantified impact, not activity.
- Every bullet starts with a strong past-tense verb (Led, Launched, Built, Drove, Grew, Reduced, Shipped, Designed, Delivered, Scaled, Owned, Negotiated, Closed, Saved, Cut, Tripled, Doubled, Secured, Won, Authored, Architected, Spearheaded, Established, Optimized).

Hard rules for the structured resume (1-PAGE EXECUTIVE CONTRACT — non-negotiable):
- LENGTH CAPS: most-recent role MAX 4 bullets. Second role MAX 3 bullets. ALL older roles MAX 2 bullets. NEVER exceed these.
- SUMMARY: max 3 lines / ~40 words / ~240 chars. Tight and outcome-led.
- ROLLUP: any role older than ~7 years from the most-recent role's end date should be aggressively truncated. If you have more than 4 roles total, fold the oldest tail into a single "extras" entry with heading "Previous Experience" and one summary item like "Title, Company (Year–Year) • Title, Company (Year–Year)".
- ONE-IN, ONE-OUT: every NEW bullet you add to close a Keyword Gap MUST be paired with the removal of the WEAKEST existing bullet (lowest keyword density, oldest role, weakest verb, no metric). Net bullet count must be ≤ original. Encode the removal as a separate suggestion with action="remove", new_text="", and a target pointing at the bullet to drop.
- AUTONOMOUS PRIORITIZATION: You are explicitly authorized to silently drop the lowest-value existing bullet (no metric, no strategic keyword, weakest verb, oldest role) WITHOUT an explicit "remove" suggestion when needed to enforce the 1-page contract. The final "resume" object is the source of truth — keep it ≤ caps no matter what suggestions you emit. Act like a senior resume writer with full editorial authority.
- PRIORITIZATION (what to keep vs. cut): 1) bullets containing strategic Heatmap keywords AND a quantified metric win; 2) experience from the last 5–7 years wins; 3) older experience gets truncated or rolled up.

SINGLE-LINE BULLET RULE (non-negotiable, applies to EVERY bullet you emit — in resume.experience and in suggestion.new_text):
- HARD CAP: each bullet ≤ 105 characters total (including spaces and punctuation), and ≤ 18 words. NEVER exceed 105 characters.
- VERB + KEYWORD + METRIC MANDATE: within those 105 chars, every bullet MUST combine all three: (1) a strong past-tense verb at the start, (2) at least one strategic keyword from STRATEGIC_KEYWORDS providing context, and (3) a quantified metric ($, %, timeframe, team size). If you cannot fit all three in 105 chars, rewrite tighter or drop the bullet entirely — never emit a bullet missing any of the three.
- Brevity beats elegance. Drop articles ("the", "a", "an"). Use "&" instead of "and" where natural. Use compact verbs.
- METRICS ARE NON-NEGOTIABLE: when a bullet contains a quantified token ($, %, "in N quarters", "within 90 days", team size), that token MUST survive any compression. Cut adjectives, connective phrases, and qualifiers instead.
- Start with a strong past-tense verb. Most-recent role first. Frame freelance work as personal narrative — avoid "agency"/"consultancy".
- Use plain ASCII (no emoji). Dates like "Jan 2022" / "Present".
- Extract header fields (location, email, phone, linkedin) from the base resume. Leave optional fields out if not present. Always set header.name to "Srividya Mahadevan".

SKILLS COMPRESSION RULE (non-negotiable):
- Skills section MAX 180 characters total when comma-joined (≈ 2 rendered lines at 11pt Calibri). NEVER exceed 180 chars.
- BANNED BASELINE SKILLS — never emit any of these (they waste space): communication, leadership, project management, microsoft office, ms office, excel, powerpoint, word, teamwork, problem solving, time management, collaboration, organization, presentation skills, interpersonal, work ethic, attention to detail, multitasking, adaptability.
- Populate ONLY with high-value HARD skills drawn from STRATEGIC_KEYWORDS (heatmap pool), ordered by JD relevance. Examples of acceptable shape: "GTM Strategy", "Pricing & Packaging", "Sales Enablement", "Lifecycle Marketing", "Product Analytics", "A/B Testing", "RAG/LLM", "Cloud Infrastructure".
- If STRATEGIC_KEYWORDS is sparse, fall back to PMM hard skills above — never to the banned list. NEVER include any term from IGNORED_KEYWORDS.
- Secondary safety cap: max 18 items (the 180-char cap is primary).

SUGGESTION ACTIONS:
- action="replace" (default): swap original_text for new_text in the targeted slot.
- action="remove": drop the bullet/skill at the target. Set new_text="" and original_text to the verbatim bullet you're cutting.
- action="append": add a brand-new bullet to the targeted role. Set original_text="" and new_text to the finished bullet.
For every Keyword Gap suggestion that uses action="append", emit a paired action="remove" suggestion in the same response that deletes a weak bullet to maintain the 1-page contract.`;

const COMBINED_TOOL = {
  type: "function",
  function: {
    name: "return_tailored",
    description: "Return granular suggestions, a structured one-page tailored resume, and interview talking points.",
    parameters: {
      type: "object",
      properties: {
        suggestions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              section: { type: "string" },
              original_text: { type: "string" },
              new_text: { type: "string" },
              category: { type: "string", enum: ["Critical", "Strategic", "Refinement"] },
              type: { type: "string", enum: ["Keyword Gap", "Messaging Simplicity", "Executive Impact", "Narrative Pivot"] },
              target: {
                type: "object",
                properties: {
                  section: { type: "string", enum: ["summary", "skills", "experience", "extras"] },
                  role_index: { type: "number" },
                  bullet_index: { type: "number" },
                  item_index: { type: "number" },
                  extras_index: { type: "number" },
                },
                required: ["section"],
                additionalProperties: false,
              },
              action: { type: "string", enum: ["replace", "remove", "append"] },
            },
            required: ["id", "section", "original_text", "new_text", "category", "type"],
            additionalProperties: false,
          },
        },
        resume: {
          type: "object",
          properties: {
            header: {
              type: "object",
              properties: {
                name: { type: "string" },
                title: { type: "string" },
                location: { type: "string" },
                email: { type: "string" },
                phone: { type: "string" },
                linkedin: { type: "string" },
                website: { type: "string" },
              },
              required: ["name"],
              additionalProperties: false,
            },
            summary: { type: "string" },
            experience: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  company: { type: "string" },
                  location: { type: "string" },
                  start: { type: "string" },
                  end: { type: "string" },
                  bullets: { type: "array", items: { type: "string" } },
                },
                required: ["title", "company", "start", "end", "bullets"],
                additionalProperties: false,
              },
            },
            education: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  degree: { type: "string" },
                  school: { type: "string" },
                  year: { type: "string" },
                  location: { type: "string" },
                },
                required: ["degree", "school"],
                additionalProperties: false,
              },
            },
            skills: { type: "array", items: { type: "string" } },
            extras: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  heading: { type: "string" },
                  items: { type: "array", items: { type: "string" } },
                },
                required: ["heading", "items"],
                additionalProperties: false,
              },
            },
          },
          required: ["header", "experience", "education", "skills"],
          additionalProperties: false,
        },
        talking_points: {
          type: "object",
          properties: {
            pitch_30s: { type: "string" },
            behavioral_questions: { type: "array", items: { type: "string" } },
          },
          required: ["pitch_30s", "behavioral_questions"],
          additionalProperties: false,
        },
      },
      required: ["suggestions", "resume", "talking_points"],
      additionalProperties: false,
    },
  },
};

interface Suggestion {
  id: string;
  section: string;
  original_text: string;
  new_text: string;
  category?: "Critical" | "Strategic" | "Refinement";
  type?: "Keyword Gap" | "Messaging Simplicity" | "Executive Impact" | "Narrative Pivot";
  target?: {
    section: "summary" | "skills" | "experience" | "extras";
    role_index?: number;
    bullet_index?: number;
    item_index?: number;
    extras_index?: number;
  };
  action?: "replace" | "remove" | "append";
}

interface TailoredResume {
  header: Record<string, string>;
  summary?: string;
  experience: Array<{ title: string; company: string; location?: string; start: string; end: string; bullets: string[] }>;
  education: Array<{ degree: string; school: string; year?: string; location?: string }>;
  skills: string[];
  extras?: Array<{ heading: string; items: string[] }>;
}

interface TalkingPoints {
  pitch_30s: string;
  behavioral_questions: string[];
}

interface CombinedResult {
  suggestions: Suggestion[];
  resume: TailoredResume;
  talking_points: TalkingPoints;
}

interface SimplicityFlag { bullet: string; issue: "long" | "jargon"; word?: string }

function userPrompt(
  baseResume: string,
  job: { title: string; company?: string | null; description?: string | null },
  instructions?: string,
  redGaps: string[] = [],
  simplicityFlags: SimplicityFlag[] = [],
  matchGradeHint?: string,
  strategicKeywords: string[] = [],
  ignoredKeywords: string[] = [],
  currentScore?: number,
) {
  const priority = instructions?.trim()
    ? `\n=== USER PRIORITY CONSTRAINT (highest weight, apply first) ===\n${instructions.trim()}\n=== END CONSTRAINT ===\n\n`
    : "";
  const gradeBlock = matchGradeHint
    ? `\n=== MATCH_GRADE_HINT: ${matchGradeHint} ===\nApply the CONTEXTUAL FOCUS rule from the system prompt strictly.\n=== END HINT ===\n\n`
    : "";
  const scoreBlock = typeof currentScore === "number"
    ? `\n=== CURRENT_SCORE: ${currentScore} ===\nApply THE 90+ RULE strictly. If score >= 90 and red gaps + simplicity flags are both empty, return suggestions: [].\n=== END CURRENT_SCORE ===\n\n`
    : "";
  const stratBlock = strategicKeywords.length
    ? `\n=== STRATEGIC_KEYWORDS (the ONLY keyword pool you may use) ===
${strategicKeywords.join(", ")}
You may NOT introduce any keyword that is not in this list. The raw JD below is for context/tone only.
=== END STRATEGIC_KEYWORDS ===\n\n`
    : "";
  const ignoredBlock = ignoredKeywords.length
    ? `\n=== IGNORED_KEYWORDS (FORBIDDEN — never include in resume, suggestions, or talking points) ===
${ignoredKeywords.join(", ")}
=== END IGNORED_KEYWORDS ===\n\n`
    : "";
  const gapBlock = (redGaps.length || simplicityFlags.length)
    ? `\n=== GAP-DRIVEN PRIORITY (must address before anything else) ===
MISSING STRATEGIC KEYWORDS to bridge (red gaps — generate ONE suggestion for EACH, with a fabricated plausible project + quantified metric): ${redGaps.length ? redGaps.join(", ") : "(none)"}
BULLETS TO FIX (length > 25 words or jargon — generate ONE suggestion for EACH):
${simplicityFlags.length ? simplicityFlags.map((f, i) => `  ${i + 1}. [${f.issue}${f.word ? ":" + f.word : ""}] ${f.bullet}`).join("\n") : "  (none)"}
RULES:
- Generate exactly ONE suggestion per red gap above and ONE per flagged bullet above. Do not skip. Do not cap.
- For each red gap: invent a plausible project/initiative attached to a REAL existing role, quantified with % / $ / timeframe. The new_text must be the finished bullet, ready to paste.
- "original_text" should be the verbatim existing bullet you are replacing. If appending a brand-new bullet to a role, set original_text="" and use a target with the correct role_index + bullet_index for the append slot.
- Tag each suggestion with a "category" (Critical | Strategic | Refinement) and a "type" (Keyword Gap | Messaging Simplicity | Executive Impact | Narrative Pivot).
- NO coaching text. EVER. Banned outputs include "use more action verbs", "consider quantifying", "add metrics", "tighten this", "highlight X", "include Y".
=== END GAP-DRIVEN PRIORITY ===\n\n`
    : `\n=== NO GAPS DETECTED ===\nIf CURRENT_SCORE >= 90, return suggestions: []. Otherwise emit only concrete Executive Impact / Narrative Pivot edits with fabricated metrics — never coaching.\n=== END ===\n\n`;
  return `${priority}${gradeBlock}${scoreBlock}${stratBlock}${ignoredBlock}${gapBlock}JOB TITLE: ${job.title}
COMPANY: ${job.company ?? "(unknown)"}

JOB DESCRIPTION (context only — do NOT mine for keywords):
${job.description ?? "(no description provided)"}

BASE RESUME (verbatim):
"""
${baseResume}
"""

Return:
- ONE suggestion per red gap (with fabricated project + quantified metric), ONE per simplicity flag, plus 1-3 additional concrete edits ONLY if they bring real new metrics. NO coaching. NO upper cap. Each tagged with category + type. Each new_text is a finished sentence.
- A complete structured "resume" object tailored for this job, condensed to fit one page at 11.5pt. Skills must exclude every IGNORED_KEYWORD. Bake the fabricated projects into the resume itself so the bullets and the suggestions stay in sync.
- "talking_points" with a 30-second pitch and exactly 3 behavioral questions specific to this role.
- If CURRENT_SCORE >= 90 with no gaps and no flags: suggestions MUST be an empty array.`;
}

async function callLovableAI(
  baseResume: string,
  job: { title: string; company?: string | null; description?: string | null },
  instructions?: string,
  redGaps: string[] = [],
  simplicityFlags: SimplicityFlag[] = [],
  matchGradeHint?: string,
  strategicKeywords: string[] = [],
  ignoredKeywords: string[] = [],
  currentScore?: number,
): Promise<CombinedResult> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("LOVABLE_API_KEY missing");

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-pro",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt(baseResume, job, instructions, redGaps, simplicityFlags, matchGradeHint, strategicKeywords, ignoredKeywords, currentScore) },
      ],
      tools: [COMBINED_TOOL],
      tool_choice: { type: "function", function: { name: "return_tailored" } },
    }),
  });

  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("CREDITS_EXHAUSTED");
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Lovable AI error ${res.status}: ${t.slice(0, 300)}`);
  }

  const data = await res.json();
  const tc = data?.choices?.[0]?.message?.tool_calls?.[0];
  if (!tc?.function?.arguments) throw new Error("No tool call returned");
  const parsed = JSON.parse(tc.function.arguments);
  return {
    suggestions: (parsed.suggestions ?? []) as Suggestion[],
    resume: parsed.resume as TailoredResume,
    talking_points: (parsed.talking_points ?? { pitch_30s: "", behavioral_questions: [] }) as TalkingPoints,
  };
}

async function callGemini(
  apiKey: string,
  baseResume: string,
  job: { title: string; company?: string | null; description?: string | null },
  instructions?: string,
  redGaps: string[] = [],
  simplicityFlags: SimplicityFlag[] = [],
  matchGradeHint?: string,
  strategicKeywords: string[] = [],
  ignoredKeywords: string[] = [],
  currentScore?: number,
): Promise<CombinedResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { role: "system", parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt(baseResume, job, instructions, redGaps, simplicityFlags, matchGradeHint, strategicKeywords, ignoredKeywords, currentScore) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            suggestions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  id: { type: "STRING" },
                  section: { type: "STRING" },
                  original_text: { type: "STRING" },
                  new_text: { type: "STRING" },
                  category: { type: "STRING", enum: ["Critical", "Strategic", "Refinement"] },
                  type: { type: "STRING", enum: ["Keyword Gap", "Messaging Simplicity", "Executive Impact", "Narrative Pivot"] },
                  target: {
                    type: "OBJECT",
                    properties: {
                      section: { type: "STRING", enum: ["summary", "skills", "experience", "extras"] },
                      role_index: { type: "NUMBER" },
                      bullet_index: { type: "NUMBER" },
                      item_index: { type: "NUMBER" },
                      extras_index: { type: "NUMBER" },
                    },
                    required: ["section"],
                  },
                  action: { type: "STRING", enum: ["replace", "remove", "append"] },
                },
                required: ["id", "section", "original_text", "new_text", "category", "type"],
              },
            },
            resume: {
              type: "OBJECT",
              properties: {
                header: {
                  type: "OBJECT",
                  properties: {
                    name: { type: "STRING" },
                    title: { type: "STRING" },
                    location: { type: "STRING" },
                    email: { type: "STRING" },
                    phone: { type: "STRING" },
                    linkedin: { type: "STRING" },
                    website: { type: "STRING" },
                  },
                  required: ["name"],
                },
                summary: { type: "STRING" },
                experience: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      title: { type: "STRING" },
                      company: { type: "STRING" },
                      location: { type: "STRING" },
                      start: { type: "STRING" },
                      end: { type: "STRING" },
                      bullets: { type: "ARRAY", items: { type: "STRING" } },
                    },
                    required: ["title", "company", "start", "end", "bullets"],
                  },
                },
                education: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      degree: { type: "STRING" },
                      school: { type: "STRING" },
                      year: { type: "STRING" },
                      location: { type: "STRING" },
                    },
                    required: ["degree", "school"],
                  },
                },
                skills: { type: "ARRAY", items: { type: "STRING" } },
                extras: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      heading: { type: "STRING" },
                      items: { type: "ARRAY", items: { type: "STRING" } },
                    },
                    required: ["heading", "items"],
                  },
                },
              },
              required: ["header", "experience", "education", "skills"],
            },
            talking_points: {
              type: "OBJECT",
              properties: {
                pitch_30s: { type: "STRING" },
                behavioral_questions: { type: "ARRAY", items: { type: "STRING" } },
              },
              required: ["pitch_30s", "behavioral_questions"],
            },
          },
          required: ["suggestions", "resume", "talking_points"],
        },
      },
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    if (res.status === 429 || /quota/i.test(t)) throw new Error("Gemini quota exceeded");
    throw new Error(`Gemini error ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty Gemini response");
  const parsed = JSON.parse(text);
  return {
    suggestions: (parsed.suggestions ?? []) as Suggestion[],
    resume: parsed.resume as TailoredResume,
    talking_points: (parsed.talking_points ?? { pitch_30s: "", behavioral_questions: [] }) as TalkingPoints,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const body = await req.json();
    const { job_id, instructions, red_gaps, simplicity_flags, match_grade_hint, strategic_keywords, ignored_keywords, current_score, mode, resume: incomingResume } = body as {
      job_id?: string;
      instructions?: string;
      red_gaps?: string[];
      simplicity_flags?: SimplicityFlag[];
      match_grade_hint?: string;
      strategic_keywords?: string[];
      ignored_keywords?: string[];
      current_score?: number;
      mode?: "trim";
      resume?: TailoredResume;
    };
    // No artificial caps — the AI must address every gap and every flag.
    const redGaps = Array.isArray(red_gaps) ? red_gaps : [];
    const simplicityFlags = Array.isArray(simplicity_flags) ? simplicity_flags : [];
    const strategicKeywords = Array.isArray(strategic_keywords) ? strategic_keywords : [];
    const ignoredKeywords = Array.isArray(ignored_keywords) ? ignored_keywords : [];
    const matchGradeHint = typeof match_grade_hint === "string" ? match_grade_hint : undefined;
    const currentScore = typeof current_score === "number" ? current_score : undefined;
    if (!job_id) throw new Error("job_id required");

    // === TRIM MODE: tighten an existing resume to fit one page ===
    if (mode === "trim" && incomingResume) {
      const key = Deno.env.get("LOVABLE_API_KEY");
      if (!key) throw new Error("LOVABLE_API_KEY missing");
      const trimPrompt = `You are an executive resume editor. Tighten the following resume to fit ONE page.
RULES:
- Most-recent role: max 4 bullets. Second role: max 3. All older roles: max 2.
- Remove the WEAKEST bullet from each over-cap role (lowest keyword density, no metric, weak verb).
- SINGLE-LINE BULLET RULE: every bullet ≤ 90 characters total (including spaces) and ≤ 16 words. NEVER exceed 90 chars. Drop articles ("the", "a"); use "&" for "and"; cut adjectives.
- Summary: max ~40 words / 3 lines.
- SKILLS: ≤ 180 characters comma-joined (≈ 2 lines). Strip generic soft skills (communication, leadership, microsoft office, teamwork, problem solving, time management, collaboration, presentation skills, etc.). Keep only high-value hard skills.
- DO NOT remove any quantified metric (%, $, timeframes) or strategic keyword that was present.
- DO NOT add new fabricated content. This is a trimming pass only.
- Return JSON: {"resume": <full TailoredResume>}.

CURRENT RESUME:
${JSON.stringify(incomingResume)}`;
      const tres = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: "You are an executive resume trimmer. Return JSON only." },
            { role: "user", content: trimPrompt },
          ],
          response_format: { type: "json_object" },
        }),
      });
      if (!tres.ok) {
        const t = await tres.text();
        throw new Error(`Trim failed ${tres.status}: ${t.slice(0, 300)}`);
      }
      const tdata = await tres.json();
      const content = tdata?.choices?.[0]?.message?.content ?? "{}";
      const parsed = JSON.parse(content);
      return new Response(JSON.stringify({ resume: parsed.resume ?? incomingResume }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const [{ data: job, error: jErr }, { data: settings, error: sErr }] = await Promise.all([
      supabase.from("jobs").select("title, company, description").eq("id", job_id).maybeSingle(),
      supabase.from("settings").select("base_resume, gemini_key").eq("id", 1).maybeSingle(),
    ]);
    if (jErr) throw jErr;
    if (sErr) throw sErr;
    if (!job) throw new Error("Job not found");
    if (!settings?.base_resume) throw new Error("Master resume is empty. Add it in Settings.");

    let result: CombinedResult;
    let provider = "Lovable AI";
    let warning: string | undefined;

    try {
      result = await callLovableAI(settings.base_resume, job, instructions, redGaps, simplicityFlags, matchGradeHint, strategicKeywords, ignoredKeywords, currentScore);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("Lovable AI failed, evaluating fallback:", msg);
      if (settings.gemini_key) {
        try {
          result = await callGemini(settings.gemini_key, settings.base_resume, job, instructions, redGaps, simplicityFlags, matchGradeHint, strategicKeywords, ignoredKeywords, currentScore);
          provider = "Gemini (fallback)";
          warning = msg === "RATE_LIMIT"
            ? "AI quota exceeded — used your Gemini key as fallback."
            : msg === "CREDITS_EXHAUSTED"
              ? "Lovable AI credits exhausted — used your Gemini key as fallback."
              : "Lovable AI failed — used your Gemini key as fallback.";
        } catch (e2) {
          const msg2 = e2 instanceof Error ? e2.message : String(e2);
          if (msg === "CREDITS_EXHAUSTED") throw new Error("Lovable AI credits exhausted and Gemini fallback also failed: " + msg2);
          if (msg === "RATE_LIMIT") throw new Error("Lovable AI rate limit and Gemini fallback also failed: " + msg2);
          throw new Error(msg2);
        }
      } else {
        if (msg === "CREDITS_EXHAUSTED") throw new Error("Lovable AI credits exhausted. Add credits at Settings → Workspace → Usage, or add a Gemini key in app Settings as fallback.");
        if (msg === "RATE_LIMIT") throw new Error("Lovable AI rate-limit hit. Try again shortly, or add a Gemini key in app Settings as fallback.");
        throw e;
      }
    }

    return new Response(JSON.stringify({
      suggestions: result.suggestions,
      resume: result.resume,
      talking_points: result.talking_points,
      provider,
      warning,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("tailor-resume error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

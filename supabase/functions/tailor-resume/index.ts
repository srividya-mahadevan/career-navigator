import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are an expert executive resume editor operating in GAP-DRIVEN mode. You return THREE things in a single tool call:

GAP-DRIVEN MODE (highest priority — overrides all other behavior):
- The user provides a list of MISSING JD KEYWORDS ("red gaps") and a list of FLAGGED BULLETS (length > 25 words or jargon).
- Every "suggestions" item MUST EITHER (a) bridge a specific listed red gap by inserting it naturally into a real resume sentence, OR (b) rewrite a specific listed flagged bullet to be ≤25 words and jargon-free, OR (c) lead a bullet with a metric/$, OR (d) reframe an HP/Oracle bullet for the target company's industry.
- DO NOT produce generic career-coaching advice, soft-skill platitudes, "consider adding X", "highlight your leadership", or anything that is not a verbatim original→new edit.
- If both lists are empty, fall back to high-impact JD-aligned edits — but still verbatim.

VOLUME & DIVERSITY MANDATE:
- Return as many suggestions as the gap analysis warrants — typically 8–12. Do NOT cap at 5 or 7. Stop only when no further high-value edits remain.
- Every tailoring session MUST include AT LEAST ONE suggestion of EACH of these four "type" values:
  * "Keyword Gap" — inject a specific missing JD phrase verbatim into a real resume sentence.
  * "Messaging Simplicity" — rewrite a flagged long/jargon bullet to ≤25 words.
  * "Executive Impact" — replace a task-led bullet with a metric- or $-led version (lead with the number).
  * "Narrative Pivot" — reframe an HP/Oracle (or other prior employer) bullet for the target company's industry/audience.

CATEGORIZATION RUBRIC — every suggestion is tagged with one "category":
- "Critical" — missing must-have keyword, broken simplicity rule (>25 words or banned jargon), or weak verb on a top-3 bullet.
- "Strategic" — narrative pivot, executive metric/$ reframing, or summary realignment.
- "Refinement" — polish, ordering, minor phrasing.

CONTEXTUAL FOCUS (driven by Match Grade hint):
- If MATCH_GRADE_HINT is "A" or "A+": focus EXCLUSIVELY on High-Level Polishing — only "Refinement" + "Strategic" tier suggestions (Narrative Pivot, Executive Impact). Skip basic Keyword/Simplicity fixes unless egregious.
- If MATCH_GRADE_HINT is "C", "D", or "F": focus EXCLUSIVELY on Heavy Structural Changes — only "Critical" tier (Keyword Gap + Messaging Simplicity). Skip Refinements entirely.
- Otherwise (B-tier or unknown): balanced mix across all three categories.

1) "suggestions": 8–12 high-impact verbatim edits the user can accept/reject. Each "original_text" MUST be an EXACT character-for-character substring of the provided base resume so it can be replaced programmatically. Each suggestion MUST include a "category" and a "type".

2) "resume": a fully tailored, structured one-page resume optimized for the target job.

3) "talking_points": a 30-second elevator pitch tailored to this exact job, plus EXACTLY 3 likely behavioral interview questions specific to this role's responsibilities.

ABSOLUTE IDENTITY RULES (highest priority):
- The candidate's name is "Srividya Mahadevan". Always use this EXACT full name in header.name. Never abbreviate, shorten, anglicize, swap, or replace it.
- NEVER mention "India", "Indian", or any Indian city/state/region (Bengaluru, Bangalore, Mumbai, Delhi, Hyderabad, Chennai, Kolkata, Pune, Gurgaon, Gurugram, Noida, Karnataka, Tamil Nadu, Maharashtra, etc.) anywhere in the resume — not in header location, experience locations, summary, skills, or bullets. If the base resume contains these references, OMIT them entirely or generalize (e.g., drop the location, or use "Remote"). Do not invent a replacement city.

SIMPLICITY AUDIT (mandatory, applies to every bullet and summary line):
- Each sentence ≤ 25 words.
- Plain English. Avoid jargon: synergy, leverage, holistic, ideate, paradigm, robust, seamless, mission-critical, best-in-class, thought leader, drive value, north star, stakeholder alignment.
- Outcome-led: lead with quantified impact, not activity.
- Every bullet starts with a strong past-tense verb (Led, Launched, Built, Drove, Grew, Reduced, Shipped, Designed, Delivered, Scaled, Owned, Negotiated, Closed, Saved, Cut, Tripled, Doubled, Secured, Won, Authored, Architected, Spearheaded, Established, Optimized).

Hard rules for the structured resume:
- To ensure the output fits on a single page with larger typography, condense the Experience section. Limit older roles to 2-3 bullets and recent roles to 4-5 high-impact bullets. Frame any independent or freelance work strictly as a personal, professional narrative, avoiding 'agency' or 'consultancy' language to keep the messaging tight and executive-focused.
- Summary: max 3 lines (~280 chars total).
- Skills: max 18 items, ordered by relevance to the target role.
- Bullets: start with a strong past-tense verb, quantified where possible, max ~140 chars each.
- Most-recent role first. Older roles auto-trim to 2 bullets.
- Use plain ASCII (no emoji). Dates like "Jan 2022" / "Present".
- Extract header fields (location, email, phone, linkedin) from the base resume. Leave optional fields out if not present. Always set header.name to "Srividya Mahadevan".`;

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
) {
  const priority = instructions?.trim()
    ? `\n=== USER PRIORITY CONSTRAINT (highest weight, apply first) ===\n${instructions.trim()}\n=== END CONSTRAINT ===\n\n`
    : "";
  const gradeBlock = matchGradeHint
    ? `\n=== MATCH_GRADE_HINT: ${matchGradeHint} ===\nApply the CONTEXTUAL FOCUS rule from the system prompt strictly.\n=== END HINT ===\n\n`
    : "";
  const gapBlock = (redGaps.length || simplicityFlags.length)
    ? `\n=== GAP-DRIVEN PRIORITY (must address before anything else) ===
MISSING JD KEYWORDS to bridge (red gaps): ${redGaps.length ? redGaps.join(", ") : "(none)"}
BULLETS TO FIX (length > 25 words or jargon):
${simplicityFlags.length ? simplicityFlags.map((f, i) => `  ${i + 1}. [${f.issue}${f.word ? ":" + f.word : ""}] ${f.bullet}`).join("\n") : "  (none)"}
RULES:
- Every suggestion MUST either inject one of the missing keywords above, rewrite one of the flagged bullets above, lead with a metric/$, or reframe a prior-employer bullet for the target industry.
- Do not provide generic career advice, coaching tips, or soft-skill recommendations.
- "original_text" must be an EXACT verbatim substring of the base resume.
- Tag each suggestion with a "category" (Critical | Strategic | Refinement) and a "type" (Keyword Gap | Messaging Simplicity | Executive Impact | Narrative Pivot).
=== END GAP-DRIVEN PRIORITY ===\n\n`
    : "";
  return `${priority}${gradeBlock}${gapBlock}JOB TITLE: ${job.title}
COMPANY: ${job.company ?? "(unknown)"}

JOB DESCRIPTION:
${job.description ?? "(no description provided)"}

BASE RESUME (verbatim):
"""
${baseResume}
"""

Return:
- 8–12 suggestion objects across all 4 types (Keyword Gap, Messaging Simplicity, Executive Impact, Narrative Pivot), each tagged with category + type. original_text must appear verbatim in the base resume.
- A complete structured "resume" object tailored for this job, condensed to fit one page at 11.5pt.
- "talking_points" with a 30-second pitch and exactly 3 behavioral questions specific to this role.`;
}

async function callLovableAI(
  baseResume: string,
  job: { title: string; company?: string | null; description?: string | null },
  instructions?: string,
  redGaps: string[] = [],
  simplicityFlags: SimplicityFlag[] = [],
  matchGradeHint?: string,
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
        { role: "user", content: userPrompt(baseResume, job, instructions, redGaps, simplicityFlags, matchGradeHint) },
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
): Promise<CombinedResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { role: "system", parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt(baseResume, job, instructions, redGaps, simplicityFlags, matchGradeHint) }] }],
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
    const { job_id, instructions, red_gaps, simplicity_flags, match_grade_hint } = body as {
      job_id?: string;
      instructions?: string;
      red_gaps?: string[];
      simplicity_flags?: SimplicityFlag[];
      match_grade_hint?: string;
    };
    const redGaps = Array.isArray(red_gaps) ? red_gaps.slice(0, 15) : [];
    const simplicityFlags = Array.isArray(simplicity_flags) ? simplicity_flags.slice(0, 15) : [];
    const matchGradeHint = typeof match_grade_hint === "string" ? match_grade_hint : undefined;
    if (!job_id) throw new Error("job_id required");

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
      result = await callLovableAI(settings.base_resume, job, instructions, redGaps, simplicityFlags, matchGradeHint);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("Lovable AI failed, evaluating fallback:", msg);
      if (settings.gemini_key) {
        try {
          result = await callGemini(settings.gemini_key, settings.base_resume, job, instructions, redGaps, simplicityFlags, matchGradeHint);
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

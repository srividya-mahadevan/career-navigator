import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are an expert executive resume editor. You return TWO things in a single tool call:

1) "suggestions": 3-7 high-impact verbatim edits the user can accept/reject. Each "original_text" MUST be an EXACT character-for-character substring of the provided base resume so it can be replaced programmatically.

2) "resume": a fully tailored, structured one-page resume optimized for the target job.

ABSOLUTE IDENTITY RULES (highest priority):
- The candidate's name is "Srividya Mahadevan". Always use this EXACT full name in header.name. Never abbreviate, shorten, anglicize, swap, or replace it.
- NEVER mention "India", "Indian", or any Indian city/state/region (Bengaluru, Bangalore, Mumbai, Delhi, Hyderabad, Chennai, Kolkata, Pune, Gurgaon, Gurugram, Noida, Karnataka, Tamil Nadu, Maharashtra, etc.) anywhere in the resume — not in header location, experience locations, summary, skills, or bullets. If the base resume contains these references, OMIT them entirely or generalize (e.g., drop the location, or use "Remote"). Do not invent a replacement city.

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
    description: "Return both granular suggestions and a structured one-page tailored resume.",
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
            },
            required: ["id", "section", "original_text", "new_text"],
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
      },
      required: ["suggestions", "resume"],
      additionalProperties: false,
    },
  },
};

interface Suggestion {
  id: string;
  section: string;
  original_text: string;
  new_text: string;
}

interface TailoredResume {
  header: Record<string, string>;
  summary?: string;
  experience: Array<{ title: string; company: string; location?: string; start: string; end: string; bullets: string[] }>;
  education: Array<{ degree: string; school: string; year?: string; location?: string }>;
  skills: string[];
  extras?: Array<{ heading: string; items: string[] }>;
}

interface CombinedResult {
  suggestions: Suggestion[];
  resume: TailoredResume;
}

function userPrompt(baseResume: string, job: { title: string; company?: string | null; description?: string | null }) {
  return `JOB TITLE: ${job.title}
COMPANY: ${job.company ?? "(unknown)"}

JOB DESCRIPTION:
${job.description ?? "(no description provided)"}

BASE RESUME (verbatim):
"""
${baseResume}
"""

Return BOTH:
- 3-7 suggestion objects (original_text must appear verbatim in the base resume).
- A complete structured "resume" object tailored for this job, condensed to fit one page at 11.5pt.`;
}

async function callLovableAI(baseResume: string, job: { title: string; company?: string | null; description?: string | null }): Promise<CombinedResult> {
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
        { role: "user", content: userPrompt(baseResume, job) },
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
  };
}

async function callGemini(apiKey: string, baseResume: string, job: { title: string; company?: string | null; description?: string | null }): Promise<CombinedResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { role: "system", parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt(baseResume, job) }] }],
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
                },
                required: ["id", "section", "original_text", "new_text"],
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
          },
          required: ["suggestions", "resume"],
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
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { job_id } = await req.json();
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
      result = await callLovableAI(settings.base_resume, job);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("Lovable AI failed, evaluating fallback:", msg);
      if (settings.gemini_key) {
        try {
          result = await callGemini(settings.gemini_key, settings.base_resume, job);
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

    return new Response(JSON.stringify({ suggestions: result.suggestions, resume: result.resume, provider, warning }), {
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

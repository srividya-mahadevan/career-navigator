import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT =
  "You are an expert executive resume editor. Suggest material improvements only. Focus on leadership, revenue impact, and scaling. Return ONLY a JSON array of objects with: id, section, original_text, and new_text. The original_text MUST be an EXACT verbatim substring from the provided base resume so it can be replaced programmatically.";

const SUGGESTION_TOOL = {
  type: "function",
  function: {
    name: "return_suggestions",
    description: "Return resume tailoring suggestions.",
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
      },
      required: ["suggestions"],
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

function userPrompt(baseResume: string, job: { title: string; company?: string | null; description?: string | null }) {
  return `JOB TITLE: ${job.title}
COMPANY: ${job.company ?? "(unknown)"}

JOB DESCRIPTION:
${job.description ?? "(no description provided)"}

BASE RESUME (verbatim):
"""
${baseResume}
"""

Return 3-7 high-impact suggestions. Each original_text must appear character-for-character in the base resume.`;
}

async function callLovableAI(baseResume: string, job: { title: string; company?: string | null; description?: string | null }): Promise<{ suggestions: Suggestion[] }> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("LOVABLE_API_KEY missing");

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt(baseResume, job) },
      ],
      tools: [SUGGESTION_TOOL],
      tool_choice: { type: "function", function: { name: "return_suggestions" } },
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
  return { suggestions: (parsed.suggestions ?? []) as Suggestion[] };
}

async function callGemini(apiKey: string, baseResume: string, job: { title: string; company?: string | null; description?: string | null }): Promise<{ suggestions: Suggestion[] }> {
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
  return { suggestions: parsed as Suggestion[] };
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

    let result: { suggestions: Suggestion[] };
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
          if (msg === "CREDITS_EXHAUSTED") {
            throw new Error("Lovable AI credits exhausted and Gemini fallback also failed: " + msg2);
          }
          if (msg === "RATE_LIMIT") {
            throw new Error("Lovable AI rate limit and Gemini fallback also failed: " + msg2);
          }
          throw new Error(msg2);
        }
      } else {
        if (msg === "CREDITS_EXHAUSTED") throw new Error("Lovable AI credits exhausted. Add credits at Settings → Workspace → Usage, or add a Gemini key in app Settings as fallback.");
        if (msg === "RATE_LIMIT") throw new Error("Lovable AI rate-limit hit. Try again shortly, or add a Gemini key in app Settings as fallback.");
        throw e;
      }
    }

    return new Response(JSON.stringify({ suggestions: result.suggestions, provider, warning }), {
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

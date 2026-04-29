const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM = `You rewrite a single resume bullet to fit on ONE line in a Word doc.

HARD RULES:
- Output exactly ONE rewritten bullet, ≤ 105 characters total (including spaces and punctuation), and ≤ 18 words. NEVER exceed 105 characters.
- Lead with a strong past-tense verb (Led, Launched, Built, Drove, Grew, Reduced, Shipped, Designed, Delivered, Scaled, Owned, Negotiated, Closed, Saved, Cut, Tripled, Doubled, Secured, Won, Authored, Architected, Spearheaded, Established, Optimized).
- METRICS ARE NON-NEGOTIABLE: every quantified token ($, %, timeframe, team size, named tool/product) in the original MUST survive. Cut adjectives, articles, and connective phrases instead. Drop "the", "a", "an"; use "&" for "and" where natural.
- TRIM MODE: when the original is over-cap, ruthlessly compress. NEVER invent new metrics, products, or facts.
- Plain English. Banned jargon: synergy, leverage, holistic, ideate, paradigm, robust, seamless, mission-critical, best-in-class, thought leader, drive value, north star, stakeholder alignment.
- No bullet glyph, no quotes, no preface. Return ONLY the rewritten sentence text.`;

const TOOL = {
  type: "function",
  function: {
    name: "return_rewrite",
    description: "Return one rewritten bullet.",
    parameters: {
      type: "object",
      properties: { rewritten: { type: "string" } },
      required: ["rewritten"],
      additionalProperties: false,
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { bullet, jobTitle, jobDescription } = await req.json();
    if (!bullet || typeof bullet !== "string") throw new Error("bullet required");
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) throw new Error("LOVABLE_API_KEY missing");

    const userMsg = `JOB TITLE: ${jobTitle ?? "(unspecified)"}
JOB DESCRIPTION (for relevance only, do not invent facts):
${(jobDescription ?? "").slice(0, 1500)}

ORIGINAL BULLET (${bullet.length} chars):
${bullet}

Rewrite per rules. Preserve facts, numbers, and named tools/products. Do not invent metrics. Output MUST be ≤ 105 characters.`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userMsg },
        ],
        tools: [TOOL],
        tool_choice: { type: "function", function: { name: "return_rewrite" } },
      }),
    });

    if (res.status === 429) {
      return new Response(JSON.stringify({ error: "Rate limit hit. Try again in a moment." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (res.status === 402) {
      return new Response(JSON.stringify({ error: "AI credits exhausted. Add funds in workspace settings." }), {
        status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`AI gateway error ${res.status}: ${t.slice(0, 200)}`);
    }

    const data = await res.json();
    const tc = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc?.function?.arguments) throw new Error("No tool call returned");
    const parsed = JSON.parse(tc.function.arguments);
    const rewritten = String(parsed.rewritten ?? "").replace(/^[•\-*\s]+/, "").trim();
    if (!rewritten) throw new Error("Empty rewrite");

    return new Response(JSON.stringify({ rewritten }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("simplify-bullet error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

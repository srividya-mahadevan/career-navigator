import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ApifyJob {
  title?: string;
  position?: string;
  companyName?: string;
  company?: string;
  location?: string;
  description?: string;
  descriptionText?: string;
  link?: string;
  url?: string;
  jobUrl?: string;
  workType?: string;
  contractType?: string;
  postedAt?: string;
  postedTime?: string;
  publishedAt?: string;
}

const norm = (s?: string) => (s ?? "").toString().trim();

async function runApify(token: string, actorId: string, input: unknown): Promise<ApifyJob[]> {
  const url = `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=60`;
  const fetchPromise = fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const res = await Promise.race([
    fetchPromise,
    new Promise<Response>((_, reject) =>
      setTimeout(() => reject(new Error("Apify call timed out after 60s")), 60_000)
    ),
  ]);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apify call failed (${res.status}): ${text.slice(0, 500)}`);
  }
  return (await res.json()) as ApifyJob[];
}


// valig~linkedin-jobs-scraper "remote" codes: 1 = on-site, 2 = remote, 3 = hybrid
const WORK_TYPE_CODES: Record<string, string> = {
  onsite: "1",
  remote: "2",
  hybrid: "3",
};

function workTypeCodes(workTypes: string[]): string[] {
  const codes = workTypes.map((w) => WORK_TYPE_CODES[w]).filter(Boolean);
  // If all three (or none) are selected, omit the filter so the actor returns everything.
  if (codes.length === 0 || codes.length >= 3) return [];
  return codes;
}

function deriveScope(location: string): "remote_na" | "local_gta" {
  const l = location.toLowerCase();
  if (l.includes("toronto") || l.includes("gta") || l.includes("ontario")) {
    return "local_gta";
  }
  return "remote_na";
}

function toRow(item: ApifyJob, scope: "remote_na" | "local_gta") {
  const url = norm(item.link || item.url || item.jobUrl);
  if (!url) return null;
  const datePosted = item.postedAt || item.postedTime || item.publishedAt;
  let dateIso: string | null = null;
  if (datePosted) {
    const d = new Date(datePosted);
    if (!isNaN(d.getTime())) dateIso = d.toISOString().slice(0, 10);
  }
  return {
    title: norm(item.title || item.position) || "Untitled role",
    company: norm(item.companyName || item.company) || null,
    location: norm(item.location) || null,
    description: norm(item.description || item.descriptionText) || null,
    url,
    work_type: norm(item.workType || item.contractType) || null,
    date_posted: dateIso,
    scope,
    status: "new" as const,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: { trigger?: string } = {};
  try { body = await req.json(); } catch { /* ignore */ }
  const trigger = body.trigger ?? "manual";

  // Mark any orphaned in-flight runs (>5 min, no finished_at) as errored so
  // the Job Feed's "last scan" indicator doesn't get stuck on them.
  const fiveMinAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  await supabase
    .from("scan_runs")
    .update({ finished_at: new Date().toISOString(), error: "Timed out — superseded by a newer scan" })
    .is("finished_at", null)
    .lt("started_at", fiveMinAgo);

  const runStart = new Date().toISOString();
  const { data: runRow } = await supabase
    .from("scan_runs")
    .insert({ started_at: runStart, trigger, scope: "combined" })
    .select("id")
    .single();
  const runId = runRow?.id;

  try {
    const { data: settings, error: sErr } = await supabase
      .from("settings")
      .select("apify_token, apify_actor_id, target_titles, exact_titles, locations, work_types")
      .eq("id", 1)
      .maybeSingle();
    if (sErr) throw sErr;
    if (!settings?.apify_token) throw new Error("Apify token not configured. Add it in Settings.");
    if (!settings.apify_actor_id) throw new Error("Apify actor ID not configured.");

    const exactTitles: string[] = (settings.exact_titles?.length
      ? settings.exact_titles
      : settings.target_titles ?? []
    ).map((t: string) => (t ?? "").trim()).filter(Boolean);
    const locations: string[] = (settings.locations ?? [])
      .map((l: string) => (l ?? "").trim()).filter(Boolean);
    const workTypes: string[] = (settings.work_types ?? [])
      .map((w: string) => (w ?? "").trim().toLowerCase()).filter(Boolean);

    if (!exactTitles.length) throw new Error("No exact job titles configured. Add some in Settings.");
    if (!locations.length) throw new Error("No locations configured. Add at least one in Settings.");
    if (!workTypes.length) throw new Error("No work types selected. Pick at least one in Settings.");

    // Build all branches up front, then run them in parallel
    const remoteCodes = workTypeCodes(workTypes);
    const branches: { title: string; location: string; scope: "remote_na" | "local_gta" }[] = [];
    for (const rawTitle of exactTitles) {
      const title = rawTitle.trim();
      if (!title) continue;
      for (const location of locations) {
        branches.push({
          title,
          location,
          scope: deriveScope(location),
        });
      }
    }

    const allRows: NonNullable<ReturnType<typeof toRow>>[] = [];
    let failures = 0;
    let lastError = "";

    const results = await Promise.all(branches.map(async (b) => {
      const input: Record<string, unknown> = {
        title: b.title,
        location: b.location,
        // No datePosted limit — UI handles date filtering so we can pull a wider history.
        limit: 25,
        proxy: { useApifyProxy: true },
      };
      if (remoteCodes.length) input.remote = remoteCodes;
      console.log(`[scan-jobs] start "${b.title}" @ ${b.location} (remote=${remoteCodes.join(",") || "any"})`);
      try {
        const items = await runApify(settings.apify_token, settings.apify_actor_id, input);
        console.log(`[scan-jobs] done "${b.title}" @ ${b.location} → ${items.length} items`);
        return { ok: true as const, branch: b, items };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`[scan-jobs] fail "${b.title}" @ ${b.location}: ${msg}`);
        return { ok: false as const, branch: b, error: msg };
      }
    }));

    for (const r of results) {
      if (!r.ok) { failures++; lastError = r.error; continue; }
      for (const item of r.items) {
        const row = toRow(item, r.branch.scope);
        if (row) allRows.push(row);
      }
    }

    if (branches.length > 0 && failures === branches.length) {
      throw new Error(`All Apify scrapes failed. Last error: ${lastError}`);
    }

    // STRICT post-filter: title must contain one of the exact phrases (case-insensitive)
    const needles = exactTitles.map((t) => t.toLowerCase());
    const beforeStrict = allRows.length;
    const droppedSamples: string[] = [];
    const strict = allRows.filter((r) => {
      const keep = needles.some((n) => r.title.toLowerCase().includes(n));
      if (!keep && droppedSamples.length < 10) droppedSamples.push(r.title);
      return keep;
    });
    console.log(`[scan-jobs] strict filter dropped ${beforeStrict - strict.length} of ${beforeStrict} rows`);
    if (droppedSamples.length) {
      console.log(`[scan-jobs] sample dropped titles: ${droppedSamples.join(" | ")}`);
    }

    // BOUNCER: location/work-type rules.
    //  - Remote → ACCEPT (search already restricted to US/Canada)
    //  - Hybrid/On-site → ACCEPT only if location contains a GTA token
    //  - Unknown work-type → fall back to scope === "local_gta" only (safer default)
    const GTA_TOKENS = [
      "toronto", "greater toronto", "gta", "mississauga",
      "north york", "scarborough", "etobicoke", "vaughan", "markham", "brampton",
    ];
    const inGTA = (loc: string | null) =>
      !!loc && GTA_TOKENS.some((t) => loc.toLowerCase().includes(t));
    const kindOf = (wt: string | null): "remote" | "hybrid" | "onsite" | "unknown" => {
      const w = (wt ?? "").toLowerCase().replace(/[\s_-]+/g, "");
      if (w.includes("remote")) return "remote";
      if (w.includes("hybrid")) return "hybrid";
      if (w.includes("onsite") || w.includes("on-site") || w === "office") return "onsite";
      return "unknown";
    };
    const bouncerDropped: string[] = [];
    const bounced = strict.filter((r) => {
      const kind = kindOf(r.work_type);
      let keep = false;
      if (kind === "remote") keep = true;
      else if (kind === "hybrid" || kind === "onsite") keep = inGTA(r.location);
      else keep = r.scope === "local_gta" && inGTA(r.location);
      if (!keep && bouncerDropped.length < 10) {
        bouncerDropped.push(`${r.title} @ ${r.location ?? "?"} [${r.work_type ?? "?"}]`);
      }
      return keep;
    });
    console.log(`[scan-jobs] bouncer dropped ${strict.length - bounced.length} of ${strict.length} rows`);
    if (bouncerDropped.length) {
      console.log(`[scan-jobs] sample bouncer rejects: ${bouncerDropped.join(" | ")}`);
    }

    // Re-derive scope after the bouncer so GTA-token locations are tagged local_gta.
    const rescoped = bounced.map((r) => ({
      ...r,
      scope: (inGTA(r.location) ? "local_gta" : "remote_na") as "local_gta" | "remote_na",
    }));

    // Dedupe by URL within this batch (last wins)
    const byUrl = new Map<string, NonNullable<ReturnType<typeof toRow>>>();
    for (const r of rescoped) byUrl.set(r.url, r);
    const rows = Array.from(byUrl.values());

    // Find which URLs already exist so we count truly-new vs duplicates
    const urls = rows.map((r) => r.url);
    let existingUrls = new Set<string>();
    if (urls.length) {
      const { data: existing } = await supabase
        .from("jobs")
        .select("url")
        .in("url", urls);
      existingUrls = new Set((existing ?? []).map((e) => e.url));
    }

    const truly_new = rows.filter((r) => !existingUrls.has(r.url));

    if (truly_new.length) {
      const { error: insErr } = await supabase.from("jobs").insert(truly_new);
      if (insErr) throw insErr;
    }

    const counts = {
      total_scraped: beforeStrict,
      after_strict: strict.length,
      after_bouncer: bounced.length,
      remote_na: {
        new: truly_new.filter((r) => r.scope === "remote_na").length,
        total: rows.filter((r) => r.scope === "remote_na").length,
      },
      local_gta: {
        new: truly_new.filter((r) => r.scope === "local_gta").length,
        total: rows.filter((r) => r.scope === "local_gta").length,
      },
    };

    if (runId) {
      await supabase
        .from("scan_runs")
        .update({
          finished_at: new Date().toISOString(),
          new_count: truly_new.length,
          total_count: rows.length,
        })
        .eq("id", runId);
    }

    return new Response(JSON.stringify(counts), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("scan-jobs error:", msg);
    if (runId) {
      await supabase
        .from("scan_runs")
        .update({ finished_at: new Date().toISOString(), error: msg })
        .eq("id", runId);
    }
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

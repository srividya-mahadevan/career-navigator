import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Wand2, ArrowLeft, ExternalLink, Printer, Check, X, Save, FileText } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Job, Suggestion } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PrevTailored {
  id: string;
  created_at: string;
  tailored_text: string;
}

export default function Tailor() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [baseResume, setBaseResume] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [decisions, setDecisions] = useState<Record<string, "accepted" | "rejected" | "pending">>({});
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [previous, setPrevious] = useState<PrevTailored[]>([]);

  const loadPrevious = async (id: string) => {
    const { data } = await supabase
      .from("tailored_resumes")
      .select("id, created_at, tailored_text")
      .eq("job_id", id)
      .order("created_at", { ascending: false })
      .limit(10);
    setPrevious((data ?? []) as PrevTailored[]);
  };

  useEffect(() => {
    if (!jobId) return;
    (async () => {
      const [{ data: j }, { data: s }] = await Promise.all([
        supabase.from("jobs").select("*").eq("id", jobId).maybeSingle(),
        supabase.from("settings").select("base_resume").eq("id", 1).maybeSingle(),
      ]);
      if (j) setJob(j as Job);
      if (s) setBaseResume(s.base_resume ?? "");
      await loadPrevious(jobId);
      setLoading(false);
    })();
  }, [jobId]);

  const generate = async () => {
    if (!jobId) return;
    if (!baseResume.trim()) {
      toast.error("Add your master resume in the Tailor tab first");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("tailor-resume", {
        body: { job_id: jobId },
      });
      if (error) throw error;
      const result = data as { suggestions: Suggestion[]; provider?: string; warning?: string };
      setSuggestions(result.suggestions ?? []);
      const init: Record<string, "pending"> = {};
      const initEdit: Record<string, string> = {};
      (result.suggestions ?? []).forEach((s) => {
        init[s.id] = "pending";
        initEdit[s.id] = s.new_text;
      });
      setDecisions(init);
      setEdited(initEdit);
      if (result.warning) toast.warning(result.warning);
      else toast.success(`${result.suggestions?.length ?? 0} suggestions generated${result.provider ? ` (${result.provider})` : ""}`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Generation failed";
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const finalResume = useMemo(() => {
    let out = baseResume;
    suggestions.forEach((s) => {
      if (decisions[s.id] === "accepted" && s.original_text && out.includes(s.original_text)) {
        out = out.replace(s.original_text, edited[s.id] ?? s.new_text);
      }
    });
    return out;
  }, [baseResume, suggestions, decisions, edited]);

  const save = async () => {
    if (!jobId) return;
    const accepted = suggestions
      .filter((s) => decisions[s.id] === "accepted")
      .map((s) => ({ ...s, new_text: edited[s.id] ?? s.new_text }));
    const { error } = await supabase.from("tailored_resumes").insert({
      job_id: jobId,
      tailored_text: finalResume,
      accepted_suggestions: accepted,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Tailored resume saved");
      await loadPrevious(jobId);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="flex-1 p-8">
        <Button variant="ghost" onClick={() => navigate("/")}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to feed
        </Button>
        <Card className="mt-6 p-8 text-center">
          <p>Select a job from the feed to begin tailoring.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3 text-xs">
              <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="-ml-2 h-7">
                <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Job Feed
              </Button>
              <span className="text-muted-foreground">/</span>
              <Link to="/tailor" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" /> Edit master resume
              </Link>
            </div>
            <h1 className="text-xl font-semibold truncate mt-1">{job.title}</h1>
            <p className="text-sm text-muted-foreground truncate">
              {job.company} {job.location ? `• ${job.location}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={save} disabled={suggestions.length === 0}>
              <Save className="h-4 w-4 mr-2" /> Save
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-2" /> Save as PDF
            </Button>
            <Button onClick={generate} disabled={generating}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wand2 className="h-4 w-4 mr-2" />}
              {suggestions.length ? "Regenerate" : "Generate Suggestions"}
            </Button>
          </div>
        </div>
      </header>

      <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: job details */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between">
                Job Description
                <a
                  href={job.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-normal text-primary hover:underline inline-flex items-center gap-1"
                >
                  View on LinkedIn <ExternalLink className="h-3 w-3" />
                </a>
              </CardTitle>
              <div className="flex gap-2 flex-wrap pt-2">
                <Badge variant="outline">{job.scope === "remote_na" ? "Remote NA" : "Local GTA"}</Badge>
                {job.work_type && <Badge variant="secondary">{job.work_type}</Badge>}
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-sm whitespace-pre-wrap text-muted-foreground max-h-[600px] overflow-auto">
                {job.description || "No description available."}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: suggestions */}
        <div className="space-y-4">
          {suggestions.length === 0 ? (
            <Card className="p-8 text-center">
              <Wand2 className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <h3 className="font-semibold mb-1">Ready to tailor</h3>
              <p className="text-sm text-muted-foreground mb-4">
                {baseResume.trim()
                  ? "Generate AI suggestions to align your resume with this role."
                  : "Add your master resume in the Tailor tab first."}
              </p>
              {baseResume.trim() ? (
                <Button onClick={generate} disabled={generating}>
                  {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wand2 className="h-4 w-4 mr-2" />}
                  Generate Suggestions
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link to="/tailor"><FileText className="h-4 w-4 mr-2" /> Edit master resume</Link>
                </Button>
              )}
            </Card>
          ) : (
            suggestions.map((s) => {
              const state = decisions[s.id] ?? "pending";
              return (
                <Card
                  key={s.id}
                  className={cn(
                    "border-l-4",
                    state === "accepted" && "border-l-success",
                    state === "rejected" && "border-l-destructive opacity-60",
                    state === "pending" && "border-l-muted"
                  )}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary" className="text-xs">{s.section}</Badge>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant={state === "accepted" ? "default" : "outline"}
                          onClick={() => setDecisions((d) => ({ ...d, [s.id]: "accepted" }))}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant={state === "rejected" ? "destructive" : "outline"}
                          onClick={() => setDecisions((d) => ({ ...d, [s.id]: "rejected" }))}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Original</div>
                      <div className="text-sm bg-destructive/10 text-foreground p-2 rounded line-through whitespace-pre-wrap">
                        {s.original_text}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Suggested</div>
                      <Textarea
                        value={edited[s.id] ?? s.new_text}
                        onChange={(e) => setEdited((m) => ({ ...m, [s.id]: e.target.value }))}
                        rows={4}
                        className="bg-success/10 text-sm border-success/40 focus-visible:ring-success"
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>

      {/* Final preview (also the printable target) */}
      {suggestions.length > 0 && (
        <div className="px-8 pb-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Final Preview</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="resume-print whitespace-pre-wrap text-sm font-mono leading-relaxed">
                {finalResume}
              </pre>
            </CardContent>
          </Card>
        </div>
      )}

      {previous.length > 0 && (
        <div className="px-8 pb-12">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved versions for this job</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {previous.map((p) => (
                <details key={p.id} className="border border-border rounded-md">
                  <summary className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-sm">
                    <span>Saved {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}</span>
                    <span className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString()}</span>
                  </summary>
                  <pre className="whitespace-pre-wrap text-xs font-mono p-3 border-t border-border max-h-[400px] overflow-auto">
                    {p.tailored_text}
                  </pre>
                </details>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

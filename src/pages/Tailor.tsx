import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Wand2, ArrowLeft, ExternalLink, Printer, Check, X, Save, FileText, FileDown } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Job, Suggestion, TailoredResume } from "@/lib/types";
import { cn } from "@/lib/utils";
import ResumeDocument from "@/components/ResumeDocument";
import { sanitizeResume, FULL_NAME } from "@/lib/sanitizeResume";
import { exportResumeDocx } from "@/lib/exportDocx";

interface PrevTailored {
  id: string;
  created_at: string;
  tailored_text: string;
  tailored_json: TailoredResume | null;
}

// US Letter at 96 DPI minus 0.35in margins top+bottom
const PAGE_HEIGHT_PX = (11 - 0.35 * 2) * 96; // ~998
const LINE_HEIGHT_PX = 18; // approx for 11.5pt at 1.15

export default function Tailor() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [baseResume, setBaseResume] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [resume, setResume] = useState<TailoredResume | null>(null);
  const [decisions, setDecisions] = useState<Record<string, "accepted" | "rejected" | "pending">>({});
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [previous, setPrevious] = useState<PrevTailored[]>([]);
  const [contentHeight, setContentHeight] = useState(0);
  const docRef = useRef<HTMLDivElement>(null);

  const loadPrevious = async (id: string) => {
    const { data } = await supabase
      .from("tailored_resumes")
      .select("id, created_at, tailored_text, tailored_json")
      .eq("job_id", id)
      .order("created_at", { ascending: false })
      .limit(10);
    setPrevious((data ?? []) as unknown as PrevTailored[]);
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
      const result = data as { suggestions: Suggestion[]; resume: TailoredResume; provider?: string; warning?: string };
      setSuggestions(result.suggestions ?? []);
      setResume(result.resume ? sanitizeResume(result.resume) : null);
      const init: Record<string, "pending"> = {};
      const initEdit: Record<string, string> = {};
      (result.suggestions ?? []).forEach((s) => {
        init[s.id] = "pending";
        initEdit[s.id] = s.new_text;
      });
      setDecisions(init);
      setEdited(initEdit);
      if (result.warning) toast.warning(result.warning);
      else toast.success(`Tailored resume ready${result.provider ? ` (${result.provider})` : ""}`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Generation failed";
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const exportDocx = async () => {
    if (!resume) return;
    const safe = sanitizeResume(resume);
    const fname = `${FULL_NAME} — ${job?.title ?? "Resume"}${job?.company ? " — " + job.company : ""}.docx`;
    try {
      await exportResumeDocx(safe, fname);
      toast.success("DOCX downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    }
  };

  const finalText = useMemo(() => {
    let out = baseResume;
    suggestions.forEach((s) => {
      if (decisions[s.id] === "accepted" && s.original_text && out.includes(s.original_text)) {
        out = out.replace(s.original_text, edited[s.id] ?? s.new_text);
      }
    });
    return out;
  }, [baseResume, suggestions, decisions, edited]);

  // Measure rendered resume height for the page-fit badge
  useLayoutEffect(() => {
    if (!docRef.current) return;
    const update = () => setContentHeight(docRef.current?.scrollHeight ?? 0);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(docRef.current);
    return () => ro.disconnect();
  }, [resume]);

  const overflowPx = Math.max(0, contentHeight - PAGE_HEIGHT_PX);
  const overflowLines = Math.ceil(overflowPx / LINE_HEIGHT_PX);
  const fitsPage = contentHeight > 0 && overflowPx <= 0;

  const save = async () => {
    if (!jobId) return;
    const accepted = suggestions
      .filter((s) => decisions[s.id] === "accepted")
      .map((s) => ({ ...s, new_text: edited[s.id] ?? s.new_text }));
    const { error } = await supabase.from("tailored_resumes").insert([{
      job_id: jobId,
      tailored_text: finalText,
      tailored_json: resume as unknown as never,
      accepted_suggestions: accepted as unknown as never,
    }]);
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

  const pendingCount = suggestions.filter((s) => (decisions[s.id] ?? "pending") === "pending").length;

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <button onClick={() => navigate("/")} className="hover:text-foreground">Job Feed</button>
              <span>/</span>
              <span className="text-foreground font-medium truncate">{job.title}</span>
              {job.company && <><span>—</span><span className="truncate">{job.company}</span></>}
            </div>
            <h1 className="text-xl font-bold truncate mt-1">{job.title}</h1>
            <div className="text-sm text-muted-foreground truncate flex items-center gap-2 flex-wrap">
              <span>{job.company}{job.location ? ` • ${job.location}` : ""}</span>
              {pendingCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 text-warning px-2 py-0.5 text-[11px] font-medium">
                  <Loader2 className="h-3 w-3" /> {pendingCount} suggestion{pendingCount === 1 ? "" : "s"} pending
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={save} disabled={!resume}>
              <Save className="h-4 w-4 mr-2" /> Save
            </Button>
            <Button variant="outline" onClick={() => window.print()} disabled={!resume}>
              <Printer className="h-4 w-4 mr-2" /> PDF
            </Button>
            <Button variant="outline" onClick={exportDocx} disabled={!resume}>
              <FileDown className="h-4 w-4 mr-2" /> DOCX
            </Button>
            <Button onClick={generate} disabled={generating} className="rounded-full">
              {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wand2 className="h-4 w-4 mr-2" />}
              {resume ? "Regenerate" : "Generate Tailored Resume"}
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
                  Generate Tailored Resume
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

      {/* Final preview (printable target) */}
      {resume && (
        <div className="px-8 pb-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between flex-wrap gap-2">
                <span className="flex items-center gap-2">
                  Final Preview
                  <span className="text-xs font-normal text-muted-foreground">— click any text to edit</span>
                </span>
                <span className="page-fit-badge">
                  {fitsPage ? (
                    <Badge className="bg-success text-success-foreground">Fits 1 page ✓</Badge>
                  ) : contentHeight === 0 ? null : (
                    <Badge variant="destructive">Overflows by ~{overflowLines} line{overflowLines === 1 ? "" : "s"}</Badge>
                  )}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex justify-center bg-slate-100 p-8 rounded-md overflow-auto">
                <div
                  className="relative bg-white shadow-[0_4px_24px_rgba(0,0,0,0.08)] border border-slate-200"
                  style={{
                    width: `${8.5 * 96}px`,
                    minHeight: `${PAGE_HEIGHT_PX}px`,
                    padding: `${0.35 * 96}px`,
                  }}
                >
                  <ResumeDocument ref={docRef} resume={resume} editable onChange={(next) => setResume(sanitizeResume(next))} />
                  {/* Page break overlay */}
                  <div
                    className="page-break-indicator pointer-events-none absolute left-0 right-0"
                    style={{
                      top: `${PAGE_HEIGHT_PX}px`,
                      borderTop: "2px dashed hsl(var(--destructive))",
                    }}
                  >
                    {overflowPx > 0 && (
                      <div className="absolute right-2 -top-2 -translate-y-full bg-destructive text-destructive-foreground text-[10px] font-medium px-1.5 py-0.5 rounded">
                        Page 2 →
                      </div>
                    )}
                  </div>
                </div>
              </div>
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

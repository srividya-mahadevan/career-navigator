import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Loader2, Wand2, ExternalLink, Check, X, Save, FileText, FileDown,
  RefreshCw, Sparkles, Building2, MapPin, Globe, Clock, ChevronDown, History, AlertCircle, CheckCircle2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Job, Suggestion, TailoredResume } from "@/lib/types";
import { cn } from "@/lib/utils";
import ResumeDocument from "@/components/ResumeDocument";
import { sanitizeResume, FULL_NAME } from "@/lib/sanitizeResume";
import { exportResumeDocx } from "@/lib/exportDocx";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import SimplicityAudit, { computeFlags } from "@/components/SimplicityAudit";
import KeywordGap from "@/components/KeywordGap";
import InterviewCheatSheet, { type TalkingPoints } from "@/components/InterviewCheatSheet";
import MatchGrade from "@/components/MatchGrade";
import AtsPlainText from "@/components/AtsPlainText";
import CoverageProgress from "@/components/CoverageProgress";
import { compareToResume } from "@/lib/jdAnalysis";
import { applySuggestionToResume, isAutoResolved } from "@/lib/applySuggestion";

interface PrevTailored {
  id: string;
  created_at: string;
  tailored_text: string;
  tailored_json: TailoredResume | null;
  live_instructions: string | null;
}

const PAGE_HEIGHT_PX = (11 - 0.35 * 2) * 96;
const LINE_HEIGHT_PX = 18;

const QUICK_JARGON = [
  "synergy","leverage","holistic","ideate","paradigm","robust","seamless",
  "mission-critical","best-in-class","thought leader","drive value","north star","stakeholder alignment",
];
function quickGrade(jd: string, resume: TailoredResume): string {
  const hits = compareToResume(jd, resume, 25);
  const present = hits.filter((h) => h.status === "present").length;
  const partial = hits.filter((h) => h.status === "partial").length;
  const kw = hits.length ? (present + 0.5 * partial) / hits.length : 1;
  const bullets = resume.experience.flatMap((r) => r.bullets);
  const issues = bullets.filter(
    (b) => b.trim().split(/\s+/).length > 25 || QUICK_JARGON.some((j) => b.toLowerCase().includes(j)),
  ).length;
  const sim = bullets.length ? Math.max(0, 1 - issues / bullets.length) : 1;
  const score = Math.round(100 * (0.7 * kw + 0.3 * sim));
  if (score >= 97) return "A+";
  if (score >= 93) return "A";
  if (score >= 87) return "B+";
  if (score >= 80) return "B";
  if (score >= 73) return "C+";
  if (score >= 65) return "C";
  if (score >= 55) return "D";
  return "F";
}

const formatWorkType = (wt?: string | null) => {
  if (!wt) return null;
  const lc = wt.toLowerCase();
  if (lc.includes("remote")) return "Remote";
  if (lc.includes("hybrid")) return "Hybrid";
  if (lc.includes("onsite") || lc.includes("on-site") || lc.includes("on site")) return "On-site";
  return wt;
};

export default function Tailor() {
  const params = useParams<{ jobId: string }>();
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
  const [descExpanded, setDescExpanded] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [talkingPoints, setTalkingPoints] = useState<TalkingPoints | null>(null);
  const [atsView, setAtsView] = useState(false);
  const [appliedInstructions, setAppliedInstructions] = useState<string>("");
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);

  const loadPrevious = useCallback(async (id: string) => {
    const { data } = await supabase
      .from("tailored_resumes")
      .select("id, created_at, tailored_text, tailored_json, live_instructions")
      .eq("job_id", id)
      .order("created_at", { ascending: false })
      .limit(10);
    setPrevious((data ?? []) as unknown as PrevTailored[]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      // Resolve which job to show: use :jobId if present, else latest scraped.
      let j: Job | null = null;
      if (params.jobId) {
        const { data } = await supabase.from("jobs").select("*").eq("id", params.jobId).maybeSingle();
        j = (data as Job | null) ?? null;
      } else {
        const { data } = await supabase
          .from("jobs")
          .select("*")
          .order("first_seen_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        j = (data as Job | null) ?? null;
      }
      const { data: s } = await supabase.from("settings").select("base_resume").eq("id", 1).maybeSingle();
      if (cancelled) return;
      setJob(j);
      setBaseResume(s?.base_resume ?? "");
      // Reset per-job state
      setSuggestions([]);
      setShowAllSuggestions(false);
      setResume(null);
      setDecisions({});
      setEdited({});
      setDescExpanded(false);
      setInstructions("");
      setTalkingPoints(null);
      setAppliedInstructions("");
      setAtsView(false);
      if (j) await loadPrevious(j.id);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [params.jobId, loadPrevious]);

  const generate = async () => {
    if (!job) return;
    if (!baseResume.trim()) {
      toast.error("Add your master resume in Settings → Master Resume first");
      return;
    }
    setGenerating(true);
    try {
      // Compute red gaps + simplicity flags from the CURRENT resume (if any) so the
      // AI can re-prioritize. On first generate, both will be empty and the AI does a normal pass.
      const redGaps = resume && job.description
        ? compareToResume(job.description, resume, 25).filter((h) => h.status === "missing").map((h) => h.term)
        : [];
      const simplicityFlags = resume ? computeFlags(resume) : [];
      // Compute a match-grade hint from the current resume so the AI can switch
      // between Heavy Structural Changes (low grade) and High-Level Polishing (A/A+).
      const matchGradeHint = resume && job.description
        ? quickGrade(job.description, resume)
        : undefined;
      const trimmedInstr = instructions.trim();
      const { data, error } = await supabase.functions.invoke("tailor-resume", {
        body: {
          job_id: job.id,
          instructions: trimmedInstr || undefined,
          red_gaps: redGaps,
          simplicity_flags: simplicityFlags,
          match_grade_hint: matchGradeHint,
        },
      });
      if (error) throw error;
      const result = data as {
        suggestions: Suggestion[];
        resume: TailoredResume;
        talking_points?: TalkingPoints;
        provider?: string;
        warning?: string;
      };
      setSuggestions(result.suggestions ?? []);
      setResume(result.resume ? sanitizeResume(result.resume) : null);
      setTalkingPoints(result.talking_points ?? null);
      setAppliedInstructions(trimmedInstr);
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

  const handleSimplify = useCallback(async (bullet: string): Promise<string> => {
    try {
      const { data, error } = await supabase.functions.invoke("simplify-bullet", {
        body: { bullet, jobTitle: job?.title, jobDescription: job?.description ?? "" },
      });
      if (error) throw error;
      const next = (data as { rewritten?: string })?.rewritten?.trim();
      if (!next) throw new Error("Empty rewrite");
      return next;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Simplify failed");
      throw e;
    }
  }, [job]);

  const handleApplyBullet = useCallback((ri: number, bi: number, newText: string) => {
    setResume((prev) => {
      if (!prev) return prev;
      const next: TailoredResume = {
        ...prev,
        experience: prev.experience.map((r, i) =>
          i === ri ? { ...r, bullets: r.bullets.map((b, j) => (j === bi ? newText : b)) } : r,
        ),
      };
      return sanitizeResume(next);
    });
    toast.success("Bullet replaced");
  }, []);

  const save = async () => {
    if (!job) return;
    const accepted = suggestions
      .filter((s) => decisions[s.id] === "accepted")
      .map((s) => ({ ...s, new_text: edited[s.id] ?? s.new_text }));
    const { error } = await supabase.from("tailored_resumes").insert([{
      job_id: job.id,
      tailored_text: finalText,
      tailored_json: resume as unknown as never,
      accepted_suggestions: accepted as unknown as never,
      live_instructions: instructions.trim() || null,
    }]);
    if (error) toast.error(error.message);
    else {
      toast.success("Tailored resume saved");
      await loadPrevious(job.id);
    }
  };

  // Auto-resolved = original_text no longer present in resume.
  const autoResolvedIds = useMemo(() => {
    if (!resume) return new Set<string>();
    const ids = new Set<string>();
    suggestions.forEach((s) => {
      if (decisions[s.id] !== "accepted" && decisions[s.id] !== "rejected" && isAutoResolved(s, resume)) {
        ids.add(s.id);
      }
    });
    return ids;
  }, [suggestions, decisions, resume]);

  const [resolvedOpen, setResolvedOpen] = useState(false);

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
        <Card className="p-10 text-center max-w-xl mx-auto">
          <Wand2 className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <h3 className="font-semibold mb-1">No jobs yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Run a scan in the Job Feed to pull roles, then come back here to tailor your resume.
          </p>
          <Button onClick={() => navigate("/")}>Go to Job Feed</Button>
        </Card>
      </div>
    );
  }

  const isResolved = (id: string) =>
    decisions[id] === "accepted" || decisions[id] === "rejected" || autoResolvedIds.has(id);

  const activeSuggestions = suggestions.filter((s) => !isResolved(s.id));
  const resolvedSuggestions = suggestions.filter((s) => isResolved(s.id));
  const pendingCount = activeSuggestions.length;

  const handleAccept = (s: Suggestion) => {
    setDecisions((d) => ({ ...d, [s.id]: "accepted" }));
    if (resume) {
      const next = applySuggestionToResume(resume, s, edited[s.id] ?? s.new_text);
      setResume(sanitizeResume(next));
    }
  };

  const handleReject = (s: Suggestion) => {
    setDecisions((d) => ({ ...d, [s.id]: "rejected" }));
  };

  const handleUndo = (s: Suggestion) => {
    setDecisions((d) => ({ ...d, [s.id]: "pending" }));
  };

  const workTypeLabel = formatWorkType(job.work_type);
  const isRemoteNA = job.scope === "remote_na";
  const description = job.description ?? "";
  const showReadMore = description.length > 360;

  return (
    <div className="flex-1 overflow-auto bg-background">
      {/* Header */}
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-4 flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <button onClick={() => navigate("/")} className="hover:text-foreground transition-colors">
                Job Feed
              </button>
              <span>›</span>
              <span className="text-foreground font-medium truncate">{job.title}</span>
              {job.company && (
                <>
                  <span>—</span>
                  <span className="truncate">{job.company}</span>
                </>
              )}
            </nav>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground mt-1.5">{job.title}</h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap text-sm">
              <span className="text-muted-foreground">{job.company}</span>
              {pendingCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-xs font-medium">
                  <Clock className="h-3 w-3" />
                  {pendingCount} suggestion{pendingCount === 1 ? "" : "s"} pending
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={save} disabled={!resume} className="gap-1.5">
              <Save className="h-4 w-4" /> Save
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!resume} className="gap-1.5">
              <FileText className="h-4 w-4" /> PDF
            </Button>
            <Button variant="outline" size="sm" onClick={exportDocx} disabled={!resume} className="gap-1.5">
              <FileDown className="h-4 w-4" /> DOCX
            </Button>
            <Button size="sm" onClick={generate} disabled={generating} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {resume ? "Regenerate" : "Generate"}
            </Button>
          </div>
        </div>
      </header>

      <div className="p-8 space-y-6">
        {/* Two-column workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Job Description */}
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Job Description</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">Source: LinkedIn</p>
                </div>
                <Button asChild variant="outline" size="sm" className="gap-1.5 h-8">
                  <a href={job.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" /> Open
                  </a>
                </Button>
              </div>
              <div className="flex items-center gap-x-4 gap-y-2 flex-wrap text-xs text-muted-foreground mt-3">
                {job.company && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" /> {job.company}
                  </span>
                )}
                {job.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {job.location}
                  </span>
                )}
                {workTypeLabel && (
                  <span className="inline-flex items-center rounded-full bg-pink-50 text-pink-700 border border-pink-200 px-2 py-0.5 text-[11px] font-medium">
                    {workTypeLabel}
                  </span>
                )}
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
                    isRemoteNA
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-amber-50 text-amber-700 border-amber-200",
                  )}
                >
                  <Globe className="h-3 w-3" />
                  {isRemoteNA ? "Remote NA" : "Local GTA"}
                </span>
              </div>
              {job.status === "new" && (
                <div className="mt-2">
                  <span className="inline-flex items-center rounded-full bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 text-[11px] font-medium">
                    New
                  </span>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <div
                className={cn(
                  "text-sm whitespace-pre-wrap text-muted-foreground leading-relaxed",
                  !descExpanded && showReadMore && "line-clamp-6",
                )}
              >
                {description || "No description available."}
              </div>
              {showReadMore && (
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="mt-2 text-sm text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-1"
                >
                  <ChevronDown className={cn("h-4 w-4 transition-transform", descExpanded && "rotate-180")} />
                  {descExpanded ? "Show less" : "Read more"}
                </button>
              )}
            </CardContent>
          </Card>

          {/* AI Suggestions */}
          <div className="space-y-4">
            {appliedInstructions && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900 flex items-start gap-2 sticky top-[88px] z-[5] no-print">
                <Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-600" />
                <div>
                  <span className="font-semibold">Lens used: </span>
                  <span>{appliedInstructions}</span>
                </div>
              </div>
            )}
            <Card className="rounded-xl">
              <CardHeader className="pb-3">
                <h2 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  Specific Instructions for this Version
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Optional — passed to the AI as a top-priority constraint.
                </p>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Focus on RAG experience and B2B SaaS GTM launches"
                  rows={3}
                  className="resize-none text-sm"
                />
              </CardContent>
            </Card>

            <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-foreground inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  AI Suggestions
                </h2>
                {suggestions.length > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-xs font-medium">
                    {pendingCount} pending
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {suggestions.length === 0 ? (
                <div className="text-center py-8">
                  <Wand2 className="h-9 w-9 text-muted-foreground mx-auto mb-3" />
                  <h3 className="font-semibold mb-1">Ready to tailor</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    {baseResume.trim()
                      ? "Generate AI suggestions to align your resume with this role."
                      : "Add your master resume in Settings first."}
                  </p>
                  {baseResume.trim() ? (
                    <Button onClick={generate} disabled={generating} className="bg-blue-600 hover:bg-blue-700 text-white">
                      {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wand2 className="h-4 w-4 mr-2" />}
                      Generate Tailored Resume
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to="/settings"><FileText className="h-4 w-4 mr-2" /> Edit master resume</Link>
                    </Button>
                  )}
                </div>
              ) : (
                (() => {
                  const CATS: Array<"Critical" | "Strategic" | "Refinement"> = ["Critical", "Strategic", "Refinement"];
                  const catStyle: Record<string, { dot: string; pill: string; label: string }> = {
                    Critical:   { dot: "bg-red-500",   pill: "bg-red-50 text-red-700 border-red-200",       label: "text-red-700" },
                    Strategic:  { dot: "bg-blue-500",  pill: "bg-blue-50 text-blue-700 border-blue-200",    label: "text-blue-700" },
                    Refinement: { dot: "bg-slate-400", pill: "bg-slate-50 text-slate-700 border-slate-200", label: "text-slate-700" },
                  };
                  const typeStyle: Record<string, string> = {
                    "Keyword Gap":          "bg-amber-50 text-amber-800 border-amber-200",
                    "Messaging Simplicity": "bg-violet-50 text-violet-800 border-violet-200",
                    "Executive Impact":     "bg-emerald-50 text-emerald-800 border-emerald-200",
                    "Narrative Pivot":      "bg-indigo-50 text-indigo-800 border-indigo-200",
                  };
                  const grouped: Record<string, Suggestion[]> = { Critical: [], Strategic: [], Refinement: [] };
                  activeSuggestions.forEach((s) => {
                    const c = (s.category && grouped[s.category]) ? s.category : "Refinement";
                    grouped[c].push(s);
                  });
                  // Ordered list (Critical → Strategic → Refinement)
                  const ordered = CATS.flatMap((c) => grouped[c].map((s) => ({ s, c })));
                  const COLLAPSED = 6;
                  const isLong = ordered.length > COLLAPSED;
                  const visible = isLong && !showAllSuggestions ? ordered.slice(0, COLLAPSED) : ordered;
                  // Re-group the visible slice for rendering with section headers
                  const visibleByCat: Record<string, Array<{ s: Suggestion; c: string }>> = { Critical: [], Strategic: [], Refinement: [] };
                  visible.forEach((x) => visibleByCat[x.c].push(x));

                  return (
                    <>
                      <div
                        className={cn(
                          "space-y-4 pr-1",
                          isLong && showAllSuggestions && "max-h-[640px] overflow-y-auto",
                        )}
                      >
                        {CATS.map((cat) => {
                          const items = visibleByCat[cat];
                          if (!items.length) return null;
                          const totalInCat = grouped[cat].length;
                          const cs = catStyle[cat];
                          return (
                            <div key={cat} className="space-y-2">
                              <div className="flex items-center gap-2">
                                <span className={cn("h-1.5 w-1.5 rounded-full", cs.dot)} />
                                <span className={cn("text-[10px] font-semibold tracking-widest uppercase", cs.label)}>
                                  {cat}
                                </span>
                                <span className={cn("text-[10px] rounded-full border px-1.5 py-0.5 font-medium", cs.pill)}>
                                  {totalInCat}
                                </span>
                              </div>
                              {items.map(({ s }) => {
                                const state = decisions[s.id] ?? "pending";
                                return (
                                  <div
                                    key={s.id}
                                    className={cn(
                                      "rounded-lg border bg-card p-3 transition-colors",
                                      state === "rejected" && "opacity-60",
                                    )}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase truncate">
                                          {s.section}
                                        </span>
                                        {s.type && (
                                          <span className={cn("text-[10px] rounded-full border px-1.5 py-0.5 font-medium whitespace-nowrap", typeStyle[s.type] ?? "bg-slate-50 text-slate-700 border-slate-200")}>
                                            {s.type}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleAccept(s)}
                                          className={cn(
                                            "h-7 w-7 rounded-full flex items-center justify-center border transition-colors",
                                            state === "accepted"
                                              ? "bg-green-600 border-green-600 text-white"
                                              : "border-green-200 text-green-600 hover:bg-green-50",
                                          )}
                                          aria-label="Accept suggestion"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleReject(s)}
                                          className={cn(
                                            "h-7 w-7 rounded-full flex items-center justify-center border transition-colors",
                                            state === "rejected"
                                              ? "bg-red-600 border-red-600 text-white"
                                              : "border-red-200 text-red-600 hover:bg-red-50",
                                          )}
                                          aria-label="Reject suggestion"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="rounded-md bg-red-50 text-red-900/80 px-3 py-2 text-sm line-through whitespace-pre-wrap mb-2">
                                      {s.original_text}
                                    </div>
                                    <div
                                      contentEditable
                                      suppressContentEditableWarning
                                      onBlur={(e) => {
                                        const next = e.currentTarget.innerText.trim();
                                        setEdited((m) => ({ ...m, [s.id]: next }));
                                      }}
                                      className="rounded-md bg-green-50 text-green-900 px-3 py-2 text-sm whitespace-pre-wrap outline-none focus:ring-2 focus:ring-green-300"
                                    >
                                      {edited[s.id] ?? s.new_text}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                      {isLong && (
                        <div className="pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() => setShowAllSuggestions((v) => !v)}
                          >
                            {showAllSuggestions ? "Show less" : `Show all (${ordered.length})`}
                          </Button>
                        </div>
                      )}
                    </>
                  );
                })()
              )}

              {resolvedSuggestions.length > 0 && (
                <div className="pt-3 border-t border-border mt-3">
                  <button
                    type="button"
                    onClick={() => setResolvedOpen((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Resolved ({resolvedSuggestions.length})
                    </span>
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", resolvedOpen && "rotate-180")} />
                  </button>
                  {resolvedOpen && (
                    <ul className="mt-2 space-y-1.5">
                      {resolvedSuggestions.map((s) => {
                        const reason =
                          decisions[s.id] === "accepted"
                            ? "Accepted"
                            : decisions[s.id] === "rejected"
                              ? "Rejected"
                              : "Auto-resolved";
                        const canUndo = decisions[s.id] === "accepted" || decisions[s.id] === "rejected";
                        return (
                          <li key={s.id} className="flex items-center justify-between gap-2 text-xs rounded-md border border-border bg-muted/30 px-2.5 py-1.5">
                            <span className="truncate text-muted-foreground">
                              <span className="font-medium text-foreground">{s.section}</span>
                              {s.type ? ` · ${s.type}` : ""}
                              <span className="ml-2 text-[10px] uppercase tracking-wider text-emerald-700">{reason}</span>
                            </span>
                            {canUndo && (
                              <button
                                type="button"
                                onClick={() => handleUndo(s)}
                                className="text-[11px] font-medium text-blue-600 hover:text-blue-700 shrink-0"
                              >
                                Undo
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </CardContent>
            </Card>
          </div>
        </div>

        {/* Coverage Progress + Executive Export */}
        {resume && (
          <CoverageProgress
            resume={resume}
            jobDescription={job.description ?? ""}
            onExport={exportDocx}
          />
        )}

        {/* Match Grade */}
        {resume && (
          <MatchGrade resume={resume} jobDescription={job.description ?? ""} />
        )}

        {/* Resume Preview */}
        {resume && (
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Resume Preview</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {atsView
                      ? "ATS plain-text view — what parsers actually read."
                      : "Click any text to edit inline · Changes auto-sanitize name and location"}
                  </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 no-print">
                    <Switch id="ats-view" checked={atsView} onCheckedChange={setAtsView} />
                    <Label htmlFor="ats-view" className="text-xs font-medium cursor-pointer">ATS View</Label>
                  </div>
                  {!atsView && (
                    <span className="page-fit-badge">
                      {fitsPage ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 text-xs font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Fits one page
                        </span>
                      ) : contentHeight === 0 ? null : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 text-xs font-medium">
                          <AlertCircle className="h-3.5 w-3.5" /> Exceeds one page (~{overflowLines} line{overflowLines === 1 ? "" : "s"})
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {atsView ? (
                <AtsPlainText resume={resume} />
              ) : (
                <div className="flex justify-center bg-slate-100 p-8 rounded-lg overflow-auto">
                  <div
                    className="relative bg-white shadow-[0_4px_24px_rgba(0,0,0,0.08)] border border-slate-200"
                    style={{
                      width: `${8.5 * 96}px`,
                      minHeight: `${PAGE_HEIGHT_PX}px`,
                      padding: `${0.35 * 96}px`,
                    }}
                  >
                    <ResumeDocument ref={docRef} resume={resume} editable onChange={(next) => setResume(sanitizeResume(next))} />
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
              )}
            </CardContent>
          </Card>
        )}

        {/* Strategic insights */}
        {resume && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SimplicityAudit resume={resume} onSimplify={handleSimplify} onApply={handleApplyBullet} />
            <KeywordGap jobDescription={job.description ?? ""} resume={resume} baseResume={baseResume} />
          </div>
        )}
        {talkingPoints && <InterviewCheatSheet points={talkingPoints} />}

        {/* Saved versions */}
        {previous.length > 0 && (
          <Card className="rounded-xl">
            <button
              type="button"
              onClick={() => setVersionsOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-6 py-4 hover:bg-accent/30 rounded-xl transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <History className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Saved versions for this job</span>
                <Badge variant="secondary" className="h-5">{previous.length}</Badge>
              </div>
              <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", versionsOpen && "rotate-180")} />
            </button>
            {versionsOpen && (
              <CardContent className="pt-0 space-y-2">
                {previous.map((p) => (
                  <details key={p.id} className="border border-border rounded-md">
                    <summary className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0">Saved {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}</span>
                        {p.live_instructions && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 text-[11px] font-medium truncate max-w-[280px]">
                            <Sparkles className="h-3 w-3 shrink-0" />
                            <span className="truncate">{p.live_instructions}</span>
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0">{new Date(p.created_at).toLocaleString()}</span>
                    </summary>
                    <pre className="whitespace-pre-wrap text-xs font-mono p-3 border-t border-border max-h-[400px] overflow-auto">
                      {p.tailored_text}
                    </pre>
                  </details>
                ))}
              </CardContent>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

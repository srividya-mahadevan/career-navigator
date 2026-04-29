import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Loader2, Wand2, ExternalLink, Check, X, Save, FileText, FileDown,
  RefreshCw, Sparkles, Building2, MapPin, Globe, ChevronDown, History,
  AlertCircle, CheckCircle2, MoreHorizontal, PanelRightOpen, PanelRightClose,
  Inbox, Undo2,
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
import { compareToResume, extractStrategicKeywords } from "@/lib/jdAnalysis";
import { applySuggestionToResume, isAutoResolved } from "@/lib/applySuggestion";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

interface PrevTailored {
  id: string;
  created_at: string;
  tailored_text: string;
  tailored_json: TailoredResume | null;
  live_instructions: string | null;
}

// 1-inch margins (Word-equivalent) — keep WYSIWYG with the exported DOCX.
const PAGE_MARGIN_IN = 1;
const PAGE_HEIGHT_PX = (11 - PAGE_MARGIN_IN * 2) * 96;
const PAGE_WIDTH_PX = 8.5 * 96;
const DOC_INNER_WIDTH_PX = (8.5 - PAGE_MARGIN_IN * 2) * 96;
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

type Filter = "all" | "Critical" | "Strategic" | "Refinement" | "resolved";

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
  const [filter, setFilter] = useState<Filter>("all");
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
  const [ignoredKeywords, setIgnoredKeywords] = useState<Set<string>>(new Set());
  const [manualCopy, setManualCopy] = useState<{ open: boolean; text: string }>({ open: false, text: "" });
  const [trimming, setTrimming] = useState(false);
  // Snapshot of resume taken at AI generation time. Used to detect *user* edits
  // for auto-resolve (so a fresh suggestion never auto-resolves on load).
  const [baselineResume, setBaselineResume] = useState<TailoredResume | null>(null);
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
      let j: Job | null = null;
      if (params.jobId) {
        const { data } = await supabase.from("jobs").select("*").eq("id", params.jobId).maybeSingle();
        j = (data as Job | null) ?? null;
      } else {
        const { data } = await supabase
          .from("jobs").select("*")
          .order("first_seen_at", { ascending: false }).limit(1).maybeSingle();
        j = (data as Job | null) ?? null;
      }
      const { data: s } = await supabase.from("settings").select("base_resume").eq("id", 1).maybeSingle();
      if (cancelled) return;
      setJob(j);
      setBaseResume(s?.base_resume ?? "");
      setSuggestions([]);
      setResume(null);
      setBaselineResume(null);
      setDecisions({});
      setEdited({});
      setDescExpanded(false);
      setInstructions("");
      setTalkingPoints(null);
      setAppliedInstructions("");
      setAtsView(false);
      setFilter("all");
      // Load any persisted dismissed keywords for this job
      if (j) {
        try {
          const raw = localStorage.getItem(`ignored-kw:${j.id}`);
          setIgnoredKeywords(raw ? new Set(JSON.parse(raw)) : new Set());
        } catch {
          setIgnoredKeywords(new Set());
        }
      } else {
        setIgnoredKeywords(new Set());
      }
      if (j) await loadPrevious(j.id);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [params.jobId, loadPrevious]);

  // Persist ignored keywords per-job
  useEffect(() => {
    if (!job) return;
    try {
      localStorage.setItem(`ignored-kw:${job.id}`, JSON.stringify(Array.from(ignoredKeywords)));
    } catch {
      /* ignore quota errors */
    }
  }, [ignoredKeywords, job]);

  const dismissKeyword = useCallback((term: string) => {
    setIgnoredKeywords((prev) => {
      const next = new Set(prev);
      next.add(term.toLowerCase());
      return next;
    });
  }, []);
  const restoreKeyword = useCallback((term: string) => {
    setIgnoredKeywords((prev) => {
      const next = new Set(prev);
      next.delete(term.toLowerCase());
      return next;
    });
  }, []);
  const resetIgnored = useCallback(() => setIgnoredKeywords(new Set()), []);

  const generate = async () => {
    if (!job) return;
    if (!baseResume.trim()) {
      toast.error("Add your master resume in Settings → Master Resume first");
      return;
    }
    setGenerating(true);
    try {
      // Smart Filter: feed the AI ONLY strategic keywords (no boilerplate),
      // and respect the user's dismissed keywords so the AI doesn't keep
      // resurrecting them.
      const allStrategic = job.description ? extractStrategicKeywords(job.description, 40) : [];
      const filteredStrategic = allStrategic.filter(({ term }) => !ignoredKeywords.has(term.toLowerCase()));
      const redGaps = resume
        ? compareToResume(job.description ?? "", resume, 40, ignoredKeywords)
            .filter((h) => h.status === "missing")
            .map((h) => h.term)
        : filteredStrategic.map((k) => k.term);
      const simplicityFlags = resume ? computeFlags(resume) : [];
      const matchGradeHint = resume && job.description ? quickGrade(job.description, resume) : undefined;
      // Numeric score for the 90+ Rule (server-side coaching suppression).
      let currentScore: number | undefined;
      if (resume && job.description) {
        const hits = compareToResume(job.description, resume, 25, ignoredKeywords);
        const present = hits.filter((h) => h.status === "present").length;
        const partial = hits.filter((h) => h.status === "partial").length;
        const kw = hits.length ? (present + 0.5 * partial) / hits.length : 1;
        const bullets = resume.experience.flatMap((r) => r.bullets);
        const sim = bullets.length ? Math.max(0, 1 - simplicityFlags.length / bullets.length) : 1;
        currentScore = Math.round(100 * (0.7 * kw + 0.3 * sim));
      }
      const trimmedInstr = instructions.trim();
      const { data, error } = await supabase.functions.invoke("tailor-resume", {
        body: {
          job_id: job.id,
          instructions: trimmedInstr || undefined,
          red_gaps: redGaps,
          simplicity_flags: simplicityFlags,
          match_grade_hint: matchGradeHint,
          current_score: currentScore,
          // Strategic keyword pool — the AI is told to ONLY reference these,
          // never the raw JD, when generating advice/actions.
          strategic_keywords: filteredStrategic.map((k) => k.term),
          ignored_keywords: Array.from(ignoredKeywords),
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
      const tailored = result.resume ? sanitizeResume(result.resume) : null;
      setSuggestions(result.suggestions ?? []);
      setResume(tailored);
      setBaselineResume(tailored); // snapshot for auto-resolve detection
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
      toast.error(e instanceof Error ? e.message : "Generation failed");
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

  const wordCount = useMemo(() => {
    if (!resume) return 0;
    const parts: string[] = [];
    const h = resume.header;
    parts.push([h.name, h.title, h.location, h.email, h.phone, h.linkedin, h.website].filter(Boolean).join(" "));
    if (resume.summary) parts.push(resume.summary);
    resume.experience.forEach((r) => {
      parts.push(r.title, r.company, r.location ?? "", r.start, r.end, ...r.bullets);
    });
    resume.education.forEach((e) => parts.push(e.degree, e.school, e.year ?? "", e.location ?? ""));
    parts.push(resume.skills.join(" "));
    resume.extras?.forEach((e) => parts.push(e.heading, ...e.items));
    return parts.join(" ").split(/\s+/).filter(Boolean).length;
  }, [resume]);

  const overLength = wordCount > 450;

  const trimFat = async () => {
    if (!job || !resume) return;
    setTrimming(true);
    try {
      const { data, error } = await supabase.functions.invoke("tailor-resume", {
        body: { job_id: job.id, mode: "trim", resume },
      });
      if (error) throw error;
      const next = (data as { resume?: TailoredResume })?.resume;
      if (!next) throw new Error("No resume returned");
      const sanitized = sanitizeResume(next);
      setResume(sanitized);
      const after = (() => {
        const parts: string[] = [];
        const h = sanitized.header;
        parts.push([h.name, h.title, h.location, h.email, h.phone, h.linkedin, h.website].filter(Boolean).join(" "));
        if (sanitized.summary) parts.push(sanitized.summary);
        sanitized.experience.forEach((r) => parts.push(r.title, r.company, r.location ?? "", r.start, r.end, ...r.bullets));
        sanitized.education.forEach((e) => parts.push(e.degree, e.school, e.year ?? "", e.location ?? ""));
        parts.push(sanitized.skills.join(" "));
        sanitized.extras?.forEach((e) => parts.push(e.heading, ...e.items));
        return parts.join(" ").split(/\s+/).filter(Boolean).length;
      })();
      toast.success(`Trimmed to ${after} words`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Trim failed");
    } finally {
      setTrimming(false);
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

  const handleTrimBullet = useCallback(async (ri: number, bi: number) => {
    setResume((prev) => prev); // no-op to ensure state ref
    const current = resume?.experience?.[ri]?.bullets?.[bi];
    if (!current) return;
    try {
      const { data, error } = await supabase.functions.invoke("simplify-bullet", {
        body: { bullet: current, jobTitle: job?.title, jobDescription: job?.description ?? "" },
      });
      if (error) throw error;
      const next = (data as { rewritten?: string })?.rewritten?.trim();
      if (!next) throw new Error("Empty rewrite");
      setResume((prev) => {
        if (!prev) return prev;
        const updated: TailoredResume = {
          ...prev,
          experience: prev.experience.map((r, i) =>
            i === ri ? { ...r, bullets: r.bullets.map((b, j) => (j === bi ? next : b)) } : r,
          ),
        };
        return sanitizeResume(updated);
      });
      toast.success(`Trimmed to ${next.length} chars`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Trim failed");
    }
  }, [resume, job]);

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

  // A suggestion is auto-resolved ONLY when its anchor was present in the
  // baseline (the AI's first tailored output) and is now gone — i.e. the user
  // actually edited that sentence after generation. Without this guard, fresh
  // suggestions whose new_text already lives in the baseline would skip
  // 'Pending' and land in 'Resolved' on load.
  const autoResolvedIds = useMemo(() => {
    if (!resume || !baselineResume) return new Set<string>();
    const ids = new Set<string>();
    suggestions.forEach((s) => {
      if (decisions[s.id] === "accepted" || decisions[s.id] === "rejected") return;
      const wasInBaseline = !isAutoResolved(s, baselineResume); // anchor present at gen time
      const goneNow = isAutoResolved(s, resume);
      if (wasInBaseline && goneNow) ids.add(s.id);
    });
    return ids;
  }, [suggestions, decisions, resume, baselineResume]);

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
  const counts = {
    Critical: activeSuggestions.filter((s) => s.category === "Critical").length,
    Strategic: activeSuggestions.filter((s) => s.category === "Strategic").length,
    Refinement: activeSuggestions.filter((s) => s.category === "Refinement").length,
  };

  const filtered =
    filter === "all" ? activeSuggestions
    : filter === "resolved" ? resolvedSuggestions
    : activeSuggestions.filter((s) => (s.category ?? "Refinement") === filter);

  const handleAccept = (s: Suggestion) => {
    if (!resume) return;
    const finalText = edited[s.id] ?? s.new_text;
    const { changed, resume: nextResume } = applySuggestionToResume(resume, s, finalText);
    if (!changed) {
      setManualCopy({ open: true, text: finalText });
      return;
    }
    setResume(sanitizeResume(nextResume));
    setDecisions((d) => ({ ...d, [s.id]: "accepted" }));
    toast.success("Edit applied to resume");
  };
  const handleReject = (s: Suggestion) => setDecisions((d) => ({ ...d, [s.id]: "rejected" }));
  const handleUndo = (s: Suggestion) => setDecisions((d) => ({ ...d, [s.id]: "pending" }));

  const workTypeLabel = formatWorkType(job.work_type);
  const isRemoteNA = job.scope === "remote_na";
  const description = job.description ?? "";

  const scoreSheet = resume && (
    <div className="space-y-5 p-5 overflow-y-auto h-full">
      <CoverageProgress
        resume={resume}
        jobDescription={description}
        onExport={exportDocx}
        ignoredKeywords={ignoredKeywords}
      />
      <MatchGrade resume={resume} jobDescription={description} ignoredKeywords={ignoredKeywords} onRegenerate={generate} regenerating={generating} />
      <KeywordGap
        jobDescription={description}
        resume={resume}
        baseResume={baseResume}
        ignoredKeywords={ignoredKeywords}
        onDismiss={dismissKeyword}
        onRestore={restoreKeyword}
        onResetIgnored={resetIgnored}
      />
      <SimplicityAudit resume={resume} onSimplify={handleSimplify} onApply={handleApplyBullet} />
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-background">
      {/* === Header === */}
      <header className="border-b border-border bg-background/95 backdrop-blur-sm shrink-0">
        <div className="px-6 lg:px-10 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <button onClick={() => navigate("/")} className="hover:text-foreground transition-colors">Job Feed</button>
              <span>›</span>
              <span className="text-foreground font-medium truncate">{job.title}</span>
            </nav>
            <h1 className="font-display text-[26px] font-semibold tracking-tight text-foreground mt-1 leading-tight">
              {job.title}
            </h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap text-sm">
              <span className="text-muted-foreground">{job.company}</span>
              {activeSuggestions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 text-warning px-2.5 py-0.5 text-[11px] font-medium border border-warning/20">
                  <Inbox className="h-3 w-3" /> {activeSuggestions.length} pending
                </span>
              )}
              {resume && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border",
                    overLength
                      ? "bg-destructive/10 text-destructive border-destructive/30"
                      : "bg-muted text-muted-foreground border-border",
                  )}
                  title={overLength ? "Resume exceeds 1-page limit (~450 words)" : "1-page word count"}
                >
                  <FileText className="h-3 w-3" /> {wordCount} words
                </span>
              )}
              {resume && overLength && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={trimFat}
                  disabled={trimming}
                  className="h-6 px-2 text-[11px] gap-1"
                >
                  {trimming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                  Trim Fat
                </Button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Right pane toggle (visible < xl) */}
            <Sheet open={scoreSheetOpen} onOpenChange={setScoreSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="xl:hidden gap-1.5" disabled={!resume}>
                  <PanelRightOpen className="h-4 w-4" /> Score
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full sm:max-w-md p-0">
                {scoreSheet}
              </SheetContent>
            </Sheet>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5" disabled={!resume}>
                  <MoreHorizontal className="h-4 w-4" /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={save}><Save className="h-4 w-4 mr-2" /> Save version</DropdownMenuItem>
                <DropdownMenuItem onClick={() => window.print()}><FileText className="h-4 w-4 mr-2" /> PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={exportDocx}><FileDown className="h-4 w-4 mr-2" /> DOCX</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a href={job.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4 mr-2" /> Open job
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" onClick={generate} disabled={generating} className="gap-1.5">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {resume ? "Regenerate" : "Generate"}
            </Button>
          </div>
        </div>
      </header>

      {/* === Workspace === */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {/* Mobile / tablet fallback (<lg): single scroll */}
        <div className="lg:hidden h-full overflow-y-auto p-4 space-y-4">
          <JobPanel job={job} description={description} workTypeLabel={workTypeLabel} isRemoteNA={isRemoteNA} descExpanded={descExpanded} setDescExpanded={setDescExpanded} />
          <InstructionsPanel value={instructions} onChange={setInstructions} applied={appliedInstructions} />
          <InboxPanel
            suggestions={suggestions}
            filtered={filtered}
            counts={counts}
            resolvedCount={resolvedSuggestions.length}
            filter={filter} setFilter={setFilter}
            decisions={decisions} edited={edited} setEdited={setEdited}
            onAccept={handleAccept} onReject={handleReject} onUndo={handleUndo}
            onGenerate={generate} generating={generating} hasResume={!!resume} hasBase={!!baseResume.trim()}
          />
          {resume && (
            <ResumePanel
              resume={resume} setResume={setResume} atsView={atsView} setAtsView={setAtsView}
              docRef={docRef} contentHeight={contentHeight} fitsPage={fitsPage} overflowLines={overflowLines} overflowPx={overflowPx}
              onTrim={handleTrimBullet}
            />
          )}
          {resume && scoreSheet}
          {talkingPoints && <InterviewCheatSheet points={talkingPoints} />}
          {previous.length > 0 && (
            <VersionsPanel previous={previous} versionsOpen={versionsOpen} setVersionsOpen={setVersionsOpen} />
          )}
        </div>

        {/* Desktop: 3 resizable panes */}
        <div className="hidden lg:block h-full">
          <ResizablePanelGroup direction="horizontal" autoSaveId="tailor-workspace">
            {/* LEFT */}
            <ResizablePanel defaultSize={28} minSize={22} maxSize={40}>
              <div className="h-full overflow-y-auto border-r border-border bg-secondary/30">
                <div className="p-5 space-y-5">
                  <JobPanel job={job} description={description} workTypeLabel={workTypeLabel} isRemoteNA={isRemoteNA} descExpanded={descExpanded} setDescExpanded={setDescExpanded} />
                  <InstructionsPanel value={instructions} onChange={setInstructions} applied={appliedInstructions} />
                  <InboxPanel
                    suggestions={suggestions}
                    filtered={filtered}
                    counts={counts}
                    resolvedCount={resolvedSuggestions.length}
                    filter={filter} setFilter={setFilter}
                    decisions={decisions} edited={edited} setEdited={setEdited}
                    onAccept={handleAccept} onReject={handleReject} onUndo={handleUndo}
                    onGenerate={generate} generating={generating} hasResume={!!resume} hasBase={!!baseResume.trim()}
                  />
                  {previous.length > 0 && (
                    <VersionsPanel previous={previous} versionsOpen={versionsOpen} setVersionsOpen={setVersionsOpen} />
                  )}
                </div>
              </div>
            </ResizablePanel>

            <ResizableHandle />

            {/* CENTER */}
            <ResizablePanel defaultSize={44} minSize={32}>
              <div className="h-full overflow-y-auto">
                {resume ? (
                  <ResumePanel
                    resume={resume} setResume={setResume} atsView={atsView} setAtsView={setAtsView}
                    docRef={docRef} contentHeight={contentHeight} fitsPage={fitsPage} overflowLines={overflowLines} overflowPx={overflowPx}
                    onTrim={handleTrimBullet}
                  />
                ) : (
                  <EmptyResume onGenerate={generate} generating={generating} hasBase={!!baseResume.trim()} />
                )}
                {talkingPoints && (
                  <div className="px-6 pb-6">
                    <InterviewCheatSheet points={talkingPoints} />
                  </div>
                )}
              </div>
            </ResizablePanel>

            <ResizableHandle />

            {/* RIGHT */}
            <ResizablePanel defaultSize={28} minSize={22} maxSize={40} className="hidden xl:block">
              <div className="h-full overflow-y-auto border-l border-border bg-secondary/30">
                {resume ? scoreSheet : (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    Generate a tailored resume to see your scorecard.
                  </div>
                )}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>

      <Dialog open={manualCopy.open} onOpenChange={(o) => setManualCopy((m) => ({ ...m, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Could not auto-apply</DialogTitle>
            <DialogDescription>Copy this text to paste manually:</DialogDescription>
          </DialogHeader>
          <Textarea readOnly value={manualCopy.text} rows={6} className="font-mono text-xs" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualCopy({ open: false, text: "" })}>Close</Button>
            <Button onClick={async () => {
              try {
                await navigator.clipboard.writeText(manualCopy.text);
                toast.success("Copied to clipboard");
              } catch {
                toast.error("Copy failed — select the text manually.");
              }
            }}>Copy text</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================================================ Sub-components ============================================================ */

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h3 className="font-display text-[15px] font-semibold tracking-tight text-foreground">{children}</h3>
      {action}
    </div>
  );
}

function JobPanel({
  job, description, workTypeLabel, isRemoteNA, descExpanded, setDescExpanded,
}: {
  job: Job; description: string; workTypeLabel: string | null; isRemoteNA: boolean;
  descExpanded: boolean; setDescExpanded: (b: boolean | ((v: boolean) => boolean)) => void;
}) {
  const showReadMore = description.length > 280;
  return (
    <section>
      <SectionTitle>
        Role
      </SectionTitle>
      <div className="space-y-2">
        <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap text-xs text-muted-foreground">
          {job.company && <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {job.company}</span>}
          {job.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {job.location}</span>}
          {workTypeLabel && (
            <span className="inline-flex items-center rounded-full bg-accent text-accent-foreground border border-border px-2 py-0.5 text-[10px] font-medium">
              {workTypeLabel}
            </span>
          )}
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border",
            isRemoteNA ? "bg-primary-soft text-primary border-primary/20" : "bg-warning/10 text-warning border-warning/20")}>
            <Globe className="h-3 w-3" /> {isRemoteNA ? "Remote NA" : "Local GTA"}
          </span>
        </div>
        <div className={cn("text-[13px] leading-relaxed text-muted-foreground whitespace-pre-wrap", !descExpanded && showReadMore && "line-clamp-5")}>
          {description || "No description available."}
        </div>
        {showReadMore && (
          <button type="button" onClick={() => setDescExpanded((v) => !v)}
            className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            <ChevronDown className={cn("h-3 w-3 transition-transform", descExpanded && "rotate-180")} />
            {descExpanded ? "Show less" : "Read more"}
          </button>
        )}
      </div>
    </section>
  );
}

function InstructionsPanel({
  value, onChange, applied,
}: { value: string; onChange: (v: string) => void; applied: string }) {
  return (
    <section>
      <SectionTitle>Lens</SectionTitle>
      {applied && (
        <div className="mb-2 rounded-md border border-primary/20 bg-primary-soft px-2.5 py-1.5 text-[11px] text-primary">
          <span className="font-semibold">Active: </span>{applied}
        </div>
      )}
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. Focus on RAG and B2B SaaS GTM launches"
        rows={2}
        className="resize-none text-[13px] bg-card"
      />
    </section>
  );
}

function InboxPanel({
  suggestions, filtered, counts, resolvedCount,
  filter, setFilter, decisions, edited, setEdited,
  onAccept, onReject, onUndo, onGenerate, generating, hasResume, hasBase,
}: {
  suggestions: Suggestion[]; filtered: Suggestion[];
  counts: { Critical: number; Strategic: number; Refinement: number }; resolvedCount: number;
  filter: Filter; setFilter: (f: Filter) => void;
  decisions: Record<string, string>; edited: Record<string, string>;
  setEdited: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onAccept: (s: Suggestion) => void; onReject: (s: Suggestion) => void; onUndo: (s: Suggestion) => void;
  onGenerate: () => void; generating: boolean; hasResume: boolean; hasBase: boolean;
}) {
  if (suggestions.length === 0) {
    const optimized = hasResume && hasBase;
    return (
      <section>
        <SectionTitle>Suggestions</SectionTitle>
        <div className="rounded-lg border border-dashed border-border bg-card p-6 text-center">
          {optimized ? (
            <>
              <CheckCircle2 className="h-7 w-7 text-success mx-auto mb-2" />
              <p className="text-sm font-medium text-foreground mb-1">Resume optimized.</p>
              <p className="text-[11px] text-muted-foreground mb-3">No gaps detected. Regenerate after editing the JD or your resume.</p>
              <Button size="sm" variant="outline" onClick={onGenerate} disabled={generating}>
                {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
                Regenerate
              </Button>
            </>
          ) : (
            <>
              <Wand2 className="h-7 w-7 text-muted-foreground mx-auto mb-2" />
              <p className="text-xs text-muted-foreground mb-3">
                {hasBase ? "Generate AI suggestions to align your resume." : "Add your master resume in Settings first."}
              </p>
              {hasBase ? (
                <Button size="sm" onClick={onGenerate} disabled={generating}>
                  {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Wand2 className="h-3.5 w-3.5 mr-1" />}
                  Generate
                </Button>
              ) : (
                <Button size="sm" variant="outline" asChild><Link to="/settings">Open Settings</Link></Button>
              )}
            </>
          )}
        </div>
      </section>
    );
  }

  const tabs: Array<{ key: Filter; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.Critical + counts.Strategic + counts.Refinement },
    { key: "Critical", label: "Critical", count: counts.Critical },
    { key: "Strategic", label: "Strategic", count: counts.Strategic },
    { key: "Refinement", label: "Refine", count: counts.Refinement },
    { key: "resolved", label: "Resolved", count: resolvedCount },
  ];

  const catDot: Record<string, string> = {
    Critical: "bg-destructive", Strategic: "bg-primary", Refinement: "bg-muted-foreground/40",
  };

  return (
    <section>
      <SectionTitle action={
        <span className="text-[11px] text-muted-foreground">{suggestions.length} total</span>
      }>
        Suggestions
      </SectionTitle>
      {/* Filter bar */}
      <div className="flex items-center gap-1 mb-3 flex-wrap">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setFilter(t.key)}
            className={cn(
              "text-[11px] px-2.5 py-1 rounded-full border transition-colors inline-flex items-center gap-1.5",
              filter === t.key
                ? "bg-foreground text-background border-foreground"
                : "bg-card text-muted-foreground border-border hover:text-foreground",
            )}>
            {t.label}
            {t.count > 0 && (
              <span className={cn("rounded-full px-1 text-[10px] font-mono",
                filter === t.key ? "bg-background/20" : "bg-muted text-muted-foreground")}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-xs text-muted-foreground italic px-1">No items in this view.</div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card overflow-hidden">
          {filtered.map((s) => {
            const state = decisions[s.id] ?? "pending";
            const isResolvedRow = filter === "resolved";
            return (
              <li key={s.id} className={cn("p-3 transition-colors", state === "rejected" && "opacity-60")}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", catDot[s.category ?? "Refinement"])} />
                  <span className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase truncate">
                    {s.section}
                  </span>
                  {s.type && (
                    <span className="text-[10px] rounded-full border border-border bg-secondary px-1.5 py-0.5 font-medium text-muted-foreground whitespace-nowrap">
                      {s.type}
                    </span>
                  )}
                  {isResolvedRow && (
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-success">
                      {state === "accepted" ? "Accepted" : state === "rejected" ? "Rejected" : "Auto"}
                    </span>
                  )}
                </div>
                {s.original_text && (
                  <div className="text-[12px] line-through text-destructive/70 mb-1.5 leading-snug">
                    {s.original_text}
                  </div>
                )}
                <div
                  contentEditable={!isResolvedRow}
                  suppressContentEditableWarning
                  onBlur={(e) => {
                    const next = e.currentTarget.innerText.trim();
                    setEdited((m) => ({ ...m, [s.id]: next }));
                  }}
                  className={cn(
                    "text-[12px] text-foreground bg-success/5 border border-success/20 rounded px-2 py-1.5 leading-snug whitespace-pre-wrap outline-none",
                    !isResolvedRow && "focus:ring-2 focus:ring-success/40",
                  )}
                >
                  {edited[s.id] ?? s.new_text}
                </div>
                {!isResolvedRow ? (
                  <div className="flex items-center gap-2 mt-2">
                    <Button size="sm" className="h-7 px-2.5 gap-1 bg-success hover:bg-success/90 text-success-foreground"
                      onClick={() => onAccept(s)}>
                      <Check className="h-3 w-3" /> Apply Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2.5 gap-1 text-muted-foreground hover:text-destructive"
                      onClick={() => onReject(s)}>
                      <X className="h-3 w-3" /> Dismiss
                    </Button>
                  </div>
                ) : (
                  (state === "accepted" || state === "rejected") && (
                    <div className="flex items-center mt-2">
                      <Button size="sm" variant="ghost" className="h-7 px-2 gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() => onUndo(s)}>
                        <Undo2 className="h-3 w-3" /> Undo
                      </Button>
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ResumePanel({
  resume, setResume, atsView, setAtsView,
  docRef, contentHeight, fitsPage, overflowLines, overflowPx, onTrim,
}: {
  resume: TailoredResume; setResume: (r: TailoredResume) => void;
  atsView: boolean; setAtsView: (b: boolean) => void;
  docRef: React.RefObject<HTMLDivElement>;
  contentHeight: number; fitsPage: boolean; overflowLines: number; overflowPx: number;
  onTrim?: (ri: number, bi: number) => Promise<void> | void;
}) {
  return (
    <div className="p-6">
      {/* In-pane toolbar */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h3 className="font-display text-[15px] font-semibold tracking-tight">Live Resume</h3>
        <div className="flex items-center gap-3">
          {!atsView && (
            <span className="page-fit-badge">
              {fitsPage ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 text-success border border-success/20 px-2 py-0.5 text-[11px] font-medium">
                  <CheckCircle2 className="h-3 w-3" /> Fits one page
                </span>
              ) : contentHeight === 0 ? null : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20 px-2 py-0.5 text-[11px] font-medium">
                  <AlertCircle className="h-3 w-3" /> +{overflowLines} line{overflowLines === 1 ? "" : "s"}
                </span>
              )}
            </span>
          )}
          <div className="flex items-center gap-2 no-print">
            <Switch id="ats-view" checked={atsView} onCheckedChange={setAtsView} />
            <Label htmlFor="ats-view" className="text-xs font-medium cursor-pointer">ATS View</Label>
          </div>
        </div>
      </div>

      {atsView ? (
        <AtsPlainText resume={resume} />
      ) : (
        <div className="flex justify-center bg-secondary/40 p-6 rounded-lg overflow-auto">
          <div
            className="relative bg-white shadow-[0_8px_30px_rgba(15,30,60,0.08)] border border-border"
            style={{ width: `${PAGE_WIDTH_PX}px`, minHeight: `${11 * 96}px`, padding: `${PAGE_MARGIN_IN * 96}px` }}
          >
            <ResumeDocument ref={docRef} resume={resume} editable onChange={(next) => setResume(sanitizeResume(next))} onTrim={onTrim} />
            <div
              className="page-break-indicator pointer-events-none absolute left-0 right-0"
              style={{ top: `${PAGE_MARGIN_IN * 96 + PAGE_HEIGHT_PX}px`, borderTop: "2px dashed hsl(var(--destructive))" }}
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
    </div>
  );
}

function EmptyResume({ onGenerate, generating, hasBase }: { onGenerate: () => void; generating: boolean; hasBase: boolean }) {
  return (
    <div className="h-full flex items-center justify-center p-10">
      <div className="text-center max-w-sm">
        <div className="h-14 w-14 rounded-2xl bg-primary-soft text-primary mx-auto flex items-center justify-center mb-4">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-semibold mb-2">A tailored resume, in seconds</h2>
        <p className="text-sm text-muted-foreground mb-5">
          {hasBase
            ? "Generate to see a one-page resume aligned to this role, with live coverage scoring."
            : "Add your master resume in Settings to get started."}
        </p>
        {hasBase ? (
          <Button onClick={onGenerate} disabled={generating}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wand2 className="h-4 w-4 mr-2" />}
            Generate Tailored Resume
          </Button>
        ) : (
          <Button variant="outline" asChild><Link to="/settings">Open Settings</Link></Button>
        )}
      </div>
    </div>
  );
}

function VersionsPanel({
  previous, versionsOpen, setVersionsOpen,
}: { previous: PrevTailored[]; versionsOpen: boolean; setVersionsOpen: (b: boolean | ((v: boolean) => boolean)) => void }) {
  return (
    <section>
      <button type="button" onClick={() => setVersionsOpen((v) => !v)}
        className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors">
        <span className="inline-flex items-center gap-1.5">
          <History className="h-3.5 w-3.5" />
          Saved versions
          <Badge variant="secondary" className="h-4 text-[10px]">{previous.length}</Badge>
        </span>
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", versionsOpen && "rotate-180")} />
      </button>
      {versionsOpen && (
        <ul className="mt-2 space-y-1.5">
          {previous.map((p) => (
            <li key={p.id}>
              <details className="rounded-md border border-border bg-card">
                <summary className="flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer text-[11px]">
                  <span className="truncate">Saved {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}</span>
                  <span className="text-muted-foreground shrink-0">{new Date(p.created_at).toLocaleDateString()}</span>
                </summary>
                <pre className="whitespace-pre-wrap text-[10px] font-mono p-2.5 border-t border-border max-h-[300px] overflow-auto">
                  {p.tailored_text}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

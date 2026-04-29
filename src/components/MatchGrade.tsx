import { useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Award, CheckCircle2, Inbox, RefreshCw, Loader2 } from "lucide-react";
import { compareToResume } from "@/lib/jdAnalysis";
import type { TailoredResume } from "@/lib/types";
import { Button } from "@/components/ui/button";

const JARGON = [
  "synergy","synergies","leverage","leveraged","leveraging","stakeholder alignment","holistic",
  "ideate","unlock","paradigm","robust","seamless","mission-critical","best-in-class","thought leader",
  "drive value","north star","value proposition","cross-functional collaboration",
];
const STRONG = new Set([
  "led","launched","built","drove","grew","increased","reduced","shipped","designed","created","delivered",
  "scaled","owned","negotiated","closed","saved","cut","accelerated","tripled","doubled","secured","won",
  "authored","presented","analyzed","architected","spearheaded","established","optimized","produced",
  "generated","executed","managed","mentored",
]);

function gradeFor(score: number): { label: string; tone: string } {
  if (score >= 97) return { label: "A+", tone: "bg-emerald-600 text-white" };
  if (score >= 93) return { label: "A", tone: "bg-emerald-500 text-white" };
  if (score >= 87) return { label: "B+", tone: "bg-lime-500 text-white" };
  if (score >= 80) return { label: "B", tone: "bg-lime-600 text-white" };
  if (score >= 73) return { label: "C+", tone: "bg-amber-500 text-white" };
  if (score >= 65) return { label: "C", tone: "bg-amber-600 text-white" };
  if (score >= 55) return { label: "D", tone: "bg-orange-500 text-white" };
  return { label: "F", tone: "bg-red-600 text-white" };
}

export default function MatchGrade({
  resume,
  jobDescription,
  ignoredKeywords,
  onRegenerate,
  regenerating,
}: {
  resume: TailoredResume;
  jobDescription: string;
  ignoredKeywords?: Set<string>;
  onRegenerate?: () => void;
  regenerating?: boolean;
}) {
  const { score, grade, missingCount, kwPct, simPct, ignoredCount } = useMemo(() => {
    const hits = compareToResume(jobDescription, resume, 25, ignoredKeywords);
    const present = hits.filter((h) => h.status === "present").length;
    const partial = hits.filter((h) => h.status === "partial").length;
    const missing = hits.filter((h) => h.status === "missing");
    const kwScore = hits.length ? (present + 0.5 * partial) / hits.length : 1;

    const bullets = resume.experience.flatMap((r) => r.bullets);
    const longBullets = bullets.filter((b) => b.trim().split(/\s+/).length > 25);
    const jargonHits = bullets.filter((b) => JARGON.some((j) => b.toLowerCase().includes(j)));
    const strong = bullets.filter((b) => {
      const w = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
      return w && STRONG.has(w);
    }).length;
    const issues = longBullets.length + jargonHits.length;
    const cleanScore = bullets.length ? Math.max(0, 1 - issues / bullets.length) : 1;
    const verbScore = bullets.length ? strong / bullets.length : 1;
    const simScore = (cleanScore + verbScore) / 2;

    const composite = Math.round(100 * (0.7 * kwScore + 0.3 * simScore));
    const g = gradeFor(composite);

    return {
      score: composite,
      grade: g,
      missingCount: missing.length,
      kwPct: Math.round(kwScore * 100),
      simPct: Math.round(simScore * 100),
      ignoredCount: ignoredKeywords?.size ?? 0,
    };
  }, [resume, jobDescription, ignoredKeywords]);

  const optimized = score >= 90 && missingCount === 0;

  return (
    <Card className="rounded-xl no-print">
      <CardHeader className="pb-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Award className="h-4 w-4 text-blue-600" /> Competitive Match Grade
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          70% keyword density · 30% simplicity & verb strength
        </p>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-6 flex-wrap">
          <div className={`h-24 w-24 rounded-2xl ${grade.tone} flex items-center justify-center shadow-sm shrink-0`}>
            <span className="text-5xl font-extrabold tracking-tight leading-none">{grade.label}</span>
          </div>
          <div className="flex-1 min-w-[220px] space-y-2">
            <div className="text-sm">
              <span className="text-3xl font-semibold text-foreground">{score}</span>
              <span className="text-muted-foreground">/100</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <Bar label="Keyword density" pct={kwPct} />
              <Bar label="Simplicity & verbs" pct={simPct} />
            </div>
          </div>
        </div>

        {optimized ? (
          <div className="mt-4 rounded-lg border border-success/30 bg-success/5 p-3 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
            <span className="text-sm font-medium text-foreground">Resume optimized.</span>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/40 p-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm text-slate-800 inline-flex items-center gap-2">
              <Inbox className="h-4 w-4 text-blue-600 shrink-0" />
              <span>
                {missingCount > 0
                  ? `${missingCount} keyword gap${missingCount === 1 ? "" : "s"} — see Suggestions inbox`
                  : "Open the Suggestions inbox to apply remaining edits"}
              </span>
            </div>
            {onRegenerate && (
              <Button size="sm" variant="outline" onClick={onRegenerate} disabled={regenerating} className="h-7 px-2 gap-1">
                {regenerating ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                Regenerate with AI
              </Button>
            )}
          </div>
        )}

        {ignoredCount > 0 && (
          <div className="mt-2 text-[11px] text-muted-foreground italic">
            {ignoredCount} keyword{ignoredCount === 1 ? "" : "s"} dismissed — score reflects the cleaned set.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Bar({ label, pct }: { label: string; pct: number }) {
  const tone = pct >= 80 ? "bg-emerald-500" : pct >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <div>
      <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
        <span>{label}</span>
        <span className="font-mono">{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

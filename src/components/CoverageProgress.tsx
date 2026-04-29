import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Award, FileDown, Lock } from "lucide-react";
import { compareToResume } from "@/lib/jdAnalysis";
import { computeFlags } from "@/components/SimplicityAudit";
import type { TailoredResume } from "@/lib/types";

const STRONG = new Set([
  "led","launched","built","drove","grew","increased","reduced","shipped","designed","created","delivered",
  "scaled","owned","negotiated","closed","saved","cut","accelerated","tripled","doubled","secured","won",
  "authored","presented","analyzed","architected","spearheaded","established","optimized","produced",
  "generated","executed","managed","mentored",
]);

const NUMERIC = /\d|\$|%/;
const THRESHOLD = 95;

export default function CoverageProgress({
  resume,
  jobDescription,
  onExport,
  exportDisabled,
  ignoredKeywords,
}: {
  resume: TailoredResume;
  jobDescription: string;
  onExport: () => void;
  exportDisabled?: boolean;
  ignoredKeywords?: Set<string>;
}) {
  const { keyword, simplicity, impact, optimized } = useMemo(() => {
    const hits = jobDescription ? compareToResume(jobDescription, resume, 25, ignoredKeywords) : [];
    const present = hits.filter((h) => h.status === "present").length;
    const partial = hits.filter((h) => h.status === "partial").length;
    const kw = hits.length ? Math.round(((present + 0.5 * partial) / hits.length) * 100) : 100;

    const flags = computeFlags(resume);
    const bullets = resume.experience.flatMap((r) => r.bullets);
    const sim = bullets.length ? Math.round(Math.max(0, 1 - flags.length / bullets.length) * 100) : 100;

    const impactful = bullets.filter((b) => {
      const first = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
      return first && STRONG.has(first) && NUMERIC.test(b);
    }).length;
    const imp = bullets.length ? Math.round((impactful / bullets.length) * 100) : 100;

    return {
      keyword: kw,
      simplicity: sim,
      impact: imp,
      optimized: kw >= THRESHOLD && sim >= THRESHOLD && imp >= THRESHOLD,
    };
  }, [resume, jobDescription, ignoredKeywords]);

  return (
    <Card className="rounded-xl no-print">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold">Coverage Progress</h2>
            {optimized && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold shadow-sm">
                <Award className="h-3.5 w-3.5" /> A+ Optimized
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!optimized && (
              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> Hit {THRESHOLD}%+ on all three to unlock
              </span>
            )}
            <Button
              size="sm"
              onClick={onExport}
              disabled={exportDisabled || !optimized}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-muted disabled:text-muted-foreground"
            >
              <FileDown className="h-4 w-4" /> Executive Export
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Bar label="Keyword Coverage" pct={keyword} />
          <Bar label="Simplicity Score" pct={simplicity} />
          <Bar label="Impact Metrics" pct={impact} />
        </div>
      </CardContent>
    </Card>
  );
}

function Bar({ label, pct }: { label: string; pct: number }) {
  const tone =
    pct >= 95 ? "bg-emerald-500" : pct >= 80 ? "bg-lime-500" : pct >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-foreground">{label}</span>
        <span className="text-xs font-mono text-muted-foreground">{pct}%</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full ${tone} transition-all duration-500 ease-out`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Target, Copy, X, RotateCcw, ChevronDown, ChevronUp } from "lucide-react";
import { HoverCard, HoverCardTrigger, HoverCardContent } from "@/components/ui/hover-card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { TailoredResume } from "@/lib/types";
import { compareToResume, suggestInjection } from "@/lib/jdAnalysis";
import { cn } from "@/lib/utils";

export default function KeywordGap({
  jobDescription,
  resume,
  baseResume = "",
  ignoredKeywords,
  onDismiss,
  onRestore,
  onResetIgnored,
}: {
  jobDescription: string;
  resume: TailoredResume;
  baseResume?: string;
  ignoredKeywords?: Set<string>;
  onDismiss?: (term: string) => void;
  onRestore?: (term: string) => void;
  onResetIgnored?: () => void;
}) {
  const [showIgnored, setShowIgnored] = useState(false);

  const items = useMemo(
    () => (jobDescription ? compareToResume(jobDescription, resume, 25, ignoredKeywords) : []),
    [jobDescription, resume, ignoredKeywords],
  );

  const sourcePool = useMemo(() => {
    const tailored = resume.experience.flatMap((r) => r.bullets).join(". ");
    return `${baseResume}\n${tailored}`;
  }, [baseResume, resume]);

  const ignoredArr = useMemo(
    () => (ignoredKeywords ? Array.from(ignoredKeywords) : []),
    [ignoredKeywords],
  );

  if (!items.length && ignoredArr.length === 0) return null;

  const present = items.filter((i) => i.status === "present").length;
  const coverage = items.length ? Math.round((present / items.length) * 100) : 100;

  return (
    <Card className="rounded-xl no-print">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" /> Keyword Gap Heatmap
          </h2>
          <span className="text-xs font-medium text-muted-foreground">{coverage}% coverage</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Click a <span className="text-destructive font-medium">red gap</span> for a suggested place to inject it.
          Press <span className="font-mono text-[11px]">×</span> on any pill to dismiss noisy keywords from your score.
        </p>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => {
            const baseClasses =
              i.status === "present"
                ? "bg-green-50 text-green-700 border-green-200"
                : i.status === "partial"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-red-50 text-red-700 border-red-200";

            const pill = (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium",
                  baseClasses,
                )}
              >
                {i.status === "missing" ? (
                  <button
                    type="button"
                    className="cursor-pointer hover:opacity-70"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    {i.term}
                  </button>
                ) : (
                  <span>{i.term}</span>
                )}
                <span className="text-[10px] opacity-70">×{i.count}</span>
                {onDismiss && (
                  <button
                    type="button"
                    aria-label={`Dismiss ${i.term}`}
                    title="Dismiss this keyword (recalculates score)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismiss(i.term.toLowerCase());
                    }}
                    className="ml-0.5 rounded-full hover:bg-black/10 p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );

            if (i.status !== "missing") {
              return <div key={i.term}>{pill}</div>;
            }
            const suggestion = suggestInjection(i.term, jobDescription, sourcePool);
            const copyText = suggestion
              ? `Edit this sentence to include "${i.term}": ${suggestion}`
              : `Add a bullet that mentions "${i.term}".`;
            return (
              <HoverCard key={i.term} openDelay={120}>
                <HoverCardTrigger asChild><div>{pill}</div></HoverCardTrigger>
                <HoverCardContent className="w-80">
                  <div className="text-[10px] font-semibold tracking-widest text-destructive uppercase mb-1">Inject "{i.term}"</div>
                  {suggestion ? (
                    <div className="text-xs text-foreground mb-2">
                      <div className="font-medium text-muted-foreground mb-1">Best-fit sentence in your history:</div>
                      <div className="italic">"{suggestion}"</div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground mb-2">
                      No close match found. Add a new bullet under your most relevant role.
                    </div>
                  )}
                  <Button size="sm" variant="outline" className="h-7 px-2 gap-1 w-full"
                    onClick={() => { navigator.clipboard.writeText(copyText); toast.success("Suggestion copied"); }}>
                    <Copy className="h-3 w-3" /> Copy suggestion
                  </Button>
                </HoverCardContent>
              </HoverCard>
            );
          })}
        </div>

        {ignoredArr.length > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowIgnored((v) => !v)}
                className="text-[11px] font-semibold tracking-widest uppercase text-muted-foreground inline-flex items-center gap-1 hover:text-foreground"
              >
                {showIgnored ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                Ignored ({ignoredArr.length})
              </button>
              {onResetIgnored && (
                <button
                  type="button"
                  onClick={onResetIgnored}
                  className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
            {showIgnored && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {ignoredArr.map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1 text-xs text-muted-foreground"
                  >
                    {term}
                    {onRestore && (
                      <button
                        type="button"
                        aria-label={`Restore ${term}`}
                        onClick={() => onRestore(term)}
                        className="ml-0.5 rounded-full hover:bg-black/10 p-0.5"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Target, Copy } from "lucide-react";
import { HoverCard, HoverCardTrigger, HoverCardContent } from "@/components/ui/hover-card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { TailoredResume } from "@/lib/types";
import { compareToResume, suggestInjection } from "@/lib/jdAnalysis";

export default function KeywordGap({
  jobDescription,
  resume,
  baseResume = "",
}: {
  jobDescription: string;
  resume: TailoredResume;
  baseResume?: string;
}) {
  const items = useMemo(
    () => (jobDescription ? compareToResume(jobDescription, resume, 25) : []),
    [jobDescription, resume],
  );

  const sourcePool = useMemo(() => {
    const tailored = resume.experience.flatMap((r) => r.bullets).join(". ");
    return `${baseResume}\n${tailored}`;
  }, [baseResume, resume]);

  if (!items.length) return null;

  const present = items.filter((i) => i.status === "present").length;
  const coverage = Math.round((present / items.length) * 100);

  return (
    <Card className="rounded-xl no-print">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-600" /> Keyword Gap Heatmap
          </h2>
          <span className="text-xs font-medium text-muted-foreground">{coverage}% coverage</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Click a <span className="text-red-600 font-medium">red gap</span> for a suggested place to inject it.
        </p>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => {
            const pill = (
              <span
                key={i.term}
                className={
                  i.status === "present"
                    ? "inline-flex items-center gap-1 rounded-full bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 text-xs font-medium"
                    : i.status === "partial"
                      ? "inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 text-xs font-medium"
                      : "inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-red-100"
                }
              >
                {i.term}
                <span className="text-[10px] opacity-70">×{i.count}</span>
              </span>
            );
            if (i.status !== "missing") return pill;
            const suggestion = suggestInjection(i.term, jobDescription, sourcePool);
            const copyText = suggestion
              ? `Edit this sentence to include "${i.term}": ${suggestion}`
              : `Add a bullet that mentions "${i.term}".`;
            return (
              <HoverCard key={i.term} openDelay={120}>
                <HoverCardTrigger asChild><button type="button">{pill}</button></HoverCardTrigger>
                <HoverCardContent className="w-80">
                  <div className="text-[10px] font-semibold tracking-widest text-red-700 uppercase mb-1">Inject "{i.term}"</div>
                  {suggestion ? (
                    <div className="text-xs text-slate-800 mb-2">
                      <div className="font-medium text-slate-500 mb-1">Best-fit sentence in your history:</div>
                      <div className="italic">"{suggestion}"</div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-600 mb-2">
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
      </CardContent>
    </Card>
  );
}

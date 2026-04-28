import { useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Target } from "lucide-react";
import type { TailoredResume } from "@/lib/types";

const STOPWORDS = new Set([
  "the","a","an","and","or","but","if","then","of","to","in","on","at","by","for","with","without",
  "is","are","was","were","be","been","being","have","has","had","do","does","did","will","would",
  "should","can","could","may","might","this","that","these","those","you","your","we","our","they",
  "their","i","me","my","as","from","into","over","under","about","across","per","via","not","no",
  "than","such","also","more","most","other","than","including","includes","include","ability",
  "experience","experienced","work","working","role","team","teams","etc","using","use","used",
  "new","strong","ideal","candidate","candidates","required","preferred","plus","required.",
  "responsibilities","qualifications","what","who","why","how","its","it",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+./\- ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function extractKeywords(jd: string): { term: string; count: number }[] {
  const tokens = tokenize(jd);
  const freq = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.length < 3 || STOPWORDS.has(t) || /^\d+$/.test(t)) continue;
    freq.set(t, (freq.get(t) ?? 0) + 1);
    if (i + 1 < tokens.length) {
      const t2 = tokens[i + 1];
      if (t2.length >= 3 && !STOPWORDS.has(t2) && !/^\d+$/.test(t2)) {
        const bg = `${t} ${t2}`;
        freq.set(bg, (freq.get(bg) ?? 0) + 1);
      }
    }
  }
  return [...freq.entries()]
    .filter(([, c]) => c >= 2 || !/ /.test([...freq.keys()][0] ?? ""))
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);
}

export default function KeywordGap({
  jobDescription,
  resume,
}: {
  jobDescription: string;
  resume: TailoredResume;
}) {
  const resumeText = useMemo(() => {
    const parts: string[] = [
      resume.summary ?? "",
      resume.skills.join(" "),
      ...resume.experience.flatMap((r) => [r.title, r.company, ...r.bullets]),
    ];
    return parts.join(" ").toLowerCase();
  }, [resume]);

  const items = useMemo(() => {
    if (!jobDescription) return [];
    return extractKeywords(jobDescription).map(({ term, count }) => {
      const present = resumeText.includes(term);
      const partial = !present && term.split(" ").every((w) => resumeText.includes(w));
      return { term, count, status: present ? "present" : partial ? "partial" : "missing" as const };
    });
  }, [jobDescription, resumeText]);

  if (!items.length) return null;

  const present = items.filter((i) => i.status === "present").length;
  const coverage = Math.round((present / items.length) * 100);

  return (
    <Card className="rounded-xl">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-600" /> Keyword Gap Heatmap
          </h2>
          <span className="text-xs font-medium text-muted-foreground">{coverage}% coverage</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Top JD keywords vs your resume — green = present, amber = partial, red = missing.
        </p>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => (
            <span
              key={i.term}
              className={
                i.status === "present"
                  ? "inline-flex items-center gap-1 rounded-full bg-green-50 text-green-700 border border-green-200 px-2.5 py-1 text-xs font-medium"
                  : i.status === "partial"
                    ? "inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 text-xs font-medium"
                    : "inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 text-xs font-medium"
              }
            >
              {i.term}
              <span className="text-[10px] opacity-70">×{i.count}</span>
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

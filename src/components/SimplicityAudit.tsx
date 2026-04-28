import { AlertTriangle, CheckCircle2, ListChecks } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { TailoredResume } from "@/lib/types";

const JARGON = [
  "synergy", "synergies", "leverage", "leveraged", "leveraging",
  "stakeholder alignment", "holistic", "ideate", "unlock", "paradigm",
  "robust", "seamless", "mission-critical", "best-in-class", "thought leader",
  "go-to-market alignment", "cross-functional collaboration",
  "value proposition", "north star", "drive value",
];

const STRONG_VERBS = new Set([
  "led","launched","built","drove","grew","increased","reduced","shipped",
  "designed","created","delivered","scaled","owned","negotiated","closed",
  "saved","cut","accelerated","tripled","doubled","secured","won","authored",
  "presented","analyzed","architected","spearheaded","established","optimized",
  "produced","generated","executed","managed","mentored",
]);

function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export default function SimplicityAudit({ resume }: { resume: TailoredResume }) {
  const bullets = resume.experience.flatMap((r) => r.bullets);
  const longBullets = bullets.filter((b) => wordCount(b) > 25);
  const jargonHits: { bullet: string; word: string }[] = [];
  bullets.forEach((b) => {
    const lower = b.toLowerCase();
    for (const j of JARGON) {
      if (lower.includes(j)) { jargonHits.push({ bullet: b, word: j }); break; }
    }
  });
  const strongStart = bullets.filter((b) => {
    const first = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
    return first && STRONG_VERBS.has(first);
  }).length;
  const strongPct = bullets.length ? Math.round((strongStart / bullets.length) * 100) : 0;
  const total = bullets.length;
  const issues = longBullets.length + jargonHits.length;

  return (
    <Card className="rounded-xl">
      <CardHeader className="pb-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-blue-600" /> Simplicity Audit
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Outcome-led, plain language, sentences ≤ 25 words.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Bullets" value={total} />
          <Stat label="Strong-verb start" value={`${strongPct}%`} positive={strongPct >= 80} />
          <Stat label="Issues" value={issues} positive={issues === 0} negative={issues > 0} />
        </div>

        {longBullets.length > 0 && (
          <div>
            <div className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1.5 mb-1.5">
              <AlertTriangle className="h-3.5 w-3.5" /> Long sentences ({longBullets.length})
            </div>
            <ul className="space-y-1.5">
              {longBullets.map((b, i) => (
                <li key={i} className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded p-2">
                  <span className="font-mono mr-1">{wordCount(b)}w</span>{b}
                </li>
              ))}
            </ul>
          </div>
        )}

        {jargonHits.length > 0 && (
          <div>
            <div className="text-xs font-semibold text-red-700 inline-flex items-center gap-1.5 mb-1.5">
              <AlertTriangle className="h-3.5 w-3.5" /> Jargon detected ({jargonHits.length})
            </div>
            <ul className="space-y-1.5">
              {jargonHits.map((h, i) => (
                <li key={i} className="text-xs text-red-900 bg-red-50 border border-red-200 rounded p-2">
                  <span className="font-semibold">"{h.word}"</span> — {h.bullet}
                </li>
              ))}
            </ul>
          </div>
        )}

        {issues === 0 && total > 0 && (
          <div className="text-xs text-green-700 inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Clean — no jargon and no overlong sentences.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, positive, negative }: { label: string; value: number | string; positive?: boolean; negative?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${positive ? "bg-green-50 border-green-200" : negative ? "bg-red-50 border-red-200" : "bg-slate-50 border-slate-200"}`}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`text-xl font-semibold mt-0.5 ${positive ? "text-green-700" : negative ? "text-red-700" : "text-slate-900"}`}>{value}</div>
    </div>
  );
}

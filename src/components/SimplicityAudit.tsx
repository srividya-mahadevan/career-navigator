import { useState } from "react";
import { AlertTriangle, CheckCircle2, ListChecks, Sparkles, Loader2, Check, X } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

interface Flag {
  ri: number;
  bi: number;
  bullet: string;
  issue: "long" | "jargon";
  word?: string;
  wordCount: number;
}

export interface SimplicityFlagSummary {
  bullet: string;
  issue: "long" | "jargon";
  word?: string;
}

export function computeFlags(resume: TailoredResume): SimplicityFlagSummary[] {
  const out: SimplicityFlagSummary[] = [];
  resume.experience.forEach((r) => {
    r.bullets.forEach((b) => {
      const wc = b.trim().split(/\s+/).filter(Boolean).length;
      if (wc > 25) out.push({ bullet: b, issue: "long" });
      const lower = b.toLowerCase();
      const j = JARGON.find((w) => lower.includes(w));
      if (j) out.push({ bullet: b, issue: "jargon", word: j });
    });
  });
  return out;
}

function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export default function SimplicityAudit({
  resume,
  onSimplify,
  onApply,
}: {
  resume: TailoredResume;
  onSimplify?: (bullet: string) => Promise<string>;
  onApply?: (ri: number, bi: number, newText: string) => void;
}) {
  const flags: Flag[] = [];
  let total = 0;
  let strongStart = 0;
  resume.experience.forEach((r, ri) => {
    r.bullets.forEach((b, bi) => {
      total++;
      const wc = wordCount(b);
      const first = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
      if (first && STRONG_VERBS.has(first)) strongStart++;
      if (wc > 25) flags.push({ ri, bi, bullet: b, issue: "long", wordCount: wc });
      const lower = b.toLowerCase();
      const j = JARGON.find((w) => lower.includes(w));
      if (j) flags.push({ ri, bi, bullet: b, issue: "jargon", word: j, wordCount: wc });
    });
  });

  const longCount = flags.filter((f) => f.issue === "long").length;
  const jargonCount = flags.filter((f) => f.issue === "jargon").length;
  const strongPct = total ? Math.round((strongStart / total) * 100) : 0;
  const issues = flags.length;

  return (
    <Card className="rounded-xl no-print">
      <CardHeader className="pb-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-blue-600" /> Simplicity Audit
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Outcome-led, plain language, sentences ≤ 25 words. Click <span className="font-medium">Simplify</span> for a one-click fix.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Bullets" value={total} />
          <Stat label="Strong-verb start" value={`${strongPct}%`} positive={strongPct >= 80} />
          <Stat label="Issues" value={issues} positive={issues === 0} negative={issues > 0} />
        </div>

        {longCount > 0 && (
          <FlagList
            label={`Long sentences (${longCount})`}
            tone="amber"
            items={flags.filter((f) => f.issue === "long")}
            onSimplify={onSimplify}
            onApply={onApply}
          />
        )}

        {jargonCount > 0 && (
          <FlagList
            label={`Jargon detected (${jargonCount})`}
            tone="red"
            items={flags.filter((f) => f.issue === "jargon")}
            onSimplify={onSimplify}
            onApply={onApply}
          />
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

function FlagList({
  label, tone, items, onSimplify, onApply,
}: {
  label: string;
  tone: "amber" | "red";
  items: Flag[];
  onSimplify?: (bullet: string) => Promise<string>;
  onApply?: (ri: number, bi: number, newText: string) => void;
}) {
  const colors =
    tone === "amber"
      ? { head: "text-amber-700", row: "text-amber-900 bg-amber-50 border-amber-200" }
      : { head: "text-red-700", row: "text-red-900 bg-red-50 border-red-200" };
  return (
    <div>
      <div className={`text-xs font-semibold ${colors.head} inline-flex items-center gap-1.5 mb-1.5`}>
        <AlertTriangle className="h-3.5 w-3.5" /> {label}
      </div>
      <ul className="space-y-1.5">
        {items.map((f, i) => (
          <FlagRow key={`${f.ri}-${f.bi}-${f.issue}-${i}`} flag={f} rowClass={colors.row} onSimplify={onSimplify} onApply={onApply} />
        ))}
      </ul>
    </div>
  );
}

function FlagRow({
  flag, rowClass, onSimplify, onApply,
}: {
  flag: Flag;
  rowClass: string;
  onSimplify?: (bullet: string) => Promise<string>;
  onApply?: (ri: number, bi: number, newText: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);

  const run = async () => {
    if (!onSimplify) return;
    setBusy(true);
    try {
      const next = await onSimplify(flag.bullet);
      setDraft(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`text-xs border rounded p-2 ${rowClass}`}>
      <div className="flex items-start gap-2">
        <span className="font-mono shrink-0 mt-0.5">{flag.wordCount}w</span>
        <span className="flex-1">
          {flag.word ? (<><span className="font-semibold">"{flag.word}"</span> — </>) : null}
          {flag.bullet}
        </span>
        {onSimplify && draft === null && (
          <Button size="sm" variant="outline" className="h-7 px-2 gap-1 shrink-0 bg-white" onClick={run} disabled={busy}>
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            Simplify
          </Button>
        )}
      </div>
      {draft !== null && (
        <div className="mt-2 rounded border border-emerald-300 bg-emerald-50 p-2">
          <div className="text-[10px] font-semibold tracking-widest text-emerald-700 uppercase mb-1">Suggested rewrite</div>
          <div className="text-sm text-emerald-900">{draft}</div>
          <div className="flex gap-2 mt-2">
            <Button size="sm" className="h-7 px-2 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => { onApply?.(flag.ri, flag.bi, draft); setDraft(null); }}>
              <Check className="h-3 w-3" /> Apply
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2 gap-1" onClick={() => setDraft(null)}>
              <X className="h-3 w-3" /> Discard
            </Button>
          </div>
        </div>
      )}
    </li>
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

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Mic, Copy, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export interface TalkingPoints {
  pitch_30s: string;
  behavioral_questions: string[];
}

export default function InterviewCheatSheet({ points }: { points: TalkingPoints | null }) {
  if (!points) return null;
  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success("Copied"));
  };
  return (
    <Card className="rounded-xl">
      <CardHeader className="pb-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Mic className="h-4 w-4 text-blue-600" /> Interview Cheat Sheet
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          A 30-second pitch and three behavioral questions tailored to this role.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[10px] font-semibold tracking-widest text-blue-700 uppercase">30-second pitch</div>
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copy(points.pitch_30s)}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-sm leading-relaxed text-slate-800">{points.pitch_30s}</p>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase mb-2">
            Behavioral questions to prepare
          </div>
          <ul className="space-y-2">
            {points.behavioral_questions.map((q, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <MessageSquare className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                <span className="text-sm text-slate-800 flex-1">{q}</span>
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copy(q)}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

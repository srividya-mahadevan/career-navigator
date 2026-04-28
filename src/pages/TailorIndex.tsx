import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Check, ChevronRight } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Job } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "error";

export default function TailorIndex() {
  const [resume, setResume] = useState("");
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [recent, setRecent] = useState<Job[]>([]);
  const isInitial = useRef(true);
  const debounceRef = useRef<number | null>(null);
  const [, force] = useState(0);

  useEffect(() => {
    (async () => {
      const [{ data, error }, { data: jobs }] = await Promise.all([
        supabase.from("settings").select("base_resume").eq("id", 1).maybeSingle(),
        supabase
          .from("jobs")
          .select("*")
          .in("status", ["new", "reviewed"])
          .order("first_seen_at", { ascending: false })
          .limit(5),
      ]);
      if (error) toast.error("Failed to load resume");
      else setResume(data?.base_resume ?? "");
      setRecent((jobs ?? []) as Job[]);
      setLoading(false);
    })();
  }, []);

  // Autosave
  useEffect(() => {
    if (loading) return;
    if (isInitial.current) {
      isInitial.current = false;
      return;
    }
    setSaveState("saving");
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      const { error } = await supabase
        .from("settings")
        .update({ base_resume: resume, updated_at: new Date().toISOString() })
        .eq("id", 1);
      if (error) setSaveState("error");
      else {
        setSavedAt(new Date());
        setSaveState("saved");
      }
    }, 1000);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [resume, loading]);

  useEffect(() => {
    const t = window.setInterval(() => force((n) => n + 1), 15_000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Tailor</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Edit your master resume here. Pick a job to generate a tailored version.
            </p>
          </div>
          <SaveIndicator state={saveState} savedAt={savedAt} />
        </div>
      </header>

      <div className="p-8 max-w-4xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Master Resume</CardTitle>
            <CardDescription>
              The base resume the AI will tailor for each role. Plain text works best. Saves automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Textarea
                value={resume}
                onChange={(e) => setResume(e.target.value)}
                rows={24}
                className="font-mono text-sm"
                placeholder="Paste your full resume here…"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent jobs to tailor</CardTitle>
            <CardDescription>Most recent roles from your feed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? null : recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No jobs yet — head to the Job Feed and run a scan.
              </p>
            ) : (
              recent.map((j) => (
                <Link
                  key={j.id}
                  to={`/tailor/${j.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-md border border-border hover:bg-accent/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate">{j.title}</span>
                      {j.status === "new" && (
                        <Badge className="bg-primary text-primary-foreground text-[10px] h-5">NEW</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {j.company ?? "—"} {j.location ? `• ${j.location}` : ""}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SaveIndicator({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  if (state === "saving") {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Saving…
      </span>
    );
  }
  if (state === "error") return <span className="text-xs text-destructive">Save failed</span>;
  if (state === "saved" && savedAt) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Check className="h-3.5 w-3.5 text-success" />
        Saved {formatDistanceToNow(savedAt, { addSuffix: true })}
      </span>
    );
  }
  return null;
}

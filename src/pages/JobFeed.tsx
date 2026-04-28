import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "sonner";
import { Loader2, RefreshCw, ExternalLink, Briefcase, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from "date-fns";
import type { Job, JobScope, JobStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function JobFeed() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [scope, setScope] = useState<JobScope | "all">("all");
  const [status, setStatus] = useState<JobStatus | "all">("all");
  const [lastScan, setLastScan] = useState<{ at: string; new_count: number } | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .order("first_seen_at", { ascending: false })
      .limit(500);
    if (error) toast.error(error.message);
    else setJobs((data ?? []) as Job[]);

    const { data: run } = await supabase
      .from("scan_runs")
      .select("started_at, new_count")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (run) setLastScan({ at: run.started_at, new_count: run.new_count });
    setLoading(false);
  };

  useEffect(() => {
    load();
    // realtime updates
    const channel = supabase
      .channel("jobs-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const newCount = useMemo(() => jobs.filter((j) => j.status === "new").length, [jobs]);

  const filtered = useMemo(() => {
    return jobs.filter((j) => {
      if (scope !== "all" && j.scope !== scope) return false;
      if (status !== "all" && j.status !== status) return false;
      return true;
    });
  }, [jobs, scope, status]);

  const scan = async () => {
    setScanning(true);
    try {
      const { data, error } = await supabase.functions.invoke("scan-jobs", {
        body: { trigger: "manual" },
      });
      if (error) throw error;
      const summary = data as { remote_na: { new: number; total: number }; local_gta: { new: number; total: number } };
      const totalNew = (summary?.remote_na?.new ?? 0) + (summary?.local_gta?.new ?? 0);
      toast.success(`Scan complete — ${totalNew} new role${totalNew === 1 ? "" : "s"}`);
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Scan failed";
      toast.error(msg);
    } finally {
      setScanning(false);
    }
  };

  const openJob = async (job: Job) => {
    if (job.status === "new") {
      await supabase.from("jobs").update({ status: "reviewed" }).eq("id", job.id);
    }
    navigate(`/tailor/${job.id}`);
  };

  const clearFeed = async () => {
    setClearing(true);
    try {
      const { error } = await supabase
        .from("jobs")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      toast.success("Feed cleared");
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to clear feed";
      toast.error(msg);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">Job Feed</h1>
              {newCount > 0 && (
                <Badge className="bg-primary text-primary-foreground">{newCount} new</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {lastScan
                ? `Last scan ${formatDistanceToNow(new Date(lastScan.at), { addSuffix: true })}`
                : "No scans yet — run one to populate the feed."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="lg"
                  disabled={clearing || jobs.length === 0}
                >
                  {clearing ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-2" />
                  )}
                  Clear Feed
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear all jobs?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes all {jobs.length} job{jobs.length === 1 ? "" : "s"} from your feed. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={clearFeed}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Delete all
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button onClick={scan} disabled={scanning} size="lg">
              {scanning ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Scan for Jobs
            </Button>
          </div>
        </div>
        <div className="px-8 pb-4 flex items-center gap-4 flex-wrap">
          <Tabs value={status} onValueChange={(v) => setStatus(v as JobStatus | "all")}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="new">New</TabsTrigger>
              <TabsTrigger value="reviewed">Reviewed</TabsTrigger>
              <TabsTrigger value="archived">Archived</TabsTrigger>
            </TabsList>
          </Tabs>
          <ToggleGroup
            type="single"
            value={scope}
            onValueChange={(v) => v && setScope(v as JobScope | "all")}
            variant="outline"
            size="sm"
          >
            <ToggleGroupItem value="all">All locations</ToggleGroupItem>
            <ToggleGroupItem value="remote_na">Remote NA</ToggleGroupItem>
            <ToggleGroupItem value="local_gta">Local GTA</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </header>

      <div className="p-8 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-12 text-center">
            <Briefcase className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <h3 className="font-semibold mb-1">No roles match these filters</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Configure your API keys and target titles, then run a scan.
            </p>
            <Button variant="outline" onClick={() => navigate("/settings")}>
              Open Settings
            </Button>
          </Card>
        ) : (
          filtered.map((job) => (
            <Card
              key={job.id}
              onClick={() => openJob(job)}
              className={cn(
                "p-4 cursor-pointer hover:shadow-md transition-all border-l-4",
                job.status === "new" ? "border-l-primary bg-primary-soft/30" : "border-l-transparent"
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={cn("text-base truncate", job.status === "new" ? "font-semibold" : "font-medium")}>
                      {job.title}
                    </h3>
                    {job.status === "new" && (
                      <Badge className="bg-primary text-primary-foreground text-[10px] h-5">NEW</Badge>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1 truncate">
                    {job.company ?? "—"} {job.location ? `• ${job.location}` : ""}
                  </div>
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <Badge variant="outline" className="text-xs">
                      {job.scope === "remote_na" ? "Remote North America" : "Local GTA"}
                    </Badge>
                    {job.work_type && (
                      <Badge variant="secondary" className="text-xs">
                        {job.work_type}
                      </Badge>
                    )}
                    {job.date_posted && (
                      <span className="text-xs text-muted-foreground">
                        Posted {formatDistanceToNow(new Date(job.date_posted), { addSuffix: true })}
                      </span>
                    )}
                  </div>
                </div>
                <a
                  href={job.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Open on LinkedIn"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

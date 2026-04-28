import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { Loader2, RefreshCw, ExternalLink, Briefcase, Trash2, MoreVertical } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDistanceToNow, differenceInDays, format } from "date-fns";
import type { Job, JobStatus, Settings as SettingsRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function JobFeed() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [status, setStatus] = useState<JobStatus | "all">("all");
  const [lastScan, setLastScan] = useState<{ at: string; new_count: number } | null>(null);
  const [filtersReady, setFiltersReady] = useState(true);

  const load = async () => {
    const [{ data: jobsData, error }, { data: run }, { data: s }] = await Promise.all([
      supabase.from("jobs").select("*").order("first_seen_at", { ascending: false }).limit(500),
      supabase.from("scan_runs").select("started_at, new_count").order("started_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("settings").select("exact_titles, locations, work_types").eq("id", 1).maybeSingle(),
    ]);
    if (error) toast.error(error.message);
    else setJobs((jobsData ?? []) as Job[]);
    if (run) setLastScan({ at: run.started_at, new_count: run.new_count });
    if (s) {
      const r = s as Pick<SettingsRow, "exact_titles" | "locations" | "work_types">;
      setFiltersReady(
        (r.exact_titles?.length ?? 0) > 0 &&
        (r.locations?.length ?? 0) > 0 &&
        (r.work_types?.length ?? 0) > 0
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel("jobs-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "settings" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const newCount = useMemo(() => jobs.filter((j) => j.status === "new").length, [jobs]);

  const filtered = useMemo(() => {
    return jobs.filter((j) => (status === "all" ? true : j.status === status));
  }, [jobs, status]);

  const scan = async () => {
    setScanning(true);
    try {
      const { data, error } = await supabase.functions.invoke("scan-jobs", {
        body: { trigger: "manual" },
      });
      if (error) throw error;
      const summary = data as {
        total_scraped?: number;
        after_strict?: number;
        remote_na?: { new: number };
        local_gta?: { new: number };
      };
      const totalNew = (summary?.remote_na?.new ?? 0) + (summary?.local_gta?.new ?? 0);
      const detail =
        typeof summary?.total_scraped === "number"
          ? `${summary.total_scraped} scraped → ${summary.after_strict} matched titles`
          : undefined;
      toast.success(`Scan complete — ${totalNew} new role${totalNew === 1 ? "" : "s"}`, {
        description: detail,
      });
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
      setConfirmClear(false);
    }
  };

  const formatPosted = (iso: string) => {
    const d = new Date(iso);
    const days = differenceInDays(new Date(), d);
    return days > 7 ? `Posted ${format(d, "MMM d")}` : `Posted ${formatDistanceToNow(d, { addSuffix: true })}`;
  };

  const scanDisabled = scanning || !filtersReady;

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-tight">Job Feed</h1>
              <Badge variant="outline" className="text-xs">
                {jobs.length} job{jobs.length === 1 ? "" : "s"}
              </Badge>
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
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button onClick={scan} disabled={scanDisabled} size="lg">
                    {scanning ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    Scan for Jobs
                  </Button>
                </span>
              </TooltipTrigger>
              {!filtersReady && (
                <TooltipContent>
                  Add at least one title, location, and work type in the sidebar.
                </TooltipContent>
              )}
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More actions">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={jobs.length === 0}
                  onSelect={() => setConfirmClear(true)}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Clear feed
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="px-8 pb-4">
          <Tabs value={status} onValueChange={(v) => setStatus(v as JobStatus | "all")}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="new">New</TabsTrigger>
              <TabsTrigger value="reviewed">Reviewed</TabsTrigger>
              <TabsTrigger value="archived">Archived</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all jobs?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes all {jobs.length} job{jobs.length === 1 ? "" : "s"} from your feed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={clearFeed}
              disabled={clearing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {clearing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
              {filtersReady
                ? "Adjust your filters in the sidebar and run a scan."
                : "Add at least one title, location, and work type in the sidebar to start scanning."}
            </p>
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
                      {job.scope === "remote_na" ? "Remote NA" : "Local GTA"}
                    </Badge>
                    {job.work_type && (
                      <Badge variant="secondary" className="text-xs">
                        {job.work_type}
                      </Badge>
                    )}
                    {job.date_posted && (
                      <span className="text-xs text-muted-foreground">{formatPosted(job.date_posted)}</span>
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

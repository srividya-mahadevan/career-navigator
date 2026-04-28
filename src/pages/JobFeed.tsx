import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  Loader2,
  RefreshCw,
  ExternalLink,
  Briefcase,
  Trash2,
  MoreVertical,
  Clock,
  Zap,
  CheckCircle2,
  Building2,
  MapPin,
  Search,
  Sparkles,
  Archive,
  Globe,
  FileCheck,
  Check,
} from "lucide-react";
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
import { formatDistanceToNow, differenceInDays, format, subDays, isAfter } from "date-fns";
import type { Job, JobStatus, JobScope, Settings as SettingsRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type DateFilter = "all" | "24h" | "week" | "month";
type SortOrder = "newest" | "oldest";
type ScopeFilter = "all" | JobScope;

export default function JobFeed() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [resumeReady, setResumeReady] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const [scope, setScope] = useState<ScopeFilter>("all");
  const [status, setStatus] = useState<JobStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [sort, setSort] = useState<SortOrder>("newest");

  const [lastScan, setLastScan] = useState<{ at: string; new_count: number } | null>(null);
  const [filtersReady, setFiltersReady] = useState(true);
  const [notifyEnabled, setNotifyEnabled] = useState(true);

  const load = async () => {
    const [{ data: jobsData, error }, { data: tailored }, { data: run }, { data: s }] = await Promise.all([
      supabase.from("jobs").select("*").order("first_seen_at", { ascending: false }).limit(500),
      supabase.from("tailored_resumes").select("job_id"),
      supabase.from("scan_runs").select("started_at, new_count").order("started_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("settings").select("exact_titles, locations, work_types, notify_enabled").eq("id", 1).maybeSingle(),
    ]);
    if (error) toast.error(error.message);
    else setJobs((jobsData ?? []) as Job[]);
    setResumeReady(new Set((tailored ?? []).map((t: { job_id: string }) => t.job_id).filter(Boolean)));
    if (run) setLastScan({ at: run.started_at, new_count: run.new_count });
    if (s) {
      const r = s as Pick<SettingsRow, "exact_titles" | "locations" | "work_types" | "notify_enabled">;
      setFiltersReady(
        (r.exact_titles?.length ?? 0) > 0 &&
        (r.locations?.length ?? 0) > 0 &&
        (r.work_types?.length ?? 0) > 0
      );
      setNotifyEnabled(r.notify_enabled ?? true);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel("jobs-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "settings" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "tailored_resumes" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derived counts (off the unfiltered list, so tab badges don't shift as you toggle)
  const scopeCounts = useMemo(() => ({
    all: jobs.length,
    remote_na: jobs.filter((j) => j.scope === "remote_na").length,
    local_gta: jobs.filter((j) => j.scope === "local_gta").length,
  }), [jobs]);

  const statusCounts = useMemo(() => {
    const scoped = scope === "all" ? jobs : jobs.filter((j) => j.scope === scope);
    return {
      all: scoped.length,
      new: scoped.filter((j) => j.status === "new").length,
      reviewed: scoped.filter((j) => j.status === "reviewed").length,
      archived: scoped.filter((j) => j.status === "archived").length,
    };
  }, [jobs, scope]);

  const newCount = useMemo(() => jobs.filter((j) => j.status === "new").length, [jobs]);

  const filtered = useMemo(() => {
    const cutoff: Date | null =
      dateFilter === "24h" ? subDays(new Date(), 1) :
      dateFilter === "week" ? subDays(new Date(), 7) :
      dateFilter === "month" ? subDays(new Date(), 30) : null;
    const q = search.trim().toLowerCase();

    let list = jobs.filter((j) => {
      if (scope !== "all" && j.scope !== scope) return false;
      if (status !== "all" && j.status !== status) return false;
      if (cutoff) {
        const when = j.date_posted ? new Date(j.date_posted) : new Date(j.first_seen_at);
        if (!isAfter(when, cutoff)) return false;
      }
      if (q) {
        const hay = `${j.title} ${j.company ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      const ta = new Date(a.date_posted ?? a.first_seen_at).getTime();
      const tb = new Date(b.date_posted ?? b.first_seen_at).getTime();
      return sort === "newest" ? tb - ta : ta - tb;
    });
    return list;
  }, [jobs, scope, status, dateFilter, search, sort]);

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
        after_bouncer?: number;
        remote_na?: { new: number };
        local_gta?: { new: number };
      };
      const totalNew = (summary?.remote_na?.new ?? 0) + (summary?.local_gta?.new ?? 0);
      const detail =
        typeof summary?.total_scraped === "number"
          ? `${summary.total_scraped} scraped → ${summary.after_strict} matched titles → ${summary.after_bouncer ?? "?"} passed location rules`
          : undefined;
      toast.success(`Scan complete — ${totalNew} new role${totalNew === 1 ? "" : "s"}`, { description: detail });
      await load();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setScanning(false);
    }
  };

  const updateStatus = async (job: Job, next: JobStatus) => {
    const prev = job.status;
    setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, status: next } : j)));
    const { error } = await supabase.from("jobs").update({ status: next }).eq("id", job.id);
    if (error) {
      toast.error(error.message);
      setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, status: prev } : j)));
    }
  };

  const openTailor = async (job: Job) => {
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
      toast.error(e instanceof Error ? e.message : "Failed to clear feed");
    } finally {
      setClearing(false);
      setConfirmClear(false);
    }
  };

  const formatPosted = (iso: string) => {
    const d = new Date(iso);
    const days = differenceInDays(new Date(), d);
    return days > 7 ? format(d, "MMM d") : formatDistanceToNow(d, { addSuffix: true });
  };

  const scanDisabled = scanning || !filtersReady;

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 pt-6 pb-4 flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight">Job Feed</h1>
            <div className="mt-2 flex items-center gap-x-4 gap-y-1 flex-wrap text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {lastScan
                  ? `Last scan ${formatDistanceToNow(new Date(lastScan.at), { addSuffix: true })}`
                  : "No scans yet"}
              </span>
              <span className="text-muted-foreground/40">•</span>
              <span className="inline-flex items-center gap-1.5 text-warning">
                <Zap className="h-3.5 w-3.5 fill-current" />
                <span className="font-medium">{newCount} new</span>
              </span>
              <span className="text-muted-foreground/40">•</span>
              <span>{jobs.length} total in DB</span>
              <span className="text-muted-foreground/40">•</span>
              <span className={cn("inline-flex items-center gap-1.5", notifyEnabled ? "text-success" : "text-destructive")}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {notifyEnabled ? "Auto scan OK" : "Auto scan off"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button onClick={scan} disabled={scanDisabled} size="lg" className="rounded-full px-5 shadow-sm">
                    {scanning ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    Scan Now
                  </Button>
                </span>
              </TooltipTrigger>
              {!filtersReady && (
                <TooltipContent>
                  Add at least one title, location, and work type in Settings → Scraping.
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

        <div className="px-8 pb-4 flex items-center gap-3 flex-wrap">
          <PillTabGroup
            value={scope}
            onChange={(v) => setScope(v as ScopeFilter)}
            options={[
              { value: "all", label: "All Scopes", count: scopeCounts.all },
              { value: "remote_na", label: "Remote NA", count: scopeCounts.remote_na },
              { value: "local_gta", label: "Local GTA", count: scopeCounts.local_gta },
            ]}
          />
          <span className="h-5 w-px bg-border" />
          <PillTabGroup
            value={status}
            onChange={(v) => setStatus(v as JobStatus | "all")}
            options={[
              { value: "all", label: "All", count: statusCounts.all },
              { value: "new", label: "New", count: statusCounts.new },
              { value: "reviewed", label: "Reviewed", count: statusCounts.reviewed },
              { value: "archived", label: "Archived", count: statusCounts.archived },
            ]}
          />
          <div className="flex-1" />
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search jobs…"
              className="pl-9 h-9 w-56 rounded-full bg-secondary border-transparent focus-visible:bg-background"
            />
          </div>
          <Select value={dateFilter} onValueChange={(v) => setDateFilter(v as DateFilter)}>
            <SelectTrigger className="h-9 w-[150px] rounded-full">
              <SelectValue placeholder="Date posted" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              <SelectItem value="24h">Past 24 hours</SelectItem>
              <SelectItem value="week">Past week</SelectItem>
              <SelectItem value="month">Past month</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as SortOrder)}>
            <SelectTrigger className="h-9 w-[140px] rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
            </SelectContent>
          </Select>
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

      <div className="px-8 pt-5 pb-2 text-xs text-muted-foreground">
        {filtered.length} job{filtered.length === 1 ? "" : "s"} shown
      </div>

      <div className="px-8 pb-10 space-y-3">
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
                ? "Adjust your filters or run a scan."
                : "Add at least one title, location, and work type in Settings → Scraping."}
            </p>
          </Card>
        ) : (
          filtered.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              hasResume={resumeReady.has(job.id)}
              postedLabel={formatPosted(job.date_posted ?? job.first_seen_at)}
              onTailor={() => openTailor(job)}
              onReview={() => updateStatus(job, "reviewed")}
              onArchive={() => updateStatus(job, "archived")}
            />
          ))
        )}
      </div>
    </div>
  );
}

function PillTabGroup<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count: number }[];
}) {
  return (
    <div className="inline-flex items-center gap-1 p-1 bg-secondary/60 rounded-full">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium transition-colors",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span>{opt.label}</span>
            <span className={cn("text-[10px] tabular-nums", active ? "text-primary font-semibold" : "text-muted-foreground/80")}>
              {opt.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function JobCard({
  job,
  hasResume,
  postedLabel,
  onTailor,
  onReview,
  onArchive,
}: {
  job: Job;
  hasResume: boolean;
  postedLabel: string;
  onTailor: () => void;
  onReview: () => void;
  onArchive: () => void;
}) {
  const initial = (job.company ?? job.title).trim().charAt(0).toUpperCase() || "?";
  const wt = (job.work_type ?? "").toLowerCase();
  const wtKind = wt.includes("hybrid")
    ? "hybrid"
    : wt.includes("onsite") || wt.includes("on-site") || wt.includes("on site")
    ? "onsite"
    : wt.includes("remote")
    ? "remote"
    : "other";

  return (
    <Card className="p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start gap-4">
        <div className="h-10 w-10 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center font-semibold text-base shrink-0">
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h3 className="text-base font-bold leading-snug">{job.title}</h3>
            <div className="flex items-center gap-1.5 flex-wrap">
              {job.scope === "remote_na" ? (
                <Pill tone="blue" icon={<Globe className="h-3 w-3" />}>Remote NA</Pill>
              ) : (
                <Pill tone="green">🍁 GTA</Pill>
              )}
              {job.work_type && (
                <Pill
                  tone={
                    wtKind === "remote" ? "violet" :
                    wtKind === "hybrid" ? "amber" :
                    wtKind === "onsite" ? "slate" : "slate"
                  }
                >
                  {wtKind === "onsite" ? "On-site" : wtKind === "remote" ? "Remote" : wtKind === "hybrid" ? "Hybrid" : job.work_type}
                </Pill>
              )}
              {job.status === "new" && <Pill tone="blue">New</Pill>}
              {hasResume && (
                <Pill tone="green" icon={<FileCheck className="h-3 w-3" />}>Resume ready</Pill>
              )}
            </div>
          </div>

          <div className="mt-1.5 flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-muted-foreground">
            {job.company && (
              <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" />{job.company}</span>
            )}
            {job.location && (
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{job.location}</span>
            )}
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{postedLabel}</span>
          </div>

          {job.description && (
            <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
              {job.description}
            </p>
          )}

          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <Button size="sm" onClick={onTailor} className="rounded-full">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Tailor Resume
            </Button>
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <a href={job.url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> View on LinkedIn
              </a>
            </Button>
            {job.status !== "reviewed" && job.status !== "archived" && (
              <Button size="sm" variant="ghost" onClick={onReview}>
                <Check className="h-3.5 w-3.5 mr-1.5" /> Mark Reviewed
              </Button>
            )}
            <div className="flex-1" />
            {job.status !== "archived" && (
              <Button size="sm" variant="ghost" onClick={onArchive} className="text-muted-foreground">
                <Archive className="h-3.5 w-3.5 mr-1.5" /> Archive
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Pill({
  tone,
  icon,
  children,
}: {
  tone: "blue" | "green" | "amber" | "violet" | "slate";
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const tones: Record<string, string> = {
    blue: "bg-primary-soft text-primary",
    green: "bg-success/10 text-success",
    amber: "bg-warning/15 text-warning",
    violet: "bg-[hsl(265_85%_95%)] text-[hsl(265_70%_45%)]",
    slate: "bg-secondary text-secondary-foreground",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", tones[tone])}>
      {icon}
      {children}
    </span>
  );
}

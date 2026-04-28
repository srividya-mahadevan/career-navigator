import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { TagInput } from "@/components/TagInput";
import { toast } from "sonner";
import { Loader2, Check, AlertTriangle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Settings as SettingsRow, WorkType } from "@/lib/types";

const LOCATION_PRESETS = ["United States", "Canada", "Greater Toronto Area"];
const WORK_TYPE_OPTIONS: { value: WorkType; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

type SaveState = "idle" | "saving" | "saved" | "error";

export default function SearchFiltersPanel() {
  const [loading, setLoading] = useState(true);
  const [exactTitles, setExactTitles] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [, force] = useState(0);
  const isInitial = useRef(true);
  const debounceRef = useRef<number | null>(null);

  // Load
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("settings")
        .select("exact_titles, locations, work_types")
        .eq("id", 1)
        .maybeSingle();
      if (error) toast.error("Failed to load search filters");
      else if (data) {
        setExactTitles(data.exact_titles ?? []);
        setLocations(data.locations ?? []);
        setWorkTypes((data.work_types ?? []) as WorkType[]);
      }
      setLoading(false);
    })();
  }, []);

  // Autosave (debounced)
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
        .update({
          exact_titles: exactTitles,
          locations,
          work_types: workTypes,
          updated_at: new Date().toISOString(),
        } as Partial<SettingsRow>)
        .eq("id", 1);
      if (error) {
        setSaveState("error");
      } else {
        setSavedAt(new Date());
        setSaveState("saved");
      }
    }, 500);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exactTitles, locations, workTypes]);

  // tick to refresh "saved · Xs ago"
  useEffect(() => {
    const t = window.setInterval(() => force((n) => n + 1), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const incomplete = !loading && (exactTitles.length === 0 || locations.length === 0 || workTypes.length === 0);

  return (
    <div className="px-4 py-4 space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Search Filters
        </h2>
        <SaveIndicator state={saveState} savedAt={savedAt} />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label className="text-xs">Locations</Label>
            <TagInput
              value={locations}
              onChange={setLocations}
              placeholder="Add a location…"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {LOCATION_PRESETS.map((loc) => {
                const active = locations.includes(loc);
                return (
                  <Button
                    key={loc}
                    type="button"
                    variant={active ? "secondary" : "outline"}
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() =>
                      setLocations(active ? locations.filter((l) => l !== loc) : [...locations, loc])
                    }
                  >
                    {loc}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Work Type</Label>
            <div className="flex flex-col gap-2 pt-1">
              {WORK_TYPE_OPTIONS.map(({ value, label }) => {
                const checked = workTypes.includes(value);
                return (
                  <label key={value} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(c) =>
                        setWorkTypes(c ? [...workTypes, value] : workTypes.filter((w) => w !== value))
                      }
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Exact Job Titles</Label>
            <TagInput
              value={exactTitles}
              onChange={setExactTitles}
              placeholder="e.g. Product Marketing Manager"
            />
            <p className="text-[11px] text-muted-foreground leading-snug">
              Jobs are kept only if their title contains one of these phrases.
            </p>
          </div>

          {incomplete && (
            <div className="flex items-start gap-2 text-[11px] text-warning bg-warning/10 border border-warning/30 rounded-md px-2 py-1.5">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>Add at least one title, location, and work type to scan.</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SaveIndicator({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  if (state === "saving") {
    return (
      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Saving…
      </span>
    );
  }
  if (state === "error") {
    return <span className="text-[11px] text-destructive">Save failed</span>;
  }
  if (state === "saved" && savedAt) {
    return (
      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <Check className="h-3 w-3 text-success" />
        Saved {formatDistanceToNow(savedAt, { addSuffix: true })}
      </span>
    );
  }
  return null;
}

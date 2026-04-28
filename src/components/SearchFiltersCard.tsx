import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { TagInput } from "@/components/TagInput";
import { toast } from "sonner";
import { Loader2, Save, SlidersHorizontal, ChevronDown, ChevronUp } from "lucide-react";
import type { Settings as SettingsRow, WorkType } from "@/lib/types";

const LOCATION_PRESETS = ["United States", "Canada", "Greater Toronto Area"];
const WORK_TYPE_OPTIONS: { value: WorkType; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

export default function SearchFiltersCard({
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exactTitles, setExactTitles] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);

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

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .update({
        exact_titles: exactTitles,
        locations,
        work_types: workTypes,
        updated_at: new Date().toISOString(),
      } as Partial<SettingsRow>)
      .eq("id", 1);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Filters saved");
  };

  const summary = loading
    ? "Loading filters…"
    : `${exactTitles.length} title${exactTitles.length === 1 ? "" : "s"} • ${locations.length} location${
        locations.length === 1 ? "" : "s"
      } • ${workTypes.length} work type${workTypes.length === 1 ? "" : "s"}`;

  return (
    <Card>
      <CardHeader className="cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <div>
              <CardTitle className="text-base">Search Filters</CardTitle>
              <CardDescription className="mt-0.5">{summary}</CardDescription>
            </div>
          </div>
          <Button variant="ghost" size="sm" type="button" aria-label={open ? "Collapse" : "Expand"}>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>
      {open && (
        <CardContent className="space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Locations</Label>
                <TagInput
                  value={locations}
                  onChange={setLocations}
                  placeholder="Add a location and press Enter…"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  {LOCATION_PRESETS.map((loc) => {
                    const active = locations.includes(loc);
                    return (
                      <Button
                        key={loc}
                        type="button"
                        variant={active ? "secondary" : "outline"}
                        size="sm"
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
                <Label>Work Type</Label>
                <div className="flex flex-wrap gap-4 pt-1">
                  {WORK_TYPE_OPTIONS.map(({ value, label }) => {
                    const checked = workTypes.includes(value);
                    return (
                      <label key={value} className="flex items-center gap-2 text-sm cursor-pointer">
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
                <Label>Exact Job Titles</Label>
                <TagInput
                  value={exactTitles}
                  onChange={setExactTitles}
                  placeholder="e.g. Product Marketing Manager"
                />
                <p className="text-xs text-muted-foreground">
                  Scraped jobs are kept only if their title contains one of these phrases (case-insensitive).
                </p>
              </div>

              <div className="flex justify-end">
                <Button onClick={save} disabled={saving}>
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  Save filters
                </Button>
              </div>
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}

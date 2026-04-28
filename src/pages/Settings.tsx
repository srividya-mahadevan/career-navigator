import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { TagInput } from "@/components/TagInput";
import { toast } from "sonner";
import { Loader2, Save, ShieldAlert } from "lucide-react";
import type { Settings as SettingsRow, WorkType } from "@/lib/types";

const empty: SettingsRow = {
  id: 1,
  gemini_key: "",
  apify_token: "",
  apify_actor_id: "valig~linkedin-jobs-scraper",
  target_titles: ["Senior Product Marketing", "Customer Success"],
  exact_titles: ["Product Marketing", "Customer Success"],
  locations: ["United States", "Canada", "Greater Toronto Area"],
  work_types: ["remote", "hybrid", "onsite"],
  base_resume: "",
  notify_enabled: true,
  updated_at: new Date().toISOString(),
};

const LOCATION_PRESETS = ["United States", "Canada", "Greater Toronto Area"];
const WORK_TYPE_OPTIONS: { value: WorkType; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

export default function Settings() {
  const [data, setData] = useState<SettingsRow>(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: row, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) {
        toast.error("Failed to load settings");
      } else if (row) {
        setData(row as SettingsRow);
      }
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .upsert({ ...data, id: 1, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Settings saved");
  };

  const requestNotificationPermission = async () => {
    if (!("Notification" in window)) {
      toast.error("Browser notifications not supported");
      return;
    }
    if (Notification.permission === "granted") {
      toast.success("Notifications already enabled");
      return;
    }
    const result = await Notification.requestPermission();
    if (result === "granted") toast.success("Notifications enabled");
    else toast.error("Notifications blocked");
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-5">
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            API keys, target roles, and your master resume.
          </p>
        </div>
      </header>

      <div className="p-8 max-w-3xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>AI &amp; Scraper Credentials</CardTitle>
            <CardDescription>
              Lovable AI is used by default for tailoring. Your Gemini key is the fallback if AI quota is exceeded.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gemini">Gemini API Key (fallback)</Label>
              <Input
                id="gemini"
                type="password"
                value={data.gemini_key ?? ""}
                onChange={(e) => setData({ ...data, gemini_key: e.target.value })}
                placeholder="AIza..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="apify">Apify API Token</Label>
              <Input
                id="apify"
                type="password"
                value={data.apify_token ?? ""}
                onChange={(e) => setData({ ...data, apify_token: e.target.value })}
                placeholder="apify_api_..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="actor">Apify Actor ID</Label>
              <Input
                id="actor"
                value={data.apify_actor_id ?? ""}
                onChange={(e) => setData({ ...data, apify_actor_id: e.target.value })}
                placeholder="bebity~linkedin-jobs-scraper"
              />
              <p className="text-xs text-muted-foreground">
                Format: <code className="font-mono">username~actor-name</code>. Default works for the Bebity LinkedIn scraper.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Search Filters</CardTitle>
            <CardDescription>
              Apify uses these to narrow the LinkedIn scrape, then a strict title filter runs before saving so only matching roles are kept.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Locations</Label>
              <TagInput
                value={data.locations}
                onChange={(locations) => setData({ ...data, locations })}
                placeholder="Add a location and press Enter…"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {LOCATION_PRESETS.map((loc) => {
                  const active = data.locations.includes(loc);
                  return (
                    <Button
                      key={loc}
                      type="button"
                      variant={active ? "secondary" : "outline"}
                      size="sm"
                      onClick={() =>
                        setData({
                          ...data,
                          locations: active
                            ? data.locations.filter((l) => l !== loc)
                            : [...data.locations, loc],
                        })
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
                  const checked = data.work_types.includes(value);
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2 text-sm cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) =>
                          setData({
                            ...data,
                            work_types: c
                              ? [...data.work_types, value]
                              : data.work_types.filter((w) => w !== value),
                          })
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
                value={data.exact_titles}
                onChange={(exact_titles) => setData({ ...data, exact_titles })}
                placeholder="e.g. Product Marketing"
              />
              <p className="text-xs text-muted-foreground">
                A scraped job is kept only if its title contains one of these phrases (case-insensitive).
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Master Resume</CardTitle>
            <CardDescription>
              The base resume the AI will tailor for each role. Plain text works best.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              value={data.base_resume ?? ""}
              onChange={(e) => setData({ ...data, base_resume: e.target.value })}
              rows={16}
              className="font-mono text-sm"
              placeholder="Paste your full resume here…"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>
              Get a browser notification when the daily scan finds new roles.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="notify" className="cursor-pointer">
                Enable browser notifications
              </Label>
              <Switch
                id="notify"
                checked={data.notify_enabled}
                onCheckedChange={(notify_enabled) => setData({ ...data, notify_enabled })}
              />
            </div>
            <Button variant="outline" size="sm" onClick={requestNotificationPermission}>
              Grant browser permission
            </Button>
          </CardContent>
        </Card>

        <Card className="border-warning/40 bg-warning/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-warning" />
              Single-user mode
            </CardTitle>
            <CardDescription>
              This workspace has no login. Anyone with the URL can read/write your settings and jobs. Keep the URL private.
            </CardDescription>
          </CardHeader>
        </Card>

        <div className="flex justify-end sticky bottom-4">
          <Button onClick={save} disabled={saving} size="lg" className="shadow-lg">
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}

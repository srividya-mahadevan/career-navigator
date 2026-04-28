import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { TagInput } from "@/components/TagInput";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  KeyRound,
  Search,
  FileText,
  Bell,
  Eye,
  EyeOff,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Settings as SettingsRow, WorkType } from "@/lib/types";
import { hasIndiaReferences, sanitizeBaseResume, FULL_NAME } from "@/lib/sanitizeResume";

type Section = "api" | "scraping" | "resume" | "notifications";

const empty: SettingsRow = {
  id: 1,
  gemini_key: "",
  apify_token: "",
  apify_actor_id: "valig~linkedin-jobs-scraper",
  target_titles: [],
  exact_titles: [],
  locations: [],
  work_types: ["remote", "hybrid", "onsite"],
  base_resume: "",
  notify_enabled: true,
  updated_at: new Date().toISOString(),
};

export default function Settings() {
  const [data, setData] = useState<SettingsRow>(empty);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<Section>("api");

  useEffect(() => {
    (async () => {
      const { data: row, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) toast.error("Failed to load settings");
      else if (row) setData(row as SettingsRow);
      setLoading(false);
    })();
  }, []);

  const update = (patch: Partial<SettingsRow>) => setData((d) => ({ ...d, ...patch }));

  const saveSection = async (fields: (keyof SettingsRow)[], successMsg: string) => {
    const payload: Partial<SettingsRow> = { updated_at: new Date().toISOString() };
    fields.forEach((k) => { (payload as Record<string, unknown>)[k] = data[k]; });
    const { error } = await supabase.from("settings").update(payload).eq("id", 1);
    if (error) toast.error(error.message);
    else toast.success(successMsg);
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const navItems: { id: Section; label: string; icon: typeof KeyRound }[] = [
    { id: "api", label: "API Keys", icon: KeyRound },
    { id: "scraping", label: "Scraping", icon: Search },
    { id: "resume", label: "Master Resume", icon: FileText },
    { id: "notifications", label: "Notifications", icon: Bell },
  ];

  return (
    <div className="flex-1 overflow-auto">
      <header className="px-8 pt-8 pb-6">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Configure API keys, scraping parameters, and your master resume.
        </p>
      </header>

      <div className="px-8 pb-12 flex gap-6 items-start">
        <Card className="w-64 shrink-0 p-2 sticky top-6">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active ? "bg-primary-soft text-primary font-semibold" : "text-muted-foreground hover:bg-secondary/60"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </Card>

        <div className="flex-1 min-w-0">
          {section === "api" && <ApiKeysSection data={data} update={update} onSave={() => saveSection(["gemini_key", "apify_token", "apify_actor_id"], "API Keys saved")} />}
          {section === "scraping" && <ScrapingSection data={data} update={update} onSave={() => saveSection(["target_titles", "exact_titles", "locations", "work_types"], "Scraping settings saved")} />}
          {section === "resume" && <MasterResumeSection data={data} update={update} onSave={() => saveSection(["base_resume"], "Master Resume saved")} />}
          {section === "notifications" && <NotificationsSection data={data} update={update} onSave={() => saveSection(["notify_enabled"], "Notification settings saved")} />}
        </div>
      </div>
    </div>
  );
}

/* ------------------------- API Keys ------------------------- */

function ApiKeysSection({
  data,
  update,
  onSave,
}: { data: SettingsRow; update: (p: Partial<SettingsRow>) => void; onSave: () => void }) {
  const [showApify, setShowApify] = useState(false);
  const [showGemini, setShowGemini] = useState(false);
  const [apifyState, setApifyState] = useState<{ tested: boolean; ok: boolean; msg: string }>({ tested: false, ok: false, msg: "" });
  const [geminiState, setGeminiState] = useState<{ tested: boolean; ok: boolean; msg: string }>({ tested: false, ok: false, msg: "" });
  const [testing, setTesting] = useState<"apify" | "gemini" | null>(null);

  const testApify = async () => {
    if (!data.apify_token) return toast.error("Add your Apify token first");
    setTesting("apify");
    try {
      const res = await fetch(`https://api.apify.com/v2/users/me?token=${encodeURIComponent(data.apify_token)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const username = body?.data?.username ?? "ok";
      setApifyState({ tested: true, ok: true, msg: `Token verified — ${username}` });
    } catch (e) {
      setApifyState({ tested: true, ok: false, msg: e instanceof Error ? e.message : "Connection failed" });
    } finally {
      setTesting(null);
    }
  };

  const testGemini = async () => {
    if (!data.gemini_key) return toast.error("Add your Gemini key first");
    setTesting("gemini");
    try {
      const { data: result, error } = await supabase.functions.invoke("verify-gemini", {
        body: { key: data.gemini_key },
      });
      if (error) throw error;
      const r = result as { ok: boolean; model?: string; error?: string };
      if (r.ok) setGeminiState({ tested: true, ok: true, msg: `Key verified — ${r.model ?? "gemini"}` });
      else setGeminiState({ tested: true, ok: false, msg: r.error ?? "Verification failed" });
    } catch (e) {
      setGeminiState({ tested: true, ok: false, msg: e instanceof Error ? e.message : "Verification failed" });
    } finally {
      setTesting(null);
    }
  };

  return (
    <Card className="p-7 space-y-7">
      <div>
        <h2 className="text-xl font-bold">API Keys</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Keys are stored in your backend settings row and never exposed to the browser after saving.
        </p>
      </div>

      <CredentialField
        label="Apify API Token"
        helper="Used by the scan-jobs Edge Function to call the LinkedIn scraper actor."
        helperLink={{ href: "https://console.apify.com/account/integrations", label: "Get token" }}
        value={data.apify_token ?? ""}
        onChange={(v) => { update({ apify_token: v }); setApifyState({ tested: false, ok: false, msg: "" }); }}
        masked={!showApify}
        onToggleMask={() => setShowApify((s) => !s)}
        onTest={testApify}
        testing={testing === "apify"}
        state={apifyState}
      />

      <div className="space-y-2">
        <Label className="text-sm font-semibold">Apify Actor ID</Label>
        <p className="text-xs text-muted-foreground">The Apify actor used for scraping. Default: <code className="font-mono">valig~linkedin-jobs-scraper</code>.</p>
        <Input
          value={data.apify_actor_id ?? ""}
          onChange={(e) => update({ apify_actor_id: e.target.value })}
          placeholder="valig~linkedin-jobs-scraper"
          className="font-mono text-sm"
        />
      </div>

      <CredentialField
        label="Google Gemini API Key"
        helper="Used by the tailor-resume Edge Function. Model: gemini-2.5-pro."
        helperLink={{ href: "https://aistudio.google.com/app/apikey", label: "Get key" }}
        value={data.gemini_key ?? ""}
        onChange={(v) => { update({ gemini_key: v }); setGeminiState({ tested: false, ok: false, msg: "" }); }}
        masked={!showGemini}
        onToggleMask={() => setShowGemini((s) => !s)}
        onTest={testGemini}
        testing={testing === "gemini"}
        state={geminiState}
      />

      <div className="flex justify-end pt-2">
        <Button onClick={onSave} className="rounded-full px-6">
          <Save className="h-4 w-4 mr-2" /> Save API Keys
        </Button>
      </div>
    </Card>
  );
}

function CredentialField({
  label,
  helper,
  helperLink,
  value,
  onChange,
  masked,
  onToggleMask,
  onTest,
  testing,
  state,
}: {
  label: string;
  helper: string;
  helperLink?: { href: string; label: string };
  value: string;
  onChange: (v: string) => void;
  masked: boolean;
  onToggleMask: () => void;
  onTest: () => void;
  testing: boolean;
  state: { tested: boolean; ok: boolean; msg: string };
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-semibold">{label}</Label>
        {helperLink && (
          <a href={helperLink.href} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            {helperLink.label} <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{helper}</p>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            type={masked ? "password" : "text"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={onToggleMask}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={masked ? "Show" : "Hide"}
          >
            {masked ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </div>
        <Button variant="outline" onClick={onTest} disabled={testing || !value} className="min-w-[88px]">
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : state.ok ? <><CheckCircle2 className="h-4 w-4 mr-1.5 text-success" /> Test</> : "Test"}
        </Button>
      </div>
      {state.tested && (
        <div className={cn("text-xs inline-flex items-center gap-1.5", state.ok ? "text-success" : "text-destructive")}>
          {state.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
          {state.msg}
        </div>
      )}
    </div>
  );
}

/* ------------------------- Scraping ------------------------- */

function ScrapingSection({
  data,
  update,
  onSave,
}: { data: SettingsRow; update: (p: Partial<SettingsRow>) => void; onSave: () => void }) {
  return (
    <Card className="p-7 space-y-7">
      <div>
        <h2 className="text-xl font-bold">Scraping Parameters</h2>
        <p className="text-sm text-muted-foreground mt-1">
          These parameters are passed to the Apify LinkedIn Jobs scraper actor on every scan.
        </p>
      </div>

      <FieldGroup
        label="Target Titles (broad)"
        helper="Keyword-based title matching. The scraper will search for jobs containing these terms."
      >
        <TagInput
          value={data.target_titles ?? []}
          onChange={(v) => update({ target_titles: v })}
          placeholder="Add more…"
        />
        <FieldHint>Press Enter or comma to add · Backspace to remove last</FieldHint>
      </FieldGroup>

      <FieldGroup
        label="Exact Titles"
        helper="Strict title matching. Jobs must contain these phrases (case-insensitive) to be included."
      >
        <TagInput
          value={data.exact_titles ?? []}
          onChange={(v) => update({ exact_titles: v })}
          placeholder="Add more…"
        />
        <FieldHint>Press Enter or comma to add · Backspace to remove last</FieldHint>
      </FieldGroup>

      <FieldGroup
        label="Locations"
        helper="Geographic filters passed to the scraper. Scope classification (Remote NA vs Local GTA) is applied automatically."
      >
        <TagInput
          value={data.locations ?? []}
          onChange={(v) => update({ locations: v })}
          placeholder="Add more…"
        />
        <FieldHint>Press Enter or comma to add · Backspace to remove last</FieldHint>
      </FieldGroup>

      <FieldGroup
        label="Work Types"
        helper="Filter by arrangement type. Accepted values: remote, hybrid, onsite."
      >
        <TagInput
          value={data.work_types ?? []}
          onChange={(v) => update({ work_types: v.filter((x) => ["remote", "hybrid", "onsite"].includes(x)) as WorkType[] })}
          placeholder="Add more…"
        />
        <FieldHint>Press Enter or comma to add · Backspace to remove last</FieldHint>
      </FieldGroup>

      <div className="rounded-lg border border-primary/20 bg-primary-soft/50 p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold text-primary mb-1">
          <Info className="h-4 w-4" /> Scope Auto-Classification
        </div>
        <p className="text-foreground/80 leading-relaxed">
          Jobs are tagged <strong>Remote NA</strong> when the job's location is anywhere in the US/Canada, or <strong>Local GTA</strong> when the location contains "Toronto", "Greater Toronto", "GTA", or "Mississauga". Hybrid and on-site jobs outside the GTA are discarded by the scan-jobs Edge Function before they reach the database.
        </p>
      </div>

      <div className="flex justify-end pt-2">
        <Button onClick={onSave} className="rounded-full px-6">
          <Save className="h-4 w-4 mr-2" /> Save Scraping Settings
        </Button>
      </div>
    </Card>
  );
}

function FieldGroup({ label, helper, children }: { label: string; helper: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-semibold">{label}</Label>
      <p className="text-xs text-muted-foreground">{helper}</p>
      {children}
    </div>
  );
}
function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] text-muted-foreground">{children}</p>;
}

/* ------------------------- Master Resume ------------------------- */

function MasterResumeSection({
  data,
  update,
  onSave,
}: { data: SettingsRow; update: (p: Partial<SettingsRow>) => void; onSave: () => void }) {
  const text = data.base_resume ?? "";
  const indiaDetected = useMemo(() => hasIndiaReferences(text), [text]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const sanitized = useMemo(() => sanitizeBaseResume(text), [text]);

  return (
    <Card className="p-7 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Master Resume</h2>
          <p className="text-sm text-muted-foreground mt-1">
            This is the base resume the AI uses for all tailoring. Paste the plain-text version here.
          </p>
        </div>
        <FileText className="h-5 w-5 text-muted-foreground" />
      </div>

      {indiaDetected && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-warning mb-1">
            <AlertTriangle className="h-4 w-4" /> India references detected
          </div>
          <p className="text-foreground/80">
            Your resume contains references to India or Indian cities. These will be stripped automatically during tailoring, but it is recommended to clean the base resume now.
          </p>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <Label className="text-sm font-semibold">Resume Text</Label>
          <span className="text-xs text-muted-foreground tabular-nums">{text.length.toLocaleString()} chars</span>
        </div>
        <Textarea
          value={text}
          onChange={(e) => update({ base_resume: e.target.value })}
          rows={20}
          className="font-mono text-xs"
          placeholder="Paste your full master resume here…"
        />
      </div>

      <div className="rounded-lg border border-primary/20 bg-primary-soft/50 p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold text-primary mb-1">
          <ShieldCheck className="h-4 w-4" /> Identity Lock Active
        </div>
        <p className="text-foreground/80 leading-relaxed">
          The candidate name is locked to <strong>{FULL_NAME}</strong> at all times. The AI is instructed to never alter, abbreviate, or replace this name. All AI-generated resumes are sanitized on the client before display and before export.
        </p>
      </div>

      <div className="flex items-center justify-between pt-2 flex-wrap gap-2">
        <Button variant="outline" onClick={() => setPreviewOpen(true)} disabled={!text}>
          <ShieldCheck className="h-4 w-4 mr-2" /> Preview Sanitized Version
        </Button>
        <Button onClick={onSave} className="rounded-full px-6">
          <Save className="h-4 w-4 mr-2" /> Save Master Resume
        </Button>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Sanitized Master Resume</DialogTitle>
            <DialogDescription>
              India references stripped and the candidate name forced to {FULL_NAME}. This is what the AI sees.
            </DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap font-mono text-xs bg-secondary/50 p-4 rounded-md max-h-[60vh] overflow-auto">
            {sanitized || "(empty)"}
          </pre>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ------------------------- Notifications ------------------------- */

function NotificationsSection({
  data,
  update,
  onSave,
}: { data: SettingsRow; update: (p: Partial<SettingsRow>) => void; onSave: () => void }) {
  const grant = async () => {
    if (!("Notification" in window)) return toast.error("Browser notifications not supported");
    if (Notification.permission === "granted") return toast.success("Notifications already enabled");
    const result = await Notification.requestPermission();
    if (result === "granted") toast.success("Notifications enabled");
    else toast.error("Notifications blocked");
  };

  return (
    <Card className="p-7 space-y-5">
      <div>
        <h2 className="text-xl font-bold">Notifications</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Get a browser notification when the daily scan finds new roles.
        </p>
      </div>

      <div className="flex items-center justify-between p-4 rounded-lg border border-border">
        <div>
          <Label htmlFor="notify" className="text-sm font-semibold cursor-pointer">Enable browser notifications</Label>
          <p className="text-xs text-muted-foreground mt-0.5">Required for "Auto scan OK" status on the Job Feed.</p>
        </div>
        <Switch
          id="notify"
          checked={data.notify_enabled}
          onCheckedChange={(notify_enabled) => update({ notify_enabled })}
        />
      </div>

      <Button variant="outline" size="sm" onClick={grant}>Grant browser permission</Button>

      <div className="flex justify-end pt-2">
        <Button onClick={onSave} className="rounded-full px-6">
          <Save className="h-4 w-4 mr-2" /> Save Notification Settings
        </Button>
      </div>
    </Card>
  );
}

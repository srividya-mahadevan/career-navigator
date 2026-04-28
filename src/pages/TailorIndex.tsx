import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Save, Wand2 } from "lucide-react";

export default function TailorIndex() {
  const navigate = useNavigate();
  const [resume, setResume] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("settings")
        .select("base_resume")
        .eq("id", 1)
        .maybeSingle();
      if (error) toast.error("Failed to load resume");
      else setResume(data?.base_resume ?? "");
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .update({ base_resume: resume, updated_at: new Date().toISOString() })
      .eq("id", 1);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Resume saved");
  };

  return (
    <div className="flex-1 overflow-auto">
      <header className="border-b border-border bg-background sticky top-0 z-10">
        <div className="px-8 py-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Tailor</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Edit your master resume here. Pick a job from the feed to generate a tailored version.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/")}>
              <Wand2 className="h-4 w-4 mr-2" /> Pick a job to tailor
            </Button>
            <Button onClick={save} disabled={saving || loading}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Save resume
            </Button>
          </div>
        </div>
      </header>

      <div className="p-8 max-w-4xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Master Resume</CardTitle>
            <CardDescription>
              The base resume the AI will tailor for each role. Plain text works best.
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
      </div>
    </div>
  );
}

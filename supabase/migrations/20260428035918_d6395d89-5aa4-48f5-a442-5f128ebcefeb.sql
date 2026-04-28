
-- Enable extensions for cron + http
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Settings: singleton row keyed by id=1
CREATE TABLE public.settings (
  id INT PRIMARY KEY DEFAULT 1,
  gemini_key TEXT DEFAULT '',
  apify_token TEXT DEFAULT '',
  apify_actor_id TEXT DEFAULT 'bebity~linkedin-jobs-scraper',
  target_titles TEXT[] NOT NULL DEFAULT ARRAY['Senior Product Marketing','Customer Success'],
  base_resume TEXT DEFAULT '',
  notify_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT settings_singleton CHECK (id = 1)
);

INSERT INTO public.settings (id) VALUES (1);

-- Jobs
CREATE TABLE public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  company TEXT,
  location TEXT,
  description TEXT,
  url TEXT NOT NULL UNIQUE,
  work_type TEXT,
  date_posted DATE,
  scope TEXT NOT NULL CHECK (scope IN ('remote_na','local_gta')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','archived')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX jobs_status_idx ON public.jobs(status);
CREATE INDEX jobs_scope_idx ON public.jobs(scope);
CREATE INDEX jobs_first_seen_idx ON public.jobs(first_seen_at DESC);

-- Tailored resumes
CREATE TABLE public.tailored_resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  tailored_text TEXT NOT NULL,
  accepted_suggestions JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX tailored_resumes_job_idx ON public.tailored_resumes(job_id);

-- Scan runs
CREATE TABLE public.scan_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  scope TEXT,
  new_count INT NOT NULL DEFAULT 0,
  total_count INT NOT NULL DEFAULT 0,
  trigger TEXT NOT NULL DEFAULT 'manual',
  error TEXT
);

CREATE INDEX scan_runs_started_idx ON public.scan_runs(started_at DESC);

-- RLS: enable but allow all (single-user app)
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tailored_resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public access" ON public.settings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.jobs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.tailored_resumes FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.scan_runs FOR ALL USING (true) WITH CHECK (true);

-- Schedule daily scan at 08:00 America/Toronto = 12:00 UTC (DST-naive; close enough)
SELECT cron.schedule(
  'daily-job-scan',
  '0 12 * * *',
  $$
  SELECT net.http_post(
    url:='https://bhcskdwcyzmvflzkowpc.supabase.co/functions/v1/daily-scan',
    headers:='{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoY3NrZHdjeXptdmZsemtvd3BjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczMzg1NzEsImV4cCI6MjA5MjkxNDU3MX0.4rRrPX4VfikmmoLa0Ln6w0Vf6HBd8b0zT1U4IQa0a8E"}'::jsonb,
    body:='{"trigger":"cron"}'::jsonb
  );
  $$
);

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS locations text[] NOT NULL DEFAULT ARRAY['United States','Canada','Greater Toronto Area'],
  ADD COLUMN IF NOT EXISTS work_types text[] NOT NULL DEFAULT ARRAY['remote','hybrid','onsite'],
  ADD COLUMN IF NOT EXISTS exact_titles text[] NOT NULL DEFAULT ARRAY['Product Marketing','Customer Success'];

ALTER TABLE public.jobs ALTER COLUMN scope DROP NOT NULL;
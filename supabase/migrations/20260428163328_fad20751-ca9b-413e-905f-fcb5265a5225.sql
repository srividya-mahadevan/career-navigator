ALTER TABLE public.settings
  ALTER COLUMN apify_actor_id SET DEFAULT 'valig~linkedin-jobs-scraper';

UPDATE public.settings
  SET apify_actor_id = 'valig~linkedin-jobs-scraper'
  WHERE id = 1
    AND (apify_actor_id IS NULL
         OR apify_actor_id = ''
         OR apify_actor_id = 'bebity~linkedin-jobs-scraper');
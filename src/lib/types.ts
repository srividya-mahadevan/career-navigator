export type JobScope = "remote_na" | "local_gta";
export type JobStatus = "new" | "reviewed" | "archived";

export interface Job {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  description: string | null;
  url: string;
  work_type: string | null;
  date_posted: string | null;
  scope: JobScope;
  status: JobStatus;
  first_seen_at: string;
  created_at: string;
}

export interface Suggestion {
  id: string;
  section: string;
  original_text: string;
  new_text: string;
}

export type WorkType = "remote" | "hybrid" | "onsite";

export interface Settings {
  id: number;
  gemini_key: string;
  apify_token: string;
  apify_actor_id: string;
  target_titles: string[];
  exact_titles: string[];
  locations: string[];
  work_types: WorkType[];
  base_resume: string;
  notify_enabled: boolean;
  updated_at: string;
}

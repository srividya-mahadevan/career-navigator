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

export type SuggestionCategory = "Critical" | "Strategic" | "Refinement";
export type SuggestionType =
  | "Keyword Gap"
  | "Messaging Simplicity"
  | "Executive Impact"
  | "Narrative Pivot";

export interface SuggestionTarget {
  section: "summary" | "skills" | "experience" | "extras";
  role_index?: number;
  bullet_index?: number;
  item_index?: number;
  extras_index?: number;
}

export type SuggestionAction = "replace" | "remove" | "append";

export interface Suggestion {
  id: string;
  section: string;
  original_text: string;
  new_text: string;
  category?: SuggestionCategory;
  type?: SuggestionType;
  target?: SuggestionTarget;
  action?: SuggestionAction;
}

export interface ResumeHeader {
  name: string;
  title?: string;
  location?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  website?: string;
}

export interface ResumeExperience {
  title: string;
  company: string;
  location?: string;
  start: string;
  end: string;
  bullets: string[];
}

export interface ResumeEducation {
  degree: string;
  school: string;
  year?: string;
  location?: string;
}

export interface ResumeExtra {
  heading: string;
  items: string[];
}

export interface TailoredResume {
  header: ResumeHeader;
  summary?: string;
  experience: ResumeExperience[];
  education: ResumeEducation[];
  skills: string[];
  extras?: ResumeExtra[];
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

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      jobs: {
        Row: {
          company: string | null
          created_at: string
          date_posted: string | null
          description: string | null
          first_seen_at: string
          id: string
          location: string | null
          scope: string | null
          status: string
          title: string
          url: string
          work_type: string | null
        }
        Insert: {
          company?: string | null
          created_at?: string
          date_posted?: string | null
          description?: string | null
          first_seen_at?: string
          id?: string
          location?: string | null
          scope?: string | null
          status?: string
          title: string
          url: string
          work_type?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          date_posted?: string | null
          description?: string | null
          first_seen_at?: string
          id?: string
          location?: string | null
          scope?: string | null
          status?: string
          title?: string
          url?: string
          work_type?: string | null
        }
        Relationships: []
      }
      scan_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          new_count: number
          scope: string | null
          started_at: string
          total_count: number
          trigger: string
        }
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          new_count?: number
          scope?: string | null
          started_at?: string
          total_count?: number
          trigger?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          new_count?: number
          scope?: string | null
          started_at?: string
          total_count?: number
          trigger?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          apify_actor_id: string | null
          apify_token: string | null
          base_resume: string | null
          exact_titles: string[]
          gemini_key: string | null
          id: number
          locations: string[]
          notify_enabled: boolean
          target_titles: string[]
          updated_at: string
          work_types: string[]
        }
        Insert: {
          apify_actor_id?: string | null
          apify_token?: string | null
          base_resume?: string | null
          exact_titles?: string[]
          gemini_key?: string | null
          id?: number
          locations?: string[]
          notify_enabled?: boolean
          target_titles?: string[]
          updated_at?: string
          work_types?: string[]
        }
        Update: {
          apify_actor_id?: string | null
          apify_token?: string | null
          base_resume?: string | null
          exact_titles?: string[]
          gemini_key?: string | null
          id?: number
          locations?: string[]
          notify_enabled?: boolean
          target_titles?: string[]
          updated_at?: string
          work_types?: string[]
        }
        Relationships: []
      }
      tailored_resumes: {
        Row: {
          accepted_suggestions: Json | null
          created_at: string
          id: string
          job_id: string
          live_instructions: string | null
          tailored_json: Json | null
          tailored_text: string
        }
        Insert: {
          accepted_suggestions?: Json | null
          created_at?: string
          id?: string
          job_id: string
          live_instructions?: string | null
          tailored_json?: Json | null
          tailored_text: string
        }
        Update: {
          accepted_suggestions?: Json | null
          created_at?: string
          id?: string
          job_id?: string
          live_instructions?: string | null
          tailored_json?: Json | null
          tailored_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "tailored_resumes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

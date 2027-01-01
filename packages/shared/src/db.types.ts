export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      access_cuts: {
        Row: {
          cut_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cut_at: string;
          user_id: string;
        };
        Update: {
          cut_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      api_tokens: {
        Row: {
          created_at: string;
          id: string;
          last_used_at: string | null;
          name: string;
          prefix: string;
          revoked_at: string | null;
          token_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          name: string;
          prefix: string;
          revoked_at?: string | null;
          token_hash: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          name?: string;
          prefix?: string;
          revoked_at?: string | null;
          token_hash?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      beta_allowlist: {
        Row: {
          created_at: string;
          domain: string | null;
          email: string | null;
          id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          domain?: string | null;
          email?: string | null;
          id?: string;
          note?: string | null;
        };
        Update: {
          created_at?: string;
          domain?: string | null;
          email?: string | null;
          id?: string;
          note?: string | null;
        };
        Relationships: [];
      };
      card_image_cleanup: {
        Row: {
          created_at: string;
          path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          path: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          path?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      card_image_reserve_log: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      card_images: {
        Row: {
          card_id: string;
          created_at: string;
          height: number;
          id: string;
          is_cover: boolean;
          mime_type: string;
          name: string;
          position: number;
          size_bytes: number;
          status: string;
          storage_path: string;
          thumb_path: string;
          user_id: string;
          width: number;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          created_at?: string;
          height: number;
          id?: string;
          is_cover?: boolean;
          mime_type: string;
          name: string;
          position?: number;
          size_bytes: number;
          status?: string;
          storage_path: string;
          thumb_path: string;
          user_id?: string;
          width: number;
        };
        Update: {
          card_id?: string;
          created_at?: string;
          height?: number;
          id?: string;
          is_cover?: boolean;
          mime_type?: string;
          name?: string;
          position?: number;
          size_bytes?: number;
          status?: string;
          storage_path?: string;
          thumb_path?: string;
          user_id?: string;
          width?: number;
        };
        Relationships: [
          {
            foreignKeyName: "card_images_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "content_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      content_cards: {
        Row: {
          caption: string;
          created_at: string;
          hook: string;
          id: string;
          notes: string;
          platform: Database["public"]["Enums"]["card_platform"];
          position: number;
          record_date: string | null;
          result_comments: number | null;
          result_followers: number | null;
          result_likes: number | null;
          result_saves: number | null;
          result_url: string | null;
          result_views: number | null;
          scheduled_date: string | null;
          scheduled_time: string | null;
          script: string;
          series_id: string | null;
          series_slot: string | null;
          source: string;
          status: Database["public"]["Enums"]["card_status"];
          template_ref: string | null;
          title: string;
          updated_at: string;
          user_id: string;
          version_of: string | null;
          mcp_card_json: Json | null;
        };
        ComputedFields: "mcp_card_json";
        Insert: {
          caption?: string;
          created_at?: string;
          hook?: string;
          id?: string;
          notes?: string;
          platform: Database["public"]["Enums"]["card_platform"];
          position?: number;
          record_date?: string | null;
          result_comments?: number | null;
          result_followers?: number | null;
          result_likes?: number | null;
          result_saves?: number | null;
          result_url?: string | null;
          result_views?: number | null;
          scheduled_date?: string | null;
          scheduled_time?: string | null;
          script?: string;
          series_id?: string | null;
          series_slot?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["card_status"];
          template_ref?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
          version_of?: string | null;
        };
        Update: {
          caption?: string;
          created_at?: string;
          hook?: string;
          id?: string;
          notes?: string;
          platform?: Database["public"]["Enums"]["card_platform"];
          position?: number;
          record_date?: string | null;
          result_comments?: number | null;
          result_followers?: number | null;
          result_likes?: number | null;
          result_saves?: number | null;
          result_url?: string | null;
          result_views?: number | null;
          scheduled_date?: string | null;
          scheduled_time?: string | null;
          script?: string;
          series_id?: string | null;
          series_slot?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["card_status"];
          template_ref?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
          version_of?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "content_cards_series_fk";
            columns: ["user_id", "series_id"];
            isOneToOne: false;
            referencedRelation: "content_series";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      content_series: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          platform: Database["public"]["Enums"]["card_platform"];
          scheduled_time: string | null;
          template_ref: string | null;
          updated_at: string;
          user_id: string;
          weekdays: number[];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          platform: Database["public"]["Enums"]["card_platform"];
          scheduled_time?: string | null;
          template_ref?: string | null;
          updated_at?: string;
          user_id?: string;
          weekdays: number[];
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          platform?: Database["public"]["Enums"]["card_platform"];
          scheduled_time?: string | null;
          template_ref?: string | null;
          updated_at?: string;
          user_id?: string;
          weekdays?: number[];
        };
        Relationships: [];
      };
      desktop_login_attempts: {
        Row: {
          attempts: number;
          bucket: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          bucket: string;
          window_start: string;
        };
        Update: {
          attempts?: number;
          bucket?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      desktop_login_codes: {
        Row: {
          challenge: string;
          code_hash: string;
          created_at: string;
          expires_at: string;
          failed_attempts: number;
          password_mark: string;
          session_id: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge: string;
          code_hash: string;
          created_at?: string;
          expires_at: string;
          failed_attempts?: number;
          password_mark: string;
          session_id: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          challenge?: string;
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          failed_attempts?: number;
          password_mark?: string;
          session_id?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      findings: {
        Row: {
          confidence: number;
          created_at: string;
          description: string | null;
          evidence_refs: NonNullable<Json>;
          fix_prompt: string | null;
          id: string;
          recommendation: string | null;
          scan_id: string;
          severity: Database["public"]["Enums"]["finding_severity"];
          source: string;
          status: Database["public"]["Enums"]["finding_status"];
          steps_to_reproduce: NonNullable<Json>;
          test_case_id: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          confidence: number;
          created_at?: string;
          description?: string | null;
          evidence_refs?: NonNullable<Json>;
          fix_prompt?: string | null;
          id?: string;
          recommendation?: string | null;
          scan_id: string;
          severity: Database["public"]["Enums"]["finding_severity"];
          source?: string;
          status?: Database["public"]["Enums"]["finding_status"];
          steps_to_reproduce?: NonNullable<Json>;
          test_case_id?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          confidence?: number;
          created_at?: string;
          description?: string | null;
          evidence_refs?: NonNullable<Json>;
          fix_prompt?: string | null;
          id?: string;
          recommendation?: string | null;
          scan_id?: string;
          severity?: Database["public"]["Enums"]["finding_severity"];
          source?: string;
          status?: Database["public"]["Enums"]["finding_status"];
          steps_to_reproduce?: NonNullable<Json>;
          test_case_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "findings_scan_id_user_id_fkey";
            columns: ["scan_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "scans";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "findings_test_case_id_user_id_fkey";
            columns: ["test_case_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "test_cases";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      mcp_image_uploads: {
        Row: {
          card_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          mime_type: string;
          name: string | null;
          path: string;
          size_bytes: number;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          mime_type: string;
          name?: string | null;
          path: string;
          size_bytes: number;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          card_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          mime_type?: string;
          name?: string | null;
          path?: string;
          size_bytes?: number;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mcp_image_uploads_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "content_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          access_reset_at: string | null;
          access_reset_provider: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          access_reset_at?: string | null;
          access_reset_provider?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
        };
        Update: {
          access_reset_at?: string | null;
          access_reset_provider?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          authorization_confirmed_at: string;
          authorization_locale: string;
          authorization_statement_version: string;
          base_url: string;
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          authorization_confirmed_at?: string;
          authorization_locale?: string;
          authorization_statement_version: string;
          base_url: string;
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          authorization_confirmed_at?: string;
          authorization_locale?: string;
          authorization_statement_version?: string;
          base_url?: string;
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      scan_artifacts: {
        Row: {
          artifact_type: Database["public"]["Enums"]["artifact_type"];
          content_type: string;
          created_at: string;
          id: string;
          metadata: NonNullable<Json>;
          scan_id: string;
          size_bytes: number | null;
          storage_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artifact_type: Database["public"]["Enums"]["artifact_type"];
          content_type: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          scan_id: string;
          size_bytes?: number | null;
          storage_path: string;
          user_id: string;
        };
        Update: {
          artifact_type?: Database["public"]["Enums"]["artifact_type"];
          content_type?: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          scan_id?: string;
          size_bytes?: number | null;
          storage_path?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scan_artifacts_scan_id_user_id_fkey";
            columns: ["scan_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "scans";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      scan_usage: {
        Row: {
          created_at: string;
          otto_fault: boolean;
          scan_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          otto_fault?: boolean;
          scan_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          otto_fault?: boolean;
          scan_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      scans: {
        Row: {
          attempts: number;
          cancel_requested_at: string | null;
          config: NonNullable<Json>;
          created_at: string;
          error_code: string | null;
          error_message: string | null;
          finished_at: string | null;
          id: string;
          lease_expires_at: string | null;
          locale: string;
          locked_by: string | null;
          project_id: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["scan_status"];
          summary: Json | null;
          target_url: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          cancel_requested_at?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          error_code?: string | null;
          error_message?: string | null;
          finished_at?: string | null;
          id?: string;
          lease_expires_at?: string | null;
          locale?: string;
          locked_by?: string | null;
          project_id: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["scan_status"];
          summary?: Json | null;
          target_url: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          cancel_requested_at?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          error_code?: string | null;
          error_message?: string | null;
          finished_at?: string | null;
          id?: string;
          lease_expires_at?: string | null;
          locale?: string;
          locked_by?: string | null;
          project_id?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["scan_status"];
          summary?: Json | null;
          target_url?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scans_project_id_user_id_fkey";
            columns: ["project_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      script_templates: {
        Row: {
          created_at: string;
          hook: string;
          id: string;
          name: string;
          script: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          hook?: string;
          id?: string;
          name: string;
          script?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          hook?: string;
          id?: string;
          name?: string;
          script?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      test_cases: {
        Row: {
          category: Database["public"]["Enums"]["test_category"];
          created_at: string;
          evidence: NonNullable<Json>;
          expected: string | null;
          id: string;
          name: string;
          observed: string | null;
          scan_id: string;
          status: Database["public"]["Enums"]["test_status"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["test_category"];
          created_at?: string;
          evidence?: NonNullable<Json>;
          expected?: string | null;
          id?: string;
          name: string;
          observed?: string | null;
          scan_id: string;
          status: Database["public"]["Enums"]["test_status"];
          user_id: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["test_category"];
          created_at?: string;
          evidence?: NonNullable<Json>;
          expected?: string | null;
          id?: string;
          name?: string;
          observed?: string | null;
          scan_id?: string;
          status?: Database["public"]["Enums"]["test_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "test_cases_scan_id_user_id_fkey";
            columns: ["scan_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "scans";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      waitlist: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          locale: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          locale?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          locale?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      account_access: { Args: Record<PropertyKey, never>; Returns: Json };
      assert_live_session: { Args: Record<PropertyKey, never>; Returns: boolean };
      before_user_created_hook: { Args: { event: Json }; Returns: Json };
      cancel_scan: { Args: { p_scan_id: string }; Returns: undefined };
      card_image_upload_allowed: { Args: { p_name: string }; Returns: boolean };
      card_images_real_bytes: { Args: { p_uid: string }; Returns: number };
      card_images_usage: { Args: Record<PropertyKey, never>; Returns: Json };
      card_images_used_bytes: { Args: { p_skip?: string; p_uid: string }; Returns: number };
      claim_next_scan: {
        Args: { p_lease_seconds?: number; p_worker_id: string };
        Returns: {
          attempts: number;
          cancel_requested_at: string | null;
          config: NonNullable<Json>;
          created_at: string;
          error_code: string | null;
          error_message: string | null;
          finished_at: string | null;
          id: string;
          lease_expires_at: string | null;
          locale: string;
          locked_by: string | null;
          project_id: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["scan_status"];
          summary: Json | null;
          target_url: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "scans";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      confirm_card_image: {
        Args: { p_id: string };
        Returns: {
          card_id: string;
          created_at: string;
          height: number;
          id: string;
          is_cover: boolean;
          mime_type: string;
          name: string;
          position: number;
          size_bytes: number;
          status: string;
          storage_path: string;
          thumb_path: string;
          user_id: string;
          width: number;
        };
        SetofOptions: {
          from: "*";
          to: "card_images";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_desktop_login_code: { Args: { p_code: string }; Returns: boolean };
      create_api_token: { Args: { p_name: string }; Returns: Json };
      create_desktop_login_code: { Args: { p_challenge: string }; Returns: Json };
      delete_card_image: { Args: { p_id: string }; Returns: boolean };
      dismiss_access_reset: { Args: Record<PropertyKey, never>; Returns: undefined };
      extend_scan_lease: {
        Args: { p_lease_seconds?: number; p_scan_id: string; p_worker_id: string };
        Returns: boolean;
      };
      join_waitlist: { Args: { p_email: string; p_locale?: string }; Returns: undefined };
      mcp_auth: { Args: { p_token: string }; Returns: string };
      mcp_card_json: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["content_cards"]["Row"],
            Database["public"]["Tables"]["content_cards"]["ComputedFields"]
          >;
        };
        Returns: Json;
      };
      mcp_confirm_card_image: { Args: { p_id: string; p_token: string }; Returns: Json };
      mcp_create_cards: { Args: { p_cards: Json; p_token: string }; Returns: Json };
      mcp_image_clean_name: { Args: { p_name: string }; Returns: string };
      mcp_image_upload_allowed: { Args: { p_metadata: Json; p_name: string }; Returns: boolean };
      mcp_list_cards: {
        Args: {
          p_from?: string;
          p_limit?: number;
          p_platform?: string;
          p_status?: string;
          p_to?: string;
          p_token: string;
        };
        Returns: Json;
      };
      mcp_parse_card: { Args: { p_create: boolean; p_obj: Json; p_where: string }; Returns: Json };
      mcp_reserve_card_image: {
        Args: {
          p_card_id: string;
          p_mime: string;
          p_name?: string;
          p_size: number;
          p_token: string;
        };
        Returns: Json;
      };
      mcp_text_field: {
        Args: { p_default: string; p_key: string; p_max: number; p_obj: Json; p_where: string };
        Returns: string;
      };
      mcp_update_card: {
        Args: { p_card_id: string; p_patch: Json; p_token: string };
        Returns: Json;
      };
      mcp_whoami: { Args: { p_token: string }; Returns: Json };
      recently_cut: { Args: { p_user: string }; Returns: boolean };
      redeem_desktop_login_code: {
        Args: { p_client_ip: string; p_code: string; p_platform_ip: string; p_verifier: string };
        Returns: Json;
      };
      request_scan: { Args: { p_locale?: string; p_project_id: string }; Returns: string };
      require_live_session: { Args: Record<PropertyKey, never>; Returns: undefined };
      reserve_card_image: {
        Args: {
          p_card_id: string;
          p_height: number;
          p_mime: string;
          p_name: string;
          p_size: number;
          p_width: number;
        };
        Returns: Json;
      };
      revoke_api_token: { Args: { p_id: string }; Returns: boolean };
      session_alive: { Args: Record<PropertyKey, never>; Returns: boolean };
      set_card_cover: { Args: { p_id: string }; Returns: boolean };
      social_identity_proof: {
        Args: { p_data: Json; p_email: string; p_provider: string };
        Returns: boolean;
      };
      sweep_stale_scans: { Args: Record<PropertyKey, never>; Returns: number };
    };
    Enums: {
      artifact_type: "screenshot" | "console_log" | "network_log" | "trace";
      card_platform: "tiktok" | "youtube" | "instagram" | "x" | "linkedin";
      card_status: "idea" | "script" | "recording" | "editing" | "published";
      finding_severity: "critical" | "high" | "medium" | "low" | "info";
      finding_status: "new" | "resolved" | "ignored" | "unconfirmed";
      scan_status:
        "queued" | "validating" | "running" | "analyzing" | "completed" | "failed" | "cancelled";
      test_category: "navigation" | "auth" | "form" | "responsive" | "ux" | "console_network";
      test_status: "passed" | "failed" | "skipped" | "inconclusive";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      artifact_type: ["screenshot", "console_log", "network_log", "trace"],
      card_platform: ["tiktok", "youtube", "instagram", "x", "linkedin"],
      card_status: ["idea", "script", "recording", "editing", "published"],
      finding_severity: ["critical", "high", "medium", "low", "info"],
      finding_status: ["new", "resolved", "ignored", "unconfirmed"],
      scan_status: [
        "queued",
        "validating",
        "running",
        "analyzing",
        "completed",
        "failed",
        "cancelled",
      ],
      test_category: ["navigation", "auth", "form", "responsive", "ux", "console_network"],
      test_status: ["passed", "failed", "skipped", "inconclusive"],
    },
  },
} as const;

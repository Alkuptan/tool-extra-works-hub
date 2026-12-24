export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      agreement_progress: {
        Row: {
          agreement_id: string;
          entered_at: string;
          entered_by: string | null;
          id: string;
          invoice_date: string | null;
          invoice_no: string | null;
          note: string | null;
          poc: number;
          upload_id: string | null;
        };
        Insert: {
          agreement_id: string;
          entered_at?: string;
          entered_by?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_no?: string | null;
          note?: string | null;
          poc: number;
          upload_id?: string | null;
        };
        Update: {
          agreement_id?: string;
          entered_at?: string;
          entered_by?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_no?: string | null;
          note?: string | null;
          poc?: number;
          upload_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "agreement_progress_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "agreements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreement_progress_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "contractor_agreements";
            referencedColumns: ["agreement_id"];
          },
          {
            foreignKeyName: "agreement_progress_entered_by_fkey";
            columns: ["entered_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreement_progress_upload_id_fkey";
            columns: ["upload_id"];
            isOneToOne: false;
            referencedRelation: "contractor_progress_uploads";
            referencedColumns: ["id"];
          },
        ];
      };
      agreements: {
        Row: {
          agreement_date: string | null;
          agreement_id: number;
          case_id: string | null;
          created_at: string;
          currency: string | null;
          engineer: string | null;
          finance_system: string;
          id: string;
          invoice_id: number | null;
          job_number: string | null;
          last_batch_id: string | null;
          period_days: number | null;
          quotation_id: number | null;
          rate: number | null;
          site_engineer: string | null;
          subcontract_serial: string | null;
          subcontractor: string | null;
          total: number | null;
          updated_at: string;
        };
        Insert: {
          agreement_date?: string | null;
          agreement_id: number;
          case_id?: string | null;
          created_at?: string;
          currency?: string | null;
          engineer?: string | null;
          finance_system: string;
          id?: string;
          invoice_id?: number | null;
          job_number?: string | null;
          last_batch_id?: string | null;
          period_days?: number | null;
          quotation_id?: number | null;
          rate?: number | null;
          site_engineer?: string | null;
          subcontract_serial?: string | null;
          subcontractor?: string | null;
          total?: number | null;
          updated_at?: string;
        };
        Update: {
          agreement_date?: string | null;
          agreement_id?: number;
          case_id?: string | null;
          created_at?: string;
          currency?: string | null;
          engineer?: string | null;
          finance_system?: string;
          id?: string;
          invoice_id?: number | null;
          job_number?: string | null;
          last_batch_id?: string | null;
          period_days?: number | null;
          quotation_id?: number | null;
          rate?: number | null;
          site_engineer?: string | null;
          subcontract_serial?: string | null;
          subcontractor?: string | null;
          total?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_last_batch_id_fkey";
            columns: ["last_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      assignments: {
        Row: {
          assignment_type: Database["public"]["Enums"]["assignment_type"];
          case_id: string;
          created_at: string;
          created_by: string | null;
          from_date: string | null;
          id: string;
          inferred: boolean;
          note: string | null;
          pm_id: string;
          to_date: string | null;
        };
        Insert: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"];
          case_id: string;
          created_at?: string;
          created_by?: string | null;
          from_date?: string | null;
          id?: string;
          inferred?: boolean;
          note?: string | null;
          pm_id: string;
          to_date?: string | null;
        };
        Update: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"];
          case_id?: string;
          created_at?: string;
          created_by?: string | null;
          from_date?: string | null;
          id?: string;
          inferred?: boolean;
          note?: string | null;
          pm_id?: string;
          to_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_pm_id_fkey";
            columns: ["pm_id"];
            isOneToOne: false;
            referencedRelation: "pm_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_pm_id_fkey";
            columns: ["pm_id"];
            isOneToOne: false;
            referencedRelation: "project_managers";
            referencedColumns: ["id"];
          },
        ];
      };
      case_figures: {
        Row: {
          agreement_count: number | null;
          agreement_value_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_id: string;
          contract_finish: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_index: string | null;
          delayed_days: number | null;
          max_contractual: string | null;
          max_planned: string | null;
          open_agreement_days: number | null;
          planned_finish: string | null;
          planned_start: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          stale: boolean;
          target_today: number | null;
          updates_by: string | null;
          worked_day: string | null;
          worked_out_at: string | null;
        };
        Insert: {
          agreement_count?: number | null;
          agreement_value_egp?: number | null;
          backlog_egp?: number | null;
          bd_group?: string | null;
          bd_status?: string | null;
          bd_target_today?: number | null;
          bd_window_end?: string | null;
          bd_window_start?: string | null;
          case_id: string;
          contract_finish?: string | null;
          contractor?: string | null;
          contractor_serials?: string | null;
          contractual_index?: string | null;
          delayed_days?: number | null;
          max_contractual?: string | null;
          max_planned?: string | null;
          open_agreement_days?: number | null;
          planned_finish?: string | null;
          planned_start?: string | null;
          pm_ids?: string[] | null;
          pm_names?: string | null;
          pm_target_today?: number | null;
          poc_current?: number | null;
          poc_entered_at?: string | null;
          poc_previous?: number | null;
          poc_week_start?: string | null;
          project_index?: string | null;
          project_weight?: number | null;
          schedule_duration_days?: number | null;
          schedule_status?: string | null;
          stale?: boolean;
          target_today?: number | null;
          updates_by?: string | null;
          worked_day?: string | null;
          worked_out_at?: string | null;
        };
        Update: {
          agreement_count?: number | null;
          agreement_value_egp?: number | null;
          backlog_egp?: number | null;
          bd_group?: string | null;
          bd_status?: string | null;
          bd_target_today?: number | null;
          bd_window_end?: string | null;
          bd_window_start?: string | null;
          case_id?: string;
          contract_finish?: string | null;
          contractor?: string | null;
          contractor_serials?: string | null;
          contractual_index?: string | null;
          delayed_days?: number | null;
          max_contractual?: string | null;
          max_planned?: string | null;
          open_agreement_days?: number | null;
          planned_finish?: string | null;
          planned_start?: string | null;
          pm_ids?: string[] | null;
          pm_names?: string | null;
          pm_target_today?: number | null;
          poc_current?: number | null;
          poc_entered_at?: string | null;
          poc_previous?: number | null;
          poc_week_start?: string | null;
          project_index?: string | null;
          project_weight?: number | null;
          schedule_duration_days?: number | null;
          schedule_status?: string | null;
          stale?: boolean;
          target_today?: number | null;
          updates_by?: string | null;
          worked_day?: string | null;
          worked_out_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_figures_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_figures_checks: {
        Row: {
          checked_at: string;
          drift: number;
          id: number;
          looked_at: number;
          waiting: number;
        };
        Insert: {
          checked_at?: string;
          drift: number;
          id?: never;
          looked_at: number;
          waiting: number;
        };
        Update: {
          checked_at?: string;
          drift?: number;
          id?: never;
          looked_at?: number;
          waiting?: number;
        };
        Relationships: [];
      };
      case_figures_state: {
        Row: {
          checked_at: string | null;
          full_at: string | null;
          full_day: string | null;
          id: boolean;
          ran_at: string | null;
          redo_at: string | null;
        };
        Insert: {
          checked_at?: string | null;
          full_at?: string | null;
          full_day?: string | null;
          id?: boolean;
          ran_at?: string | null;
          redo_at?: string | null;
        };
        Update: {
          checked_at?: string | null;
          full_at?: string | null;
          full_day?: string | null;
          id?: boolean;
          ran_at?: string | null;
          redo_at?: string | null;
        };
        Relationships: [];
      };
      case_financials: {
        Row: {
          case_id: string;
          dry_cost_before_tax_egp: number | null;
          dry_cost_egp: number | null;
          dry_cost_source: string;
          updated_at: string;
        };
        Insert: {
          case_id: string;
          dry_cost_before_tax_egp?: number | null;
          dry_cost_egp?: number | null;
          dry_cost_source?: string;
          updated_at?: string;
        };
        Update: {
          case_id?: string;
          dry_cost_before_tax_egp?: number | null;
          dry_cost_egp?: number | null;
          dry_cost_source?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_financials_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_holds: {
        Row: {
          case_id: string;
          end_request_id: string | null;
          ended_on: string | null;
          id: string;
          shift: string;
          start_request_id: string | null;
          started_on: string;
          status_before: Database["public"]["Enums"]["case_status"];
        };
        Insert: {
          case_id: string;
          end_request_id?: string | null;
          ended_on?: string | null;
          id?: string;
          shift: string;
          start_request_id?: string | null;
          started_on: string;
          status_before: Database["public"]["Enums"]["case_status"];
        };
        Update: {
          case_id?: string;
          end_request_id?: string | null;
          ended_on?: string | null;
          id?: string;
          shift?: string;
          start_request_id?: string | null;
          started_on?: string;
          status_before?: Database["public"]["Enums"]["case_status"];
        };
        Relationships: [
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_end_request_id_fkey";
            columns: ["end_request_id"];
            isOneToOne: false;
            referencedRelation: "case_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_start_request_id_fkey";
            columns: ["start_request_id"];
            isOneToOne: false;
            referencedRelation: "case_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      case_links: {
        Row: {
          case_id: string;
          created_at: string;
          created_by: string | null;
          lag_days: number;
          predecessor_id: string;
          relation: string;
        };
        Insert: {
          case_id: string;
          created_at?: string;
          created_by?: string | null;
          lag_days?: number;
          predecessor_id: string;
          relation: string;
        };
        Update: {
          case_id?: string;
          created_at?: string;
          created_by?: string | null;
          lag_days?: number;
          predecessor_id?: string;
          relation?: string;
        };
        Relationships: [
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_links_predecessor_id_fkey";
            columns: ["predecessor_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_log: {
        Row: {
          case_id: string | null;
          created_at: string;
          created_by: string | null;
          edition_unit_id: string | null;
          id: string;
          kind: string;
          logged_on: string;
          note: string | null;
          pm_id: string | null;
          removed_at: string | null;
          source: string;
          unit_code: string;
        };
        Insert: {
          case_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          edition_unit_id?: string | null;
          id?: string;
          kind: string;
          logged_on: string;
          note?: string | null;
          pm_id?: string | null;
          removed_at?: string | null;
          source?: string;
          unit_code: string;
        };
        Update: {
          case_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          edition_unit_id?: string | null;
          id?: string;
          kind?: string;
          logged_on?: string;
          note?: string | null;
          pm_id?: string | null;
          removed_at?: string | null;
          source?: string;
          unit_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_edition_unit_id_fkey";
            columns: ["edition_unit_id"];
            isOneToOne: false;
            referencedRelation: "edition_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_pm_id_fkey";
            columns: ["pm_id"];
            isOneToOne: false;
            referencedRelation: "pm_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_log_pm_id_fkey";
            columns: ["pm_id"];
            isOneToOne: false;
            referencedRelation: "project_managers";
            referencedColumns: ["id"];
          },
        ];
      };
      case_requests: {
        Row: {
          approved_finish: string | null;
          case_id: string;
          contractual_after: string | null;
          contractual_before: string | null;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          finish: string | null;
          hold_days: number | null;
          id: string;
          kind: string;
          new_date: string | null;
          new_poc: number | null;
          planned_after: string | null;
          planned_before: string | null;
          reason: string;
          requested_at: string;
          requested_by: string | null;
          status: string;
        };
        Insert: {
          approved_finish?: string | null;
          case_id: string;
          contractual_after?: string | null;
          contractual_before?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          finish?: string | null;
          hold_days?: number | null;
          id?: string;
          kind: string;
          new_date?: string | null;
          new_poc?: number | null;
          planned_after?: string | null;
          planned_before?: string | null;
          reason: string;
          requested_at?: string;
          requested_by?: string | null;
          status?: string;
        };
        Update: {
          approved_finish?: string | null;
          case_id?: string;
          contractual_after?: string | null;
          contractual_before?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          finish?: string | null;
          hold_days?: number | null;
          id?: string;
          kind?: string;
          new_date?: string | null;
          new_poc?: number | null;
          planned_after?: string | null;
          planned_before?: string | null;
          reason?: string;
          requested_at?: string;
          requested_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      case_target_holds: {
        Row: {
          active: boolean;
          case_id: string;
          note: string;
          set_at: string;
          set_by: string | null;
        };
        Insert: {
          active?: boolean;
          case_id: string;
          note: string;
          set_at?: string;
          set_by?: string | null;
        };
        Update: {
          active?: boolean;
          case_id?: string;
          note?: string;
          set_at?: string;
          set_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_target_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_target_holds_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      case_targets: {
        Row: {
          amount_before_vat_egp: number;
          case_id: string;
          current_poc: number;
          deadline_date: string | null;
          deadline_pct: number;
          final_pct: number | null;
          generation: number;
          month: string;
          override_by: string | null;
          override_note: string | null;
          override_pct: number | null;
          proposal_pct: number | null;
          raised_pct: number;
          stream: Database["public"]["Enums"]["ew_stream"];
        };
        Insert: {
          amount_before_vat_egp: number;
          case_id: string;
          current_poc: number;
          deadline_date?: string | null;
          deadline_pct?: number;
          final_pct?: number | null;
          generation: number;
          month: string;
          override_by?: string | null;
          override_note?: string | null;
          override_pct?: number | null;
          proposal_pct?: number | null;
          raised_pct?: number;
          stream: Database["public"]["Enums"]["ew_stream"];
        };
        Update: {
          amount_before_vat_egp?: number;
          case_id?: string;
          current_poc?: number;
          deadline_date?: string | null;
          deadline_pct?: number;
          final_pct?: number | null;
          generation?: number;
          month?: string;
          override_by?: string | null;
          override_note?: string | null;
          override_pct?: number | null;
          proposal_pct?: number | null;
          raised_pct?: number;
          stream?: Database["public"]["Enums"]["ew_stream"];
        };
        Relationships: [
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_month_fkey";
            columns: ["month"];
            isOneToOne: false;
            referencedRelation: "target_months";
            referencedColumns: ["month"];
          },
          {
            foreignKeyName: "case_targets_override_by_fkey";
            columns: ["override_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cases: {
        Row: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          amount_before_vat_egp: number | null;
          bd_product_group: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"];
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          completed_by_progress_on: string | null;
          contract_finish_set: string | null;
          contractual_duration_days: number | null;
          contractual_revised_finish: string | null;
          created_at: string;
          discount: number | null;
          dlp_end: string | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean;
          invoice_date: string | null;
          invoice_id: number;
          invoice_paid_on: string | null;
          is_legacy: boolean;
          last_batch_id: string | null;
          legacy_manual: boolean;
          notes: string | null;
          overridden_fields: string[];
          placeholder_invoice_number: boolean;
          planned_finish_set: string | null;
          planned_start_set: string | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"];
          revised_finish: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"];
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string;
          value_changed_flag: boolean;
          vat_currency: number | null;
          zone: string | null;
        };
        Insert: {
          action_required?: string | null;
          actual_finish?: string | null;
          actual_start?: string | null;
          agreement_subtotal_egp?: number | null;
          agreement_total_egp?: number | null;
          amount_before_vat_egp?: number | null;
          bd_product_group?: string | null;
          case_ref?: string | null;
          category?: Database["public"]["Enums"]["case_category"];
          client_email?: string | null;
          client_id?: number | null;
          client_name?: string | null;
          completed_by_progress_on?: string | null;
          contract_finish_set?: string | null;
          contractual_duration_days?: number | null;
          contractual_revised_finish?: string | null;
          created_at?: string;
          discount?: number | null;
          dlp_end?: string | null;
          duration_days?: number | null;
          ew_expected_finish?: string | null;
          fee_type?: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string;
          first_batch_id?: string | null;
          handover_email_status?: string | null;
          hold_reason?: string | null;
          id?: string;
          igouna_completion_date?: string | null;
          igouna_completion_ratio?: number | null;
          igouna_unit_id?: number | null;
          in_igouna_report?: boolean;
          invoice_date?: string | null;
          invoice_id: number;
          invoice_paid_on?: string | null;
          is_legacy?: boolean;
          last_batch_id?: string | null;
          legacy_manual?: boolean;
          notes?: string | null;
          overridden_fields?: string[];
          placeholder_invoice_number?: boolean;
          planned_finish_set?: string | null;
          planned_start_set?: string | null;
          quotation_id?: number | null;
          rate?: number | null;
          record_class?: Database["public"]["Enums"]["record_class"];
          revised_finish?: string | null;
          scope_of_work?: string | null;
          sector?: string | null;
          service?: string | null;
          sheet_status?: string | null;
          status?: Database["public"]["Enums"]["case_status"];
          stream?: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency?: number | null;
          total_currency?: number | null;
          total_incl_vat_egp?: number | null;
          unit_code?: string | null;
          unit_type?: string | null;
          updated_at?: string;
          value_changed_flag?: boolean;
          vat_currency?: number | null;
          zone?: string | null;
        };
        Update: {
          action_required?: string | null;
          actual_finish?: string | null;
          actual_start?: string | null;
          agreement_subtotal_egp?: number | null;
          agreement_total_egp?: number | null;
          amount_before_vat_egp?: number | null;
          bd_product_group?: string | null;
          case_ref?: string | null;
          category?: Database["public"]["Enums"]["case_category"];
          client_email?: string | null;
          client_id?: number | null;
          client_name?: string | null;
          completed_by_progress_on?: string | null;
          contract_finish_set?: string | null;
          contractual_duration_days?: number | null;
          contractual_revised_finish?: string | null;
          created_at?: string;
          discount?: number | null;
          dlp_end?: string | null;
          duration_days?: number | null;
          ew_expected_finish?: string | null;
          fee_type?: Database["public"]["Enums"]["fee_type"] | null;
          finance_system?: string;
          first_batch_id?: string | null;
          handover_email_status?: string | null;
          hold_reason?: string | null;
          id?: string;
          igouna_completion_date?: string | null;
          igouna_completion_ratio?: number | null;
          igouna_unit_id?: number | null;
          in_igouna_report?: boolean;
          invoice_date?: string | null;
          invoice_id?: number;
          invoice_paid_on?: string | null;
          is_legacy?: boolean;
          last_batch_id?: string | null;
          legacy_manual?: boolean;
          notes?: string | null;
          overridden_fields?: string[];
          placeholder_invoice_number?: boolean;
          planned_finish_set?: string | null;
          planned_start_set?: string | null;
          quotation_id?: number | null;
          rate?: number | null;
          record_class?: Database["public"]["Enums"]["record_class"];
          revised_finish?: string | null;
          scope_of_work?: string | null;
          sector?: string | null;
          service?: string | null;
          sheet_status?: string | null;
          status?: Database["public"]["Enums"]["case_status"];
          stream?: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency?: number | null;
          total_currency?: number | null;
          total_incl_vat_egp?: number | null;
          unit_code?: string | null;
          unit_type?: string | null;
          updated_at?: string;
          value_changed_flag?: boolean;
          vat_currency?: number | null;
          zone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cases_first_batch_id_fkey";
            columns: ["first_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_last_batch_id_fkey";
            columns: ["last_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      change_log: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          field: string;
          id: string;
          new_value: string | null;
          note: string;
          old_value: string | null;
          record_id: string;
          record_key: Json | null;
          record_label: string | null;
          reverts: string | null;
          table_name: string;
        };
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          field: string;
          id?: string;
          new_value?: string | null;
          note: string;
          old_value?: string | null;
          record_id: string;
          record_key?: Json | null;
          record_label?: string | null;
          reverts?: string | null;
          table_name: string;
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          field?: string;
          id?: string;
          new_value?: string | null;
          note?: string;
          old_value?: string | null;
          record_id?: string;
          record_key?: Json | null;
          record_label?: string | null;
          reverts?: string | null;
          table_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "change_log_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "change_log_reverts_fkey";
            columns: ["reverts"];
            isOneToOne: false;
            referencedRelation: "change_log";
            referencedColumns: ["id"];
          },
        ];
      };
      client_emails: {
        Row: {
          attachment_path: string | null;
          case_ids: string[];
          completion_date: string | null;
          dlp_end: string | null;
          id: string;
          key_points: string[] | null;
          kind: string;
          marked_at: string;
          marked_by: string | null;
          sent_on: string;
          sent_to: string | null;
          undo_note: string | null;
          undone_at: string | null;
          undone_by: string | null;
          unit_code: string | null;
        };
        Insert: {
          attachment_path?: string | null;
          case_ids: string[];
          completion_date?: string | null;
          dlp_end?: string | null;
          id?: string;
          key_points?: string[] | null;
          kind: string;
          marked_at?: string;
          marked_by?: string | null;
          sent_on: string;
          sent_to?: string | null;
          undo_note?: string | null;
          undone_at?: string | null;
          undone_by?: string | null;
          unit_code?: string | null;
        };
        Update: {
          attachment_path?: string | null;
          case_ids?: string[];
          completion_date?: string | null;
          dlp_end?: string | null;
          id?: string;
          key_points?: string[] | null;
          kind?: string;
          marked_at?: string;
          marked_by?: string | null;
          sent_on?: string;
          sent_to?: string | null;
          undo_note?: string | null;
          undone_at?: string | null;
          undone_by?: string | null;
          unit_code?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_emails_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_emails_undone_by_fkey";
            columns: ["undone_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contractor_invoices: {
        Row: {
          contractor: string;
          file_name: string;
          finance_system: string;
          id: string;
          invoice_approved: number | null;
          invoice_claimed: number | null;
          lines: Json;
          lines_kept: number | null;
          lines_read: number;
          month: string;
          revenue_approved: number | null;
          revenue_pm: number | null;
          saved_at: string;
          saved_by: string | null;
        };
        Insert: {
          contractor: string;
          file_name: string;
          finance_system: string;
          id?: string;
          invoice_approved?: number | null;
          invoice_claimed?: number | null;
          lines?: Json;
          lines_kept?: number | null;
          lines_read?: number;
          month: string;
          revenue_approved?: number | null;
          revenue_pm?: number | null;
          saved_at?: string;
          saved_by?: string | null;
        };
        Update: {
          contractor?: string;
          file_name?: string;
          finance_system?: string;
          id?: string;
          invoice_approved?: number | null;
          invoice_claimed?: number | null;
          lines?: Json;
          lines_kept?: number | null;
          lines_read?: number;
          month?: string;
          revenue_approved?: number | null;
          revenue_pm?: number | null;
          saved_at?: string;
          saved_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contractor_invoices_saved_by_fkey";
            columns: ["saved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contractor_progress_uploads: {
        Row: {
          agreements_changed: number;
          engineers_changed: number;
          file_name: string;
          id: string;
          rows_in_file: number;
          uploaded_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          agreements_changed?: number;
          engineers_changed?: number;
          file_name: string;
          id?: string;
          rows_in_file?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          agreements_changed?: number;
          engineers_changed?: number;
          file_name?: string;
          id?: string;
          rows_in_file?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contractor_progress_uploads_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contractor_target_months: {
        Row: {
          generated_at: string | null;
          generated_by: string | null;
          generation: number;
          issued_at: string | null;
          issued_by: string | null;
          month: string;
          status: string;
        };
        Insert: {
          generated_at?: string | null;
          generated_by?: string | null;
          generation?: number;
          issued_at?: string | null;
          issued_by?: string | null;
          month: string;
          status?: string;
        };
        Update: {
          generated_at?: string | null;
          generated_by?: string | null;
          generation?: number;
          issued_at?: string | null;
          issued_by?: string | null;
          month?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contractor_target_months_generated_by_fkey";
            columns: ["generated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_target_months_issued_by_fkey";
            columns: ["issued_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contractor_targets: {
        Row: {
          agreement_id: string;
          case_id: string;
          contractor: string | null;
          current_poc: number;
          final_pct: number | null;
          generation: number;
          month: string;
          override_by: string | null;
          override_note: string | null;
          override_pct: number | null;
          proposal_pct: number;
          site_engineer: string | null;
          value_egp: number;
        };
        Insert: {
          agreement_id: string;
          case_id: string;
          contractor?: string | null;
          current_poc: number;
          final_pct?: number | null;
          generation: number;
          month: string;
          override_by?: string | null;
          override_note?: string | null;
          override_pct?: number | null;
          proposal_pct: number;
          site_engineer?: string | null;
          value_egp: number;
        };
        Update: {
          agreement_id?: string;
          case_id?: string;
          contractor?: string | null;
          current_poc?: number;
          final_pct?: number | null;
          generation?: number;
          month?: string;
          override_by?: string | null;
          override_note?: string | null;
          override_pct?: number | null;
          proposal_pct?: number;
          site_engineer?: string | null;
          value_egp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "contractor_targets_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "agreements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "contractor_agreements";
            referencedColumns: ["agreement_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_month_fkey";
            columns: ["month"];
            isOneToOne: false;
            referencedRelation: "contractor_target_months";
            referencedColumns: ["month"];
          },
          {
            foreignKeyName: "contractor_targets_override_by_fkey";
            columns: ["override_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      data_feed_keys: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          include_finance: boolean;
          key_hash: string;
          label: string;
          last_used_at: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          uses: number;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          include_finance?: boolean;
          key_hash: string;
          label: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          uses?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          include_finance?: boolean;
          key_hash?: string;
          label?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          uses?: number;
        };
        Relationships: [
          {
            foreignKeyName: "data_feed_keys_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_feed_keys_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      edition_units: {
        Row: {
          created_at: string;
          edition_id: string;
          exported_at: string | null;
          id: string;
          sent_at: string | null;
          sent_by: string | null;
          snapshot: Json | null;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          edition_id: string;
          exported_at?: string | null;
          id?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          snapshot?: Json | null;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          edition_id?: string;
          exported_at?: string | null;
          id?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          snapshot?: Json | null;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "edition_units_edition_id_fkey";
            columns: ["edition_id"];
            isOneToOne: false;
            referencedRelation: "editions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "edition_units_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "edition_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "edition_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "edition_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_unit_index";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "edition_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_unit_index_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "edition_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      editions: {
        Row: {
          created_at: string;
          created_by: string;
          footer_date: string;
          footer_label: string;
          id: string;
          status: Database["public"]["Enums"]["edition_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          footer_date: string;
          footer_label?: string;
          id?: string;
          status?: Database["public"]["Enums"]["edition_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          footer_date?: string;
          footer_label?: string;
          id?: string;
          status?: Database["public"]["Enums"]["edition_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "editions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      email_templates: {
        Row: {
          body: string;
          cc: string;
          kind: string;
          subject: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          body: string;
          cc?: string;
          kind: string;
          subject: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          body?: string;
          cc?: string;
          kind?: string;
          subject?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_templates_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      example_items: {
        Row: {
          created_at: string;
          created_by: string;
          details: string | null;
          id: string;
          status: Database["public"]["Enums"]["item_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          details?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["item_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          details?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["item_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "example_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      finance_rows: {
        Row: {
          amount: number;
          client_name: string | null;
          finance_poc: number | null;
          finance_system: string;
          id: string;
          invoice_date: string | null;
          key_id: number;
          remaining: number;
          unit_code: string | null;
          upload_id: string;
        };
        Insert: {
          amount: number;
          client_name?: string | null;
          finance_poc?: number | null;
          finance_system: string;
          id?: string;
          invoice_date?: string | null;
          key_id: number;
          remaining: number;
          unit_code?: string | null;
          upload_id: string;
        };
        Update: {
          amount?: number;
          client_name?: string | null;
          finance_poc?: number | null;
          finance_system?: string;
          id?: string;
          invoice_date?: string | null;
          key_id?: number;
          remaining?: number;
          unit_code?: string | null;
          upload_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "finance_rows_upload_id_fkey";
            columns: ["upload_id"];
            isOneToOne: false;
            referencedRelation: "finance_uploads";
            referencedColumns: ["id"];
          },
        ];
      };
      finance_uploads: {
        Row: {
          as_of: string;
          file_name: string;
          finance_system: string;
          id: string;
          row_count: number;
          total_amount: number;
          total_remaining: number;
          uploaded_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          as_of: string;
          file_name: string;
          finance_system: string;
          id?: string;
          row_count: number;
          total_amount: number;
          total_remaining: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          as_of?: string;
          file_name?: string;
          finance_system?: string;
          id?: string;
          row_count?: number;
          total_amount?: number;
          total_remaining?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "finance_uploads_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      gantt_activities: {
        Row: {
          created_at: string;
          finish_date: string;
          id: string;
          name: string;
          schedule_id: string;
          sort_order: number;
          start_date: string;
          tone: Database["public"]["Enums"]["gantt_tone"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          finish_date: string;
          id?: string;
          name: string;
          schedule_id: string;
          sort_order?: number;
          start_date: string;
          tone?: Database["public"]["Enums"]["gantt_tone"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          finish_date?: string;
          id?: string;
          name?: string;
          schedule_id?: string;
          sort_order?: number;
          start_date?: string;
          tone?: Database["public"]["Enums"]["gantt_tone"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gantt_activities_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "gantt_schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      gantt_schedules: {
        Row: {
          case_id: string;
          created_at: string;
          id: string;
          row_label: string;
          source_finish_date: string | null;
          source_start_date: string | null;
          updated_at: string;
        };
        Insert: {
          case_id: string;
          created_at?: string;
          id?: string;
          row_label?: string;
          source_finish_date?: string | null;
          source_start_date?: string | null;
          updated_at?: string;
        };
        Update: {
          case_id?: string;
          created_at?: string;
          id?: string;
          row_label?: string;
          source_finish_date?: string | null;
          source_start_date?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gantt_schedules_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      holidays: {
        Row: {
          created_at: string;
          day: string;
          name: string | null;
        };
        Insert: {
          created_at?: string;
          day: string;
          name?: string | null;
        };
        Update: {
          created_at?: string;
          day?: string;
          name?: string | null;
        };
        Relationships: [];
      };
      import_batches: {
        Row: {
          auto_assigned: number;
          file_name: string;
          finance_system: string;
          finished_at: string | null;
          id: string;
          overrides_kept: Json;
          rejected: Json;
          report_type: string;
          rows_added: number;
          rows_changed: number;
          rows_rejected: number;
          rows_unchanged: number;
          uploaded_at: string;
          uploaded_by: string | null;
        };
        Insert: {
          auto_assigned?: number;
          file_name: string;
          finance_system: string;
          finished_at?: string | null;
          id?: string;
          overrides_kept?: Json;
          rejected?: Json;
          report_type: string;
          rows_added?: number;
          rows_changed?: number;
          rows_rejected?: number;
          rows_unchanged?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          auto_assigned?: number;
          file_name?: string;
          finance_system?: string;
          finished_at?: string | null;
          id?: string;
          overrides_kept?: Json;
          rejected?: Json;
          report_type?: string;
          rows_added?: number;
          rows_changed?: number;
          rows_rejected?: number;
          rows_unchanged?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "import_batches_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      mail_settings: {
        Row: {
          always_cc: string[];
          body_template: string;
          created_at: string;
          id: boolean;
          image_width_px: number;
          signature_html: string | null;
          subject_template: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          always_cc?: string[];
          body_template?: string;
          created_at?: string;
          id?: boolean;
          image_width_px?: number;
          signature_html?: string | null;
          subject_template?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          always_cc?: string[];
          body_template?: string;
          created_at?: string;
          id?: boolean;
          image_width_px?: number;
          signature_html?: string | null;
          subject_template?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "mail_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      month_poc_start: {
        Row: {
          case_id: string;
          month: string;
          poc: number;
          taken_at: string;
        };
        Insert: {
          case_id: string;
          month: string;
          poc: number;
          taken_at?: string;
        };
        Update: {
          case_id?: string;
          month?: string;
          poc?: number;
          taken_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "month_poc_start_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_finance: {
        Row: {
          deferred: number | null;
          month: string;
          revenue: number | null;
          revenue_target: number | null;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          deferred?: number | null;
          month: string;
          revenue?: number | null;
          revenue_target?: number | null;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          deferred?: number | null;
          month?: string;
          revenue?: number | null;
          revenue_target?: number | null;
          stream?: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_finance_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_gross_profit: {
        Row: {
          cogs: number;
          month: string;
          revenue: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          cogs: number;
          month: string;
          revenue: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          cogs?: number;
          month?: string;
          revenue?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_gross_profit_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_product_counts: {
        Row: {
          month: string;
          paid: number;
          product: string;
          studied: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          month: string;
          paid?: number;
          product: string;
          studied?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          month?: string;
          paid?: number;
          product?: string;
          studied?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_product_counts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_sales_targets: {
        Row: {
          month: string;
          sales_target: number;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          month: string;
          sales_target: number;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          month?: string;
          sales_target?: number;
          stream?: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_sales_targets_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletter_case_ticks: {
        Row: {
          case_id: string;
          include: boolean;
          updated_at: string;
        };
        Insert: {
          case_id: string;
          include: boolean;
          updated_at?: string;
        };
        Update: {
          case_id?: string;
          include?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletter_case_ticks_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletter_templates: {
        Row: {
          created_at: string;
          kind: Database["public"]["Enums"]["template_kind"];
          overrides: Json;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          created_at?: string;
          kind: Database["public"]["Enums"]["template_kind"];
          overrides?: Json;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          kind?: Database["public"]["Enums"]["template_kind"];
          overrides?: Json;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "newsletter_templates_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletter_units: {
        Row: {
          client_emails: string | null;
          client_name: string | null;
          client_shown: string[] | null;
          client_titles: Json;
          concerns_override: Json | null;
          created_at: string;
          design_overrides: Json | null;
          display_name: string | null;
          hold_by: string | null;
          hold_reason: string | null;
          hold_since: string | null;
          onedrive_folder_url: string | null;
          patch: string | null;
          patch_changed_at: string | null;
          paused_until: string | null;
          photo_split: string | null;
          poc_override: number | null;
          schedule_plan: string | null;
          stage_override: Database["public"]["Enums"]["nl_stage"] | null;
          thread_message_at: string | null;
          thread_message_id: string | null;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          client_emails?: string | null;
          client_name?: string | null;
          client_shown?: string[] | null;
          client_titles?: Json;
          concerns_override?: Json | null;
          created_at?: string;
          design_overrides?: Json | null;
          display_name?: string | null;
          hold_by?: string | null;
          hold_reason?: string | null;
          hold_since?: string | null;
          onedrive_folder_url?: string | null;
          patch?: string | null;
          patch_changed_at?: string | null;
          paused_until?: string | null;
          photo_split?: string | null;
          poc_override?: number | null;
          schedule_plan?: string | null;
          stage_override?: Database["public"]["Enums"]["nl_stage"] | null;
          thread_message_at?: string | null;
          thread_message_id?: string | null;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          client_emails?: string | null;
          client_name?: string | null;
          client_shown?: string[] | null;
          client_titles?: Json;
          concerns_override?: Json | null;
          created_at?: string;
          design_overrides?: Json | null;
          display_name?: string | null;
          hold_by?: string | null;
          hold_reason?: string | null;
          hold_since?: string | null;
          onedrive_folder_url?: string | null;
          patch?: string | null;
          patch_changed_at?: string | null;
          paused_until?: string | null;
          photo_split?: string | null;
          poc_override?: number | null;
          schedule_plan?: string | null;
          stage_override?: Database["public"]["Enums"]["nl_stage"] | null;
          thread_message_at?: string | null;
          thread_message_id?: string | null;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "newsletter_units_hold_by_fkey";
            columns: ["hold_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletter_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "newsletter_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "newsletter_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_unit_index";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "newsletter_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: true;
            referencedRelation: "newsletter_unit_index_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "newsletter_units_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: true;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      pm_mail_routing: {
        Row: {
          cc_emails: string[];
          created_at: string;
          id: string;
          pm_name: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          cc_emails?: string[];
          created_at?: string;
          id?: string;
          pm_name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          cc_emails?: string[];
          created_at?: string;
          id?: string;
          pm_name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pm_mail_routing_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      poc_updates: {
        Row: {
          case_id: string;
          entered_at: string;
          entered_by: string | null;
          id: string;
          poc: number;
          reason: string | null;
          source: string;
          week_start: string;
        };
        Insert: {
          case_id: string;
          entered_at?: string;
          entered_by?: string | null;
          id?: string;
          poc: number;
          reason?: string | null;
          source?: string;
          week_start: string;
        };
        Update: {
          case_id?: string;
          entered_at?: string;
          entered_by?: string | null;
          id?: string;
          poc?: number;
          reason?: string | null;
          source?: string;
          week_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_entered_by_fkey";
            columns: ["entered_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      project_managers: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          is_legacy: boolean;
          name: string;
          name_variants: string[];
          profile_id: string | null;
          team: string | null;
          updated_at: string;
          work_email: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_legacy?: boolean;
          name: string;
          name_variants?: string[];
          profile_id?: string | null;
          team?: string | null;
          updated_at?: string;
          work_email?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_legacy?: boolean;
          name?: string;
          name_variants?: string[];
          profile_id?: string | null;
          team?: string | null;
          updated_at?: string;
          work_email?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_managers_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          count: number;
          key: string;
          window_start: string;
        };
        Insert: {
          count?: number;
          key: string;
          window_start?: string;
        };
        Update: {
          count?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      schedule_templates: {
        Row: {
          activities: Json;
          durations: number[];
          handover_days_long: number;
          handover_days_short: number;
          handover_long_from: number;
          id: string;
          mobilization_days: number;
          name: string;
          products: string[];
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          activities?: Json;
          durations?: number[];
          handover_days_long?: number;
          handover_days_short?: number;
          handover_long_from?: number;
          id?: string;
          mobilization_days?: number;
          name: string;
          products?: string[];
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          activities?: Json;
          durations?: number[];
          handover_days_long?: number;
          handover_days_short?: number;
          handover_long_from?: number;
          id?: string;
          mobilization_days?: number;
          name?: string;
          products?: string[];
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "schedule_templates_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      target_months: {
        Row: {
          generated_at: string | null;
          generated_by: string | null;
          generation: number;
          issued_at: string | null;
          issued_by: string | null;
          month: string;
          status: string;
        };
        Insert: {
          generated_at?: string | null;
          generated_by?: string | null;
          generation?: number;
          issued_at?: string | null;
          issued_by?: string | null;
          month: string;
          status?: string;
        };
        Update: {
          generated_at?: string | null;
          generated_by?: string | null;
          generation?: number;
          issued_at?: string | null;
          issued_by?: string | null;
          month?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "target_months_generated_by_fkey";
            columns: ["generated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "target_months_issued_by_fkey";
            columns: ["issued_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      target_requirements: {
        Row: {
          amount_egp: number;
          month: string;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          amount_egp: number;
          month: string;
          stream: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount_egp?: number;
          month?: string;
          stream?: Database["public"]["Enums"]["ew_stream"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "target_requirements_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      teams: {
        Row: {
          created_at: string;
          id: string;
          leader_email: string | null;
          leader_name: string | null;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          leader_email?: string | null;
          leader_name?: string | null;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          leader_email?: string | null;
          leader_name?: string | null;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "teams_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unit_import_rows: {
        Row: {
          data: Json;
          import_id: string;
          unit_code: string;
          unit_key: string;
        };
        Insert: {
          data: Json;
          import_id: string;
          unit_code: string;
          unit_key: string;
        };
        Update: {
          data?: Json;
          import_id?: string;
          unit_code?: string;
          unit_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "unit_import_rows_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "unit_imports";
            referencedColumns: ["id"];
          },
        ];
      };
      unit_imports: {
        Row: {
          applied_at: string | null;
          file_name: string;
          id: string;
          rows_in_file: number;
          source: string;
          units_added: number;
          units_changed: number;
          units_unknown: number;
          uploaded_at: string;
          uploaded_by: string | null;
          values_changed: number;
          values_kept: number;
        };
        Insert: {
          applied_at?: string | null;
          file_name: string;
          id?: string;
          rows_in_file?: number;
          source: string;
          units_added?: number;
          units_changed?: number;
          units_unknown?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
          values_changed?: number;
          values_kept?: number;
        };
        Update: {
          applied_at?: string | null;
          file_name?: string;
          id?: string;
          rows_in_file?: number;
          source?: string;
          units_added?: number;
          units_changed?: number;
          units_unknown?: number;
          uploaded_at?: string;
          uploaded_by?: string | null;
          values_changed?: number;
          values_kept?: number;
        };
        Relationships: [
          {
            foreignKeyName: "unit_imports_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unit_photos: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          is_selected: boolean;
          sort_order: number;
          source_url: string | null;
          storage_path: string | null;
          taken_at: string | null;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          is_selected?: boolean;
          sort_order?: number;
          source_url?: string | null;
          storage_path?: string | null;
          taken_at?: string | null;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          is_selected?: boolean;
          sort_order?: number;
          source_url?: string | null;
          storage_path?: string | null;
          taken_at?: string | null;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "unit_photos_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "unit_photos_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "unit_photos_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_unit_index";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "unit_photos_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_unit_index_saved";
            referencedColumns: ["unit_id"];
          },
          {
            foreignKeyName: "unit_photos_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      units: {
        Row: {
          built_up_area: number | null;
          client_emails: string | null;
          client_name: string | null;
          contract_date: string | null;
          cr_status: string | null;
          created_at: string;
          delivery_date: string | null;
          grace_period: number | null;
          handover_date: string | null;
          handover_notice_date: string | null;
          id: string;
          is_legacy_unit: boolean;
          manually_edited_fields: string[];
          pm_status: string | null;
          project: string | null;
          readiness_date: string | null;
          sales_status: string | null;
          snag_start_date: string | null;
          status: string | null;
          unit_code: string;
          updated_at: string;
        };
        Insert: {
          built_up_area?: number | null;
          client_emails?: string | null;
          client_name?: string | null;
          contract_date?: string | null;
          cr_status?: string | null;
          created_at?: string;
          delivery_date?: string | null;
          grace_period?: number | null;
          handover_date?: string | null;
          handover_notice_date?: string | null;
          id?: string;
          is_legacy_unit?: boolean;
          manually_edited_fields?: string[];
          pm_status?: string | null;
          project?: string | null;
          readiness_date?: string | null;
          sales_status?: string | null;
          snag_start_date?: string | null;
          status?: string | null;
          unit_code: string;
          updated_at?: string;
        };
        Update: {
          built_up_area?: number | null;
          client_emails?: string | null;
          client_name?: string | null;
          contract_date?: string | null;
          cr_status?: string | null;
          created_at?: string;
          delivery_date?: string | null;
          grace_period?: number | null;
          handover_date?: string | null;
          handover_notice_date?: string | null;
          id?: string;
          is_legacy_unit?: boolean;
          manually_edited_fields?: string[];
          pm_status?: string | null;
          project?: string | null;
          readiness_date?: string | null;
          sales_status?: string | null;
          snag_start_date?: string | null;
          status?: string | null;
          unit_code?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      welcome_key_points: {
        Row: {
          points: string[];
          scope: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          points: string[];
          scope: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          points?: string[];
          scope?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "welcome_key_points_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      zone_teams: {
        Row: {
          created_at: string;
          id: string;
          team_id: string;
          updated_at: string;
          updated_by: string | null;
          zone_key: string;
          zone_name: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          zone_key: string;
          zone_name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          zone_key?: string;
          zone_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "zone_teams_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      agreement_latest_progress: {
        Row: {
          agreement_id: string | null;
          entered_at: string | null;
          invoice_date: string | null;
          invoice_no: string | null;
          poc: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "agreement_progress_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "agreements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreement_progress_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "contractor_agreements";
            referencedColumns: ["agreement_id"];
          },
        ];
      };
      case_actuals: {
        Row: {
          actual_before_vat: number | null;
          actual_incl_vat: number | null;
          case_id: string | null;
          finance_system: string | null;
          key_id: number | null;
          month: string | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
        };
        Relationships: [];
      };
      case_agreement_totals: {
        Row: {
          agreement_count: number | null;
          agreement_value_egp: number | null;
          case_id: string | null;
          contractor: string | null;
          contractor_serials: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_current_pms: {
        Row: {
          case_id: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_email_status: {
        Row: {
          assigned_on: string | null;
          case_id: string | null;
          case_ref: string | null;
          client_email: string | null;
          client_name: string | null;
          days_waiting: number | null;
          email_id: string | null;
          email_state: string | null;
          kind: string | null;
          marked_by: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          poc_current: number | null;
          quotation_id: number | null;
          reached_on: string | null;
          scope: string | null;
          sent_on: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          unit_code: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_emails_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      case_hold_totals: {
        Row: {
          case_id: string | null;
          hold_count: number | null;
          hold_days_current: number | null;
          hold_days_total: number | null;
          on_hold_since: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_holds_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_latest_poc: {
        Row: {
          case_id: string | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poc_updates_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      case_margins: {
        Row: {
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          case_id: string | null;
          dry_cost_egp: number | null;
          dry_cost_source: string | null;
          margin: number | null;
          target_margin: number | null;
        };
        Relationships: [];
      };
      case_month_progress: {
        Row: {
          achieved_egp: number | null;
          achieved_pct: number | null;
          case_id: string | null;
          month: string | null;
          poc_now: number | null;
          poc_start: number | null;
          target_egp: number | null;
          target_pct: number | null;
        };
        Relationships: [];
      };
      case_overview: {
        Row: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contract_finish_set: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          is_legacy: boolean | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        };
        Relationships: [];
      };
      case_saved: {
        Row: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contract_finish_set: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          is_legacy: boolean | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cases_first_batch_id_fkey";
            columns: ["first_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_last_batch_id_fkey";
            columns: ["last_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      case_schedule: {
        Row: {
          bd_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_id: string | null;
          contract_finish: string | null;
          contractual_index: string | null;
          delayed_days: number | null;
          max_contractual: string | null;
          max_planned: string | null;
          open_agreement_days: number | null;
          planned_finish: string | null;
          planned_start: string | null;
          pm_target_today: number | null;
          project_index: string | null;
          project_weight: number | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          target_today: number | null;
          updates_by: string | null;
        };
        Relationships: [];
      };
      contractor_agreements: {
        Row: {
          agreement_id: string | null;
          agreement_ref: string | null;
          case_id: string | null;
          case_ref: string | null;
          case_status: Database["public"]["Enums"]["case_status"] | null;
          contractor: string | null;
          finance_system: string | null;
          invoice_date: string | null;
          invoice_no: string | null;
          progress: number | null;
          progress_at: string | null;
          scope: string | null;
          site_engineer: string | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          unit_code: string | null;
          value_egp: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agreements_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
        ];
      };
      contractor_month_targets: {
        Row: {
          achieved_egp: number | null;
          agreement_id: string | null;
          agreement_ref: string | null;
          case_id: string | null;
          case_ref: string | null;
          contractor: string | null;
          current_poc: number | null;
          final_pct: number | null;
          finance_system: string | null;
          month: string | null;
          month_status: string | null;
          override_note: string | null;
          override_pct: number | null;
          pm_names: string | null;
          pm_poc_now: number | null;
          progress_now: number | null;
          proposal_pct: number | null;
          scope: string | null;
          site_engineer: string | null;
          target_egp: number | null;
          unit_code: string | null;
          value_egp: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "contractor_targets_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "agreements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "contractor_agreements";
            referencedColumns: ["agreement_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contractor_targets_month_fkey";
            columns: ["month"];
            isOneToOne: false;
            referencedRelation: "contractor_target_months";
            referencedColumns: ["month"];
          },
        ];
      };
      dashboard_case_rows: {
        Row: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          d_awardable: boolean | null;
          d_awarded: boolean | null;
          d_contractor: string | null;
          d_finished: string | null;
          d_pm: string | null;
          d_product: string | null;
          d_schedule: string | null;
          d_zone: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        };
        Relationships: [];
      };
      dashboard_case_rows_saved: {
        Row: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          d_awardable: boolean | null;
          d_awarded: boolean | null;
          d_contractor: string | null;
          d_finished: string | null;
          d_pm: string | null;
          d_product: string | null;
          d_schedule: string | null;
          d_zone: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cases_first_batch_id_fkey";
            columns: ["first_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_last_batch_id_fkey";
            columns: ["last_batch_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      finance_actuals: {
        Row: {
          actual_incl_vat: number | null;
          finance_system: string | null;
          key_id: number | null;
          month: string | null;
        };
        Relationships: [];
      };
      finance_comparison: {
        Row: {
          amount: number | null;
          as_of: string | null;
          case_count: number | null;
          case_id: string | null;
          case_ref: string | null;
          client_name: string | null;
          completed_but_deferred: boolean | null;
          difference: number | null;
          file_name: string | null;
          finance_ahead: boolean | null;
          finance_deferred: number | null;
          finance_poc: number | null;
          finance_system: string | null;
          in_register: boolean | null;
          key_id: number | null;
          not_in_register: boolean | null;
          pm_deferred: number | null;
          pm_poc: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          unit_code: string | null;
          void_but_deferred: boolean | null;
        };
        Relationships: [];
      };
      finance_latest: {
        Row: {
          amount: number | null;
          as_of: string | null;
          client_name: string | null;
          file_name: string | null;
          finance_poc: number | null;
          finance_system: string | null;
          id: string | null;
          invoice_date: string | null;
          key_id: number | null;
          remaining: number | null;
          unit_code: string | null;
          upload_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "finance_rows_upload_id_fkey";
            columns: ["upload_id"];
            isOneToOne: false;
            referencedRelation: "finance_uploads";
            referencedColumns: ["id"];
          },
        ];
      };
      month_targets: {
        Row: {
          amount_before_vat_egp: number | null;
          case_id: string | null;
          case_ref: string | null;
          case_status: Database["public"]["Enums"]["case_status"] | null;
          contractor: string | null;
          current_poc: number | null;
          deadline_date: string | null;
          deadline_pct: number | null;
          final_egp: number | null;
          final_pct: number | null;
          generation: number | null;
          month: string | null;
          month_status: string | null;
          override_by: string | null;
          override_note: string | null;
          override_pct: number | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          poc_now: number | null;
          proposal_pct: number | null;
          raised_pct: number | null;
          scope: string | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          target_hold: boolean | null;
          target_hold_note: string | null;
          unit_code: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_month_fkey";
            columns: ["month"];
            isOneToOne: false;
            referencedRelation: "target_months";
            referencedColumns: ["month"];
          },
          {
            foreignKeyName: "case_targets_override_by_fkey";
            columns: ["override_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      month_targets_saved: {
        Row: {
          amount_before_vat_egp: number | null;
          case_id: string | null;
          case_ref: string | null;
          case_status: Database["public"]["Enums"]["case_status"] | null;
          contractor: string | null;
          current_poc: number | null;
          deadline_date: string | null;
          deadline_pct: number | null;
          final_egp: number | null;
          final_pct: number | null;
          generation: number | null;
          month: string | null;
          month_status: string | null;
          override_by: string | null;
          override_note: string | null;
          override_pct: number | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          poc_now: number | null;
          proposal_pct: number | null;
          raised_pct: number | null;
          scope: string | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          target_hold: boolean | null;
          target_hold_note: string | null;
          unit_code: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_actuals";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_email_status";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_margins";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_month_progress";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "case_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "dashboard_case_rows_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "finance_comparison";
            referencedColumns: ["case_id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "newsletter_quotations_saved";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_targets_month_fkey";
            columns: ["month"];
            isOneToOne: false;
            referencedRelation: "target_months";
            referencedColumns: ["month"];
          },
          {
            foreignKeyName: "case_targets_override_by_fkey";
            columns: ["override_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletter_quotations: {
        Row: {
          actual_finish: string | null;
          amount_usd: number | null;
          assigned_pm: string | null;
          bd_expected_finish: string | null;
          bd_status: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          client_email: string | null;
          client_name: string | null;
          contractual_delivery_date: string | null;
          finance_system: string | null;
          id: string | null;
          include_in_newsletter: boolean | null;
          invoice_number: string | null;
          invoice_value: number | null;
          max_contractual_date: string | null;
          notes: string | null;
          planned_start_date: string | null;
          progress: number | null;
          project_status: string | null;
          quote_number: string | null;
          scope_of_work: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          unit_id: string | null;
          updated_at: string | null;
          zone: string | null;
        };
        Relationships: [];
      };
      newsletter_quotations_saved: {
        Row: {
          actual_finish: string | null;
          amount_usd: number | null;
          assigned_pm: string | null;
          bd_expected_finish: string | null;
          bd_status: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          client_email: string | null;
          client_name: string | null;
          contractual_delivery_date: string | null;
          finance_system: string | null;
          id: string | null;
          include_in_newsletter: boolean | null;
          invoice_number: string | null;
          invoice_value: number | null;
          max_contractual_date: string | null;
          notes: string | null;
          planned_start_date: string | null;
          progress: number | null;
          project_status: string | null;
          quote_number: string | null;
          scope_of_work: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          unit_id: string | null;
          updated_at: string | null;
          zone: string | null;
        };
        Relationships: [];
      };
      newsletter_unit_index: {
        Row: {
          all_completed: boolean | null;
          assigned_pm: string | null;
          case_count: number | null;
          has_after_delivery: boolean | null;
          has_before_delivery: boolean | null;
          project: string | null;
          unit_code: string | null;
          unit_id: string | null;
          zone: string | null;
        };
        Relationships: [];
      };
      newsletter_unit_index_saved: {
        Row: {
          all_completed: boolean | null;
          assigned_pm: string | null;
          case_count: number | null;
          has_after_delivery: boolean | null;
          has_before_delivery: boolean | null;
          project: string | null;
          unit_code: string | null;
          unit_id: string | null;
          zone: string | null;
        };
        Relationships: [];
      };
      pm_overview: {
        Row: {
          created_at: string | null;
          held_cases: number | null;
          id: string | null;
          is_active: boolean | null;
          is_legacy: boolean | null;
          login_email: string | null;
          login_name: string | null;
          name: string | null;
          name_variants: string[] | null;
          open_cases: number | null;
          previous_cases: number | null;
          profile_id: string | null;
          team: string | null;
          updated_at: string | null;
          work_email: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_managers_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      activity_log: {
        Args: {
          p_from?: string;
          p_kind?: string;
          p_limit?: number;
          p_offset?: number;
          p_person?: string;
          p_q?: string;
          p_to?: string;
        };
        Returns: {
          area: string;
          at: string;
          case_id: string;
          change_id: string;
          field: string;
          is_revert: boolean;
          kind: string;
          new_value: string;
          note: string;
          old_value: string;
          revertable: boolean;
          reverted: boolean;
          subject: string;
          total: number;
          unit_id: string;
          who: string;
          who_id: string;
        }[];
      };
      add_case_note: {
        Args: { p_case_id: string; p_note: string };
        Returns: string;
      };
      admin_backup_csv_raw: { Args: { p_table: string }; Returns: unknown };
      admin_bulk_save: { Args: { p: Json; p_note: string }; Returns: Json };
      admin_case_change: {
        Args: {
          p_case_id: string;
          p_finish: string;
          p_kind: string;
          p_new_date: string;
          p_note: string;
        };
        Returns: string;
      };
      admin_create_case: { Args: { p: Json; p_note: string }; Returns: string };
      admin_feed_csv_raw: { Args: { p_table: string }; Returns: unknown };
      admin_update_case_field: {
        Args: {
          p_case_id: string;
          p_field: string;
          p_note: string;
          p_value: string;
        };
        Returns: undefined;
      };
      admin_update_unit_field: {
        Args: {
          p_field: string;
          p_note: string;
          p_unit_id: string;
          p_value: string;
        };
        Returns: undefined;
      };
      agreement_value_egp: {
        Args: { p_currency: string; p_rate: number; p_total: number };
        Returns: number;
      };
      append_sheet_notes: {
        Args: {
          p_apply: boolean;
          p_label: string;
          p_note: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: Json;
      };
      apply_finish: {
        Args: {
          p_case: string;
          p_contractual: string;
          p_finish: string;
          p_note: string;
          p_planned: string;
          p_request: string;
        };
        Returns: undefined;
      };
      apply_hold: {
        Args: {
          p_case: string;
          p_finish: string;
          p_kind: string;
          p_note: string;
          p_request: string;
        };
        Returns: undefined;
      };
      apply_legacy_rule: {
        Args: {
          p_finished_before: string;
          p_note: string;
          p_paid_before: string;
        };
        Returns: Json;
      };
      apply_old_sheet: {
        Args: {
          p_apply: boolean;
          p_note: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: Json;
      };
      apply_sheet_update: {
        Args: { p_apply: boolean; p_note: string; p_rows: Json };
        Returns: Json;
      };
      apply_sheet_update_for: {
        Args: {
          p_apply: boolean;
          p_note: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: Json;
      };
      assert_contractor_month_open: {
        Args: { p_month: string };
        Returns: undefined;
      };
      assert_service_caller: { Args: never; Returns: undefined };
      assert_target_month_open: {
        Args: { p_month: string };
        Returns: undefined;
      };
      assign_case: {
        Args: {
          p_case_id: string;
          p_note?: string;
          p_pm_id: string;
          p_shared?: boolean;
        };
        Returns: undefined;
      };
      assign_refusal: {
        Args: { p_case_id: string; p_pm_id: string; p_shared: boolean };
        Returns: string;
      };
      audit_text: { Args: { v: Json }; Returns: string };
      bd_group_for_scope: { Args: { p_scope: string }; Returns: string };
      bd_status: {
        Args: {
          p_end: string;
          p_poc: number;
          p_readiness: string;
          p_revised: string;
          p_start: string;
          p_status: Database["public"]["Enums"]["case_status"];
          p_target: number;
          p_today: string;
        };
        Returns: string;
      };
      bd_target_group: { Args: { p_scope: string }; Returns: string };
      bulk_handover: {
        Args: { p_from_pm: string; p_note: string; p_to_pm: string };
        Returns: number;
      };
      can_read_nl_unit: { Args: { p_unit_id: string }; Returns: boolean };
      can_see_case: { Args: { p_case_id: string }; Returns: boolean };
      can_write_case: { Args: { p_case_id: string }; Returns: boolean };
      can_write_nl_unit: { Args: { p_unit_id: string }; Returns: boolean };
      case_duration_days: {
        Args: {
          p_cd: number;
          p_duration_days: number;
          p_max_period: number;
          p_scope_days: number;
        };
        Returns: number;
      };
      case_figures_after_run: { Args: never; Returns: undefined };
      case_figures_batch: { Args: { p_limit: number }; Returns: number };
      case_figures_drift: { Args: { p_sample: number }; Returns: number };
      case_figures_mark: {
        Args: { p_ids: string[]; p_units: string[] };
        Returns: undefined;
      };
      case_figures_mark_all: { Args: never; Returns: undefined };
      case_figures_refresh: { Args: { p_ids: string[] }; Returns: number };
      case_figures_settle: { Args: { p_most?: number }; Returns: boolean };
      case_figures_work_out_again: { Args: never; Returns: undefined };
      case_link_dates: {
        Args: { p_lag: number; p_predecessor: string; p_relation: string };
        Returns: {
          link_finish: string;
          link_start: string;
        }[];
      };
      case_of_schedule: { Args: { p_schedule_id: string }; Returns: string };
      case_overview_many: {
        Args: { p_ids: string[] };
        Returns: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contract_finish_set: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          is_legacy: boolean | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "case_overview";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      case_overview_one: {
        Args: { p_id: string };
        Returns: {
          action_required: string | null;
          actual_finish: string | null;
          actual_start: string | null;
          agreement_count: number | null;
          agreement_subtotal_egp: number | null;
          agreement_total_egp: number | null;
          agreement_value_egp: number | null;
          amount_before_vat_egp: number | null;
          backlog_egp: number | null;
          bd_group: string | null;
          bd_product_group: string | null;
          bd_status: string | null;
          bd_target_today: number | null;
          bd_window_end: string | null;
          bd_window_start: string | null;
          case_ref: string | null;
          category: Database["public"]["Enums"]["case_category"] | null;
          client_email: string | null;
          client_id: number | null;
          client_name: string | null;
          contract_finish: string | null;
          contract_finish_set: string | null;
          contractor: string | null;
          contractor_serials: string | null;
          contractual_duration_days: number | null;
          contractual_index: string | null;
          contractual_revised_finish: string | null;
          created_at: string | null;
          delayed_days: number | null;
          discount: number | null;
          duration_days: number | null;
          ew_expected_finish: string | null;
          fee_type: Database["public"]["Enums"]["fee_type"] | null;
          finance_system: string | null;
          first_batch_id: string | null;
          handover_email_status: string | null;
          hold_reason: string | null;
          id: string | null;
          igouna_completion_date: string | null;
          igouna_completion_ratio: number | null;
          igouna_unit_id: number | null;
          in_igouna_report: boolean | null;
          invoice_date: string | null;
          invoice_id: number | null;
          invoice_paid_on: string | null;
          is_legacy: boolean | null;
          last_batch_id: string | null;
          max_contractual: string | null;
          max_planned: string | null;
          notes: string | null;
          open_agreement_days: number | null;
          overridden_fields: string[] | null;
          placeholder_invoice_number: boolean | null;
          planned_finish: string | null;
          planned_finish_set: string | null;
          planned_start: string | null;
          planned_start_set: string | null;
          pm_ids: string[] | null;
          pm_names: string | null;
          pm_target_today: number | null;
          poc_current: number | null;
          poc_entered_at: string | null;
          poc_previous: number | null;
          poc_week_start: string | null;
          project_index: string | null;
          project_weight: number | null;
          quotation_id: number | null;
          rate: number | null;
          record_class: Database["public"]["Enums"]["record_class"] | null;
          revised_finish: string | null;
          schedule_duration_days: number | null;
          schedule_status: string | null;
          scope_of_work: string | null;
          sector: string | null;
          service: string | null;
          sheet_status: string | null;
          status: Database["public"]["Enums"]["case_status"] | null;
          stream: Database["public"]["Enums"]["ew_stream"] | null;
          subtotal_currency: number | null;
          target_today: number | null;
          total_currency: number | null;
          total_incl_vat_egp: number | null;
          unit_code: string | null;
          unit_type: string | null;
          updated_at: string | null;
          updates_by: string | null;
          value_changed_flag: boolean | null;
          vat_currency: number | null;
          zone: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "case_overview";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      case_page: {
        Args: {
          p_id: string;
          p_month: string;
          p_pms?: boolean;
          p_work?: boolean;
        };
        Returns: Json;
      };
      cases_list_frame: { Args: { p_pms?: boolean }; Returns: Json };
      change_is_revertable: {
        Args: { l: Database["public"]["Tables"]["change_log"]["Row"] };
        Returns: boolean;
      };
      check_rate_limit: {
        Args: { p_max: number; p_scope: string; p_window_seconds: number };
        Returns: boolean;
      };
      contractor_invoice_lines: {
        Args: { p_keys: Json; p_month: string };
        Returns: Json;
      };
      contractor_progress_apply: {
        Args: { p_file_name: string; p_rows: Json };
        Returns: Json;
      };
      contractor_progress_preview: { Args: { p_rows: Json }; Returns: Json };
      contractor_review_sheet: { Args: never; Returns: Json };
      create_feed_key: {
        Args: { p_include_finance: boolean; p_label: string };
        Returns: Json;
      };
      csv_bool: { Args: { p: string }; Returns: boolean };
      csv_cell: { Args: { p_value: string }; Returns: string };
      csv_date: { Args: { p: string }; Returns: string };
      csv_num: { Args: { p: string }; Returns: number };
      csv_text: { Args: { p: string }; Returns: string };
      current_app_role: {
        Args: never;
        Returns: Database["public"]["Enums"]["app_role"];
      };
      current_pm_id: { Args: never; Returns: string };
      dashboard:
        | {
            Args: {
              p_contractor: string;
              p_month: number;
              p_pm: string;
              p_product: string;
              p_stream: Database["public"]["Enums"]["ew_stream"];
              p_year: number;
              p_zone: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_contractor: string;
              p_month: number;
              p_pm: string;
              p_product: string;
              p_status: string;
              p_stream: Database["public"]["Enums"]["ew_stream"];
              p_unit: string;
              p_year: number;
              p_zone: string;
            };
            Returns: Json;
          };
      dashboard_cases: {
        Args: {
          p_contractor: string;
          p_limit: number;
          p_month: number;
          p_offset: number;
          p_pm: string;
          p_product: string;
          p_status: string;
          p_stream: Database["public"]["Enums"]["ew_stream"];
          p_unit: string;
          p_year: number;
          p_zone: string;
        };
        Returns: Json;
      };
      dashboard_cases_saved: {
        Args: {
          p_contractor: string;
          p_limit: number;
          p_month: number;
          p_offset: number;
          p_pm: string;
          p_product: string;
          p_status: string;
          p_stream: Database["public"]["Enums"]["ew_stream"];
          p_unit: string;
          p_year: number;
          p_zone: string;
        };
        Returns: Json;
      };
      dashboard_make_saved: { Args: never; Returns: undefined };
      dashboard_saved: {
        Args: {
          p_contractor: string;
          p_month: number;
          p_pm: string;
          p_product: string;
          p_status: string;
          p_stream: Database["public"]["Enums"]["ew_stream"];
          p_unit: string;
          p_year: number;
          p_zone: string;
        };
        Returns: Json;
      };
      dashboard_saved_text: { Args: { p_original: unknown }; Returns: string };
      decide_case_request: {
        Args: {
          p_approve: boolean;
          p_finish: string;
          p_note: string;
          p_request_id: string;
        };
        Returns: undefined;
      };
      due_actions: {
        Args: {
          p_check?: string;
          p_order: string[];
          p_pm?: string;
          p_saved: boolean;
        };
        Returns: Json;
      };
      fee_type_of_scope: {
        Args: { p_scope: string };
        Returns: Database["public"]["Enums"]["fee_type"];
      };
      feed_cases_part: {
        Args: { p_key: string; p_part: number };
        Returns: string;
      };
      feed_cases_part_raw: {
        Args: { p_key: string; p_part: number };
        Returns: unknown;
      };
      feed_csv: { Args: { p_key: string; p_table: string }; Returns: string };
      feed_csv_raw: {
        Args: { p_key: string; p_table: string };
        Returns: unknown;
      };
      fill_client_from_sheet: {
        Args: {
          p_apply: boolean;
          p_note: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: Json;
      };
      generate_contractor_targets: {
        Args: { p_month: string };
        Returns: number;
      };
      generate_targets: { Args: { p_month: string }; Returns: number };
      guess_fee_type: {
        Args: { p_scope: string; p_service: string };
        Returns: Database["public"]["Enums"]["fee_type"];
      };
      holds_case: { Args: { p_case_id: string }; Returns: boolean };
      import_agreements_chunk: {
        Args: { p_batch_id: string; p_rows: Json };
        Returns: Json;
      };
      import_begin: {
        Args: {
          p_file_name: string;
          p_finance_system: string;
          p_report_type: string;
        };
        Returns: string;
      };
      import_cases_chunk: {
        Args: { p_batch_id: string; p_rows: Json };
        Returns: Json;
      };
      import_finance: {
        Args: {
          p_as_of: string;
          p_file_name: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: string;
      };
      import_finish: { Args: { p_batch_id: string }; Returns: undefined };
      import_preview: {
        Args: { p_finance_system: string; p_keys: Json; p_report_type: string };
        Returns: Json;
      };
      is_admin: { Args: never; Returns: boolean };
      issue_contractor_targets: {
        Args: { p_month: string };
        Returns: undefined;
      };
      issue_targets: { Args: { p_month: string }; Returns: undefined };
      jsonb_drop_blanks: { Args: { p: Json }; Returns: Json };
      legacy_by_rule: {
        Args: {
          c: Database["public"]["Tables"]["cases"]["Row"];
          p_finished_before: string;
          p_paid_before: string;
        };
        Returns: boolean;
      };
      list_case_contractors: { Args: never; Returns: string[] };
      list_zone_names: {
        Args: never;
        Returns: {
          all_cases: number;
          open_cases: number;
          team_id: string;
          zone_key: string;
          zone_name: string;
        }[];
      };
      log_case_entry: {
        Args: {
          p_case_id: string;
          p_kind: string;
          p_note: string;
          p_on: string;
        };
        Returns: string;
      };
      map_sheet_status: {
        Args: {
          p_class: string;
          p_is_fee: boolean;
          p_poc: number;
          p_status: string;
        };
        Returns: Database["public"]["Enums"]["case_status"];
      };
      mark_email_sent: {
        Args: {
          p_attachment: string;
          p_case_ids: string[];
          p_completion: string;
          p_key_points: string[];
          p_kind: string;
          p_sent_on: string;
          p_sent_to: string;
        };
        Returns: string;
      };
      month_extra_progress: {
        Args: { p_month: string };
        Returns: {
          amount_before_vat_egp: number;
          case_id: string;
          case_ref: string;
          case_status: Database["public"]["Enums"]["case_status"];
          contractor: string;
          pm_ids: string[];
          pm_names: string;
          poc_now: number;
          poc_start: number;
          scope: string;
          stream: Database["public"]["Enums"]["ew_stream"];
          unit_code: string;
        }[];
      };
      month_extra_progress_saved: {
        Args: { p_month: string };
        Returns: {
          amount_before_vat_egp: number;
          case_id: string;
          case_ref: string;
          case_status: Database["public"]["Enums"]["case_status"];
          contractor: string;
          pm_ids: string[];
          pm_names: string;
          poc_now: number;
          poc_start: number;
          scope: string;
          stream: Database["public"]["Enums"]["ew_stream"];
          unit_code: string;
        }[];
      };
      month_start_poc: {
        Args: { p_case_id: string; p_month: string };
        Returns: number;
      };
      month_start_take: { Args: { p_month: string }; Returns: number };
      my_case_ids: { Args: never; Returns: string[] };
      my_led_team_ids: { Args: never; Returns: string[] };
      my_nl_unit_ids: { Args: never; Returns: string[] };
      my_open_totals: {
        Args: { p_month: string; p_saved: boolean; p_week_start: string };
        Returns: {
          earned: number;
          has_targets: boolean;
          month_total: number;
          not_updated: number;
          open_cases: number;
          total_achieved: number;
          total_amount: number;
        }[];
      };
      my_pm_ids: { Args: never; Returns: string[] };
      my_pm_scope: { Args: never; Returns: Json };
      my_team_ids: { Args: never; Returns: string[] };
      override_contractor_target: {
        Args: {
          p_agreement_id: string;
          p_month: string;
          p_note: string;
          p_pct: number;
        };
        Returns: undefined;
      };
      override_target: {
        Args: {
          p_case_id: string;
          p_month: string;
          p_note: string;
          p_pct: number;
        };
        Returns: undefined;
      };
      pick_allows: {
        Args: { p_pick: string; p_value: string };
        Returns: boolean;
      };
      pm_holds_unit: { Args: { p_unit_id: string }; Returns: boolean };
      pm_reads_unit: { Args: { p_unit_id: string }; Returns: boolean };
      pm_set_hold: {
        Args: { p_case_id: string; p_on: boolean; p_reason: string };
        Returns: string;
      };
      pm_update_case: {
        Args: {
          p_action_required: string;
          p_case_id: string;
          p_hold_reason: string;
          p_notes: string;
          p_status: Database["public"]["Enums"]["case_status"];
        };
        Returns: undefined;
      };
      poc_before: {
        Args: { p_case_id: string; p_day: string };
        Returns: number;
      };
      reassign_from_sheet: {
        Args: {
          p_apply: boolean;
          p_note: string;
          p_rows: Json;
          p_system: string;
        };
        Returns: Json;
      };
      recalculate_targets: {
        Args: { p_month: string; p_pm_ids: string[] };
        Returns: number;
      };
      record_poc: {
        Args: { p_case_id: string; p_poc: number; p_reason?: string };
        Returns: number;
      };
      remove_case_log_entry: {
        Args: { p_id: string; p_note: string };
        Returns: undefined;
      };
      request_case_change: {
        Args: {
          p_case_id: string;
          p_finish: string;
          p_kind: string;
          p_new_date: string;
          p_reason: string;
        };
        Returns: string;
      };
      request_lower_poc: {
        Args: { p_case_id: string; p_poc: number; p_reason: string };
        Returns: string;
      };
      revert_change: {
        Args: { p_change_id: string; p_note: string };
        Returns: string;
      };
      revoke_feed_key: { Args: { p_id: string }; Returns: undefined };
      rows_to_csv: { Args: { p_cols: string[]; p_rows: Json }; Returns: string };
      schedule_index: {
        Args: {
          p_category: Database["public"]["Enums"]["case_category"];
          p_contractor: string;
          p_delayed: number;
          p_finish: string;
          p_planned_start: string;
          p_poc: number;
          p_project: boolean;
          p_scope: string;
          p_status: Database["public"]["Enums"]["case_status"];
          p_stream: Database["public"]["Enums"]["ew_stream"];
          p_target: number;
          p_today: string;
        };
        Returns: string;
      };
      schedule_today: { Args: never; Returns: string };
      seed_agreements: { Args: { p_rows: Json }; Returns: number };
      seed_assignments: { Args: { p_rows: Json }; Returns: number };
      seed_case_log: { Args: { p_rows: Json }; Returns: number };
      seed_cases: { Args: { p_rows: Json }; Returns: number };
      seed_poc: { Args: { p_rows: Json }; Returns: number };
      seed_project_managers: { Args: { p_rows: Json }; Returns: number };
      seed_schedule_overrides: { Args: { p_rows: Json }; Returns: number };
      seed_units: { Args: { p_rows: Json }; Returns: number };
      sees_all_cases: { Args: never; Returns: boolean };
      sees_finance: { Args: never; Returns: boolean };
      set_case_client_email: {
        Args: { p_case_id: string; p_emails: string; p_note: string };
        Returns: number;
      };
      set_case_legacy: {
        Args: { p_case_id: string; p_legacy: boolean; p_note: string };
        Returns: undefined;
      };
      set_case_link: {
        Args: {
          p_case_id: string;
          p_lag_days: number;
          p_note: string;
          p_predecessor_id: string;
          p_relation: string;
        };
        Returns: undefined;
      };
      set_finance_for_viewers: { Args: { p_on: boolean }; Returns: undefined };
      set_survey_link: { Args: { p_link: string }; Returns: undefined };
      set_target_hold: {
        Args: { p_case_id: string; p_note: string; p_on: boolean };
        Returns: undefined;
      };
      set_target_requirement: {
        Args: {
          p_amount: number;
          p_month: string;
          p_stream: Database["public"]["Enums"]["ew_stream"];
        };
        Returns: undefined;
      };
      set_unit_client: {
        Args: {
          p_emails: string;
          p_name: string;
          p_note: string;
          p_unit_id: string;
        };
        Returns: number;
      };
      set_unit_clients: {
        Args: { p_note: string; p_rows: Json };
        Returns: Json;
      };
      set_unit_dates: { Args: { p_note: string; p_rows: Json }; Returns: Json };
      set_unit_hold: {
        Args: { p_on: boolean; p_reason: string; p_unit_id: string };
        Returns: number;
      };
      set_zone_team: {
        Args: { p_team_id: string; p_zone_name: string };
        Returns: undefined;
      };
      status_for_progress: {
        Args: { p_poc: number };
        Returns: Database["public"]["Enums"]["case_status"];
      };
      storage_object_unit_id: { Args: { object_name: string }; Returns: string };
      storage_usage: {
        Args: never;
        Returns: {
          bucket: string;
          bytes: number;
          files: number;
        }[];
      };
      stream_by_dates: {
        Args: { p_paid: string; p_unit_code: string };
        Returns: Database["public"]["Enums"]["ew_stream"];
      };
      target_excluded: { Args: { p_scope: string }; Returns: boolean };
      target_recalc: {
        Args: { p_case_ids: string[]; p_month: string };
        Returns: number;
      };
      tidy_emails: { Args: { p: string }; Returns: string };
      todays_edition: { Args: never; Returns: string };
      unassign_case: {
        Args: { p_case_id: string; p_note: string };
        Returns: undefined;
      };
      undo_email_sent: {
        Args: { p_id: string; p_note: string };
        Returns: undefined;
      };
      unit_clients_sheet: { Args: never; Returns: Json };
      unit_dates_sheet: { Args: never; Returns: Json };
      unit_id_for_code: { Args: { p_code: string }; Returns: string };
      unit_import_apply: { Args: { p_import_id: string }; Returns: Json };
      unit_import_begin: {
        Args: { p_file_name: string; p_source: string };
        Returns: string;
      };
      unit_import_diff: {
        Args: { p_import_id: string };
        Returns: Database["public"]["CompositeTypes"]["unit_diff_row"][];
        SetofOptions: {
          from: "*";
          to: "unit_diff_row";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      unit_import_preview: { Args: { p_import_id: string }; Returns: Json };
      unit_import_stage: {
        Args: { p_import_id: string; p_rows: Json };
        Returns: number;
      };
      unit_loose_key: { Args: { p_code: string }; Returns: string };
      unit_source_fields: {
        Args: { p_source: string };
        Returns: {
          field: string;
          kind: string;
        }[];
      };
      unit_status: {
        Args: { p_cr: string; p_pm: string; p_sales: string };
        Returns: string;
      };
      units_over_1m: {
        Args: never;
        Returns: {
          finance_system: string;
          unit_code: string;
        }[];
      };
      week_start_of: { Args: { p_day: string }; Returns: string };
      weekly_update_status: { Args: never; Returns: Json };
      withdraw_case_request: {
        Args: { p_request_id: string };
        Returns: undefined;
      };
      working_days: { Args: { p_from: string; p_to: string }; Returns: number };
      write_change: {
        Args: {
          p_field: string;
          p_new: string;
          p_note: string;
          p_old: string;
          p_record: string;
          p_table: string;
        };
        Returns: undefined;
      };
      zone_key: { Args: { p_name: string }; Returns: string };
      zone_team_id: {
        Args: { p_sector: string; p_zone: string };
        Returns: string;
      };
    };
    Enums: {
      app_role: "admin" | "member" | "project_manager";
      assignment_type: "current" | "previous" | "shared";
      case_category: "works" | "fees";
      case_status:
        | "unassigned"
        | "not_started"
        | "in_progress"
        | "completed"
        | "hold"
        | "cancelled"
        | "void"
        | "fees";
      edition_status: "draft" | "exported" | "archived";
      ew_stream: "after_delivery" | "before_delivery";
      fee_type: "admin" | "design" | "land_utilization" | "storage" | "violation" | "other";
      gantt_tone: "normal" | "attention";
      item_status: "open" | "in_progress" | "done";
      nl_stage: "initiation" | "design" | "quotation" | "construction" | "handover";
      record_class: "active" | "historic" | "backlog";
      template_kind: "timeline" | "photos" | "before_delivery";
    };
    CompositeTypes: {
      unit_diff_row: {
        unit_id: string | null;
        unit_code: string | null;
        field: string | null;
        old_value: string | null;
        new_value: string | null;
        kind: string | null;
      };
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "member", "project_manager"],
      assignment_type: ["current", "previous", "shared"],
      case_category: ["works", "fees"],
      case_status: [
        "unassigned",
        "not_started",
        "in_progress",
        "completed",
        "hold",
        "cancelled",
        "void",
        "fees",
      ],
      edition_status: ["draft", "exported", "archived"],
      ew_stream: ["after_delivery", "before_delivery"],
      fee_type: ["admin", "design", "land_utilization", "storage", "violation", "other"],
      gantt_tone: ["normal", "attention"],
      item_status: ["open", "in_progress", "done"],
      nl_stage: ["initiation", "design", "quotation", "construction", "handover"],
      record_class: ["active", "historic", "backlog"],
      template_kind: ["timeline", "photos", "before_delivery"],
    },
  },
} as const;

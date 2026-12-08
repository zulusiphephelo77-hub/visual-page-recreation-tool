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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      facilities: {
        Row: {
          address: string
          area: string
          created_at: string
          id: string
          kind: string
          lat: number
          lng: number
          name: string
        }
        ComputedFields: never
        Insert: {
          address: string
          area: string
          created_at?: string
          id?: string
          kind: string
          lat: number
          lng: number
          name: string
        }
        Update: {
          address?: string
          area?: string
          created_at?: string
          id?: string
          kind?: string
          lat?: number
          lng?: number
          name?: string
        }
        Relationships: []
      }
      field_visit_notes: {
        Row: {
          findings: string
          id: string
          interview_notes: string
          purpose: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          findings?: string
          id?: string
          interview_notes?: string
          purpose?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          findings?: string
          id?: string
          interview_notes?: string
          purpose?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_visit_notes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["location_kind"]
          name: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["location_kind"]
          name: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["location_kind"]
          name?: string
        }
        Relationships: []
      }
      medicines: {
        Row: {
          created_at: string
          id: string
          low_stock_threshold: number
          name: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          low_stock_threshold?: number
          name: string
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          low_stock_threshold?: number
          name?: string
          unit?: string
        }
        Relationships: []
      }
      mobile_clinic_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          notes: string | null
          starts_at: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          notes?: string | null
          starts_at: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          notes?: string | null
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "mobile_clinic_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mobile_clinic_stops: {
        Row: {
          arrives_at: string | null
          departs_at: string | null
          id: string
          location_id: string | null
          notes: string | null
          schedule_id: string
          sort_order: number
          stop_name: string | null
        }
        ComputedFields: never
        Insert: {
          arrives_at?: string | null
          departs_at?: string | null
          id?: string
          location_id?: string | null
          notes?: string | null
          schedule_id: string
          sort_order?: number
          stop_name?: string | null
        }
        Update: {
          arrives_at?: string | null
          departs_at?: string | null
          id?: string
          location_id?: string | null
          notes?: string | null
          schedule_id?: string
          sort_order?: number
          stop_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mobile_clinic_stops_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mobile_clinic_stops_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "mobile_clinic_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      patient_requests: {
        Row: {
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          location_id: string | null
          medicine_id: string
          notes: string | null
          patient_name: string
          quantity: number
          requested_by: string | null
          status: Database["public"]["Enums"]["request_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          location_id?: string | null
          medicine_id: string
          notes?: string | null
          patient_name: string
          quantity?: number
          requested_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          location_id?: string | null
          medicine_id?: string
          notes?: string | null
          patient_name?: string
          quantity?: number
          requested_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "patient_requests_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "patient_requests_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_requests_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      patients: {
        Row: {
          area: string
          cell: string
          created_at: string
          full_name: string
          id: string
          pin_hash: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          cell: string
          created_at?: string
          full_name: string
          id?: string
          pin_hash: string
          user_id?: string | null
        }
        Update: {
          area?: string
          cell?: string
          created_at?: string
          full_name?: string
          id?: string
          pin_hash?: string
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          phone: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          phone?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          phone?: string | null
          user_id?: string
        }
        Relationships: []
      }
      smartmed_login_attempts: {
        Row: {
          attempt_key: string
          attempts: number
          locked_until: string | null
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_key: string
          attempts?: number
          locked_until?: string | null
          window_started_at?: string
        }
        Update: {
          attempt_key?: string
          attempts?: number
          locked_until?: string | null
          window_started_at?: string
        }
        Relationships: []
      }
      staff_accounts: {
        Row: {
          created_at: string
          facility_id: string
          full_name: string
          id: string
          password_hash: string
          staff_number: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          facility_id: string
          full_name: string
          id?: string
          password_hash: string
          staff_number: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          facility_id?: string
          full_name?: string
          id?: string
          password_hash?: string
          staff_number?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_accounts_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      stock: {
        Row: {
          id: string
          location_id: string
          medicine_id: string
          quantity: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          location_id: string
          medicine_id: string
          quantity?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          medicine_id?: string
          quantity?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      stock_batches: {
        Row: {
          avg_daily_use: number
          batch_no: string
          expiry_date: string
          facility_id: string
          id: string
          medicine_id: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_daily_use?: number
          batch_no: string
          expiry_date: string
          facility_id: string
          id?: string
          medicine_id: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          avg_daily_use?: number
          batch_no?: string
          expiry_date?: string
          facility_id?: string
          id?: string
          medicine_id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_batches_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          change: number
          created_at: string
          created_by: string | null
          id: string
          kind: Database["public"]["Enums"]["movement_kind"]
          location_id: string
          medicine_id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          change: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["movement_kind"]
          location_id: string
          medicine_id: string
          note?: string | null
        }
        Update: {
          change?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["movement_kind"]
          location_id?: string
          medicine_id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          from_location_id: string
          id: string
          medicine_id: string
          quantity: number
          reason: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["transfer_status"]
          to_location_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          from_location_id: string
          id?: string
          medicine_id: string
          quantity: number
          reason?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["transfer_status"]
          to_location_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          from_location_id?: string
          id?: string
          medicine_id?: string
          quantity?: number
          reason?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["transfer_status"]
          to_location_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transfer_requests_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_requests_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transfer_requests_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_patient: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      medicine_availability: {
        Args: { _query: string }
        Returns: {
          address: string
          area: string
          facility_id: string
          facility_kind: string
          facility_name: string
          last_updated: string
          lat: number
          lng: number
          medicine_id: string
          medicine_name: string
          status: string
        }[]
      }
      register_patient: {
        Args: { _area: string; _cell: string; _name: string; _pin: string }
        Returns: string
      }
      smartmed_clear_login_lock: {
        Args: { _kind: string; _subject: string }
        Returns: undefined
      }
      smartmed_login_is_locked: {
        Args: { _ip: string; _kind: string; _subject: string }
        Returns: boolean
      }
      smartmed_record_failed_login: {
        Args: { _ip: string; _kind: string; _subject: string }
        Returns: undefined
      }
      verify_patient_login: {
        Args: { _cell: string; _pin: string }
        Returns: {
          full_name: string
          patient_id: string
          user_id: string
        }[]
      }
      verify_staff_login: {
        Args: { _facility_id: string; _password: string; _staff_number: string }
        Returns: {
          facility_kind: string
          full_name: string
          staff_id: string
          user_id: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "clinic_staff" | "warehouse_staff" | "student"
      location_kind: "clinic" | "warehouse" | "mobile_clinic"
      movement_kind:
        | "delivery"
        | "restock"
        | "urgent_order"
        | "transfer_in"
        | "transfer_out"
        | "adjustment"
        | "patient_issue"
      request_status: "pending" | "fulfilled" | "declined"
      transfer_status: "pending" | "approved" | "rejected" | "completed"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "clinic_staff", "warehouse_staff", "student"],
      location_kind: ["clinic", "warehouse", "mobile_clinic"],
      movement_kind: [
        "delivery",
        "restock",
        "urgent_order",
        "transfer_in",
        "transfer_out",
        "adjustment",
        "patient_issue",
      ],
      request_status: ["pending", "fulfilled", "declined"],
      transfer_status: ["pending", "approved", "rejected", "completed"],
    },
  },
} as const

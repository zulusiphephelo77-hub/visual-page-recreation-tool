// Folio uses Supabase Auth; study data is browser-local.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type Database = { __InternalSupabase: { PostgrestVersion: "14.18" }; public: { Tables: Record<never, never>; Views: Record<never, never>; Functions: Record<never, never>; Enums: Record<never, never>; CompositeTypes: Record<never, never> } };

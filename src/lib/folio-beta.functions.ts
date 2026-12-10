import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;
export const SUPPORTED_UPLOAD_EXTENSIONS = [
  ".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md", ".csv", ".tsv", ".json",
  ".py", ".cpp", ".c", ".h", ".cs", ".java", ".js", ".jsx", ".ts", ".tsx",
  ".go", ".rs", ".sql", ".r", ".css", ".html", ".xml", ".yaml", ".yml",
  ".sh", ".log", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp",
] as const;

const extSet = new Set<string>(SUPPORTED_UPLOAD_EXTENSIONS);

export function validateUploadMetadata(fileName: string, sizeBytes: number): { ok: true } | { ok: false; code: "UPLOAD_TOO_LARGE" | "UPLOAD_UNSUPPORTED_FORMAT"; error: string } {
  const clean = fileName.trim();
  const dot = clean.lastIndexOf(".");
  const ext = dot >= 0 ? clean.slice(dot).toLowerCase() : "";
  if (!ext || !extSet.has(ext)) {
    return {
      ok: false,
      code: "UPLOAD_UNSUPPORTED_FORMAT",
      error: "Unsupported file format (" + (ext || "unknown") + "). Choose a PDF, modern Office file, text, code, or image.",
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    const mb = (Math.max(0, sizeBytes) / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      code: "UPLOAD_TOO_LARGE",
      error: clean + " exceeds the 16 MB per-file limit (" + mb + " MB). Split or compress the file and retry.",
    };
  }
  return { ok: true };
}

function parseCsvEnv(name: string, lower = false): string[] {
  return (process.env[name] || "").split(",").map(v => (lower ? v.trim().toLowerCase() : v.trim())).filter(Boolean);
}

type DynamicTable = {
  select: (cols: string) => {
    eq: (col: string, val: string) => {
      maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
      order: (col: string, opts?: { ascending?: boolean }) => Promise<{ data: unknown[] | null; error: unknown }>;
    };
  };
  upsert: (row: Record<string, unknown>, opts?: { onConflict?: string }) => Promise<{ error: unknown }>;
  insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
};
type DynamicSupabase = { from: (table: string) => DynamicTable };

const emailChecks = new Map<string, { count: number; until: number }>();
function admitEmailCheck(key: string): boolean {
  const now = Date.now();
  if (emailChecks.size > 1000) for (const [k, v] of emailChecks) if (v.until <= now) emailChecks.delete(k);
  const b = emailChecks.get(key);
  if (b && b.until > now) return ++b.count <= 20;
  if (emailChecks.size >= 2000 && !b) return false;
  emailChecks.set(key, { count: 1, until: now + 60000 });
  return true;
}

async function isEmailInDatabase(email: string, client?: DynamicSupabase): Promise<boolean> {
  try {
    let sb = client;
    if (!sb && process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
      const mod = await import("@/integrations/supabase/client.server");
      sb = mod.supabaseAdmin as unknown as DynamicSupabase;
    }
    if (!sb || typeof sb.from !== "function") return false;
    const { data, error } = await sb.from("folio_allowed_users").select("email").eq("email", email).maybeSingle();
    return !error && Boolean(data);
  } catch {
    return false;
  }
}

async function isAllowedSession(context: { userId: string; claims?: Record<string, unknown>; supabase?: unknown }): Promise<boolean> {
  if (parseCsvEnv("FOLIO_AI_USER_IDS").includes(context.userId)) return true;
  const rawEmail = context.claims?.['email'];
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (email && parseCsvEnv("FOLIO_ALLOWED_EMAILS", true).includes(email)) return true;
  if (email && context.supabase) return isEmailInDatabase(email, context.supabase as DynamicSupabase);
  return false;
}

function isOwnerAccount(context: { userId: string; claims?: Record<string, unknown> }): boolean {
  const explicit = parseCsvEnv("FOLIO_OWNER_USER_ID");
  if (explicit.length) return explicit.includes(context.userId);
  const aiIds = parseCsvEnv("FOLIO_AI_USER_IDS");
  return aiIds.length > 0 && aiIds[0] === context.userId;
}

const emailInput = z.object({ email: z.string().trim().email().max(254) });
export const checkBetaEmail = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => emailInput.parse(value))
  .handler(async ({ data }) => {
    const normalized = data.email.toLowerCase();
    if (!admitEmailCheck(normalized)) {
      return { allowed: false, message: "Too many access checks. Wait a minute and retry." };
    }
    const envEmails = parseCsvEnv("FOLIO_ALLOWED_EMAILS", true);
    if (envEmails.includes(normalized)) return { allowed: true };
    if (await isEmailInDatabase(normalized)) return { allowed: true };
    return {
      allowed: false,
      message: "Folio is currently in private beta (invite only). Contact the organizer for access.",
    };
  });

export const getBetaSessionStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const allowed = await isAllowedSession(context);
    const parsedCap = Number(process.env["FOLIO_DAILY_AI_CAP"]);
    const dailyCap = Number.isSafeInteger(parsedCap) && parsedCap > 0 && parsedCap <= 10000 ? parsedCap : 100;
    return {
      ok: true as const,
      allowed,
      isOwner: isOwnerAccount(context),
      dailyCap,
    };
  });

const recordKinds = ["catalog", "workspace", "draft", "document", "pack", "attempt", "grade", "flags"] as const;
const pushInput = z.object({
  recordKey: z.string().min(1).max(320),
  kind: z.enum(recordKinds),
  payload: z.string().max(2_000_000),
  fileName: z.string().max(260).optional(),
  fileSize: z.number().int().nonnegative().optional(),
});

export type SyncedRecord = { record_key: string; kind: string; payload: string; updated_at: string };

export const pullUserRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!await isAllowedSession(context)) {
      return { ok: false as const, code: "BETA_UNAUTHORISED", records: [] as SyncedRecord[] };
    }
    try {
      const sb = context.supabase as unknown as DynamicSupabase;
      const { data, error } = await sb
        .from("folio_user_records")
        .select("record_key,kind,payload,updated_at")
        .eq("user_id", context.userId)
        .order("updated_at", { ascending: true });
      if (error) return { ok: false as const, code: "SYNC_UNAVAILABLE", records: [] as SyncedRecord[] };
      const rows = (data || []) as Array<{ record_key: string; kind: string; payload: unknown; updated_at: string }>;
      return {
        ok: true as const,
        records: rows.map(r => ({
          record_key: r.record_key,
          kind: r.kind,
          payload: typeof r.payload === "string" ? r.payload : JSON.stringify(r.payload),
          updated_at: r.updated_at,
        })),
      };
    } catch {
      return { ok: false as const, code: "SYNC_UNAVAILABLE", records: [] as SyncedRecord[] };
    }
  });

export const pushUserRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => pushInput.parse(value))
  .handler(async ({ data, context }) => {
    if (!await isAllowedSession(context)) {
      return { ok: false as const, code: "BETA_UNAUTHORISED", error: "Private beta access required." };
    }
    if (data.kind === "document" && data.fileName !== undefined && data.fileSize !== undefined) {
      const check = validateUploadMetadata(data.fileName, data.fileSize);
      if (!check.ok) return check;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(data.payload);
    } catch {
      return { ok: false as const, code: "SYNC_INVALID_PAYLOAD", error: "Invalid sync JSON payload." };
    }
    try {
      const sb = context.supabase as unknown as DynamicSupabase;
      const { error } = await sb.from("folio_user_records").upsert(
        {
          user_id: context.userId,
          record_key: data.recordKey,
          kind: data.kind,
          payload: parsed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,record_key" },
      );
      if (error) return { ok: false as const, code: "SYNC_UNAVAILABLE", error: "Cloud sync is temporarily unavailable. Local data remains saved." };
      return { ok: true as const };
    } catch {
      return { ok: false as const, code: "SYNC_UNAVAILABLE", error: "Cloud sync is temporarily unavailable. Local data remains saved." };
    }
  });

const flagInput = z.object({
  subject_id: z.string().max(180),
  lesson_id: z.string().max(120),
  question_id: z.string().max(120),
  surface: z.string().max(40).optional(),
  note: z.string().trim().min(1).max(4000),
  timestamp: z.string().max(64),
});

export const saveIssueReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => flagInput.parse(value))
  .handler(async ({ data, context }) => {
    try {
      const sb = context.supabase as unknown as DynamicSupabase;
      const { error } = await sb.from("folio_issue_reports").insert({
        user_id: context.userId,
        subject_id: data.subject_id,
        lesson_id: data.lesson_id,
        question_id: data.question_id,
        surface: data.surface || "",
        note: data.note,
        created_at: data.timestamp || new Date().toISOString(),
      });
      if (error) return { ok: false as const, code: "REPORT_STORE_UNAVAILABLE" };
      return { ok: true as const };
    } catch {
      return { ok: false as const, code: "REPORT_STORE_UNAVAILABLE" };
    }
  });

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AREAS, distanceKm, isCell, isPin } from "@/lib/areas";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function admin(): Promise<Admin> {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

function clientIp() {
  return getRequestHeader("cf-connecting-ip")?.trim() || "unavailable";
}

async function isLoginLocked(sb: Admin, kind: string, subject: string, ip: string) {
  const { data, error } = await sb.rpc("smartmed_login_is_locked", {
    _kind: kind,
    _subject: subject,
    _ip: ip,
  });
  if (error) throw new Error("Sign-in is temporarily unavailable. Please try again.");
  return data === true;
}

async function recordLoginFailure(sb: Admin, kind: string, subject: string, ip: string) {
  await sb.rpc("smartmed_record_failed_login", { _kind: kind, _subject: subject, _ip: ip });
}

async function clearLoginLock(sb: Admin, kind: string, subject: string) {
  await sb.rpc("smartmed_clear_login_lock", { _kind: kind, _subject: subject });
}

// Creates the sign-in account on first use and returns a one-time token the browser exchanges for a session.
async function issueToken(
  sb: Admin,
  email: string,
  existingUserId: string | null,
  meta: Record<string, string>,
) {
  let uid = existingUserId;
  if (!uid) {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      email_confirm: true,
      password: `${crypto.randomUUID()}Aa1!`,
      user_metadata: meta,
    });
    if (error || !data.user) throw new Error("Could not create the account. Please try again.");
    uid = data.user.id;
  }
  const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new Error("Could not sign you in. Please try again.");
  return { uid, tokenHash: data.properties.hashed_token };
}

export const listFacilities = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await admin();
  const { data } = await sb.from("facilities").select("id, name, kind").order("name");
  return data ?? [];
});

export const facilityLogin = createServerFn({ method: "POST" })
  .inputValidator((d: { facilityId: string; staffNumber: string; password: string }) => d)
  .handler(async ({ data }) => {
    const sb = await admin();
    const staffNumber = data.staffNumber.trim().slice(0, 64);
    const ip = clientIp();
    if (!staffNumber || data.password.length > 128) return { error: "Facility, staff number or password is incorrect." };
    if (await isLoginLocked(sb, "staff", staffNumber, ip)) {
      return { error: "Too many sign-in attempts. Try again in about 15 minutes." };
    }
    const { data: rows, error } = await sb.rpc("verify_staff_login", {
      _staff_number: staffNumber,
      _password: data.password,
      _facility_id: data.facilityId,
    });
    const staff = rows?.[0];
    if (error || !staff) {
      await recordLoginFailure(sb, "staff", staffNumber, ip);
      return { error: "Facility, staff number or password is incorrect." };
    }
    await clearLoginLock(sb, "staff", staffNumber);
    const email = `${staffNumber.toLowerCase().replace(/[^a-z0-9-]/g, "")}@staff.smartmed-kzn.org`;
    const { uid, tokenHash } = await issueToken(sb, email, staff.user_id, {
      account_type: "staff",
      full_name: staff.full_name,
    });
    if (!staff.user_id) {
      const { error: linkError } = await sb.from("staff_accounts").update({ user_id: uid }).eq("id", staff.staff_id);
      if (linkError) throw new Error("Could not finish setting up this demo account.");
    }
    const { error: roleError } = await sb.from("user_roles").upsert({
        user_id: uid,
        role: staff.facility_kind === "warehouse" ? "warehouse_staff" : "clinic_staff",
      }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (roleError) throw new Error("Could not finish setting up this demo account.");
    return { tokenHash };
  });

export const patientLogin = createServerFn({ method: "POST" })
  .inputValidator((d: { cell: string; pin: string }) => d)
  .handler(async ({ data }) => {
    if (!isCell(data.cell) || !isPin(data.pin)) return { error: "Enter a 10-digit cell number and 4-digit PIN." };
    const sb = await admin();
    const ip = clientIp();
    if (await isLoginLocked(sb, "patient", data.cell, ip)) {
      return { error: "Too many sign-in attempts. Try again in about 15 minutes." };
    }
    const { data: rows, error } = await sb.rpc("verify_patient_login", { _cell: data.cell, _pin: data.pin });
    const p = rows?.[0];
    if (error || !p) {
      await recordLoginFailure(sb, "patient", data.cell, ip);
      return { error: "Cell number or PIN is incorrect." };
    }
    await clearLoginLock(sb, "patient", data.cell);
    const { uid, tokenHash } = await issueToken(sb, `p${data.cell}@patients.smartmed-kzn.org`, p.user_id, {
      account_type: "patient",
      full_name: p.full_name,
    });
    if (!p.user_id) {
      const { error: linkError } = await sb.from("patients").update({ user_id: uid }).eq("id", p.patient_id);
      if (linkError) throw new Error("Could not finish setting up this demo account.");
    }
    return { tokenHash };
  });

export const registerPatient = createServerFn({ method: "POST" })
  .inputValidator((d: { name: string; cell: string; pin: string; area: string }) => d)
  .handler(async ({ data }) => {
    const name = data.name.trim();
    if (name.length < 2) return { error: "Please enter your name." };
    if (!isCell(data.cell)) return { error: "Cell number must be 10 digits, e.g. 0821234567." };
    if (!isPin(data.pin)) return { error: "PIN must be exactly 4 digits." };
    if (!AREAS.some((a) => a.name === data.area)) return { error: "Please choose your area." };
    const sb = await admin();
    const { data: patientId, error } = await sb.rpc("register_patient", {
      _name: name,
      _cell: data.cell,
      _pin: data.pin,
      _area: data.area,
    });
    if (error || !patientId) return { error: "That cell number is already registered. Try signing in." };
    const { uid, tokenHash } = await issueToken(sb, `p${data.cell}@patients.smartmed-kzn.org`, null, {
      account_type: "patient",
      full_name: name,
    });
    await sb.from("patients").update({ user_id: uid }).eq("id", patientId);
    return { tokenHash };
  });

export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: patient } = await supabase
      .from("patients")
      .select("full_name, area")
      .eq("user_id", userId)
      .maybeSingle();
    if (patient) return { type: "patient" as const, name: patient.full_name, area: patient.area, facility: null };
    const { data: staff } = await supabase
      .from("staff_accounts")
      .select("full_name, facility_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (staff) {
      const { data: facility } = await supabase
        .from("facilities")
        .select("name, kind")
        .eq("id", staff.facility_id)
        .maybeSingle();
      return {
        type: "staff" as const,
        name: staff.full_name,
        area: null,
        facility,
      };
    }
    const { data: profile } = await supabase.from("profiles").select("full_name").eq("user_id", userId).maybeSingle();
    return { type: "other" as const, name: profile?.full_name ?? "", area: null, facility: null };
  });

export type StockStatus = "available" | "low" | "not_available";

export const checkStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { query: string }) => d)
  .handler(async ({ data, context }) => {
    const q = data.query.trim();
    if (q.length < 2) return { medicines: [] };
    const { supabase, userId } = context;
    const { data: me } = await supabase.from("patients").select("area").eq("user_id", userId).maybeSingle();
    if (!me) throw new Error("Patient access is required to check clinic stock.");
    const home = AREAS.find((a) => a.name === me?.area) ?? AREAS[0];
    const { data: rows, error } = await supabase.rpc("medicine_availability", { _query: q });
    if (error) throw new Error("Could not check stock right now.");

    const byMed = new Map<string, { id: string; name: string; clinics: Clinic[] }>();
    for (const r of rows ?? []) {
      const entry = byMed.get(r.medicine_id) ?? { id: r.medicine_id, name: r.medicine_name, clinics: [] };
      entry.clinics.push({
        id: r.facility_id,
        name: r.facility_name,
        kind: r.facility_kind,
        address: r.address,
        status: r.status as StockStatus,
        lastUpdated: r.last_updated,
        distanceKm: Math.round(distanceKm(home, r) * 10) / 10,
        alternative: null,
      });
      byMed.set(r.medicine_id, entry);
    }
    const medicines = [...byMed.values()].map((m) => {
      m.clinics.sort((a, b) => a.distanceKm - b.distanceKm);
      for (const c of m.clinics) {
        if (c.status !== "not_available") continue;
        const pool = m.clinics.filter((o) => o.id !== c.id);
        const alt = pool.find((o) => o.status === "available") ?? pool.find((o) => o.status === "low");
        c.alternative = alt ? { name: alt.name, address: alt.address, status: alt.status, distanceKm: alt.distanceKm } : null;
      }
      return m;
    });
    return { medicines, home: home.name };
  });

type Clinic = {
  id: string;
  name: string;
  kind: string;
  address: string;
  status: StockStatus;
  lastUpdated: string;
  distanceKm: number;
  alternative: { name: string; address: string; status: StockStatus; distanceKm: number } | null;
};

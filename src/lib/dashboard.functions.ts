import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;
type StockKind =
  | "delivery"
  | "restock"
  | "urgent_order"
  | "transfer_in"
  | "transfer_out"
  | "adjustment"
  | "patient_issue";

/* ------------------------------------------------------------------ *
 * Shared helpers (no secrets: module code ships to the browser bundle)
 * ------------------------------------------------------------------ */

async function applyDelta(
  supabase: Client,
  medicineId: string,
  locationId: string,
  delta: number,
  userId: string,
  kind: StockKind,
  note?: string,
) {
  const { data: current } = await supabase
    .from("stock")
    .select("id, quantity")
    .eq("medicine_id", medicineId)
    .eq("location_id", locationId)
    .maybeSingle();

  const before = current?.quantity ?? 0;
  const after = Math.max(0, before + delta);
  const realDelta = after - before;

  if (current?.id) {
    await supabase
      .from("stock")
      .update({ quantity: after, updated_at: new Date().toISOString(), updated_by: userId })
      .eq("id", current.id);
  } else {
    await supabase
      .from("stock")
      .insert({ medicine_id: medicineId, location_id: locationId, quantity: after, updated_by: userId });
  }

  if (realDelta !== 0) {
    await supabase.from("stock_movements").insert({
      medicine_id: medicineId,
      location_id: locationId,
      change: realDelta,
      kind,
      note: note ?? null,
      created_by: userId,
    });
  }

  await raiseLowStockAlert(supabase, medicineId, locationId);
  return after;
}

async function raiseLowStockAlert(supabase: Client, medicineId: string, locationId: string) {
  const [{ data: row }, { data: med }, { data: loc }] = await Promise.all([
    supabase.from("stock").select("quantity").eq("medicine_id", medicineId).eq("location_id", locationId).maybeSingle(),
    supabase.from("medicines").select("name, low_stock_threshold").eq("id", medicineId).maybeSingle(),
    supabase.from("locations").select("name").eq("id", locationId).maybeSingle(),
  ]);
  if (!row || !med || !loc) return;

  const status = row.quantity === 0 ? "out" : row.quantity < med.low_stock_threshold ? "low" : "in";
  if (status === "in") return;

  const title =
    status === "out"
      ? `${med.name} is out of stock at ${loc.name}`
      : `${med.name} is running low at ${loc.name}`;

  const { data: existing } = await supabase
    .from("notifications")
    .select("id")
    .eq("title", title)
    .is("read_at", null)
    .limit(1);
  if (existing && existing.length > 0) return;

  await supabase.from("notifications").insert({
    title,
    body: `${row.quantity} packs left. Low stock threshold is ${med.low_stock_threshold} packs.`,
    kind: status === "out" ? "out_of_stock" : "low_stock",
  });
}

async function requireAdmin(supabase: Client, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Only an admin can do this");
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [
      profiles,
      roles,
      locations,
      medicines,
      stock,
      movements,
      transfers,
      notifications,
      schedules,
      stops,
      patientRequests,
      fieldNotes,
    ] = await Promise.all([
      supabase.from("profiles").select("user_id, full_name, phone, created_at"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("locations").select("id, name, kind, address").order("name"),
      supabase.from("medicines").select("id, name, unit, low_stock_threshold").order("name"),
      supabase.from("stock").select("id, medicine_id, location_id, quantity, updated_at"),
      supabase
        .from("stock_movements")
        .select("id, medicine_id, location_id, change, kind, note, created_by, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("transfer_requests").select("id, medicine_id, from_location_id, to_location_id, quantity, status, reason, requested_by, decided_by, created_at, decided_at").order("created_at", { ascending: false }),
      supabase.from("notifications").select("id, user_id, title, body, kind, read_at, created_at").order("created_at", { ascending: false }).limit(50),
      supabase.from("mobile_clinic_schedules").select("id, title, starts_at, ends_at, notes, created_by, created_at").order("starts_at", { ascending: true }),
      supabase.from("mobile_clinic_stops").select("id, schedule_id, location_id, stop_name, arrives_at, departs_at, sort_order, notes").order("sort_order", { ascending: true }),
      supabase.from("patient_requests").select("id, patient_name, medicine_id, location_id, quantity, status, notes, requested_by, handled_by, created_at, handled_at").order("created_at", { ascending: false }),
      supabase.from("field_visit_notes").select("id, purpose, interview_notes, findings, updated_by, updated_at").limit(1),
    ]);

    const myRoles = (roles.data ?? []).filter((r) => r.user_id === userId).map((r) => r.role);

    return {
      me: {
        userId,
        roles: myRoles,
        isAdmin: myRoles.includes("admin"),
        isStaff: myRoles.some((r) => r === "admin" || r === "clinic_staff" || r === "warehouse_staff"),
      },
      profiles: profiles.data ?? [],
      roles: roles.data ?? [],
      locations: locations.data ?? [],
      medicines: medicines.data ?? [],
      stock: stock.data ?? [],
      movements: movements.data ?? [],
      transfers: transfers.data ?? [],
      notifications: notifications.data ?? [],
      schedules: schedules.data ?? [],
      stops: stops.data ?? [],
      patientRequests: patientRequests.data ?? [],
      fieldNotes: fieldNotes.data?.[0] ?? null,
    };
  });

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

/* ------------------------------------------------------------------ *
 * Stock
 * ------------------------------------------------------------------ */

export const adjustStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { medicineId: string; locationId: string; change: number; kind: StockKind; note?: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const after = await applyDelta(
      supabase,
      data.medicineId,
      data.locationId,
      data.change,
      userId,
      data.kind,
      data.note,
    );
    return { ok: true as const, quantity: after };
  });

/* ------------------------------------------------------------------ *
 * Transfers between facilities
 * ------------------------------------------------------------------ */

export const createTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { medicineId: string; fromLocationId: string; toLocationId: string; quantity: number; reason?: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.fromLocationId === data.toLocationId) throw new Error("Choose two different facilities");
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) throw new Error("Enter a quantity above zero");

    const { data: fromStock } = await supabase
      .from("stock")
      .select("quantity")
      .eq("medicine_id", data.medicineId)
      .eq("location_id", data.fromLocationId)
      .maybeSingle();
    if ((fromStock?.quantity ?? 0) < data.quantity) throw new Error("The sending facility does not have that many packs");

    const { error } = await supabase.from("transfer_requests").insert({
      medicine_id: data.medicineId,
      from_location_id: data.fromLocationId,
      to_location_id: data.toLocationId,
      quantity: data.quantity,
      reason: data.reason || null,
      requested_by: userId,
      status: "pending",
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const decideTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { transferId: string; decision: "approve" | "reject" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: transfer } = await supabase
      .from("transfer_requests")
      .select("id, medicine_id, from_location_id, to_location_id, quantity, status")
      .eq("id", data.transferId)
      .maybeSingle();
    if (!transfer) throw new Error("Transfer request not found");
    if (transfer.status !== "pending") throw new Error("This request has already been decided");

    if (data.decision === "reject") {
      const { error } = await supabase
        .from("transfer_requests")
        .update({ status: "rejected", decided_by: userId, decided_at: new Date().toISOString() })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);
      return { ok: true as const };
    }

    const [{ data: fromStock }, { data: med }, { data: fromLoc }, { data: toLoc }] = await Promise.all([
      supabase.from("stock").select("quantity").eq("medicine_id", transfer.medicine_id).eq("location_id", transfer.from_location_id).maybeSingle(),
      supabase.from("medicines").select("name").eq("id", transfer.medicine_id).maybeSingle(),
      supabase.from("locations").select("name").eq("id", transfer.from_location_id).maybeSingle(),
      supabase.from("locations").select("name").eq("id", transfer.to_location_id).maybeSingle(),
    ]);
    if ((fromStock?.quantity ?? 0) < transfer.quantity) throw new Error("The sending facility no longer has that many packs");

    const label = `${med?.name ?? "Medicine"}: ${transfer.quantity} packs ${fromLoc?.name ?? "?"} → ${toLoc?.name ?? "?"}`;
    await applyDelta(supabase, transfer.medicine_id, transfer.from_location_id, -transfer.quantity, userId, "transfer_out", label);
    await applyDelta(supabase, transfer.medicine_id, transfer.to_location_id, transfer.quantity, userId, "transfer_in", label);

    const { error } = await supabase
      .from("transfer_requests")
      .update({ status: "completed", decided_by: userId, decided_at: new Date().toISOString() })
      .eq("id", transfer.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ *
 * Patient medicine requests
 * ------------------------------------------------------------------ */

export const createPatientRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { patientName: string; medicineId: string; locationId: string; quantity: number; notes?: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.patientName.trim()) throw new Error("Enter the patient's name");
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) throw new Error("Enter a quantity above zero");

    const { error } = await supabase.from("patient_requests").insert({
      patient_name: data.patientName.trim(),
      medicine_id: data.medicineId,
      location_id: data.locationId,
      quantity: data.quantity,
      notes: data.notes || null,
      requested_by: userId,
      status: "pending",
    });
    if (error) throw new Error(error.message);

    const { data: med } = await supabase.from("medicines").select("name").eq("id", data.medicineId).maybeSingle();
    const { data: loc } = await supabase.from("locations").select("name").eq("id", data.locationId).maybeSingle();
    await supabase.from("notifications").insert({
      title: `New medicine request: ${med?.name ?? "medicine"} for ${data.patientName.trim()}`,
      body: `${data.quantity} pack(s) at ${loc?.name ?? "the clinic"}.`,
      kind: "patient_request",
    });
    return { ok: true as const };
  });

export const handlePatientRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string; decision: "fulfil" | "decline" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: request } = await supabase
      .from("patient_requests")
      .select("id, patient_name, medicine_id, location_id, quantity, status")
      .eq("id", data.requestId)
      .maybeSingle();
    if (!request) throw new Error("Request not found");
    if (request.status !== "pending") throw new Error("This request has already been handled");

    if (data.decision === "decline") {
      const { error } = await supabase
        .from("patient_requests")
        .update({ status: "declined", handled_by: userId, handled_at: new Date().toISOString() })
        .eq("id", request.id);
      if (error) throw new Error(error.message);
      return { ok: true as const };
    }

    if (!request.location_id) throw new Error("This request has no facility to take stock from");
    const [{ data: stockRow }, { data: med }] = await Promise.all([
      supabase.from("stock").select("quantity").eq("medicine_id", request.medicine_id).eq("location_id", request.location_id).maybeSingle(),
      supabase.from("medicines").select("name").eq("id", request.medicine_id).maybeSingle(),
    ]);
    if ((stockRow?.quantity ?? 0) < request.quantity) throw new Error("Not enough stock at this facility to fulfil the request");

    await applyDelta(
      supabase,
      request.medicine_id,
      request.location_id,
      -request.quantity,
      userId,
      "patient_issue",
      `Issued to ${request.patient_name}`,
    );

    const { error } = await supabase
      .from("patient_requests")
      .update({ status: "fulfilled", handled_by: userId, handled_at: new Date().toISOString() })
      .eq("id", request.id);
    if (error) throw new Error(error.message);
    return { ok: true as const, medicine: med?.name ?? "medicine" };
  });

/* ------------------------------------------------------------------ *
 * Mobile clinic schedule
 * ------------------------------------------------------------------ */

export const createSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    title: string;
    startsAt: string;
    notes?: string;
    stops: { stopName: string; arrivesAt?: string; departsAt?: string; notes?: string }[];
  }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.title.trim()) throw new Error("Give the outing a name");
    if (!data.startsAt) throw new Error("Choose a date and time");

    const { data: schedule, error } = await supabase
      .from("mobile_clinic_schedules")
      .insert({
        title: data.title.trim(),
        starts_at: new Date(data.startsAt).toISOString(),
        notes: data.notes || null,
        created_by: userId,
      })
      .select("id")
      .single();
    if (error || !schedule) throw new Error(error?.message ?? "Could not save the schedule");

    const stops = data.stops.filter((s) => s.stopName.trim());
    if (stops.length > 0) {
      const { error: stopsError } = await supabase.from("mobile_clinic_stops").insert(
        stops.map((s, i) => ({
          schedule_id: schedule.id,
          stop_name: s.stopName.trim(),
          arrives_at: s.arrivesAt || null,
          departs_at: s.departsAt || null,
          sort_order: i + 1,
          notes: s.notes || null,
        })),
      );
      if (stopsError) throw new Error(stopsError.message);
    }
    return { ok: true as const };
  });

export const deleteSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { scheduleId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("mobile_clinic_schedules").delete().eq("id", data.scheduleId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ *
 * Notifications
 * ------------------------------------------------------------------ */

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const markAllNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ *
 * Profile, roles and catalogue (admin)
 * ------------------------------------------------------------------ */

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fullName: string; phone?: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ full_name: data.fullName.trim(), phone: data.phone?.trim() || null })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; role: "admin" | "clinic_staff" | "warehouse_staff" | "student" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAdmin(supabase, userId);

    const { error: delError } = await supabase.from("user_roles").delete().eq("user_id", data.userId);
    if (delError) throw new Error(delError.message);
    const { error } = await supabase.from("user_roles").insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const addLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string; kind: "clinic" | "warehouse" | "mobile_clinic"; address?: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAdmin(supabase, userId);
    if (!data.name.trim()) throw new Error("Enter a name");
    const { error } = await supabase
      .from("locations")
      .insert({ name: data.name.trim(), kind: data.kind, address: data.address?.trim() || null });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const addMedicine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string; unit: string; lowStockThreshold: number }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAdmin(supabase, userId);
    if (!data.name.trim()) throw new Error("Enter a medicine name");
    const { error } = await supabase.from("medicines").insert({
      name: data.name.trim(),
      unit: data.unit.trim() || "packs",
      low_stock_threshold: Math.max(1, Math.round(data.lowStockThreshold || 30)),
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

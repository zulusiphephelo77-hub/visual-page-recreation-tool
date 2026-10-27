import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ReactNode } from "react";
import type { DashboardData } from "@/lib/dashboard.functions";

export type Data = DashboardData;
export type Run = (fn: () => Promise<unknown>, ok?: string) => Promise<void>;

export function useRunner(): Run {
  const qc = useQueryClient();
  return async (fn, ok) => {
    try {
      await fn();
      if (ok) toast.success(ok);
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    }
  };
}

export type StockStatus = "in" | "low" | "out";

export function statusOf(quantity: number, threshold: number): StockStatus {
  return quantity === 0 ? "out" : quantity < threshold ? "low" : "in";
}

export const BADGE: Record<StockStatus, { label: string; cls: string }> = {
  in: { label: "In stock", cls: "bg-success/15 text-success" },
  low: { label: "Low stock", cls: "bg-warning/15 text-warning" },
  out: { label: "Out of stock", cls: "bg-destructive/15 text-destructive" },
};

export const STATUS_BADGE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
  completed: "bg-success/15 text-success",
  fulfilled: "bg-success/15 text-success",
  declined: "bg-destructive/15 text-destructive",
};

export const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  clinic_staff: "Clinic staff",
  warehouse_staff: "Warehouse staff",
  student: "Student",
};

export const MOVEMENT_LABEL: Record<string, string> = {
  delivery: "Delivery",
  restock: "Restock",
  urgent_order: "Urgent order",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
  adjustment: "Adjustment",
  patient_issue: "Given to patient",
};

export function useNames(data: Data) {
  return {
    medicine: (id?: string | null) => data.medicines.find((m) => m.id === id)?.name ?? "Unknown medicine",
    location: (id?: string | null) => data.locations.find((l) => l.id === id)?.name ?? "—",
    locationKind: (id?: string | null) => data.locations.find((l) => l.id === id)?.kind ?? "clinic",
    person: (id?: string | null) => data.profiles.find((p) => p.user_id === id)?.full_name || "Someone",
    threshold: (id?: string | null) => data.medicines.find((m) => m.id === id)?.low_stock_threshold ?? 30,
  };
}

export function Panel({
  title,
  hint,
  children,
  className,
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border bg-card p-5 ${className ?? ""}`}>
      {title && <h3 className="font-semibold">{title}</h3>}
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function when(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-ZA", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
        STATUS_BADGE[status] ?? "bg-muted text-muted-foreground"
      }`}
    >
      {status}
    </span>
  );
}

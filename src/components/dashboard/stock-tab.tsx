import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Package,
  Search,
  Truck,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adjustStock } from "@/lib/dashboard.functions";
import { BADGE, Panel, statusOf, useNames, type Data, type Run } from "./shared";

export function StockTab({ data, run }: { data: Data; run: Run }) {
  const names = useNames(data);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "low" | "out">("all");

  const rows = data.stock.map((s) => ({
    ...s,
    status: statusOf(s.quantity, names.threshold(s.medicine_id)),
  }));
  const attention = rows.filter((r) => r.status !== "in");

  const shown = useMemo(
    () =>
      rows.filter((r) => {
        const text = `${names.medicine(r.medicine_id)} ${names.location(r.location_id)}`.toLowerCase();
        return (filter === "all" || r.status === filter) && text.includes(q.toLowerCase());
      }),
    [rows, q, filter, names],
  );

  const warehouseStock = data.stock
    .filter((s) => names.locationKind(s.location_id) === "warehouse")
    .reduce((total, s) => total + s.quantity, 0);

  const add = (
    medicineId: string,
    locationId: string,
    change: number,
    kind: "delivery" | "restock" | "urgent_order",
    note: string,
  ) => run(() => adjustStock({ data: { medicineId, locationId, change, kind, note } }), note);

  const simulateDelivery = () => {
    const target = rows
      .filter((r) => names.locationKind(r.location_id) === "clinic")
      .sort((a, b) => a.quantity - b.quantity)[0];
    if (!target) {
      toast.error("No clinic stock to deliver to");
      return;
    }
    add(target.medicine_id, target.location_id, 50, "delivery", `Delivery: +50 packs to ${names.location(target.location_id)}`);
  };

  const stats = [
    { icon: Package, label: "Medicines tracked", value: data.medicines.length },
    { icon: AlertTriangle, label: "Need attention", value: attention.length },
    { icon: Building2, label: "Facilities", value: data.locations.length },
    { icon: Warehouse, label: "Warehouse packs", value: warehouseStock },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-5">
            <s.icon size={18} className="text-primary" />
            <p className="mt-3 text-3xl font-bold tabular-nums">{s.value}</p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {attention.length > 0 ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 font-medium text-destructive"
        >
          <Bell size={20} />
          {attention.length} {attention.length === 1 ? "medicine needs" : "medicines need"} attention
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4 font-medium text-success">
          <CheckCircle2 size={20} />
          All medicines are in stock
        </div>
      )}

      <Panel title="Stock levels" hint="Only staff and admins can change stock. Every change is written to the history.">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search medicine or facility…"
              className="pl-9"
            />
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="md:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="in">In stock</SelectItem>
              <SelectItem value="low">Low stock</SelectItem>
              <SelectItem value="out">Out of stock</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={simulateDelivery} disabled={!data.me.isStaff}>
            <Truck />
            Simulate delivery
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-muted-foreground">
              <tr>
                {["Medicine", "Facility", "Packs", "Status", "Action"].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const B = BADGE[r.status];
                return (
                  <tr key={r.id} className="border-t">
                    <td className="px-4 py-3 font-medium">{names.medicine(r.medicine_id)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{names.location(r.location_id)}</td>
                    <td className="px-4 py-3 tabular-nums">{r.quantity} packs</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${B.cls}`}>
                        {B.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {!data.me.isStaff ? (
                        <span className="text-xs text-muted-foreground">Read only</span>
                      ) : r.status === "in" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toast.info(
                              `${names.medicine(r.medicine_id)}: ${r.quantity} packs at ${names.location(r.location_id)}`,
                            )
                          }
                        >
                          View
                        </Button>
                      ) : r.status === "low" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            add(
                              r.medicine_id,
                              r.location_id,
                              50,
                              "restock",
                              `Restock requested: +50 packs of ${names.medicine(r.medicine_id)}`,
                            )
                          }
                        >
                          Request restock
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            add(
                              r.medicine_id,
                              r.location_id,
                              100,
                              "urgent_order",
                              `Urgent order delivered: +100 packs of ${names.medicine(r.medicine_id)}`,
                            )
                          }
                        >
                          Urgent order
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                    No medicines match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

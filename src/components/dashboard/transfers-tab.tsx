import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createTransfer, decideTransfer } from "@/lib/dashboard.functions";
import { Field, Panel, StatusPill, useNames, when, type Data, type Run } from "./shared";

export function TransfersTab({ data, run }: { data: Data; run: Run }) {
  const names = useNames(data);
  const [medicineId, setMedicineId] = useState(data.medicines[0]?.id ?? "");
  const [fromId, setFromId] = useState(data.locations[0]?.id ?? "");
  const [toId, setToId] = useState(data.locations[1]?.id ?? data.locations[0]?.id ?? "");
  const [quantity, setQuantity] = useState("50");
  const [reason, setReason] = useState("");

  const request = () =>
    run(
      () =>
        createTransfer({
          data: {
            medicineId,
            fromLocationId: fromId,
            toLocationId: toId,
            quantity: Number(quantity),
            reason,
          },
        }),
      "Transfer request sent",
    );

  const decide = (transferId: string, decision: "approve" | "reject") =>
    run(
      () => decideTransfer({ data: { transferId, decision } }),
      decision === "approve" ? "Transfer completed and stock moved" : "Transfer declined",
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Panel title="New transfer request" hint="Ask one facility to send packs to another.">
        <div className="space-y-4">
          <Field label="Medicine">
            <Select value={medicineId} onValueChange={setMedicineId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a medicine" />
              </SelectTrigger>
              <SelectContent>
                {data.medicines.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="From">
            <Select value={fromId} onValueChange={setFromId}>
              <SelectTrigger>
                <SelectValue placeholder="Sending facility" />
              </SelectTrigger>
              <SelectContent>
                {data.locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="To">
            <Select value={toId} onValueChange={setToId}>
              <SelectTrigger>
                <SelectValue placeholder="Receiving facility" />
              </SelectTrigger>
              <SelectContent>
                {data.locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Packs">
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>

          <Field label="Reason (optional)">
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this needed?" />
          </Field>

          <Button className="w-full" onClick={request} disabled={!medicineId || !fromId || !toId}>
            Send request
          </Button>
        </div>
      </Panel>

      <Panel title="Transfer requests" hint="Staff and admins can approve or decline a pending request.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-muted-foreground">
              <tr>
                {["Medicine", "Move", "Packs", "Status", "Requested", "Action"].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.transfers.map((t) => (
                <tr key={t.id} className="border-t align-top">
                  <td className="px-4 py-3 font-medium">{names.medicine(t.medicine_id)}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {names.location(t.from_location_id)} <ArrowRight size={12} className="inline" />{" "}
                    {names.location(t.to_location_id)}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{t.quantity}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={t.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {names.person(t.requested_by)}
                    <br />
                    {when(t.created_at)}
                    {t.reason && <><br />“{t.reason}”</>}
                  </td>
                  <td className="px-4 py-3">
                    {t.status === "pending" && data.me.isStaff ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => decide(t.id, "approve")}>
                          <Check />
                          Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => decide(t.id, "reject")}>
                          <X />
                          Decline
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t.decided_by ? `Decided by ${names.person(t.decided_by)}` : "Waiting"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {data.transfers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    No transfer requests yet.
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

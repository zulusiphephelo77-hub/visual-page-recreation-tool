import { useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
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
import { createPatientRequest, handlePatientRequest } from "@/lib/dashboard.functions";
import { Field, Panel, StatusPill, useNames, when, type Data, type Run } from "./shared";

export function PatientsTab({ data, run }: { data: Data; run: Run }) {
  const names = useNames(data);
  const [patientName, setPatientName] = useState("");
  const [medicineId, setMedicineId] = useState(data.medicines[0]?.id ?? "");
  const [locationId, setLocationId] = useState(data.locations[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");

  const submit = () =>
    run(
      () =>
        createPatientRequest({
          data: {
            patientName,
            medicineId,
            locationId,
            quantity: Number(quantity),
            notes,
          },
        }),
      "Medicine request logged",
    ).then(() => {
      setPatientName("");
      setNotes("");
    });

  const handle = (requestId: string, decision: "fulfil" | "decline") =>
    run(
      () => handlePatientRequest({ data: { requestId, decision } }),
      decision === "fulfil" ? "Request fulfilled and stock deducted" : "Request declined",
    );

  const pending = data.patientRequests.filter((r) => r.status === "pending");
  const handled = data.patientRequests.filter((r) => r.status !== "pending");

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Panel title="Log a medicine request" hint="For a patient who needs medicine from the clinic's own stock.">
        <div className="space-y-4">
          <Field label="Patient name">
            <Input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Patient name" />
          </Field>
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
          <Field label="Facility">
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger>
                <SelectValue placeholder="Where is the patient?" />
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
            <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </Field>
          <Field label="Notes (optional)">
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the pharmacist should know" />
          </Field>
          <Button className="w-full" onClick={submit} disabled={!patientName.trim() || !medicineId}>
            Log request
          </Button>
        </div>
      </Panel>

      <div className="space-y-6">
        <Panel title="Waiting" hint="Fulfilling a request takes the packs out of that facility's stock.">
          <RowTable
            rows={pending}
            empty="Nothing waiting."
            names={names}
            action={(id) => (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => handle(id, "fulfil")}>
                  <Check />
                  Fulfil
                </Button>
                <Button size="sm" variant="outline" onClick={() => handle(id, "decline")}>
                  <X />
                  Decline
                </Button>
              </div>
            )}
            canAct={data.me.isStaff}
          />
        </Panel>

        <Panel title="Handled">
          <RowTable
            rows={handled}
            empty="No handled requests yet."
            names={names}
            action={() => null}
            canAct={false}
          />
        </Panel>
      </div>
    </div>
  );
}

function RowTable({
  rows,
  empty,
  names,
  action,
  canAct,
}: {
  rows: Data["patientRequests"];
  empty: string;
  names: ReturnType<typeof useNames>;
  action: (id: string) => ReactNode;
  canAct: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-muted-foreground">
          <tr>
            {["Patient", "Medicine", "Facility", "Packs", "Status", "Logged", "Action"].map((h) => (
              <th key={h} className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t align-top">
              <td className="px-4 py-3 font-medium">{r.patient_name}</td>
              <td className="px-4 py-3">{names.medicine(r.medicine_id)}</td>
              <td className="px-4 py-3 text-muted-foreground">{names.location(r.location_id)}</td>
              <td className="px-4 py-3 tabular-nums">{r.quantity}</td>
              <td className="px-4 py-3">
                <StatusPill status={r.status} />
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {names.person(r.requested_by)}
                <br />
                {when(r.created_at)}
                {r.notes && <><br />“{r.notes}”</>}
              </td>
              <td className="px-4 py-3">{canAct ? action(r.id) : <span className="text-xs text-muted-foreground">—</span>}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

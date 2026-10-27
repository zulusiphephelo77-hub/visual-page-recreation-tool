import { useState } from "react";
import { LoaderCircle, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addLocation, addMedicine, setUserRole, updateProfile } from "@/lib/dashboard.functions";
import { Field, Panel, ROLE_LABEL, type Data, type Run } from "./shared";

const ROLES = ["admin", "clinic_staff", "warehouse_staff", "student"] as const;

export function TeamTab({ data, run }: { data: Data; run: Run }) {
  const me = data.profiles.find((p) => p.user_id === data.me.userId);
  const [fullName, setFullName] = useState(me?.full_name ?? "");
  const [phone, setPhone] = useState(me?.phone ?? "");

  const [locName, setLocName] = useState("");
  const [locKind, setLocKind] = useState<"clinic" | "warehouse" | "mobile_clinic">("clinic");
  const [locAddress, setLocAddress] = useState("");

  const [medName, setMedName] = useState("");
  const [medUnit, setMedUnit] = useState("packs");
  const [medThreshold, setMedThreshold] = useState("30");

  if (!data.me.isAdmin) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Your details">
          <ProfileForm
            fullName={fullName}
            phone={phone}
            setFullName={setFullName}
            setPhone={setPhone}
            run={run}
            userId={data.me.userId}
          />
        </Panel>
        <Panel title="Everyone with an account">
          <UserList data={data} readOnly />
        </Panel>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Your details" hint="Shown next to everything you do.">
        <ProfileForm
          fullName={fullName}
          phone={phone}
          setFullName={setFullName}
          setPhone={setPhone}
          run={run}
          userId={data.me.userId}
        />
      </Panel>

      <Panel title="Everyone with an account" hint="Choose who may change stock and who only reads it.">
        <UserList data={data} run={run} />
      </Panel>

      <Panel title="Add a facility" hint="Clinics, warehouses and mobile clinics appear in every list.">
        <div className="space-y-4">
          <Field label="Name">
            <Input value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Botha's Hill Clinic" />
          </Field>
          <Field label="Type">
            <Select value={locKind} onValueChange={(v) => setLocKind(v as typeof locKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="clinic">Clinic</SelectItem>
                <SelectItem value="warehouse">Warehouse</SelectItem>
                <SelectItem value="mobile_clinic">Mobile clinic</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Address (optional)">
            <Input value={locAddress} onChange={(e) => setLocAddress(e.target.value)} />
          </Field>
          <Button
            onClick={() =>
              run(
                () => addLocation({ data: { name: locName, kind: locKind, address: locAddress } }),
                "Facility added",
              ).then(() => {
                setLocName("");
                setLocAddress("");
              })
            }
            disabled={!locName.trim()}
          >
            <Plus />
            Add facility
          </Button>
        </div>
      </Panel>

      <Panel title="Add a medicine" hint="The low-stock warning appears once packs drop below this number.">
        <div className="space-y-4">
          <Field label="Name">
            <Input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Metformin 500mg" />
          </Field>
          <Field label="Unit">
            <Input value={medUnit} onChange={(e) => setMedUnit(e.target.value)} />
          </Field>
          <Field label="Low stock below">
            <Input
              type="number"
              min={1}
              value={medThreshold}
              onChange={(e) => setMedThreshold(e.target.value)}
            />
          </Field>
          <Button
            onClick={() =>
              run(
                () =>
                  addMedicine({
                    data: { name: medName, unit: medUnit, lowStockThreshold: Number(medThreshold) },
                  }),
                "Medicine added",
              ).then(() => setMedName(""))
            }
            disabled={!medName.trim()}
          >
            <Plus />
            Add medicine
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function ProfileForm({
  fullName,
  phone,
  setFullName,
  setPhone,
  run,
  userId,
}: {
  fullName: string;
  phone: string;
  setFullName: (v: string) => void;
  setPhone: (v: string) => void;
  run: Run;
  userId: string;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <div className="space-y-4">
      <Field label="Full name">
        <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </Field>
      <Field label="Phone (optional)">
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="082 000 0000" />
      </Field>
      <Button
        disabled={saving || !fullName.trim()}
        onClick={() => {
          setSaving(true);
          run(
            () => updateProfile({ data: { fullName, phone } }),
            "Your details are saved",
          ).then(() => setSaving(false));
        }}
      >
        {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
        Save details
      </Button>
      <p className="text-xs text-muted-foreground">Account id: {userId.slice(0, 8)}…</p>
    </div>
  );
}

function UserList({ data, run, readOnly }: { data: Data; run?: Run; readOnly?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="px-4 py-3 font-medium">Phone</th>
            <th className="px-4 py-3 font-medium">Role</th>
          </tr>
        </thead>
        <tbody>
          {data.profiles.map((p) => {
            const role = data.roles.find((r) => r.user_id === p.user_id)?.role ?? "student";
            return (
              <tr key={p.user_id} className="border-t">
                <td className="px-4 py-3 font-medium">{p.full_name || "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.phone || "—"}</td>
                <td className="px-4 py-3">
                  {readOnly || !run ? (
                    <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                      {ROLE_LABEL[role] ?? role}
                    </span>
                  ) : (
                    <Select
                      value={role}
                      onValueChange={(v) =>
                        run(
                          () => setUserRole({ data: { userId: p.user_id, role: v as (typeof ROLES)[number] } }),
                          "Role updated",
                        )
                      }
                    >
                      <SelectTrigger className="w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </td>
              </tr>
            );
          })}
          {data.profiles.length === 0 && (
            <tr>
              <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                No accounts yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AuthShell, finishSignIn } from "@/components/access/auth-shell";
import { facilityLogin, listFacilities } from "@/lib/access.functions";
import { DEMO_STAFF, DEMO_STAFF_PASSWORD, FACILITY_KIND_LABEL } from "@/lib/areas";

export const Route = createFileRoute("/login/facility")({
  head: () => ({
    meta: [
      { title: "Facility staff sign-in — SmartMed" },
      { name: "description", content: "Healthcare facility staff sign in with facility, staff number and password." },
      { property: "og:title", content: "Facility staff sign-in — SmartMed" },
      { property: "og:description", content: "Sign in to manage clinic and warehouse medicine stock." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FacilityLogin,
});

function FacilityLogin() {
  const navigate = useNavigate();
  const { data: facilities = [] } = useQuery({ queryKey: ["facilities-public"], queryFn: () => listFacilities() });
  const [kind, setKind] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [staffNumber, setStaffNumber] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const kinds = [...new Set(facilities.map((f) => f.kind))];
  const options = facilities.filter((f) => !kind || f.kind === kind);

  function useDemo(name: string) {
    const demo = DEMO_STAFF.find((d) => d.facility === name);
    const f = facilities.find((x) => x.name === name);
    if (!demo || !f) return;
    setKind(f.kind);
    setFacilityId(f.id);
    setStaffNumber(demo.staffNumber);
    setPassword(DEMO_STAFF_PASSWORD);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!facilityId || !staffNumber || !password) return toast.error("Fill in every field.");
    setBusy(true);
    try {
      const res = await facilityLogin({ data: { facilityId, staffNumber, password } });
      if ("error" in res && res.error) throw new Error(res.error);
      await finishSignIn((res as { tokenHash: string }).tokenHash);
      await navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Healthcare Facility sign-in" subtitle="For clinic, hospital, warehouse and mobile clinic staff.">
      <div className="mb-5 rounded-xl border border-dashed bg-accent/40 p-3">
        <Label className="text-xs">Use demo account</Label>
        <Select onValueChange={useDemo}>
          <SelectTrigger className="mt-1 bg-card"><SelectValue placeholder="Choose a demo facility…" /></SelectTrigger>
          <SelectContent>
            {DEMO_STAFF.map((d) => <SelectItem key={d.facility} value={d.facility}>{d.facility}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>Facility type</Label>
          <Select value={kind} onValueChange={(v) => { setKind(v); setFacilityId(""); }}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select type" /></SelectTrigger>
            <SelectContent>
              {kinds.map((k) => <SelectItem key={k} value={k}>{FACILITY_KIND_LABEL[k] ?? k}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Facility name</Label>
          <Select value={facilityId} onValueChange={setFacilityId}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select facility" /></SelectTrigger>
            <SelectContent>
              {options.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="staff">Staff number</Label>
          <Input id="staff" className="mt-1" value={staffNumber} onChange={(e) => setStaffNumber(e.target.value)} placeholder="e.g. KDB-001" />
        </div>
        <div>
          <Label htmlFor="pw">Password</Label>
          <Input id="pw" type="password" className="mt-1" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
    </AuthShell>
  );
}

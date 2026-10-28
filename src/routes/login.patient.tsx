import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AuthShell, finishSignIn } from "@/components/access/auth-shell";
import { patientLogin, registerPatient } from "@/lib/access.functions";
import { AREAS, DEMO_PATIENT } from "@/lib/areas";

export const Route = createFileRoute("/login/patient")({
  head: () => ({
    meta: [
      { title: "Patient sign-in — SmartMed" },
      { name: "description", content: "Patients sign in with a cell number and 4-digit PIN to check medicine availability." },
      { property: "og:title", content: "Patient sign-in — SmartMed" },
      { property: "og:description", content: "Check whether your chronic medicine is available at nearby clinics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PatientLogin,
});

const digits = (s: string, n: number) => s.replace(/\D/g, "").slice(0, n);

function PatientLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [cell, setCell] = useState("");
  const [pin, setPin] = useState("");
  const [area, setArea] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res =
        mode === "in"
          ? await patientLogin({ data: { cell, pin } })
          : await registerPatient({ data: { name, cell, pin, area } });
      if ("error" in res && res.error) throw new Error(res.error);
      await finishSignIn((res as { tokenHash: string }).tokenHash);
      await navigate({ to: "/patient" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Patient portal" subtitle="Check if your medicine is available before you travel.">
      <div className="mb-5 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
        {(["in", "up"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded-md py-1.5 ${mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
            {m === "in" ? "Sign in" : "Register"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4">
        {mode === "up" && (
          <div>
            <Label htmlFor="name">Name</Label>
            <Input id="name" className="mt-1" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <div>
          <Label htmlFor="cell">Cell number</Label>
          <Input id="cell" inputMode="numeric" className="mt-1" placeholder="0821234567" value={cell} onChange={(e) => setCell(digits(e.target.value, 10))} />
        </div>
        <div>
          <Label htmlFor="pin">4-digit PIN</Label>
          <Input id="pin" type="password" inputMode="numeric" className="mt-1 tracking-[0.5em]" value={pin} onChange={(e) => setPin(digits(e.target.value, 4))} />
        </div>
        {mode === "up" && (
          <div>
            <Label>Area</Label>
            <Select value={area} onValueChange={setArea}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Where do you live?" /></SelectTrigger>
              <SelectContent>{AREAS.map((a) => <SelectItem key={a.name} value={a.name}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
        </Button>
        {mode === "in" && (
          <Button type="button" variant="outline" className="w-full" onClick={() => { setCell(DEMO_PATIENT.cell); setPin(DEMO_PATIENT.pin); }}>
            Use demo patient account
          </Button>
        )}
        <p className="text-center text-xs text-muted-foreground">We never ask for your ID number.</p>
      </form>
    </AuthShell>
  );
}

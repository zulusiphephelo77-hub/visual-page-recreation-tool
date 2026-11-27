import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, Clock, LogOut, MapPin, Pill, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { PrototypeBanner } from "@/components/access/auth-shell";
import { checkStock, getMyAccount, type StockStatus } from "@/lib/access.functions";

export const Route = createFileRoute("/_authenticated/patient")({
  head: () => ({
    meta: [
      { title: "Patient portal — SmartMed" },
      { name: "description", content: "Check which nearby clinics have your medicine available." },
      { property: "og:title", content: "Patient portal — SmartMed" },
      { property: "og:description", content: "Medicine availability at nearby clinics." },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async () => {
    const me = await getMyAccount();
    if (me.type !== "patient") throw redirect({ to: "/dashboard" });
    return { me };
  },
  component: PatientPortal,
});

const QUICK = ["Insulin", "Amlodipine", "Enalapril", "Salbutamol", "TB regimen", "ARV regimen", "Metformin"];

const STATUS: Record<StockStatus, { label: string; cls: string }> = {
  available: { label: "Available", cls: "bg-success/15 text-success border-success/30" },
  low: { label: "Low", cls: "bg-warning/15 text-warning-foreground border-warning/40" },
  not_available: { label: "Not available", cls: "bg-destructive/10 text-destructive border-destructive/30" },
};

function Badge({ s }: { s: StockStatus }) {
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[s].cls}`}>{STATUS[s].label}</span>;
}

function PatientPortal() {
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const search = useMutation({ mutationFn: (query: string) => checkStock({ data: { query } }) });

  async function logout() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/smartmed", replace: true });
  }

  const run = (term: string) => { setQ(term); if (term.trim().length >= 2) search.mutate(term); };

  return (
    <div className="min-h-screen bg-background">
      <PrototypeBanner />
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Pill size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground">{me.name}</p>
            <p className="text-xs text-muted-foreground">Patient · {me.area}</p>
          </div>
          <Button size="sm" variant="outline" onClick={logout}><LogOut />Logout</Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-6 flex gap-2 border-b">
          <span className="border-b-2 border-primary px-3 pb-2 text-sm font-semibold text-primary">Check Stock</span>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); run(q); }} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
            <Input className="pl-10" placeholder="Search a medicine, e.g. Insulin" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Button type="submit" disabled={search.isPending}>Search</Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map((m) => (
            <button key={m} type="button" onClick={() => run(m)} className="rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-accent">{m}</button>
          ))}
        </div>

        <div className="mt-6 space-y-8">
          {search.isPending && <p className="text-sm text-muted-foreground">Checking clinics…</p>}
          {search.isError && <p className="text-sm text-destructive">Could not check stock right now. Please try again.</p>}
          {search.data && search.data.medicines.length === 0 && (
            <p className="text-sm text-muted-foreground">No medicine matches “{q}”.</p>
          )}
          {search.data?.medicines.map((m) => (
            <section key={m.id}>
              <h2 className="text-lg font-bold text-foreground">{m.name}</h2>
              <p className="text-xs text-muted-foreground">Nearest to {search.data?.home} first</p>
              <ul className="mt-3 space-y-3">
                {m.clinics.map((c) => (
                  <li key={c.id} className="rounded-xl border bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">{c.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={14} />{c.address} · ~{c.distanceKm} km</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Clock size={12} />Last updated {new Date(c.lastUpdated).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" })}</p>
                      </div>
                      <Badge s={c.status} />
                    </div>
                    {c.status === "not_available" && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg bg-accent/50 p-3 text-sm">
                        <ArrowRight size={16} className="mt-0.5 shrink-0 text-primary" />
                        {c.alternative ? (
                          <span>Try <b>{c.alternative.name}</b> instead — {c.alternative.address} (~{c.alternative.distanceKm} km) <Badge s={c.alternative.status} /></span>
                        ) : (
                          <span>No nearby clinic has this right now. Ask your clinic about a delivery date.</span>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}


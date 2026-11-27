import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  Activity, AlertTriangle, BarChart3, Bell, Building2, CheckCircle2, ClipboardList, Database,
  Factory, Landmark, LayoutDashboard, LogOut, Maximize, MessageSquare, Minimize, Package, Pill,
  RotateCcw, Save, Search, Stethoscope, Truck, User, Users, Warehouse, XCircle, Route as RouteIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/smartmed")({
  head: () => ({
    meta: [
      { title: "Smart Medicine Distribution System — Prototype" },
      { name: "description", content: "Interactive prototype showing how digital stock records and alerts can reduce medicine shortages in clinics." },
      { property: "og:title", content: "Smart Medicine Distribution System" },
      { property: "og:description", content: "Live stock dashboard prototype with fictional data for a KwaDabeka student project." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Item = { id: number; name: string; location: string; stock: number };
const SEED: Item[] = [
  { id: 1, name: "Paracetamol 500mg", location: "KwaDabeka Clinic", stock: 200 },
  { id: 2, name: "Amoxicillin 250mg", location: "KwaDabeka Clinic", stock: 15 },
  { id: 3, name: "Insulin", location: "Durban Warehouse", stock: 0 },
  { id: 4, name: "Atorvastatin", location: "Pinetown Clinic", stock: 45 },
];
const RESERVE_SEED = 500;
type Status = "in" | "low" | "out";
const statusOf = (n: number): Status => (n === 0 ? "out" : n < 30 ? "low" : "in");

function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const raw = localStorage.getItem(key);
    if (raw) try { setV(JSON.parse(raw)); } catch { /* ignore */ }
    setReady(true);
  }, [key]);
  useEffect(() => { if (ready) localStorage.setItem(key, JSON.stringify(v)); }, [key, v, ready]);
  return [v, setV] as const;
}

function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => sub.subscription.unsubscribe();
  }, []);
  return session;
}

const NAV = [
  ["problem", "Problem"], ["solution", "Solution"], ["stakeholders", "Stakeholders"],
  ["field", "Field Visit"], ["demo", "Live Demo"], ["conclusion", "Conclusion"],
];

function Index() {
  const [fs, setFs] = useState(false);
  const session = useSession();
  const signOut = async () => { await supabase.auth.signOut(); };
  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const toggleFs = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <a href="#top" className="flex items-center gap-2 font-bold text-foreground">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Pill size={18} /></span>
            <span className="hidden sm:inline">SmartMed</span>
          </a>
          <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
            {NAV.map(([id, l]) => (
              <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-md px-3 py-1.5 font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground">{l}</a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {session ? (
              <>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/dashboard"><LayoutDashboard />Dashboard</Link>
                </Button>
                <Button size="sm" variant="ghost" onClick={signOut} title="Sign out"><LogOut /></Button>
              </>
            ) : (
              <Button size="sm" asChild><Link to="/auth">Sign in</Link></Button>
            )}
            <Button size="sm" variant="outline" onClick={toggleFs} className="hidden sm:inline-flex">
              {fs ? <Minimize /> : <Maximize />}<span className="hidden md:inline">{fs ? "Exit" : "Present to Lecturer"}</span>
            </Button>
          </div>
        </div>
      </header>

      <section id="top" className="bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-20 md:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-semibold text-primary"><Activity size={14} /> Working prototype · Fictional data</span>
          <h1 className="mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-foreground md:text-6xl">Smart Medicine <span className="text-primary">Distribution</span> System</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">A digital system that keeps clinics and warehouses connected — so the right medicine is on the shelf when patients need it.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild><a href="#demo">Open live dashboard</a></Button>
            <Button size="lg" variant="outline" asChild><a href="#problem">See the problem</a></Button>
          </div>
        </div>
      </section>

      <Section id="problem" kicker="01 · Problem" title="Why clinics run out of medicine">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            [MessageSquare, "Poor communication", "Clinics report shortages late by phone or paper, so warehouses react after shelves are empty."],
            [Truck, "Transport problems", "Unplanned routes and vehicle shortages delay deliveries to outlying clinics."],
            [Warehouse, "Storage problems", "Limited space and no stock visibility cause overstock in one place and shortages in another."],
          ].map(([I, t, d]) => <InfoCard key={t as string} icon={I as typeof Pill} title={t as string} text={d as string} tone="destructive" />)}
        </div>
      </Section>

      <Section id="solution" kicker="02 · Solution" title="Our proposed solution" muted>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [Database, "Digital stock records", "Every clinic and warehouse updates stock in one shared system."],
            [Bell, "Automatic low-stock alerts", "Staff are warned before a medicine runs out."],
            [MessageSquare, "Better communication", "Clinics and warehouses see the same live information."],
            [RouteIcon, "Improved delivery planning", "Deliveries are prioritised by urgency and location."],
            [BarChart3, "Stock reports", "Clear reports support decision-making and budgeting."],
          ].map(([I, t, d]) => <InfoCard key={t as string} icon={I as typeof Pill} title={t as string} text={d as string} />)}
        </div>
      </Section>

      <Section id="stakeholders" kicker="03 · Stakeholders" title="Who benefits">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [User, "Patients", "Better access to available medicines."],
            [Pill, "Pharmacists", "Easier stock monitoring."],
            [Stethoscope, "Clinic managers", "Improved planning."],
            [Warehouse, "Warehouse managers", "Better stock allocation."],
            [Factory, "Suppliers", "Clearer delivery requirements."],
            [Landmark, "Government", "Improved visibility of supply problems."],
          ].map(([I, t, d]) => <InfoCard key={t as string} icon={I as typeof Pill} title={t as string} text={d as string} />)}
        </div>
      </Section>

      <FieldVisit />

      <section className="border-y bg-primary/5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 md:flex-row md:items-center">
          <div className="flex-1">
            <h2 className="text-2xl font-bold tracking-tight">Use the full system with your own records</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              The table below is a quick demo saved on this device. Signed in, the dashboard keeps stock
              levels, transfer requests, patient medicine requests, mobile clinic outings, delivery
              history and field notes for the whole team.
            </p>
          </div>
          <Button size="lg" asChild className="shrink-0">
            <Link to={session ? "/dashboard" : "/auth"}>
              {session ? <LayoutDashboard /> : <Pill />}
              {session ? "Open your dashboard" : "Sign in to open the dashboard"}
            </Link>
          </Button>
        </div>
      </section>

      <Demo />

      <Section id="conclusion" kicker="06 · Conclusion" title="Conclusion & recommendations">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border bg-card p-6">
            <p className="text-muted-foreground leading-relaxed">The proposed system could <b className="text-foreground">improve medicine availability</b> by flagging shortages early, <b className="text-foreground">reduce waste</b> by moving stock to where it is needed before it expires, <b className="text-foreground">improve communication</b> between clinics and warehouses, and <b className="text-foreground">support efficient supply chain management</b> through accurate, shared data.</p>
          </div>
          <ul className="space-y-3">
            {["Pilot the system at KwaDabeka Clinic and one warehouse before scaling.", "Train pharmacists and clinic staff to update stock daily.", "Review monthly stock reports with suppliers and the Department of Health."].map((r) => (
              <li key={r} className="flex gap-3 rounded-xl border bg-card p-4"><CheckCircle2 className="mt-0.5 shrink-0 text-success" size={20} /><span>{r}</span></li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="present" kicker="07 · Guide" title="How to present to the lecturer" muted>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {["Open website on laptop or phone", "Introduce problem of medicine shortages", "Explain proposed solution", "Demonstrate stock dashboard and low-stock alerts", "Explain system benefits for all stakeholders", "Present field-visit findings", "Finish with recommendations"].map((s, i) => (
            <li key={s} className="rounded-xl border bg-card p-4"><span className="text-sm font-bold text-primary">Step {i + 1}</span><p className="mt-1 font-medium">{s}</p></li>
          ))}
        </ol>
        <p className="mt-6 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm"><AlertTriangle size={18} className="shrink-0 text-warning" />This is a working prototype with fictional demonstration data, not connected to real hospital stock.</p>
      </Section>

      <footer className="border-t bg-card py-8 text-center text-sm text-muted-foreground">Student Project - KwaDabeka, KZN - 2026 | Built as prototype</footer>
    </div>
  );
}

function Section({ id, kicker, title, children, muted }: { id: string; kicker: string; title: string; children: ReactNode; muted?: boolean }) {
  return (
    <section id={id} className={muted ? "bg-muted/60" : ""}>
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">{kicker}</p>
        <h2 className="mt-2 mb-8 text-3xl font-bold tracking-tight md:text-4xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function InfoCard({ icon: I, title, text, tone }: { icon: typeof Pill; title: string; text: string; tone?: "destructive" }) {
  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={`grid h-11 w-11 place-items-center rounded-lg ${tone ? "bg-destructive/10 text-destructive" : "bg-accent text-primary"}`}><I size={22} /></div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function FieldVisit() {
  const [purpose, setPurpose] = useStored("smd-purpose", "To understand how clinics and warehouses currently track, order and receive medicine, and where delays happen.");
  const [notes, setNotes] = useStored("smd-notes", "");
  const [findings, setFindings] = useStored("smd-findings", "");
  const [draft, setDraft] = useState({ notes: "", findings: "" });
  useEffect(() => setDraft({ notes, findings }), [notes, findings]);
  const save = () => { setNotes(draft.notes); setFindings(draft.findings); toast.success("Notes saved on this device"); };
  return (
    <Section id="field" kicker="04 · Field visit" title="Field visit & interviews" muted>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel icon={ClipboardList} title="Purpose of the visits">
          <Textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={4} />
        </Panel>
        <div className="grid gap-6 sm:grid-cols-2">
          <Panel icon={Stethoscope} title="Pharmacists & clinic managers">
            <QList items={["How do you record stock levels?", "How often do you run out of medicine?", "How do you request restocks?", "How long do deliveries take?"]} />
          </Panel>
          <Panel icon={Warehouse} title="Warehouse staff">
            <QList items={["How do you receive clinic orders?", "How are deliveries planned?", "What storage challenges do you face?", "How is expired stock handled?"]} />
          </Panel>
        </div>
        <Panel icon={Users} title="Interview notes">
          <Textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} rows={9} placeholder="Write what each interviewee said…" />
        </Panel>
        <Panel icon={CheckCircle2} title="Findings & recommendations">
          <Textarea value={draft.findings} onChange={(e) => setDraft({ ...draft, findings: e.target.value })} rows={9} placeholder="Summarise findings from the actual interviews…" />
        </Panel>
      </div>
      <Button className="mt-6" onClick={save}><Save /> Save notes</Button>
    </Section>
  );
}

function Panel({ icon: I, title, children }: { icon: typeof Pill; title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <h3 className="mb-3 flex items-center gap-2 font-semibold"><I size={18} className="text-primary" />{title}</h3>
      {children}
    </div>
  );
}
const QList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2 text-sm text-muted-foreground">{items.map((q) => <li key={q} className="flex gap-2"><span className="text-primary">•</span>{q}</li>)}</ul>
);

const BADGE: Record<Status, { label: string; cls: string; icon: typeof Pill }> = {
  in: { label: "In stock", cls: "bg-success/15 text-success", icon: CheckCircle2 },
  low: { label: "Low stock", cls: "bg-warning/15 text-warning", icon: AlertTriangle },
  out: { label: "Out of stock", cls: "bg-destructive/15 text-destructive", icon: XCircle },
};

function Demo() {
  const [items, setItems] = useStored<Item[]>("smd-stock", SEED);
  const [reserve, setReserve] = useStored("smd-reserve", RESERVE_SEED);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | Status>("all");

  const attention = items.filter((i) => statusOf(i.stock) !== "in");
  const shown = useMemo(() => items.filter((i) =>
    (filter === "all" || statusOf(i.stock) === filter) &&
    (i.name + i.location).toLowerCase().includes(q.toLowerCase())), [items, q, filter]);

  const add = (id: number, n: number, msg: string) => {
    if (reserve < n) { toast.error("Central warehouse reserve is empty"); return; }
    setItems(items.map((i) => (i.id === id ? { ...i, stock: i.stock + n } : i)));
    setReserve(reserve - n);
    toast.success(msg);
  };
  const simulate = () => {
    const target = [...items].filter((i) => i.location.includes("Clinic")).sort((a, b) => a.stock - b.stock)[0];
    if (!target) return;
    add(target.id, 50, `Stock updated: +50 packs ${target.name} → ${target.location}`);
  };
  const reset = () => { setItems(SEED); setReserve(RESERVE_SEED); toast("Demo data reset"); };

  const stats = [
    [Package, "Medicines tracked", items.length],
    [AlertTriangle, "Need attention", attention.length],
    [Building2, "Locations", new Set(items.map((i) => i.location)).size],
    [Warehouse, "Central reserve (packs)", reserve],
  ] as const;

  return (
    <Section id="demo" kicker="05 · Interactive demo" title="Live Stock Dashboard (Sample Data - Fictional)">
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([I, l, v]) => (
          <div key={l} className="rounded-xl border bg-card p-5"><I size={18} className="text-primary" /><p className="mt-3 text-3xl font-bold">{v}</p><p className="text-sm text-muted-foreground">{l}</p></div>
        ))}
      </div>

      {attention.length > 0 ? (
        <div role="alert" className="mb-6 flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 font-medium text-destructive">
          <Bell size={20} /> {attention.length} {attention.length === 1 ? "medicine needs" : "medicines need"} attention
        </div>
      ) : (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4 font-medium text-success"><CheckCircle2 size={20} /> All medicines are in stock</div>
      )}

      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search medicine or location…" className="pl-9" />
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="md:w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem><SelectItem value="in">In stock</SelectItem>
              <SelectItem value="low">Low stock</SelectItem><SelectItem value="out">Out of stock</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={simulate}><Truck /> Simulate Delivery</Button>
          <Button variant="outline" onClick={reset}><RotateCcw /> Reset</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-muted-foreground">
              <tr>{["Medicine Name", "Clinic/Warehouse", "Sample Stock", "Status", "Action"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const s = statusOf(i.stock); const B = BADGE[s];
                return (
                  <tr key={i.id} className="border-t">
                    <td className="px-4 py-3 font-medium">{i.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{i.location}</td>
                    <td className="px-4 py-3 tabular-nums">{i.stock} packs</td>
                    <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${B.cls}`}><B.icon size={13} />{B.label}</span></td>
                    <td className="px-4 py-3">
                      {s === "in" && <Button size="sm" variant="outline" onClick={() => toast.info(`${i.name}: ${i.stock} packs at ${i.location}`)}>View</Button>}
                      {s === "low" && <Button size="sm" variant="secondary" onClick={() => add(i.id, 50, `Restock requested: +50 packs ${i.name}`)}>Request Restock</Button>}
                      {s === "out" && <Button size="sm" variant="destructive" onClick={() => add(i.id, 100, `Urgent order delivered: +100 packs ${i.name}`)}>Urgent Order</Button>}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">No medicines match your search.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Low stock = under 30 packs. Changes are saved in this browser so they survive a refresh.</p>
    </Section>
  );
}


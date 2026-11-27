import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeftRight,
  Bell,
  ClipboardList,
  History,
  LogOut,
  Package,
  Pill,
  ShieldCheck,
  Truck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import {
  getDashboard,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/dashboard.functions";
import { ROLE_LABEL, useRunner, when } from "@/components/dashboard/shared";
import { StockTab } from "@/components/dashboard/stock-tab";
import { TransfersTab } from "@/components/dashboard/transfers-tab";
import { PatientsTab } from "@/components/dashboard/patients-tab";
import { ClinicTab } from "@/components/dashboard/clinic-tab";
import { HistoryTab } from "@/components/dashboard/history-tab";
import { NotesTab } from "@/components/dashboard/notes-tab";
import { TeamTab } from "@/components/dashboard/team-tab";

const dashboardQuery = queryOptions({
  queryKey: ["dashboard"],
  queryFn: () => getDashboard(),
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Smart Medicine Distribution System" },
      { name: "description", content: "Live stock levels, transfer requests, patient requests and mobile clinic outings." },
      { property: "og:title", content: "Dashboard — Smart Medicine Distribution System" },
      { property: "og:description", content: "Live stock levels, alerts and delivery records." },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Dashboard,
});

const TABS = [
  { key: "stock", label: "Stock", icon: Package },
  { key: "transfers", label: "Transfers", icon: ArrowLeftRight },
  { key: "patients", label: "Patient requests", icon: Users },
  { key: "clinic", label: "Mobile clinic", icon: Truck },
  { key: "history", label: "History", icon: History },
  { key: "notes", label: "Field notes", icon: ClipboardList },
  { key: "team", label: "Team", icon: ShieldCheck },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function Dashboard() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const run = useRunner();
  const [tab, setTab] = useState<TabKey>("stock");

  const unread = data.notifications.filter((n) => !n.read_at).length;
  const myProfile = data.profiles.find((p) => p.user_id === data.me.userId);
  const myRole = data.me.roles[0] ?? "student";

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <span className="flex items-center gap-2 font-bold text-foreground">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Pill size={18} />
            </span>
            <span className="hidden sm:inline">SmartMed</span>
          </span>

          <div className="ml-auto flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" className="relative">
                  <Bell size={16} />
                  <span className="sr-only">Notifications</span>
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground">
                      {unread}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between border-b p-3">
                  <p className="text-sm font-semibold">Notifications</p>
                  {unread > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => run(() => markAllNotificationsRead(), "All marked as read")}
                    >
                      Mark all read
                    </Button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {data.notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.read_at) run(() => markNotificationRead({ data: { id: n.id } }));
                      }}
                      className={`w-full border-b p-3 text-left text-sm last:border-0 hover:bg-accent ${
                        n.read_at ? "opacity-60" : ""
                      }`}
                    >
                      <p className="font-medium">{n.title}</p>
                      {n.body && <p className="mt-0.5 text-muted-foreground">{n.body}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{when(n.created_at)}</p>
                    </button>
                  ))}
                  {data.notifications.length === 0 && (
                    <p className="p-4 text-center text-sm text-muted-foreground">Nothing yet.</p>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <div className="hidden text-right md:block">
              <p className="text-sm font-semibold leading-tight">{myProfile?.full_name || "You"}</p>
              <p className="text-xs text-muted-foreground">{ROLE_LABEL[myRole] ?? myRole}</p>
            </div>

            <Button size="sm" variant="outline" asChild>
              <Link to="/smartmed">Project page</Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={signOut}>
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                tab === t.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <t.icon size={15} />
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {tab === "stock" && <StockTab data={data} run={run} />}
        {tab === "transfers" && <TransfersTab data={data} run={run} />}
        {tab === "patients" && <PatientsTab data={data} run={run} />}
        {tab === "clinic" && <ClinicTab data={data} run={run} />}
        {tab === "history" && <HistoryTab data={data} />}
        {tab === "notes" && <NotesTab data={data} run={run} />}
        {tab === "team" && <TeamTab data={data} run={run} />}
      </main>
    </div>
  );
}

